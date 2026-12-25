/**
 * 2026-12-22 — THE ONE STAGE, PURE (documentation/cogita-workspaces/WORKBENCH-ORDER.md C.3–C.5): what Back does, how long a change
 * of place moves and in which way, what the header says, how a place is written as an address. No React, no DOM: the checks
 * (`scripts/app-world-stage-check.mjs`) run it in node, the stage (`stageStore.ts`) follows it in the browser.
 *
 * <code>
 *   trail     the places from the outermost to the one shown (map → tower, map → lab → detour to a tower …); one stage, one trail
 *   Back      ‹, Esc and the browser's Back are the same step: an open panel of the shown place first, then the place itself (one
 *             step outwards in the world), and only from the map (or a place with nothing around it) out of the world
 *   motion    in and out ≈ 400 ms growing from the touched thing, travelling between towers ≈ 1.2 s; reduced: a soft change of
 *             picture; off: none; contest and class: never a flight (a soft change, time counts there)
 * </code>
 */

import type { PlaceKind } from './placeTypes';

/** One place on the stage, as the model sees it. */
export interface TrailPlace {
  readonly key: string;
  readonly kind: PlaceKind;
  readonly name: string;
  readonly address: string;
  /** The address of the place it lies in (null: the world itself). */
  readonly inside: string | null;
  /** Panels of this place that Back closes first (newest last). */
  readonly panels: readonly string[];
}

export type BackStep =
  | { readonly do: 'panel'; readonly key: string; readonly panel: string }
  | { readonly do: 'leave'; readonly key: string; readonly to: string | null }
  | { readonly do: 'leaveWorld'; readonly key: string }
  | { readonly do: 'none' };

/**
 * ONE step outwards: the newest panel of the shown place; else the shown place (to the one under it); the map at the bottom (or a
 * place opened by its address that has nothing under it AND lies nowhere) leaves the world. Never two steps.
 */
export function backStepOf(trail: readonly TrailPlace[]): BackStep {
  const top = trail[trail.length - 1];
  if (top === undefined) return { do: 'none' };
  const panel = top.panels[top.panels.length - 1];
  if (panel !== undefined) return { do: 'panel', key: top.key, panel };
  const under = trail[trail.length - 2];
  if (under !== undefined) return { do: 'leave', key: top.key, to: under.key };
  /* The bottom place: the map leaves the world; any other place goes to where it lies (its `inside`), else out. */
  if (top.kind === 'map' || top.inside === null) return { do: 'leaveWorld', key: top.key };
  return { do: 'leave', key: top.key, to: null };
}

/** The trail after one Back (the panel closed, or the top place gone). */
export function afterBack(trail: readonly TrailPlace[]): readonly TrailPlace[] {
  const step = backStepOf(trail);
  if (step.do === 'none') return trail;
  if (step.do === 'panel') return trail.map((p) => (p.key === step.key ? { ...p, panels: p.panels.slice(0, -1) } : p));
  return trail.slice(0, -1);
}

export type MotionLevel = 'full' | 'reduced' | 'off';
export type ChangeKind = 'enter' | 'leave' | 'travel';
export type ChangeStyle = 'grow' | 'approach' | 'fade' | 'none';

export interface Change {
  readonly ms: number;
  readonly style: ChangeStyle;
}

/** In and out (C.5.4: up to about 400 ms). */
export const STEP_MS = 380;
/** Travelling between two towers (C.5.4: up to about 1.2 s). */
export const TRAVEL_MS = 1150;
/** The calm approach to a laboratory's building before the bench grows (C.8, L6) — then the bench opens in STEP_MS. */
export const APPROACH_MS = 900;
/** A soft change of picture (reduced motion; contest and class). */
export const SOFT_MS = 180;
/** The new place waits at most this long for its first picture; then it shows (the old one stays until then — never an empty screen). */
export const READY_WAIT_MS = 6000;

/** No flights where time counts (C.3: contest and class "at once, without flights"). */
const NO_FLIGHT: ReadonlySet<PlaceKind> = new Set<PlaceKind>(['contest', 'class']);

/**
 * How a change of place moves. `approach` (only into a laboratory, only with full motion and the setting on): the camera goes calmly
 * closer, then the bench grows — the setting `soft` makes it the soft change (L6: one setting, no rebuild).
 */
export function changeOf(kind: ChangeKind, motion: MotionLevel, place: PlaceKind, opts: { readonly from?: boolean; readonly labApproach?: 'approach' | 'soft'; readonly camera?: boolean } = {}): Change {
  if (motion === 'off') return { ms: 0, style: 'none' };
  if (motion === 'reduced' || NO_FLIGHT.has(place)) return { ms: SOFT_MS, style: 'fade' };
  if (kind === 'travel') return { ms: TRAVEL_MS, style: 'grow' };
  /* 2026-12-23 (STORY, C.3/C.6: "I touch her. The camera goes down to her"; a path is walked on its road) — the camera goes there first. */
  if ((place === 'story' || place === 'lesson' || place === 'path') && kind === 'enter' && opts.camera === true) return { ms: APPROACH_MS + STEP_MS, style: 'approach' };
  if (place === 'lab' && kind === 'enter') return (opts.labApproach ?? 'approach') === 'approach' ? { ms: APPROACH_MS + STEP_MS, style: 'approach' } : { ms: SOFT_MS * 2, style: 'fade' };
  return { ms: STEP_MS, style: opts.from === false ? 'fade' : 'grow' };
}

/** A rectangle in viewport px. */
export interface Rect { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

/**
 * Where the growing place starts: the touched thing, never less than a small square around a point (a tap), and always inside the
 * stage. The clip of the place goes from this box to the whole stage (and back when it is left): the content is never scaled.
 */
export function growFrom(from: Rect | { readonly x: number; readonly y: number } | null, stage: Rect): Rect | null {
  if (from === null) return null;
  const MIN = 44;
  const r: Rect = 'w' in from ? from : { x: from.x - MIN / 2, y: from.y - MIN / 2, w: MIN, h: MIN };
  const w = Math.max(MIN, Math.min(r.w, stage.w));
  const h = Math.max(MIN, Math.min(r.h, stage.h));
  const x = Math.min(Math.max(stage.x, r.x + (r.w - w) / 2), stage.x + stage.w - w);
  const y = Math.min(Math.max(stage.y, r.y + (r.h - h) / 2), stage.y + stage.h - h);
  return { x, y, w, h };
}

/** The clip (`inset(top right bottom left)`) of a box inside the stage, in px. */
export function insetOf(box: Rect, stage: Rect): readonly [number, number, number, number] {
  const px = (v: number): number => Math.max(0, Math.round(v));
  return [px(box.y - stage.y), px(stage.x + stage.w - (box.x + box.w)), px(stage.y + stage.h - (box.y + box.h)), px(box.x - stage.x)];
}

/** What the header says under the name: the kind of the place and where it lies ("Laboratory · Current and voltage"). */
export function whereOf(trail: readonly TrailPlace[], index: number, kindWord: (k: PlaceKind) => string, insideName?: string | null): string {
  const p = trail[index];
  if (p === undefined) return '';
  const under = trail[index - 1];
  const around = under?.name ?? insideName ?? null;
  const kind = kindWord(p.kind);
  return around === null || around === '' ? kind : `${kind} · ${around}`;
}

/* -- Addresses ------------------------------------------------------------------------------------------------------------------ */

/** The words of the world's own address (`…/swiat[/<view>]/<word>/<id>`): a thing in the world the map opens at. */
export const WORLD_WORDS = { tower: 'wieza', lab: 'laboratorium', story: 'opowiesc', lesson: 'lekcja', path: 'droga' } as const;
export type WorldThing = keyof typeof WORLD_WORDS;
/** After the id: the thing is only shown where it lies on the map (the way back from a place opened by its own address). */
export const MAP_WORD = 'mapa';
/** The Nauka tabs whose things lie in the world. */
const ROUTE_THING: Readonly<Record<string, WorldThing>> = { odcinki: 'story', arkusze: 'lab', zajecia: 'lesson' };

/** A thing opened by its own address (`#/…/arkusze/<id>`): the address of where it lies in the world (`#/…/swiat/laboratorium/<id>/mapa`). */
export function worldPlaceOf(hash: string): string | null {
  const m = /^(#\/.*?)\/(odcinki|arkusze|zajecia)\/([^/?#]+)/.exec(hash);
  if (m === null) return null;
  const kind = ROUTE_THING[m[2]!];
  return kind === undefined ? null : `${m[1]}/swiat/${WORLD_WORDS[kind]}/${m[3]}/${MAP_WORD}`;
}

/** A thing of the world written in the address of the map: where ‹ leads from a place opened by its own address. */
export interface WorldFocus { readonly kind: WorldThing; readonly id: string; /** Only shown on the map (`…/<id>/mapa`: where it lies), not entered. */ readonly show?: boolean }

/** The trail of the world screen (`swiat`, after the tab): the view (if any) and the thing the map opens at. */
export function readWorldTrail(trail: readonly string[]): { readonly view: string | null; readonly focus: WorldFocus | null } {
  const words = Object.entries(WORLD_WORDS) as [WorldThing, string][];
  const kindAt = (i: number): WorldThing | null => words.find(([, w]) => w === trail[i])?.[0] ?? null;
  const k0 = kindAt(0);
  const at = (kind: WorldThing, id: string | undefined, next: string | undefined): WorldFocus | null => (id === undefined || id === '' ? null : { kind, id, ...(next === MAP_WORD ? { show: true } : {}) });
  if (k0 !== null) return { view: null, focus: at(k0, trail[1], trail[2]) };
  const view = trail[0] === undefined || trail[0] === '' ? null : trail[0];
  const k1 = kindAt(1);
  return { view, focus: k1 === null ? null : at(k1, trail[2], trail[3]) };
}

/** The tail of the world screen's address for a view and a thing in it (without the tab `swiat`). */
export function worldTrail(view: string | null, focus: WorldFocus | null): string[] {
  return [...(view === null ? [] : [view]), ...(focus === null ? [] : [WORLD_WORDS[focus.kind], focus.id])];
}

/*
  2026-12-25 (Cogita package 4) — THE WAY BACK IN THE ADDRESS: a page that opens a place of the world gives its own address along as
  `?z=<address without "#/">` (the key the pages' lists use for "where I came from", `forms/entryDesk.ts`); ‹ out of the world then
  ends there (`cogita/leaveTo.ts`), and a copied address keeps the way. Only an address of this app (`#/…`) comes out of it.
*/
const BACK_KEY = 'z';

/** `hash` with the way back to `from` (another way back in it is replaced; its other keys stay). */
export function withBack(hash: string, from: string): string {
  const at = hash.indexOf('?');
  const path = at < 0 ? hash : hash.slice(0, at);
  const p = new URLSearchParams(at < 0 ? '' : hash.slice(at + 1));
  const back = from.replace(/^#?\/*/, '');
  if (back === '') p.delete(BACK_KEY); else p.set(BACK_KEY, back);
  const q = p.toString();
  return q === '' ? path : `${path}?${q}`;
}

/** The way back written in `hash` (`#/…`), or null. */
export function backOf(hash: string): string | null {
  const at = hash.indexOf('?');
  if (at < 0) return null;
  const z = (new URLSearchParams(hash.slice(at + 1)).get(BACK_KEY) ?? '').trim().replace(/^#?\/*/, '');
  return z === '' ? null : `#/${z}`;
}

/** One step outwards ends in the world, never on a list: the address a place opened by its own address leads to with ‹. */
export function insideOf(kind: PlaceKind, id: string): WorldFocus | null {
  if (kind === 'lab' || kind === 'worksheet') return { kind: 'lab', id };
  if (kind === 'story') return { kind: 'story', id };
  if (kind === 'lesson') return { kind: 'lesson', id };
  if (kind === 'tower' || kind === 'question') return { kind: 'tower', id };
  return null;
}
