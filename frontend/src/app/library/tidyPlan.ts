/**
 * 2026-12-25 — TIDY UP WHAT WAS THERE BEFORE (order „Circles", package 6). Pure; checked in `scripts/app-circles-check.mjs`.
 *
 * <code>
 *   compare      an old collection with others: which of its entries exist elsewhere (twins), which only here, and which
 *                fields only the old twin has. Look-alike rules, nothing else: a text or delivery of the same day with the same
 *                occasion, a delivery whose transcript begins the same (at least 40 letters), a work with the same ISBN.
 *   take over    a field only the old twin has, written into the kept one — chosen per field, shown in the preview first
 *                (a proposal: nothing is taken over until „Do it"). Ids of other twins inside it point at their kept twins.
 *                Into a collection more people read, only what moving outwards would carry (`planMoveOut`)
 *   redirect     every entry anywhere that names the old twin names the kept one; the kept one learns the old lasting name
 *   remove       the old twin goes; from a collection others read at once and completely (no trash there), else removed;
 *                the undo copy lies in my private circle
 *   move         an entry only here goes to another collection that is read by no more people than this one
 * </code>
 */

import { ADDITION_KIND } from './additions';
import { CIRCLE_KIND } from './circles';
import { IMPORTLOG_KIND } from './forget';
import { isbnsIn } from './isbn';
import { swapId } from './libraryDuplicates';
import { ALIASES, aliasesOf, ids, nextAliases, str, type EntryData } from './libraryKinds';
import { planMoveOut } from './movePlan';

export interface TidyEntry { readonly id: string; readonly kind: string; readonly key?: string; readonly data: EntryData }
export interface TidyCollection { readonly libraryId: string; readonly entries: readonly TidyEntry[] }

/** Kinds that are the collection's own bookkeeping: never compared, they go with the collection. */
export const BOOKKEEPING: ReadonlySet<string> = new Set([CIRCLE_KIND, IMPORTLOG_KIND, 'trash', 'rights']);

export type TwinWhy = 'day' | 'start' | 'isbn';
export interface Twin {
  readonly old: TidyEntry;
  readonly kept: TidyEntry;
  readonly keptIn: string;
  readonly why: TwinWhy;
  /** The day, the first words or the ISBN that made them twins. */
  readonly value: string;
  /** Fields with a value in the old twin and none in the kept one. */
  readonly only: readonly string[];
}
export interface Comparison { readonly twins: readonly Twin[]; readonly onlyHere: readonly TidyEntry[]; readonly bookkeeping: number }

const fold = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const startOf = (markup: string): string => fold(markup.replace(/[#*_>`[\]{}()|]/g, ' ')).slice(0, 80);
const empty = (v: unknown): boolean =>
  v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0) || (typeof v === 'object' && !Array.isArray(v) && Object.keys(v as object).length === 0);
/** Marks of the app and of a review: never offered for taking over. */
const NOT_OFFERED = /^_|^(aiUnchecked|aiFields|review|acceptedSig|readAt|readSig|wordForms)$/;

/** The days of a text or delivery: its own date+occasion, a text's also through the deliveries of its collection. */
function daysOf(e: TidyEntry, all: readonly TidyEntry[]): string[] {
  const out: string[] = [];
  const add = (date: string, occasion: string) => { if (date !== '' && fold(occasion) !== '') out.push(`${date.slice(0, 10)}|${fold(occasion)}`); };
  if (e.kind === 'text') {
    add(str(e.data, 'date'), str(e.data, 'occasion'));
    for (const d of all) if (d.kind === 'delivery' && ids(d.data, 'texts').includes(e.id)) add(str(d.data, 'date'), str(d.data, 'occasion') || str(e.data, 'occasion'));
  } else if (e.kind === 'delivery') {
    const text = all.find((x) => x.id === ids(e.data, 'texts')[0]);
    add(str(e.data, 'date'), str(e.data, 'occasion') || (text === undefined ? '' : str(text.data, 'occasion')));
  }
  return out;
}

const isbnOf = (e: TidyEntry): string[] => (e.kind === 'work' ? isbnsIn(str(e.data, 'isbn')) : []);
const transcriptStart = (e: TidyEntry): string => { if (e.kind !== 'delivery') return ''; const s = startOf(str(e.data, 'transcript')); return s.length >= 40 ? s : ''; };

/** Fields the old twin has and the kept one has not. */
export function onlyFields(old: TidyEntry, kept: TidyEntry): string[] {
  return Object.keys(old.data).filter((k) => !NOT_OFFERED.test(k) && !empty(old.data[k]) && empty(kept.data[k])).sort();
}

/** Compare the old collection with the others (in the order given: the first twin found wins; a kept entry is one twin's). */
export function compareCollections(old: TidyCollection, others: readonly TidyCollection[]): Comparison {
  const mine = old.entries.filter((e) => !BOOKKEEPING.has(e.kind));
  const index = new Map<string, { e: TidyEntry; in: string }>();
  const put = (key: string, e: TidyEntry, where: string) => { if (!index.has(key)) index.set(key, { e, in: where }); };
  for (const c of others) {
    if (c.libraryId.toLowerCase() === old.libraryId.toLowerCase()) continue;
    for (const e of c.entries) {
      if (BOOKKEEPING.has(e.kind) || e.kind === ADDITION_KIND) continue;
      for (const d of daysOf(e, c.entries)) put(`${e.kind}|day|${d}`, e, c.libraryId);
      const s = transcriptStart(e);
      if (s !== '') put(`${e.kind}|start|${s}`, e, c.libraryId);
      for (const i of isbnOf(e)) put(`${e.kind}|isbn|${i}`, e, c.libraryId);
    }
  }
  const used = new Set<string>();
  const twins: Twin[] = [];
  const onlyHere: TidyEntry[] = [];
  for (const e of mine) {
    const asks: { key: string; why: TwinWhy; value: string }[] = [
      ...daysOf(e, old.entries).map((d) => ({ key: `${e.kind}|day|${d}`, why: 'day' as const, value: d.replace('|', ' · ') })),
      ...(transcriptStart(e) === '' ? [] : [{ key: `${e.kind}|start|${transcriptStart(e)}`, why: 'start' as const, value: transcriptStart(e).slice(0, 40) }]),
      ...isbnOf(e).map((i) => ({ key: `${e.kind}|isbn|${i}`, why: 'isbn' as const, value: i }))
    ];
    const hit = asks.map((a) => ({ a, f: index.get(a.key) })).find((x) => x.f !== undefined && !used.has(x.f.e.id.toLowerCase()));
    if (hit === undefined || hit.f === undefined) { onlyHere.push(e); continue; }
    used.add(hit.f.e.id.toLowerCase());
    twins.push({ old: e, kept: hit.f.e, keptIn: hit.f.in, why: hit.a.why, value: hit.a.value, only: onlyFields(e, hit.f.e) });
  }
  return { twins, onlyHere, bookkeeping: old.entries.length - mine.length };
}

/** Every id of an old twin inside a value becomes the id of its kept twin. */
export function swapTwins(value: unknown, pairs: readonly { readonly from: string; readonly to: string }[]): unknown {
  let out = value;
  for (const p of pairs) out = swapId(out, p.from, p.to);
  return out;
}

/** Which of the chosen fields may go into the kept twin: all, or — into a collection more people read — what a move outwards carries. */
export function mayTakeOver(old: TidyEntry, fields: readonly string[], outward: boolean): { readonly go: readonly string[]; readonly stay: readonly string[] } {
  if (!outward) return { go: [...fields], stay: [] };
  const partial: EntryData = {};
  for (const f of fields) partial[f] = old.data[f];
  const keep = planMoveOut({ kind: old.kind, data: partial }).keep;
  return { go: fields.filter((f) => !empty(keep[f])), stay: fields.filter((f) => empty(keep[f])) };
}

/** The kept twin after taking over `fields` and learning the old lasting names. */
export function keptAfter(twin: Pick<Twin, 'old' | 'kept'>, fields: readonly string[], pairs: readonly { readonly from: string; readonly to: string }[], redirect: boolean): EntryData {
  const data: EntryData = { ...twin.kept.data };
  for (const f of fields) data[f] = swapTwins(twin.old.data[f], pairs);
  if (redirect) {
    const names = [twin.old.key, ...aliasesOf(twin.old.data)].filter((k): k is string => k !== undefined && k.toLowerCase() !== twin.kept.key?.toLowerCase());
    const aliases = nextAliases(undefined, twin.kept.key, [...aliasesOf(twin.kept.data), ...names]);
    if (aliases.length > 0) data[ALIASES] = aliases;
  }
  return data;
}

/** The entries anywhere that name an old twin, written again to name the kept one (`skip`: entries that go anyway). */
export function redirectPlan(collections: readonly TidyCollection[], pairs: readonly { readonly from: string; readonly to: string }[], skip: ReadonlySet<string>): { libraryId: string; entry: TidyEntry; data: EntryData }[] {
  const out: { libraryId: string; entry: TidyEntry; data: EntryData }[] = [];
  const kept = new Set(pairs.map((p) => p.to.toLowerCase()));
  for (const c of collections) {
    for (const e of c.entries) {
      if (skip.has(e.id.toLowerCase()) || kept.has(e.id.toLowerCase())) continue;
      const data = swapTwins(e.data, pairs) as EntryData;
      if (data !== e.data) out.push({ libraryId: c.libraryId, entry: e, data });
    }
  }
  return out;
}

/** What an area may still hold for „delete it with its area": nothing but its people (members, seats, roles, links). */
const PEOPLE = new Set(['members', 'seats', 'roles', 'links']);
export const areaHoldsNothing = (counts: Readonly<Record<string, number>>): boolean =>
  Object.entries(counts).every(([k, n]) => PEOPLE.has(k) || n === 0);

/** Is the old collection empty but for its bookkeeping (and no parts of texts)? */
export const emptyButBookkeeping = (entries: readonly TidyEntry[], heavy: number): boolean => heavy === 0 && entries.every((e) => BOOKKEEPING.has(e.kind));
