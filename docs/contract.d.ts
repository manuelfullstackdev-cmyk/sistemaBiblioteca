/**
 * Tipos del contrato `/api/v1`. Mantener en sincronía con api/openapi.yaml.
 */

export interface ApiMeta {
  requestId: string;
  timestamp: string;
  total?: number;
  page?: number;
  pageSize?: number;
}

export interface ApiEnvelope<T> {
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorPayload {
  error: {
    code:
      | 'bad_request'
      | 'unauthorized'
      | 'not_found'
      | 'validation_failed'
      | 'item_unavailable'
      | 'patron_blocked'
      | 'internal_error';
    message: string;
    details?: Record<string, unknown>;
  };
  meta: ApiMeta;
}

export type ItemStatus =
  | 'Disponible'
  | 'Prestado'
  | 'Reservado'
  | 'En tránsito'
  | 'Dañado'
  | 'Perdido';

export interface ItemDto {
  id: string;
  bibId: string;
  barcode: string;
  title: string;
  status: ItemStatus;
  dueDate: string | null;
}

export interface PatronDto {
  id: string;
  name: string;
  group: 'Docente Investigador' | 'Estudiante Posgrado' | 'Estudiante Grado' | 'Investigador Externo';
  status: 'Activo' | 'Bloqueado' | 'Suspendido' | 'Expirado';
  fines: number;
}

export interface LoanDto {
  id: string;
  itemId: string;
  patronId: string;
  checkoutDate: string;
  dueDate: string;
  checkinDate: string | null;
  renewals: number;
}

export interface HoldDto {
  id: string;
  bibId: string;
  patronId: string;
  priority: number;
  pickupBranch: 'CEN' | 'CIE' | 'SAL' | 'HEM';
  status: 'En espera' | 'Listo para recogida' | 'Cumplida' | 'Cancelada';
}

export interface PolicyDto {
  group: PatronDto['group'];
  material: string;
  loanDays: number;
  maxRenewals: number;
  finePerDay: number;
  graceDays: number;
  maxLoans: number;
}

export interface DeskResponse {
  patrons: PatronDto[];
  items: ItemDto[];
  loans: LoanDto[];
  holds: HoldDto[];
  policies: PolicyDto[];
}

export interface CheckoutRequest {
  patronId: string;
  barcode: string;
}

export interface CheckoutResponse {
  loan: LoanDto;
  dueDate: string;
  warnings: string[];
}
