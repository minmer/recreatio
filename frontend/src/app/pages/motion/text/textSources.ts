/**
 * 2026-12-21 — WHERE A TEXT LAB'S TEXTS COME FROM. The JSON of a scene names a work and a place (`{"id": "lk", "work": "@…",
 * "loc": "Łk 4,16-30"}`); the words stay in the Library and are fetched when the lab is opened (`cogita/TextSources.tsx`). They
 * are kept here for as long as the page is open, so that everything that reads the scene — the lab, the grading, the
 * explanation after the answer — finds the same verses. A scene may also carry its `verses` itself (a text of the author's own).
 */

import { isObject } from '../../../core/jsonKit';

/** One verse with its place and its words' offsets as the Library stored them (`null`: counted now). */
export interface SourceVerse { readonly loc: string; readonly text: string; readonly words: readonly number[] | null }

const kept = new Map<string, readonly SourceVerse[]>();
const keyOf = (work: string, loc: string): string => `${work.trim()}|${loc.replace(/\s+/g, ' ').trim()}`;

export const versesHere = (work: string, loc: string): readonly SourceVerse[] | undefined => kept.get(keyOf(work, loc));
export function keepVerses(work: string, loc: string, verses: readonly SourceVerse[]): void { kept.set(keyOf(work, loc), verses); }

export interface WantedText { readonly work: string; readonly loc: string }

/** The texts a drawing names without carrying their verses (its own drawing object or the text of it). */
export function wantedTexts(drawing: unknown): WantedText[] {
  let value = drawing;
  if (typeof value === 'string') {
    if (!value.includes('"texts"')) return [];
    try { value = JSON.parse(value) as unknown; } catch { return []; }
  }
  const world = isObject(value) ? value.world : null;
  const texts = isObject(world) && Array.isArray(world.texts) ? world.texts : [];
  return texts.flatMap((t) => (isObject(t) && !Array.isArray(t.verses) && typeof t.work === 'string' && t.work.trim() !== '' ? [{ work: t.work, loc: typeof t.loc === 'string' ? t.loc : '' }] : []));
}

export const missingTexts = (drawing: unknown): WantedText[] => wantedTexts(drawing).filter((w) => versesHere(w.work, w.loc) === undefined);
