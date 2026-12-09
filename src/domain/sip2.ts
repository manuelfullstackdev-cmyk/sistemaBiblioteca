/**
 * Minimal SIP2 (3M Standard Interchange Protocol v2.00) codec.
 * Frames are `CC` + `field|field|...` + 4-digit checksum + CR.
 */

export interface Sip2Frame {
  code: string;
  fields: Record<string, string>;
  raw: string;
  checksum: string;
  checksumOk: boolean;
}

export interface Sip2BuildOptions {
  /** Adds the 4-hex checksum before CR. Defaults to true. */
  checksum?: boolean;
}

const FIELD_NAMES: Record<string, string> = {
  AA: 'Patron identifier',
  AB: 'Item identifier',
  AC: 'Terminal password',
  AD: 'Patron password',
  AE: 'Personal name',
  AF: 'Screen message',
  AG: 'Print line',
  AJ: 'Title',
  AM: 'Pickup location',
  AO: 'Institution id',
  AP: 'Current location',
  AQ: 'Permanent location',
  AS: 'Security marker',
  AT: 'Media type',
  AZ: 'Hold items',
  BH: 'Due date',
  BK: 'Transaction date',
  BT: 'Transaction id',
  BV: 'Fee amount',
  CC: 'Fee type',
  CK: 'Item properties',
  CM: 'Hold pickup date',
  CR: 'Hold queue position',
  CS: 'Item barcode',
  CT: 'Hold type',
  CV: 'Fee limit',
  CZ: 'Login user id',
  DA: 'Patron address',
  DB: 'Patron e-mail',
  DC: 'Patron phone',
  DP: 'Department',
  PB: 'Patron birth date',
  PC: 'Patron class',
  PE: 'Patron email',
  PI: 'Patron institution',
  PJ: 'Patron language',
  PS: 'Patron status',
  PX: 'Patron expiration',
  SI: 'sip2 library id',
  YN: 'Sequence number',
};

export function fieldName(code: string): string {
  return FIELD_NAMES[code] ?? 'Campo propietario';
}

export function nowSip2Date(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${y}${m}${d}    ${hh}${mm}${ss}`;
}

export function toSip2Date(isoDate: string): string {
  const clean = isoDate.replace(/-/g, '');
  return `${clean}    235959`;
}

export function sip2Checksum(payload: string): string {
  let sum = 0;
  for (const char of payload) sum = (sum + char.charCodeAt(0)) & 0xffff;
  return sum.toString(16).toUpperCase().padStart(4, '0');
}

export function buildSip2Frame(
  code: string,
  fields: ReadonlyArray<[string, string] | Record<string, string>>,
  options: Sip2BuildOptions = {},
): string {
  const parts: string[] = [];
  for (const entry of fields) {
    if (Array.isArray(entry)) {
      parts.push(`${entry[0]}${entry[1]}|`);
    } else {
      for (const [key, value] of Object.entries(entry)) parts.push(`${key}${value}|`);
    }
  }
  const body = `${code}${parts.join('')}`;
  const checksum = options.checksum === false ? '' : sip2Checksum(body);
  return `${body}${checksum}\r`;
}

export function parseSip2Frame(raw: string): Sip2Frame {
  const frame = raw.replace(/\r/g, '').trimEnd();
  const checksum = frame.length >= 4 ? frame.slice(-4).toUpperCase() : '';
  const payload = frame.length >= 4 ? frame.slice(0, -4) : frame;
  const code = payload.slice(0, 2);
  const fields: Record<string, string> = {};
  for (const part of payload.slice(2).split('|')) {
    if (part.length < 3) continue;
    const key = part.slice(0, 2);
    const value = part.slice(2);
    fields[key] = fields[key] ? `${fields[key]}|${value}` : value;
  }
  const expected = sip2Checksum(payload);
  return {
    code,
    fields,
    raw: frame,
    checksum,
    checksumOk: checksum === '' ? false : checksum === expected,
  };
}

export function describeSip2Frame(raw: string): string {
  try {
    const frame = parseSip2Frame(raw);
    const name =
      {
        '09': 'Checkout',
        '10': 'Checkout response',
        '11': 'Patron status request',
        '12': 'Patron status response',
        '17': 'Item information',
        '18': 'Item information response',
        '93': 'Login',
        '94': 'Login response',
      }[frame.code] ?? `Mensaje ${frame.code}`;
    return `${name} · ${frame.checksumOk ? 'checksum OK' : 'checksum inválido'}`;
  } catch {
    return 'Trama no reconocida';
  }
}

/** 14-character patron status: charge privileges, renewal, hold, card, fines… */
export function patronStatusFlags(options: {
  ok: boolean;
  blocked?: boolean;
  owesFines?: boolean;
}): string {
  const flags = Array.from({ length: 14 }, () => 'N');
  if (options.blocked) {
    flags[0] = 'Y';
    flags[3] = 'Y';
  }
  if (options.owesFines) flags[11] = 'Y';
  return flags.join('');
}
