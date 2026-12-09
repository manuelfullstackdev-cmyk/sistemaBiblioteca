# Integración con el backend

La consola funciona con datos mock. El contrato está en `docs/api-contract.md`, la especificación en `api/openapi.yaml` y los tipos en `docs/contract.d.ts`.

## Integración completa

El punto de entrada es `src/api/client.ts`. El sobre del API es siempre:

```json
{
  "data": {},
  "meta": { "requestId": "req-123", "timestamp": "2026-12-09T10:45:00Z" }
}
```

Para conectar un backend real, sustituye el handler mock por `fetch` y valida la respuesta antes de usarla:

```ts
const response = await fetch(`${API_BASE_URL}/circulation/loans`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ patronId, barcode }),
});
if (!response.ok) throw new ApiError(response.status, 'checkout_failed', 'No se pudo prestar');
const payload: unknown = await response.json();
return assertApiEnvelope<Loan>(payload);
```

`assertApiEnvelope()` (en `src/api/contract.ts`) lanza `ApiError` si falta `data` o `meta`. La UI ya muestra un estado de error y un botón de reintento.

## Integración por partes

Cada vista consume solo su método del cliente:

- Circulación: `desk()`, `checkout()`, `checkin()`, `renew()`.
- Catalogación: `catalog()`, `saveMarcField()`, `bibframe()`.
- Adquisiciones: `acquisitions()`, `sendEdi()`, `receiveInvoice()`.
- OPAC: `opacSearch()`, `opacRag()`, `placeOpacHold()`.
- Analíticas: `analytics()`, `analyticsCsv()`.

Puedes migrar una sección sin tocar las demás. Por ejemplo, para conectar solo el mostrador:

```ts
async desk(): Promise<ApiEnvelope<DeskPayload>> {
  return this.liveRequest<DeskPayload>('/circulation/desk');
}
```

## Formularios y validación

Los formularios usan validación nativa: `required`, `minlength`, `pattern`, `type="number"`. El envío se maneja solo después de `checkValidity()`:

```ts
form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!form.checkValidity()) {
    form.classList.add('was-validated');
    return;
  }
  // llamar al API
});
```

Los campos usan `form-control` y `form-select`; los errores se muestran con `is-invalid` e `invalid-feedback`. El backend debe devolver `422` con `error.code` y `error.details` para los errores de validación.

## Modo live

Abre `index.html?live=1` para que la sesión se lea con `fetch` desde `/api/v1/session`. El resto de la consola sigue en mock hasta migrar cada método; el flag está en `src/api/client.ts`.
