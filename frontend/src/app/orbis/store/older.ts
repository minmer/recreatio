/**
 * ORBIS STORE — THE SERVICE SHOWS AN OLDER STATE than this device has seen: its database was restored from a backup (DECISIONS D77, D84).
 *
 *   noticed   the world entry and the last save the copy knows are asked for by name. Asking only for what changed since would never show it:
 *             the entries of a backup have the times of then
 *   until     somebody decides: the newer copy, only to learn with; nothing is saved
 *   decided   `takeService`: the copy becomes what the service has. The numbers the newer state gave out are kept with it (`Floor`), and the
 *             next save writes them down, so none is ever given twice. A world saved so says it (`WorldEntry.restored`), and every other
 *             device then follows by itself
 */

import type { SealedEntry } from '../../library/library';
import { IMPORT_KIND, WORLD_KIND, type WorldEntry } from '../content/content';
import type { Access, EntriesRead } from './access';
import { keepLayer, type LayerCopy } from './copy';
import { readWorld } from './read';
import { openRows } from './rows';

/** What was given out already: no save may fall behind it. */
export interface Floor { readonly state: number; readonly next: WorldEntry['next'] }

const NUMBERS = ['tower', 'region', 'inner'] as const;
export const higher = (a: Floor | undefined, b: Floor | undefined): Floor | undefined => {
  if (a === undefined || b === undefined) return a ?? b;
  const most = (n: (typeof NUMBERS)[number]): number => Math.max(a.next[n], b.next[n]);
  return { state: Math.max(a.state, b.state), next: { tower: most('tower'), region: most('region'), inner: most('inner') } };
};
/** The world was saved by somebody who knew these numbers: nothing is left to keep. */
export const settled = (floor: Floor, world: WorldEntry, upTo = world.restored): boolean => (upTo ?? -1) >= floor.state && NUMBERS.every((n) => world.next[n] >= floor.next[n]);

/** Which restoring a layer knows of, as a number that only rises: the learner then reads everything once more (`learner.ts`). */
export const restoredIn = (layer: { readonly world: { readonly data: WorldEntry }; readonly floor?: Floor; readonly behind?: Behind }): number =>
  Math.max(layer.world.data.restored ?? -1, layer.floor?.state ?? -1, layer.behind?.floor.state ?? -1);

const worldRow = (rows: readonly SealedEntry[]): SealedEntry | undefined => rows.filter((r) => r.kind === WORLD_KIND && r.sealed !== null).sort((a, b) => (a.entryId < b.entryId ? -1 : 1))[0];
async function worldIn(access: Access, rows: readonly SealedEntry[]): Promise<WorldEntry | null> {
  const row = worldRow(rows);
  const one = row === undefined ? undefined : (await openRows(access, [row])).raw.get(row.entryId);
  return one === undefined ? null : readWorld(one.data, () => undefined);
}

export interface Behind {
  /** Everything the service has. */
  readonly rows: readonly SealedEntry[];
  readonly now: string;
  readonly floor: Floor;
  /** Decided already, by a save that knew the numbers: the service holds. */
  readonly settled: boolean;
}

/**
 * Asked beside the changes; `null`: nothing by name is needed, or possible. `mine`: the copy was read by the same way, so what it holds is what
 * this way shows.
 */
export const askByName = (access: Access, copy: LayerCopy | null, mine: boolean): Promise<EntriesRead | null> => {
  const world = copy === null || !mine ? undefined : worldRow(copy.rows);
  if (world === undefined) return Promise.resolve(null);
  const last = lastSave(copy!.rows);
  return access.entries(null, [world.entryId, ...(last === undefined ? [] : [last.entryId])]);
};
/** Every save leaves an entry of its own; without the newest one the service does not have the state of this copy. */
const lastSave = (rows: readonly SealedEntry[]): SealedEntry | undefined => rows.filter((r) => r.kind === IMPORT_KIND).reduce<SealedEntry | undefined>((a, b) => (a === undefined || b.updatedAt > a.updatedAt ? b : a), undefined);

/** DOES THE SERVICE SHOW LESS THAN THIS DEVICE HAS SEEN? `null`: no. `read`: what changed since, `named`: `askByName`. */
export async function fallenBehind(access: Access, copy: LayerCopy, read: EntriesRead, named: EntriesRead | null): Promise<Behind | null> {
  const how = await less(access, copy, read, named);
  if (how === null) return null;
  const all = named === null ? read : await access.entries(null);
  const rows = all.entries.filter((r) => r.deletedAt === null && r.sealed !== null);
  const [had, has] = [await worldIn(access, copy.rows), await worldIn(access, rows)];
  const floor = higher(copy.floor, had === null ? undefined : { state: had.state, next: had.next });
  /* Without its own world entry the copy is of no use: what the service has counts. */
  if (floor === undefined) return null;
  return { rows, now: all.now, floor, settled: has !== null && settled(floor, has, how === 'lost' ? has.lost : has.restored) };
}

/**
 * `lost`: the last save this copy knows was never in the service as it is now. Then only somebody who gave up that very state may decide for
 * this device, however far the service has counted on. `maybe`: less, or a restoring this copy has not heard of.
 */
async function less(access: Access, copy: LayerCopy, read: EntriesRead, named: EntriesRead | null): Promise<'lost' | 'maybe' | null> {
  const before = new Map(copy.rows.map((r) => [r.entryId, r]));
  const said = [...read.entries, ...(named?.entries ?? [])];
  if (named !== null) {
    /* Asked for by name and not there: removed since, and then the service says so; if not, it never had it. */
    const there = new Set(said.map((r) => r.entryId));
    const lost = [worldRow(copy.rows), lastSave(copy.rows)].filter((r): r is SealedEntry => r !== undefined && !there.has(r.entryId));
    if (lost.length > 0) {
      /* It may have gone between the two questions. */
      const again = new Set((await access.entries(copy.since)).entries.map((r) => r.entryId));
      if (lost.some((r) => !again.has(r.entryId))) return 'lost';
    }
  }
  if (said.some((r) => r.version < (before.get(r.entryId)?.version ?? 0))) return 'maybe';
  /* The same version with other content: somebody wrote on the older state. Or numbers that fell. */
  const row = said.filter((r) => r.kind === WORLD_KIND && r.sealed !== null && before.has(r.entryId)).pop();
  if (row === undefined || before.get(row.entryId)!.sealed === row.sealed) return null;
  const [now, then] = [await worldIn(access, [row]), await worldIn(access, [before.get(row.entryId)!])];
  if (now === null || then === null) return null;
  /* Restored and saved again meanwhile: what this copy holds may never have been in the service. */
  if ((now.restored ?? -1) > (then.restored ?? -1)) return 'maybe';
  const fell = (row.version === before.get(row.entryId)!.version && JSON.stringify(now) !== JSON.stringify(then)) || now.state < then.state || NUMBERS.some((n) => now.next[n] < then.next[n]);
  return fell ? 'maybe' : null;
}

/** Go on with what the service has. Only on this device; the service learns the numbers with the next save. */
export const takeService = (access: Access, behind: Behind): Promise<void> => {
  const { door, areaId, nameSealed, nameEpoch, library } = access;
  return keepLayer(library, { v: 1, door, areaId, nameSealed, nameEpoch, since: behind.now, rows: behind.rows, floor: behind.floor });
};
