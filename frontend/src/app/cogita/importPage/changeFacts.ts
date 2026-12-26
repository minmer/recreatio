/**
 * 2026-12-26 — WHAT A CHANGE TAKES AWAY OR TURNS (documentation/COGITA-ORDER.md, C3). Pure: two values go in, words come out. `changesOf`
 * (`importReview.ts`) writes these facts into every change, and `weightOf` (`importSteps.ts`) decides from them alone whether somebody
 * has to look at it:
 *
 *   lostFrom        the members of a list that the new list no longer has, by name. A corrected member is no loss: what is left over is
 *                   paired with the most similar new one, and only what finds no partner is lost. For lists of references every missing
 *                   one is lost (another name is another thing).
 *   answerDiffers   whether an answer that was right would be wrong now — read from what counts as right, never from the spelling
 *   needsTurn       whether what comes before changes (a reference field with `prerequisite`, a question's or a story's "needs")
 *   wholeTurns      a view or the settings: something that was said is said differently (what only adds is no such change)
 *   lostSteps       the steps a flow loses
 *   differing       two values with parts, in words: only the parts in which they differ (a path: its steps by name)
 */

import { blockPlain, blocksIn } from '../../library/blocks';
import { choicesOf, GAP, pairsOf, rawList } from '../questionTypes';
import type { DocKind } from '../kinds';
import type { FieldDef } from '../schema';

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const canon = (v: unknown): string => {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (isObject(v)) return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`;
  return JSON.stringify(v) ?? 'null';
};

/* -- Lists ----------------------------------------------------------------------------------------- */

const squeezed = (text: string): string => text.normalize('NFC').toLowerCase().replace(/[\s.,;:!?"'„”“’()]+/g, ' ').trim();
const wordsOf = (text: string): Set<string> => new Set(squeezed(text).split(' ').filter(Boolean));

/** How much two members say the same (0 to 1): the words they share. Enough to pair a corrected sentence with its old one. */
function alike(a: string, b: string): number {
  const x = wordsOf(a), y = wordsOf(b);
  if (x.size === 0 || y.size === 0) return 0;
  let both = 0;
  for (const w of x) if (y.has(w)) both += 1;
  return both / Math.max(x.size, y.size);
}

/** What names an object of a list for good — by it an object is the same one, whatever else in it changes. */
const keyOf = (v: unknown): string | null => {
  if (!isObject(v)) return null;
  for (const k of ['id', 'key', 'ref', '_ref', 'entity', 'entry']) if (typeof v[k] === 'string' && v[k] !== '') return `${k}:${v[k] as string}`;
  return null;
};
const refOf = (v: unknown): string => (typeof v === 'string' ? v : isObject(v) && typeof v.value === 'string' ? v.value : canon(v));

export interface ListWords {
  /** The name of what a reference points at. */
  readonly nameOf: (id: string) => string | undefined;
}
/** Sentences for things with parts (`differing`), in the language of the app. */
export interface PartWords extends ListWords {
  readonly steps: (count: number) => string;
  readonly newSteps: (names: string) => string;
  readonly otherSteps: (names: string) => string;
  readonly otherOrder: () => string;
  readonly parts: (count: number) => string;
  readonly more: (count: number) => string;
}

const clip = (text: string, n = 90): string => { const one = text.replace(/\s+/g, ' ').trim(); return one.length > n ? `${one.slice(0, n - 1).trimEnd()}…` : one; };

/** A member of a list in a few words. */
function memberWords(v: unknown, words: ListWords): string {
  if (typeof v === 'string') return clip(words.nameOf(v) ?? v);
  if (Array.isArray(v)) return clip(v.map((x) => memberWords(x, words)).join(' – '));
  if (isObject(v)) {
    for (const k of ['name', 'title', 'label', 'text', 'prompt', 'value']) if (typeof v[k] === 'string' && (v[k] as string).trim() !== '') return clip(words.nameOf(v[k] as string) ?? (v[k] as string));
    for (const k of ['entity', 'entry', 'ref', 'id', 'key']) if (typeof v[k] === 'string') return clip(words.nameOf(v[k] as string) ?? (v[k] as string));
  }
  return clip(canon(v));
}

/** The members of `was` that `now` no longer has, by name (empty: nothing is lost). */
export function lostFrom(was: unknown, now: unknown, field: FieldDef | undefined, words: ListWords): string[] {
  if (!Array.isArray(was) || was.length === 0) return [];
  /* A single value where a list stood is a list of one. */
  const next: readonly unknown[] = Array.isArray(now) ? now : now === undefined || now === null ? [] : [now];
  if (field?.type === 'blocks') {
    const plain = (v: unknown): string[] => blocksIn(v).map((b) => blockPlain(b, (ref, at) => [words.nameOf(ref) ?? ref, at].filter(Boolean).join(', '))).filter((x) => x.trim() !== '');
    return unpaired(plain(was), plain(now), (x) => x).map((x) => clip(x));
  }
  if (field?.type === 'ref') {
    const have = new Set(next.map(refOf));
    return was.filter((m) => !have.has(refOf(m))).map((m) => clip(words.nameOf(refOf(m)) ?? refOf(m)));
  }
  /* Objects with a name of their own: the same one stays the same, however much of it changes. */
  if (was.every((m) => keyOf(m) !== null)) {
    const have = new Set(next.map((m) => keyOf(m) ?? ''));
    return was.filter((m) => !have.has(keyOf(m)!)).map((m) => memberWords(m, words));
  }
  /* Ids of entries (a collection, the order of a path): another id is another thing. */
  if (was.every((m) => typeof m === 'string' && words.nameOf(m) !== undefined)) {
    const have = new Set(next.map(refOf));
    return was.filter((m) => !have.has(m as string)).map((m) => clip(words.nameOf(m as string)!));
  }
  return unpaired(was, next, (m) => (typeof m === 'string' ? m : canon(m))).map((m) => memberWords(m, words));
}

/** What is left of `was` once the equal ones are matched and the rest is paired with the most similar new ones. */
function unpaired<T>(was: readonly T[], now: readonly T[], textOf: (one: T) => string): T[] {
  const free = new Map<string, number>();
  for (const m of now) { const k = textOf(m); free.set(k, (free.get(k) ?? 0) + 1); }
  const left = was.filter((m) => { const k = textOf(m), n = free.get(k) ?? 0; if (n > 0) free.set(k, n - 1); return n === 0; });
  if (left.length === 0) return [];
  const fresh = [...free].flatMap(([k, n]) => Array.from({ length: n }, () => k));
  if (fresh.length === 0) return left;
  if (fresh.length >= left.length) return [];
  /* More went than came: the most similar pairs first; what finds none is lost. */
  const pairs = left.flatMap((m, i) => fresh.map((f, j) => ({ i, j, s: alike(textOf(m), f) }))).sort((a, b) => b.s - a.s || a.i - b.i);
  const gone = new Set(left.map((_, i) => i));
  const used = new Set<number>();
  for (const p of pairs) if (gone.has(p.i) && !used.has(p.j)) { gone.delete(p.i); used.add(p.j); }
  return left.filter((_, i) => gone.has(i));
}

/* -- The right answer of a question ------------------------------------------------------------------ */

/** Per form of a question: the fields in which its right answer stands. */
const ANSWER_FIELDS: Readonly<Record<string, readonly string[]>> = {
  text: ['answers'], number: ['answers', 'unit', 'quantity', 'tolerance', 'relative', 'sigFigs', 'let'], date: ['answers', 'precision', 'tolerance'],
  gap: ['prompt', 'answers'], one: ['options', 'correct'], many: ['options', 'correct'], truefalse: ['value'], match: ['left', 'right'],
  order: ['items'], build: ['items', 'alternatives'], lines: ['lines'], label: ['roles', 'labels'], span: ['spans'], flash: ['back', 'answers'],
  point: ['place', 'radius'], code: ['tests', 'reference', 'createInput'], interactive: ['goal', 'solution', 'goals', 'check']
};
const answerFields = (form: unknown): readonly string[] => (typeof form === 'string' ? ANSWER_FIELDS[form] : undefined) ?? ['answers'];

/** As written, but without what nobody would call another answer: spaces, capitals, a full stop. */
const loose = (v: unknown): string => (typeof v === 'string' ? squeezed(v) || v.trim() : Array.isArray(v) ? `[${v.map(loose).join('|')}]` : canon(v ?? null));

/** The members where every one counts for itself: accepted answers, pairs. What is only added there takes no right answer away. */
function freeAnswers(data: Readonly<Record<string, unknown>>): string[] | null {
  if (data.form === 'match') return pairsOf(data).map((p) => `${loose(p.left)}=${loose(p.right)}`);
  if (data.form === 'text' || data.form === 'date') return rawList(data.answers).map(loose).filter((x) => x !== '');
  return null;
}

/** Everything that must be the same for the same answer to be right. */
function strictAnswer(data: Readonly<Record<string, unknown>>): string {
  if (data.form === 'one' || data.form === 'many') {
    const { options, correct } = choicesOf(data);
    return [...new Set(correct.map((i) => loose(options[i])))].sort().join('|');
  }
  /* The hidden words of a text stand in the text itself. */
  if (data.form === 'gap') return [...String(data.prompt ?? '').matchAll(GAP)].map((m) => loose(m[1])).concat(rawList(data.answers).map(loose)).join('|');
  const free = freeAnswers(data) !== null;
  return answerFields(data.form).filter((k) => !free || !['answers', 'left', 'right'].includes(k)).map((k) => `${k}=${loose(data[k])}`).join('&');
}

/** Whether an answer that was right would be wrong now (one more accepted answer is no such change). */
export function answerDiffers(was: Readonly<Record<string, unknown>>, now: Readonly<Record<string, unknown>>): boolean {
  if (was.form !== now.form || strictAnswer(was) !== strictAnswer(now)) return true;
  const had = freeAnswers(was);
  if (had === null) return false;
  const have = new Set(freeAnswers(now));
  return had.some((x) => !have.has(x));
}

/** Whether THIS field takes part in it (`differs`: `answerDiffers` of the whole question). */
export function answerTurns(key: string, was: Readonly<Record<string, unknown>>, now: Readonly<Record<string, unknown>>, differs: boolean): boolean {
  if (!differs) return false;
  if (key === 'form') return true;
  if (!answerFields(now.form).includes(key) && !answerFields(was.form).includes(key)) return false;
  return loose(was[key]) !== loose(now[key]);
}

/**
 * Fields that only make sense together: the marks count the options, the sentence and the picture of an option stand at its place. They are
 * taken over or left out as one — half of them would be another question (`ImportChange.tied`).
 */
export const tiedField = (form: unknown, key: string): boolean =>
  key === 'form' || (key !== 'prompt' && answerFields(form).includes(key)) || ['feedback', 'tags', 'optionDrawings', 'extra', 'choices', 'join'].includes(key);

/* -- What comes before ------------------------------------------------------------------------------- */

export const needsTurn = (field: FieldDef | undefined): boolean => field?.type === 'ref' && (field.prerequisite === 'up' || field.prerequisite === 'down');

/** A document that says itself what it needs (a story, a path). */
export const docNeeds = (kind: DocKind, key: string): boolean => key === 'needs' && (kind === 'episode' || kind === 'flow' || kind === 'unit' || kind === 'qpath');

/* -- A view, the settings, a flow --------------------------------------------------------------------- */

/** Nothing that was there is said differently: keys and members only come to it. */
export function onlyAdds(was: unknown, now: unknown): boolean {
  if (was === undefined || was === null) return true;
  if (Array.isArray(was)) {
    if (!Array.isArray(now)) return false;
    const have = new Set(now.map(canon));
    return was.every((m) => have.has(canon(m)));
  }
  if (isObject(was)) return isObject(now) && Object.keys(was).every((k) => onlyAdds(was[k], now[k]));
  return canon(was) === canon(now);
}

/** Keys of a view or the settings that are only words: a corrected name is a corrected name. */
const WORDS: ReadonlySet<string> = new Set(['name', 'says', 'note', 'description', 'title']);
export const wholeTurns = (kind: DocKind, key: string, was: unknown, now: unknown): boolean =>
  (kind === 'view' || kind === 'settings') && !WORDS.has(key) && !onlyAdds(was, now);

const nodesOf = (v: unknown): Record<string, unknown>[] => (isObject(v) && Array.isArray(v.nodes) ? v.nodes.filter(isObject) : []);
/** A step by its title, else by what it shows or asks, else as it is called in the file. */
function stepName(n: Record<string, unknown>, words: ListWords): string {
  const config = isObject(n.config) ? n.config : {};
  const title = [n.title, n.label, n.name, config.title].find((x) => typeof x === 'string' && x.trim() !== '');
  const shown = [config.of, config.card, config.entry].find((x): x is string => typeof x === 'string' && words.nameOf(x) !== undefined);
  return clip(typeof title === 'string' ? title : shown !== undefined ? words.nameOf(shown)! : String(n.id));
}

/** The steps a flow has now and would not have any more, by name. */
export function lostSteps(was: unknown, now: unknown, words: ListWords): string[] {
  const have = new Set(nodesOf(now).map((n) => String(n.id)));
  return nodesOf(was).filter((n) => !have.has(String(n.id))).map((n) => stepName(n, words));
}

/* -- Things with parts, in words --------------------------------------------------------------------- */

/** So many parts are said; the rest is counted. */
const SAID = 8;
/** A value nobody can read as it is written: an object, or a list with objects in it. */
export const hasParts = (v: unknown): boolean => isObject(v) || (Array.isArray(v) && v.some((x) => typeof x === 'object' && x !== null));

/**
 * Two values with parts, now and then, in words: only what differs, a line each ("style: world"). A path says its steps: how many, which
 * are new, which are changed. Cut-off code would show nothing: two long texts that differ at their end look the same.
 */
export function differing(was: unknown, now: unknown, words: PartWords): readonly [string, string] {
  if (nodesOf(was).length > 0 && nodesOf(now).length > 0) {
    const had = new Map(nodesOf(was).map((n) => [String(n.id), n]));
    const plain = (n: Record<string, unknown>): string => { const { x: _x, y: _y, ...rest } = n; return canon(rest); };
    const list = (some: readonly Record<string, unknown>[]): string => [...some.slice(0, SAID).map((n) => stepName(n, words)), ...(some.length > SAID ? [words.more(some.length - SAID)] : [])].join(', ');
    const fresh = nodesOf(now).filter((n) => !had.has(String(n.id)));
    const other = nodesOf(now).filter((n) => { const before = had.get(String(n.id)); return before !== undefined && plain(before) !== plain(n); });
    const gone = had.size + fresh.length - nodesOf(now).length;
    const lines = [words.steps(nodesOf(now).length), ...(fresh.length > 0 ? [words.newSteps(list(fresh))] : []), ...(other.length > 0 ? [words.otherSteps(list(other))] : []),
      ...(fresh.length === 0 && other.length === 0 && gone === 0 ? [words.otherOrder()] : [])];
    return [words.steps(nodesOf(was).length), lines.join('\n')];
  }
  const out: [string, string][] = [];
  const value = (v: unknown): string => (v === undefined || v === null || v === '' ? '—' : hasParts(v) ? (isObject(v) ? words.parts(Object.keys(v).length) : words.parts((v as unknown[]).length)) : Array.isArray(v) ? clip(v.map((x) => memberWords(x, words)).join(', ')) || '—' : memberWords(v, words));
  const walk = (a: unknown, b: unknown, at: string): void => {
    if (canon(a ?? null) === canon(b ?? null)) return;
    const say = (v: unknown): string => `${at === '' ? '' : `${at}: `}${value(v)}`;
    if (isObject(a) || isObject(b)) {
      if ((a !== undefined && a !== null && !isObject(a)) || (b !== undefined && b !== null && !isObject(b))) { out.push([say(a), say(b)]); return; }
      const x = isObject(a) ? a : {}, y = isObject(b) ? b : {};
      for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) walk(x[k], y[k], at === '' ? k : `${at} › ${k}`);
      return;
    }
    /* Members with a name of their own are compared one by one. */
    if (Array.isArray(a) && Array.isArray(b) && a.length + b.length > 0 && [...a, ...b].every((m) => keyOf(m) !== null)) {
      const have = new Map(b.map((m) => [keyOf(m)!, m]));
      for (const m of a) { const same = have.get(keyOf(m)!); if (same !== undefined) walk(m, same, [at, memberWords(m, words)].filter(Boolean).join(' › ')); }
      const old = new Set(a.map((m) => keyOf(m)!));
      const fresh = b.filter((m) => !old.has(keyOf(m)!)), gone = a.filter((m) => !have.has(keyOf(m)!));
      if (fresh.length + gone.length > 0) out.push([`${at === '' ? '' : `${at}: `}${clip(gone.map((m) => memberWords(m, words)).join(', ')) || '—'}`, `${at === '' ? '' : `${at}: `}${clip(fresh.map((m) => memberWords(m, words)).join(', ')) || '—'}`]);
      return;
    }
    if (Array.isArray(a) && Array.isArray(b) && a.length === b.length && (hasParts(a) || hasParts(b))) { a.forEach((m, i) => walk(m, b[i], `${at === '' ? '' : `${at} › `}${i + 1}`)); return; }
    out.push([say(a), say(b)]);
  };
  walk(was, now, '');
  const side = (i: 0 | 1): string => [...out.slice(0, SAID).map((x) => x[i]), ...(out.length > SAID ? [words.more(out.length - SAID)] : [])].join('\n');
  return [side(0), side(1)];
}
