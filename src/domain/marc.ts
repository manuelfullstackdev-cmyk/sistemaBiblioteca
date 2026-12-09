import type { BibliographicRecord, Item, MarcField, MarcRecord } from './types';

export interface Subfield {
  code: string;
  value: string;
}

export interface BibframePerson {
  label: string;
  uri?: string;
  role?: string;
}

export interface BibframeSubject {
  label: string;
  uri?: string;
}

export interface BibframeGraph {
  work: {
    uri: string;
    label: string;
    subjects: BibframeSubject[];
    contributions: BibframePerson[];
  };
  instance: {
    uri: string;
    label: string;
    publication: { place: string; agent: string; date: string };
    edition?: string;
    extent?: string;
    isbn?: string[];
    language?: string;
  };
  items: Array<{
    uri: string;
    barcode: string;
    callNumber: string;
    branch: string;
    status: string;
  }>;
}

export interface MarcIssue {
  severity: 'error' | 'warning' | 'info';
  tag: string;
  message: string;
}

/** Parses a raw `$a value $b value` subfield string. */
export function parseSubfields(raw: string): Subfield[] {
  const result: Subfield[] = [];
  const input = raw.trim();
  if (!input) return result;
  const matches = input.matchAll(/\$([a-z0-9])\s*([^$]*)/gi);
  for (const match of matches) {
    const value = match[2].replace(/\s+/g, ' ').trim();
    if (value) result.push({ code: match[1].toLowerCase(), value });
  }
  if (result.length === 0) {
    result.push({ code: 'a', value: input });
  }
  return result;
}

export function formatSubfields(subfields: readonly Subfield[]): string {
  return subfields.map((sf) => `$${sf.code} ${sf.value}`).join(' ');
}

export function getField(record: MarcRecord, tag: string): MarcField | undefined {
  return record.fields.find((field) => field.tag === tag);
}

export function getFields(record: MarcRecord, tag: string): MarcField[] {
  return record.fields.filter((field) => field.tag === tag);
}

export function getSubfield(field: MarcField | undefined, code: string): string {
  if (!field) return '';
  return parseSubfields(field.subfields)
    .filter((sf) => sf.code === code)
    .map((sf) => sf.value)
    .join(' ');
}

export function getSubfields(field: MarcField | undefined, code: string): string[] {
  if (!field) return [];
  return parseSubfields(field.subfields)
    .filter((sf) => sf.code === code)
    .map((sf) => sf.value);
}

export function stripTrailingPunctuation(value: string): string {
  return value.replace(/[\s/:;,]+$/g, '').trim();
}

/** Validates the structural rules that matter for exchange with other ILS. */
export function validateMarc(record: MarcRecord): MarcIssue[] {
  const issues: MarcIssue[] = [];
  if (record.leader.length !== 24) {
    issues.push({
      severity: 'warning',
      tag: 'LDR',
      message: `El leader tiene ${record.leader.length} posiciones; MARC21 exige 24.`,
    });
  }
  const seen = new Set<string>();
  for (const field of record.fields) {
    if (!/^\d{3}$/.test(field.tag)) {
      issues.push({ severity: 'error', tag: field.tag, message: 'El tag debe tener 3 dígitos.' });
      continue;
    }
    if (seen.has(field.tag) && field.tag === '001') {
      issues.push({ severity: 'error', tag: field.tag, message: 'El campo 001 es único por registro.' });
    }
    seen.add(field.tag);
    if (field.tag === '008' && field.subfields.trim().length !== 40) {
      issues.push({
        severity: 'warning',
        tag: '008',
        message: 'El campo fijo 008 debería contener 40 posiciones.',
      });
    }
    if (!field.subfields.trim()) {
      issues.push({ severity: 'warning', tag: field.tag, message: 'Campo vacío.' });
    }
  }
  if (!getField(record, '245')) {
    issues.push({ severity: 'error', tag: '245', message: 'Falta el título principal (245).' });
  } else if (!getSubfield(getField(record, '245'), 'a')) {
    issues.push({ severity: 'error', tag: '245', message: 'El campo 245 no incluye el subcampo $a.' });
  }
  const isbn = getSubfield(getField(record, '020'), 'a');
  if (isbn && !isValidIsbn(isbn)) {
    issues.push({ severity: 'warning', tag: '020', message: `El ISBN ${isbn} no supera la verificación del dígito de control.` });
  }
  return issues;
}

export function isValidIsbn(raw: string): boolean {
  const value = raw.replace(/[^0-9Xx]/g, '').toUpperCase();
  if (value.length === 10) {
    let sum = 0;
    for (let i = 0; i < 10; i += 1) {
      const digit = value[i] === 'X' ? 10 : Number(value[i]);
      if (Number.isNaN(digit)) return false;
      sum += digit * (10 - i);
    }
    return sum % 11 === 0;
  }
  if (value.length === 13) {
    let sum = 0;
    for (let i = 0; i < 13; i += 1) {
      const digit = Number(value[i]);
      if (Number.isNaN(digit)) return false;
      sum += digit * (i % 2 === 0 ? 1 : 3);
    }
    return sum % 10 === 0;
  }
  return false;
}

function mArcDate(field: MarcField | undefined): string {
  const raw = getSubfield(field, 'c');
  const match = raw.match(/\d{4}/);
  return match ? match[0] : '';
}

export function marcToBibframe(record: MarcRecord, bib: BibliographicRecord, items: readonly Item[] = []): BibframeGraph {
  const titleField = getField(record, '245');
  const title = stripTrailingPunctuation(
    [getSubfield(titleField, 'a'), getSubfield(titleField, 'b')].filter(Boolean).join(' : '),
  );
  const authorField = getField(record, '100') ?? getField(record, '110');
  const author = stripTrailingPunctuation(getSubfield(authorField, 'a'));
  const publicationField = getField(record, '264') ?? getField(record, '260');
  const subjects = getFields(record, '650')
    .map((field) => ({
      label: stripTrailingPunctuation(getSubfield(field, 'a')),
      uri: getSubfield(field, '0') || undefined,
    }))
    .filter((subject) => subject.label);
  const isbn = getSubfields(getField(record, '020'), 'a');
  const extent = stripTrailingPunctuation(getSubfield(getField(record, '300'), 'a'));
  const edition = stripTrailingPunctuation(getSubfield(getField(record, '250'), 'a'));

  return {
    work: {
      uri: `https://bibliocore.example/bf/work/${record.id}`,
      label: title || bib.title,
      subjects,
      contributions: author
        ? [
            {
              label: author,
              uri: getSubfield(authorField, '0') || undefined,
              role: getSubfield(authorField, 'e') || 'autor',
            },
          ]
        : [],
    },
    instance: {
      uri: `https://bibliocore.example/bf/instance/${record.id}`,
      label: title || bib.title,
      publication: {
        place: stripTrailingPunctuation(getSubfield(publicationField, 'a')),
        agent: stripTrailingPunctuation(getSubfield(publicationField, 'b')),
        date: mArcDate(publicationField),
      },
      edition: edition || undefined,
      extent: extent || undefined,
      isbn,
      language: getSubfield(getField(record, '041'), 'a') || bib.language,
    },
    items: items
      .filter((item) => item.bibId === bib.id)
      .map((item) => ({
        uri: `https://bibliocore.example/bf/item/${item.id}`,
        barcode: item.barcode,
        callNumber: item.callNumber,
        branch: item.holdingBranchId,
        status: item.status,
      })),
  };
}

function turtleString(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Predicado RDF compartido; centralizado para auditorías y pruebas. */
const RDFS_LABEL = 'rdfs:label';

export function bibframeToTurtle(graph: BibframeGraph): string {
  const work = graph.work.uri;
  const instance = graph.instance.uri;
  const lines: string[] = [
    '@prefix bf: <http://id.loc.gov/ontologies/bibframe/> .',
    '@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .',
    '@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .',
    '@prefix ex: <https://bibliocore.example/> .',
    '',
    `${work} a bf:Work ;`,
    `  ${RDFS_LABEL} ${turtleString(graph.work.label)} ;`,
  ];
  for (const contribution of graph.work.contributions) {
    const props = [
      'a bf:Person',
      `${RDFS_LABEL} ${turtleString(contribution.label)}`,
      ...(contribution.uri ? [`rdfs:seeAlso <${contribution.uri}>`] : []),
      ...(contribution.role ? [`bf:role ${turtleString(contribution.role)}`] : []),
    ];
    lines.push('  bf:contribution [ a bf:Contribution ;');
    lines.push(`    bf:agent [ ${props.join(' ; ')} ] ] ;`);
  }
  for (const subject of graph.work.subjects) {
    const props = [
      'a bf:Topic',
      `${RDFS_LABEL} ${turtleString(subject.label)}`,
      ...(subject.uri ? [`rdfs:seeAlso <${subject.uri}>`] : []),
    ];
    lines.push(`  bf:subject [ ${props.join(' ; ')} ] ;`);
  }
  lines.push(`${instance} a bf:Instance ;`);
  lines.push(`  bf:instanceOf ${work} ;`);
  lines.push(`  ${RDFS_LABEL} ${turtleString(graph.instance.label)} ;`);
  const publication = graph.instance.publication;
  const pubProps = [
    'a bf:Publication',
    ...(publication.place ? [`bf:place ${turtleString(publication.place)}`] : []),
    ...(publication.agent ? [`bf:agent ${turtleString(publication.agent)}`] : []),
    ...(publication.date ? [`bf:date ${turtleString(publication.date)}`] : []),
  ];
  lines.push(`  bf:publication [ ${pubProps.join(' ; ')} ] ;`);
  if (graph.instance.edition) lines.push(`  bf:editionStatement ${turtleString(graph.instance.edition)} ;`);
  if (graph.instance.extent) lines.push(`  bf:extent ${turtleString(graph.instance.extent)} ;`);
  for (const isbn of graph.instance.isbn ?? []) {
    lines.push(`  bf:identifiedBy [ a bf:Isbn ; rdf:value ${turtleString(isbn)} ] ;`);
  }
  lines.push('  .');
  for (const item of graph.items) {
    lines.push('');
    lines.push(`${item.uri} a bf:Item ;`);
    lines.push(`  bf:itemOf ${instance} ;`);
    lines.push(`  bf:identifiedBy [ a bf:Barcode ; rdf:value ${turtleString(item.barcode)} ] ;`);
    lines.push(`  bf:shelfMark ${turtleString(item.callNumber)} ;`);
    lines.push(`  bf:heldBy <https://bibliocore.example/branch/${item.branch}> .`);
  }
  return `${lines.join('\n')}\n`;
}

export function bibframeJsonLd(graph: BibframeGraph): Record<string, unknown> {
  return {
    '@context': {
      bf: 'http://id.loc.gov/ontologies/bibframe/',
      rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
    },
    '@id': graph.work.uri,
    '@type': 'bf:Work',
    [RDFS_LABEL]: graph.work.label,
    'bf:subject': graph.work.subjects.map((subject) => ({
      '@type': 'bf:Topic',
      [RDFS_LABEL]: subject.label,
      ...(subject.uri ? { 'rdfs:seeAlso': { '@id': subject.uri } } : {}),
    })),
    'bf:hasInstance': {
      '@id': graph.instance.uri,
      '@type': 'bf:Instance',
      [RDFS_LABEL]: graph.instance.label,
      'bf:publication': graph.instance.publication,
      'bf:identifiedBy': (graph.instance.isbn ?? []).map((isbn) => ({
        '@type': 'bf:Isbn',
        '@value': isbn,
      })),
    },
  };
}

/** Extracts a compact human summary straight from the MARC record. */
export function marcSummary(record: MarcRecord): { title: string; author: string; year: string; isbn: string } {
  const title = getSubfield(getField(record, '245'), 'a');
  const author = getSubfield(getField(record, '100'), 'a');
  const year = mArcDate(getField(record, '264') ?? getField(record, '260'));
  const isbn = getSubfield(getField(record, '020'), 'a');
  return {
    title: stripTrailingPunctuation(title),
    author: stripTrailingPunctuation(author),
    year,
    isbn,
  };
}
