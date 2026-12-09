import type { LibraryApi } from '../../api/client';
import type { LibraryStore } from '../../data/store';
import type { AppState, BranchCode, ModuleId } from '../../domain/types';
import { showToast } from '../components';

export interface ModuleContext {
  api: LibraryApi;
  store: LibraryStore;
  state: AppState;
  scenario: string;
  refresh(): Promise<void>;
  navigate(module: ModuleId): Promise<void>;
  setTab(tab: string): Promise<void>;
}

export interface ModuleDefinition {
  id: ModuleId;
  render(ctx: ModuleContext): Promise<string>;
  mount?(root: HTMLElement, ctx: ModuleContext): void;
}

export function scoped<T extends { branch?: BranchCode; holdingBranchId?: BranchCode }>(
  list: readonly T[],
  branch: BranchCode,
  key: 'branch' | 'holdingBranchId' = 'branch',
): T[] {
  if (branch === 'ALL') return [...list];
  return list.filter((entry) => entry[key] === branch);
}

export function on<E extends Event>(
  root: ParentNode,
  selector: string,
  type: string,
  handler: (event: E, element: HTMLElement) => void,
): void {
  root.querySelectorAll<HTMLElement>(selector).forEach((element) => {
    element.addEventListener(type, (event) => handler(event as E, element));
  });
}

export async function withBusy(button: HTMLButtonElement, task: () => Promise<void>): Promise<void> {
  if (button.disabled) return;
  const original = button.innerHTML;
  button.disabled = true;
  button.innerHTML = '<span class="spinner" aria-hidden="true"></span><span>Procesando…</span>';
  try {
    await task();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error inesperado';
    showToast(message, 'error');
  } finally {
    if (button.isConnected) {
      button.disabled = false;
      button.innerHTML = original;
    }
  }
}

export function debounce<A extends unknown[]>(fn: (...args: A) => void, wait = 220): (...args: A) => void {
  let timer: number | undefined;
  return (...args: A) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fn(...args), wait);
  };
}

export function numberValue(input: HTMLInputElement, fallback: number): number {
  const parsed = Number(input.value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function formDataObject(form: HTMLFormElement): Record<string, string> {
  return Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
}

export function showFormErrors(form: HTMLFormElement): void {
  form.classList.add('was-validated');
  const firstInvalid = form.querySelector<HTMLElement>(':invalid');
  firstInvalid?.focus();
}
