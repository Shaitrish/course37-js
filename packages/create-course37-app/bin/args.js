import { PACKAGE_MANAGERS } from './install.js';

/** A command line we cannot use: printed with a pointer to --help. */
export class UsageError extends Error {}

const VALUE_OPTIONS = new Map([
  ['--key', 'key'],
  ['--api-url', 'apiUrl'],
  ['--site-url', 'siteUrl'],
  ['--pm', 'pm'],
]);

const FLAGS = new Map([
  ['--yes', 'yes'],
  ['-y', 'yes'],
  ['--no-install', 'noInstall'],
  ['--help', 'help'],
  ['-h', 'help'],
  ['--version', 'version'],
  ['-v', 'version'],
]);

/** Options from argv (without node and the script). Values may be given as `--key value` or `--key=value`. */
export function parseArgs(argv) {
  const options = {
    dir: undefined,
    key: undefined,
    apiUrl: undefined,
    siteUrl: undefined,
    pm: undefined,
    yes: false,
    noInstall: false,
    help: false,
    version: false,
  };
  const positionals = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--') {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (!arg.startsWith('-') || arg === '-') {
      positionals.push(arg);
      continue;
    }
    const eq = arg.indexOf('=');
    const name = eq === -1 ? arg : arg.slice(0, eq);
    if (VALUE_OPTIONS.has(name)) {
      const value = eq === -1 ? argv[++i] : arg.slice(eq + 1);
      if (!value || (eq === -1 && value.startsWith('-'))) throw new UsageError(`${name} needs a value.`);
      options[VALUE_OPTIONS.get(name)] = value;
    } else if (FLAGS.has(name) && eq === -1) {
      options[FLAGS.get(name)] = true;
    } else {
      throw new UsageError(`Unknown option ${arg}.`);
    }
  }

  if (positionals.length > 1) throw new UsageError(`Give one folder, not ${positionals.length}: ${positionals.join(' ')}.`);
  [options.dir] = positionals;
  if (options.pm !== undefined && !PACKAGE_MANAGERS.includes(options.pm)) {
    throw new UsageError(`--pm must be one of ${PACKAGE_MANAGERS.join(', ')}.`);
  }
  return options;
}

export function usage(version) {
  return `create-course37-app ${version}

Create your school's student website, connected to Course37 through its /v1 API.

Usage:
  npx create-course37-app [dir] [options]

Arguments:
  dir                  Folder to create (default: my-course37-site). It must be new or empty.

Options:
  --key <pk_...>       Your publishable key (Course37 admin -> Integrations -> Developer API)
  --api-url <url>      Course37 API URL (default: https://api.course37.com)
  --site-url <url>     Your site's public address (default: http://localhost:3000)
  --pm <name>          Install with npm, pnpm, yarn or bun (default: the one running this)
  --no-install         Don't install dependencies
  -y, --yes            Don't ask questions: use the options given and the defaults (needs --key)
  -h, --help           Show this help
  -v, --version        Show the version

Examples:
  npx create-course37-app my-school-site
  npx create-course37-app my-school-site --yes --key pk_live_... --site-url https://www.my-school.com`;
}
