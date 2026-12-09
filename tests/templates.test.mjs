import assert from 'node:assert/strict';
import test from 'node:test';
import { VIEW_PARTS } from './build/test-entry.mjs';

test('vistas: todos los parciales compilan y devuelven markup', () => {
  for (const [name, render] of Object.entries(VIEW_PARTS)) {
    const html = render({});
    assert.equal(typeof html, 'string', `${name} no devolvió string`);
    assert.ok(html.length > 0, `${name} devolvió HTML vacío`);
  }
});

test('vistas: el parcial de KPIs usa la cuadrícula compartida', () => {
  const html = VIEW_PARTS.moduleKpis({
    kpis: [{ label: 'PRUEBA', value: 1, helper: 'ok', key: true }],
  });
  assert.match(html, /class="kpi-grid"/);
  assert.match(html, /PRUEBA/);
});

test('vistas: las pestañas marcan la vista activa', () => {
  const html = VIEW_PARTS.moduleTabs({
    tabs: [
      { id: 'uno', label: 'Uno', active: true },
      { id: 'dos', label: 'Dos', badge: 2, active: false },
    ],
  });
  assert.match(html, /data-tab="uno"/);
  assert.match(html, /is-active/);
  assert.match(html, /\(2\)/);
});
