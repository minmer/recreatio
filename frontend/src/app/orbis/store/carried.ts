/**
 * ORBIS STORE — WHAT A LEARNER BROUGHT ALONG FROM AN EARLIER WORLD (DECISIONS D85): one record per taking, never single answers. It says what
 * every group held there and how every tower stood, at that moment and in the numbers of the earlier world, so that both fade on here as they
 * would have there. The earlier answers stay where they are and are not touched.
 *
 *   where      in the learner's own batches, beside answers and wins, under the collection that was made from the earlier world; sealed for
 *              the learner alone. A program that does not know records passes them over and takes nothing away
 *   which one  nothing at the service can be deleted by a learner, so a record is REPLACED: of one line (`line`: the learner who took it)
 *              only the newest counts, and none that a later one names in `over`. Taking it twice therefore counts once
 *   undone     a record that says `back` and names all others. Nothing counts then, on every device that has read it
 *   parts      a big record lies in several parts and counts when all are there
 */

import { isObject } from '../../core/jsonKit';
import type { Spacing } from '../../cogita/knowness';
import { readInnerId, readTowerId, towerOf } from '../core/ids';
import type { Carried, GroupId, LayerId, Seed, TowerId, WinLevel } from '../core/types';
import { finite, text } from './read';

/** One group: what its own answers left (at, interval, best, how right, lapsed, last answer that was not right or 0), what was given (at, interval). */
export interface CarriedGroup {
  readonly real?: readonly [at: number, interval: number, best: number, q: number, lapsed: 0 | 1, wrong: number];
  readonly extra?: readonly [at: number, interval: number];
}
export interface CarriedTower {
  /** 0: never conquered, only its groups are known. −1: conquered once and fallen. */
  readonly level: -1 | 0 | WinLevel;
  /** When it would fall there without another answer; `null`: it could not. Only while it stands. */
  readonly holds: number | null;
  readonly groups: Readonly<Record<GroupId, CarriedGroup>>;
}
export interface CarriedRecord {
  /** Id of the record, the same in all its parts. */
  readonly record: string;
  readonly at: number;
  /** The earlier world. */
  readonly from: string;
  readonly line: string;
  readonly over: readonly string[];
  readonly back?: true;
  /** How many answers there were and when the last one was given: whether there is something newer meanwhile. */
  readonly seen: { readonly count: number; readonly last: number };
  /** The learner's own spacing there: it holds here until another one is chosen. */
  readonly spacing?: Spacing;
  readonly towers: Readonly<Record<TowerId, CarriedTower>>;
}
/** As it is stored. */
export interface StoredCarried extends CarriedRecord { readonly id: string; readonly part: number; readonly of: number }

/** Bytes of a part before sealing: below those of a batch (`answers.ts`). */
const PART_BYTES = 300 * 1024;

export function partsOf(record: CarriedRecord, newId: () => string, most = PART_BYTES): StoredCarried[] {
  const parts: Record<TowerId, CarriedTower>[] = [{}];
  let size = 0;
  for (const [id, tower] of Object.entries(record.towers)) {
    const more = JSON.stringify(tower).length + id.length + 4;
    if (size > 0 && size + more > most) { parts.push({}); size = 0; }
    size += more;
    parts[parts.length - 1]![id] = tower;
  }
  return parts.map((towers, part) => ({ ...record, id: newId(), part, of: parts.length, towers }));
}

/* -- Reading ------------------------------------------------------------------------------------------------------- */

const numbers = (raw: unknown, n: number): raw is number[] => Array.isArray(raw) && raw.length === n && raw.every(finite);

function readGroup(raw: unknown): CarriedGroup | null {
  if (!isObject(raw)) return null;
  const real = numbers(raw.real, 6) && raw.real[1]! > 0 ? raw.real : undefined, extra = numbers(raw.extra, 2) && raw.extra[1]! > 0 ? raw.extra : undefined;
  if (real === undefined && extra === undefined) return null;
  return {
    ...(real === undefined ? {} : { real: [real[0]!, real[1]!, Math.max(0, real[2]!), Math.max(0, Math.min(1, real[3]!)), real[4] === 1 ? 1 : 0, real[5]!] as const }),
    ...(extra === undefined ? {} : { extra: [extra[0]!, extra[1]!] as const })
  };
}
const LEVELS: ReadonlySet<unknown> = new Set([-1, 0, 1, 2, 3]);

/** `null`: damaged, or of a kind this program does not know. What does not belong to the collection falls away. */
export function readCarried(raw: unknown, library: LayerId): StoredCarried | null {
  if (!isObject(raw) || text(raw.id) === '' || text(raw.record) === '' || text(raw.line) === '' || !finite(raw.at)) return null;
  if (!finite(raw.part) || !finite(raw.of) || raw.of < 1 || raw.part < 0 || raw.part >= raw.of) return null;
  const towers: Record<TowerId, CarriedTower> = {};
  for (const [id, one] of Object.entries(isObject(raw.towers) ? raw.towers : {})) {
    if (!isObject(one) || !LEVELS.has(one.level) || readTowerId(id)?.layer !== library) continue;
    const groups: Record<GroupId, CarriedGroup> = {};
    for (const [g, held] of Object.entries(isObject(one.groups) ? one.groups : {})) { const group = readGroup(held); if (group !== null && readInnerId(g)?.kind === 'group' && towerOf(g) === id) groups[g] = group; }
    towers[id] = { level: one.level as CarriedTower['level'], holds: finite(one.holds) ? one.holds : null, groups };
  }
  const seen = isObject(raw.seen) ? raw.seen : {}, spacing = isObject(raw.spacing) ? raw.spacing : {};
  return {
    id: text(raw.id), record: text(raw.record), at: raw.at, part: raw.part, of: raw.of, from: text(raw.from), line: text(raw.line),
    over: Array.isArray(raw.over) ? raw.over.filter((x): x is string => typeof x === 'string') : [], ...(raw.back === true ? { back: true as const } : {}),
    seen: { count: finite(seen.count) ? seen.count : 0, last: finite(seen.last) ? seen.last : 0 },
    ...(finite(spacing.first) && finite(spacing.growth) && spacing.first > 0 && spacing.growth >= 1 ? { spacing: { first: spacing.first, growth: spacing.growth } } : {}), towers
  };
}

/* -- Which one counts ---------------------------------------------------------------------------------------------------- */

/** The records whose parts are all there, oldest first. */
export function wholeOnes(parts: Iterable<StoredCarried>): CarriedRecord[] {
  const by = new Map<string, Map<number, StoredCarried>>();
  for (const p of parts) { let one = by.get(p.record); if (one === undefined) by.set(p.record, one = new Map()); one.set(p.part, p); }
  const out: CarriedRecord[] = [];
  for (const one of by.values()) {
    const all = [...one.values()], [first] = all as [StoredCarried];
    if (one.size < first.of) continue;
    const { id: _id, part: _part, of: _of, ...record } = first;
    out.push({ ...record, towers: Object.assign({}, ...all.map((p) => p.towers)) as CarriedRecord['towers'] });
  }
  return out.sort((a, b) => a.at - b.at || (a.record < b.record ? -1 : 1));
}

/** Those that count, the same on every device that has the same records. */
export function activeOf(records: readonly CarriedRecord[]): CarriedRecord[] {
  const newest = new Map(records.map((r) => [r.line, r])), over = new Set(records.flatMap((r) => r.over));
  return [...newest.values()].filter((r) => r.back !== true && !over.has(r.record));
}

/** What the computation reads of the records that count. */
export interface Past {
  /** '': nothing was brought along. */
  readonly sign: string;
  readonly records: readonly CarriedRecord[];
  readonly spacing: Spacing | null;
  readonly towers: ReadonlyMap<TowerId, { readonly seeds: readonly (readonly [GroupId, Seed])[]; readonly stood: readonly Carried[] }>;
}
export const NO_PAST: Past = { sign: '', records: [], spacing: null, towers: new Map() };

export function seedsOf(record: Pick<CarriedRecord, 'record' | 'at'>, group: GroupId, held: CarriedGroup): Seed[] {
  const { real, extra } = held, taken = record.at;
  return [
    ...(real === undefined ? [] : [{ id: `${record.record} ${group}`, at: real[0], interval: real[1], taken, real: { best: real[2], q: real[3], lapsed: real[4] === 1, wrong: real[5] > 0 ? real[5] : null } }]),
    ...(extra === undefined ? [] : [{ id: `${record.record} ${group} +`, at: extra[0], interval: extra[1], taken }])
  ];
}

/** `stands`: of a record of this collection the towers count, too, not only the knowledge (as with wins, only in the world itself). */
export function pastOf(records: readonly CarriedRecord[], stands: (record: CarriedRecord) => boolean): Past {
  if (records.length === 0) return NO_PAST;
  const towers = new Map<TowerId, { seeds: (readonly [GroupId, Seed])[]; stood: Carried[] }>();
  for (const r of records) for (const [id, t] of Object.entries(r.towers)) {
    let one = towers.get(id);
    if (one === undefined) towers.set(id, one = { seeds: [], stood: [] });
    for (const [g, held] of Object.entries(t.groups)) for (const s of seedsOf(r, g, held)) one.seeds.push([g, s]);
    if (t.level !== 0 && stands(r)) one.stood.push({ tower: id, at: r.at, level: t.level, by: 'carried', holds: t.holds ?? Infinity });
  }
  return { sign: records.map((r) => r.record).sort().join(','), records, spacing: [...records].reverse().find((r) => r.spacing !== undefined)?.spacing ?? null, towers };
}
