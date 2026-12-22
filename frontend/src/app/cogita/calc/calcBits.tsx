/**
 * 2026-12-22 — SMALL PIECES SHARED BY THE CALCULATOR'S HOST AND ITS SCREEN: the hub read by React, the drag of a result (sensors that
 * never fight scrolling, lit targets, the target under the finger takes it), the icon.
 */

import { useSyncExternalStore } from 'react';
import { MouseSensor, TouchSensor, useSensor, useSensors, type DragStartEvent } from '@dnd-kit/core';

import { calcHub, type CalcPayload, type HubView } from './calcHub';

export const useCalcHub = (): HubView => useSyncExternalStore(calcHub.subscribe, calcHub.view, calcHub.view);

/** Where the pointer is during a drag — tracked on the window: the strip may scroll under a dragged result (dnd-kit's delta then follows the strip, not the finger). */
let pointer: { x: number; y: number } | null = null;
const track = (e: Event): void => {
  const p = 'touches' in e ? (e as TouchEvent).touches[0] : (e as PointerEvent);
  if (p !== undefined) pointer = { x: p.clientX, y: p.clientY };
};
function follow(on: boolean, start: Event | null): void {
  pointer = null;
  if (start !== null) track(start);
  for (const kind of ['pointermove', 'touchmove', 'mousemove'] as const) {
    if (on) window.addEventListener(kind, track, { capture: true, passive: true }); else window.removeEventListener(kind, track, { capture: true });
  }
}

let lit: Element | null = null;
function light(at: { x: number; y: number } | null): void {
  const hit = at === null ? null : document.elementFromPoint(at.x, at.y)?.closest('[data-calc-drop]') ?? null;
  if (hit === lit) return;
  lit?.classList.remove('is-calc-over');
  hit?.classList.add('is-calc-over');
  lit = hit;
}

/** Sensors that never fight the strip's scrolling: a mouse moves a little first, a finger rests a moment on the value first. */
export function useCalcSensors() {
  return useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 5 } }), useSensor(TouchSensor, { activationConstraint: { delay: 160, tolerance: 8 } }));
}

/** One drag of a result or a number: lit targets while it moves, the target under the finger takes it at the end. */
export function useCalcDragEvents(payloadOf: (id: string) => CalcPayload | null) {
  const stop = (): void => { calcHub.setDragging(false); document.body.classList.remove('calc-dragging'); light(null); follow(false, null); };
  return {
    onDragStart: (e: DragStartEvent) => { follow(true, e.activatorEvent); calcHub.setDragging(true); document.body.classList.add('calc-dragging'); },
    onDragMove: () => light(pointer),
    onDragCancel: stop,
    onDragEnd: (e: { readonly active: { readonly id: string | number } }) => {
      const at = pointer;
      stop();
      const what = payloadOf(String(e.active.id));
      if (at !== null && what !== null) calcHub.dropAt(at.x, at.y, what);
    }
  };
}

export function CalcIcon() {
  return (
    <svg className="calc-icon" viewBox="0 0 20 20" aria-hidden="true">
      <rect x="4" y="2.5" width="12" height="15" rx="2" />
      <path d="M6.5 5.5h7M7 9.5h1M10 9.5h1M13 9.5h.5M7 12.5h1M10 12.5h1M7 15h1M10 15h1M13 12v3" />
    </svg>
  );
}

