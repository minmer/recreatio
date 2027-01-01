/**
 * ORBIS STORE — WHAT WAS COMPUTED FOR A LEARNER, kept on this device so that a world opens without computing: per tower a value and three
 * dates, per known group nine numbers and three dates, per answered question what it touches. A cache, never the truth: missing, of another
 * version, of another state of the world or damaged = `null`, and the caller computes anew from the answers (`learner.ts`).
 *
 * One sealed copy per learner and world (`core/copies.ts`: under the device AND the account; without an account nothing is kept). It is
 * packed as columns: dates in whole seconds in four byte planes, then gzip. 100,000 towers that all have dates come to about 1.2 MB.
 */

import { copiesOf, keepText, keptText } from '../../core/copies';
import { fromBase64Url, toBase64Url } from '../../core/crypto';
import { idbGet, idbPut } from '../../core/idb';
import { VISIT_SIGN } from '../../core/visit';
import { isObject } from '../../core/jsonKit';
import type { Curve, GroupId, GroupState, LayerId, Level, Mistake, QuestionId, Reach, TowerId, TowerState } from '../core/types';
import type { PartView } from '../core/parts';
import { gunzip, gzip } from './files';

/** Raised whenever the layout or the rules that computed it change. */
export const KEPT_VERSION = 3;

/** What a later answer needs of a question whose region is not loaded. */
export interface QuestionFacts {
  readonly direct: readonly GroupId[];
  readonly mistakes: readonly Mistake[];
  readonly reach: Reach;
  /** From which files it was taken: other files, taken anew. */
  readonly sign?: string;
  /** Which answers to it are in the towers and groups kept here: others, computed anew. */
  readonly answered?: string;
}

export interface Computed {
  /** The states of all layers (`stand`): another state, another copy. */
  readonly stand: string;
  /** Which answers it was computed from (`OrbisLearner.mark`). It may be older: then the caller adds what is missing. */
  readonly mark: string;
  /** Which wins are in it. */
  readonly wins?: string;
  /** What was brought along when it was computed (`Past.sign`). It is in `stand` too, so that a program that does not know it computes anew. */
  readonly past?: string;
  /** Groups without a question of their own (`RegionContent.silent`), as far as their regions were loaded: they do not count. */
  readonly silent?: readonly GroupId[];
  /** When it was computed (ms). */
  readonly at: number;
  readonly towers: ReadonlyMap<TowerId, TowerState>;
  readonly groups: ReadonlyMap<GroupId, GroupState>;
  readonly questions: ReadonlyMap<QuestionId, QuestionFacts>;
  /** Towers of which only a part was chosen or won, as they are shown for one choice (`signOfChoice`); `towers` are always the whole ones. */
  readonly parts?: { readonly sign: string; readonly views: ReadonlyMap<TowerId, PartView> };
}

/** The states of the layers of a world, as one word. After a restored backup two devices can reach the same number: the save itself is in it. */
export const stand = (layers: readonly { readonly library: LayerId; readonly world: { readonly version: number; readonly data: { readonly state: number; readonly stamp?: string } } }[]): string =>
  layers.map(({ library, world: { version, data } }) => `${library}@${data.state}.${data.stamp ?? version}`).join('+');

const nameOf = (world: LayerId, holder: string): string => `orbis-computed:${world.toLowerCase()}:${holder}`;

/* -- Packing ------------------------------------------------------------------------------------------------------- */

const NONE = 0xffffffff;
/** Whole seconds, rounded down: a date may show up to one second early, never late. Beyond the year 2106: the last second. */
const seconds = (ms: number | null): number => (ms === null || Number.isNaN(ms) ? NONE : Math.max(0, Math.min(NONE - 1, Math.floor(ms / 1000))));
const millis = (s: number): number | null => (s === NONE ? null : s * 1000);

/** The bytes of a column by their place in the number: the high ones hardly differ and pack to almost nothing. */
function planes(bytes: Uint8Array, width: number): Uint8Array {
  const n = bytes.length / width, out = new Uint8Array(bytes.length);
  for (let p = 0; p < width; p += 1) for (let i = 0; i < n; i += 1) out[p * n + i] = bytes[i * width + p]!;
  return out;
}
function together(bytes: Uint8Array, width: number): Uint8Array {
  const n = bytes.length / width, out = new Uint8Array(bytes.length);
  for (let p = 0; p < width; p += 1) for (let i = 0; i < n; i += 1) out[i * width + p] = bytes[p * n + i]!;
  return out;
}
const bytesOf = (a: Uint32Array | Float64Array | Int8Array): Uint8Array => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);

const CURVES = ['own', 'quick', 'slow'] as const;
const utf8 = new TextEncoder();

/** The head (JSON with its length before it), then the columns: levels, tower dates, group numbers, group dates. */
export async function pack(c: Computed): Promise<Uint8Array> {
  const towers = [...c.towers], groups = [...c.groups];
  const levels = Int8Array.from(towers, ([, s]) => s.level);
  const dates = Uint32Array.from(towers.length === 0 ? [] : (['repeat', 'warn', 'fall'] as const).flatMap((f) => towers.map(([, s]) => seconds(s[f]))));
  const numbers = Float64Array.from(CURVES.flatMap((k) => (['height', 'scale', 'start'] as const).flatMap((f) => groups.map(([, g]) => g[k][f]))));
  /* The dates of a group stay exact: later dates of its tower follow from them. */
  const until = Float64Array.from((['due', 'warn', 'gone'] as const).flatMap((f) => groups.map(([, g]) => g[f] ?? Number.NaN)));
  const { ids: towerIds, heads } = shortIds(towers.map(([id]) => id));
  const head = utf8.encode(JSON.stringify({
    v: KEPT_VERSION, ...(c.parts === undefined ? {} : { parts: { sign: c.parts.sign, views: [...c.parts.views] } }), stand: c.stand, mark: c.mark, wins: c.wins, silent: c.silent, past: c.past, at: c.at,
    pasts: groups.flatMap(([, g], i) => (g.past === undefined ? [] : [[i, ...g.past.flatMap((p) => [p.height, p.scale, p.start])]])), heads, towers: towerIds, ...packFacts(groups.map(([id]) => id), c.questions)
  }));
  const parts = [bytesOf(Uint32Array.of(head.length)), head, bytesOf(levels), planes(bytesOf(dates), 4), planes(bytesOf(numbers), 8), planes(bytesOf(until), 8)];
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return gzip(all);
}

/** Every name once: groups by their place in `names` (the ones with a state first), signs too. */
interface PackedFacts {
  readonly groups: number;
  readonly names: readonly string[];
  readonly signs: readonly string[];
  /** Question, sign, answers, direct groups, group and share alternately, mistakes. */
  readonly questions: readonly (readonly [QuestionId, number, string, readonly number[], readonly number[], readonly (readonly [string, Mistake['loss']])[]])[];
}
function packFacts(groups: readonly GroupId[], questions: Computed['questions']): PackedFacts {
  const table = (first: readonly string[]) => {
    const at = new Map(first.map((name, i) => [name, i]));
    return { at, of: (name: string): number => { let i = at.get(name); if (i === undefined) at.set(name, i = at.size); return i; } };
  };
  const names = table(groups), signs = table([]);
  const packed = [...questions].map(([id, q]) =>
    [id, signs.of(q.sign ?? ''), q.answered ?? '', q.direct.map(names.of), q.reach.flatMap((c) => [names.of(c.group), c.share]), q.mistakes.map((m) => [m.answer, m.loss] as const)] as const);
  return { groups: groups.length, names: [...names.at.keys()], signs: [...signs.at.keys()], questions: packed };
}
function unpackFacts(p: PackedFacts): Map<QuestionId, QuestionFacts> {
  return new Map(p.questions.map(([id, sign, answered, direct, reach, mistakes]): [QuestionId, QuestionFacts] => [id, {
    direct: direct.map((i) => p.names[i]!), mistakes: mistakes.map(([answer, loss]) => ({ answer, loss })),
    reach: Array.from({ length: reach.length / 2 }, (_, i) => ({ group: p.names[reach[2 * i]!]!, share: reach[2 * i + 1]! })), ...(p.signs[sign] === '' ? {} : { sign: p.signs[sign]! }), ...(answered === '' ? {} : { answered })
  }]));
}

/**
 * Tower ids as short as they get: the layers once (`heads`), then per tower the step from the number before it. The towers of a layer in
 * their order cost almost nothing.
 */
function shortIds(ids: readonly TowerId[]): { readonly heads: readonly string[]; readonly ids: readonly number[] } {
  const heads: string[] = [];
  const flat: number[] = [];
  let layer = -1, last = 0;
  for (const id of ids) {
    const cut = id.lastIndexOf(':'), head = id.slice(0, cut), n = Number(id.slice(cut + 1));
    let h = heads.indexOf(head);
    if (h < 0) { h = heads.length; heads.push(head); }
    /* A change of the layer is said as a step of zero, which no two towers of one layer have, and its place. */
    if (h !== layer) { flat.push(0, h); layer = h; last = 0; }
    flat.push(n - last);
    last = n;
  }
  return { heads, ids: flat };
}
function longIds(heads: readonly string[], flat: readonly number[]): TowerId[] {
  const out: TowerId[] = [];
  let layer = 0, last = 0;
  for (let i = 0; i < flat.length; i += 1) {
    if (flat[i] === 0) { i += 1; layer = flat[i]!; last = 0; continue; }
    last += flat[i]!;
    out.push(`${heads[layer]!}:${last}`);
  }
  return out;
}

export async function unpack(packed: Uint8Array): Promise<Computed | null> {
  const all = await gunzip(packed);
  if (all === null || all.length < 4) return null;
  try {
    const length = new DataView(all.buffer, all.byteOffset).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + length))) as { v: number; heads: string[]; towers: number[] } & Pick<Computed, 'stand' | 'mark' | 'wins' | 'silent' | 'past' | 'at'> & PackedFacts & { pasts?: [number, ...number[]][]; parts?: { sign: string; views: [TowerId, PartView][] } };
    if (head.v !== KEPT_VERSION) return null;
    const ids = longIds(head.heads, head.towers), n = ids.length, g = head.groups;
    let at = 4 + length;
    const next = (size: number): Uint8Array => { const part = all.slice(at, at + size); at += size; if (part.length !== size) throw new Error('short'); return part; };
    const levels = new Int8Array(next(n).buffer);
    const dates = new Uint32Array(together(next(n * 12), 4).buffer);
    const numbers = new Float64Array(together(next(g * 72), 8).buffer);
    const until = new Float64Array(together(next(g * 24), 8).buffer);
    const towers = new Map(ids.map((id, i): [TowerId, TowerState] => [id, { level: levels[i] as Level, repeat: millis(dates[i]!), warn: millis(dates[n + i]!), fall: millis(dates[2 * n + i]!) }]));
    const curve = (i: number, k: number): Curve => ({ height: numbers[k * 3 * g + i]!, scale: numbers[(k * 3 + 1) * g + i]!, start: numbers[(k * 3 + 2) * g + i]! });
    const date = (i: number, f: number): number | null => { const v = until[f * g + i]!; return Number.isNaN(v) ? null : v; };
    const pasts = new Map((head.pasts ?? []).map(([i, ...n]) => [i, Array.from({ length: n.length / 3 }, (_, k): Curve => ({ height: n[3 * k]!, scale: n[3 * k + 1]!, start: n[3 * k + 2]! }))]));
    const groups = new Map(head.names.slice(0, g).map((id, i): [GroupId, GroupState] => [id, { own: curve(i, 0), quick: curve(i, 1), slow: curve(i, 2), ...(pasts.has(i) ? { past: pasts.get(i)! } : {}), due: date(i, 0), warn: date(i, 1), gone: date(i, 2) }]));
    return {
      stand: head.stand, mark: head.mark, ...(head.wins === undefined ? {} : { wins: head.wins }), ...(head.silent === undefined ? {} : { silent: head.silent }), ...(head.past === undefined ? {} : { past: head.past }),
      ...(head.parts === undefined ? {} : { parts: { sign: head.parts.sign, views: new Map(head.parts.views) } }), at: head.at, towers, groups, questions: unpackFacts(head)
    };
  } catch {
    return null;
  }
}

/* -- On this device -------------------------------------------------------------------------------------------------- */

/** Without an account it lies beside the answers of this device, as open as they are: ids and numbers. */
const isLocal = (holder: string): boolean => holder.startsWith('l:');

/** `holder`: `holderKey` of the learner. Does nothing where nothing may be kept. */
export async function keepComputed(world: LayerId, holder: string, computed: Computed): Promise<void> {
  /* A visit leaves nothing here; it computes anew after a reload (`place.ts`). */
  if (holder.startsWith(`l:${VISIT_SIGN}`)) return;
  if (isLocal(holder)) { await idbPut('progress', nameOf(world, holder), await pack(computed)); return; }
  if (copiesOf() === null) return;
  await keepText(nameOf(world, holder), toBase64Url(await pack(computed)));
}

/**
 * What lies here for this state of the world — `null`: compute anew. Compare `mark` with the learner's: another one, answers are missing in it.
 * `standNow: null`: whatever state it was for, to show something at once; then everything has to be computed anew.
 */
export async function keptComputed(world: LayerId, holder: string, standNow: string | null): Promise<Computed | null> {
  const bytes = isLocal(holder) ? await idbGet<Uint8Array>('progress', nameOf(world, holder)) : await keptText(nameOf(world, holder)).then((text) => (text === null ? null : fromBase64Url(text)), () => null);
  if (!(bytes instanceof Uint8Array)) return null;
  const had = await unpack(bytes).catch(() => null);
  return isObject(had) && (standNow === null || had.stand === standNow) ? had : null;
}
