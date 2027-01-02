/**
 * HOW FAST A RECORDING PLAYS (2027-01-02) — one setting of this device for every recording that is listened to: a medium of a base, a sermon,
 * and whatever comes later. The pitch of the voice stays. Whoever owns an `<audio>` or `<video>` hands it over once (`useRated`, or `rated` in
 * a ref): it has the speed from its first second, also after another file was opened in it, and changes with the setting, in the middle of a word.
 *
 * The button is `SpeedButton.tsx`. What is timed by a recording asks `useRate`: seconds of the recording pass faster than real ones.
 */

import { useCallback, useSyncExternalStore } from 'react';

/** All a medium offers; on the button of a sermon the first four of `QUICK_RATES`, one after another. */
export const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;
export const QUICK_RATES = [1, 1.25, 1.5, 2] as const;
const KEY = 'recreatio.media.rate';
export const clampRate = (r: number): number => Math.min(2, Math.max(0.75, r));

const read = (): number => {
  try { const v = Number(globalThis.localStorage?.getItem(KEY) ?? ''); return Number.isFinite(v) && v > 0 ? clampRate(v) : 1; } catch { return 1; }
};
let rate: number | null = null;
const listeners = new Set<() => void>();
const media = new Set<HTMLMediaElement>();

export const mediaRate = (): number => (rate ??= read());
const tell = (): void => {
  for (const el of media) if (el.isConnected) put(el); else media.delete(el);
  for (const l of listeners) l();
};
export function setMediaRate(next: number): void {
  const to = clampRate(next);
  if (to === mediaRate()) return;
  rate = to;
  try { globalThis.localStorage?.setItem(KEY, String(to)); } catch { /* without storage: until the page is loaded again */ }
  tell();
}
/** The next one on the button; after the last the first again. */
export const nextRate = (now: number): number => QUICK_RATES.find((r) => r > now + 0.001) ?? QUICK_RATES[0];

/* another window of this device */
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === KEY) { const was = rate; rate = read(); if (was !== rate) tell(); } });

function put(el: HTMLMediaElement): void {
  const own = el as HTMLMediaElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean; mozPreservesPitch?: boolean };
  own.preservesPitch = true; own.webkitPreservesPitch = true; own.mozPreservesPitch = true;
  /* the default as well: opening another file sets the speed back to it */
  el.defaultPlaybackRate = mediaRate();
  el.playbackRate = mediaRate();
}
/** An element that plays at the speed of this device from now on (to be called again is harmless). */
export function rated(el: HTMLMediaElement | null): void {
  if (el === null) return;
  const had = media.has(el);
  media.add(el);
  /* the browser's own menu beside the recording counts as the same choice */
  if (!had) el.addEventListener('ratechange', () => { const r = el.playbackRate; if (el.isConnected && r !== mediaRate() && r === clampRate(r)) setMediaRate(r); });
  if (!had || el.playbackRate !== mediaRate()) put(el);
}

const subscribe = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export function useRate(): readonly [number, (next: number) => void] {
  return [useSyncExternalStore(subscribe, mediaRate, () => 1), setMediaRate];
}
/** A ref for an element that also stands in `keep`. */
export function useRated<E extends HTMLMediaElement>(keep?: { current: HTMLMediaElement | null }): (el: E | null) => void {
  return useCallback((el: E | null) => { if (keep !== undefined) keep.current = el; rated(el); }, [keep]);
}
