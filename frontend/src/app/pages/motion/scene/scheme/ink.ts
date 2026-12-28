/**
 * WORDS WITH A SIZE (pure) — a scheme is as large as its words, so every text is broken into lines and measured before anything is placed.
 * Lines are balanced and broken by meaning first (after a comma, a colon, a dash), never by width alone; a one-letter word never stands
 * at the end of a line. `Measure` is injected: the browser's canvas in the app, an estimate in checks and on the server.
 */

import { plainWithTex } from '../../../../core/tex';
import { textWidth } from '../../axesLayout';

export type Face = 'serif' | 'sans';
export type Measure = (text: string, size: number, weight: number, face: Face) => number;
/** The four sizes of a board, in units of an element: the eye must know the level at once. `great`: a heading that weighs most (`weight`). */
export const SIZE = { subject: 2.2, great: 1.8, heading: 1.45, element: 1, note: 0.8 } as const;
export type SizeName = keyof typeof SIZE;
export const LEADING: Readonly<Record<SizeName, number>> = { subject: 1.14, great: 1.16, heading: 1.2, element: 1.32, note: 1.35 };
export const WEIGHT: Readonly<Record<SizeName, number>> = { subject: 600, great: 600, heading: 600, element: 400, note: 400 };

export const estimate: Measure = (text, size, weight, face) => textWidth(text, size, weight) * (face === 'serif' ? 1.02 : 1.03);

export interface Run { readonly t: string; readonly bold?: boolean; readonly tone?: string }
export interface InkLine { readonly w: number; readonly runs: readonly (Run & { readonly w: number })[] }
export interface Ink { readonly w: number; readonly h: number; readonly size: number; readonly lead: number; readonly face: Face; readonly weight: number; readonly lines: readonly InkLine[] }

/** What stands in brackets of a reference is an address, not a word. */
const bare = (text: string): string => plainWithTex(text.replace(/\[\[([^|\]]*)(?:\|[^\]]*)?\]\]/g, '$1'));
export const plainWords = (text: string): string => bare(text).replace(/\*\*?/g, '');

interface Word { readonly runs: Run[]; readonly text: string; /** The author's own line break after it. */ readonly end: boolean }
function wordsOf(text: string): Word[] {
  const out: Word[] = [];
  let now: Run[] = [];
  let bold = false;
  const close = (end: boolean) => { if (now.length > 0) out.push({ runs: now, text: now.map((r) => r.t).join(''), end }); else if (end && out.length > 0) out[out.length - 1] = { ...out[out.length - 1]!, end }; now = []; };
  for (const part of bare(text).split(/(\*\*|\s+)/)) {
    if (part === '' || part === undefined) continue;
    if (part === '**') { bold = !bold; continue; }
    if (/^\s+$/.test(part)) { const last = out.length === 0 && now.length === 0; if (!last) { const word = now.map((r) => r.t).join(''); if (!part.includes('\n') && /^[\p{L}&]$/u.test(word)) { now.push({ t: ' ' }); continue; } close(part.includes('\n')); } continue; }
    now.push(bold ? { t: part.replace(/\*/g, ''), bold } : { t: part.replace(/\*/g, '') });
  }
  close(false);
  return out;
}

export function setText(text: string, o: { readonly size: number; readonly lead: number; readonly weight: number; readonly face: Face; readonly max: number; readonly measure: Measure; readonly tone?: (word: string) => string | undefined }): Ink {
  const words = wordsOf(text);
  const { size, weight, face, measure } = o;
  const wide = (r: Run) => measure(r.t, size, r.bold === true ? Math.max(650, weight) : weight, face);
  const widths = words.map((w) => w.runs.reduce((n, r) => n + wide(r), 0));
  const space = measure(' ', size, weight, face);
  const n = words.length;
  /* the fewest lines the words need, then the most even ones */
  const best: { cost: number; from: number; lines: number }[] = [{ cost: 0, from: 0, lines: 0 }];
  const need = Math.max(...widths, 0) > o.max ? Math.max(...widths) : o.max;
  let total = -space;
  for (const w of widths) total += w + space;
  const aim = Math.min(need, Math.max(total / Math.max(1, Math.ceil(total / need - 0.02)), ...widths) * 1.04);
  for (let j = 1; j <= n; j += 1) {
    let pick = { cost: Infinity, from: j - 1, lines: 1 };
    let w = -space;
    for (let i = j - 1; i >= 0; i -= 1) {
      if (i < j - 1 && words[i]!.end) break;
      w += widths[i]! + space;
      if (w > need + 0.01 && i < j - 1) break;
      const off = (aim - w) / need;
      const last = words[j - 1]!;
      const good = j === n || last.end ? 0 : /[,;:.!?–—]$/.test(last.text) ? -0.05 : /^\p{L}{1,2}$/u.test(last.text) ? 0.12 : 0;
      const cost = best[i]!.cost + 0.35 + off * off * (w > aim ? 1.6 : 1) + good;
      if (cost < pick.cost) pick = { cost, from: i, lines: best[i]!.lines + 1 };
    }
    best.push(pick);
  }
  const lines: InkLine[] = [];
  for (let j = n; j > 0; j = best[j]!.from) {
    const runs: (Run & { w: number })[] = [];
    for (let i = best[j]!.from; i < j; i += 1) {
      const tone = o.tone?.(words[i]!.text);
      for (const [k, r] of words[i]!.runs.entries()) {
        const t = i > best[j]!.from && k === 0 ? ` ${r.t}` : r.t;
        const prev = runs[runs.length - 1];
        const one = { t, w: wide(r) + (t === r.t ? 0 : space), ...(r.bold === true ? { bold: true } : {}), ...(tone === undefined ? {} : { tone }) };
        if (prev !== undefined && prev.bold === one.bold && prev.tone === tone) runs[runs.length - 1] = { ...prev, t: prev.t + one.t, w: prev.w + one.w }; else runs.push(one);
      }
    }
    lines.unshift({ w: runs.reduce((s, r) => s + r.w, 0), runs });
  }
  return { w: Math.max(0, ...lines.map((l) => l.w)), h: lines.length * size * o.lead, size, lead: o.lead, face, weight, lines };
}
