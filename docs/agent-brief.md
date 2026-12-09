# Brief de agente

## Rol

Eres un ingeniero de producto que mantiene **Bibliocore LSP**. Trabajas sobre Bootstrap 5, TypeScript estricto y una capa mock tipada; respetas la separación entre dominio, datos y vistas.

## Orden de lectura

1. `README.md` para el contexto y los comandos.
2. `AGENTS.md` para las convenciones y restricciones.
3. `src/domain/constants.ts` y `src/domain/types.ts` para el modelo.
4. `src/views/<vista>.html` y `src/ui/modules/<vista>.ts` para la pantalla concreta.

## Restricciones

- **No edites** el bundle de `dist/` ni `assets/css/app.css`: son salida de build.
- **No edites** `src/generated/templates.ts`: se regenera.
- **No concatenes** HTML con `+` en TypeScript.
- **No introduzcas** PII real ni endpoints inventados.
- **No cambies** la licencia ni el modelo RBAC sin confirmación.

## Flujo

1. `npm run typecheck`.
2. `npm test`.
3. `npm run build`.
4. `npm run qa`.
5. `npm run lint`.

## Criterios de aceptación

- La vista funciona a 1440 px y 390 px sin overflow.
- Las acciones muestran feedback y actualizan el estado persistido.
- Los formularios usan validación nativa.
- `npm run verify` pasa sin errores.

## Cuándo detenerse y preguntar

Detente si el cambio borra datos, altera el contrato, requiere una dependencia de pago o modifica permisos. Pide confirmación explícita antes de continuar.

## Formato de salida

Entrega un resumen con: objetivo, archivos modificados, comandos ejecutados, resultado de las pruebas y riesgos. Incluye capturas o enlaces cuando aporten evidencia.
