/**
 * THE ELEVEN LAYOUTS (pure) — each turns items in places into a picture as large as its words. A template (`templates.json`) picks one and
 * its options; nothing here knows a template that is not data, only the ways of a layout (`options.way`). Every layout offers several
 * ways to stand (`variantsOf`): the caller tries them and keeps the one that fits the screen and its connections best.
 */

import { SIZE } from './ink';
import { beside, cell, Pic, stack, words, type Ctx, type Style, type Tone } from './pic';
import type { P } from './route';
import type { Scheme, SchemeItem } from './scheme';
import { ASIDE, RELATION, splitPlace, type BoardTemplate } from './templates';

export interface Group { readonly name: string; readonly items: readonly SchemeItem[] }
/**
 * THE ORDER IN WHICH A FORM IS READ — the same on every screen: place after place as the template names them, after each thing what belongs to
 * it; a table row by row; a line of time and a scale along their axis; a net along its spine, after each thing what hangs on it.
 */
export function readingOrder(s: Scheme, t: BoardTemplate): string[] {
  if (t.axes === true) { const at = (x: SchemeItem): number => { const { name, of } = splitPlace(x.place); const [r, k] = [s.rows.findIndex((q) => q.id === name), s.columns.findIndex((q) => q.id === of)]; return r < 0 || k < 0 ? Infinity : r * 100 + k; }; return [...s.items].sort((a, b) => at(a) - at(b)).map((x) => x.id); }
  if (t.layout === 'net' && t.options.way !== 'argument') { const n = spines(s); return [...n.parts.flatMap((q) => q.spine.flatMap((id) => [id, ...hangs(q.sides, id)])), ...n.alone]; }
  const p = placed(s, t);
  const out: string[] = [];
  const along = (xs: readonly SchemeItem[]): readonly SchemeItem[] => (t.layout === 'axis' && t.options.way !== 'field' ? [...xs].sort((a, b) => (at1(a) ?? Infinity) - (at1(b) ?? Infinity)) : xs);
  const put = (x: SchemeItem): void => { if (out.includes(x.id)) return; out.push(x.id); for (const q of t.places) if (q.of !== undefined) for (const y of p.of(q.name, x.id)) put(y); };
  const names = Array.isArray(t.options.read) ? t.options.read.filter((x): x is string => typeof x === 'string') : t.places.filter((q) => q.of === undefined).map((q) => q.name);
  for (const name of names) for (const x of along(p.by.get(name) ?? [])) put(x);
  for (const x of s.items) put(x);
  return out;
}

/** The items by place, in their order. A place the form does not know: its first one. `of`: the owner of a "name/<id>". */
export interface Placed { readonly by: ReadonlyMap<string, readonly SchemeItem[]>; readonly of: (name: string, owner: string) => readonly SchemeItem[]; readonly owner: ReadonlyMap<string, string>; readonly place: ReadonlyMap<string, string> }

export function placed(s: Scheme, t: BoardTemplate): Placed {
  const by = new Map<string, SchemeItem[]>();
  const owner = new Map<string, string>();
  const place = new Map<string, string>();
  const known = new Map(t.places.map((p) => [p.name, p]));
  const first = t.places.find((p) => p.of === undefined && p.max === undefined) ?? t.places[0];
  for (const x of s.items) {
    const { name, of } = splitPlace(x.place);
    let p = known.get(name) ?? first;
    if (p !== undefined && p.max !== undefined && (by.get(p.name)?.length ?? 0) >= p.max && first !== undefined && first.name !== p.name) p = first;
    if (p === undefined) continue;
    if (p.of !== undefined) {
      const owners = by.get(p.of) ?? s.items.filter((o) => splitPlace(o.place).name === p!.of);
      const mine = owners.find((o) => o.id === of) ?? s.items.find((o) => o.id === of) ?? owners[owners.length - 1];
      if (mine === undefined) { p = first!; } else owner.set(x.id, mine.id);
    }
    place.set(x.id, p.name);
    const list = by.get(p.name);
    if (list === undefined) by.set(p.name, [x]); else list.push(x);
  }
  return { by, owner, place, of: (name, id) => (by.get(name) ?? []).filter((x) => owner.get(x.id) === id) };
}

const get = (p: Placed, name: string): readonly SchemeItem[] => p.by.get(name) ?? [];
const ids = (c: Ctx, xs: readonly SchemeItem[]): string[] => xs.map((x) => c.id(x.id));
const group = (p: Pic, id: string): Pic => p.block(id, { x: 0, y: 0, w: p.w, h: p.h }, true);

export function variantsOf(t: BoardTemplate, s: Scheme): readonly string[] {
  const way = t.options.way;
  const n = s.items.length;
  switch (t.layout) {
    case 'line': return t.options.stairs !== undefined ? ['wide', 'tight'] : t.options.align === 'left' ? ['v'] : n > 4 && t.options.stress === undefined ? ['h', 'v', 'w'] : ['h', 'v'];
    case 'axis': return way === 'time' ? ['h', 'v'] : ['h'];
    case 'ring': return ['r'];
    case 'branch': return way === 'tree' ? ['h', 'v', 'i'] : ['h', 'v'];
    case 'grid': return way === 'table' ? ['left', 'above'] : way === 'row' ? (n > 3 ? ['h', 'w', 'v'] : ['h', 'v']) : ['h'];
    case 'facing': return way === 'persons' ? (n > 3 ? ['h', 'q', 'v'] : ['h', 'v']) : ['h', 'v'];
    case 'nest': return way === 'frame' ? ['3', '2', '1'] : ['v'];
    case 'around': return ['sides', 'v'];
    case 'text': return way === 'columns' ? ['cols', 'rows'] : ['v'];
    case 'net': return way === 'argument' ? ['h', 'v'] : ['h', 'v', 'h1', 'v1'];
    default: return ['v'];
  }
}

/** A form drawn. Nothing is lost: a thing in a place this layout does not know (a form an import brought) stands beneath it. */
export function layOut(c: Ctx, variant: string): Pic {
  const pic = drawn(c, variant);
  const seen = new Set([...pic.texts.map((q) => q.id), ...pic.blocks.map((b) => b.id)]);
  const rest = c.s.items.filter((x) => x.place !== ASIDE && x.flat !== true && x.text !== '' && !seen.has(c.id(x.id)));
  return rest.length === 0 ? pic : stack([pic, flow(cells(c, rest, { align: 'c' }), 3, airH(c), airV(c, rest))], c.u * 1.4 * c.air, 'c');
}
function drawn(c: Ctx, variant: string): Pic {
  const p = placed(c.s, c.t);
  switch (c.t.layout) {
    case 'line': return c.t.options.stairs !== undefined ? stairs(c, p, variant) : c.t.options.align === 'left' ? derive(c, p) : line(c, p, variant);
    case 'axis': return c.t.options.way === 'field' ? field(c, p) : c.t.options.way === 'scale' ? scale(c, p) : time(c, p, variant);
    case 'ring': return ring(c, p);
    case 'branch': return branch(c, p, variant);
    case 'grid': return c.t.options.way === 'table' ? table(c, variant) : c.t.options.way === 'lanes' ? lanes(c, p) : c.t.options.way === 'balance' ? balance(c, p) : c.t.options.way === 'match' ? match(c, p) : row(c, p, variant);
    case 'facing': return c.t.options.way === 'overlap' ? overlap(c, p, variant) : c.t.options.way === 'instead' ? instead(c, p, variant) : c.t.options.way === 'persons' ? persons(c, p, variant) : poles(c, p, variant);
    case 'nest': return c.t.options.way === 'frame' ? frame(c, p, Number(variant) || 1) : bands(c, p);
    case 'around': return around(c, p, variant);
    case 'text': return c.t.options.way === 'whole' ? callout(c, p) : c.t.options.way === 'clauses' ? phrases(c, p) : c.t.options.way === 'mirror' ? mirror(c, p) : columns(c, p, variant);
    case 'net': return c.t.options.way === 'argument' ? argument(c, p, variant) : net(c, p, variant);
    default: return outline(c, p);
  }
}

/* -- helpers ------------------------------------------------------------------------------------------------------------------------ */

const hasChild = (xs: readonly SchemeItem[]): boolean => xs.some((x) => x.child !== undefined);
/** Air between two things that merely stand near each other. */
const airV = (c: Ctx, xs: readonly SchemeItem[]): number => c.u * (c.level === 0 && hasChild(xs) ? 1.7 : 0.62) * c.air;
const airH = (c: Ctx): number => c.u * 1.9 * c.air;
/** Cells of one row or column of siblings: their headings are equally high, so what lies beneath starts on one line. */
function cells(c: Ctx, xs: readonly SchemeItem[], st: Style | ((x: SchemeItem) => Style) = {}): Pic[] {
  const of = typeof st === 'function' ? st : () => st;
  const made = xs.map((x) => cell(c, x, of(x)));
  if (c.level === 1 || xs.filter((x) => x.child !== undefined).length < 2) return made;
  const headH = Math.max(...made.map((p, i) => (xs[i]!.child === undefined ? 0 : p.head)));
  return made.every((p, i) => xs[i]!.child === undefined || p.head === headH) ? made : xs.map((x) => cell({ ...c, headH }, x, of(x)));
}
function flow(ps: readonly Pic[], n: number, gapX: number, gapY: number, align: 'l' | 'c' = 'c'): Pic {
  const cols = Math.max(1, Math.min(n, ps.length));
  const wide = Array.from({ length: cols }, (_, j) => Math.max(0, ...ps.filter((_p, i) => i % cols === j).map((p) => p.w)));
  const out = new Pic();
  let y = 0;
  for (let r = 0; r * cols < ps.length; r += 1) {
    const list = ps.slice(r * cols, (r + 1) * cols);
    const high = Math.max(...list.map((p) => p.h));
    const short = align === 'c' && list.length < cols && r > 0 ? (wide.slice(list.length).reduce((a, b) => a + b + gapX, 0)) / 2 : 0;
    let x = short;
    list.forEach((p, j) => { out.add(p, align === 'c' ? x + (wide[j]! - p.w) / 2 : x, y); x += wide[j]! + gapX; });
    y += high + gapY;
  }
  out.w = wide.reduce((a, b) => a + b + gapX, -gapX); out.h = y - gapY;
  return out;
}

/* -- line --------------------------------------------------------------------------------------------------------------------------- */

function line(c: Ctx, p: Placed, v: string): Pic {
  const stress = c.t.options.stress;
  const also = stress === 'answer' ? 'question' : '';
  const groups: Group[] = c.t.places.length === 1 ? get(p, c.t.places[0]!.name).map((x) => ({ name: '', items: [x] })) : c.t.places.map((q) => ({ name: q.name, items: get(p, q.name) })).filter((g) => g.items.length > 0);
  const style = (name: string): Style => ({ align: 'c', ...(name !== '' && (name === stress || name === also) ? { role: c.level === 0 ? 'heading' as const : 'element' as const, face: 'serif' as const, ...(name === stress ? { tone: 'accent' as const } : {}) } : {}) });
  const all = groups.flatMap((g) => g.items);
  const made = new Map(cells(c, all, (x) => style(groups.find((g) => g.items.includes(x))!.name)).map((q, i) => [all[i]!.id, q]));
  const pics = groups.map((g) => { const q = g.items.map((x) => made.get(x.id)!); const one = q.length === 1 ? q[0]! : v === 'h' ? stack(q, airV(c, g.items), 'c') : flow(q, 3, airH(c), airV(c, g.items)); return g.name !== '' && q.length > 1 ? group(one, `@${c.id(g.name)}`) : one; });
  const room = (i: number, way: 'h' | 'v') => c.room(ids(c, groups[i]!.items), ids(c, groups[i + 1]?.items ?? []), way);
  if (v === 'h') return beside(pics, (i) => room(i, 'h'), hasChild(all) ? 't' : 'm');
  if (v === 'w') {
    const n = Math.ceil(pics.length / 2);
    const gap = Math.max(...pics.slice(1).map((_q, i) => room(i, 'h')));
    return flow(pics, n, gap, Math.max(...pics.slice(1).map((_q, i) => room(i, 'v'))));
  }
  return stack(pics, (i) => room(i, 'v'), 'c', c.tracks);
}

function stairs(c: Ctx, p: Placed, v: string): Pic {
  const xs = get(p, 'step');
  const up = c.s.up === true;
  const ps = cells(c, xs, { align: up ? 'r' : 'l' });
  const out = new Pic();
  const lift = c.u * 0.35;
  const deep = ps.map((q, i) => (v === 'wide' ? q.w + c.u * 1.1 : c.u * (c.level === 0 ? 2.6 : 1.8)) + (i < 0 ? 1 : 0));
  /* a tread under every step, a riser to the next one; rising words end at their riser, sinking ones start at it */
  let x = 0; let y = 0;
  const pts: P[] = [];
  const least = c.tracks ?? [];
  ps.forEach((q, i) => {
    const h = Math.max(q.h, least[i] ?? 0) + lift + c.u * 0.7 * c.air;
    out.tracks.push(Math.max(q.h, least[i] ?? 0));
    const end = x + (i === ps.length - 1 || v === 'wide' ? Math.max(deep[i]!, q.w + c.u * 0.6) : deep[i]!);
    if (up) {
      pts.push([x, y], [end, y]);
      out.add(q, end - q.w - c.u * 0.35, y - lift - q.h);
      y -= Math.max(q.h, least[i] ?? 0) + lift + c.u * 0.7 * c.air;
    } else {
      y += h;
      pts.push([x, y], [end, y]);
      out.add(q, x + c.u * 0.35, y - lift - q.h);
    }
    x = end;
  });
  out.rule(`stair:${c.id('')}`, 'stair', pts, { steps: ids(c, xs) });
  return out.settle();
}

/** The same thing, line by line: what changed against the line before it carries the accent. */
function derive(c: Ctx, p: Placed): Pic {
  const xs = get(p, c.t.places[0]?.name ?? 'line');
  const bare = (w: string) => w.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
  const ps = xs.map((x, i) => {
    const before = i === 0 ? null : new Set(xs[i - 1]!.text.split(/\s+/).map(bare));
    const fresh = before === null ? 0 : x.text.split(/\s+/).filter((w) => !before.has(bare(w))).length;
    const partly = before !== null && fresh > 0 && fresh < x.text.split(/\s+/).length;
    return cell(c, x, { max: c.u * 20 * c.wrap, ...(c.level === 0 ? { role: 'heading' as const, face: 'serif' as const } : {}), ...(partly ? { tones: (w: string) => (w.trim().split(/\s+/).every((k) => before!.has(bare(k))) ? undefined : 'accent') } : {}) });
  });
  return stack(ps, c.u * 0.7 * c.air, 'l', c.tracks);
}

/* -- axis --------------------------------------------------------------------------------------------------------------------------- */

const at1 = (x: SchemeItem): number | undefined => (typeof x.at === 'number' ? x.at : undefined);

function time(c: Ctx, p: Placed, v: string): Pic {
  const today = get(p, 'today')[0];
  const xs = [...get(p, 'point'), ...(today === undefined ? [] : [today])];
  const known = xs.map(at1).filter((n): n is number => n !== undefined);
  let last = known.length === 0 ? 0 : Math.max(...known);
  const step = known.length > 1 ? (Math.max(...known) - Math.min(...known)) / (known.length - 1) : 1;
  const list = xs.map((x) => ({ x, at: at1(x) ?? (last += step || 1) })).sort((a, b) => a.at - b.at);
  const lo = list[0]?.at ?? 0; const span = Math.max(1e-9, (list[list.length - 1]?.at ?? 1) - lo);
  const seen = (x: SchemeItem): SchemeItem => (at1(x) === undefined || x.role !== undefined ? x : { ...x, role: String(at1(x)) });
  const ps = list.map(({ x }) => cell(c, seen(x), { align: v === 'h' ? 'c' : 'l', max: c.u * 9 * c.wrap, ...(x === today ? { tone: 'accent' as const } : {}) }));
  const f = list.map((l) => (list.length < 2 ? 0.5 : (l.at - lo) / span));
  const out = new Pic();
  const g = c.u * 1.1;
  const id = (i: number) => c.id(list[i]!.x.id);
  const kind = (i: number) => (list[i]!.x === today ? 'dash' as const : 'tick' as const);
  /* the dots stand where they belong; words that would touch step aside and hang on a slanted line */
  if (v === 'h') {
    const [up, low] = [ps.map((_q, i) => i).filter((i) => i % 2 === 0), ps.map((_q, i) => i).filter((i) => i % 2 === 1)];
    let W = Math.max(c.u * 14, ...[up, low].map((l) => l.reduce((n, i) => n + ps[i]!.w + g, 0) * 0.9));
    const place = (l: readonly number[]) => settle(l.map((i) => f[i]! * W), l.map((i) => ps[i]!.w), g);
    for (let k = 0; k < 5; k += 1) { const far = Math.max(...[up, low].flatMap((l) => place(l).map((x, j) => Math.abs(x - f[l[j]!]! * W)))); if (far < c.u * 4) break; W *= 1.12; }
    out.rule(`axis:${c.id('')}`, 'axis', [[-c.u, 0], [W + c.u * 1.4, 0]]);
    for (const [l, s] of [[up, -1], [low, 1]] as const) place(l).forEach((x, j) => {
      const i = l[j]!; const q = ps[i]!; const at = f[i]! * W; const lift = c.u * 1.35;
      out.add(q, x - q.w / 2, s < 0 ? -lift - q.h - c.u * 0.15 : lift + c.u * 0.15);
      out.rule(`tick:${id(i)}`, kind(i), [[at, 0], [at, s * c.u * 0.35], [x, s * lift]]);
      out.rule(`dot:${id(i)}`, 'dot', [[at, 0]]);
    });
    return out.settle();
  }
  const H = ps.reduce((n, q) => n + q.h + c.u * 0.6, 0) * 1.15;
  const y = settle(f.map((k) => k * H), ps.map((q) => q.h), c.u * 0.5);
  out.rule(`axis:${c.id('')}`, 'axis', [[0, -c.u * 0.8], [0, H + c.u * 1.2]]);
  ps.forEach((q, i) => {
    const at = f[i]! * H;
    out.add(q, c.u * 2, y[i]! - q.h / 2);
    out.rule(`tick:${id(i)}`, kind(i), [[0, at], [c.u * 0.35, at], [c.u * 1.75, y[i]!]]);
    out.rule(`dot:${id(i)}`, 'dot', [[0, at]]);
  });
  return out.settle();
}

function scale(c: Ctx, p: Placed): Pic {
  const [l, r] = [get(p, 'left')[0], get(p, 'right')[0]];
  const points = [...get(p, 'point')].map((x, i, a) => ({ x, at: Math.max(0, Math.min(1, at1(x) ?? (i + 1) / (a.length + 1))) })).sort((a, b) => a.at - b.at);
  const ps = points.map(({ x }) => cell(c, x, { align: 'c', max: c.u * 8.5 * c.wrap }));
  const L = l === undefined ? new Pic() : cell(c, l, { align: 'l', max: c.u * 8 * c.wrap });
  const R = r === undefined ? new Pic() : cell(c, r, { align: 'r', max: c.u * 8 * c.wrap });
  const g = c.u * 0.9;
  let W = Math.max(c.u * 14 * c.wrap, L.w + R.w + c.u * 3, ps.reduce((n, q) => n + q.w + g, 0) * 0.8);
  const side: number[] = [];
  for (let tries = 0; tries < 14; tries += 1) {
    side.length = 0;
    let end = -Infinity; let low = L.w;
    const good = ps.every((q, i) => {
      const x0 = points[i]!.at * W - q.w / 2;
      if (x0 > end + g) { end = x0 + q.w; side.push(0); return true; }
      if (x0 > low + g && x0 + q.w < W - R.w - g) { low = x0 + q.w; side.push(1); return true; }
      return false;
    });
    if (good) break;
    W *= 1.14;
  }
  const out = new Pic();
  out.rule(`axis:${c.id('')}`, 'axis', [[0, 0], [W, 0]]);
  out.rule(`tick:${c.id('')}a`, 'tick', [[0, -c.u * 0.45], [0, c.u * 0.45]]); out.rule(`tick:${c.id('')}b`, 'tick', [[W, -c.u * 0.45], [W, c.u * 0.45]]);
  out.add(L, 0, c.u * 0.85); out.add(R, W - R.w, c.u * 0.85);
  ps.forEach((q, i) => { const x = points[i]!.at * W; out.add(q, x - q.w / 2, (side[i] ?? 0) === 0 ? -q.h - c.u * 0.8 : c.u * 0.8); out.rule(`dot:${c.id(points[i]!.x.id)}`, 'dot', [[x, 0]]); });
  return out.settle();
}

function field(c: Ctx, p: Placed): Pic {
  const across = get(p, 'across'); const up = get(p, 'up'); const xs = get(p, 'point');
  const ends = (l: readonly SchemeItem[], of: (q: Pic) => number): number => l.slice(0, 2).reduce((n, x) => n + of(cell(c, x, { max: c.u * 7.5 * c.wrap })) + c.u, 0);
  const S = Math.max(c.u * (c.level === 0 ? 19 : 12) * Math.max(0.8, c.wrap), ends(across, (q) => q.w), ends(up, (q) => q.h));
  const out = new Pic();
  out.rule(`axis:${c.id('')}x`, 'axis', [[0, S], [S, S]]); out.rule(`axis:${c.id('')}y`, 'axis', [[0, S], [0, 0]]);
  const end = (x: SchemeItem | undefined, place: (q: Pic) => P, align: 'l' | 'r' | 'c') => { if (x === undefined) return; const q = cell(c, x, { align, max: c.u * 7.5 * c.wrap }); const [a, b] = place(q); out.add(q, a, b); };
  end(across[0], () => [0, S + c.u * 0.6], 'l'); end(across[1], (q) => [S - q.w, S + c.u * 0.6], 'r');
  end(up[0], (q) => [-q.w - c.u * 0.7, S - q.h], 'r'); end(up[1], (q) => [-q.w - c.u * 0.7, 0], 'r');
  const boxes: { x: number; y: number; w: number; h: number }[] = [];
  xs.forEach((x, i) => {
    const [a, b] = Array.isArray(x.at) ? [x.at[0]!, x.at[1]!] : [(i + 1) / (xs.length + 1), (i + 1) / (xs.length + 1)];
    const X = Math.max(0.04, Math.min(0.96, a)) * S; const Y = S - Math.max(0.04, Math.min(0.96, b)) * S;
    const q = cell(c, x, { max: c.u * 7 * c.wrap });
    const g = c.u * 0.55;
    const over = (r: { x: number; y: number }) => (r.x < c.u * 0.3 || r.x + q.w > S || r.y < 0 || r.y + q.h > S - c.u * 0.3 ? 1e4 : 0) + boxes.filter((o) => r.x < o.x + o.w + g && r.x + q.w + g > o.x && r.y < o.y + o.h + g * 0.5 && r.y + q.h + g * 0.5 > o.y).length * 1e6
      + [[S / 2, 0], [0, S / 2]].reduce((n, [mx, my]) => n + ((mx! > 0 && r.x < mx! && r.x + q.w > mx!) || (my! > 0 && r.y < my! && r.y + q.h > my!) ? 100 : 0), 0);
    const spots = [{ x: X + g, y: Y - q.h / 2 }, { x: X - g - q.w, y: Y - q.h / 2 }, { x: X - q.w / 2, y: Y - q.h - g }, { x: X - q.w / 2, y: Y + g },
      /* pushed to its own side of the middle, or to the edge */
      ...[Y - q.h - g, Y + g].flatMap((y) => [{ x: X > S / 2 ? S / 2 + g : S / 2 - g - q.w, y }, { x: X > S / 2 ? S - q.w : g, y }])];
    const best = spots.reduce((m, r) => (over(r) < over(m) ? r : m));
    out.add(q, best.x, best.y);
    boxes.push({ ...best, w: q.w, h: q.h }, { x: X - 3, y: Y - 3, w: 6, h: 6 });
    out.rule(`dot:${c.id(x.id)}`, 'dot', [[X, Y]]);
  });
  /* the two lines of the middle stop before the words that stand on them */
  (['x', 'y'] as const).forEach((k) => {
    const on = boxes.filter((b) => (k === 'x' ? b.y < S / 2 && b.y + b.h > S / 2 : b.x < S / 2 && b.x + b.w > S / 2)).map((b): P => (k === 'x' ? [b.x, b.x + b.w] : [b.y, b.y + b.h])).sort((a, b) => a[0] - b[0]);
    let at = 0;
    [...on, [S + c.u, S] as P].forEach(([lo, hi], i) => { const to = Math.min(S, lo - c.u * 0.4); if (to - at > c.u) out.rule(`mid:${c.id('')}${k}${i}`, 'dash', k === 'x' ? [[at, S / 2], [to, S / 2]] : [[S / 2, at], [S / 2, to]]); at = Math.max(at, hi + c.u * 0.4); });
  });
  return out.settle();
}

/* -- ring --------------------------------------------------------------------------------------------------------------------------- */

function ring(c: Ctx, p: Placed): Pic {
  const xs = get(p, 'station');
  const ps = cells(c, xs, { align: 'c', max: c.u * 9 * c.wrap });
  const n = Math.max(1, ps.length);
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const gap = c.u * 1.5 * c.air;
  let ry = c.u * 2.6; let rx = c.u * 4.2 * c.wrap;
  const where = (i: number): P => [Math.cos(angle(i)) * rx, Math.sin(angle(i)) * ry];
  for (let k = 0; k < 40; k += 1) {
    const clash = ps.some((a, i) => ps.some((b, j) => { if (j <= i) return false; const [ax, ay] = where(i); const [bx, by] = where(j); return Math.abs(ax - bx) < (a.w + b.w) / 2 + gap && Math.abs(ay - by) < (a.h + b.h) / 2 + gap; }));
    if (!clash) break;
    rx *= 1.06; ry *= 1.08;
  }
  const out = new Pic();
  const boxes = ps.map((q, i) => { const [x, y] = where(i); return { x: x - q.w / 2, y: y - q.h / 2, w: q.w, h: q.h }; });
  ps.forEach((q, i) => out.add(q, boxes[i]!.x, boxes[i]!.y));
  /* the arcs run on the ring itself, from the edge of one station to the edge of the next */
  const free = (x: number, y: number) => boxes.every((b) => x < b.x - c.u * 0.4 || x > b.x + b.w + c.u * 0.4 || y < b.y - c.u * 0.35 || y > b.y + b.h + c.u * 0.35);
  if (n > 1) for (let i = 0; i < n; i += 1) {
    const pts: P[] = [];
    for (let k = 0; k <= 48; k += 1) { const a = angle(i) + (k / 48) * ((2 * Math.PI) / n); const q: P = [Math.cos(a) * rx, Math.sin(a) * ry]; if (free(q[0], q[1])) pts.push(q); }
    if (pts.length > 1) out.paths.push({ from: c.id(xs[i]!.id), to: c.id(xs[(i + 1) % n]!.id), pts });
  }
  for (const x of get(p, 'out')) {
    const i = Math.max(0, xs.findIndex((s) => s.id === p.owner.get(x.id)));
    const b = boxes[i]; if (b === undefined) continue;
    const q = cell(c, x, { align: 'c', tone: 'accent', max: c.u * 9 * c.wrap });
    const g = c.room([c.id(xs[i]!.id)], [c.id(x.id)], Math.abs(where(i)[0]) > rx * 0.4 ? 'h' : 'v');
    const [wx, wy] = where(i);
    const far = Math.max(...boxes.map((o) => o.x + o.w)); const low = Math.max(...boxes.map((o) => o.y + o.h));
    if (Math.abs(wx) > rx * 0.4) out.add(q, wx > 0 ? Math.max(b.x + b.w, far) + g : Math.min(b.x, ...boxes.map((o) => o.x)) - g - q.w, wy - q.h / 2);
    else if (wy < 0) out.add(q, far + g * 0.6, b.y); else out.add(q, wx - q.w / 2, low + g);
  }
  return out.settle();
}

/* -- branch ------------------------------------------------------------------------------------------------------------------------- */

interface Node { readonly pic: Pic; readonly id: string; readonly kids: readonly Node[] }

/** A tree whose steps stand in columns (or rows): every parent in the middle of its children. `back`: it grows to the left (up). */
function tidy(c: Ctx, roots: readonly Node[], v: 'h' | 'v', back = false): { pic: Pic; at: number } {
  const levels: Node[][] = [];
  const visit = (n: Node, d: number) => { (levels[d] ??= []).push(n); n.kids.forEach((k) => visit(k, d + 1)); };
  roots.forEach((r) => visit(r, 0));
  const along = (n: Node) => (v === 'h' ? n.pic.w : n.pic.h);
  const cross = (n: Node) => (v === 'h' ? n.pic.h : n.pic.w);
  const size = levels.map((l) => Math.max(...l.map(along)));
  const start: number[] = [];
  let pos = 0;
  levels.forEach((l, d) => { start.push(pos); const next = levels[d + 1]; pos += size[d]! + (next === undefined ? 0 : Math.max(...l.map((n) => (n.kids.length === 0 ? 0 : c.room([n.id], n.kids.map((k) => k.id), v))))); });
  const g = v === 'h' ? c.u * 0.95 * c.air : c.u * 1.5 * c.air;
  const out = new Pic();
  const put = (n: Node, d: number, from: number): { lo: number; hi: number; mid: number } => {
    let mid: number; let lo = from; let hi: number;
    if (n.kids.length === 0) { mid = from + cross(n) / 2; hi = from + cross(n); } else {
      let y = from; const mids: number[] = [];
      let last = from;
      n.kids.forEach((k, i) => { const r = put(k, d + 1, y); mids.push(r.mid); last = r.hi; y = r.hi + g * (i < n.kids.length - 1 && (k.kids.length > 0 || n.kids[i + 1]!.kids.length > 0) ? 1.6 : 1); });
      mid = (mids[0]! + mids[mids.length - 1]!) / 2; hi = last;
      if (mid - cross(n) / 2 < from) { const by = from - (mid - cross(n) / 2); shift.push({ from: count(n), by }); mid += by; hi += by; }
      hi = Math.max(hi, mid + cross(n) / 2);
      lo = Math.min(from, mid - cross(n) / 2);
    }
    places.push({ n, d, mid });
    return { lo, hi, mid };
  };
  /* a parent wider than its children: they move under its middle */
  const shift: { from: Set<Node>; by: number }[] = [];
  const count = (n: Node): Set<Node> => { const all = new Set<Node>(); const go = (k: Node) => { all.add(k); k.kids.forEach(go); }; n.kids.forEach(go); return all; };
  const places: { n: Node; d: number; mid: number }[] = [];
  let y = 0; const mids: number[] = [];
  roots.forEach((r) => { const q = put(r, 0, y); mids.push(q.mid); y = q.hi + g * 1.6; });
  for (const { n, d, mid } of places) {
    const m = mid + shift.reduce((s, x) => s + (x.from.has(n) ? x.by : 0), 0);
    const a = start[d]! + (v === 'h' ? (back ? size[d]! - n.pic.w : 0) : back ? size[d]! - n.pic.h : 0);
    const flip = back ? pos - a - along(n) : a;
    if (v === 'h') out.add(n.pic, flip, m - n.pic.h / 2); else out.add(n.pic, m - n.pic.w / 2, flip);
  }
  return { pic: out, at: mids.length === 0 ? 0 : (mids[0]! + mids[mids.length - 1]!) / 2 };
}

function branch(c: Ctx, p: Placed, v: string): Pic {
  const way = c.t.options.way;
  const dir = v === 'h' ? 'h' : 'v';
  const mk = (xs: readonly SchemeItem[], st: Style, kids: (x: SchemeItem) => readonly Node[]): Node[] => cells(c, xs, st).map((pic, i) => ({ pic, id: c.id(xs[i]!.id), kids: kids(xs[i]!) }));
  const none = () => [];
  const al = (first: 'l' | 'r'): 'l' | 'c' | 'r' => (dir === 'h' ? first : 'c');
  const big: Style = { role: c.level === 0 ? 'heading' : 'element', face: 'serif' };
  if (way === 'in' || way === 'out') {
    const [root, many] = way === 'in' ? ['result', 'cause'] : ['source', 'result'];
    const r = get(p, root!);
    const kids = mk(get(p, many!), { align: al(way === 'in' ? 'r' : 'l') }, none);
    if (r.length === 0) return tidy(c, kids, dir).pic.settle();
    return tidy(c, mk(r.slice(0, 1), { ...big, align: al(way === 'in' ? 'l' : 'r') }, () => kids), dir, way === 'in').pic.settle();
  }
  if (way === 'both') {
    const e = get(p, 'event');
    const left = mk(get(p, 'cause'), { align: al('r') }, none); const right = mk(get(p, 'result'), { align: al('l') }, none);
    if (e.length === 0) return tidy(c, [...left, ...right], dir).pic.settle();
    const [ev] = mk(e.slice(0, 1), { ...big, align: 'c' }, none);
    const blank = (kids: readonly Node[]): Node => ({ pic: new Pic(), id: ev!.id, kids });
    const A = left.length === 0 ? null : tidy(c, [blank(left)], dir, true); const B = right.length === 0 ? null : tidy(c, [blank(right)], dir);
    const out = new Pic();
    const a = A?.at ?? 0; const b = B?.at ?? 0; const m = Math.max(a, b, (dir === 'h' ? ev!.pic.h : ev!.pic.w) / 2);
    if (dir === 'h') { if (A !== null) out.add(A.pic, 0, m - a); const x = A?.pic.w ?? 0; out.add(ev!.pic, x, m - ev!.pic.h / 2); if (B !== null) out.add(B.pic, x + ev!.pic.w, m - b); }
    else { if (A !== null) out.add(A.pic, m - a, 0); const y = A?.pic.h ?? 0; out.add(ev!.pic, m - ev!.pic.w / 2, y); if (B !== null) out.add(B.pic, m - b, y + ev!.pic.h); }
    return out.settle();
  }
  if (way === 'ways') {
    const ways = mk(get(p, 'way'), { ...big, align: al('l') }, (w) => {
      const now = p.of('now', w.id); const later = p.of('later', w.id);
      const end = mk(later, { align: al('l') }, none);
      return now.length === 0 ? end : mk(now, { align: al('l') }, (x) => (x === now[now.length - 1] ? end : []));
    });
    const s = get(p, 'situation');
    return tidy(c, s.length === 0 ? ways : mk(s.slice(0, 1), { align: al('l') }, () => ways), dir).pic.settle();
  }
  const roots = get(p, 'root');
  const branches = (): Node[] => mk(get(p, 'branch'), { align: al('l') }, (b) => mk(p.of('twig', b.id), { align: al('l') }, none));
  if (v !== 'i') return tidy(c, roots.length === 0 ? branches() : mk(roots.slice(0, 1), { ...big, align: al('l') }, branches), dir).pic.settle();
  return indented(c, [...roots.slice(0, 1).map((x) => ({ x, deep: 0, over: '' })), ...get(p, 'branch').flatMap((b) => [{ x: b, deep: roots.length === 0 ? 0 : 1, over: roots[0]?.id ?? '' }, ...p.of('twig', b.id).map((t) => ({ x: t, deep: roots.length === 0 ? 1 : 2, over: b.id }))])], big);
}

/** A list whose lines hang on the one they belong to. */
function indented(c: Ctx, list: readonly { readonly x: SchemeItem; readonly deep: number; readonly over: string }[], first: Style): Pic {
  const out = new Pic();
  const step = c.u * 1.9;
  let y = 0;
  const where = new Map<string, { x: number; y: number }>();
  list.forEach(({ x, deep, over }, i) => {
    const q = cell(c, x, deep === 0 && i === 0 ? first : {});
    out.add(q, deep * step, y);
    const up = where.get(over);
    const mid = y + Math.min(q.h / 2, q.head / 2);
    if (up !== undefined) out.paths.push({ from: c.id(over), to: c.id(x.id), pts: [[up.x, up.y], [up.x, mid], [deep * step - c.u * 0.35, mid]] });
    where.set(x.id, { x: deep * step + c.u * 0.6, y: y + q.h + c.u * 0.15 });
    y += q.h + c.u * 0.7 * c.air;
  });
  out.h = y - c.u * 0.7 * c.air;
  return out;
}

/* -- grid --------------------------------------------------------------------------------------------------------------------------- */

function table(c: Ctx, v: string): Pic {
  const { rows, columns } = c.s;
  const cellsOf = (r: string, k: string) => c.s.items.filter((x) => x.place === `${r}/${k}`);
  const stray = c.s.items.filter((x) => { const { name, of } = splitPlace(x.place); return !rows.some((r) => r.id === name) || !columns.some((k) => k.id === of); });
  const heads = columns.map((k) => words(c, `${c.id('')}@c:${k.id}`, '', k.name, { role: c.level === 0 ? 'heading' : 'element', face: 'serif', max: c.u * 11 * c.wrap }).needing({ bone: 'columns', needs: [ids(c, c.s.items.filter((x) => splitPlace(x.place).of === k.id))] }));
  const asks = rows.map((r) => words(c, `${c.id('')}@r:${r.id}`, '', r.name, { role: 'note', tone: 'muted', max: c.u * (v === 'left' ? 7.5 * c.wrap : 20) }).needing({ bone: 'rows', needs: [ids(c, c.s.items.filter((x) => splitPlace(x.place).name === r.id))] }));
  const body = rows.map((r) => columns.map((k) => { const xs = cellsOf(r.id, k.id); return stack(cells(c, xs, { max: c.u * 10.5 * c.wrap }), airV(c, xs)); }));
  const g = c.u * 1.8; const pad = c.u * 0.6 * c.air;
  const colW = columns.map((_k, j) => Math.max(heads[j]!.w, ...body.map((r) => r[j]!.w)));
  /* room for a connection between two columns */
  const gaps = columns.map((k, j) => { const next = columns[j + 1]; return next === undefined ? 0 : Math.max(next.sign === undefined ? g : c.u * 2.9, c.room(c.s.items.filter((x) => splitPlace(x.place).of === k.id).map((x) => c.id(x.id)), c.s.items.filter((x) => splitPlace(x.place).of === next.id).map((x) => c.id(x.id)), 'h')); });
  const askW = v === 'left' ? Math.max(0, ...asks.map((a) => a.w)) : 0;
  const x0 = askW > 0 ? askW + g : 0;
  const xs = colW.map((_w, j) => x0 + colW.slice(0, j).reduce((a, b, i) => a + b + gaps[i]!, 0));
  const W = x0 + colW.reduce((a, b, i) => a + b + gaps[i]!, 0);
  const out = new Pic();
  const headH = Math.max(0, ...columns.map((k, j) => (k.name === '' ? 0 : heads[j]!.h)));
  heads.forEach((h, j) => out.add(h, xs[j]!, headH - h.h));
  let y = headH + pad;
  rows.forEach((r, i) => {
    out.rule(`row:${c.id('')}${r.id}`, 'thin', [[0, y], [W, y]]);
    y += pad;
    const ask = asks[i]!;
    if (v !== 'left') { out.add(ask, 0, y); y += ask.h + c.u * 0.35; }
    const base = v === 'left' ? c.u * (SIZE.element - SIZE.note) * 0.65 : 0;
    const h = Math.max(v === 'left' ? ask.h + base : 0, c.tracks?.[i] ?? 0, ...body[i]!.map((q) => q.h));
    if (v === 'left') out.add(ask, 0, y + base);
    body[i]!.forEach((q, j) => {
      out.add(q, xs[j]!, y);
      /* a sum is read across: the sign stands between two cells that are there */
      const sign = columns[j]!.sign;
      if (j === 0 || sign === undefined || q.h === 0 || body[i]![j - 1]!.h === 0) return;
      const pic = words(c, `${c.id('')}@s:${r.id}:${columns[j]!.id}`, '', sign, { align: 'c' }).needing({ needs: [ids(c, cellsOf(r.id, columns[j - 1]!.id)), ids(c, cellsOf(r.id, columns[j]!.id))] });
      out.add(pic, xs[j]! - (gaps[j - 1]! + pic.w) / 2, y);
    });
    out.tracks.push(h);
    y += h + pad;
  });
  out.w = W; out.h = y - pad;
  if (stray.length > 0) out.add(flow(cells(c, stray), 2, g, airV(c, stray), 'l'), 0, y);
  return out;
}

function lanes(c: Ctx, p: Placed): Pic {
  const heads = get(p, 'head');
  const steps = heads.map((h) => p.of('step', h.id));
  const H = cells(c, heads, { role: c.level === 0 ? 'heading' : 'element', face: 'serif', align: 'c' });
  const S = steps.map((l) => cells(c, l, { align: 'c', max: c.u * 10.5 * c.wrap }));
  const n = Math.max(0, ...S.map((l) => l.length));
  const colW = heads.map((_h, j) => Math.max(H[j]!.w, 0, ...S[j]!.map((q) => q.w)));
  const all = (j: number) => [c.id(heads[j]!.id), ...ids(c, steps[j]!)];
  const gap = heads.map((_h, j) => (j + 1 < heads.length ? Math.max(c.u * 2.6 * c.air, c.room(all(j), all(j + 1), 'h')) : 0));
  const xs = colW.map((_w, j) => colW.slice(0, j).reduce((a, b, i) => a + b + gap[i]!, 0));
  const out = new Pic();
  const headH = Math.max(0, ...H.map((q) => q.h));
  H.forEach((q, j) => out.add(q, xs[j]! + (colW[j]! - q.w) / 2, headH - q.h));
  let y = headH;
  for (let i = 0; i < n; i += 1) {
    y += Math.max(...steps.map((l, j) => (l[i] === undefined ? 0 : c.room([c.id(i === 0 ? heads[j]!.id : l[i - 1]!.id)], [c.id(l[i]!.id)], 'v'))));
    const h = Math.max(c.tracks?.[i] ?? 0, ...S.map((l) => l[i]?.h ?? 0));
    S.forEach((l, j) => { const q = l[i]; if (q !== undefined) out.add(q, xs[j]! + (colW[j]! - q.w) / 2, y); });
    out.tracks.push(h);
    y += h;
  }
  out.size(xs.length === 0 ? 0 : xs[xs.length - 1]! + colW[colW.length - 1]!, y);
  return out;
}

function balance(c: Ctx, p: Placed): Pic {
  const matter = get(p, 'matter')[0];
  const signs = c.t.options.signs as Readonly<Record<string, string>> | undefined;
  const side = (name: string, tone: Tone): Pic => {
    const xs = get(p, name);
    const ps = cells(c, xs, { max: c.u * 10.5 * c.wrap }).map((q, i) => {
      const sign = words(c, `${c.id(xs[i]!.id)}#sign`, c.id(xs[i]!.id), signs?.[name] ?? '·', { tone, face: 'sans' });
      return new Pic().add(sign, 0, 0).add(q, c.u * 1.05, 0);
    });
    return stack(ps, airV(c, xs) * 1.15, 'l', c.tracks);
  };
  const [L, R] = [side('good', 'good'), side('price', 'bad')];
  const g = Math.max(c.u * 1.3 * c.air, c.room(ids(c, get(p, 'good')), ids(c, get(p, 'price')), 'h') / 2);
  const out = new Pic();
  const head = matter === undefined ? new Pic() : cell(c, matter, { role: c.level === 0 ? 'heading' : 'element', face: 'serif', align: 'c' });
  const axis = Math.max(L.w + g, head.mid);
  const y = matter === undefined ? 0 : head.h + c.u * 0.9;
  out.add(head, axis - head.mid, 0);
  out.add(L, axis - g - L.w, y); out.add(R, axis + g, y);
  const h = Math.max(L.h, R.h);
  if (h > 0) out.rule(`mid:${c.id('')}`, 'thin', [[axis, y], [axis, y + h]]);
  out.tracks = L.tracks.map((t, i) => Math.max(t, R.tracks[i] ?? 0));
  out.ax = axis;
  return out;
}

function match(c: Ctx, p: Placed): Pic {
  const [a, b] = c.t.places.length > 1 ? [c.t.places[0]!.name, c.t.places[1]!.name] : ['picture', 'meaning'];
  const left = get(p, a);
  const L = cells(c, left, { align: 'r', max: c.u * 9.5 * c.wrap, ...(a === 'word' ? { face: 'serif' as const } : {}) });
  const R = left.map((x) => { const xs = p.of(b, x.id); return stack(cells(c, xs, { max: c.u * 10.5 * c.wrap }), c.u * 0.4); });
  const lw = Math.max(0, ...L.map((q) => q.w));
  const g = Math.max(c.u * 2.6, ...left.map((x) => c.room([c.id(x.id)], ids(c, p.of(b, x.id)), 'h')));
  const out = new Pic();
  let y = 0;
  left.forEach((_x, i) => {
    const h = Math.max(L[i]!.h, R[i]!.h, c.tracks?.[i] ?? 0);
    out.add(L[i]!, lw - L[i]!.w, y + (h - L[i]!.h) / 2); out.add(R[i]!, lw + g, y + (h - R[i]!.h) / 2);
    out.tracks.push(h);
    y += h + c.u * (c.level === 0 ? 0.95 : 0.6) * c.air;
  });
  out.h = Math.max(0, ...out.blocks.map((k) => k.y + k.h));
  return out;
}

function row(c: Ctx, p: Placed, v: string): Pic {
  const xs = get(p, c.t.places[0]?.name ?? 'thing');
  const ps = cells(c, xs, { align: 'c' });
  if (v === 'v') return stack(ps, (i) => Math.max(airV(c, xs) * 1.3, c.room([c.id(xs[i]!.id)], [c.id(xs[i + 1]!.id)], 'v')), 'c', c.tracks);
  if (v === 'w') return flow(ps, Math.ceil(ps.length / 2), airH(c) * 1.3, c.u * 1.6 * c.air);
  return beside(ps, (i) => Math.max(airH(c) * 1.2, c.room([c.id(xs[i]!.id)], [c.id(xs[i + 1]!.id)], 'h')), hasChild(xs) ? 't' : 'm');
}

/* -- facing ------------------------------------------------------------------------------------------------------------------------- */

function poles(c: Ctx, p: Placed, v: string): Pic {
  const big: Style = { role: c.level === 0 ? 'heading' : 'element', face: 'serif', align: 'c' };
  const one = (name: string, st: Style): Pic => { const xs = get(p, name); const q = stack(cells(c, xs, st), airV(c, xs), 'c'); return xs.length > 1 ? group(q, `@${c.id(name)}`) : q; };
  const [L, R] = [one('left', big), one('right', big)];
  const M = one('middle', { ...big, tone: 'accent' });
  const [ul, ur] = [one('underLeft', { align: 'c' }), one('underRight', { align: 'c' })];
  const all = (...n: string[]) => n.flatMap((k) => ids(c, get(p, k)));
  const gl = c.room(all('left'), all('middle'), 'h'); const gr = c.room(all('right'), all('middle'), 'h');
  const dl = ul.h === 0 ? 0 : c.room(all('left'), all('underLeft'), 'v'); const dr = ur.h === 0 ? 0 : c.room(all('right'), all('underRight'), 'v');
  const out = new Pic();
  if (v === 'h') {
    const lw = Math.max(L.w, ul.w); const rw = Math.max(R.w, ur.w);
    const high = Math.max(L.h, R.h, M.h);
    const row1 = high;
    out.add(L, (lw - L.w) / 2, (high - L.h) / 2); out.add(M, lw + gl, (high - M.h) / 2); out.add(R, lw + gl + M.w + gr + (rw - R.w) / 2, (high - R.h) / 2);
    const y = Math.max((high + L.h) / 2, (high + R.h) / 2);
    const down = Math.max(dl, dr, 0);
    out.add(ul, (lw - ul.w) / 2, y + down); out.add(ur, lw + gl + M.w + gr + (rw - ur.w) / 2, y + down);
    out.size(lw + gl + M.w + gr + rw, row1);
    return out.settle();
  }
  /* narrow: the poles above and below, the middle between them, what follows beside its pole or under it */
  const vl = c.room(all('left'), all('middle'), 'v'); const vr = c.room(all('right'), all('middle'), 'v');
  const besideOne = (pole: Pic, under: Pic, n: string[]): Pic => (under.h === 0 ? pole : (() => { const g = c.room(all(n[0]!), all(n[1]!), 'h'); const h = Math.max(pole.h, under.h); const q = new Pic().add(pole, 0, (h - pole.h) / 2).add(under, pole.w + g, (h - under.h) / 2); q.ax = pole.w / 2; return q; })());
  return stack([besideOne(L, ul, ['left', 'underLeft']), M, besideOne(R, ur, ['right', 'underRight'])], (i) => (i === 0 ? vl : vr), 'c').settle();
}

function overlap(c: Ctx, p: Placed, v: string): Pic {
  const g = c.u * 1.3;
  const list = (name: string, st: Style): Pic => { const xs = get(p, name); return stack(cells(c, xs, st), airV(c, xs) * 1.1, 'c'); };
  const [L, M, R] = [list('left', { align: 'c', max: c.u * 9.5 * c.wrap }), list('common', { align: 'c', tone: 'accent', max: c.u * 9.5 * c.wrap }), list('right', { align: 'c', max: c.u * 9.5 * c.wrap })];
  const out = new Pic();
  /* each of the two frames stands there as soon as something stands in it */
  const [inA, inB] = [{ needs: [ids(c, [...get(p, 'left'), ...get(p, 'common')])] }, { needs: [ids(c, [...get(p, 'common'), ...get(p, 'right')])] }];
  if (v === 'h') {
    const h = Math.max(L.h, M.h, R.h);
    const [a, b, d] = [L.w + g * 2, M.w + g * 2, R.w + g * 2];
    out.add(L, g, g + (h - L.h) / 2); out.add(M, a + g, g + (h - M.h) / 2); out.add(R, a + b + g, g + (h - R.h) / 2);
    out.rule(`frame:${c.id('')}a`, 'frame', [[0, 0], [a + b, h + g * 2]], inA); out.rule(`frame:${c.id('')}b`, 'frame', [[a, 0], [a + b + d, h + g * 2]], inB);
    return out.settle();
  }
  const w = Math.max(L.w, M.w, R.w) + g * 2;
  const s = g * 0.75;
  const [a, b, d] = [L.h + s * 2, M.h + s * 2, R.h + s * 2];
  out.add(L, (w - L.w) / 2, s); out.add(M, (w - M.w) / 2, a + s); out.add(R, (w - R.w) / 2, a + b + s);
  out.rule(`frame:${c.id('')}a`, 'frame', [[0, 0], [w, a + b]], inA); out.rule(`frame:${c.id('')}b`, 'frame', [[0, a], [w, a + b + d]], inB);
  return out.settle();
}

function instead(c: Ctx, p: Placed, v: string): Pic {
  const xs = get(p, 'why');
  const usual = stack(cells(c, get(p, 'usual'), { tone: 'muted', strike: true, align: 'c' }), 0, 'c');
  const real = stack(cells(c, get(p, 'true'), { role: c.level === 0 ? 'heading' : 'element', face: 'serif', align: v === 'h' ? 'l' : 'c' }), 0, v === 'h' ? 'l' : 'c');
  const why = stack(cells(c, xs, { align: v === 'h' ? 'l' : 'c' }), airV(c, xs), v === 'h' ? 'l' : 'c');
  const u = ids(c, get(p, 'usual')); const t = ids(c, get(p, 'true'));
  const out = new Pic();
  if (v === 'h') {
    const g = c.room(u, t, 'h');
    const h = Math.max(usual.h, real.h);
    out.add(usual, 0, (h - usual.h) / 2); out.add(real, usual.w + g, (h - real.h) / 2);
    if (xs.length > 0) out.add(why, usual.w + g, h + Math.max(c.u * 0.7, c.s.links.some((l) => l.from.startsWith(xs[0]!.id) || l.to.startsWith(xs[0]!.id)) ? c.room(t, ids(c, xs), 'v') : 0));
    return out;
  }
  return stack([usual, real, ...(xs.length > 0 ? [why] : [])], (i) => (i === 0 ? c.room(u, t, 'v') : c.u * 0.8), 'c');
}

function persons(c: Ctx, p: Placed, v: string): Pic {
  const xs = get(p, 'person');
  const ps = cells(c, xs, { role: c.level === 0 ? 'heading' : 'element', face: 'serif', align: 'c' });
  const between = get(p, 'between');
  const out = new Pic();
  if (ps.length === 0) return stack(cells(c, between, { align: 'c' }), c.u * 0.35, 'c');
  if (v === 'v') out.add(stack(ps, (i) => c.room([c.id(xs[i]!.id)], [c.id(xs[i + 1]!.id)], 'v') * 1.1, 'c'), 0, 0);
  else if (v === 'q') out.add(flow(ps, 2, Math.max(...xs.slice(1).map((_x, i) => c.room([c.id(xs[i]!.id)], [c.id(xs[i + 1]!.id)], 'h'))), Math.max(...xs.slice(1).map((_x, i) => c.room([c.id(xs[i]!.id)], [c.id(xs[i + 1]!.id)], 'v')))), 0, 0);
  else out.add(beside(ps, (i) => c.room([c.id(xs[i]!.id)], [c.id(xs[i + 1]!.id)], 'h') * 1.12, hasChild(xs) ? 't' : 'm'), 0, 0);
  if (between.length === 0) return out;
  /* what holds between them: a bracket beneath (beside), its word at the tip */
  const held = { needs: [ids(c, between)] };
  const word = stack(cells(c, between, { align: v === 'v' ? 'l' : 'c' }), c.u * 0.35, v === 'v' ? 'l' : 'c');
  if (v === 'v') {
    const x = out.w + c.u * 1.2;
    out.rule(`bracket:${c.id('')}`, 'bracket', [[x, 0], [x + c.u * 0.6, 0], [x + c.u * 0.6, out.h], [x, out.h]], held);
    out.rule(`tip:${c.id('')}`, 'bracket', [[x + c.u * 0.6, out.h / 2], [x + c.u * 1.2, out.h / 2]], held);
    out.add(word, x + c.u * 1.6, (out.h - word.h) / 2);
    return out.settle();
  }
  const twice = xs.some((a) => c.s.links.filter((l) => (l.from === a.id && xs.some((b) => b.id === l.to)) || (l.to === a.id && xs.some((b) => b.id === l.from))).length > 1);
  const y = out.h + c.u * (twice ? 1.5 : 0.9);
  const [a, b] = [ps[0]!.w * 0.5, out.w - ps[ps.length - 1]!.w * 0.5];
  const m = (a + b) / 2;
  out.rule(`bracket:${c.id('')}`, 'bracket', [[a, y], [a, y + c.u * 0.6], [b, y + c.u * 0.6], [b, y]], held);
  out.rule(`tip:${c.id('')}`, 'bracket', [[m, y + c.u * 0.6], [m, y + c.u * 1.2]], held);
  out.add(word, m - word.mid, y + c.u * 1.5);
  return out.settle();
}

/* -- nest --------------------------------------------------------------------------------------------------------------------------- */

function frame(c: Ctx, p: Placed, n: number): Pic {
  const whole = get(p, 'whole')[0]; const parts = get(p, 'part');
  const g = c.u * 1.35;
  const head = whole === undefined ? new Pic() : cell(c, whole, { role: c.level === 0 ? 'heading' : 'element', face: 'serif' });
  const body = flow(cells(c, parts), n, airH(c) * 1.1, c.u * 1.15 * c.air, 'l');
  const out = new Pic();
  out.add(head, g, g); out.add(body, g, g + head.h + (whole === undefined ? 0 : c.u * 1.1));
  const w = Math.max(head.w, body.w) + g * 2; const h = out.h + g;
  out.rule(`frame:${c.id('')}`, 'frame', [[0, 0], [w, h]], { needs: [ids(c, whole === undefined ? parts : [whole])] });
  out.w = w; out.h = h;
  return out;
}

function bands(c: Ctx, p: Placed): Pic {
  const xs = get(p, c.t.places[0]?.name ?? 'layer');
  const ps = cells(c, xs, (x) => ({ align: 'c', max: c.u * 16 * c.wrap, ...(x === xs[0] ? {} : {}) }));
  const g = c.u * 0.75 * c.air;
  const out = stack(ps, (i) => Math.max(g * 2, c.room([c.id(xs[i]!.id)], [c.id(xs[i + 1]!.id)], 'v')), 'c', c.tracks);
  const wide = out.w + c.u * 2.4;
  const moved = new Pic().add(out, c.u * 1.2, 0);
  let y = 0;
  out.tracks.forEach((h, i) => {
    y += h;
    if (i < ps.length - 1) { const gap = Math.max(g * 2, c.room([c.id(xs[i]!.id)], [c.id(xs[i + 1]!.id)], 'v')); moved.rule(`band:${c.id('')}${i}`, i === 0 ? 'axis' : 'thin', [[0, y + gap / 2], [wide, y + gap / 2]], { needs: [[c.id(xs[i]!.id)], [c.id(xs[i + 1]!.id)]] }); y += gap; }
  });
  moved.w = wide; moved.tracks = out.tracks; moved.ax = out.mid + c.u * 1.2;
  return moved;
}

/* -- around ------------------------------------------------------------------------------------------------------------------------- */

function around(c: Ctx, p: Placed, v: string): Pic {
  const mid = get(p, 'centre')[0]; const xs = get(p, 'around');
  const C = mid === undefined ? new Pic() : cell(c, mid, { role: c.level === 0 ? 'heading' : 'element', face: 'serif', align: 'c', tone: 'accent' });
  const m = mid === undefined ? [] : [c.id(mid.id)];
  if (v === 'sides') {
    const left = xs.slice(0, Math.ceil(xs.length / 2)); const right = xs.slice(left.length);
    const all = cells(c, [...left, ...right], (x) => ({ align: left.includes(x) ? 'r' : 'l' }));
    const [L, R] = [stack(all.slice(0, left.length), airV(c, xs) * 1.7, 'r'), stack(all.slice(left.length), airV(c, xs) * 1.7, 'l')];
    const h = Math.max(L.h, C.h, R.h);
    const gl = left.length === 0 ? 0 : c.room(m, ids(c, left), 'h'); const gr = right.length === 0 ? 0 : c.room(m, ids(c, right), 'h');
    return new Pic().add(L, 0, (h - L.h) / 2).add(C, L.w + gl, (h - C.h) / 2).add(R, L.w + gl + C.w + gr, (h - R.h) / 2).settle();
  }
  /* narrow: the centre above, the sides in two columns along one trunk */
  const n = Math.ceil(xs.length / 2);
  const ps = cells(c, xs, (x) => ({ align: xs.indexOf(x) < n ? 'r' : 'l', max: c.u * 9 * c.wrap }));
  const L = ps.slice(0, n); const R = ps.slice(n);
  const lw = Math.max(0, ...L.map((q) => q.w)); const g = c.u * 1.5;
  const axis = Math.max(lw + g, C.mid);
  const out = new Pic().add(C, axis - C.mid, 0);
  let y = C.h + c.u * 1.5;
  for (let i = 0; i < L.length; i += 1) {
    const h = Math.max(L[i]!.h, R[i]?.h ?? 0);
    out.add(L[i]!, axis - g - L[i]!.w, y + (h - L[i]!.h) / 2);
    if (R[i] !== undefined) out.add(R[i]!, axis + g, y + (h - R[i]!.h) / 2);
    for (const [k, q, s] of [[i, L[i], -1], [n + i, R[i], 1]] as const) if (q !== undefined && mid !== undefined) out.paths.push({ from: m[0]!, to: c.id(xs[k]!.id), pts: [[axis, C.h + c.u * 0.25], [axis, y + h / 2], [axis + s * (g - c.u * 0.35), y + h / 2]] });
    y += h + airV(c, xs) * 1.6;
  }
  return out.settle();
}

/* -- text --------------------------------------------------------------------------------------------------------------------------- */

/** What belongs to a word hangs under it, each on its small angle. */
function hanging(c: Ctx, over: string, xs: readonly SchemeItem[], st: Style = {}): Pic {
  const out = new Pic();
  let y = 0;
  cells(c, xs, { max: c.u * 9.5 * c.wrap, ...st }).forEach((q, i) => {
    out.add(q, c.u * 1.35, y);
    const m = y + Math.min(q.h / 2, c.u * 0.68);
    out.paths.push({ from: over, to: c.id(xs[i]!.id), sign: 'angle', pts: [[c.u * 0.35, m - c.u * 0.62], [c.u * 0.35, m], [c.u * 1.05, m]] });
    y += q.h + c.u * 0.55 * c.air;
  });
  out.h = Math.max(0, y - c.u * 0.55 * c.air);
  return out;
}

function columns(c: Ctx, p: Placed, v: string): Pic {
  const [a, b, u] = [c.t.places[0]?.name ?? 'line', c.t.places[1]?.name ?? 'also', c.t.places[2]?.name ?? 'under'];
  const parts = get(p, a);
  const W = cells(c, parts, { role: c.level === 0 ? 'heading' : 'element', face: 'serif', max: c.u * 11 * c.wrap });
  const A = parts.map((x) => cells(c, p.of(b, x.id), { role: 'note', tone: 'muted', face: 'serif', max: c.u * 11 * c.wrap }));
  const U = parts.map((x) => hanging(c, c.id(x.id), p.of(u, x.id)));
  const g = c.u * 1.1 * Math.max(0.8, c.wrap);
  const out = new Pic();
  if (v === 'cols') {
    const w = parts.map((_x, j) => Math.max(W[j]!.w, U[j]!.w, 0, ...A[j]!.map((q) => q.w)));
    const n = Math.max(0, ...A.map((l) => l.length));
    const h0 = Math.max(0, ...W.map((q) => q.h));
    const rowsH = Array.from({ length: n }, (_, i) => Math.max(...A.map((l) => l[i]?.h ?? 0)));
    let x = 0;
    const line = h0 + rowsH.reduce((s, h) => s + h + c.u * 0.35, 0) + c.u * 0.65;
    const deep = Math.max(0, ...U.map((q) => q.h));
    const total = deep > 0 ? line + c.u * 0.75 + deep : line - c.u * 0.65;
    parts.forEach((_x, j) => {
      out.add(W[j]!, x, h0 - W[j]!.h);
      let y = h0 + c.u * 0.35;
      A[j]!.forEach((q, i) => { out.add(q, x, y); y += rowsH[i]! + c.u * 0.35; });
      out.add(U[j]!, x, line + c.u * 0.75);
      x += w[j]!;
      if (j < parts.length - 1) { out.rule(`cut:${c.id('')}${j}`, 'dash', [[x + g, 0], [x + g, total]], { needs: [[c.id(parts[j]!.id)], [c.id(parts[j + 1]!.id)]] }); x += g * 2; }
    });
    if (deep > 0) out.rule(`under:${c.id('')}`, 'thin', [[0, line], [x, line]], { needs: [parts.flatMap((q) => ids(c, p.of(u, q.id)))] });
    out.w = x; out.h = total;
    return out;
  }
  /* narrow: part after part, the word at the left, what it opens beside it (or under it) */
  const left = parts.map((_x, j) => stack([W[j]!, ...A[j]!], c.u * 0.25));
  const lw = Math.max(0, ...left.map((q) => q.w));
  let y = 0;
  const wide = lw + c.u * 1.4 + Math.max(0, ...U.map((q) => q.w));
  parts.forEach((_x, j) => {
    if (j > 0) { out.rule(`cut:${c.id('')}${j}`, 'dash', [[0, y], [wide, y]], { needs: [[c.id(parts[j - 1]!.id)], [c.id(parts[j]!.id)]] }); y += c.u * 0.7; }
    out.add(left[j]!, 0, y); out.add(U[j]!, lw + c.u * 1.1, y + c.u * 0.2);
    y += Math.max(left[j]!.h, U[j]!.h + c.u * 0.2) + c.u * 0.7;
  });
  out.w = wide; out.h = y - c.u * 0.7;
  return out;
}

const TONES: readonly Tone[] = ['c1', 'c2', 'c3', 'c4'];
/** The sentence stays whole; the words with a note carry a colour, and a thin line leads from each to its note. */
function callout(c: Ctx, p: Placed): Pic {
  const [a, b] = [c.t.places[0]?.name ?? 'line', c.t.places[1]?.name ?? 'note'];
  const parts = get(p, a);
  const toned = new Map(parts.filter((x) => p.of(b, x.id).length > 0).slice(0, 4).map((x, i) => [x.id, TONES[i]!]));
  const role = c.level === 0 ? 'heading' : 'element';
  const W = parts.map((x) => cell(c, x, { role, face: 'serif', max: c.u * 14 * c.wrap, ...(toned.has(x.id) ? { tone: toned.get(x.id)! } : {}) }));
  const space = c.u * SIZE[role] * 0.27;
  const max = c.u * 27 * c.wrap;
  const lines: number[][] = [[]];
  let x = 0;
  W.forEach((q, i) => { if (x > 0 && x + q.w > max) { lines.push([]); x = 0; } lines[lines.length - 1]!.push(i); x += q.w + space; });
  const out = new Pic();
  const noted = (l: readonly number[]) => l.filter((i) => p.of(b, parts[i]!.id).length > 0);
  const N = parts.map((q) => { const xs = p.of(b, q.id); return stack(cells(c, xs, { max: c.u * 9 * c.wrap, align: 'c', ...(toned.has(q.id) ? { tone: toned.get(q.id)! } : {}) }), c.u * 0.4, 'c'); });
  const lift = c.u * 1.7; const g = c.u * 1.2;
  /* notes of the first of several lines stand above, all others beneath their line */
  const wide = Math.max(...lines.map((l) => l.reduce((n, i) => n + W[i]!.w + space, -space)));
  let y = 0;
  lines.forEach((l, k) => {
    const above = k === 0 && lines.length > 1;
    const lw = l.reduce((n, i) => n + W[i]!.w + space, -space);
    let at = (wide - lw) / 2;
    const mids = new Map<number, number>();
    for (const i of l) { mids.set(i, at + W[i]!.w / 2); at += W[i]!.w + space; }
    const list = noted(l);
    const xs = settle(list.map((i) => mids.get(i)!), list.map((i) => N[i]!.w), g);
    const nh = Math.max(0, ...list.map((i) => N[i]!.h));
    if (above && nh > 0) y += nh + lift;
    const h = Math.max(...l.map((i) => W[i]!.h));
    for (const i of l) out.add(W[i]!, mids.get(i)! - W[i]!.w / 2, y + h - W[i]!.h);
    list.forEach((i, j) => {
      const m = mids.get(i)!; const q = N[i]!; const nx = xs[j]!;
      const top = above ? y - lift - q.h : y + h + lift;
      out.add(q, nx - q.w / 2, top);
      /* the line leaves its word straight and bends once in its own lane */
      const turn = (above ? -1 : 1) * lift * (list.length > 1 ? 0.3 + 0.4 * (nx < m ? j / list.length : 1 - (j + 1) / list.length) : 0.5);
      const from = above ? y + h - W[i]!.h - c.u * 0.1 : y + h + c.u * 0.1; const to = above ? top + q.h + c.u * 0.3 : top - c.u * 0.3;
      for (const o of p.of(b, parts[i]!.id).slice(0, 1)) out.paths.push({ from: c.id(parts[i]!.id), to: c.id(o.id), sign: 'dot', pts: Math.abs(nx - m) < c.u * 0.3 ? [[m, from], [m, to]] : [[m, from], [m, from + turn], [nx, from + turn], [nx, to]] });
    });
    y += h + (above ? c.u * 0.35 : nh > 0 ? lift + nh + c.u * 1.2 : c.u * 0.35);
  });
  return out.settle();
}
/** Centres as near as may be to where they want to stand, without touching each other. */
function settle(want: readonly number[], w: readonly number[], gap: number): number[] {
  const at = [...want];
  for (let k = 0; k < 60; k += 1) {
    let moved = false;
    for (let i = 1; i < at.length; i += 1) {
      const need = (w[i]! + w[i - 1]!) / 2 + gap - (at[i]! - at[i - 1]!);
      if (need > 0.05) { at[i] = at[i]! + need / 2; at[i - 1] = at[i - 1]! - need / 2; moved = true; }
    }
    if (!moved) break;
  }
  return at;
}

/** Clause under clause, by how they depend; the small words that carry the logic stand in front. */
function phrases(c: Ctx, p: Placed): Pic {
  const [a, b] = [c.t.places[0]?.name ?? 'clause', c.t.places[1]?.name ?? 'note'];
  const xs = get(p, a);
  const step = c.u * 1.7 * Math.max(0.7, c.wrap);
  const joints = xs.map((x) => (x.joint === undefined || x.joint === '' ? null : words(c, `${c.id(x.id)}#joint`, c.id(x.id), x.joint, { role: 'note', tone: 'accent' })));
  const jw = Math.max(0, ...joints.map((j) => j?.w ?? 0));
  const front = jw > 0 ? jw + c.u * 0.6 : 0;
  const ps = xs.map((x) => cell(c, x, { max: c.u * 17 * c.wrap, face: 'serif', ...(c.level === 0 && (x.level ?? 0) === 0 ? { role: 'heading' as const } : {}) }));
  const notes = xs.map((x) => { const l = p.of(b, x.id); return stack(cells(c, l, { role: 'note', tone: 'muted', max: c.u * 9 * c.wrap }), c.u * 0.3); });
  const out = new Pic();
  const right = Math.max(...ps.map((q, i) => front + (xs[i]!.level ?? 0) * step + q.w), 0) + c.u * 1.8;
  let y = 0;
  ps.forEach((q, i) => {
    const x = front + (xs[i]!.level ?? 0) * step;
    const h = Math.max(q.h, notes[i]!.h, c.tracks?.[i] ?? 0);
    out.add(q, x, y);
    const j = joints[i];
    if (j != null) out.add(j, x - c.u * 0.6 - j.w, y + Math.max(0, (q.texts[0]!.ink.size * q.texts[0]!.ink.lead - j.h) / 2 + c.u * 0.06));
    if (notes[i]!.h > 0) out.add(notes[i]!, right, y + (Math.min(q.h, h) - Math.min(notes[i]!.h, h)) / 2);
    out.tracks.push(h);
    y += h + c.u * 0.7 * c.air;
  });
  return out.settle();
}

/** A–B–C–B′–A′: matching steps are indented alike and held by a bracket at the left. */
function mirror(c: Ctx, p: Placed): Pic {
  const xs = get(p, c.t.places[0]?.name ?? 'step');
  const n = xs.length;
  const pairs = Math.floor(n / 2);
  const step = c.u * 1.7 * Math.max(0.7, c.wrap);
  const deep = xs.map((_x, i) => Math.min(i, n - 1 - i));
  const centre = n % 2 === 1 ? pairs : -1;
  const ps = xs.map((x, i) => cell(c, x, { max: c.u * 17 * c.wrap, face: 'serif', ...(i === centre ? { tone: 'accent' as const, role: c.level === 0 ? 'heading' as const : 'element' as const } : {}) }));
  const out = new Pic();
  const mids: number[] = [];
  let y = 0;
  ps.forEach((q, i) => { out.add(q, deep[i]! * step, y); mids.push(y + q.h / 2); y += Math.max(q.h, c.tracks?.[i] ?? 0) + c.u * 0.75 * c.air; out.tracks.push(q.h); });
  for (let i = 0; i < pairs; i += 1) {
    const x = -c.u * 0.45 - 0; const left = -c.u * (0.9 + 0.75 * (pairs - i));
    out.paths.push({ from: c.id(xs[i]!.id), to: c.id(xs[n - 1 - i]!.id), sign: 'bracket', pts: [[deep[i]! * step + x, mids[i]!], [left, mids[i]!], [left, mids[n - 1 - i]!], [deep[i]! * step + x, mids[n - 1 - i]!]] });
  }
  return out.settle();
}

/* -- net ---------------------------------------------------------------------------------------------------------------------------- */

function argument(c: Ctx, p: Placed, v: string): Pic {
  const claim = get(p, 'claim'); const grounds = get(p, 'ground'); const granted = get(p, 'granted'); const against = get(p, 'objection');
  const C = stack(cells(c, claim, { role: c.level === 0 ? 'heading' : 'element', face: 'serif', align: 'c' }), 0, 'c');
  const G = cells(c, grounds, { align: 'c', max: c.u * 9.5 * c.wrap }).map((q, i) => { const s = p.of('source', grounds[i]!.id); return s.length === 0 ? q : stack([q, ...cells(c, s, { role: 'note', tone: 'muted', align: 'c' })], c.u * 0.25, 'c'); });
  const T = stack(cells(c, granted, { align: 'c', tone: 'muted' }), c.u * 0.5, 'c');
  const under = v === 'h' ? beside(G, c.u * 1.7 * c.air, 't') : flow(G, 2, c.u * 1.5 * c.air, c.u * 1.1);
  const down = grounds.length === 0 ? 0 : c.room(ids(c, claim), ids(c, grounds), 'v');
  const main = stack([C, ...(grounds.length > 0 ? [under] : []), ...(granted.length > 0 ? [T] : [])], (i) => (i === 0 && grounds.length > 0 ? down : c.room(ids(c, claim), ids(c, granted), 'v')), 'c');
  if (against.length === 0) return main;
  const O = cells(c, against, { align: 'c', max: c.u * 9.5 * c.wrap });
  const duel = O.map((q, i) => { const r = p.of('reply', against[i]!.id); if (r.length === 0) return q; const g = c.room([c.id(against[i]!.id)], ids(c, r), 'v'); return stack([q, ...cells(c, r, { align: 'c', max: c.u * 9.5 * c.wrap, face: 'serif' })], (k) => (k === 0 ? g : c.u * 0.5), 'c'); });
  const side = c.room(ids(c, claim), ids(c, against), 'h');
  if (v === 'h') {
    const D = stack(duel, c.u * 1.5 * c.air, 'c');
    const top = Math.max(0, C.h / 2 - (O[0]?.h ?? 0) / 2);
    return new Pic().add(main, 0, Math.max(0, (O[0]?.h ?? 0) / 2 - C.h / 2)).add(D, main.w + side, top).settle();
  }
  const D = flow(duel, 2, c.u * 1.5 * c.air, c.u * 1.3);
  const out = stack([D, main], c.room(ids(c, against), ids(c, claim), 'v'), 'c');
  return out.settle();
}

/** What hangs beside the spine: on which thing, and whether its connection leads to it (then it stands before it: above, at the left). */
export interface Hang { readonly id: string; readonly on: string; readonly before: boolean }
export interface Spine { readonly spine: readonly string[]; readonly sides: readonly Hang[] }
const hangs = (sides: readonly Hang[], on: string): string[] => sides.filter((x) => x.on === on).flatMap((x) => [x.id, ...hangs(sides, x.id)]);

/**
 * THE STRUCTURE OF A NET: the longest way along its connections is the spine; every other thing hangs on the thing it is connected with; what is
 * connected with nothing stands alone. From the connections alone, so it is the same on every screen.
 */
export function spines(s: Scheme): { readonly parts: readonly Spine[]; readonly alone: readonly string[] } {
  const ids = s.items.map((x) => x.id);
  const at = new Map(ids.map((id, i) => [id, i]));
  const heavy = s.items.findIndex((x) => x.weight === 'main');
  const edges = s.links.flatMap((l) => { const a = at.get(splitPlace(l.from).name); const b = at.get(splitPlace(l.to).name); return a === undefined || b === undefined || a === b ? [] : [RELATION.get(l.kind)?.reverse === true ? [b, a] as const : [a, b] as const]; });
  /* a circle is cut where it closes */
  const ahead: (readonly [number, number])[] = [];
  const reach = (from: number, to: number, seen = new Set<number>()): boolean => { if (from === to) return true; if (seen.has(from)) return false; seen.add(from); return ahead.some(([a, b]) => a === from && reach(b, to, seen)); };
  for (const [a, b] of edges) if (!reach(b, a)) ahead.push([a, b]);
  const left = new Set(ids.map((_id, i) => i).filter((i) => edges.some((e) => e.includes(i))));
  const parts: Spine[] = [];
  while (left.size > 0) {
    /* the longest way; of equal ones the one with what weighs most, then the one named first */
    const best = new Map<number, { n: number; next: number }>();
    const far = (i: number): { n: number; next: number } => {
      const had = best.get(i); if (had !== undefined) return had;
      let top = { n: 0, next: -1 };
      for (const [a, b] of ahead) if (a === i && left.has(b)) { const n = far(b).n; if (n > top.n || (n === top.n && top.next >= 0 && b < top.next)) top = { n, next: b }; }
      const mine = { n: top.n + 100 + (i === heavy ? 1 : 0), next: top.next };
      best.set(i, mine); return mine;
    };
    let start = -1;
    for (const i of left) if (start < 0 || far(i).n > far(start).n) start = i;
    const spine: number[] = [];
    for (let i = start; i >= 0; i = far(i).next) spine.push(i);
    const sides: Hang[] = [];
    const queue = [...spine];
    const seen = new Set(spine);
    const before = new Map<number, boolean>();
    for (let k = 0; k < queue.length; k += 1) {
      const i = queue[k]!;
      const near = [...left].filter((j) => !seen.has(j) && edges.some(([a, b]) => (a === i && b === j) || (a === j && b === i))).sort((a, b) => a - b);
      for (const j of near) {
        const mine = sides.filter((x) => x.on === ids[i]);
        const wish = edges.some(([a, b]) => a === j && b === i);
        /* the free side: the one its connection asks for, unless only the other one is empty */
        const side = before.get(i) ?? (mine.some((x) => x.before === wish) && !mine.some((x) => x.before !== wish) ? !wish : wish);
        before.set(j, side); seen.add(j); queue.push(j); sides.push({ id: ids[j]!, on: ids[i]!, before: side });
      }
    }
    for (const i of seen) left.delete(i);
    parts.push({ spine: spine.map((i) => ids[i]!), sides });
  }
  return { parts, alone: ids.filter((_id, i) => !edges.some((e) => e.includes(i))) };
}

/**
 * Freely connected things: the spine along the long side of the screen, what hangs on it directly beside its thing, across the spine.
 * "h", "v": which way the spine runs; "1": everything that hangs stands on one side.
 */
function net(c: Ctx, p: Placed, v: string): Pic {
  const xs = get(p, c.t.places[0]?.name ?? 'thing');
  const { parts, alone } = spines({ ...c.s, items: xs });
  const across = v.startsWith('h'); const one = v.endsWith('1');
  const all = new Map<string, Hang>(parts.flatMap((q) => q.sides.map((x) => [x.id, one ? { ...x, before: false } : x] as const)));
  const made = cells(c, xs, (x) => { const h = all.get(x.id); return { align: across || h === undefined ? 'c' : h.before ? 'r' : 'l' }; });
  const pic = new Map(xs.map((x, i) => [x.id, made[i]!]));
  /* along the spine, and across it */
  const along = (id: string): number => (across ? pic.get(id)!.w : pic.get(id)!.h);
  const deep = (id: string): number => (across ? pic.get(id)!.h : pic.get(id)!.w);
  const [way, cross] = across ? ['h', 'v'] as const : ['v', 'h'] as const;
  const gap = across ? airH(c) : c.u * 1.3 * c.air;
  const kids = (id: string, before?: boolean): string[] => [...all.values()].filter((x) => x.on === id && (before === undefined || x.before === before)).map((x) => x.id);
  const span = (id: string): number => { const k = kids(id); return Math.max(along(id), group2(k)); };
  const group2 = (list: readonly string[]): number => list.reduce((n, id) => n + span(id), 0) + Math.max(0, list.length - 1) * gap;
  const pics = parts.map(({ spine }) => {
    const out = new Pic();
    const at: number[] = [];
    spine.forEach((id, i) => {
      let x = i === 0 ? 0 : at[i - 1]! + (along(spine[i - 1]!) + along(id)) / 2 + c.room([c.id(spine[i - 1]!)], [c.id(id)], way) * (across ? 1 : 1.1);
      for (const side of [true, false]) { const w = group2(kids(id, side)); if (w > 0) for (let j = 0; j < i; j += 1) { const o = group2(kids(spine[j]!, side)); if (o > 0) x = Math.max(x, at[j]! + (o + w) / 2 + gap); } }
      at.push(x);
    });
    const put = (id: string, a: number, b: number) => { const q = pic.get(id)!; if (across) out.add(q, a - q.w / 2, b); else out.add(q, b, a - q.h / 2); };
    spine.forEach((id, i) => put(id, at[i]!, -deep(id) / 2));
    /* row after row outwards, each as near as its words on the line allow */
    for (const side of [true, false]) {
      const hang = (r: { id: string; on: string; at: number }, from: number): void => {
        const b = from + c.room([c.id(r.on)], [c.id(r.id)], cross);
        put(r.id, r.at, side ? -b - deep(r.id) : b);
        for (const k of spread(kids(r.id), r.at)) hang(k, b + deep(r.id));
      };
      const edge = (i: number): number => deep(spine[i]!) / 2;
      spine.forEach((id, i) => { const row = spread(kids(id, side), at[i]!); for (const r of row) { const w = span(r.id) / 2 + c.u * 0.5; hang(r, Math.max(...spine.map((o, j) => (j === i || Math.abs(at[j]! - r.at) < w + along(o) / 2 ? edge(j) : 0)))); } });
    }
    return out.settle();
  });
  function spread(list: readonly string[], mid: number): { id: string; on: string; at: number }[] {
    let x = mid - group2(list) / 2;
    return list.map((id) => { const w = span(id); const r = { id, on: all.get(id)!.on, at: x + w / 2 }; x += w + gap; return r; });
  }
  const rest = alone.map((id) => pic.get(id)!);
  return stack([...pics, ...(rest.length > 0 ? [flow(rest, across ? 4 : 2, airH(c), c.u * 1.4)] : [])], c.u * 2.2, 'c');
}

/* -- list --------------------------------------------------------------------------------------------------------------------------- */

function outline(c: Ctx, p: Placed): Pic {
  const [a, b] = [c.t.places[0]?.name ?? 'point', c.t.places[1]?.name ?? 'under'];
  const out = new Pic();
  let y = 0;
  const row1 = (x: SchemeItem, deep: number) => {
    const q = cell(c, x, { max: c.u * 20 * c.wrap });
    /* the dot belongs to its words: a line ends before it */
    if (!q.blocks.some((k) => k.id === c.id(x.id) && k.wide === true)) q.blocks = q.blocks.map((b) => (b.id === c.id(x.id) ? { ...b, x: -c.u * 0.98, w: b.w + c.u * 0.98 } : b));
    if (y > 0) y += c.u * (deep === 0 ? 0.75 : 0.35) * c.air;
    out.add(q, c.u * (1 + deep * 1.5), y);
    const first = q.texts.find((k) => k.main === true);
    const dotAt = first === undefined ? c.u * 0.66 : first.y + first.ink.size * first.ink.lead / 2;
    out.rule(`dot:${c.id(x.id)}`, 'dot', [[c.u * (0.25 + deep * 1.5), y + dotAt]]);
    out.tracks.push(q.h);
    y += q.h;
  };
  for (const x of get(p, a)) { row1(x, 0); for (const k of p.of(b, x.id)) row1(k, 1); }
  out.h = y;
  return out;
}
