/**
 * 2026-12-25 (the owner: "if I select such a way, I can save it in my home … the home is the place where the arrow shows me: here you
 * have something to do … he selects what is the best thing to go with, a repetition or something else … on the home: show me all the
 * paths I selected, how they are built") — SAVED WAYS. Pure (no React, no texts); `scripts/app-wm-ways-check.mjs` checks it.
 * <code>
 *   a saved way    its target and the choices made in it (forks: place → section; skipped steps). The plan is computed again from the
 *                  learner's state every time (`wmPlan.ts`), so a saved way never goes stale: what is done disappears from it
 *   kept           one place in the learner's progress per view (`learn.ts` FlowPosition): flow `ways:<view>`, `ways` = { v: 1, list }
 *                  — synced and sealed like the view's goal (`landscape:<view>`); the younger list counts (two devices saving at the
 *                  same time: the later one wins). Only a learner saves ways (without one the strip has no buttons)
 *   the best next  among the saved ways that are not reached, the first rule that applies: (1) A REPETITION FIRST — a way whose next
 *                  step is a review (what its next step stands on and no longer sits; the most cards first, then the way used last);
 *                  (2) ELSE GO ON — the next step of the way used last (opened, gone or saved most recently). Why: what is known
 *                  fades and a review is short; going on where one was last keeps one way at a time
 *   the way up     the sections of a way up to one of its steps (what the map shows while a step is picked in the strip)
 * </code>
 */

import type { NavSession } from './wmNav';
import { stepKey } from './wmNav';
import type { PlanStep } from './wmPlan';
import type { Lines } from './wmTypes';

export interface SavedWay {
  readonly target: string;
  /** The forks chosen in it: place → section. */
  readonly choices: readonly (readonly [string, string])[];
  /** The steps skipped in it (their keys, `stepKey`). */
  readonly skipped: readonly string[];
  /** 2026-12-25 — a region learned whole: the towers the way conquers besides the target (`wmPlan` `all`). */
  readonly all?: readonly string[];
  /** When it was saved, and when it was last opened or gone (ms). */
  readonly saved: number;
  readonly used: number;
}

/** The flow of the place that keeps the saved ways of a view. */
export const WAYS_PREFIX = 'ways:';
export const waysFlow = (view: string): string => `${WAYS_PREFIX}${view}`;
/** At most this many ways are kept (the oldest used goes first). */
export const WAYS_MAX = 12;

const isPair = (x: unknown): x is readonly [string, string] => Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string';

/** The saved ways in what was kept (`{ v: 1, list }`); anything else: none. */
export function readWays(raw: unknown): SavedWay[] {
  const v = raw as { v?: unknown; list?: unknown } | null;
  if (v === null || typeof v !== 'object' || v.v !== 1 || !Array.isArray(v.list)) return [];
  const out: SavedWay[] = [];
  for (const w of v.list as unknown[]) {
    const o = w as Partial<Record<keyof SavedWay, unknown>> | null;
    if (o === null || typeof o !== 'object' || typeof o.target !== 'string' || o.target === '' || out.some((x) => x.target === o.target)) continue;
    const saved = typeof o.saved === 'number' && Number.isFinite(o.saved) ? o.saved : 0;
    const used = typeof o.used === 'number' && Number.isFinite(o.used) ? o.used : saved;
    const all = Array.isArray(o.all) ? (o.all as unknown[]).filter((x): x is string => typeof x === 'string') : [];
    out.push({
      target: o.target,
      choices: Array.isArray(o.choices) ? (o.choices as unknown[]).filter(isPair).map((p) => [p[0], p[1]] as const) : [],
      skipped: Array.isArray(o.skipped) ? (o.skipped as unknown[]).filter((x): x is string => typeof x === 'string') : [],
      ...(all.length > 0 ? { all } : {}),
      saved, used: Math.max(saved, used)
    });
  }
  return out.slice(0, WAYS_MAX);
}

/** What goes into the place (`FlowPosition.ways`). */
export const waysValue = (list: readonly SavedWay[]): { readonly v: 1; readonly list: readonly SavedWay[] } => ({ v: 1, list: list.slice(0, WAYS_MAX) });

/** A running way as a saved one (its forks and skipped steps). */
export function wayOfNav(nav: Pick<NavSession, 'target' | 'choices' | 'skipped' | 'all'>, now: number): SavedWay {
  return { target: nav.target, choices: [...nav.choices].map(([a, b]) => [a, b] as const), skipped: [...(nav.skipped ?? [])], ...(nav.all !== undefined && nav.all.length > 0 ? { all: [...nav.all] } : {}), saved: now, used: now };
}

/** The way as a running one (it starts again from the learner's state). */
export function navOfWay(w: SavedWay): NavSession {
  return { target: w.target, choices: new Map(w.choices), ...(w.skipped.length > 0 ? { skipped: [...w.skipped] } : {}), ...(w.all !== undefined && w.all.length > 0 ? { all: [...w.all] } : {}) };
}

/** Saved (again): one way per target, the newest first; the list never grows past `WAYS_MAX` (the one used longest ago goes). */
export function withWay(list: readonly SavedWay[], way: SavedWay): SavedWay[] {
  const had = list.find((x) => x.target === way.target);
  const next = [{ ...way, saved: had?.saved ?? way.saved }, ...list.filter((x) => x.target !== way.target)];
  if (next.length <= WAYS_MAX) return next;
  const oldest = next.slice(1).reduce((a, b) => (b.used < a.used ? b : a));
  return next.filter((x) => x !== oldest);
}

export const withoutWay = (list: readonly SavedWay[], target: string): SavedWay[] => list.filter((x) => x.target !== target);

/** A way was opened or gone: it is the one used last. Nothing else changes (its choices stay as saved). */
export const touchWay = (list: readonly SavedWay[], target: string, now: number): SavedWay[] => list.map((x) => (x.target === target ? { ...x, used: Math.max(now, x.used) } : x));

/** Does the running way differ from the saved one of its target (other forks or skipped steps)? */
export function wayDiffers(w: SavedWay | undefined, nav: Pick<NavSession, 'target' | 'choices' | 'skipped' | 'all'>): boolean {
  if (w === undefined) return true;
  const a = [...w.choices].map(([p, s]) => `${p}>${s}`).sort().join('|'), b = [...nav.choices].map(([p, s]) => `${p}>${s}`).sort().join('|');
  return a !== b || [...w.skipped].sort().join('|') !== [...(nav.skipped ?? [])].sort().join('|') || (w.all ?? []).join('|') !== (nav.all ?? []).join('|');
}

/** A saved way with the next step its plan has now (`null`: reached — nothing left). */
export interface WayCandidate { readonly way: SavedWay; readonly next: PlanStep | null }
export interface WayNext { readonly way: SavedWay; readonly step: PlanStep; readonly why: 'review' | 'next' }

/** THE BEST NEXT THING among the saved ways (see the header): a repetition first, else the way used last. */
export function bestWayNext(cands: readonly WayCandidate[]): WayNext | null {
  const open = cands.filter((c): c is { way: SavedWay; next: PlanStep } => c.next !== null);
  if (open.length === 0) return null;
  const cardsOf = (s: PlanStep): number => (s.kind === 'review' ? s.cards.length : 0);
  const reviews = open.filter((c) => c.next.kind === 'review' && cardsOf(c.next) > 0)
    .sort((a, b) => cardsOf(b.next) - cardsOf(a.next) || b.way.used - a.way.used);
  if (reviews[0] !== undefined) return { way: reviews[0].way, step: reviews[0].next, why: 'review' };
  const last = [...open].sort((a, b) => b.way.used - a.way.used)[0]!;
  return { way: last.way, step: last.next, why: 'next' };
}

/** A junction resolved to the tower it hangs on (as `rgView.endTower`). */
export function towerAt(lines: Pick<Lines, 'junctions'>, id: string): string {
  let at = id;
  for (let guard = 0; guard < 6; guard += 1) { const j = lines.junctions.get(at); if (j === undefined) return at; at = j.from; }
  return at;
}

/**
 * 2026-12-26 (owner: "why is the red circle for a repetition around a tower that hasn't been conquered yet? The repetition has no place
 * on the path, or only the last tower from where a question comes") — WHERE A REVIEW IS: the last conquered tower its questions come
 * from; none of them conquered: nowhere on the map (no ring, no flight).
 */
export function reviewPlace(step: PlanStep & { readonly kind: 'review' }, conquered: (id: string) => boolean): string | null {
  return [...(step.towers ?? [])].reverse().find(conquered) ?? null;
}

/** Where a step is on the map: a travel step its section (and the tower it leads to), a review `reviewPlace`, every other step its tower. */
export function stepThing(step: PlanStep, lines: Pick<Lines, 'sections' | 'junctions'>, conquered: (id: string) => boolean): { readonly place: string | null; readonly section: string | null } {
  if (step.kind === 'review') return { place: reviewPlace(step, conquered), section: null };
  if (step.kind !== 'travel') return { place: step.place, section: null };
  const s = lines.sections.get(step.section);
  return { place: s === undefined ? step.place : towerAt(lines, s.to), section: step.section };
}

/**
 * THE WAY UP TO A STEP: the sections of `route` (the way's roads in walking order, `routeFocus(...).remaining`) up to the last one
 * the steps until this one need — its own section for a travel step, the roads into its tower for a tower step (a review needs none:
 * it asks what is already conquered). A step that is not ahead (done, skipped): its own section only.
 */
export function wayUpTo(route: readonly string[], upcoming: readonly PlanStep[], step: PlanStep, lines: Pick<Lines, 'sections' | 'junctions'>): string[] {
  const at = upcoming.findIndex((u) => stepKey(u) === stepKey(step));
  if (at < 0) return step.kind === 'travel' ? [step.section] : [];
  const upTo = upcoming.slice(0, at + 1);
  const travels = new Set(upTo.flatMap((s) => (s.kind === 'travel' ? [s.section] : [])));
  const towers = new Set(upTo.flatMap((s) => (s.kind === 'travel' || s.kind === 'review' ? [] : [s.place])));
  let last = -1;
  route.forEach((sid, i) => {
    if (travels.has(sid)) { last = i; return; }
    const s = lines.sections.get(sid);
    if (s !== undefined && towers.has(towerAt(lines, s.to))) last = Math.max(last, i);
  });
  const out = route.slice(0, last + 1);
  for (const sid of travels) if (!out.includes(sid)) out.push(sid);
  return out;
}
