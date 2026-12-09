import { ILL_STATUS, isIllActive, MODULES } from '../../domain/constants';
import type { IllRequest } from '../../domain/types';
import { showToast, tag } from '../components';
import { tpl } from '../templates';
import { on, type ModuleDefinition } from './shared';

const ISO_PREVIEW = `<?xml version="1.0" encoding="UTF-8"?>
<ill-request-message xmlns="http://illstandard.org/ns/iso18626/1.0">
  <header>
    <supplying-agency-id>OCLC:ES-CEN-01</supplying-agency-id>
    <requesting-agency-id>OCLC:ES-UCM</requesting-agency-id>
    <timestamp>2026-12-09T10:45:00Z</timestamp>
  </header>
  <request>
    <requesting-agency-symbol>ES-CEN-01</requesting-agency-symbol>
    <bibliographic-info>
      <title>High-Scale Consortial Resource Sharing</title>
      <service-type>Copy</service-type>
    </bibliographic-info>
    <delivery-info>
      <delivery-method>Electronic</delivery-method>
    </delivery-info>
  </request>
</ill-request-message>`;

export const illModule: ModuleDefinition = {
  id: 'ill',
  async render(ctx) {
    const result = await ctx.api.ill();
    const requests = result.data;
    const tab = ctx.state.subTabs.ill ?? 'queue';
    const active = requests.filter((request) => isIllActive(request.status)).length;
    const delivered = requests.filter((request) => request.status === ILL_STATUS['Entregado Digital']).length;

    return tpl('ill', {
      index: MODULES.ill.index,
      eyebrow: MODULES.ill.eyebrow,
      title: MODULES.ill.title,
      kpis: [
        { label: 'SOLICITUDES ACTIVAS', value: active, helper: 'Cola consorcial' },
        { label: 'ENTREGAS DIGITALES', value: delivered, helper: 'Copia digital completada' },
        { label: 'PRÉSTAMO FÍSICO', value: requests.filter((request) => request.format === 'Préstamo Físico').length, helper: 'En tránsito o recibido' },
        { label: 'SOCIO PRINCIPAL', value: '4', helper: 'Redes ILL conectadas' },
      ],
      tabs: [
        { id: 'queue', label: 'Cola activa', active: tab === 'queue' },
        { id: 'new', label: 'Nueva solicitud', active: tab === 'new' },
      ],
      tabQueue: tab === 'queue',
      tabNew: tab === 'new',
      total: requests.length,
      solicitudes: requests.map((request) => ({
        ...request,
        direccionTag: tag(request.direction, request.direction === 'Solicitante' ? 'purple' : 'teal'),
        estadoTag: tag(request.status, request.status === ILL_STATUS['Entregado Digital'] ? 'green' : request.status === ILL_STATUS.Recibido ? 'teal' : 'warn'),
        puedeAvanzar: isIllActive(request.status),
      })),
      isoPreview: ISO_PREVIEW,
    });
  },
  mount(root, ctx) {
    on(root, '[data-action="advance"]', 'click', async (_event, element) => {
      const id = element.dataset.ill ?? '';
      try {
        const result = await ctx.api.advanceIll(id);
        showToast(`Solicitud ${id}: ${result.data.status}.`, 'success');
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo avanzar la solicitud.', 'error');
      }
    });

    const form = root.querySelector<HTMLFormElement>('#ill-form');
    form?.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!form.checkValidity()) {
        form.classList.add('was-validated');
        form.querySelector<HTMLElement>(':invalid')?.focus();
        return;
      }
      const data = new FormData(form);
      try {
        const result = await ctx.api.createIll({
          title: String(data.get('title')),
          partner: String(data.get('partner')),
          protocol: String(data.get('protocol')) as IllRequest['protocol'],
          format: String(data.get('format')) as IllRequest['format'],
          direction: String(data.get('direction')) as IllRequest['direction'],
        });
        showToast(`Solicitud ${result.data.id} registrada.`, 'success');
        ctx.store.setSubTab('ill', 'queue');
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo crear la solicitud.', 'error');
      }
    });
  },
};
