import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const isWindows = process.platform === 'win32';
const binary = [
  join(root, 'node_modules', `@esbuild/${process.platform}-${process.arch}`, isWindows ? 'esbuild.exe' : join('bin', 'esbuild')),
  join(root, 'node_modules', '.bin', isWindows ? 'esbuild.cmd' : 'esbuild'),
].find((candidate) => existsSync(candidate));

if (!binary) {
  console.error('[test] esbuild no encontrado. Ejecute "npm ci".');
  process.exit(1);
}

const build = spawnSync(
  binary,
  [
    'tests/test-entry.ts',
    '--bundle',
    '--format=esm',
    '--platform=node',
    '--target=node20',
    '--outfile=tests/build/test-entry.mjs',
    '--log-level=warning',
  ],
  { cwd: root, stdio: 'inherit' },
);
if (build.status !== 0) process.exit(build.status ?? 1);

// The DSH file sandbox blocks the child processes that `node --test` spawns
// per file, so the suite is loaded in-process. Node's test runner still runs
// every registered test and sets a failing exit code when needed.
for (const file of ['tests/domain.test.mjs', 'tests/store.test.mjs', 'tests/templates.test.mjs', 'tests/accessibility.test.mjs']) {
  await import(pathToFileURL(join(root, file)).href);
}
