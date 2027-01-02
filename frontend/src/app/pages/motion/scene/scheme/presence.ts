/**
 * HOW STRONG EVERYTHING ON A BOARD IS, and when it comes (pure, 2027-01-02) — from what `standing.ts` says of the things to what the drawing draws:
 * the words of the form, its lines and the connections follow the things they belong to. The layout is always that of the whole board: a thing
 * that is not there leaves its place empty, and nothing else moves.
 */

import type { Laid } from './layout';
import type { MoveStep } from './moves';
import type { Scheme } from './scheme';
import { isEmpty, type Stand, type Stands } from './standing';
import { splitPlace, templateOf, type TemplateBook } from './templates';

/** How strong a thing is that stands back: quiet, still readable. */
export const QUIET = 0.5;
/** One group after another: never faster than one can read, and not drawn out. */
export const READ_MS = 350; export const READ_MOST = 700;

const behind = (id: string): string => id.slice(id.indexOf(':') + 1);

/** 1 there, `QUIET` standing back, 0 an empty place — for every thing, word of the form, line and connection. Empty: everything is there. */
export function strengths(scheme: Scheme, laid: Laid, book: TemplateBook, stands: Stands | undefined): Map<string, number> {
  const out = new Map<string, number>();
  if (stands === undefined || stands.size === 0) return out;
  const of = (s: Stand | undefined): number => (isEmpty(s) ? 0 : s === 'back' ? QUIET : 1);
  const thing = (id: string): number => of(stands.get(id) ?? stands.get(splitPlace(id).name));
  const any = (ids: readonly string[]): number => (ids.length === 0 ? 1 : Math.max(...ids.map(thing)));
  const all = (groups: readonly (readonly string[])[]): number => Math.min(1, ...groups.map(any));
  /* what is drawn in the place of an item belongs to it */
  const around = (rest: string): number => { const i = rest.indexOf('/'); return i < 0 ? 1 : thing(rest.slice(0, i)); };
  for (const id of laid.boxes.keys()) out.set(id, thing(id));
  for (const q of laid.texts) if (q.of === '') {
    const inside = q.id.includes('/@');
    const form = inside ? scheme.items.find((x) => x.id === splitPlace(q.id).name)?.child?.form ?? scheme.form : scheme.form;
    const bone = q.bone !== undefined && templateOf(book, form).bones?.includes(q.bone) === true;
    out.set(q.id, Math.min(inside ? around(q.id) : 1, bone || q.needs === undefined ? 1 : all(q.needs)));
  }
  for (const r of laid.rules) {
    const rest = behind(r.id);
    out.set(r.id, r.of !== undefined ? thing(r.of) : laid.boxes.has(rest) ? thing(rest) : Math.min(around(rest), r.needs === undefined ? 1 : all(r.needs)));
  }
  for (const l of laid.links) out.set(l.id, Math.min(of(stands.get(l.id)), any(l.fromAny ?? [l.from]), any(l.toAny ?? [l.to])));
  return out;
}

/**
 * When each of what has just come begins to be seen (ms): with the movement of the form (`steps`, W12), everything else one group after another
 * as the board is read. What belongs to several comes with the last of them.
 */
export function turns(laid: Laid, comes: { readonly ids: readonly string[]; readonly ms: number }, steps: readonly MoveStep[], moves: number): Map<string, number> {
  const out = new Map<string, number>();
  const fresh = new Set(comes.ids);
  const early = (id: string, at: number): void => { const was = out.get(id); if (was === undefined || at * moves < was) out.set(id, at * moves); };
  for (const x of steps) {
    if (x.kind === 'light') { if (!out.has(x.id)) out.set(x.id, Math.max(0, x.at - 0.12) * moves); }
    else if (x.kind === 'draw') early(x.link, x.from);
    else if (x.kind === 'slide') early(x.rule, x.from);
    else if (x.kind !== 'trace') early(x.id, x.from);
  }
  const groups = [...new Set(laid.order.filter((id) => fresh.has(id)).map((id) => splitPlace(id).name))];
  const moved = new Set([...out.keys()].map((id) => splitPlace(id).name));
  const still = groups.filter((g) => !moved.has(g));
  /* what the form does not move comes after what it does */
  const begin = still.length === groups.length ? 0 : moves * 0.7;
  const gap = Math.max(READ_MS, Math.min(READ_MOST, (comes.ms * 0.7 - begin) / Math.max(1, still.length)));
  still.forEach((g, i) => out.set(g, begin + i * gap));
  for (const id of laid.order) if (fresh.has(id) && !out.has(id)) { const r = splitPlace(id).name; out.set(id, out.get(r) ?? Math.min(Infinity, ...[...out].filter(([k]) => splitPlace(k).name === r).map(([, at]) => at))); }
  const last = (ids: readonly string[]): number => Math.max(0, ...ids.map((id) => out.get(id) ?? 0));
  for (const l of laid.links) { const ends = last([l.from, l.to, ...(l.fromAny ?? []), ...(l.toAny ?? [])]); if (!out.has(l.id)) out.set(l.id, ends); }
  for (const r of laid.rules) if (!out.has(r.id)) { const rest = behind(r.id); out.set(r.id, last(r.of !== undefined ? [r.of] : laid.boxes.has(rest) ? [rest] : (r.needs ?? []).flat())); }
  for (const q of laid.texts) if (q.of === '' && !out.has(q.id)) out.set(q.id, last((q.needs ?? []).flat()));
  return out;
}
