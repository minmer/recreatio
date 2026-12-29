/**
 * 2026-12-21 — WHERE A TEXT LAB'S TEXTS COME FROM. The JSON of a scene names a work and a place (`{"id": "lk", "work": "@…",
 * "loc": "Łk 4,16-30"}`); the words stay in the Library and are fetched when the lab is opened (`cogita/TextSources.tsx`). They
 * are kept here for as long as the page is open, so that everything that reads the scene — the lab, the grading, the
 * explanation after the answer — finds the same verses. A scene may also carry its `verses` itself (a text of the author's own).
 */

import { forgetOnLeaving } from '../../../core/leaving';
import { isObject } from '../../../core/jsonKit';

/** One verse with its place and its words' offsets as the Library stored them (`null`: counted now). */
export interface SourceVerse { readonly loc: string; readonly text: string; readonly words: readonly number[] | null }

const kept = new Map<string, readonly SourceVerse[]>();
const keyOf = (work: string, loc: string): string => `${work.trim()}|${loc.replace(/\s+/g, ' ').trim()}`;

/* why a text cannot be read here, in the words of whoever looked for it */
const why = new Map<string, string>();
let held = 0;

export const versesHere = (work: string, loc: string): readonly SourceVerse[] | undefined => kept.get(keyOf(work, loc));
export function keepVerses(work: string, loc: string, verses: readonly SourceVerse[]): void { kept.set(keyOf(work, loc), verses); held += 1; }
export function keepWhy(work: string, loc: string, reason: string): void { why.set(keyOf(work, loc), reason); }
/** Grows with every text that is fetched: what was worked out without them is out of date. */
export const textsHeld = (): number => held;

export interface WantedText { readonly work: string; readonly loc: string }

/** A drawing kept as text. */
function parsed(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  if (!value.includes('"texts"')) return null;
  try { return JSON.parse(value) as unknown; } catch { return null; }
}

/** The texts a drawing names without carrying their verses (its own drawing object or the text of it). */
export function wantedTexts(drawing: unknown): WantedText[] {
  const value = parsed(drawing);
  const world = isObject(value) ? value.world : null;
  const texts = isObject(world) && Array.isArray(world.texts) ? world.texts : [];
  return texts.flatMap((t) => (isObject(t) && !Array.isArray(t.verses) && typeof t.work === 'string' && t.work.trim() !== '' ? [{ work: t.work, loc: typeof t.loc === 'string' ? t.loc : '' }] : []));
}

/** The same for every scene anywhere in a value: a document to import, a question, a graphic. Each text once. */
export function textsIn(value: unknown): WantedText[] {
  const out = new Map<string, WantedText>();
  const walk = (v: unknown, depth: number): void => {
    if (depth > 60) return;
    if (Array.isArray(v)) { for (const x of v) walk(x, depth + 1); return; }
    const one = typeof v === 'string' ? parsed(v) : v;
    if (!isObject(one)) return;
    for (const w of wantedTexts(one)) out.set(keyOf(w.work, w.loc), w);
    for (const x of Object.values(one)) if (typeof x === 'object' || typeof x === 'string') walk(x, depth + 1);
  };
  walk(value, 0);
  return [...out.values()];
}

export const missingTexts = (drawing: unknown): WantedText[] => wantedTexts(drawing).filter((w) => versesHere(w.work, w.loc) === undefined);

/** Texts by their places, with the reason when it is known: „Łk 4,16-30 (the place is not in the text); Iz 61,1-2". */
export const textNames = (texts: readonly WantedText[]): string => texts.map((w) => { const r = why.get(keyOf(w.work, w.loc)); return `${w.loc || w.work}${r === undefined ? '' : ` (${r})`}`; }).join('; ');

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  kept.clear(); why.clear();
});
