/**
 * THE ONE PLAYER OF A SERMON PAGE (2026-12-23) — the page holds one `SermonPlayer` for the chosen delivery and gives every view a
 * `PlayerBus` (`playerBus.ts`): the views read the time with `usePlayerNow`, and ask `play(delivery, from, to)`. Asking for another
 * delivery chooses it first (the page's address keeps it); with `to`, the recording stops there (exactly one point's stretch) —
 * unless the listener moved away from the stretch by hand. 2026-12-28 — several stretches (`playAll`): at the end of one the next begins, also
 * in another recording.
 */

import { useCallback, useEffect, useMemo, useRef } from 'react';

import type { EntryData, LibEntry } from '../../../library/libraryKinds';
import { makePlayerBus, type PlayedPiece, type PlayerBus } from '../playerBus';
import { hasRecording } from '../sermonModel';
import { usePlayer, type PlayerHandle } from '../SermonPlayer';

const EMPTY: EntryData = {};

export interface PageBus {
  readonly bus: PlayerBus;
  /** The delivery in the player (the chosen one, else the newest with a recording, else the newest). */
  readonly delivery: LibEntry | null;
  readonly player: PlayerHandle;
  readonly onTime: (seconds: number) => void;
  readonly onPlaying: (playing: boolean) => void;
}

/** The delivery shown when none is chosen. */
export const leadDelivery = (deliveries: readonly LibEntry[], chosen: string | null): LibEntry | null =>
  deliveries.find((d) => d.id === chosen) ?? deliveries.find(hasRecording) ?? deliveries[0] ?? null;

/** `lone`: what plays when there is no delivery (a text with its own recording). */
export function usePageBus(deliveries: readonly LibEntry[], chosen: string | null, choose: (id: string) => void, lone: EntryData = EMPTY): PageBus {
  const delivery = leadDelivery(deliveries, chosen);
  const player = usePlayer(delivery?.data ?? lone);
  const live = useRef({ player, delivery: delivery?.id ?? null, choose });
  live.current = { player, delivery: delivery?.id ?? null, choose };
  /** The stretch asked for: stop at `to`; `reached` once the time is inside it. */
  const stretch = useRef<{ from: number; to: number | null; reached: boolean } | null>(null);
  const pending = useRef<number | null>(null);
  const list = useRef<{ readonly pieces: readonly PlayedPiece[]; at: number } | null>(null);
  const begin = useRef<(id: string, from: number, to: number | null) => void>(() => undefined);
  begin.current = (id, from, to) => {
    stretch.current = { from, to, reached: false };
    if (id !== live.current.delivery) { pending.current = from; live.current.choose(id); return; }
    live.current.player.seek(from);
  };

  const bus = useMemo(() => makePlayerBus({
    play(id, from, to) { list.current = null; begin.current(id, from, to); },
    pause() { live.current.player.media.current?.pause(); },
    playAll(pieces, at) {
      const p = pieces[at];
      if (p === undefined) return;
      list.current = { pieces, at };
      begin.current(p.delivery, p.from, p.to);
    }
  }), []);

  /* another delivery in the player: the bus says so; a stretch asked for it starts now */
  useEffect(() => { bus.set({ delivery: delivery?.id ?? null, seconds: 0, playing: false }); }, [bus, delivery?.id]);
  useEffect(() => {
    if (pending.current === null || delivery === null) return;
    const from = pending.current;
    pending.current = null;
    player.seek(from);
  }, [delivery, player]);

  const onTime = useCallback((seconds: number) => {
    const el = live.current.player.media.current;
    const st = stretch.current;
    if (st !== null) {
      const inside = seconds >= st.from - 1.5 && (st.to === null || seconds <= st.to + 1.5);
      if (inside && !st.reached) st.reached = true;
      if (st.reached && st.to !== null && seconds >= st.to && seconds <= st.to + 1.5) {
        const l = list.current;
        const next = l?.pieces[l.at + 1];
        stretch.current = null;
        if (l !== null && next !== undefined) { l.at += 1; begin.current(next.delivery, next.from, next.to); } else { list.current = null; el?.pause(); }
      } else if (st.reached && !inside) { stretch.current = null; list.current = null; }
    }
    bus.set({ delivery: live.current.delivery, seconds, playing: el !== null && !el.paused, ...(list.current === null ? {} : { piece: list.current.at }) });
  }, [bus]);
  const onPlaying = useCallback((playing: boolean) => {
    const el = live.current.player.media.current;
    bus.set({ delivery: live.current.delivery, seconds: el?.currentTime ?? bus.now().seconds, playing, ...(list.current === null ? {} : { piece: list.current.at }) });
  }, [bus]);

  return { bus, delivery, player, onTime, onPlaying };
}
