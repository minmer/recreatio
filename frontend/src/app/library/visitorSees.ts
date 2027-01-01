/**
 * 2026-12-26 — WHAT A VISITOR SEES OF AN ENTRY: ONE DECISION, HERE AND IN documentation/LIBRARY.md („What a visitor sees").
 *
 * <code>
 *   the words          of every text in a public area are shown, also when nobody has checked yet what an import wrote (`aiUnchecked`).
 *                      The area says who reads; „not checked" is said to the author, before the area is opened and on the desk
 *   proposed items     (`proposed: "yes"` — materials, parallels, corrections an import offered) are not shown
 *   private work       (`PRIVATE_WORK` — open points, notes to improve, threads, decisions …) is not shown
 *   the marks          (`aiUnchecked`, `aiFields`) are not shown
 * </code>
 *
 * NOT SHOWN IS NOT ENOUGH: a public area hands out its entries sealed, as they lie there, and everybody has the key. So what a visitor
 * must not see may not lie in the entry at all: `heldBack` takes it out, and it goes into my narrower circle's addition
 * (`heldAside.ts`) — before the area is opened (`areas/OpenArea.tsx`) and whenever an import writes into a public area.
 * `visitorData` is the same decision for the page a visitor reads, for what still lies there from before.
 *
 * Pure — `scripts/app-set-import-check.mjs`.
 */

import { heldPoint, openCorrectionsIn } from '../scriptorium/openPoints';
import { uncheckedCount } from '../scriptorium/sermons/proposals';
import { ADDABLE, ADDITION_KIND, PRIVATE_WORK } from './additions';
import { picturesIn } from './figures/mayHold';
import { ids, str, type EntryData, type LibEntry } from './libraryKinds';

type Item = Record<string, unknown>;
const record = (v: unknown): Item => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Item : {});
const isEmpty = (v: unknown): boolean => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
const isProposed = (v: unknown): boolean => record(v).proposed === 'yes';

/** The author's marks: said to the author, never to a visitor. */
const MARKS = ['aiUnchecked', 'aiFields', 'refused'] as const;
const PRIVATE_LISTS: ReadonlySet<string> = new Set(Object.values(PRIVATE_WORK).flat());

export interface HeldBack {
  /** The entry without it. */
  readonly keep: EntryData;
  /** List items that go aside, per list field; and words of single fields. */
  readonly items: Readonly<Record<string, readonly unknown[]>>;
  readonly fields: Readonly<Record<string, unknown>>;
  /** How many pieces of private work, and how many proposed items. */
  readonly privateCount: number;
  readonly proposedCount: number;
}

/** What of an entry may not lie in a public area — taken out; `null`: nothing. */
export function heldBack(kind: string, data: EntryData): HeldBack | null {
  const items: Record<string, unknown[]> = {};
  const fields: Record<string, unknown> = {};
  let privateCount = 0;
  let proposedCount = 0;
  const takeLists = (from: Item, lists: readonly string[], isPrivate: (list: string) => boolean): Item => {
    const next = { ...from };
    for (const list of lists) {
      const value = from[list];
      if (!Array.isArray(value)) continue;
      const out = isPrivate(list) ? value : value.filter(isProposed);
      if (out.length === 0) continue;
      items[list] = out;
      if (isPrivate(list)) privateCount += out.length; else proposedCount += out.length;
      /* 2026-12-27 — over an accepted item (`before`) only the new words go; the accepted ones stay for everybody. */
      const left = value.flatMap((x) => { if (!out.includes(x)) return [x]; const b = isPrivate(list) ? undefined : record(x).before; return typeof b === 'object' && b !== null ? [b] : []; });
      if (left.length === 0) delete next[list]; else next[list] = left;
    }
    return next;
  };
  if (kind === ADDITION_KIND) {
    const lists = record(data.items);
    const left = takeLists(lists, Object.keys(lists), (l) => PRIVATE_LISTS.has(l));
    if (privateCount + proposedCount === 0) return null;
    const { items: _i, ...rest } = data;
    return { keep: Object.keys(left).length === 0 ? rest : { ...data, items: left }, items, fields, privateCount, proposedCount };
  }
  const table = ADDABLE[kind];
  if (table === undefined) return null;
  const own = PRIVATE_WORK[kind] ?? [];
  const keep = takeLists(data as Item, table.items, (l) => own.includes(l));
  for (const f of own) {
    if (table.items.includes(f) || isEmpty(keep[f])) continue;
    fields[f] = keep[f];
    privateCount += 1;
    delete keep[f];
  }
  return privateCount + proposedCount === 0 ? null : { keep, items, fields, privateCount, proposedCount };
}

/** The entry as a visitor's page shows it. */
export function visitorData(kind: string, data: EntryData): EntryData {
  const kept = heldBack(kind, data)?.keep ?? data;
  if (!MARKS.some((m) => m in kept)) return kept;
  return Object.fromEntries(Object.entries(kept).filter(([k]) => !(MARKS as readonly string[]).includes(k)));
}

/* -- Before an area is opened ------------------------------------------------------------------------------------------------------ */

/** What of one entry has to be looked at before everyone may read it. */
export interface BeforeOpen {
  readonly entry: LibEntry;
  readonly unchecked: number;
  readonly privateCount: number;
  readonly proposedCount: number;
  /** A point that says „hold" (`openPoints.ts`). */
  readonly held: boolean;
  /** Somebody else's words, kept whole (`origin: quoted`). */
  readonly quoted: boolean;
}

export interface OpeningOf {
  /** Texts (sermons, articles, chapters …) and everything else that would become readable. */
  readonly texts: number;
  readonly others: number;
  /** Texts nobody has checked after an import. */
  readonly unchecked: number;
  readonly rows: readonly BeforeOpen[];
  /** What comes from others: whole texts, quotations, pictures (also those that are not shown to visitors). Its rights are another matter than its state. */
  readonly sources: { readonly whole: number; readonly quotes: number; readonly pictures: number };
}

/** A sermon whose context notes nobody has accepted yet: its recording would stand there without them. */
export interface NotesLeft {
  /** The text (or the delivery, when the text is not here). */
  readonly entry: LibEntry;
  readonly count: number;
  /** The collection the notes lie in — its desk accepts them. */
  readonly libraryId: string;
}

/** The sermons of a collection with context notes not accepted yet, in it or in the additions of the narrower ones. */
export function contextLeft(libraryId: string, entries: readonly LibEntry[], narrower: readonly { readonly libraryId: string; all(): readonly LibEntry[] }[]): NotesLeft[] {
  const here = new Map(entries.map((e) => [e.id, e]));
  const out = new Map<string, { entry: LibEntry; count: number; libraryId: string }>();
  const add = (delivery: LibEntry | undefined, count: number, from: string): void => {
    if (delivery === undefined || delivery.kind !== 'delivery' || count === 0) return;
    const entry = here.get(ids(delivery.data, 'texts')[0] ?? '') ?? delivery;
    const key = `${from}:${entry.id}`;
    out.set(key, { entry, libraryId: from, count: (out.get(key)?.count ?? 0) + count });
  };
  for (const e of entries) if (e.kind === 'delivery') add(e, openCorrectionsIn(e.kind, e.data).context.length, libraryId);
  for (const s of narrower) for (const a of s.all()) if (a.kind === ADDITION_KIND) add(here.get(str(a.data, 'of')), openCorrectionsIn(a.kind, a.data).context.length, s.libraryId);
  return [...out.values()].sort((a, b) => str(b.entry.data, 'date').localeCompare(str(a.entry.data, 'date')));
}

/** Bookkeeping a visitor never receives (`Library.Areas.cs` HiddenFromVisitors) or that carries no content. */
const NOT_COUNTED: ReadonlySet<string> = new Set(['trash', 'importlog', 'circle', 'proposal', 'figures', 'rights']);

/** What a collection would show to everyone, and what in it should be looked at first. */
export function openingOf(entries: readonly LibEntry[]): OpeningOf {
  const seen = entries.filter((e) => !NOT_COUNTED.has(e.kind));
  const rows: BeforeOpen[] = [];
  for (const e of seen) {
    const aside = heldBack(e.kind, e.data);
    const unchecked = e.data.aiUnchecked === 'yes' ? Math.max(1, uncheckedCount(e.kind, e.data)) : 0;
    const quoted = e.kind === 'text' && e.data.origin === 'quoted';
    if (aside === null && unchecked === 0 && !quoted) continue;
    rows.push({ entry: e, unchecked, privateCount: aside?.privateCount ?? 0, proposedCount: aside?.proposedCount ?? 0, held: heldPoint(e.data) !== null, quoted });
  }
  const texts = seen.filter((e) => e.kind === 'text').length;
  const count = (kinds: readonly string[]): number => entries.filter((e) => kinds.includes(e.kind)).length;
  const sources = { whole: count(['sourcetext', 'wording', 'lit_text']), quotes: count(['quote']), pictures: new Set(entries.filter((e) => e.kind === 'figures').flatMap((e) => picturesIn(e.data).map((f) => f.file))).size };
  return { sources, texts, others: seen.length - texts, unchecked: rows.filter((r) => r.unchecked > 0 && r.entry.kind === 'text').length, rows };
}
