import { isIssueClaimable, ISSUE_STATE, MODULES } from '../../domain/constants';
import type { IssueState } from '../../domain/types';
import { showToast } from '../components';
import { tpl } from '../templates';
import { on, type ModuleDefinition } from './shared';

function issueClass(state: IssueState): string {
  if (state === ISSUE_STATE.Recibido) return 'rec';
  if (state === ISSUE_STATE.Retrasado) return 'late';
  if (state === ISSUE_STATE.Reclamado) return 'claim';
  return '';
}

export const seriadasModule: ModuleDefinition = {
  id: 'seriadas',
  async render(ctx) {
    const result = await ctx.api.serials();
    const serials = result.data;
    const allIssues = serials.flatMap((serial) => serial.issues);
    const received = allIssues.filter((issue) => issue.state === ISSUE_STATE.Recibido).length;
    const late = allIssues.filter((issue) => issue.state === ISSUE_STATE.Retrasado).length;
    const claimed = allIssues.filter((issue) => issue.state === ISSUE_STATE.Reclamado).length;

    return tpl('seriadas', {
      index: MODULES.seriadas.index,
      eyebrow: MODULES.seriadas.eyebrow,
      title: MODULES.seriadas.title,
      kpis: [
        { label: 'TÍTULOS VIGENTES', value: serials.length, helper: 'Colección de seriadas' },
        { label: 'FASCÍCULOS RECIBIDOS', value: received, helper: 'Kardex actualizado' },
        { label: 'FASCÍCULOS RETRASADOS', value: late, helper: 'Requieren reclamación' },
        { label: 'RECLAMACIONES ENVIADAS', value: claimed, helper: 'Proveedor notificado' },
      ],
      publicaciones: serials.map((serial) => {
        const lastReceived = [...serial.issues].reverse().find((issue) => issue.state === ISSUE_STATE.Recibido);
        return {
          ...serial,
          issues: serial.issues.map((issue) => ({
            ...issue,
            clase: issueClass(issue.state),
            puedeRecibir: issue.state !== ISSUE_STATE.Recibido,
            puedeReclamar: isIssueClaimable(issue.state),
          })),
          ultimoRecibido: lastReceived?.label ?? '—',
          faltantes: serial.issues.filter((issue) => issue.state !== ISSUE_STATE.Recibido).length,
        };
      }),
    });
  },
  mount(root, ctx) {
    on(root, '[data-action="receive"]', 'click', async (_event, element) => {
      try {
        const result = await ctx.api.receiveSerial(element.dataset.issn ?? '', element.dataset.label ?? '');
        showToast(`Fascículo ${element.dataset.label} registrado como recibido.`, 'success');
        void result;
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo registrar el fascículo.', 'error');
      }
    });

    on(root, '[data-action="claim"]', 'click', async (_event, element) => {
      try {
        await ctx.api.claimSerial(element.dataset.issn ?? '', element.dataset.label ?? '');
        showToast(`Reclamación enviada por ${element.dataset.label}.`, 'success');
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo enviar la reclamación.', 'error');
      }
    });
  },
};
