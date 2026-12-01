import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { keyKind, normalizeBaseUrl } from '../bin/api.js';
import { UsageError, parseArgs } from '../bin/args.js';
import { detectPackageManager } from '../bin/install.js';
import { buildEnvLocal, checkTarget, toPackageName } from '../bin/project.js';
import { PACKED_NAMES, RESTORED_NAMES, copyTemplate } from '../bin/template.js';

let tmp;
before(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'create-course37-app-unit-'));
});
after(async () => {
  await rm(tmp, { recursive: true, force: true });
});

async function listFiles(dir, prefix = '') {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...(await listFiles(join(dir, entry.name), path)));
    else files.push(path);
  }
  return files.sort();
}

test('toPackageName turns a folder name into a valid npm name', () => {
  assert.equal(toPackageName('my-course37-site'), 'my-course37-site');
  assert.equal(toPackageName('My School Site'), 'my-school-site');
  assert.equal(toPackageName('.hidden__Site!!'), 'hidden__site');
  assert.equal(toPackageName('--a  b--'), 'a-b');
  assert.equal(toPackageName('আমার স্কুল'), 'course37-site');
  assert.equal(toPackageName('node_modules'), 'course37-site');
  assert.equal(toPackageName(''), 'course37-site');
  assert.equal(toPackageName('a'.repeat(300)).length, 214);
});

test('keyKind accepts publishable keys and spots secret ones', () => {
  assert.equal(keyKind(`pk_live_${'a'.repeat(20)}`), 'publishable');
  assert.equal(keyKind(`pk_test_${'Ab9_-'.repeat(9)}`), 'publishable');
  assert.equal(keyKind(`pk_test_${'a'.repeat(19)}`), 'invalid');
  assert.equal(keyKind(`pk_prod_${'a'.repeat(43)}`), 'invalid');
  assert.equal(keyKind(`pk_live_${'a'.repeat(30)}!`), 'invalid');
  assert.equal(keyKind(''), 'invalid');
  assert.equal(keyKind(`sk_live_${'a'.repeat(43)}`), 'secret');
  assert.equal(keyKind('sk_anything'), 'secret');
});

test('normalizeBaseUrl keeps http(s) base URLs and drops trailing slashes', () => {
  assert.equal(normalizeBaseUrl('https://api.course37.com/'), 'https://api.course37.com');
  assert.equal(normalizeBaseUrl(' http://localhost:5151// '), 'http://localhost:5151');
  assert.equal(normalizeBaseUrl('https://example.com/api/'), 'https://example.com/api');
  assert.equal(normalizeBaseUrl('api.course37.com'), null);
  assert.equal(normalizeBaseUrl('ftp://example.com'), null);
  assert.equal(normalizeBaseUrl('https://example.com/?a=1'), null);
  assert.equal(normalizeBaseUrl('https://user:pass@example.com'), null);
});

test('parseArgs reads flags, values and the folder', () => {
  assert.deepEqual(parseArgs(['site', '--key', 'pk_x', '--api-url=http://x', '-y', '--no-install', '--pm', 'pnpm']), {
    dir: 'site',
    key: 'pk_x',
    apiUrl: 'http://x',
    siteUrl: undefined,
    pm: 'pnpm',
    yes: true,
    noInstall: true,
    help: false,
    version: false,
  });
  assert.equal(parseArgs(['--site-url', 'https://a.com', 'dir']).siteUrl, 'https://a.com');
  assert.equal(parseArgs(['-h']).help, true);
  assert.equal(parseArgs(['-v']).version, true);
  assert.equal(parseArgs(['--', '-odd-folder']).dir, '-odd-folder');
  assert.equal(parseArgs([]).dir, undefined);

  assert.throws(() => parseArgs(['--key']), UsageError);
  assert.throws(() => parseArgs(['--key', '--yes']), UsageError);
  assert.throws(() => parseArgs(['--key=']), UsageError);
  assert.throws(() => parseArgs(['--nope']), UsageError);
  assert.throws(() => parseArgs(['--yes=1']), UsageError);
  assert.throws(() => parseArgs(['one', 'two']), UsageError);
  assert.throws(() => parseArgs(['--pm', 'deno']), UsageError);
});

test('detectPackageManager reads npm_config_user_agent', () => {
  assert.equal(detectPackageManager('npm/10.9.0 node/v22.11.0 linux x64 workspaces/false'), 'npm');
  assert.equal(detectPackageManager('pnpm/9.12.0 npm/? node/v20.18.0 linux x64'), 'pnpm');
  assert.equal(detectPackageManager('yarn/1.22.22 npm/? node/v20.18.0 darwin arm64'), 'yarn');
  assert.equal(detectPackageManager('bun/1.3.0 npm/? node/v24.3.0 linux x64'), 'bun');
  assert.equal(detectPackageManager('deno/2.1.0'), 'npm');
  assert.equal(detectPackageManager(''), 'npm');
});

test('buildEnvLocal fills in .env.example and adds what it lacks', () => {
  const example = [
    '# The API.',
    'NEXT_PUBLIC_C37_API_URL=https://api.course37.com',
    '# The key.',
    'NEXT_PUBLIC_C37_PUBLISHABLE_KEY=pk_live_xxx',
    '# Something new in the template.',
    'EXTRA_SETTING=1',
    '',
  ].join('\n');
  const env = buildEnvLocal(example, {
    NEXT_PUBLIC_C37_API_URL: 'http://localhost:5151',
    NEXT_PUBLIC_C37_PUBLISHABLE_KEY: 'pk_test_abc',
    NEXT_PUBLIC_SITE_URL: 'https://school.com',
  });
  const lines = env.split('\n');
  assert.equal(lines[0], '# The API.');
  assert.equal(lines[1], 'NEXT_PUBLIC_C37_API_URL=http://localhost:5151');
  assert.equal(lines[3], 'NEXT_PUBLIC_C37_PUBLISHABLE_KEY=pk_test_abc');
  assert.ok(lines.includes('EXTRA_SETTING=1'));
  assert.ok(lines.includes('NEXT_PUBLIC_SITE_URL=https://school.com'));
  assert.ok(lines.includes('C37_REVALIDATE_SECONDS=60'));
  assert.ok(lines.includes('# C37_SECRET_KEY='));
  assert.ok(env.endsWith('\n'));
  lines.forEach((line, i) => {
    if (/^[A-Z][A-Z0-9_]*=/.test(line)) assert.match(lines[i - 1], /^#/, `no comment above ${line}`);
  });

  const fromNothing = buildEnvLocal('', { NEXT_PUBLIC_C37_API_URL: 'a', NEXT_PUBLIC_C37_PUBLISHABLE_KEY: 'b', NEXT_PUBLIC_SITE_URL: 'c' });
  const assignments = fromNothing.split('\n').filter((line) => /^[A-Z][A-Z0-9_]*=/.test(line));
  assert.deepEqual(assignments, [
    'NEXT_PUBLIC_C37_API_URL=a',
    'NEXT_PUBLIC_C37_PUBLISHABLE_KEY=b',
    'NEXT_PUBLIC_SITE_URL=c',
    'C37_REVALIDATE_SECONDS=60',
  ]);
  assert.match(fromNothing, /^# /);
});

test('checkTarget allows a missing or empty folder only', async () => {
  const root = join(tmp, 'targets');
  await mkdir(join(root, 'fresh-repo', '.git'), { recursive: true });
  await mkdir(join(root, 'empty'), { recursive: true });
  await writeFile(join(root, 'file.txt'), 'x');

  assert.equal(await checkTarget(join(root, 'missing')), null);
  assert.equal(await checkTarget(join(root, 'empty')), null);
  assert.equal(await checkTarget(join(root, 'fresh-repo')), null);
  assert.equal(await checkTarget(join(root, 'file.txt')), 'not-a-folder');
  assert.equal(await checkTarget(join(root, 'file.txt', 'inside')), 'not-a-folder');
  assert.equal(await checkTarget(root), 'not-empty');
});

test('copyTemplate skips installs, builds, lockfiles and local env files, and renames .gitignore both ways', async () => {
  const source = join(tmp, 'template-src');
  const kept = ['package.json', '.gitignore', '.env.example', '.env.production', 'app/page.tsx', 'app/.gitignore'];
  const skipped = [
    'node_modules/pkg/index.js',
    'app/node_modules/nested.js',
    '.next/cache.txt',
    'out/index.html',
    '.git/HEAD',
    '.vercel/project.json',
    'bun.lock',
    'bun.lockb',
    'package-lock.json',
    'pnpm-lock.yaml',
    'yarn.lock',
    '.npmrc',
    '.env',
    '.env.local',
    '.env.development.local',
    'next-env.d.ts',
    'tsconfig.tsbuildinfo',
    'c37.snapshot.json',
    '.DS_Store',
  ];
  for (const file of [...kept, ...skipped]) {
    await mkdir(join(source, file, '..'), { recursive: true });
    await writeFile(join(source, file), file);
  }
  await mkdir(join(source, 'public'));

  const packed = join(tmp, 'template-packed');
  assert.equal(await copyTemplate(source, packed, PACKED_NAMES), kept.length);
  assert.deepEqual(await listFiles(packed), ['.env.example', '.env.production', '_gitignore', 'app/_gitignore', 'app/page.tsx', 'package.json']);
  assert.deepEqual(await readdir(join(packed, 'public')), [], 'empty folders are kept');

  const site = join(tmp, 'template-site');
  await copyTemplate(packed, site, RESTORED_NAMES);
  assert.deepEqual(await listFiles(site), ['.env.example', '.env.production', '.gitignore', 'app/.gitignore', 'app/page.tsx', 'package.json']);
});
