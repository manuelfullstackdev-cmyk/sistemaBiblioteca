# Personalización

## Identidad visual

Todo el tema vive en `src/styles/app.css`. Los tokens están en `:root` y se aplican a Bootstrap 5: color primario, superficies, tipografía, radios y movimiento.

| Token | Valor | Uso |
| --- | --- | --- |
| `--primary` | `#0f62fe` | Acciones, foco, indicadores |
| `--surface-container` | `#f4f4f4` | Capas y tablas |
| `--surface-dark-bar` | `#161616` | Header y paneles de código |
| `--font-body` | IBM Plex Sans | Texto general |
| `--font-label` | IBM Plex Mono | Etiquetas y cifras |
| `--rounded` | `0.125rem` | Esquinas Carbon |

Para cambiar la marca, edita esos valores y vuelve a compilar con `npm run build`. No edites `assets/css/app.css` a mano: es la copia generada.

## Navegación y módulos

`src/domain/constants.ts` es la fuente única de la navegación:

```ts
export const MODULES: Record<ModuleId, ModuleMeta> = {
  circulacion: { index: '01', navLabel: 'Circulación Avanzada', icon: 'arrow-left-right', /* … */ },
};
```

Cambiar `navLabel`, `icon`, `title` o `group` actualiza la barra lateral, el selector móvil, el encabezado y el título del documento. Para añadir un módulo hay que tocar `src/domain/types.ts` (union `ModuleId`), `constants.ts`, el registro `src/ui/modules/index.ts` y crear la vista.

## Estados, tonos y códigos

Ningún módulo compara estados con literales: todos los mapas viven en `src/domain/constants.ts` y se declaran con `satisfies Record<T, T>`, así que **añadir un caso a la unión de `src/domain/types.ts` sin su constante rompe `npm run typecheck`**.

| Constante | Unión canónica | Ámbito |
| --- | --- | --- |
| `PATRON_STATUS` | `PatronStatus` | Carné: activo, bloqueado, suspendido, vencido |
| `ITEM_STATUS` | `ItemStatus` | Ejemplar: disponible, prestado, en tránsito… |
| `HOLD_STATUS` | `HoldStatus` | Reservas: en espera, lista para recogida, cumplida… |
| `ILL_STATUS` | `IllRequest['status']` | Solicitudes de préstamo interbibliotecario |
| `ISSUE_STATE` | `IssueState` | Fascículos de seriadas |
| `EDI_STATUS` | `EdiStatus` | Orden de compra en el flujo EDIFACT |
| `INVOICE_STATUS` | `InvoiceStatus` | Factura de la orden |
| `COURSE_STATUS` | `CourseReserve['status']` | Reservas académicas |
| `OAIS_STAGE` | `DigitalObject['oaisStage']` | SIP / AIP / DIP |
| `EDI_SEGMENTS` | — | Segmentos UNB, UNH, BGM, LIN, UNZ |

Los grupos con lógica propia exponen predicados en vez de arrays sueltos: `isBlockingPatronStatus`, `isHoldWaiting`, `isHoldQueued`, `isHoldClosed`, `isIllActive`, `isIssueClaimable`, `isEdiSendable`, `isInvoicePaid`.

```ts
import { isHoldQueued, isInvoicePaid } from './constants';

const cola = holds.filter((hold) => isHoldQueued(hold.status));
const pendientes = orders.filter((order) => !isInvoicePaid(order.invoiceStatus));
if (patron.status === PATRON_STATUS.Expirado) { /* carné vencido */ }
```

Los estados de varias palabras se indexan entre corchetes: `HOLD_STATUS['En espera']`, `EDI_STATUS['Pendiente EDI']`. Los colores de las etiquetas salen de `STATUS_TONES`, la única lista de estados por tono que consumen tablas y badges (`statusTone()` en `src/ui/components.ts`).

## Contenido

Los datos demo están en `src/data/mock/`: sedes, usuarios, ejemplares, préstamos, reservas, políticas, registros MARC, presupuestos, ILL, seriadas, cursos y objetos digitales. Para cambiar textos de interfaz, edita la vista correspondiente en `src/views/`.

Los valores por defecto (umbral de multa, días de aviso, festivos) están en `settings` dentro del mismo JSON. El motor de circulación los lee desde el store.

## Vistas HTML

Cada pantalla tiene su archivo en `src/views/*.html`. La sintaxis del motor es:

```html
{{#each filas}}<tr><td>{{nombre}}</td><td>{{{estadoTag}}}</td></tr>{{/each}}
```

- `{{campo}}` escapa HTML.
- `{{{campo}}}` inserta HTML de confianza (badges ya escapados).
- `{{> parcial}}` incluye otro archivo de `src/views/`.
- `{{#if}}`, `{{else}}` y `{{#each}}` cubren los estados.

Después de editar una vista, `npm run build` regenera `src/generated/templates.ts` y el bundle.

## Imágenes y recursos

El favicon está en `assets/favicon.svg`. Las capturas viven en `shots/` y se regeneran con `npm run qa`. Las fuentes están en `assets/fonts/` y los vendors en `assets/vendor/`. El alcance de licencias de estos recursos está en `ASSETS-LICENSE.md`.

## Rutas

El router por hash está en `src/main.ts`. Las rutas son `#/circulacion`, `#/catalogacion`, `#/adquisiciones`, `#/usuarios`, `#/opac`, `#/analiticas`, `#/ill`, `#/seriadas`, `#/reservas_academicas`, `#/repositorio`, `#/conectores` y `#/consorcio`.
