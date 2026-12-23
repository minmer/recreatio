/**
 * 2026-12-18 — THE SCENE, DRAWN (imperative, like the axes of a frame: the builder gives every thing of a scene one
 * group, the loop calls these functions when a name the group reads changed; only changed attributes are written).
 * <code>
 *   element     a default card (when its kind has no shapes): rect + words; colour by value; ports as small circles
 *               (`data-port`, shown while connecting); the number by value; the state as a coloured pill with a word
 *   connection  the path (route of the layout, or straight between its ports), its sort as a class (wire, pipe, bond,
 *               arrow, plus, minus, relation), arrow heads, a sign badge (+/−), a relation's words; width and colour by
 *               value; moving dots (CSS animation; speed ∝ |flow|, direction = sign, still at 0) and, for reduced motion,
 *               a static arrow (CSS decides which shows: `data-motion` on <html>, prefers-reduced-motion)
 *   overlay     callouts with leader lines; blank callouts as slots (`data-slot`) with the card placed on them
 *   2026-12-20  a place (dashed until something lies in it), fields to write into (`data-field`), the words under a part
 *               (`caption`), and right / wrong / not yet as a badge (✓ ✗ –: a sign and a colour) at places, fields, parts and
 *               connections
 * </code>
 * Colours only by classes and theme variables (light and dark); words ≥ 11 px at 330 px drawing width.
 */

import { toNum } from '../expr';
import type { Thing } from '../liveThings';
import type { MarkStatus } from './marks';
import type { SceneRun } from './run';
import { colorOf, flowLook, FLOW, numberText, rangeOf, widthOf } from './visual';
import type { Spot } from './wordLayout';
import type { KindLook } from './sceneLook';

/** Where the scene stands in the drawing: a point of the world → the drawing, and how long a world unit is. */
export interface ScenePlace {
  readonly at: (x: number, y: number) => readonly [number, number];
  readonly k: number;
}

/** Words the drawing needs (from `scene.json`). */
export type SceneWord = (key: string) => string;

const NS = 'http://www.w3.org/2000/svg';
const r2 = (n: number): string => String(Math.round(n * 100) / 100);

/* -- writing only what changed ------------------------------------------------------------------------------------------ */

class Paper {
  private readonly kids = new Map<string, SVGElement>();
  private used = new Set<string>();

  constructor(private readonly g: Element) {}

  begin(): void { this.used = new Set(); }

  el(key: string, tag: string, cls: string): SVGElement {
    let el = this.kids.get(key);
    if (el === undefined) {
      el = document.createElementNS(NS, tag) as SVGElement;
      el.setAttribute('class', cls);
      this.g.appendChild(el);
      this.kids.set(key, el);
    }
    this.used.add(key);
    if (el.getAttribute('display') === 'none') el.removeAttribute('display');
    return el;
  }

  end(): void {
    for (const [key, el] of this.kids) if (!this.used.has(key) && el.getAttribute('display') !== 'none') el.setAttribute('display', 'none');
  }
}

const PAPERS = new WeakMap<Element, Paper>();
const paperOf = (g: Element): Paper => {
  let p = PAPERS.get(g);
  if (p === undefined) { p = new Paper(g); PAPERS.set(g, p); }
  return p;
};

function set(el: Element, name: string, value: string | null): void {
  const was = el.getAttribute(name);
  if (value === null) { if (was !== null) el.removeAttribute(name); return; }
  if (was !== value) el.setAttribute(name, value);
}

function css(el: SVGElement, name: string, value: string | null): void {
  const was = el.style.getPropertyValue(name);
  if (value === null) { if (was !== '') el.style.removeProperty(name); return; }
  if (was !== value) el.style.setProperty(name, value);
}

function text(el: Element, value: string): void {
  if (el.textContent !== value) el.textContent = value;
}

/* -- look ------------------------------------------------------------------------------------------------------------- */

/** The range of a look mapping: given, else over every thing it applies to. */
function range(scene: SceneRun, key: 'color' | 'width', i: number, things: readonly Thing[]): readonly [number, number] {
  const m = scene.spec.look[key][i];
  if (m === undefined) return [0, 1];
  if (m.min !== null && m.max !== null) return [m.min, m.max];
  return rangeOf(things.filter((t) => scene.lookAt(key, t) === i).map((t) => scene.lookValue(key, t)).filter((v): v is number => v !== null), m.min, m.max);
}

/** The colour by value of a thing — `null`: none applies. */
function colourOf(scene: SceneRun, t: Thing, all: () => readonly Thing[]): string | null {
  const v = scene.lookValue('color', t);
  if (v === null) return null;
  const i = scene.lookAt('color', t);
  const [lo, hi] = range(scene, 'color', i, all());
  return colorOf(v, lo, hi, scene.spec.look.color[i]!.scheme);
}

/** The network's states are shown by line style and colour (red, dashed, faint) — the whole has its word once, at the top; a rule kernel's own states stand as pills at their element. */
const QUIET = new Set(['short', 'open', 'floating', 'singular']);

/** The word and tone of a thing's state — `null`: no state. */
export function stateOf(scene: SceneRun, value: unknown, word: SceneWord, t: Thing | null = null): { label: string; tone: string; quiet?: boolean } | null {
  if (typeof value !== 'string' || value === '') return null;
  const own = scene.stateWord(value, t);
  if (own !== null) return { label: own.label, tone: own.tone, quiet: own.quiet };
  if (value === 'short') return { label: word('state.short'), tone: 'danger' };
  if (value === 'open') return { label: word('state.open'), tone: 'warn' };
  if (value === 'floating') return { label: word('state.floating'), tone: 'muted' };
  if (value === 'singular') return { label: word('state.singular'), tone: 'danger' };
  return { label: value, tone: 'info' };
}

/** A pill with words (a state, a number): rect + text, centred at (x, y). */
function pill(p: Paper, key: string, cls: string, x: number, y: number, words: string, fs: number): void {
  const w = words.length * fs * 0.58 + fs * 0.9;
  const h = fs * 1.45;
  const bg = p.el(`${key}b`, 'rect', `${cls} sc-pill-bg`);
  set(bg, 'x', r2(x - w / 2)); set(bg, 'y', r2(y - h / 2)); set(bg, 'width', r2(w)); set(bg, 'height', r2(h)); set(bg, 'rx', r2(h / 2));
  const t = p.el(`${key}t`, 'text', `${cls} sc-pill-text`);
  set(t, 'x', r2(x)); set(t, 'y', r2(y)); set(t, 'font-size', r2(fs));
  text(t, words);
}

/** Right, wrong, not yet: a badge with a sign of its own (never the colour alone). */
function badge(p: Paper, key: string, status: MarkStatus | null, x: number, y: number, fs: number): void {
  if (status === null) return;
  const r = fs * 0.62;
  const disc = p.el(`${key}c`, 'circle', 'sc-mark');
  set(disc, 'cx', r2(x)); set(disc, 'cy', r2(y)); set(disc, 'r', r2(r)); set(disc, 'data-mark', status);
  const sign = p.el(`${key}s`, 'path', 'sc-mark-sign');
  const k = r * 0.45;
  set(sign, 'data-mark', status);
  set(sign, 'stroke-width', r2(fs * 0.17));
  set(sign, 'd', status === 'right' ? `M${r2(x - k)} ${r2(y + k * 0.1)} L${r2(x - k * 0.2)} ${r2(y + k * 0.8)} L${r2(x + k)} ${r2(y - k * 0.7)}`
    : status === 'wrong' ? `M${r2(x - k * 0.8)} ${r2(y - k * 0.8)} L${r2(x + k * 0.8)} ${r2(y + k * 0.8)} M${r2(x + k * 0.8)} ${r2(y - k * 0.8)} L${r2(x - k * 0.8)} ${r2(y + k * 0.8)}`
      : `M${r2(x - k * 0.7)} ${r2(y)} L${r2(x + k * 0.7)} ${r2(y)}`);
}

/** The middle of a pill that stands at its spot — its words may have changed since (a running number). */
const pillX = (at: Spot, words: string, size: number): number =>
  at.dx + (at.anchor === 'middle' ? 0 : (at.anchor === 'start' ? 1 : -1) * (words.length * size * 0.58 + size * 0.9) / 2);

/* -- an element ------------------------------------------------------------------------------------------------------- */

export function drawElement(g: Element, scene: SceneRun, t: Thing, place: ScenePlace, word: SceneWord, all: () => readonly Thing[]): void {
  const p = paperOf(g);
  p.begin();
  const fs = scene.fontSize() * place.k;
  const [X, Y] = place.at(toNum(t.env.x), toNum(t.env.y));
  const [w0, h0] = scene.sizeOf(t);
  const w = w0 * place.k;
  const h = h0 * place.k;
  const card = t.kind.spec.shapes.length === 0;
  const colour = card ? colourOf(scene, t, all) : null;
  const slot = scene.sceneOf(t)?.slot ?? null;
  const fields = scene.fieldsOf(t);
  set(g, 'data-place', slot === null ? null : t.contents.length === 0 ? 'empty' : 'filled');
  if (card && slot !== null) {
    /* a place: dashed until something lies in it; with fields, the place is the upper part of a solid card */
    const bare = fields.length === 0;
    const rect = p.el('place', 'rect', bare ? 'sc-place' : 'sc-card sc-place-card');
    set(rect, 'x', r2(X - w / 2)); set(rect, 'y', r2(Y - h / 2)); set(rect, 'width', r2(w)); set(rect, 'height', r2(h)); set(rect, 'rx', r2(fs * 0.4));
    const [sx, sy] = place.at(toNum(t.env.x) + slot.at[0], toNum(t.env.y) + slot.at[1]);
    if (!bare) {
      const ih = fs * 2.2;
      const inner = p.el('slot', 'rect', 'sc-place');
      set(inner, 'x', r2(X - w / 2 + fs * 0.35)); set(inner, 'y', r2(sy - ih / 2)); set(inner, 'width', r2(w - fs * 0.7)); set(inner, 'height', r2(ih)); set(inner, 'rx', r2(fs * 0.4));
    }
    const own = String(t.env.text ?? '').trim() || slot.label;
    if (t.contents.length === 0 && own !== '') {
      const label = p.el('text', 'text', 'sc-place-text');
      set(label, 'x', r2(sx)); set(label, 'y', r2(sy)); set(label, 'font-size', r2(fs));
      text(label, own);
    }
  } else if (card && scene.sceneOf(t)?.picture != null) {
    /* 2026-12-23 — a picture: the image in its box (cover or contain), at its strength; the scene's backdrop stands behind everything */
    drawPicture(g, p, scene, t, X, Y, w, h, fs);
  } else if (card && scene.sceneOf(t)?.look != null) {
    drawLooked(g, p, scene, t, scene.sceneOf(t)!.look!, X, Y, w, h, fs, colour);
  } else if (card) {
    const rect = p.el('card', 'rect', 'sc-card');
    set(rect, 'x', r2(X - w / 2)); set(rect, 'y', r2(Y - h / 2)); set(rect, 'width', r2(w)); set(rect, 'height', r2(h));
    set(rect, 'rx', r2(Math.min(h / 2, fs * 0.6)));
    if (colour !== null) {
      css(rect, 'fill', colour);
      rect.classList.add('is-valued');
    } else { css(rect, 'fill', null); rect.classList.remove('is-valued'); }
    const words = scene.cardWords(t);
    const size = words.size * place.k;
    words.lines.forEach((line, i) => {
      const label = p.el(i === 0 ? 'text' : `text${i}`, 'text', 'sc-card-text');
      set(label, 'x', r2(X)); set(label, 'y', r2(Y + (i - (words.lines.length - 1) / 2) * size * 1.08)); set(label, 'font-size', r2(size));
      text(label, line);
    });
  }
  /* the words under (beside) the part */
  const laid = scene.words?.at.get(t.id);
  const ws = scene.words === null ? fs : scene.words.size * place.k;
  const caption = laid?.caption === null ? [] : scene.captionLines(t);
  if (laid?.caption != null) {
    const at = laid.caption;
    const [cx, cy] = place.at(toNum(t.env.x) + at.dx, toNum(t.env.y) + at.dy);
    caption.forEach((line, i) => {
      const c = p.el(i === 0 ? 'caption' : `caption${i}`, 'text', 'sc-caption-text');
      set(c, 'class', at.anchor === 'middle' ? 'sc-caption-text' : `sc-caption-text is-${at.anchor}`);
      set(c, 'x', r2(cx)); set(c, 'y', r2(cy + (i - (caption.length - 1) / 2) * ws * 1.15)); set(c, 'font-size', r2(ws));
      text(c, line);
    });
  } else if (caption.length > 0) {
    const at = scene.captionAt(t);
    const [cx, cy] = place.at(at.x, at.y);
    caption.forEach((line, i) => {
      const c = p.el(i === 0 ? 'caption' : `caption${i}`, 'text', `sc-caption-text${at.beside ? ' is-beside' : ''}`);
      set(c, 'x', r2(cx)); set(c, 'y', r2(cy + (at.beside ? i - (caption.length - 1) / 2 : i) * fs * 1.15)); set(c, 'font-size', r2(fs));
      text(c, line);
    });
  }
  /* what is written into it, or is to be written */
  for (const f of fields) {
    const [fx, fy] = place.at(f.x, f.y);
    const fw = f.w * place.k;
    const fh = f.h * place.k;
    const mark = scene.marks.seen(`field:${t.id}.${f.name}`);
    if (f.open) {
      const box = p.el(`f:${f.name}`, 'rect', `sc-field`);
      set(box, 'x', r2(fx - fw / 2)); set(box, 'y', r2(fy - fh / 2)); set(box, 'width', r2(fw)); set(box, 'height', r2(fh)); set(box, 'rx', r2(fs * 0.3));
      set(box, 'data-field', `${t.id}.${f.name}`);
      set(box, 'data-mark', mark);
      set(box, 'aria-label', f.said === '' ? f.label : `${f.label}: ${f.said}`); // i18n-ignore: puts two texts together
    }
    const said = p.el(`ft:${f.name}`, 'text', f.said === '' ? 'sc-field-text is-empty' : 'sc-field-text');
    set(said, 'class', f.said === '' ? 'sc-field-text is-empty' : 'sc-field-text');
    set(said, 'x', r2(fx)); set(said, 'y', r2(fy)); set(said, 'font-size', r2(fs));
    text(said, f.said === '' && f.open ? f.label : f.said);
    badge(p, `fm:${f.name}`, mark, fx + fw / 2, fy - fh / 2, fs);
  }
  /* the number by value — above the element */
  const n = scene.lookValue('number', t);
  const nm = scene.spec.look.number[scene.lookAt('number', t)] ?? null;
  if (n !== null && nm !== null && laid?.num !== null) {
    const [nx, ny] = laid === undefined ? [X, Y - h / 2 - fs * 0.95] : place.at(toNum(t.env.x) + pillX(laid.num, numberText(n, nm.digits, nm.unit), scene.words!.size), toNum(t.env.y) + laid.num.dy);
    pill(p, 'num', 'sc-num', nx, ny, numberText(n, nm.digits, nm.unit), ws);
  }
  /* the state — below the element */
  const st = stateOf(scene, t.env.state, word, t);
  set(g, 'data-state', typeof t.env.state === 'string' && t.env.state !== '' ? t.env.state : null);
  if (st !== null && st.quiet !== true && !QUIET.has(String(t.env.state))) {
    const at = laid?.state == null ? scene.stateAt(t, st.label) : { x: toNum(t.env.x) + pillX(laid.state, st.label, scene.words!.size), y: toNum(t.env.y) + laid.state.dy };
    const [px, py] = place.at(at.x, at.y);
    pill(p, 'state', `sc-state is-${st.tone}`, px, py, st.label, laid?.state == null ? fs : ws);
  }
  set(g, 'data-damaged', toNum(t.env.damaged) > 0 ? '1' : null);
  /* right, wrong, not yet */
  badge(p, 'mark', scene.marks.seen(`place:${t.id}`) ?? scene.marks.seen(`part:${t.id}`) ?? scene.marks.seen(`order:${t.id}`), X + w / 2, Y - h / 2, fs);
  /* the ports (shown while connecting, or when the element takes connections) */
  const dock = (key: string, ref: string, sort: string, px: number, py: number, cls: string) => {
    /* a larger invisible circle to hit with a finger, the small one to see */
    const hit = p.el(`h:${key}`, 'circle', 'sc-port-hit');
    set(hit, 'cx', r2(px)); set(hit, 'cy', r2(py)); set(hit, 'r', r2(fs * 0.95));
    set(hit, 'data-port', ref);
    const c = p.el(`p:${key}`, 'circle', cls);
    set(c, 'cx', r2(px)); set(c, 'cy', r2(py)); set(c, 'r', r2(Math.max(3, fs * (cls === 'sc-port' ? 0.32 : 0.42))));
    set(c, 'data-port', ref);
    set(c, 'data-sort', sort);
  };
  const docks = scene.connectable(t);
  for (const port of scene.portsOf(t)) {
    if (port.name === '' || !docks) continue;
    const [px, py] = place.at(port.x, port.y);
    dock(port.name, port.ref, port.sort, px, py, 'sc-port');
  }
  /* the element as a port (no ports of its own): a handle at its right edge to draw from; dropping anywhere on it docks */
  if (docks && scene.sceneOf(t)?.ports.length === 0) dock('', t.id, scene.sceneOf(t)?.port ?? 'node', X + w / 2, Y, 'sc-port is-whole');
  p.end();
}

/* -- 2026-12-23: a card with a look, a picture ------------------------------------------------------------------------------ */

/**
 * A CARD WITH A LOOK (`sceneLook.ts`): its shape (a sticky note with a fold, a ghost dashed, a quote with a bar, an island, the core with
 * a second ring, a story with a band), its tone (a class — the colours stay with the theme), its icon, its words of the zoom level shown
 * now (wrapped into the box) and a second line (`sub`). Far away a card without words of that level shows its icon large.
 */
function drawLooked(g: Element, p: Paper, scene: SceneRun, t: Thing, look: KindLook, X: number, Y: number, w: number, h: number, fs: number, colour: string | null): void {
  const own = scene.lookOf(t);
  set(g, 'data-shape', look.shape);
  set(g, 'data-tone', own?.tone ?? look.tone);
  const x0 = X - w / 2;
  const y0 = Y - h / 2;
  const rx = look.shape === 'pill' ? h / 2 : look.shape === 'island' ? Math.min(h / 2, fs * 1.4) : look.shape === 'note' ? fs * 0.18 : Math.min(h / 2, fs * 0.6);
  if (look.shape === 'core') {
    const ring = p.el('ring', 'rect', 'sc-core-ring');
    const d = fs * 0.4;
    set(ring, 'x', r2(x0 - d)); set(ring, 'y', r2(y0 - d)); set(ring, 'width', r2(w + 2 * d)); set(ring, 'height', r2(h + 2 * d)); set(ring, 'rx', r2(rx + d));
  }
  const rect = p.el('card', 'rect', 'sc-card');
  set(rect, 'x', r2(x0)); set(rect, 'y', r2(y0)); set(rect, 'width', r2(w)); set(rect, 'height', r2(h)); set(rect, 'rx', r2(rx));
  css(rect, 'fill', colour);
  if (look.shape === 'note') {
    const f = Math.min(w, h) * 0.22;
    const fold = p.el('fold', 'path', 'sc-fold');
    set(fold, 'd', `M${r2(x0 + w - f)} ${r2(y0)} L${r2(x0 + w)} ${r2(y0 + f)} L${r2(x0 + w - f)} ${r2(y0 + f)} Z`);
  }
  if (look.shape === 'quote') {
    const bar = p.el('bar', 'rect', 'sc-quote-bar');
    set(bar, 'x', r2(x0 + fs * 0.22)); set(bar, 'y', r2(y0 + fs * 0.3)); set(bar, 'width', r2(fs * 0.2)); set(bar, 'height', r2(Math.max(1, h - fs * 0.6))); set(bar, 'rx', r2(fs * 0.1));
  }
  if (look.shape === 'story') {
    const band = p.el('band', 'path', 'sc-band');
    const b = Math.min(h * 0.18, fs * 0.42);
    set(band, 'd', `M${r2(x0)} ${r2(y0 + rx)} Q${r2(x0)} ${r2(y0)} ${r2(x0 + rx)} ${r2(y0)} L${r2(x0 + w - rx)} ${r2(y0)} Q${r2(x0 + w)} ${r2(y0)} ${r2(x0 + w)} ${r2(y0 + rx)} L${r2(x0 + w)} ${r2(y0 + b)} L${r2(x0)} ${r2(y0 + b)} Z`);
  }
  const words = scene.cardWords(t);
  const sub = scene.level === 'far' ? '' : own?.sub ?? '';
  const icon = look.icon;
  if (words.lines.length === 0 && icon !== '') {
    /* nothing to say at this distance: the icon says what it is */
    const big = p.el('icon', 'text', 'sc-icon is-big');
    set(big, 'x', r2(X)); set(big, 'y', r2(Y)); set(big, 'font-size', r2(Math.min(h * 0.62, fs * 1.8 * look.words)));
    text(big, icon);
    return;
  }
  const shift = icon === '' ? 0 : fs * 0.45;
  if (icon !== '') {
    const ic = p.el('icon', 'text', 'sc-icon');
    set(ic, 'x', r2(x0 + fs * (look.shape === 'quote' ? 0.85 : 0.6))); set(ic, 'y', r2(y0 + fs * 0.72)); set(ic, 'font-size', r2(fs * 0.8));
    text(ic, icon);
  }
  const lift = sub === '' ? 0 : fs * 0.42;
  words.lines.forEach((line, i) => {
    const label = p.el(i === 0 ? 'text' : `text${i}`, 'text', 'sc-card-text');
    set(label, 'x', r2(X + shift)); set(label, 'y', r2(Y - lift + (i - (words.lines.length - 1) / 2) * words.size * 1.12)); set(label, 'font-size', r2(words.size));
    text(label, line);
  });
  if (sub !== '') {
    const line = p.el('sub', 'text', 'sc-sub');
    set(line, 'x', r2(X + shift)); set(line, 'y', r2(y0 + h - fs * 0.6)); set(line, 'font-size', r2(fs * 0.72));
    text(line, sub);
  }
}

/** The layer of the backdrop: the first child of the drawing, under everything (one per picture thing). */
function backdropLayer(g: Element, id: string): Element | null {
  const root = (g as SVGElement).ownerSVGElement;
  if (root === null) return null;
  let layer = root.querySelector(`:scope > g.sc-backdrop[data-of="${CSS.escape(id)}"]`);
  if (layer === null) {
    layer = document.createElementNS(NS, 'g');
    layer.setAttribute('class', 'sc-backdrop');
    layer.setAttribute('data-of', id);
    layer.setAttribute('aria-hidden', 'true');
    root.insertBefore(layer, root.firstChild);
  }
  return layer;
}

/** A PICTURE: in its box, or — `background` — over the whole scene behind everything, faded. */
function drawPicture(g: Element, p: Paper, scene: SceneRun, t: Thing, X: number, Y: number, w: number, h: number, fs: number): void {
  const look = scene.lookOf(t);
  const kind = scene.sceneOf(t)!.picture!;
  const src = look?.src ?? null;
  const fit = (look?.fit ?? kind.fit) === 'contain' ? 'xMidYMid meet' : 'xMidYMid slice';
  const opacity = look?.opacity ?? kind.opacity;
  if (look?.background === true) {
    const layer = backdropLayer(g, t.id);
    if (layer === null) return;
    let img = layer.querySelector('image');
    if (img === null) { img = document.createElementNS(NS, 'image'); img.setAttribute('class', 'sc-picture is-backdrop'); layer.appendChild(img); }
    const box = scene.frameBox;
    set(img, 'x', r2(box.x)); set(img, 'y', r2(box.y)); set(img, 'width', r2(box.w)); set(img, 'height', r2(box.h));
    set(img, 'preserveAspectRatio', fit); set(img, 'opacity', r2(opacity));
    set(img, 'href', src);
    set(g, 'data-backdrop', '1');
    return;
  }
  const frame = p.el('frame', 'rect', 'sc-card sc-picture-frame');
  set(frame, 'x', r2(X - w / 2)); set(frame, 'y', r2(Y - h / 2)); set(frame, 'width', r2(w)); set(frame, 'height', r2(h)); set(frame, 'rx', r2(Math.min(h / 2, fs * 0.4)));
  if (src === null) return;
  const img = p.el('pic', 'image', 'sc-picture');
  set(img, 'x', r2(X - w / 2)); set(img, 'y', r2(Y - h / 2)); set(img, 'width', r2(w)); set(img, 'height', r2(h));
  set(img, 'preserveAspectRatio', fit); set(img, 'opacity', r2(opacity));
  set(img, 'href', src);
}

/* -- a connection ----------------------------------------------------------------------------------------------------- */

function pathOf(pts: readonly (readonly [number, number])[]): string {
  return pts.map((q, i) => `${i === 0 ? 'M' : 'L'}${r2(q[0])} ${r2(q[1])}`).join(' ');
}

/** The middle of a polyline and its direction there. */
function middle(pts: readonly (readonly [number, number])[]): { x: number; y: number; dx: number; dy: number } {
  let total = 0;
  for (let i = 1; i < pts.length; i += 1) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  let left = total / 2;
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len >= left && len > 0) {
      const k = left / len;
      return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, dx: (b[0] - a[0]) / len, dy: (b[1] - a[1]) / len };
    }
    left -= len;
  }
  const a = pts[0];
  return { x: a[0], y: a[1], dx: 1, dy: 0 };
}

/** A small filled triangle pointing along (dx, dy), its tip at (x, y). */
function head(x: number, y: number, dx: number, dy: number, size: number): string {
  const bx = x - dx * size;
  const by = y - dy * size;
  const nx = -dy * size * 0.55;
  const ny = dx * size * 0.55;
  return `M${r2(x)} ${r2(y)} L${r2(bx + nx)} ${r2(by + ny)} L${r2(bx - nx)} ${r2(by - ny)} Z`;
}

export function drawLink(g: Element, scene: SceneRun, l: Thing, place: ScenePlace, word: SceneWord, all: () => readonly Thing[]): void {
  const p = paperOf(g);
  p.begin();
  const sort = scene.sceneOf(l)?.link?.sort ?? 'wire';
  /* 2026-12-23 — a connection's look: one that only holds the layout together is not drawn; else its line, tone, quietness */
  const look = scene.sceneOf(l)?.look ?? null;
  if (look?.hidden === true) { set(g, 'data-hidden', '1'); p.end(); return; }
  if (look !== null) { set(g, 'data-line', look.line); set(g, 'data-tone', scene.lookOf(l)?.tone ?? look.tone); set(g, 'data-quiet', look.quiet ? '1' : null); }
  const pts = scene.route(l).map(([x, y]) => place.at(x, y));
  if (pts.length < 2) { p.end(); return; }
  const fs = scene.fontSize() * place.k;
  const d = pathOf(pts);
  const st = stateOf(scene, l.env.state, word, l);
  set(g, 'data-sort', sort);
  set(g, 'data-state', typeof l.env.state === 'string' && l.env.state !== '' ? l.env.state : null);
  /* width and colour by value */
  const wv = scene.lookValue('width', l);
  const wi = scene.lookAt('width', l);
  const wm = scene.spec.look.width[wi] ?? null;
  /* 2026-12-23 — a scene made to be zoomed into (`world.zoom.words`) has thinner lines too */
  const base = (sort === 'pipe' ? 5 : sort === 'bond' ? 2.2 : 2) * scene.px * place.k * (scene.spec.zoom?.words ?? 1);
  let width = base;
  if (wv !== null && wm !== null) {
    const [lo, hi] = range(scene, 'width', wi, all());
    width = widthOf(Math.abs(wv), Math.max(0, lo), Math.max(Math.abs(lo), Math.abs(hi)), wm.from, wm.to) * scene.px * place.k;
  }
  const colour = colourOf(scene, l, all);
  /* the hit path: wide and invisible, under everything (tap, select, remove) */
  const hit = p.el('hit', 'path', 'sc-link-hit');
  set(hit, 'd', d); set(hit, 'stroke-width', r2(Math.max(22 * scene.px * place.k, width + 10)));
  const line = p.el('line', 'path', `sc-link sc-${sort}`);
  set(line, 'd', d); set(line, 'stroke-width', r2(width));
  css(line, 'stroke', colour);
  /* 2026-12-23 — dashes and dots of a look, in the line's own width */
  if (look !== null && look.line !== 'solid') css(line, 'stroke-dasharray', look.line === 'dashed' ? `${r2(width * 3.2)} ${r2(width * 2.2)}` : `${r2(width * 0.05)} ${r2(width * 2.2)}`);
  if (sort === 'pipe') {
    const core = p.el('core', 'path', 'sc-pipe-core');
    set(core, 'd', d); set(core, 'stroke-width', r2(width * 0.55));
  }
  if (sort === 'bond') {
    /* a double line for a bond of order 2 (prop `order`) */
    if (toNum(l.env.order ?? 1) >= 2) {
      const m = middle(pts);
      const off = width * 1.6;
      const shifted = pts.map(([x, y]) => [x - m.dy * off, y + m.dx * off] as const);
      const second = p.el('bond2', 'path', 'sc-link sc-bond');
      set(second, 'd', pathOf(shifted)); set(second, 'stroke-width', r2(width));
    }
  }
  const m = middle(pts);
  /* on a bench: its words at their own size and place (`wordLayout.ts`) */
  const laid = scene.words?.at.get(l.id);
  const ws = scene.words === null ? fs : scene.words.size * place.k;
  const off = (at: Spot | null | undefined, x: number, y: number): readonly [number, number] => (at == null ? [x, y] : [m.x + at.dx * place.k, m.y + at.dy * place.k]);
  const last = pts[pts.length - 1];
  const prev = pts[pts.length - 2];
  const len = Math.hypot(last[0] - prev[0], last[1] - prev[1]) || 1;
  const arrowSize = Math.max(fs * 0.75, width * 3);
  if (sort === 'arrow' || sort === 'plus' || sort === 'minus' || sort === 'relation') {
    const tip = p.el('tip', 'path', 'sc-tip');
    set(tip, 'd', head(last[0], last[1], (last[0] - prev[0]) / len, (last[1] - prev[1]) / len, arrowSize));
    css(tip, 'fill', colour);
  }
  if (sort === 'plus' || sort === 'minus') {
    const r = fs * 0.72;
    const badge = p.el('sign', 'circle', `sc-sign is-${sort}`);
    set(badge, 'cx', r2(m.x)); set(badge, 'cy', r2(m.y)); set(badge, 'r', r2(r));
    const s = p.el('signText', 'text', 'sc-sign-text');
    set(s, 'x', r2(m.x)); set(s, 'y', r2(m.y)); set(s, 'font-size', r2(fs * 1.1));
    text(s, sort === 'plus' ? '+' : '−');
    set(badge, 'aria-label', word(sort === 'plus' ? 'link.plus' : 'link.minus'));
  }
  {
    const words = scene.linkWords(l);
    if (words !== '') {
      const tx = p.el('rel', 'text', 'sc-rel-text');
      const at = off(laid?.caption, m.x, m.y - fs * 0.2);
      set(tx, 'x', r2(at[0])); set(tx, 'y', r2(at[1])); set(tx, 'font-size', r2(ws));
      text(tx, words);
    }
  }
  /* 2026-12-23 — the icon of its kind in the middle (from the middle zoom level on), so a kind is never told by colour alone */
  if (look !== null && look.icon !== '' && scene.level !== 'far') {
    const r = fs * 0.62;
    const disc = p.el('iconDisc', 'circle', 'sc-link-icon');
    set(disc, 'cx', r2(m.x)); set(disc, 'cy', r2(m.y)); set(disc, 'r', r2(r));
    const glyph = p.el('icon', 'text', 'sc-link-glyph');
    set(glyph, 'x', r2(m.x)); set(glyph, 'y', r2(m.y)); set(glyph, 'font-size', r2(fs * 0.78));
    text(glyph, look.icon);
  }
  /* moving dots (and, for reduced motion, a still arrow in the middle) */
  const fm = scene.spec.look.flow[scene.lookAt('flow', l)] ?? null;
  const fv = scene.lookValue('flow', l);
  if (fm !== null && fv !== null) {
    const look = flowLook(fv, fm.scale, false);
    if (look.mode !== 'still') {
      const gap = FLOW.period * scene.px * place.k;
      const dots = p.el('dots', 'path', 'sc-dots');
      set(dots, 'd', d);
      set(dots, 'stroke-width', r2(Math.max(width * 1.9, 4.5 * scene.px * place.k)));
      set(dots, 'stroke-dasharray', `0 ${r2(gap)}`);
      css(dots, '--sc-gap', `${r2(gap)}px`);
      css(dots, 'animation-duration', `${Math.round(look.duration * 1000)}ms`);
      css(dots, 'animation-direction', look.dir < 0 ? 'reverse' : 'normal');
      const still = p.el('still', 'path', 'sc-still-arrow');
      const dx = m.dx * look.dir;
      const dy = m.dy * look.dir;
      set(still, 'd', head(m.x + dx * arrowSize * 0.5, m.y + dy * arrowSize * 0.5, dx, dy, arrowSize));
    }
  }
  /* the number by value — next to the middle, off the line */
  const n = scene.lookValue('number', l);
  const nm = scene.spec.look.number[scene.lookAt('number', l)] ?? null;
  if (n !== null && nm !== null && laid?.num !== null) {
    const [nx, ny] = off(laid?.num, m.x - m.dy * fs * 1.15, m.y + m.dx * fs * 1.15);
    pill(p, 'num', 'sc-num', nx, ny, numberText(n, nm.digits, nm.unit), ws);
  }
  if (st !== null && !QUIET.has(String(l.env.state))) {
    const [sx, sy] = off(laid?.state, m.x + m.dy * fs * 1.15, m.y - m.dx * fs * 1.15);
    pill(p, 'state', `sc-state is-${st.tone}`, sx, sy, st.label, ws);
  }
  badge(p, 'mark', scene.marks.seen(`link:${l.id}`), m.x, m.y, fs);
  p.end();
}

/* -- the overlay: callouts and slots ----------------------------------------------------------------------------------- */

export interface OverlayView {
  /** Is the callout shown in this step (`show`/`hide` of the step) — besides its own `show`? */
  readonly visible: (id: string) => boolean;
}

export function drawOverlay(g: Element, scene: SceneRun, place: ScenePlace, word: SceneWord, view: OverlayView): void {
  const p = paperOf(g);
  p.begin();
  /* on a bench: the words at the size they have at this zoom */
  const fs = (scene.words?.size ?? scene.fontSize()) * place.k;
  const box = scene.frameBox;
  /* the state of the whole, once, at the top left */
  const whole = stateOf(scene, scene.overall(), word);
  if (whole !== null) {
    const w = whole.label.length * fs * 0.58 + fs * 0.9;
    pill(p, 'whole', `sc-state is-${whole.tone}`, box.x + w / 2 + 3, box.y + fs * 0.75 + 3, whole.label, fs);
  }
  scene.spec.callouts.forEach((c, i) => {
    if (!scene.calloutShown(i) || !view.visible(c.id)) return;
    const target = scene.world.get(c.to);
    if (target === undefined) return;
    const tp = target.ends === null
      ? place.at(toNum(target.env.x), toNum(target.env.y))
      : (() => { const pts = scene.route(target).map(([x, y]) => place.at(x, y)); return pts.length < 2 ? place.at(toNum(target.env.x), toNum(target.env.y)) : [middle(pts).x, middle(pts).y] as const; })();
    const card = c.blank ? scene.cards.get(c.id) ?? null : null;
    const cardText = card === null ? null : scene.spec.cards.find((k) => k.id === card)?.text ?? null;
    const words = c.blank ? (cardText ?? word('slot.empty')) : c.text;
    const w = Math.max(fs * 4.5, words.length * fs * 0.56 + fs * 1.2);
    const h = fs * 1.9;
    /* where the label stands: given, else up and to the right of the target, inside the drawing */
    let lx: number;
    let ly: number;
    if (c.at !== null) { [lx, ly] = place.at(c.at[0], c.at[1]); } else {
      const [tw, th] = target.ends === null ? scene.sizeOf(target) : [0, 0];
      lx = tp[0] + (tp[0] > box.x + box.w * 0.6 ? -1 : 1) * (tw * place.k / 2 + w / 2 + fs);
      ly = tp[1] - th * place.k / 2 - h - fs * 0.8;
    }
    lx = Math.max(box.x + w / 2 + 2, Math.min(box.x + box.w - w / 2 - 2, lx));
    ly = Math.max(box.y + h / 2 + 2, Math.min(box.y + box.h - h / 2 - 2, ly));
    /* the leader line: from the label's border to the target */
    const dx = tp[0] - lx;
    const dy = tp[1] - ly;
    const k = Math.min(dx === 0 ? Infinity : (w / 2) / Math.abs(dx), dy === 0 ? Infinity : (h / 2) / Math.abs(dy), 1);
    const leader = p.el(`l${i}`, 'path', 'sc-leader');
    set(leader, 'd', `M${r2(lx + dx * k)} ${r2(ly + dy * k)} L${r2(tp[0])} ${r2(tp[1])}`);
    const dot = p.el(`d${i}`, 'circle', 'sc-leader-dot');
    set(dot, 'cx', r2(tp[0])); set(dot, 'cy', r2(tp[1])); set(dot, 'r', r2(fs * 0.22));
    const rect = p.el(`r${i}`, 'rect', c.blank ? `sc-slot${cardText === null ? '' : ' is-filled'}` : 'sc-callout');
    set(rect, 'x', r2(lx - w / 2)); set(rect, 'y', r2(ly - h / 2)); set(rect, 'width', r2(w)); set(rect, 'height', r2(h)); set(rect, 'rx', r2(fs * 0.4));
    set(rect, 'data-callout', c.id);
    if (c.blank) set(rect, 'data-slot', c.id);
    const tx = p.el(`t${i}`, 'text', c.blank && cardText === null ? 'sc-callout-text is-empty' : 'sc-callout-text');
    set(tx, 'x', r2(lx)); set(tx, 'y', r2(ly)); set(tx, 'font-size', r2(fs));
    set(tx, 'data-callout', c.id);
    if (c.blank) set(tx, 'data-slot', c.id);
    text(tx, words);
    if (c.blank) badge(p, `m${i}`, scene.marks.seen(`callout:${c.id}`), lx + w / 2, ly - h / 2, fs);
  });
  p.end();
}
