/**
 * TRANSFER INTO ORBIS — THE WAY FROM AN EARLIER WORLD INTO A LAYER, as it lies with the layer: a sealed file that every reader of the layer can
 * open. Written by `keep.ts`; read there and wherever a learner's progress comes along (`progress.ts`), without the rest of the transfer.
 */

import { toBase64Url } from '../../core/crypto';
import { isObject, str } from '../../core/jsonKit';
import type { LayerId, TowerId } from '../core/types';
import { readJson } from '../store/files';
import type { Layer } from '../store/layer';
import type { Print } from './map';
import { wayOf } from './memory';

/** Where the things of an earlier world stand in a layer. By old id. */
export interface Origin {
  readonly v: 1;
  /** The earlier collection. */
  readonly from: LayerId;
  readonly at: string;
  /** Only complete towers were taken along: a later comparison asks the same way. */
  readonly complete: boolean;
  /** Only what came along stands here, in every list: nothing about what stayed behind. */
  readonly towers: Readonly<Record<string, TowerId>>;
  /** By `<old tower>/<name of the group>`, a question without a group by `<old tower>/~<question>`. */
  readonly groups: Readonly<Record<string, string>>;
  readonly questions: Readonly<Record<string, string>>;
  /** `<tower id>/<number of the slide>` */
  readonly slides: Readonly<Record<string, readonly string[]>>;
  readonly refs: Readonly<Record<string, string>>;
  readonly prints: Readonly<Record<string, Print>>;
}
/** The way for learners (`WorldEntry.came`): ids, and the keys of the groups only as marks, so that no old name can be read there. */
export interface Way { readonly v: 1; readonly from: LayerId; readonly at: string; readonly towers: Origin['towers']; readonly questions: Origin['questions']; readonly marks: Readonly<Record<string, string>> }
const markOf = async (from: LayerId, key: string): Promise<string> =>
  toBase64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${from.toLowerCase()}\n${key}`))).slice(0, 16));
export async function wayFrom(origin: Origin): Promise<Way> {
  const marks = await Promise.all(Object.entries(origin.groups).map(async ([key, group]) => [await markOf(origin.from, key), group] as const));
  return { v: 1, from: origin.from, at: origin.at, towers: origin.towers, questions: origin.questions, marks: Object.fromEntries(marks) };
}
/** Whoever can open the earlier world knows its keys: then the marks say where they went. */
export async function unmarked(origin: OriginRead, keys: Iterable<string>): Promise<OriginRead> {
  const { marks } = origin;
  if (marks === undefined) return origin;
  const found = await Promise.all([...keys].map(async (key) => [key, marks[await markOf(origin.from, key)]] as const));
  return { ...origin, groups: Object.fromEntries(found.filter((x): x is readonly [string, string] => x[1] !== undefined)) };
}
/** With the layer it was read from: it leads only there. */
export interface OriginRead extends Origin { readonly library: LayerId; readonly marks?: Way['marks'] }

const texts = (v: unknown): Record<string, string> => (isObject(v) ? Object.fromEntries(Object.entries(v).filter((x): x is [string, string] => typeof x[1] === 'string')) : {});
function readOriginFile(v: unknown): Origin & Pick<OriginRead, 'marks'> | null {
  if (!isObject(v) || str(v.from) === '') return null;
  const lists = isObject(v.slides) ? Object.fromEntries(Object.entries(v.slides).map(([k, x]) => [k, Array.isArray(x) ? x.filter((y): y is string => typeof y === 'string') : []])) : {};
  const prints = isObject(v.prints) ? Object.fromEntries(Object.entries(v.prints).filter((x): x is [string, Record<string, unknown>] => isObject(x[1])).map(([k, x]): [string, Print] => [k, { kind: x.kind === 'tower' ? 'tower' : 'question', name: str(x.name), sign: str(x.sign) }])) : {};
  return { v: 1, from: str(v.from), at: str(v.at), complete: v.complete === true, towers: texts(v.towers), groups: texts(v.groups), questions: texts(v.questions), slides: lists, refs: texts(v.refs), prints, ...(isObject(v.marks) ? { marks: texts(v.marks) } : {}) };
}

/** The way from old to new of a layer that came out of an earlier world — `null`: it did not, or it cannot be read now. */
export async function originOf(layer: Layer): Promise<OriginRead | null> {
  const way = wayOf(layer);
  if (way === null) return null;
  const got = await readJson(layer.access, way.ref, readOriginFile, way.epoch);
  return 'fault' in got || got.value.from.toLowerCase() !== way.from.toLowerCase() ? null : { ...got.value, library: layer.library };
}
