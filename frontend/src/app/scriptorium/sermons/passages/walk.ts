/**
 * THE WALK OF A SERMON OVER ITS BOARDS (2026-12-27) — computed from the passages in the order of their time; nobody writes a camera step.
 * A list of FRAMES: from this second on this board is shown and this is marked. The frame at any second is the whole picture, so a jump on the
 * timeline shows at once what a listener would see there.
 *
 * <code>
 *   order of one step   the place we are going to is marked on the parent → we go in → the title is read → the element is marked
 *   on time             the way is laid into the pause before the words; too short a pause leaves out steps in between, never hurries
 *   calm                one movement at a time; a passage under three seconds never moves the board, only the mark
 *   connections         a passage that draws one shows the board on which both ends stand
 * </code>
 */

import type { Board, BoardItem } from '../../../cogita/boards/boardModel';
import { FIRST_ELEMENTS } from '../../../cogita/boards/boardScheme';
import type { SaidIndex, SaidPassage } from './passages';

/** Seconds: a board changes into another (W11), a mark is seen, a title is read. */
export const MOVE = 1.2;
export const REST = 0.7;
export const TITLE = 0.6;
/** Under this a passage moves nothing. */
export const SHORT = 3;
/** At most this part of the passage before is taken for the way. */
const LENT = 0.3;

export interface Step { readonly board: string; /** The item of the board before through which one came. */ readonly via?: string }
export interface Frame {
  /** Seconds. */
  readonly at: number;
  readonly trail: readonly Step[];
  /** What is marked: "item", "item/element". */
  readonly mark: readonly string[];
  /** We are on the way: the mark says where to. */
  readonly going?: boolean;
  /** The passage that is spoken. */
  readonly passage?: string;
  /** The connections it draws on this board. */
  readonly links: readonly string[];
}
export const boardOf = (f: Frame): string => f.trail[f.trail.length - 1]!.board;

type Look = (id: string) => Board | undefined;

/** The ids under which something of a deeper board stands on this one: itself, within a child, or the child that holds it. */
export function whereOn(shown: string, target: { readonly board: string; readonly item: string }, look: Look): string[] {
  const here = look(shown);
  if (here === undefined) return [];
  if (shown === target.board) { const [first = ''] = target.item.split('/'); return here.items.some((x) => x.id === first) ? [target.item] : []; }
  const [first = '', inner] = target.item.split('/');
  const of = look(target.board)?.items.find((x) => x.id === first);
  const deep = inner === undefined || of?.board === undefined ? undefined : look(of.board)?.items.find((x) => x.id === (of.inside?.items.find((n) => n.id === inner)?.of ?? inner));
  const thing = deep ?? of;
  if (thing?.card !== undefined) { const same = here.items.filter((x) => x.card === thing.card); if (same.length > 0) return same.map((x) => x.id); }
  const out: string[] = [];
  for (const x of here.items) {
    if (x.board === undefined) continue;
    const child = look(x.board);
    const hit = child?.items.find((c) => (x.board === target.board && c.id === first) || (thing?.card !== undefined && c.card === thing.card));
    if (hit !== undefined) { const seen = innerOf(x, child!, hit.id); out.push(seen === undefined ? x.id : `${x.id}/${seen}`); } else if (x.board === target.board || holds(x.board, target.board, look)) out.push(x.id);
  }
  return out;
}
/** Under which id an item of the child is seen in the parent; `undefined`: it is not shown there. */
function innerOf(x: BoardItem, child: Board, item: string): string | undefined {
  if (x.inside !== undefined) return x.inside.items.find((i) => i.of === item)?.id;
  return child.items.filter((c) => c.card !== undefined || c.board !== undefined).slice(0, FIRST_ELEMENTS).find((c) => c.id === item)?.id;
}
export function holds(board: string, wanted: string, look: Look, seen: Set<string> = new Set()): boolean {
  if (seen.has(board)) return false;
  seen.add(board);
  return (look(board)?.items ?? []).some((x) => x.board !== undefined && (x.board === wanted || holds(x.board, wanted, look, seen)));
}

/** The shortest way down from a board, as the steps after it; `null`: it does not lie beneath. */
export function wayDown(from: string, to: string, look: Look): Step[] | null {
  if (from === to) return [];
  const before = new Map<string, { readonly parent: string; readonly via: string }>();
  const queue = [from];
  for (let i = 0; i < queue.length; i += 1) {
    for (const x of look(queue[i]!)?.items ?? []) {
      if (x.board === undefined || x.board === from || before.has(x.board) || look(x.board) === undefined) continue;
      before.set(x.board, { parent: queue[i]!, via: x.id });
      if (x.board === to) {
        const out: Step[] = [];
        for (let at = to; at !== from;) { const b = before.get(at)!; out.unshift({ board: at, via: b.via }); at = b.parent; }
        return out;
      }
      queue.push(x.board);
    }
  }
  return null;
}

/** The trail that ends at `to`, nearest to where one is; the boards of the sermon are its roots. */
export function trailTo(now: readonly Step[], to: string, roots: readonly string[], look: Look): Step[] {
  let best: { trail: Step[]; cost: number } | null = null;
  const offer = (trail: Step[], cost: number): void => { if (best === null || cost < best.cost) best = { trail, cost }; };
  for (let i = now.length - 1; i >= 0; i -= 1) { const down = wayDown(now[i]!.board, to, look); if (down !== null) offer([...now.slice(0, i + 1), ...down], now.length - 1 - i + down.length); }
  roots.forEach((root, i) => { const down = wayDown(root, to, look); if (down !== null) offer([{ board: root }, ...down], now.length + down.length + i * 0.01); });
  return (best as { trail: Step[] } | null)?.trail ?? [{ board: to }];
}

const same = (a: readonly Step[], b: readonly Step[]): boolean => a.length === b.length && a.every((x, i) => x.board === b[i]!.board);
/** The boards passed on the way from one trail to another: up to the last common one, then down. */
function between(a: readonly Step[], b: readonly Step[]): Step[][] {
  let common = 0;
  while (common < a.length && common < b.length && a[common]!.board === b[common]!.board) common += 1;
  const out: Step[][] = [];
  if (common > 0 && common < a.length && common < b.length) out.push(b.slice(0, common));
  for (let n = common + 1; n < b.length; n += 1) if (n > common || common === 0) out.push(b.slice(0, n));
  return out.filter((t, i) => t.length > 0 && !(i === 0 && same(t, a)));
}

/** The words of a passage in the walk without sound: how long they are read. */
export const readingSeconds = (words: string): number => Math.min(10, Math.max(3.4, 1.6 + words.split(/\s+/).filter((w) => w !== '').length * 0.32));
/** The same passages one after another at reading speed, with room for the way between them. */
export function atReadingSpeed(passages: readonly SaidPassage[], words: (p: SaidPassage) => string): SaidPassage[] {
  let at = 2.6;
  return passages.map((p) => { const from = at; const to = from + readingSeconds(words(p)); at = to + 2.6; return { ...p, from, to }; });
}

export function walkOf(passages: readonly SaidPassage[], roots: readonly string[], look: Look): Frame[] {
  const first = roots.find((r) => look(r) !== undefined) ?? passages.flatMap((p) => p.on.map((o) => o.board)).find((b) => look(b) !== undefined);
  if (first === undefined) return [];
  const frames: Frame[] = [{ at: 0, trail: [{ board: first }], mark: [], links: [] }];
  let trail: readonly Step[] = [{ board: first }];
  let free = 0;
  let had = 0;
  let lasted = 0;
  for (const p of passages) {
    const targets = p.on.filter((o) => look(o.board) !== undefined);
    const drawn = p.links.filter((l) => look(l.board)?.links.some((x) => x.id === l.link) === true);
    if (targets.length === 0 && drawn.length === 0) { frames.push({ at: Math.max(p.from, had), trail, mark: [], passage: p.id, links: [] }); had = Math.max(p.from, had); free = Math.max(free, p.to); continue; }
    const here = trail[trail.length - 1]!.board;
    /* where it is shown: with a connection the board that has both ends; else where the thing itself stands — or here, when it is here too */
    const wanted = drawn[0]?.board ?? (targets.some((o) => o.board === here) ? here : targets[0]!.board);
    const stays = p.to - p.from < SHORT && targets.some((o) => whereOn(here, o, look).length > 0);
    const next = stays || wanted === here ? trail : trailTo(trail, wanted, roots, look);
    const board = next[next.length - 1]!.board;
    const mark = [...new Set(targets.flatMap((o) => whereOn(board, o, look)))];
    const links = drawn.filter((l) => l.board === board).map((l) => l.link);
    if (!same(next, trail)) {
      const via = between(trail, next);
      /* speech without a pause: the way takes a little from the end of what is said before, so that it arrives in time */
      const pause = Math.max(0, p.from - Math.min(free, p.from));
      const lent = Math.min(Math.max(0, MOVE + REST - pause), LENT * lasted);
      const opens = Math.max(had + 0.4, Math.min(free, p.from) - lent);
      const room = p.from - opens;
      /* every stop: the way there, a rest on the mark; the last: the title */
      const stops = [...via, next as Step[]];
      const full = stops.length * MOVE + via.length * REST + TITLE + REST;
      const route = room >= full ? stops : room >= 2 * MOVE + 2 * REST && via.length > 0 && next.length > 1 ? [next.slice(0, -1), next as Step[]].filter((t, i) => i === 1 || !same(t, trail)) : [next as Step[]];
      const need = route.length * MOVE + (route.length - 1) * REST + (room >= full ? TITLE + REST : 0);
      let at = Math.max(opens, p.from - need);
      let from: readonly Step[] = trail;
      for (const [i, stop] of route.entries()) {
        /* first the place we are going to, on the board we still see */
        const goes = stop.length > from.length && stop[from.length - 1]?.board === from[from.length - 1]!.board ? stop[from.length]?.via : undefined;
        if (goes !== undefined && (i > 0 || room >= MOVE + REST - 0.01)) { if (i === 0) at = Math.max(opens, at - REST); frames.push({ at, trail: from, mark: [goes], going: true, links: [] }); at += REST; }
        frames.push({ at, trail: stop, mark: [], going: true, links: [] });
        at += MOVE;
        from = stop;
      }
      trail = next;
      had = frames[frames.length - 1]!.at;
    }
    /* the words begin: the mark (after the board has arrived) */
    const begins = Math.max(p.from, frames[frames.length - 1]!.going === true ? had + MOVE * 0.8 : had);
    frames.push({ at: begins, trail, mark, passage: p.id, links });
    had = begins;
    free = Math.max(free, p.to);
    lasted = p.to - p.from;
  }
  return frames;
}

/** The frame at a second (the last one that has begun). */
export function frameAt(frames: readonly Frame[], at: number): number {
  let lo = 0; let hi = frames.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (frames[mid]!.at <= at + 0.001) lo = mid; else hi = mid - 1; }
  return lo;
}

/** How far each element of a board is, at a second: said before, said later, never here. */
export interface HowFar { readonly before: ReadonlySet<string>; readonly later: ReadonlySet<string>; readonly never: ReadonlySet<string> }
export function howFar(board: Board, index: SaidIndex, look: Look, at: number): HowFar {
  const before = new Set<string>(); const later = new Set<string>(); const never = new Set<string>();
  const put = (id: string, list: readonly SaidPassage[]): void => { (list.length === 0 ? never : list[0]!.from <= at ? before : later).add(id); };
  for (const x of board.items) {
    put(x.id, index.item(board.id, x.id));
    const child = x.board === undefined ? undefined : look(x.board);
    if (child === undefined) continue;
    const seen = x.inside !== undefined ? x.inside.items.map((i) => ({ id: i.id, of: i.of })) : child.items.filter((c) => c.card !== undefined || c.board !== undefined).slice(0, FIRST_ELEMENTS).map((c) => ({ id: c.id, of: c.id }));
    for (const i of seen) put(`${x.id}/${i.id}`, index.item(child.id, i.of));
  }
  return { before, later, never };
}
