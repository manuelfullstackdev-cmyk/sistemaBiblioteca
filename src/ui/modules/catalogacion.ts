import { DEMO, MODULES } from '../../domain/constants';
import { bibframeToTurtle, marcSummary, validateMarc } from '../../domain/marc';
import type { BibframeGraph } from '../../domain/marc';
import { formatDate } from '../../domain/dates';
import { download, showToast } from '../components';
import { tpl } from '../templates';
import { on, withBusy, type ModuleDefinition } from './shared';

let selectedRecordId: string = DEMO.defaultRecord;

function severityTag(severity: 'error' | 'warning' | 'info'): string {
  if (severity === 'error') return '<span class="tag tag-red">Error</span>';
  if (severity === 'warning') return '<span class="tag tag-warn">Aviso</span>';
  return '<span class="tag tag-gray">Info</span>';
}

export const catalogacionModule: ModuleDefinition = {
  id: 'catalogacion',
  async render(ctx) {
    const catalog = await ctx.api.catalog();
    const records = catalog.data.records;
    if (!records.some((record) => record.id === selectedRecordId)) {
      selectedRecordId = records[0]?.id ?? DEMO.defaultRecord;
    }
    const record = records.find((entry) => entry.id === selectedRecordId) ?? records[0];
    if (!record) {
      return tpl('catalogacion', {
        index: MODULES.catalogacion.index,
        eyebrow: MODULES.catalogacion.eyebrow,
        title: MODULES.catalogacion.title,
        kpis: [],
        tabs: [],
        registros: [],
        leader: '',
        actualizado: '',
        validacionTag: '',
        tabMarc: false,
        tabBibframe: false,
        tabModel: false,
        tabAuthorities: false,
        contenidoTab: '',
        modalNuevoRegistro: '',
      });
    }

    const tab = ctx.state.subTabs.catalogacion ?? 'marc';
    const issues = validateMarc(record.marc);
    const summary = marcSummary(record.marc);
    let graph: BibframeGraph | null = null;
    if (tab === 'bibframe') {
      graph = (await ctx.api.bibframe(record.id)).data;
    }

    const tabs = [
      { id: 'marc', label: 'Editor MARC21', active: tab === 'marc' },
      { id: 'bibframe', label: 'BIBFRAME 2.0 / RDF', active: tab === 'bibframe' },
      { id: 'model', label: 'Modelo E-R', active: tab === 'model' },
      { id: 'authorities', label: 'Autoridades', active: tab === 'authorities' },
    ];

    const kpis = [
      { label: 'REGISTROS BIBLIOGRÁFICOS', value: records.length, helper: 'Catálogo consorcial' },
      { label: 'CAMPOS MARC21', value: record.marc.fields.length, helper: record.marc.leader.slice(0, 8) },
      { label: 'AUTORIDADES VINCULADAS', value: catalog.data.authorities.length, helper: 'LCSH · VIAF · MeSH' },
      {
        label: 'INCIDENCIAS DE VALIDACIÓN',
        value: issues.length,
        helper: issues.length === 0 ? 'Sin incidencias' : 'Revise el panel derecho',
      },
    ];

    const model: Record<string, unknown> = {
      index: MODULES.catalogacion.index,
      eyebrow: MODULES.catalogacion.eyebrow,
      title: MODULES.catalogacion.title,
      kpis,
      tabs,
      tabMarc: tab === 'marc',
      tabBibframe: tab === 'bibframe',
      tabModel: tab === 'model',
      tabAuthorities: tab === 'authorities',
      registros: records.map((entry) => ({
        id: entry.id,
        titulo: entry.title,
        seleccionado: entry.id === record.id,
      })),
      leader: record.marc.leader,
      actualizado: formatDate(record.updatedAt),
      validacionTag:
        issues.length === 0
          ? '<span class="tag tag-green">Válido</span>'
          : `<span class="tag tag-red">${issues.length} incidencia(s)</span>`,
      registroTitulo: record.title,
      campos: record.marc.fields.map((field, index) => ({
        index,
        tag: field.tag,
        ind1: field.ind1,
        ind2: field.ind2,
        subcampos: field.subfields,
        protegido: field.tag === '245',
      })),
      problemas: issues.map((issue) => ({
        severidadTag: severityTag(issue.severity),
        tag: issue.tag,
        mensaje: issue.message,
      })),
      incidencias: issues.length,
      sinIncidencias: issues.length === 0,
      resumenTitulo: summary.title,
      resumenAutor: summary.author,
      resumenIsbn: summary.isbn,
      resumenAnio: summary.year,
      bibframe: graph,
      turtle: graph ? bibframeToTurtle(graph) : '',
      autoridades: catalog.data.authorities.map((authority) => ({ ...authority })),
      ejemplares: ctx.state.items.filter((item) => item.bibId === record.id).length,
      usuarios: ctx.state.patrons.length,
      prestamos: ctx.state.loans.length,
    };
    const contenidoTab =
      tab === 'bibframe'
        ? tpl('catalogacion-bibframe', model)
        : tab === 'model'
          ? tpl('catalogacion-modelo', model)
          : tab === 'authorities'
            ? tpl('catalogacion-autoridades', model)
            : tpl('catalogacion-marc', model);

    return tpl('catalogacion', {
      ...model,
      contenidoTab,
      modalNuevoRegistro: tpl('catalogacion-nuevo-modal', model),
    });
  },
  mount(root, ctx) {
    const recordSelect = root.querySelector<HTMLSelectElement>('#marc-record-select');
    recordSelect?.addEventListener('change', () => {
      selectedRecordId = recordSelect.value;
      void ctx.refresh();
    });

    const save = root.querySelector<HTMLButtonElement>('[data-action="save-marc"]');
    save?.addEventListener('click', () => {
      void withBusy(save, async () => {
        const rows = root.querySelectorAll<HTMLTableRowElement>('tr[data-index]');
        for (const row of rows) {
          const index = Number(row.dataset.index);
          const tagInput = row.querySelector<HTMLInputElement>('[data-field="tag"]');
          const ind1 = row.querySelector<HTMLInputElement>('[data-field="ind1"]');
          const ind2 = row.querySelector<HTMLInputElement>('[data-field="ind2"]');
          const subfields = row.querySelector<HTMLInputElement>('[data-field="subfields"]');
          if (!tagInput?.checkValidity()) continue;
          await ctx.api.saveMarcField(selectedRecordId, index, {
            tag: tagInput.value,
            ind1: ind1?.value ?? ' ',
            ind2: ind2?.value ?? ' ',
            subfields: subfields?.value ?? '',
          });
        }
        showToast('Registro MARC21 guardado y validado.', 'success');
        await ctx.refresh();
      });
    });

    const addForm = root.querySelector<HTMLFormElement>('#marc-add-form');
    addForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!addForm.checkValidity()) {
        addForm.classList.add('was-validated');
        addForm.querySelector<HTMLElement>(':invalid')?.focus();
        return;
      }
      const data = new FormData(addForm);
      try {
        await ctx.api.addMarcField(selectedRecordId, String(data.get('tag')), String(data.get('subfields')));
        showToast('Campo MARC21 añadido.', 'success');
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo añadir el campo.', 'error');
      }
    });

    on(root, '[data-action="remove-field"]', 'click', async (_event, element) => {
      const index = Number(element.dataset.index);
      try {
        await ctx.api.removeMarcField(selectedRecordId, index);
        showToast('Campo eliminado del registro.', 'success');
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo eliminar el campo.', 'error');
      }
    });

    on(root, '[data-action="new-record"]', 'click', () => {
      const modal = document.getElementById('new-record-modal');
      const bootstrap = (window as unknown as { bootstrap?: { Modal: { getOrCreateInstance(el: Element): { show(): void } } } }).bootstrap;
      if (modal && bootstrap) bootstrap.Modal.getOrCreateInstance(modal).show();
    });

    const newForm = root.querySelector<HTMLFormElement>('#new-record-form');
    newForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!newForm.checkValidity()) {
        newForm.classList.add('was-validated');
        newForm.querySelector<HTMLElement>(':invalid')?.focus();
        return;
      }
      const data = new FormData(newForm);
      const result = await ctx.api.createBib(String(data.get('title')), String(data.get('author')));
      selectedRecordId = result.data.id;
      showToast(`Registro ${result.data.id} creado.`, 'success');
      const modal = document.getElementById('new-record-modal');
      const bootstrap = (window as unknown as { bootstrap?: { Modal: { getInstance(el: Element): { hide(): void } | null } } }).bootstrap;
      if (modal && bootstrap) bootstrap.Modal.getInstance(modal)?.hide();
      await ctx.refresh();
    });

    const exportButton = root.querySelector<HTMLButtonElement>('[data-action="export-rdf"]');
    exportButton?.addEventListener('click', () => {
      void withBusy(exportButton, async () => {
        const graph = (await ctx.api.bibframe(selectedRecordId)).data;
        download(`${selectedRecordId}.ttl`, bibframeToTurtle(graph), 'text/turtle;charset=utf-8');
        showToast('Serialización BIBFRAME Turtle descargada.', 'success');
      });
    });

    on(root, '[data-action="link-authority"]', 'click', async (_event, element) => {
      const id = element.dataset.authority ?? '';
      try {
        await ctx.api.linkAuthority(id, selectedRecordId);
        showToast('Autoridad vinculada al registro en edición.', 'success');
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo vincular la autoridad.', 'error');
      }
    });

    const authFilter = root.querySelector<HTMLInputElement>('#auth-filter');
    authFilter?.addEventListener('input', () => {
      const query = authFilter.value.trim().toLowerCase();
      root.querySelectorAll<HTMLTableRowElement>('#auth-table tbody tr').forEach((row) => {
        row.style.display = (row.dataset.heading ?? '').toLowerCase().includes(query) ? '' : 'none';
      });
    });

    const copyTurtle = root.querySelector<HTMLButtonElement>('[data-action="copy-turtle"]');
    copyTurtle?.addEventListener('click', () => {
      const panel = root.querySelector<HTMLElement>('#turtle-panel');
      if (!panel) return;
      void navigator.clipboard.writeText(panel.textContent ?? '').then(
        () => showToast('Turtle copiado al portapapeles.', 'success'),
        () => showToast('El navegador bloqueó el portapapeles.', 'warn'),
      );
    });
  },
};
