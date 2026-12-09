/**
 * Domain model for an Integrated Library System / Library Services Platform.
 * Mirrors the entity relationships and MARC21 / BIBFRAME structures described
 * in the architecture brief (docs/architecture.md).
 */

export type BranchCode = 'ALL' | 'CEN' | 'CIE' | 'SAL' | 'HEM';

export interface Branch {
  code: BranchCode;
  name: string;
  short: string;
  budgetTotal: number;
  parent: BranchCode | null;
}

export type PatronGroup =
  | 'Docente Investigador'
  | 'Estudiante Posgrado'
  | 'Estudiante Grado'
  | 'Investigador Externo';

/**
 * Estados del carné. Es la unión canónica: su espejo en runtime es
 * `PATRON_STATUS` en `src/domain/constants.ts` (validado con `satisfies`).
 */
export type PatronStatus = 'Activo' | 'Bloqueado' | 'Suspendido' | 'Expirado';

export type MaterialType =
  | 'Monografía'
  | 'Reserva 24h'
  | 'Reserva de curso'
  | 'Equipo RFID'
  | 'Revista'
  | 'DVD';

export type ItemStatus =
  | 'Disponible'
  | 'Prestado'
  | 'Reservado'
  | 'En tránsito'
  | 'Dañado'
  | 'Perdido'
  | 'En reparación';

export type HoldStatus =
  | 'En espera'
  | 'En espera (Prioritaria)'
  | 'Listo para recogida'
  | 'Cumplida'
  | 'Cancelada'
  | 'Expirada';

export type RoleId = 'admin' | 'cataloger' | 'circ' | 'acq';

export type CapabilityKey =
  | 'circulacion'
  | 'marc'
  | 'adquisiciones'
  | 'rbac'
  | 'ill'
  | 'preservacion';

export type ModuleId =
  | 'circulacion'
  | 'catalogacion'
  | 'adquisiciones'
  | 'usuarios'
  | 'opac'
  | 'analiticas'
  | 'ill'
  | 'seriadas'
  | 'reservas_academicas'
  | 'repositorio'
  | 'conectores'
  | 'consorcio';

export interface MarcField {
  tag: string;
  ind1: string;
  ind2: string;
  /** Raw subfield string, e.g. `$a Title : $b subtitle / $c author.` */
  subfields: string;
}

export interface MarcRecord {
  id: string;
  leader: string;
  fields: MarcField[];
}

export interface BibliographicRecord {
  id: string;
  title: string;
  author: string;
  isbn?: string;
  issn?: string;
  language: string;
  publication: string;
  edition?: string;
  subjects: string[];
  callNumber: string;
  marc: MarcRecord;
  createdAt: string;
  updatedAt: string;
}

export interface Item {
  id: string;
  bibId: string;
  barcode: string;
  callNumber: string;
  holdingBranchId: BranchCode;
  locationId: string;
  itemType: MaterialType;
  status: ItemStatus;
  borrowerId: string | null;
  dueDate: string | null;
  renewals: number;
  floatingHome: BranchCode;
  lastSeenAt: string;
}

export interface Patron {
  id: string;
  barcode: string;
  firstName: string;
  lastName: string;
  group: PatronGroup;
  branch: BranchCode;
  email: string;
  sso: string;
  status: PatronStatus;
  expirationDate: string;
  fines: number;
  loansCount: number;
  gdprAnonymized: boolean;
  createdAt: string;
}

export interface Loan {
  id: string;
  itemId: string;
  patronId: string;
  checkoutDate: string;
  dueDate: string;
  checkinDate: string | null;
  renewals: number;
  checkoutBranchId: BranchCode;
  fine: number;
}

export interface Hold {
  id: string;
  bibId: string;
  title: string;
  patronId: string;
  patronName: string;
  group: PatronGroup;
  priority: number;
  pickupBranch: BranchCode;
  status: HoldStatus;
  requestDate: string;
}

export interface LoanPolicy {
  id: string;
  group: PatronGroup;
  material: MaterialType;
  loanDays: number;
  maxRenewals: number;
  finePerDay: number;
  graceDays: number;
  maxLoans: number;
}

export interface Authority {
  id: string;
  heading: string;
  source: 'LCSH' | 'LCNAF / VIAF' | 'MeSH' | 'Tesauro local';
  uri: string;
  tag: string;
  linkedBibs: number;
}

export interface Budget {
  code: string;
  name: string;
  branch: BranchCode;
  allocated: number;
  encumbered: number;
  expended: number;
}

export type EdiStatus =
  | 'Pendiente EDI'
  | 'Enviado EDIFACT'
  | 'Confirmado EDIFACT'
  | 'Recibido Parcial'
  | 'Recibido Completo'
  | 'Error EDI';

export type InvoiceStatus =
  | 'Sin factura'
  | 'Pendiente'
  | 'Facturado INV-908'
  | 'En conciliación'
  | 'Pagado';

export interface PurchaseOrder {
  po: string;
  vendor: string;
  title: string;
  fund: string;
  branch: BranchCode;
  amount: number;
  currency: 'EUR' | 'USD' | 'MXN';
  ediStatus: EdiStatus;
  invoiceStatus: InvoiceStatus;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
  detail: string;
  level: 'info' | 'warn' | 'error';
}

export interface OpacDoc {
  id: string;
  title: string;
  author: string;
  year: number;
  format: 'Libro impreso' | 'Artículo CDI' | 'Recurso OA' | 'E-book';
  access: string;
  language: string;
  branch: BranchCode;
  openAccess: boolean;
  summary: string;
  subjects: string[];
  score?: number;
}

export interface IllRequest {
  id: string;
  direction: 'Solicitante' | 'Prestamista';
  title: string;
  partner: string;
  protocol: 'ISO 18626' | 'NCIP v2.02' | 'RapidILL';
  format: 'Copia Digital' | 'Préstamo Físico';
  turnaround: string;
  status:
    | 'Solicitado'
    | 'En Tránsito'
    | 'Recibido'
    | 'Entregado Digital'
    | 'Devuelto'
    | 'Cancelado';
  requestedAt: string;
  iso18626Id: string;
}

export type IssueState = 'Recibido' | 'Esperado' | 'Retrasado' | 'Reclamado';

export interface SerialIssue {
  label: string;
  state: IssueState;
  receivedAt?: string;
}

export interface Serial {
  issn: string;
  title: string;
  vendor: string;
  frequency: string;
  branch: BranchCode;
  pattern: string;
  issues: SerialIssue[];
}

export interface CourseReserve {
  code: string;
  course: string;
  instructor: string;
  students: number;
  lti: string;
  materialTitle: string;
  accessMode: 'E-book Ilimitado' | 'OER Abierto' | 'Reserva 2h (6 ej.)';
  unitCost: number;
  status: 'Activo' | 'Pausado';
}

export interface DublinCore {
  title: string;
  creator: string;
  date: string;
  identifier: string;
  rights: string;
  format: string;
}

export interface DigitalObject {
  id: string;
  title: string;
  type: string;
  branch: BranchCode;
  oaisStage: 'SIP' | 'AIP' | 'DIP';
  sha256: string;
  fixityOk: boolean;
  format: string;
  size: string;
  dc: DublinCore;
}

export interface DuplicateCandidate {
  id: string;
  titleA: string;
  sourceA: string;
  titleB: string;
  sourceB: string;
  similarity: number;
  merged: boolean;
}

export interface Sip2LogEntry {
  direction: 'in' | 'out';
  at: string;
  frame: string;
  note: string;
}

export interface Settings {
  libraryName: string;
  consortiumName: string;
  maxFineBlock: number;
  dueSoonDays: number;
  holidays: string[];
  loanPeriodNotice: string;
}

export interface AnalyticsPoint {
  month: string;
  physical: number;
  electronic: number;
}

export interface AppState {
  version: number;
  updatedAt: string;
  activeModule: ModuleId;
  activeBranch: BranchCode;
  ssoProfile: RoleId;
  subTabs: Partial<Record<ModuleId, string>>;
  settings: Settings;
  analytics: AnalyticsPoint[];
  branches: Branch[];
  patrons: Patron[];
  items: Item[];
  loans: Loan[];
  holds: Hold[];
  policies: LoanPolicy[];
  bibRecords: BibliographicRecord[];
  authorities: Authority[];
  budgets: Budget[];
  purchaseOrders: PurchaseOrder[];
  lastEdiPayload: string;
  rbacMatrix: Record<RoleId, Record<CapabilityKey, boolean>>;
  auditLogs: AuditEntry[];
  opacCatalog: OpacDoc[];
  readingList: string[];
  illRequests: IllRequest[];
  serials: Serial[];
  courseReserves: CourseReserve[];
  digitalObjects: DigitalObject[];
  duplicates: DuplicateCandidate[];
  sip2Log: Sip2LogEntry[];
}

export interface ApiMeta {
  requestId: string;
  timestamp: string;
  total?: number;
  page?: number;
  pageSize?: number;
}

export interface ApiEnvelope<T> {
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
  meta: ApiMeta;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
