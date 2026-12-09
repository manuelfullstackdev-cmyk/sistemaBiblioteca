# Bibliocore LSP

Consola funcional para gestión bibliotecaria **ILS / LSP** multisede: circulación, catalogación MARC21/BIBFRAME, adquisiciones EDI, usuarios y RBAC, descubrimiento OPAC con asistente RAG, analíticas, préstamo interbibliotecario, seriadas, reservas académicas, repositorio OAIS, conectores SIP2/Z39.50/OAI-PMH y consorcio.

Reconstruida desde el mockup de referencia con **Bootstrap 5.3**, **TypeScript estricto** y una capa de datos mock tipada. Versión **1.0.0**.

**Demo en vivo (GitHub Pages):** [https://manuelfullstackdev-cmyk.github.io/sistemaBiblioteca/](https://manuelfullstackdev-cmyk.github.io/sistemaBiblioteca/) — repositorio [manuelfullstackdev-cmyk/sistemaBiblioteca](https://github.com/manuelfullstackdev-cmyk/sistemaBiblioteca), rama `main`, raíz del proyecto.

![Mostrador de circulación](shots/circulacion.png)

## Ejecutar

No requiere backend. El estado vive en `localStorage` y los datos demo están en `src/data/mock/`.

```bash
npm ci
npm run build      # genera las vistas y compila TypeScript en el bundle
npm run dev        # http://127.0.0.1:4173
```

También puede abrir `index.html` directamente en Chrome o Edge: el bundle ya está compilado en `dist/`.

| Escenario | URL | Comportamiento |
| --- | --- | --- |
| Mock | `index.html` | Datos demo, latencia simulada de 160 ms |
| Vacío | `index.html?state=empty` | Colecciones vacías y estados vacíos |
| Error | `index.html?state=error.500` | Estado de error con reintento |
| Lento | `index.html?state=slow` | Latencia de 2,4 s |
| API real | `index.html?live=1` | La sesión se lee del API con validación del sobre |

## Despliegue en GitHub Pages

El sitio publicado es estático y no necesita backend: GitHub Pages sirve la **raíz de `main`** tal cual, con `dist/` y `assets/` ya compilados en el repositorio.

| Dato | Valor |
| --- | --- |
| URL | `https://manuelfullstackdev-cmyk.github.io/sistemaBiblioteca/` |
| Repositorio | `manuelfullstackdev-cmyk/sistemaBiblioteca` |
| Origen en Pages | rama `main`, carpeta `/` (raíz) |
| Build en Pages | ninguno: el bundle vive en `dist/` |

Para publicar un cambio:

```bash
npm run build          # regenera plantillas + dist/app.js + assets/css/app.css
git add -A && git commit -m "..." && git push origin main
```

- Las rutas de la consola son hash (`#/circulacion`), así que **no hacen falta reescrituras ni SPA fallback**; los enlaces profundos nunca llegan al servidor.
- `.nojekyll` evita el procesado de Jekyll sobre carpetas y plantillas que no son Markdown.
- `404.html` cubre las rutas escritas a mano (por ejemplo `/sistemaBiblioteca/circulacion` sin `#`); es autocontenida (CSS en línea y enlace absoluto) para funcionar en cualquier profundidad.
- `robots.txt` y `sitemap.xml` declaran la única URL indexable del sitio.
- La tarjeta social está en `assets/og-cover.png` (1200×630, < 50 KB) y se declara en `og:image` junto con `canonical`, `og:url`, `og:image:alt` y `twitter:card`.
- Si prefieres que Pages compile en cada push, cambia el origen a **GitHub Actions** y añade un workflow `deploy-pages` con `npm run build`; hoy no es necesario porque `dist/` se commitea.

## Primer cambio

1. **Cambiar un texto o un dato demo:** edita `src/data/mock/` y vuelve a compilar con `npm run build`.
2. **Cambiar un módulo o su navegación:** edita `src/domain/constants.ts`; de ahí salen la barra lateral, los títulos, los permisos y las rutas.
3. **Cambiar una vista:** el markup está en `src/views/*.html` y la lógica en `src/ui/modules/*.ts`.
4. **Cambiar el tema:** los tokens Carbon están en `src/styles/app.css`.

## Módulos

| # | Módulo | Vista | Qué permite |
| --- | --- | --- | --- |
| 01 | Circulación | `src/views/circulacion.html` | Préstamo, devolución, renovación, sanciones, reservas y matriz de políticas |
| 02 | Catalogación | `src/views/catalogacion.html` | Edición MARC21, validación, BIBFRAME/RDF Turtle, modelo E-R y autoridades |
| 03 | Adquisiciones | `src/views/adquisiciones.html` | Órdenes, presupuesto, EDIFACT y conciliación de facturas |
| 04 | Usuarios y RBAC | `src/views/usuarios.html` | Directorio, permisos por rol, GDPR/SAR y auditoría |
| 05 | OPAC | `src/views/opac.html` | Búsqueda facetada, lista de lectura y respuesta RAG citada |
| 06 | Analíticas | `src/views/analiticas.html` | Tendencias, uso por sede, materiales, benchmark y CSV |
| 07 | ILL | `src/views/ill.html` | Solicitudes NCIP/ISO 18626 y avance del flujo |
| 08 | Seriadas | `src/views/seriadas.html` | Kardex, recepción y reclamación de fascículos |
| 09 | Reservas académicas | `src/views/reservas_academicas.html` | Bibliografía de curso, LTI y ahorro estimado |
| 10 | Repositorio | `src/views/repositorio.html` | Visor, Dublin Core, METS, fixity y etapas OAIS |
| 11 | Conectores | `src/views/conectores.html` | Terminal SIP2, Z39.50/SRU y OAI-PMH |
| 12 | Consorcio | `src/views/consorcio.html` | Jerarquía de sedes, colecciones flotantes y deduplicación |

## Arquitectura

```text
index.html                     shell: header, navegación y contenedor de vistas
src/domain/constants.ts        módulos, roles, capacidades, protocolos y demo
src/domain/types.ts            contrato de dominio y sobre del API
src/domain/circulation.ts      motor de reglas, vencimientos y multas
src/domain/marc.ts             MARC21, BIBFRAME y Turtle
src/domain/sip2.ts             codec SIP2 y checksum
src/api/client.ts              cliente tipado, latencia, escenarios y modo live
src/api/contract.ts            guardas runtime del sobre
src/data/store.ts              estado, persistencia y mutaciones auditadas
src/data/mock/        datos demo
src/views/*.html               markup de cada vista y sus parciales
src/ui/modules/*.ts            lógica de cada vista y manejo de eventos
src/ui/template.ts            motor de vistas ({{campo}}, #if, #each, parciales)
src/styles/app.css             tema Carbon sobre Bootstrap 5
tests/                         pruebas de dominio, store, vistas y accesibilidad
```

Los módulos se registran en `src/ui/modules/index.ts`. Cada vista se compone de una plantilla HTML y un archivo de lógica; la navegación se genera desde `src/domain/constants.ts`.

## Datos y API

El cliente `src/api/client.ts` devuelve el sobre `{ data, meta }`, simula latencia y admite escenarios. La UI no lee el mock directamente: pasa por el cliente y por `src/data/store.ts`.

- Contrato funcional: `docs/api-contract.md`.
- Tipos del contrato: `docs/contract.d.ts`.
- Especificación OpenAPI: `api/openapi.yaml`.
- En modo `?live=1`, la sesión se obtiene con `fetch` y se valida con `assertApiEnvelope()`.

## Verificación

```bash
npm run typecheck   # TypeScript estricto
npm run views:check # cada vista/parcial referenciado y sin HTML en TS
npm run build       # vistas + bundle
npm test            # 31 pruebas de dominio, store, vistas y accesibilidad
npm run lint        # ESLint 9 + typescript-eslint
npm run qa          # 12 rutas en Chrome, overflow, consola e interacciones
npm run verify      # typecheck + views:check + build + test + lint
```

Resultados de la última pasada:

- `npm test`: **31/31** pruebas.
- `npm run qa`: **12/12** rutas sin errores de consola; flujos de préstamo, reserva, BIBFRAME, OPAC, analíticas y SIP2 verificados.
- Accesibilidad: `tests/accessibility.test.mjs` comprueba idioma, enlace de salto, etiquetas, `aria-live` y foco visible.
- Responsive: QA a 1440×1000 y 390×844 sin overflow horizontal.

## Fidelidad respecto al mockup

`design_fidelity_check` se ejecutó contra `design/mockup-1920.png` y la captura `design/rendered-1920.png` (1920×1080). La geometría base coincide: header, barra lateral de 264 px, banner, KPIs, pestañas, mostrador, sanciones e inventario. La última medición reportó un delta de píxeles del **7,26 %**; las diferencias se concentran en el arranque vertical de la sección de inventario y en el texto truncado del selector de ejemplares, no en la estructura ni en la paleta. El resto de comprobaciones del informe (datos, TypeScript, responsive, documentación e ingeniería) pasa.

## Accesibilidad

Enlace de salto, landmarks, un `h1` por vista, etiquetas asociadas, `aria-live` para avisos, foco visible, `prefers-reduced-motion` y formularios con validación nativa (`required`, `pattern`, `minlength`). Ver [accesibilidad](ACCESSIBILITY.md).

## Licencia y soporte

Código MIT (ver `LICENSE`). Fuentes IBM Plex bajo SIL OFL 1.1; iconos Lucide ISC; Bootstrap MIT; Chart.js MIT. Los avisos completos están en `THIRD_PARTY_NOTICES.md` y el alcance de recursos en `ASSETS-LICENSE.md`.

Soporte y mantenimiento: `docs/handoff.md`, `SECURITY.md` y `CHANGELOG.md`.

## Guías

- [Personalización](docs/customization.md)
- [Integración con el backend](docs/integration.md)
- [Componentes](docs/components.md)
- [Recetas para asistentes](docs/recipes.md)
- [Entrega](docs/handoff.md)
- [Compatibilidad de agentes](docs/agent-compatibility.md)
- [Brief de agente](docs/agent-brief.md)
- [Evaluaciones del agente](docs/agent-evals.md)
