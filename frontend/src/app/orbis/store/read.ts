/**
 * ORBIS STORE — THE INDEX ENTRIES, READ TOLERANTLY (types: `content/content.ts`). Unknown fields stay out, a missing one gets its
 * default, a part that says nothing usable is left out and named (`miss`), an entry without its core is `null`. Nothing throws.
 */

import { readAreaSpacing } from '../../cogita/spacing';
import { isObject } from '../../core/jsonKit';
import type { ChunkEntry, Circle, FileRef, ImportEntry, RegionEntry, TownHead, Words, WorldEntry } from '../content/content';

/** Says which part was left out. */
export type Miss = (part: string) => void;

export const text = (v: unknown): string => (typeof v === 'string' ? v : '');
export const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const count = (v: unknown, fallback = 0): number => (finite(v) && v >= 0 ? Math.floor(v) : fallback);
export const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x !== '') : []);

export function words(v: unknown): Words {
  if (!isObject(v)) return text(v);
  return Object.fromEntries(Object.entries(v).filter((one): one is [string, string] => typeof one[1] === 'string'));
}

/** Every usable item of a list; the others are named by their place. */
export function items<X>(v: unknown, part: string, miss: Miss, read: (raw: Record<string, unknown>, miss: Miss) => X | null): X[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) { miss(part); return []; }
  const out: X[] = [];
  v.forEach((raw, at) => {
    const one = isObject(raw) ? read(raw, (inner) => miss(`${part}[${at}].${inner}`)) : null;
    if (one === null) miss(`${part}[${at}]`); else out.push(one);
  });
  return out;
}

export function fileRef(v: unknown): FileRef | null {
  return isObject(v) && typeof v.file === 'string' && v.file !== '' && typeof v.hash === 'string' && v.hash !== '' ? { file: v.file, hash: v.hash, bytes: count(v.bytes) } : null;
}

const circle = (raw: Record<string, unknown>): Circle | null => (finite(raw.x) && finite(raw.y) && finite(raw.r) && raw.r > 0 ? { x: raw.x, y: raw.y, r: raw.r } : null);

/** Places of houses; half of them would be worse than none. */
function townHead(v: unknown, miss: Miss): TownHead | null {
  if (!isObject(v) || !finite(v.level) || !finite(v.scale) || v.scale <= 0) return null;
  let whole = true; const parts = items(v.parts, 'town', (part) => { whole = false; miss(part); }, fileRef);
  return whole && parts.length > 0 ? { level: count(v.level, 1), variant: count(v.variant), scale: v.scale, seat: text(v.seat), at: text(v.at), parts } : null;
}

export function readWorld(d: Record<string, unknown>, miss: Miss): WorldEntry | null {
  if (text(d.handle) === '' || !finite(d.state)) return null;
  const next = isObject(d.next) ? d.next : {};
  if (!finite(next.tower) || !finite(next.region) || !finite(next.inner)) return null;
  const base = isObject(d.base) && text(d.base.library) !== '' ? { library: text(d.base.library), state: count(d.base.state), ...(isObject(d.base.on) ? { on: Object.fromEntries(Object.entries(d.base.on).filter((e): e is [string, number] => finite(e[1]))) } : {}) } : undefined;
  if (d.base != null && base === undefined) return null;
  const town = d.town == null ? null : townHead(d.town, miss), was = town === null || !isObject(d.town) || d.town.was == null ? null : townHead(d.town.was, miss);
  const spacing = readAreaSpacing(d.spacing), came = isObject(d.came) && text(d.came.from) !== '' ? fileRef(d.came) : null;
  return {
    v: 1, handle: text(d.handle), title: words(d.title), language: text(d.language), audience: text(d.audience), viewpoint: text(d.viewpoint),
    ...(base === undefined ? {} : { base }),
    shelves: items(d.shelves, 'shelves', miss, (s) => (text(s.name) !== '' && text(s.library) !== '' && (s.part === 'lexicon' || s.part === 'bibliotheca')
      ? { name: text(s.name), library: text(s.library), part: s.part } : null)),
    ...(spacing === undefined ? {} : { spacing }), ...(finite(d.cityLevel) && Number.isInteger(d.cityLevel) && d.cityLevel >= 1 && d.cityLevel <= 9 ? { cityLevel: d.cityLevel } : {}), ...(town === null ? {} : { town: { ...town, ...(was === null ? {} : { was }) } }), state: count(d.state), next: { tower: count(next.tower, 1), region: count(next.region, 1), inner: count(next.inner, 1) },
    ...(finite(d.restored) ? { restored: d.restored } : {}), ...(finite(d.lost) ? { lost: d.lost } : {}), ...(text(d.stamp) === '' ? {} : { stamp: text(d.stamp) }),
    ...(came === null ? {} : { came: { ...came, from: text((d.came as Record<string, unknown>).from) } })
  };
}

export function readRegion(d: Record<string, unknown>, miss: Miss): RegionEntry | null {
  const own = isObject(d.own) && finite(d.own.n) ? d.own : null;
  const over = isObject(d.over) && text(d.over.region) !== '' ? { region: text(d.over.region), ...(d.over.land == null ? {} : { land: items(d.over.land, 'land', miss, circle) }) } : null;
  if ((own === null) === (over === null)) return null;
  const packs = items(d.packs, 'packs', miss, (raw) => { const ref = fileRef(raw); return ref === null ? null : { ...ref, towers: strings(raw.towers) }; });
  const reach = d.reach == null ? null : fileRef(d.reach);
  if (d.reach != null && reach === null) miss('reach');
  return {
    v: 1,
    ...(own === null ? {} : {
      own: {
        n: count(own.n), name: text(own.name), parent: text(own.parent) === '' ? null : text(own.parent), order: finite(own.order) ? own.order : 0,
        title: words(own.title), question: words(own.question), land: items(own.land, 'land', miss, circle), chunk: text(own.chunk)
      }
    }),
    ...(over === null ? {} : { over }),
    towers: count(d.towers), packs, ...(reach === null ? {} : { reach }), uses: strings(d.uses)
  };
}

export function readChunk(d: Record<string, unknown>): ChunkEntry | null {
  const ref = fileRef(d);
  return ref === null ? null : { v: 1, ...ref, regions: strings(d.regions), towers: count(d.towers) };
}

/** An entry as it stood before an import. `version`: which version that was (to bring back one that was removed). */
export interface Before { readonly id: string; readonly kind: string; readonly data: unknown; readonly version?: number }
/**
 * What the store writes under `orbis-import`: the `ImportEntry` of `content.ts`, and for a large import the entries of before in a sealed
 * file (`rest`) instead of `before`: the index of 100,000 towers would not fit into one entry.
 */
export interface StoredImport extends ImportEntry { readonly before: readonly Before[]; readonly rest?: FileRef }

export const readBefore = (v: unknown, miss: Miss): Before[] => items(v, 'before', miss, (raw) => (text(raw.id) === '' || text(raw.kind) === '' ? null
  : { id: text(raw.id), kind: text(raw.kind), data: raw.data ?? null, ...(finite(raw.version) ? { version: raw.version } : {}) }));

export function readImport(d: Record<string, unknown>, miss: Miss): StoredImport | null {
  if (!finite(d.from) || !finite(d.to)) return null;
  const rest = d.rest == null ? null : fileRef(d.rest);
  if (d.rest != null && rest === null) return null;
  return { v: 1, at: text(d.at), what: text(d.what), from: d.from, to: d.to, before: readBefore(d.before, miss), files: strings(d.files), ...(rest === null ? {} : { rest }) };
}

/** Every file that stored data names with its hash, wherever it stands in it. `texts`: no sounds and pictures (they say their `mime`). */
export function refsIn(data: unknown, out: Map<string, FileRef> = new Map(), texts = false): Map<string, FileRef> {
  if (Array.isArray(data)) for (const one of data) refsIn(one, out, texts);
  else if (isObject(data)) {
    const ref = fileRef(data);
    if (ref !== null && !(texts && typeof data.mime === 'string')) out.set(ref.file, ref);
    for (const one of Object.values(data)) if (typeof one === 'object' && one !== null) refsIn(one, out, texts);
  }
  return out;
}
