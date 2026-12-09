import { findPolicy } from '../../domain/circulation';
import {
  HOLD_STATUS,
  isHoldClosed,
  isHoldWaiting,
  ITEM_STATUS,
  MODULES,
  PATRON_STATUS,
} from '../../domain/constants';
import type { BranchCode, Hold } from '../../domain/types';
import { showToast } from '../components';
import { tpl } from '../templates';
import { on, withBusy, type ModuleContext, type ModuleDefinition } from './shared';

function scrollValue(value: string, length = 34): string {
  return value.length > length ? `${value.slice(0, length)}…` : value;
}

function renderCirculation(ctx: ModuleContext, data: Awaited<ReturnType<ModuleContext['api']['desk']>>['data']): string {
  const { state } = ctx;
  const tab = state.subTabs.circulacion ?? 'desk';
  const items =
    state.activeBranch === 'ALL'
      ? state.items
      : state.items.filter((item) => item.holdingBranchId === state.activeBranch);
  const patrons =
    state.activeBranch === 'ALL'
      ? state.patrons
      : state.patrons.filter((patron) => patron.branch === state.activeBranch);
  const bibliography = new Map(state.bibRecords.map((bib) => [bib.id, bib]));
  const culpable = patrons.filter(
    (patron) => patron.fines > 0 || patron.status === PATRON_STATUS.Bloqueado,
  );
  const totalEjemplares = items.length;

  const inventario = items.map((item) => ({
    barcode: item.barcode,
    titulo: bibliography.get(item.bibId)?.title ?? item.callNumber,
    signatura: item.callNumber,
    material: item.itemType,
    sedeTag: `<span class="tag tag-gray">${item.holdingBranchId}</span>`,
    estado: item.status,
    estadoTag: `<span class="tag ${item.status === ITEM_STATUS.Disponible ? 'tag-green' : 'tag-warn'}">${item.status}</span>`,
    vencimiento: item.dueDate ?? '',
    prestatario: item.borrowerId ?? '',
    renovaciones: item.renewals,
  }));

  const usuarios = patrons.map((patron) => ({
    id: patron.id,
    nombre: `${patron.firstName} ${patron.lastName}`,
    estado: patron.status,
  }));

  const sanciones = patrons.map((patron) => ({
    id: patron.id,
    nombre: `${patron.firstName} ${patron.lastName}`,
    grupo: patron.group,
    multa: patron.fines,
    estadoTag: `<span class="tag ${patron.status === PATRON_STATUS.Bloqueado ? 'tag-red' : 'tag-green'}">${patron.status}</span>`,
    tieneDeuda: patron.fines > 0 || patron.status === PATRON_STATUS.Bloqueado,
  }));

  const reservas = [...state.holds]
    .sort((a, b) => a.priority - b.priority)
    .map((hold) => ({
      id: hold.id,
      prioridadTag: `<span class="tag ${hold.priority === 1 ? 'tag-purple' : 'tag-gray'}">P${hold.priority}</span>`,
      titulo: hold.title,
      usuario: hold.patronName,
      grupo: hold.group,
      sedeTag: `<span class="tag tag-gray">${hold.pickupBranch}</span>`,
      estadoTag: `<span class="tag ${hold.status === HOLD_STATUS.Cumplida ? 'tag-green' : hold.status === HOLD_STATUS.Cancelada ? 'tag-red' : 'tag-warn'}">${hold.status}</span>`,
      puedeListo: isHoldWaiting(hold.status),
      puedeCompletar: hold.status === HOLD_STATUS['Listo para recogida'],
      puedeCancelar: !isHoldClosed(hold.status),
    }));

  const politicas = state.policies.map((policy) => ({
    id: policy.id,
    grupo: policy.group,
    material: policy.material,
    dias: policy.loanDays,
    renovaciones: policy.maxRenewals,
    multa: policy.finePerDay.toFixed(2),
    gracia: policy.graceDays,
    maxPrestamos: policy.maxLoans,
  }));
  const example = findPolicy(state.policies, 'Estudiante Grado', 'Monografía');

  return tpl('circulacion', {
    index: MODULES.circulacion.index,
    eyebrow: MODULES.circulacion.eyebrow,
    title: MODULES.circulacion.title,
    kpis: [
      { label: 'PRÉSTAMOS ACTIVOS', value: data.kpis.activeLoans, helper: 'Sincronizado SIP2 · RFID' },
      { label: 'EJEMPLARES DISPONIBLES', value: data.kpis.availableItems, helper: 'En estantería abierta' },
      { label: 'RESERVAS EN COLA', value: data.kpis.holdsQueue, helper: 'Priorización por categoría' },
      { label: 'USUARIOS CON SANCIÓN', value: data.kpis.blockedPatrons, helper: 'Control de bloqueos activo' },
    ],
    tabs: [
      { id: 'desk', label: 'Mostrador y Sanciones', active: tab === 'desk' },
      { id: 'holds', label: 'Reservas Cruzadas', badge: String(state.holds.length), active: tab === 'holds' },
      { id: 'policies', label: 'Matriz de Políticas', active: tab === 'policies' },
    ],
    tabDesk: tab === 'desk',
    tabHolds: tab === 'holds',
    tabPolicies: tab === 'policies',
    usuarios,
    ejemplares: items.map((item) => ({
      barcode: item.barcode,
      tituloCorto: scrollValue(bibliography.get(item.bibId)?.title ?? item.callNumber),
      estado: item.status,
    })),
    inventario,
    totalEjemplares,
    conIncidencia: culpable.length,
    sanciones,
    aviso: state.settings.loanPeriodNotice,
    reservas,
    sinReservas: reservas.length === 0,
    registros: state.bibRecords.map((bib) => ({ id: bib.id, titulo: bib.title })),
    sucursales: state.branches.filter((branch) => branch.code !== 'ALL'),
    politicas,
    ejemploGrupo: example.group,
    ejemploDias: example.loanDays,
  });
}

export const circulationModule: ModuleDefinition = {
  id: 'circulacion',
  async render(ctx) {
    const desk = await ctx.api.desk();
    return renderCirculation(ctx, desk.data);
  },
  mount(root, ctx) {
    const checkout = root.querySelector<HTMLButtonElement>('[data-action="checkout"]');
    checkout?.addEventListener('click', () => {
      const patronId = root.querySelector<HTMLSelectElement>('#circ-patron-id')?.value ?? '';
      const barcode = root.querySelector<HTMLSelectElement>('#circ-item-barcode')?.value ?? '';
      void withBusy(checkout, async () => {
        const result = await ctx.api.checkout(patronId, barcode);
        if (result.data.ok) {
          showToast(result.data.message, 'success');
          result.data.warnings.forEach((warning) => showToast(warning, 'warn'));
        } else {
          showToast(result.data.message, 'error');
        }
        await ctx.refresh();
      });
    });

    const checkin = root.querySelector<HTMLButtonElement>('[data-action="checkin"]');
    checkin?.addEventListener('click', () => {
      const barcode = root.querySelector<HTMLSelectElement>('#circ-item-barcode')?.value ?? '';
      void withBusy(checkin, async () => {
        const result = await ctx.api.checkin(barcode);
        showToast(result.data.message, result.data.ok ? (result.data.fine > 0 ? 'warn' : 'success') : 'error');
        await ctx.refresh();
      });
    });

    const renew = root.querySelector<HTMLButtonElement>('[data-action="renew"]');
    renew?.addEventListener('click', () => {
      const barcode = root.querySelector<HTMLSelectElement>('#circ-item-barcode')?.value ?? '';
      void withBusy(renew, async () => {
        const result = await ctx.api.renew(barcode);
        showToast(result.data.message, result.data.ok ? 'success' : 'error');
        await ctx.refresh();
      });
    });

    on(root, '[data-action="clear-fine"]', 'click', async (_event, element) => {
      const patronId = element.dataset.patron ?? '';
      const result = await ctx.api.clearFine(patronId);
      showToast(
        result.data.ok ? 'Sanciones saldadas y usuario desbloqueado.' : 'No se pudo saldar la sanción.',
        result.data.ok ? 'success' : 'error',
      );
      await ctx.refresh();
    });

    const statusFilter = root.querySelector<HTMLSelectElement>('[data-role="status-filter"]');
    statusFilter?.addEventListener('change', () => {
      const value = statusFilter.value;
      const rows = root.querySelectorAll<HTMLTableRowElement>('#circ-items-table tbody tr');
      let visible = 0;
      rows.forEach((row) => {
        const show = value === 'ALL' || row.dataset.status === value;
        row.style.display = show ? '' : 'none';
        if (show) visible += 1;
      });
      const count = root.querySelector('[data-role="inventory-count"]');
      if (count) count.textContent = String(visible);
    });

    on(root, '[data-action="new-hold"]', 'click', () => {
      const modal = document.getElementById('hold-modal');
      const bootstrap = (window as unknown as { bootstrap?: { Modal: { getOrCreateInstance(el: Element): { show(): void } } } }).bootstrap;
      if (modal && bootstrap) bootstrap.Modal.getOrCreateInstance(modal).show();
    });

    const holdForm = root.querySelector<HTMLFormElement>('#hold-form');
    holdForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!holdForm.checkValidity()) {
        holdForm.classList.add('was-validated');
        holdForm.querySelector<HTMLElement>(':invalid')?.focus();
        return;
      }
      const data = new FormData(holdForm);
      const button = holdForm.querySelector<HTMLButtonElement>('button[type="submit"]');
      if (button) {
        button.disabled = true;
        try {
          const result = await ctx.api.createHold({
            bibId: String(data.get('bibId')),
            patronId: String(data.get('patronId')),
            pickupBranch: String(data.get('pickupBranch')) as BranchCode,
          });
          showToast(`Reserva ${result.data.id} creada en prioridad P${result.data.priority}.`, 'success');
          const modal = document.getElementById('hold-modal');
          const bootstrap = (window as unknown as { bootstrap?: { Modal: { getInstance(el: Element): { hide(): void } | null } } }).bootstrap;
          if (modal && bootstrap) bootstrap.Modal.getInstance(modal)?.hide();
          await ctx.refresh();
        } catch (error) {
          showToast(error instanceof Error ? error.message : 'No se pudo crear la reserva.', 'error');
        } finally {
          button.disabled = false;
        }
      }
    });

    const holdAction = async (id: string, status: Hold['status']): Promise<void> => {
      await ctx.api.setHoldStatus(id, status);
      showToast(`Reserva ${id}: ${status}.`, 'success');
      await ctx.refresh();
    };
    on(root, '[data-action="hold-ready"]', 'click', (_event, element) => {
      void holdAction(element.dataset.hold ?? '', HOLD_STATUS['Listo para recogida']);
    });
    on(root, '[data-action="hold-fulfill"]', 'click', (_event, element) => {
      void holdAction(element.dataset.hold ?? '', HOLD_STATUS.Cumplida);
    });
    on(root, '[data-action="hold-cancel"]', 'click', (_event, element) => {
      void holdAction(element.dataset.hold ?? '', HOLD_STATUS.Cancelada);
    });

    const savePolicies = root.querySelector<HTMLButtonElement>('[data-action="save-policies"]');
    savePolicies?.addEventListener('click', () => {
      void withBusy(savePolicies, async () => {
        const rows = root.querySelectorAll<HTMLTableRowElement>('tr[data-policy]');
        let invalid = false;
        for (const row of rows) {
          const id = row.dataset.policy ?? '';
          const loanDays = row.querySelector<HTMLInputElement>('[data-field="loanDays"]');
          const maxRenewals = row.querySelector<HTMLInputElement>('[data-field="maxRenewals"]');
          const finePerDay = row.querySelector<HTMLInputElement>('[data-field="finePerDay"]');
          const graceDays = row.querySelector<HTMLInputElement>('[data-field="graceDays"]');
          if (
            !loanDays?.checkValidity() ||
            !maxRenewals?.checkValidity() ||
            !finePerDay?.checkValidity() ||
            !graceDays?.checkValidity()
          ) {
            invalid = true;
            continue;
          }
          await ctx.api.updatePolicy(id, {
            loanDays: Number(loanDays.value),
            maxRenewals: Number(maxRenewals.value),
            finePerDay: Number(finePerDay.value),
            graceDays: Number(graceDays.value),
          });
        }
        showToast(
          invalid
            ? 'Algunas políticas tenían valores fuera de rango y no se guardaron.'
            : 'Matriz de políticas actualizada.',
          invalid ? 'warn' : 'success',
        );
        await ctx.refresh();
      });
    });
  },
};



