/**
 * 2026-12-18 — THE STEPS OF A SCENE, APPLIED (`world.steps`; the camera's numbers in `camera.ts`).
 * <code>
 *   which step   own navigation (◀ ▶ under the drawing) starting at the drawing's `at`; in a presentation the scene's
 *                position (`step`, fluid between two steps — the camera follows the scroll) added to `at`; a show step of a
 *                flow chooses its step with `"set": { "at": 2 }`
 *   show/hide    `show` (only these, and the connections between them) or `hide` — things and callouts
 *   highlight    these stand out, the others are dimmed
 *   focus, zoom  the camera flies to the element(s), eased (cut with reduced motion)
 *   compare      two states side by side (the panel; `compareDrawing`)
 * </code>
 * For the explanation after an answer (Cogita): `compareDrawing` gives the drawing of one side, `LiveDrawing`'s `marks`
 * highlight what differs (`diffShots` in `task.ts`).
 */

import type { Drawing } from '../drawing';
import type { CompareSide, StepSpec } from './model';
import type { WaySpec } from './sceneLook';
import type { SceneRun } from './run';
import { ease, focusBox, lerpBox, type Box } from './camera';
import { toNum } from '../expr';

/** The step at a position (fluid in a presentation): the one before, the one after, and how far between (0…1). */
export function stepsAround(count: number, pos: number): { readonly i: number; readonly j: number; readonly f: number } {
  if (count === 0) return { i: -1, j: -1, f: 0 };
  const p = Math.max(0, Math.min(count - 1, Number.isFinite(pos) ? pos : 0));
  const i = Math.floor(p);
  return { i, j: Math.min(count - 1, i + 1), f: p - i };
}

/** Is a thing shown in a step (`show`: only these and the connections between them; `hide`: not these)? */
export function shownIn(scene: SceneRun, step: StepSpec | null, id: string): boolean {
  if (step === null) return true;
  if (step.hide.includes(id)) return false;
  if (step.show === null || step.show.includes(id)) return true;
  const t = scene.world.get(id);
  if (t === undefined || t.ends === null) return false;
  return t.ends.every((e) => { const el = e.split('.')[0]; return step.show!.includes(el) && !step.hide.includes(el); });
}

/** Is a callout shown in a step — listed, or its target shown (unless hidden itself)? */
export function calloutIn(scene: SceneRun, step: StepSpec | null, id: string): boolean {
  if (step === null) return true;
  if (step.hide.includes(id)) return false;
  if (step.show !== null && step.show.includes(id)) return true;
  const c = scene.spec.callouts.find((x) => x.id === id);
  return c === undefined || shownIn(scene, step, c.to);
}

/**
 * The classes of a step on the drawing's things: `is-scene-hidden`, `is-hi` (highlighted or marked), `is-dim` (the
 * others, while something is highlighted) — and the callouts it hides (`hidden`, read by the overlay).
 */
export function applyStepClasses(root: Element, scene: SceneRun, step: StepSpec | null, hidden: Set<string>, marks: readonly string[]): void {
  const hi = new Set([...(step?.highlight ?? []), ...marks]);
  root.querySelectorAll<SVGElement>('[data-thing]').forEach((g) => {
    const id = g.dataset.thing ?? '';
    g.classList.toggle('is-scene-hidden', !shownIn(scene, step, id));
    g.classList.toggle('is-hi', hi.has(id));
    g.classList.toggle('is-dim', hi.size > 0 && !hi.has(id));
  });
  hidden.clear();
  for (const c of scene.spec.callouts) if (!calloutIn(scene, step, c.id)) hidden.add(c.id);
}

/**
 * 2026-12-23 — A WAY PLAYED AS STEPS: one step per station, the camera on that thing at the way's zoom, its words (`says`, else the
 * station's label). Nothing is shown or hidden — the way's line marks where one is.
 */
export function wayStepsOf(way: WaySpec, screen = 1): StepSpec[] {
  /* the way's zoom counts as on a screen where the whole drawing is 330 px wide (`screen` = shown width / 330) */
  const zoom = Math.max(1, way.zoom / Math.max(0.25, screen));
  return way.points.map((id) => ({
    show: null, hide: [], highlight: [], focus: [id], zoom, say: way.says[id] ?? way.labels[id] ?? '',
    compare: null, deeds: null, pace: null, run: null
  }));
}

/** Where a thing stands in the drawing (a box) — `null`: not there. */
export type BoxOf = (id: string) => Box | null;

/** The box of a thing in the drawing: an element by its size, a connection by its route. */
export function thingBox(scene: SceneRun, id: string, at: (x: number, y: number) => readonly [number, number], k: number): Box | null {
  const t = scene.world.get(id);
  if (t === undefined) return null;
  if (t.ends !== null) {
    const pts = scene.route(t).map(([x, y]) => at(x, y));
    if (pts.length === 0) return null;
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(1, Math.max(...xs) - Math.min(...xs)), h: Math.max(1, Math.max(...ys) - Math.min(...ys)) };
  }
  const [X, Y] = at(toNum(t.env.x), toNum(t.env.y));
  const [w, h] = scene.sizeOf(t);
  return { x: X - (w * k) / 2, y: Y - (h * k) / 2, w: w * k, h: h * k };
}

/** Where the camera of a step looks (the whole drawing without `focus`). */
export function stepCamera(step: StepSpec | null, all: Box, boxOf: BoxOf): Box {
  if (step === null || step.focus.length === 0) return all;
  const targets = step.focus.map(boxOf).filter((b): b is Box => b !== null);
  return focusBox(targets, all, step.zoom);
}

/** The camera at a fluid position between two steps (a presentation's scroll). */
export function cameraAt(steps: readonly StepSpec[], pos: number, all: Box, boxOf: BoxOf): Box {
  const { i, j, f } = stepsAround(steps.length, pos);
  if (i < 0) return all;
  const a = stepCamera(steps[i], all, boxOf);
  if (j === i || f === 0) return a;
  return lerpBox(a, stepCamera(steps[j], all, boxOf), ease(f));
}

/**
 * THE DRAWING OF ONE SIDE of a comparison: the same drawing with other values (`set`: a value of the drawing "U", or a
 * property of a thing "s1.closed"), without steps (no comparison inside a comparison).
 */
export function compareDrawing(drawing: Drawing, side: CompareSide): Drawing {
  const live = drawing.live;
  if (live === null) return drawing;
  const vars = live.vars.map((v) => (v.name in side.set ? { ...v, value: side.set[v.name], random: null } : v));
  const world = live.world === null ? null : {
    ...live.world,
    things: live.world.things.map((t) => {
      const own = Object.entries(side.set).filter(([k]) => k.startsWith(`${t.id}.`)).map(([k, v]) => [k.slice(t.id.length + 1), v] as const);
      if (own.length === 0) return t;
      const exprs = { ...t.exprs };
      for (const [k] of own) delete exprs[k];
      return { ...t, props: { ...t.props, ...Object.fromEntries(own) }, exprs };
    }),
    scene: live.world.scene === null ? null : { ...live.world.scene, steps: [] }
  };
  return { ...drawing, at: 0, live: { ...live, vars, world } };
}
