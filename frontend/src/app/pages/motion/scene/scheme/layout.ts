/**
 * WHERE EVERYTHING STANDS (pure) — a scheme becomes boxes, words and lines of one size, worked out from its structure alone. Several ways
 * to stand are tried (each layout offers some, each child too, wider and narrower words); the one is kept that is largest on the screen,
 * with the shortest and calmest lines. The same scheme on the same screen always gives the same picture.
 *
 * Coordinates are in px of an element of `unit` px; the stage fits the whole into its view (`Laid.scale`).
 */

import type { Rect } from '../wordLayout';
import { layOut, placed, readingOrder, variantsOf, type Placed } from './forms';
import { estimate, plainWords, setText, SIZE, type Ink, type Measure } from './ink';
import { beside, cell, flatBlock, Pic, stack, words, type Ctx, type PicRule, type PicText } from './pic';
import { hits, lengthOf, routeAll, type Need, type P, type Wall } from './route';
import { ownThing, type Scheme, type SchemeItem } from './scheme';
import { ASIDE, builtInBook, RELATION, templateOf, type BoardTemplate, type Sign, type TemplateBook } from './templates';

export type LaidText = PicText;
export type LaidRule = PicRule;
export interface LaidLink {
  /** "l:<id>" (or "l:<item>/<id>" inside a child); what a form draws by itself: "r:<from>><to>". */
  readonly id: string;
  readonly from: string; readonly to: string; readonly kind: string; readonly sign: Sign;
  /** An end that is a whole group of things: who they are. */
  readonly fromAny?: readonly string[]; readonly toAny?: readonly string[];
  readonly pts: readonly P[];
  /** Where a head stands. */
  readonly head: 'end' | 'start' | 'both' | 'none';
  readonly label?: { readonly ink: Ink; readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  /** The sign between two things (≙ = ≠ +), in a gap of the line. */
  readonly glyph?: { readonly t: string; readonly x: number; readonly y: number; readonly size: number };
  /** Its size of an element (smaller inside a child). */
  readonly unit: number;
  /** A line drawn round (ring). */
  readonly curved?: boolean;
}
export interface Laid {
  readonly w: number; readonly h: number; readonly unit: number;
  /** How large it is when it fits the given width (and height). */
  readonly scale: number;
  readonly texts: readonly LaidText[]; readonly rules: readonly LaidRule[]; readonly links: readonly LaidLink[];
  /** By item id and "item/inner". */
  readonly boxes: ReadonlyMap<string, Rect>;
  /** In which order it is read: the things of the form, then its blocks, then what stands beside it; the elements of a child after it. */
  readonly order: readonly string[];
  /** Where the small sign stands that a thing opens. */
  readonly opens: ReadonlyMap<string, P>;
  readonly variant: string;
  /** What could not be done well (for the checks): labels or lines without room. */
  readonly tight: number;
}

const INNER = 0.8;
const GLYPH: Partial<Record<Sign, string>> = { match: '≙', equal: '=', unequal: '≠', plus: '+' };
const HEADS: ReadonlySet<Sign> = new Set<Sign>(['arrow', 'double', 'dashed', 'verb', 'bar', 'broken']);

interface Conn { readonly id: string; readonly from: string; readonly to: string; readonly kind: string; readonly label?: string; readonly u: number; /** Whose ends these are, when a whole group is meant. */ readonly a: readonly string[]; readonly b: readonly string[] }

/** The connections of a scheme: the written ones and those its form says without words. */
function connections(s: Scheme, t: BoardTemplate, p: Placed, id: (item: string) => string, u: number): Conn[] {
  const quiet = (kind: string): boolean => s.signs === false && GLYPH[RELATION.get(kind)?.sign ?? 'line'] !== undefined;
  const out: Conn[] = s.links.map((l) => ({ id: `l:${id(l.id)}`, from: id(l.from), to: id(l.to), kind: RELATION.has(l.kind) ? l.kind : 'belongs', ...(l.label === undefined || l.label === '' ? {} : { label: l.label }), u, a: [id(l.from)], b: [id(l.to)] }));
  const written = new Set(out.flatMap((l) => [`${l.from}|${l.to}`, `${l.to}|${l.from}`]));
  const link = (from: readonly SchemeItem[], to: readonly SchemeItem[], kind: string, fromName = '', toName = '') => {
    if (from.length === 0 || to.length === 0 || quiet(kind)) return;
    const f = from.length === 1 ? id(from[0]!.id) : `@${id(fromName)}`; const g = to.length === 1 ? id(to[0]!.id) : `@${id(toName)}`;
    const a = from.map((x) => id(x.id)); const b = to.map((x) => id(x.id));
    if (a.some((x) => b.some((y) => written.has(`${x}|${y}`)))) return;
    out.push({ id: `r:${f}>${g}`, from: f, to: g, kind, u, a, b });
  };
  const get = (name: string) => p.by.get(name) ?? [];
  const rel = Object.entries(t.relation).map(([k, kind]) => { const [x, y] = k.split('>') as [string, string]; return { x, y, kind }; });
  const ofPlace = new Map(t.places.map((q) => [q.name, q.of]));
  if (t.layout === 'line' && t.places.length > 1) {
    const there = t.places.filter((q) => get(q.name).length > 0).map((q) => q.name);
    for (let i = 1; i < there.length; i += 1) link(get(there[i - 1]!), get(there[i]!), t.relation[`${there[i - 1]}>${there[i]}`] ?? rel.find((r) => r.y === there[i])?.kind ?? 'then', there[i - 1], there[i]);
    return out;
  }
  for (const { x, y, kind } of rel) {
    if (kind === 'does' || kind === 'mirrors') continue;
    const [X, Y] = [get(x), get(y)];
    if (x === y) {
      const owned = ofPlace.get(x) !== undefined;
      for (let i = 1; i < X.length; i += 1) { if (owned) { const before = [...X.slice(0, i)].reverse().find((q) => p.owner.get(q.id) === p.owner.get(X[i]!.id)); if (before !== undefined) link([before], [X[i]!], kind); } else link([X[i - 1]!], [X[i]!], kind); }
      if (t.layout === 'ring' && X.length > 1) link([X[X.length - 1]!], [X[0]!], kind);
    } else if (ofPlace.get(y) === x) {
      const first = t.relation[`${y}>${y}`] !== undefined;
      for (const o of X) { const own = p.of(y, o.id); (first ? own.slice(0, 1) : own).forEach((q) => link([o], [q], kind)); }
    } else if (ofPlace.get(x) === y) { for (const q of X) { const o = Y.find((z) => z.id === p.owner.get(q.id)); if (o !== undefined) link([q], [o], kind); } }
    else if (ofPlace.get(x) !== undefined && ofPlace.get(x) === ofPlace.get(y)) {
      for (const o of get(ofPlace.get(x)!)) { const a = p.of(x, o.id); const b = p.of(y, o.id); if (a.length > 0) b.forEach((q) => link(a.slice(-1), [q], kind)); else b.forEach((q) => link([o], [q], kind)); }
    } else if (t.layout === 'facing') link(X, Y, kind, x, y);
    else for (const a of X) for (const b of Y) link([a], [b], kind);
  }
  if (t.options.way === 'argument') for (const o of get('objection')) link([o], get('claim').slice(0, 1), 'objects');
  return out;
}

const within = (list: readonly string[], end: string): boolean => list.some((x) => end === x || end.startsWith(`${x}/`));

interface Made { readonly axis?: 'h' | 'v'; readonly pic: Pic; readonly conns: readonly Conn[]; readonly variant: string }
/** `blocks`: flat children beside the form or beneath it. */
interface Plan { readonly v: string; readonly inner: ReadonlyMap<string, string>; readonly wrap: number; readonly air: number; readonly blocks: 'beside' | 'under' }

export interface LayoutOptions { /** The board one came from: its name stands small above, as the way back. */ readonly back?: { readonly key: string; readonly text: string }; readonly width: number; readonly height?: number; readonly unit?: number; readonly measure?: Measure; readonly book?: TemplateBook }

export function layoutScheme(s: Scheme, o: LayoutOptions): Laid {
  const unit = o.unit ?? (o.width < 600 ? 14 : 16);
  const book = o.book ?? builtInBook;
  const raw = o.measure ?? estimate;
  const seen = new Map<string, number>();
  const measure: Measure = (text, size, weight, face) => { const k = `${face}${weight}|${size}|${text}`; const had = seen.get(k); if (had !== undefined) return had; const w = raw(text, size, weight, face); seen.set(k, w); return w; };
  const t = templateOf(book, s.form);
  /* the form itself, without what stands beneath it */
  const core: Scheme = s.items.every(ownThing) ? s : { ...s, items: s.items.filter(ownThing) };
  const flats = s.items.filter((x) => x.flat === true && x.child !== undefined);
  const kids = [...new Map(s.items.filter((x) => x.child !== undefined && x.child.items.length > 0).map((x) => [x.child!.form, x.child!]))];
  /* the ways its children may stand, one way per form (siblings of one form look alike) */
  let inner: ReadonlyMap<string, string>[] = [new Map()];
  for (const [form, child] of kids) { const vs = variantsOf(templateOf(book, form), child).filter((v) => v !== 'w' && v !== 'i').slice(0, 3); inner = inner.flatMap((m) => vs.map((v) => new Map([...m, [form, v]]))).slice(0, 12); }
  /* the spine of a net runs along the long side of the screen, always */
  const long = o.width >= (o.height ?? (o.width < 600 ? o.width + 1 : 0)) ? 'h' : 'v';
  const ways = core.items.length === 0 ? ['v'] : variantsOf(t, core).filter((v) => t.layout !== 'net' || t.options.way === 'argument' || v.startsWith(long));
  const sets: Plan['blocks'][] = o.width < 600 || flats.length === 0 || (flats.length === 1 && core.items.length === 0) ? ['under'] : long === 'h' ? ['beside', 'under'] : ['under', 'beside'];
  const plans: Plan[] = ways.flatMap((v) => inner.flatMap((i) => sets.flatMap((blocks) => [1, 0.78, 0.6].map((wrap): Plan => ({ v, inner: i, wrap, air: 1, blocks })))));
  const tried = plans.map((plan, i) => { const made = build(s, core, t, book, unit, measure, plan, o); return { plan, made, score: scoreOf(made.pic, plan, o, unit) - i * 1e-6 }; }).sort((a, b) => b.score - a.score);
  let best: { laid: Laid; score: number } | null = null;
  const attempt = (plan: Plan, made: Made): Laid => {
    const laid = finish(s, made, plan, o, unit, measure, book);
    const score = scoreOf(made.pic, plan, o, unit) - priceOf(laid, unit);
    if (best === null || score > best.score + 1e-6) best = { laid, score };
    return laid;
  };
  let left = 5; let wide = 2;
  for (const { plan, made, score } of tried) {
    if (left === 0 || (best !== null && score <= (best as { score: number }).score)) break;
    left -= 1;
    const laid = attempt(plan, made);
    if (laid.tight > 0 && wide > 0) { wide -= 1; const wider = { ...plan, air: 1.5 }; attempt(wider, build(s, core, t, book, unit, measure, wider, o)); }
  }
  return best!.laid;
}

const MARGIN = 1;
function fit(w: number, h: number, o: LayoutOptions, unit: number): number {
  const m = unit * MARGIN * 2;
  return Math.min(o.width / (w + m), o.height === undefined ? Infinity : o.height / (h + m));
}
function scoreOf(p: Pic, plan: Plan, o: LayoutOptions, unit: number): number {
  const s = fit(p.w, p.h, o, unit);
  const v = plan.v === 'i' ? 0.14 : ['v', 'w', 'q', 'above', 'rows', '1', 'tight'].includes(plan.v) ? 0.05 : 0;
  const base = o.height === undefined ? Math.min(1, s) - Math.max(0, p.h / Math.max(1, o.width)) * 0.05 : Math.min(o.width >= 1600 ? 2.2 : 1.5, s);
  /* own words under 11 px on a phone are no longer read */
  const small = Math.min(s, 1.5) * unit < 11 ? 0.25 : 0;
  return base - v - (1 - plan.wrap) * 0.12 - small - (plan.blocks === 'under' ? 0 : o.width >= (o.height ?? 0) ? -0.05 : 0.05) - [...plan.inner.values()].filter((x) => x !== 'v').length * 0.012;
}
function priceOf(l: Laid, unit: number): number {
  let n = l.tight * 0.12;
  for (const k of l.links) { n += Math.max(0, k.pts.length - 2) * 0.006 * (k.curved === true ? 0 : 1); if (k.id.startsWith('l:')) n += lengthOf(k.pts) / unit * 0.0022; }
  return n;
}

function build(whole: Scheme, s: Scheme, t: BoardTemplate, book: TemplateBook, unit: number, measure: Measure, plan: Plan, o: LayoutOptions): Made {
  const screen = o.width;
  const p = placed(s, t);
  const conns: Conn[] = connections(s, t, p, (x) => x, unit);
  const roomOf = (list: readonly Conn[], u: number, m: Measure): Ctx['room'] => (a, b, way) => {
    let need = u * (way === 'h' ? 2 : 1.25) * plan.air;
    for (const l of list) {
      const ends = [l.a.concat(l.from), l.b.concat(l.to)];
      if (!((ends[0]!.some((e) => within(a, e)) && ends[1]!.some((e) => within(b, e))) || (ends[0]!.some((e) => within(b, e)) && ends[1]!.some((e) => within(a, e))))) continue;
      const sign = RELATION.get(l.kind)!.sign;
      const base = HEADS.has(sign) || sign === 'both' ? (way === 'h' ? 3 : 2) : GLYPH[sign] !== undefined ? (way === 'h' ? 2.6 : 2) : way === 'h' ? 2.6 : 1.6;
      need = Math.max(need, u * base * plan.air);
      if (l.label !== undefined) { const ink = labelInk(l.label, u, m); need = Math.max(need, way === 'h' ? ink.w + u * 2.8 : ink.h + u * 2.2); }
    }
    return need;
  };
  const made = new Map<string, Pic | null>();
  const share = new Map<string, readonly number[]>();
  const child = (x: SchemeItem): Pic | null => {
    const had = made.get(x.id);
    if (had !== undefined) return had;
    const k = x.child;
    if (k === undefined) return null;
    const u = x.flat === true ? unit : unit * INNER;
    const kt = templateOf(book, k.form);
    const kp = placed(k, kt);
    const id = (i: string) => `${x.id}/${i}`;
    const list = connections(k, kt, kp, id, u);
    if (!conns.some((l) => l.id === list[0]?.id)) conns.push(...list);
    const tracks = x.flat === true ? undefined : share.get(k.form);
    const pic = layOut({ s: k, t: kt, u, level: 1, measure, wrap: plan.wrap, air: 1, id, child: () => null, room: roomOf(list, u, measure), ...(tracks === undefined ? {} : { tracks }) }, plan.inner.get(k.form) ?? variantsOf(kt, k)[0]!);
    made.set(x.id, pic);
    return pic;
  };
  /* children of one form side by side line up their steps */
  if (!['v', '1', 'i', 'rows'].includes(plan.v)) {
    const forms = new Map<string, SchemeItem[]>();
    for (const x of s.items) if (x.child !== undefined && x.child.items.length > 0) forms.set(x.child.form, [...(forms.get(x.child.form) ?? []), x]);
    for (const [form, xs] of forms) {
      if (xs.length < 2) continue;
      const all = xs.map((x) => child(x)!.tracks);
      const least = Array.from({ length: Math.max(...all.map((a) => a.length)) }, (_, i) => Math.max(...all.map((a) => a[i] ?? 0)));
      if (least.length > 0 && all.some((a) => a.some((v, i) => v < least[i]! - 0.01))) { share.set(form, least); xs.forEach((x) => made.delete(x.id)); }
    }
  }
  /* a thing that says the same as the title IS the subject */
  const subject = s.name === '' ? undefined : s.items.find((x) => plainWords(x.text).toLowerCase() === plainWords(s.name).toLowerCase() && t.places.find((q) => q.name === p.place.get(x.id))?.max === 1)?.id;
  const c: Ctx = { ...(subject === undefined ? {} : { subject }), lifted: liftedIn(s, t, p), s, t, u: unit, level: 0, measure, wrap: plan.wrap, air: plan.air, id: (x) => x, child, room: roomOf(conns, unit, measure) };
  const own = s.items.length === 0 ? null : layOut(c, plan.v);
  const blocks = whole.items.filter((x) => x.flat === true && x.child !== undefined).map((x) => { const pic = child(x)!; return flatBlock(c, x, pic); });
  const list = [...(own === null ? [] : [own]), ...blocks];
  const main = list.length === 1 ? list[0]! : plan.blocks === 'beside' ? beside(list, unit * 3.4 * plan.air, 't') : stack(list, unit * 2 * plan.air, 'c');
  /* the quiet words beneath: they point to something, nothing leads to them */
  const asides = whole.items.filter((x) => x.place === ASIDE && x.flat !== true).map((x) => cell({ ...c, child: () => null }, { ...bare(x), ...(x.opens === undefined ? {} : { opens: x.opens }) }, { tone: 'muted', align: 'l' }));
  const body = asides.length === 0 ? main : stack([main, beside(asides, unit * 2.4)], unit * 1.7, 'c');
  /* the subject above, unless a thing on the board says the same words */
  const same = subject === undefined ? undefined : body.texts.find((q) => q.id === subject);
  if (same !== undefined) body.texts = body.texts.map((q) => (q === same ? { ...q, key: s.key ?? `${s.id}#` } : q));
  const head: Pic[] = [];
  const ct = { u: unit, measure, wrap: 1 };
  /* the way back: small, above everything */
  if (o.back !== undefined && o.back.text !== '') head.push(words(ct, '#back', '', `‹ ${o.back.text}`, { role: 'note', tone: 'muted', align: 'c', max: unit * 24 }, o.back.key));
  const wide = Math.max(body.w, Math.min(unit * 26, Math.max(unit * 15, screen * 0.92)));
  if (s.name !== '' && same === undefined) head.push(words(ct, '#title', '', s.name, { role: 'subject', align: 'c', max: Math.min(unit * 30, wide) }, s.key ?? `${s.id}#`));
  if (s.short !== undefined && s.short !== '' && s.short !== s.name) head.push(words(ct, '#short', '', s.short, { role: 'note', tone: 'muted', align: 'c', max: Math.min(unit * 30, wide) }, `${s.key ?? `${s.id}#`}~short`));
  const axis = t.layout === 'branch' || t.layout === 'around' ? { axis: plan.v === 'v' ? 'v' as const : 'h' as const } : {};
  if (head.length === 0) return { pic: body, conns, variant: plan.v, ...axis };
  const pic = stack([stack(head, unit * 0.45, 'c'), body], unit * 1.9, 'c').settle();
  return { pic, conns, variant: plan.v, ...axis };
}

const labelInk = (text: string, u: number, measure: Measure): Ink => setText(text, { size: u * SIZE.note, lead: 1.2, weight: 400, face: 'sans', max: u * 7.5, measure });

/** The lines: those the layout drew itself, then the others around the words; labels on them, in a gap. */
function finish(s: Scheme, made: Made, plan: Plan, o: LayoutOptions, unit: number, measure: Measure, book: TemplateBook): Laid {
  const { pic, conns } = made;
  const m = unit * MARGIN;
  const boxes = new Map<string, Rect>();
  const wide = new Set<string>();
  for (const b of pic.blocks) { boxes.set(b.id, { x: b.x, y: b.y, w: b.w, h: b.h }); if (b.wide === true) wide.add(b.id); }
  const walls: Wall[] = pic.texts.map((q) => ({ x: q.x, y: q.y + q.ink.size * 0.08, w: q.w, h: q.h - q.ink.size * 0.16 }));
  /* a child is a whole: only its own lines run through it */
  for (const b of pic.blocks) if (b.wide === true && !b.id.startsWith('@')) walls.push({ x: b.x, y: b.y, w: b.w, h: b.h, of: b.id });
  /* the small sign that a thing opens has its place behind the name */
  const opens = new Map<string, P>();
  for (const x of s.items) {
    const q = x.opens === undefined || x.flat === true ? undefined : pic.texts.find((k) => k.id === x.id);
    if (q === undefined) continue;
    const last = q.ink.lines[q.ink.lines.length - 1]; const w = last?.w ?? 0;
    const at: P = [(q.align === 'l' ? q.x + w : q.align === 'c' ? q.x + (q.w + w) / 2 : q.x + q.w) + unit * 0.45, q.y + q.h - q.ink.size * q.ink.lead / 2 + unit * 0.06];
    opens.set(x.id, at);
    walls.push({ x: at[0] - unit * 0.2, y: at[1] - unit * 0.3, w: unit * 0.4, h: unit * 0.6 });
  }
  for (const r of pic.rules) if (r.kind === 'dot') walls.push({ x: r.pts[0]![0] - 3, y: r.pts[0]![1] - 3, w: 6, h: 6 });
  const l0 = (n: Need, end: 'a' | 'b'): boolean => (end === 'a' ? n.wideA : n.wideB) === true;
  const links: LaidLink[] = [];
  const own = new Map(pic.paths.map((q) => [`${q.from}|${q.to}`, q]));
  const curved = templateIsRing(pic);
  const needs: Need[] = [];
  const byId = new Map(conns.map((l) => [l.id, l]));
  const pairs = new Map<string, number>();
  let tight = 0;
  for (const l of conns) {
    const path = own.get(`${l.from}|${l.to}`) ?? own.get(`${l.to}|${l.from}`);
    if (path !== undefined && !(l.id.startsWith('l:') && l.label !== undefined && path.sign === 'dot')) {
      own.delete(`${path.from}|${path.to}`);
      const back = path.from !== l.from;
      links.push(shape(l, back ? [...path.pts].reverse() : path.pts, path.sign, curved));
      continue;
    }
    const a = boxes.get(l.from); const b = boxes.get(l.to);
    if (a === undefined || b === undefined) continue;
    if (l.id.startsWith('r:') && (l.kind === 'detail' || l.kind === 'note') && pic.paths.length > 0) continue;
    const pair = [l.from, l.to].sort().join('|');
    const k = pairs.get(pair) ?? 0;
    pairs.set(pair, k + 1);
    needs.push({ id: l.id, a, b, from: l.from, to: l.to, ...(wide.has(l.from) ? { wideA: true } : {}), ...(wide.has(l.to) ? { wideB: true } : {}), shift: k, ...(l.id.startsWith('r:') && made.axis !== undefined && !l.id.includes('/') ? { axis: made.axis } : {}) });
  }
  for (const q of own.values()) links.push(shape({ id: `r:${q.from}>${q.to}`, from: q.from, to: q.to, kind: q.sign === 'bracket' ? 'mirrors' : 'belongs', u: q.from.includes('/') ? unit * INNER : unit, a: [], b: [] }, q.pts, q.sign, curved));
  /* several between the same two run beside each other */
  const spread = needs.map((n) => { const k = pairs.get([n.from, n.to].sort().join('|'))!; return k < 2 ? { ...n, shift: 0 } : { ...n, shift: ((n.shift ?? 0) - (k - 1) / 2) * unit * (needs.some((q) => byId.get(q.id)?.label !== undefined && [q.from, q.to].sort().join('|') === [n.from, n.to].sort().join('|')) ? 1.25 : 0.7) }; });
  const ways = routeAll(spread, { walls, unit }, [...links.map((l) => ({ pts: l.pts })), ...pic.rules.filter((r) => r.kind === 'thin').map((r) => ({ pts: r.pts }))]);
  for (const n of needs) { const w = ways.get(n.id); if (w === undefined) { tight += 1; continue; } tight += w.cross; links.push(shape(byId.get(n.id)!, trim(w.pts, unit * (l0(n, 'a') ? 0.2 : 0.42), unit * (l0(n, 'b') ? 0.25 : 0.42)))); }
  /* a dot of a list is no place for a line either */
  /* the words on the lines */
  const taken: Rect[] = [...walls.filter((w) => w.of === undefined)];
  const out = links.map((l): LaidLink => {
    const conn = byId.get(l.id);
    const glyph = GLYPH[l.sign];
    if (conn?.label === undefined && glyph === undefined) return l;
    if (conn?.label === undefined) { const at = middle(l.pts); return { ...l, glyph: { t: glyph!, x: at[0], y: at[1], size: l.unit * 1.15 } }; }
    const ink = labelInk(conn.label, l.unit, measure);
    const spot = labelSpot(l, ink, taken, links, l.unit);
    if (spot.bad) tight += 1;
    taken.push(spot.r);
    return { ...l, label: { ink, ...spot.r } };
  });
  /* everything with one margin around it */
  let [x0, y0, x1, y1] = [0, 0, pic.w, pic.h];
  for (const l of out) { for (const p of l.pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); } if (l.label !== undefined) { x0 = Math.min(x0, l.label.x); x1 = Math.max(x1, l.label.x + l.label.w); y0 = Math.min(y0, l.label.y); y1 = Math.max(y1, l.label.y + l.label.h); } }
  const [dx, dy] = [m - x0, m - y0];
  const move = (r: Rect): Rect => ({ x: r.x + dx, y: r.y + dy, w: r.w, h: r.h });
  const go = (pts: readonly P[]): P[] => pts.map(([x, y]): P => [x + dx, y + dy]);
  const [w, h] = [x1 - x0 + m * 2, y1 - y0 + m * 2];
  return {
    w, h, unit, scale: Math.min(o.width / w, o.height === undefined ? Infinity : o.height / h), variant: `${plan.v}${[...plan.inner].map(([f, v]) => ` ${f}:${v}`).join('')} ${plan.wrap}`, tight,
    order: orderOf(s, book), opens: new Map([...opens].map(([id, [x, y]]) => [id, [x + dx, y + dy] as P])),
    texts: pic.texts.map((q) => ({ ...q, ...move(q) })), rules: pic.rules.map((r) => ({ ...r, pts: go(r.pts) })),
    links: out.map((l) => ({ ...l, pts: go(l.pts), ...(l.label === undefined ? {} : { label: { ink: l.label.ink, ...move(l.label) } }), ...(l.glyph === undefined ? {} : { glyph: { ...l.glyph, x: l.glyph.x + dx, y: l.glyph.y + dy } }) })),
    boxes: new Map([...boxes].filter(([id]) => !id.startsWith('@')).map(([id, r]) => [id, move(r)]))
  };
}

/** What is read after what, with the elements of the children. */
function orderOf(s: Scheme, book: TemplateBook): string[] {
  const own = readingOrder({ ...s, items: s.items.filter(ownThing) }, templateOf(book, s.form));
  const all = [...own, ...s.items.filter((x) => x.flat === true).map((x) => x.id), ...s.items.filter((x) => x.flat !== true && x.place === ASIDE).map((x) => x.id)];
  return all.flatMap((id) => { const k = s.items.find((x) => x.id === id); return [id, ...(k?.child === undefined || k.place === ASIDE && k.flat !== true ? [] : readingOrder(k.child, templateOf(book, k.child.form)).map((i) => `${id}/${i}`))]; });
}
/** An aside is its name, whatever lies behind it. */
const bare = ({ child: _child, role: _role, weight: _weight, opens: _opens, ...x }: SchemeItem): SchemeItem => x;
/** Same rank, same look: where one thing of a place has a child, all of this place stand in the size of its name. */
function liftedIn(s: Scheme, t: BoardTemplate, p: Placed): ReadonlySet<string> {
  if (t.axes === true) return new Set();
  const high = new Set(s.items.filter((x) => x.child !== undefined || x.opens !== undefined).map((x) => p.place.get(x.id)));
  return new Set(s.items.filter((x) => high.has(p.place.get(x.id))).map((x) => x.id));
}

const templateIsRing = (p: Pic): boolean => p.paths.some((q) => q.pts.length > 8);

function shape(l: Conn, pts: readonly P[], sign?: Sign, curved = false): LaidLink {
  const r = RELATION.get(l.kind)!;
  const sg = sign ?? r.sign;
  const head = sg === 'both' ? 'both' : HEADS.has(sg) ? (r.reverse === true ? 'start' : 'end') : 'none';
  return { id: l.id, from: l.from, to: l.to, kind: l.kind, sign: sg, pts, head, unit: l.u, ...(l.from.startsWith('@') ? { fromAny: l.a } : {}), ...(l.to.startsWith('@') ? { toAny: l.b } : {}), ...(curved && pts.length > 8 ? { curved } : {}) };
}

/** A line ends a little before what it leads to. */
function trim(pts: readonly P[], start: number, end: number): P[] {
  const cut = (list: P[], by: number): P[] => {
    const [a, b] = [list[0]!, list[1]!];
    const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const k = Math.min(by, n * 0.4) / n;
    return [[a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], ...list.slice(1)];
  };
  return cut(cut([...pts], start).reverse(), end).reverse();
}

export function middle(pts: readonly P[]): P {
  const half = lengthOf(pts) / 2;
  let n = 0;
  for (let i = 1; i < pts.length; i += 1) {
    const [a, b] = [pts[i - 1]!, pts[i]!];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (n + d >= half) { const k = (half - n) / (d || 1); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }
    n += d;
  }
  return pts[0] ?? [0, 0];
}

/** Where the words of a line stand: on its longest free piece, in a gap; else beside it. */
function labelSpot(l: LaidLink, ink: Ink, taken: readonly Rect[], links: readonly LaidLink[], u: number): { r: Rect; bad: boolean } {
  const clash = (r: Rect, g: number): boolean => taken.some((q) => r.x < q.x + q.w + g && r.x + r.w + g > q.x && r.y < q.y + q.h + g * 0.5 && r.y + r.h + g * 0.5 > q.y);
  const crossed = (r: Rect): boolean => links.some((k) => k !== l && k.pts.some((p, i) => i > 0 && hits(k.pts[i - 1]!, p, r, u * 0.12)));
  const segs = l.pts.slice(1).map((q, i) => ({ p: l.pts[i]!, q, n: Math.hypot(q[0] - l.pts[i]![0], q[1] - l.pts[i]![1]) })).sort((a, b) => b.n - a.n);
  const at = (x: number, y: number): Rect => ({ x: x - ink.w / 2, y: y - ink.h / 2, w: ink.w, h: ink.h });
  for (const { p, q, n } of segs) {
    const flat = Math.abs(p[1] - q[1]) < 0.5;
    if (n < (flat ? ink.w : ink.h) + u * 1.2) continue;
    for (const f of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74]) {
      const r = at(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f);
      const [lo, hi] = flat ? [Math.min(p[0], q[0]), Math.max(p[0], q[0])] : [Math.min(p[1], q[1]), Math.max(p[1], q[1])];
      if (flat ? r.x < lo + u * 0.5 || r.x + r.w > hi - u * 0.5 : r.y < lo + u * 0.45 || r.y + r.h > hi - u * 0.45) continue;
      if (!clash(r, u * 0.3) && !crossed(r)) return { r, bad: false };
    }
  }
  for (const { p, q } of segs) {
    const flat = Math.abs(p[1] - q[1]) < 0.5;
    for (const f of [0.5, 0.3, 0.7]) for (const side of [-1, 1]) {
      const x = p[0] + (q[0] - p[0]) * f; const y = p[1] + (q[1] - p[1]) * f;
      const r = flat ? at(x, y + side * (ink.h / 2 + u * 0.3)) : at(x + side * (ink.w / 2 + u * 0.4), y);
      if (!clash(r, u * 0.15) && !crossed(r)) return { r, bad: false };
    }
  }
  const [x, y] = middle(l.pts);
  return { r: at(x, y), bad: true };
}
