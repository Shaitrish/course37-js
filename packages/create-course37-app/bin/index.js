#!/usr/bin/env node

// Checked before the CLI loads, so an old Node.js gets a clear message instead of an import error.
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 18 || (major === 18 && minor < 17)) {
  console.error(`create-course37-app needs Node.js 18.17 or newer. You have ${process.version}.`);
  process.exit(1);
}

const { main } = await import('./cli.js');
try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
