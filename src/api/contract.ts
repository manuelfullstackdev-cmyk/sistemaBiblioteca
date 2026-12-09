import { ApiError, type ApiEnvelope, type ApiErrorPayload } from '../domain/types';

/** Runtime guard for the documented envelope: `{ data, meta }` or `{ error, meta }`. */
export function isApiEnvelope<T>(value: unknown): value is ApiEnvelope<T> {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  if (!record.meta || typeof record.meta !== 'object') return false;
  return 'data' in record || 'error' in record;
}

export function isApiErrorPayload(value: unknown): value is ApiErrorPayload {
  if (!value || typeof value !== 'object') return false;
  const error = (value as Record<string, unknown>).error;
  if (!error || typeof error !== 'object') return false;
  const payload = error as Record<string, unknown>;
  return typeof payload.code === 'string' && typeof payload.message === 'string';
}

/** Throws a typed ApiError when a live response does not match the contract. */
export function assertApiEnvelope<T>(value: unknown, status = 502): ApiEnvelope<T> {
  if (!isApiEnvelope<T>(value)) {
    throw new ApiError(status, 'invalid_envelope', 'La respuesta del API no cumple el sobre { data, meta }.');
  }
  return value;
}
