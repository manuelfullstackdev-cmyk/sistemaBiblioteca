import { TEMPLATES } from '../generated/templates';
import { renderTemplate } from './template';

function resolve(name: string): string {
  const source = TEMPLATES[name];
  if (source === undefined) {
    throw new Error(`Plantilla no encontrada: "${name}". Ejecute "npm run templates".`);
  }
  return source;
}

export function tpl(name: string, model: Record<string, unknown> = {}): string {
  return renderTemplate(resolve(name), model, resolve);
}

export function hasTemplate(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(TEMPLATES, name);
}

export function templateNames(): string[] {
  return Object.keys(TEMPLATES).sort();
}
