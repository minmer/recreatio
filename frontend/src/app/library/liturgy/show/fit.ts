/**
 * 2026-12-27 — HOW LARGE, AND WHERE A LINE BREAKS (documentation/LITURGY.md, „On the screen"). Pure: the width of a word comes from outside
 * (a canvas), so the rows are known before anything is drawn and the check can run every shape of a song over every screen.
 *
 * <code>
 *   far     one step alone, as large as it goes; the refrain comes with it if both fit
 *   near    the whole text in one to four columns — only if its letters stay as large as this screen wants them (`least`)
 *   a break inside a line only if a smaller size does not avoid it; a step too long even then is divided at the end of a line near its
 *   middle (`half` 1/2, 2/2), never with one row alone
 * </code>
 */
import type { ShowLine, ShowPart, ShowStep } from './steps';

export interface Token { readonly text: string; readonly mark?: string; readonly cross?: boolean; readonly style?: 'italic' | 'bold' }
/** The width of a text in a letter size of 1. */
export type Measure = (text: string, style?: 'italic' | 'bold') => number;
export interface Row { readonly tokens: readonly Token[]; readonly line: number; /** A row that goes on (the line did not fit): it hangs a little. */ readonly hang?: boolean; readonly role?: string; readonly second?: boolean }
export interface Block { readonly step: number; readonly rows: readonly Row[]; readonly half?: readonly [number, number]; readonly ends: boolean; /** The width of its column of speakers. */ readonly roles: number }
/** One picture of the far view: the blocks on it (a step or its half; the refrain with it) and the size of the letters in px. */
export interface FarPage { readonly blocks: readonly Block[]; readonly size: number; readonly label: number }
export interface NearView { readonly columns: readonly (readonly Block[])[]; readonly size: number; readonly label: number }
export interface Box { readonly width: number; readonly height: number }

/** Height of a row, space between steps, width of the hanging and of the second choir — all in letter sizes. */
export const ROW = 1.26;
export const GAP = 0.62;
export const HANG = 0.9;
/** The short line after the last word of a step, with the space before it. */
export const END = 1.1;
export const LABEL_SPACE = 0.55;
export const COLUMN_GAP = 1.6;
/** The largest row there is: 1/6 of the height (a stanza of two lines is no poster). */
const LARGEST = 1 / 6;

const tokensOf = (line: ShowLine): Token[] => line.segs.flatMap((s) => {
  const words = s.text.split(' ').filter((w) => w !== '');
  return words.map((text, i) => ({ text, ...(i === 0 && s.cross ? { cross: true } : {}), ...(i === words.length - 1 && s.mark !== undefined ? { mark: s.mark } : {}), ...(s.style === undefined ? {} : { style: s.style }) }));
});
interface Word { readonly token: Token; readonly width: number }
/** What is broken into rows: a line, or the sentences of a paragraph (each word knows its sentence). */
interface Run { readonly words: readonly (Word & { readonly line: number })[]; readonly role?: string; readonly second?: boolean }
interface Measured { readonly runs: readonly Run[]; readonly label: number; readonly space: number; readonly roles: number }

export interface Labels { readonly of: (step: ShowStep) => string | undefined; readonly role: (role: string) => string }
function measured(step: ShowStep, m: Measure, labels: Labels): Measured {
  const space = m(' ');
  const runs: { words: (Word & { line: number })[]; role?: string; second?: boolean }[] = [];
  step.lines.forEach((line, k) => {
    const words = tokensOf(line).map((token) => ({ token, line: k, width: m(`${token.cross ? '✠ ' : ''}${token.text}${token.mark === undefined ? '' : `\u00a0${token.mark}`}`, token.style) }));
    if (line.flow && runs.length > 0) runs[runs.length - 1].words.push(...words);
    else runs.push({ words, ...(line.role === undefined ? {} : { role: line.role }), ...(line.second ? { second: true } : {}) });
  });
  const last = runs[runs.length - 1]?.words;
  if (last !== undefined && last.length > 0) last[last.length - 1] = { ...last[last.length - 1], width: last[last.length - 1].width + END };
  const label = labels.of(step);
  return { runs, space, label: label === undefined ? 0 : m(label, 'bold') + LABEL_SPACE, roles: Math.max(0, ...runs.map((r) => (r.role === undefined ? 0 : m(labels.role(r.role), 'bold') + LABEL_SPACE))) };
}
const widthOf = (r: Run, space: number): number => r.words.reduce((sum, w, i) => sum + w.width + (i > 0 ? space : 0), 0);

/** The rows of a step in a width of `room` letter sizes; null: a word does not fit. */
function rowsOf(x: Measured, room: number): Row[] | null {
  const out: Row[] = [];
  for (const run of x.runs) {
    const extra = { ...(run.role === undefined ? {} : { role: run.role }), ...(run.second ? { second: true } : {}) };
    let row: Run['words'][number][] = [], width = 0, first = true;
    const wide = () => room - x.roles - (first ? 0 : HANG);
    const push = () => { out.push({ tokens: row.map((w) => w.token), line: row[0].line, ...(first ? extra : { hang: true }) }); row = []; width = 0; first = false; };
    for (const w of run.words) {
      if (row.length > 0 && width + x.space + w.width > wide()) push();
      if (w.width > wide()) return null;
      width += w.width + (row.length > 0 ? x.space : 0);
      row.push(w);
    }
    if (row.length > 0) push();
  }
  return balanced(out, x, room);
}
/** No word alone in the last row of a broken line: the row before gives one away. */
function balanced(rows: Row[], x: Measured, room: number): Row[] {
  const width = (t: Token) => { for (const r of x.runs) for (const w of r.words) if (w.token === t) return w.width; return 0; };
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i], before = rows[i - 1];
    if (!row.hang || row.tokens.length !== 1 || (rows[i + 1]?.hang ?? false) || before.tokens.length < 3) continue;
    const moved = before.tokens[before.tokens.length - 1];
    if (width(moved) + x.space + width(row.tokens[0]) > room - x.roles - HANG) continue;
    rows[i - 1] = { ...before, tokens: before.tokens.slice(0, -1) };
    rows[i] = { ...row, tokens: [moved, ...row.tokens] };
  }
  return rows;
}

/** The largest letter size at which these steps stand under one another; `whole`: no line is broken. Null: not even at `least`. */
function largest(steps: readonly Measured[], box: Box, least: number, most: number): { size: number; rows: Row[][]; whole: boolean; label: number } | null {
  const label = Math.max(...steps.map((s) => s.label));
  const height = (rows: number) => rows * ROW + (steps.length - 1) * GAP;
  const lines = steps.reduce((n, s) => n + s.runs.length, 0);
  const widest = Math.max(...steps.flatMap((s) => s.runs.map((r) => widthOf(r, s.space) + s.roles))) + label;
  const whole = Math.min(most, box.width / widest, box.height / height(lines));
  if (whole >= least) return { size: whole, rows: steps.map((s) => rowsOf(s, (box.width / whole) * 1.0001 - label)!), whole: true, label };
  const at = (size: number) => {
    const rows = steps.map((s) => rowsOf(s, box.width / size - label));
    return rows.every((r): r is Row[] => r !== null) && height(rows.reduce((n, r) => n + r.length, 0)) * size <= box.height ? rows : null;
  };
  if (at(least) === null) return null;
  let low = least, high = most;
  for (let i = 0; i < 18; i++) { const mid = (low + high) / 2; if (at(mid) === null) high = mid; else low = mid; }
  return { size: low, rows: at(low)!, whole: false, label };
}

/** A step divided into `count` pieces: at the end of a line (a sentence) near where it should be, never one row alone where it can be avoided. */
function divided(step: ShowStep, x: Measured, count: number): ShowStep[] | null {
  const words = x.runs.flatMap((r) => r.words);
  if (words.length < count * 2) return null;
  const total = words.length;
  const cuts: number[] = [];
  for (let c = 1; c < count; c++) {
    const want = (total * c) / count, from = cuts[cuts.length - 1] ?? 0;
    const ends = words.flatMap((w, i) => (i > from && words[i - 1].line !== w.line ? [i] : []));
    const near = [...ends].sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0];
    /* The end of a line within a third of a piece; else after a comma; else between two words. */
    const reach = total / count / 2.2;
    if (near !== undefined && Math.abs(near - want) <= Math.max(reach, count === 2 && step.lines.length <= 4 ? total * 0.3 : 0)) { cuts.push(near); continue; }
    const commas = words.flatMap((_, i) => (i > from && /[,;:.!?–—]$/.test(words[i - 1].token.text) ? [i] : [])).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0];
    cuts.push(commas !== undefined && Math.abs(commas - want) <= reach ? commas : Math.round(want));
  }
  const edges = [0, ...cuts, total];
  return edges.slice(0, -1).map((from, i) => {
    const mine = words.slice(from, edges[i + 1]);
    const lines: (ShowLine & { from: number })[] = [];
    for (const w of mine) {
      const s: ShowLine['segs'][number] = { ...w.token };
      const open = lines[lines.length - 1];
      if (open !== undefined && open.from === w.line) lines[lines.length - 1] = { ...open, segs: [...open.segs, s] };
      else { const line = step.lines[w.line]; lines.push({ ...line, ...(lines.length === 0 ? { flow: undefined } : {}), segs: [s], from: w.line }); }
    }
    return { ...step, lines };
  });
}

/** The far view of a part: one picture after another. `least` and `most` in px. */
export function farPages(part: ShowPart, box: Box, least: number, m: Measure, labels: Labels): FarPage[] {
  const most = (box.height * LARGEST) / ROW, pages: FarPage[] = [];
  const steps = part.steps, sizes = steps.map((s) => measured(s, m, labels));
  for (let k = 0; k < steps.length; k++) {
    const alone = largest([sizes[k]], box, least, most);
    const next = steps[k + 1];
    if (alone !== null && next?.refrain && !steps[k].refrain) {
      const both = largest([sizes[k], sizes[k + 1]], box, least, most);
      if (both !== null && (both.whole || !alone.whole)) {
        pages.push({ size: both.size, label: both.label, blocks: [{ step: k, rows: both.rows[0], ends: true, roles: sizes[k].roles }, { step: k + 1, rows: both.rows[1], ends: true, roles: sizes[k + 1].roles }] });
        k += 1;
        continue;
      }
    }
    if (alone !== null) { pages.push({ size: alone.size, label: alone.label, blocks: [{ step: k, rows: alone.rows[0], ends: true, roles: sizes[k].roles }] }); continue; }
    let done = false;
    for (let count = 2; count <= 40 && !done; count++) {
      const pieces = divided(steps[k], sizes[k], count);
      if (pieces === null) break;
      const fitted = pieces.map((p) => largest([measured(p, m, labels)], box, least, most));
      if (fitted.some((f) => f === null)) continue;
      const lineOf = (p: ShowStep, row: number) => (p.lines[row] as ShowLine & { from: number }).from;
      fitted.forEach((f, i) => pages.push({ size: f!.size, label: f!.label, blocks: [{ step: k, roles: sizes[k].roles, half: [i + 1, count], ends: i === count - 1, rows: f!.rows[0].map((r) => ({ ...r, line: lineOf(pieces[i], r.line) })) }] }));
      done = true;
    }
    /* A single word wider than the screen: then smaller, rather than cut. */
    if (!done) { const small = largest([sizes[k]], box, 1, most); if (small !== null) pages.push({ size: small.size, label: small.label, blocks: [{ step: k, rows: small.rows[0], ends: true, roles: sizes[k].roles }] }); }
  }
  return pages;
}

/** The whole part in one to four columns, or null: its letters would be smaller than `least`. A returning refrain stands there once. */
export function nearView(part: ShowPart, box: Box, least: number, m: Measure, labels: Labels): NearView | null {
  const most = (box.height * LARGEST) / ROW;
  const shown = part.steps.flatMap((s, k) => (s.again === undefined ? [{ k, x: measured(s, m, labels) }] : []));
  if (shown.length === 0) return null;
  const label = Math.max(...shown.map((s) => s.x.label));
  const pack = (size: number, count: number, whole: boolean): Block[][] | null => {
    const room = (box.width / size - (count - 1) * COLUMN_GAP) / count - label, high = box.height / size;
    if (room <= 0) return null;
    const columns: Block[][] = [[]];
    let used = 0;
    for (const s of shown) {
      if (whole && s.x.runs.some((r) => widthOf(r, s.x.space) + s.x.roles + (r.second ? 1 : 0) > room)) return null;
      const rows = rowsOf(s.x, room - (s.x.runs.some((r) => r.second) ? 1 : 0));
      if (rows === null) return null;
      const tall = rows.length * ROW;
      if (tall > high) return null;
      if (used > 0 && used + GAP + tall > high) { if (columns.length === count) return null; columns.push([]); used = 0; }
      columns[columns.length - 1].push({ step: s.k, rows, ends: true, roles: s.x.roles });
      used += tall + (used > 0 ? GAP : 0);
    }
    return columns;
  };
  let best: NearView & { whole: boolean } | null = null;
  for (const whole of [true, false]) {
    for (let count = 1; count <= 4; count++) {
      if (pack(least, count, whole) === null) continue;
      let low = least, high = most;
      for (let i = 0; i < 18; i++) { const mid = (low + high) / 2; if (pack(mid, count, whole) === null) high = mid; else low = mid; }
      if (best === null || low > best.size * 1.02) best = { size: low, label, columns: pack(low, count, whole)!, whole };
    }
    /* A line is broken only where no size (that is still large enough) keeps it whole. */
    if (best !== null) break;
  }
  return best;
}
