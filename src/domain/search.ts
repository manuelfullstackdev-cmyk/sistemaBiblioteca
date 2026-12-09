import type { OpacDoc } from './types';

export interface FacetFilter {
  format?: string;
  openAccess?: boolean;
  branch?: string;
}

export interface SearchHit {
  doc: OpacDoc;
  score: number;
  matched: string[];
}

export function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(query: string): string[] {
  return normalize(query)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 1);
}

export function searchCatalog(docs: readonly OpacDoc[], query: string, filters: FacetFilter = {}): SearchHit[] {
  const tokens = tokenize(query);
  const hits: SearchHit[] = [];
  for (const doc of docs) {
    if (filters.format && doc.format !== filters.format) continue;
    if (filters.openAccess !== undefined && doc.openAccess !== filters.openAccess) continue;
    if (filters.branch && filters.branch !== 'ALL' && doc.branch !== filters.branch && doc.branch !== 'ALL') continue;

    const title = normalize(doc.title);
    const author = normalize(doc.author);
    const subjects = normalize(doc.subjects.join(' '));
    const summary = normalize(doc.summary);
    let score = 0;
    const matched: string[] = [];
    for (const token of tokens) {
      if (title.includes(token)) {
        score += 6;
        matched.push('título');
      }
      if (author.includes(token)) {
        score += 4;
        matched.push('autor');
      }
      if (subjects.includes(token)) {
        score += 3;
        matched.push('materia');
      }
      if (summary.includes(token)) {
        score += 1;
        matched.push('resumen');
      }
    }
    if (tokens.length === 0) score = 1;
    if (score > 0) hits.push({ doc, score, matched: [...new Set(matched)] });
  }
  return hits.sort((a, b) => b.score - a.score || a.doc.title.localeCompare(b.doc.title));
}

/** Deterministic RAG-style answer over the local discovery corpus. */
export function buildRagAnswer(query: string, docs: readonly OpacDoc[]): { answer: string; citations: OpacDoc[] } {
  const hits = searchCatalog(docs, query).slice(0, 3);
  if (hits.length === 0) {
    return {
      answer: `No encontré evidencia en el corpus local para «${query}». Pruebe con un término más amplio o revise las facetas de formato y acceso abierto.`,
      citations: [],
    };
  }
  const [first, ...rest] = hits;
  const extra = rest.length
    ? ` Complementan la respuesta ${rest.map((hit) => `«${hit.doc.title}» (${hit.doc.year})`).join(' y ')}.`
    : '';
  const oa = hits.some((hit) => hit.doc.openAccess)
    ? ' Al menos una fuente está en acceso abierto, por lo que puede enlazarse directamente en el aula virtual.'
    : ' Las fuentes son licenciadas: verifique simultaneidad antes de asignarlas a un grupo.';
  return {
    answer: `Según «${first.doc.title}» (${first.doc.author}, ${first.doc.year}): ${first.doc.summary}${extra}${oa}`,
    citations: hits.map((hit) => hit.doc),
  };
}

export function facetCounts(docs: readonly OpacDoc[]): {
  formats: Array<{ value: string; count: number }>;
  access: { open: number; licensed: number };
} {
  const formats = new Map<string, number>();
  let open = 0;
  for (const doc of docs) {
    formats.set(doc.format, (formats.get(doc.format) ?? 0) + 1);
    if (doc.openAccess) open += 1;
  }
  return {
    formats: [...formats.entries()]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count),
    access: { open, licensed: docs.length - open },
  };
}
