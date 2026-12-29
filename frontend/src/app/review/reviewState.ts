/**
 * REVIEW LOG — WHAT THE LOG SAYS NOW: from the targets with their fingerprints, the opened records and the reservations. Pure; the same rules as in
 * the service (`AiMcp.ReviewLog.cs`). A check says something about a target until the target, or something it rests on, is another one.
 */

import type { HoldRow, OpenNote } from './reviewKeys';
import { changedSince, counts, type Target } from './reviewRecord';
import type { TargetSet } from './targets';

export type CheckState = 'never' | 'changed' | 'checked';
export interface LastCheck { readonly note: OpenNote; readonly holds: boolean }
export interface Item {
  readonly target: Target;
  readonly slot: string;
  readonly check: CheckState;
  /** The ids that are other ones than at the last check. */
  readonly changed: readonly string[];
  readonly byPerson: LastCheck | null;
  readonly byAssistant: LastCheck | null;
  /** Only one that has not run out; `imported` stays until somebody takes the target again. */
  readonly hold: HoldRow | null;
}
export interface Log { readonly items: readonly Item[]; readonly byId: ReadonlyMap<string, Item>; readonly nameOf: (id: string) => string | undefined; readonly printOf: (id: string) => string | undefined }

const low = (id: string): string => id.toLowerCase();

/** `slots`: of every target, in the order of the targets. `now`: the clock of the service. */
export function logOf(set: TargetSet, slots: readonly string[], notes: readonly OpenNote[], holds: readonly HoldRow[], now: number): Log {
  const prints = new Map<string, string>();
  const names = new Map<string, string>();
  for (const [id, other] of Object.entries(set.others)) { prints.set(low(id), other.print); if (other.name !== undefined) names.set(low(id), other.name); }
  for (const t of set.targets) { prints.set(low(t.id), t.print); const name = t.title || t.name; if (name !== undefined && name !== '') names.set(low(t.id), name); }
  const printOf = (id: string): string | undefined => prints.get(low(id));

  /* Newest first: the first one found is the last one made. */
  const last = new Map<string, OpenNote>();
  const people = new Map<string, OpenNote>();
  const assistants = new Map<string, OpenNote>();
  const first = (map: Map<string, OpenNote>, id: string, note: OpenNote): void => { if (!map.has(id)) map.set(id, note); };
  for (const note of notes) {
    if (!counts(note.record)) continue;
    for (const id of note.record.targets ?? []) { first(last, low(id), note); first(note.row.actor === 'ai' ? assistants : people, low(id), note); }
  }
  const held = new Map(holds.filter((h) => h.state !== 'free' && (h.state === 'imported' || h.until === null || Date.parse(h.until) > now)).map((h) => [h.slot, h]));
  const items = set.targets.map((target, at): Item => {
    const lastOf = (map: Map<string, OpenNote>): LastCheck | null => { const note = map.get(low(target.id)); return note === undefined ? null : { note, holds: changedSince(target, note.record.prints, printOf).length === 0 }; };
    const note = last.get(low(target.id));
    const changed = note === undefined ? [] : changedSince(target, note.record.prints, printOf);
    return { target, slot: slots[at]!, check: note === undefined ? 'never' : changed.length === 0 ? 'checked' : 'changed', changed, byPerson: lastOf(people), byAssistant: lastOf(assistants), hold: held.get(slots[at]!) ?? null };
  });
  return { items, byId: new Map(items.map((i) => [low(i.target.id), i])), nameOf: (id) => names.get(low(id)), printOf };
}

export const isOpen = (item: Item): boolean => item.hold?.state === 'taken' || item.hold?.state === 'waiting';
export type Group = 'changed' | 'never' | 'taken' | 'waiting' | 'imported' | 'checked';
/** Every target stands in one group; `imported` only while its check does not hold again. */
export function groupOf(item: Item): Group {
  if (item.hold?.state === 'taken') return 'taken';
  if (item.hold?.state === 'waiting') return 'waiting';
  if (item.check === 'checked') return 'checked';
  if (item.hold?.state === 'imported') return 'imported';
  return item.check;
}
export const GROUPS: readonly Group[] = ['waiting', 'changed', 'never', 'imported', 'taken', 'checked'];
