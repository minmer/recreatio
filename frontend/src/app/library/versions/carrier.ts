/**
 * VERSIONS — WHERE THE WORDS OF A VERSION STAND. A small text copies nothing: it says where its words are (`Carrier`) and which words it meant
 * (`rev`, `key`). `wordsIn` reads them there and answers one of four things:
 *
 *   same      these words, letter for letter; with `signs` only a sign or a line break became another one, no word
 *   changed   something else stands there now (`now`). It is never given as the words of the version
 *   missing   the text is here, the place in it is not
 *   closed    not to be read here: it lies in a place this reader does not see, or it is gone. The service says the same for both, on purpose
 *
 * A place in a book is found by its address first, then by the numbers of its words, and the hash decides. When words were put in or taken out
 * before it, the same words are looked for nearby: found by their hash they are the same words, only their numbers have moved.
 *
 * The shapes stand in `types.ts`. Pure: whoever calls it hands over the ground (`load.ts` fetches it). Check: `scripts/app-versions-check.mjs`.
 */
import { parsePlace, type SchemeId } from '../locations';
import { blocksAt } from '../quoteCheck';
import { placeOptions, plainOfText, statementHead, wordedText, type Edition, type SourceBlock } from '../sourceText';
import { readFlatSpans, wordSpans, type StoredWords } from '../words';
import { keyOf, revOf, tidy } from './revision';
import { missing, type Division, type Mark, type VUnit, type WordRange, type Words } from './types';

/* -- Running text in pieces, its words counted ------------------------------------------------------------------------------------ */

/** A stretch of running text: a paragraph, a verse, a line of a list. */
export interface Piece {
  readonly raw: string;
  readonly spans: readonly (readonly [number, number])[];
  /** The raw text holds marks of the source text (pages, notes, formulas). */
  readonly marked: boolean;
  readonly before: '\n\n' | '\n';
  /** The block it stands in, and what is known of its unit: its name there, its verse, its seconds. */
  readonly block?: number;
  readonly unit?: Omit<VUnit, 'at' | 'to' | 'id'>;
}
const clean = (p: Piece, raw: string): string => tidy(p.marked ? plainOfText(raw) : raw);

/** A passage ends with the sign that ends its sentence; a quotation mark only goes along with its partner. */
export function endOf(raw: string, from: number, to: number): number {
  let at = to;
  for (;;) {
    const c = raw[at];
    if (c === undefined) return at;
    if (/[.!?…]/.test(c)) { at += 1; continue; }
    if (/[”»"’)\]]/.test(c)) {
      const inside = raw.slice(from, at), open = (inside.match(/[„“«([]/g) ?? []).length, shut = (inside.match(/[”»’)\]]/g) ?? []).length;
      if (open > shut) { at += 1; continue; }
    }
    return at;
  }
}

/** Where each piece begins among all words; the last number is how many there are. */
function starts(pieces: readonly Piece[]): number[] {
  const out = [0];
  for (const p of pieces) out.push(out[out.length - 1]! + p.spans.length);
  return out;
}
/** The piece in which word `n` stands. */
function pieceOf(first: readonly number[], n: number): number {
  let lo = 0, hi = first.length - 2;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (first[mid]! < n) lo = mid; else hi = mid - 1; }
  return lo;
}
export const countWords = (pieces: readonly Piece[]): number => pieces.reduce((n, p) => n + p.spans.length, 0);

/** The words `a` to `b` as they are read, with a unit for every piece; `null`: there are not so many. Without a range everything. */
export function takeWords(pieces: readonly Piece[], range?: WordRange, first = starts(pieces)): { readonly text: string; readonly units: VUnit[] } | null {
  const total = first[pieces.length]!;
  if (range !== undefined && (range[0] < 1 || range[1] < range[0] || range[1] > total)) return null;
  let text = '';
  const units: VUnit[] = [];
  for (let i = range === undefined ? 0 : pieceOf(first, range[0]); i < pieces.length; i += 1) {
    const p = pieces[i]!, lo = first[i]! + 1, hi = first[i + 1]!;
    if (range !== undefined && lo > range[1]) break;
    if (range !== undefined && p.spans.length === 0) continue;
    /* a piece that is meant whole keeps its signs; at the edges from the first letter to the end of the last word or sentence */
    const whole = range === undefined || (range[0] <= lo && range[1] >= hi);
    const from = whole || range[0] < lo ? 0 : p.spans[range[0] - lo]![0];
    const to = whole || range[1] > hi ? p.raw.length : endOf(p.raw, from, p.spans[range[1] - lo]![1]);
    const words = clean(p, p.raw.slice(from, to));
    if (words === '') continue;
    if (text !== '') text += p.before;
    units.push({ at: text.length, to: text.length + words.length, id: `u${units.length + 1}`, end: p.unit?.verse !== undefined ? 'verse' : p.before === '\n' ? 'line' : 'stanza', ...p.unit });
    text += words;
  }
  return { text, units };
}

/** How many letters may be read while looking for words that moved; a book is not read again and again for one sentence. */
const LOOK_AT_MOST = 24_000_000;
/** The same words somewhere else among these pieces, nearest first. */
export function findWords(pieces: readonly Piece[], count: number, rev: string, near: number): WordRange | null {
  const first = starts(pieces), total = first[pieces.length]!;
  let read = 0;
  for (let d = 0; d < total && read < LOOK_AT_MOST; d += 1) {
    for (const a of d === 0 ? [near] : [near - d, near + d]) {
      if (a < 1 || a + count - 1 > total) continue;
      const got = takeWords(pieces, [a, a + count - 1], first);
      if (got === null) continue;
      read += got.text.length + 40;
      if (revOf(got.text) === rev) return [a, a + count - 1];
    }
  }
  return null;
}

/** The answer for a text in pieces: the words of `mark` at `range`, or moved, or something else. */
export function wordsOfPieces(pieces: readonly Piece[], mark: Mark, range: WordRange | undefined, division: string): Words {
  if (countWords(pieces) === 0) return missing('place');
  const said = (got: { text: string; units: VUnit[] }, words: WordRange | undefined, extra: { signs?: true; moved?: true }): Words => {
    const rev = revOf(got.text);
    return { state: 'same', text: got.text, rev, divisions: [{ id: division, on: rev, units: got.units }], ...(words === undefined ? {} : { words }), ...extra };
  };
  const here = takeWords(pieces, range);
  if (here !== null && revOf(here.text) === mark.rev) return said(here, range, {});
  if (range !== undefined) {
    const at = findWords(pieces, range[1] - range[0] + 1, mark.rev, range[0]);
    if (at !== null) return said(takeWords(pieces, at)!, at, { moved: true });
  }
  if (here !== null && mark.key !== undefined && keyOf(here.text) === mark.key) return said(here, range, { signs: true });
  return here === null ? missing('words') : { state: 'changed', now: here.text };
}

/* -- A source text ---------------------------------------------------------------------------------------------------------------- */

/** The running text of some blocks. Page marks, notes, pictures and code are no words of the text. */
export function piecesOfBlocks(blocks: readonly SourceBlock[], indices: readonly number[], scheme: SchemeId, edition: Edition = {}, stored: StoredWords | null = null): Piece[] {
  const out: Piece[] = [];
  for (const i of indices) {
    const b = blocks[i]!;
    const own = b.loc !== undefined && b.loc.trim() !== '' ? b.loc.trim() : undefined;
    const last = own === undefined || scheme !== 'bible' ? undefined : parsePlace(own, scheme, placeOptions(edition)).spans[0]?.from;
    const verse = last === undefined || last.length < 3 ? undefined : last[last.length - 1] ?? undefined;
    const add = (raw: string, before: Piece['before'], spans?: readonly (readonly [number, number])[] | null) => {
      if (raw.trim() === '') return;
      const first = out.length === 0 || out[out.length - 1]!.block !== i;
      out.push({ raw, spans: spans ?? wordSpans(raw), marked: raw.includes('{{') || raw.includes('$') || raw.includes('\\'), before: first ? '\n\n' : before, block: i,
        ...(own === undefined || !first ? {} : { unit: { label: own, ...(typeof verse === 'number' ? { verse } : {}) } }) });
    };
    const running = wordedText(b);
    if (running !== null) add(running, '\n\n', stored === null ? null : readFlatSpans(stored.b[i], running));
    else if (b.type === 'statement') add(statementHead(b), '\n\n');
    else if (b.type === 'list') for (const item of b.items ?? []) add(item, '\n');
    else if (b.type === 'table') for (const row of [...(b.columns === undefined ? [] : [b.columns]), ...(b.rows ?? [])]) add(row.join(' · '), '\n');
  }
  return out;
}

/** One part of a source text, opened. */
export interface PartGround { readonly blocks: readonly SourceBlock[]; readonly words: StoredWords | null; readonly scheme: SchemeId; readonly edition: Edition }
/** The pieces of the place in one or several parts (a place may run from one part into the next). Empty: no such place. */
export const piecesAt = (parts: readonly PartGround[], locator: string): Piece[] => parts.flatMap((p) =>
  piecesOfBlocks(p.blocks, locator.trim() === '' ? p.blocks.map((_, i) => i) : blocksAt(p.blocks, locator, p.scheme, p.edition), p.scheme, p.edition, p.words));

/* -- A text with units (Liturgia, a version with its divisions) --------------------------------------------------------------------- */

/**
 * How a carrier calls unit `i` of a division: by its own name, and where it has none (most psalms and readings) by its number, "layout#12".
 * Numbers may move when somebody divides anew; then the hash of the words says so, and other words are never taken for these.
 */
export const unitName = (d: Pick<Division, 'id' | 'units'>, i: number): string => d.units[i]?.id ?? `${d.id}#${i + 1}`;
/** Which units of a division some names mean. */
function namedUnits(d: Pick<Division, 'id' | 'units'>): (name: string) => number | undefined {
  const byId = new Map(d.units.flatMap((u, i) => (u.id === undefined ? [] : [[u.id, i] as const])));
  return (name) => { const own = byId.get(name); if (own !== undefined) return own; const m = /^(.*)#(\d+)$/.exec(name), n = m === null || m[1] !== d.id ? 0 : Number(m[2]); return n >= 1 && n <= d.units.length ? n - 1 : undefined; };
}

/** Some units of a text: neighbours stay together with what stands between them. `null`: one of them is not there. */
export function takeUnits(text: string, all: readonly VUnit[], ids: readonly string[], division = ''): { readonly text: string; readonly move: (units: readonly VUnit[]) => VUnit[] } | null {
  const at = ids.map(namedUnits({ id: division, units: all }));
  if (at.length === 0 || at.some((i) => i === undefined)) return null;
  const picked = [...new Set(at as number[])].sort((a, b) => all[a]!.at - all[b]!.at || a - b);
  const runs: { from: number; to: number; last: number; start: number }[] = [];
  for (const i of picked) {
    const u = all[i]!, run = runs[runs.length - 1];
    if (run !== undefined && i === run.last + 1) { run.to = Math.max(run.to, u.to); run.last = i; } else runs.push({ from: u.at, to: u.to, last: i, start: 0 });
  }
  let out = '';
  for (const r of runs) { if (out !== '') out += ' '; r.start = out.length; out += text.slice(r.from, r.to); }
  return { text: out, move: (units) => units.flatMap((u) => { const r = runs.find((x) => u.at >= x.from && u.to <= x.to); return r === undefined ? [] : [{ ...u, at: u.at - r.from + r.start, to: u.to - r.from + r.start }]; }) };
}

/** Some words of a text that has no pieces of its own; what its divisions say about them comes along. */
function wordsInText(text: string, fits: readonly Division[], mark: Mark, range: WordRange): Words {
  const said = wordsOfPieces([{ raw: text, spans: wordSpans(text), marked: false, before: '\n\n' }], mark, range, 'words');
  if (said.state !== 'same' || said.words === undefined) return said;
  const at = wordSpans(text)[said.words[0] - 1]![0], from = said.words[0] === 1 && text.startsWith(said.text) ? 0 : at, to = from + said.text.length;
  if (text.slice(from, to) !== said.text) return said;
  const divisions = fits.map((d) => ({ ...d, on: said.rev, units: d.units.flatMap((u) => (u.to <= from || u.at >= to ? [] : [{ ...u, at: Math.max(u.at, from) - from, to: Math.min(u.to, to) - from }])) }));
  return { ...said, divisions: divisions.filter((d) => d.units.length > 0) };
}

/** A whole text with its divisions: the words of a mark in it. A division made for other words is left out, never laid over these. */
export function wordsOfText(text: string, divisions: readonly Division[], mark: Mark, unitIds?: readonly string[], range?: WordRange): Words {
  const now = revOf(text), fits = divisions.filter((d) => d.on === now);
  if (unitIds === undefined && range !== undefined) return wordsInText(text, fits, mark, range);
  if (unitIds === undefined) {
    if (now === mark.rev) return { state: 'same', text, rev: now, divisions: fits };
    return mark.key !== undefined && keyOf(text) === mark.key ? { state: 'same', text, rev: now, divisions: fits, signs: true } : { state: 'changed', now: text };
  }
  const home = fits.find((d) => { const of = namedUnits(d); return unitIds.every((id) => of(id) !== undefined); });
  if (home === undefined) return fits.length === divisions.length ? missing('unit') : { state: 'changed', now: text };
  const got = takeUnits(text, home.units, unitIds, home.id)!, rev = revOf(got.text);
  const moved = fits.map((d) => ({ ...d, on: rev, units: got.move(d.units) })).filter((d) => d.units.length > 0);
  if (rev === mark.rev) return { state: 'same', text: got.text, rev, divisions: moved };
  return mark.key !== undefined && keyOf(got.text) === mark.key ? { state: 'same', text: got.text, rev, divisions: moved, signs: true } : { state: 'changed', now: got.text };
}

