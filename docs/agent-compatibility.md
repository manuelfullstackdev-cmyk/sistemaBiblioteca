# Compatibilidad de agentes

El proyecto se probó con varios asistentes. Todos deben cargar primero `AGENTS.md` y `README.md`.

| Herramienta | Cómo carga el contexto | Puntero |
| --- | --- | --- |
| Claude Code | Lee `CLAUDE.md`, que apunta a `AGENTS.md` | `CLAUDE.md` |
| Cursor | Lee las reglas de `.cursor/rules/` | `.cursor/rules/bibliocore.mdc` |
| GitHub Copilot | Lee las instrucciones del repositorio | `.github/copilot-instructions.md` |
| ChatGPT | Se le adjuntan `AGENTS.md` y `README.md` | — |

## Lectura mínima

1. `AGENTS.md` (rol, convenciones, comandos, restricciones).
2. `README.md` (arranque, módulos, verificación).
3. `docs/architecture.md` (dominio y capas).
4. La vista y el módulo que se van a tocar.

## Comandos que debe ejecutar

`npm run typecheck`, `npm test`, `npm run build` y `npm run qa`. El detalle está en `AGENTS.md`.

## Límites

No edites artefactos generados (`dist/`, `assets/css/app.css`, `src/generated/templates.ts`). No cambies el contrato ni el RBAC sin confirmación humana.
