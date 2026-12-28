/**
 * WHAT IS SHOWN GOES TO WHERE IT SHOULD BE (2026-12-28) — by the way of `walk.ts`: out to the nearest common board, a short rest, the thing we
 * go into is marked, in. The clock of the recording brings its own way, one level after another: that is shown as it comes. Everything that
 * leads farther (‹ ›, a place on the line, back to the sermon, a board from the box of a card) is walked here with timers.
 */

import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import { oneLeg, sameTrail, wayOf, type Step } from '../../../scriptorium/sermons/passages/walk';
import { motionLevel } from '../../../ui/motion';

interface Now { readonly key: string; readonly trail: readonly Step[]; /** On the way: what is marked. */ readonly mark: readonly string[] | null }
const NOTHING: readonly string[] = [];
export interface Going { readonly trail: readonly Step[]; readonly mark: readonly string[] | null; /** A second press: at once there. */ readonly finish: () => void }

/** `whole`: also a single level is walked with its mark (by hand); else it is only the movement itself (a tap, the clock). */
export function useWay(wanted: readonly Step[], whole: boolean): Going {
  const key = wanted.map((s) => s.board).join('/');
  const [now, setNow] = useState<Now>({ key, trail: wanted, mark: null });
  const last = useRef(now); last.current = now;
  const goal = useRef(wanted); goal.current = wanted;
  const timers = useRef<number[]>([]);
  const stop = useCallback(() => { timers.current.forEach((x) => window.clearTimeout(x)); timers.current = []; }, []);
  const arrive = useCallback(() => { stop(); const to = goal.current; setNow({ key: to.map((s) => s.board).join('/'), trail: to, mark: null }); }, [stop]);
  useLayoutEffect(() => {
    const from = last.current.trail;
    const to = goal.current;
    if (last.current.key === key && last.current.mark === null) return stop;
    if (from.length === 0 || to.length === 0 || motionLevel() !== 'full' || sameTrail(from, to) || (!whole && oneLeg(from, to))) { arrive(); return stop; }
    const way = wayOf(from, to);
    stop();
    timers.current = [...way.moves.map((m) => window.setTimeout(() => setNow({ key, trail: m.trail, mark: m.mark }), m.after * 1000)), window.setTimeout(arrive, way.seconds * 1000)];
    return stop;
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { trail: now.trail, mark: now.key === key ? now.mark : NOTHING, finish: arrive };
}
