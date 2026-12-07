/**
 * 2026-12-08 (Eigentümer: „zwei Einträge über dasselbe Werk — vorschlagen, sie zusammenzuführen, besonders wenn die ISBN passt") —
 * WAS WOHL DASSELBE IST, rein und ohne Netz (geprüft in `scripts/app-library-merge-check.mjs`).
 *
 * <code>
 *   sicher      Werke mit derselben ISBN (dreizehnstellig verglichen), ISMN oder DOI
 *   wahrscheinlich  Werke mit demselben Titel (ohne Gross/klein, Zeichen, Akzente), derselben Art und — wo beide es sagen —
 *               demselben Jahr, denselben Autorinnen und derselben Ausgabe/Band; Personen mit demselben Namen und — wo
 *               beide es sagen — denselben Jahren
 * </code>
 * Nie vorgeschlagen: was jemand als „nicht dasselbe" markierte (`_notSame`), verschiedene Arten, Einträge anderer Bibliotheken.
 */

import { isbnsIn } from './isbn';
import { ALIASES, kindOf, type EntryData } from './libraryKinds';

/** 2026-12-08 — Kennungen, die in diesem Eintrag aufgingen (`mergeInto`), und Einträge, die sicher nicht dieselben sind. */
export const MERGED = '_merged';
export const NOT_SAME = '_notSame';
export const mergedOf = (data: EntryData): string[] => (Array.isArray(data[MERGED]) ? (data[MERGED] as unknown[]).filter((x): x is string => typeof x === 'string').map((x) => x.toLowerCase()) : []);

/** Jede Kennung `from` (in jeder Zeichenkette, auch im Zapis) wird `to`; was sich nicht ändert, bleibt dasselbe Objekt. */
export function swapId(value: unknown, from: string, to: string): unknown {
  if (typeof value === 'string') {
    if (!value.toLowerCase().includes(from.toLowerCase())) return value;
    /* Kennungen sind UUID (Hexziffern und Striche) — nichts zu maskieren. */
    return value.replace(new RegExp(from.replace(/[^0-9a-f-]/gi, ''), 'gi'), to);
  }
  if (Array.isArray(value)) {
    let changed = false;
    const out = value.map((v) => { const n = swapId(v, from, to); if (n !== v) changed = true; return n; });
    return changed ? out : value;
  }
  if (value !== null && typeof value === 'object') {
    let out: Record<string, unknown> | null = null;
    for (const [k, v] of Object.entries(value)) {
      if (k === MERGED || k === NOT_SAME) continue;
      const n = swapId(v, from, to);
      if (n !== v) { out ??= { ...(value as Record<string, unknown>) }; out[k] = n; }
    }
    return out ?? value;
  }
  return value;
}

/**
 * 2026-12-08 — WAS DER BLEIBENDE ÜBERNIMMT: jedes Feld, das bei ihm leer ist; Listen (Autorinnen, Verweise, Stücke) vereinigt;
 * zwei verschiedene ISBN/ISMN/Nummern als eine Zeile „a, b". Gesagtes beim Bleibenden wird nie überschrieben.
 */
export function mergeEntryData(kind: string, keep: EntryData, drop: EntryData): EntryData {
  const out: EntryData = { ...keep };
  const joinable = new Set(['isbn', 'ismn', 'libraryNumber', 'otherTitles']);
  const empty = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);
  const def = kindOf(kind);
  for (const [key, value] of Object.entries(drop)) {
    if (key === ALIASES || key === MERGED || key === NOT_SAME || key.startsWith('_')) continue;
    const had = out[key];
    if (empty(had)) { out[key] = value; continue; }
    const type = def?.fields.find((f) => f.key === key)?.type;
    if (Array.isArray(had) && Array.isArray(value) && (type === 'refs' || type === 'items' || value.every((v) => typeof v === 'string'))) {
      const seen = new Set(had.map((v) => JSON.stringify(v)));
      out[key] = [...had, ...value.filter((v) => !seen.has(JSON.stringify(v)))];
      continue;
    }
    if (joinable.has(key) && typeof had === 'string' && typeof value === 'string') {
      const parts = had.split(/\s*,\s*/);
      if (!parts.some((p) => p.toLowerCase() === value.trim().toLowerCase())) out[key] = `${had}, ${value.trim()}`;
    }
  }
  return out;
}


export interface DupEntry { readonly id: string; readonly kind: string; readonly data: EntryData }
export type DupWhy = 'isbn' | 'ismn' | 'doi' | 'title' | 'name';
export interface DupPair { readonly a: string; readonly b: string; readonly why: DupWhy; readonly value: string; readonly sure: boolean }

const str = (d: EntryData, k: string): string => (typeof d[k] === 'string' ? (d[k] as string).trim() : typeof d[k] === 'number' ? String(d[k]) : '');
const fold = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\u0142/g, 'l').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const ids = (d: EntryData, k: string): string[] => (Array.isArray(d[k]) ? (d[k] as unknown[]).filter((x): x is string => typeof x === 'string').map((x) => x.toLowerCase()).sort() : []);
const notSame = (d: EntryData): Set<string> => new Set(Array.isArray(d[NOT_SAME]) ? (d[NOT_SAME] as unknown[]).filter((x): x is string => typeof x === 'string') : []);
/** Beide sagen etwas, und es ist verschieden. */
const clash = (x: string, y: string): boolean => x !== '' && y !== '' && x !== y;
const clashList = (x: readonly string[], y: readonly string[]): boolean => x.length > 0 && y.length > 0 && x.join('|') !== y.join('|');

export function duplicatePairs(entries: readonly DupEntry[]): DupPair[] {
  const out = new Map<string, DupPair>();
  const byId = new Map(entries.map((e) => [e.id, e] as const));
  const add = (a: string, b: string, why: DupWhy, value: string, sure: boolean) => {
    if (a === b) return;
    const [x, y] = a < b ? [a, b] : [b, a];
    const ex = byId.get(x)!;
    const ey = byId.get(y)!;
    if (ex.kind !== ey.kind || notSame(ex.data).has(y) || notSame(ey.data).has(x)) return;
    const key = `${x}|${y}`;
    const had = out.get(key);
    if (had === undefined || (sure && !had.sure)) out.set(key, { a: x, b: y, why, value, sure });
  };
  const group = (keyOf: (e: DupEntry) => string[], why: DupWhy, sure: boolean, fits: (a: DupEntry, b: DupEntry) => boolean = () => true) => {
    const map = new Map<string, DupEntry[]>();
    for (const e of entries) for (const k of keyOf(e)) { const l = map.get(k); if (l === undefined) map.set(k, [e]); else l.push(e); }
    for (const [k, list] of map) {
      if (list.length < 2 || list.length > 12) continue;
      for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length; j += 1) if (fits(list[i]!, list[j]!)) add(list[i]!.id, list[j]!.id, why, k, sure);
    }
  };
  const works = entries.filter((e) => e.kind === 'work');
  const sameWork = (a: DupEntry, b: DupEntry) => !clash(str(a.data, 'volume'), str(b.data, 'volume')) && !clash(str(a.data, 'workType'), str(b.data, 'workType'));
  group((e) => (e.kind === 'work' ? isbnsIn(str(e.data, 'isbn')) : []), 'isbn', true, (a, b) => !clash(str(a.data, 'volume'), str(b.data, 'volume')));
  group((e) => (e.kind === 'work' ? [str(e.data, 'ismn').replace(/[^0-9M]/gi, '').toUpperCase()].filter((x) => x.length >= 10) : []), 'ismn', true);
  group((e) => (e.kind === 'work' ? [str(e.data, 'doi').toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, '')].filter((x) => x.startsWith('10.')) : []), 'doi', true);
  group((e) => (works.includes(e) ? [fold(str(e.data, 'title'))].filter((x) => x.length >= 3) : []), 'title', false, (a, b) => sameWork(a, b)
    && !clash(str(a.data, 'year'), str(b.data, 'year')) && !clash(str(a.data, 'edition'), str(b.data, 'edition'))
    && !clashList(ids(a.data, 'authors'), ids(b.data, 'authors')) && !clash(fold(str(a.data, 'subtitle')), fold(str(b.data, 'subtitle'))));
  const personName = (e: DupEntry) => fold(str(e.data, 'name') || `${str(e.data, 'givenNames')} ${str(e.data, 'surname')}`);
  group((e) => (e.kind === 'person' ? [personName(e)].filter((x) => x.length >= 4) : []), 'name', false, (a, b) => !clash(str(a.data, 'years'), str(b.data, 'years')));
  return [...out.values()].sort((p, q) => Number(q.sure) - Number(p.sure));
}
