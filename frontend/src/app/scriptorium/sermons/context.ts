/**
 * CONTEXT AT ITS PLACE (2026-12-26, documentation/SCRIPTORIUM.md „Context notes") — words that are easily taken out of their context get a
 * note right beside them. A note is an item of `delivery.corrections` with `kind: "context"`; it is NOT a mistake.
 *
 * <code>
 *   { "id": "c4", "at": "6:12", "quote": "the exact words", "was": "how they sound on their own", "right": "what was meant", "kind": "context" }
 * </code>
 *
 *   where      in the transcript at the quoted words; beside the player while the recording goes through them; at the plan point spoken then
 *   a link     to a second near a note shows the note and the passage from its beginning (`passageAt`)
 *   copying    words that carry a note takes the note along (`copyWords`)
 *   counting   always beside the corrections, never among them (`openPoints.ts`, `openCorrectionsIn`)
 *   importing  an accepted note is the author's: a file that brings one for the same words changes nothing (`sameNote`)
 *
 * Pure — `scripts/app-context-check.mjs`.
 */

import { str } from '../../library/libraryKinds';
import { secondsOf, timeText } from '../sermon';
import type { Correction } from './sermonModel';
import { fold, placeOf, type Segment } from './transcript';

export const CONTEXT_KIND = 'context';

export const isContext = (one: { readonly kind: string }): boolean => one.kind === CONTEXT_KIND;
/** The same for an item as it is stored. */
export const isContextItem = (item: Record<string, unknown>): boolean => str(item, 'kind') === CONTEXT_KIND;

/** Two context items about the same words of a recording: the same quote at the same second (one without a quote: the same second). */
export function sameNote(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  if (!isContextItem(a) || !isContextItem(b)) return false;
  const [qa, qb] = [fold(str(a, 'quote')), fold(str(b, 'quote'))];
  const [ta, tb] = [secondsOf(str(a, 'at')), secondsOf(str(b, 'at'))];
  return qa === qb && ta === tb && (qa !== '' || ta !== null);
}

/** Seconds before the words at which the note is there already. */
const BEFORE = 5;
/** A link leads to the passage of a note when its words were spoken up to this long before, or start this soon after. */
const JUST_SAID = 45;
const SOON = 15;

/** The second a note is about: its own, else that of the paragraph with its words. */
export function noteAt(note: Pick<Correction, 'at' | 'quote'>, segments: readonly Segment[]): number | null {
  if (note.at !== null) return note.at;
  const i = placeOf(note, segments);
  return i === null ? null : segments[i]?.at ?? null;
}

/** How long the note stays beside the player: while its words are spoken, and long enough to be read. */
const lasts = (note: Pick<Correction, 'quote' | 'was' | 'right'>): number =>
  Math.max(20, note.quote.split(/\s+/).length / 2 + 10, `${note.was} ${note.right}`.split(/\s+/).length / 3);

/** The notes a listener hears the words of at `seconds`. */
export const notesAt = (notes: readonly Correction[], segments: readonly Segment[], seconds: number): Correction[] => notes.filter((n) => {
  const at = noteAt(n, segments);
  return at !== null && seconds >= at - BEFORE && seconds <= at + lasts(n);
});

export interface Passage {
  /** The first and the last paragraph. */
  readonly first: number;
  readonly last: number;
  /** Where the recording starts. */
  readonly from: number;
  readonly notes: readonly Correction[];
}

/** Where a link to `hit` leads: the paragraph; with a context note nearby the whole passage from its beginning, and the note. */
export function passageAt(notes: readonly Correction[], segments: readonly Segment[], hit: number): Passage {
  let at = -1;
  segments.forEach((s, i) => { if (s.at !== null && s.at <= hit + 0.25) at = i; });
  const near = notes.flatMap((n) => {
    const i = placeOf(n, segments);
    const s = noteAt(n, segments);
    return i !== null && (i === at || (s !== null && hit - s <= JUST_SAID && s - hit <= SOON)) ? [{ n, i }] : [];
  });
  if (near.length === 0) return { first: at, last: at, from: hit, notes: [] };
  const all = [...near.map((x) => x.i), ...(at < 0 ? [] : [at])];
  const first = Math.min(...all);
  return { first, last: Math.max(...all), from: Math.min(hit, segments[first]?.at ?? hit), notes: near.map((x) => x.n) };
}

/** Per plan point the notes whose words were spoken in its stretch — over all deliveries. */
export function notesByPoint(deliveries: readonly { readonly delivery: { readonly id: string }; readonly segments: readonly Segment[]; readonly stretches: readonly { readonly point: string; readonly from: number; readonly to: number | null }[] }[],
  notesOf: (deliveryId: string) => readonly Correction[]): Map<string, Correction[]> {
  const out = new Map<string, Correction[]>();
  for (const d of deliveries) {
    for (const n of notesOf(d.delivery.id)) {
      const at = noteAt(n, d.segments);
      if (at === null) continue;
      let point: string | null = null;
      for (const s of d.stretches) if (s.from <= at + 0.25 && (s.to === null || at < s.to)) point = s.point;
      if (point !== null) out.set(point, [...(out.get(point) ?? []), n]);
    }
  }
  return out;
}

/** What copying words with a note puts into the clipboard. `title`, `date` and `link` may be empty; `label`: „Context". */
export function copyWords(o: { readonly words: string; readonly title: string; readonly date: string; readonly link: string; readonly at: number | null; readonly notes: readonly Pick<Correction, 'was' | 'right'>[]; readonly label: string; readonly plain: (markup: string) => string }): string {
  const from = [o.title, o.date, o.at === null ? '' : timeText(o.at)].filter((x) => x !== '').join(' · ');
  return [o.words.trim(), [from, o.link].filter((x) => x !== '').join('\n'), ...o.notes.map((n) => `${o.label}: ${[n.was, o.plain(n.right)].map((x) => x.trim()).filter((x) => x !== '').join('\n')}`)].filter((x) => x !== '').join('\n\n');
}

/** The notes to show beside the player: those of the moment, and those of the passage a link led to while it plays. `seconds` null: nothing has played yet. */
export function notesNow(notes: readonly Correction[], segments: readonly Segment[], seconds: number | null, passage: Passage | null): Correction[] {
  if (seconds === null) return [...(passage?.notes ?? [])];
  const now = notesAt(notes, segments, seconds);
  const led = passage === null || seconds < passage.from - 1 ? [] : passage.notes.filter((n) => { const at = noteAt(n, segments); return at === null ? seconds <= passage.from + 60 : seconds < at + lasts(n); });
  return notes.filter((n) => now.includes(n) || led.includes(n));
}
