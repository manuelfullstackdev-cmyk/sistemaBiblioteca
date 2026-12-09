# Componentes

Todos los componentes viven en `src/styles/app.css` y se combinan con Bootstrap 5. No hay componentes de framework: el markup está en `src/views/` y la lógica en `src/ui/modules/`.

## Capa de contenido

`.layer` es la superficie gris base. Anida capas para separar bloques.

```html
<section class="layer">
  <div class="section-head"><h2 class="section-title">Inventario</h2></div>
  <p class="helper-text">Descripción breve.</p>
</section>
```

## KPIs

`.kpi-grid` distribuye tarjetas `.kpi-tile`; `is-key` añade el indicador inferior.

```html
<div class="kpi-grid">
  <div class="kpi-tile is-key">
    <span class="mono-label">PRÉSTAMOS ACTIVOS</span>
    <span class="key-value">3</span>
    <span class="kpi-delta">Sincronizado SIP2</span>
  </div>
</div>
```

## Etiquetas de estado

`.tag` con `tag-green`, `tag-red`, `tag-warn`, `tag-purple`, `tag-teal` o `tag-gray`.

```html
<span class="tag tag-green">Disponible</span>
<span class="tag tag-red">Bloqueado</span>
```

En TypeScript no escribas el tono a mano: `statusTag(estado)` y `statusTone(estado)` (`src/ui/components.ts`) lo derivan de `STATUS_TONES` (`src/domain/constants.ts`), la única lista de estados por tono. Para comparar estados usa las constantes de dominio (`ITEM_STATUS`, `HOLD_STATUS`, `EDI_STATUS`…), nunca literales.

## Formularios

Campos con `form-control` / `form-select`, etiqueta `.form-label` y error nativo con `invalid-feedback`.

```html
<form novalidate>
  <label class="form-label" for="patron">Usuario</label>
  <select id="patron" class="form-select" required>
    <option value="PAT-2026-084">PAT-2026-084 — Carlos Mendoza</option>
  </select>
  <label class="form-label" for="barcode">Ejemplar</label>
  <input id="barcode" class="form-control" required minlength="8">
  <div class="invalid-feedback">Indique un código de barras.</div>
  <button type="submit" class="btn btn-primary">Registrar</button>
</form>
```

## Botones

`.btn` + `btn-primary`, `btn-secondary`, `btn-ghost` o `btn-danger`. `.btn-compact` reduce la altura manteniendo el objetivo táctil en móvil.

```html
<button type="button" class="btn btn-primary">Registrar Préstamo</button>
<button type="button" class="btn btn-secondary btn-compact">Procesar Devolución</button>
```

## Tablas

`.table-wrap` contiene una tabla Bootstrap con cebra y encabezado mono.

```html
<div class="table-wrap">
  <table class="table table-sm align-middle">
    <thead><tr><th>Código</th><th>Título</th></tr></thead>
    <tbody><tr><td class="mono-num">312090048129</td><td>Arquitecturas LSP</td></tr></tbody>
  </table>
</div>
```

## Estados vacíos y de error

`.state-block` se usa para vacío, error y carga. Los avisos usan `role="status"` y `aria-live`.

```html
<div class="state-block">
  <strong>Sin resultados</strong>
  <p class="helper-text mb-0">Ajuste la consulta o las facetas.</p>
</div>
```

## Paneles de código

`.code-panel` muestra tramas SIP2, EDIFACT, Turtle o METS con tipografía monoespaciada.

```html
<pre class="code-panel" tabindex="0">11YN20261209…|AAPAT-2026-084|</pre>
```

## Pestañas

`.tab-bar` + `.tab-btn`; `is-active` marca la vista actual. La lógica está en `src/main.ts` y las pestañas se declaran en cada vista.
