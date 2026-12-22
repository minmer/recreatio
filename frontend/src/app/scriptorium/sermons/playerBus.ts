/**
 * ONE PLAYER FOR A SERMON PAGE (2026-12-23) — the recording of the chosen delivery plays in one place (the sermon page), and every
 * view listens to it: the transcript marks the sentence, the plan marks the point, the board's step follows the time (as a
 * presentation follows the scroll), a card plays exactly its stretch. The page provides the bus (`PlayerBusContext`); views
 * read it with `usePlayerNow` and ask it to `play` a stretch. Without a provider nothing plays and nothing follows.
 */

import { createContext, useContext, useSyncExternalStore } from 'react';

export interface PlayerNow {
  /** The delivery whose recording is loaded, or `null`. */
  readonly delivery: string | null;
  readonly seconds: number;
  readonly playing: boolean;
}

export interface PlayerBus {
  now(): PlayerNow;
  subscribe(listener: () => void): () => void;
  /** Play a delivery's recording from `from` seconds; with `to`, stop there (exactly a point's stretch). */
  play(delivery: string, from: number, to?: number | null): void;
  pause(): void;
}

export const PlayerBusContext = createContext<PlayerBus | null>(null);

const IDLE: PlayerNow = { delivery: null, seconds: 0, playing: false };
const noop = (): (() => void) => () => undefined;

export const usePlayerBus = (): PlayerBus | null => useContext(PlayerBusContext);

/** The player's state now (re-renders on every time update of the recording). */
export function usePlayerNow(): PlayerNow {
  const bus = useContext(PlayerBusContext);
  return useSyncExternalStore(bus?.subscribe.bind(bus) ?? noop, () => bus?.now() ?? IDLE, () => IDLE);
}

/** A bus over listeners, for the page that owns the `<audio>`: `set` from its events, `control` does what views ask. */
export function makePlayerBus(control: { play(delivery: string, from: number, to: number | null): void; pause(): void }): PlayerBus & { set(now: PlayerNow): void } {
  let state: PlayerNow = IDLE;
  const listeners = new Set<() => void>();
  return {
    now: () => state,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    play: (delivery, from, to = null) => control.play(delivery, from, to),
    pause: () => control.pause(),
    set(next) {
      if (next.delivery === state.delivery && next.playing === state.playing && Math.abs(next.seconds - state.seconds) < 0.05) return;
      state = next;
      for (const l of listeners) l();
    }
  };
}
