/**
 * 2026-12-25 (package 4) — WHAT THE PREVIEW OF AN IMPORT SAYS before anything is saved:
 *
 *   - where everything will stand: so many finished (on the shelf), so many in the workshop, so many open points (held back);
 *   - look-alikes: new texts like stored ones — the same day with the same occasion, or a transcript that begins the same — in
 *     one grouped line, never a stop; two versions of a song or a prayer are no mistake: named side by side, nothing suggested.
 *
 * Pure; used by the Library and the Scriptorium planners (`libraryJson.ts`, `scriptoriumJson.ts`).
 */

import { t } from '../core/i18n';
import { isFinished, isRevisionDraft } from './finished';
import { openCorrectionsIn, openPointsIn } from '../scriptorium/openPoints';
import { ADDITION_KIND } from './additions';
import { ids, str, type EntryData, type LibEntry } from './libraryKinds';

interface Draft { readonly id: string; readonly kind: string; readonly existing: boolean; readonly data: EntryData; readonly key?: string }
interface Look { get(id: string): LibEntry | undefined; all?(): readonly LibEntry[] }

const COUNTED: ReadonlySet<string> = new Set(['text', 'project', 'node', 'delivery', 'work']);

/** The stored state with the drafts laid over it. */
function overlay(drafts: readonly Draft[], base: Look): { get(id: string): LibEntry | undefined; all(): readonly LibEntry[] } {
  const byId = new Map<string, LibEntry>();
  for (const e of base.all?.() ?? []) byId.set(e.id, e);
  for (const d of drafts) byId.set(d.id, { ...(byId.get(d.id) ?? {}), id: d.id, kind: d.kind, data: d.data, ...(d.key === undefined ? {} : { key: d.key }) } as LibEntry);
  const all = [...byId.values()];
  return { get: (id) => byId.get(id), all: () => all };
}

/** „After the import: N finished on the shelf · M in the workshop · K open points (H held back)" — null when nothing counts. */
export function standLine(drafts: readonly Draft[], base: Look): string | null {
  const counted = drafts.filter((d) => COUNTED.has(d.kind));
  const added = drafts.filter((d) => d.kind === ADDITION_KIND);
  if (counted.length === 0 && !added.some((d) => openPointsIn(d.kind, d.data).length + openCorrectionsIn(d.kind, d.data).corrections.length + openCorrectionsIn(d.kind, d.data).context.length > 0)) return null;
  const look = overlay(drafts, base);
  const delivered = new Set<string>();
  for (const e of look.all()) if (e.kind === 'delivery') for (const id of ids(e.data, 'texts')) delivered.add(id);
  let shelf = 0;
  let workshop = 0;
  let points = 0;
  let held = 0;
  let corrections = 0;
  let context = 0;
  for (const d of counted) {
    const entry = look.get(d.id)!;
    if (isFinished(entry, look, delivered)) shelf += 1; else workshop += 1;
  }
  /* the same count as the desk's (`workshopModel.ts`): with the points of additions, without drafts of a new version */
  for (const d of [...counted, ...added]) {
    if (isRevisionDraft(d)) continue;
    const waiting = openCorrectionsIn(d.kind, d.data);
    corrections += waiting.corrections.length;
    context += waiting.context.length;
    for (const q of openPointsIn(d.kind, d.data)) {
      points += 1;
      if (str(q, 'hold') === 'yes') held += 1;
    }
  }
  return [t('libraryData.stand.line', { shelf, workshop, points, held }), corrections === 0 ? '' : t('libraryData.stand.corrections', { count: corrections }), context === 0 ? '' : t('libraryData.stand.context', { count: context })].filter((x) => x !== '').join(' · ');
}

const fold = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const startOf = (markup: string): string => fold(markup.replace(/[#*_>`[\]{}()|]/g, ' ')).slice(0, 80);
const titleOf = (e: { readonly data: EntryData }): string => str(e.data, 'title').trim() || str(e.data, 'name').trim() || '…';

/** The texts a delivery says and its day — a text's day is its own, or that of a delivery. */
function daysOf(text: { readonly id: string; readonly data: EntryData }, deliveries: readonly { readonly data: EntryData }[]): { date: string; occasion: string }[] {
  const out = [{ date: str(text.data, 'date'), occasion: fold(str(text.data, 'occasion')) }];
  for (const d of deliveries) if (ids(d.data, 'texts').includes(text.id)) out.push({ date: str(d.data, 'date'), occasion: fold(str(d.data, 'occasion') || str(text.data, 'occasion')) });
  return out.filter((x) => x.date !== '' && x.occasion !== '');
}

/** One grouped line naming new texts that look like stored ones, and music versions side by side — or nothing. */
export function lookalikeLines(drafts: readonly Draft[], base: Look): string[] {
  const stored = (base.all?.() ?? []).filter((e) => !drafts.some((d) => d.id === e.id));
  const fresh = drafts.filter((d) => !d.existing);
  const lines: string[] = [];
  const pairs: string[] = [];
  /* the same day with the same occasion */
  const storedDeliveries = stored.filter((e) => e.kind === 'delivery');
  const freshDeliveries = drafts.filter((d) => d.kind === 'delivery');
  const known = new Map<string, LibEntry>();
  for (const e of stored) if (e.kind === 'text') for (const day of daysOf(e, storedDeliveries)) known.set(`${day.date}|${day.occasion}`, e);
  for (const d of fresh) {
    if (d.kind !== 'text') continue;
    const day = daysOf(d, freshDeliveries).find((x) => known.has(`${x.date}|${x.occasion}`));
    if (day !== undefined) pairs.push(t('libraryData.lookalike.sameDay', { now: titleOf(d), was: titleOf(known.get(`${day.date}|${day.occasion}`)!), date: day.date }));
  }
  /* the same beginning of the transcript */
  const starts = new Map<string, LibEntry>();
  for (const e of storedDeliveries) { const s = startOf(str(e.data, 'transcript')); if (s.length >= 40) starts.set(s, e); }
  const textTitle = (d: { readonly data: EntryData }, look: (id: string) => { readonly data: EntryData } | undefined): string => {
    const text = look(ids(d.data, 'texts')[0] ?? '');
    return text === undefined ? str(d.data, 'date') : titleOf(text);
  };
  const anyGet = (id: string) => drafts.find((x) => x.id === id) ?? base.get(id);
  for (const d of fresh) {
    if (d.kind !== 'delivery') continue;
    const was = starts.get(startOf(str(d.data, 'transcript')));
    if (was !== undefined) pairs.push(t('libraryData.lookalike.sameStart', { now: textTitle(d, anyGet), was: textTitle(was, anyGet) }));
  }
  if (pairs.length > 0) lines.push(t('libraryData.lookalike.head', { list: pairs.join(' · ') }));
  /* music: two versions side by side are no mistake — named, nothing suggested */
  const versions: string[] = [];
  for (const d of fresh) {
    if (d.kind !== 'work' || !['piece', 'score', 'recording'].includes(str(d.data, 'workType'))) continue;
    const same = stored.find((e) => e.kind === 'work' && str(e.data, 'workType') === str(d.data, 'workType') && fold(titleOf(e)) === fold(titleOf(d)));
    if (same !== undefined) versions.push(`„${titleOf(d)}”`); // i18n-ignore — quotes around a title
  }
  if (versions.length > 0) lines.push(t('libraryData.lookalike.versions', { list: versions.join(', ') }));
  return lines;
}
