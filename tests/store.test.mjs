import assert from 'node:assert/strict';
import test from 'node:test';
import { LibraryStore, createSeedState } from './build/test-entry.mjs';

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
    values,
  };
}

function newStore() {
  return new LibraryStore({ storage: memoryStorage(), seed: createSeedState() });
}

test('store: préstamo y devolución actualizan inventario y usuario', () => {
  const store = newStore();
  const result = store.checkout('PAT-2026-119', '312090051044');
  assert.equal(result.ok, true);
  const item = store.getState().items.find((entry) => entry.barcode === '312090051044');
  assert.equal(item.status, 'Prestado');
  assert.equal(item.borrowerId, 'PAT-2026-119');
  assert.ok(store.getState().loans.some((loan) => loan.itemId === item.id && loan.checkinDate === null));

  const checkin = store.checkin('312090051044');
  assert.equal(checkin.ok, true);
  assert.equal(checkin.fine, 0);
  assert.equal(
    store.getState().items.find((entry) => entry.barcode === '312090051044').status,
    'Disponible',
  );
});

test('store: rechaza el préstamo de un usuario bloqueado', () => {
  const store = newStore();
  const result = store.checkout('PAT-2026-312', '312090051044');
  assert.equal(result.ok, false);
  assert.match(result.message, /bloqueado/i);
});

test('store: renovación amplía el vencimiento y cuenta renovaciones', () => {
  const store = newStore();
  store.checkout('PAT-2026-119', '312090051044');
  const renewal = store.renew('312090051044');
  assert.equal(renewal.ok, true);
  assert.equal(renewal.loan.renewals, 1);
  assert.notEqual(renewal.loan.dueDate, '2026-12-30');
});

test('store: reserva nueva recibe la siguiente prioridad', () => {
  const store = newStore();
  const hold = store.addHold({ bibId: 'BIB-1002', patronId: 'PAT-2026-205', pickupBranch: 'SAL' });
  assert.ok(hold);
  assert.equal(hold.priority, 4);
  assert.equal(hold.status, 'En espera');
});

test('store: barrido GDPR anonimiza perfiles y préstamos cerrados', () => {
  const store = newStore();
  const result = store.gdprSweep();
  assert.ok(result.anonymizedPatrons >= 1);
  assert.ok(result.patchedLoans >= 1);
  assert.ok(store.getState().patrons.every((patron) => patron.gdprAnonymized));
  assert.ok(store.getState().loans.filter((loan) => loan.checkinDate).every((loan) => loan.patronId === 'ANON'));
});

test('store: la política actualizada se refleja en la matriz', () => {
  const store = newStore();
  store.updatePolicy('POL-04', { loanDays: 21 });
  const policy = store.getState().policies.find((entry) => entry.id === 'POL-04');
  assert.equal(policy.loanDays, 21);
});

test('store: exportación e importación conservan el estado', () => {
  const store = newStore();
  const raw = store.exportJson();
  const other = new LibraryStore({ storage: memoryStorage() });
  other.importJson(raw);
  assert.equal(other.getState().items.length, store.getState().items.length);
});
