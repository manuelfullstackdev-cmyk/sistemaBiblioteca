# Changelog

## [Unreleased]

- Publicación en GitHub Pages documentada: URL viva, origen (`main` / raíz), flujo `npm run build` + push y tabla de datos del despliegue en `README.md` y `docs/handoff.md`.
- Añadidos `404.html` (autocontenida, `noindex`, enlace absoluto de recuperación y `prefers-reduced-motion`), `robots.txt`, `sitemap.xml` y `.nojekyll` para el sitio estático.
- Metadatos sociales en `index.html` (`canonical`, Open Graph, `twitter:card`) y tarjeta `assets/og-cover.png` de 1200×630.
- Estados del carné centralizados en `PATRON_STATUS` (`src/domain/constants.ts`) con `satisfies Record<PatronStatus, PatronStatus>`: dominio, store, escáner global y módulos de Circulación y Usuarios ya no comparan literales como `'Bloqueado'`.
- Helper `isBlockingPatronStatus()` para el bloqueo por sanción (`Bloqueado` + `Suspendido`).
- `statusTone()` (`src/ui/components.ts`) deriva de `STATUS_TONES` en lugar de mantener cuatro listas duplicadas; `Devuelto` pasa a tono verde.
- Resto de estados centralizados con la misma convención: `ITEM_STATUS`, `HOLD_STATUS`, `ILL_STATUS`, `ISSUE_STATE`, `EDI_STATUS`, `INVOICE_STATUS`, `COURSE_STATUS` y `OAIS_STAGE`, con predicados `isHoldWaiting`/`isHoldQueued`/`isHoldClosed`/`isIllActive`/`isIssueClaimable`/`isEdiSendable`/`isInvoicePaid`.
- `EDI_SEGMENTS` (`UNB`, `UNH`, `BGM`, `LIN`, `UNZ`) usado por `validateEdifact` y sus mensajes de error.
- `STATUS_TONES` se compone de las constantes: un estado pertenece a un solo tono y la UI no duplica etiquetas.
- Dos pruebas nuevas en `tests/domain.test.mjs`: cobertura de constantes frente a los datos demo y unicidad de tono por estado (31 pruebas en total).

## [1.0.0] — 2026-12-09

- Consola ILS/LSP con 12 módulos funcionales y router por hash.
- Vistas separadas en `src/views/*.html` y lógica en `src/ui/modules/*.ts`.
- Guard `npm run views:check`: vistas/parciales referenciados, sin HTML en TS y límite de 800 líneas.
- Constantes centralizadas de módulos, roles, capacidades y protocolos.
- Motor de circulación con vencimientos por calendario, multas y renovaciones.
- MARC21 editable, validación, BIBFRAME 2.0 y serialización Turtle.
- Adquisiciones con EDIFACT, presupuesto y conciliación de facturas.
- OPAC con facetas, lista de lectura y respuesta RAG citada.
- Analíticas con Chart.js y exportación CSV.
- ILL, seriadas, reservas académicas, repositorio OAIS, SIP2/Z39.50/OAI-PMH y consorcio.
- Datos demo en JSON, persistencia en `localStorage` y escenarios `empty`/`error`/`slow`.
- 29 pruebas de dominio, store, vistas y accesibilidad, QA de navegador en 12 rutas y auditoría de accesibilidad.
