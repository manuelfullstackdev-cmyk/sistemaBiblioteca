# Entrega

Esta guía resume qué incluye el paquete, cómo arrancarlo, cómo personalizarlo, cómo desplegarlo y dónde reportar incidencias.

## Qué incluye

```text
index.html                  shell de la consola
src/                        dominio, vistas, lógica y estilos
assets/                     bundle, Bootstrap, fuentes e iconos
tests/                      pruebas de dominio, store y accesibilidad
docs/                       guías de personalización, integración y entrega
shots/                      capturas de las 12 rutas
api/openapi.yaml            contrato OpenAPI
dist/                       no se usa: el paquete abre directo desde index.html
```

## Requisitos

- Node.js 20 o superior y npm para recompilar.
- Chrome o Edge para la QA de navegador (`npm run qa`).
- No requiere servidor, base de datos ni backend para la demo.

## Arranque

```bash
npm ci
npm run build
npm run dev
```

También puede abrir `index.html` con doble clic. El ZIP de entrega debe conservar `assets/` y `src/` para que el comprador pueda editar.

## Personalización

- Identidad visual y tokens: `src/styles/app.css`.
- Navegación y títulos: `src/domain/constants.ts`.
- Markup: `src/views/*.html`.
- Lógica: `src/ui/modules/*.ts`.
- Datos demo: `src/data/mock/`.

## Despliegue

El sitio es estático. Publique la raíz del proyecto en GitHub Pages, Netlify, Vercel, Cloudflare Pages o un bucket S3. No requiere reescrituras: las rutas son hash (`#/circulacion`).

```bash
npm run build
# subir index.html, assets/ y src/ (o solo dist si genera una copia)
```

## Licencia

Código MIT (`LICENSE`), fuentes SIL OFL (`OFL.txt`), iconos ISC y avisos de terceros en `THIRD_PARTY_NOTICES.md`. El alcance de imágenes y recursos está en `ASSETS-LICENSE.md`.

## Soporte

Abra una incidencia con la ruta afectada, el escenario (`?state=…`), el navegador y la captura. Para vulnerabilidades, siga `SECURITY.md`.
