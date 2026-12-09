import { EDI_SEGMENTS } from './constants';
import type { PurchaseOrder } from './types';

/**
 * Builds the EDIFACT ORDERS payload used by the acquisitions module.
 * Segment terminators follow the UN/EDIFACT syntax (`'`), decimal point `.`.
 */
export function buildOrdersMessage(po: PurchaseOrder, supplierId: string, buyerId: string, now = new Date()): string {
  const stamp = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate(),
  ).padStart(2, '0')}:${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  const messageRef = po.po.replace(/[^0-9]/g, '').slice(-6) || '000001';
  const segments = [
    `UNA:+.? '`,
    `UNB+UNOA:2+${buyerId}+${supplierId}+${stamp.replace(':', '')}+${messageRef}'`,
    `UNH+1+ORDERS:D:96A:UN:EAN008'`,
    `BGM+220+${po.po}+9'`,
    `DTM+137:${stamp.replace(':', '')}:102'`,
    `NAD+BY+${buyerId}::9'`,
    `NAD+SU+${supplierId}::9'`,
    `LIN+1++${extractIsbn(po.title) || '9780000000000'}:EN'`,
    `QTY+21:1'`,
    `PRI+AAA:${po.amount.toFixed(2)}'`,
    `RFF+ON:${po.po}'`,
    `UNT+${segments_count()}+1'`,
    `UNZ+1+${messageRef}'`,
  ];
  return segments.join('\n');

  function segments_count(): number {
    return 9;
  }
}

export interface EdiValidation {
  valid: boolean;
  issues: string[];
  segments: Array<{ tag: string; value: string }>;
}

export function validateEdifact(payload: string): EdiValidation {
  const issues: string[] = [];
  const rawSegments = payload
    .split("'")
    .map((segment) => segment.trim())
    .filter(Boolean);
  const segments = rawSegments.map((segment) => {
    const [tag, ...rest] = segment.split('+');
    return { tag: tag.trim(), value: rest.join('+') };
  });
  if (!segments.some((segment) => segment.tag === EDI_SEGMENTS.UNB)) issues.push(`Falta el segmento ${EDI_SEGMENTS.UNB} de intercambio.`);
  if (!segments.some((segment) => segment.tag === EDI_SEGMENTS.UNH)) issues.push(`Falta el segmento ${EDI_SEGMENTS.UNH} de mensaje.`);
  if (!segments.some((segment) => segment.tag === EDI_SEGMENTS.BGM)) issues.push(`Falta el segmento ${EDI_SEGMENTS.BGM} con la orden.`);
  if (!segments.some((segment) => segment.tag === EDI_SEGMENTS.LIN)) issues.push(`La orden no contiene líneas ${EDI_SEGMENTS.LIN}.`);
  if (!segments.some((segment) => segment.tag === EDI_SEGMENTS.UNZ)) issues.push(`Falta el cierre ${EDI_SEGMENTS.UNZ}.`);
  return { valid: issues.length === 0, issues, segments };
}

function extractIsbn(text: string): string | null {
  const match = text.match(/\b97[89][\d-]{10,16}\b/);
  return match ? match[0].replace(/-/g, '') : null;
}
