/**
 * MARKS IN THE BODY, SET FROM THE EDITOR (2026-12-23) — the strand of a heading (`## Słowa Mszy Świętej {strand=slowa-mszy}`) and
 * the plan point of a paragraph (`{point=z3} Words…`). The author picks them; the markup keeps them in braces (`strands.ts`), the
 * reader never sees them as words (`libraryMarkup.ts`). Pure: line numbers in, new body out; other attributes stay as they were.
 */

import { splitHeadingAttrs, splitLeadingAttrs } from '../../../library/libraryMarkup';
import { attrsOf } from '../strands';

/* The same reading as the reader's (libraryMarkup): only known marks with clean values are attributes. */
const headingAttrs = (line: string) => { const r = splitHeadingAttrs(line); return { text: r.text, attrs: r.attrs ?? {} }; };
const leadingAttrs = (paragraph: string) => { const r = splitLeadingAttrs(paragraph); return { text: r.text, attrs: r.attrs ?? {} }; };

export interface HeadingLine { readonly line: number; readonly level: number; readonly text: string; readonly strand: string }
export interface ParagraphLine { readonly line: number; readonly text: string; readonly point: string }

const HEADING = /^(#{1,6})\s+(.*)$/;
const FENCE = /^\s*(`{3,}|~{3,})/;

/** The attributes in braces again: `{strand=a point="z 3"}` (quoted when needed); empty → ''. */
export function attrsText(attrs: Readonly<Record<string, string>>): string {
  const pairs = Object.entries(attrs).filter(([, v]) => v !== '').map(([k, v]) => (/^[^\s{}"]+$/.test(v) ? `${k}=${v}` : `${k}="${v.replace(/"/g, '\'')}"`));
  return pairs.length === 0 ? '' : `{${pairs.join(' ')}}`;
}

/** The lines of a body that are not inside a fenced block (code, a drawing). */
function openLines(lines: readonly string[]): boolean[] {
  let fence: string | null = null;
  return lines.map((line) => {
    const m = FENCE.exec(line);
    if (fence !== null) { if (m !== null && m[1]![0] === fence) fence = null; return false; }
    if (m !== null) { fence = m[1]![0]!; return false; }
    return true;
  });
}

/** Every heading of a body with its strand. */
export function headingLines(body: string): HeadingLine[] {
  const lines = body.split('\n');
  const open = openLines(lines);
  return lines.flatMap((line, i) => {
    const m = open[i] ? HEADING.exec(line) : null;
    if (m === null) return [];
    const { text, attrs } = headingAttrs(m[2]!);
    return [{ line: i, level: m[1]!.length, text, strand: attrs.strand ?? '' }];
  });
}

/** Every paragraph of a body (its first line) with its plan point — not headings, lists, quotes, tables or `:::` lines. */
export function paragraphLines(body: string): ParagraphLine[] {
  const lines = body.split('\n');
  const open = openLines(lines);
  const out: ParagraphLine[] = [];
  lines.forEach((line, i) => {
    if (!open[i] || line.trim() === '' || (i > 0 && lines[i - 1]!.trim() !== '' && open[i - 1])) return;
    if (/^\s*(#{1,6}\s|[-*•]\s|\d+[.)]\s|>|\||:::|!\[@|-{3,}\s*$|\*{3,}\s*$)/.test(line)) return;
    const { text, attrs } = leadingAttrs(line);
    out.push({ line: i, text: text.trim(), point: attrs.point ?? '' });
  });
  return out;
}

/** The body with this heading's strand set (or taken away with `''`). */
export function setHeadingStrand(body: string, line: number, strand: string): string {
  const lines = body.split('\n');
  const m = HEADING.exec(lines[line] ?? '');
  if (m === null) return body;
  const { text, attrs } = headingAttrs(m[2]!);
  const next = attrsText({ ...attrs, strand });
  lines[line] = `${m[1]} ${text}${next === '' ? '' : ` ${next}`}`;
  return lines.join('\n');
}

/** The body with this paragraph's plan point set (or taken away with `''`). */
export function setParagraphPoint(body: string, line: number, point: string): string {
  const lines = body.split('\n');
  const was = lines[line];
  if (was === undefined) return body;
  const { text, attrs } = leadingAttrs(was);
  const next = attrsText({ ...attrs, point });
  lines[line] = next === '' ? text : `${next} ${text}`; // i18n-ignore — markup
  return lines.join('\n');
}

/** The attribute pairs in braces, read back (for checks). */
export const readAttrs = attrsOf;
