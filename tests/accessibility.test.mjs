import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const index = readFileSync('index.html', 'utf8');
const css = readFileSync('src/styles/app.css', 'utf8');

test('accesibilidad: documento con idioma y landmarks', () => {
  assert.match(index, /<html lang="es">/);
  assert.match(index, /class="skip-link"[^>]*href="#main-canvas"/);
  assert.match(index, /<main[^>]*id="main-canvas"/);
  assert.match(index, /<aside[^>]*aria-label="Módulos principales del sistema"/);
  assert.match(index, /name="viewport"/);
});

test('accesibilidad: etiquetas y regiones vivas', () => {
  assert.match(index, /<label for="branch-selector"/);
  assert.match(index, /<label for="global-scanner-input"/);
  assert.match(index, /id="global-notify"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.match(index, /id="toast-container"[^>]*aria-live="polite"/);
  assert.match(index, /aria-describedby="scanner-help"/);
});

test('accesibilidad: foco visible y movimiento reducido', () => {
  assert.match(css, /:focus-visible\s*\{/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /\.skip-link:focus/);
});

test('accesibilidad: sin imágenes sin texto alternativo', () => {
  const images = index.match(/<img\b[^>]*>/gi) ?? [];
  images.forEach((image) => assert.match(image, /\balt=/, `Imagen sin alt: ${image}`));
});
