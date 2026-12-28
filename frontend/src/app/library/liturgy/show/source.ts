/**
 * 2026-12-27 — WHAT GOES ON THE SCREEN AND FROM WHERE (documentation/LITURGY.md): a text or an hour as a `ShowDoc`, and beside it which editions its
 * words come from. „Together" asks these editions whether they may be shown live; the document itself names none of them.
 */
import type { Composition } from '../compose';
import { indexOf, resolveText } from '../resources';
import type { LitEntity, ResourceType, TextResource } from '../schema';
import { t } from '../../../core/i18n';
import { slotTitle } from '../slotTitle';
import { partOfText, partsOfHour, type ShowDoc, type ShowPart } from './steps';

/** Words of one edition of one collection, or (no `edition`) a text of the reader's own: an entry of a collection where they write. */
export interface From { readonly libraryId: string; readonly edition?: string; readonly entry?: string }
/** 2026-12-28 — where the sheet music of a part is looked for (`sheets.ts`): from its words, from a piece, or this one score. */
export interface MusicAt { readonly part: number; readonly libraryId: string; readonly text?: string; readonly piece?: string; readonly score?: string }
export interface ShowSource { readonly doc: ShowDoc; readonly from: readonly From[]; readonly music?: readonly MusicAt[] }

const short = (language: string): string => language.split('-')[0];
const lookIn = (index: ReadonlyMap<string, LitEntity>) => (id: string): TextResource | undefined => { const e = index.get(id); return e?.entity_type === 'text_resource' ? e : undefined; };
/** Every text one text brings with it (its doxology is not among them: the view of a text does not show it). */
export function editionsOf(r: TextResource, index: ReadonlyMap<string, LitEntity>): string[] {
  const others = [r.response_ref, ...(r.performance ?? []).map((s) => s.resource)].flatMap((id) => { const e = id === undefined ? undefined : index.get(id); return e?.entity_type === 'text_resource' ? [e.edition_id] : []; });
  return [...new Set([r.edition_id, ...others])];
}
export function partOf(id: string, index: ReadonlyMap<string, LitEntity>, more: { stanzas?: readonly string[]; number?: string; title?: string } = {}): { part: ShowPart; editions: string[]; resource: TextResource } | null {
  const found = resolveText(id, index);
  if (found === null) return null;
  const passage = found.passage;
  const part = partOfText(found.resource, { look: lookIn(index), ...(passage === undefined ? {} : { units: found.units, title: more.title ?? passage.title }), ...more });
  return { part, editions: editionsOf(found.resource, index), resource: found.resource };
}
export function sourceOfText(id: string, entities: readonly LitEntity[], libraryId: string): ShowSource | null {
  const one = partOf(id, indexOf(entities));
  return one === null ? null : { doc: { v: 1, title: one.part.title, language: short(one.resource.language), parts: [one.part] }, from: one.editions.map((edition) => ({ libraryId, edition })), music: [{ part: 0, libraryId, text: one.resource.id }] };
}
export const hourTitle = (c: Composition): string => `${t(`liturgy.hours.${c.hour}`)} · ${c.day.selected.title}`;
export function partsOf(c: Composition, entities: readonly LitEntity[]): { parts: ShowPart[]; editions: string[]; language: string; /** The texts of each part: their sheet music. */ texts: readonly (readonly string[])[] } {
  const index = indexOf(entities), types = (id: string): ResourceType | undefined => lookIn(index)(id)?.resource_type;
  const shown = c.slots.flatMap((s) => s.parts.map((p) => lookIn(index)(p.resourceId))).filter((r): r is TextResource => r !== undefined);
  const made = c.slots.flatMap((s) => partsOfHour({ ...c, slots: [s] }, types).map((part) => ({ part, texts: [...new Set(s.parts.map((p) => p.resourceId))] })));
  return { parts: made.map((m) => m.part), texts: made.map((m) => m.texts), editions: [...new Set(shown.flatMap((r) => editionsOf(r, index)))], language: shown[0]?.language ?? '' };
}
export function sourceOfHour(c: Composition, entities: readonly LitEntity[], libraryId: string): ShowSource | null {
  const { parts, texts, editions, language } = partsOf(c, entities);
  return parts.length === 0 ? null : { doc: { v: 1, title: hourTitle(c), language: short(language), parts }, from: editions.map((edition) => ({ libraryId, edition })), music: texts.flatMap((ids, part) => ids.map((text) => ({ part, libraryId, text }))) };
}

/** For a heading: a slot is a word the app translates, everything else is a title of the owner. */
export const headingOf = (p: ShowPart, say: (key: string) => string): string => (p.slot === undefined ? p.title : slotTitle(p.slot, say));
