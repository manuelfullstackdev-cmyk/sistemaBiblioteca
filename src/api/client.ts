import { ILS_BENCHMARK, circulationCsv, circulationTrend, operationalKpis, usageByBranch, collectionByMaterial } from '../domain/analytics';
import { searchCatalog, buildRagAnswer, facetCounts } from '../domain/search';
import { buildMets, dublinCoreXml } from '../domain/metadata';
import { parseSip2Frame, type Sip2Frame } from '../domain/sip2';
import { marcToBibframe, validateMarc } from '../domain/marc';
import type { LibraryStore } from '../data/store';
import { ApiError, type ApiEnvelope, type AppState, type BranchCode, type CapabilityKey, type CourseReserve, type Hold, type IllRequest, type ModuleId, type OpacDoc, type PurchaseOrder, type RoleId, type Serial } from '../domain/types';
import { assertApiEnvelope } from './contract';

export type Scenario =
  | 'default'
  | 'empty'
  | 'error.400'
  | 'error.401'
  | 'error.404'
  | 'error.422'
  | 'error.500'
  | 'slow';

/** Flip to false (or open `?live=1`) to route session reads through the real API. */
export const USE_MOCK = true;
export const API_BASE_URL = '/api/v1';
export const SCENARIOS: Scenario[] = ['default', 'empty', 'error.400', 'error.401', 'error.404', 'error.422', 'error.500', 'slow'];

export interface ApiOptions {
  latencyMs?: number;
  scenario?: Scenario;
  useMock?: boolean;
}

export interface SessionPayload {
  state: AppState;
  permissions: Record<CapabilityKey, boolean>;
  branches: AppState['branches'];
}

export interface DeskPayload {
  patrons: AppState['patrons'];
  items: AppState['items'];
  holds: AppState['holds'];
  loans: AppState['loans'];
  policies: AppState['policies'];
  kpis: ReturnType<typeof operationalKpis>;
}

export interface AnalyticsPayload {
  kpis: ReturnType<typeof operationalKpis>;
  trend: ReturnType<typeof circulationTrend>;
  branches: ReturnType<typeof usageByBranch>;
  materials: ReturnType<typeof collectionByMaterial>;
  benchmark: typeof ILS_BENCHMARK;
}

export interface RemoteRecord {
  id: string;
  title: string;
  author: string;
  year: string;
  isbn: string;
  source: string;
  score: number;
}

export interface Sip2Exchange {
  request: string;
  response: string;
  description: string;
  ok: boolean;
  parsed: Sip2Frame;
}

const ERROR_STATUS: Partial<Record<Scenario, number>> = {
  'error.400': 400,
  'error.401': 401,
  'error.404': 404,
  'error.422': 422,
  'error.500': 500,
};

function requestId(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && 'randomUUID' in cryptoApi) return cryptoApi.randomUUID();
  return `req-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function meta(total?: number): ApiEnvelope<unknown>['meta'] {
  return {
    requestId: requestId(),
    timestamp: new Date().toISOString(),
    ...(total === undefined ? {} : { total }),
  };
}

/** Typed client over the in-browser mock API (swap `transport` for fetch in production). */
export class LibraryApi {
  private readonly latencyMs: number;
  private readonly scenario: Scenario;
  private readonly useMock: boolean;

  constructor(private readonly store: LibraryStore, options: ApiOptions = {}) {
    this.latencyMs = options.latencyMs ?? 160;
    this.scenario = options.scenario ?? 'default';
    this.useMock = options.useMock ?? USE_MOCK;
  }

  private async liveRequest<T>(path: string): Promise<ApiEnvelope<T>> {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      headers: { accept: 'application/json' },
    });
    if (!response.ok) {
      throw new ApiError(response.status, 'live_http_error', `El API respondió ${response.status}.`);
    }
    const payload: unknown = await response.json();
    return assertApiEnvelope<T>(payload);
  }

  get currentScenario(): Scenario {
    return this.scenario;
  }

  private async delay(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, this.latencyMs));
  }

  private failIfScenario(): void {
    const status = ERROR_STATUS[this.scenario];
    if (status) {
      throw new ApiError(status, `mock_${status}`, `Fallo simulado ${status} (escenario ${this.scenario}).`, {
        scenario: this.scenario,
      });
    }
  }

  private async request<T>(operation: string, handler: () => T): Promise<ApiEnvelope<T>> {
    this.failIfScenario();
    await this.delay();
    this.failIfScenario();
    const data = handler();
    void operation;
    return { data, meta: meta(Array.isArray(data) ? (data as unknown[]).length : undefined) };
  }

  async session(): Promise<ApiEnvelope<SessionPayload>> {
    if (!this.useMock) return this.liveRequest<SessionPayload>('/session');
    return this.request('session', () => {
      const state = this.store.getState();
      return {
        state,
        permissions: state.rbacMatrix[state.ssoProfile],
        branches: state.branches,
      };
    });
  }

  async desk(): Promise<ApiEnvelope<DeskPayload>> {
    return this.request('circulation.desk', () => {
      const state = this.store.getState();
      const empty = this.scenario === 'empty';
      return {
        patrons: empty ? [] : state.patrons,
        items: empty ? [] : state.items,
        holds: empty ? [] : state.holds,
        loans: empty ? [] : state.loans,
        policies: state.policies,
        kpis: operationalKpis(state),
      };
    });
  }

  async checkout(patronId: string, barcode: string): Promise<ApiEnvelope<ReturnType<LibraryStore['checkout']>>> {
    return this.request('circulation.checkout', () => this.store.checkout(patronId, barcode));
  }

  async checkin(barcode: string): Promise<ApiEnvelope<ReturnType<LibraryStore['checkin']>>> {
    return this.request('circulation.checkin', () => this.store.checkin(barcode));
  }

  async renew(barcode: string): Promise<ApiEnvelope<ReturnType<LibraryStore['renew']>>> {
    return this.request('circulation.renew', () => this.store.renew(barcode));
  }

  async clearFine(patronId: string): Promise<ApiEnvelope<{ ok: boolean; patronId: string }>> {
    return this.request('circulation.clearFine', () => {
      const patron = this.store.clearPatronFine(patronId);
      if (!patron) throw new ApiError(404, 'patron_not_found', 'Usuario no encontrado.');
      return { ok: true, patronId };
    });
  }

  async holds(): Promise<ApiEnvelope<Hold[]>> {
    return this.request('holds.list', () => (this.scenario === 'empty' ? [] : this.store.getState().holds));
  }

  async createHold(input: { bibId: string; patronId: string; pickupBranch: BranchCode }): Promise<ApiEnvelope<Hold>> {
    return this.request('holds.create', () => {
      const hold = this.store.addHold(input);
      if (!hold) throw new ApiError(422, 'hold_invalid', 'No se pudo crear la reserva con los datos indicados.');
      return hold;
    });
  }

  async setHoldStatus(holdId: string, status: Hold['status']): Promise<ApiEnvelope<Hold>> {
    return this.request('holds.update', () => {
      const hold = this.store.setHoldStatus(holdId, status);
      if (!hold) throw new ApiError(404, 'hold_not_found', 'Reserva no encontrada.');
      return hold;
    });
  }

  async updatePolicy(id: string, patch: { loanDays?: number; maxRenewals?: number; finePerDay?: number; graceDays?: number }): Promise<ApiEnvelope<{ ok: boolean }>> {
    return this.request('policies.update', () => {
      this.store.updatePolicy(id, patch);
      return { ok: true };
    });
  }

  async catalog(): Promise<ApiEnvelope<{ records: AppState['bibRecords']; authorities: AppState['authorities'] }>> {
    return this.request('catalog.list', () => ({
      records: this.scenario === 'empty' ? [] : this.store.getState().bibRecords,
      authorities: this.store.getState().authorities,
    }));
  }

  async saveMarcField(recordId: string, index: number, patch: { tag?: string; ind1?: string; ind2?: string; subfields?: string }): Promise<ApiEnvelope<{ ok: boolean; issues: ReturnType<typeof validateMarc> }>> {
    return this.request('catalog.updateField', () => {
      const ok = this.store.updateMarcField(recordId, index, patch);
      if (!ok) throw new ApiError(404, 'field_not_found', 'Campo MARC no encontrado.');
      const record = this.store.getState().bibRecords.find((entry) => entry.id === recordId);
      return { ok, issues: record ? validateMarc(record.marc) : [] };
    });
  }

  async addMarcField(recordId: string, tag: string, subfields: string): Promise<ApiEnvelope<{ ok: boolean }>> {
    return this.request('catalog.addField', () => {
      const ok = this.store.addMarcField(recordId, tag, subfields);
      if (!ok) throw new ApiError(422, 'field_invalid', 'Revise el tag y los subcampos introducidos.');
      return { ok };
    });
  }

  async removeMarcField(recordId: string, index: number): Promise<ApiEnvelope<{ ok: boolean }>> {
    return this.request('catalog.removeField', () => {
      const ok = this.store.removeMarcField(recordId, index);
      if (!ok) throw new ApiError(409, 'field_protected', 'El campo 245 no se puede eliminar.');
      return { ok };
    });
  }

  async createBib(title: string, author: string): Promise<ApiEnvelope<{ id: string }>> {
    return this.request('catalog.create', () => ({ id: this.store.createBibliographicRecord(title, author) }));
  }

  async bibframe(recordId: string): Promise<ApiEnvelope<ReturnType<typeof marcToBibframe>>> {
    return this.request('catalog.bibframe', () => {
      const state = this.store.getState();
      const bib = state.bibRecords.find((entry) => entry.id === recordId);
      if (!bib) throw new ApiError(404, 'bib_not_found', 'Registro no encontrado.');
      return marcToBibframe(bib.marc, bib, state.items);
    });
  }

  async linkAuthority(authorityId: string, bibId: string): Promise<ApiEnvelope<{ ok: boolean }>> {
    return this.request('catalog.linkAuthority', () => {
      const ok = this.store.linkAuthority(authorityId, bibId);
      if (!ok) throw new ApiError(404, 'authority_not_found', 'Autoridad o registro no encontrado.');
      return { ok };
    });
  }

  async importRemote(record: RemoteRecord): Promise<ApiEnvelope<{ id: string }>> {
    return this.request('catalog.importRemote', () => ({
      id: this.store.importRemoteRecord(record),
    }));
  }

  async acquisitions(): Promise<ApiEnvelope<{ orders: PurchaseOrder[]; budgets: AppState['budgets']; edi: string }>> {
    return this.request('acquisitions.list', () => ({
      orders: this.scenario === 'empty' ? [] : this.store.getState().purchaseOrders,
      budgets: this.store.getState().budgets,
      edi: this.store.getState().lastEdiPayload,
    }));
  }

  async sendEdi(po: string): Promise<ApiEnvelope<{ payload: string }>> {
    return this.request('acquisitions.sendEdi', () => {
      const payload = this.store.sendEdi(po);
      if (!payload) throw new ApiError(404, 'po_not_found', 'Orden de compra no encontrada.');
      return { payload };
    });
  }

  async receiveInvoice(po: string): Promise<ApiEnvelope<PurchaseOrder>> {
    return this.request('acquisitions.receive', () => {
      const order = this.store.receiveInvoice(po);
      if (!order) throw new ApiError(404, 'po_not_found', 'Orden de compra no encontrada.');
      return order;
    });
  }

  async createPurchaseOrder(input: { vendor: string; title: string; fund: string; amount: number; branch: BranchCode }): Promise<ApiEnvelope<PurchaseOrder>> {
    return this.request('acquisitions.create', () => this.store.createPurchaseOrder(input));
  }

  async users(): Promise<ApiEnvelope<{ patrons: AppState['patrons']; matrix: AppState['rbacMatrix']; audit: AppState['auditLogs'] }>> {
    return this.request('users.list', () => {
      const state = this.store.getState();
      return { patrons: this.scenario === 'empty' ? [] : state.patrons, matrix: state.rbacMatrix, audit: state.auditLogs };
    });
  }

  async toggleRbac(role: RoleId, capability: CapabilityKey): Promise<ApiEnvelope<{ enabled: boolean }>> {
    return this.request('users.toggleRbac', () => ({ enabled: this.store.toggleRbac(role, capability) }));
  }

  async anonymizePatron(patronId: string): Promise<ApiEnvelope<{ ok: boolean }>> {
    return this.request('users.anonymize', () => {
      const patron = this.store.anonymizePatron(patronId);
      if (!patron) throw new ApiError(404, 'patron_not_found', 'Usuario no encontrado.');
      return { ok: true };
    });
  }

  async gdprSweep(): Promise<ApiEnvelope<{ patchedLoans: number; anonymizedPatrons: number }>> {
    return this.request('users.gdprSweep', () => this.store.gdprSweep());
  }

  async opacSearch(query: string, filters: { format?: string; openAccess?: boolean; branch?: BranchCode } = {}): Promise<ApiEnvelope<{ hits: ReturnType<typeof searchCatalog>; facets: ReturnType<typeof facetCounts> }>> {
    return this.request('opac.search', () => {
      const docs = this.scenario === 'empty' ? [] : this.store.getState().opacCatalog;
      const hits = searchCatalog(docs, query, filters);
      return { hits, facets: facetCounts(docs) };
    });
  }

  async opacRag(query: string): Promise<ApiEnvelope<ReturnType<typeof buildRagAnswer>>> {
    return this.request('opac.rag', () => buildRagAnswer(query, this.store.getState().opacCatalog));
  }

  async toggleReadingList(docId: string): Promise<ApiEnvelope<{ inList: boolean }>> {
    return this.request('opac.readingList', () => {
      const state = this.store.getState();
      const current = new Set(state.readingList);
      if (current.has(docId)) current.delete(docId);
      else current.add(docId);
      this.store.setReadingList([...current]);
      return { inList: current.has(docId) };
    });
  }

  async placeOpacHold(docId: string, patronId: string): Promise<ApiEnvelope<Hold>> {
    return this.request('opac.placeHold', () => {
      const hold = this.store.placeOpacHold(docId, patronId);
      if (!hold) throw new ApiError(422, 'hold_invalid', 'No se pudo registrar la reserva.');
      return hold;
    });
  }

  async analytics(): Promise<ApiEnvelope<AnalyticsPayload>> {
    return this.request('analytics.snapshot', () => {
      const state = this.store.getState();
      return {
        kpis: operationalKpis(state),
        trend: circulationTrend(state),
        branches: usageByBranch(state),
        materials: collectionByMaterial(state),
        benchmark: ILS_BENCHMARK,
      };
    });
  }

  async analyticsCsv(): Promise<ApiEnvelope<{ csv: string }>> {
    return this.request('analytics.csv', () => ({ csv: circulationCsv(this.store.getState()) }));
  }

  async ill(): Promise<ApiEnvelope<IllRequest[]>> {
    return this.request('ill.list', () => (this.scenario === 'empty' ? [] : this.store.getState().illRequests));
  }

  async createIll(input: { title: string; partner: string; protocol: IllRequest['protocol']; format: IllRequest['format']; direction: IllRequest['direction'] }): Promise<ApiEnvelope<IllRequest>> {
    return this.request('ill.create', () => this.store.createIllRequest(input));
  }

  async advanceIll(id: string): Promise<ApiEnvelope<IllRequest>> {
    return this.request('ill.advance', () => {
      const request = this.store.advanceIll(id);
      if (!request) throw new ApiError(404, 'ill_not_found', 'Solicitud ILL no encontrada.');
      return request;
    });
  }

  async serials(): Promise<ApiEnvelope<Serial[]>> {
    return this.request('serials.list', () => (this.scenario === 'empty' ? [] : this.store.getState().serials));
  }

  async receiveSerial(issn: string, label: string): Promise<ApiEnvelope<{ ok: boolean }>> {
    return this.request('serials.receive', () => {
      const serial = this.store.receiveSerial(issn, label);
      if (!serial) throw new ApiError(404, 'issue_not_found', 'Fascículo no encontrado.');
      return { ok: true };
    });
  }

  async claimSerial(issn: string, label: string): Promise<ApiEnvelope<{ ok: boolean }>> {
    return this.request('serials.claim', () => {
      const serial = this.store.claimSerial(issn, label);
      if (!serial) throw new ApiError(404, 'issue_not_found', 'Fascículo no encontrado.');
      return { ok: true };
    });
  }

  async courses(): Promise<ApiEnvelope<{ courses: CourseReserve[] }>> {
    return this.request('courses.list', () => ({ courses: this.scenario === 'empty' ? [] : this.store.getState().courseReserves }));
  }

  async addCourse(input: Omit<CourseReserve, 'status'>): Promise<ApiEnvelope<CourseReserve>> {
    return this.request('courses.create', () => this.store.addCourseReserve(input));
  }

  async cycleCourse(code: string): Promise<ApiEnvelope<CourseReserve>> {
    return this.request('courses.cycle', () => {
      const course = this.store.cycleCourseAccess(code);
      if (!course) throw new ApiError(404, 'course_not_found', 'Curso no encontrado.');
      return course;
    });
  }

  async repository(): Promise<ApiEnvelope<{ objects: AppState['digitalObjects']; mets: string; dc: string }>> {
    return this.request('repository.list', () => {
      const state = this.store.getState();
      const object = state.digitalObjects[0];
      return {
        objects: this.scenario === 'empty' ? [] : state.digitalObjects,
        mets: object ? buildMets(object) : '',
        dc: object ? dublinCoreXml(object) : '',
      };
    });
  }

  async verifyObject(id: string): Promise<ApiEnvelope<ReturnType<LibraryStore['verifyObjectFixity']>>> {
    return this.request('repository.verify', () => this.store.verifyObjectFixity(id));
  }

  async promoteObject(id: string): Promise<ApiEnvelope<AppState['digitalObjects'][number]>> {
    return this.request('repository.promote', () => {
      const object = this.store.promoteOais(id);
      if (!object) throw new ApiError(404, 'object_not_found', 'Objeto digital no encontrado.');
      return object;
    });
  }

  async sip2(frame: string): Promise<ApiEnvelope<Sip2Exchange>> {
    return this.request('connectors.sip2', () => {
      const result = this.store.sip2Exchange(frame);
      return { ...result, parsed: parseSip2Frame(frame) };
    });
  }

  async z3950(query: string, target: string): Promise<ApiEnvelope<RemoteRecord[]>> {
    return this.request('connectors.z3950', () => {
      if (this.scenario === 'empty') return [];
      const seed: RemoteRecord[] = [
        {
          id: 'LC-884120',
          title: 'Library Automation Systems: A Practical Guide',
          author: 'Breeding, Marshall',
          year: '2024',
          isbn: '9780838919000',
          source: 'Library of Congress · Z39.50',
          score: 0.96,
        },
        {
          id: 'OCLC-991122',
          title: 'Consortial Resource Sharing and the ISO 18626 Standard',
          author: 'Field, Jonathan',
          year: '2025',
          isbn: '9781783307000',
          source: 'OCLC WorldCat · Z39.50',
          score: 0.91,
        },
        {
          id: 'SRU-2026-07',
          title: 'Metadata Futures: BIBFRAME, Linked Data and AI',
          author: 'Navarro, Elena',
          year: '2026',
          isbn: '9788490000000',
          source: 'Europeana · SRU',
          score: 0.88,
        },
      ];
      const normalized = query.toLowerCase();
      return seed
        .filter(
          (record) =>
            record.title.toLowerCase().includes(normalized) ||
            record.author.toLowerCase().includes(normalized) ||
            normalized.split(/\s+/).some((token) => token.length > 2 && record.title.toLowerCase().includes(token)),
        )
        .map((record) => ({ ...record, source: `${target || 'Z39.50'} � ${record.source}` }));
    });
  }

  async oai(verb: string, identifier?: string): Promise<ApiEnvelope<{ xml: string }>> {
    return this.request('connectors.oai', () => {
      const state = this.store.getState();
      const stamp = new Date().toISOString();
      if (verb === 'Identify') {
        return {
          xml: `<?xml version="1.0" encoding="UTF-8"?>
<OAI-PMH xmlns="http://www.openarchives.org/OAI/2.0/">
  <responseDate>${stamp}</responseDate>
  <request verb="Identify">https://bibliocore.example/oai</request>
  <Identify>
    <repositoryName>Bibliocore LSP · Repositorio Institucional</repositoryName>
    <baseURL>https://bibliocore.example/oai</baseURL>
    <protocolVersion>2.0</protocolVersion>
    <adminEmail>oai@bibliocore.example</adminEmail>
    <earliestDatestamp>2024-01-01T00:00:00Z</earliestDatestamp>
    <deletedRecord>persistent</deletedRecord>
    <granularity>YYYY-MM-DDThh:mm:ssZ</granularity>
  </Identify>
</OAI-PMH>`,
        };
      }
      if (verb === 'ListMetadataFormats') {
        return {
          xml: `<?xml version="1.0" encoding="UTF-8"?>
<OAI-PMH xmlns="http://www.openarchives.org/OAI/2.0/">
  <responseDate>${stamp}</responseDate>
  <request verb="ListMetadataFormats">https://bibliocore.example/oai</request>
  <ListMetadataFormats>
    <metadataFormat>
      <metadataPrefix>oai_dc</metadataPrefix>
      <schema>http://www.openarchives.org/OAI/2.0/oai_dc.xsd</schema>
      <metadataNamespace>http://www.openarchives.org/OAI/2.0/oai_dc/</metadataNamespace>
    </metadataFormat>
    <metadataFormat>
      <metadataPrefix>marc21</metadataPrefix>
      <schema>http://www.loc.gov/standards/marcxml/schema/MARC21slim.xsd</schema>
      <metadataNamespace>http://www.loc.gov/MARC21/slim</metadataNamespace>
    </metadataFormat>
  </ListMetadataFormats>
</OAI-PMH>`,
        };
      }
      const records = state.bibRecords
        .filter((bib) => !identifier || identifier.includes(bib.id))
        .slice(0, 3)
        .map(
          (bib) => `  <record>
    <header><identifier>oai:bibliocore:${bib.id}</identifier><datestamp>${bib.updatedAt}T00:00:00Z</datestamp><setSpec>catalogo</setSpec></header>
    <metadata>
      <oai_dc:dc xmlns:oai_dc="http://www.openarchives.org/OAI/2.0/oai_dc/" xmlns:dc="http://purl.org/dc/elements/1.1/">
        <dc:title>${escapeXml(bib.title)}</dc:title>
        <dc:creator>${escapeXml(bib.author)}</dc:creator>
        <dc:identifier>${bib.id}</dc:identifier>
        <dc:language>${bib.language}</dc:language>
      </oai_dc:dc>
    </metadata>
  </record>`,
        )
        .join('\n');
      return {
        xml: `<?xml version="1.0" encoding="UTF-8"?>
<OAI-PMH xmlns="http://www.openarchives.org/OAI/2.0/">
  <responseDate>${stamp}</responseDate>
  <request verb="ListRecords" metadataPrefix="oai_dc">https://bibliocore.example/oai</request>
  <ListRecords>
${records}
    <resumptionToken completeListSize="${state.bibRecords.length}" cursor="0"/>
  </ListRecords>
</OAI-PMH>`,
      };
    });
  }

  async consortium(): Promise<ApiEnvelope<{ branches: AppState['branches']; duplicates: AppState['duplicates']; items: AppState['items'] }>> {
    return this.request('consortium.list', () => {
      const state = this.store.getState();
      return { branches: state.branches, duplicates: state.duplicates, items: state.items };
    });
  }

  async floatItem(barcode: string, target: BranchCode): Promise<ApiEnvelope<{ ok: boolean }>> {
    return this.request('consortium.float', () => {
      const item = this.store.floatItem(barcode, target);
      if (!item) throw new ApiError(422, 'float_invalid', 'No se pudo flotar el ejemplar a la sede indicada.');
      return { ok: true };
    });
  }

  async mergeDuplicate(id: string): Promise<ApiEnvelope<{ ok: boolean }>> {
    return this.request('consortium.merge', () => {
      const ok = this.store.mergeDuplicate(id);
      if (!ok) throw new ApiError(404, 'duplicate_not_found', 'Duplicado no encontrado.');
      return { ok: true };
    });
  }

  async setModule(module: ModuleId): Promise<ApiEnvelope<{ ok: boolean }>> {
    return this.request('session.module', () => {
      this.store.setModule(module);
      return { ok: true };
    });
  }

  async setBranch(branch: BranchCode): Promise<ApiEnvelope<{ ok: boolean }>> {
    return this.request('session.branch', () => {
      this.store.setBranch(branch);
      return { ok: true };
    });
  }

  async setProfile(role: RoleId): Promise<ApiEnvelope<{ ok: boolean }>> {
    return this.request('session.profile', () => {
      this.store.setProfile(role);
      return { ok: true };
    });
  }

  async setSubTab(module: ModuleId, tab: string): Promise<ApiEnvelope<{ ok: boolean }>> {
    return this.request('session.tab', () => {
      this.store.setSubTab(module, tab);
      return { ok: true };
    });
  }

  async reset(): Promise<ApiEnvelope<{ ok: boolean }>> {
    return this.request('session.reset', () => {
      this.store.reset();
      return { ok: true };
    });
  }

  async exportState(): Promise<string> {
    return this.store.exportJson();
  }

  async importState(raw: string): Promise<ApiEnvelope<{ ok: boolean }>> {
    return this.request('session.import', () => {
      this.store.importJson(raw);
      return { ok: true };
    });
  }

  async opacDoc(id: string): Promise<ApiEnvelope<OpacDoc>> {
    return this.request('opac.get', () => {
      const doc = this.store.getState().opacCatalog.find((entry) => entry.id === id);
      if (!doc) throw new ApiError(404, 'doc_not_found', 'Documento no encontrado.');
      return doc;
    });
  }
}

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}



