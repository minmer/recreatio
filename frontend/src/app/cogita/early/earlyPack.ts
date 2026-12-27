/**
 * 2026-12-26 (owner: "when loading the map, there should be loaded one question that is known but could be forgotten … the user should get
 * it as quick as possible") — THE QUESTIONS FOR WAITING. A question can be asked before anything of its world is here, because this device
 * keeps a few whole ones (`Card` carries its text, its answer and its rule):
 * <code>
 *   which      answered before and right the last time, due now — the longest overdue first; then the ones due soonest, but none
 *              answered in the last `REST_MS`; 2026-12-27 (the owner: "if there is only a question available, I get this question")
 *              — then the others, the longest not seen first, none of the last `JUST_MS`; one per group of variants; only towers already won (the caller's `take`)
 *   askable    short to answer and complete in itself: no picture, drawing, map, laboratory or code (they need the world or its files)
 *   where      a sealed text of this device (`core/copies.ts`), renewed in quiet moments while one learns (`earlyKeep.ts`); where
 *              nothing may be kept, or on a new device, `earlyFind.ts` asks the service for exactly these questions
 *   answers    lie in the same place until the learner of the world is loaded and records them like any other answer (`earlyKeep.ts`)
 * </code>
 * `scripts/app-early-question-check.mjs`.
 */

import { isObject } from '../../core/jsonKit';
import type { Card } from '../cardBasics';
import type { Mark } from '../knowness';
import { unitOf } from '../variants';

export interface EarlyItem {
  readonly card: Card;
  /** When it is due (ms) and when it was answered last. */
  readonly due: number;
  readonly last: number;
}

export interface EarlyAnswer {
  readonly id: string;
  readonly card: Card;
  readonly given: unknown;
  readonly correctness: number;
  readonly marks?: readonly boolean[];
  readonly hints?: number;
  readonly ms: number;
  readonly at: number;
}

export const PACK_SIZE = 20;
/** Not the question one has only just answered. */
export const REST_MS = 12 * 3_600_000;
/** … and never one answered within the last minutes. */
export const JUST_MS = 30 * 60_000;
const MAX_CARD = 8_000;

const FORMS: ReadonlySet<Card['answer']['form']> = new Set(['text', 'gap', 'number', 'date', 'one', 'many', 'truefalse', 'order', 'match', 'build', 'flash'] as const);
/** A picture, a drawing or a table inside a text asks for more than the text. */
const HEAVY_TEXT = /```|!\[|\[\[[^\]]*\|\s*(?:map|media|image):/i;

export function askable(card: Card): boolean {
  if (!FORMS.has(card.answer.form) || card.scope !== undefined || card.map !== undefined || card.drawing !== undefined || card.optionDrawings !== undefined) return false;
  if (card.prompt.length === 0 || card.prompt.some((p) => p.media !== undefined || p.markup !== undefined)) return false;
  const text = JSON.stringify(card);
  return text.length <= MAX_CARD && !HEAVY_TEXT.test(text);
}

/** The questions to keep, the first to ask first. `take`: whether the reviews of this world ask it at all. */
export function pickEarly(cards: readonly Card[], marks: (card: Card) => readonly Mark[], dueOf: (marks: readonly Mark[]) => number | null, now: number,
  take: (card: Card) => boolean = () => true, size = PACK_SIZE): EarlyItem[] {
  const found = new Map<string, EarlyItem>();
  for (const card of cards) {
    const list = marks(card);
    const last = list[list.length - 1];
    if (last === undefined || last.correctness < 0.999) continue;
    const due = dueOf(list);
    if (due === null || !Number.isFinite(due) || !take(card)) continue;
    const had = found.get(unitOf(card));
    if (had !== undefined && had.due <= due) continue;
    if (!askable(card)) continue;
    found.set(unitOf(card), { card, due, last: last.at });
  }
  return inOrder([...found.values()], now).slice(0, size);
}

/** What may be asked now, the first first (a kept pack is read again at another time). */
export function inOrder(items: readonly EarlyItem[], now: number, asked: ReadonlySet<string> = new Set()): EarlyItem[] {
  const free = items.filter((x) => !asked.has(x.card.key) && (x.due <= now || now - x.last >= JUST_MS));
  const rested = (x: EarlyItem) => x.due <= now || now - x.last >= REST_MS;
  return [...free.filter(rested).sort((a, b) => a.due - b.due), ...free.filter((x) => !rested(x)).sort((a, b) => a.last - b.last)];
}

/* -- As text ------------------------------------------------------------------------------------------------------------------ */

const isCard = (raw: unknown): raw is Card => isObject(raw) && typeof raw.key === 'string' && typeof raw.question === 'string' && typeof raw.direction === 'string'
  && typeof raw.fingerprint === 'string' && Array.isArray(raw.prompt) && isObject(raw.answer) && askable(raw as unknown as Card);

export interface EarlyPack { readonly v: 1; readonly lang: string; readonly items: readonly EarlyItem[] }

export function readPack(text: string | null): EarlyPack | null {
  try {
    const raw: unknown = text === null ? null : JSON.parse(text);
    if (!isObject(raw) || raw.v !== 1 || !Array.isArray(raw.items)) return null;
    return { v: 1, lang: typeof raw.lang === 'string' ? raw.lang : '',
      items: raw.items.filter((x): x is EarlyItem => isObject(x) && typeof x.due === 'number' && typeof x.last === 'number' && isCard(x.card)) };
  } catch { return null; }
}

export function readAnswers(text: string | null): EarlyAnswer[] {
  try {
    const raw: unknown = text === null ? null : JSON.parse(text);
    return Array.isArray(raw) ? raw.filter((x): x is EarlyAnswer => isObject(x) && typeof x.id === 'string' && typeof x.correctness === 'number' && typeof x.at === 'number'
      && typeof x.ms === 'number' && isCard(x.card)) : [];
  } catch { return []; }
}
