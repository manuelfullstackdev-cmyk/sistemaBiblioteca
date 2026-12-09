# Accesibilidad

## Compromiso

La consola busca un nivel **WCAG 2.2 AA** en los flujos principales. La evidencia es verificable en `tests/accessibility.test.mjs` y en la QA de navegador.

## Implementado

- `lang="es"` y `<title>` por vista.
- Enlace de salto al contenido principal.
- Landmarks (`header`, `aside`, `main`, `footer`) y un `h1` por vista.
- Etiquetas asociadas a todos los campos; `aria-describedby` en el escáner.
- `aria-live` para avisos y toasts; `role="alert"` en errores.
- Foco visible (`:focus-visible`) y `prefers-reduced-motion`.
- Formularios con validación nativa y mensajes `invalid-feedback`.
- Iconos decorativos con `aria-hidden="true"`.
- Tablas con `thead`/`th` y encabezados de columna.

## Contraste

Los pares principales (`#161616` sobre `#ffffff`, `#ffffff` sobre `#0f62fe`, `#161616` sobre `#f4f4f4`) superan 4.5:1. Los estados usan color y texto, no solo color.

## Verificación

```bash
npm test               # incluye tests/accessibility.test.mjs
npm run qa             # overflow, consola y foco en 12 rutas
```

La QA revisa overflow a 390×844 y 1440×1000, errores de consola y estados de error. No se ejecuta axe automatizado; esta es una limitación declarada.

## Limitaciones

- El visor OAIS es una simulación visual; no sustituye un visor de documentos accesible.
- El modo live no está conectado a un backend real.
- Los gráficos de Chart.js incluyen `aria-label`, pero no una tabla alternativa completa.
