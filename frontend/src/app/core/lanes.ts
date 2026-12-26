/**
 * 2026-12-26 (owner: „there should be a priority list") — WHO GOES FIRST TO THE SERVICE. Three layers for the whole app:
 * <code>
 *   now     what somebody waits for: the view that is open, a tap, a refresh of what is on the screen
 *   ahead   what will probably be opened next (`core/ahead.ts`, chosen in `core/preload.ts`)
 *   auto    what the app does by itself: reminders, the archive of text messages, news of kept worlds (`ahead.ts` `automatic`)
 * </code>
 * A later layer begins something only while nothing of `now` is on its way (`busy`), `auto` only when nothing is waiting in `ahead`.
 * What has begun is not torn off; its questions carry the browser's low priority, so an answer somebody waits for overtakes them.
 *
 * <b>How a question knows its layer.</b> Everything is `now` unless it was begun inside `asLane`. A browser cannot follow a chain of
 * questions through its waits, so the later questions of a preloading task count as `now` too: they hold back other preloading for a
 * moment, never the other way round.
 */

export type Lane = 'now' | 'ahead' | 'auto';

/** Between two questions of one view (the second needs the answer of the first) nothing else slips in. */
const SETTLE_MS = 150;
/** A question that takes longer than this (a large file, a dead line) no longer holds the others back. */
const STUCK_MS = 20_000;

let lane: Lane = 'now';
const open = new Map<number, number>();
let count = 0;
let quietAt = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

export const laneNow = (): Lane => lane;

/** What `run` asks at once belongs to this layer. */
export function asLane<T>(of: Lane, run: () => T): T {
  const had = lane;
  lane = of;
  try { return run(); } finally { lane = had; }
}

/** A question sets out; the returned function: it is over. Only `now` is counted. */
export function began(of: Lane = lane): () => void {
  if (of !== 'now') return () => undefined;
  count += 1;
  const mine = count;
  open.set(mine, Date.now());
  return () => {
    if (!open.delete(mine) || open.size > 0) return;
    quietAt = Date.now() + SETTLE_MS;
    clearTimeout(timer);
    timer = setTimeout(() => { if (!busy()) for (const one of [...listeners]) one(); }, SETTLE_MS + 5);
    (timer as unknown as { unref?: () => void }).unref?.();
  };
}

/** Somebody waits for something right now. */
export function busy(): boolean {
  const now = Date.now();
  if (now < quietAt) return true;
  for (const at of open.values()) if (now - at < STUCK_MS) return true;
  return false;
}

/** Nobody waits any more. */
export function onQuiet(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
