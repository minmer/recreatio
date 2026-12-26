/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F5) — WHERE EACH PUPIL IS while the class works on its own: the word a pupil's device sends and
 * the list the desk makes of it. Pure, without a browser (`scripts/app-own-together-check.mjs`).
 *
 * <code>
 *   progress { participant, what, id, step, done, total, state, at, left? }     sealed for the intake, as every event of a pupil
 * </code>
 * `left`: the steps or tasks still open, by id (at most `LEFT_MOST`), so the teacher sees what is missing.
 * ONLY THE PLACE: no answer, no text, no name (the name is in `join`, which only the teacher can open). Sent at a change of the step, at most
 * every 5 s (the newest place is sent, the ones between are not), the end at once; on a bad line it is tried again until it has arrived.
 * What stands in the stream is only for the teacher's eyes: the place itself is kept with the pupil's learner (`episode:<id>`,
 * `worksheet:<id>`), so "Back to the front" loses nothing and nothing is read back from here.
 */

import type { Opened } from '../sessionEvents';
import { FOLLOW_MODE, isOwnRun, readFollowMode, readRun, type FollowRun, type OwnThing, type OwnWhat } from './followModel';

/** What a player says of the place (`onWhere` of `EpisodePlayer`, `WorksheetRun`): the step, how much is done of how much. */
export interface Where { readonly step: string; readonly done: number; readonly total: number; readonly state: 'here' | 'done'; readonly left?: readonly string[] }
export type OnWhere = (w: Where) => void;

export const PROGRESS = 'progress';
export const WHERE_EVERY = 5000;
export const LEFT_MOST = 40;
/** So long without a sign: away. */
export const AWAY_AFTER = 60_000;

export interface PupilWhere extends Where, OwnThing { readonly participant: string; readonly at: number }

const WHATS: readonly OwnWhat[] = ['story', 'lab', 'path', 'arena'];
const leftOf = (v: unknown): { left?: readonly string[] } => {
  const ids = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x !== '' && x.length <= 80).slice(0, LEFT_MOST) : [];
  return ids.length === 0 ? {} : { left: ids };
};
const whole = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);

/** The body of a `progress` of this kind — a unit's own `progress` has another shape and is not read (`null`). */
export function readWhere(body: unknown): PupilWhere | null {
  if (typeof body !== 'object' || body === null) return null;
  const b = body as Record<string, unknown>;
  if (typeof b.participant !== 'string' || b.participant === '' || typeof b.id !== 'string' || b.id === '' || !(WHATS as readonly unknown[]).includes(b.what)) return null;
  if (b.state !== 'here' && b.state !== 'done') return null;
  return { participant: b.participant, what: b.what as OwnWhat, id: b.id, step: typeof b.step === 'string' ? b.step : '', done: whole(b.done), total: whole(b.total), state: b.state, at: whole(b.at), ...leftOf(b.left) };
}

/** What goes out: nothing beside these keys, whatever a player hands over. */
export const whereEvent = (participant: string, thing: OwnThing, w: Where, at: number): PupilWhere =>
  ({ participant, what: thing.what, id: thing.id, step: w.step, done: whole(w.done), total: whole(w.total), state: w.state, at, ...leftOf(w.left) });

export interface WhereSender { readonly tell: OnWhere; readonly stop: () => void }

/**
 * One sender for one thing opened. `post` fails on a bad line: the newest place is sent again after `every`. `stop` sends what is still
 * waiting (the player closes) and then nothing more.
 */
export function whereSender(post: (w: Where) => Promise<unknown>, every = WHERE_EVERY, now: () => number = Date.now): WhereSender {
  let sent = '';
  let next: Where | null = null;
  let last = -Infinity;
  let busy = false;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const sig = (w: Where) => `${w.step}|${w.state}|${w.done}`;
  const go = () => {
    timer = undefined;
    if (busy || next === null) return;
    const w = next;
    next = null;
    if (sig(w) === sent) return;
    busy = true;
    last = now();
    void post(w).then(() => { sent = sig(w); }, () => { if (!stopped) next ??= w; }).finally(() => { busy = false; if (next !== null && !stopped) plan(); });
  };
  const plan = () => {
    if (timer !== undefined || busy || next === null) return;
    timer = setTimeout(go, Math.max(0, last + every - now()));
  };
  return {
    tell: (w) => {
      if (stopped) return;
      next = w;
      if (w.state === 'done' && sig(w) !== sent && !busy) { clearTimeout(timer); go(); return; }
      plan();
    },
    stop: () => { if (stopped) return; clearTimeout(timer); if (!busy) go(); stopped = true; }
  };
}

/* -- The list on the desk ------------------------------------------------------------------------------------------------ */

export type OwnGroup = 'none' | 'here' | 'done';

export interface OwnRow {
  readonly participant: string;
  readonly name: string;
  readonly group: OwnGroup;
  /** Nothing heard for more than a minute; only when the room says who is there. */
  readonly away: boolean;
  /** `''`: not begun, or a thing without steps (an arena). */
  readonly step: string;
  readonly done: number;
  readonly total: number;
  /** The steps or tasks still open (ids); empty: none told. */
  readonly left: readonly string[];
}

export interface OwnCounts { readonly done: number; readonly here: number; readonly none: number; readonly away: number; readonly total: number }

/** When each participant was last heard (clock of the service, ms): the events they sent and the room (`pulse.present`). */
export function lastHeard(opened: readonly Opened[], present: readonly { readonly participant: string; readonly ago: number }[] | null, clock: number, before: ReadonlyMap<string, number> = new Map()): Map<string, number> {
  const out = new Map(before);
  const put = (who: string, at: number) => { const k = who.toLowerCase(); if (Number.isFinite(at)) out.set(k, Math.max(out.get(k) ?? -Infinity, at)); };
  for (const o of opened) {
    if (o.event.kind !== PROGRESS && o.event.kind !== 'join' && o.event.kind !== 'answer') continue;
    const who = (o.body as { participant?: unknown } | null)?.participant;
    if (typeof who === 'string') put(who, Date.parse(o.event.createdAt));
  }
  for (const p of present ?? []) put(p.participant, clock - p.ago);
  return out;
}

/**
 * ONE LINE PER PUPIL who joined, calm and sorted: not begun first (they need somebody), then who is furthest back, then the finished ones;
 * within that by name. The last place counts, whenever it was sent: who was called to the front and sent back is where they were.
 */
export function ownRows(opened: readonly Opened[], thing: OwnThing, heard: ReadonlyMap<string, number> | null, clock: number): OwnRow[] {
  const names = new Map<string, { participant: string; name: string }>();
  const places = new Map<string, PupilWhere>();
  for (const o of opened) {
    if (o.event.kind === 'join') {
      const b = o.body as { participant?: unknown; name?: unknown } | null;
      if (typeof b?.participant === 'string') names.set(b.participant.toLowerCase(), { participant: b.participant, name: typeof b.name === 'string' ? b.name : '' });
    } else if (o.event.kind === PROGRESS) {
      const w = readWhere(o.body);
      if (w !== null && w.what === thing.what && w.id === thing.id) places.set(w.participant.toLowerCase(), w);
    }
  }
  const order: Readonly<Record<OwnGroup, number>> = { none: 0, here: 1, done: 2 };
  const share = (r: OwnRow) => (r.total === 0 ? 0 : r.done / r.total);
  return [...names.entries()].map(([key, who]): OwnRow => {
    const w = places.get(key);
    return {
      participant: who.participant, name: who.name,
      group: w === undefined ? 'none' : w.state,
      away: heard !== null && clock - (heard.get(key) ?? -Infinity) > AWAY_AFTER,
      step: w?.step ?? '', done: w?.done ?? 0, total: w?.total ?? 0, left: w?.left ?? []
    };
  }).sort((a, b) => order[a.group] - order[b.group] || share(a) - share(b) || a.name.localeCompare(b.name));
}

export function ownCounts(rows: readonly OwnRow[]): OwnCounts {
  const n = (g: OwnGroup) => rows.filter((r) => r.group === g).length;
  return { done: n('done'), here: n('here'), none: n('none'), away: rows.filter((r) => r.away && r.group !== 'done').length, total: rows.length };
}

/** What the class did on its own last ("On your own again") — `null`: nothing yet. */
export function lastOwnRun(opened: readonly Opened[]): FollowRun | null {
  let out: FollowRun | null = null;
  for (const o of opened) {
    if (o.event.kind !== FOLLOW_MODE) continue;
    const b = (typeof o.body === 'object' && o.body !== null ? o.body : {}) as { mode?: unknown; run?: unknown; at?: unknown };
    const run = readFollowMode(b.mode) === 'path' ? readRun(b.run, typeof b.at === 'number' ? b.at : o.event.seq) : null;
    if (isOwnRun(run)) out = run;
  }
  return out;
}
