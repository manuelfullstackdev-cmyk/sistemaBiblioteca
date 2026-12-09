# Contrato del API

Base: `/api/v1`. Todas las respuestas usan el sobre `{ data, meta }`; los errores usan `{ error, meta }`.

## Entidades

### items

| Campo | Tipo | Regla |
| --- | --- | --- |
| `id` | string | UUID |
| `bibId` | string | FK a `bibliographic_records` |
| `barcode` | string | único, 8–20 caracteres |
| `status` | enum | `Disponible`, `Prestado`, `Reservado`, `En tránsito`, `Dañado`, `Perdido` |
| `dueDate` | string \| null | ISO `YYYY-MM-DD` |

### patrons

| Campo | Tipo | Regla |
| --- | --- | --- |
| `id` | string | carné único |
| `group` | enum | Docente, Posgrado, Grado, Externo |
| `status` | enum | `Activo`, `Bloqueado`, `Suspendido`, `Expirado` |
| `fines` | number | >= 0 |

### loans

`id`, `itemId`, `patronId`, `checkoutDate`, `dueDate`, `checkinDate`, `renewals`.

### holds

`id`, `bibId`, `patronId`, `priority`, `pickupBranch`, `status`.

### policies

`group`, `material`, `loanDays`, `maxRenewals`, `finePerDay`, `graceDays`, `maxLoans`.

## Endpoints

| Método | Ruta | Respuesta |
| --- | --- | --- |
| GET | `/session` | sesión y permisos |
| GET | `/circulation/desk` | usuarios, ejemplares, reservas, préstamos y KPIs |
| POST | `/circulation/checkout` | préstamo creado o error de regla |
| POST | `/circulation/checkin` | devolución y multa |
| POST | `/circulation/renew` | renovación |
| GET | `/catalog/records` | registros MARC y autoridades |
| PUT | `/catalog/records/{id}/fields/{index}` | campo MARC actualizado |
| GET | `/acquisitions/orders` | órdenes y presupuesto |
| GET | `/opac/search?q=` | resultados y facetas |
| GET | `/analytics/snapshot` | KPIs y series |

## Errores

```json
{
  "error": { "code": "item_unavailable", "message": "El ejemplar no está disponible", "details": { "barcode": "312090048129" } },
  "meta": { "requestId": "req-123", "timestamp": "2026-12-09T10:45:00Z" }
}
```

Códigos: `bad_request`, `unauthorized`, `not_found`, `validation_failed`, `item_unavailable`, `patron_blocked`, `internal_error`.

## Validación

- `barcode`: `required`, longitud 8–20.
- `patronId`: `required`, formato `PAT-AAAA-NNN`.
- `amount`: `required`, mayor que 0.
- `email`: `type="email"` en formularios de contacto.

## Versión

Contrato `1.0.0`, independiente de la versión del producto cuando se documente. La especificación completa está en `api/openapi.yaml` y los tipos en `docs/contract.d.ts`.
