/**
 * FETCHING — FINDING THE PASSAGE ON THE PAGE, by the rules of the template, and nothing but the passage. Every verse that was asked for has to be there,
 * each one once, in the right order, with words; the page has to say that it is the one that was asked for. If anything of this does not hold, there is
 * no passage: whoever asked gets the link. The words are handed on as they stand; only what the rules leave out (notes, headings) is left out.
 *
 * Pure. Check: `scripts/app-fetch-check.mjs`.
 */
import { formsIn } from '../passage/stream';
import { oneLine, owns, plainText, spoiled } from './clean';
import { VOID, walkHtml } from './html';
import { fits, readSelector, type ReadRules, type Selector } from './template';
import type { Wanted } from './plan';

export type NotFound = 'page' | 'verses' | 'order' | 'words' | 'whole' | 'spoiled' | 'long';
export interface Verse { readonly n: string; /** The lines as the page breaks them; plain words. */ readonly lines: readonly string[] }
export type Got<T> = { readonly ok: true; readonly got: T } | { readonly ok: false; readonly why: NotFound };
const no = (why: NotFound): { ok: false; why: NotFound } => ({ ok: false, why });

/** A passage is not longer than this, whatever a page says. */
const MOST_LETTERS = 60_000;
/** Pages of people lie some twenty deep; anything like this is made to harm. */
const DEEPEST = 200;

/* -- The page as a row of pieces ---------------------------------------------------------------------------------------------------------- */

interface Number_ { readonly c: number | null; readonly v: number; readonly l: string; readonly to: number; readonly toL: string }
type Piece = { readonly k: 'text'; readonly v: string } | { readonly k: 'break' } | { readonly k: 'gap' } | { readonly k: 'mark'; readonly n: Number_ | null } | { readonly k: 'part'; readonly name: string };

const BREAKS: ReadonlySet<string> = new Set(['p', 'br', 'div', 'li', 'ul', 'ol', 'tr', 'td', 'table', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'dd', 'dt', 'dl', 'section', 'article', 'hr', 'pre']);
/** An open paragraph ends where one of these begins. */
const ENDS_P: ReadonlySet<string> = new Set([...BREAKS].filter((x) => x !== 'br'));
const SAME: Readonly<Record<string, readonly string[]>> = { li: ['li'], dd: ['dd', 'dt'], dt: ['dd', 'dt'], tr: ['tr', 'td', 'th'], td: ['td', 'th'], th: ['td', 'th'], option: ['option'] };
const BORDER: ReadonlySet<string> = new Set(['table', 'td', 'th', 'caption', 'ul', 'ol', 'dl', 'select', 'button']);

/** "{c}:{v}" against "22:3a": only digits and one or two letters fill a hole. */
const shapes = new Map<string, RegExp>();
function numberOf(shape: string, text: string): Number_ | null {
  let re = shapes.get(shape);
  if (re === undefined) {
    re = new RegExp(`^\\s*${shape.split(/(\{c\}|\{v\})/).map((x) => (x === '{c}' ? '(?<c>\\d{1,3})' : x === '{v}' ? '(?<v>\\d{1,3})(?<l>[a-z]?)(?:[-–](?<t>\\d{1,3})(?<m>[a-z]?))?' : x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('')}[.)]?\\s*$`, 'iu');
    shapes.set(shape, re);
  }
  const g = re.exec(text.slice(0, 80))?.groups;
  if (g === undefined) return null;
  const v = Number(g.v), l = (g.l ?? '').toLowerCase(), to = g.t === undefined ? v : Number(g.t);
  return v < 1 || to < v ? null : { c: g.c === undefined ? null : Number(g.c), v, l, to, toL: g.t === undefined ? l : (g.m ?? '').toLowerCase() };
}

const filled = (text: string, values: Readonly<Record<string, string>>): string => text.replace(/\{([a-z]+)\}/g, (_, k: string) => (owns(values, k) ? values[k]! : ''));
/** Names of pages are written with blanks or with underscores. */
const alike = (a: string, b: string): boolean => { const n = (s: string) => oneLine(s).replace(/_/g, ' ').trim(); return n(a) !== '' && n(a) === n(b); };

interface Page { readonly pieces: readonly Piece[]; readonly whole: boolean }
function piecesOf(html: string, rules: ReadRules, values: Readonly<Record<string, string>>): Page | null {
  const inside = rules.inside.flatMap((x): Selector[] => { const s = readSelector(filled(x, values)); return s === null ? [] : [s]; });
  const signs = rules.signs.map((s) => ({ ...s, is: filled(s.is, values), seen: false, text: null as string | null, depth: 0 }));
  const out: Piece[] = [], stack: { tag: string; into: boolean; leave: boolean; mark: boolean; signs: typeof signs }[] = [], open = new Map<string, number>();
  let into = 0, leave = 0, marking = 0, marked = '', letters = 0, done = false, begun = rules.mark === undefined, sawEnd = false, broken = false;
  const pop = (): void => {
    const f = stack.pop()!;
    open.set(f.tag, open.get(f.tag)! - 1);
    for (const s of f.signs) { s.depth -= 1; if (s.depth === 0 && alike(s.text ?? '', s.is)) s.seen = true; }
    if (f.mark) { marking -= 1; if (marking === 0 && leave === 0) { begun = true; out.push({ k: 'mark', n: numberOf(rules.mark!.is, marked) }); } }
    if (f.leave) { leave -= 1; if (leave === 0) out.push({ k: 'gap' }); }
    if (f.into) into -= 1;
    if (BREAKS.has(f.tag)) out.push({ k: 'break' });
  };
  const closeTo = (tags: readonly string[], border: ReadonlySet<string> | null): void => {
    if (!tags.some((t) => (open.get(t) ?? 0) > 0)) return;
    for (let i = stack.length - 1; i >= 0; i -= 1) {
      if (tags.includes(stack[i]!.tag)) { while (stack.length > i) pop(); return; }
      if (border?.has(stack[i]!.tag) === true) return;
    }
  };
  walkHtml(html, {
    open(tag, attr) {
      if (broken) return;
      if (tag === 'body' || tag === 'html') return;
      if (ENDS_P.has(tag)) closeTo(['p'], BORDER);
      if (owns(SAME, tag)) closeTo(SAME[tag]!, new Set(['table', 'ul', 'ol', 'dl', 'select'].filter((x) => x !== tag)));
      const has = (s: Selector): boolean => fits(s, tag, attr);
      /* the same element may stand above the text as well: it ends only what has begun */
      if (!done && begun && rules.end !== undefined && has(rules.end)) { done = true; sawEnd = true; }
      const mine = signs.filter((s) => {
        if (s.seen || !has(s.at)) return false;
        if (s.attr === undefined) return true;
        if (alike(attr(s.attr) ?? '', s.is)) s.seen = true;
        return false;
      });
      if (rules.parts !== undefined && !done && has(rules.parts.at)) { const name = attr(rules.parts.attr) ?? '', known = Object.entries(rules.parts.names).find(([, there]) => there === name)?.[0]; if (known !== undefined) out.push({ k: 'part', name: known }); }
      if (tag === 'br') { out.push({ k: 'break' }); return; }
      if (VOID.has(tag)) { if (BREAKS.has(tag)) out.push({ k: 'break' }); return; }
      if (stack.length >= DEEPEST) { broken = true; return; }
      const style = attr('style') ?? '', unseen = attr('hidden') !== undefined || /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(style);
      const f = { tag, into: inside.length > 0 && inside.some(has), leave: unseen || rules.leave.some(has), mark: false, signs: mine };
      let inAttr: Number_ | null = null;
      if (rules.mark !== undefined && !done && leave === 0 && !f.leave && has(rules.mark.at)) {
        if (rules.mark.attr === undefined) f.mark = true;
        else { inAttr = numberOf(rules.mark.is, attr(rules.mark.attr) ?? ''); if (inAttr !== null) f.leave = true; }
      }
      stack.push(f);
      open.set(tag, (open.get(tag) ?? 0) + 1);
      for (const s of mine) { s.depth += 1; s.text ??= ''; }
      if (f.into) into += 1;
      if (BREAKS.has(tag)) out.push({ k: 'break' });
      if (inAttr !== null && !done && (inside.length === 0 || into > 0)) { begun = true; out.push({ k: 'mark', n: inAttr }); }
      if (f.leave) leave += 1;
      if (f.mark) { if (marking === 0) marked = ''; marking += 1; }
    },
    close(tag) {
      if (broken || (open.get(tag) ?? 0) === 0) return;
      closeTo([tag], null);
    },
    text(words) {
      if (broken) return;
      for (const s of signs) if (s.depth > 0 && s.text !== null && s.text.length < 400) s.text += words.slice(0, 400);
      if (leave > 0 || done || (inside.length > 0 && into === 0)) return;
      if (marking > 0) { if (marked.length < 80) marked += words.slice(0, 80); return; }
      letters += words.length;
      if (letters > 1_000_000) { broken = true; return; }
      out.push({ k: 'text', v: plainText(words) });
    }
  });
  if (broken || signs.some((s) => !s.seen)) return null;
  /* Without a last element to look for, the end of the document has to be there: a page cut off on the way is no page. */
  return { pieces: out, whole: rules.end !== undefined ? sawEnd : rules.as === 'json' || /<\/(?:body|html)\s*>\s*(?:<!--[^]{0,2000})?$/i.test(html.slice(-4000).trimEnd()) || /<\/html\s*>/i.test(html.slice(-4000)) };
}

/** Pieces of words as lines. Where a note was taken out, the blank before it goes too when a sign follows that belongs to the word. */
function linesOf(pieces: readonly Piece[]): string[] {
  const lines: string[] = [];
  let line = '', gap = false;
  const end = (): void => { const whole = oneLine(line).trim(); if (whole !== '') lines.push(whole); line = ''; };
  for (const p of pieces) {
    if (p.k === 'break') { end(); gap = false; }
    else if (p.k === 'gap') gap = true;
    else if (p.k === 'text') {
      if (gap && /\s$/u.test(line) && /^\s*[.,;:!?»”’)\]]/u.test(p.v)) line = line.trimEnd() + p.v.trimStart();
      else line += p.v;
      if (p.v.trim() !== '') gap = false;
    }
  }
  end();
  return lines;
}

/** The page inside an answer in JSON, and whether it is the one that was asked for. */
export function pageIn(answer: string, rules: ReadRules, values: Readonly<Record<string, string>>): string | null {
  if (rules.as !== 'json') return answer;
  const at = (root: unknown, way: readonly string[]): unknown => way.reduce<unknown>((x, k) => (typeof x === 'object' && x !== null && owns(x, k) ? (x as Record<string, unknown>)[k] : undefined), root);
  let root: unknown;
  try { root = JSON.parse(answer); } catch { return null; }
  const html = at(root, rules.take);
  if (rules.titled !== undefined) { const title = at(root, rules.titled.take); if (typeof title !== 'string' || !alike(title, filled(rules.titled.is, values))) return null; }
  return typeof html === 'string' ? html : null;
}

/* -- Verses ------------------------------------------------------------------------------------------------------------------------------ */

interface Marked { readonly n: Number_ | null; readonly lines: readonly string[] }
const next = (l: string): string => String.fromCharCode(l.charCodeAt(0) + 1);
/** May `b` come directly after `a`? The next verse, or the next part of the same one. */
function follows(a: Number_, b: Number_): boolean {
  if (b.v === a.to + 1) return b.l === '' || b.l === 'a';
  return b.v === a.to && b.l !== '' && (a.toL === '' ? b.l === 'a' || b.l === 'b' : b.l === next(a.toL));
}

export function versesOf(answer: string, rules: ReadRules, values: Readonly<Record<string, string>>, chapter: number, wants: readonly Wanted[]): Got<readonly Verse[]> {
  const html = pageIn(answer, rules, values);
  if (html === null || rules.mark === undefined) return no('page');
  const page = piecesOf(html, rules, values);
  if (page === null) return no('page');
  if (!page.whole) return no('whole');
  const all: Marked[] = [];
  let from = -1;
  const take = (to: number): void => { if (from >= 0) all.push({ n: (page.pieces[from] as { n: Number_ | null }).n, lines: linesOf(page.pieces.slice(from + 1, to)) }); };
  page.pieces.forEach((p, i) => { if (p.k === 'mark') { take(i); from = i; } });
  take(page.pieces.length);
  /* Where the numbers name their chapter, only those of ours; what stands between them stays between them. */
  const ours = (m: Marked): boolean => m.n !== null && (m.n.c === null || m.n.c === chapter);
  const out: Verse[] = [];
  let letters = 0;
  for (const want of wants) {
    const begins = (m: Marked): boolean => ours(m) && (want.from === null ? m.n!.v === 1 : m.n!.v <= want.from && m.n!.to >= want.from) && (m.n!.l === '' || m.n!.l === 'a');
    const starts = all.flatMap((m, i) => (begins(m) ? [i] : []));
    if (starts.length !== 1) return no(starts.length === 0 ? 'verses' : 'order');
    let i = starts[0]!;
    if (want.from === null && all.slice(0, i).some(ours)) return no('order');
    for (;;) {
      const m = all[i]!, after = all[i + 1], n = m.n!;
      if (!m.lines.some((x) => /\p{L}{2}/u.test(x))) return no('words');
      if (m.lines.some(spoiled)) return no('spoiled');
      letters += m.lines.reduce((sum, x) => sum + x.length, 0);
      if (letters > MOST_LETTERS || out.length > 400) return no('long');
      out.push({ n: `${n.v}${n.l}${n.to === n.v ? '' : `–${n.to}${n.toL}`}`, lines: m.lines });
      if (after === undefined || (after.n !== null && !ours(after))) { if (want.to !== null && n.to < want.to) return no('verses'); break; }
      if (after.n === null || !follows(n, after.n)) return no('order');
      if (want.to !== null && n.to >= want.to && after.n.v > n.to) break;
      i += 1;
    }
  }
  return { ok: true, got: out };
}

/* -- Free books: from the first words to the last ---------------------------------------------------------------------------------------------- */

const FORM = /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu;
/** The passage that begins and ends with these words, each found exactly once; without words the whole chapter. */
export function wordsOf(answer: string, rules: ReadRules, values: Readonly<Record<string, string>>, first: readonly string[], last: readonly string[]): Got<readonly string[]> {
  const html = pageIn(answer, rules, values), page = html === null ? null : piecesOf(html, rules, values);
  if (page === null) return no('page');
  if (!page.whole) return no('whole');
  const lines = linesOf(page.pieces);
  if (lines.length === 0) return no('words');
  const words = lines.flatMap((line, l) => [...line.matchAll(FORM)].map((m) => ({ form: formsIn(m[0])[0] ?? '', l, at: m.index, to: m.index + m[0].length })));
  const find = (forms: readonly string[]): number[] => words.flatMap((_, i) => (forms.every((f, k) => words[i + k]?.form === f) ? [i] : []));
  let out = lines;
  if (first.length > 0) {
    if (first.length < 4) return no('words');
    const a = find(first);
    if (a.length !== 1) return no(a.length === 0 ? 'words' : 'order');
    const ends = last.length === 0 ? [a[0]! + first.length - 1] : find(last).map((i) => i + last.length - 1).filter((i) => i >= a[0]!);
    if (last.length > 0 && last.length < 4) return no('words');
    if (ends.length !== 1) return no(ends.length === 0 ? 'words' : 'order');
    const from = words[a[0]!]!, to = words[ends[0]!]!, sign = /^[^\p{L}\p{N}\s]*/u.exec(lines[to.l]!.slice(to.to))![0];
    out = lines.slice(from.l, to.l + 1).map((line, i, some) => line.slice(i === 0 ? from.at : 0, i === some.length - 1 ? to.to + sign.length : undefined));
  }
  if (out.some(spoiled)) return no('spoiled');
  return out.reduce((n, x) => n + x.length, 0) > MOST_LETTERS ? no('long') : { ok: true, got: out };
}

/* -- A prayer of the hours: its parts ---------------------------------------------------------------------------------------------------------- */

export interface OfficePart { readonly name: string; readonly lines: readonly string[]; /** A psalm or canticle inside the psalmody, as the page announces it: "Psalm 113". */ readonly psalm?: string }
export function partsOf(answer: string, rules: ReadRules, values: Readonly<Record<string, string>>): Got<readonly OfficePart[]> {
  const html = pageIn(answer, rules, values), page = html === null || rules.parts === undefined ? null : piecesOf(html, rules, values);
  if (page === null) return no('page');
  if (!page.whole) return no('whole');
  const at = page.pieces.flatMap((p, i) => (p.k === 'part' ? [i] : [])), names = at.map((i) => (page.pieces[i] as { name: string }).name);
  if (at.length === 0) return no('page');
  if (new Set(names).size !== names.length) return no('order');
  const out = at.flatMap((i, k): OfficePart[] => {
    const lines = linesOf(page.pieces.slice(i + 1, at[k + 1])), heads = lines.flatMap((x, n) => (rules.parts!.psalm.some((p) => x.startsWith(p) && /\d/.test(x) && x.length < 60) ? [n] : []));
    if (heads.length === 0) return lines.length === 0 ? [] : [{ name: names[k]!, lines }];
    return [...(heads[0] === 0 ? [] : [{ name: names[k]!, lines: lines.slice(0, heads[0]) }]), ...heads.map((h, n): OfficePart => ({ name: names[k]!, psalm: lines[h]!, lines: lines.slice(h + 1, heads[n + 1]) }))];
  });
  if (out.some((p) => p.lines.some(spoiled))) return no('spoiled');
  return out.reduce((n, p) => n + p.lines.reduce((m, x) => m + x.length, 0), 0) > MOST_LETTERS ? no('long') : { ok: true, got: out };
}
