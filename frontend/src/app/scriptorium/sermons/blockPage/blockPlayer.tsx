/**
 * THE PLAYER OF A BLOCK'S PAGE (2026-12-23) — the block page shows deliveries of many sermons, so it holds its own player
 * (the C56 `SermonPlayer` for the delivery last asked for) and its own `PlayerBus`: a cell of the usage table asks
 * `play(delivery, from, to)`; the bus chooses that delivery, jumps to `from` and stops at `to` — exactly the point's stretch —
 * unless the listener moved away from the stretch by hand. Cells read `usePlayerNow` to mark what is playing.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { EntryData, LibEntry } from '../../../library/libraryKinds';
import { makePlayerBus, type PlayerBus, type PlayerNow } from '../playerBus';
import { usePlayer, type PlayerHandle } from '../SermonPlayer';

const EMPTY: EntryData = {};

export interface BlockPlayer {
  readonly bus: PlayerBus;
  /** The delivery in the player, or `null` (nothing asked yet, or closed). */
  readonly delivery: LibEntry | null;
  /** The stretch last asked for (for the bar's words). */
  readonly asked: { readonly path: string; readonly from: number; readonly to: number | null } | null;
  readonly player: PlayerHandle;
  readonly onTime: (seconds: number) => void;
  /** `false`: the delivery has nothing to jump in (no file, no link with a time). */
  readonly playable: boolean;
  readonly close: () => void;
  /** Ask for a stretch and say which point it is (the bar shows it). */
  readonly playPoint: (delivery: string, path: string, from: number, to: number | null) => void;
}

export function useBlockPlayer(deliveries: ReadonlyMap<string, LibEntry>): BlockPlayer {
  const [chosen, setChosen] = useState<string | null>(null);
  const [asked, setAsked] = useState<BlockPlayer['asked']>(null);
  const [playable, setPlayable] = useState(true);
  const delivery = chosen === null ? null : deliveries.get(chosen) ?? null;
  const player = usePlayer(delivery?.data ?? EMPTY);
  const live = useRef({ player, delivery: delivery?.id ?? null });
  live.current = { player, delivery: delivery?.id ?? null };
  const stretch = useRef<{ from: number; to: number | null; reached: boolean } | null>(null);
  const pending = useRef<number | null>(null);

  const bus: PlayerBus & { set(now: PlayerNow): void } = useMemo(() => makePlayerBus({
    play(id, from, to) {
      stretch.current = { from, to, reached: false };
      if (id !== live.current.delivery) { pending.current = from; setChosen(id); return; }
      setPlayable(live.current.player.seek(from));
    },
    pause() { live.current.player.media.current?.pause(); },
    /* a building block has no boards: only the first place is played */
    playAll(pieces, at) { const p = pieces[at]; if (p !== undefined) bus.play(p.delivery, p.from, p.to); }
  }), []);

  useEffect(() => { bus.set({ delivery: delivery?.id ?? null, seconds: 0, playing: false }); }, [bus, delivery?.id]);
  /* the delivery asked for is in the player now: jump */
  useEffect(() => {
    if (pending.current === null || delivery === null) return;
    const from = pending.current;
    pending.current = null;
    setPlayable(player.seek(from));
  }, [delivery, player]);

  const onTime = useCallback((seconds: number) => {
    const el = live.current.player.media.current;
    const st = stretch.current;
    if (st !== null) {
      const inside = seconds >= st.from - 1.5 && (st.to === null || seconds <= st.to + 1.5);
      if (inside && !st.reached) st.reached = true;
      if (st.reached && st.to !== null && seconds >= st.to && seconds <= st.to + 1.5) { stretch.current = null; el?.pause(); }
      else if (st.reached && !inside) stretch.current = null;
    }
    bus.set({ delivery: live.current.delivery, seconds, playing: el !== null && !el.paused });
  }, [bus]);

  const close = useCallback(() => {
    live.current.player.media.current?.pause();
    stretch.current = null;
    setChosen(null);
    setAsked(null);
  }, []);

  const playPoint = useCallback((id: string, path: string, from: number, to: number | null) => {
    setAsked({ path, from, to });
    bus.play(id, from, to);
  }, [bus]);

  return { bus, delivery, asked, player, onTime, playable, close, playPoint };
}
