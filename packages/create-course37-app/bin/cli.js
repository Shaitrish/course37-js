import { readFile, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, isAbsolute, join, relative, resolve } from 'node:path';
import { checkKey, keyKind, normalizeBaseUrl } from './api.js';
import { UsageError, parseArgs, usage } from './args.js';
import { detectPackageManager, installDependencies } from './install.js';
import { buildEnvLocal, checkTarget, toPackageName, writePackageJson } from './project.js';
import { PACKAGE_ROOT, RESTORED_NAMES, SOURCE_TEMPLATE_DIR, copyTemplate, findTemplateDir } from './template.js';
import { InputEnded, c, clean, createPrompter, log } from './ui.js';

const DEFAULT_DIR = 'my-course37-site';
const DEFAULT_API_URL = 'https://api.course37.com';
const DEFAULT_SITE_URL = 'http://localhost:3000';
/** Where the template's `dev` script serves the site. */
const DEV_URL = 'http://localhost:3000';
const DEVELOPER_API = 'Course37 admin → Integrations → Developer API';

const SECRET_KEY_REFUSAL = [
  'That is a secret key (sk_...). Secret keys must never go in a NEXT_PUBLIC_ variable:',
  "Next.js sends those to every visitor's browser. Use your publishable key (pk_...) here.",
  'If you like, add the secret key later as C37_SECRET_KEY in .env.local (server only, no',
  'NEXT_PUBLIC_ prefix): it gives the sign-in route its own rate-limit budget.',
].join('\n');

/** A problem the user can fix: printed without a stack trace, exit code 1. */
class Stop extends Error {}

/** Runs the CLI and resolves to its exit code. Ctrl+C exits straight away with 130. */
export async function main(argv) {
  let prompter = null;
  const cancel = () => {
    prompter?.close();
    console.log(`\n${c.red('✖')} Cancelled.`);
    process.exit(130);
  };
  process.on('SIGINT', cancel);

  // Created on the first question, so --yes never touches stdin.
  const prompts = () => (prompter ??= createPrompter({ onCancel: cancel }));
  const ui = {
    interactive: true,
    ask: (question, fallback) => prompts().ask(question, fallback),
    confirm: (question, yesByDefault) => prompts().confirm(question, yesByDefault),
  };

  try {
    const args = parseArgs(argv);
    const version = await readVersion();
    if (args.help) {
      console.log(usage(version));
      return 0;
    }
    if (args.version) {
      console.log(version);
      return 0;
    }
    ui.interactive = !args.yes;

    log.line(`${c.bold('create-course37-app')} ${c.dim(version)}`);
    log.line();

    const target = await chooseTarget(ui, args.dir);
    const givenApiUrl = await chooseUrl(ui, {
      given: args.apiUrl,
      question: 'Course37 API URL',
      fallback: DEFAULT_API_URL,
      api: true,
    });
    if (args.key === undefined && ui.interactive) log.info(c.dim(`Your publishable key is in ${DEVELOPER_API}.`));
    const givenKey = await chooseKey(ui, args.key);
    const { apiUrl, key, org } = await verifyKey(ui, givenApiUrl, givenKey, version);
    const siteUrl = await chooseUrl(ui, {
      given: args.siteUrl,
      question: "Your site's public URL",
      fallback: DEFAULT_SITE_URL,
    });

    // No more questions: the package manager gets the terminal.
    prompter?.close();
    prompter = null;

    log.line();
    await scaffold({ target, apiUrl, key, siteUrl });

    const pm = args.pm ?? detectPackageManager();
    let installProblem = null;
    if (args.noInstall) {
      log.info(c.dim('Skipped installing dependencies (--no-install).'));
    } else {
      log.line();
      log.line(`Installing dependencies with ${c.bold(pm)}...`);
      log.line();
      installProblem = await installDependencies(pm, target);
      if (installProblem) {
        log.line();
        log.error(
          `Installing dependencies failed: ${installProblem}.\n` +
            `Your site is ready in ${display(target)}. Fix the problem above, then run ${c.bold(`${pm} install`)} there.`,
        );
      }
    }

    printNextSteps({ target, pm, installed: !args.noInstall && !installProblem, org, siteUrl });
    return installProblem ? 1 : 0;
  } catch (error) {
    if (error instanceof UsageError) {
      log.error(`${error.message}\nRun create-course37-app --help to see the options.`);
      return 1;
    }
    if (error instanceof Stop) {
      log.error(error.message);
      return 1;
    }
    if (error instanceof InputEnded) {
      log.line();
      log.error('No more input to read. To run without questions, use --yes with --key pk_...');
      return 1;
    }
    throw error;
  } finally {
    prompter?.close();
    process.removeListener('SIGINT', cancel);
  }
}

async function chooseTarget(ui, given) {
  let dir = given;
  for (;;) {
    if (dir === undefined) dir = ui.interactive ? await ui.ask('Project folder', DEFAULT_DIR) : DEFAULT_DIR;
    const target = resolve(dir.replace(/^~(?=$|[\\/])/, homedir()));
    const problem = await checkTarget(target);
    if (!problem) return target;
    const message =
      problem === 'not-empty'
        ? `${display(target)} already exists and is not empty. Choose a new folder.`
        : `${display(target)} exists and is not a folder.`;
    if (!ui.interactive) throw new Stop(message);
    log.error(message);
    dir = undefined;
  }
}

async function chooseUrl(ui, { given, question, fallback, api = false }) {
  let raw = given;
  for (;;) {
    if (raw === undefined) raw = ui.interactive ? await ui.ask(question, fallback) : fallback;
    let url = normalizeBaseUrl(raw);
    if (url && api && /\/v1$/i.test(url)) {
      url = url.slice(0, -'/v1'.length);
      log.info(c.dim(`Using ${url} (the site adds /v1 itself).`));
    }
    if (url) return url;
    const message = `"${clean(raw)}" is not a web address. Use a full URL, like ${fallback}.`;
    if (!ui.interactive) throw new Stop(message);
    log.error(message);
    raw = undefined;
  }
}

async function chooseKey(ui, given) {
  let key = given;
  for (;;) {
    if (key === undefined) {
      if (!ui.interactive) throw new Stop(`Pass your publishable key with --key pk_... (find it in ${DEVELOPER_API}).`);
      key = await ui.ask('Publishable key (pk_live_... or pk_test_...)');
    }
    key = key.trim().replace(/^(['"])(.*)\1$/, '$2');
    const kind = keyKind(key);
    if (kind === 'publishable') return key;
    let message;
    if (kind === 'secret') message = SECRET_KEY_REFUSAL;
    else if (key) message = `That is not a publishable key. Publishable keys start with pk_live_ or pk_test_ (${DEVELOPER_API}).`;
    else message = `A publishable key is required. Find it in ${DEVELOPER_API}.`;
    if (!ui.interactive) throw new Stop(message);
    log.error(message);
    key = undefined;
  }
}

/** Check the key with Course37 until it works, or the user chooses to go on without checking. */
async function verifyKey(ui, apiUrl, key, version) {
  for (;;) {
    log.info(c.dim(`Checking your key with ${apiUrl}...`));
    const result = await checkKey(apiUrl, key, { userAgent: `create-course37-app/${version}` });

    if (result.status === 'ok') {
      reportOrganization(result.org);
      return { apiUrl, key, org: result.org };
    }

    if (result.status === 'rejected') {
      const message = `Course37 did not accept this key: ${c.bold(clean(result.code))}\n${clean(result.message)}`;
      if (!ui.interactive) throw new Stop(message);
      log.error(message);
      key = await chooseKey(ui);
    } else if (result.status === 'not-api') {
      const message = `${apiUrl} is not the Course37 API (GET /v1/org answered HTTP ${result.httpStatus}). Check the API URL.`;
      if (!ui.interactive) throw new Stop(message);
      log.error(message);
      apiUrl = await chooseUrl(ui, { question: 'Course37 API URL', fallback: DEFAULT_API_URL, api: true });
    } else {
      log.warn(`Could not check your key: ${clean(result.reason)}.`);
      if (!ui.interactive) {
        log.warn('Continuing without checking it (--yes). If your site shows no courses, check the\nAPI URL and key in .env.local.');
        return { apiUrl, key, org: null };
      }
      if (await ui.confirm('Continue without checking the key?')) return { apiUrl, key, org: null };
      apiUrl = await chooseUrl(ui, { question: 'Course37 API URL (Enter to try again)', fallback: apiUrl, api: true });
    }
  }
}

function reportOrganization(org) {
  const name = clean(org.name) || clean(org.slug) || 'your organization';
  log.done(`Key accepted for ${c.bold(name)}`);
  if (org.studentPortalUrl) log.info(`Course37 student site: ${c.cyan(clean(org.studentPortalUrl))}`);
  if (org.mode !== 'HEADLESS') {
    const mode = clean(org.mode);
    log.warn(
      `${name} is not in Headless mode${mode ? ` (it is ${mode})` : ''}. Catalog pages will work, but student\n` +
        `sign-in and the student area need it: ${DEVELOPER_API} →\n"Your own website" → Headless.`,
    );
  }
  log.info(c.dim(`Add your site's address to "Allowed websites" in ${DEVELOPER_API}\n(and ${DEV_URL} while you build).`));
}

async function scaffold({ target, apiUrl, key, siteUrl }) {
  const templateDir = await findTemplateDir();
  if (!templateDir) throw new Stop('The site template is missing from create-course37-app. Reinstall it and try again.');

  const newFolder = !(await exists(target));
  try {
    const files = await copyTemplate(templateDir, target, RESTORED_NAMES);
    const unresolved = await writePackageJson(target, toPackageName(basename(target)));
    const example = await readFile(join(target, '.env.example'), 'utf8').catch(() => '');
    const env = buildEnvLocal(example, {
      NEXT_PUBLIC_C37_API_URL: apiUrl,
      NEXT_PUBLIC_C37_PUBLISHABLE_KEY: key,
      NEXT_PUBLIC_SITE_URL: siteUrl,
    });
    await writeFile(join(target, '.env.local'), env);

    log.done(`Created ${c.bold(display(target))} from the Course37 template (${files} files)`);
    log.info(c.dim('Your settings are in .env.local.'));
    if (templateDir === SOURCE_TEMPLATE_DIR) log.info(c.dim(`Template: ${templateDir}`));
    if (unresolved.length) {
      log.warn(`package.json still points at local folders: ${unresolved.join(', ')}.\nReplace them with versions from npm before installing.`);
    }
  } catch (error) {
    if (newFolder) await rm(target, { recursive: true, force: true }).catch(() => {});
    throw new Stop(`Could not create the site: ${error.message}`);
  }
}

function printNextSteps({ target, pm, installed, org, siteUrl }) {
  const command = (text) => log.line(`  ${c.cyan(text)}`);

  log.line();
  log.line(c.bold('Next steps'));
  if (target !== process.cwd()) command(`cd ${shellQuote(display(target))}`);
  if (!installed) command(`${pm} install`);
  command(`${pm} run dev`);
  log.line(`  Then open ${c.cyan(DEV_URL)}`);

  log.line();
  log.line(c.bold('In Course37 admin'));
  if (org?.mode === 'HEADLESS') {
    log.line(`  ${c.green('✔')} Integrations → Developer API → "Your own website" is already Headless`);
  } else {
    log.line('  • Integrations → Developer API → "Your own website": choose Headless,\n    so students can sign in and learn on your site');
  }
  const origins = [...new Set([DEV_URL, new URL(siteUrl).origin])];
  log.line(`  • Same page → "Allowed websites": add ${origins.join(' and ')}`);
  log.line('  • Website Editor: publish your home page (its slug must be "home")');

  log.line();
  log.line(c.bold('Make it yours'));
  for (const [path, what] of [
    ['app/globals.css', 'design tokens: colours, fonts, corner radius'],
    ['components/', 'header, footer, sections and other site pieces'],
    ['app/', 'pages'],
  ]) {
    log.line(`  ${c.cyan(path.padEnd(17))}${what}`);
  }
  log.line();
}

async function readVersion() {
  const pkg = JSON.parse(await readFile(join(PACKAGE_ROOT, 'package.json'), 'utf8'));
  return pkg.version;
}

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/** A path relative to where the command ran when it is inside it, else the full path. */
function display(path) {
  const rel = relative(process.cwd(), path);
  return rel && !rel.startsWith('..') && !isAbsolute(rel) ? rel : path;
}

function shellQuote(text) {
  if (/^[\w@%+=:,./\\-]+$/.test(text)) return text;
  return process.platform === 'win32' ? `"${text}"` : `'${text.replace(/'/g, `'\\''`)}'`;
}
