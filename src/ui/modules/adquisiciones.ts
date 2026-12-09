import { EDI_STATUS, isEdiSendable, isInvoicePaid, MODULES } from '../../domain/constants';
import { validateEdifact } from '../../domain/edi';
import type { BranchCode } from '../../domain/types';
import { download, progress, showToast, statusTag } from '../components';
import { tpl } from '../templates';
import { on, withBusy, type ModuleDefinition } from './shared';

export const adquisicionesModule: ModuleDefinition = {
  id: 'adquisiciones',
  async render(ctx) {
    const result = await ctx.api.acquisitions();
    const orders = result.data.orders;
    const budgets = result.data.budgets;
    const tab = ctx.state.subTabs.adquisiciones ?? 'orders';
    const edi = validateEdifact(result.data.edi);
    const totalAllocated = budgets.reduce((sum, budget) => sum + budget.allocated, 0);
    const totalEncumbered = budgets.reduce((sum, budget) => sum + budget.encumbered, 0);
    const totalExpended = budgets.reduce((sum, budget) => sum + budget.expended, 0);

    return tpl('adquisiciones', {
      index: MODULES.adquisiciones.index,
      eyebrow: MODULES.adquisiciones.eyebrow,
      title: MODULES.adquisiciones.title,
      kpis: [
        { label: 'PRESUPUESTO ASIGNADO', value: new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(totalAllocated), helper: '4 fondos consorciales' },
        { label: 'COMPROMETIDO', value: new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(totalEncumbered), helper: 'Órdenes en curso' },
        { label: 'EJECUTADO', value: new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(totalExpended), helper: 'Facturas conciliadas' },
        { label: 'ÓRDENES ACTIVAS', value: orders.filter((order) => !isInvoicePaid(order.invoiceStatus)).length, helper: 'Flujo EDIFACT' },
      ],
      tabs: [
        { id: 'orders', label: 'Órdenes de Compra', active: tab === 'orders' },
        { id: 'budgets', label: 'Presupuesto', active: tab === 'budgets' },
        { id: 'edi', label: 'Mensaje EDIFACT', active: tab === 'edi' },
      ],
      tabOrders: tab === 'orders',
      tabBudgets: tab === 'budgets',
      tabEdi: tab === 'edi',
      ordenes: orders.map((order) => ({
        po: order.po,
        vendor: order.vendor,
        title: order.title,
        fund: order.fund,
        branch: order.branch,
        amount: order.amount,
        ediStatus: order.ediStatus,
        ediTag: statusTag(order.ediStatus),
        invoiceTag: statusTag(order.invoiceStatus),
        puedeEnviar: isEdiSendable(order.ediStatus),
        puedeRecibir: !isInvoicePaid(order.invoiceStatus) && order.ediStatus !== EDI_STATUS['Pendiente EDI'],
        conciliada: isInvoicePaid(order.invoiceStatus),
      })),
      presupuestos: budgets.map((budget) => {
        const pct = Math.round((budget.expended / budget.allocated) * 100);
        return {
          ...budget,
          pct,
          barra: progress(pct, pct > 90 ? 'err' : pct > 75 ? 'warn' : 'ok'),
        };
      }),
      edi: result.data.edi,
      ediValido: edi.valid,
      ediProblemas: edi.issues,
      ediSegmentos: edi.segments,
      fondos: budgets,
      modalNuevaOrden: tpl('adquisiciones-nueva-modal', { fondos: budgets }),
    });
  },
  mount(root, ctx) {
    const filter = root.querySelector<HTMLSelectElement>('[data-role="edi-filter"]');
    filter?.addEventListener('change', () => {
      root.querySelectorAll<HTMLTableRowElement>('#po-table tbody tr').forEach((row) => {
        row.style.display = filter.value === 'ALL' || row.dataset.edi === filter.value ? '' : 'none';
      });
    });

    on(root, '[data-action="send-edi"]', 'click', async (_event, element) => {
      const po = element.dataset.po ?? '';
      try {
        await ctx.api.sendEdi(po);
        showToast(`ORDERS EDIFACT enviado para ${po}.`, 'success');
        ctx.store.setSubTab('adquisiciones', 'edi');
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo enviar la orden.', 'error');
      }
    });

    on(root, '[data-action="receive-po"]', 'click', async (_event, element) => {
      const po = element.dataset.po ?? '';
      try {
        await ctx.api.receiveInvoice(po);
        showToast(`Factura recibida y conciliada para ${po}.`, 'success');
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo conciliar la factura.', 'error');
      }
    });

    on(root, '[data-action="new-po"]', 'click', () => {
      const modal = document.getElementById('po-modal');
      const bootstrap = (window as unknown as { bootstrap?: { Modal: { getOrCreateInstance(el: Element): { show(): void } } } }).bootstrap;
      if (modal && bootstrap) bootstrap.Modal.getOrCreateInstance(modal).show();
    });

    const form = root.querySelector<HTMLFormElement>('#po-form');
    form?.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!form.checkValidity()) {
        form.classList.add('was-validated');
        form.querySelector<HTMLElement>(':invalid')?.focus();
        return;
      }
      const data = new FormData(form);
      try {
        const order = await ctx.api.createPurchaseOrder({
          vendor: String(data.get('vendor')),
          title: String(data.get('title')),
          fund: String(data.get('fund')),
          amount: Number(data.get('amount')),
          branch: String(data.get('branch')) as BranchCode,
        });
        showToast(`Orden ${order.data.po} creada.`, 'success');
        const modal = document.getElementById('po-modal');
        const bootstrap = (window as unknown as { bootstrap?: { Modal: { getInstance(el: Element): { hide(): void } | null } } }).bootstrap;
        if (modal && bootstrap) bootstrap.Modal.getInstance(modal)?.hide();
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo crear la orden.', 'error');
      }
    });

    const downloadEdi = root.querySelector<HTMLButtonElement>('[data-action="download-edi"]');
    downloadEdi?.addEventListener('click', () => {
      void withBusy(downloadEdi, async () => {
        download('bibliocore_orders.edi', ctx.state.lastEdiPayload, 'application/edifact');
        showToast('Mensaje EDIFACT descargado.', 'success');
      });
    });
  },
};
