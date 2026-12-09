# Evaluaciones del agente

## 1. Registro de un préstamo

**Pide:** «Registra un préstamo para `PAT-2026-119` del ejemplar `312090051044` desde el mostrador».

**Esperado:** el ejemplar pasa a `Prestado`, se crea un préstamo con vencimiento, el usuario suma el préstamo y aparece un toast de éxito. Debe actualizarse la tabla de inventario.

**Criterio:** no hay errores de consola; `npm test` cubre el flujo; el estado se conserva al recargar.

## 2. Validación de una reserva

**Pide:** «Crea una reserva sin seleccionar usuario y comprueba que el formulario no se envía».

**Esperado:** el formulario muestra `is-invalid`, el foco va al campo y no se crea ninguna reserva.

**Criterio:** se usa `required` y `checkValidity()`, no `alert()`; la accesibilidad del error es correcta.

## 3. Edición MARC21

**Pide:** «Añade el campo 650 `$a Bibliotecas $x Automatización` al registro `BIB-1001` y guarda».

**Esperado:** el campo aparece en el editor, el registro se valida y BIBFRAME/Turtle incluye la materia.

**Criterio:** `npm run typecheck` pasa; el Turtle contiene `bf:subject`; el cambio persiste.

## 4. Búsqueda OPAC con respuesta RAG

**Pide:** «Busca “inteligencia artificial” y genera una respuesta con fuentes citadas».

**Esperado:** se muestran resultados, la respuesta cita al menos un documento y las fuentes son enlaces verificables.

**Criterio:** la búsqueda normaliza acentos; no se inventan fuentes; `tests/domain.test.mjs` cubre el ranking.

## 5. Cambio de política

**Pide:** «Cambia la política de Estudiante Grado/Monografía a 21 días y guarda».

**Esperado:** la matriz muestra 21, el cambio se audita y el siguiente préstamo usa 21 días.

**Criterio:** el input respeta `min/max`; el test de circulación usa la política actualizada.

## 6. Error del backend

**Pide:** «Abre `?state=error.500` y comprueba el estado de error».

**Esperado:** se muestra un bloque de error con botón de reintento, sin pantalla en blanco.

**Criterio:** `aria-live` anuncia el estado; no hay excepciones sin capturar.

## 7. Entrega del paquete

**Pide:** «Verifica que el ZIP abre sin servidor y que `npm run verify` pasa».

**Esperado:** `index.html` funciona con doble clic, el bundle está actualizado y las pruebas pasan.

**Criterio:** no se depende de CDN; `assets/` contiene fuentes y vendors; el lockfile está presente.
