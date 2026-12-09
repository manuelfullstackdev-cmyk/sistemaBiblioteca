import { formatCurrency, formatDate, formatDateTime, formatNumber } from '../domain/dates';
import { escapeHtml, statusTag } from './components';

/**
 * Minimal dependency-free template engine.
 *
 *   {{campo}}            escaped interpolation
 *   {{{campo}}}          trusted HTML
 *   {{#if campo}}…{{else}}…{{/if}}
 *   {{#each lista}}…{{/each}}   with {{@index}}, {{@first}}, {{@last}}, {{this}}
 *   {{> parcial}}        include another template with the same model
 *   {{campo | filtro}}   register filters with `filter()`
 */

interface TextNode { kind: 'text'; text: string }
interface VarNode { kind: 'var'; path: string; raw: boolean; filters: string[] }
interface IfNode { kind: 'if'; path: string; body: TplNode[]; alt: TplNode[] }
interface EachNode { kind: 'each'; path: string; body: TplNode[]; alt: TplNode[] }
interface IncludeNode { kind: 'include'; name: string }
type TplNode = TextNode | VarNode | IfNode | EachNode | IncludeNode;

type Model = Record<string, unknown>;
type Filter = (value: unknown) => unknown;

const FILTERS: Record<string, Filter> = {
  money: (value) => formatCurrency(Number(value)),
  num: (value) => formatNumber(Number(value)),
  date: (value) => formatDate(String(value ?? '')),
  dateTime: (value) => formatDateTime(String(value ?? '')),
  upper: (value) => String(value ?? '').toUpperCase(),
  lower: (value) => String(value ?? '').toLowerCase(),
  badge: (value) => statusTag(String(value ?? '')),
  json: (value) => JSON.stringify(value, null, 2),
  pct: (value) => `${Math.round(Number(value) || 0)} %`,
  count: (value) => (Array.isArray(value) ? value.length : 0),
  default: (value) => (value === null || value === undefined || value === '' ? '—' : value),
};

export function registerFilter(name: string, filter: Filter): void {
  FILTERS[name] = filter;
}

function lookup(stack: unknown[], path: string): unknown {
  if (path.startsWith('@')) {
    for (let i = stack.length - 1; i >= 0; i -= 1) {
      const scope = stack[i] as Record<string, unknown>;
      if (scope && path in scope) return scope[path];
    }
    return undefined;
  }
  let index = stack.length - 1;
  let key = path;
  while (key.startsWith('../')) {
    key = key.slice(3);
    index -= 1;
  }
  let current: unknown = stack[index];
  if (key === 'this') return current;
  for (const part of key.split('.')) {
    if (current === null || current === undefined) return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function truthy(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  return Boolean(value);
}

function eachScope(item: unknown, index: number, total: number): Record<string, unknown> {
  const scope: Record<string, unknown> =
    item !== null && typeof item === 'object' ? Object.create(item as object) : { value: item };
  scope['@index'] = index;
  scope['@first'] = index === 0;
  scope['@last'] = index === total - 1;
  scope['this'] = item;
  return scope;
}

function parse(source: string): TplNode[] {
  const root: TplNode[] = [];
  const stack: Array<{ kind: 'if' | 'each'; node: IfNode | EachNode; inAlt: boolean }> = [];
  let buffer = '';
  let cursor = 0;
  const target = (): TplNode[] => {
    if (stack.length === 0) return root;
    const top = stack[stack.length - 1];
    return top.inAlt ? top.node.alt : top.node.body;
  };
  const flush = (): void => {
    if (buffer) {
      target().push({ kind: 'text', text: buffer });
      buffer = '';
    }
  };

  while (cursor < source.length) {
    const open = source.indexOf('{{', cursor);
    if (open === -1) {
      buffer += source.slice(cursor);
      break;
    }
    buffer += source.slice(cursor, open);
    if (source.charAt(open + 2) === '{') {
      const close = source.indexOf('}}}', open + 3);
      if (close === -1) throw new Error('Plantilla: "{{{" sin cerrar');
      flush();
      const expr = source.slice(open + 3, close).trim();
      const parts = expr.split('|').map((part) => part.trim());
      target().push({ kind: 'var', path: parts[0], raw: true, filters: parts.slice(1) });
      cursor = close + 3;
      continue;
    }
    const close = source.indexOf('}}', open + 2);
    if (close === -1) throw new Error('Plantilla: "{{" sin cerrar');
    const tag = source.slice(open + 2, close).trim();
    flush();
    if (tag.startsWith('#')) {
      const match = /^#(if|each)\s+(.+)$/.exec(tag);
      if (!match) throw new Error(`Plantilla: bloque no reconocido "${tag}"`);
      const node: IfNode | EachNode = { kind: match[1] as 'if' | 'each', path: match[2].trim(), body: [], alt: [] };
      target().push(node);
      stack.push({ kind: node.kind, node, inAlt: false });
    } else if (tag === 'else') {
      if (stack.length === 0) throw new Error('Plantilla: "{{else}}" fuera de bloque');
      stack[stack.length - 1].inAlt = true;
    } else if (tag === '/if' || tag === '/each') {
      const top = stack.pop();
      if (!top || `/${top.kind}` !== tag) throw new Error(`Plantilla: cierre "${tag}" no coincide`);
    } else if (tag.startsWith('>')) {
      target().push({ kind: 'include', name: tag.slice(1).trim() });
    } else {
      const parts = tag.split('|').map((part) => part.trim());
      target().push({ kind: 'var', path: parts[0], raw: false, filters: parts.slice(1) });
    }
    cursor = close + 2;
  }
  if (stack.length > 0) throw new Error('Plantilla: bloque sin cerrar');
  flush();
  return root;
}

function renderNodes(nodes: TplNode[], stack: unknown[], out: string[], resolve: (name: string) => string): void {
  for (const node of nodes) {
    if (node.kind === 'text') {
      out.push(node.text);
    } else if (node.kind === 'var') {
      let value = lookup(stack, node.path);
      for (const name of node.filters) {
        const filter = FILTERS[name];
        if (!filter) throw new Error(`Plantilla: filtro desconocido "${name}"`);
        value = filter(value);
      }
      out.push(node.raw ? String(value ?? '') : escapeHtml(value));
    } else if (node.kind === 'if') {
      renderNodes(truthy(lookup(stack, node.path)) ? node.body : node.alt, stack, out, resolve);
    } else if (node.kind === 'each') {
      const list = lookup(stack, node.path);
      if (Array.isArray(list) && list.length > 0) {
        list.forEach((item, index) => {
          stack.push(eachScope(item, index, list.length));
          renderNodes(node.body, stack, out, resolve);
          stack.pop();
        });
      } else {
        renderNodes(node.alt, stack, out, resolve);
      }
    } else {
      const source = resolve(node.name);
      renderNodes(compiled(source, node.name), stack, out, resolve);
    }
  }
}

const cache = new Map<string, TplNode[]>();

function compiled(source: string, name = ''): TplNode[] {
  const key = name || source;
  const cached = cache.get(key);
  if (cached) return cached;
  const nodes = parse(source);
  cache.set(key, nodes);
  return nodes;
}

export type TemplateResolver = (name: string) => string;

/**
 * Renders a template source string. `resolve` must return included templates.
 * Views normally call `tpl()` from ui/template-registry instead.
 */
export function renderTemplate(source: string, model: Model = {}, resolve?: TemplateResolver): string {
  const out: string[] = [];
  renderNodes(compiled(source), [model], out, resolve ?? ((name) => {
    throw new Error(`Plantilla: incluido "${name}" sin resolver`);
  }));
  return out.join('');
}

export function esc(value: unknown): string {
  return escapeHtml(value);
}

export function templateNames(): string[] {
  return [...cache.keys()].sort();
}

export function clearTemplateCache(): void {
  cache.clear();
}
