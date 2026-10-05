import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = String(Number(process.env.PORT || 3000));
const hostname = '0.0.0.0';
const buildIdPath = path.join(root, '.next', 'BUILD_ID');

function hasSuccessfulBuild() {
  if (!existsSync(buildIdPath)) return false;
  try {
    return readFileSync(buildIdPath, 'utf8').trim().length > 0;
  } catch {
    return false;
  }
}

if (!hasSuccessfulBuild()) {
  console.error(
    'Next.js build is missing or incomplete (.next/BUILD_ID). Migrations were not run and Next.js was not started.',
  );
  process.exit(1);
}

console.log('Next.js build found');

function runNode(script, args) {
  return spawn(process.execPath, [script, ...args], {
    cwd: root,
    stdio: 'inherit',
  });
}

function waitForExit(child, label) {
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${label} failed (${signal || code})`));
    });
  });
}

console.log('Running prisma migrate deploy');

const migrate = runNode(path.join(root, 'node_modules/prisma/build/index.js'), [
  'migrate',
  'deploy',
]);

const stopMigrate = () => {
  if (!migrate.killed) migrate.kill('SIGTERM');
};
process.once('SIGTERM', stopMigrate);
process.once('SIGINT', stopMigrate);

try {
  await waitForExit(migrate, 'prisma migrate deploy');
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  console.error('Migrations did not finish, so Next.js was not started.');
  process.exit(1);
}

process.off('SIGTERM', stopMigrate);
process.off('SIGINT', stopMigrate);

console.log('Migrations finished. Starting Next.js');

const next = runNode(path.join(root, 'node_modules/next/dist/bin/next'), [
  'start',
  '-H',
  hostname,
  '-p',
  port,
]);

const stopNext = (signal) => {
  if (!next.killed) next.kill(signal);
};
process.on('SIGTERM', () => stopNext('SIGTERM'));
process.on('SIGINT', () => stopNext('SIGINT'));

next.on('error', (error) => {
  console.error(error);
  process.exit(1);
});

next.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
