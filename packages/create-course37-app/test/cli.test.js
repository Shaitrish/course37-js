import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { access, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const PACKAGE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CLI = join(PACKAGE_ROOT, 'bin', 'index.js');
const PACKED_TEMPLATE = join(PACKAGE_ROOT, 'template');
const SOURCE_TEMPLATE = join(PACKAGE_ROOT, '..', '..', 'templates', 'next-student-site');
const SDK_VERSION = JSON.parse(readFileSync(join(PACKAGE_ROOT, '..', 'sdk', 'package.json'), 'utf8')).version;

const VALID_KEY = `pk_test_${'Abc123_-'.repeat(5)}xyz`;
const BAD_KEY = `pk_test_bad${'Q'.repeat(32)}`;
const HYBRID_KEY = `pk_test_hybrid${'Q'.repeat(30)}`;
const SECRET_KEY = `sk_test_${'S'.repeat(43)}`;

const ORG = {
  id: 'org_123',
  slug: 'acme',
  name: 'Acme Academy',
  slogan: null,
  logo: null,
  logoIsText: true,
  contact: { email: null, mobile: null, address: null },
  mode: 'HEADLESS',
  studentPortalUrl: 'https://acme.course37.com',
  theme: null,
  locale: null,
};

/** What never belongs in a new site (the CLI's documented skip list). */
const shouldSkip = (name) =>
  [
    'node_modules', '.next', 'out', '.git', '.vercel', '.turbo', 'bun.lock', 'bun.lockb', 'package-lock.json',
    'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock', '.npmrc', '.env', '.env.local', 'next-env.d.ts',
    'c37.snapshot.json', '.DS_Store',
  ].includes(name) ||
  name.endsWith('.tsbuildinfo') ||
  /^\.env\..+\.local$/.test(name);

let tmp;
let server;
let apiUrl;
const requests = [];

before(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'create-course37-app-'));
  server = createServer((req, res) => {
    const key = req.headers['x-api-key'];
    requests.push({ method: req.method, url: req.url, key, accept: req.headers.accept });
    const send = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.method !== 'GET' || req.url !== '/v1/org') {
      return send(404, { statusCode: 404, message: `Cannot ${req.method} ${req.url}`, error: 'Not Found' });
    }
    if (!key) return send(401, { statusCode: 401, error: 'missing_api_key', message: 'Send your Course37 API key in the X-Api-Key header.' });
    if (key.includes('bad')) {
      return send(401, { statusCode: 401, error: 'invalid_api_key', message: 'The API key is not valid, was revoked, or is disabled.' });
    }
    return send(200, { data: { ...ORG, mode: key.includes('hybrid') ? 'HYBRID' : 'HEADLESS' } });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  apiUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(tmp, { recursive: true, force: true });
  // template/ is a build artifact of prepack (gitignored); the last test creates it.
  await rm(PACKED_TEMPLATE, { recursive: true, force: true });
});

/** Run a command to the end. Async on purpose: the mock API lives in this process. */
function exec(command, args, { cwd = tmp, input = '', env = {} } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env: { ...process.env, NO_COLOR: '1', ...env } });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => (stdout += chunk));
    child.stderr.setEncoding('utf8').on('data', (chunk) => (stderr += chunk));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr, output: stdout + stderr }));
    child.stdin.end(input);
  });
}

const runCli = (args, options) => exec(process.execPath, [CLI, ...args], options);

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function listFiles(dir, skip = () => false, prefix = '') {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (skip(entry.name)) continue;
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...(await listFiles(join(dir, entry.name), skip, path)));
    else files.push(path);
  }
  return files.sort();
}

function parseEnv(text) {
  const vars = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (match) vars[match[1]] = match[2];
  }
  return vars;
}

test('scaffolds a site with a valid key', { timeout: 30_000 }, async () => {
  const dir = join(tmp, 'site');
  const { code, output } = await runCli(['--yes', '--no-install', '--key', VALID_KEY, '--api-url', apiUrl, dir]);
  assert.equal(code, 0, output);

  assert.match(output, /Key accepted for Acme Academy/);
  assert.match(output, /Course37 student site: https:\/\/acme\.course37\.com/);
  assert.match(output, /"Allowed websites"/);
  assert.match(output, /npm run dev/);
  const request = requests.find((r) => r.key === VALID_KEY);
  assert.deepEqual(request, { method: 'GET', url: '/v1/org', key: VALID_KEY, accept: 'application/json' });

  // Every template file, minus installs, builds, lockfiles and local env files; plus .env.local.
  const expected = [...(await listFiles(SOURCE_TEMPLATE, shouldSkip)), '.env.local'].sort();
  assert.deepEqual(await listFiles(dir), expected);
  for (const name of ['package.json', '.gitignore', '.env.example', 'app/layout.tsx', 'next.config.ts']) {
    assert.ok(expected.includes(name), `${name} was not copied`);
  }
  for (const name of ['node_modules', '.next', 'bun.lock', 'tsconfig.tsbuildinfo', 'next-env.d.ts', '_gitignore']) {
    assert.equal(await exists(join(dir, name)), false, `${name} should not be in the new site`);
  }

  const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'));
  assert.equal(pkg.name, 'site');
  assert.equal(pkg.private, true);
  assert.equal(pkg.dependencies['@course37/sdk'], `^${SDK_VERSION}`);
  assert.match(pkg.dependencies['@course37/sections'], /^\^\d/);
  assert.doesNotMatch(JSON.stringify(pkg), /"(file|link|workspace):/);

  const example = parseEnv(await readFile(join(SOURCE_TEMPLATE, '.env.example'), 'utf8'));
  const envText = await readFile(join(dir, '.env.local'), 'utf8');
  const env = parseEnv(envText);
  assert.equal(env.NEXT_PUBLIC_C37_API_URL, apiUrl);
  assert.equal(env.NEXT_PUBLIC_C37_PUBLISHABLE_KEY, VALID_KEY);
  assert.equal(env.NEXT_PUBLIC_SITE_URL, 'http://localhost:3000');
  assert.equal(env.C37_REVALIDATE_SECONDS, example.C37_REVALIDATE_SECONDS ?? '60');
  for (const name of Object.keys(example)) assert.ok(name in env, `.env.local is missing ${name}`);
  assert.equal(env.C37_SECRET_KEY, undefined, 'the secret key stays commented out');
  const lines = envText.split('\n');
  lines.forEach((line, i) => {
    if (/^[A-Z][A-Z0-9_]*=/.test(line)) assert.match(lines[i - 1] ?? '', /^#/, `no comment above ${line}`);
  });
});

test('warns when the organization is not in Headless mode, and uses the options given', { timeout: 30_000 }, async () => {
  const dir = join(tmp, 'hybrid-site');
  const args = ['--yes', '--no-install', '--pm', 'pnpm', '--key', HYBRID_KEY, '--api-url', `${apiUrl}/v1/`, '--site-url', 'https://www.acme-school.com/', dir];
  const { code, output } = await runCli(args);
  assert.equal(code, 0, output);
  assert.match(output, /not in Headless mode \(it is HYBRID\)/);
  assert.match(output, /Catalog pages will work/);
  assert.match(output, /"Your own website": choose Headless/);
  assert.match(output, /add http:\/\/localhost:3000 and https:\/\/www\.acme-school\.com/);
  assert.match(output, /pnpm install\n\s+pnpm run dev/);
  assert.ok(requests.some((r) => r.key === HYBRID_KEY && r.url === '/v1/org'), 'a trailing /v1 is not doubled');

  const env = parseEnv(await readFile(join(dir, '.env.local'), 'utf8'));
  assert.equal(env.NEXT_PUBLIC_C37_API_URL, apiUrl);
  assert.equal(env.NEXT_PUBLIC_SITE_URL, 'https://www.acme-school.com');
});

test('exits 1 when Course37 rejects the key', { timeout: 30_000 }, async () => {
  const dir = join(tmp, 'rejected');
  const { code, output } = await runCli(['--yes', '--no-install', '--key', BAD_KEY, '--api-url', apiUrl, dir]);
  assert.equal(code, 1, output);
  assert.match(output, /invalid_api_key/);
  assert.match(output, /The API key is not valid, was revoked, or is disabled\./);
  assert.equal(await exists(dir), false);
});

test('refuses a secret key without sending it anywhere', { timeout: 30_000 }, async () => {
  const dir = join(tmp, 'secret');
  const { code, output } = await runCli(['--yes', '--no-install', '--key', SECRET_KEY, '--api-url', apiUrl, dir]);
  assert.equal(code, 1, output);
  assert.match(output, /secret key/);
  assert.match(output, /NEXT_PUBLIC_/);
  assert.match(output, /C37_SECRET_KEY/);
  assert.ok(!requests.some((r) => r.key === SECRET_KEY), 'the secret key was sent to the API');
  assert.equal(await exists(dir), false);
});

test('exits 1 for a malformed key or a missing one', { timeout: 30_000 }, async () => {
  const malformed = await runCli(['--yes', '--no-install', '--key', 'pk_live_short', '--api-url', apiUrl, join(tmp, 'malformed')]);
  assert.equal(malformed.code, 1, malformed.output);
  assert.match(malformed.output, /not a publishable key/);

  const missing = await runCli(['--yes', '--no-install', '--api-url', apiUrl, join(tmp, 'no-key')]);
  assert.equal(missing.code, 1, missing.output);
  assert.match(missing.output, /--key pk_/);
});

test('refuses a folder that is not empty', { timeout: 30_000 }, async () => {
  const dir = join(tmp, 'taken');
  await mkdir(dir);
  await writeFile(join(dir, 'notes.txt'), 'keep me');
  const before = requests.length;
  const { code, output } = await runCli(['--yes', '--no-install', '--key', VALID_KEY, '--api-url', apiUrl, dir]);
  assert.equal(code, 1, output);
  assert.match(output, /already exists and is not empty/);
  assert.deepEqual(await readdir(dir), ['notes.txt']);
  assert.equal(requests.length, before, 'nothing is checked before the folder is');
});

test('exits 1 when the API URL is not the Course37 API', { timeout: 30_000 }, async () => {
  const { code, output } = await runCli(['--yes', '--no-install', '--key', VALID_KEY, '--api-url', `${apiUrl}/elsewhere`, join(tmp, 'wrong-url')]);
  assert.equal(code, 1, output);
  assert.match(output, /is not the Course37 API \(GET \/v1\/org answered HTTP 404\)/);
});

test('goes on with a warning when Course37 cannot be reached (--yes)', { timeout: 30_000 }, async () => {
  const closed = createServer();
  await new Promise((resolve) => closed.listen(0, '127.0.0.1', resolve));
  const deadUrl = `http://127.0.0.1:${closed.address().port}`;
  await new Promise((resolve) => closed.close(resolve));

  const dir = join(tmp, 'offline');
  const { code, output } = await runCli(['--yes', '--no-install', '--key', VALID_KEY, '--api-url', deadUrl, dir]);
  assert.equal(code, 0, output);
  assert.match(output, /Could not check your key/);
  assert.match(output, /Continuing without checking it/);
  assert.match(output, /"Your own website": choose Headless/);
  assert.equal(parseEnv(await readFile(join(dir, '.env.local'), 'utf8')).NEXT_PUBLIC_C37_API_URL, deadUrl);
});

test('asks again after a wrong answer (answers piped in)', { timeout: 30_000 }, async () => {
  const dir = join(tmp, 'asked');
  const input = [dir, apiUrl, SECRET_KEY, BAD_KEY, VALID_KEY, 'https://www.acme-school.com/'].join('\n');
  const { code, output } = await runCli(['--no-install'], { input });
  assert.equal(code, 0, output);
  assert.match(output, /Project folder/);
  assert.match(output, /That is a secret key/);
  assert.match(output, /invalid_api_key/);
  assert.match(output, /Key accepted for Acme Academy/);
  assert.ok(!requests.some((r) => r.key === SECRET_KEY), 'the secret key was sent to the API');

  const env = parseEnv(await readFile(join(dir, '.env.local'), 'utf8'));
  assert.equal(env.NEXT_PUBLIC_C37_PUBLISHABLE_KEY, VALID_KEY);
  assert.equal(env.NEXT_PUBLIC_SITE_URL, 'https://www.acme-school.com');
});

test('asks for the API URL again when it is wrong or unreachable', { timeout: 30_000 }, async () => {
  const closed = createServer();
  await new Promise((resolve) => closed.listen(0, '127.0.0.1', resolve));
  const deadUrl = `http://127.0.0.1:${closed.address().port}`;
  await new Promise((resolve) => closed.close(resolve));

  const dir = join(tmp, 'url-retry');
  // folder, wrong URL, key -> "not the API" -> unreachable URL -> "continue anyway?" no -> right URL -> site URL (default)
  const input = `${[dir, `${apiUrl}/elsewhere`, VALID_KEY, deadUrl, 'n', apiUrl, ''].join('\n')}\n`;
  const { code, output } = await runCli(['--no-install'], { input });
  assert.equal(code, 0, output);
  assert.match(output, /is not the Course37 API/);
  assert.match(output, /Could not check your key/);
  assert.match(output, /Continue without checking the key\?/);
  assert.match(output, /Key accepted for Acme Academy/);

  const env = parseEnv(await readFile(join(dir, '.env.local'), 'utf8'));
  assert.equal(env.NEXT_PUBLIC_C37_API_URL, apiUrl);
  assert.equal(env.NEXT_PUBLIC_SITE_URL, 'http://localhost:3000');
});

test('stops with code 1 when piped input runs out', { timeout: 30_000 }, async () => {
  const { code, output } = await runCli(['--no-install'], { input: join(tmp, 'unfinished') });
  assert.equal(code, 1, output);
  assert.match(output, /No more input/);
});

test('Ctrl+C exits with code 130', { timeout: 30_000, skip: process.platform === 'win32' }, async () => {
  const child = spawn(process.execPath, [CLI], { cwd: tmp, env: { ...process.env, NO_COLOR: '1' } });
  const closed = new Promise((resolve) => child.on('close', resolve));
  let stdout = '';
  child.stdout.setEncoding('utf8');
  await new Promise((resolve) => {
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      if (stdout.includes('Project folder')) resolve();
    });
  });
  child.kill('SIGINT');
  assert.equal(await closed, 130);
  assert.match(stdout, /Cancelled/);
});

test('installs with the chosen package manager and reports failures', { timeout: 30_000, skip: process.platform === 'win32' }, async () => {
  // A stand-in pnpm on PATH: says how it was run, and fails when FAKE_PM_FAIL is set.
  const bin = join(tmp, 'fake-bin');
  await mkdir(bin);
  await writeFile(join(bin, 'pnpm'), '#!/bin/sh\necho "fake pnpm $* NODE_ENV=$NODE_ENV in $PWD"\n[ -z "$FAKE_PM_FAIL" ]\n', { mode: 0o755 });
  const path = `${bin}:${process.env.PATH}`;
  const args = (dir, pm = 'pnpm') => ['--yes', '--pm', pm, '--key', VALID_KEY, '--api-url', apiUrl, join(tmp, dir)];

  const installed = await runCli(args('installed'), { env: { PATH: path, NODE_ENV: 'production' } });
  assert.equal(installed.code, 0, installed.output);
  assert.match(installed.output, /fake pnpm install NODE_ENV=development in .*installed/);
  assert.doesNotMatch(installed.output, /^\s+pnpm install$/m, 'next steps skip the install that already ran');
  assert.match(installed.output, /^\s+pnpm run dev$/m);

  const failed = await runCli(args('install-failed'), { env: { PATH: path, FAKE_PM_FAIL: '1' } });
  assert.equal(failed.code, 1, failed.output);
  assert.match(failed.output, /Installing dependencies failed: pnpm install exited with code 1/);
  assert.match(failed.output, /^\s+pnpm install$/m);
  assert.ok(await exists(join(tmp, 'install-failed', 'package.json')), 'the site is kept');

  const missing = await runCli(args('no-package-manager', 'yarn'), { env: { PATH: bin } });
  assert.equal(missing.code, 1, missing.output);
  assert.match(missing.output, /yarn is not installed/);
});

test('--help and --version', { timeout: 30_000 }, async () => {
  const pkg = JSON.parse(await readFile(join(PACKAGE_ROOT, 'package.json'), 'utf8'));
  const version = await runCli(['--version']);
  assert.equal(version.code, 0);
  assert.equal(version.stdout.trim(), pkg.version);

  const help = await runCli(['--help']);
  assert.equal(help.code, 0);
  for (const option of ['--key', '--api-url', '--site-url', '--yes', '--no-install', '--pm', '--help', '--version']) {
    assert.ok(help.stdout.includes(option), `--help does not mention ${option}`);
  }
});

// Last: it creates template/, which the CLI prefers over the repository source.
test('prepack writes template/ with _gitignore, and new sites get .gitignore back', { timeout: 60_000 }, async () => {
  const pkg = JSON.parse(await readFile(join(PACKAGE_ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.prepack, 'node scripts/copy-template.mjs');
  const prepack = await exec(process.execPath, ['scripts/copy-template.mjs'], { cwd: PACKAGE_ROOT });
  assert.equal(prepack.code, 0, prepack.output);

  assert.ok(await exists(join(PACKED_TEMPLATE, '_gitignore')));
  assert.equal(await exists(join(PACKED_TEMPLATE, '.gitignore')), false);
  assert.ok(await exists(join(PACKED_TEMPLATE, 'package.json')));
  assert.ok(await exists(join(PACKED_TEMPLATE, '.env.example')));
  for (const name of ['node_modules', '.next', 'bun.lock', 'tsconfig.tsbuildinfo']) {
    assert.equal(await exists(join(PACKED_TEMPLATE, name)), false, `${name} should not be packed`);
  }

  const dir = join(tmp, 'from-package');
  const { code, output } = await runCli(['--yes', '--no-install', '--key', VALID_KEY, '--api-url', apiUrl, dir]);
  assert.equal(code, 0, output);
  assert.doesNotMatch(output, /Template: /, 'used the repository source instead of template/');
  assert.ok(await exists(join(dir, '.gitignore')));
  assert.equal(await exists(join(dir, '_gitignore')), false);
  assert.equal(
    await readFile(join(dir, '.gitignore'), 'utf8'),
    await readFile(join(SOURCE_TEMPLATE, '.gitignore'), 'utf8'),
  );
});
