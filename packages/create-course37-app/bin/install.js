import { spawn } from 'node:child_process';

export const PACKAGE_MANAGERS = ['npm', 'pnpm', 'yarn', 'bun'];

/**
 * The package manager that started this CLI (npx, pnpm create, yarn create,
 * bun create all set npm_config_user_agent), else npm.
 */
export function detectPackageManager(userAgent = process.env.npm_config_user_agent) {
  const name = String(userAgent ?? '').split(' ')[0].split('/')[0];
  return PACKAGE_MANAGERS.includes(name) ? name : 'npm';
}

/** `<pm> install` in `cwd`, output streamed. Resolves to null on success, else what went wrong. */
export function installDependencies(pm, cwd) {
  return new Promise((resolve) => {
    const child = spawn(pm, ['install'], {
      cwd,
      stdio: 'inherit',
      // npm, pnpm and yarn are .cmd scripts on Windows, which only run through a shell.
      shell: process.platform === 'win32',
      // NODE_ENV=production would skip devDependencies (TypeScript, Tailwind) and break `dev`.
      env: { ...process.env, NODE_ENV: 'development' },
    });
    child.on('error', (error) => {
      resolve(error.code === 'ENOENT' ? `${pm} is not installed (or not on your PATH)` : error.message);
    });
    child.on('close', (code, signal) => {
      if (code === 0) resolve(null);
      else resolve(signal ? `${pm} install was stopped (${signal})` : `${pm} install exited with code ${code}`);
    });
  });
}
