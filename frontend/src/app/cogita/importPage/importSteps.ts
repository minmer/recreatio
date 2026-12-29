/**
 * 2026-12-26 — THE STEPS OF AN IMPORT, WITHOUT A SCREEN (documentation/COGITA-ORDER.md, C3): what a change weighs, the groups in which it
 * is shown, and whether the button is ready. Pure: the changes come from `importReview.ts` with everything the weight is read from.
 *
 * <code>
 *   weightOf(change)             plain (on, can be switched off) or look (the owner chooses: new, or as it is) — and why
 *   importGroups(changes, n)     new · plain · to look at, by reason · how much of the base stays as it is
 *   choicesIn(changes)           the choices of a group: one per thing (fields of one question that go together are one choice)
 *   roomAfter(plan, room, most)  how many entries the base holds now, after this import, and may hold; how many one file may carry
 *   readyToTake(groups, d)       nothing open any more? and the numbers that stand on the button — exactly what will be written
 * </code>
 */

import type { EntryRoom } from '../../library/library';
import type { Decisions, ImportChange } from '../importReview';
import type { ImportPlan } from '../json';

export type ChangeWeight = 'plain' | 'look';
export type LookReason = 'deleted' | 'listShorter' | 'rightAnswer' | 'needs' | 'whole' | 'kept';

/** In this order they stand on the page: what is gone for good first. */
export const LOOK_REASONS: readonly LookReason[] = ['deleted', 'rightAnswer', 'needs', 'listShorter', 'whole', 'kept'];

const PLAIN = { weight: 'plain', why: null } as const;
const look = (why: LookReason) => ({ weight: 'look', why }) as const;

export function weightOf(c: ImportChange): { weight: ChangeWeight; why: LookReason | null } {
  if (c.isNew) return PLAIN;
  if (c.remove === true) return look(c.kept === true ? 'kept' : 'deleted');
  /* What only fills an empty place overwrites nothing; an answered feedback changes no content. */
  if (c.resolves === true) return PLAIN;
  /* Fields that go together share their weight, also the one that was empty before. */
  if (c.fills === true && c.tied !== true) return PLAIN;
  if (c.turns === 'answer') return look('rightAnswer');
  if (c.fills === true) return PLAIN;
  if (c.turns === 'needs') return look('needs');
  if (c.turns === 'whole') return look('whole');
  if (c.target !== 'kind' && c.field !== '#kinds' && c.after === undefined) return look('deleted');
  if (c.lost !== undefined && c.lost.length > 0) return look('listShorter');
  return PLAIN;
}

export interface ImportGroups {
  readonly added: ImportChange[];
  readonly plain: ImportChange[];
  readonly look: Map<LookReason, ImportChange[]>;
  /** How many things of the base this file does not touch at all. */
  readonly untouched: number;
}

const thing = (c: ImportChange): string => `${c.target}:${c.targetId}`;

/** `total`: how many things the base has now. */
export function importGroups(changes: readonly ImportChange[], total: number): ImportGroups {
  const added: ImportChange[] = [];
  const plain: ImportChange[] = [];
  const byReason = new Map<LookReason, ImportChange[]>();
  const touched = new Set<string>();
  for (const c of changes) {
    if (c.isNew) { added.push(c); continue; }
    touched.add(thing(c));
    const { why } = weightOf(c);
    if (why === null) { plain.push(c); continue; }
    const list = byReason.get(why);
    if (list === undefined) byReason.set(why, [c]); else list.push(c);
  }
  const sorted = new Map(LOOK_REASONS.flatMap((why) => { const list = byReason.get(why); return list === undefined ? [] : [[why, list] as const]; }));
  return { added, plain, look: sorted, untouched: Math.max(0, total - touched.size) };
}

/** One choice: a thing with all its changes of one reason. */
export interface LookChoice { readonly key: string; readonly title: string; readonly changes: readonly ImportChange[] }

/**
 * The choices of a list of changes, in its order: the fields of one question that go together are ONE choice; every other change is its own
 * (a story that loses its picture and three steps is two questions to the owner, not one).
 */
export function choicesIn(changes: readonly ImportChange[]): LookChoice[] {
  const out = new Map<string, { key: string; title: string; changes: ImportChange[] }>();
  for (const c of changes) {
    const key = c.tied === true ? `${thing(c)}:tied` : c.id;
    const had = out.get(key);
    if (had === undefined) out.set(key, { key, title: c.title, changes: [c] }); else had.changes.push(c);
  }
  return [...out.values()];
}

/** What a tick at one change takes with it: the fields of the same question that go together with it. */
export function withTied(changes: readonly ImportChange[], ids: readonly string[]): string[] {
  const want = new Set(ids);
  const things = new Set(changes.filter((c) => c.tied === true && want.has(c.id)).map(thing));
  if (things.size === 0) return [...ids];
  return [...new Set([...ids, ...changes.filter((c) => c.tied === true && things.has(thing(c))).map((c) => c.id)])];
}

export interface TakeCounts { readonly added: number; readonly changed: number; readonly deleted: number }

/** Whether a change takes something away as a whole: a thing, or the content of a field. */
export const isDeletion = (c: ImportChange): boolean => c.remove === true || (!c.isNew && c.target !== 'kind' && c.field !== '#kinds' && c.after === undefined);

/**
 * Nothing is taken over while a choice is open. The numbers count THINGS (a question with three corrected fields is one changed question);
 * the content of a field that is deleted counts as one deletion.
 */
export function readyToTake(g: ImportGroups, d: Decisions): { ready: boolean; open: number; counts: TakeCounts } {
  const on = (c: ImportChange) => d.accepted.has(c.id);
  const looked = [...g.look.values()].flat();
  const open = choicesIn(looked).filter((one) => one.changes.some((c) => d.open?.has(c.id) === true)).length;
  const edits = [...g.plain, ...looked].filter(on);
  return {
    ready: open === 0, open,
    counts: { added: g.added.filter(on).length, changed: new Set(edits.filter((c) => !isDeletion(c)).map(thing)).size, deleted: edits.filter(isDeletion).length }
  };
}

/** `now`, `after`, `max`: entries of the whole base, every kind of them (`null`: the service did not say); `items`, `most`: what this file writes and may write. */
export interface RoomAfter {
  readonly now: number | null; readonly after: number | null; readonly max: number | null;
  readonly items: number; readonly most: number;
  /** What does not fit. */
  readonly over: 'entries' | 'items' | null;
}

/** 2026-12-29 — the limits, before anything is saved: as the choices stand now. An import that adds nothing always fits (as in the service). */
export function roomAfter(plan: Pick<ImportPlan, 'kinds' | 'entities' | 'docs' | 'removals'>, room: EntryRoom | null, most: number): RoomAfter {
  const all = [...plan.kinds, ...plan.entities, ...plan.docs];
  const gone = plan.removals?.length ?? 0;
  const grows = all.filter((x) => x.isNew).length - gone;
  const items = all.length + gone;
  const limit = room?.maxItems ?? most;
  const after = room === null ? null : room.entries + grows;
  const over = items > limit ? 'items' : room !== null && after !== null && grows > 0 && after > room.max ? 'entries' : null;
  return { now: room?.entries ?? null, after, max: room?.max ?? null, items, most: limit, over };
}
