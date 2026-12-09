import { MODULES, OAIS_STAGE } from '../../domain/constants';
import { buildMets, dublinCoreXml } from '../../domain/metadata';
import { download, showToast, tag } from '../components';
import { tpl } from '../templates';
import { on, type ModuleDefinition } from './shared';

let selectedObjectId = 'OAIS-AIP-001';
let zoom = 1;

export const repositorioModule: ModuleDefinition = {
  id: 'repositorio',
  async render(ctx) {
    const result = await ctx.api.repository();
    const objects = result.data.objects;
    const object = objects.find((entry) => entry.id === selectedObjectId) ?? objects[0];
    if (!object) {
      return tpl('repositorio', {
        index: MODULES.repositorio.index,
        eyebrow: MODULES.repositorio.eyebrow,
        title: MODULES.repositorio.title,
        kpis: [],
        tabs: [],
        objetos: [],
        objeto: { dc: {}, oaisStage: '', sha256: '', size: '', format: '', type: '', fixityOk: false },
        zoom: 1,
        zoomPct: 100,
        fixityTag: '',
        mets: '',
      });
    }
    const tab = ctx.state.subTabs.repositorio ?? 'viewer';

    return tpl('repositorio', {
      index: MODULES.repositorio.index,
      eyebrow: MODULES.repositorio.eyebrow,
      title: MODULES.repositorio.title,
      kpis: [
        { label: 'OBJETOS DIGITALES', value: objects.length, helper: 'Repositorio OAIS' },
        { label: 'PAQUETES AIP', value: objects.filter((entry) => entry.oaisStage === OAIS_STAGE.AIP).length, helper: 'Archivo de preservación' },
        { label: 'PAQUETES DIP', value: objects.filter((entry) => entry.oaisStage === OAIS_STAGE.DIP).length, helper: 'Difusión' },
        { label: 'FIXITY VERIFICADO', value: objects.filter((entry) => entry.fixityOk).length, helper: 'SHA-256' },
      ],
      tabs: [
        { id: 'viewer', label: 'Visor HD', active: tab === 'viewer' },
        { id: 'metadata', label: 'Dublin Core / METS', active: tab === 'metadata' },
      ],
      tabViewer: tab === 'viewer',
      tabMetadata: tab === 'metadata',
      objetos: objects.map((entry) => ({
        ...entry,
        seleccionado: entry.id === object.id,
      })),
      objeto: object,
      zoom,
      zoomPct: Math.round(zoom * 100),
      fixityTag: object.fixityOk ? tag('Verificado', 'green') : tag('Discrepancia', 'red'),
      mets: buildMets(object),
    });
  },
  mount(root, ctx) {
    on(root, '[data-action="select-object"]', 'click', (_event, element) => {
      selectedObjectId = element.dataset.object ?? selectedObjectId;
      zoom = 1;
      void ctx.refresh();
    });

    on(root, '[data-action="zoom-in"]', 'click', () => {
      zoom = Math.min(2, Math.round((zoom + 0.25) * 100) / 100);
      void ctx.refresh();
    });
    on(root, '[data-action="zoom-out"]', 'click', () => {
      zoom = Math.max(0.5, Math.round((zoom - 0.25) * 100) / 100);
      void ctx.refresh();
    });
    on(root, '[data-action="zoom-reset"]', 'click', () => {
      zoom = 1;
      void ctx.refresh();
    });

    on(root, '[data-action="verify"]', 'click', async () => {
      try {
        const result = await ctx.api.verifyObject(selectedObjectId);
        showToast(result.data.message, result.data.ok ? 'success' : 'error');
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo verificar el fixity.', 'error');
      }
    });

    on(root, '[data-action="promote"]', 'click', async () => {
      try {
        const result = await ctx.api.promoteObject(selectedObjectId);
        showToast(`Objeto promovido a ${result.data.oaisStage}.`, 'success');
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo promover el objeto.', 'error');
      }
    });

    const object = ctx.state.digitalObjects.find((entry) => entry.id === selectedObjectId) ?? ctx.state.digitalObjects[0];
    on(root, '[data-action="download-mets"]', 'click', () => {
      if (!object) return;
      download(`${object.id}-mets.xml`, buildMets(object), 'application/xml;charset=utf-8');
      showToast('Paquete METS descargado.', 'success');
    });
    on(root, '[data-action="download-dc"]', 'click', () => {
      if (!object) return;
      download(`${object.id}-dc.xml`, dublinCoreXml(object), 'application/xml;charset=utf-8');
      showToast('Dublin Core descargado.', 'success');
    });
  },
};
