import { calculateOverdueFine, evaluateCheckout, evaluateRenewal, findPolicy, nextHoldPriority } from '../domain/circulation';
import { todayIso } from '../domain/dates';
import { buildOrdersMessage } from '../domain/edi';
import { verifyFixity } from '../domain/metadata';
import { buildSip2Frame, parseSip2Frame } from '../domain/sip2';
import type {
  AppState,
  AuditEntry,
  CourseReserve,
  DigitalObject,
  Hold,
  IllRequest,
  Item,
  Loan,
  ModuleId,
  Patron,
  PurchaseOrder,
  RoleId,
  Serial,
  CapabilityKey,
  BranchCode,
} from '../domain/types';
import {
  COURSE_STATUS,
  EDI_STATUS,
  HOLD_STATUS,
  ILL_STATUS,
  INVOICE_STATUS,
  ISSUE_STATE,
  ITEM_STATUS,
  PATRON_STATUS,
  SCHEMA_VERSION,
  STORAGE_KEY,
} from '../domain/constants';
import { createSeedState } from './seed';

export { STORAGE_KEY };

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface CheckoutResult {
  ok: boolean;
  message: string;
  loan?: Loan;
  item?: Item;
  patron?: Patron;
  warnings: string[];
}

export interface CheckinResult {
  ok: boolean;
  message: string;
  fine: number;
  loan?: Loan;
  item?: Item;
}

let sequence = 0;
function nextId(prefix: string): string {
  sequence += 1;
  return `${prefix}-${Date.now().toString(36).toUpperCase()}${sequence.toString(36).toUpperCase()}`;
}

export class LibraryStore {
  private state: AppState;
  private readonly storage: StorageLike | null;
  private listeners = new Set<(state: AppState) => void>();

  constructor(options: { storage?: StorageLike | null; seed?: AppState } = {}) {
    this.storage = options.storage ?? null;
    this.state = this.load(options.seed);
  }

  private load(seed?: AppState): AppState {
    if (seed) return seed;
    try {
      const raw = this.storage?.getItem(STORAGE_KEY);
      if (!raw) return createSeedState();
      const parsed = JSON.parse(raw) as AppState;
      if (!parsed || parsed.version !== SCHEMA_VERSION || !Array.isArray(parsed.items) || !Array.isArray(parsed.patrons)) {
        return createSeedState();
      }
      return { ...createSeedState(), ...parsed };
    } catch {
      return createSeedState();
    }
  }

  getState(): AppState {
    return this.state;
  }

  subscribe(listener: (state: AppState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private commit(reason = 'update'): void {
    this.state = {
      ...this.state,
      updatedAt: new Date().toISOString(),
      loans: [...this.state.loans],
      items: [...this.state.items],
      patrons: [...this.state.patrons],
    };
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      /* storage quota / private mode: keep working in memory */
    }
    for (const listener of this.listeners) listener(this.state);
    void reason;
  }

  private audit(action: string, detail: string, level: AuditEntry['level'] = 'info', actor = 'Consola'): void {
    this.state.auditLogs = [
      {
        id: nextId('AUD'),
        at: new Date().toISOString(),
        actor,
        action,
        detail,
        level,
      },
      ...this.state.auditLogs,
    ].slice(0, 100);
  }

  reset(): void {
    this.state = createSeedState();
    this.storage?.removeItem(STORAGE_KEY);
    this.commit('reset');
  }

  exportJson(): string {
    return JSON.stringify(this.state, null, 2);
  }

  importJson(raw: string): void {
    const parsed = JSON.parse(raw) as AppState;
    if (!parsed || parsed.version !== SCHEMA_VERSION || !Array.isArray(parsed.items)) {
      throw new Error('El archivo no es un estado Bibliocore válido (versión 1).');
    }
    this.state = { ...createSeedState(), ...parsed };
    this.commit('import');
  }

  setModule(module: ModuleId): void {
    this.state.activeModule = module;
    this.commit('module');
  }

  setBranch(branch: BranchCode): void {
    this.state.activeBranch = branch;
    this.commit('branch');
  }

  setProfile(role: RoleId): void {
    this.state.ssoProfile = role;
    this.commit('profile');
  }

  setSubTab(module: ModuleId, tab: string): void {
    this.state.subTabs[module] = tab;
    this.commit('tab');
  }

  setReadingList(ids: string[]): void {
    this.state.readingList = ids;
    this.commit('reading-list');
  }

  // ---------------------------------------------------------------- circulation

  checkout(patronId: string, barcode: string): CheckoutResult {
    const patron = this.state.patrons.find((entry) => entry.id === patronId);
    const item = this.state.items.find((entry) => entry.barcode === barcode);
    if (!patron || !item) {
      return { ok: false, message: 'No se localizó el usuario o el ejemplar.', warnings: [] };
    }
    const policy = findPolicy(this.state.policies, patron.group, item.itemType);
    const decision = evaluateCheckout({
      patron,
      item,
      policy,
      loans: this.state.loans,
      holds: this.state.holds,
      settings: this.state.settings,
    });
    if (!decision.allowed || !decision.dueDate) {
      return { ok: false, message: decision.message, warnings: decision.warnings };
    }
    const now = new Date().toISOString();
    const loan: Loan = {
      id: nextId('LN'),
      itemId: item.id,
      patronId: patron.id,
      checkoutDate: todayIso(),
      dueDate: decision.dueDate,
      checkinDate: null,
      renewals: 0,
      checkoutBranchId: item.holdingBranchId,
      fine: 0,
    };
    this.state.loans = [...this.state.loans, loan];
    item.status = ITEM_STATUS.Prestado;
    item.borrowerId = patron.id;
    item.dueDate = decision.dueDate;
    item.renewals = 0;
    item.lastSeenAt = now;
    patron.loansCount += 1;
    const ownHold = this.state.holds.find(
      (hold) => hold.bibId === item.bibId && hold.patronId === patron.id && hold.status !== HOLD_STATUS.Cumplida,
    );
    if (ownHold) ownHold.status = HOLD_STATUS.Cumplida;
    this.audit(
      'Circulación',
      `Préstamo ${loan.id}: ${item.barcode} → ${patron.id}, vence ${loan.dueDate}`,
    );
    this.commit('checkout');
    return {
      ok: true,
      message: decision.message,
      loan,
      item,
      patron,
      warnings: decision.warnings,
    };
  }

  checkin(barcode: string): CheckinResult {
    const item = this.state.items.find((entry) => entry.barcode === barcode);
    if (!item) return { ok: false, message: 'Ejemplar no localizado.', fine: 0 };
    const loan = this.state.loans.find((entry) => entry.itemId === item.id && entry.checkinDate === null);
    if (!loan) return { ok: false, message: 'El ejemplar no tiene un préstamo activo.', fine: 0 };
    const patron = this.state.patrons.find((entry) => entry.id === loan.patronId);
    const policy = patron
      ? findPolicy(this.state.policies, patron.group, item.itemType)
      : this.state.policies[0];
    const fine = calculateOverdueFine(loan.dueDate, todayIso(), policy);
    loan.checkinDate = new Date().toISOString();
    loan.fine = fine;
    item.status = ITEM_STATUS.Disponible;
    item.borrowerId = null;
    item.dueDate = null;
    item.renewals = 0;
    item.lastSeenAt = new Date().toISOString();
    if (patron) {
      patron.fines = Math.round((patron.fines + fine) * 100) / 100;
      patron.loansCount = Math.max(0, patron.loansCount - 1);
    }
    this.audit(
      'Circulación',
      `Devolución ${item.barcode}${fine > 0 ? ` con multa de ${fine.toFixed(2)} €` : ' sin multa'}`,
      fine > 0 ? 'warn' : 'info',
    );
    this.commit('checkin');
    return {
      ok: true,
      message:
        fine > 0
          ? `Devolución registrada. Multa generada: ${fine.toFixed(2)} €.`
          : 'Devolución registrada sin sanción.',
      fine,
      loan,
      item,
    };
  }

  renew(barcode: string): CheckoutResult {
    const item = this.state.items.find((entry) => entry.barcode === barcode);
    if (!item) return { ok: false, message: 'Ejemplar no localizado.', warnings: [] };
    const loan = this.state.loans.find((entry) => entry.itemId === item.id && entry.checkinDate === null);
    if (!loan) return { ok: false, message: 'El ejemplar no tiene un préstamo activo.', warnings: [] };
    const patron = this.state.patrons.find((entry) => entry.id === loan.patronId);
    if (!patron) return { ok: false, message: 'Usuario del préstamo no localizado.', warnings: [] };
    const policy = findPolicy(this.state.policies, patron.group, item.itemType);
    const decision = evaluateRenewal({
      loan,
      item,
      patron,
      policy,
      holds: this.state.holds,
      settings: this.state.settings,
    });
    if (!decision.allowed || !decision.dueDate) {
      return { ok: false, message: decision.message, warnings: decision.warnings };
    }
    loan.renewals += 1;
    loan.dueDate = decision.dueDate;
    item.renewals = loan.renewals;
    item.dueDate = decision.dueDate;
    this.audit('Circulación', `Renovación ${item.barcode}: nuevo vencimiento ${loan.dueDate}`);
    this.commit('renew');
    return { ok: true, message: decision.message, loan, item, patron, warnings: decision.warnings };
  }

  clearPatronFine(patronId: string): Patron | null {
    const patron = this.state.patrons.find((entry) => entry.id === patronId);
    if (!patron) return null;
    const amount = patron.fines;
    patron.fines = 0;
    patron.status = PATRON_STATUS.Activo;
    this.audit('Circulación', `Sanciones saldadas para ${patron.id}: ${amount.toFixed(2)} €`, 'warn');
    this.commit('fine');
    return patron;
  }

  addHold(input: { bibId: string; patronId: string; pickupBranch: BranchCode }): Hold | null {
    const patron = this.state.patrons.find((entry) => entry.id === input.patronId);
    const bib = this.state.bibRecords.find((entry) => entry.id === input.bibId);
    const doc = this.state.opacCatalog.find((entry) => entry.id === input.bibId);
    const title = bib?.title ?? doc?.title;
    if (!patron || !title) return null;
    const priority = nextHoldPriority(this.state.holds);
    const hold: Hold = {
      id: nextId('RES'),
      bibId: input.bibId,
      title,
      patronId: patron.id,
      patronName: `${patron.firstName} ${patron.lastName}`,
      group: patron.group,
      priority,
      pickupBranch: input.pickupBranch,
      status:
        patron.group === 'Docente Investigador'
          ? HOLD_STATUS['En espera (Prioritaria)']
          : HOLD_STATUS['En espera'],
      requestDate: todayIso(),
    };
    this.state.holds = [...this.state.holds, hold];
    this.audit('Reservas', `Reserva ${hold.id} para ${patron.id} sobre ${input.bibId} (P${priority})`);
    this.commit('hold');
    return hold;
  }

  setHoldStatus(holdId: string, status: Hold['status']): Hold | null {
    const hold = this.state.holds.find((entry) => entry.id === holdId);
    if (!hold) return null;
    hold.status = status;
    this.audit('Reservas', `Reserva ${hold.id} → ${status}`);
    this.commit('hold');
    return hold;
  }

  updatePolicy(id: string, patch: Partial<Pick<AppState['policies'][number], 'loanDays' | 'maxRenewals' | 'finePerDay' | 'graceDays'>>): void {
    const policy = this.state.policies.find((entry) => entry.id === id);
    if (!policy) return;
    Object.assign(policy, patch);
    this.audit('Políticas', `Política ${id} actualizada (${policy.loanDays} días, ${policy.maxRenewals} ren.)`);
    this.commit('policy');
  }

  // ------------------------------------------------------------------ catalog

  updateMarcField(recordId: string, index: number, patch: { tag?: string; ind1?: string; ind2?: string; subfields?: string }): boolean {
    const bib = this.state.bibRecords.find((entry) => entry.id === recordId);
    const field = bib?.marc.fields[index];
    if (!bib || !field) return false;
    Object.assign(field, patch);
    bib.updatedAt = todayIso();
    this.audit('Catalogación', `Campo ${field.tag} actualizado en ${recordId}`);
    this.commit('marc');
    return true;
  }

  addMarcField(recordId: string, tag: string, subfields: string): boolean {
    const bib = this.state.bibRecords.find((entry) => entry.id === recordId);
    if (!bib) return false;
    if (!/^\d{3}$/.test(tag)) return false;
    bib.marc.fields.push({ tag, ind1: ' ', ind2: ' ', subfields });
    bib.updatedAt = todayIso();
    this.audit('Catalogación', `Campo ${tag} añadido en ${recordId}`);
    this.commit('marc');
    return true;
  }

  removeMarcField(recordId: string, index: number): boolean {
    const bib = this.state.bibRecords.find((entry) => entry.id === recordId);
    if (!bib || bib.marc.fields[index]?.tag === '245') return false;
    const [removed] = bib.marc.fields.splice(index, 1);
    bib.updatedAt = todayIso();
    this.audit('Catalogación', `Campo ${removed.tag} eliminado en ${recordId}`, 'warn');
    this.commit('marc');
    return true;
  }

  linkAuthority(authorityId: string, bibId: string): boolean {
    const authority = this.state.authorities.find((entry) => entry.id === authorityId);
    const bib = this.state.bibRecords.find((entry) => entry.id === bibId);
    if (!authority || !bib) return false;
    authority.linkedBibs += 1;
    this.audit('Autoridades', `Autoridad ${authority.id} vinculada a ${bib.id}`);
    this.commit('authority');
    return true;
  }

  importRemoteRecord(record: { title: string; author: string; year: string; isbn: string; source: string }): string {
    const id = nextId('BIB');
    const now = todayIso();
    this.state.bibRecords = [
      {
        id,
        title: record.title,
        author: record.author,
        isbn: record.isbn,
        language: 'spa',
        publication: `${record.source}, ${record.year}.`,
        subjects: [],
        callNumber: 'IMPORT-Z39.50',
        createdAt: now,
        updatedAt: now,
        marc: {
          id,
          leader: '00000nam a2200000 i 4500',
          fields: [
            { tag: '001', ind1: ' ', ind2: ' ', subfields: record.source.toLowerCase().replace(/\s+/g, '-') },
            { tag: '020', ind1: ' ', ind2: ' ', subfields: `$a ${record.isbn}` },
            { tag: '100', ind1: '1', ind2: ' ', subfields: `$a ${record.author}, $e autor.` },
            { tag: '245', ind1: '1', ind2: '0', subfields: `$a ${record.title} / $c ${record.author}.` },
            { tag: '264', ind1: ' ', ind2: '1', subfields: `$a [Importado] : $b ${record.source}, $c ${record.year}.` },
          ],
        },
      },
      ...this.state.bibRecords,
    ];
    this.audit('Catalogación', `Registro ${id} importado desde ${record.source}`);
    this.commit('import');
    return id;
  }

  createBibliographicRecord(title: string, author: string): string {
    const id = nextId('BIB');
    const now = todayIso();
    const isbn = '978' + String(Math.floor(Math.random() * 1e10)).padStart(10, '0');
    this.state.bibRecords = [
      {
        id,
        title,
        author,
        isbn,
        language: 'spa',
        publication: 'Sin publicar, 2026.',
        subjects: [],
        callNumber: 'PENDIENTE',
        createdAt: now,
        updatedAt: now,
        marc: {
          id,
          leader: '00000nam a2200000 i 4500',
          fields: [
            { tag: '001', ind1: ' ', ind2: ' ', subfields: id.toLowerCase() },
            { tag: '020', ind1: ' ', ind2: ' ', subfields: `$a ${isbn}` },
            { tag: '100', ind1: '1', ind2: ' ', subfields: `$a ${author || 'Autor desconocido'}, $e autor.` },
            { tag: '245', ind1: '1', ind2: '0', subfields: `$a ${title} / $c ${author || 'Autor desconocido'}.` },
            { tag: '264', ind1: ' ', ind2: '1', subfields: '$a [Lugar] : $b [Editorial], $c 2026.' },
          ],
        },
      },
      ...this.state.bibRecords,
    ];
    this.audit('Catalogación', `Registro ${id} creado: ${title}`);
    this.commit('marc');
    return id;
  }

  // -------------------------------------------------------------- acquisitions

  sendEdi(poNumber: string): string | null {
    const po = this.state.purchaseOrders.find((entry) => entry.po === poNumber);
    if (!po) return null;
    const payload = buildOrdersMessage(po, 'GOBI_EBSCO', 'BIBLIOCORE_LSP');
    po.ediStatus = EDI_STATUS['Enviado EDIFACT'];
    this.state.lastEdiPayload = payload;
    this.audit('Adquisiciones', `ORDERS EDIFACT enviado para ${po.po}`);
    this.commit('edi');
    return payload;
  }

  receiveInvoice(poNumber: string): PurchaseOrder | null {
    const po = this.state.purchaseOrders.find((entry) => entry.po === poNumber);
    if (!po) return null;
    po.ediStatus = EDI_STATUS['Recibido Completo'];
    po.invoiceStatus = INVOICE_STATUS.Pagado;
    const budget = this.state.budgets.find((entry) => entry.code === po.fund);
    if (budget) {
      budget.expended = Math.round((budget.expended + po.amount) * 100) / 100;
      budget.encumbered = Math.max(0, budget.encumbered - po.amount);
    }
    this.audit('Adquisiciones', `Factura conciliada y pagada para ${po.po}`);
    this.commit('invoice');
    return po;
  }

  createPurchaseOrder(input: { vendor: string; title: string; fund: string; amount: number; branch: BranchCode }): PurchaseOrder {
    const po: PurchaseOrder = {
      po: `PO-2026-${450 + this.state.purchaseOrders.length}`,
      vendor: input.vendor,
      title: input.title,
      fund: input.fund,
      branch: input.branch,
      amount: input.amount,
      currency: 'EUR',
      ediStatus: EDI_STATUS['Pendiente EDI'],
      invoiceStatus: INVOICE_STATUS['Sin factura'],
      createdAt: todayIso(),
    };
    this.state.purchaseOrders = [po, ...this.state.purchaseOrders];
    this.audit('Adquisiciones', `Orden ${po.po} creada (${po.amount.toFixed(2)} €)`);
    this.commit('po');
    return po;
  }

  // -------------------------------------------------------------------- users

  toggleRbac(role: RoleId, capability: CapabilityKey): boolean {
    const current = this.state.rbacMatrix[role]?.[capability] ?? false;
    this.state.rbacMatrix[role][capability] = !current;
    this.audit('RBAC', `Permiso ${capability} para ${role} → ${!current ? 'concedido' : 'revocado'}`, 'warn');
    this.commit('rbac');
    return !current;
  }

  anonymizePatron(patronId: string): Patron | null {
    const patron = this.state.patrons.find((entry) => entry.id === patronId);
    if (!patron) return null;
    patron.firstName = 'Usuario';
    patron.lastName = 'Anonimizado';
    patron.email = `anon-${patron.id.toLowerCase()}@privacidad.local`;
    patron.sso = 'redacted';
    patron.gdprAnonymized = true;
    this.audit('GDPR', `Datos personales anonimizados para ${patron.id}`, 'warn');
    this.commit('gdpr');
    return patron;
  }

  gdprSweep(): { patchedLoans: number; anonymizedPatrons: number } {
    let patchedLoans = 0;
    for (const loan of this.state.loans) {
      if (loan.checkinDate !== null && loan.patronId !== 'ANON') {
        loan.patronId = 'ANON';
        loan.fine = 0;
        patchedLoans += 1;
      }
    }
    let anonymizedPatrons = 0;
    for (const patron of this.state.patrons) {
      if (!patron.gdprAnonymized) {
        patron.firstName = 'Usuario';
        patron.lastName = 'Anonimizado';
        patron.email = `anon-${patron.id.toLowerCase()}@privacidad.local`;
        patron.sso = 'redacted';
        patron.gdprAnonymized = true;
        anonymizedPatrons += 1;
      }
    }
    this.audit('GDPR', `Barrido GDPR: ${patchedLoans} préstamos cerrados y ${anonymizedPatrons} perfiles`, 'warn');
    this.commit('gdpr');
    return { patchedLoans, anonymizedPatrons };
  }

  // --------------------------------------------------------------------- ill

  createIllRequest(input: { title: string; partner: string; protocol: IllRequest['protocol']; format: IllRequest['format']; direction: IllRequest['direction'] }): IllRequest {
    const request: IllRequest = {
      id: `ILL-${9045 + this.state.illRequests.length}`,
      direction: input.direction,
      title: input.title,
      partner: input.partner,
      protocol: input.protocol,
      format: input.format,
      turnaround: 'En curso',
      status: ILL_STATUS.Solicitado,
      requestedAt: new Date().toISOString(),
      iso18626Id: `ISO-18626-2026-${9045 + this.state.illRequests.length}`,
    };
    this.state.illRequests = [request, ...this.state.illRequests];
    this.audit('ILL', `Solicitud ${request.id} creada (${request.protocol})`);
    this.commit('ill');
    return request;
  }

  advanceIll(id: string): IllRequest | null {
    const request = this.state.illRequests.find((entry) => entry.id === id);
    if (!request) return null;
    const workflow: IllRequest['status'][] = [
      ILL_STATUS.Solicitado,
      ILL_STATUS['En Tránsito'],
      ILL_STATUS.Recibido,
      ILL_STATUS['Entregado Digital'],
      ILL_STATUS.Devuelto,
    ];
    const index = workflow.indexOf(request.status);
    if (index >= 0 && index < workflow.length - 1) {
      request.status = workflow[index + 1];
      this.audit('ILL', `Solicitud ${request.id} → ${request.status}`);
      this.commit('ill');
    }
    return request;
  }

  // ----------------------------------------------------------------- serials

  receiveSerial(issn: string, label: string): Serial | null {
    const serial = this.state.serials.find((entry) => entry.issn === issn);
    if (!serial) return null;
    const issue = serial.issues.find((entry) => entry.label === label);
    if (!issue) return null;
    issue.state = ISSUE_STATE.Recibido;
    issue.receivedAt = todayIso();
    this.audit('Seriadas', `Fascículo ${label} de ${issn} registrado como recibido`);
    this.commit('serial');
    return serial;
  }

  claimSerial(issn: string, label: string): Serial | null {
    const serial = this.state.serials.find((entry) => entry.issn === issn);
    if (!serial) return null;
    const issue = serial.issues.find((entry) => entry.label === label);
    if (!issue) return null;
    issue.state = ISSUE_STATE.Reclamado;
    this.audit('Seriadas', `Reclamación enviada al proveedor por ${label} (${issn})`, 'warn');
    this.commit('serial');
    return serial;
  }

  // --------------------------------------------------------------- courses

  addCourseReserve(input: Omit<CourseReserve, 'status'>): CourseReserve {
    const reserve: CourseReserve = { ...input, status: COURSE_STATUS.Activo };
    this.state.courseReserves = [reserve, ...this.state.courseReserves];
    this.audit('Reservas académicas', `Curso ${reserve.code} vinculado a ${reserve.materialTitle}`);
    this.commit('course');
    return reserve;
  }

  cycleCourseAccess(code: string): CourseReserve | null {
    const reserve = this.state.courseReserves.find((entry) => entry.code === code);
    if (!reserve) return null;
    const modes: CourseReserve['accessMode'][] = ['E-book Ilimitado', 'OER Abierto', 'Reserva 2h (6 ej.)'];
    const next = modes[(modes.indexOf(reserve.accessMode) + 1) % modes.length];
    reserve.accessMode = next;
    this.audit('Reservas académicas', `Curso ${code}: modo de acceso → ${next}`);
    this.commit('course');
    return reserve;
  }

  // ------------------------------------------------------------- repository

  verifyObjectFixity(id: string): { ok: boolean; message: string; object?: DigitalObject } {
    const object = this.state.digitalObjects.find((entry) => entry.id === id);
    if (!object) return { ok: false, message: 'Objeto no localizado.' };
    const result = verifyFixity(object);
    object.fixityOk = result.ok;
    this.audit('Preservación', `Fixity ${object.id}: ${result.ok ? 'OK' : 'discrepancia'}`, result.ok ? 'info' : 'error');
    this.commit('fixity');
    return { ...result, object };
  }

  promoteOais(id: string): DigitalObject | null {
    const object = this.state.digitalObjects.find((entry) => entry.id === id);
    if (!object) return null;
    const stages: DigitalObject['oaisStage'][] = ['SIP', 'AIP', 'DIP'];
    const next = stages[(stages.indexOf(object.oaisStage) + 1) % stages.length];
    object.oaisStage = next;
    this.audit('Preservación', `Objeto ${object.id} promovido a ${next}`);
    this.commit('oais');
    return object;
  }

  // ------------------------------------------------------------- connectors

  sip2Exchange(rawFrame: string): { request: string; response: string; description: string; ok: boolean } {
    const frame = parseSip2Frame(rawFrame);
    const now = new Date().toISOString();
    this.state.sip2Log = [
      ...this.state.sip2Log,
      { direction: 'in', at: now, frame: frame.raw, note: `Trama ${frame.code}` },
    ];
    let response = '';
    let ok = false;
    if (!frame.checksumOk && rawFrame.trim() !== '') {
      response = buildSip2Frame('96', [['AF', 'Checksum inválido']]);
    } else if (frame.code === '93') {
      response = buildSip2Frame('94', [['AF', 'Login autorizado']]);
      ok = true;
    } else if (frame.code === '11') {
      const patron = this.state.patrons.find((entry) => entry.id === frame.fields.AA);
      if (!patron) {
        response = buildSip2Frame('12', [['AF', 'Usuario no encontrado']]);
      } else {
        const blocked = patron.status === PATRON_STATUS.Bloqueado;
        response = buildSip2Frame('12', [
          ['PS', blocked ? 'YYYYNNNNNNNNNN' : 'NNNNNNNNNNNNNN'],
          ['AO', frame.fields.AO ?? 'CEN'],
          ['AA', patron.id],
          ['AE', `${patron.firstName} ${patron.lastName}`],
          ['AF', blocked ? 'Usuario bloqueado' : 'Usuario habilitado'],
        ]);
        ok = true;
      }
    } else if (frame.code === '17') {
      const item = this.state.items.find((entry) => entry.barcode === frame.fields.AB);
      if (!item) {
        response = buildSip2Frame('18', [['AF', 'Ejemplar no encontrado']]);
      } else {
        const bib = this.state.bibRecords.find((entry) => entry.id === item.bibId);
        response = buildSip2Frame('18', [
          ['AB', item.barcode],
          ['AJ', bib?.title ?? ''],
          ['AP', item.holdingBranchId],
          ['AF', `Estado: ${item.status}`],
        ]);
        ok = true;
      }
    } else if (frame.code === '09') {
      const patron = this.state.patrons.find((entry) => entry.id === frame.fields.AA);
      const result = patron ? this.checkout(patron.id, frame.fields.AB ?? '') : { ok: false, message: 'Usuario no encontrado.' };
      response = buildSip2Frame('10', [
        ['OK', result.ok ? '1' : '0'],
        ['AB', frame.fields.AB ?? ''],
        ['AA', frame.fields.AA ?? ''],
        ['AJ', ''],
        ['AF', result.message],
      ]);
      ok = result.ok;
    } else {
      response = buildSip2Frame('96', [['AF', `Comando ${frame.code} no soportado`]]);
    }
    this.state.sip2Log = [
      ...this.state.sip2Log,
      { direction: 'out', at: new Date().toISOString(), frame: response.replace(/\r/g, ''), note: 'Respuesta generada' },
    ];
    this.commit('sip2');
    return {
      request: frame.raw,
      response,
      description: `${frame.code} · ${frame.checksumOk ? 'checksum OK' : 'checksum inválido'}`,
      ok,
    };
  }

  // ------------------------------------------------------------- consortium

  floatItem(barcode: string, targetBranch: BranchCode): Item | null {
    const item = this.state.items.find((entry) => entry.barcode === barcode);
    if (!item || targetBranch === 'ALL') return null;
    const previous = item.holdingBranchId;
    item.holdingBranchId = targetBranch;
    item.status = ITEM_STATUS['En tránsito'];
    this.audit('Consorcio', `Ejemplar ${barcode} flotado ${previous} → ${targetBranch}`, 'warn');
    this.commit('float');
    return item;
  }

  mergeDuplicate(id: string): boolean {
    const duplicate = this.state.duplicates.find((entry) => entry.id === id);
    if (!duplicate) return false;
    duplicate.merged = true;
    this.audit('Consorcio', `Duplicado ${id} fusionado (${duplicate.similarity}% similitud)`);
    this.commit('merge');
    return true;
  }

  placeOpacHold(docId: string, patronId: string): Hold | null {
    const doc = this.state.opacCatalog.find((entry) => entry.id === docId);
    const bib = this.state.bibRecords.find((entry) => entry.id === docId);
    if (!doc) return null;
    const bibId = bib?.id ?? doc.id;
    return this.addHold({
      bibId,
      patronId,
      pickupBranch: this.state.patrons.find((entry) => entry.id === patronId)?.branch ?? 'CEN',
    });
  }
}

export function createDefaultStore(): LibraryStore {
  const storage =
    typeof window !== 'undefined' && window.localStorage
      ? {
          getItem: (key: string) => window.localStorage.getItem(key),
          setItem: (key: string, value: string) => window.localStorage.setItem(key, value),
          removeItem: (key: string) => window.localStorage.removeItem(key),
        }
      : null;
  return new LibraryStore({ storage });
}


