import { access, copyFile, mkdir, readdir, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** This package's root folder (the one holding its package.json). */
export const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The template inside the published package, written by `prepack` (scripts/copy-template.mjs). */
export const PACKED_TEMPLATE_DIR = join(PACKAGE_ROOT, 'template');

/** The template's source in this repository (templates/next-student-site), used when running from a checkout. */
export const SOURCE_TEMPLATE_DIR = resolve(PACKAGE_ROOT, '..', '..', 'templates', 'next-student-site');

/**
 * Never copied into a new site: installs, build output, local env files,
 * lockfiles (the template's lockfile pins its local file: dependencies) and
 * .npmrc (install-links for those file: dependencies inside this repository; npm
 * also leaves .npmrc out of published packages, so skipping it keeps both
 * template sources alike).
 */
const SKIPPED_NAMES = new Set([
  'node_modules',
  '.next',
  'out',
  '.git',
  '.vercel',
  '.turbo',
  'bun.lock',
  'bun.lockb',
  'package-lock.json',
  'npm-shrinkwrap.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  '.npmrc',
  '.env',
  '.env.local',
  'next-env.d.ts',
  'c37.snapshot.json',
  '.DS_Store',
]);

/** True for files and folders that stay out of a new site (matched by name, at any depth). */
export function isSkipped(name) {
  return SKIPPED_NAMES.has(name) || name.endsWith('.tsbuildinfo') || /^\.env\..+\.local$/.test(name);
}

/** npm drops .gitignore files from published packages, so the packed template stores them as _gitignore. */
export const PACKED_NAMES = new Map([['.gitignore', '_gitignore']]);

/** ...and a new site gets them back. */
export const RESTORED_NAMES = new Map([['_gitignore', '.gitignore']]);

/**
 * Copy a template folder into `to`, leaving out skipped files and renaming
 * files found in `renames` (at any depth). Returns the number of files copied.
 */
export async function copyTemplate(from, to, renames = new Map()) {
  let files = 0;

  async function copyFolder(source, destination) {
    await mkdir(destination, { recursive: true });
    for (const entry of await readdir(source, { withFileTypes: true })) {
      if (isSkipped(entry.name)) continue;
      const sourcePath = join(source, entry.name);
      const destinationPath = join(destination, renames.get(entry.name) ?? entry.name);
      if (entry.isDirectory()) {
        await copyFolder(sourcePath, destinationPath);
      } else if (entry.isFile() || (entry.isSymbolicLink() && (await isFile(sourcePath)))) {
        await copyFile(sourcePath, destinationPath);
        files += 1;
      }
    }
  }

  await copyFolder(from, to);
  return files;
}

/** The packed template when installed from npm, otherwise this repository's source; null when neither exists. */
export async function findTemplateDir() {
  for (const dir of [PACKED_TEMPLATE_DIR, SOURCE_TEMPLATE_DIR]) {
    try {
      await access(join(dir, 'package.json'));
      return dir;
    } catch {
      // try the next one
    }
  }
  return null;
}

async function isFile(path) {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}
