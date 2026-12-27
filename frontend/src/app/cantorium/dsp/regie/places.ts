/**
 * 2026-12-27 — THE PLACES OF A VOICE (documentation/CANTORIUM.md "Places"): what the singer hears, marks and sings again — a line of about
 * `REGIE.placeS` seconds, never cut inside a word or a melisma. A place ends at a rest (`phrases.ts`); a stretch longer than that is divided
 * further, best first: where the score lets the singer breathe (breath mark, caesura, fermata, double bar), at the punctuation of the
 * words, after a long note, else between any two words. The singer corrects the borders once for all voices of the session (`Border`).
 * Where one take may change into another is another question (`dsp/takes.ts`, the clean cut). Pure.
 */

import { notePhrases, targetPhrases } from '../suggest/phrases';
import { median } from '../suggest/stats';
import type { SungNote, TargetNote } from '../types';
import { REGIE } from './constants';

/** A border the singer set (`on`) or took away, session seconds (kept in quarters in the session). */
export interface Border { readonly at: number; readonly on: boolean }

export interface PlaceSpan { readonly from: number; readonly to: number; readonly targets: readonly number[] }

/** One note as the division sees it; `may`: a border may stand before it, `price` how much it would disturb there. */
interface Unit { readonly start: number; readonly end: number; readonly may: boolean; readonly price: number }

const CLOSED = /["'”’»)\]]+$/, SENTENCE = /[.!?…;:]$/, COMMA = /[,–—-]$/;

/** Where the borders of one stretch lie: positions a new place begins at, the cheapest way through. */
function divide(units: readonly Unit[]): number[] {
  const n = units.length, [min, max] = REGIE.placeS;
  if (n < 2 || units[n - 1]!.end - units[0]!.start <= max) return [];
  const cost = new Array<number>(n + 1).fill(Infinity), from = new Array<number>(n + 1).fill(0);
  cost[0] = 0;
  for (let j = 1; j <= n; j += 1) {
    if (j < n && !units[j]!.may) continue;
    const price = j < n ? units[j]!.price : 0;
    for (let i = j - 1; i >= 0; i -= 1) {
      if (cost[i] === Infinity) continue;
      const len = units[j - 1]!.end - units[i]!.start;
      const c = cost[i]! + price + 0.08 * (len - REGIE.placeIdealS) ** 2 + (len < min ? 4 * (min - len) ** 2 + 2 : 0) + (len > max ? 4 * (len - max) ** 2 + 6 : 0);
      if (c < cost[j]! - 1e-9) { cost[j] = c; from[j] = i; }
      if (len > 3 * max) break;
    }
  }
  /* No way in steps of that size (one word longer than all this): left as it is. */
  if (cost[n] === Infinity) return [];
  const out: number[] = [];
  for (let j = from[n]!; j > 0; j = from[j]!) out.unshift(j);
  return out;
}

/** The written notes in order, each with whether a place may begin there, and how readily. */
function unitsOf(notes: readonly TargetNote[]): Unit[] {
  const words = notes.some((n) => (n.lyric?.trim() ?? '') !== ''), usual = median(notes.map((n) => n.end - n.start));
  let last = '';
  return notes.map((n, i) => {
    const before = notes[i - 1], text = n.lyric?.trim() ?? '', said = last;
    if (text !== '') last = text;
    if (before === undefined) return { start: n.start, end: n.end, may: false, price: 0 };
    const may = !words || (text !== '' && n.syllabic !== 'middle' && n.syllabic !== 'end');
    const bare = said.replace(CLOSED, ''), held = (before.end - before.start) / Math.max(0.05, usual), P = REGIE.placePrice;
    const price = Math.min(
      before.breakAfter !== undefined || n.start - before.end >= 0.1 ? P.mark : Infinity,
      SENTENCE.test(bare) ? P.sentence : COMMA.test(bare) ? P.comma : Infinity,
      held >= 1.6 ? P.long / Math.min(2, held / 1.6) : Infinity, P.word
    );
    return { start: n.start, end: n.end, may, price };
  });
}

/** The borders after the singer's own: the nearest possible one is set, the nearest there taken away. */
function corrected(starts: readonly number[], units: readonly Unit[], borders: readonly Border[]): number[] {
  const out = new Set(starts);
  for (const b of borders) {
    let best = -1;
    for (let i = 1; i < units.length; i += 1) {
      const u = units[i]!;
      if ((b.on ? !u.may || out.has(i) : !out.has(i)) || Math.abs(u.start - b.at) > REGIE.borderReachS) continue;
      if (best < 0 || Math.abs(u.start - b.at) < Math.abs(units[best]!.start - b.at)) best = i;
    }
    if (best < 0) continue;
    if (b.on) { if (![...out].some((i) => Math.abs(units[i]!.start - b.at) < Math.abs(units[best]!.start - b.at))) out.add(best); } else out.delete(best);
  }
  return [...out].sort((a, b) => a - b);
}

/** Every start of a place among `units`, from its runs between rests. */
function startsOf(units: readonly Unit[], runs: readonly (readonly number[])[]): number[] {
  const out: number[] = [];
  for (const run of runs) {
    const first = run[0]!;
    if (first > 0) out.push(first);
    for (const j of divide(units.slice(first, first + run.length))) out.push(first + j);
  }
  return out;
}

const spans = <T>(list: readonly T[], starts: readonly number[]): T[][] => [0, ...starts].map((s, k) => list.slice(s, starts[k] ?? list.length)).filter((x) => x.length > 0);

/** THE PLACES OF A WRITTEN VOICE (session time). */
export function placesIn(targets: readonly TargetNote[], borders: readonly Border[] = []): PlaceSpan[] {
  const notes = [...targets].sort((a, b) => a.start - b.start);
  if (notes.length === 0) return [];
  const units = unitsOf(notes);
  /* After a rest a place may begin even inside a word that is sung on: that is how the voice is written. */
  const runs = targetPhrases(notes), open = new Set(runs.map((r) => r[0]!));
  const free = units.map((u, i) => (open.has(i) && i > 0 ? { ...u, may: true } : u));
  return spans(notes, corrected(startsOf(units, runs), free, borders)).map((p) => ({ from: Math.min(...p.map((n) => n.start)), to: Math.max(...p.map((n) => n.end)), targets: p.map((n) => n.index) }));
}

/** Free singing: the places of a take from its own notes (`at`: the take's place in the session). */
export function placesOfNotes(sung: readonly SungNote[], at: number, borders: readonly Border[] = []): PlaceSpan[] {
  const notes = [...sung].sort((a, b) => a.start - b.start);
  if (notes.length === 0) return [];
  const usual = median(notes.map((n) => n.end - n.start)), P = REGIE.placePrice;
  const units: Unit[] = notes.map((n, i) => {
    const before = notes[i - 1], held = before === undefined ? 0 : (before.end - before.start) / Math.max(0.05, usual), gap = before === undefined ? 0 : n.pre - before.end;
    return { start: at + n.start, end: at + n.end, may: i > 0, price: Math.min(gap >= 0.1 ? P.comma : Infinity, held >= 1.6 ? P.long / Math.min(2, held / 1.6) : Infinity, P.word) };
  });
  return spans(notes, corrected(startsOf(units, notePhrases(notes)), units, borders)).map((p) => ({ from: at + Math.min(...p.map((n) => n.pre)), to: at + Math.max(...p.map((n) => n.end)), targets: [] }));
}

/** The borders after a tap at `at` (s): set where there was none, taken away where one was; a correction near it is replaced. */
export function toggled(borders: readonly Border[], at: number, on: boolean): Border[] {
  return [...borders.filter((b) => Math.abs(b.at - at) > 0.05), { at, on }].sort((a, b) => a.at - b.at);
}
