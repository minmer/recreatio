/**
 * 2026-12-18 — THE GEOMETRY CHECK OF A SCENE (pure, no DOM; called by `drawingLayout.ts`, so import warnings, MCP `check_drawing`
 * and the preview all get it). Only drawings with a scene (`world` kinds with ports / connections / scene words) are touched;
 * every other drawing gives exactly the problems it gave before.
 * <code>
 *   scene.port.duplicate   a kind names one port twice (the second is ignored)
 *   scene.port.unknown     a connection ends at a port its element's kind does not have (or names no port where ports exist)
 *   scene.link.endMissing  a connection's end names no element (the app drops the connection) or is not "id" / "id.port"
 *   scene.link.pair        the two ports' sorts are not an allowed pair of the connection's kind (kit `link.pairs`)
 *   scene.port.full        a port has more connections than its `max`
 *   scene.net.floating     network: a part is joined to nothing (ids of the things)
 *   scene.net.short        network: a short circuit (no resistance) through these things
 *   scene.net.open         network: these things lie on no closed loop — the circuit is open there (an open switch is by design)
 *   scene.net.singular     network: the equations have no unique solution
 *   scene.layout           `layoutScene` reports a problem (overlap, outside, fit, edge.throughNode, section.outsideParent, grid.* …)
 *   scene.step.unknown     a step (show, hide, highlight, focus) names an id no element, connection or callout has
 *   scene.text.overlap     two texts of the scene overlap IN A STEP (shown things only, both inside the camera of the step)
 *   scene.text.cut         a text is cut off by the edge of the picture — at the camera of a step (zoom, focus)
 *   scene.text.small       a text of the scene is under 11 px when the drawing is 330 px wide
 * </code>
 * The texts are measured where `draw.ts` puts them (cards, number and state pills, relation words, callouts, the state of the
 * whole), for every step of `world.steps`, through `camera.ts` (the viewBox of each step), and for both sides of a comparison.
 */

import { isObject, record } from '../../../core/jsonKit';
import { t } from '../../../core/i18n';
import { toNum } from '../expr';
import { textBox } from '../axesLayout';
import { Program } from '../liveRun';
import { portRef, readKindScene, type KindScene, type StepSpec } from './model';
import type { SceneRun } from './run';
import { calloutIn, compareDrawing, shownIn, stepCamera, thingBox } from './steps';
import type { Box } from './camera';
import { numberText } from './visual';
import { solveNetwork } from './net';
import { drawingOf, type Drawing } from '../drawing';

export type SceneCode =
  | 'scene.port.duplicate' | 'scene.port.unknown' | 'scene.link.endMissing' | 'scene.link.pair' | 'scene.port.full'
  | 'scene.net.floating' | 'scene.net.short' | 'scene.net.open' | 'scene.net.singular' | 'scene.layout' | 'scene.step.unknown'
  | 'scene.text.overlap' | 'scene.text.cut' | 'scene.text.small';

/** The same shape as `LayoutProblem` of `drawingLayout.ts` (structural — no import cycle). */
export interface SceneProblem {
  readonly code: SceneCode;
  readonly message: string;
  readonly a: string;
  readonly b?: string;
  readonly at: string;
  readonly paths?: readonly string[];
}

/** What the helpers of `drawingLayout.ts` give (the same overlap rule as for the texts of a drawing). */
export interface SceneHelpers {
  readonly meet: (a: SceneBox, b: SceneBox) => boolean;
  readonly minTextPx: number;
}

/** A text (or a callout) of the scene, in drawing units. */
export interface SceneBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly size: number;
  readonly name: string;
  /** The things it belongs to (ids). */
  readonly of: string;
}

/** Font factors of `draw.ts` (pills and the words of a relation: the full scene font, never under 11 px at 330 px) — kept here so a change there shows up in the check. */
export const PILL_FONT = 1;
export const RELATION_FONT = 1;

const round1 = (n: number) => Math.round(n * 10) / 10;
const quote = (s: string) => `„${s.length > 40 ? `${s.slice(0, 39)}…` : s}”`;

/* -- the document: ports and connections (raw JSON — the reader drops what is wrong) ------------------------------------------ */

export function sceneStaticProblems(raw: unknown): SceneProblem[] {
  const world = isObject(raw) ? raw.world : null;
  if (!isObject(world)) return [];
  const out: SceneProblem[] = [];
  const at = t('pageMotion.layout.atStart');
  interface KindInfo { readonly name: string; readonly scene: KindScene | null }
  const kinds = new Map<string, KindInfo>();
  (Array.isArray(world.kinds) ? world.kinds : []).forEach((rawKind, i) => {
    if (!isObject(rawKind) || typeof rawKind.name !== 'string') return;
    const name = rawKind.name.trim();
    const scene = readKindScene(rawKind);
    if (!kinds.has(name)) kinds.set(name, { name, scene });
    const seen = new Set<string>();
    for (const p of Array.isArray(rawKind.ports) ? rawKind.ports : []) {
      const pn = typeof record(p).name === 'string' ? String(record(p).name).trim() : '';
      if (pn === '') continue;
      if (seen.has(pn)) out.push({ code: 'scene.port.duplicate', a: name, at, paths: [`world.kinds[${i}].ports`], message: t('pageMotion.layout.scene.portDuplicate', { kind: name, port: pn }) });
      seen.add(pn);
    }
  });
  if (![...kinds.values()].some((k) => k.scene !== null)) return out;
  interface ThingInfo { readonly id: string; readonly kind: KindInfo; readonly index: number; readonly raw: Record<string, unknown> }
  const things: ThingInfo[] = [];
  (Array.isArray(world.things) ? world.things : []).forEach((rt, index) => {
    const one = record(rt);
    const kind = typeof one.kind === 'string' ? kinds.get(one.kind.trim()) : undefined;
    if (kind === undefined || typeof one.id !== 'string') return;
    things.push({ id: one.id.trim(), kind, index, raw: one });
  });
  const elements = new Map(things.filter((x) => x.kind.scene?.link == null).map((x) => [x.id, x]));
  const used = new Map<string, string[]>();
  for (const l of things) {
    const link = l.kind.scene?.link ?? null;
    if (link === null) continue;
    const path = `world.things[${l.index}]`;
    const ends: { ref: string; sort: string }[] = [];
    let broken = false;
    for (const key of ['a', 'b'] as const) {
      const text = typeof l.raw[key] === 'string' ? String(l.raw[key]).trim() : '';
      const ref = portRef(l.raw[key]);
      const el = ref === null ? undefined : elements.get(ref[0]);
      if (ref === null || el === undefined) {
        broken = true;
        out.push({ code: 'scene.link.endMissing', a: l.id, at, paths: [`${path}.${key}`], message: t('pageMotion.layout.scene.endMissing', { id: l.id, end: text === '' ? key : text, key }) });
        continue;
      }
      const ports = el.kind.scene?.ports ?? [];
      const port = ports.find((p) => p.name === ref[1]);
      if (ports.length === 0 ? ref[1] !== '' : port === undefined) {
        broken = true;
        out.push({
          code: 'scene.port.unknown', a: l.id, b: ref[1] === '' ? ref[0] : `${ref[0]}.${ref[1]}`, at, paths: [`${path}.${key}`],
          message: t('pageMotion.layout.scene.portUnknown', { id: l.id, end: text, element: ref[0], ports: ports.length === 0 ? '—' : ports.map((p) => p.name).join(', ') })
        });
        continue;
      }
      const full = ref[1] === '' ? ref[0] : `${ref[0]}.${ref[1]}`;
      ends.push({ ref: full, sort: port === undefined ? el.kind.scene?.port ?? 'node' : port.sort });
      used.set(full, [...(used.get(full) ?? []), l.id]);
    }
    if (!broken && ends.length === 2 && link.pairs.length > 0
      && !link.pairs.some(([x, y]) => (x === ends[0].sort && y === ends[1].sort) || (x === ends[1].sort && y === ends[0].sort))) {
      out.push({
        code: 'scene.link.pair', a: l.id, b: l.kind.name, at, paths: [path],
        message: t('pageMotion.layout.scene.pair', { id: l.id, kind: l.kind.name, a: ends[0].sort, b: ends[1].sort, pairs: link.pairs.map(([x, y]) => `${x}–${y}`).join(', ') })
      });
    }
  }
  for (const [ref, ids] of used) {
    const id = ref.split('.')[0];
    const name = ref.includes('.') ? ref.slice(id.length + 1) : '';
    const port = elements.get(id)?.kind.scene?.ports.find((p) => p.name === name);
    if (port !== undefined && port.max > 0 && ids.length > port.max) {
      out.push({ code: 'scene.port.full', a: ref, at, paths: [ref, ...ids], message: t('pageMotion.layout.scene.portFull', { port: ref, count: ids.length, max: port.max, ids: ids.join(', ') }) });
    }
  }
  return out;
}

/* -- the running scene: network, layout, steps ------------------------------------------------------------------------------ */

/**
 * Things that carry nothing only because a switch is open (close every open switch and solve again: what is still on no
 * closed loop is the author's mistake, the rest is the circuit working as drawn).
 */
function openByDesign(scene: SceneRun): Set<string> {
  const by = new Set<string>();
  if (scene.spec.kernel?.type !== 'network') return by;
  try {
    const { input } = scene.netInput();
    if (!input.branches.some((b) => b.kind === 'switch' && b.closed === false)) return by;
    const closed = solveNetwork({ ...input, branches: input.branches.map((b) => (b.kind === 'switch' ? { ...b, closed: true } : b)) });
    const still = new Set(closed.issues.flatMap((i) => (i.kind === 'open' ? i.branches : [])));
    for (const issue of scene.issues) if (issue.kind === 'open') for (const id of issue.ids) if (!still.has(id)) by.add(id);
  } catch { /* the solver's own failure is reported elsewhere */ }
  return by;
}

/** Network and layout problems of a scene at one value set. */
export function sceneStateProblems(scene: SceneRun, at: string, unfinished = false): SceneProblem[] {
  const out: SceneProblem[] = [];
  const byDesign = openByDesign(scene);
  for (const issue of scene.issues) {
    const ids = issue.ids.join(', ');
    /* the learner may connect: what is open or floating is unfinished on purpose (the solution state is checked instead) */
    if (unfinished && (issue.kind === 'open' || issue.kind === 'floating')) continue;
    if (issue.kind === 'open') {
      if (issue.ids.every((id) => byDesign.has(id))) continue;
      out.push({ code: 'scene.net.open', a: ids, at, paths: [...issue.ids], message: t('pageMotion.layout.scene.netOpen', { ids, at }) });
    } else if (issue.kind === 'floating') out.push({ code: 'scene.net.floating', a: ids, at, paths: [...issue.ids], message: t('pageMotion.layout.scene.netFloating', { ids, at }) });
    else if (issue.kind === 'short') out.push({ code: 'scene.net.short', a: ids, at, paths: [...issue.ids], message: t('pageMotion.layout.scene.netShort', { ids, at }) });
    else out.push({ code: 'scene.net.singular', a: '', at, paths: ['net.singular'], message: t('pageMotion.layout.scene.netSingular', { at }) });
  }
  const layout = scene.layout;
  if (layout !== null) {
    const list = layout.problems ?? layout.issues.map((s) => ({ code: s.split(' ')[0], ids: s.split(' ').slice(1) }));
    for (const p of list) {
      const ids = p.ids.join(', ');
      out.push({ code: 'scene.layout', a: p.code, b: ids, at, paths: [p.code, ...p.ids], message: t('pageMotion.layout.scene.layoutProblem', { code: p.code, ids, at }) });
    }
  }
  return out;
}

/** Steps that name an id nothing has. */
export function sceneStepProblems(scene: SceneRun): SceneProblem[] {
  const out: SceneProblem[] = [];
  const known = new Set<string>([...scene.world.ordered().map((x) => x.id), ...scene.spec.callouts.map((c) => c.id)]);
  scene.spec.steps.forEach((s, i) => {
    for (const key of ['show', 'hide', 'highlight', 'focus'] as const) {
      for (const id of s[key] ?? []) {
        if (!known.has(id)) out.push({ code: 'scene.step.unknown', a: id, at: t('pageMotion.layout.atStart'), paths: [`world.steps[${i}].${key}`, id], message: t('pageMotion.layout.scene.stepUnknown', { n: i + 1, key, id }) });
      }
    }
  });
  return out;
}

/* -- the texts, where draw.ts puts them --------------------------------------------------------------------------------------- */

/** The middle of a polyline (as `draw.ts` `middle`). */
function middle(pts: readonly (readonly [number, number])[]): { x: number; y: number; dx: number; dy: number } {
  let total = 0;
  for (let i = 1; i < pts.length; i += 1) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  let left = total / 2;
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len >= left && len > 0) { const k = left / len; return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, dx: (b[0] - a[0]) / len, dy: (b[1] - a[1]) / len }; }
    left -= len;
  }
  return { x: pts[0][0], y: pts[0][1], dx: 1, dy: 0 };
}

const QUIET = new Set(['short', 'open', 'floating', 'singular']);

/** The word of a state (the kernel's own state names, else the network's). */
function stateWord(scene: SceneRun, value: unknown): string | null {
  if (typeof value !== 'string' || value === '') return null;
  const own = scene.spec.kernel?.states[value];
  if (own !== undefined) return own.label;
  return QUIET.has(value) ? null : value;
}

/** Every text of the scene that a step shows, with its box (drawing units). */
export function sceneTexts(scene: SceneRun, step: StepSpec | null, drawing: { readonly w: number; readonly h: number }): SceneBox[] {
  const out: SceneBox[] = [];
  const fs = scene.fontSize();
  const text = (name: string, of: string, x: number, y: number, size: number, words: string) => {
    if (words === '') return;
    const b = textBox({ x, y, size, anchor: 'middle', text: words, weight: 400 });
    out.push({ ...b, size, name: quote(words), of: of === '' ? name : of });
  };
  const nm = scene.spec.look.number;
  for (const th of scene.world.ordered()) {
    if (!shownIn(scene, step, th.id)) continue;
    if (th.ends === null) {
      if (th.kind.spec.scene === null) continue;
      const X = toNum(th.env.x);
      const Y = toNum(th.env.y);
      const [, h] = scene.sizeOf(th);
      if (th.kind.spec.shapes.length === 0) text('card', th.id, X, Y, fs, scene.textOf(th));
      const n = scene.lookValue('number', th);
      if (n !== null && nm !== null) text('number', th.id, X, Y - h / 2 - fs * 0.95, fs * PILL_FONT, numberText(n, nm.digits, nm.unit));
      const st = stateWord(scene, th.env.state);
      if (st !== null) text('state', th.id, X, Y + h / 2 + fs * 0.95, fs * PILL_FONT, st);
      continue;
    }
    const pts = scene.route(th);
    if (pts.length < 2) continue;
    const m = middle(pts);
    const sort = scene.sceneOf(th)?.link?.sort ?? 'wire';
    if (sort === 'relation') {
      const words = scene.textOf(th);
      if (words !== '' && words !== th.kind.spec.label) text('relation', th.id, m.x, m.y - fs * 0.2, fs * RELATION_FONT, words);
    }
    const n = scene.lookValue('number', th);
    if (n !== null && nm !== null) text('number', th.id, m.x - m.dy * fs * 1.15, m.y + m.dx * fs * 1.15, fs * PILL_FONT, numberText(n, nm.digits, nm.unit));
    const st = stateWord(scene, th.env.state);
    if (st !== null) text('state', th.id, m.x + m.dy * fs * 1.15, m.y - m.dx * fs * 1.15, fs * PILL_FONT, st);
  }
  /* the state of the whole, at the top left */
  const whole = stateWord(scene, scene.overall());
  const box = scene.frameBox;
  if (whole !== null) {
    const w = whole.length * fs * 0.58 + fs * 0.9;
    text('whole', '#scene', box.x + w / 2 + 3, box.y + fs * 0.75 + 3, fs * PILL_FONT, whole);
  } else {
    const o = scene.overall();
    if (o !== '' && !QUIET.has(o)) text('whole', '#scene', box.x + o.length * fs * 0.29 + 3, box.y + fs * 0.75 + 3, fs * PILL_FONT, o);
  }
  /* callouts (a rectangle with the words; as `drawOverlay`) */
  scene.spec.callouts.forEach((c, i) => {
    if (!scene.calloutShown(i) || !calloutIn(scene, step, c.id)) return;
    const target = scene.world.get(c.to);
    if (target === undefined) return;
    const tp: readonly [number, number] = target.ends === null
      ? [toNum(target.env.x), toNum(target.env.y)]
      : (() => { const pts = scene.route(target); return pts.length < 2 ? [toNum(target.env.x), toNum(target.env.y)] as const : [middle(pts).x, middle(pts).y] as const; })();
    const card = c.blank ? scene.cards.get(c.id) ?? null : null;
    const cardText = card === null ? null : scene.spec.cards.find((k) => k.id === card)?.text ?? null;
    const words = c.blank ? (cardText ?? '…') : c.text;
    if (words === '') return;
    const w = Math.max(fs * 4.5, words.length * fs * 0.56 + fs * 1.2);
    const h = fs * 1.9;
    let lx: number;
    let ly: number;
    if (c.at !== null) { [lx, ly] = c.at; } else {
      const [tw, th] = target.ends === null ? scene.sizeOf(target) : [0, 0];
      lx = tp[0] + (tp[0] > box.x + box.w * 0.6 ? -1 : 1) * (tw / 2 + w / 2 + fs);
      ly = tp[1] - th / 2 - h - fs * 0.8;
    }
    lx = Math.max(box.x + w / 2 + 2, Math.min(box.x + box.w - w / 2 - 2, lx));
    ly = Math.max(box.y + h / 2 + 2, Math.min(box.y + box.h - h / 2 - 2, ly));
    out.push({ x: lx - w / 2, y: ly - h / 2, w, h, size: fs, name: quote(words), of: c.id });
  });
  void drawing;
  return out;
}

const intersects = (a: Box, b: Box): boolean => Math.min(a.x + a.w, b.x + b.w) > Math.max(a.x, b.x) && Math.min(a.y + a.h, b.y + b.h) > Math.max(a.y, b.y);
const inside = (a: Box, v: Box, tol: number): boolean => a.x >= v.x - tol && a.y >= v.y - tol && a.x + a.w <= v.x + v.w + tol && a.y + a.h <= v.y + v.h + tol;

/** The camera of every step (the whole drawing for a scene without steps) and the problems of the texts in each. */
function textProblems(scene: SceneRun, drawing: { readonly w: number; readonly h: number }, label: (i: number, n: number, say: string) => string, helpers: SceneHelpers, sideLabel: string): SceneProblem[] {
  const out: SceneProblem[] = [];
  const all: Box = { x: 0, y: 0, w: drawing.w, h: drawing.h };
  const boxOf = (id: string): Box | null => thingBox(scene, id, (x, y) => [x, y], 1);
  const steps: readonly (StepSpec | null)[] = scene.spec.steps.length === 0 ? [null] : scene.spec.steps;
  steps.forEach((step, i) => {
    const at = sideLabel !== '' ? sideLabel : step === null ? t('pageMotion.layout.atStart') : label(i, steps.length, step.say);
    const cam = stepCamera(step, all, boxOf);
    const whole = cam.w >= all.w - 0.01 && cam.h >= all.h - 0.01;
    const texts = sceneTexts(scene, step, drawing);
    const seen = texts.filter((b) => intersects(b, cam));
    for (let a = 0; a < seen.length; a += 1) {
      for (let b = a + 1; b < seen.length; b += 1) {
        if (seen[a].of !== seen[b].of && helpers.meet(seen[a], seen[b])) {
          out.push({ code: 'scene.text.overlap', a: seen[a].name, b: seen[b].name, at, paths: [seen[a].of, seen[b].of], message: t('pageMotion.layout.scene.textOverlap', { a: seen[a].name, b: seen[b].name, at }) });
        }
      }
    }
    for (const b of texts) {
      if (inside(b, cam, 0.5)) continue;
      if (!whole && !intersects(b, cam)) continue;
      const by = Math.max(cam.x - b.x, cam.y - b.y, b.x + b.w - (cam.x + cam.w), b.y + b.h - (cam.y + cam.h));
      out.push({ code: 'scene.text.cut', a: b.name, at, paths: [b.of], message: t(whole ? 'pageMotion.layout.scene.textCutWhole' : 'pageMotion.layout.scene.textCutCamera', { a: b.name, by: round1(by), at }) });
    }
  });
  return out;
}

/** Text under 11 px at 330 px drawing width — once per kind of text. */
function smallProblems(scene: SceneRun, drawing: { readonly w: number }, helpers: SceneHelpers): SceneProblem[] {
  const fs = scene.fontSize();
  const k = 330 / Math.max(1, drawing.w);
  const kinds: [string, number, boolean][] = [
    ['card', fs, true], ['callout', fs, scene.spec.callouts.length > 0],
    ['number', fs * PILL_FONT, scene.spec.look.number !== null], ['state', fs * PILL_FONT, scene.spec.kernel?.type === 'rules' && Object.keys(scene.spec.kernel.states).length > 0],
    ['relation', fs * RELATION_FONT, scene.world.ordered().some((x) => x.ends !== null && x.kind.spec.scene?.link?.sort === 'relation')]
  ];
  const out: SceneProblem[] = [];
  for (const [name, size, used] of kinds) {
    const px = size * k;
    if (used && px < helpers.minTextPx - 1e-6) {
      out.push({ code: 'scene.text.small', a: name, at: t('pageMotion.layout.atStart'), paths: [`scene.${name}`], message: t('pageMotion.layout.scene.textSmall', { a: t(`pageMotion.layout.scene.kinds.${name}`), px: round1(px), min: helpers.minTextPx }) });
    }
  }
  return out;
}

/** May the learner draw connections here (a kind with can.connect, and the world does not forbid it)? */
export function learnerConnects(scene: SceneRun): boolean {
  return scene.spec.connect && scene.world.spec.kinds.some((k) => k.scene?.connect === true);
}

/** How a task's solution is built from the start (`sceneTask.solved`): connections to add, things to remove. */
export interface SolvedSpec {
  readonly connect: readonly { readonly kind: string; readonly a: string; readonly b: string }[];
  readonly remove: readonly string[];
}

/** The solved spec out of a loose value (`{connect:[…], remove:[…]}`) — null when it holds nothing usable. */
export function solvedOf(v: unknown): SolvedSpec | null {
  if (!isObject(v)) return null;
  const connect = (Array.isArray(v.connect) ? v.connect : []).flatMap((c) => (isObject(c) && typeof c.kind === 'string' && typeof c.a === 'string' && typeof c.b === 'string' ? [{ kind: c.kind, a: c.a, b: c.b }] : []));
  const remove = (Array.isArray(v.remove) ? v.remove : []).filter((x): x is string => typeof x === 'string');
  return connect.length === 0 && remove.length === 0 ? null : { connect, remove };
}

/**
 * THE NETWORK OF THE SOLUTION STATE of a task (short, open, floating, singular): the drawing with the solution built in.
 * Skipped (empty) when the scene has no network kernel or the solution cannot be built.
 */
export function sceneSolutionProblems(raw: unknown, solved: SolvedSpec, seed: () => () => number): SceneProblem[] {
  try {
    if (!isObject(raw) || !isObject(raw.world)) return [];
    const copy = JSON.parse(JSON.stringify(raw)) as Record<string, unknown>;
    const world = copy.world as Record<string, unknown>;
    const things = (Array.isArray(world.things) ? world.things : []).filter((x) => !(isObject(x) && typeof x.id === 'string' && solved.remove.includes(x.id)));
    solved.connect.forEach((c, i) => things.push({ id: `solved${i + 1}`, kind: c.kind, a: c.a, b: c.b }));
    world.things = things;
    const drawing = drawingOf(copy);
    const p = new Program(drawing.live, { random: seed() });
    p.settle();
    const scene = p.world?.scene ?? null;
    if (scene === null || scene.spec.kernel?.type !== 'network') return [];
    scene.frame({ x: 0, y: 0, w: drawing.w, h: drawing.h }, drawing.w / 330);
    p.settle();
    return sceneStateProblems(scene, t('pageMotion.layout.scene.atSolution')).filter((x) => x.code.startsWith('scene.net.'));
  } catch { return []; }
}

/**
 * All the geometry problems of the running scene of `program` at one value set: network, layout, and — when `steps` — the texts
 * in every step and camera position (and in both sides of a comparison). `seed` makes the program of a comparison side.
 */
export function sceneRunProblems(drawing: Drawing, program: Program, at: string, helpers: SceneHelpers, options: { readonly steps: boolean; readonly seed: () => () => number; readonly first: boolean }): SceneProblem[] {
  const scene = program.world?.scene ?? null;
  if (scene === null) return [];
  const out: SceneProblem[] = [];
  const size = { w: drawing.w, h: drawing.h };
  /* what the builder does before drawing: the scene gets the drawing's box and its scale (11.5 px at 330 px) */
  scene.frame({ x: 0, y: 0, w: size.w, h: size.h }, size.w / 330);
  program.settle();
  out.push(...sceneStateProblems(scene, at, learnerConnects(scene)));
  if (!options.steps) return out;
  if (options.first) { out.push(...sceneStepProblems(scene), ...smallProblems(scene, size, helpers)); }
  out.push(...textProblems(scene, size, (i, n, say) => t('pageMotion.layout.scene.atStep', { n: i + 1, count: n, say: say === '' ? '' : ` ${quote(say)}` }), helpers, ''));
  scene.spec.steps.forEach((step, i) => {
    if (step.compare === null) return;
    for (const side of ['a', 'b'] as const) {
      try {
        const cd = compareDrawing(drawing, step.compare![side]);
        const p = new Program(cd.live, { random: options.seed() });
        p.settle();
        const s = p.world?.scene ?? null;
        if (s === null) continue;
        s.frame({ x: 0, y: 0, w: size.w, h: size.h }, size.w / 330);
        p.settle();
        const label = t('pageMotion.layout.scene.atCompare', { n: i + 1, side: step.compare![side].label || side.toUpperCase() });
        out.push(...textProblems(s, size, () => label, helpers, label));
      } catch { /* a side that cannot be built is the reader's problem */ }
    }
  });
  return out;
}
