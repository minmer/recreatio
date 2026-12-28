/**
 * HOW A FORM MOVES (pure; W12) — once, when one of its elements is spoken of for the first time, and only this element with its connection.
 * The data of the form says which movement it has (`templates.json`, `movement`); here it becomes a short score of steps for one finished
 * picture, `engine.ts` plays it. Nothing changes its final place: whatever is moved comes to rest where it stood. An unknown word: only marked.
 */

import type { Laid } from './layout';
import { placed } from './forms';
import type { P } from './route';
import type { Scheme } from './scheme';
import { splitPlace, templateOf, type TemplateBook } from './templates';

export const MOVEMENTS = ['grow', 'split', 'join', 'line-up', 'take-the-place', 'exchange', 'glide', 'lift', 'come-in', 'mark', 'none'] as const;
export type MovementName = (typeof MOVEMENTS)[number];
/** What an unknown word counts as. */
export const movementName = (word: string): MovementName => MOVEMENTS.find((m) => m === word) ?? 'mark';

/** `from`, `to`, `at`: parts of the whole time (0 … 1). `by`: how far away it begins, in the drawing. */
export type MoveStep =
  | { readonly kind: 'draw'; readonly link: string; readonly from: number; readonly to: number }
  | { readonly kind: 'light'; readonly id: string; readonly at: number }
  | { readonly kind: 'strike'; readonly id: string; readonly from: number; readonly to: number }
  | { readonly kind: 'come'; readonly id: string; readonly by: P; readonly from: number; readonly to: number }
  | { readonly kind: 'slide'; readonly rule: string; readonly by: P; readonly from: number; readonly to: number }
  | { readonly kind: 'rise'; readonly id: string; readonly by: P; readonly from: number; readonly to: number }
  /** The way from one step to the next, where no arrow says it. */
  | { readonly kind: 'trace'; readonly pts: readonly P[]; readonly from: number; readonly to: number }
  /** Some words of a line (by their number) come down from the line before. */
  | { readonly kind: 'words'; readonly id: string; readonly which: readonly number[]; readonly by: P; readonly from: number; readonly to: number };
/** `ms`: what it would like; whoever plays it keeps it within 400 to 1500 and within the passage. */
export interface Movement { readonly name: MovementName; readonly ms: number; readonly steps: readonly MoveStep[] }

export const MOVE_MIN = 400; export const MOVE_MAX = 1500;
export const movementMs = (m: Movement, room: number): number => Math.max(MOVE_MIN, Math.min(MOVE_MAX, m.ms, room));

const wordsOf = (text: string): string[] => text.replace(/[*_[\]{}]/g, '').split(/\s+/).filter((w) => w !== '');

/**
 * What happens at `id` ("item" or "item/element"); null: it is only marked. `links`: the connections the passage names, these are drawn;
 * without them the ones that lead to the thing.
 */
export function movementOf(whole: Scheme, laid: Laid, book: TemplateBook, id: string, links: readonly string[] = []): Movement | null {
  const { name: root, of: inner } = splitPlace(id);
  const s = inner === '' ? whole : whole.items.find((x) => x.id === root)?.child;
  const own = inner === '' ? root : inner;
  const me = s?.items.find((x) => x.id === own);
  if (s === undefined || me === undefined || me.place === 'aside' || me.flat === true || !laid.boxes.has(id)) return null;
  const full = (x: string): string => (inner === '' ? x : `${root}/${x}`);
  const t = templateOf(book, s.form);
  const name = movementName(t.movement);
  if (name === 'mark' || name === 'none') return null;
  const p = placed(s, t);
  const place = p.place.get(own) ?? '';
  const box = (x: string) => laid.boxes.get(full(x));
  const mid = (x: string): P | null => { const r = box(x); return r === undefined ? null : [r.x + r.w / 2, r.y + r.h / 2]; };
  /* a head that stands at the beginning: the line is read the other way */
  const ends = (l: Laid['links'][number]): readonly [string, string] => (l.head === 'start' ? [l.to, l.from] : [l.from, l.to]);
  const touching = laid.links.filter((l) => (l.from === id || l.to === id) && l.kind !== 'mirrors');
  const named = touching.filter((l) => links.includes(l.id));
  const arriving = named.length > 0 ? named : touching.filter((l) => ends(l)[1] === id);
  const draw = (list: typeof touching, from: number, to: number): MoveStep[] => list.map((l) => ({ kind: 'draw', link: l.id, from, to }));
  const light = (x: string, at: number): MoveStep => ({ kind: 'light', id: full(x), at });
  const made = (ms: number, steps: readonly MoveStep[]): Movement | null => (steps.some((q) => q.kind !== 'light' || q.at > 0) || steps.length > 1 ? { name, ms, steps } : null);
  const grow = (): Movement | null => (arriving.length === 0 ? null : made(1100, [...draw(arriving, 0, 0.72), light(own, 0.66)]));

  switch (name) {
    case 'grow': case 'split': {
      const by = grow(); if (by !== null) return by;
      /* no line between them: the stair itself leads there, or the whole lights up before its part */
      const line = laid.rules.find((r) => r.id === `stair:${full('')}`)?.pts;
      const at = (p.by.get(place) ?? []).findIndex((x) => x.id === own);
      if (line !== undefined && at > 0 && line[at * 2 + 1] !== undefined) return made(900, [{ kind: 'trace', pts: line.slice(at * 2 - 1, at * 2 + 2), from: 0, to: 0.7 }, light(own, 0.6)]);
      const whole0 = name === 'split' && t.places[0] !== undefined && t.places[0].name !== place ? p.by.get(t.places[0].name)?.[0] : undefined;
      return whole0 === undefined ? null : made(900, [light(whole0.id, 0), light(own, 0.45)]);
    }
    case 'join': {
      /* what the parts become: the one several lead to, or the place in the middle */
      const into = touching.filter((l) => ends(l)[1] === id);
      const middle = place === 'common' || place === 'middle' || (into.length > 1 && place !== '');
      if (!middle) { const on = touching.filter((l) => ends(l)[0] === id); return on.length === 0 ? null : made(900, [light(own, 0), ...draw(on, 0.15, 1)]); }
      const parts = into.length > 0 ? into.map((l) => ends(l)[0]) : s.items.filter((x) => { const q = p.place.get(x.id); return q !== place && (q === 'left' || q === 'right'); }).map((x) => full(x.id));
      const each = 0.5 / Math.max(1, parts.length);
      return made(1500, [...parts.map((x, i): MoveStep => ({ kind: 'light', id: x, at: i * each })), ...draw(into, 0.45, 0.85), light(own, 0.8)]);
    }
    case 'line-up': {
      const partners = beside(s, t.template, t.axes === true, own, p);
      if (partners.length === 0) return null;
      const all = new Set([own, ...partners].map(full));
      return made(1000, [...[...all].map((x): MoveStep => ({ kind: 'light', id: x, at: 0 })), ...draw(laid.links.filter((l) => all.has(l.from) && all.has(l.to) && (l.from === id || l.to === id)), 0, 0.7)]);
    }
    case 'take-the-place': {
      const usual = s.items.filter((x) => laid.texts.some((q) => q.id === full(x.id) && q.strike === true));
      if (usual.some((x) => x.id === own)) return made(700, [light(own, 0), { kind: 'strike', id, from: 0.2, to: 1 }]);
      return place !== 'true' || usual.length === 0 ? null : made(1300, [...usual.map((x): MoveStep => ({ kind: 'strike', id: full(x.id), from: 0, to: 0.42 })), ...draw(arriving, 0.35, 0.7), light(own, 0.66)]);
    }
    case 'exchange': {
      const at = s.items.findIndex((x) => x.id === own); const before = s.items[at - 1];
      const [a, b] = [before === undefined ? undefined : box(before.id), box(own)];
      if (before === undefined || a === undefined || b === undefined) return null;
      /* out of the space beneath the line before: it never lies on other words */
      const room = Math.max(laid.unit * 0.25, b.y - a.y - a.h);
      const had = wordsOf(before.text);
      const which = wordsOf(me.text).flatMap((w, i) => { const k = had.indexOf(w); if (k < 0) return [i]; had.splice(k, 1); return []; });
      return which.length === 0 ? null : made(1000, [{ kind: 'words', id, which, by: [0, -room], from: 0, to: 0.75 }, light(own, 0.7)]);
    }
    case 'glide': {
      const dot = laid.rules.find((r) => r.id === `dot:${id}`)?.pts[0];
      const axis = laid.rules.find((r) => r.kind === 'axis' && r.id.startsWith(`axis:${inner === '' ? '' : `${root}/`}`));
      if (dot === undefined || axis === undefined) return null;
      /* along the axis: from its beginning, in a field across from the edge */
      const [q0, q1] = [axis.pts[0]!, axis.pts[axis.pts.length - 1]!];
      const by: P = Math.abs(q1[0] - q0[0]) >= Math.abs(q1[1] - q0[1]) ? [q0[0] - dot[0], 0] : [0, q0[1] - dot[1]];
      return Math.hypot(by[0], by[1]) < laid.unit ? null : made(1200, [{ kind: 'slide', rule: `dot:${id}`, by, from: 0, to: 0.75 }, light(own, 0.7)]);
    }
    case 'lift': {
      const at = s.items.findIndex((x) => x.id === own); const above = s.items[at - 1];
      return above === undefined ? null : made(1200, [{ kind: 'rise', id: full(above.id), by: [0, -laid.unit * 0.55], from: 0, to: 1 }, light(own, 0.3)]);
    }
    case 'come-in': {
      if (place !== 'objection' && place !== 'reply') return grow();
      const [a, b] = [mid(place === 'reply' ? p.owner.get(own) ?? own : s.items.find((x) => p.place.get(x.id) === 'claim')?.id ?? own), mid(own)];
      if (a === null || b === null) return grow();
      /* from the side on which it stands, a little */
      const at = box(own)!; const side = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]);
      const [dx, dy] = [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])];
      /* never out of the picture */
      const space = side ? (dx > 0 ? laid.w - at.x - at.w : at.x) : dy > 0 ? laid.h - at.y - at.h : at.y;
      const far = Math.max(laid.unit * 0.3, Math.min(laid.unit * 1.6, space));
      const by: P = side ? [dx * far, 0] : [0, dy * far];
      const on = named.length > 0 ? named : touching.filter((l) => l.from === id || ends(l)[0] === id);
      return made(1200, [{ kind: 'come', id, by, from: 0, to: 0.5 }, ...draw(on, 0.4, 0.85), light(own, 0.6)]);
    }
  }
}

/** One element after another, in the order in which the board is read: what "Show the movement" plays. `ms`: how long it stays. */
export interface Shown { readonly id: string; readonly ms: number }
export function showOf(s: Scheme, laid: Laid, book: TemplateBook): Shown[] {
  const ids = laid.order.filter((id) => { const { name, of } = splitPlace(id); const x = s.items.find((q) => q.id === name); return of === '' ? x?.flat !== true || laid.texts.some((q) => q.id === id) : x?.flat === true; });
  const all = ids.map((id, i) => { const m = movementOf(s, laid, book, id); return { id, i, m, covers: new Set((m?.steps ?? []).flatMap((q) => ((q.kind === 'light' || q.kind === 'strike') && q.id !== id ? [q.id] : []))) }; });
  /* what lights up with another is not shown once more by itself */
  const spare = (a: (typeof all)[number]): boolean => all.some((o) => o !== a && o.covers.has(a.id) && (o.covers.size > a.covers.size || (o.covers.size === a.covers.size && o.i < a.i)));
  return all.filter((a) => !spare(a)).map(({ id, m }) => ({ id, ms: m === null ? 700 : movementMs(m, MOVE_MAX) + 350 }));
}

/** Who stands across from an element: the same question, the same step, the pair, the mirrored one. */
function beside(s: Scheme, form: string, axes: boolean, own: string, p: ReturnType<typeof placed>): string[] {
  const me = s.items.find((x) => x.id === own)!;
  const place = p.place.get(own);
  if (axes) { const row = splitPlace(me.place).name; return s.items.filter((x) => x.id !== own && splitPlace(x.place).name === row).map((x) => x.id); }
  if (form === 'mirror') { const at = s.items.indexOf(me); const o = s.items[s.items.length - 1 - at]; return o === undefined || o.id === own ? [] : [o.id]; }
  const owner = p.owner.get(own);
  const owned = s.items.filter((x) => p.owner.get(x.id) === own).map((x) => x.id);
  if (form !== 'lanes') { if (owner !== undefined) return [owner, ...s.items.filter((x) => x.id !== own && p.owner.get(x.id) === owner).map((x) => x.id)]; if (owned.length > 0) return owned; }
  /* two rows beside each other: the same number in each */
  const nth = (x: string): number => s.items.filter((y) => p.place.get(y.id) === p.place.get(x) && p.owner.get(y.id) === p.owner.get(x)).findIndex((y) => y.id === x);
  const single = (x: string): boolean => s.items.filter((y) => p.place.get(y.id) === p.place.get(x)).length === 1 && s.items.some((y) => p.place.get(y.id) !== p.place.get(x) && nth(y.id) > 0);
  const n = nth(own);
  return form === 'lanes'
    ? s.items.filter((x) => x.id !== own && p.place.get(x.id) === place && (owner === undefined || nth(x.id) === n)).map((x) => x.id)
    : s.items.filter((x) => x.id !== own && p.place.get(x.id) !== place && p.owner.get(x.id) === undefined && nth(x.id) === n && !single(x.id) && !single(own)).map((x) => x.id);
}
