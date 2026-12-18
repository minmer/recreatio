/**
 * 2026-12-18 (Part C4.8) — A QUESTION POINTS TO A NAMED SCENE: `"drawing": "@name"` or `{ "graphic": "@name", "add", "change", "hide", "set" }`
 * (the same words as a slide, `slideGraphics.ts`) in a question of any form. The name is a base graphic (`graphics`); the
 * question is then built, graded and checked with the scene's drawing — one scene for a slide, a question and the explanation.
 * A self-contained drawing (an object, or JSON text) is never touched.
 * Resolution: when the card is built (`cards.ts`, through `GenWorld.graphic`), in the import check (the imported document's own
 * graphics first, then the library's). A name nobody knows leaves the question as written (no drawing → no card) and is warned.
 */

import { isObject } from '../core/jsonKit';
import { composeGraphic } from './slideGraphics';

export type GraphicLookup = (ref: string) => { readonly id: string; readonly drawing: Record<string, unknown> } | null;

/** The named scene a question's `drawing` points to (`null`: none, or a self-contained drawing). */
export function questionGraphicRef(drawing: unknown): string | null {
  if (isObject(drawing)) return typeof drawing.graphic === 'string' && drawing.graphic.trim() !== '' ? drawing.graphic.trim() : null;
  return typeof drawing === 'string' && drawing.trim().startsWith('@') ? drawing.trim() : null;
}

/** The question's data with `drawing` replaced by the named scene's drawing (composed with `add`, `change`, …) — as written when not a name or unknown. */
export function resolveQuestionGraphic<T extends Readonly<Record<string, unknown>>>(data: T, lookup: GraphicLookup | undefined): T {
  const ref = questionGraphicRef(data.drawing);
  if (ref === null || lookup === undefined) return data;
  const hit = lookup(ref);
  if (hit === null) return data;
  const drawing = isObject(data.drawing) ? composeGraphic(hit.drawing, data.drawing as Record<string, unknown>) : hit.drawing;
  return { ...data, drawing };
}

/** A lookup over graphic documents of an import plan (their name, `_ref` or id), then `fallback` (the library's). */
export function planGraphicLookup(docs: readonly { readonly id: string; readonly kind: string; readonly data: Readonly<Record<string, unknown>> }[] | undefined, fallback?: GraphicLookup): GraphicLookup {
  const list = (docs ?? []).filter((d) => d.kind === 'graphic');
  return (ref) => {
    const r = ref.trim();
    const bare = (r.startsWith('@') ? r.slice(1) : r).toLowerCase();
    const hit = list.find((d) => d.id === r || String(d.data._ref ?? '').toLowerCase() === bare || String(d.data.ref ?? '').replace(/^@/, '').toLowerCase() === bare || String(d.data.name ?? '').trim().toLowerCase() === bare);
    if (hit !== undefined) {
      let d = hit.data.drawing;
      if (typeof d === 'string') { try { d = JSON.parse(d) as unknown; } catch { d = null; } }
      if (isObject(d)) return { id: hit.id, drawing: d as Record<string, unknown> };
    }
    return fallback === undefined ? null : fallback(r);
  };
}
