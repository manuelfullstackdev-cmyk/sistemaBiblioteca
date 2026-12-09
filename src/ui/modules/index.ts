import type { ModuleId } from '../../domain/types';
import { circulationModule } from './circulation';
import { catalogacionModule } from './catalogacion';
import { adquisicionesModule } from './adquisiciones';
import { usuariosModule } from './usuarios';
import { opacModule } from './opac';
import { analiticasModule } from './analiticas';
import { illModule } from './ill';
import { seriadasModule } from './seriadas';
import { reservasModule } from './reservas';
import { repositorioModule } from './repositorio';
import { conectoresModule } from './conectores';
import { consorcioModule } from './consorcio';
import type { ModuleDefinition } from './shared';

/**
 * View registry. Each module owns its template (src/views/*.html) and its
 * view logic (src/ui/modules/*.ts); this file only wires them to the router.
 */
export const MODULES: Record<ModuleId, ModuleDefinition> = {
  circulacion: circulationModule,
  catalogacion: catalogacionModule,
  adquisiciones: adquisicionesModule,
  usuarios: usuariosModule,
  opac: opacModule,
  analiticas: analiticasModule,
  ill: illModule,
  seriadas: seriadasModule,
  reservas_academicas: reservasModule,
  repositorio: repositorioModule,
  conectores: conectoresModule,
  consorcio: consorcioModule,
};
