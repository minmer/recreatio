/**
 * 2026-12-26 (owner: "directly after fulfilling one thing … the animation should be a small firework to show the victory") — RULE W10:
 * where something was just finished on the map, twelve small dots fly apart once and fade (`ui/moves.css` `.mo-burst`, 700 ms). Nothing
 * waits for it, it takes no pointer, screen readers do not hear it (the strip says what was done). Reduced motion and off: none.
 */

import { useEffect, useRef } from 'react';

import { BurstDots } from '../../ui/Burst';
import './worldmap.css';

/** `at`: where the thing stands now (viewport px) — the burst stays with it while the camera still moves. */
export interface Burst { readonly id: number; readonly at: () => { readonly x: number; readonly y: number } }
export const BURST_MS = 900;
export { burstsWanted } from '../../ui/Burst';

function One({ burst }: { burst: Burst }) {
  const el = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    let raf = 0;
    const place = () => {
      const p = burst.at();
      if (el.current !== null) { el.current.style.left = `${Math.round(p.x)}px`; el.current.style.top = `${Math.round(p.y)}px`; }
      raf = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(raf);
  }, [burst]);
  return <BurstDots at={el} />;
}

/** Each burst where its thing stands on the screen. */
export function Fireworks({ bursts }: { bursts: readonly Burst[] }) {
  if (bursts.length === 0) return null;
  return (
    <div className="cg-wm-flights" aria-hidden="true" data-world-fireworks={bursts.length}>
      {bursts.map((b) => <One key={b.id} burst={b} />)}
    </div>
  );
}
