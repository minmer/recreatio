/**
 * THE SCHEME ON THE SCREEN — one persistent SVG, drawn by hand (no React inside), so that the same element can stand on both sides of a
 * change: it leaves its small place, travels to its large one and grows on the way (W11); lines stay attached to what they connect, and a
 * line can grow while its words are said (W12). Whatever happens during a movement starts from where everything is at that moment.
 *
 * Movement is worked out in `morph.ts`, places in `layout.ts`, zoom and pan in `../viewControl.ts`.
 */

import { sameBox, type Box } from '../camera';
import type { Rect } from '../wordLayout';
import { clampBox, mapBox, panBox, pinchBox, zoomBox } from '../viewControl';
import type { MotionLevel } from '../../../../ui/motion';
import { estimate, SIZE, type Ink, type Measure } from './ink';
import { type Laid, type LaidLink, type LaidRule, type LaidText } from './layout';
import { attached, gapped, glide, grown, linkPairs, mix, mixRect, pairUp, part, pathOf, resample, textKey, type Side } from './morph';
import type { P } from './route';
import type { Scheme } from './scheme';

export interface SchemeState {
  readonly now?: ReadonlySet<string>; readonly before?: ReadonlySet<string>; readonly later?: ReadonlySet<string>; readonly never?: ReadonlySet<string>;
  /** Only what belongs here: the others stand back, nothing moves. */
  readonly only?: boolean;
  /** What is said now, beside the element that is meant. */
  readonly caption?: string;
  /** A line that grows while its words are said. */
  readonly grow?: { readonly id: string; readonly ms: number };
}

/** W11: how long an element travels, and how the change is cut into stages: what goes, what travels, what is new. */
export const TRAVEL_MS = 1150;
const LEAVE = [0, 0.2] as const; const GO = [0.06, 0.88] as const; const COME = [0.78, 1] as const;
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

/** The same words in other lines: each word travels to its own new place. Offsets from the middle of the whole, in its own size. */
interface Split { readonly g: SVGGElement; /** Into fewer lines. */ readonly joins: boolean; readonly parts: readonly { readonly e: SVGTextElement; readonly a: P; readonly b: P }[] }
interface TextActor { readonly split: Split | null; readonly g: SVGGElement; readonly old: SVGGElement | null; readonly fresh: SVGGElement | null; readonly q: LaidText; readonly key: string; readonly a: { cx: number; cy: number; f: number; o: number; w: number } | null; readonly b: { cx: number; cy: number; f: number; w: number } | null }
interface LinkActor { readonly g: SVGGElement; readonly l: LaidLink; readonly line: SVGPathElement; readonly head: SVGPathElement; readonly words: SVGGElement | null; readonly hit: SVGPathElement | null; readonly from: readonly [Rect, Rect] | null; readonly to: readonly [Rect, Rect] | null; readonly was: LaidLink | null; readonly wasFrom: readonly [Rect, Rect] | null; readonly wasTo: readonly [Rect, Rect] | null; readonly leaving: boolean; /** How strong it was when it began to leave. */ readonly from0: number }

export interface EngineHooks {
  readonly onView: (roamed: boolean) => void;
  readonly onSettled: () => void;
}

export class SchemeEngine {
  readonly root: SVGGElement;
  private readonly layers: Record<'rules' | 'soft' | 'links' | 'texts' | 'signs', SVGGElement>;
  private side: Side | null = null;
  private texts: TextActor[] = []; private links: LinkActor[] = []; private rules: { g: SVGElement; leaving: boolean; from0: number }[] = [];
  private all: Box = { x: 0, y: 0, w: 1, h: 1 }; private home: Box = this.all; view: Box = this.all;
  private W = 1; private H = 1;
  private frame = 0; private morph: { t0: number; ms: number; level: MotionLevel } | null = null; private at = 1;
  private flight: { from: Box; to: Box; t0: number; ms: number } | null = null;
  private growing: { id: string; t0: number; ms: number } | null = null; private grownBy = new Map<string, number>();
  private state: SchemeState = {};
  /** The reader moved the view: it stays where they put it. */
  roamed = false;
  /** Moves with the drawing (what is tapped and focused). */
  follower: SVGGElement | null = null;

  constructor(private readonly svg: SVGSVGElement, private readonly hooks: EngineHooks, private readonly measure: Measure = estimate) {
    this.root = el('g', 'sch-view');
    this.layers = { rules: el('g', 'sch-rules'), soft: el('g', 'sch-soft'), links: el('g', 'sch-links'), texts: el('g', 'sch-texts'), signs: el('g', 'sch-signs') };
    this.root.append(this.layers.rules, this.layers.soft, this.layers.links, this.layers.texts, this.layers.signs);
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
  private present(): { texts: Map<string, { cx: number; cy: number; f: number; o: number; w: number }>; blocks: Map<string, Rect>; actors: readonly TextActor[]; links: readonly LinkActor[]; shown: number } {
    const texts = new Map<string, { cx: number; cy: number; f: number; o: number; w: number }>();
    for (const a of this.texts) if (a.b !== null) texts.set(a.q.id, this.where(a, this.at));
    const blocks = new Map<string, Rect>();
    for (const [id, r] of this.side!.laid.boxes) blocks.set(id, this.blockNow.get(id)?.(this.at) ?? r);
    return { texts, blocks, actors: this.texts, links: this.links, shown: this.at >= 1 ? 1 : this.morph?.level === 'reduced' ? this.at : glide(part(this.at, COME[0], COME[1])) };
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
    for (const [id, r] of laid.boxes) { const o = pairs.blocks.get(id); const from = o === undefined ? undefined : oldBlock.get(o); if (from !== undefined) this.blockNow.set(id, (t) => mixRect(from, r, glide(part(t, GO[0], GO[1])))); }
    /* rules */
    this.rules = [];
    const u = laid.unit;
    if (old !== null) for (const r of old.side.laid.rules) { const g = drawRule({ ...r, pts: r.pts.map(([x, y]): P => { const q = putRect({ x, y, w: 0, h: 0 }); return [q.x, q.y]; }) }, old.side.laid.unit * z); this.layers.rules.append(g); this.rules.push({ g, leaving: true, from0: old.shown }); }
    for (const r of laid.rules) { const g = drawRule(r, u); this.layers.rules.append(g); this.rules.push({ g, leaving: false, from0: 1 }); }
    /* the soft surface behind what is meant now */
    for (const [id, r] of laid.boxes) { const p = u * 0.3; this.layers.soft.append(el('rect', 'sch-now', { 'data-id': id, x: r2(r.x - p), y: r2(r.y - p), width: r2(r.w + p * 2), height: r2(r.h + p * 2), rx: r2(u * 0.4) })); }
    /* texts */
    this.texts = [];
    const used = new Set(pairs.texts.values());
    const oldActors = new Map((old?.actors ?? []).map((a) => [a.q.id, a]));
    if (old !== null) for (const a of old.actors) {
      if (a.b === null || used.has(a.q.id)) continue;
      const p = old.texts.get(a.q.id)!; const c = putRect({ x: p.cx, y: p.cy, w: 0, h: 0 });
      const g = el('g', textClass(a.q, 'is-leaving')); g.dataset.id = a.q.of;
      const inner = drawText(a.q); g.append(inner); this.layers.texts.append(g);
      this.texts.push({ split: null, g, old: inner, fresh: null, q: a.q, key: a.key, a: { cx: c.x, cy: c.y, f: p.f * z, o: p.o, w: p.w }, b: null });
    }
    for (const q of laid.texts) {
      const g = el('g', textClass(q)); if (q.of !== '') g.dataset.id = q.of;
      const from = oldActors.get(pairs.texts.get(q.id) ?? ' ');
      const p = from === undefined ? undefined : old!.texts.get(from.q.id);
      const fresh = drawText(q); g.append(fresh);
      let was: SVGGElement | null = null;
      let split: Split | null = null;
      if (from !== undefined && !sameInk(from.q.ink, q.ink)) { split = this.split(from, q); if (split === null) { was = drawText(from.q); g.append(was); } else { g.append(split.g); fresh.style.display = 'none'; } }
      this.layers.texts.append(g);
      const c = p === undefined ? null : putRect({ x: p.cx, y: p.cy, w: 0, h: 0 });
      this.texts.push({ split, g, old: was, fresh, q, key: textKey(scheme, q), a: p === undefined || c === null ? null : { cx: c.x, cy: c.y, f: p.f * z, o: p.o, w: p.w }, b: { cx: q.x + q.w / 2, cy: q.y + q.h / 2, f: q.ink.size, w: q.w } });
    }
    /* lines */
    this.links = [];
    const same2 = old === null || level === 'reduced' ? new Map<string, LaidLink>() : linkPairs(old.side, next, pairs);
    const kept = new Set([...same2.values()].map((l) => l.id));
    const pos = (l: LaidLink): LaidLink => ({ ...l, pts: l.pts.map(([x, y]): P => { const q = putRect({ x, y, w: 0, h: 0 }); return [q.x, q.y]; }), unit: l.unit * z, ...(l.label === undefined ? {} : { label: { ...l.label, ...putRect(l.label) } }), ...(l.glyph === undefined ? {} : { glyph: { ...l.glyph, ...(() => { const q = putRect({ x: l.glyph.x, y: l.glyph.y, w: 0, h: 0 }); return { x: q.x, y: q.y }; })(), size: l.glyph.size * z } }) });
    if (old !== null) for (const l0 of old.side.laid.links) {
      if (kept.has(l0.id)) continue;
      const l = pos(l0);
      const end = (id: string): readonly [Rect, Rect] | null => { const n = back.get(id); const a = old.side.laid.boxes.get(id); const b = n === undefined ? undefined : laid.boxes.get(n); return a === undefined || b === undefined ? null : [putRect(a), b]; };
      this.links.push(this.link(l, true, end(l0.from), end(l0.to), null, null, null, old.links.find((k) => k.l.id === l0.id)?.was == null ? old.shown : 1));
    }
    for (const l of laid.links) {
      const w0 = same2.get(l.id); const w = w0 === undefined ? null : pos(w0);
      const end = (id: string): readonly [Rect, Rect] | null => { const o = pairs.blocks.get(id); const a = o === undefined ? undefined : oldBlock.get(o); const b = laid.boxes.get(id); return a === undefined || b === undefined ? null : [b, a]; };
      const wasEnd = (id: string, oid: string): readonly [Rect, Rect] | null => { const b = laid.boxes.get(id); const a = old?.side.laid.boxes.get(oid); return a === undefined || b === undefined ? null : [putRect(a), b]; };
      this.links.push(this.link(l, false, end(l.from), end(l.to), w, w0 === undefined ? null : wasEnd(l.from, w0.from), w0 === undefined ? null : wasEnd(l.to, w0.to), 1));
    }
    /* small signs: goes deeper, new, a gap, not said here */
    for (const x of scheme.items) {
      const r = laid.boxes.get(x.id); if (r === undefined) continue;
      const main = laid.texts.find((q) => q.id === x.id);
      if (main === undefined) continue;
      if (x.opens !== undefined) {
        const plate = laid.rules.find((p) => p.kind === 'plate' && p.of === x.id);
        const s = u * 0.3;
        const last = main.ink.lines[main.ink.lines.length - 1]!;
        const right = main.align === 'l' ? main.x + last.w : main.align === 'c' ? main.x + (main.w + last.w) / 2 : main.x + main.w;
        const [cx, cy] = plate === undefined ? [right + u * 0.5, main.y + main.h - main.ink.size * main.ink.lead / 2 + s * 0.25] : [r.x + r.w - u * 0.62, r.y + u * 0.72];
        this.layers.signs.append(el('path', 'sch-open', { 'data-id': x.id, d: `M${r2(cx - s * 0.5)} ${r2(cy - s)}L${r2(cx + s * 0.5)} ${r2(cy)}L${r2(cx - s * 0.5)} ${r2(cy + s)}` }));
      }
      if (x.mark !== undefined) this.layers.signs.append(markOf(x.mark, main, u, x.id));
    }
    for (const [id, r] of laid.boxes) { const g = el('circle', 'sch-never', { 'data-id': id, cx: r2(r.x + r.w + u * 0.28), cy: r2(r.y + u * 0.12), r: r2(u * 0.13) }); this.layers.signs.append(g); }
  }

  private link(l: LaidLink, leaving: boolean, from: readonly [Rect, Rect] | null, to: readonly [Rect, Rect] | null, was: LaidLink | null, wasFrom: readonly [Rect, Rect] | null, wasTo: readonly [Rect, Rect] | null, from0: number): LinkActor {
    const g = el('g', `sch-link is-${l.sign}${leaving ? ' is-leaving' : ''}${l.id.startsWith('r:') ? ' is-own' : ''}`); g.dataset.id = l.id; g.dataset.kind = l.kind;
    const line = el('path', 'sch-line'); const head = el('path', 'sch-head');
    g.append(line, head);
    let words: SVGGElement | null = null;
    if (l.label !== undefined) { words = el('g', 'sch-t sch-label'); words.append(drawInk(l.label.ink, 'c', l.label.w)); words.setAttribute('transform', `translate(${r2(l.label.x)} ${r2(l.label.y)}) scale(${r2(l.label.w / (l.label.ink.w || 1))})`); g.append(words); }
    else if (l.glyph !== undefined) { words = el('g', 'sch-t sch-glyph'); const t = el('text', '', { x: r2(l.glyph.x), y: r2(l.glyph.y + l.glyph.size * 0.34), 'font-size': r2(l.glyph.size), 'text-anchor': 'middle' }); t.textContent = l.glyph.t; words.append(t); g.append(words); }
    let hit: SVGPathElement | null = null;
    if (!leaving && l.id.startsWith('l:')) { hit = el('path', 'sch-link-hit', { d: pathOf(l.pts, l.unit * 0.5) }); hit.dataset.id = l.id; g.append(hit); }
    this.layers.links.append(g);
    return { g, l, line, head, words, hit, from, to, was, wasFrom, wasTo, leaving, from0 };
  }

  /** Where the words of a text are at this moment, also in the middle of a movement. */
  private wordsNow(a: TextActor): readonly Word[] {
    const all = wordsAt(a.q, this.measure);
    if (a.split === null || this.at >= 1) return all;
    const k = glide(part(this.at, GO[0], GO[1]));
    return all.map((w, i) => { const p = a.split!.parts[i]; return p === undefined ? w : { ...w, at: along(p, k, a.split!.joins) }; });
  }
  private split(from: TextActor, q: LaidText): Split | null {
    if (from.q.ink.face !== q.ink.face) return null;
    const [was, now] = [this.wordsNow(from), wordsAt(q, this.measure)];
    if (was.length !== now.length || was.some((w, i) => w.t !== now[i]!.t)) return null;
    const g = el('g');
    return { g, joins: q.ink.lines.length <= from.q.ink.lines.length, parts: now.map((w, i) => {
      const e = el('text', q.ink.face === 'serif' ? 'sch-serif' : '', { 'font-size': r2(q.ink.size), 'font-weight': q.ink.weight });
      const s = el('tspan', `${w.bold ? 'is-bold' : ''} ${w.tone === undefined ? '' : `is-${w.tone}`}`.trim()); s.textContent = w.t; e.append(s); g.append(e);
      return { e, a: was[i]!.at, b: w.at };
    }) };
  }

  private where(a: TextActor, t: number): { cx: number; cy: number; f: number; o: number; w: number } {
    const k = glide(part(t, GO[0], GO[1]));
    if (a.a !== null && a.b !== null) return { cx: mix(a.a.cx, a.b.cx, k), cy: mix(a.a.cy, a.b.cy, k), f: a.a.f * (a.b.f / a.a.f) ** k, o: 1, w: mix(a.a.w, a.b.w, k) };
    if (a.b !== null) return { ...a.b, o: this.morph === null && t >= 1 ? 1 : this.morph?.level === 'reduced' ? t : glide(part(t, COME[0], COME[1])) };
    return { ...a.a!, o: a.a!.o * (1 - (this.morph?.level === 'reduced' ? t : part(t, LEAVE[0], LEAVE[1]))) };
  }

  /** One moment of a movement. */
  private draw(): void {
    const t = this.at;
    const plain = this.morph?.level === 'reduced';
    const k = glide(part(t, GO[0], GO[1]));
    const come = t >= 1 ? 1 : plain ? t : glide(part(t, COME[0], COME[1])); const leave = plain ? 1 - t : 1 - part(t, LEAVE[0], LEAVE[1]);
    for (const a of this.texts) {
      const p = this.where(a, t);
      const q = a.q;
      const put = (g: SVGGElement, ink: LaidText) => g.setAttribute('transform', `scale(${(p.f / ink.ink.size).toFixed(4)}) translate(${r2(-ink.w / 2)} ${r2(-ink.h / 2)})`);
      a.g.setAttribute('transform', `translate(${r2(p.cx)} ${r2(p.cy)})`);
      a.g.style.opacity = p.o >= 1 ? '' : p.o.toFixed(3);
      if (a.fresh !== null) put(a.fresh, q);
      if (a.split !== null) {
        if (t >= 1) { a.split.g.remove(); a.fresh!.style.display = ''; } else { a.split.g.setAttribute('transform', `scale(${(p.f / q.ink.size).toFixed(4)})`); for (const w of a.split.parts) { const [x, y] = along(w, k, a.split.joins); w.e.setAttribute('transform', `translate(${r2(x * q.ink.size)} ${r2((y + 0.34) * q.ink.size)})`); } }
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
    for (const r of this.rules) { const o = r.leaving ? leave * r.from0 : come; r.g.style.opacity = o >= 1 ? '' : o.toFixed(3); }
    for (const a of this.links) {
      if (a.leaving) {
        const f = (x: readonly [Rect, Rect] | null): readonly [Rect, Rect] | null => (x === null ? null : [x[0], mixRect(x[0], x[1], k)]);
        a.g.style.opacity = (leave * a.from0).toFixed(3);
        if (leave > 0) paint(a, attached(a.l.pts, f(a.from), f(a.to)), 1, false);
        continue;
      }
      const g = this.grownBy.get(a.l.id) ?? 1;
      if (t >= 1) { a.g.style.opacity = ''; paint(a, a.l.pts, g, true); continue; }
      const f = (x: readonly [Rect, Rect] | null): readonly [Rect, Rect] | null => (x === null ? null : [x[0], mixRect(x[1], x[0], k)]);
      const now = attached(a.l.pts, f(a.from), f(a.to));
      if (a.was !== null) {
        const w = (x: readonly [Rect, Rect] | null): readonly [Rect, Rect] | null => (x === null ? null : [x[0], mixRect(x[0], x[1], k)]);
        const old = attached(a.was.pts, w(a.wasFrom), w(a.wasTo));
        const n = 28;
        const [p, q] = [resample(old, n), resample(now, n)];
        a.g.style.opacity = '';
        paint(a, p.map((x, i): P => [mix(x[0], q[i]![0], k), mix(x[1], q[i]![1], k)]), 1, false);
      } else { a.g.style.opacity = come.toFixed(3); if (come > 0) paint(a, now, 1, false); }
    }
    this.layers.signs.style.opacity = come >= 1 ? '' : come.toFixed(3);
    this.layers.soft.style.opacity = come >= 1 ? '' : come.toFixed(3);
    if (t >= 1 && this.morph !== null) {
      for (const g of this.root.querySelectorAll('.is-leaving')) g.remove();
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
    if (this.growing !== null) {
      const k = Math.min(1, (now - this.growing.t0) / this.growing.ms);
      this.grownBy.set(this.growing.id, k);
      if (k >= 1) { this.grownBy.delete(this.growing.id); this.growing = null; }
      if (this.morph === null) this.draw();
    }
    if (this.flight !== null) {
      const f = this.flight; const k = Math.min(1, (now - f.t0) / f.ms); const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      this.view = k >= 1 ? f.to : { x: mix(f.from.x, f.to.x, e), y: mix(f.from.y, f.to.y, e), w: mix(f.from.w, f.to.w, e), h: mix(f.from.h, f.to.h, e) };
      if (k >= 1) this.flight = null;
      this.place();
    }
    this.tick();
  };
  private tick(): void { if (this.frame === 0 && (this.morph !== null || this.flight !== null || this.growing !== null)) this.frame = requestAnimationFrame(this.step); }

  /* -- the view ------------------------------------------------------------------------------------------------------------------- */

  private to(b: Box, fly: boolean): void {
    if (!fly || sameBox(b, this.view)) { this.flight = null; this.view = b; this.place(); return; }
    this.flight = { from: this.view, to: b, t0: performance.now(), ms: cameraMs(this.view, b) };
    this.tick();
  }
  goHome(level: MotionLevel): void { this.roamed = false; this.to(this.home, level === 'full'); this.hooks.onView(false); }
  /** The camera shows these; it stands still when they are seen and large enough already. */
  look(ids: readonly string[] | null, level: MotionLevel): void {
    if (this.side === null || this.roamed) return;
    const rects = (ids ?? []).map((id) => this.boxOf(id)).filter((r): r is Rect => r !== null);
    if (rects.length === 0) { this.to(this.home, level === 'full'); return; }
    const x0 = Math.min(...rects.map((r) => r.x)); const y0 = Math.min(...rects.map((r) => r.y)); const x1 = Math.max(...rects.map((r) => r.x + r.w)); const y1 = Math.max(...rects.map((r) => r.y + r.h));
    const smallest = Math.min(...this.texts.filter((a) => a.b !== null && (ids ?? []).some((id) => a.q.of === id || a.q.of.startsWith(`${id}/`)) && a.q.main === true).map((a) => a.q.ink.size), this.side.laid.unit * SIZE.element);
    const v = this.flight?.to ?? this.view;
    const seen = x0 >= v.x && y0 >= v.y && x1 <= v.x + v.w && y1 <= v.y + v.h;
    const px = smallest * (this.W / v.w);
    if (seen && px >= 11) return;
    const aspect = this.H / this.W;
    const pad = this.side.laid.unit * 2;
    const need = Math.max(x1 - x0 + pad * 2, (y1 - y0 + pad * 2) / aspect);
    const w = Math.max(need, Math.min(this.home.w, (this.W * smallest) / 15));
    const box = clampBox(this.all, { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - (w * aspect) / 2, w, h: w * aspect }, MAX_ZOOM);
    this.to(box, level === 'full');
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
    const g = s.grow; const was = this.state.grow;
    this.state = s;
    if (g !== undefined && was?.id !== g.id && level === 'full') { this.growing = { id: g.id, t0: performance.now(), ms: Math.max(400, Math.min(1500, g.ms)) }; this.grownBy.set(g.id, 0); this.draw(); this.tick(); }
    if (g === undefined && this.growing !== null) { this.grownBy.delete(this.growing.id); this.growing = null; if (this.morph === null) this.draw(); }
    this.apply();
  }
  private apply(): void {
    const s = this.state;
    const some = s.now !== undefined || s.before !== undefined || s.later !== undefined || s.never !== undefined;
    for (const e of this.root.querySelectorAll<SVGElement>('[data-id]')) {
      const id = e.dataset.id!;
      const c = e.classList;
      c.toggle('is-now', s.now?.has(id) === true);
      c.toggle('is-later', some && s.later?.has(id) === true);
      const never = s.never?.has(id) === true;
      c.toggle('is-never', never);
      c.toggle('is-away', s.only === true && never);
    }
  }
}

/** Lines that join first make room beside each other, a line that parts goes down first: no word runs over another. */
const along = (w: { readonly a: P; readonly b: P }, k: number, joins: boolean): P => {
  const [first, then] = [glide(part(k, 0, 0.62)), glide(part(k, 0.38, 1))];
  return joins ? [mix(w.a[0], w.b[0], first), mix(w.a[1], w.b[1], then)] : [mix(w.a[0], w.b[0], then), mix(w.a[1], w.b[1], first)];
};
interface Word { readonly t: string; readonly bold: boolean; readonly tone?: string; readonly at: P }
/** The words of a text one by one, from its middle, in units of its size. */
function wordsAt(q: LaidText, measure: Measure): Word[] {
  const { ink } = q; const out: Word[] = [];
  ink.lines.forEach((l, i) => {
    let x = q.align === 'l' ? 0 : q.align === 'c' ? (q.w - l.w) / 2 : q.w - l.w;
    for (const r of l.runs) for (const piece of r.t.split(/(\s+)/)) {
      if (piece === '') continue;
      if (piece.trim() !== '') out.push({ t: piece, bold: r.bold === true, ...(r.tone === undefined ? {} : { tone: r.tone }), at: [(x - q.w / 2) / ink.size, ((i + 0.5) * ink.size * ink.lead - q.h / 2) / ink.size] });
      x += measure(piece, ink.size, r.bold === true ? Math.max(650, ink.weight) : ink.weight, ink.face);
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
  return g;
}

function drawRule(r: LaidRule, u: number): SVGElement {
  if (r.kind === 'frame' || r.kind === 'plate') { const [a, b] = [r.pts[0]!, r.pts[1]!]; const g = el('rect', `sch-rule is-${r.kind}`, { x: r2(a[0]), y: r2(a[1]), width: r2(b[0] - a[0]), height: r2(b[1] - a[1]), rx: r2(u * (r.kind === 'plate' ? 0.55 : 0.9)) }); if (r.of !== undefined) g.dataset.id = r.of; return g; }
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
function paint(a: LinkActor, all: readonly P[], k: number, still: boolean): void {
  const { l } = a;
  const u = l.unit;
  const pts = k < 1 ? grown(all, k) : all;
  if (pts.length < 2) { a.line.setAttribute('d', ''); a.head.setAttribute('d', ''); return; }
  const hole: Rect | null = !still ? null : l.label !== undefined ? { x: l.label.x - u * 0.32, y: l.label.y - u * 0.12, w: l.label.w + u * 0.64, h: l.label.h + u * 0.24 } : l.glyph !== undefined ? { x: l.glyph.x - l.glyph.size * 0.6, y: l.glyph.y - l.glyph.size * 0.55, w: l.glyph.size * 1.2, h: l.glyph.size * 1.1 } : l.sign === 'broken' ? (() => { const m = resample(all, 3)[1]!; return { x: m[0] - u * 0.45, y: m[1] - u * 0.45, w: u * 0.9, h: u * 0.9 }; })() : null;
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
  if (l.sign === 'bar' && k >= 1) { const [x, y] = dir(before, tip); h = `M${r2(tip[0] - y * u * 0.42)} ${r2(tip[1] + x * u * 0.42)}L${r2(tip[0] + y * u * 0.42)} ${r2(tip[1] - x * u * 0.42)}`; }
  else { if (!covered && (l.head === 'end' || l.head === 'both')) h += open(tip, dir(before, tip)); if (l.head === 'start' || l.head === 'both') h += open(tail, dir(after, tail)); }
  if (l.sign === 'broken' && hole !== null && k >= 0.5) { const [x, y, q] = [hole.x + hole.w / 2, hole.y + hole.h / 2, u * 0.2]; h += `M${r2(x - q)} ${r2(y - q)}L${r2(x + q)} ${r2(y + q)}M${r2(x + q)} ${r2(y - q)}L${r2(x - q)} ${r2(y + q)}`; }
  if (l.sign === 'dot') { const q = u * 0.13; h = `M${r2(tail[0] - q)} ${r2(tail[1])}a${r2(q)} ${r2(q)} 0 1 0 ${r2(q * 2)} 0a${r2(q)} ${r2(q)} 0 1 0 ${r2(-q * 2)} 0`; }
  a.head.setAttribute('d', h);
  if (a.words !== null) a.words.style.opacity = still && k >= 1 ? '' : still ? part(k, 0.35, 0.8).toFixed(2) : '0';
}
