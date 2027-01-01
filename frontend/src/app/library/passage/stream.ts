/**
 * PASSAGES — A TEXT AS RUNNING WORDS, for finding a place in another copy. Words are compared without case, accents, signs and hyphens, across the
 * borders of paragraphs and pages, and shown as they are printed. Not every word may be offered to somebody who types it into the search of a
 * reading device: `bad` are those that stand differently there (a note number glued to the word, a word divided at the end of a line).
 *
 * Pure. Check: `scripts/app-passage-check.mjs`.
 */
import { fold } from '../../shell/search';
import { pieces, type SourceBlock } from '../sourceText';
import { pageValueOf } from '../locations';

export interface Tok {
  /** The word as it is compared. */
  readonly form: string;
  /** The word as it is printed. */
  readonly said: string;
  /** What stands between the word before and this one: a blank, a comma, nothing. */
  readonly pre: string;
  readonly block: number;
  readonly bad?: true;
  /** Something that is no word stands before it (a note mark, a formula, a gap): no phrase runs across. */
  readonly cut?: true;
  /** The printed page the word stands on, where the text says it. */
  readonly page?: number;
}

/* A number of a note in brackets: `[^41]`, `[12]`, `[*]`. */
const NOTE_MARK = /\[\^?(?:\d{1,4}|\*{1,3}|[a-z])\]/giu;
/* A word divided at the end of a line: "oto-" + "czeniem". */
const DIVIDED = /([\p{L}\p{M}])[-‐¬]\s*\n\s*(?=\p{Ll})/gu;
const WORD = /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu;
/* "Porcie7", "Anny5": a word with the number of its note; "XIV2" too. A name like "mp3" loses its number as well, on both sides alike. */
const GLUED = /^(\p{L}[\p{L}\p{M}]*\p{L})\d{1,4}$/u;
/* Raised digits are always a note. */
const RAISED = /[\u00b9\u00b2\u00b3\u2070-\u2079]+/gu;

/** The blocks that are running text of the book itself. */
export const RUNNING: ReadonlySet<string> = new Set(['paragraph', 'quote', 'list']);
const textsOf = (b: SourceBlock): readonly string[] => (b.type === 'list' ? b.items ?? [] : b.text === undefined ? [] : [b.text]);

/** The words of the given blocks, in order. */
export function streamOf(blocks: readonly SourceBlock[], indices: readonly number[] = blocks.map((_, i) => i), startPage?: number): Tok[] {
  const out: Tok[] = [];
  let page = startPage;
  const wanted = new Set(indices);
  blocks.forEach((b, block) => {
    if (b.type === 'page') { const v = pageValueOf(b.page ?? ''); if (v !== null) page = v; return; }
    const taken = wanted.has(block);
    for (const raw of textsOf(b)) {
      let pre = '', cut = false;
      /* a word that a page break has divided: "oto-" at the end of the block before, "czeniem" here */
      const last = out[out.length - 1];
      let joins = taken && last !== undefined && last.block !== block && dangling.has(last) && /^\s*\p{Ll}/u.test(raw);
      for (const p of pieces(raw)) {
        if (p.t === 'page') { const v = pageValueOf(p.page); if (v !== null) page = v; continue; }
        if (p.t !== 'text' && p.t !== 'unsure') { cut = true; pre = ''; continue; }
        if (!taken) continue;
        const v = p.v.replace(/\u00ad/g, '').replace(NOTE_MARK, '\u0001').replace(RAISED, '\u0001').replace(DIVIDED, '$1\u0002');
        let at = 0;
        /* \u0002 joins the halves of a divided word, so it counts as a letter here */
        for (const m of v.matchAll(/[\p{L}\p{N}][\p{L}\p{N}\p{M}\u0002]*/gu)) {
          const between = v.slice(at, m.index);
          if (between.includes('\u0001')) cut = true;
          pre += between.replace(/\u0001/g, '');
          at = m.index + m[0].length;
          const divided = m[0].includes('\u0002'), whole = m[0].replace(/\u0002/g, ''), glued = GLUED.exec(whole);
          const said = glued === null ? whole : glued[1]!;
          if (joins) {
            const first = out.pop()!;
            out.push({ ...first, form: first.form + fold(said), said: first.said + said, bad: true });
            joins = false; pre = '';
            continue;
          }
          out.push({ form: fold(said), said, pre: pre.replace(/\s+/g, ' '), block, ...(divided || glued !== null || p.t === 'unsure' ? { bad: true as const } : {}), ...(cut ? { cut: true as const } : {}), ...(page === undefined ? {} : { page }) });
          pre = ''; cut = glued !== null;
        }
        const tail = v.slice(at);
        if (tail.includes('\u0001')) cut = true;
        pre += tail.replace(/\u0001/g, '');
      }
      const end = out[out.length - 1];
      if (taken && end !== undefined && end.block === block && /^[-‐¬]\s*$/.test(pre)) dangling.add(end);
    }
  });
  return out;
}
/* Words that end their paragraph with a hyphen. */
const dangling = new WeakSet<Tok>();

/** Typed or stored words, to compare: "biało-czerwony" is two. */
export const formsIn = (text: string): string[] => (text.replace(/\u00ad/g, '').replace(NOTE_MARK, ' ').match(WORD) ?? []).map((w) => fold(GLUED.exec(w)?.[1] ?? w));

/** Where these words stand, one directly after the other; at most `limit` places. */
export function findForms(stream: readonly Tok[], forms: readonly string[], limit = 2, from = 0, to = stream.length): number[] {
  const out: number[] = [];
  if (forms.length === 0) return out;
  for (let i = from; i + forms.length <= to && out.length < limit; i += 1) {
    let j = 0;
    while (j < forms.length && stream[i + j]!.form === forms[j]) j += 1;
    if (j === forms.length) out.push(i);
  }
  return out;
}

/** The words `a` to `b` (both inside) as they are printed, with the signs between them and without those around them. */
export const printed = (stream: readonly Tok[], a: number, b: number): string => {
  let out = '';
  for (let i = a; i <= b && i < stream.length; i += 1) {
    const t = stream[i]!, before = stream[i - 1];
    out += i === a ? t.said : `${before !== undefined && before.block !== t.block ? ' ' : t.pre === '' ? (t.cut ? ' ' : '') : t.pre}${t.said}`;
  }
  return out.replace(/\s+/g, ' ').trim();
};
