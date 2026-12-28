/**
 * 2026-12-28 (owner) — CROSSING OUT AN OPTION of a "many" question: the learner holds it (or right-clicks it, or presses Delete or X on
 * it) and it stands struck through. Only a note for the one who thinks: it is never sent, stored or graded, and nobody has to use it.
 * <code>
 *   hold            HOLD_MS without moving: crossed out, its tick is taken away; held once more: as before. The tap that ends the hold
 *                   does nothing (it would tick what was just crossed out).
 *   tap             ticks an option as always — a crossed-out one too: it is then no longer crossed out.
 *   moved, scrolled no hold: the page scrolls as always.
 * </code>
 * The one place where a hold does something in a question (otherwise: no long press) — a tap alone always answers.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';

/** How long an option is held until it is crossed out. */
export const HOLD_MS = 500;
/** So far (in pixels) a finger may wander while it holds. */
export const HOLD_SLACK = 10;

const NOTHING: ReadonlySet<number> = new Set();

/** Crossed out, or no longer. */
export const toggleOut = (was: ReadonlySet<number>, i: number): ReadonlySet<number> => (was.has(i) ? withoutOut(was, i) : new Set([...was, i]));

/** Without this one (ticked now) — the same set when it was not crossed out. */
export const withoutOut = (was: ReadonlySet<number>, i: number): ReadonlySet<number> => (was.has(i) ? new Set([...was].filter((x) => x !== i)) : was);

export interface CrossOut {
  /** The options crossed out now. */
  readonly out: ReadonlySet<number>;
  /** What the option's button takes besides `onClick`. */
  readonly holdOf: (i: number) => {
    onPointerDown: (e: PointerEvent) => void; onPointerMove: (e: PointerEvent) => void; onPointerUp: () => void; onPointerLeave: () => void;
    onPointerCancel: () => void; onContextMenu: (e: MouseEvent) => void; onKeyDown: (e: KeyboardEvent) => void;
  };
  /** First in `onClick`: `false` — this click only ended a hold. Otherwise the option is no longer crossed out. */
  readonly tapped: (i: number, e: MouseEvent) => boolean;
}

/** `question`: another one begins without crossings; `onOut`: an option was just crossed out (take its tick away). */
export function useCrossOut(question: string, onOut: (i: number) => void): CrossOut {
  const [state, setState] = useState<{ readonly question: string; readonly out: ReadonlySet<number> }>({ question, out: NOTHING });
  const out = state.question === question ? state.out : NOTHING;
  const hold = useRef<{ timer: number | null; x: number; y: number; touch: boolean; done: boolean }>({ timer: null, x: 0, y: 0, touch: false, done: false });
  const stop = () => { if (hold.current.timer !== null) { window.clearTimeout(hold.current.timer); hold.current.timer = null; } };
  useEffect(() => stop, [question]);
  const cross = (i: number) => {
    if (!out.has(i)) onOut(i);
    setState({ question, out: toggleOut(out, i) });
  };
  const latest = useRef(cross);
  latest.current = cross;
  const held = (i: number) => {
    stop();
    hold.current.done = true;
    latest.current(i);
    if (hold.current.touch) navigator.vibrate?.(12);
  };
  return {
    out,
    holdOf: (i) => ({
      onPointerDown: (e) => {
        stop();
        hold.current = { timer: null, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse', done: false };
        if (e.button === 0) hold.current.timer = window.setTimeout(() => held(i), HOLD_MS);
      },
      onPointerMove: (e) => { if (Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > HOLD_SLACK) stop(); },
      onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop,
      /* A held finger brings the browser's own menu on some phones, before or after our time: it counts as the same hold. */
      onContextMenu: (e) => { e.preventDefault(); if (!hold.current.done) held(i); },
      onKeyDown: (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || (e.key !== 'Delete' && e.key.toLowerCase() !== 'x')) return;
        e.preventDefault();
        latest.current(i);
      }
    }),
    tapped: (i, e) => {
      /* A click of the keyboard (detail 0) never ends a hold. */
      if (hold.current.done && e.detail !== 0) { hold.current.done = false; return false; }
      setState({ question, out: withoutOut(out, i) });
      return true;
    }
  };
}
