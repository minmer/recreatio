/**
 * WHAT IS NOT RIGHT IN A TEXT, as one reads it: pictures missing, formulas that do not draw, single dollar signs, references without a target, no page
 * numbers. Pure; the same for a stored text (`scan.ts`) and for a document that is only about to come in (`importLines.ts`); checked in
 * `scripts/app-text-report-check.mjs`.
 *
 * A part is looked through ONCE (`findingsOfPart`) and says only what it knows itself; that holds as long as the part does not change and is what a
 * device remembers. What depends on other things — is the picture there, does another part carry the label — is asked anew each time (`linesOf`).
 */

import type { TexMacros } from '../../core/tex';
import { blockLabels, pieces, plainOfText, strayDollar, type SourceBlock, type TexCheck, type TextManifest } from '../sourceText';
import { labelKey, labelMatches, readKeyText, type LabelKey } from '../textLabels';
import { isMade, namesInText, placeFigures, placesOf, type FigureItem, type FigurePlace, type NamedPicture, type NameInText } from '../figures/figures';
import { texOf } from '../figures/formula';
import { maybeFormula, maybeFormulaInText } from '../figures/match';

export type LineKind = 'picture' | 'maybeFormula' | 'loose' | 'formula' | 'dollar' | 'ref' | 'pages';
export const LINE_KINDS: readonly LineKind[] = ['picture', 'formula', 'dollar', 'ref', 'pages', 'maybeFormula', 'loose'];

/** One thing that is not right, with its place. `part` empty: the whole text. */
export interface TextLine {
  /** One of the kinds above, or the id of another builder's lines (`others.ts`). */
  readonly kind: string;
  readonly part: string;
  readonly index?: number;
  /** What it is about, as it stands in the text. */
  readonly what: string;
  /** Why, in the words of whoever found it. */
  readonly why?: string;
  /** Where it leads, when that is not a place in the text. */
  readonly href?: string;
}

/** What the typesetter says is English and technical. For the reader one of a few plain reasons; its own words stay one press away. */
export type TexFault = 'command' | 'bracket' | 'end' | 'other';
export function texFault(message: string): TexFault {
  if (/undefined control sequence|no such environment|unknown accent/i.test(message)) return 'command';
  if (/'[{}\]]'|extra \}|mismatch|missing a |\\left|\\right|\\middle/i.test(message)) return 'bracket';
  return /'EOF'$|got 'EOF'|end of input|expected group/i.test(message) ? 'end' : 'other';
}

/** Raise it when the rules below change: what was remembered before counts no more. */
export const RULES = 1;

export interface PartFindings {
  readonly figures: readonly FigurePlace[];
  /** Pictures inside its sentences. */
  readonly inText: readonly NameInText[];
  readonly formulas: readonly { readonly index: number; readonly tex: string; readonly error: string }[];
  /** Were the formulas set at all? Without the typesetter nothing is known about them. */
  readonly checked: boolean;
  readonly dollars: readonly { readonly index: number; readonly text: string }[];
  readonly refs: readonly { readonly index: number; readonly label: string }[];
  readonly labels: readonly string[];
  readonly pages: number;
  readonly words: number;
}

const short = (s: string, n = 90): string => (s.length <= n ? s : `${s.slice(0, n - 1)}…`);

/** Every text of a block that is read (code is not: a dollar there is a dollar). */
const textsOf = (b: SourceBlock): string[] => (b.type === 'code' ? [] : [b.title, b.text, b.alt, ...(b.items ?? []), ...(b.columns ?? []), ...(b.rows ?? []).flat()].filter((x): x is string => x !== undefined && x !== ''));

export function findingsOfPart(part: string, blocks: readonly SourceBlock[], macros: TexMacros = {}, tex?: TexCheck): PartFindings {
  const formulas: { index: number; tex: string; error: string }[] = [];
  const dollars: { index: number; text: string }[] = [];
  const refs: { index: number; label: string }[] = [];
  const labels = new Set<string>();
  let pages = 0, words = 0;
  blocks.forEach((b, index) => {
    if (b.type === 'page') pages += 1;
    for (const l of blockLabels(b)) labels.add(`${l.key.kind ?? '?'} ${l.key.num}`);
    for (const text of textsOf(b)) {
      if (strayDollar(text)) dollars.push({ index, text: short(plainOfText(text)) });
      words += text.split(/\s+/).length;
      if (!text.includes('{{') && !text.includes('$')) continue;
      for (const p of pieces(text)) {
        if (p.t === 'page') pages += 1;
        else if (p.t === 'ref') refs.push({ index, label: p.label });
        else if (p.t === 'math' && tex !== undefined) { const error = tex(p.tex, p.display, macros); if (error !== null) formulas.push({ index, tex: short(p.tex), error: short(error, 200) }); }
      }
    }
  });
  const figures = placesOf(part, blocks);
  /* A printed number is a target too, also where it stands beside the figure and not in its label. */
  for (const f of figures) if (f.key !== null) labels.add(`${f.key.kind ?? '?'} ${f.key.num}`);
  return { figures, inText: namesInText(blocks), formulas, checked: tex !== undefined, dollars, refs, labels: [...labels], pages, words };
}

/** A part with so many words and not one page number: pages were lost, it is not just a short piece of one page. */
const MANY_WORDS = 600;

/** The lines of a whole text. `items`: its pictures. */
export function linesOf(manifest: Pick<TextManifest, 'scheme'> & { readonly parts: readonly { readonly id: string; readonly label: string; readonly labels?: readonly string[]; readonly words: number }[] }, found: ReadonlyMap<string, PartFindings>, items: readonly FigureItem[], names: readonly NamedPicture[] = []): TextLine[] {
  const out: TextLine[] = [];
  const byName = new Map(names.map((x) => [x.name, x]));
  const spoken = new Set<string>();
  const ids = new Set(manifest.parts.map((p) => p.id));
  const keys: LabelKey[] = manifest.parts.flatMap((p) => (found.get(p.id)?.labels ?? p.labels ?? []).map(readKeyText)).filter((k): k is LabelKey => k !== null);
  const known = new Map<string, boolean>();
  const hasTarget = (label: string): boolean => {
    let is = known.get(label);
    if (is === undefined) { const want = labelKey(label); is = want !== null && keys.some((k) => labelMatches(want, k)); known.set(label, is); }
    return is;
  };
  const withPages = manifest.scheme === 'pages' && [...found.values()].some((f) => f.pages > 0);
  if (manifest.scheme === 'pages' && !withPages && found.size > 0 && found.size === manifest.parts.length) out.push({ kind: 'pages', part: '', what: '' });
  for (const p of manifest.parts) {
    const f = found.get(p.id);
    if (f === undefined) continue;
    const placed = placeFigures(f.figures, items, p.id, ids);
    for (const x of f.figures) {
      const item = placed.at.get(x.index);
      if (texOf(x, item, byName) !== undefined) continue;
      const what = [x.label === undefined || isMade(x.label) ? '' : x.label, short(x.caption, 60)].filter((s) => s !== '').join('. ');
      if (item?.file === undefined) out.push({ kind: 'picture', part: p.id, index: x.index, what });
      else if (maybeFormula(x, item.w === undefined || item.h === undefined ? null : { w: item.w, h: item.h })) out.push({ kind: 'maybeFormula', part: p.id, index: x.index, what });
    }
    /* A name inside sentences once for the whole text: one press heals all its places. */
    for (const x of f.inText) {
      const had = byName.get(x.name);
      if (spoken.has(x.name) || had?.tex !== undefined) continue;
      spoken.add(x.name);
      if (had?.file === undefined) out.push({ kind: 'picture', part: p.id, index: x.index, what: x.name });
      else if (maybeFormulaInText(had.w === undefined || had.h === undefined ? null : { w: had.w, h: had.h })) out.push({ kind: 'maybeFormula', part: p.id, index: x.index, what: x.name });
    }
    for (const x of placed.loose) if (x.file !== undefined) out.push({ kind: 'loose', part: p.id, what: x.label ?? x.name ?? '' });
    for (const x of f.formulas) out.push({ kind: 'formula', part: p.id, index: x.index, what: x.tex, why: x.error });
    for (const x of f.dollars) out.push({ kind: 'dollar', part: p.id, index: x.index, what: x.text });
    for (const x of f.refs) if (!hasTarget(x.label)) out.push({ kind: 'ref', part: p.id, index: x.index, what: x.label });
    if (withPages && f.pages === 0 && f.words >= MANY_WORDS) out.push({ kind: 'pages', part: p.id, what: p.label });
  }
  return out;
}

/** A remembered part, as it comes back from the device; `null`: made by other rules, or broken. */
export function readFindings(raw: unknown): PartFindings | null {
  const f = raw as PartFindings | null;
  return typeof f === 'object' && f !== null && [f.figures, f.inText, f.formulas, f.dollars, f.refs, f.labels].every(Array.isArray) && typeof f.pages === 'number' ? f : null;
}
