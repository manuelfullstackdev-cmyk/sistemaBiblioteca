import { MODULES } from '../../domain/constants';
import type { OpacDoc } from '../../domain/types';
import { showToast, tag } from '../components';
import { tpl } from '../templates';
import { on, type ModuleDefinition } from './shared';

let query = '';
let formatFilter = '';
let accessFilter = '';
let ragAnswer = '';
let ragCitations: OpacDoc[] = [];

function docTags(doc: OpacDoc): { formatoTag: string; accesoTag: string } {
  return {
    formatoTag: tag(doc.format, doc.format === 'Recurso OA' ? 'teal' : doc.format === 'E-book' ? 'purple' : 'gray'),
    accesoTag: tag(doc.access, doc.openAccess ? 'green' : 'warn'),
  };
}

export const opacModule: ModuleDefinition = {
  id: 'opac',
  async render(ctx) {
    const result = await ctx.api.opacSearch(query, {
      format: formatFilter || undefined,
      openAccess: accessFilter === 'oa' ? true : accessFilter === 'licensed' ? false : undefined,
      branch: ctx.state.activeBranch,
    });
    const docs = ctx.state.opacCatalog;
    const hits = result.data.hits;
    const facets = result.data.facets;
    const tab = ctx.state.subTabs.opac ?? 'search';
    const reading = new Set(ctx.state.readingList);
    const listDocs = docs.filter((doc) => reading.has(doc.id));

    return tpl('opac', {
      index: MODULES.opac.index,
      eyebrow: MODULES.opac.eyebrow,
      title: MODULES.opac.title,
      kpis: [
        { label: 'RESULTADOS', value: hits.length, helper: query ? `Consulta: «${query}»` : 'Catálogo completo' },
        { label: 'ACCESO ABIERTO', value: facets.access.open, helper: 'Recursos OA enlazables' },
        { label: 'LISTA DE LECTURA', value: ctx.state.readingList.length, helper: 'Documentos guardados' },
        { label: 'FORMATOS INDEXADOS', value: facets.formats.length, helper: 'Facetas de descubrimiento' },
      ],
      tabs: [
        { id: 'search', label: 'Resultados', active: tab === 'search' },
        { id: 'rag', label: 'Asistente IA', active: tab === 'rag' },
        { id: 'list', label: 'Mi Lista', badge: String(ctx.state.readingList.length), active: tab === 'list' },
      ],
      tabSearch: tab === 'search',
      tabRag: tab === 'rag',
      tabList: tab === 'list',
      query,
      formatos: facets.formats.map((facet) => ({
        ...facet,
        selected: facet.value === formatFilter,
      })),
      oaSelected: accessFilter === 'oa',
      licensedSelected: accessFilter === 'licensed',
      facetasFormato: facets.formats,
      accesoAbierto: facets.access.open,
      accesoLicenciado: facets.access.licensed,
      resultados: hits.map((hit) => ({
        id: hit.doc.id,
        titulo: hit.doc.title,
        autor: hit.doc.author,
        year: hit.doc.year,
        idioma: hit.doc.language,
        resumen: hit.doc.summary,
        materias: hit.doc.subjects,
        sede: hit.doc.branch,
        ...docTags(hit.doc),
        inList: reading.has(hit.doc.id),
        listaLabel: reading.has(hit.doc.id) ? 'Quitar de la lista' : 'Añadir a la lista',
      })),
      sinResultados: hits.length === 0,
      totalLista: listDocs.length,
      lista: listDocs.map((doc) => ({
        id: doc.id,
        titulo: doc.title,
        autor: doc.author,
        year: doc.year,
        ...docTags(doc),
      })),
      sinLista: listDocs.length === 0,
      ragQuery: query,
      ragAnswer,
      ragCitations: ragCitations.map((doc) => ({ id: doc.id, titulo: doc.title, year: doc.year })),
      usuarios: ctx.state.patrons.map((patron) => ({
        id: patron.id,
        nombre: `${patron.firstName} ${patron.lastName}`,
        grupo: patron.group,
      })),
    });
  },
  mount(root, ctx) {
    const form = root.querySelector<HTMLFormElement>('#opac-search-form');
    form?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      query = String(data.get('query') ?? '').trim();
      formatFilter = String(data.get('format') ?? '');
      accessFilter = String(data.get('access') ?? '');
      await ctx.refresh();
    });

    on(root, '[data-action="toggle-list"]', 'click', async (_event, element) => {
      const docId = element.dataset.doc ?? '';
      try {
        const result = await ctx.api.toggleReadingList(docId);
        showToast(result.data.inList ? 'Documento añadido a la lista.' : 'Documento retirado de la lista.', 'success');
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo actualizar la lista.', 'error');
      }
    });

    on(root, '[data-action="place-hold"]', 'click', (_event, element) => {
      const docId = element.dataset.doc ?? '';
      const doc = ctx.state.opacCatalog.find((entry) => entry.id === docId);
      const hidden = root.querySelector<HTMLInputElement>('#opac-hold-doc-id');
      const label = root.querySelector<HTMLElement>('#opac-hold-doc');
      if (hidden) hidden.value = docId;
      if (label) label.textContent = `Documento: ${doc?.title ?? docId}. Seleccione el usuario que recogerá el ejemplar.`;
      const modal = document.getElementById('opac-hold-modal');
      const bootstrap = (window as unknown as { bootstrap?: { Modal: { getOrCreateInstance(el: Element): { show(): void } } } }).bootstrap;
      if (modal && bootstrap) bootstrap.Modal.getOrCreateInstance(modal).show();
    });

    const holdForm = root.querySelector<HTMLFormElement>('#opac-hold-form');
    holdForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!holdForm.checkValidity()) {
        holdForm.classList.add('was-validated');
        holdForm.querySelector<HTMLElement>(':invalid')?.focus();
        return;
      }
      const data = new FormData(holdForm);
      try {
        const hold = await ctx.api.placeOpacHold(String(data.get('docId')), String(data.get('patronId')));
        showToast(`Reserva ${hold.data.id} registrada en prioridad P${hold.data.priority}.`, 'success');
        const modal = document.getElementById('opac-hold-modal');
        const bootstrap = (window as unknown as { bootstrap?: { Modal: { getInstance(el: Element): { hide(): void } | null } } }).bootstrap;
        if (modal && bootstrap) bootstrap.Modal.getInstance(modal)?.hide();
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo registrar la reserva.', 'error');
      }
    });

    const ragForm = root.querySelector<HTMLFormElement>('#rag-form');
    ragForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!ragForm.checkValidity()) {
        ragForm.classList.add('was-validated');
        ragForm.querySelector<HTMLElement>(':invalid')?.focus();
        return;
      }
      const data = new FormData(ragForm);
      const question = String(data.get('query') ?? '');
      query = question;
      try {
        const answer = await ctx.api.opacRag(question);
        ragAnswer = answer.data.answer;
        ragCitations = answer.data.citations;
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo generar la respuesta.', 'error');
      }
    });
  },
};
