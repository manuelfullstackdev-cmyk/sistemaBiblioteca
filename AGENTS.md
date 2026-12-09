# AGENTS.md — contexto para asistentes

## Rol

Actúas como ingeniero de producto en **Bibliocore LSP**, una consola ILS/LSP en Bootstrap 5 + TypeScript. Antes de tocar código, **lee** este archivo, `README.md`, `src/domain/constants.ts` y `src/domain/types.ts`. El **contexto** de dominio está en `docs/architecture.md` y `docs/api-contract.md`.

## Mapa del proyecto

- `src/domain/` — tipos, constantes, reglas de circulación, MARC21/BIBFRAME, SIP2, búsqueda, analítica, RBAC, EDI, METS.
- `src/api/` — cliente tipado, escenarios, sobre `{ data, meta }`, guardas runtime.
- `src/data/` — store persistente y datos demo en `src/data/mock/`.
- `src/views/` — markup por vista y parciales compartidos (`module-kpis`, `module-tabs`).
- `src/ui/modules/` — lógica de cada vista, montaje de eventos y acciones.
- `src/ui/template.ts` — motor de vistas `{{campo}}`, `{{{html}}}`, `#if`, `#each`, `{{> parcial}}`.
- `tests/` — dominio, store y accesibilidad.

## Convenciones

1. **Una sola fuente de verdad:** `src/data/store.ts`. Toda mutación pasa por el store y queda auditada.
2. **Constantes:** módulos, roles, capacidades, protocolos y códigos demo viven en `src/domain/constants.ts`. No dupliques títulos ni rutas en las vistas.
3. **Vistas separadas:** el markup va en `src/views/*.html`; no concatenes HTML con `+` en TypeScript. La lógica calcula un modelo y llama `tpl('nombre', modelo)`.
4. **Bootstrap 5:** usa `form-control`, `form-select`, `is-invalid` + `invalid-feedback`, `btn btn-primary`, `table`, `row/col-*` y utilidades `d-*`.
5. **Validación nativa:** `required`, `pattern`, `minlength`, `type="email|number"`; `preventDefault` solo para manejar el envío tras `checkValidity()`.
6. **Datos demo:** prohibido introducir PII real. Los correos son ficticios y el dominio es `uni.edu`.
7. **Accesibilidad:** etiquetas asociadas, `aria-live` para avisos, foco visible y texto alternativo.
8. **Formato:** TypeScript estricto, comillas simples, punto y coma, 2 espacios.

## Comandos de comprobación

```bash
npm run typecheck
npm run views:check
npm run build
npm test
npm run lint
npm run qa
npm run verify
```

`npm run qa` requiere Chrome y arranca un servidor local; guarda capturas en `shots/` y evidencia en `smoke-report`.

## Flujo de trabajo

1. Lee los archivos implicados y localiza la constante o el tipo que gobierna el cambio.
2. Edita la vista HTML y su módulo TypeScript; si aplica, añade o ajusta el tipo en `src/domain/types.ts`.
3. Ejecuta `npm run typecheck` y `npm run views:check`; después `npm test`.
4. Ejecuta `npm run build` y `npm run qa`; revisa consola, overflow y capturas.
5. Actualiza `CHANGELOG.md` y la documentación si cambia el contrato o la personalización.

## Restricciones

- **No edites** el bundle generado en `dist/` ni `assets/css/app.css` a mano: son salida de `npm run build`. Edita `src/` y recompila.
- **No edites** `src/generated/templates.ts`: se genera desde `src/views/*.html`.
- **No añadas** dependencias sin justificar peso, licencia y alternativa nativa.
- **No uses** `alert()` ni `confirm()`; usa toasts y modales de Bootstrap.
- **No inventes** endpoints: el contrato está en `docs/api-contract.md` y `api/openapi.yaml`.

## Cuándo detenerse y preguntar

Detente y pide confirmación si el cambio implica: borrar datos del usuario, alterar el contrato del API, introducir una dependencia de pago, cambiar la licencia o tocar el modelo de permisos RBAC.

## Formato de entrega

Resume en 3–6 viñetas: qué cambió, archivos tocados, comandos ejecutados, resultados y riesgos. Enlaza las capturas o evidencias relevantes.

## Asistentes probados

El flujo se probó con **Claude Code**, **Cursor**, **GitHub Copilot** y **ChatGPT**; todos cargan este archivo y `README.md` como contexto. La tabla de compatibilidad y los punteros están en `docs/agent-compatibility.md`.
