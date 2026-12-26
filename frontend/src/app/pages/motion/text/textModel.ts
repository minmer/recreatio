/**
 * 2026-12-21 — THE TEXT LAB, AS DATA: a kit of `"kind": "text"` says what one may do with a text (categories to colour with,
 * kinds of links, rule layers that measure, structures to build), a scene names the texts it shows. Nothing here knows a
 * book: a verse of Luke, a paragraph of a constitution and a line of a poem are the same — blocks with a place (`loc`) and
 * numbered words (`library/words.ts`).
 *
 * <code>
 *   kit    { "ref": "@x/tekst", "kind": "text", "unit": "word" | "verse", "split": true, "overlap"?: false,
 *            "categories": [{ "id", "label", "color", "letter"?, "line"?, "options"? }],
 *            "linkKinds":  [{ "id", "label", "color"?, "noShared"?: "aluzja? uzasadnij", "mutual"?: true (joins equals: no arrow), "options"? }],
 *            "options":    { "mark"?: [tool names], "link"?: […], "word"?: […], "phrase"?: […], "verse"?: […] },
 *            "ruleLayers": [{ "id", "words": "<expression over a word: it.repeats >= 2>", "show", "label"? }
 *                           | { "id", "rule": "sameForm" | "sharedWordsAcrossLink" | "unlinkedWordsInTarget", "min"?, "of"?, "show": "underline" | "mixColor" | "strike", "label"?, "by"?: "form" | "word" }],
 *            "forms":      { "bell": ["bells", "bell's"], … }   — the dictionary: forms that count as one word (also in "world", for its texts)
 *            "structures": [{ "id", "type": "concentric" | "list", "label", "pairLink"?: "mirror" }],
 *            "readouts":   [{ "id", "of": "<structure>", "value": "wordsCovered / wordsInRange", "label"? }] }
 *   world  { "kits": ["@x/tekst"], "texts": [{ "id": "lk", "work", "loc": "Łk 4,16-30", "label"?, "verses": [{ "loc", "text" }] }],
 *            "layout": "columns" | "stack", "segments": [{ "id"?, "text" | "work", "loc", "words"?: [a, b], "cat"? }],
 *            "structures": [{ "id": "tower", "text": "lk", "range": "Łk 4,16-20" }], "offer": { "categories": [ … ], … } }
 * </code>
 *
 * A text without `verses` is taken from the Library by its work and place (`textSources.ts`).
 * A segment is an ADDRESS, never copied words: a text, a place and the words in it (counted from 1, both ends counted).
 *
 * 2026-12-22 (workbench, order §4.3, §6.5) — a segment's `cat` is a GROUP: a category of the kit (a prepared group) or a group the
 * learner made on the bench. Pieces of different groups may lie over each other when the kit says `"overlap": true` (or the
 * group's `marks` kind does, on a bench); without it, today's rule: a new piece cuts the others back. A RULE LAYER is an
 * expression over a word (`it`, see `textRun.ts` → word records); the three rules of before are presets that are written out
 * as such expressions (`presetWords`) — their names stay valid in every kit.
 */

import { isObject, record } from '../../../core/jsonKit';
import { readFlatSpans, wordForm, wordSpans } from '../../../library/words';
import { versesHere } from './textSources';

export const TEXT_RULES = ['sameForm', 'sharedWordsAcrossLink', 'unlinkedWordsInTarget'] as const;
export type TextRule = (typeof TEXT_RULES)[number];

/**
 * THE THREE RULES OF BEFORE, AS EXPRESSIONS OVER A WORD (order §4.3, K9). `{min}` and `{of}` are the layer's own values (`{of}`:
 * `it.kind == '<of>' && ` inside a link, nothing without `of`); `words` compares by the dictionary (`"by": "word"`, the default),
 * `written` as written (`"by": "form"`). A word record (`textRun.ts`) has `repeats` / `repeatsWritten` (how often its word stands
 * in its text) and `links`: per link its piece lies in `{ id, kind, n, side: 'source' | 'target', shared, sharedWritten }`
 * (shared: the word is on the link's other side too).
 */
export const TEXT_RULE_PRESETS: Readonly<Record<TextRule, { readonly words: string; readonly written: string }>> = {
  sameForm: { words: 'it.repeats >= {min}', written: 'it.repeatsWritten >= {min}' },
  sharedWordsAcrossLink: { words: 'any(it.links, {of}it.shared)', written: 'any(it.links, {of}it.sharedWritten)' },
  unlinkedWordsInTarget: {
    words: "any(it.links, {of}it.side == 'target' && !it.shared) && !any(it.links, {of}it.shared)",
    written: "any(it.links, {of}it.side == 'target' && !it.sharedWritten) && !any(it.links, {of}it.sharedWritten)"
  }
};

/** A preset written out for one layer. */
export function presetWords(rule: TextRule, min: number, of: string, by: 'form' | 'word'): string {
  const p = TEXT_RULE_PRESETS[rule];
  return (by === 'form' ? p.written : p.words).replace(/\{min\}/g, String(min)).replace(/\{of\}/g, of === '' ? '' : `it.kind == '${of}' && `);
}

/**
 * WHAT CAN BE DONE WITH A THING OF A TEXT, when the kit says nothing (old kits): the names of the tools offered on it, in this
 * order (order §4.2, §6.4). Bare names are tools of the bench's own kits (`bench-text`); a kit's `options` replace them.
 */
export const TEXT_OPTIONS_DEFAULT: Readonly<Record<TextThing, readonly string[]>> = {
  mark: ['give', 'noteOn', 'split', 'remove'],
  link: ['remove'],
  word: ['markIn', 'same', 'noteOn'],
  phrase: ['markIn', 'noteOn'],
  verse: ['markIn', 'noteOn']
};
/** The kinds of things a text has (what `kindsAt` says): pieces of it, a mark (a group's piece), a link. */
export const TEXT_THINGS = ['word', 'phrase', 'verse', 'mark', 'link'] as const;
export type TextThing = (typeof TEXT_THINGS)[number];
export const TEXT_SHOWS = ['underline', 'mixColor', 'strike'] as const;
export type TextShow = (typeof TEXT_SHOWS)[number];
export const TEXT_LINES = ['solid', 'double', 'dotted', 'dashed', 'wavy'] as const;
export type TextLine = (typeof TEXT_LINES)[number];
export const STRUCTURE_TYPES = ['concentric', 'list'] as const;
export type StructureType = (typeof STRUCTURE_TYPES)[number];

export const TEXT_LIMITS = { texts: 4, verses: 200, words: 4000, categories: 12, linkKinds: 8, layers: 8, structures: 4, segments: 400, links: 120, levels: 24, note: 280, headwords: 1500, forms: 60 } as const;

export interface TextCategory { readonly id: string; readonly label: string; readonly color: string; readonly letter: string; readonly line: TextLine; /** Tools offered on its marks (null: the kit's). */ readonly options: readonly string[] | null }
export interface TextLinkKind { readonly id: string; readonly label: string; readonly color: string; readonly noShared: string; readonly mutual: boolean; readonly options: readonly string[] | null }
export interface TextLayer {
  readonly id: string;
  /** The preset it was written with (null: its own expression). */
  readonly rule: TextRule | null;
  readonly min: number;
  readonly of: string;
  readonly show: TextShow;
  readonly label: string;
  /** Compares the words as written, or by the dictionary (`forms`). */
  readonly by: 'form' | 'word';
  /** THE RULE: an expression over a word (`it`); a word for which it is true is marked. */
  readonly words: string;
}
export interface TextStructureKind { readonly id: string; readonly type: StructureType; readonly label: string; readonly pairLink: string }
export interface TextReadout { readonly id: string; readonly of: string; readonly value: string; readonly label: string; readonly unit: string }

export interface TextKit {
  readonly unit: 'word' | 'verse';
  readonly split: boolean;
  /** May pieces of different categories lie over each other (default no: a new piece cuts the others back, as before)? */
  readonly overlap: boolean;
  /** The tools offered on a touched thing, by its kind (the kit's, else `TEXT_OPTIONS_DEFAULT`). */
  readonly options: Readonly<Record<TextThing, readonly string[]>>;
  readonly categories: readonly TextCategory[];
  readonly linkKinds: readonly TextLinkKind[];
  readonly layers: readonly TextLayer[];
  readonly structures: readonly TextStructureKind[];
  readonly readouts: readonly TextReadout[];
  /** The dictionary: a form (`wordForm`) → its headword. */
  readonly forms: ReadonlyMap<string, string>;
}

/** One block of a text with its place and its words (`start`: the number of its first word in the whole text, from 0). */
export interface TextVerse { readonly loc: string; readonly text: string; readonly spans: readonly (readonly [number, number])[]; readonly start: number }
export interface TextSource { readonly id: string; readonly work: string; readonly loc: string; readonly label: string; readonly verses: readonly TextVerse[]; readonly words: number }
export interface StructureBinding { readonly id: string; readonly text: string; readonly range: string }
export interface AuthorSegment { readonly id: string; readonly t: string; readonly a: number; readonly b: number; readonly cat: string | null }
export interface TextOffer { readonly categories: readonly string[] | null; readonly linkKinds: readonly string[] | null; readonly layers: readonly string[] | null; readonly structures: readonly string[] | null }

export interface TextWorld {
  readonly kit: TextKit;
  readonly texts: readonly TextSource[];
  readonly layout: 'columns' | 'stack';
  readonly segments: readonly AuthorSegment[];
  readonly bindings: readonly StructureBinding[];
  readonly offer: TextOffer;
  /** Texts named by work and place whose verses are not here (not loaded, or no Library: a check on the service). */
  readonly absent: readonly string[];
  /** What did not fit (a place that is not in the text, a word beyond the verse) — for the checks. */
  readonly problems: readonly string[];
}

const str = (v: unknown, max = 80): string => (typeof v === 'string' ? v.trim().slice(0, max) : typeof v === 'number' ? String(v) : '');
const ID = /^[\p{L}_][\p{L}\p{N}_-]{0,31}$/u;
const idOf = (v: unknown): string | null => { const s = str(v, 40); return ID.test(s) ? s : null; };
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * THE DICTIONARY OF A TEXT LAB — `{ "bell": ["bells", "bell's"] }`: every form listed counts as its headword, the headword itself too.
 * The first headword that names a form has it (`textCheck.ts` says when two do). Words in several languages may share one headword.
 */
export function readForms(raw: unknown, into: Map<string, string> = new Map()): Map<string, string> {
  if (!isObject(raw)) return into;
  for (const [head, forms] of Object.entries(raw).slice(0, TEXT_LIMITS.headwords)) {
    const h = wordForm(head.trim());
    if (h === '') continue;
    for (const f of [head, ...list(forms).slice(0, TEXT_LIMITS.forms)]) { const k = typeof f === 'string' ? wordForm(f.trim()) : ''; if (k !== '' && !into.has(k)) into.set(k, h); }
  }
  return into;
}

/** The kit of a text lab out of the kits put together (`mergeKits` gives `textKit`). */
export function readTextKit(raw: unknown): TextKit | null {
  if (!isObject(raw)) return null;
  const forms = readForms(raw.forms);
  const seen = new Set<string>();
  const once = (id: string | null): id is string => id !== null && !seen.has(id) && (seen.add(id), true);
  const categories = list(raw.categories).flatMap((x, i): TextCategory[] => {
    const c = record(x); const id = idOf(c.id);
    if (!once(id)) return [];
    const line = (TEXT_LINES as readonly unknown[]).includes(c.line) ? c.line as TextLine : TEXT_LINES[i % TEXT_LINES.length]!;
    return [{ id, label: str(c.label) || id, color: str(c.color, 24) || 'accent', letter: (str(c.letter, 2) || LETTERS[i % 26]!).toUpperCase(), line, options: names(c.options) }];
  }).slice(0, TEXT_LIMITS.categories);
  /* a kind that pairs the stones of a structure joins equals, like one that says so */
  const pairs = new Set(list(raw.structures).map((x) => str(record(x).pairLink, 40)));
  const linkKinds = list(raw.linkKinds).flatMap((x): TextLinkKind[] => { const c = record(x); const id = idOf(c.id); return once(id) ? [{ id, label: str(c.label) || id, color: str(c.color, 24), noShared: str(c.noShared, 80), mutual: c.mutual === true || (c.mutual !== false && pairs.has(id)), options: names(c.options) }] : []; }).slice(0, TEXT_LIMITS.linkKinds);
  const layers = list(raw.ruleLayers).flatMap((x): TextLayer[] => {
    const c = record(x); const id = idOf(c.id);
    const own = str(c.words, 400);
    if ((own === '' && !(TEXT_RULES as readonly unknown[]).includes(c.rule)) || !once(id)) return [];
    const rule = own === '' ? c.rule as TextRule : null;
    const min = typeof c.min === 'number' && Number.isFinite(c.min) ? Math.max(1, Math.round(c.min)) : 2;
    const show = (TEXT_SHOWS as readonly unknown[]).includes(c.show) ? c.show as TextShow : rule === 'sharedWordsAcrossLink' ? 'mixColor' : rule === 'unlinkedWordsInTarget' ? 'strike' : 'underline';
    const by = c.by === 'form' ? 'form' : 'word';
    const of = str(c.of, 40);
    return [{ id, rule, min, of, show, label: str(c.label) || id, by, words: rule === null ? own : presetWords(rule, min, ID.test(of) ? of : '', by) }];
  }).slice(0, TEXT_LIMITS.layers);
  const structures = list(raw.structures).flatMap((x): TextStructureKind[] => {
    const c = record(x); const id = idOf(c.id);
    return once(id) ? [{ id, type: (STRUCTURE_TYPES as readonly unknown[]).includes(c.type) ? c.type as StructureType : 'list', label: str(c.label) || id, pairLink: str(c.pairLink, 40) }] : [];
  }).slice(0, TEXT_LIMITS.structures);
  const readouts = list(raw.readouts).flatMap((x): TextReadout[] => { const c = record(x); const id = idOf(c.id); const value = str(c.value, 200); return id !== null && value !== '' ? [{ id, of: str(c.of, 40), value, label: str(c.label) || id, unit: str(c.unit, 12) }] : []; }).slice(0, 16);
  const said = record(raw.options);
  const options = Object.fromEntries(TEXT_THINGS.map((k) => [k, names(said[k]) ?? TEXT_OPTIONS_DEFAULT[k]])) as Record<TextThing, readonly string[]>;
  return { unit: raw.unit === 'verse' ? 'verse' : 'word', split: raw.split !== false, overlap: raw.overlap === true, options, categories, linkKinds, layers, structures, readouts, forms };
}

/** A list of tool names (`options`): null when the kit says nothing. */
function names(v: unknown): readonly string[] | null {
  if (!Array.isArray(v)) return null;
  return v.flatMap((x) => (typeof x === 'string' && x.trim() !== '' ? [x.trim().slice(0, 80)] : [])).slice(0, 16);
}

/** The text kits of a world's kits, put together (`kits.ts` calls it): the first that names an id wins. */
export function mergeTextKits(kits: readonly Record<string, unknown>[]): Record<string, unknown> | null {
  const text = kits.filter((k) => k.kind === 'text');
  if (text.length === 0) return null;
  const byId = (key: string) => {
    const out: unknown[] = [];
    for (const k of text) for (const x of list(k[key])) { const id = str(record(x).id); if (id !== '' && !out.some((y) => str(record(y).id) === id)) out.push(x); }
    return out;
  };
  return {
    unit: text.find((k) => k.unit !== undefined)?.unit, split: text.every((k) => k.split !== false), overlap: text.find((k) => k.overlap !== undefined)?.overlap,
    options: Object.assign({}, ...text.map((k) => record(k.options)).reverse()) as Record<string, unknown>,
    categories: byId('categories'), linkKinds: byId('linkKinds'), ruleLayers: byId('ruleLayers'), structures: byId('structures'), readouts: byId('readouts'), forms: Object.assign({}, ...text.map((k) => record(k.forms)).reverse()) as Record<string, unknown>
  };
}

/* -- places ---------------------------------------------------------------------------------------------------------------- */

/** A place as compared: no spaces, small letters, „:" like „,", every dash one „-". */
export const placeKey = (loc: string): string => loc.toLowerCase().replace(/\s+/g, '').replace(/:/g, ',').replace(/[‐-―−]/g, '-');

/**
 * A RANGE OF PLACES as written („Łk 4,16-20", „Łk 4,16–5,2", „Iz 58,6") → the first and the last place, each as written in
 * full. The end may be short: only the last number (`16-20`), or from the last space on (`4,16-5,2`).
 */
export function rangeEnds(range: string): [string, string] {
  const r = range.trim().replace(/[‐-―−]/g, '-');
  const cut = r.match(/^(.*\d)\s*-\s*(\S.*)$/);
  if (cut === null) return [r, r];
  const [, left, right] = cut as unknown as [string, string, string];
  if (/\p{L}/u.test(right)) return [left, right];
  if (/[,:.]/.test(right)) { const sp = left.lastIndexOf(' '); return [left, `${sp < 0 ? '' : left.slice(0, sp + 1)}${right}`]; }
  return [left, left.replace(/\d+$/, right)];
}

/** The verses (indices) of a text that a range takes — `null`: a place that is not in it. */
export function versesIn(text: TextSource, range: string): [number, number] | null {
  if (range.trim() === '' || placeKey(range) === placeKey(text.loc)) return text.verses.length === 0 ? null : [0, text.verses.length - 1];
  const [a, b] = rangeEnds(range);
  const keys = text.verses.map((v) => placeKey(v.loc));
  const from = keys.indexOf(placeKey(a));
  const to = keys.lastIndexOf(placeKey(b));
  if (from >= 0 && to >= from) return [from, to];
  /* a whole unit: „Łk 4" takes every verse that begins with it */
  const unit = placeKey(range);
  const inUnit = keys.flatMap((k, i) => (k.startsWith(`${unit},`) || k.startsWith(`${unit}.`) ? [i] : []));
  return inUnit.length === 0 ? null : [inUnit[0]!, inUnit[inUnit.length - 1]!];
}

/** The words (from 0, in the whole text) that a range takes — `null`: not in it. */
export function wordsIn(text: TextSource, range: string): [number, number] | null {
  const v = versesIn(text, range);
  if (v === null) return null;
  const first = text.verses[v[0]]!;
  const last = text.verses[v[1]]!;
  const b = last.start + last.spans.length - 1;
  return b < first.start ? null : [first.start, b];
}

/** Which verse a word (from 0, in the whole text) stands in. */
export function verseOf(text: TextSource, w: number): number {
  let lo = 0; let hi = text.verses.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (text.verses[mid]!.start <= w) lo = mid; else hi = mid - 1; }
  return lo;
}

/** A word as an address: its verse and its number in it (from 1). */
export function wordAddress(text: TextSource, w: number): { readonly loc: string; readonly n: number } {
  const v = text.verses[verseOf(text, w)]!;
  return { loc: v.loc, n: w - v.start + 1 };
}

/** The word itself (as it stands in the text). */
export function wordAt(text: TextSource, w: number): string {
  const v = text.verses[verseOf(text, w)]!;
  const span = v.spans[w - v.start];
  return span === undefined ? '' : v.text.slice(span[0], span[1]);
}

/**
 * A SEGMENT'S ADDRESS → its words in the text: `loc` one place or a range; `words` [a, b] counted from 1 — `a` in the first
 * place, `b` in the last; without `words` the whole places.
 */
export function addressWords(text: TextSource, loc: string, words: unknown): [number, number] | null {
  const v = versesIn(text, loc);
  if (v === null) return null;
  const first = text.verses[v[0]]!;
  const last = text.verses[v[1]]!;
  const pair = Array.isArray(words) && words.length === 2 && words.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 1) ? words as [number, number] : null;
  const a = pair === null ? first.start : first.start + pair[0] - 1;
  const b = pair === null ? last.start + last.spans.length - 1 : last.start + pair[1] - 1;
  if (pair !== null && (pair[0] > first.spans.length || pair[1] > last.spans.length)) return null;
  return b < a ? null : [a, b];
}

/** Words (from 0, in the whole text) as an address — the shape authors write and answers keep. */
export function segmentAddress(text: TextSource, a: number, b: number): { readonly work: string; readonly loc: string; readonly words: [number, number] } {
  const x = wordAddress(text, a);
  const y = wordAddress(text, b);
  const loc = x.loc === y.loc ? x.loc : `${x.loc}-${shortEnd(x.loc, y.loc)}`;
  return { work: text.work, loc, words: [x.n, y.n] };
}

/** The end of a range written short when it shares its beginning („Łk 4,16" – „Łk 4,20" → „20"). */
function shortEnd(a: string, b: string): string {
  const ma = a.match(/^(.*?)(\d+)$/);
  const mb = b.match(/^(.*?)(\d+)$/);
  if (ma !== null && mb !== null && ma[1] === mb[1]) return mb[2]!;
  const sa = a.lastIndexOf(' ');
  return sa >= 0 && b.startsWith(a.slice(0, sa + 1)) ? b.slice(sa + 1) : b;
}

/* -- the world --------------------------------------------------------------------------------------------------------------- */

function readSource(raw: unknown, problems: string[], absent: string[]): TextSource | null {
  const r = record(raw);
  const id = idOf(r.id);
  if (id === null) return null;
  let start = 0;
  const verses: TextVerse[] = [];
  const own = Array.isArray(r.verses);
  const fetched = own ? undefined : versesHere(str(r.work, 80), str(r.loc, 60));
  if (!own && fetched === undefined && str(r.work, 80) !== '') absent.push(id);
  for (const x of list(own ? r.verses : fetched ?? []).slice(0, TEXT_LIMITS.verses)) {
    const v = record(x);
    const text = str(v.text, 4000);
    const loc = str(v.loc, 60);
    if (loc === '' || text === '') continue;
    const spans = readFlatSpans(v.words, text) ?? wordSpans(text);
    if (start + spans.length > TEXT_LIMITS.words) { problems.push(`texts.${id}: words`); break; }
    verses.push({ loc, text, spans, start });
    start += spans.length;
  }
  if (verses.length === 0 && !absent.includes(id)) problems.push(`texts.${id}: verses`);
  return { id, work: str(r.work, 80), loc: str(r.loc, 60) || (verses.length === 0 ? '' : `${verses[0]!.loc}-${verses[verses.length - 1]!.loc}`), label: str(r.label) || str(r.loc, 60) || id, verses, words: start };
}

const ids = (v: unknown): string[] | null => (Array.isArray(v) ? v.map((x) => str(x, 40)).filter((x) => x !== '') : null);

/** A TEXT LAB in a world (`world.texts` with a text kit) — `null`: the world shows no texts. */
export function readTextWorld(world: Record<string, unknown>): TextWorld | null {
  if (!Array.isArray(world.texts)) return null;
  const fromKit = readTextKit(world.textKit) ?? readTextKit({});
  if (fromKit === null) return null;
  /* the scene's own dictionary goes before the kit's */
  const kit: TextKit = isObject(world.forms) ? { ...fromKit, forms: new Map([...fromKit.forms, ...readForms(world.forms)]) } : fromKit;
  const problems: string[] = [];
  const absent: string[] = [];
  const texts: TextSource[] = [];
  for (const raw of world.texts.slice(0, TEXT_LIMITS.texts)) { const t = readSource(raw, problems, absent); if (t !== null && !texts.some((x) => x.id === t.id)) texts.push(t); }
  if (texts.length === 0) return null;
  const textOf = (r: Record<string, unknown>): TextSource | undefined => {
    const id = str(r.text, 40);
    const work = str(r.work, 80);
    return texts.find((t) => t.id === id) ?? (work === '' ? undefined : texts.find((t) => t.work === work && versesIn(t, str(r.loc, 60)) !== null) ?? texts.find((t) => t.work === work));
  };
  const segments: AuthorSegment[] = [];
  for (const [i, raw] of list(world.segments).slice(0, TEXT_LIMITS.segments).entries()) {
    const r = record(raw);
    const text = textOf(r);
    const span = text === undefined ? null : addressWords(text, str(r.loc, 60), r.words);
    if (text !== undefined && absent.includes(text.id)) continue;
    if (text === undefined || span === null) { problems.push(`segments[${i}]`); continue; }
    const cat = str(r.cat, 40) || null;
    /* pieces of different categories may lie over each other where the kit allows it; a category never over itself */
    if (segments.some((s) => s.t === text.id && s.a <= span[1] && span[0] <= s.b && (!kit.overlap || s.cat === cat || s.cat === null || cat === null))) { problems.push(`segments[${i}]: overlap`); continue; }
    segments.push({ id: idOf(r.id) ?? `s${i + 1}`, t: text.id, a: span[0], b: span[1], cat });
  }
  /* a line of the scene's own dictionary that meets no word of its texts: a slip of the pen */
  if (isObject(world.forms) && absent.length === 0) {
    const said = new Set(texts.flatMap((t) => t.verses.flatMap((v) => v.spans.map(([a, b]) => wordForm(v.text.slice(a, b))))));
    for (const [head, forms] of Object.entries(world.forms).slice(0, TEXT_LIMITS.headwords)) if (![head, ...list(forms)].some((f) => typeof f === 'string' && said.has(wordForm(f.trim())))) problems.push(`forms.${head}`);
  }
  const bindings = list(world.structures).flatMap((raw): StructureBinding[] => { const r = record(raw); const id = idOf(r.id); return id === null ? [] : [{ id, text: str(r.text, 40), range: str(r.range, 60) }]; });
  const offer = record(world.offer);
  return {
    kit, texts, layout: world.layout === 'stack' ? 'stack' : 'columns', segments, bindings,
    offer: { categories: ids(offer.categories), linkKinds: ids(offer.linkKinds), layers: ids(offer.layers), structures: ids(offer.structures) },
    absent, problems
  };
}
