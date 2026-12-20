/**
 * 2026-12-20 — WHAT THE PANEL OF A SCENE ASKS THE DRAWING TO DO (`SceneTools.tsx` → `LiveDrawing.tsx`), what the learner holds
 * to lay it down, and how the parts of the panel hear of new values.
 */

import { useEffect, useReducer, type MutableRefObject } from 'react';

import { toNum } from '../expr';
import type { World } from '../liveWorld';
import type { Thing } from '../liveThings';

export type SceneTool =
  | { readonly type: 'deed'; readonly name: string; readonly a: string; readonly b: string | null; readonly value: number | null }
  | { readonly type: 'turn' | 'toBox' | 'renew'; readonly id: string }
  | { readonly type: 'put'; readonly id: string; readonly place: string }
  | { readonly type: 'write'; readonly id: string; readonly name: string; readonly said: string }
  | { readonly type: 'check' | 'run' | 'step' | 'begin' }
  | { readonly type: 'pace'; readonly pace: number };

/** What is held: a name card ("card:k1"), a part of the box ("part:0"), a thing lying in the box ("tray:k3"). */
export type Held = string | null;
export const heldOf = (held: Held): { readonly what: 'card' | 'part' | 'tray'; readonly id: string } | null => {
  const at = held === null ? -1 : held.indexOf(':');
  return at < 0 ? null : { what: held!.slice(0, at) as 'card' | 'part' | 'tray', id: held!.slice(at + 1) };
};

/** Everybody who wants to know when values changed. */
export type Listeners = MutableRefObject<Set<() => void>>;

/** Drawn again when values change — at most every `ms`. */
export function useFresh(listeners: Listeners, ms = 180): void {
  const [, force] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    let last = 0;
    let timer = 0;
    const heard = () => {
      const now = Date.now();
      if (now - last > ms) { last = now; force(); return; }
      if (timer === 0) timer = window.setTimeout(() => { timer = 0; last = Date.now(); force(); }, ms);
    };
    const all = listeners.current;
    all.add(heard);
    return () => { all.delete(heard); if (timer !== 0) window.clearTimeout(timer); };
  }, [listeners, ms]);
}

/** THE PART AT A POINT that the moving one does something with (what is poured, dripped, held to it) — `null`: none. */
export function partnerAt(world: World, x: number, y: number, moving: Thing): Thing | null {
  const scene = world.scene;
  if (scene === null || world.actions === null || !world.actions.any) return null;
  const hit = scene.elements().filter((t) => {
    const [w, h] = scene.sizeOf(t);
    return t !== moving && Math.abs(x - toNum(t.env.x)) <= w / 2 && Math.abs(y - toNum(t.env.y)) <= h / 2;
  });
  return hit.length === 0 ? null : world.actions.partners(moving).find((t) => hit.includes(t)) ?? null;
}

/** THE PLACE AT A POINT of the world that takes this kind of thing — the smallest one there (`null`: none). */
export function placeAt(world: World, x: number, y: number, kind: string, moving: Thing | null): Thing | null {
  const scene = world.scene;
  if (scene === null) return null;
  let best: Thing | null = null;
  let size = Infinity;
  for (const t of scene.elements()) {
    const slot = scene.sceneOf(t)?.slot ?? null;
    if (slot === null || t === moving || t.lock === true || (slot.accepts.length > 0 && !slot.accepts.includes(kind))) continue;
    const [w, h] = scene.sizeOf(t);
    /* Room for a finger: a small place is hit a little beside it too. */
    const pad = Math.max(0, scene.fontSize() * 1.2 - Math.min(w, h) / 2);
    if (Math.abs(x - toNum(t.env.x)) > w / 2 + pad || Math.abs(y - toNum(t.env.y)) > h / 2 + pad) continue;
    if (moving !== null && !world.canPut(moving, t)) continue;
    if (w * h < size) { size = w * h; best = t; }
  }
  return best;
}
