import type { RemoteRecord } from '../../api/client';
import { MODULES } from '../../domain/constants';
import { buildSip2Frame, nowSip2Date } from '../../domain/sip2';
import { showToast, tag } from '../components';
import { tpl } from '../templates';
import { on, type ModuleDefinition } from './shared';

type SipCommand = '11' | '09' | '17' | '93';

let sipFrame = buildSip2Frame('11', [
  ['AO', 'CEN'],
  ['AA', 'PAT-2026-084'],
  ['AB', '312090048129'],
  ['BK', nowSip2Date()],
]);
let sipResponse = '';
let sipDescription = 'Listo para enviar una trama al socket SIP2 :6001.';
let remoteResults: RemoteRecord[] = [];
let oaiXml = '';
let oaiVerb = 'Identify';

function rebuildFrame(root: HTMLElement): void {
  const command = (root.querySelector<HTMLSelectElement>('#sip2-cmd')?.value ?? '11') as SipCommand;
  const patron = root.querySelector<HTMLSelectElement>('#sip2-patron')?.value ?? 'PAT-2026-084';
  const item = root.querySelector<HTMLSelectElement>('#sip2-item')?.value ?? '312090048129';
  const fields: Array<[string, string]> = [];
  if (command === '93') {
    fields.push(['CN', 'selfcheck01'], ['CO', 'CEN']);
  } else {
    fields.push(['AO', 'CEN'], ['AA', patron], ['BK', nowSip2Date()]);
    if (command !== '11') fields.push(['AB', item]);
  }
  sipFrame = buildSip2Frame(command, fields);
  const textarea = root.querySelector<HTMLTextAreaElement>('#sip2-frame');
  if (textarea) textarea.value = sipFrame;
}

export const conectoresModule: ModuleDefinition = {
  id: 'conectores',
  async render(ctx) {
    const tab = ctx.state.subTabs.conectores ?? 'sip2';
    if (tab === 'oai' && !oaiXml) {
      oaiXml = (await ctx.api.oai(oaiVerb)).data.xml;
    }
    const log = ctx.state.sip2Log;

    return tpl('conectores', {
      index: MODULES.conectores.index,
      eyebrow: MODULES.conectores.eyebrow,
      title: MODULES.conectores.title,
      kpis: [
        { label: 'TRAMAS SIP2', value: log.length, helper: 'Autoservicio CEN' },
        { label: 'LATENCIA SIP2', value: '14 ms', helper: 'Socket TCP :6001' },
        { label: 'RESULTADOS Z39.50', value: remoteResults.length, helper: 'Catálogos remotos' },
        { label: 'OAI-PMH', value: oaiXml ? 'OK' : '—', helper: 'Europeana / OpenAIRE' },
      ],
      tabs: [
        { id: 'sip2', label: 'Terminal SIP2', active: tab === 'sip2' },
        { id: 'z3950', label: 'Z39.50 / SRU', active: tab === 'z3950' },
        { id: 'oai', label: 'OAI-PMH', active: tab === 'oai' },
      ],
      tabSip2: tab === 'sip2',
      tabZ3950: tab === 'z3950',
      tabOai: tab === 'oai',
      sipFrame,
      sipResponse: sipResponse || '— Sin respuesta todavía —',
      sipDescription,
      log: log
        .slice()
        .reverse()
        .map((entry) => ({
          hora: entry.at.slice(11, 19),
          frame: entry.frame,
          note: entry.note,
          direccionTag: tag(entry.direction === 'in' ? '→ in' : '← out', entry.direction === 'in' ? 'purple' : 'green'),
        })),
      totalLog: log.length,
      usuarios: ctx.state.patrons.map((patron) => ({
        id: patron.id,
        nombre: `${patron.firstName} ${patron.lastName}`,
      })),
      ejemplares: ctx.state.items.map((item) => ({
        barcode: item.barcode,
        titulo: ctx.state.bibRecords.find((bib) => bib.id === item.bibId)?.title ?? item.callNumber,
      })),
      remotos: remoteResults,
      oaiXml: oaiXml || '— Seleccione un verbo y consulte el endpoint —',
    });
  },
  mount(root, ctx) {
    const command = root.querySelector<HTMLSelectElement>('#sip2-cmd');
    command?.addEventListener('change', () => rebuildFrame(root));
    root.querySelector<HTMLSelectElement>('#sip2-patron')?.addEventListener('change', () => rebuildFrame(root));
    root.querySelector<HTMLSelectElement>('#sip2-item')?.addEventListener('change', () => rebuildFrame(root));

    const sipForm = root.querySelector<HTMLFormElement>('#sip2-form');
    sipForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const frame = root.querySelector<HTMLTextAreaElement>('#sip2-frame')?.value ?? '';
      if (!frame.trim()) {
        showToast('Introduzca una trama SIP2.', 'warn');
        return;
      }
      try {
        const result = await ctx.api.sip2(frame);
        sipResponse = result.data.response.replace(/\r/g, '\\r');
        sipDescription = result.data.description;
        showToast(result.data.ok ? 'Trama procesada por el servidor SIP2.' : 'El servidor respondió con error.', result.data.ok ? 'success' : 'warn');
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo enviar la trama.', 'error');
      }
    });

    const zForm = root.querySelector<HTMLFormElement>('#z-form');
    zForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!zForm.checkValidity()) {
        zForm.classList.add('was-validated');
        zForm.querySelector<HTMLElement>(':invalid')?.focus();
        return;
      }
      const data = new FormData(zForm);
      try {
        const result = await ctx.api.z3950(String(data.get('query')), String(data.get('target')));
        remoteResults = result.data;
        showToast(`${remoteResults.length} registro(s) recuperados por Z39.50/SRU.`, 'success');
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'La búsqueda remota falló.', 'error');
      }
    });

    on(root, '[data-action="import"]', 'click', async (_event, element) => {
      const record = remoteResults.find((entry) => entry.id === element.dataset.id);
      if (!record) return;
      try {
        const result = await ctx.api.importRemote(record);
        showToast(`Registro importado como ${result.data.id}.`, 'success');
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo importar el registro.', 'error');
      }
    });

    const oaiForm = root.querySelector<HTMLFormElement>('#oai-form');
    oaiForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(oaiForm);
      oaiVerb = String(data.get('verb'));
      try {
        const result = await ctx.api.oai(oaiVerb);
        oaiXml = result.data.xml;
        showToast(`Respuesta OAI-PMH (${oaiVerb}) recibida.`, 'success');
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'La consulta OAI-PMH falló.', 'error');
      }
    });
  },
};
