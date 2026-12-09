# Arquitectura

## Capas

1. **Dominio** (`src/domain/`): tipos, constantes, reglas de circulación, MARC21/BIBFRAME, SIP2, búsqueda, analítica, RBAC, EDI y metadatos.
2. **Datos** (`src/data/`): `LibraryStore` mantiene el estado, aplica mutaciones auditadas y persiste en `localStorage`; `src/data/mock/` contiene el conjunto demo.
3. **API** (`src/api/`): `LibraryApi` expone métodos tipados, simula latencia, aplica escenarios y valida el sobre en modo live.
4. **Vistas** (`src/views/`): markup por pantalla y parciales; el motor `src/ui/template.ts` resuelve `{{campo}}`, `#if`, `#each` y `{{> parcial}}`.
5. **Interacción** (`src/ui/modules/`): cada módulo calcula un modelo, llama `tpl()` y monta listeners sobre el DOM ya renderizado.
6. **Shell** (`src/main.ts`): router por hash, cabecera, navegación generada desde constantes, toasts y estados globales.

## Flujo de una acción

```text
click → módulo (src/ui/modules) → api (src/api/client.ts) → store (src/data/store.ts)
     → mutación + auditoría + persistencia → refresh → nueva vista
```

La UI nunca lee ni escribe el seed directamente. Toda mutación pasa por el store y toda lectura pasa por el cliente o por el estado suscrito.

## Guard de vistas

`scripts/check-views.mjs` recorre `src/views/` y `src/ui/modules/` y falla si una vista no tiene plantilla, si un `tpl('x')` o `{{> x}}` apunta a un archivo inexistente, si una plantilla queda huérfana, si hay HTML concatenado en TypeScript o si un módulo supera 800 líneas. Se ejecuta con `npm run views:check` dentro de `npm run verify` y en CI.

## Modelo de dominio

- `BibliographicRecord` contiene un `MarcRecord` (leader + campos) y alimenta BIBFRAME.
- `Item` referencia un `bibId`, una sede y un estado de circulación.
- `Loan` y `Hold` conectan ejemplares con usuarios; `LoanPolicy` define días, renovaciones, multas y gracia.
- `Patron` incluye grupo, estado, sanciones y flag GDPR.
- Los módulos de adquisiciones, ILL, seriadas, cursos, repositorio y consorcio tienen entidades propias.

## Motor de circulación

`src/domain/circulation.ts` evalúa la matriz `(sede, grupo, tipo de material, estado)` y devuelve una decisión tipada con código y mensaje. Considera bloqueo por sanción, vencimiento del carné, límite de préstamos, disponibilidad, cola de reservas y calendario de festivos. Las renovaciones respetan el máximo y bloquean si hay reservas de terceros.

## Persistencia

La clave es `bibliocore.lsp.state.v1`. El store versiona el esquema; si el JSON no es válido, vuelve al seed. La exportación/importación permite mover el estado entre sesiones.

## Decisiones

- Bootstrap 5 aporta grid, formularios, tablas, modales y toasts; el tema Carbon se aplica por CSS.
- Sin CDN: fuentes, iconos y vendors se sirven localmente.
- El modo live es opt-in (`?live=1`) y valida el sobre; el modo mock es el predeterminado.
