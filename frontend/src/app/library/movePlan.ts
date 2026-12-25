/**
 * 2026-12-25 — MOVING OUTWARDS AND INWARDS (order „Circles", package 4): replaces publishing by copy.
 *
 * <code>
 *   outwards   „make public": the original moves into the chosen wider circle and keeps its id (every link holds). What may
 *              not go along — private work, fields that never leave (PUBLIC_FIELDS), unchecked AI changes, proposed items —
 *              becomes this circle's addition to it, written before the move (`planMoveOut`)
 *   refused    rights travel: a quoted text, a withheld citation, a liturgical text of an edition that may not be shared
 *              never enter a circle others read; the refusal says why and offers the open place
 *   inwards    the way back: the original moves into the narrower circle; that circle's addition is joined into it again
 *              (`planMoveIn`). Whoever read it in the wider circle may have read or stored it — the preview says so
 *   history    the service keeps the earlier versions with the collection they were written in (0158): nothing goes along
 * </code>
 *
 * Pure — `scripts/app-circles-check.mjs`.
 */

import { ADDITION_KIND, additionData, PRIVATE_WORK } from './additions';
import { itemsOf, isWithheld, str, type EntryData, type LibEntry } from './libraryKinds';
import { PUBLIC_FIELDS } from '../scriptorium/sermons/publish';
import { ITEM_LISTS, uncheckedOf } from '../scriptorium/sermons/proposals';
import { mayPublish } from '../scriptorium/sermons/textFacts';

export type Refusal = 'quoted' | 'privateEdition';

export interface MoveOutPlan {
  /** The entry as it arrives in the wider circle. */
  readonly keep: EntryData;
  /** What stays behind as the addition of the circle it comes from. */
  readonly fields: Readonly<Record<string, unknown>>;
  readonly items: Readonly<Record<string, readonly unknown[]>>;
  /** The names of what stays behind (fields and lists), for the preview. */
  readonly behind: readonly string[];
  readonly refused: Refusal | null;
}

const empty = (v: unknown): boolean => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
/** Marks of the app that travel with the entry whatever the table says (aliases of old keys, the kind's version). */
const APP_FIELD = /^_/;
const AI_MARKS = ['aiUnchecked', 'aiFields'];

/** A liturgical edition that may not be shared (`permitted_usage` without `share`). */
const privateEdition = (data: EntryData | undefined): boolean =>
  data !== undefined && str(data, 'entity_type') === 'text_edition' && !(Array.isArray(data.permitted_usage) && data.permitted_usage.includes('share'));

/** Why this entry may not enter a circle others read — or null. `editionOf`: a liturgical edition by its id in the data. */
export function refusalOf(entry: Pick<LibEntry, 'kind' | 'data'>, editionOf: (id: string) => EntryData | undefined = () => undefined): Refusal | null {
  if (entry.kind === 'text' && !mayPublish(entry.data)) return 'quoted';
  if (isWithheld(entry as LibEntry)) return 'quoted';
  if (privateEdition(entry.data)) return 'privateEdition';
  const edition = str(entry.data, 'edition_id');
  if (edition !== '' && privateEdition(editionOf(edition))) return 'privateEdition';
  return null;
}

/** What goes along into the wider circle and what stays behind. */
export function planMoveOut(entry: Pick<LibEntry, 'kind' | 'data'>, editionOf?: (id: string) => EntryData | undefined): MoveOutPlan {
  const allowed = PUBLIC_FIELDS[entry.kind];
  const privateWork = new Set(PRIVATE_WORK[entry.kind] ?? []);
  const unchecked = uncheckedOf(entry.kind, entry.data);
  const open = new Set(unchecked.fields);
  const lists = new Set(ITEM_LISTS[entry.kind] ?? []);
  const keep: EntryData = {};
  const fields: Record<string, unknown> = {};
  const items: Record<string, unknown[]> = {};
  for (const [key, value] of Object.entries(entry.data)) {
    if (empty(value)) continue;
    if (APP_FIELD.test(key)) { keep[key] = value; continue; }
    if (AI_MARKS.includes(key)) { if (open.size > 0) fields[key] = value; continue; }
    const goes = !privateWork.has(key) && !open.has(key) && (allowed === undefined || allowed.includes(key));
    if (!goes) {
      if (Array.isArray(value)) items[key] = value; else fields[key] = value;
      continue;
    }
    if (lists.has(key) && Array.isArray(value)) {
      const list = itemsOf(entry.data, key);
      const out = list.filter((i) => str(i, 'proposed') !== 'yes');
      const stay = list.filter((i) => str(i, 'proposed') === 'yes');
      if (out.length > 0) keep[key] = out;
      if (stay.length > 0) items[key] = stay;
      continue;
    }
    keep[key] = value;
  }
  const behind = [...new Set([...Object.keys(fields).filter((k) => !AI_MARKS.includes(k)), ...Object.keys(items)])].sort();
  return { keep, fields, items, behind, refused: refusalOf(entry, editionOf) };
}

/** The addition the circle it comes from keeps (its earlier addition to the same thing joined in). */
export function behindAddition(thingId: string, plan: Pick<MoveOutPlan, 'fields' | 'items'>, had?: EntryData): EntryData {
  const record = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : {});
  const items: Record<string, unknown[]> = {};
  for (const [k, v] of Object.entries(record(had?.items))) items[k] = Array.isArray(v) ? [...v] : [];
  for (const [k, v] of Object.entries(plan.items)) items[k] = [...(items[k] ?? []), ...v];
  return additionData(thingId, { fields: { ...record(had?.fields), ...plan.fields }, items, fill: record(had?.fill), note: had === undefined ? undefined : str(had, 'note') });
}

export interface MoveInPlan {
  /** The entry as it arrives in the narrower circle: its data with that circle's addition joined in. */
  readonly data: EntryData;
  /** The addition that is joined in (removed in the same step), if any. */
  readonly joined: string | null;
  /** Fillings of open places that stay in the addition's place (the words are put back where the place stands). */
  readonly filled: number;
}

/**
 * THE WAY BACK: the narrower circle's addition goes into the entry again — fields the entry lacks, list items after its own,
 * fillings back at their place (the open place is replaced by its words), the note as `note` if the entry has none.
 */
export function planMoveIn(entry: Pick<LibEntry, 'kind' | 'data'>, addition?: Pick<LibEntry, 'id' | 'kind' | 'data'>): MoveInPlan {
  if (addition === undefined || addition.kind !== ADDITION_KIND) return { data: entry.data, joined: null, filled: 0 };
  const record = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : {});
  const data: EntryData = { ...entry.data };
  for (const [k, v] of Object.entries(record(addition.data.fields))) if (empty(data[k])) data[k] = v;
  for (const [k, v] of Object.entries(record(addition.data.items))) if (Array.isArray(v) && v.length > 0) data[k] = [...(Array.isArray(data[k]) ? data[k] as unknown[] : []), ...v];
  let filled = 0;
  for (const [name, value] of Object.entries(record(addition.data.fill))) {
    if (typeof value !== 'string') continue;
    for (const [k, v] of Object.entries(data)) {
      if (typeof v !== 'string') continue;
      const next = putBack(v, name, value);
      if (next !== v) { data[k] = next; filled++; break; }
    }
  }
  return { data, joined: addition.id, filled };
}

/** The named open place in markup replaced by its words (unchanged when the place is not there). */
export function putBack(markup: string, name: string, words: string): string {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const block = new RegExp(`(^|\\n)::: *(?:pominięte|pominiete|omitted|ausgelassen)\\b[^\\n]*\\b(?:miejsce|place|ort)="${esc}"[^\\n]*\\n(?:[\\s\\S]*?\\n)?:::[ \\t]*(?=\\n|$)`, 'i'); // i18n-ignore — markup words
  return block.test(markup) ? markup.replace(block, (_m, lead: string) => `${lead}${words.trim()}`) : markup;
}

/**
 * LEAVE THE LINK OUT: the fields of `keep` that name one of `ids` (a ref, a list of refs, list items naming it) stay behind with
 * the addition — a wider circle never saves an id of a narrower one. Links inside the words (markup) cannot be cut out: they
 * are returned in `inWords` for the preview (make an open place, or move the target along).
 */
export function leaveLinksOut(plan: MoveOutPlan, ids: readonly string[]): MoveOutPlan & { readonly inWords: readonly string[] } {
  const gone = new Set(ids.map((id) => id.toLowerCase()));
  const names = (v: unknown): boolean => typeof v === 'string' && gone.has(v.toLowerCase());
  const holds = (v: unknown): boolean => names(v) || (typeof v === 'object' && v !== null && Object.values(v as Record<string, unknown>).some(names));
  const keep: EntryData = { ...plan.keep };
  const fields: Record<string, unknown> = { ...plan.fields };
  const items: Record<string, unknown[]> = Object.fromEntries(Object.entries(plan.items).map(([k, v]) => [k, [...v]]));
  const inWords = new Set<string>();
  for (const [key, value] of Object.entries(plan.keep)) {
    if (names(value)) { fields[key] = value; delete keep[key]; continue; }
    if (Array.isArray(value)) {
      const out = value.filter((v) => !holds(v));
      if (out.length === value.length) continue;
      items[key] = [...(items[key] ?? []), ...value.filter(holds)];
      if (out.length > 0) keep[key] = out; else delete keep[key];
      continue;
    }
    if (typeof value === 'string') for (const id of gone) if (value.toLowerCase().includes(id)) inWords.add(key);
  }
  const behind = [...new Set([...plan.behind, ...Object.keys(fields).filter((k) => !AI_MARKS.includes(k)), ...Object.keys(items)])].sort();
  return { ...plan, keep, fields, items, behind, inWords: [...inWords].sort() };
}
