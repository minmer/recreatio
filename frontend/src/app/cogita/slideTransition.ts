/**
 * 2026-11-26 — WIE EINE FOLIE KOMMT ("transition" am Schritt, sonst am Ablauf; `slideGraphics.ts`, `FlowPlayer.tsx`). Ohne
 * Abhängigkeiten (der Ablauf liest es, ohne die Bewegungen zu laden).
 * <code>
 *   fade    der Text blendet sich ein (Vorgabe)
 *   slide   der Text kommt von rechts
 *   zoom    der Text wächst aus der Mitte
 *   none    sofort
 * </code>
 * Bei „weniger Bewegung" (Wygląd) immer sofort.
 */

export const SLIDE_TRANSITIONS = ['fade', 'slide', 'zoom', 'none'] as const;
export type SlideTransition = (typeof SLIDE_TRANSITIONS)[number];

const ALIAS: Readonly<Record<string, SlideTransition>> = {
  fade: 'fade', blend: 'fade', przenikanie: 'fade', blende: 'fade', einblenden: 'fade',
  slide: 'slide', przesuniecie: 'slide', 'przesunięcie': 'slide', schieben: 'slide', // i18n-ignore
  zoom: 'zoom', powiekszenie: 'zoom', 'powiększenie': 'zoom', // i18n-ignore
  none: 'none', brak: 'none', keiner: 'none', ohne: 'none'
};

/** Ein Übergang gelesen — `null`: keiner angegeben (oder ein unbekannter; der Import warnt). */
export function readTransition(v: unknown): SlideTransition | null {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return s === '' ? null : ALIAS[s] ?? null;
}

/*
  2026-12-06 — WHERE A STEP'S DRAWING STANDS on a narrow screen (a phone): "drawingAt" in the step's "config" — "below" the whole
  text (default, as before) or "above" it. A wide screen keeps text left, drawing right (`SlideDrawing.tsx`).
*/
export const DRAWING_AT = ['above', 'below'] as const;
export type DrawingAt = (typeof DRAWING_AT)[number];

/** The step's "drawingAt" — `null` when it is set to something unknown (the import warns; the player takes "below"). */
export function readDrawingAt(v: unknown): DrawingAt | null {
  if (v === undefined || v === null || v === '') return 'below';
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return (DRAWING_AT as readonly string[]).includes(s) ? s as DrawingAt : null;
}
