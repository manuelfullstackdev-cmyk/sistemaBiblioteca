import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateTemplates } from './templates.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const templates = generateTemplates(root);
console.log(`[build] ${templates.count} plantillas → ${templates.output}`);
const isWindows = process.platform === 'win32';
const esbuildPackage = `@esbuild/${process.platform}-${process.arch}`;
const candidates = [
  join(root, 'node_modules', esbuildPackage, isWindows ? 'esbuild.exe' : join('bin', 'esbuild')),
  join(root, 'node_modules', '.bin', isWindows ? 'esbuild.cmd' : 'esbuild'),
];
const binary = candidates.find((candidate) => existsSync(candidate));

if (!binary) {
  console.error(`[build] esbuild no encontrado. Ejecute "npm ci" (paquete ${esbuildPackage}).`);
  process.exit(1);
}

mkdirSync(join(root, 'assets', 'css'), { recursive: true });
mkdirSync(join(root, 'dist', 'vendor'), { recursive: true });

const result = spawnSync(
  binary,
  [
    'src/main.ts',
    '--bundle',
    '--format=iife',
    '--target=es2020',
    '--platform=browser',
    '--outfile=dist/app.js',
    '--legal-comments=none',
    '--log-level=warning',
    '--minify',
    '--define:process.env.NODE_ENV="production"',
  ],
  { cwd: root, stdio: 'inherit' },
);

if (result.status !== 0) {
  console.error('[build] esbuild falló.');
  process.exit(result.status ?? 1);
}

copyFileSync(join(root, 'node_modules', 'bootstrap', 'dist', 'css', 'bootstrap.min.css'), join(root, 'dist', 'vendor', 'bootstrap.min.css'));
copyFileSync(join(root, 'node_modules', 'bootstrap', 'dist', 'js', 'bootstrap.bundle.min.js'), join(root, 'dist', 'vendor', 'bootstrap.bundle.min.js'));
copyFileSync(join(root, 'src', 'styles', 'app.css'), join(root, 'assets', 'css', 'app.css'));
console.log('[build] dist/app.js, assets/css/app.css y dist/vendor actualizados.');
