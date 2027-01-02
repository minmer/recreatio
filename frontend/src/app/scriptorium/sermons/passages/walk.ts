/**
 * THE WALK OF A SERMON OVER ITS BOARDS (2026-12-27, calm since 2026-12-28) — computed from the passages in the order of their time; nobody
 * writes a camera step. ONE PLAN says which board belongs to which passage (`planWalk`); three clocks play it: the recording (`walkOf`), the
 * reading without sound (`readWalk`) and the hand (`wayOf` from stop to stop). So all three show the same boards in the same order.
 *
 * <code>
 *   home       there is one main board; from one board to another the way leads out to the nearest common one and in again
 *   one way    out (1.5 s) · a short rest · the thing we go into is marked (0.65 s) · in (1.5 s); it is never cut
 *   on time    it begins up to three quarters of its length before the words and may arrive a little after they begin
 *   speed      these lengths are real seconds: a recording that plays faster gives them more of its own (`rate`, 2027-01-02)
 *   calm       better no change than a hurried one: where the sermon does not stay, the thing is marked where it can already be seen
 * </code>
 */

import type { Board } from '../../../cogita/boards/boardModel';
import { shownOf } from '../../../cogita/boards/boardScheme';
import type { SaidIndex, SaidPassage } from './passages';

/** Seconds: one level (W11), the thing we go into is marked, a rest between two levels, and after the last. */
export const LEG = 1.5;
export const MARKED = 0.65;
export const REST = 0.325;
export const SETTLE = 0.12;
/** So long the sermon must stay on a board beyond the way to it. */
export const STAY = 4;
/** This part of its way may lie before the words; so long what was said before is seen at least. */
const EARLY = 0.75;
const HEARD = 2;

export interface Step { readonly board: string; /** The item of the board before through which one came. */ readonly via?: string }
export interface Frame {
  /** Seconds. */
  readonly at: number;
  readonly trail: readonly Step[];
  /** What is marked: "item", "item/element". */
  readonly mark: readonly string[];
  /** We are on the way: the mark says where to. */
  readonly going?: boolean;
  /** The stop it belongs to (a way: the one it leads to); -1: before the first. */
  readonly stop: number;
  /** The passage that is spoken. */
  readonly passage?: string;
  /** The connections it draws on this board. */
  readonly links: readonly string[];
  /** What of both is spoken of here for the first time. */
  readonly first?: readonly string[];
}
export const boardOf = (f: Pick<Frame, 'trail'>): string => f.trail[f.trail.length - 1]!.board;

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
    if (hit !== undefined) { const seen = shownOf(here, x, child!).find((s) => s.of === hit.id)?.id; out.push(seen === undefined ? x.id : `${x.id}/${seen}`); } else if (x.board === target.board || holds(x.board, target.board, look)) out.push(x.id);
  }
  return out;
}
/** Whether a board lies beneath another, at any depth. */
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

/**
 * The trail that ends at `to`: down from the nearest board of the present one, else from the main board (`roots[0]`). What lies under no board
 * of this sermon is entered from the main board all the same: there is one home.
 */
export function trailTo(now: readonly Step[], to: string, roots: readonly string[], look: Look): Step[] {
  const home = roots[0];
  let best: { trail: Step[]; cost: number } | null = null;
  const offer = (trail: Step[], cost: number): void => { if (best === null || cost < best.cost) best = { trail, cost }; };
  for (let i = now.length - 1; i >= 0; i -= 1) { const down = wayDown(now[i]!.board, to, look); if (down !== null) offer([...now.slice(0, i + 1), ...down], now.length - 1 - i + down.length); }
  if (home !== undefined) roots.forEach((root, i) => { const down = wayDown(root, to, look); if (down !== null) offer([{ board: home }, ...(i === 0 ? [] : [{ board: root }]), ...down], now.length + down.length + i); });
  return (best as { trail: Step[] } | null)?.trail ?? (home === undefined || home === to ? [{ board: to }] : [{ board: home }, { board: to }]);
}

export const sameTrail = (a: readonly Step[], b: readonly Step[]): boolean => a.length === b.length && a.every((x, i) => x.board === b[i]!.board);

/* -- one way ------------------------------------------------------------------------------------------------------------------------- */

/** One moment of a way: `after` so many seconds this stands there. */
export interface Move { readonly after: number; readonly trail: readonly Step[]; readonly mark: readonly string[] }
export interface Way { readonly moves: readonly Move[]; readonly seconds: number }

/** From one board to another: out to the last common one, then in. The same trail: no way at all. */
export function wayOf(from: readonly Step[], to: readonly Step[]): Way {
  if (sameTrail(from, to) || to.length === 0) return { moves: [], seconds: 0 };
  let common = 0;
  while (common < from.length && common < to.length && from[common]!.board === to[common]!.board) common += 1;
  const moves: Move[] = [];
  let at = 0;
  let now = from;
  const leg = (trail: readonly Step[], via?: string): void => {
    if (moves.length > 0) at += REST;
    if (via !== undefined) { moves.push({ after: at, trail: now, mark: [via] }); at += MARKED; }
    moves.push({ after: at, trail, mark: [] });
    at += LEG;
    now = trail;
  };
  for (let n = from.length - 1; n >= Math.max(1, common); n -= 1) leg(from.slice(0, n));
  /* two homes: only where somebody came from elsewhere */
  if (common === 0) { leg(to.slice(0, 1)); common = 1; }
  for (let n = common + 1; n <= to.length; n += 1) leg(to.slice(0, n), to[n - 1]!.via);
  return { moves, seconds: at + SETTLE };
}
/** One level in or out (or none): that is one movement of the picture. */
export function oneLeg(a: readonly Step[], b: readonly Step[]): boolean {
  if (Math.abs(a.length - b.length) > 1 || (a.length === b.length && !sameTrail(a, b))) return false;
  const n = Math.min(a.length, b.length);
  return sameTrail(a.slice(0, n), b.slice(0, n));
}

/* -- the plan ------------------------------------------------------------------------------------------------------------------------ */

/** Where a passage is shown: on which board, by which way, what is marked there. */
export interface Stop {
  readonly passage: SaidPassage; readonly trail: readonly Step[]; readonly mark: readonly string[]; readonly links: readonly string[];
  /** What of it (marks, links) is spoken of on this board for the first time: there its form moves once (W12). */
  readonly first: readonly string[];
}
export interface Plan { readonly home: readonly Step[]; readonly stops: readonly Stop[] }

/** The children that are blocks of their parent: no board to go to, the parent shows them. */
export function flatHomes(roots: readonly string[], look: Look): ReadonlyMap<string, string> {
  const out = new Map<string, string>();
  const seen = new Set<string>(); const queue = [...roots];
  for (let i = 0; i < queue.length; i += 1) {
    const id = queue[i]!;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const x of look(id)?.items ?? []) if (x.board !== undefined) { if (x.inside?.flat === true && !out.has(x.board) && x.board !== id) out.set(x.board, id); queue.push(x.board); }
  }
  return out;
}

/** One passage whose board stands fast: where the picture was when the speed changed. */
export interface Pin { readonly passage: string; readonly trail: readonly Step[] }

/** `rate`: seconds of the recording in one real second. */
export function planWalk(passages: readonly SaidPassage[], roots: readonly string[], look: Look, rate = 1, pin: Pin | null = null): Plan {
  const there = roots.filter((r) => look(r) !== undefined);
  const first = there[0] ?? passages.flatMap((p) => p.on.map((o) => o.board)).find((b) => look(b) !== undefined);
  if (first === undefined) return { home: [], stops: [] };
  const homes = there.length > 0 ? there : [first];
  const flat = flatHomes([...homes, ...passages.flatMap((p) => p.on.map((o) => o.board))], look);
  const on = (board: string): string => flat.get(board) ?? board;
  const facts = passages.map((p) => {
    const targets = p.on.filter((o) => look(o.board) !== undefined);
    const drawn = p.links.filter((l) => look(l.board)?.links.some((x) => x.id === l.link) === true);
    /* a connection needs the board on which both its ends stand */
    const boards = [...new Set((drawn.length > 0 ? drawn : targets).map((o) => on(o.board)))];
    return { p, targets, drawn, boards };
  });
  const home: Step[] = [{ board: first }];
  let trail: readonly Step[] = home;
  const known = new Set<string>();
  const stops = facts.map((f, i): Stop => {
    const here = boardOf({ trail });
    const wanted = f.boards.length === 0 || f.boards.includes(here) ? here : f.boards[0]!;
    if (pin !== null && pin.passage === f.p.id) trail = pin.trail; else if (wanted !== here) {
      const next = trailTo(trail, wanted, homes, look);
      /* how long the sermon stays there, and whether it comes back at once */
      let last = i; let after: string | null = null;
      for (let k = i + 1; k < facts.length; k += 1) { const b = facts[k]!.boards; if (b.length === 0) continue; if (!b.includes(wanted)) { after = b.includes(here) ? here : b[0]!; break; } last = k; }
      const stays = Math.max(f.p.to, facts[last]!.p.to) - f.p.from;
      const need = (wayOf(trail, next).seconds + STAY + (after === here ? wayOf(next, trail).seconds : 0)) * rate;
      if (stays >= need) trail = next;
    }
    const board = boardOf({ trail });
    const inner = (l: { board: string; link: string }): string[] => (l.board === board ? [l.link] : look(board)!.items.filter((x) => x.board === l.board && x.inside?.links.some((k) => k.id === l.link) === true).map((x) => `${x.id}/${l.link}`));
    const mark = [...new Set(f.targets.flatMap((o) => whereOn(board, o, look)))]; const links = f.drawn.flatMap(inner);
    const first = [...mark, ...links.map((l) => `l:${l}`)].filter((x) => !known.has(`${board} ${x}`));
    for (const x of first) known.add(`${board} ${x}`);
    return { passage: f.p, trail, mark, links, first };
  });
  return { home, stops };
}

/* -- three clocks -------------------------------------------------------------------------------------------------------------------- */

const spoken = (s: Stop, stop: number, at: number): Frame => ({ at, stop, trail: s.trail, mark: s.mark, passage: s.passage.id, links: s.links, first: s.first });
const under = (w: Way, stop: number, at: number, rate = 1): Frame[] => w.moves.map((m) => ({ at: at + m.after * rate, stop, trail: m.trail, mark: m.mark, going: true, links: [] }));

/** With the recording; `rate`: how fast it plays. `on`: only what comes after this stop, whose words are marked at `marked`, and not before `free`. */
export function walkOf(plan: Plan, rate = 1, on: { readonly stop: number; readonly marked: number; readonly free: number } | null = null): Frame[] {
  if (plan.home.length === 0) return [];
  const frames: Frame[] = on === null ? [{ at: 0, stop: -1, trail: plan.home, mark: [], links: [] }] : [];
  let trail = plan.stops[on?.stop ?? -1]?.trail ?? plan.home;
  let free = on?.free ?? 0; let marked: number | null = on === null || on.stop < 0 ? null : on.marked;
  plan.stops.forEach((s, i) => {
    if (on !== null && i <= on.stop) return;
    const way = wayOf(trail, s.trail);
    if (way.moves.length > 0) {
      const begins = Math.max(free, marked === null ? 0 : marked + HEARD * rate, s.passage.from - way.seconds * rate * EARLY);
      frames.push(...under(way, i, begins, rate));
      free = begins + way.seconds * rate;
      trail = s.trail;
    }
    marked = Math.max(s.passage.from, free);
    free = marked;
    frames.push(spoken(s, i, marked));
  });
  return frames;
}
/**
 * The speed changed at second `at` of the recording: what has begun goes on as it was (a way in its real length), the rest comes from the new
 * plan, in which the present stop is pinned. `factor`: the new speed over the old one.
 */
export function atSpeed(was: readonly Frame[], plan: Plan, rate: number, at: number, factor: number): Frame[] {
  const now = was[frameAt(was, at)];
  if (now === undefined) return walkOf(plan, rate);
  const kept = was.filter((f) => f.stop <= now.stop).map((f) => (f.at <= at ? f : { ...f, at: at + (f.at - at) * factor }));
  const end = kept[kept.length - 1]!.at;
  return [...kept, ...walkOf(plan, rate, { stop: now.stop, marked: end, free: Math.max(end, at + 0.05) })];
}

/** The words of a passage in the walk without sound: how long they are read. */
export const readingSeconds = (words: string): number => Math.min(10, Math.max(3.4, 1.6 + words.split(/\s+/).filter((w) => w !== '').length * 0.32));
/** Without sound: the same stops one after another at reading speed, each way in its whole length; `rate` shortens only the reading. */
export function readWalk(plan: Plan, words: (p: SaidPassage) => string, rate = 1): { readonly passages: readonly SaidPassage[]; readonly frames: readonly Frame[] } {
  if (plan.home.length === 0) return { passages: [], frames: [] };
  const frames: Frame[] = [{ at: 0, stop: -1, trail: plan.home, mark: [], links: [] }];
  let trail = plan.home;
  let at = 1.2;
  const passages = plan.stops.map((s, i): SaidPassage => {
    const way = wayOf(trail, s.trail);
    frames.push(...under(way, i, at));
    const from = at + way.seconds; const to = from + readingSeconds(words(s.passage)) / rate;
    frames.push(spoken(s, i, from));
    trail = s.trail; at = to + 0.4;
    return { ...s.passage, from, to };
  });
  return { passages, frames };
}

/** The same moment of the reading, where its passages have become longer or shorter. */
export function sameMoment(was: readonly SaidPassage[], now: readonly SaidPassage[], at: number): number {
  let i = -1;
  was.forEach((p, k) => { if (p.from <= at) i = k; });
  const [a, b] = [was[i], now[i]];
  if (a === undefined || b === undefined) return at;
  return at > a.to ? b.to + at - a.to : b.from + ((at - a.from) / (a.to - a.from)) * (b.to - b.from);
}

/** The frame at a second (the last one that has begun). */
export function frameAt(frames: readonly Frame[], at: number): number {
  let lo = 0; let hi = frames.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (frames[mid]!.at <= at + 0.001) lo = mid; else hi = mid - 1; }
  return lo;
}

/** What of a board is never said in this sermon: for the words in the box of an element and for "only what was said". */
export function neverOn(board: Board, index: SaidIndex, look: Look): ReadonlySet<string> {
  const never = new Set<string>();
  for (const x of board.items) {
    if (index.item(board.id, x.id).length === 0) never.add(x.id);
    const child = x.board === undefined ? undefined : look(x.board);
    if (child !== undefined) for (const s of shownOf(board, x, child)) if (index.item(child.id, s.of).length === 0) never.add(`${x.id}/${s.id}`);
  }
  return never;
}
