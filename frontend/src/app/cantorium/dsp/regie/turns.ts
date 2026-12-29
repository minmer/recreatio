/**
 * 2026-12-29 — THE STACK OF CARDS, FORWARDS AND BACKWARDS (documentation/CANTORIUM.md "Control room"): the marks in the order of the music.
 * Nobody has to decide a card to see the next one: "next" goes on and leaves it open, and after the last one the open ones come round
 * again. After an answer the next one behind it comes; a step taken back brings its card back. Pure.
 */

interface One { readonly id: string; /** Its place in the music, session s. */ readonly at: number }

export interface Turns {
  /** Every card seen in this sitting, in the order of the music. */
  readonly met: readonly One[];
  /** Those still open, in the same order. */
  readonly open: readonly string[];
  /** The one on the screen; null: none is left. */
  readonly now: string | null;
}

const NONE: Turns = { met: [], open: [], now: null };

/** The open cards changed (or not: then the same object comes back). */
export function turned(was: Turns | null, cards: readonly One[]): Turns {
  const t = was ?? NONE, open = [...cards].sort((a, b) => a.at - b.at).map((c) => c.id);
  if (was !== null && open.length === t.open.length && open.every((id, i) => id === t.open[i])) return was;
  const known = new Map(t.met.map((c) => [c.id, c]));
  for (const c of cards) known.set(c.id, { id: c.id, at: c.at });
  const met = [...known.values()].sort((a, b) => a.at - b.at);
  const back = was === null ? undefined : open.find((id) => t.met.some((c) => c.id === id) && !t.open.includes(id));
  const here = t.now !== null && open.includes(t.now) ? t.now : null;
  const from = known.get(t.now ?? '')?.at ?? -Infinity;
  const next = open.find((id) => known.get(id)!.at > from) ?? open[0] ?? null;
  return { met, open, now: back ?? here ?? next };
}

/** On to the open card behind this one, or back to the one before it; round and round. */
export function stepped(t: Turns, by: 1 | -1): Turns {
  if (t.now === null || t.open.length < 2) return t;
  const i = t.open.indexOf(t.now), n = t.open.length;
  return { ...t, now: t.open[(i + by + n) % n]! };
}

/** "2 of 6". */
export const placeIn = (t: Turns): { readonly n: number; readonly of: number } => ({ n: t.met.findIndex((c) => c.id === t.now) + 1, of: t.met.length });
/** The one that comes after this; null: no other is open. */
export const after = (t: Turns): string | null => { const next = stepped(t, 1).now; return next === t.now ? null : next; };
