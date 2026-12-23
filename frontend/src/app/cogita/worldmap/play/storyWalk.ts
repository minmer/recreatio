/**
 * 2026-12-23 (STORY, documentation/cogita-workspaces/WORKBENCH-ORDER.md C.3, C.5, C.6) — THE PLACES PLAY IN THE MAP, pure (no React, no
 * DOM: `scripts/app-world-story-check.mjs` runs it in node; WorldLandscape follows it).
 * <code>
 *   scene     where a step of a story (or an item of a lesson) stands: the first thing of the map its links name — a laboratory (its
 *             worksheet named in the step's "links") or a tower (a slide's "about", the step's "links"); a step that names nothing
 *             stands where the one before stood
 *   leg       from one scene's place to the next: the scene gives way into her (STEP_MS), the camera travels with her (≤ TRAVEL_MS), the
 *             next scene grows out of its tower (STEP_MS); reduced motion: two soft changes and a cut; off: none — a tap ends it at once
 *   defence   a review goes tower by tower: the due questions grouped by their tower, the towers in the order of the map (what is
 *             learnt first comes first); questions of no tower are asked last, where one stands
 *   road      a path is played on its road: it grows out of its road, and when it ends one stands at its tower
 * </code>
 */

import type { Links } from '../../layers/layers';
import { SOFT_MS, STEP_MS, TRAVEL_MS, type MotionLevel } from '../../../ui/stage/stageModel';

/** Where a scene stands on the map. */
export interface ScenePlace { readonly kind: 'tower' | 'lab'; readonly id: string }

/** The place a step's links name first (a laboratory or a tower of this map), or null. */
export function sceneOf(links: Links | undefined, isTower: (id: string) => boolean, isLab: (id: string) => boolean): ScenePlace | null {
  for (const id of links?.towers ?? []) {
    if (isLab(id)) return { kind: 'lab', id };
    if (isTower(id)) return { kind: 'tower', id };
  }
  return null;
}

/** Every step's place along the steps as they are walked; a step without its own place keeps the one before it. */
export function scenesAlong(steps: readonly string[], linksOf: (step: string) => Links | undefined, isTower: (id: string) => boolean, isLab: (id: string) => boolean): (ScenePlace | null)[] {
  let at: ScenePlace | null = null;
  return steps.map((s) => { const p = sceneOf(linksOf(s), isTower, isLab); if (p !== null) at = p; return at; });
}

export const samePlace = (a: ScenePlace | null, b: ScenePlace | null): boolean => (a === null || b === null ? a === b : a.kind === b.kind && a.id === b.id);

/** The parts of one leg (ms): the scene giving way, the travel with her, the next scene growing; `soft`: changes of picture only. */
export interface LegTiming { readonly out: number; readonly travel: number; readonly in: number; readonly soft: boolean }

/** How a leg moves by the motion setting; `flightMs`: what the camera's flight takes (the 3D map says it; never more than TRAVEL_MS). */
export function legTiming(motion: MotionLevel, flightMs: number = TRAVEL_MS): LegTiming {
  if (motion === 'off') return { out: 0, travel: 0, in: 0, soft: false };
  if (motion === 'reduced') return { out: SOFT_MS, travel: 0, in: SOFT_MS, soft: true };
  return { out: STEP_MS, travel: Math.max(0, Math.min(TRAVEL_MS, flightMs)), in: STEP_MS, soft: false };
}

export const legMs = (t: LegTiming): number => t.out + t.travel + t.in;

export type LegPhase = 'out' | 'travel' | 'in' | 'done';

/** Where a leg begun at `t0` is at `now`; a tap at `tapAt` (after `t0`) ends it there. */
export function legPhase(t: LegTiming, t0: number, now: number, tapAt: number | null = null): LegPhase {
  if (tapAt !== null && tapAt >= t0 && now >= tapAt) return 'done';
  const d = now - t0;
  if (d < t.out) return 'out';
  if (d < t.out + t.travel) return 'travel';
  if (d < legMs(t)) return 'in';
  return 'done';
}

/** One tower of a defence and the questions asked there. `tower` null: the questions of no tower (asked last, without travelling). */
export interface DefenceStop { readonly tower: string | null; readonly cards: readonly string[] }

/** A review tower by tower (C.3: "Defence" — the colour comes back where it happens). */
export function defenceOrder(cards: readonly string[], towerOf: (card: string) => string | undefined, order: readonly string[]): DefenceStop[] {
  const by = new Map<string, string[]>();
  const loose: string[] = [];
  for (const k of cards) {
    const p = towerOf(k);
    if (p === undefined) { loose.push(k); continue; }
    const l = by.get(p);
    if (l === undefined) by.set(p, [k]); else l.push(k);
  }
  const rank = new Map(order.map((id, i) => [id, i] as const));
  const stops: DefenceStop[] = [...by].sort((a, b) => (rank.get(a[0]) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b[0]) ?? Number.MAX_SAFE_INTEGER) || (a[0] < b[0] ? -1 : 1))
    .map(([tower, cs]) => ({ tower, cards: cs }));
  return loose.length === 0 ? stops : [...stops, { tower: null, cards: loose }];
}

/** Where one stands when a path has ended: at its tower (C.3: "the road is open, one stands at its tower"). */
export const pathEnd = (section: { readonly to: string }): ScenePlace => ({ kind: 'tower', id: section.to });
