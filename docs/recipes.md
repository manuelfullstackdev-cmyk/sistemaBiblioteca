# Recetas para asistentes

## 1. Añadir un campo a una entidad

Pide: «Añade `preferredName` a `Patron` en `src/domain/types.ts`, muéstralo en el directorio de `src/views/usuarios.html` y actualiza el seed en `src/data/mock/`».

Criterio: `npm run typecheck` pasa, el campo aparece en la tabla y el dato demo existe.

## 2. Añadir una validación nativa

Pide: «El formulario de nueva reserva debe exigir un código de biblioteca de 3 letras; usa `pattern`, `required` e `invalid-feedback`».

Criterio: el navegador bloquea el envío, el mensaje usa `is-invalid` y `npm run qa` no registra errores.

## 3. Cambiar una política de circulación

Pide: «Los docentes deben poder renovar 5 veces; actualiza la matriz en `src/data/mock/` y verifica el cálculo en `tests/domain.test.mjs`».

Criterio: la tabla de políticas muestra 5 y el test de renovación cubre el límite.

## 4. Conectar un endpoint real

Pide: «Implementa `GET /api/v1/circulation/desk` en `src/api/client.ts` con `fetch`, valida el sobre y conserva el mock para el resto».

Criterio: `assertApiEnvelope` se ejecuta, el estado de error se renderiza y la documentación de `docs/integration.md` se actualiza.

## 5. Añadir una vista

Pide: «Crea un módulo de «Donaciones» con ruta `#/donaciones`, una vista nueva en `src/views/`, su lógica en `src/ui/modules/` y metadatos en `src/domain/constants.ts`».

Criterio: aparece en la navegación, el título se actualiza, funciona en móvil y `npm run verify` pasa.

## 6. Cambiar el tema

Pide: «Sustituye el azul primario por `#0043ce` y mantén el contraste AA; actualiza `src/styles/app.css` y `docs/customization.md`».

Criterio: los botones, focos y enlaces usan el nuevo token; el contraste se mantiene.
