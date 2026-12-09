import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const viewsDir = join('src', 'views');
const modulesDir = join('src', 'ui');
const errors = [];
const warnings = [];

function walk(dir, acc = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

const viewFiles = walk(viewsDir).filter((file) => file.endsWith('.html'));
const viewNames = new Map(viewFiles.map((file) => [relative(viewsDir, file).split(sep).join('/').replace(/\.html$/, ''), file]));
const moduleFiles = walk(modulesDir).filter((file) => file.endsWith('.ts') && !file.includes('generated'));

const tplRefs = new Set();
const includes = new Map();
const htmlInTs = [];

for (const file of moduleFiles) {
  const text = readFileSync(file, 'utf8');
  for (const match of text.matchAll(/\btpl\(\s*['"]([^'"]+)['"]/g)) tplRefs.add(match[1]);
  const lines = text.split('\n');
  lines.forEach((line, index) => {
    if (/\+\s*['"`]\s*</.test(line) || /['"]\s*<[^'"]*['"]\s*\+/.test(line)) {
      htmlInTs.push(`${file}:${index + 1}`);
    }
  });
  if (lines.length > 800) errors.push(`${file} tiene ${lines.length} líneas (máximo 800).`);
}

for (const file of viewFiles) {
  const text = readFileSync(file, 'utf8');
  for (const match of text.matchAll(/\{\{>\s*([\w/-]+)\s*\}\}/g)) {
    const name = match[1];
    if (!includes.has(name)) includes.set(name, []);
    includes.get(name).push(relative('.', file).split(sep).join('/'));
  }
}

for (const ref of tplRefs) {
  if (!viewNames.has(ref)) errors.push(`tpl('${ref}') no tiene src/views/${ref}.html.`);
}
for (const [name, sources] of includes) {
  if (!viewNames.has(name)) errors.push(`{{> ${name} }} no tiene src/views/${name}.html (usado en ${sources.join(', ')}).`);
}
for (const name of viewNames.keys()) {
  if (!tplRefs.has(name) && !includes.has(name)) errors.push(`Vista huérfana: src/views/${name}.html no se referencia con tpl() ni {{> }}.`);
}

const typesSource = readFileSync(join('src', 'domain', 'types.ts'), 'utf8');
const moduleUnion = typesSource.match(/export type ModuleId =([\s\S]*?);/);
if (!moduleUnion) {
  errors.push('No se pudo leer la union ModuleId.');
} else {
  const ids = [...moduleUnion[1].matchAll(/'([a-z_]+)'/g)].map((match) => match[1]);
  for (const id of ids) {
    if (!viewNames.has(id)) errors.push(`El módulo ${id} no tiene src/views/${id}.html.`);
  }
}

const htmlViewsInTs = moduleFiles.filter((file) => /<section\b|<div class="layer"|<table\b|<form\b/.test(readFileSync(file, 'utf8')));
for (const file of htmlViewsInTs) warnings.push(`${file} contiene markup embebido; muévelo a src/views.`);
for (const location of htmlInTs) errors.push(`HTML concatenado con + en ${location}.`);

console.log(`[views] ${viewNames.size} vistas, ${tplRefs.size} referencias tpl(), ${includes.size} parciales incluidos.`);
for (const warning of warnings) console.log(`[views] aviso: ${warning}`);
if (errors.length) {
  for (const error of errors) console.error(`[views] error: ${error}`);
  process.exit(1);
}
if (warnings.length) process.exit(0);
console.log('[views] separación de vistas correcta.');
