/**
 * prepack: copy the Next.js template into template/ so it ships inside the npm
 * package. npm drops .gitignore files from packages, so they are stored as
 * _gitignore; the CLI renames them back in each new site.
 */
import { access, readFile, rm, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { resolveLocalDependencies } from '../bin/project.js';
import { PACKAGE_ROOT, PACKED_NAMES, PACKED_TEMPLATE_DIR, SOURCE_TEMPLATE_DIR, copyTemplate } from '../bin/template.js';

try {
  await access(join(SOURCE_TEMPLATE_DIR, 'package.json'));
} catch {
  console.error(`copy-template: no template at ${SOURCE_TEMPLATE_DIR}. Run this inside the course37-js repository.`);
  process.exit(1);
}

await rm(PACKED_TEMPLATE_DIR, { recursive: true, force: true });
const files = await copyTemplate(SOURCE_TEMPLATE_DIR, PACKED_TEMPLATE_DIR, PACKED_NAMES);

// The published template must not point at this repository's folders.
const manifest = join(PACKED_TEMPLATE_DIR, 'package.json');
const pkg = JSON.parse(await readFile(manifest, 'utf8'));
const unresolved = resolveLocalDependencies(pkg);
if (unresolved.length) {
  console.error(`copy-template: no npm version for ${unresolved.join(', ')}`);
  process.exit(1);
}
await writeFile(manifest, `${JSON.stringify(pkg, null, 2)}\n`);
console.log(`copy-template: copied ${files} files from ${relative(PACKAGE_ROOT, SOURCE_TEMPLATE_DIR)} to template/`);
