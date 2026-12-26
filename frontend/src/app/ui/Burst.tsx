/**
 * 2026-12-26 (rule W10) — THE SMALL FIREWORK: twelve dots that fly apart once and fade where something was just finished — on the map
 * (`cogita/worldmap/Firework.tsx`) and on the sign of a finished task of a laboratory (`cogita/worksheet/bench/DoneRise.tsx`). Nothing
 * waits for it, it takes no pointer, screen readers do not hear it (the words beside it say what was done). Reduced motion and off: none.
 */

import type { Ref } from 'react';

import { motionLevel } from './motion';
import './burst.css';

const DOTS = [...Array(12).keys()];

export const burstsWanted = (): boolean => motionLevel() === 'full';

export function BurstDots({ at }: { readonly at?: Ref<HTMLSpanElement> }) {
  return (
    <span className="wk-burst" ref={at} aria-hidden="true">
      {DOTS.map((i) => <i key={i} ref={(x) => { x?.style.setProperty('--i', String(i)); }}><b className="mo-burst" /></i>)}
    </span>
  );
}
