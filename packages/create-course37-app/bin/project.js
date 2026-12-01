import { readFileSync } from 'node:fs';
import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { PACKAGE_ROOT } from './template.js';

/**
 * Packages of this repository that the template links with file: (see
 * templates/next-student-site/package.json), and where they live next to this one.
 */
const SIBLING_PACKAGES = new Map([['@course37/sdk', resolve(PACKAGE_ROOT, '..', 'sdk')]]);

/** "^<version>" of a sibling package, or null when it is not next to this one (an npm install). */
export function npmVersionOf(dep) {
  const dir = SIBLING_PACKAGES.get(dep);
  if (!dir) return null;
  try {
    return `^${JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version}`;
  } catch {
    return null;
  }
}

/**
 * Point the template's local (file:) dependencies at their npm versions.
 * Returns the ones it could not resolve, which would not install elsewhere.
 */
export function resolveLocalDependencies(pkg) {
  const unresolved = [];
  for (const field of DEPENDENCY_FIELDS) {
    const deps = pkg[field];
    if (!deps || typeof deps !== 'object') continue;
    for (const [dep, spec] of Object.entries(deps)) {
      if (typeof spec !== 'string' || !LOCAL_SPEC.test(spec)) continue;
      const version = npmVersionOf(dep);
      if (version) deps[dep] = version;
      else unresolved.push(`${dep} (${spec})`);
    }
  }
  return unresolved;
}

const LOCAL_SPEC = /^(file|link|workspace|portal):/;
const DEPENDENCY_FIELDS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];

/** A valid npm package name from a folder name: "My School Site" -> "my-school-site". */
export function toPackageName(folderName) {
  const name = String(folderName)
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[._-]+/, '')
    .slice(0, 214)
    .replace(/[._-]+$/, '');
  return name && name !== 'node_modules' && name !== 'favicon.ico' ? name : 'course37-site';
}

/** What a new folder may already hold: an empty git repository and OS clutter. */
const ALLOWED_IN_TARGET = new Set(['.git', '.DS_Store', 'Thumbs.db']);

/** null when `dir` can take a new site (it is missing or empty), else 'not-a-folder' or 'not-empty'. */
export async function checkTarget(dir) {
  let info;
  try {
    info = await stat(dir);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    if (error.code === 'ENOTDIR') return 'not-a-folder';
    throw error;
  }
  if (!info.isDirectory()) return 'not-a-folder';
  const entries = await readdir(dir);
  return entries.some((name) => !ALLOWED_IN_TARGET.has(name)) ? 'not-empty' : null;
}

/**
 * Name the new site after its folder, keep it private, and point the Course37
 * packages at npm instead of this repository's folders. Returns any other
 * local dependencies, which would not install anywhere else.
 */
export async function writePackageJson(projectDir, name) {
  const file = join(projectDir, 'package.json');
  const pkg = JSON.parse(await readFile(file, 'utf8'));
  pkg.name = name;
  pkg.private = true;
  const unresolved = resolveLocalDependencies(pkg);
  await writeFile(file, `${JSON.stringify(pkg, null, 2)}\n`);
  return unresolved;
}

/** The variables every site needs, with the comment used when .env.example does not have one. */
const ENV_VARIABLES = [
  ['NEXT_PUBLIC_C37_API_URL', "Your organization's Course37 API (Course37 admin -> Integrations -> Developer API)."],
  ['NEXT_PUBLIC_C37_PUBLISHABLE_KEY', 'Publishable key (pk_...). Safe in the browser; works only on your "Allowed websites".'],
  ['NEXT_PUBLIC_SITE_URL', "This site's public address (used for SEO links)."],
  ['C37_REVALIDATE_SECONDS', 'How often (seconds) pages re-read your catalog and website from Course37.', '60'],
];

const SECRET_KEY_HINT = [
  '# Optional, server only: a secret key (sk_...) gives student sign-in its own',
  '# rate-limit budget. Never put it in a NEXT_PUBLIC_ variable.',
  '# C37_SECRET_KEY=',
];

const ASSIGNMENT = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/;

/**
 * .env.local from the template's .env.example: the same variables and
 * comments, with this site's values filled in. Variables the example lacks
 * are added, each with a comment line above it.
 */
export function buildEnvLocal(example, values) {
  const lines = [];
  const seen = new Set();

  for (const line of String(example ?? '').split(/\r?\n/)) {
    const match = ASSIGNMENT.exec(line);
    if (match) seen.add(match[1]);
    lines.push(match && Object.hasOwn(values, match[1]) ? `${match[1]}=${values[match[1]]}` : line);
  }
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();

  for (const [name, comment, fallback] of ENV_VARIABLES) {
    if (!seen.has(name)) lines.push(`# ${comment}`, `${name}=${values[name] ?? fallback ?? ''}`);
  }
  if (!seen.has('C37_SECRET_KEY') && !lines.some((line) => line.includes('C37_SECRET_KEY'))) {
    lines.push('', ...SECRET_KEY_HINT);
  }
  return `${lines.join('\n')}\n`;
}
