/**
 * VERSIONS — HOW A WORDING IS DIVIDED: lines, verses, half verses, choirs, stanzas, scenes. One reader for every version; the drawing itself is
 * that of Liturgia (`liturgy/text.ts`), so a psalm looks here as it does in the breviary. Several divisions may lie over the same words and need
 * not fit into each other: each one stands for itself (a scene begins in the middle of a verse; the stanzas of a song cross its sentences).
 *
 * A division is made for one wording (`on`). For other words it is not drawn. When a person corrects words in the app, `carryDivision` takes it
 * along and says which units it is not sure of.
 *
 * Pure.
 */
import { layoutFaults, songLines, unitLines, type Line, type Mode } from '../liturgy/text';
import type { TextResource, Unit } from '../liturgy/schema';
import { wordForm, wordSpans } from '../words';
import { diffWords } from './diff';
import { looseForm } from './revision';
import type { Division, VUnit } from './types';

const ENDS = new Set(['mediant', 'flex', 'pause', 'line', 'verse', 'stanza', 'part']);
export type End = NonNullable<Unit['end']>;
export type { Mode };

/** The units of a stored division, in order; anything else in it is left out. */
export function readUnits(raw: unknown): VUnit[] {
  let end = 0;
  return (Array.isArray(raw) ? raw : []).flatMap((one): VUnit[] => {
    const u = one as VUnit | null;
    if (typeof u !== 'object' || u === null || !Number.isInteger(u.at) || !Number.isInteger(u.to) || u.at < end || u.to <= u.at) return [];
    end = u.to;
    return [u.end !== undefined && !ENDS.has(u.end) ? { ...u, end: 'line' } : u];
  });
}
/** Why these units do not fit these words; `null`: they do. */
export const divisionProblem = (text: string, units: readonly VUnit[]): string | null => layoutFaults(text, units)[0]?.code ?? null;

/** Half verses make a psalm, stanzas a song, anything else is running text; a text of Liturgia says itself what it is. */
export function modeOfUnits(units: readonly VUnit[]): Mode {
  if (units.some((u) => u.end === 'mediant' || u.end === 'flex')) return 'verse';
  if (units.some((u) => u.end === 'line' || u.end === 'stanza') && units.some((u) => u.end === 'line' || u.kind === 'response')) return 'stanza';
  return units.some((u) => u.end === 'line' || u.end === 'verse') ? 'verse' : 'prose';
}
export interface Drawn {
  readonly notes?: TextResource['notes']; readonly mode?: Mode;
  /** The numbers only count strophes (a breviary), so none is shown. */
  readonly counted?: boolean;
  /** An antiphon that comes back: "/" where the first time there was "*". */
  readonly repeat?: boolean;
  /** Who begins, or that nobody takes turns. Without it the division says so itself. */
  readonly choir?: 1 | 2 | 'none';
  /** A song as it is sung: the refrain, written once, after every stanza. */
  readonly sung?: boolean;
}
/** The lines as they are drawn; `null`: the division is for other words. */
export function divisionLines(text: string, rev: string, division: Division, opts: Drawn = {}): Line[] | null {
  if (division.on !== rev || divisionProblem(text, division.units) !== null) return null;
  /* choirs that are written down are said as written; else a psalm goes from one to the other */
  const named = division.units.some((u) => u.role === 'choir1' || u.role === 'choir2'), psalm = division.units.some((u) => u.end === 'mediant');
  const choir = opts.choir ?? (named || !psalm ? 'none' as const : undefined), how = { notes: opts.notes, ...(choir === undefined ? {} : { choir }), ...(opts.repeat === true ? { repeat: true } : {}) };
  const lines = opts.sung === true ? songLines({ text }, division.units, how) : unitLines(text, division.units, opts.mode ?? modeOfUnits(division.units), how);
  return opts.counted === true ? lines.map(({ verse: _, ...line }) => line) : lines;
}

/* -- Changing a division by marking words -------------------------------------------------------------------------------------------- */

/** The division of a text nobody has divided yet: its paragraphs, and its lines where it has some. */
export function plainUnits(text: string): VUnit[] {
  const out: VUnit[] = [];
  for (const m of text.matchAll(/[^\n]+/g)) {
    const line = m[0], at = m.index + (line.length - line.trimStart().length), to = m.index + line.trimEnd().length;
    if (to > at) out.push({ at, to, end: /^\s*\n\s*\n/.test(text.slice(to)) || text.slice(to).trim() === '' ? 'stanza' : 'line' });
  }
  return named(out);
}
/** Every unit has a name of its own; those that have one keep it. */
function named(units: readonly VUnit[]): VUnit[] {
  const taken = new Set(units.flatMap((u) => (u.id === undefined ? [] : [u.id]))), used = new Set<string>();
  let n = 0;
  return units.map((u) => {
    if (u.id !== undefined && !used.has(u.id)) { used.add(u.id); return u; }
    do n += 1; while (taken.has(`u${n}`));
    used.add(`u${n}`); taken.add(`u${n}`);
    return { ...u, id: `u${n}` };
  });
}
/** Where a unit ends that ends with this word: with the signs that hang on it. */
const endOfWord = (text: string, to: number): number => { let at = to; while (at < text.length && !/\s/.test(text[at]!)) at += 1; return at; };
const nextWord = (text: string, at: number): number => { let i = at; while (i < text.length && /\s/.test(text[i]!)) i += 1; return i; };

/** Cut behind word `n` (from 0); what follows keeps the old ending. Nothing changes where a unit ends already. */
function cut(text: string, units: readonly VUnit[], n: number): VUnit[] {
  const word = wordSpans(text)[n];
  if (word === undefined) return [...units];
  const at = endOfWord(text, word[1]), next = nextWord(text, at);
  return named(units.flatMap((u): VUnit[] => {
    if (at <= u.at || next >= u.to || at >= u.to) return [u];
    const { end: _, sec: __, ...head } = u, { id: ___, label: ____, verse: _____, sec: ______, ...tail } = u;
    return [{ ...head, to: at }, { ...tail, at: next, ...(u.verse === undefined ? {} : { verse: u.verse }) }];
  }));
}
/** What ends behind word `n` (from 0); `null`: nothing any more, the unit goes on. */
export function endAfter(text: string, units: readonly VUnit[], n: number, end: End | null): VUnit[] {
  const word = wordSpans(text)[n];
  if (word === undefined) return [...units];
  const done = cut(text, units, n), at = endOfWord(text, word[1]), i = done.findIndex((u) => u.to === at);
  if (i < 0) return [...units];
  if (end !== null) return done.map((u, k) => (k === i ? { ...u, end } : u));
  const next = done[i + 1];
  if (next === undefined) return done;
  const { end: _, ...joined } = { ...done[i]!, to: next.to };
  return [...done.slice(0, i), next.end === undefined ? joined : { ...joined, end: next.end }, ...done.slice(i + 2)];
}
/** Words `a` to `b` (from 0) become units of their own and get what is given; `undefined` takes a value away. */
export function markWords(text: string, units: readonly VUnit[], a: number, b: number, given: Partial<Pick<VUnit, 'role' | 'kind' | 'label' | 'verse' | 'style'>>): VUnit[] {
  const spans = wordSpans(text), from = spans[a], to = spans[b];
  if (from === undefined || to === undefined) return [...units];
  const done = cut(text, a === 0 ? units : cut(text, units, a - 1), b);
  const inside = done.filter((u) => u.at < to[1] && u.to > from[0]);
  return done.map((u) => {
    if (!inside.includes(u)) return u;
    /* a name or a number stands at the first unit only */
    const { label, verse, ...all } = given, first = u === inside[0];
    const next: Record<string, unknown> = { ...u, ...all, ...(first && 'label' in given ? { label } : {}), ...('verse' in given ? { verse } : {}) };
    for (const key of Object.keys(next)) if (next[key] === undefined || next[key] === '') delete next[key];
    return next as unknown as VUnit;
  });
}
/** The unit in which word `n` (from 0) stands. */
export const unitAt = (text: string, units: readonly VUnit[], n: number): VUnit | undefined => { const w = wordSpans(text)[n]; return w === undefined ? undefined : units.find((u) => u.at <= w[0] && w[0] < u.to); };

/* -- The words were corrected --------------------------------------------------------------------------------------------------------- */

/** The same division over the corrected words. `unsure`: units at whose edge a word was changed, put in or taken out; a person looks at them. */
export function carryDivision(before: string, after: string, units: readonly VUnit[], form: (word: string) => string = wordForm): { readonly units: VUnit[]; readonly unsure: string[]; readonly shared: number } {
  const a = wordSpans(before), b = wordSpans(after);
  const forms = (text: string, spans: readonly (readonly [number, number])[]) => spans.map(([x, y]) => form(text.slice(x, y)));
  const to = new Map<number, number>();
  for (const s of diffWords(forms(before, a), forms(after, b))) if (s.same) for (let i = 0; i < s.a[1] - s.a[0]; i += 1) to.set(s.a[0] + i, s.b[0] + i);
  const unsure = new Set<string>(), out: VUnit[] = [];
  let begin = 0;
  const all = named(units);
  all.forEach((u, k) => {
    const last = a.findIndex(([x], i) => x < u.to && (i === a.length - 1 || a[i + 1]![0] >= u.to));
    /* the new last word: the same one, or the one before the next unit begins, or behind the last one that is still there */
    let end = k === all.length - 1 ? b.length - 1 : to.get(last);
    if (end === undefined) {
      unsure.add(u.id!);
      const next = to.get(last + 1);
      if (next !== undefined) end = next - 1; else { let i = last; while (i >= 0 && !to.has(i)) i -= 1; end = i < 0 ? begin - 1 : to.get(i)!; }
    } else if (k < all.length - 1 && to.get(last + 1) !== end + 1) unsure.add(u.id!);
    if (end < begin || b[end] === undefined) { unsure.add(u.id!); return; }
    const { sec: _, ...kept } = u;
    out.push({ ...kept, at: begin === 0 ? nextWord(after, 0) : nextWord(after, endOfWord(after, b[begin - 1]![1])), to: k === all.length - 1 ? after.trimEnd().length : endOfWord(after, b[end]![1]) });
    begin = end + 1;
  });
  return { units: out, unsure: [...unsure].filter((id) => out.some((u) => u.id === id)), shared: a.length === 0 ? 0 : to.size / a.length };
}

/**
 * THE VERSES OF THE BIBLE as a division of their own, proposed by comparing with a version that has them. A breviary counts its strophes, and that
 * number must never be read as a verse. Two translations share only some words, so most edges are marked as unsure and a person confirms.
 * Only the numbers are taken: the name of a place ("Ps 22,1") belongs to the other book, which may count its psalms differently.
 * `null`: the two have too little in common to say anything.
 */
export function proposeVerses(text: string, other: { readonly text: string; readonly units: readonly VUnit[] }): { readonly units: VUnit[]; readonly unsure: string[] } | null {
  const verses = other.units.filter((u) => u.verse !== undefined);
  if (verses.length < 2) return null;
  const got = carryDivision(other.text, text, other.units, looseForm);
  if (got.units.length < 2 || got.shared < 0.25) return null;
  return { units: got.units.map((u) => ({ at: u.at, to: u.to, ...(u.id === undefined ? {} : { id: u.id }), ...(u.verse === undefined ? {} : { verse: u.verse }), end: 'verse' as const })), unsure: got.unsure };
}
