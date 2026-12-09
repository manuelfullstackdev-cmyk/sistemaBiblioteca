import { tpl } from './templates';

type Model = Record<string, unknown>;

/**
 * Registro de parciales compartidos. Las vistas HTML los incluyen con
 * `{{> nombre}}`; este mapa los hace explícitos para pruebas y auditorías de
 * arquitectura, y permite renderizarlos de forma aislada.
 */
export const VIEW_PARTS = {
  moduleKpis: (model: Model) => tpl('module-kpis', model),
  moduleTabs: (model: Model) => tpl('module-tabs', model),
  circulacionMostrador: (model: Model) => tpl('circulacion-mostrador', model),
  circulacionReservas: (model: Model) => tpl('circulacion-reservas', model),
  circulacionPoliticas: (model: Model) => tpl('circulacion-politicas', model),
  circulacionReservaModal: (model: Model) => tpl('circulacion-reserva-modal', model),
  opacReservaModal: (model: Model) => tpl('opac-reserva-modal', model),
  reservasNuevaModal: (model: Model) => tpl('reservas-nueva-modal', model),
} as const;

export type ViewPartId = keyof typeof VIEW_PARTS;

export function renderViewPart(id: ViewPartId, model: Model = {}): string {
  return VIEW_PARTS[id](model);
}
