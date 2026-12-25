/**
 * WHAT I KNOW ABOUT PEOPLE — THE MODEL (Cogita package 3, joint 4 "the content"). Pure: what the notes base holds, read
 * into what the person window shows, and what a change writes. The store, the kinds and the window are elsewhere
 * (`personNotes.ts`, `notesSource.ts`, `NotesPlaces.tsx`).
 *
 * Two starting kinds, as data (`notesKinds.json`): a PERSON — the one line "who is this to me", the entries People & Groups
 * gives for this person (`refs`, addresses of `core/address.ts`) and the connections in own words (`links`); a NOTE — its day,
 * its text, whom it is about (the person entry) and what (`about`, addresses). The owner may add fields; they stay beside
 * these (`extra`).
 *
 * A CONNECTION is stored once, at the person who makes the claim (decision 3): "brat" → `person:<the organist>`, with the
 * way back ("brat", "siostra") beside it. The other side is computed: the organist's window finds the line at the
 * claimant. A word that has been given a way back is known from then on (`knownBack`) — read from the connections, so
 * forgetting them forgets the word too. Only a person gets a way back: nothing else of the app ever shows these notes.
 *
 * Nothing here is learning: no cards, no revision, no map. `app-notes-content-check.mjs`.
 */

import { addressOfPerson, personOfAddress, readAddress, writeAddress } from '../../core/address';
import { refKey, type PersonRef } from '../../people/refs';
import { fold } from '../../shell/search';
import starting from './notesKinds.json';

/* -- The starting kinds ----------------------------------------------------------------------------------------------- */

export const PERSON_REF = '@notes/person';
export const NOTE_REF = '@notes/note';

/** The keys the app reads. Fields the owner adds stand beside them. */
export const PERSON_KEYS = ['line', 'refs', 'links'] as const;
export const NOTE_KEYS = ['day', 'text', 'whom', 'about'] as const;

export interface StartField {
  readonly key: string;
  readonly type: string;
  /** A key of `cogitaNotes.json`. */
  readonly label: string;
  readonly to?: readonly string[];
}

export interface StartKind {
  readonly ref: string;
  /** Keys of `cogitaNotes.json`. */
  readonly name: string;
  readonly label: string;
  readonly fields: readonly StartField[];
}

/** The data file as it is shipped. */
export const STARTING_KINDS: readonly StartKind[] = (starting as { kinds: StartKind[] }).kinds;

/* -- Limits ------------------------------------------------------------------------------------------------------------ */

export const LINE_MAX = 300;
export const TEXT_MAX = 4000;
export const WORD_MAX = 60;
export const LABEL_MAX = 120;
export const LINKS_MAX = 200;
export const ABOUT_MAX = 40;

/* -- What is stored ---------------------------------------------------------------------------------------------------- */

export interface Connection {
  /** In my own words: this person is `word` of `to` ("brat"). */
  readonly word: string;
  /** An address (`core/address.ts`): a person, a group (`area:`), an appointment (`event:`), an entry (a text, a tower). */
  readonly to: string;
  /** The way back, only towards a person: what `to` is of this person ("siostra"). */
  readonly back?: string;
  readonly day?: string;
  /** What a thing (never a person) was called when it was chosen — shown when it is not open here. */
  readonly label?: string;
}

export interface PersonEntry {
  readonly id: string;
  /** Addresses of the entries People & Groups gave (`person:…`, `contact:…`, `household:…#…`). */
  readonly refs: readonly string[];
  readonly line: string;
  readonly links: readonly Connection[];
  /** Fields the owner added. */
  readonly extra: Readonly<Record<string, unknown>>;
  readonly created: string;
  readonly updated: string;
}

export interface NoteEntry {
  readonly id: string;
  readonly day: string;
  readonly text: string;
  /** The person entry it is about. */
  readonly whom: string | null;
  readonly about: readonly string[];
  readonly extra: Readonly<Record<string, unknown>>;
  readonly created: string;
  readonly updated: string;
}

/** Everything of the notes base, read once per revision. `kinds`: the ids of the two kinds — `null` before the first write. */
export interface NotesData {
  readonly kinds: { readonly person: string; readonly note: string } | null;
  readonly people: readonly PersonEntry[];
  readonly notes: readonly NoteEntry[];
}

export const EMPTY: NotesData = { kinds: null, people: [], notes: [] };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const isDay = (v: unknown): v is string => typeof v === 'string' && DAY.test(v) && Number.isFinite(Date.parse(`${v}T12:00:00Z`));

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim().slice(0, max) : '');
const oneLine = (v: unknown, max: number): string => text(v, max).replace(/\s+/g, ' ');

/** An address written the one way (`null`: none). */
export function cleanAddress(v: unknown): string | null {
  const a = readAddress(v);
  return a === null ? null : writeAddress(a);
}

/** A person ref as stored, and back. */
export const addressOf = (ref: PersonRef): string => addressOfPerson(ref);
export function refOf(address: string): PersonRef | null {
  const p = personOfAddress(address);
  if (p === null) return null;
  return p.kind === 'household' ? { kind: 'household', id: p.id, place: p.place! } : { kind: p.kind, id: p.id };
}

/** The connections as stored — what does not fit falls away (a word, a target that is an address). */
export function readLinks(raw: unknown): Connection[] {
  const out: Connection[] = [];
  for (const one of Array.isArray(raw) ? raw : []) {
    if (one === null || typeof one !== 'object' || out.length >= LINKS_MAX) continue;
    const o = one as Record<string, unknown>;
    const word = oneLine(o.word, WORD_MAX);
    const to = cleanAddress(o.to);
    if (word === '' || to === null) continue;
    const back = oneLine(o.back, WORD_MAX);
    const label = oneLine(o.label, LABEL_MAX);
    out.push({
      word, to,
      ...(back !== '' && refOf(to) !== null ? { back } : {}),
      ...(isDay(o.day) ? { day: o.day } : {}),
      ...(label !== '' && refOf(to) === null ? { label } : {})
    });
  }
  return out;
}

const addresses = (raw: unknown, max: number): string[] =>
  [...new Set((Array.isArray(raw) ? raw : []).map(cleanAddress).filter((a): a is string => a !== null))].slice(0, max);

const extraOf = (data: Readonly<Record<string, unknown>>, core: readonly string[]): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) if (!core.includes(key) && !key.startsWith('_')) out[key] = value;
  return out;
};

/** A person entity's data as the model reads it. */
export function readPerson(id: string, data: Readonly<Record<string, unknown>>, created: string, updated: string): PersonEntry {
  return {
    id, created, updated,
    refs: [...new Set(addresses(data.refs, 40).map((a) => (refOf(a) === null ? null : a)).filter((a): a is string => a !== null))],
    line: oneLine(data.line, LINE_MAX),
    links: readLinks(data.links),
    extra: extraOf(data, PERSON_KEYS)
  };
}

export function readNote(id: string, data: Readonly<Record<string, unknown>>, created: string, updated: string): NoteEntry {
  return {
    id, created, updated,
    day: isDay(data.day) ? data.day : created.slice(0, 10),
    text: text(data.text, TEXT_MAX),
    whom: typeof data.whom === 'string' && data.whom !== '' ? data.whom : null,
    about: addresses(data.about, ABOUT_MAX),
    extra: extraOf(data, NOTE_KEYS)
  };
}

/** What a person entry writes (empty values fall away in the store). */
export function personData(e: Pick<PersonEntry, 'refs' | 'line' | 'links' | 'extra'>): Record<string, unknown> {
  return { ...e.extra, line: e.line, refs: [...e.refs], links: e.links.map((l) => ({ ...l })) };
}

export function noteData(n: Pick<NoteEntry, 'day' | 'text' | 'whom' | 'about' | 'extra'>): Record<string, unknown> {
  return { ...n.extra, day: n.day, text: n.text, ...(n.whom === null ? {} : { whom: n.whom }), about: [...n.about] };
}

/* -- One person, from every entry People & Groups joins ------------------------------------------------------------------ */

const keysOf = (refs: readonly PersonRef[]): Map<string, number> => new Map(refs.map((r, i) => [refKey(r), i] as const));

/** The stored address as the same key as `refKey` (so `household:…#…` and `person:…` meet). */
const keyOfAddress = (address: string): string | null => { const r = refOf(address); return r === null ? null : refKey(r); };

/** The person entries of these refs — the one of the first ref first, then by age. */
export function entriesOf(data: NotesData, refs: readonly PersonRef[]): PersonEntry[] {
  const keys = keysOf(refs);
  const rank = (e: PersonEntry): number => Math.min(...e.refs.map((a) => keys.get(keyOfAddress(a) ?? '') ?? Infinity));
  return data.people.filter((e) => rank(e) !== Infinity).sort((a, b) => rank(a) - rank(b) || a.created.localeCompare(b.created) || a.id.localeCompare(b.id));
}

/** A connection as one window shows it: always read "this person is `word` of `other`". */
export interface Shown {
  readonly dir: 'out' | 'in';
  /** The entry that holds it, and its place there. */
  readonly entry: string;
  readonly index: number;
  readonly word: string;
  /** The address of the other side (for `in`: the claimant's first entry). */
  readonly other: string;
  readonly day: string | null;
  readonly label: string | null;
  /** `in` without a way back: the claimant's own word is shown, marked as such. */
  readonly theirs: boolean;
}

export interface NoteShown extends NoteEntry {
  /** The person entry it belongs to. */
  readonly of: string;
}

/** What the window shows of one person — `null`: nothing is known about them. */
export interface PersonNote {
  /** Their entries in my notes, the first one first; more than one: joined later, they can be merged. */
  readonly ids: readonly string[];
  readonly refs: readonly PersonRef[];
  /** The line of the first entry. */
  readonly line: string;
  /** Every entry's own line (the first one included), when it has one. */
  readonly lines: readonly { readonly id: string; readonly line: string }[];
  /** Newest first. */
  readonly notes: readonly NoteShown[];
  /** Mine first, then the computed ones (the way back from the claimants). */
  readonly links: readonly Shown[];
  /** The owner's own fields (of the first entry, filled from the others). */
  readonly extra: Readonly<Record<string, unknown>>;
}

const newestFirst = (a: NoteEntry, b: NoteEntry): number => b.day.localeCompare(a.day) || b.created.localeCompare(a.created) || b.id.localeCompare(a.id);

export function personNoteOf(data: NotesData, refs: readonly PersonRef[]): PersonNote | null {
  const mine = entriesOf(data, refs);
  const ids = new Set(mine.map((e) => e.id));
  const keys = keysOf(refs);
  const links: Shown[] = [];
  for (const e of mine) {
    e.links.forEach((l, index) => {
      links.push({ dir: 'out', entry: e.id, index, word: l.word, other: l.to, day: l.day ?? null, label: l.label ?? null, theirs: false });
    });
  }
  for (const e of data.people) {
    if (ids.has(e.id) || e.refs.length === 0) continue;
    e.links.forEach((l, index) => {
      const at = keyOfAddress(l.to);
      if (at === null || !keys.has(at)) return;
      links.push({ dir: 'in', entry: e.id, index, word: l.back ?? l.word, other: e.refs[0]!, day: l.day ?? null, label: null, theirs: l.back === undefined });
    });
  }
  const notes: NoteShown[] = data.notes.filter((n) => n.whom !== null && ids.has(n.whom)).map((n) => ({ ...n, of: n.whom! })).sort(newestFirst);
  if (mine.length === 0 && links.length === 0) return null;
  const extra: Record<string, unknown> = {};
  for (const e of [...mine].reverse()) Object.assign(extra, e.extra);
  return {
    ids: mine.map((e) => e.id),
    refs: [...refs],
    line: mine[0]?.line ?? '',
    lines: mine.filter((e) => e.line !== '').map((e) => ({ id: e.id, line: e.line })),
    notes,
    links,
    extra
  };
}

/* -- Words that are known ------------------------------------------------------------------------------------------------ */

/**
 * The way back for a word, once it was given: the newest connection with this word and a way back says it; a word used
 * as a way back answers with the word it came with ("siostra" → "brat"). `null`: not known yet — the window asks.
 */
export function knownBack(data: NotesData, word: string): string | null {
  const want = fold(word.trim());
  if (want === '') return null;
  let best: { at: string; back: string } | null = null;
  for (const e of data.people) {
    for (const l of e.links) {
      if (l.back === undefined) continue;
      const found = fold(l.word) === want ? l.back : fold(l.back) === want ? l.word : null;
      if (found !== null && (best === null || e.updated > best.at)) best = { at: e.updated, back: found };
    }
  }
  return best?.back ?? null;
}

/** Every word in use, for the word field's suggestions (most used first). */
export function knownWords(data: NotesData): string[] {
  const count = new Map<string, { word: string; n: number }>();
  for (const e of data.people) for (const l of e.links) for (const w of [l.word, l.back]) {
    if (w === undefined) continue;
    const k = fold(w);
    const had = count.get(k);
    if (had === undefined) count.set(k, { word: w, n: 1 }); else had.n += 1;
  }
  return [...count.values()].sort((a, b) => b.n - a.n || a.word.localeCompare(b.word)).map((x) => x.word).slice(0, 40);
}

/* -- Search (used only inside „Osoby") -------------------------------------------------------------------------------- */

const strings = (v: unknown): string[] => {
  if (typeof v === 'string') return [v];
  if (typeof v === 'number') return [String(v)];
  if (Array.isArray(v)) return v.flatMap(strings);
  if (v !== null && typeof v === 'object') return Object.values(v).flatMap(strings);
  return [];
};

/** The words of one person entry: the line, the notes about them, the connections, the owner's fields. */
export function wordsOf(data: NotesData, entry: PersonEntry): string {
  const notes = data.notes.filter((n) => n.whom === entry.id);
  return [
    entry.line,
    ...entry.links.flatMap((l) => [l.word, l.label ?? '']),
    ...strings(entry.extra),
    ...notes.flatMap((n) => [n.text, ...strings(n.extra)])
  ].filter((s) => s !== '').join(' ');
}

/** What the claimants say about a person who may have no entry of their own: the ways back, by the target's key. */
function backWords(data: NotesData): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const e of data.people) for (const l of e.links) {
    const key = keyOfAddress(l.to);
    if (key === null) continue;
    const list = out.get(key) ?? [];
    list.push(l.back ?? l.word);
    out.set(key, list);
  }
  return out;
}

export interface Found {
  readonly refs: PersonRef[];
  readonly line: string;
}

/** Everyone whose words hold every word of `query` (accents and case aside). */
export function searchIn(data: NotesData, query: string, max = 50): Found[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const back = backWords(data);
  const out: Found[] = [];
  const seen = new Set<string>();
  for (const e of data.people) {
    const refs = e.refs.map(refOf).filter((r): r is PersonRef => r !== null);
    if (refs.length === 0) continue;
    const hay = fold([wordsOf(data, e), ...refs.flatMap((r) => back.get(refKey(r)) ?? [])].join(' '));
    if (!words.every((w) => hay.includes(w))) continue;
    for (const r of refs) seen.add(refKey(r));
    out.push({ refs, line: e.line });
  }
  for (const [key, said] of back) {
    if (seen.has(key)) continue;
    const ref = refOf(key);
    if (ref === null || !words.every((w) => fold(said.join(' ')).includes(w))) continue;
    seen.add(key);
    out.push({ refs: [ref], line: '' });
  }
  return out.slice(0, max);
}

/** For „Osoby": the one line per entry, and the words its search also finds (`people/peopleList.ts` `registerPersonLines`). */
export function personLinesOf(data: NotesData): { lines: Map<string, string>; words: Map<string, string> } {
  const lines = new Map<string, string>();
  const words = new Map<string, string>();
  const back = backWords(data);
  for (const e of data.people) {
    const said = wordsOf(data, e);
    for (const a of e.refs) {
      const key = keyOfAddress(a);
      if (key === null) continue;
      if (e.line !== '' && !lines.has(key)) lines.set(key, e.line);
      words.set(key, [words.get(key) ?? '', said].filter(Boolean).join(' '));
    }
  }
  for (const [key, said] of back) words.set(key, [words.get(key) ?? '', ...said].filter(Boolean).join(' '));
  return { lines, words };
}

/* -- Changes ------------------------------------------------------------------------------------------------------------- */

/** Two entries of one person become one: the first keeps its id, gets everything; the others are forgotten. */
export interface MergePlan {
  readonly keep: string;
  readonly data: Record<string, unknown>;
  readonly drop: readonly string[];
  /** Notes that belonged to a dropped entry, now the kept one's. */
  readonly notes: readonly NoteEntry[];
}

export function mergePlan(data: NotesData, refs: readonly PersonRef[]): MergePlan | null {
  const mine = entriesOf(data, refs);
  if (mine.length < 2) return null;
  const [keep, ...rest] = mine as [PersonEntry, ...PersonEntry[]];
  const lines = [...new Set(mine.map((e) => e.line).filter((l) => l !== ''))];
  const links: Connection[] = [];
  const seen = new Set<string>();
  for (const l of mine.flatMap((e) => e.links)) {
    const k = `${fold(l.word)}|${l.to}`;
    if (seen.has(k)) continue;
    seen.add(k);
    links.push(l);
  }
  const extra: Record<string, unknown> = {};
  for (const e of [...mine].reverse()) Object.assign(extra, e.extra);
  const drop = new Set(rest.map((e) => e.id));
  return {
    keep: keep.id,
    data: personData({ refs: [...new Set(mine.flatMap((e) => e.refs))], line: lines.join(' · ').slice(0, LINE_MAX), links: links.slice(0, LINKS_MAX), extra }),
    drop: [...drop],
    notes: data.notes.filter((n) => n.whom !== null && drop.has(n.whom)).map((n) => ({ ...n, whom: keep.id }))
  };
}

/** Forgetting a person: their entries and every note about them go; connections others hold towards them are taken out. */
export interface ForgetPlan {
  readonly entries: readonly string[];
  readonly rewrite: readonly { readonly entry: PersonEntry; readonly links: readonly Connection[] }[];
}

export function forgetPlan(data: NotesData, refs: readonly PersonRef[]): ForgetPlan {
  const mine = entriesOf(data, refs);
  const ids = new Set(mine.map((e) => e.id));
  const keys = keysOf(refs);
  const notes = data.notes.filter((n) => n.whom !== null && ids.has(n.whom)).map((n) => n.id);
  const rewrite: { entry: PersonEntry; links: Connection[] }[] = [];
  for (const e of data.people) {
    if (ids.has(e.id)) continue;
    const kept = e.links.filter((l) => { const k = keyOfAddress(l.to); return k === null || !keys.has(k); });
    if (kept.length !== e.links.length) rewrite.push({ entry: e, links: kept });
  }
  return { entries: [...ids, ...notes], rewrite };
}

/* -- Last contact ------------------------------------------------------------------------------------------------------ */

/** When a note happened: its day, at the time it was written when it was written that day (else noon). */
export function noteTime(n: Pick<NoteEntry, 'day' | 'created'>): Date {
  const made = new Date(n.created);
  if (Number.isFinite(made.getTime())) {
    const local = `${made.getFullYear()}-${String(made.getMonth() + 1).padStart(2, '0')}-${String(made.getDate()).padStart(2, '0')}`;
    if (local === n.day) return made;
  }
  return new Date(`${n.day}T12:00:00`);
}

/** The first line of a note, short enough for one line of "last contact". */
export const firstLine = (s: string, max = 120): string => {
  const one = s.split('\n').map((x) => x.trim()).find((x) => x !== '') ?? '';
  return one.length > max ? `${one.slice(0, max - 1)}…` : one;
};

/** Today in the browser's time, as a day. */
export function today(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
