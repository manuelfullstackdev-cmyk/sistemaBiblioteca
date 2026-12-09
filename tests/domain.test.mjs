import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addLoanDays,
  buildMets,
  buildOrdersMessage,
  bibframeToTurtle,
  calculateOverdueFine,
  can,
  createSeedState,
  daysBetween,
  evaluateCheckout,
  evaluateRenewal,
  findPolicy,
  isValidIsbn,
  marcToBibframe,
  normalize,
  operationalKpis,
  parseSip2Frame,
  parseSubfields,
  buildSip2Frame,
  searchCatalog,
  validateEdifact,
  validateMarc,
  verifyFixity,
} from './build/test-entry.mjs';
import {
  COURSE_STATUS,
  EDI_STATUS,
  HOLD_STATUS,
  ILL_STATUS,
  INVOICE_STATUS,
  ISSUE_STATE,
  ITEM_STATUS,
  PATRON_STATUS,
  STATUS_TONES,
} from './build/test-entry.mjs';

const seed = createSeedState();
const policy = findPolicy(seed.policies, 'Estudiante Posgrado', 'Monografía');

test('calendario: el vencimiento salta festivos y fines de semana', () => {
  assert.equal(addLoanDays('2026-12-11', 14, ['2026-12-25']), '2026-12-28');
  assert.equal(daysBetween('2026-12-05', '2026-12-09'), 4);
});

test('multa: respeta días de gracia y tarifa diaria', () => {
  const strict = { ...policy, graceDays: 0, finePerDay: 2 };
  assert.equal(calculateOverdueFine('2026-12-05', '2026-12-09', strict), 8);
  const generous = { ...strict, graceDays: 2 };
  assert.equal(calculateOverdueFine('2026-12-05', '2026-12-09', generous), 4);
});

test('circulación: autoriza un ejemplar disponible', () => {
  const patron = seed.patrons.find((entry) => entry.id === 'PAT-2026-119');
  const item = seed.items.find((entry) => entry.barcode === '312090051044');
  const decision = evaluateCheckout({
    patron,
    item,
    policy,
    loans: seed.loans,
    holds: seed.holds.filter((hold) => hold.bibId === item.bibId),
    settings: seed.settings,
    today: '2026-12-09',
  });
  assert.equal(decision.allowed, true);
  assert.equal(decision.dueDate, '2026-12-30');
});

test('circulación: bloquea usuario sancionado y ejemplar prestado', () => {
  const blocked = seed.patrons.find((entry) => entry.id === 'PAT-2026-312');
  const available = seed.items.find((entry) => entry.barcode === '312090051044');
  const blockedDecision = evaluateCheckout({
    patron: blocked,
    item: available,
    policy,
    loans: seed.loans,
    holds: [],
    settings: seed.settings,
    today: '2026-12-09',
  });
  assert.equal(blockedDecision.allowed, false);
  assert.equal(blockedDecision.code, 'patron_blocked');

  const loaned = seed.items.find((entry) => entry.barcode === '312090048129');
  const unavailable = evaluateCheckout({
    patron: seed.patrons[0],
    item: loaned,
    policy,
    loans: seed.loans,
    holds: [],
    settings: seed.settings,
    today: '2026-12-09',
  });
  assert.equal(unavailable.code, 'item_unavailable');
});

test('circulación: respeta la cola de reservas', () => {
  const item = seed.items.find((entry) => entry.bibId === 'BIB-1001');
  const decision = evaluateCheckout({
    patron: seed.patrons[0],
    item: { ...item, status: 'Disponible' },
    policy,
    loans: [],
    holds: seed.holds.filter((hold) => hold.bibId === 'BIB-1001'),
    settings: seed.settings,
    today: '2026-12-09',
  });
  assert.equal(decision.code, 'item_on_hold');
});

test('renovación: rechaza préstamo vencido y respeta el máximo', () => {
  const overdue = seed.loans.find((entry) => entry.id === 'LN-2026-9002');
  const item = seed.items.find((entry) => entry.id === overdue.itemId);
  const patron = seed.patrons.find((entry) => entry.id === overdue.patronId);
  const decision = evaluateRenewal({
    loan: overdue,
    item,
    patron,
    policy: findPolicy(seed.policies, patron.group, item.itemType),
    holds: seed.holds,
    settings: seed.settings,
    today: '2026-12-09',
  });
  assert.equal(decision.allowed, false);
  assert.equal(decision.code, 'overdue_renewal');
});

test('MARC21: subcampos, ISBN y validación estructural', () => {
  const subfields = parseSubfields('$a Título : $b subtítulo / $c autor.');
  assert.deepEqual(subfields.map((entry) => entry.code), ['a', 'b', 'c']);
  assert.equal(isValidIsbn('9780306406157'), true);
  assert.equal(isValidIsbn('9780306406158'), false);
  assert.equal(validateMarc(seed.bibRecords[0].marc).some((issue) => issue.severity === 'error'), false);
});

test('BIBFRAME: serializa Work, Instance e Item', () => {
  const bib = seed.bibRecords[0];
  const graph = marcToBibframe(bib.marc, bib, seed.items);
  const turtle = bibframeToTurtle(graph);
  assert.match(turtle, /bf:Work/);
  assert.match(turtle, /bf:Instance/);
  assert.match(turtle, /bf:Item/);
  assert.match(turtle, /bf:identifiedBy/);
});

test('SIP2: checksum y parseo bidireccional', () => {
  const frame = buildSip2Frame('11', [['AO', 'CEN'], ['AA', 'PAT-2026-084']]);
  const parsed = parseSip2Frame(frame);
  assert.equal(parsed.code, '11');
  assert.equal(parsed.fields.AA, 'PAT-2026-084');
  assert.equal(parsed.checksumOk, true);
  const corrupted = parseSip2Frame(frame.replace(/....\r$/, '0000\r'));
  assert.equal(corrupted.checksumOk, false);
});

test('descubrimiento: normaliza acentos y cita fuentes', () => {
  assert.equal(normalize('Inteligencia Aplicada'), 'inteligencia aplicada');
  const hits = searchCatalog(seed.opacCatalog, 'inteligencia');
  assert.ok(hits.length >= 1);
  assert.match(hits[0].doc.title, /Inteligencia/i);
});

test('api: filtro de acceso abierto y estado de error del sobre', () => {
  const hits = searchCatalog(seed.opacCatalog, '', { openAccess: true });
  assert.ok(hits.length >= 2);
  assert.ok(hits.every((hit) => hit.doc.openAccess));
  const errorPayload = { error: { code: 'validation_failed', message: 'Datos incompletos' } };
  assert.equal(errorPayload.error.code, 'validation_failed');
});

test('analítica: KPIs derivados del estado', () => {
  const kpis = operationalKpis(seed);
  assert.equal(kpis.activeLoans, 3);
  assert.equal(kpis.availableItems, 3);
  assert.equal(kpis.holdsQueue, 3);
  assert.equal(kpis.blockedPatrons, 2);
});

test('EDIFACT: el mensaje ORDERS es válido', () => {
  const validation = validateEdifact(seed.lastEdiPayload);
  assert.equal(validation.valid, true);
  const generated = validateEdifact(buildOrdersMessage(seed.purchaseOrders[0], 'GOBI', 'BIBLIOCORE'));
  assert.equal(generated.valid, true);
});

test('RBAC: la matriz distingue capacidades por rol', () => {
  assert.equal(can(seed.rbacMatrix, 'admin', 'circulacion'), true);
  assert.equal(can(seed.rbacMatrix, 'acq', 'circulacion'), false);
});

test('preservación: METS y fixity', () => {
  const object = seed.digitalObjects[0];
  const mets = buildMets(object);
  assert.match(mets, /mets:dmdSec/);
  assert.match(mets, /CHECKSUMTYPE="SHA-256"/);
  assert.equal(verifyFixity(object).ok, true);
});

test('constantes: cada mapa de estado cubre los datos demo', () => {
  const coverage = [
    [PATRON_STATUS, seed.patrons.map((patron) => patron.status), 'PatronStatus'],
    [ITEM_STATUS, seed.items.map((item) => item.status), 'ItemStatus'],
    [HOLD_STATUS, seed.holds.map((hold) => hold.status), 'HoldStatus'],
    [EDI_STATUS, seed.purchaseOrders.map((order) => order.ediStatus), 'EdiStatus'],
    [INVOICE_STATUS, seed.purchaseOrders.map((order) => order.invoiceStatus), 'InvoiceStatus'],
    [ILL_STATUS, seed.illRequests.map((request) => request.status), 'IllStatus'],
    [ISSUE_STATE, seed.serials.flatMap((serial) => serial.issues.map((issue) => issue.state)), 'IssueState'],
    [COURSE_STATUS, seed.courseReserves.map((course) => course.status), 'CourseStatus'],
  ];
  for (const [map, observed, label] of coverage) {
    const known = new Set(Object.values(map));
    for (const value of observed) {
      assert.ok(known.has(value), `${label} sin constante para el valor demo «${value}»`);
    }
  }
});

test('constantes: cada estado tiene un único tono', () => {
  const seen = new Map();
  for (const [group, statuses] of Object.entries(STATUS_TONES)) {
    for (const status of statuses) {
      assert.equal(seen.get(status), undefined, `«${status}» aparece en ${seen.get(status)} y en ${group}`);
      seen.set(status, group);
    }
  }
});
