import { ITEM_STATUS, MODULES } from '../../domain/constants';
import type { BranchCode } from '../../domain/types';
import { progress, showToast, tag } from '../components';
import { tpl } from '../templates';
import { on, type ModuleDefinition } from './shared';

export const consorcioModule: ModuleDefinition = {
  id: 'consorcio',
  async render(ctx) {
    const result = await ctx.api.consortium();
    const branches = result.data.branches.filter((branch) => branch.code !== 'ALL');
    const items = result.data.items;
    const duplicates = result.data.duplicates;

    return tpl('consorcio', {
      index: MODULES.consorcio.index,
      eyebrow: MODULES.consorcio.eyebrow,
      title: MODULES.consorcio.title,
      kpis: [
        { label: 'SEDES ACTIVAS', value: branches.length, helper: 'Consorcio metropolitano' },
        { label: 'EJEMPLARES TOTALES', value: items.length, helper: 'Catálogo unificado' },
        { label: 'EN TRÁNSITO', value: items.filter((item) => item.status === ITEM_STATUS['En tránsito']).length, helper: 'Colecciones flotantes' },
        { label: 'DUPLICADOS PENDIENTES', value: duplicates.filter((entry) => !entry.merged).length, helper: 'Deduplicación' },
      ],
      sedes: branches.map((branch) => {
        const branchItems = items.filter((item) => item.holdingBranchId === branch.code);
        const pct = Math.round((branch.budgetTotal / 210000) * 100);
        return {
          ...branch,
          budget: branch.budgetTotal,
          items: branchItems.length,
          patrons: ctx.state.patrons.filter((patron) => patron.branch === branch.code).length,
          loans: ctx.state.loans.filter((loan) => loan.checkoutBranchId === branch.code).length,
          pct,
          barra: progress(pct, pct > 90 ? 'warn' : ''),
        };
      }),
      ejemplares: items.map((item) => ({
        barcode: item.barcode,
        titulo: ctx.state.bibRecords.find((bib) => bib.id === item.bibId)?.title ?? item.callNumber,
        sedeTag: tag(item.holdingBranchId, 'gray'),
        destinos: branches.map((branch) => ({ code: branch.code })),
      })),
      duplicados: duplicates,
      pendientes: duplicates.filter((entry) => !entry.merged).length,
    });
  },
  mount(root, ctx) {
    on(root, '[data-action="float"]', 'click', async (_event, element) => {
      const barcode = element.dataset.barcode ?? '';
      const select = root.querySelector<HTMLSelectElement>(`[data-target-for="${barcode}"]`);
      if (!select) return;
      try {
        await ctx.api.floatItem(barcode, select.value as BranchCode);
        showToast(`Ejemplar ${barcode} flotado a ${select.value}.`, 'success');
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo flotar el ejemplar.', 'error');
      }
    });

    on(root, '[data-action="merge"]', 'click', async (_event, element) => {
      const id = element.dataset.dup ?? '';
      try {
        await ctx.api.mergeDuplicate(id);
        showToast(`Duplicado ${id} fusionado.`, 'success');
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo fusionar el duplicado.', 'error');
      }
    });
  },
};
