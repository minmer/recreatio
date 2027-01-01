/**
 * VERSIONS — WHAT THE PAGE WRITES. Only entries of the two own kinds: a quotation, a text of Liturgia or an own text is never changed from here.
 * Something that is said about one of them (a division, a second place, "a version of the same text") stands in a version that points at it.
 */
import type { SaveInput } from '../libraryStore';
import { newId } from '../../core/ids';
import { ids, str, type EntryData, type LibEntry } from '../libraryKinds';
import { freeId } from './repair';
import { readPlaces, TEXTWORK_KIND, WORDING_KIND, type Version, type VPlace } from './version';
import type { Division } from './types';

/** The stored form of a version that says something about `v`: its own entry when `mine`, else a new one that points at it. */
export function entryFor(v: Version, mine: boolean): SaveInput {
  if (mine && v.entry?.kind === WORDING_KIND) return { id: v.entry.id, kind: WORDING_KIND, ...(v.entry.key === undefined ? {} : { key: v.entry.key }), data: v.entry.data };
  const from = v.origin === 'passage' || v.entry === undefined ? v.carrier : v.from !== undefined && v.from.in === 'source' ? v.from : v.carrier;
  return { id: newId(), kind: WORDING_KIND, data: { ...(v.title === '' ? {} : { title: v.title }), ...(v.lang === '' ? {} : { lang: v.lang }), ...(v.of.length === 0 ? {} : { of: v.of }), from } };
}
const placeData = (p: VPlace): EntryData => ({ ...p, ...(p.asPrinted === true ? { asPrinted: 'yes' } : {}) });
const withData = (input: SaveInput, more: EntryData): SaveInput => ({ ...input, data: { ...input.data, ...more } });

export const withDivision = (input: SaveInput, division: Division): SaveInput => {
  const had = (Array.isArray(input.data.divisions) ? input.data.divisions : []) as Division[], i = had.findIndex((d) => d.id === division.id);
  return withData(input, { divisions: i < 0 ? [...had, division] : had.map((d, k) => (k === i ? division : d)) });
};
export const withoutDivision = (input: SaveInput, id: string): SaveInput => withData(input, { divisions: ((Array.isArray(input.data.divisions) ? input.data.divisions : []) as Division[]).filter((d) => d.id !== id) });
/** One more place; `id` '' for a new one, else the place with this id is replaced. */
export function withPlace(input: SaveInput, place: VPlace): SaveInput {
  const had = readPlaces(input.data), id = place.id === '' ? freeId(had.map((p) => p.id)) : place.id, next = { ...place, id };
  return withData(input, { places: (had.some((p) => p.id === id) ? had.map((p) => (p.id === id ? next : p)) : [...had, next]).map(placeData) });
}

/** Two versions of the same text: both name the text they are versions of; if neither has one, it is made. */
export function joined(a: { readonly version: Version; readonly input: SaveInput }, b: { readonly version: Version; readonly input: SaveInput }, title: string): SaveInput[] {
  const of = a.version.of[0] ?? b.version.of[0] ?? newId(), fresh = a.version.of[0] === undefined && b.version.of[0] === undefined;
  const name = (one: typeof a): SaveInput[] => (one.version.of.includes(of) ? [] : [withData(one.input, { of: [...ids(one.input.data, 'of'), of] })]);
  return [...(fresh ? [{ id: of, kind: TEXTWORK_KIND, data: { title } }] : []), ...name(a), ...name(b)];
}
export const titleOf = (e: LibEntry): string => str(e.data, 'title');
