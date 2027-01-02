/**
 * THE SCHEME ON THE SCREEN — one persistent SVG, drawn by hand (no React inside), so that the same element can stand on both sides of a
 * change: it leaves its small place, travels to its large one and grows on the way (W11). Going in is coming nearer: the rest moves away from
 * the opened thing, the new comes out of it; going out is stepping back. Lines, rules and signs go with the words beside them. When an element is
 * spoken of for the first time, its form moves once (W12, `moves.ts`). Where a board is built up (`SchemeState.stands`, `standing.ts`) a thing comes
 * with that movement, each keeps its place from the beginning, and nothing else moves. Whatever happens during a movement starts from where everything is at that moment.
 *
 * Movement is worked out in `morph.ts`, places in `layout.ts`, zoom and pan in `../viewControl.ts`.
 */

import { sameBox, type Box } from '../camera';
import type { Rect } from '../wordLayout';
import { clampBox, mapBox, panBox, pinchBox, zoomBox } from '../viewControl';
import type { MotionLevel } from '../../../../ui/motion';
import { estimate, type Ink, type Measure } from './ink';
import { type Laid, type LaidLink, type LaidRule, type LaidText } from './layout';
import { attached, AWAY, carry, gapped, glide, grown, linkPairs, mix, mixRect, pairUp, part, pathOf, resample, seenFrom, textKey, travel, type Side } from './morph';
import { movementMs, movementOf, type MoveStep } from './moves';
import { lengthOf, type P } from './route';
import type { Scheme } from './scheme';
import { QUIET, strengths, turns } from './presence';
import type { Stands } from './standing';
import { builtInBook, type TemplateBook } from './templates';

export interface SchemeState {
  /** What is meant now: its words in the accent colour with a line that grows beneath them. */
  readonly now?: ReadonlySet<string>;
  /** What does not belong here; a sign only for the author, but `only` lets it stand back. */
  readonly never?: ReadonlySet<string>;
  /** Only what belongs here: the others stand back, nothing moves. */
  readonly only?: boolean;
  /** These are spoken of for the first time: their form moves once. `key`: this occasion; `links`: the connections that are meant; `ms`: no longer than that. */
  readonly first?: { readonly key: string; readonly ids: readonly string[]; readonly links?: readonly string[]; readonly ms: number };
  /** What is not simply there (`standing.ts`); without it the whole board stands there. */
  readonly stands?: Stands;
  /** These have just come, by one step: one after another, within `ms`. Whatever else changes, changes at once. `key`: this occasion. */
  readonly comes?: { readonly key: string; readonly ids: readonly string[]; readonly ms: number };
}

/** A thing comes (W12); it goes, or stands back. */
const COMES_MS = 420; const GOES_MS = 320;

/** W11: one change of board, one level: what is on both travels all the time, the rest has gone at the half, the new comes when it nearly stands. */
export const TRAVEL_MS = 1500;
export const LEAVE = [0, 0.5] as const; export const COME = [0.58, 1] as const;
export const FADE_MS = 240;
/** W1: the camera (as the world's map). */
export const cameraMs = (a: Box, b: Box): number => Math.round(700 + 200 * Math.min(1, (Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2) / Math.min(a.w, b.w) + Math.abs(Math.log(a.w / b.w))) / 3));
export const MAX_ZOOM = 8;
/** Under this a word is a quiet line; a child's word is not tapped by itself below the second. */
export const QUIET_PX = 6; export const TAP_PX = 8;

const NS = 'http://www.w3.org/2000/svg';
const el = <K extends keyof SVGElementTagNameMap>(name: K, cls = '', at: Record<string, string | number> = {}): SVGElementTagNameMap[K] => { const e = document.createElementNS(NS, name); if (cls !== '') e.setAttribute('class', cls); for (const [k, v] of Object.entries(at)) e.setAttribute(k, String(v)); return e; };
const r2 = (n: number): number => Math.round(n * 100) / 100;

/** The words of an ink, from the upper left corner. */
function drawInk(ink: Ink, align: 'l' | 'c' | 'r', w: number): SVGGElement {
  const g = el('g');
  const step = ink.size * ink.lead;
  ink.lines.forEach((line, i) => {
    const t = el('text', ink.face === 'serif' ? 'sch-serif' : '', { x: r2(align === 'l' ? 0 : align === 'c' ? (w - line.w) / 2 : w - line.w), y: r2(i * step + step / 2 + ink.size * 0.34), 'font-size': r2(ink.size), 'font-weight': ink.weight });
    for (const run of line.runs) {
      if (line.runs.length === 1 && run.bold !== true && run.tone === undefined) { t.textContent = run.t; break; }
      const s = el('tspan', `${run.bold === true ? 'is-bold' : ''} ${run.tone === undefined ? '' : `is-${run.tone}`}`.trim());
      s.textContent = run.t; t.append(s);
    }
    g.append(t);
  });
  return g;
}

/**
 * The same words in other lines, another face or another colour: each word travels to its own new place and changes there, over itself; never two
 * different pictures on top of each other. The middle of a word from the middle of the whole, in its own size; `a` null: a sign only one side has.
 */
interface Part { readonly e: SVGTextElement; readonly e0: SVGTextElement | null; readonly w: number; readonly w0: number; readonly a: P | null; readonly b: P }
interface Split { readonly g: SVGGElement; /** Into fewer lines. */ readonly joins: boolean; readonly parts: readonly Part[] }
/** `s0`: how strong a thing was before the change of board; what it is now is asked (`strength`). */
interface TextActor { readonly s0: number; /** When it goes or comes, where that is not the usual time: no word lies on one that travels. */ fade?: readonly [number, number]; /** The colour of its words when another picture came. */ colour?: string; /** A text that only goes or comes: from (to) here, how much nearer or farther. */ readonly far: { readonly o: P; readonly f: number } | null; readonly split: Split | null; readonly g: SVGGElement; readonly old: SVGGElement | null; readonly fresh: SVGGElement | null; readonly q: LaidText; readonly key: string; readonly a: { cx: number; cy: number; f: number; o: number; w: number } | null; readonly b: { cx: number; cy: number; f: number; w: number } | null }
/** A line of the form: it goes with its own word (`by`), else with everything around it (`far`). */
interface RuleActor { readonly id: string; readonly r: LaidRule; readonly g: SVGElement; readonly leaving: boolean; readonly from0: number; readonly far: { readonly o: P; readonly f: number } | null; readonly by: TextActor | null; readonly ref: { readonly cx: number; readonly cy: number; readonly f: number } | null }
interface LinkActor { readonly s0: number; readonly g: SVGGElement; readonly l: LaidLink; readonly line: SVGPathElement; readonly head: SVGPathElement; readonly words: SVGGElement | null; readonly hit: SVGPathElement | null; readonly from: readonly [Rect, Rect] | null; readonly to: readonly [Rect, Rect] | null; readonly was: LaidLink | null; readonly wasFrom: readonly [Rect, Rect] | null; readonly wasTo: readonly [Rect, Rect] | null; readonly leaving: boolean; /** How strong it was when it began to leave. */ readonly from0: number }

export interface EngineHooks {
  readonly onView: (roamed: boolean) => void;
  readonly onSettled: () => void;
}

export class SchemeEngine {
  readonly root: SVGGElement;
  private readonly layers: Record<'rules' | 'links' | 'texts' | 'signs', SVGGElement>;
  private side: Side | null = null;
  private texts: TextActor[] = []; private links: LinkActor[] = []; private rules: RuleActor[] = [];
  private all: Box = { x: 0, y: 0, w: 1, h: 1 }; private home: Box = this.all; view: Box = this.all;
  private W = 1; private H = 1;
  private frame = 0; private morph: { t0: number; ms: number; level: MotionLevel } | null = null; private at = 1;
  private flight: { from: Box; to: Box; t0: number; ms: number } | null = null;
  private grownBy = new Map<string, number>();
  /** The movement of the form that plays, or waits until the board stands. */
  private play: { readonly steps: readonly MoveStep[]; readonly ms: number; t0: number | null } | null = null;
  private lit = new Set<string>(); private held = new Set<string>(); private shifted = new Map<string, P>();
  private readonly loose = new Map<string, { readonly a: TextActor; readonly split: Split }>();
  private readonly traces = new Map<MoveStep, SVGElement>();
  private state: SchemeState = {};
  /** Another board has come and nothing has been told about it yet. */
  private entered = false;
  /** How strong everything shall be (1: there), and what is still on its way to that. `t0` null: waits until the board stands. */
  private wants = new Map<string, number>(); private readonly seeing = new Map<string, { readonly from: number; readonly to: number; t0: number | null; readonly after: number; readonly ms: number }>();
  /** The reader moved the view: it stays where they put it. */
  roamed = false;
  /** The signs of the author's work: new, changed, a gap, not said here. Nobody else sees them. */
  check = false;
  /** The templates of the base: which movement a form has. */
  book: TemplateBook = builtInBook;
  /** Moves with the drawing (what is tapped and focused). */
  follower: SVGGElement | null = null;

  constructor(private readonly svg: SVGSVGElement, private readonly hooks: EngineHooks, private readonly measure: Measure = estimate) {
    this.root = el('g', 'sch-view');
    this.layers = { rules: el('g', 'sch-rules'), links: el('g', 'sch-links'), texts: el('g', 'sch-texts'), signs: el('g', 'sch-signs') };
    this.root.append(this.layers.rules, this.layers.links, this.layers.texts, this.layers.signs);
    svg.prepend(this.root);
  }
  destroy(): void { cancelAnimationFrame(this.frame); this.root.remove(); }

  get scale(): number { return this.W / this.view.w; }
  /** A box of the drawing on the stage, in px. */
  onStage(r: Rect): Rect { const m = mapBox(this.view, this.W, this.H); return { x: m.ox + (r.x - this.view.x) * m.s, y: m.oy + (r.y - this.view.y) * m.s, w: r.w * m.s, h: r.h * m.s }; }
  toDrawing(x: number, y: number): P { const m = mapBox(this.view, this.W, this.H); return [this.view.x + (x - m.ox) / m.s, this.view.y + (y - m.oy) / m.s]; }
  get atHome(): boolean { return Math.abs(this.view.w - this.home.w) < this.home.w * 0.002 && Math.abs(this.view.x - this.home.x) < 1 && Math.abs(this.view.y - this.home.y) < 1; }

  /**
   * The picture that shall stand here. `rest`: px per unit when it is opened (the whole board in the view, unless its own words would be
   * too small to read). `level`: how much may move; the first picture never moves.
   */
  show(scheme: Scheme, laid: Laid, stage: { readonly w: number; readonly h: number; readonly rest: number }, level: MotionLevel): void {
    this.rest();
    const before = this.side;
    const present = before === null ? null : this.present();
    const [W0, H0, view0] = [this.W, this.H, this.view];
    this.W = Math.max(1, stage.w); this.H = Math.max(1, stage.h);
    /* the home view: the whole, centred; too long for the stage: its beginning */
    const k = stage.rest;
    const [w, h] = [this.W / k, this.H / k];
    this.home = { x: (laid.w - w) / 2, y: laid.h > h + 0.5 ? 0 : (laid.h - h) / 2, w, h };
    const f = Math.max(1, laid.h / h, laid.w / w);
    const [aw, ah] = [w * f, h * f];
    this.all = { x: Math.min((laid.w - aw) / 2, this.home.x), y: laid.h > h + 0.5 ? 0 : (laid.h - ah) / 2, w: aw, h: ah };
    const samePicture = before !== null && before.scheme.id === scheme.id && before.scheme.form === scheme.form;
    if (before === null || before.scheme.id !== scheme.id) { this.seeing.clear(); this.entered = true; }
    if (samePicture && this.roamed) this.view = clampBox(this.all, { ...view0, h: view0.w * (ah / aw) }, MAX_ZOOM); else { this.view = this.home; this.roamed = false; }
    this.flight = null;
    const next: Side = { scheme, laid };
    this.side = next;
    /* only a change of content moves; a new size of the window stands at once */
    const moves = before !== null && present !== null && level !== 'off' && !(samePicture && same(before.laid, laid));
    /* the old picture in the coordinates of the new one */
    const m0 = mapBox(view0, W0, H0); const m1 = mapBox(this.view, this.W, this.H);
    const z = m0.s / m1.s;
    const put = (x: number, y: number): P => [this.view.x + (m0.ox + (x - view0.x) * m0.s - m1.ox) / m1.s, this.view.y + (m0.oy + (y - view0.y) * m0.s - m1.oy) / m1.s];
    const putRect = (r: Rect): Rect => { const [x, y] = put(r.x, r.y); return { x, y, w: r.w * z, h: r.h * z }; };
    this.build(before, next, moves ? present : null, moves ? level : 'off', putRect, z);
    this.apply();
    if (moves) { this.morph = { t0: performance.now(), ms: level === 'full' ? TRAVEL_MS : FADE_MS, level }; this.at = 0; } else { this.morph = null; this.at = 1; }
    this.draw(); this.place(); this.tick();
    if (!moves) this.hooks.onSettled();
  }

  /** Where every text is at this moment (also in the middle of a movement). */
  private present(): { texts: Map<string, { cx: number; cy: number; f: number; o: number; w: number }>; blocks: Map<string, Rect>; actors: readonly TextActor[]; links: readonly LinkActor[]; shown: number; seen: ReadonlyMap<string, number> } {
    const texts = new Map<string, { cx: number; cy: number; f: number; o: number; w: number }>();
    for (const a of this.texts) if (a.b !== null) { texts.set(a.q.id, this.where(a, this.at)); a.colour = colourOf(a); }
    const blocks = new Map<string, Rect>();
    for (const [id, r] of this.side!.laid.boxes) blocks.set(id, this.blockNow.get(id)?.(this.at) ?? r);
    /* what was still on its way out goes on from there */
    if (this.at < 1) for (const a of this.texts) if (a.b === null) { const w = this.where(a, this.at); const o = w.o * a.s0; if (o > 0.04) texts.set(`<${a.q.id}`, { ...w, o }); }
    return { texts, blocks, actors: this.texts, links: this.links, seen: new Map([...this.wants.keys()].map((k) => [k, this.strength(k)])), shown: this.at >= 1 ? 1 : this.morph?.level === 'reduced' ? this.at : glide(part(this.at, COME[0], COME[1])) };
  }
  private blockNow = new Map<string, (t: number) => Rect>();

  private build(before: Side | null, next: Side, present: ReturnType<SchemeEngine['present']> | null, level: MotionLevel, putRect: (r: Rect) => Rect, z: number): void {
    const { laid, scheme } = next;
    for (const l of Object.values(this.layers)) l.replaceChildren();
    const old = present === null || before === null ? null : { side: before, ...present };
    const pairs = old === null || level === 'reduced' ? { texts: new Map<string, string>(), blocks: new Map<string, string>() } : pairUp(old.side, next);
    const back = new Map([...pairs.blocks].map(([n, o]) => [o, n]));
    /* blocks: what lines hang on */
    this.blockNow = new Map();
    const oldBlock = new Map<string, Rect>();
    if (old !== null) for (const [id, r] of old.blocks) oldBlock.set(id, putRect(r));
    for (const [id, r] of laid.boxes) { const o = pairs.blocks.get(id); const from = o === undefined ? undefined : oldBlock.get(o); if (from !== undefined) this.blockNow.set(id, (t) => mixRect(from, r, travel(t))); }
    /* the thing that leads: where it is in the old picture, where in the new one */
    const mid = (r: Rect): P => [r.x + r.w / 2, r.y + r.h / 2];
    const wordOf = (l: Laid, id: string): Rect | undefined => l.texts.find((q) => q.id === id);
    const way = pairs.way ?? null;
    const other = old !== null && old.side.scheme.id !== scheme.id;
    const factor = !other ? null : AWAY[way ?? 'in'];
    const [was0, now0] = way === 'in' ? [pairs.through!, '#title'] : way === 'out' ? ['#title', pairs.through!] : ['', ''];
    const center: Rect = { x: this.view.x, y: this.view.y, w: this.view.w, h: this.view.h };
    const from1 = old === null ? undefined : old.texts.get(was0) ?? (() => { const q = wordOf(old.side.laid, was0); return q === undefined ? undefined : { cx: mid(q)[0], cy: mid(q)[1] }; })();
    const leaves = factor === null ? null : { o: from1 === undefined ? mid(center) : ((): P => { const q = putRect({ x: from1.cx, y: from1.cy, w: 0, h: 0 }); return [q.x, q.y]; })(), f: factor.leave };
    const comes = factor === null ? null : { o: mid(wordOf(laid, now0) ?? center), f: factor.come };
    /* rules */
    this.rules = [];
    const u = laid.unit;

    /* texts */
    this.texts = [];
    const used = new Set(pairs.texts.values());
    const oldActors = new Map((old?.actors ?? []).map((a) => [a.q.id, a]));
    if (old !== null) for (const a of old.actors) {
      if (a.b !== null && used.has(a.q.id)) continue;
      const p = old.texts.get(a.b === null ? `<${a.q.id}` : a.q.id); if (p === undefined) continue;
      const c = putRect({ x: p.cx, y: p.cy, w: 0, h: 0 });
      const g = el('g', textClass(a.q, 'is-leaving')); g.dataset.id = a.q.of;
      const inner = drawText(a.q); g.append(inner); this.layers.texts.append(g);
      if (a.b !== null && old.side.laid.opens.has(a.q.id)) inner.append(chevron(a.q, old.side.laid.opens.get(a.q.id)!, old.side.laid.unit));
      this.texts.push({ s0: a.b === null ? 1 : this.strengthIn(old.seen, keyOf(a.q)), far: a.b === null ? a.far : leaves, split: null, g, old: inner, fresh: null, q: a.q, key: a.key, a: { cx: c.x, cy: c.y, f: p.f * z, o: p.o, w: p.w }, b: null });
    }
    for (const q of laid.texts) {
      const g = el('g', textClass(q)); if (q.of !== '') { g.dataset.id = q.of; g.dataset.main = q.id === q.of ? '1' : '0'; }
      const from = oldActors.get(pairs.texts.get(q.id) ?? ' ');
      const p = from === undefined ? undefined : old!.texts.get(from.q.id);
      const fresh = drawText(q); g.append(fresh);
      const open = laid.opens.get(q.id);
      if (open !== undefined) { const s = chevron(q, open, u); s.dataset.id = q.id; g.append(s); }
      const gone = from === undefined ? undefined : old!.side.laid.opens.get(from.q.id);
      if (gone !== undefined && open === undefined) { const s = chevron(from!.q, gone, old!.side.laid.unit); s.classList.add('is-gone'); g.append(s); }
      let was: SVGGElement | null = null;
      let split: Split | null = null;
      if (from !== undefined && (!sameInk(from.q.ink, q.ink) || from.q.tone !== q.tone || from.g.classList.contains('is-now'))) { split = this.split(from, q); if (split === null) { was = drawText(from.q); g.append(was); } else { g.append(split.g); fresh.style.display = 'none'; } }
      this.layers.texts.append(g);
      const c = p === undefined ? null : putRect({ x: p.cx, y: p.cy, w: 0, h: 0 });
      this.texts.push({ s0: from === undefined ? 1 : this.strengthIn(old!.seen, keyOf(from.q)), far: p === undefined ? comes : null, split, g, old: was, fresh, q, key: textKey(scheme, q), a: p === undefined || c === null ? null : { cx: c.x, cy: c.y, f: p.f * z, o: p.o, w: p.w }, b: { cx: q.x + q.w / 2, cy: q.y + q.h / 2, f: q.ink.size, w: q.w } });
    }
    if (old !== null && level === 'full') this.makeRoom();
    /* the lines of the form: with the word they belong to, else with everything around them */
    const byText = new Map(this.texts.map((a) => [`${a.b === null ? '<' : ''}${a.q.id}`, a]));
    const owner = (rule: string, l: Laid): string | undefined => { const id = rule.slice(rule.indexOf(':') + 1); return l.boxes.has(id) ? id : undefined; };
    if (old !== null) for (const r of old.side.laid.rules) {
      const g = drawRule({ ...r, pts: r.pts.map(([x, y]): P => { const q = putRect({ x, y, w: 0, h: 0 }); return [q.x, q.y]; }) }, old.side.laid.unit * z);
      this.layers.rules.prepend(g);
      const id = owner(r.id, old.side.laid);
      const by = id === undefined ? undefined : byText.get(`<${id}`) ?? this.texts.find((a) => a.b !== null && pairs.texts.get(a.q.id) === id);
      this.rules.push({ id: r.id, r, g, leaving: true, from0: old.shown * this.strengthIn(old.seen, r.id), far: leaves, by: by?.a == null ? null : by, ref: by?.a ?? null });
    }
    for (const r of laid.rules) {
      const g = drawRule(r, u); this.layers.rules.append(g);
      const id = owner(r.id, laid); const by = id === undefined ? undefined : byText.get(id);
      this.rules.push({ id: r.id, r, g, leaving: false, from0: 1, far: comes, by: by ?? null, ref: by?.b ?? null });
    }
    /* lines */
    this.links = [];
    const same2 = old === null || level === 'reduced' ? new Map<string, LaidLink>() : linkPairs(old.side, next, pairs);
    const kept = new Set([...same2.values()].map((l) => l.id));
    const faint = (k: LinkActor | undefined): number => (k === undefined ? 1 : k.leaving ? 1 : this.strengthIn(old!.seen, k.l.id));
    const pos = (l: LaidLink): LaidLink => ({ ...l, pts: l.pts.map(([x, y]): P => { const q = putRect({ x, y, w: 0, h: 0 }); return [q.x, q.y]; }), unit: l.unit * z, ...(l.label === undefined ? {} : { label: { ...l.label, ...putRect(l.label) } }), ...(l.glyph === undefined ? {} : { glyph: { ...l.glyph, ...(() => { const q = putRect({ x: l.glyph.x, y: l.glyph.y, w: 0, h: 0 }); return { x: q.x, y: q.y }; })(), size: l.glyph.size * z } }) });
    if (old !== null) for (const l0 of old.side.laid.links) {
      if (kept.has(l0.id)) continue;
      const l = pos(l0);
      const end = (id: string): readonly [Rect, Rect] | null => { const n = back.get(id); const a = old.side.laid.boxes.get(id); const b = n === undefined ? undefined : laid.boxes.get(n); if (a === undefined) return null; const r = putRect(a); return b !== undefined ? [r, b] : leaves === null ? null : [r, seenFrom(r, leaves.o, leaves.f)]; };
      this.links.push(this.link(l, true, end(l0.from), end(l0.to), null, null, null, (old.links.find((k) => k.l.id === l0.id)?.was == null ? old.shown : 1) * faint(old.links.find((k) => k.l.id === l0.id))));
    }
    for (const l of laid.links) {
      const w0 = same2.get(l.id); const w = w0 === undefined ? null : pos(w0);
      const end = (id: string): readonly [Rect, Rect] | null => { const o = pairs.blocks.get(id); const a = o === undefined ? undefined : oldBlock.get(o); const b = laid.boxes.get(id); if (b === undefined) return null; return a !== undefined ? [b, a] : comes === null ? null : [b, seenFrom(b, comes.o, comes.f)]; };
      const wasEnd = (id: string, oid: string): readonly [Rect, Rect] | null => { const b = laid.boxes.get(id); const a = old?.side.laid.boxes.get(oid); return a === undefined || b === undefined ? null : [putRect(a), b]; };
      this.links.push(this.link(l, false, end(l.from), end(l.to), w, w0 === undefined ? null : wasEnd(l.from, w0.from), w0 === undefined ? null : wasEnd(l.to, w0.to), 1, w0 === undefined ? 1 : this.strengthIn(old!.seen, w0.id)));
    }
    /* the signs of the author's work */
    if (this.check) {
      for (const x of scheme.items) { const main = laid.texts.find((q) => q.id === x.id); if (main !== undefined && x.mark !== undefined) this.layers.signs.append(markOf(x.mark, main, u, x.id)); }
      for (const [id, r] of laid.boxes) this.layers.signs.append(el('circle', 'sch-never', { 'data-id': id, cx: r2(r.x + r.w + u * 0.28), cy: r2(r.y + u * 0.12), r: r2(u * 0.13) }));
    }
  }

  private link(l: LaidLink, leaving: boolean, from: readonly [Rect, Rect] | null, to: readonly [Rect, Rect] | null, was: LaidLink | null, wasFrom: readonly [Rect, Rect] | null, wasTo: readonly [Rect, Rect] | null, from0: number, s0 = 1): LinkActor {
    const g = el('g', `sch-link is-${l.sign}${leaving ? ' is-leaving' : ''}${l.id.startsWith('r:') ? ' is-own' : ''}`); g.dataset.id = l.id; g.dataset.kind = l.kind;
    const line = el('path', 'sch-line'); const head = el('path', 'sch-head');
    g.append(line, head);
    let words: SVGGElement | null = null;
    if (l.label !== undefined) { words = el('g', 'sch-t sch-label'); words.append(drawInk(l.label.ink, 'c', l.label.w)); words.setAttribute('transform', `translate(${r2(l.label.x)} ${r2(l.label.y)}) scale(${r2(l.label.w / (l.label.ink.w || 1))})`); g.append(words); }
    else if (l.glyph !== undefined) { words = el('g', 'sch-t sch-glyph'); const t = el('text', '', { x: r2(l.glyph.x), y: r2(l.glyph.y + l.glyph.size * 0.34), 'font-size': r2(l.glyph.size), 'text-anchor': 'middle' }); t.textContent = l.glyph.t; words.append(t); g.append(words); }
    let hit: SVGPathElement | null = null;
    if (!leaving && l.id.startsWith('l:')) { hit = el('path', 'sch-link-hit', { d: pathOf(l.pts, l.unit * 0.5) }); hit.dataset.id = l.id; g.append(hit); }
    this.layers.links.append(g);
    return { s0, g, l, line, head, words, hit, from, to, was, wasFrom, wasTo, leaving, from0 };
  }

  /** Where the words of a text are at this moment, also in the middle of a movement. */
  private wordsNow(a: TextActor): readonly Word[] {
    const all = wordsAt(a.q, this.measure);
    if (a.split === null || this.at >= 1) return all;
    const k = travel(this.at);
    return all.map((w, i) => { const p = a.split!.parts[i]; return p === undefined || p.a === null ? w : { ...w, at: along(p.a, p.b, k, a.split!.joins) }; });
  }
  private split(from: TextActor, q: LaidText): Split | null {
    const plain = (list: readonly Word[]) => list.filter((w) => w.t !== BACK);
    const [was, now] = [plain(this.wordsNow(from)), wordsAt(q, this.measure)];
    if (was.length !== plain(now).length || plain(now).some((w, i) => w.t !== was[i]!.t)) return null;
    const g = el('g');
    const draw = (w: Word, face: string, weight: number): SVGTextElement => { const e = drawWord(w, face, weight, q.ink.size); g.append(e); return e; };
    const other = from.q.ink.face !== q.ink.face || from.q.ink.weight !== q.ink.weight || from.q.tone !== q.tone || from.g.classList.contains('is-now');
    let i = -1;
    return { g, joins: q.ink.lines.length <= from.q.ink.lines.length, parts: now.map((w): Part => {
      const e = draw(w, q.ink.face, q.ink.weight);
      if (w.t === BACK) return { e, e0: null, w: w.w, w0: w.w, a: null, b: w.at };
      i += 1;
      const old = was[i]!;
      const e0 = other ? draw(old, from.q.ink.face, from.q.ink.weight) : null;
      if (e0 !== null && old.tone === undefined) { const ink = from.colour ?? ''; e0.style.fill = ink; for (const s of e0.children) (s as SVGElement).style.fill = ink; }
      return { e, e0, w: w.w, w0: old.w, a: old.at, b: w.at };
    }) };
  }
  /** What goes is gone before something that travels comes over it; what comes waits until it has passed. */
  private makeRoom(): void {
    const boxAt = (a: TextActor, t: number): Rect => { const p = this.where(a, t); const h = (a.q.h * p.f) / a.q.ink.size; return { x: p.cx - p.w / 2, y: p.cy - h / 2, w: p.w, h }; };
    const lead = this.texts.filter((a) => a.a !== null && a.b !== null);
    const meets = (a: TextActor, t: number): boolean => { const r = boxAt(a, t); return lead.some((o) => { const q = boxAt(o, t); return q.x < r.x + r.w && r.x < q.x + q.w && q.y < r.y + r.h * 0.85 && r.y < q.y + q.h * 0.85; }); };
    const n = 12;
    for (const a of this.texts) {
      if (a.a !== null && a.b !== null) continue;
      if (a.b === null) { for (let i = 1; i <= n; i += 1) { const t = LEAVE[0] + ((LEAVE[1] - LEAVE[0]) * i) / n; if (meets(a, t)) { a.fade = [LEAVE[0], Math.max(0.1, t)]; break; } } }
      else for (let i = 0; i < n; i += 1) { const t = COME[1] - ((COME[1] - COME[0]) * i) / n; if (meets(a, t)) { a.fade = [Math.min(0.86, t), COME[1]]; break; } }
    }
  }

  private where(a: TextActor, t: number): { cx: number; cy: number; f: number; o: number; w: number } {
    const plain = this.morph?.level === 'reduced';
    const k = travel(t);
    if (a.a !== null && a.b !== null) return { cx: mix(a.a.cx, a.b.cx, k), cy: mix(a.a.cy, a.b.cy, k), f: a.a.f * (a.b.f / a.a.f) ** k, o: 1, w: mix(a.a.w, a.b.w, k) };
    /* the rest of a picture moves as one: nearer or farther, seen from the thing that leads */
    const seen = (p: { cx: number; cy: number; f: number; w: number }, by: number, o: number) => { const f = a.far === null || plain ? 1 : mix(1, a.far.f, by); const [x, y] = a.far?.o ?? [0, 0]; return { cx: x + (p.cx - x) * f, cy: y + (p.cy - y) * f, f: p.f * f, w: p.w * f, o }; };
    if (a.b !== null) return seen(a.b, 1 - k, this.morph === null && t >= 1 ? 1 : plain ? t : glide(part(t, ...(a.fade ?? COME))));
    return seen(a.a!, k, a.a!.o * (1 - (plain ? t : part(t, ...(a.fade ?? LEAVE)))));
  }

  /** One moment of a movement. */
  private draw(): void {
    const t = this.at;
    const plain = this.morph?.level === 'reduced';
    const k = travel(t);
    const come = t >= 1 ? 1 : plain ? t : glide(part(t, COME[0], COME[1])); const leave = plain ? 1 - t : 1 - part(t, LEAVE[0], LEAVE[1]);
    for (const a of this.texts) {
      const p = this.where(a, t);
      const q = a.q;
      const put = (g: SVGGElement, ink: LaidText) => g.setAttribute('transform', `scale(${(p.f / ink.ink.size).toFixed(4)}) translate(${r2(-ink.w / 2)} ${r2(-ink.h / 2)})`);
      const by = this.shifted.get(a.q.of) ?? this.shifted.get(a.q.of.split('/')[0]!) ?? HERE;
      a.g.setAttribute('transform', `translate(${r2(p.cx + by[0])} ${r2(p.cy + by[1])})`);
      const o = p.o * (a.b === null ? a.s0 : t >= 1 || a.a === null ? this.strength(keyOf(q)) : mix(a.s0, this.strength(keyOf(q)), k));
      a.g.style.opacity = o >= 1 ? '' : o.toFixed(3);
      if (a.fresh !== null) put(a.fresh, q);
      if (a.b !== null) for (const s of a.g.querySelectorAll<SVGGElement>(':scope > .sch-open')) {
        const gone = s.classList.contains('is-gone');
        const at = (s as SVGGElement & { q?: LaidText }).q!;
        put(s, at);
        const o = gone ? 1 - part(t, 0, 0.3) : a.a === null ? 1 : come;
        s.style.opacity = o >= 1 ? '' : o.toFixed(3);
        if (gone && t >= 1) s.remove();
      }
      if (a.split !== null) {
        if (t >= 1) { a.split.g.remove(); a.fresh!.style.display = ''; } else { a.split.g.setAttribute('transform', `scale(${(p.f / q.ink.size).toFixed(4)})`); 
          const turn = part(t, TURN[0], TURN[1]);
          for (const w of a.split.parts) {
            const [x, y] = w.a === null ? w.b : along(w.a, w.b, k, a.split.joins);
            /* as wide as it is on the way: both faces cover each other, and the words keep their distance */
            const wide = w.a === null ? w.w : mix(w.w0, w.w, sideways(k, a.split.joins));
            const at = (own: number): string => `translate(${r2((x - wide / 2) * q.ink.size)} ${r2((y + 0.34) * q.ink.size)})${Math.abs(wide - own) < 0.001 || own === 0 ? '' : ` scale(${(wide / own).toFixed(4)} 1)`}`;
            w.e.setAttribute('transform', at(w.w));
            if (w.a === null) w.e.style.opacity = come.toFixed(3);
            if (w.e0 !== null) { w.e0.setAttribute('transform', at(w.w0)); w.e.style.opacity = turn.toFixed(3); w.e0.style.opacity = (1 - turn).toFixed(3); }
          }
        }
      }
      if (a.old !== null && a.fresh !== null) {
        /* other words for the same thing: they change on the way */
        const was = (a.old as SVGGElement & { q?: LaidText }).q!;
        put(a.old, was);
        const x = part(t, 0.34, 0.62);
        a.old.style.opacity = (1 - x).toFixed(3); a.fresh.style.opacity = x >= 1 ? '' : x.toFixed(3);
        if (t >= 1) a.old.style.display = 'none';
      } else if (a.old !== null) put(a.old, q);
    }
    for (const r of this.rules) {
      const o = r.leaving ? leave * r.from0 : come * this.strength(r.id);
      r.g.style.opacity = o >= 1 ? '' : o.toFixed(3);
      if (!r.leaving && r.r.steps !== undefined) this.along(r.g, r.r, r.r.steps);
      if (t >= 1 || plain) { const by = this.shifted.get(r.id); if (by === undefined) r.g.removeAttribute('transform'); else r.g.setAttribute('transform', `translate(${r2(by[0])} ${r2(by[1])})`); continue; }
      if (r.by !== null && r.ref !== null) { const p = this.where(r.by, t); r.g.setAttribute('transform', `translate(${r2(p.cx)} ${r2(p.cy)}) scale(${(p.f / r.ref.f).toFixed(4)}) translate(${r2(-r.ref.cx)} ${r2(-r.ref.cy)})`); }
      else if (r.far !== null) { const f = mix(1, r.far.f, r.leaving ? k : 1 - k); const [x, y] = r.far.o; r.g.setAttribute('transform', `translate(${r2(x)} ${r2(y)}) scale(${f.toFixed(4)}) translate(${r2(-x)} ${r2(-y)})`); }
    }
    type Ends = readonly [Rect, Rect] | null;
    for (const a of this.links) {
      if (a.leaving) {
        const f = (x: Ends): Ends => (x === null || plain ? null : [x[0], mixRect(x[0], x[1], k)]);
        const [s, e] = [f(a.from), f(a.to)];
        a.g.style.opacity = (leave * a.from0).toFixed(3);
        /* its word stands between two things that part: it goes first */
        if (a.words !== null && !plain) a.words.style.opacity = (1 - part(t, 0, 0.22)).toFixed(3);
        if (leave > 0) paint(a, attached(a.l.pts, s, e), 1, drift(a.l, s, e), true);
        continue;
      }
      const g = this.grownBy.get(a.l.id) ?? 1;
      const s1 = this.strength(a.l.id);
      if (t >= 1) { a.g.style.opacity = s1 >= 1 ? '' : s1.toFixed(3); paint(a, a.l.pts, g, [0, 0]); continue; }
      const f = (x: Ends): Ends => (x === null || plain ? null : [x[0], mixRect(x[1], x[0], k)]);
      const [s, e] = [f(a.from), f(a.to)];
      const now = attached(a.l.pts, s, e);
      if (a.was !== null) {
        const w = (x: Ends): Ends => (x === null ? null : [x[0], mixRect(x[0], x[1], k)]);
        const old = attached(a.was.pts, w(a.wasFrom), w(a.wasTo));
        const n = 28;
        const [p, q] = [resample(old, n), resample(now, n)];
        const o = mix(a.s0, s1, k);
        a.g.style.opacity = o >= 1 ? '' : o.toFixed(3);
        paint(a, p.map((x, i): P => [mix(x[0], q[i]![0], k), mix(x[1], q[i]![1], k)]), 1, null);
        if (a.words !== null) a.words.style.opacity = come.toFixed(3);
      } else { a.g.style.opacity = (come * s1).toFixed(3); if (come > 0) paint(a, now, 1, drift(a.l, s, e)); }
    }
    this.layers.signs.style.opacity = come >= 1 ? '' : come.toFixed(3);
    if (t >= 1 && this.morph !== null) {
      for (const g of this.root.querySelectorAll('.is-leaving')) g.remove();
      for (const r of this.rules) if (r.leaving) r.g.remove();
      this.texts = this.texts.filter((a) => a.b !== null); this.links = this.links.filter((a) => !a.leaving); this.rules = this.rules.filter((r) => !r.leaving);
      for (const a of this.texts) if (a.old !== null) a.old.remove();
      this.morph = null;
      this.hooks.onSettled();
    }
  }

  private place(): void {
    const m = mapBox(this.view, this.W, this.H);
    const at = `translate(${r2(m.ox - this.view.x * m.s)} ${r2(m.oy - this.view.y * m.s)}) scale(${m.s.toFixed(5)})`;
    this.root.setAttribute('transform', at); this.follower?.setAttribute('transform', at);
    this.svg.style.setProperty('--sch-k', String(r2(1 / m.s)));
    for (const a of this.texts) { const quiet = a.q.ink.size * m.s < QUIET_PX; if (a.g.classList.contains('is-quiet') !== quiet) a.g.classList.toggle('is-quiet', quiet); }
    this.hooks.onView(this.roamed);
  }

  private readonly step = (): void => {
    this.frame = 0;
    const now = performance.now();
    if (this.morph !== null) { this.at = Math.min(1, (now - this.morph.t0) / this.morph.ms); this.draw(); }
    /* nothing comes while the picture still travels */
    const waits = this.flight !== null && this.state.comes !== undefined;
    if (this.seeing.size > 0 && this.morph === null) {
      for (const [id, x] of this.seeing) { if (x.t0 === null) { if (waits) continue; x.t0 = now; } if (now - x.t0 >= x.after + x.ms) this.seeing.delete(id); }
      if (this.play === null) this.draw();
    }
    if (this.play !== null && this.morph === null && !(waits && this.play.t0 === null)) {
      this.play.t0 ??= now;
      const k = Math.min(1, (now - this.play.t0) / this.play.ms);
      if (k >= 1) this.rest(); else this.played(k);
    }
    if (this.flight !== null) {
      const f = this.flight; const k = Math.min(1, (now - f.t0) / f.ms); const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      this.view = k >= 1 ? f.to : { x: mix(f.from.x, f.to.x, e), y: mix(f.from.y, f.to.y, e), w: mix(f.from.w, f.to.w, e), h: mix(f.from.h, f.to.h, e) };
      if (k >= 1) this.flight = null;
      this.place();
    }
    this.tick();
  };
  private tick(): void { if (this.frame === 0 && (this.morph !== null || this.flight !== null || this.play !== null || this.seeing.size > 0)) this.frame = requestAnimationFrame(this.step); }

  /* -- the view ------------------------------------------------------------------------------------------------------------------- */

  private to(b: Box, fly: boolean): void {
    if (!fly || sameBox(b, this.view)) { this.flight = null; this.view = b; this.place(); return; }
    this.flight = { from: this.view, to: b, t0: performance.now(), ms: cameraMs(this.view, b) };
    this.tick();
  }
  goHome(level: MotionLevel): void { this.roamed = false; this.to(this.home, level === 'full'); this.hooks.onView(false); }
  /** What is meant shall be in the picture: the view glides there, as large as it is, and only when it is outside. */
  look(ids: readonly string[] | null, level: MotionLevel): void {
    if (this.side === null || this.roamed || ids === null) return;
    const rects = ids.map((id) => this.boxOf(id)).filter((r): r is Rect => r !== null);
    if (rects.length === 0) return;
    const x0 = Math.min(...rects.map((r) => r.x)); const y0 = Math.min(...rects.map((r) => r.y)); const x1 = Math.max(...rects.map((r) => r.x + r.w)); const y1 = Math.max(...rects.map((r) => r.y + r.h));
    const v = this.flight?.to ?? this.view;
    if (x0 >= v.x - 0.5 && y0 >= v.y - 0.5 && x1 <= v.x + v.w + 0.5 && y1 <= v.y + v.h + 0.5) return;
    const pad = this.side.laid.unit * 2;
    /* just so far that it is seen with some air; larger than the picture: its beginning */
    const to = (lo: number, hi: number, at: number, size: number): number => (hi - lo + pad * 2 > size ? lo - pad : lo - pad < at ? lo - pad : hi + pad > at + size ? hi + pad - size : at);
    this.to(clampBox(this.all, { x: to(x0, x1, v.x, v.w), y: to(y0, y1, v.y, v.h), w: v.w, h: v.h }, MAX_ZOOM), level === 'full');
  }
  /** An element or a line, in the drawing. */
  boxOf(id: string): Rect | null {
    if (this.side === null) return null;
    const r = this.side.laid.boxes.get(id);
    if (r !== undefined) return r;
    const l = this.side.laid.links.find((q) => q.id === id);
    if (l === undefined) return null;
    const xs = l.pts.map((p) => p[0]); const ys = l.pts.map((p) => p[1]);
    if (l.label !== undefined) { xs.push(l.label.x, l.label.x + l.label.w); ys.push(l.label.y, l.label.y + l.label.h); }
    const ends = [l.from, l.to].map((e) => this.side!.laid.boxes.get(e)).filter((q): q is Rect => q !== undefined);
    for (const e of ends) { xs.push(e.x, e.x + e.w); ys.push(e.y, e.y + e.h); }
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }
  /** The boxes of all words on the stage. */
  words(): Rect[] { return this.texts.filter((a) => a.b !== null).map((a) => this.onStage(a.q)); }
  /** Moves the view just so far that an element is seen (keyboard while zoomed in). */
  reveal(id: string): void {
    const r = this.boxOf(id); if (r === null || this.atHome && !this.larger) return;
    const v = this.view; const p = 12;
    const x = r.x - p < v.x ? r.x - p : r.x + r.w + p > v.x + v.w ? Math.min(r.x - p, r.x + r.w + p - v.w) : v.x;
    const y = r.y - p < v.y ? r.y - p : r.y + r.h + p > v.y + v.h ? Math.min(r.y - p, r.y + r.h + p - v.h) : v.y;
    if (x !== v.x || y !== v.y) { this.view = clampBox(this.all, { ...v, x, y }, MAX_ZOOM); this.place(); }
  }
  zoom(factor: number, x: number, y: number): void { this.roamed = true; this.flight = null; this.view = zoomBox(this.all, this.view, factor, this.toDrawing(x, y), MAX_ZOOM); if (this.atHome) this.roamed = false; this.place(); }
  pan(dx: number, dy: number): boolean { const was = this.view; const next = panBox(this.all, was, dx, dy, this.scale, MAX_ZOOM); if (sameBox(was, next)) return false; this.roamed = true; this.flight = null; this.view = next; this.place(); return true; }
  pinch(start: Box, k: number, p: P, mid: P): void { this.roamed = true; this.flight = null; this.view = pinchBox(this.all, start, k, p, mid, { w: this.W, h: this.H }, MAX_ZOOM); if (this.atHome) this.roamed = false; this.place(); }
  /** Whether there is more to see than fits. */
  get larger(): boolean { return this.view.w < this.all.w - 0.5 || this.view.h < this.all.h - 0.5; }

  /* -- what is said, seen, meant ---------------------------------------------------------------------------------------------------- */

  setState(s: SchemeState, level: MotionLevel): void {
    const first = s.first; const again = this.state.first?.key === first?.key;
    const came = this.state.comes?.key !== s.comes?.key;
    this.state = s;
    if (!again) { this.rest(); if (first !== undefined && level === 'full') this.begin(first); }
    this.stand(came ? s.comes : undefined, level);
    this.apply();
  }

  /* -- there, standing back, gone --------------------------------------------------------------------------------------------------- */

  private strengthIn(map: ReadonlyMap<string, number>, key: string): number { return map.get(key) ?? 1; }
  /** How strong a thing is at this moment. */
  private strength(key: string): number {
    const x = this.seeing.get(key);
    if (x === undefined) return this.wants.get(key) ?? 1;
    return mix(x.from, x.to, x.t0 === null ? 0 : glide(Math.max(0, Math.min(1, (performance.now() - x.t0 - x.after) / x.ms))));
  }
  /** What a state asks of everything on this board. */
  private wanted(stands: Stands | undefined): Map<string, number> { return this.side === null ? new Map() : strengths(this.side.scheme, this.side.laid, this.book, stands); }
  private stand(comes: SchemeState['comes'], level: MotionLevel): void {
    if (this.side === null) return;
    const next = this.wanted(this.state.stands);
    /* on a board one has just come to, what this step brings was not there before */
    if (this.entered) { this.entered = false; this.seeing.clear(); this.wants = comes === undefined ? next : this.wanted(new Map([...(this.state.stands ?? []), ...comes.ids.map((id) => [id, 'notYet'] as const)])); this.draw(); }
    const keys = new Set([...this.wants.keys(), ...next.keys()]);
    const changed = [...keys].flatMap((key) => { const to = next.get(key) ?? 1; const from = this.strength(key); const now = this.seeing.get(key); return (now?.to ?? from) === to && now === undefined ? [] : [{ key, from, to, same: now?.to === to }]; });
    if (level !== 'full' || this.morph !== null && this.state.comes === undefined) { this.seeing.clear(); this.wants = next; if (changed.length > 0) this.draw(); return; }
    const after = comes === undefined ? null : turns(this.side.laid, comes, this.play?.steps ?? [], this.play?.ms ?? 0);
    for (const { key, from, to, same } of changed) {
      const x = this.seeing.get(key);
      /* what is on its way goes on, also what waits for its turn; only when nothing is being told any more it comes now */
      if (same && x !== undefined) { if (this.state.comes === undefined && (x.t0 === null || performance.now() - x.t0 < x.after)) this.seeing.set(key, { ...x, t0: null, after: 0 }); continue; }
      this.seeing.set(key, { from, to, t0: null, after: to > from ? after?.get(key) ?? 0 : 0, ms: to > from && after?.has(key) === true ? COMES_MS : GOES_MS });
    }
    this.wants = next;
    if (this.seeing.size > 0 && this.morph === null) this.draw();
    this.tick();
  }
  /** A line that leads from one thing to the next: drawn as far as they are there. */
  private along(g: SVGElement, r: LaidRule, steps: readonly string[]): void {
    let end = 0;
    steps.forEach((id, i) => {
      const s = this.strength(id);
      if (s <= 0) return;
      const to = lengthOf(r.pts.slice(0, 2 * i + 2)); const x = this.seeing.get(id);
      end = Math.max(end, x !== undefined && x.from === 0 ? mix(end, to, s / x.to) : to);
    });
    const whole = lengthOf(r.pts);
    g.setAttribute('d', end <= 0 ? '' : pathOf(end >= whole - 0.01 ? r.pts : grown(r.pts, end / whole), 0));
  }

  /* -- a form moves (W12) ----------------------------------------------------------------------------------------------------------- */

  private begin(first: NonNullable<SchemeState['first']>): void {
    if (this.side === null) return;
    const { scheme, laid } = this.side;
    const all = first.ids.flatMap((id) => { const m = movementOf(scheme, laid, this.book, id, first.links ?? []); return m === null ? [] : [m]; });
    /* a connection that is meant without its things: it is drawn */
    const alone = (first.links ?? []).filter((id) => laid.links.some((l) => l.id === id) && !all.some((m) => m.steps.some((x) => x.kind === 'draw' && x.link === id)));
    const steps: MoveStep[] = [...all.flatMap((m) => m.steps), ...alone.map((link): MoveStep => ({ kind: 'draw', link, from: 0, to: 0.8 }))];
    if (steps.length === 0) return;
    this.play = { steps, ms: movementMs({ name: 'grow', ms: Math.max(...all.map((m) => m.ms), alone.length > 0 ? 1100 : 0), steps }, first.ms), t0: null };
    this.held = new Set(steps.flatMap((x) => (x.kind === 'light' && x.at > 0 ? [x.id] : [])));
    for (const x of steps) if (x.kind === 'words') this.loosen(x); else if (x.kind === 'trace') { const e = el('path', 'sch-trace'); this.layers.rules.append(e); this.traces.set(x, e); }
    if (this.morph === null) this.played(0);
    this.tick();
  }
  /** One moment of it. */
  private played(k: number): void {
    const lit = new Set<string>();
    for (const x of this.play?.steps ?? []) {
      if (x.kind === 'light') { if (k >= x.at) lit.add(x.id); continue; }
      const p = part(k, x.from, x.to);
      if (x.kind === 'draw') { if (p > 0) lit.add(x.link); this.grownBy.set(x.link, glide(p)); } else if (x.kind === 'strike') {
        for (const e of this.root.querySelectorAll<SVGPathElement>('.sch-strike')) if (e.closest<SVGElement>('[data-id]')?.dataset.id === x.id) { e.setAttribute('pathLength', '1'); e.style.strokeDasharray = `${glide(p).toFixed(3)} 2`; }
      } else if (x.kind === 'words') this.loosely(x.id, travel(p));
      else if (x.kind === 'trace') { const e = this.traces.get(x); e?.setAttribute('d', p <= 0 ? '' : pathOf(p < 1 ? grown(x.pts, glide(p)) : x.pts, 0)); if (e !== undefined) e.style.opacity = (1 - part(k, 0.82, 1)).toFixed(2); }
      else { const far = x.kind === 'rise' ? Math.sin(Math.PI * glide(p)) : 1 - travel(p); this.shifted.set(x.kind === 'slide' ? x.rule : x.id, [x.by[0] * far, x.by[1] * far]); }
    }
    const changed = lit.size !== this.lit.size || [...lit].some((id) => !this.lit.has(id));
    this.lit = lit;
    if (changed) this.apply();
    this.draw();
  }
  /** Everything where it belongs: at the end, and whenever something else begins. */
  private rest(): void {
    if (this.play === null) return;
    this.play = null; this.grownBy.clear(); this.shifted.clear(); this.lit.clear(); this.held.clear();
    for (const e of this.root.querySelectorAll<SVGPathElement>('.sch-strike')) { e.removeAttribute('pathLength'); e.style.strokeDasharray = ''; }
    for (const { a, split } of this.loose.values()) { split.g.remove(); if (a.fresh !== null) a.fresh.style.display = ''; }
    this.loose.clear();
    for (const e of this.traces.values()) e.remove();
    this.traces.clear();
    this.apply();
    if (this.morph === null) this.draw();
  }
  /** A line word by word: some of them begin in the line before. */
  private loosen(x: Extract<MoveStep, { kind: 'words' }>): void {
    const a = this.texts.find((q) => q.b !== null && q.q.id === x.id);
    if (a === undefined || a.fresh === null || a.split !== null) return;
    const { q } = a; const which = new Set(x.which);
    const g = el('g');
    const all = wordsAt(q, this.measure); const top = Math.min(...all.map((w) => w.at[1]));
    /* within a longer line there is less room above a word */
    const up = (y: number): number => (y > top + 0.5 ? Math.max(-0.2, x.by[1] / q.ink.size) : x.by[1] / q.ink.size);
    const parts = all.map((w, i): Part => { const e = drawWord(w, q.ink.face, q.ink.weight, q.ink.size); g.append(e); return { e, e0: null, w: w.w, w0: w.w, a: which.has(i) ? [w.at[0] + x.by[0] / q.ink.size, w.at[1] + up(w.at[1])] : w.at, b: w.at }; });
    a.g.append(g); a.fresh.style.display = 'none';
    this.loose.set(x.id, { a, split: { g, joins: true, parts } });
  }
  private loosely(id: string, k: number): void {
    const l = this.loose.get(id); if (l === undefined) return;
    const { size } = l.a.q.ink;
    for (const w of l.split.parts) if (w.a !== w.b) w.e.style.opacity = part(k, 0, 0.7).toFixed(2);
    for (const w of l.split.parts) w.e.setAttribute('transform', `translate(${r2((mix(w.a![0], w.b[0], k) - w.w / 2) * size)} ${r2((mix(w.a![1], w.b[1], k) + 0.34) * size)})`);
  }
  private apply(): void {
    const s = this.state;
    for (const e of this.root.querySelectorAll<SVGElement>('[data-id]')) {
      const id = e.dataset.id!;
      const c = e.classList;
      /* the words of a thing itself: not the small ones above and beneath them */
      c.toggle('is-now', (this.lit.has(id) || (s.now?.has(id) === true && !this.held.has(id))) && (e.dataset.main === undefined || e.dataset.main === '1'));
      const never = s.never?.has(id) === true;
      c.toggle('is-never', never);
      c.toggle('is-away', s.only === true && never);
      const want = this.wants.get(id) ?? 1;
      c.toggle('is-empty', want === 0); c.toggle('is-back', want === QUIET);
    }
  }
}

/** Under which name its strength is kept: the thing it belongs to, or itself. */
const keyOf = (q: LaidText): string => (q.of === '' ? q.id : q.of);

/** The small sign that a thing opens, in the coordinates of its words: it goes wherever they go. */
function chevron(q: LaidText, at: P, u: number): SVGGElement {
  const g = el('g', 'sch-open') as SVGGElement & { q?: LaidText };
  g.q = q;
  const s = u * 0.3; const [x, y] = [at[0] - q.x, at[1] - q.y];
  g.append(el('path', '', { d: `M${r2(x - s * 0.5)} ${r2(y - s)}L${r2(x + s * 0.5)} ${r2(y)}L${r2(x - s * 0.5)} ${r2(y + s)}` }));
  return g;
}
/** How far the word of a line has gone with its two ends. */
function drift(l: LaidLink, a: readonly [Rect, Rect] | null, b: readonly [Rect, Rect] | null): P {
  const at: P | null = l.label !== undefined ? [l.label.x + l.label.w / 2, l.label.y + l.label.h / 2] : l.glyph !== undefined ? [l.glyph.x, l.glyph.y] : null;
  if (at === null) return [0, 0];
  const by = (x: readonly [Rect, Rect] | null): P => { if (x === null) return [0, 0]; const p = carry(at, x[0], x[1]); return [p[0] - at[0], p[1] - at[1]]; };
  const [p, q] = [by(a), by(b)];
  return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
}

/** Lines that join first make room beside each other, a line that parts goes down first: no word runs over another. */
const sideways = (k: number, joins: boolean): number => (joins ? glide(part(k, 0, 0.62)) : glide(part(k, 0.38, 1)));
const along = (a: P, b: P, k: number, joins: boolean): P => [mix(a[0], b[0], sideways(k, joins)), mix(a[1], b[1], sideways(k, !joins))];
/** The sign of the way back: only one side has it. */
const BACK = '‹';
/** When a word takes the face and the colour it will have. */
const TURN = [0.4, 0.52] as const;
const colourOf = (a: TextActor): string => { const e = a.g.querySelector('text'); return e === null ? '' : getComputedStyle(e).fill; };
interface Word { readonly t: string; readonly bold: boolean; readonly tone?: string; readonly at: P; readonly w: number }
const HERE: P = [0, 0];
function drawWord(w: Word, face: string, weight: number, size: number): SVGTextElement {
  const e = el('text', face === 'serif' ? 'sch-serif' : '', { 'font-size': r2(size), 'font-weight': weight });
  const s = el('tspan', `${w.bold ? 'is-bold' : ''} ${w.tone === undefined ? '' : `is-${w.tone}`}`.trim()); s.textContent = w.t; e.append(s);
  return e;
}
/** The words of a text one by one, their middles from the middle of the whole, in units of its size. */
function wordsAt(q: LaidText, measure: Measure): Word[] {
  const { ink } = q; const out: Word[] = [];
  ink.lines.forEach((l, i) => {
    let x = q.align === 'l' ? 0 : q.align === 'c' ? (q.w - l.w) / 2 : q.w - l.w;
    for (const r of l.runs) for (const piece of r.t.split(/(\s+)/)) {
      if (piece === '') continue;
      const wide = measure(piece, ink.size, r.bold === true ? Math.max(650, ink.weight) : ink.weight, ink.face);
      if (piece.trim() !== '') out.push({ t: piece, bold: r.bold === true, w: wide / ink.size, ...(r.tone === undefined ? {} : { tone: r.tone }), at: [(x + wide / 2 - q.w / 2) / ink.size, ((i + 0.5) * ink.size * ink.lead - q.h / 2) / ink.size] });
      x += wide;
    }
  });
  return out;
}
const same = (a: Laid, b: Laid): boolean => a.texts.length === b.texts.length && a.texts.every((q, i) => q.id === b.texts[i]!.id && sameInk(q.ink, b.texts[i]!.ink));
const sameInk = (a: Ink, b: Ink): boolean => a.lines.length === b.lines.length && a.lines.every((l, i) => l.runs.map((r) => r.t).join('') === b.lines[i]!.runs.map((r) => r.t).join('')) && a.face === b.face;

const textClass = (q: LaidText, more = ''): string => `sch-t is-${q.role} is-${q.tone}${q.strike === true ? ' is-strike' : ''}${more === '' ? '' : ` ${more}`}`;

function drawText(q: LaidText): SVGGElement {
  const g = drawInk(q.ink, q.align, q.w) as SVGGElement & { q?: LaidText };
  g.q = q;
  const step = q.ink.size * q.ink.lead;
  let d = '';
  q.ink.lines.forEach((l, i) => { const x = q.align === 'l' ? 0 : q.align === 'c' ? (q.w - l.w) / 2 : q.w - l.w; d += `M${r2(x)} ${r2(i * step + step / 2)}h${r2(l.w)}`; });
  g.append(el('path', 'sch-quiet', { d, 'stroke-width': r2(q.ink.size * 0.28) }));
  if (q.strike === true) g.append(el('path', 'sch-strike', { d }));
  /* what is meant now: a thin line that grows from left to right, line after line */
  if (q.main === true) q.ink.lines.forEach((l, i) => { const x = q.align === 'l' ? 0 : q.align === 'c' ? (q.w - l.w) / 2 : q.w - l.w; g.append(el('path', 'sch-under', { d: `M${r2(x)} ${r2(i * step + step / 2 + q.ink.size * 0.56)}h${r2(l.w)}`, style: `--n:${q.ink.lines.length};--i:${i}` })); });
  return g;
}

function drawRule(r: LaidRule, u: number): SVGElement {
  if (r.kind === 'frame') { const [a, b] = [r.pts[0]!, r.pts[1]!]; const g = el('rect', `sch-rule is-${r.kind}`, { x: r2(a[0]), y: r2(a[1]), width: r2(b[0] - a[0]), height: r2(b[1] - a[1]), rx: r2(u * 0.9) }); if (r.of !== undefined) g.dataset.id = r.of; return g; }
  if (r.kind === 'dot') return el('circle', 'sch-rule is-dot', { cx: r2(r.pts[0]![0]), cy: r2(r.pts[0]![1]), r: r2(u * 0.2) });
  return el('path', `sch-rule is-${r.kind}`, { d: pathOf(r.pts, r.kind === 'bracket' ? u * 0.45 : 0) });
}

function markOf(mark: string, q: LaidText, u: number, id: string): SVGElement {
  /* at the upper corner, where no arrow arrives */
  const first = q.ink.lines[0]?.w ?? q.w;
  const [cx, cy, s] = [q.x + (q.align === 'c' ? (q.w - first) / 2 : q.align === 'l' ? 0 : q.w - first) - u * 0.36, q.y + u * 0.02, u * 0.18];
  if (mark === 'gap') { const g = el('rect', 'sch-mark is-gap', { x: r2(q.x - u * 0.4), y: r2(q.y - u * 0.22), width: r2(q.w + u * 0.8), height: r2(q.h + u * 0.44), rx: r2(u * 0.3) }); g.dataset.id = id; return g; }
  const g = mark === 'changed' ? el('path', 'sch-mark is-changed', { d: `M${r2(cx)} ${r2(cy - s)}A${r2(s)} ${r2(s)} 0 0 0 ${r2(cx)} ${r2(cy + s)}ZM${r2(cx)} ${r2(cy - s)}A${r2(s)} ${r2(s)} 0 0 1 ${r2(cx)} ${r2(cy + s)}` }) : el('circle', `sch-mark is-${mark}`, { cx: r2(cx), cy: r2(cy), r: r2(s) });
  g.dataset.id = id;
  return g;
}

const beside2 = (pts: readonly P[], d: number): P[] => pts.map((p, i) => {
  const n = (a: P, b: P): P => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
  const a = i > 0 ? n(pts[i - 1]!, p) : null; const b = i < pts.length - 1 ? n(p, pts[i + 1]!) : null;
  if (a === null || b === null) { const m = (a ?? b)!; return [p[0] + m[0] * d, p[1] + m[1] * d]; }
  const k = 1 + a[0] * b[0] + a[1] * b[1];
  return k < 0.2 ? p : [p[0] + ((a[0] + b[0]) / k) * d, p[1] + ((a[1] + b[1]) / k) * d];
});

/** A line as its sign says: single, double, dashed, broken, with a bar; its head; the gap for its words. */
function paint(a: LinkActor, all: readonly P[], k: number, off: P | null, going = false): void {
  const { l } = a;
  const u = l.unit;
  const pts = k < 1 ? grown(all, k) : all;
  if (pts.length < 2 || k <= 0) { a.line.setAttribute('d', ''); a.head.setAttribute('d', ''); return; }
  const [ox, oy] = off ?? [0, 0];
  const hole: Rect | null = off === null ? null : l.label !== undefined ? { x: l.label.x + ox - u * 0.32, y: l.label.y + oy - u * 0.12, w: l.label.w + u * 0.64, h: l.label.h + u * 0.24 } : l.glyph !== undefined ? { x: l.glyph.x + ox - l.glyph.size * 0.6, y: l.glyph.y + oy - l.glyph.size * 0.55, w: l.glyph.size * 1.2, h: l.glyph.size * 1.1 } : l.sign === 'broken' ? (() => { const m = resample(all, 3)[1]!; return { x: m[0] - u * 0.45, y: m[1] - u * 0.45, w: u * 0.9, h: u * 0.9 }; })() : null;
  const r = u * (l.curved === true ? 0 : l.sign === 'arc' ? 1.4 : l.sign === 'angle' ? 0.25 : 0.55);
  const tip = pts[pts.length - 1]!; const tail = pts[0]!;
  const dir = (p: P, q: P): P => { const n = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / n, (q[1] - p[1]) / n]; };
  const before = pts[Math.max(0, pts.length - (pts.length > 8 ? 3 : 2))]!; const after = pts[Math.min(pts.length - 1, pts.length > 8 ? 2 : 1)]!;
  const s = u * (l.sign === 'double' ? 0.5 : 0.42);
  const covered = k < 1 && hole !== null && tip[0] > hole.x && tip[0] < hole.x + hole.w && tip[1] > hole.y && tip[1] < hole.y + hole.h;
  const open = (at: P, d: P): string => { const [x, y] = d; const b: P = [at[0] - x * s, at[1] - y * s]; return `M${r2(b[0] - y * s * 0.62)} ${r2(b[1] + x * s * 0.62)}L${r2(at[0])} ${r2(at[1])}L${r2(b[0] + y * s * 0.62)} ${r2(b[1] - x * s * 0.62)}`; };
  /* two things close together need only the sign between them */
  const pieces = l.glyph !== undefined && l.label === undefined && all.reduce((n, p, i) => (i === 0 ? 0 : n + Math.hypot(p[0] - all[i - 1]![0], p[1] - all[i - 1]![1])), 0) < u * 5 ? [] : gapped(pts, hole);
  let d = '';
  for (const p of pieces) {
    if (l.sign !== 'double') { d += pathOf(p, r); continue; }
    /* the double line stops inside its head */
    const cut = [...p]; const e = cut.length - 1;
    if (p === pieces[pieces.length - 1] && l.head === 'end') { const q = dir(cut[e - 1]!, cut[e]!); cut[e] = [cut[e]![0] - q[0] * s * 0.36, cut[e]![1] - q[1] * s * 0.36]; }
    if (p === pieces[0] && l.head === 'start') { const q = dir(cut[1]!, cut[0]!); cut[0] = [cut[0]![0] - q[0] * s * 0.36, cut[0]![1] - q[1] * s * 0.36]; }
    d += pathOf(beside2(cut, u * 0.12), r) + pathOf(beside2(cut, -u * 0.12), r);
  }
  a.line.setAttribute('d', d);
  let h = '';
  if (l.sign === 'bar') { const [x, y] = dir(before, tip); h = `M${r2(tip[0] - y * u * 0.42)} ${r2(tip[1] + x * u * 0.42)}L${r2(tip[0] + y * u * 0.42)} ${r2(tip[1] - x * u * 0.42)}`; }
  else { if (!covered && (l.head === 'end' || l.head === 'both')) h += open(tip, dir(before, tip)); if (l.head === 'start' || l.head === 'both') h += open(tail, dir(after, tail)); }
  if (l.sign === 'broken' && hole !== null && k >= 0.5) {
    /* beside its word, never on it */
    const free = l.label === undefined ? null : pieces.map((p) => ({ p, n: lengthOf(p) })).sort((a, b) => b.n - a.n)[0];
    const at = free == null ? [hole.x + hole.w / 2, hole.y + hole.h / 2] as const : resample(free.p, 3)[1]!;
    const [x, y, q] = [at[0], at[1], u * 0.2];
    h += `M${r2(x - q)} ${r2(y - q)}L${r2(x + q)} ${r2(y + q)}M${r2(x + q)} ${r2(y - q)}L${r2(x - q)} ${r2(y + q)}`;
  }
  if (l.sign === 'dot') { const q = u * 0.13; h = `M${r2(tail[0] - q)} ${r2(tail[1])}a${r2(q)} ${r2(q)} 0 1 0 ${r2(q * 2)} 0a${r2(q)} ${r2(q)} 0 1 0 ${r2(-q * 2)} 0`; }
  a.head.setAttribute('d', h);
  if (a.words === null) return;
  if (!going) a.words.style.opacity = k >= 1 ? '' : part(k, 0.35, 0.8).toFixed(2);
  const base = l.label === undefined ? '' : `translate(${r2(l.label.x)} ${r2(l.label.y)}) scale(${r2(l.label.w / (l.label.ink.w || 1))})`;
  a.words.setAttribute('transform', `${ox === 0 && oy === 0 ? '' : `translate(${r2(ox)} ${r2(oy)}) `}${base}`);
}
