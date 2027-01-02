/**
 * THE BUILDING STONES OF A LAYOUT (pure): a picture as large as its words (`Pic`), put beside, under and into others. What belongs to an
 * element is a block with its id; the lines find it by that.
 */

import type { Rect } from '../wordLayout';
import { LEADING, setText, SIZE, WEIGHT, type Face, type Ink, type Measure, type SizeName } from './ink';
import type { P } from './route';
import type { Scheme, SchemeItem } from './scheme';
import type { BoardTemplate, Sign } from './templates';

export type Tone = 'ink' | 'muted' | 'accent' | 'good' | 'bad' | 'c1' | 'c2' | 'c3' | 'c4';
export interface PicText extends Rect {
  /** Unique in a scheme; `of`: the item (or "item/inner") it belongs to, '' for the title and headings of rows. */
  readonly id: string; readonly of: string; readonly ink: Ink; readonly role: SizeName; readonly tone: Tone; readonly align: 'l' | 'c' | 'r';
  readonly strike?: boolean; readonly key?: string; readonly main?: boolean;
  /** Belongs to no single thing: there when of each group something is there. `bone`: unless the data of the form calls it a bone. */
  readonly needs?: readonly (readonly string[])[]; readonly bone?: 'rows' | 'columns';
}
export type RuleKind = 'thin' | 'dash' | 'frame' | 'axis' | 'dot' | 'stair' | 'bracket' | 'ring' | 'tick';
export interface PicRule { readonly id: string; readonly kind: RuleKind; readonly pts: readonly P[]; readonly of?: string;
  /** As in `PicText`; `steps`: a line that leads from one thing to the next and is drawn as far as they are there. */
  readonly needs?: readonly (readonly string[])[]; readonly steps?: readonly string[] }
/** A line whose way the layout itself knows (a ring, a bracket, the angle of a detail). */
export interface PicPath { readonly from: string; readonly to: string; readonly pts: readonly P[]; readonly sign?: Sign }
export interface Block extends Rect { readonly id: string; readonly wide?: boolean }

export class Pic {
  w = 0; h = 0;
  texts: PicText[] = []; rules: PicRule[] = []; paths: PicPath[] = []; blocks: Block[] = [];
  /** Where its middle line stands (headings are centred on it); `tracks`: the sizes of its steps, for siblings that line up. */
  ax: number | null = null; tracks: number[] = []; head = 0;

  add(p: Pic, x: number, y: number): this {
    for (const t of p.texts) this.texts.push({ ...t, x: t.x + x, y: t.y + y });
    for (const r of p.rules) this.rules.push({ ...r, pts: r.pts.map(([a, b]): P => [a + x, b + y]) });
    for (const r of p.paths) this.paths.push({ ...r, pts: r.pts.map(([a, b]): P => [a + x, b + y]) });
    for (const b of p.blocks) this.blocks.push({ ...b, x: b.x + x, y: b.y + y });
    this.w = Math.max(this.w, x + p.w); this.h = Math.max(this.h, y + p.h);
    return this;
  }
  block(id: string, r: Rect, wide = false): this { this.blocks.push({ id, x: r.x, y: r.y, w: r.w, h: r.h, ...(wide ? { wide } : {}) }); return this; }
  rule(id: string, kind: RuleKind, pts: readonly P[], more: Pick<PicRule, 'needs' | 'steps'> = {}): this { this.rules.push({ id, kind, pts, ...more }); return this; }
  /** What the words of this picture need to be there. */
  needing(more: Pick<PicText, 'needs' | 'bone'>): this { this.texts = this.texts.map((q) => ({ ...q, ...more })); return this; }
  size(w: number, h: number): this { this.w = Math.max(this.w, w); this.h = Math.max(this.h, h); return this; }
  get mid(): number { return this.ax ?? this.w / 2; }
  /** The box of what is written and drawn (a layout may have started left of nothing). */
  settle(pad = 0): this {
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    const see = (x: number, y: number, w = 0, h = 0) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h); };
    for (const t of this.texts) see(t.x, t.y, t.w, t.h);
    for (const b of this.blocks) see(b.x, b.y, b.w, b.h);
    for (const r of [...this.rules, ...this.paths]) for (const p of r.pts) see(p[0], p[1]);
    if (x0 === Infinity) return this;
    const was = new Pic().add(this, pad - x0, pad - y0);
    this.texts = was.texts; this.rules = was.rules; this.paths = was.paths; this.blocks = was.blocks;
    if (this.ax !== null) this.ax += pad - x0;
    this.w = x1 - x0 + pad * 2; this.h = y1 - y0 + pad * 2;
    return this;
  }
}

/** What a layout works with. `u`: the size of an element here (smaller inside a parent). */
export interface Ctx {
  readonly s: Scheme; readonly t: BoardTemplate; readonly u: number; readonly level: 0 | 1; readonly measure: Measure;
  /** How wide words may run (1: about 22 characters), how much air (1 …). */
  readonly wrap: number; readonly air: number;
  /** "item" → "parent/item" for an inner scheme. */
  readonly id: (item: string) => string;
  /** The picture of a child in its item. */
  readonly child: (x: SchemeItem) => Pic | null;
  /** The room a connection between two groups needs: its label and its head. */
  readonly room: (a: readonly string[], b: readonly string[], way: 'h' | 'v') => number;
  /** Least sizes of the steps, so that siblings of the same form line up. */
  readonly tracks?: readonly number[]; readonly headH?: number;
  /** The item that is the subject itself: it stands in the largest size. */
  readonly subject?: string;
  /** Things whose neighbours of the same rank open into something: all of them stand in the size of a heading. */
  readonly lifted?: ReadonlySet<string>;
}

export interface Style { readonly role?: SizeName; readonly tone?: Tone; readonly align?: 'l' | 'c' | 'r'; readonly strike?: boolean; readonly max?: number; readonly face?: Face; readonly tones?: (word: string) => string | undefined }

export function words(c: Pick<Ctx, 'u' | 'measure' | 'wrap'>, id: string, of: string, text: string, st: Style = {}, key?: string, main = false): Pic {
  const role = st.role ?? 'element';
  const size = c.u * SIZE[role];
  const ink = setText(text, { size, lead: LEADING[role], weight: WEIGHT[role], face: st.face ?? (role === 'heading' || role === 'great' || role === 'subject' ? 'serif' : 'sans'), max: st.max ?? c.u * (role === 'heading' ? 12.5 : role === 'great' ? 15 : role === 'subject' ? 26 : 11.6) * c.wrap, measure: c.measure, ...(st.tones === undefined ? {} : { tone: st.tones }) });
  const p = new Pic();
  p.texts.push({ id, of, ink, role, tone: st.tone ?? 'ink', align: st.align ?? 'l', x: 0, y: 0, w: ink.w, h: ink.h, ...(st.strike === true ? { strike: true } : {}), ...(key === undefined ? {} : { key }), ...(main ? { main } : {}) });
  p.w = ink.w; p.h = ink.h;
  return p;
}

/** One under the other. `align`: on their middle lines or at the left edge; `least`: the least height of each step. */
export function stack(ps: readonly Pic[], gap: number | ((i: number) => number), align: 'l' | 'c' | 'r' = 'l', least: readonly number[] = []): Pic {
  const out = new Pic();
  const g = typeof gap === 'number' ? () => gap : gap;
  const left = align === 'c' ? Math.max(0, ...ps.map((p) => p.mid)) : 0;
  const wide = Math.max(0, ...ps.map((p) => p.w));
  let y = 0;
  ps.forEach((p, i) => {
    out.add(p, align === 'c' ? left - p.mid : align === 'r' ? wide - p.w : 0, y);
    const h = Math.max(p.h, least[i] ?? 0);
    out.tracks.push(h);
    y += h + (i < ps.length - 1 ? g(i) : 0);
  });
  out.h = y;
  if (align === 'c') out.ax = left;
  return out;
}
/** One beside the other. */
export function beside(ps: readonly Pic[], gap: number | ((i: number) => number), align: 't' | 'm' | 'b' = 'm'): Pic {
  const out = new Pic();
  const g = typeof gap === 'number' ? () => gap : gap;
  const high = Math.max(0, ...ps.map((p) => p.h));
  let x = 0;
  ps.forEach((p, i) => { out.add(p, x, align === 't' ? 0 : align === 'm' ? (high - p.h) / 2 : high - p.h); x += p.w + (i < ps.length - 1 ? g(i) : 0); });
  out.w = x; out.h = high;
  return out;
}

/** One step larger: for what weighs most on a board. */
const LARGER: Readonly<Record<SizeName, SizeName>> = { note: 'element', element: 'heading', heading: 'great', great: 'great', subject: 'subject' };
/** Room for the small sign after a name that opens into something. */
export const OPENS = 0.75;

/** AN ITEM: a small word above it, its words, its source beneath; or the heading of a child with the child's own form under it. */
export function cell(c: Ctx, x: SchemeItem, st: Style = {}): Pic {
  const id = c.id(x.id);
  const kid = c.level === 0 ? x.child : undefined;
  const child = kid !== undefined && kid.items.length > 0 ? c.child(x) : null;
  const align = child !== null && child.ax !== null ? 'c' : st.align ?? 'l';
  const parts: Pic[] = [];
  if (x.role !== undefined && x.role !== '') parts.push(words(c, `${id}#role`, id, x.role, { role: 'note', tone: 'muted', align }));
  const plain: SizeName = c.subject === x.id && c.level === 0 ? 'subject' : c.lifted?.has(x.id) === true && (st.role ?? 'element') === 'element' ? 'heading' : st.role ?? 'element';
  const role = x.weight === 'main' && c.level === 0 ? LARGER[plain] : plain;
  const { max, ...rest } = st;
  const main = words(c, id, id, x.text === '' ? '—' : x.text, { ...rest, ...(max === undefined ? {} : { max: role === plain && role !== 'heading' ? max : Math.max(max, c.u * (role === 'element' ? 0 : 10) * c.wrap) }), role, align, ...(x.quoted === true ? { face: 'serif' as const } : {}) }, x.key, true);
  /* the sign that it opens stands behind the name and has its room there */
  if (x.opens !== undefined && c.level === 0) {
    const s = c.u * OPENS;
    const [w, by] = [main.w + s * (align === 'c' ? 2 : 1), align === 'c' ? s : 0];
    main.texts = main.texts.map((q) => ({ ...q, x: q.x + by })); main.w = w;
  }
  parts.push(main);
  if (x.source !== undefined && x.source !== '') parts.push(words(c, `${id}#source`, id, x.source, { role: 'note', tone: 'muted', align }));
  /* the thought of a child */
  if (kid?.short !== undefined && kid.short !== '') parts.push(words(c, `${id}#short`, id, kid.short, { role: 'note', tone: 'muted', align, max: c.u * 13 * c.wrap }, kid.key === undefined ? undefined : `${kid.key}~short`));
  const top = stack(parts, c.u * 0.12, align);
  if (child === null) {
    const p = new Pic().add(top, 0, 0);
    p.ax = align === 'l' ? null : top.mid;
    p.block(id, { x: 0, y: 0, w: p.w, h: p.h });
    p.head = top.h;
    return p;
  }
  /* the heading stands over the middle line of its child, or at its left edge; nearness alone holds the two together */
  const centred = child.ax !== null;
  const pad = c.u * 0.35;
  const headH = Math.max(top.h, c.headH ?? 0);
  const p = new Pic();
  const axis = centred ? Math.max(top.w / 2, child.ax!) : 0;
  p.add(top, pad + (centred ? axis - top.w / 2 : 0), pad);
  p.add(child, pad + (centred ? axis - child.ax! : 0), pad + headH + (child.h > 0 ? c.u * 0.6 : 0));
  p.w += pad; p.h += pad;
  p.head = top.h; p.tracks = child.tracks;
  if (centred) p.ax = pad + axis;
  p.block(id, { x: 0, y: 0, w: p.w, h: p.h }, true);
  return p;
}

/** A CHILD THAT IS A BLOCK OF THIS BOARD: its name small and muted, its elements as large as those of the parent. */
export function flatBlock(c: Ctx, x: SchemeItem, body: Pic): Pic {
  const id = c.id(x.id);
  const centred = body.ax !== null;
  const p = new Pic();
  if (x.text !== '') {
    const head = words(c, id, id, x.text, { role: 'note', tone: 'muted', align: centred ? 'c' : 'l', max: c.u * 20 }, x.key, true);
    const axis = centred ? Math.max(head.w / 2, body.ax!) : 0;
    p.add(head, centred ? axis - head.w / 2 : 0, 0); p.add(body, centred ? axis - body.ax! : 0, head.h + c.u * 0.7);
    if (centred) p.ax = axis;
  } else { p.add(body, 0, 0); p.ax = body.ax; }
  p.block(id, { x: 0, y: 0, w: p.w, h: p.h }, true);
  return p;
}
