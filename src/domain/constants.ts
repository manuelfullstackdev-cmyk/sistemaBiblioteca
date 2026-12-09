import type {
  CapabilityKey,
  CourseReserve,
  EdiStatus,
  HoldStatus,
  IllRequest,
  InvoiceStatus,
  ItemStatus,
  IssueState,
  ModuleId,
  PatronStatus,
  RoleId,
} from './types';

/** Identidad y versiones del producto. */
export const APP_NAME = 'Bibliocore LSP';
export const APP_VERSION = '1.0.0';
export const SCHEMA_VERSION = 1;
export const STORAGE_KEY = 'bibliocore.lsp.state.v1';

/**
 * Estados del carné en tiempo de ejecución. La unión canónica es `PatronStatus`
 * (`src/domain/types.ts`); `satisfies` obliga a que este mapa cubra exactamente
 * esa unión, así que añadir un estado al tipo sin su constante rompe el build.
 */
export const PATRON_STATUS = {
  Activo: 'Activo',
  Bloqueado: 'Bloqueado',
  Suspendido: 'Suspendido',
  Expirado: 'Expirado',
} as const satisfies Record<PatronStatus, PatronStatus>;

/** Estados que impiden el préstamo por sanción administrativa. */
export const PATRON_BLOCKING_STATUSES: readonly PatronStatus[] = [
  PATRON_STATUS.Bloqueado,
  PATRON_STATUS.Suspendido,
];

/** `true` para los estados que el motor de circulación trata como bloqueo. */
export function isBlockingPatronStatus(status: PatronStatus): boolean {
  return PATRON_BLOCKING_STATUSES.includes(status);
}

/**
 * Estados del ejemplar. Espejo de `ItemStatus`; los mapas de estado de este
 * bloque usan la misma convención: claves y valores iguales, unión canónica en
 * `src/domain/types.ts` y `satisfies` para que falte o sobre un caso rompa el build.
 */
export const ITEM_STATUS = {
  Disponible: 'Disponible',
  Prestado: 'Prestado',
  Reservado: 'Reservado',
  'En tránsito': 'En tránsito',
  Dañado: 'Dañado',
  Perdido: 'Perdido',
  'En reparación': 'En reparación',
} as const satisfies Record<ItemStatus, ItemStatus>;

/** Estados de una reserva de ejemplar. Espejo de `HoldStatus`. */
export const HOLD_STATUS = {
  'En espera': 'En espera',
  'En espera (Prioritaria)': 'En espera (Prioritaria)',
  'Listo para recogida': 'Listo para recogida',
  Cumplida: 'Cumplida',
  Cancelada: 'Cancelada',
  Expirada: 'Expirada',
} as const satisfies Record<HoldStatus, HoldStatus>;

/** Reservas que esperan turno, sin ejemplar apartado todavía. */
export const HOLD_WAITING_STATUSES: readonly HoldStatus[] = [
  HOLD_STATUS['En espera'],
  HOLD_STATUS['En espera (Prioritaria)'],
];

/** Reservas que ocupan la cola del ejemplar: esperando turno o listas para recogida. */
export const HOLD_QUEUE_STATUSES: readonly HoldStatus[] = [
  ...HOLD_WAITING_STATUSES,
  HOLD_STATUS['Listo para recogida'],
];

/** Reservas cerradas: no admiten más transiciones. */
export const HOLD_CLOSED_STATUSES: readonly HoldStatus[] = [
  HOLD_STATUS.Cumplida,
  HOLD_STATUS.Cancelada,
];

export function isHoldWaiting(status: HoldStatus): boolean {
  return HOLD_WAITING_STATUSES.includes(status);
}

export function isHoldQueued(status: HoldStatus): boolean {
  return HOLD_QUEUE_STATUSES.includes(status);
}

export function isHoldClosed(status: HoldStatus): boolean {
  return HOLD_CLOSED_STATUSES.includes(status);
}

/** Estados de una solicitud de préstamo interbibliotecario. Espejo de `IllRequest['status']`. */
export const ILL_STATUS = {
  Solicitado: 'Solicitado',
  'En Tránsito': 'En Tránsito',
  Recibido: 'Recibido',
  'Entregado Digital': 'Entregado Digital',
  Devuelto: 'Devuelto',
  Cancelado: 'Cancelado',
} as const satisfies Record<IllRequest['status'], IllRequest['status']>;

/** Solicitudes ILL en curso: ni devueltas ni canceladas. */
export const ILL_ACTIVE_STATUSES: readonly IllRequest['status'][] = [
  ILL_STATUS.Solicitado,
  ILL_STATUS['En Tránsito'],
  ILL_STATUS.Recibido,
  ILL_STATUS['Entregado Digital'],
];

export function isIllActive(status: IllRequest['status']): boolean {
  return ILL_ACTIVE_STATUSES.includes(status);
}

/** Estados de un fascículo de publicación seriada. Espejo de `IssueState`. */
export const ISSUE_STATE = {
  Recibido: 'Recibido',
  Esperado: 'Esperado',
  Retrasado: 'Retrasado',
  Reclamado: 'Reclamado',
} as const satisfies Record<IssueState, IssueState>;

/** Fascículos que admiten reclamación al proveedor. */
export const ISSUE_CLAIMABLE_STATES: readonly IssueState[] = [
  ISSUE_STATE.Retrasado,
  ISSUE_STATE.Esperado,
];

export function isIssueClaimable(state: IssueState): boolean {
  return ISSUE_CLAIMABLE_STATES.includes(state);
}

/** Estados de la orden de compra en el flujo EDI. Espejo de `EdiStatus`. */
export const EDI_STATUS = {
  'Pendiente EDI': 'Pendiente EDI',
  'Enviado EDIFACT': 'Enviado EDIFACT',
  'Confirmado EDIFACT': 'Confirmado EDIFACT',
  'Recibido Parcial': 'Recibido Parcial',
  'Recibido Completo': 'Recibido Completo',
  'Error EDI': 'Error EDI',
} as const satisfies Record<EdiStatus, EdiStatus>;

/** Estados desde los que todavía se puede (re)enviar el mensaje EDIFACT. */
export const EDI_SENDABLE_STATUSES: readonly EdiStatus[] = [
  EDI_STATUS['Pendiente EDI'],
  EDI_STATUS['Error EDI'],
];

export function isEdiSendable(status: EdiStatus): boolean {
  return EDI_SENDABLE_STATUSES.includes(status);
}

/** Estados de factura de una orden. Espejo de `InvoiceStatus`. */
export const INVOICE_STATUS = {
  'Sin factura': 'Sin factura',
  Pendiente: 'Pendiente',
  'Facturado INV-908': 'Facturado INV-908',
  'En conciliación': 'En conciliación',
  Pagado: 'Pagado',
} as const satisfies Record<InvoiceStatus, InvoiceStatus>;

export function isInvoicePaid(status: InvoiceStatus): boolean {
  return status === INVOICE_STATUS.Pagado;
}

/** Estados de una reserva de curso. Espejo de `CourseReserve['status']`. */
export const COURSE_STATUS = {
  Activo: 'Activo',
  Pausado: 'Pausado',
} as const satisfies Record<CourseReserve['status'], CourseReserve['status']>;

/** Etapas del modelo OAIS. Espejo de `DigitalObject['oaisStage']`. */
export const OAIS_STAGE = {
  SIP: 'SIP',
  AIP: 'AIP',
  DIP: 'DIP',
} as const satisfies Record<'SIP' | 'AIP' | 'DIP', 'SIP' | 'AIP' | 'DIP'>;

/** Etiquetas de segmento UN/EDIFACT que exige `validateEdifact`. */
export const EDI_SEGMENTS = {
  UNB: 'UNB',
  UNH: 'UNH',
  BGM: 'BGM',
  LIN: 'LIN',
  UNZ: 'UNZ',
} as const;

/** Perfiles SSO simulados. La matriz de permisos vive en el estado (RBAC editable). */
export const ROLES: Record<RoleId, { name: string; initials: string; label: string }> = {
  admin: { name: 'Dra. Elena Navarro', initials: 'EN', label: 'SAML 2.0 · Admin Consorcial' },
  cataloger: { name: 'Prof. Isabel Vázquez', initials: 'IV', label: 'SAML 2.0 · Catalogador Senior' },
  circ: { name: 'Marcos Ruiz', initials: 'MR', label: 'OIDC · Circulación' },
  acq: { name: 'Laura Campos', initials: 'LC', label: 'SAML 2.0 · Adquisiciones' },
};

export const CAPABILITIES: Array<{ key: CapabilityKey; label: string; description: string }> = [
  { key: 'circulacion', label: 'Circulación', description: 'Préstamos, devoluciones, reservas y sanciones.' },
  { key: 'marc', label: 'Catalogación MARC21', description: 'Edición de registros y autoridades.' },
  { key: 'adquisiciones', label: 'Adquisiciones y EDI', description: 'Órdenes de compra, presupuesto y facturas.' },
  { key: 'rbac', label: 'Usuarios y RBAC', description: 'Altas, permisos y cumplimiento GDPR.' },
  { key: 'ill', label: 'Préstamo interbibliotecario', description: 'Solicitudes NCIP / ISO 18626.' },
  { key: 'preservacion', label: 'Preservación digital', description: 'Objetos OAIS, fixity y metadatos METS.' },
];

export type NavGroupId = 'operaciones' | 'servicios' | 'gobernanza';

export interface ModuleMeta {
  id: ModuleId;
  /** Código visible en la barra lateral y el encabezado. */
  index: string;
  eyebrow: string;
  /** Título con el énfasis tipográfico del mockup (HTML de confianza). */
  title: string;
  titleText: string;
  navLabel: string;
  /** Icono Lucide de la barra lateral. */
  icon: string;
  group: NavGroupId;
  capability?: CapabilityKey;
}

export const NAV_GROUPS: Record<NavGroupId, string> = {
  operaciones: 'Operaciones y Colección',
  servicios: 'Servicios Académicos y Acceso',
  gobernanza: 'Gobernanza e Infraestructura',
};

export const ROLE_OPTIONS: Array<{ value: RoleId; label: string }> = [
  { value: 'admin', label: 'Admin Consorcial' },
  { value: 'cataloger', label: 'Catalogador Senior' },
  { value: 'circ', label: 'Circulación' },
  { value: 'acq', label: 'Adquisiciones' },
];

/** Una única fuente para navegación, router, títulos y permisos de módulo. */
export const MODULES: Record<ModuleId, ModuleMeta> = {
  circulacion: {
    id: 'circulacion',
    index: '01',
    eyebrow: 'CIRCULACIÓN Y SERVICIOS AL USUARIO',
    title: 'Circulación <strong>Avanzada</strong>',
    titleText: 'Circulación Avanzada',
    navLabel: 'Circulación Avanzada',
    icon: 'arrow-left-right',
    group: 'operaciones',
    capability: 'circulacion',
  },
  catalogacion: {
    id: 'catalogacion',
    index: '02',
    eyebrow: 'CATALOGACIÓN Y METADATOS',
    title: 'Catalogación <strong>MARC21 / BIBFRAME</strong>',
    titleText: 'Catalogación MARC21 / BIBFRAME',
    navLabel: 'Catalogación MARC21',
    icon: 'file-code-2',
    group: 'operaciones',
    capability: 'marc',
  },
  adquisiciones: {
    id: 'adquisiciones',
    index: '03',
    eyebrow: 'ADQUISICIONES Y PROVEEDORES',
    title: 'Adquisiciones <strong>&amp; EDI</strong>',
    titleText: 'Adquisiciones & EDI',
    navLabel: 'Adquisiciones & EDI',
    icon: 'shopping-cart',
    group: 'operaciones',
    capability: 'adquisiciones',
  },
  seriadas: {
    id: 'seriadas',
    index: '08',
    eyebrow: 'PUBLICACIONES SERIADAS',
    title: 'Control de <strong>Seriadas</strong>',
    titleText: 'Control de Seriadas',
    navLabel: 'Publicaciones Seriadas',
    icon: 'calendar-range',
    group: 'operaciones',
  },
  opac: {
    id: 'opac',
    index: '05',
    eyebrow: 'DESCUBRIMIENTO Y ACCESO',
    title: 'Descubrimiento <strong>OPAC con IA</strong>',
    titleText: 'Descubrimiento OPAC con IA',
    navLabel: 'Descubrimiento OPAC IA',
    icon: 'sparkles',
    group: 'servicios',
  },
  ill: {
    id: 'ill',
    index: '07',
    eyebrow: 'PRÉSTAMO INTERBIBLIOTECARIO',
    title: 'Préstamo ILL <strong>/ NCIP / ISO 18626</strong>',
    titleText: 'Préstamo ILL / NCIP / ISO 18626',
    navLabel: 'Préstamo ILL / NCIP',
    icon: 'globe',
    group: 'servicios',
    capability: 'ill',
  },
  reservas_academicas: {
    id: 'reservas_academicas',
    index: '09',
    eyebrow: 'SERVICIOS ACADÉMICOS',
    title: 'Reservas <strong>Académicas</strong>',
    titleText: 'Reservas Académicas',
    navLabel: 'Reservas Académicas',
    icon: 'graduation-cap',
    group: 'servicios',
  },
  repositorio: {
    id: 'repositorio',
    index: '10',
    eyebrow: 'PRESERVACIÓN DIGITAL',
    title: 'Repositorio <strong>OAIS</strong>',
    titleText: 'Repositorio OAIS',
    navLabel: 'Repositorio OAIS',
    icon: 'archive',
    group: 'servicios',
    capability: 'preservacion',
  },
  usuarios: {
    id: 'usuarios',
    index: '04',
    eyebrow: 'GOBERNANZA E IDENTIDAD',
    title: 'Usuarios, RBAC <strong>y GDPR</strong>',
    titleText: 'Usuarios, RBAC y GDPR',
    navLabel: 'Usuarios & RBAC',
    icon: 'shield-check',
    group: 'gobernanza',
    capability: 'rbac',
  },
  analiticas: {
    id: 'analiticas',
    index: '06',
    eyebrow: 'ANALÍTICA OPERATIVA',
    title: 'Analíticas <strong>y Reportes</strong>',
    titleText: 'Analíticas y Reportes',
    navLabel: 'Analíticas y Reportes',
    icon: 'bar-chart-3',
    group: 'gobernanza',
  },
  conectores: {
    id: 'conectores',
    index: '11',
    eyebrow: 'INTEROPERABILIDAD',
    title: 'Conectores <strong>Hardware y Protocolos</strong>',
    titleText: 'Conectores Hardware y Protocolos',
    navLabel: 'Conectores & SIP2',
    icon: 'cpu',
    group: 'gobernanza',
  },
  consorcio: {
    id: 'consorcio',
    index: '12',
    eyebrow: 'GESTIÓN CONSORCIAL',
    title: 'Consorcio <strong>y Multisede</strong>',
    titleText: 'Consorcio y Multisede',
    navLabel: 'Consorcio & Multisede',
    icon: 'network',
    group: 'gobernanza',
  },
};

export const MODULE_ORDER: ModuleId[] = [
  'circulacion',
  'catalogacion',
  'adquisiciones',
  'seriadas',
  'opac',
  'ill',
  'reservas_academicas',
  'repositorio',
  'usuarios',
  'analiticas',
  'conectores',
  'consorcio',
];

/** Códigos de ejemplo del lector RFID / escáner del encabezado. */
export const DEMO_BARCODES = [
  '312090048129',
  '312090051044',
  '312090063901',
  '312090077210',
  'PAT-2026-084',
];

/** Estado de los protocolos mostrado en el encabezado. */
export const PROTOCOLS = [
  { id: 'sip2', label: 'SIP2 :6001', latency: '14ms', module: 'conectores' as ModuleId, tab: 'sip2' },
  { id: 'z3950', label: 'Z39.50 :210', latency: '26ms', module: 'conectores' as ModuleId, tab: 'z3950' },
  { id: 'ncip', label: 'NCIP v2.02', latency: '19ms', module: 'ill' as ModuleId, tab: '' },
  { id: 'oaipmh', label: 'OAI-PMH 2.0', latency: 'OK', module: 'conectores' as ModuleId, tab: 'oai' },
];

/** Tonos de estado compartidos por tablas y badges (una sola fuente para UI y dominio). */
export const STATUS_TONES = {
  positive: [
    ITEM_STATUS.Disponible,
    PATRON_STATUS.Activo,
    ISSUE_STATE.Recibido,
    ILL_STATUS['Entregado Digital'],
    INVOICE_STATUS.Pagado,
    HOLD_STATUS.Cumplida,
    ILL_STATUS.Devuelto,
  ],
  danger: [
    PATRON_STATUS.Bloqueado,
    ISSUE_STATE.Retrasado,
    ITEM_STATUS.Perdido,
    ITEM_STATUS.Dañado,
    HOLD_STATUS.Cancelada,
    EDI_STATUS['Error EDI'],
    PATRON_STATUS.Expirado,
  ],
  warning: [
    ITEM_STATUS.Prestado,
    HOLD_STATUS['En espera'],
    HOLD_STATUS['En espera (Prioritaria)'],
    INVOICE_STATUS.Pendiente,
    EDI_STATUS['Pendiente EDI'],
    ITEM_STATUS['En tránsito'],
    ILL_STATUS['En Tránsito'],
    ISSUE_STATE.Reclamado,
    ITEM_STATUS['En reparación'],
    PATRON_STATUS.Suspendido,
  ],
  info: [
    HOLD_STATUS['Listo para recogida'],
    ITEM_STATUS.Reservado,
    ILL_STATUS.Solicitado,
    EDI_STATUS['Enviado EDIFACT'],
    EDI_STATUS['Recibido Parcial'],
  ],
} as const;

export const DEMO = {
  consolidatedBranch: 'ALL',
  defaultPatron: 'PAT-2026-084',
  defaultRecord: 'BIB-1001',
  maxFineBlock: 10,
  dueSoonDays: 3,
} as const;

export const MODULE_TAB_DEFAULTS: Partial<Record<ModuleId, string>> = {
  circulacion: 'desk',
  catalogacion: 'marc',
  adquisiciones: 'orders',
  usuarios: 'directory',
  repositorio: 'viewer',
  conectores: 'sip2',
};
