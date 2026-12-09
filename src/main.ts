import { LibraryApi, type Scenario } from './api/client';
import { createDefaultStore } from './data/store';
import {
  APP_NAME,
  DEMO_BARCODES,
  MODULES as MODULE_META,
  MODULE_ORDER,
  NAV_GROUPS,
  PATRON_STATUS,
  PROTOCOLS,
  ROLES,
  ROLE_OPTIONS,
  type NavGroupId,
} from './domain/constants';
import type { BranchCode, ModuleId, RoleId } from './domain/types';
import { download, errorState, escapeHtml, setNotice, showToast } from './ui/components';
import { icon } from './ui/icons';
import { MODULES } from './ui/modules';
import type { ModuleContext } from './ui/modules/shared';

const store = createDefaultStore();
const params = new URLSearchParams(window.location.search);
const scenario = parseScenario(params.get('state'));
const api = new LibraryApi(store, {
  scenario,
  latencyMs: scenario === 'slow' ? 2400 : 160,
  useMock: !params.has('live'),
});

const root = document.getElementById('module-root');
const scanner = document.getElementById('global-scanner-input') as HTMLInputElement | null;
const demoBarcodes = DEMO_BARCODES;
let demoIndex = 0;
let renderToken = 0;

function parseScenario(raw: string | null): Scenario {
  const allowed: Scenario[] = [
    'default',
    'empty',
    'error.400',
    'error.401',
    'error.404',
    'error.422',
    'error.500',
    'slow',
  ];
  return allowed.includes(raw as Scenario) ? (raw as Scenario) : 'default';
}

function isModuleId(value: string): value is ModuleId {
  return Object.prototype.hasOwnProperty.call(MODULES, value);
}

function moduleFromHash(): ModuleId {
  const hash = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  if (hash && isModuleId(hash)) return hash;
  return store.getState().activeModule;
}

function makeContext(): ModuleContext {
  const state = store.getState();
  return {
    api,
    store,
    state,
    scenario,
    refresh: () => render(false),
    navigate: async (module) => {
      navigate(module);
    },
    setTab: async (tab) => {
      store.setSubTab(state.activeModule, tab);
      await render(false);
    },
  };
}

async function render(focusMain = false): Promise<void> {
  if (!root) return;
  const token = (renderToken += 1);
  const state = store.getState();
  const definition = MODULES[state.activeModule];
  const meta = MODULE_META[state.activeModule];
  root.innerHTML = `<div class="layer" role="status" aria-live="polite">
    <span class="mono-label">Cargando ${meta.eyebrow.toLowerCase()}</span>
    <div class="skeleton mt-2" style="height:24px;width:38%"></div>
    <div class="skeleton mt-3"></div>
    <div class="skeleton mt-2" style="width:80%"></div>
  </div>`;
  updateChrome();
  try {
    const context = makeContext();
    const html = await definition.render(context);
    if (token !== renderToken || !root) return;
    root.innerHTML = html;
    hydrateIcons(root);
    definition.mount?.(root, context);
    updateChrome();
    if (focusMain) document.getElementById('main-canvas')?.focus({ preventScroll: true });
  } catch (error) {
    if (token !== renderToken || !root) return;
    const message = error instanceof Error ? error.message : 'Error desconocido al cargar el módulo.';
    root.innerHTML = `<div class="layer">${errorState('No se pudo cargar el módulo', message)}</div>`;
  }
}

function navigate(module: ModuleId): void {
  const state = store.getState();
  const capability = MODULE_META[module].capability;
  if (capability && !state.rbacMatrix[state.ssoProfile]?.[capability]) {
    showToast(`El perfil ${ROLES[state.ssoProfile].name} no tiene la capacidad «${capability}».`, 'error');
    return;
  }
  store.setModule(module);
  const hash = `#/${module}`;
  if (window.location.hash !== hash) {
    window.location.hash = hash;
  } else {
    void render(true);
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateChrome(): void {
  const state = store.getState();
  const meta = MODULE_META[state.activeModule];

  document.querySelectorAll<HTMLButtonElement>('.nav-btn').forEach((button) => {
    const active = button.dataset.module === state.activeModule;
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });

  const mobileSelect = document.getElementById('mobile-module-select') as HTMLSelectElement | null;
  if (mobileSelect && mobileSelect.value !== state.activeModule) mobileSelect.value = state.activeModule;

  const branchSelect = document.getElementById('branch-selector') as HTMLSelectElement | null;
  if (branchSelect && branchSelect.value !== state.activeBranch) branchSelect.value = state.activeBranch;
  const branchTag = document.getElementById('global-branch-tag');
  if (branchTag) {
    const branch = state.branches.find((entry) => entry.code === state.activeBranch);
    branchTag.textContent =
      state.activeBranch === 'ALL' ? 'CONSORCIO · 5 SEDES' : `${(branch?.short ?? state.activeBranch).toUpperCase()} · ACTIVA`;
  }

  const profile = ROLES[state.ssoProfile];
  const avatar = document.getElementById('sso-avatar');
  const name = document.getElementById('sso-user-name');
  const role = document.getElementById('sso-user-role');
  const roleSwitch = document.getElementById('sso-role-switch') as HTMLSelectElement | null;
  if (avatar) avatar.textContent = profile.initials;
  if (name) name.textContent = profile.name;
  if (role) role.textContent = profile.label;
  if (roleSwitch) roleSwitch.value = state.ssoProfile;

  document.title = `${APP_NAME} — ${meta.titleText}`;
}

function hydrateIcons(scope: ParentNode = document): void {
  scope.querySelectorAll<HTMLElement>('[data-icon]').forEach((element) => {
    const name = element.dataset.icon ?? 'info';
    const size = Number(element.dataset.iconSize ?? 16);
    element.innerHTML = icon(name, Number.isFinite(size) ? size : 16);
  });
}

/** Builds header controls and sidebar from the shared constants. */
function renderChrome(): void {
  const state = store.getState();
  const nav = document.getElementById('nav-root');
  if (nav) {
    nav.innerHTML = (Object.keys(NAV_GROUPS) as NavGroupId[])
      .map((group) => {
        const modules = MODULE_ORDER.filter((id) => MODULE_META[id].group === group);
        return `<div class="nav-group-title">${NAV_GROUPS[group]}</div>${modules
          .map((id) => {
            const meta = MODULE_META[id];
            const active = id === state.activeModule;
            return `<button type="button" class="nav-btn${active ? ' is-active' : ''}" data-module="${id}"${active ? ' aria-current="page"' : ''}>
              <span class="nav-btn-left"><span data-icon="${meta.icon}"></span><span>${escapeHtml(meta.navLabel)}</span></span>
              <span class="nav-code">${meta.index}</span>
            </button>`;
          })
          .join('')}`;
      })
      .join('');
  }

  const mobile = document.getElementById('mobile-module-select') as HTMLSelectElement | null;
  if (mobile) {
    mobile.innerHTML = MODULE_ORDER.map((id) => {
      const meta = MODULE_META[id];
      return `<option value="${id}">${meta.index} · ${escapeHtml(meta.titleText)}</option>`;
    }).join('');
    mobile.value = state.activeModule;
  }

  const protocolStrip = document.getElementById('protocol-strip');
  if (protocolStrip) {
    protocolStrip.innerHTML = PROTOCOLS.map(
      (protocol) => `<button type="button" class="proto-pill" data-action="jump-protocol" data-protocol="${protocol.id}" title="Ir a ${escapeHtml(protocol.label)}">
        <span class="proto-dot" id="dot-${protocol.id}"></span><span>${escapeHtml(protocol.label)}</span><span id="lat-${protocol.id}">${protocol.latency}</span>
      </button>`,
    ).join('');
  }

  const roleSelect = document.getElementById('sso-role-switch') as HTMLSelectElement | null;
  if (roleSelect) {
    roleSelect.innerHTML = ROLE_OPTIONS.map(
      (option) => `<option value="${option.value}">${escapeHtml(option.label)}</option>`,
    ).join('');
    roleSelect.value = state.ssoProfile;
  }
}

function quickScan(): void {
  if (!scanner) return;
  const code = scanner.value.trim();
  if (!code) {
    showToast('Introduzca o escanee un código de barras de ejemplar o carné de usuario.', 'warn');
    return;
  }
  const state = store.getState();
  const item = state.items.find((entry) => entry.barcode === code);
  if (item) {
    const bib = state.bibRecords.find((entry) => entry.id === item.bibId);
    const message = `RFID/Código [${item.barcode}] → «${bib?.title ?? 'Ejemplar'}» (${item.holdingBranchId}) · Estado: ${item.status}.`;
    setNotice(message, 'success');
    showToast(message, 'success');
    if (state.activeModule === 'circulacion') {
      const select = document.querySelector<HTMLSelectElement>('#circ-item-barcode');
      if (select) select.value = item.barcode;
    }
    return;
  }
  const patron = state.patrons.find((entry) => entry.id === code);
  if (patron) {
    const blocked = patron.status === PATRON_STATUS.Bloqueado;
    const message = `Carné [${patron.id}] → ${patron.firstName} ${patron.lastName} (${patron.group}) · Estado: ${patron.status} · Sanción: ${patron.fines.toFixed(2)} €.`;
    setNotice(message, blocked ? 'error' : 'success');
    showToast(message, blocked ? 'error' : 'success');
    if (state.activeModule === 'circulacion') {
      const select = document.querySelector<HTMLSelectElement>('#circ-patron-id');
      if (select) select.value = patron.id;
    }
    return;
  }
  setNotice(`Código [${code}] no localizado en el inventario consorcial activo.`, 'error');
  showToast(`Código [${code}] no localizado.`, 'error');
}

function resetState(button: HTMLButtonElement): void {
  if (button.dataset.armed !== 'true') {
    button.dataset.armed = 'true';
    button.textContent = 'Confirmar reset';
    window.setTimeout(() => {
      if (button.isConnected) {
        button.dataset.armed = 'false';
        button.textContent = 'Restaurar demo';
      }
    }, 4000);
    return;
  }
  button.dataset.armed = 'false';
  button.textContent = 'Restaurar demo';
  store.reset();
  setNotice('Todos los módulos restaurados al conjunto de datos inicial.', 'success');
  showToast('Estado de demostración restaurado.', 'success');
  updateChrome();
  void render(true);
}

async function exportState(): Promise<void> {
  const raw = await api.exportState();
  download('bibliocore_lsp_estado.json', raw, 'application/json;charset=utf-8');
  showToast('Exportación JSON generada: bibliocore_lsp_estado.json.', 'success');
}

function jumpToProtocol(protocolId: string): void {
  const protocol = PROTOCOLS.find((entry) => entry.id === protocolId);
  if (!protocol) return;
  if (protocol.module === 'ill') {
    navigate('ill');
    return;
  }
  if (protocol.tab) store.setSubTab(protocol.module, protocol.tab);
  navigate(protocol.module);
}

function bindGlobalEvents(): void {
  document.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-module], [data-tab], [data-action]');
    if (!target) return;

    const moduleId = target.dataset.module;
    if (moduleId && isModuleId(moduleId)) {
      navigate(moduleId);
      return;
    }

    const tab = target.dataset.tab;
    if (tab && !target.closest('[data-own-tab]')) {
      const state = store.getState();
      store.setSubTab(state.activeModule, tab);
      void render(false);
      return;
    }

    switch (target.dataset.action) {
      case 'quick-scan':
        event.preventDefault();
        quickScan();
        break;
      case 'demo-barcode':
        demoIndex = (demoIndex + 1) % demoBarcodes.length;
        if (scanner) scanner.value = demoBarcodes[demoIndex];
        quickScan();
        break;
      case 'export-state':
        void exportState();
        break;
      case 'reset-state':
        resetState(target as HTMLButtonElement);
        break;
      case 'jump-protocol':
        jumpToProtocol(target.dataset.protocol ?? '');
        break;
      case 'retry':
        void render(false);
        break;
      default:
        break;
    }
  });

  document.getElementById('branch-selector')?.addEventListener('change', async (event) => {
    const value = (event.target as HTMLSelectElement).value as BranchCode;
    try {
      await api.setBranch(value);
      updateChrome();
      showToast(`Contexto cambiado a ${value === 'ALL' ? 'todo el consorcio' : value}.`, 'success');
      await render(false);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'No se pudo cambiar de sede.', 'error');
    }
  });

  document.getElementById('sso-role-switch')?.addEventListener('change', async (event) => {
    const role = (event.target as HTMLSelectElement).value as RoleId;
    try {
      await api.setProfile(role);
      updateChrome();
      showToast(`Perfil SSO activo: ${ROLES[role].name}.`, 'success');
      await render(false);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'No se pudo cambiar de perfil.', 'error');
    }
  });

  document.getElementById('mobile-module-select')?.addEventListener('change', (event) => {
    const value = (event.target as HTMLSelectElement).value;
    if (isModuleId(value)) navigate(value);
  });

  scanner?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      quickScan();
    }
  });

  window.addEventListener('hashchange', () => {
    const module = moduleFromHash();
    if (module !== store.getState().activeModule) store.setModule(module);
    void render(true);
  });

  store.subscribe(() => {
    const status = document.getElementById('persist-status');
    if (status) {
      status.textContent = `Guardado automático: ${new Date().toLocaleTimeString('es-ES')}`;
    }
  });
}

async function boot(): Promise<void> {
  renderChrome();
  hydrateIcons(document);
  bindGlobalEvents();
  const module = moduleFromHash();
  store.setModule(module);
  if (!window.location.hash) {
    window.history.replaceState(null, '', `#/${module}`);
  }
  await render(false);
  if (scenario !== 'default') {
    const strip = document.getElementById('global-notify');
    strip?.classList.add('is-warn');
    const text = document.getElementById('global-notify-text');
    if (text) text.textContent = `Modo de datos mock · escenario «${scenario}». Use ?state=default para volver al conjunto completo.`;
  }
}

void boot();

