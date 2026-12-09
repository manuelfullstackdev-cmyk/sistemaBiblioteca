import { STATUS_TONES } from '../domain/constants';
import { formatCurrency, formatDate, formatDateTime } from '../domain/dates';
import { icon } from './icons';

export { formatCurrency, formatDate, formatDateTime };

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function attr(value: unknown): string {
  return escapeHtml(value);
}

export type TagTone = 'blue' | 'green' | 'red' | 'warn' | 'purple' | 'teal' | 'gray';

export function tag(text: string, tone: TagTone = 'blue', extra = ''): string {
  const cls = tone === 'blue' ? '' : ` tag-${tone}`;
  return `<span class="tag${cls}${extra ? ` ${extra}` : ''}">${escapeHtml(text)}</span>`;
}

const TONE_BY_GROUP: Record<keyof typeof STATUS_TONES, TagTone> = {
  positive: 'green',
  danger: 'red',
  warning: 'warn',
  info: 'purple',
};

/** Nivel `error` de los avisos, que algunos llamadores pasan también a `statusTag()`. */
const ERROR_LEVEL = 'error';

export function statusTone(status: string): TagTone {
  if (status === ERROR_LEVEL) return 'red';
  for (const group of Object.keys(TONE_BY_GROUP) as Array<keyof typeof STATUS_TONES>) {
    if ((STATUS_TONES[group] as readonly string[]).includes(status)) return TONE_BY_GROUP[group];
  }
  return 'gray';
}

export function statusTag(status: string): string {
  return tag(status, statusTone(status));
}

export function kpiTile(options: {
  label: string;
  value: string | number;
  helper?: string;
  key?: boolean;
  iconName?: string;
}): string {
  return `<div class="kpi-tile${options.key ? ' is-key' : ''}">
    <span class="mono-label">${escapeHtml(options.label)}</span>
    <span class="key-value">${escapeHtml(options.value)}</span>
    ${options.helper ? `<span class="kpi-delta">${escapeHtml(options.helper)}</span>` : ''}
  </div>`;
}

export function sectionHead(title: string, right = '', sub = ''): string {
  return `<div class="section-head">
    <div>
      <h2 class="section-title">${title}</h2>
      ${sub ? `<p class="helper-text">${escapeHtml(sub)}</p>` : ''}
    </div>
    <div class="d-flex align-items-center gap-2 flex-wrap">${right}</div>
  </div>`;
}

export function moduleHead(options: {
  index: string;
  eyebrow: string;
  title: string;
  actions?: string;
}): string {
  return `<header class="module-head">
    <div>
      <span class="mono-label">Módulo ${escapeHtml(options.index)} · ${escapeHtml(options.eyebrow)}</span>
      <h1 class="module-head-title">${options.title}</h1>
    </div>
    ${options.actions ? `<div class="module-actions">${options.actions}</div>` : ''}
  </header>`;
}

export function tabs(items: Array<{ id: string; label: string; badge?: string }>, active: string): string {
  return `<nav class="tab-bar" aria-label="Vistas del módulo">
    ${items
      .map(
        (item) => `<button type="button" class="tab-btn${item.id === active ? ' is-active' : ''}"
          data-tab="${attr(item.id)}" aria-pressed="${item.id === active}">
          ${escapeHtml(item.label)}${item.badge ? ` (${escapeHtml(item.badge)})` : ''}
        </button>`,
      )
      .join('')}
  </nav>`;
}

export function emptyState(title: string, message: string, action = ''): string {
  return `<div class="state-block">
    <strong>${escapeHtml(title)}</strong>
    <p class="helper-text mb-0">${escapeHtml(message)}</p>
    ${action}
  </div>`;
}

export function errorState(title: string, message: string, retryAction = 'retry'): string {
  return `<div class="state-block" role="alert">
    <strong>${escapeHtml(title)}</strong>
    <p class="helper-text">${escapeHtml(message)}</p>
    <button type="button" class="btn btn-secondary btn-compact" data-action="${attr(retryAction)}">
      ${icon('refresh-cw')}<span>Reintentar</span>
    </button>
  </div>`;
}

export function spinner(label = 'Cargando'): string {
  return `<span class="d-inline-flex align-items-center gap-2" role="status">
    <span class="spinner" aria-hidden="true"></span><span>${escapeHtml(label)}…</span>
  </span>`;
}

export function progress(value: number, tone: 'ok' | 'warn' | 'err' | '' = ''): string {
  const bounded = Math.max(0, Math.min(100, value));
  return `<div class="progress-track" role="progressbar" aria-valuenow="${Math.round(bounded)}" aria-valuemin="0" aria-valuemax="100">
    <div class="progress-fill ${tone}" style="width:${bounded}%"></div>
  </div>`;
}

export function codeBlock(code: string, label = 'Payload'): string {
  return `<div class="position-relative">
    <div class="d-flex justify-content-between align-items-center mb-1">
      <span class="mono-label">${escapeHtml(label)}</span>
      <button type="button" class="btn btn-ghost btn-compact" data-action="copy-code" data-copy-target="next">${icon('copy')}<span>Copiar</span></button>
    </div>
    <pre class="code-panel" tabindex="0">${escapeHtml(code)}</pre>
  </div>`;
}

export function keyValue(label: string, value: string): string {
  return `<div><span class="mono-label">${escapeHtml(label)}</span><span class="mono-num">${escapeHtml(value)}</span></div>`;
}

/** Bootstrap toast; falls back to the inline notice strip when Bootstrap is absent. */
export function showToast(message: string, level: 'success' | 'error' | 'warn' | 'info' = 'info'): void {
  const container = document.getElementById('toast-container');
  if (!container) {
    const strip = document.getElementById('global-notify');
    const text = document.getElementById('global-notify-text');
    if (strip && text) {
      strip.className = `notify-strip${level === 'success' ? ' is-success' : level === 'error' ? ' is-error' : level === 'warn' ? ' is-warn' : ''}`;
      text.textContent = message;
    }
    return;
  }
  const el = document.createElement('div');
  el.className = `toast${level === 'success' ? ' is-success' : level === 'error' ? ' is-error' : level === 'warn' ? ' is-warn' : ''}`;
  el.setAttribute('role', level === 'error' ? 'alert' : 'status');
  el.setAttribute('aria-live', level === 'error' ? 'assertive' : 'polite');
  el.innerHTML = `<div class="d-flex">
    <div class="toast-body d-flex align-items-center gap-2">${icon(level === 'error' ? 'circle-alert' : level === 'success' ? 'circle-check' : 'info')}<span>${escapeHtml(message)}</span></div>
    <button type="button" class="btn-close me-2 m-auto" data-bs-dismiss="toast" aria-label="Cerrar notificación"></button>
  </div>`;
  container.appendChild(el);
  const bootstrap = (window as unknown as { bootstrap?: { Toast: new (el: Element, options?: unknown) => { show(): void; dispose(): void } } }).bootstrap;
  if (bootstrap) {
    const toast = new bootstrap.Toast(el, { delay: 5200 });
    el.addEventListener('hidden.bs.toast', () => el.remove());
    toast.show();
  } else {
    setTimeout(() => el.remove(), 5200);
  }
}

export function setNotice(text: string, level: 'success' | 'error' | 'warn' | 'info' = 'info'): void {
  const strip = document.getElementById('global-notify');
  const span = document.getElementById('global-notify-text');
  if (!strip || !span) return;
  strip.className = 'notify-strip';
  if (level === 'success') strip.classList.add('is-success');
  if (level === 'error') strip.classList.add('is-error');
  if (level === 'warn') strip.classList.add('is-warn');
  span.textContent = text;
}

export function openModal(id: string): void {
  const el = document.getElementById(id);
  const bootstrap = (window as unknown as { bootstrap?: { Modal: { getOrCreateInstance(el: Element): { show(): void } } } }).bootstrap;
  if (!el) return;
  if (bootstrap) bootstrap.Modal.getOrCreateInstance(el).show();
  else el.classList.add('show', 'd-block');
}

export function closeModal(id: string): void {
  const el = document.getElementById(id);
  const bootstrap = (window as unknown as { bootstrap?: { Modal: { getOrCreateInstance(el: Element): { hide(): void } } } }).bootstrap;
  if (!el) return;
  if (bootstrap) bootstrap.Modal.getOrCreateInstance(el).hide();
  else el.classList.remove('show', 'd-block');
}

export function optionList(values: Array<{ value: string; label: string; selected?: boolean }>): string {
  return values
    .map(
      (value) =>
        `<option value="${attr(value.value)}"${value.selected ? ' selected' : ''}>${escapeHtml(value.label)}</option>`,
    )
    .join('');
}

export function download(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function relativeDate(iso: string): string {
  if (!iso) return '—';
  const date = new Date(iso.length > 10 ? iso : `${iso}T12:00:00`);
  const diff = Math.round((date.getTime() - Date.now()) / 86_400_000);
  if (diff === 0) return 'hoy';
  if (diff === 1) return 'mañana';
  if (diff === -1) return 'ayer';
  return diff > 0 ? `en ${diff} días` : `hace ${Math.abs(diff)} días`;
}
