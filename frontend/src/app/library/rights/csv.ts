/* i18n-ignore-file: words people write in tables and lines, no words of the app */
/**
 * A TABLE WITH THE RIGHTS OF MANY SOURCES (csv) — a proposal, not the truth: nothing is written before somebody saw which line meets which source.
 *
 * The columns are found by their names, in Polish, German or English and in any order; what is not known is ignored and said. Separator: semicolon, comma
 * or tab. A line meets a source by its id, its short name, its ISBN, or its title together with its author; a line that fits several meets none.
 *
 * Pure — `scripts/app-rights-check.mjs`. The invented sample: `SAMPLE_CSV`.
 */

import { ids, personName, str, type LibEntry, type Lookup } from '../libraryKinds';
import { fold } from '../../shell/search';
import type { Proposal } from './propose';
import type { RightsState } from './rights';

export const COLUMNS = ['id', 'key', 'isbn', 'title', 'author', 'translator', 'authorDied', 'translatorDied', 'state', 'why', 'licence', 'from', 'until'] as const;
export type Column = (typeof COLUMNS)[number];

const NAMES: Readonly<Record<Column, readonly string[]>> = {
  id: ['id', 'uuid', 'identyfikator', 'kennung'],
  key: ['key', 'klucz', 'schlussel', 'kurzel', 'skrot'],
  isbn: ['isbn'],
  title: ['title', 'tytul', 'titel', 'zrodlo', 'quelle', 'source', 'dzielo', 'werk', 'work'],
  author: ['author', 'authors', 'autor', 'autorzy', 'autoren', 'verfasser'],
  translator: ['translator', 'translators', 'tlumacz', 'tlumacze', 'przeklad', 'ubersetzer', 'ubersetzung'],
  authorDied: ['author died', 'died', 'death', 'death year', 'year of death', 'smierc autora', 'autor zmarl', 'rok smierci', 'rok smierci autora', 'zm', 'zmarl', 'todesjahr', 'autor gestorben', 'gestorben', 'todesjahr autor'],
  translatorDied: ['translator died', 'smierc tlumacza', 'rok smierci tlumacza', 'tlumacz zmarl', 'todesjahr ubersetzer', 'ubersetzer gestorben'],
  state: ['state', 'status', 'rights', 'prawa', 'stan', 'stan prawny', 'rechte', 'rechtsstand', 'ocena', 'propozycja'],
  why: ['why', 'reason', 'dlaczego', 'powod', 'uzasadnienie', 'uwagi', 'warum', 'grund', 'begrundung', 'note', 'notes', 'notatka'],
  licence: ['licence', 'license', 'licencja', 'lizenz'],
  from: ['from', 'permission from', 'od kogo', 'zgoda od', 'von', 'von wem', 'erlaubnis von'],
  until: ['until', 'do', 'do kiedy', 'zgoda do', 'bis', 'erlaubnis bis']
};

/** Whole words only, and a cell with anything else stays unread. "Only a description" means: we have no text and may have none. */
const STATE_WORDS: Readonly<Record<RightsState, readonly string[]>> = {
  free: ['free', 'wolne', 'wolny', 'wolna', 'domena publiczna', 'public domain', 'frei', 'gemeinfrei'],
  own: ['own', 'my own', 'wlasne', 'moje', 'eigen', 'eigenes'],
  licence: ['licence', 'license', 'open licence', 'licencja', 'wolna licencja', 'otwarta licencja', 'lizenz', 'freie lizenz'],
  permission: ['permission', 'with permission', 'zgoda', 'za zgoda', 'erlaubnis', 'mit erlaubnis'],
  unclear: ['unclear', 'to check', 'check', 'do sprawdzenia', 'sprawdzic', 'niejasne', 'zu prufen', 'prufen', 'unklar'],
  protected: ['protected', 'chronione', 'chroniony', 'chroniona', 'geschutzt', 'description only', 'only description', 'tylko opis', 'sam opis', 'nur beschreibung']
};

const plain = (s: string): string => fold(s).replace(/ł/g, 'l').replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const WORD_STATE = new Map(Object.entries(STATE_WORDS).flatMap(([state, words]) => words.map((w) => [w, state as RightsState] as const)));
export const stateFrom = (cell: string): RightsState | null => WORD_STATE.get(plain(cell)) ?? null;

/* -- Reading the file --------------------------------------------------------------------------------------------------------- */

const MAX_ROWS = 20_000;

/** Rows of cells; quotation marks may hold separators, line ends and doubled quotation marks. */
export function cells(text: string): string[][] {
  const s = text.replace(/^\uFEFF/, ''), head = s.slice(0, s.search(/\r?\n|$/));
  const count = (c: string): number => head.split(c).length;
  const sep = [';', '\t', ','].reduce((a, b) => (count(b) > count(a) ? b : a));
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  const endCell = (): void => { row.push(cell.trim()); cell = ''; };
  const endRow = (): void => { endCell(); if (row.some((c) => c !== '')) rows.push(row); row = []; };
  for (let i = 0; i < s.length && rows.length <= MAX_ROWS; i += 1) {
    const c = s[i]!;
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false; }
    else if (c === '"' && cell.trim() === '') { quoted = true; cell = ''; }
    else if (c === sep) endCell();
    else if (c === '\n') endRow();
    else if (c !== '\r') cell += c;
  }
  endRow();
  return rows;
}

export interface Line { readonly row: number; readonly cells: Readonly<Partial<Record<Column, string>>> }
export interface Table { readonly lines: readonly Line[]; readonly found: readonly Column[]; readonly unknown: readonly string[] }

/** `null`: no heading that names a source. */
export function readTable(text: string): Table | null {
  const rows = cells(text), head = rows[0];
  if (head === undefined) return null;
  const at = new Map<number, Column>(), unknown: string[] = [];
  head.forEach((name, i) => {
    const column = COLUMNS.find((c) => NAMES[c].includes(plain(name)));
    if (column !== undefined && ![...at.values()].includes(column)) at.set(i, column); else if (name !== '') unknown.push(name);
  });
  const found = [...at.values()];
  if (!found.some((c) => c === 'id' || c === 'key' || c === 'isbn' || c === 'title')) return null;
  return {
    found, unknown,
    lines: rows.slice(1).map((r, i) => ({ row: i + 2, cells: Object.fromEntries([...at].flatMap(([n, c]) => ((r[n] ?? '') === '' ? [] : [[c, r[n]!]]))) }))
  };
}

/* -- Which line meets which source ------------------------------------------------------------------------------------------- */

export interface Met { readonly line: Line; readonly entry: LibEntry; readonly by: 'id' | 'key' | 'isbn' | 'title' }
export interface Meeting {
  readonly met: readonly Met[];
  /** Lines that fit no source, and lines that fit several (or a source another line met already). */
  readonly none: readonly Line[];
  readonly several: readonly { readonly line: Line; readonly entries: readonly LibEntry[] }[];
  /** Sources no line speaks about. */
  readonly without: readonly LibEntry[];
}

const digits = (s: string): string => s.replace(/[^0-9xX]/g, '').toLowerCase();
const words = (s: string): Set<string> => new Set(plain(s).split(' ').filter((w) => w.length > 1));

export function meet(table: Table, works: readonly LibEntry[], look: Lookup): Meeting {
  const index = (of: (w: LibEntry) => string): Map<string, LibEntry[]> => {
    const by = new Map<string, LibEntry[]>();
    for (const w of works) { const k = of(w); if (k !== '') by.set(k, [...(by.get(k) ?? []), w]); }
    return by;
  };
  const byId = index((w) => w.id.toLowerCase()), byKey = index((w) => (w.key ?? '').toLowerCase()), byIsbn = index((w) => digits(str(w.data, 'isbn'))), byTitle = index((w) => plain(str(w.data, 'title')));
  const surnames = (w: LibEntry): string[] => ids(w.data, 'authors').concat(ids(w.data, 'composers')).flatMap((id) => {
    const p = look.get(id); return p === undefined ? [] : [plain(str(p.data, 'surname')) || plain(personName(p.data)).split(' ').pop()!];
  });
  const met: Met[] = [], none: Line[] = [], several: { line: Line; entries: readonly LibEntry[] }[] = [], taken = new Set<string>();
  for (const line of table.lines) {
    const c = line.cells;
    let hit: { by: Met['by']; entries: LibEntry[] } = { by: 'id', entries: [] };
    const attempt = (by: Met['by'], entries: LibEntry[] | undefined): void => { if (hit.entries.length === 0 && entries !== undefined) hit = { by, entries }; };
    if (c.id !== undefined) attempt('id', byId.get(c.id.toLowerCase()));
    if (c.key !== undefined) attempt('key', byKey.get(c.key.replace(/^@/, '').toLowerCase()));
    if (c.isbn !== undefined && digits(c.isbn).length >= 10) attempt('isbn', byIsbn.get(digits(c.isbn)));
    if (c.title !== undefined) {
      const same = byTitle.get(plain(c.title)) ?? [];
      /* The same title by somebody else is another book: a named author has to fit. */
      const said = words(c.author ?? '');
      attempt('title', said.size === 0 ? same : same.filter((w) => { const names = surnames(w); return names.length === 0 || names.some((n) => n.split(' ').every((x) => said.has(x))); }));
    }
    if (hit.entries.length === 0) none.push(line);
    else if (hit.entries.length > 1 || taken.has(hit.entries[0]!.id)) several.push({ line, entries: hit.entries });
    else { taken.add(hit.entries[0]!.id); met.push({ line, entry: hit.entries[0]!, by: hit.by }); }
  }
  return { met, none, several, without: works.filter((w) => !taken.has(w.id)) };
}

/** A year in a cell of its own: one number and nothing else. */
export const yearFrom = (cell: string | undefined): number | null => { const m = /^\s*(?:zm\.|†)?\s*(\d{3,4})\s*(?:r\.)?\s*$/iu.exec(cell ?? ''); return m === null ? null : Number(m[1]); };

/** The years of death a table brings, for people who are the only one in their role at a source that is met. Two lines that contradict each other: none. */
export function diedFrom(met: readonly Met[]): Map<string, number> {
  const out = new Map<string, number>(), against = new Set<string>();
  const add = (list: readonly string[], cell: string | undefined): void => {
    const year = yearFrom(cell), id = list[0]?.toLowerCase();
    if (year === null || id === undefined || list.length !== 1) return;
    if (out.has(id) && out.get(id) !== year) against.add(id);
    out.set(id, year);
  };
  for (const { line, entry } of met) {
    const authors = ids(entry.data, 'authors');
    add(authors.length > 0 ? authors : ids(entry.data, 'composers'), line.cells.authorDied);
    add(ids(entry.data, 'translators'), line.cells.translatorDied);
  }
  for (const id of against) out.delete(id);
  return out;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIGHT: readonly RightsState[] = ['free', 'own', 'licence', 'permission', 'unclear', 'protected'];

/**
 * The proposal of a line, beside the one from the years. Where both speak and differ, the stricter one stands and somebody looks at it. A permission without
 * the name of who gave it, a licence without its name: to check.
 */
export function fromLine(line: Line, years: Proposal): Proposal {
  const c = line.cells, state = c.state === undefined ? null : stateFrom(c.state);
  if (state === null) return c.state === undefined ? years : { ...years, state: 'unclear', why: 'unread', sure: false, by: 'table' };
  const extra = {
    ...(c.licence === undefined ? {} : { licence: c.licence }), ...(c.from === undefined ? {} : { from: c.from }), ...(c.until !== undefined && DAY.test(c.until) ? { until: c.until } : {})
  };
  if ((state === 'permission' && c.from === undefined) || (state === 'licence' && c.licence === undefined) || (c.until !== undefined && !DAY.test(c.until)))
    return { ...years, ...extra, state: 'unclear', why: 'incomplete', sure: false, by: 'table' };
  const against = years.why === 'years' && years.state !== state && (state === 'free' || years.state === 'free');
  if (against) return { ...years, ...extra, state: TIGHT.indexOf(state) > TIGHT.indexOf(years.state) ? state : years.state, why: 'against', sure: false, by: 'table' };
  return { ...years, ...extra, state, why: c.why ?? 'table', sure: state !== 'unclear', by: 'table' };
}

/** Invented from beginning to end: nobody of these people lived, none of these books exists. */
export const SAMPLE_CSV = [
  'title;author;author died;translator;translator died;state;why',
  'Opowieści znad Mglistej;Jan Wymyślony;1899;;;free;author dead for more than 70 years',
  'Das erfundene Buch;Erna Beispiel;1912;Piotr Zmyślony;1988;protected;the translation is protected',
  'Notatki z nieistniejącej wyprawy;Anna Nikt;;;;to check;no year of death known'
].join('\n');
