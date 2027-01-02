/** ORBIS STORE — THE CONTENT FILES, READ TOLERANTLY, with the same rules as the entries (`read.ts`): skeleton, pack, reach. */

import { isObject } from '../../core/jsonKit';
import { readInnerId, readTowerId } from '../core/ids';
import type {
  BridgeContent, EntranceContent, GroupContent, PackFile, PictureContent, QuestionContent, ReachFile, Saying, SkeletonFile, SkeletonRow, Slide, Sound, TowerContent
} from '../content/content';
import { count, finite, items, strings, text, words, type Miss } from './read';

type Raw = Record<string, unknown>;

function row(raw: Raw): SkeletonRow | null {
  if (typeof raw.id !== 'string' || readTowerId(raw.id) === null || !finite(raw.x) || !finite(raw.y) || !Array.isArray(raw.ways)) return null;
  const ways = raw.ways.filter((w): w is [number, ...string[]] => Array.isArray(w) && finite(w[0]) && w.slice(1).every((x) => typeof x === 'string'));
  if (ways.length !== raw.ways.length) return null;
  return {
    id: raw.id, name: text(raw.name), title: words(raw.title), ways, groups: Array.isArray(raw.groups) ? raw.groups.filter(finite) : [],
    x: raw.x, y: raw.y, height: count(raw.height), minutes: finite(raw.minutes) ? raw.minutes : 0
  };
}

export function readSkeleton(d: unknown, miss: Miss): SkeletonFile | null {
  if (!isObject(d) || !isObject(d.regions)) return null;
  return { v: 1, regions: Object.fromEntries(Object.entries(d.regions).map(([region, rows]) => [region, items(rows, region, miss, row)])) };
}

/** A sentence without words says nothing; what it touches is looked up when it is shown. */
function saying(raw: unknown): Saying[] {
  if (!isObject(raw) || raw.text == null) return [];
  const things = (key: string): Record<string, readonly string[]> => { const list = strings(raw[key]); return list.length === 0 ? {} : { [key]: list }; };
  return [{ text: words(raw.text), ...things('show'), ...things('hide'), ...things('back'), ...things('highlight'), ...(raw.above === true || finite(raw.above) ? { above: raw.above } : {}) } as Saying];
}
const picture = (raw: Raw): PictureContent | null => (finite(raw.n) && text(raw.name) !== '' && isObject(raw.board) ? { n: raw.n, name: text(raw.name), board: raw.board } : null);

function sound(raw: unknown): Sound | null {
  if (!isObject(raw) || (text(raw.package) === '' && text(raw.file) === '')) return null;
  return { package: text(raw.package), mime: text(raw.mime), ...(text(raw.file) === '' ? {} : { file: text(raw.file), hash: text(raw.hash), bytes: count(raw.bytes) }), ...(raw.words == null ? {} : { words: words(raw.words) }) };
}

function slide(raw: Raw): Slide | null {
  if (!finite(raw.n)) return null;
  const image = isObject(raw.image) && text(raw.image.file) !== '' ? { file: text(raw.image.file), mime: text(raw.image.mime), alt: words(raw.image.alt), ...(text(raw.image.hash) === '' ? {} : { hash: text(raw.image.hash) }) } : null;
  const heard = sound(raw.audio);
  const its = strings(raw.groups).filter(isGroup), says = Array.isArray(raw.says) ? raw.says.flatMap(saying) : [];
  const shows = text(raw.picture) !== '' ? text(raw.picture) : isObject(raw.picture) && isObject(raw.picture.board) ? { board: raw.picture.board } : null;
  return { n: raw.n, name: text(raw.name), text: words(raw.text), ...(its.length === 0 ? {} : { groups: its }), ...(raw.drawing == null ? {} : { drawing: raw.drawing }), ...(image === null ? {} : { image }), ...(heard === null ? {} : { audio: heard }), ...(says.length === 0 ? {} : { says }), ...(shows === null ? {} : { picture: shows }) };
}
const slides = (raw: Raw, miss: Miss): Slide[] => items(raw.slides, 'slides', miss, slide);
const entrance = (raw: Raw, miss: Miss): EntranceContent | null => (finite(raw.n)
  ? { n: raw.n, name: text(raw.name), ...(raw.title == null ? {} : { title: words(raw.title) }), needs: strings(raw.needs), slides: slides(raw, miss) } : null);
const group = (raw: Raw): GroupContent | null => (finite(raw.n) ? { n: raw.n, name: text(raw.name), title: words(raw.title) } : null);
const bridge = (raw: Raw, miss: Miss): BridgeContent | null => (finite(raw.n) && text(raw.to) !== '' ? { n: raw.n, name: text(raw.name), to: text(raw.to), slides: slides(raw, miss) } : null);

const isGroup = (id: string): boolean => readInnerId(id)?.kind === 'group';
/** `[group, share]` pairs with a usable share. */
function pairs(v: unknown, part: string, miss: Miss): (readonly [string, number])[] {
  if (v == null) return [];
  if (!Array.isArray(v)) { miss(part); return []; }
  return v.flatMap((one: unknown, at): (readonly [string, number])[] => {
    if (Array.isArray(one) && typeof one[0] === 'string' && isGroup(one[0]) && finite(one[1]) && one[1] > 0) return [[one[0], Math.min(1, one[1])]];
    miss(`${part}[${at}]`);
    return [];
  });
}
const losses = (v: unknown): Record<string, number> =>
  Object.fromEntries(Object.entries(isObject(v) ? v : {}).filter((one): one is [string, number] => finite(one[1])).map(([id, loss]) => [id, Math.max(0, Math.min(1, loss))]));

function question(raw: Raw, miss: Miss): QuestionContent | null {
  const direct = strings(raw.direct).filter(isGroup);
  if (!finite(raw.n) || direct.length === 0 || !isObject(raw.ask)) return null;
  const heard = sound(raw.audio);
  return {
    n: raw.n, name: text(raw.name), direct, covers: pairs(raw.covers, 'covers', miss),
    mistakes: items(raw.mistakes, 'mistakes', miss, (m) => (typeof m.answer === 'string' ? { answer: m.answer, loss: losses(m.loss) } : null)), ask: raw.ask,
    ...(heard === null ? {} : { audio: { ...heard, ...(isObject(raw.audio) && raw.audio.aloud === true ? { aloud: true as const } : {}) } })
  };
}

function tower(raw: Raw, miss: Miss): TowerContent | null {
  if (typeof raw.id !== 'string' || readTowerId(raw.id) === null) return null;
  const at = (part: string): void => miss(`${raw.id as string}.${part}`);
  const rests = items(raw.rests, 'rests', at, (r) => (text(r.on) === '' ? null
    : { on: text(r.on), ...(text(r.place) === '' ? {} : { place: text(r.place) }), ...(text(r.role) === '' ? {} : { role: text(r.role) }) }));
  const pictures = items(raw.pictures, 'pictures', at, picture);
  const parts = {
    slides: slides(raw, at), entrances: items(raw.entrances, 'entrances', at, entrance), groups: items(raw.groups, 'groups', at, group),
    questions: items(raw.questions, 'questions', at, question), bridges: items(raw.bridges, 'bridges', at, bridge)
  };
  return {
    id: raw.id, ...(text(raw.name) === '' ? {} : { name: text(raw.name) }), ...(raw.title == null ? {} : { title: words(raw.title) }), ...parts, ...(pictures.length === 0 ? {} : { pictures }),
    ...(rests.length === 0 ? {} : { rests })
  };
}

export const readPack = (d: unknown, miss: Miss): PackFile | null => (isObject(d) && Array.isArray(d.towers) ? { v: 1, towers: items(d.towers, 'towers', miss, tower) } : null);

export function readReach(d: unknown, miss: Miss): ReachFile | null {
  if (!isObject(d) || !isObject(d.reach) || !isObject(d.common)) return null;
  const lists = (v: Raw, part: string) => Object.fromEntries(Object.entries(v).map(([id, list]) => [id, pairs(list, `${part}.${id}`, miss)]));
  const heights = isObject(d.heights) ? Object.fromEntries(Object.entries(d.heights).filter((one): one is [string, number] => finite(one[1]))) : null;
  return { v: 1, reach: lists(d.reach, 'reach'), common: lists(d.common, 'common'), ...(heights === null ? {} : { heights }) };
}
