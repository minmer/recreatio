/**
 * 2026-12-26 — WHAT STOPS WHILE A PLACE IS LOOKED AT (`PlaceLink.tsx`): opening the map of a place name holds everything that sounds,
 * closing it lets exactly that go on, at the second where it stopped — and nothing that stood still before.
 * <code>
 *   in the page      every playing <audio>/<video> (a podcast in parts, a film on a slide); one that starts under the map waits too;
 *                    a live stream (a call) is left alone
 *   not in the page  the sound of a story has no element here (`cogita/story/storySound.ts`): the story asks to be told (`onPlaceOpen`)
 * </code>
 */

/** Holds what the caller plays; the answer lets it go on. */
export type PlaceHolder = () => () => void;

const holders = new Set<PlaceHolder>();

/** Tell me when a place is opened over what I play. Returns the way out. */
export function onPlaceOpen(hold: PlaceHolder): () => void {
  holders.add(hold);
  return () => { holders.delete(hold); };
}

/** Hold everything that sounds now; the answer (once) lets it go on. */
export function holdSounds(): () => void {
  const stopped = new Set<HTMLMediaElement>();
  const stop = (el: HTMLMediaElement) => {
    if (el.srcObject != null || el.paused || el.ended) return;
    stopped.add(el);
    el.pause();
  };
  for (const el of document.querySelectorAll<HTMLMediaElement>('audio, video')) stop(el);
  /* Media events do not bubble, but they can be caught on the way down. */
  const late = (e: Event) => { if (e.target instanceof HTMLMediaElement) stop(e.target); };
  document.addEventListener('play', late, true);
  const goOn = [...holders].map((hold) => hold());
  let done = false;
  return () => {
    if (done) return;
    done = true;
    document.removeEventListener('play', late, true);
    for (const el of stopped) if (el.isConnected) void el.play().catch(() => undefined);
    for (const go of goOn) go();
  };
}
