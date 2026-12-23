/**
 * CORRECTING THROUGH THE IMPORT (2026-12-23) — the author moves a whole archive in through AI-prepared imports; mistakes are corrected
 * the same way, with the same preview. `planScriptoriumImport` (`scriptoriumJson.ts`) calls these steps:
 *
 * <code>
 *   {"kind": "text", "id": "…", "remove": true}                 remove an entry (text, delivery, project, station, texttype, node,
 *                                                                rule, unittemplate) — to the trash, never deleted
 *   … "remove": true, "clearRefs": true                          and clear what points to it (otherwise it is only listed)
 *   {"kind": "text", "id": "<duplicate>", "mergeInto": "@orig"}  deliveries, materials, parallels, notes and every reference move to
 *                                                                the original; the duplicate goes to the trash
 *   "corrections": [{"id": "p9dcfd", "remove": true}]            remove ONE item of any list with ids (also board.groups/links/ways)
 *   "corrections$": "replace"                                    the given list is the whole list (items with the author's verdict
 *                                                                stay, with a warning); board: "groups$": "replace" inside board
 *   "field": null                                                clears the field, as before
 * </code>
 *
 * Safeguards: a published entry, or one the author accepted, is never removed; a text with deliveries only when the same import
 * removes or moves them; a project only without nodes and texts that stay; a plan point still used (coverage, notes, the board,
 * article markers, a block taken elsewhere) is removed with a warning that lists the uses; a point of an included block never.
 */

import { t } from '../core/i18n';
import { isObject } from '../core/jsonKit';
import { newId } from '../core/ids';
import type { ImportBase, LibraryImportPlan } from '../library/libraryJson';
import { ids, itemsOf, kindOf, str, tagsOf, type EntryData, type LibEntry, type Lookup } from '../library/libraryKinds';
import { swapId } from '../library/libraryDuplicates';
import { ITEM_LISTS, mergeItems } from './sermons/proposals';
import { filesIn, inTrash } from './trash';

type Item = Record<string, unknown>;
type Draft = LibraryImportPlan['drafts'][number];

/** Kinds an import may remove. */
export const REMOVABLE: ReadonlySet<string> = new Set(['node', 'rule', 'unittemplate', 'text', 'delivery', 'project', 'station', 'texttype']);
/** Kinds made by the app: never read from a document, never searched for references. */
const APP_KINDS: ReadonlySet<string> = new Set(['trash', 'importlog', 'publication']);

const lower = (s: string): string => s.trim().replace(/^@/u, '').toLowerCase();
const tokenOf = (raw: Record<string, unknown>): string =>
  typeof raw.id === 'string' && raw.id.trim() !== '' ? raw.id.trim() : typeof raw.key === 'string' ? raw.key.trim().replace(/^@/u, '') : '';
const isRemoveItem = (x: unknown): x is Item => isObject(x) && x.remove === true;

/* -- 1. Read the operations out of the document --------------------------------------------------------------------------- */

export interface ItemOps {
  /** path ("corrections", "board.groups") → ids to remove */
  readonly remove: Map<string, Set<string>>;
  /** top-level fields whose given list is the whole list */
  readonly replace: Set<string>;
  readonly kind: string;
  readonly token: string;
}

export interface FixRequests {
  readonly removals: { readonly token: string; readonly clearRefs: boolean }[];
  readonly merges: { readonly token: string; readonly into: string }[];
  /** entry token (lower case) → its item operations */
  readonly items: Map<string, ItemOps>;
  readonly warnings: string[];
}

/**
 * The document without the operations: entries that only remove or merge leave it; `{"id", "remove": true}` items and `"<field>$"`
 * keys leave their entries (a list that held only removals is left out — what is stored stays and loses those items).
 * Node passages keep their own removal (`scriptoriumJson.ts`, `stripPassageRemovals`).
 */
export function readFixOps(list: readonly unknown[]): { kept: unknown[]; requests: FixRequests } {
  const requests: FixRequests = { removals: [], merges: [], items: new Map(), warnings: [] };
  const kept: unknown[] = [];
  for (const raw of list) {
    if (!isObject(raw)) { kept.push(raw); continue; }
    const kind = typeof raw.kind === 'string' ? raw.kind : '';
    if (kind === 'trash' || kind === 'publication') { requests.warnings.push(t('scriptoriumFix.warn.appKind', { kind })); continue; }
    const token = tokenOf(raw);
    if (raw.remove === true) { requests.removals.push({ token, clearRefs: raw.clearRefs === true }); continue; }
    if (typeof raw.mergeInto === 'string' && raw.mergeInto.trim() !== '') {
      if (kind !== 'text') requests.warnings.push(t('scriptoriumFix.warn.mergeKind', { token }));
      else requests.merges.push({ token, into: raw.mergeInto.trim() });
      continue;
    }
    if (!isObject(raw.data)) { kept.push(raw); continue; }
    const def = kindOf(kind);
    const data: Record<string, unknown> = { ...raw.data };
    const ops: ItemOps = { remove: new Map(), replace: new Set(), kind, token };
    const take = (path: string, value: unknown[]): unknown[] => {
      const out = value.filter((x) => {
        if (!isRemoveItem(x)) return true;
        const id = typeof x.id === 'string' ? x.id.trim() : '';
        if (id === '') requests.warnings.push(t('scriptoriumFix.warn.removeItemNoId', { token, field: path }));
        else ops.remove.set(path, (ops.remove.get(path) ?? new Set()).add(id));
        return false;
      });
      return out;
    };
    for (const [name, value] of Object.entries(data)) {
      if (name.endsWith('$')) {
        const field = name.slice(0, -1);
        if (value === 'replace') ops.replace.add(field); else requests.warnings.push(t('scriptoriumFix.warn.badOp', { token, key: name }));
        delete data[name];
        continue;
      }
      const field = def?.fields.find((f) => f.key === name);
      if (field === undefined || (kind === 'node' && name === 'passages')) continue;
      if (field.type === 'items' && Array.isArray(value)) {
        const rest = take(name, value);
        if (rest.length !== value.length && rest.length === 0) delete data[name]; else data[name] = rest;
      } else if (field.type === 'object' && isObject(value)) {
        const inner: Record<string, unknown> = { ...value };
        for (const sub of field.item ?? []) {
          if (sub.type !== 'items' || !Array.isArray(inner[sub.key])) continue;
          const before = inner[sub.key] as unknown[];
          const rest = take(`${name}.${sub.key}`, before);
          if (rest.length !== before.length && rest.length === 0) delete inner[sub.key]; else inner[sub.key] = rest;
        }
        if (Object.keys(inner).length === 0) delete data[name]; else data[name] = inner;
      }
    }
    if (ops.remove.size > 0 || ops.replace.size > 0) requests.items.set(lower(token), ops);
    kept.push({ ...raw, data });
  }
  return { kept, requests };
}

/** An entry of the document that carried only operations: nothing else left in it. */
export const onlyOps = (raw: unknown, requests: FixRequests): boolean =>
  isObject(raw) && isObject(raw.data) && Object.keys(raw.data).length === 0 && requests.items.has(lower(tokenOf(raw)));

/* -- 2. The rest of the plan ------------------------------------------------------------------------------------------------- */

export interface Consequence {
  /** The entry that still points to the removed one (or was cleared). */
  readonly title: string;
  readonly fields: readonly string[];
  readonly cleared: boolean;
}

export interface Removal {
  readonly id: string;
  readonly kind: string;
  readonly title: string;
  readonly refs: readonly Consequence[];
  readonly files: number;
  readonly mergedInto?: string;
}

export interface ItemRemoval { readonly entry: string; readonly title: string; readonly field: string; readonly item: string; readonly label: string }
export interface ListReplace { readonly entry: string; readonly title: string; readonly field: string; readonly before: number; readonly after: number; readonly kept: number }
export interface Move { readonly id: string; readonly title: string; readonly from: readonly string[]; readonly to: readonly string[] }
export interface Merge { readonly from: string; readonly into: string; readonly fromTitle: string; readonly intoTitle: string; readonly deliveries: number; readonly items: number; readonly refs: number }

export interface FixResult {
  readonly drafts: Draft[];
  /** extra drafts (entries not in the document that change: cleared references, moved deliveries, the original of a merge) */
  readonly added: number;
  readonly removals: Removal[];
  readonly itemRemovals: ItemRemoval[];
  readonly replaced: ListReplace[];
  readonly moves: Move[];
  readonly merges: Merge[];
  /** ids removed (to the trash) */
  readonly remove: string[];
  readonly mergedInto: Map<string, string>;
  readonly warnings: string[];
  /** informational lines (already removed, already merged …) */
  readonly lines: string[];
  /** what check_import lists as removals, by name */
  readonly removalLines: string[];
}

export interface FixContext {
  /** published (a publication of it exists, or it was published) */
  readonly published?: (id: string) => boolean;
  /** check_import against an empty state: removals can only be judged in the app */
  readonly emptyBase?: boolean;
}

/** The title of an entry, as a person reads it. */
export function titleOf(kind: string, data: EntryData, look?: Lookup): string {
  const def = kindOf(kind);
  try {
    if (def !== undefined && look !== undefined) { const s = def.title(data, look).trim(); if (s !== '') return s; }
  } catch { /* the plain title below */ }
  return str(data, 'title') || str(data, 'name') || str(data, 'place') || [str(data, 'date'), str(data, 'occasion')].filter((s) => s !== '').join(' ') || kind;
}

/** Does this value hold the id anywhere (a field, a list, an item, inside a text)? Which top-level fields. */
function fieldsHolding(data: EntryData, id: string): string[] {
  const needle = id.toLowerCase();
  const holds = (v: unknown): boolean => (typeof v === 'string' ? v.toLowerCase().includes(needle) : Array.isArray(v) ? v.some(holds) : isObject(v) ? Object.values(v).some(holds) : false);
  return Object.keys(data).filter((k) => !k.startsWith('_') && holds(data[k]));
}

/** The id taken out of a value: from lists of ids, ref fields and item fields; a text that names it stays (`kept`). */
function clearIn(value: unknown, id: string, kept: { text: boolean }): unknown {
  const same = (v: unknown) => typeof v === 'string' && v.toLowerCase() === id.toLowerCase();
  if (typeof value === 'string') { if (value.toLowerCase().includes(id.toLowerCase()) && !same(value)) kept.text = true; return value; }
  if (Array.isArray(value)) {
    if (value.every((v) => typeof v === 'string')) return value.filter((v) => !same(v));
    return value.map((v) => clearIn(v, id, kept));
  }
  if (isObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) { if (same(v)) continue; out[k] = clearIn(v, id, kept); }
    return out;
  }
  return value;
}

const isVerdictItem = (list: string, item: Item): boolean =>
  str(item, 'proposed') !== 'yes' || (list === 'improve' && (str(item, 'state') === 'done' || str(item, 'state') === 'dropped'));

/**
 * Everything after the plain plan: merges, item removals and replaced lists, entry removals with their safeguards and consequences,
 * moved deliveries. `incoming`: the given lists of replaced fields, as read (before the merge of proposals).
 */
export function applyFixes(planned: LibraryImportPlan, base: ImportBase & { all?: () => readonly LibEntry[] }, requests: FixRequests, incoming: ReadonlyMap<string, ReadonlyMap<string, Item[]>>, ctx: FixContext = {}): FixResult {
  const all = (base.all?.() ?? []).filter((e) => !APP_KINDS.has(e.kind));
  const allWithApp = base.all?.() ?? [];
  const look = base as unknown as Lookup;
  const ownGet = (id: string) => (base.own ?? base.get).call(base, id);
  const ownKey = (key: string) => (base.ownByKey ?? base.byKey).call(base, key);
  const drafts: Draft[] = [...planned.drafts];
  let added = 0;
  const warnings: string[] = [];
  const lines: string[] = [];
  const removalLines: string[] = [];
  const draftOf = (id: string) => drafts.find((d) => d.id === id);
  /** The data an entry will have after this import (a draft, or what is stored). */
  const finalOf = (id: string): EntryData | undefined => draftOf(id)?.data ?? ownGet(id)?.data;
  /** A draft to change — the one of the document, or a new one from what is stored. */
  const touch = (id: string): Record<string, unknown> | undefined => {
    const d = draftOf(id);
    if (d !== undefined) return d.data as Record<string, unknown>;
    const e = ownGet(id);
    if (e === undefined) return undefined;
    const data = structuredClone(e.data) as Record<string, unknown>;
    drafts.push({ id: e.id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }), data, existing: true });
    added += 1;
    return data;
  };
  /** The entry a token of the document means: its draft (new or changed) or what is stored. */
  const resolve = (token: string): { id: string; kind: string; data: EntryData } | undefined => {
    const low = lower(token);
    const d = drafts.find((x) => x.id.toLowerCase() === low || (x.key ?? '').toLowerCase() === low);
    if (d !== undefined) return d;
    const e = ownGet(token.trim()) ?? ownKey(token.trim().replace(/^@/u, ''));
    return e === undefined ? undefined : e;
  };
  const published = (e: LibEntry): boolean => ctx.published?.(e.id) === true || (e as { publishedAt?: string | null }).publishedAt != null;
  const accepted = (data: EntryData): boolean => str(data, 'review') === 'accepted' || str(data, 'acceptedSig') !== '';
  const label = (kind: string) => kindOf(kind)?.label ?? kind;

  const gone = new Set<string>();
  const clearRefs = new Set<string>();
  const mergedInto = new Map<string, string>();
  const merges: Merge[] = [];

  /* -- entries to remove: found, of a removable kind, not published, not accepted ---------------------------------------- */
  const asked: LibEntry[] = [];
  for (const r of requests.removals) {
    const hit = r.token === '' ? undefined : ownGet(r.token) ?? ownKey(r.token);
    if (hit === undefined) {
      if (ctx.emptyBase === true) { removalLines.push(t('scriptoriumFix.check.judgedInApp', { what: r.token })); continue; }
      const trashed = inTrash(allWithApp, r.token);
      if (trashed !== undefined) lines.push(t('scriptoriumFix.line.alreadyInTrash', { title: trashed.title || r.token }));
      else warnings.push(t('scriptorium.json.warn.removeUnknown', { token: r.token }));
      continue;
    }
    if (!REMOVABLE.has(hit.kind)) { warnings.push(t('scriptorium.json.warn.removeKind', { token: r.token })); continue; }
    if (published(hit)) { warnings.push(t('scriptoriumFix.warn.removePublished', { kind: label(hit.kind), title: titleOf(hit.kind, hit.data, look) })); continue; }
    if (accepted(hit.data)) { warnings.push(t('scriptorium.json.warn.removeAccepted', { title: titleOf(hit.kind, hit.data, look) })); continue; }
    asked.push(hit);
    gone.add(hit.id);
    if (r.clearRefs) clearRefs.add(hit.id);
  }

  /* -- merges: the duplicate's deliveries, items and references go to the original ---------------------------------------- */
  for (const m of requests.merges) {
    const dup = ownGet(m.token) ?? ownKey(m.token);
    if (dup === undefined) {
      if (ctx.emptyBase === true) { removalLines.push(t('scriptoriumFix.check.mergeInApp', { what: m.token, into: m.into })); continue; }
      const trashed = inTrash(allWithApp, m.token);
      if (trashed !== undefined && trashed.reason === 'merge') lines.push(t('scriptoriumFix.line.alreadyMerged', { title: trashed.title || m.token }));
      else warnings.push(t('scriptorium.json.warn.removeUnknown', { token: m.token }));
      continue;
    }
    const orig = resolve(m.into);
    if (dup.kind !== 'text' || orig === undefined || orig.kind !== 'text' || orig.id === dup.id) { warnings.push(t('scriptoriumFix.warn.mergeTarget', { title: titleOf(dup.kind, dup.data, look), into: m.into })); continue; }
    if (published(dup) || accepted(dup.data)) { warnings.push(t('scriptoriumFix.warn.removePublished', { kind: label(dup.kind), title: titleOf(dup.kind, dup.data, look) })); continue; }
    let deliveries = 0;
    let refs = 0;
    for (const e of [...all, ...drafts.filter((d) => !d.existing)]) {
      if (e.id === dup.id || e.id === orig.id || gone.has(e.id)) continue;
      const data = finalOf(e.id) ?? e.data;
      if (fieldsHolding(data, dup.id).length === 0) continue;
      const target = touch(e.id);
      if (target === undefined) continue;
      const swapped = swapId(target, dup.id, orig.id) as Record<string, unknown>;
      for (const k of Object.keys(target)) delete target[k];
      Object.assign(target, swapped);
      if (e.kind === 'delivery') { deliveries += 1; target.texts = [...new Set(ids(target, 'texts'))]; } else refs += 1;
    }
    /* the original: what the duplicate had in its lists, what is not there already; the duplicate's id stays findable */
    const into = touch(orig.id) ?? (draftOf(orig.id)?.data as Record<string, unknown> | undefined);
    let items = 0;
    if (into !== undefined) {
      for (const list of ITEM_LISTS.text ?? []) {
        const have = itemsOf(into, list);
        const taken = new Set(have.map((i) => str(i, 'id')));
        const bare = (i: Item) => JSON.stringify(Object.entries(i).filter(([k]) => k !== 'id' && k !== 'proposed').sort(([a], [b]) => a.localeCompare(b)));
        const more = itemsOf(dup.data, list).filter((i) => !(list === 'parallels' && ids(i, 'ref').includes(orig.id)) && !have.some((h) => bare(h) === bare(i)))
          .map((i) => { let id = str(i, 'id') || 'm1'; for (let n = 1; taken.has(id); n += 1) id = `m${n}`; taken.add(id); return { ...swapId(i, dup.id, orig.id) as Item, id }; });
        if (more.length > 0) { into[list] = [...have, ...more]; items += more.length; }
      }
      into._merged = [...new Set([...(Array.isArray(into._merged) ? into._merged as string[] : []), dup.id.toLowerCase()])];
    }
    gone.add(dup.id);
    mergedInto.set(dup.id, orig.id);
    merges.push({ from: dup.id, into: orig.id, fromTitle: titleOf(dup.kind, dup.data, look), intoTitle: titleOf(orig.kind, orig.data, look), deliveries, items, refs });
  }

  /* -- items: one removed, a whole list replaced --------------------------------------------------------------------------- */
  const itemRemovals: ItemRemoval[] = [];
  const replaced: ListReplace[] = [];
  const pointChecks: { text: string; point: string; title: string }[] = [];
  for (const [token, ops] of requests.items) {
    const target = resolve(token);
    if (target === undefined) {
      if (ctx.emptyBase === true) { for (const [path, set] of ops.remove) removalLines.push(t('scriptoriumFix.check.itemsInApp', { what: ops.token, field: path, list: [...set].join(', ') })); continue; }
      warnings.push(t('scriptoriumFix.warn.itemsUnknown', { token: ops.token }));
      continue;
    }
    const data = touch(target.id) ?? (target.data as Record<string, unknown>);
    const title = titleOf(target.kind, data, look);
    const stored = ownGet(target.id)?.data ?? {};
    /* replace: the given list, merged by id with what is stored, plus what carries the author's verdict */
    for (const field of ops.replace) {
      const given = incoming.get(target.id)?.get(field);
      const before = itemsOf(stored, field);
      if (given === undefined) continue;
      const merging = (ITEM_LISTS[target.kind] ?? []).includes(field);
      if (merging) {
        const keep = before.filter((b) => isVerdictItem(field, b) && !given.some((g) => g.id === b.id));
        const next = mergeItems(keep, given);
        if (next.length === 0) delete data[field]; else data[field] = next;
        if (keep.length > 0) warnings.push(t('scriptoriumFix.warn.replaceKept', { title, field, count: keep.length }));
        replaced.push({ entry: target.id, title, field, before: before.length, after: next.length, kept: keep.length });
      } else if (field === 'passages' && target.kind === 'node') {
        const out = itemsOf(data, 'passages');
        const keepIds = new Set(given.map((g) => str(g, 'id')));
        const next = out.filter((p, i) => i < given.length || keepIds.has(str(p, 'id')) || str(p, 'verdict') !== '');
        const kept = next.length - Math.min(given.length, out.length);
        if (next.length === 0) delete data.passages; else data.passages = next;
        if (kept > 0) warnings.push(t('scriptoriumFix.warn.replaceKept', { title, field, count: kept }));
        replaced.push({ entry: target.id, title, field, before: before.length, after: next.length, kept });
      } else {
        /* a list that the document always gives whole (plan, coverage …): replacing is what happens anyway */
        replaced.push({ entry: target.id, title, field, before: before.length, after: itemsOf(data, field).length, kept: 0 });
      }
    }
    for (const [path, set] of ops.remove) {
      const [field, sub] = path.split('.') as [string, string | undefined];
      const holder = sub === undefined ? data : isObject(data[field]) ? data[field] as Record<string, unknown> : undefined;
      const key = sub ?? field;
      const list = holder === undefined ? [] : itemsOf(holder, key);
      for (const id of set) {
        if (target.kind === 'text' && field === 'plan' && id.includes('/')) { warnings.push(t('scriptoriumFix.warn.blockPoint', { title, point: id })); continue; }
        const at = list.findIndex((i) => str(i, 'id') === id);
        if (at < 0) { lines.push(t('scriptoriumFix.line.itemGone', { title, field: path, item: id })); continue; }
        const item = list[at]!;
        list.splice(at, 1);
        itemRemovals.push({ entry: target.id, title, field: path, item: id, label: (str(item, 'text') || str(item, 'label') || str(item, 'title') || str(item, 'name') || str(item, 'quote') || str(item, 'right') || str(item, 'point') || id).slice(0, 60) });
        removalLines.push(t('scriptoriumFix.check.item', { title, field: path, item: id }));
        if (target.kind === 'text' && field === 'plan') pointChecks.push({ text: target.id, point: id, title });
      }
      if (holder !== undefined) { if (list.length === 0) delete holder[key]; else holder[key] = list; }
      if (sub !== undefined && holder !== undefined && Object.keys(holder).length === 0) delete data[field];
    }
  }

  /* -- safeguards that need the whole import: a text keeps its deliveries, a project its nodes and texts ------------------ */
  const live = (): { id: string; kind: string; data: EntryData }[] => [
    ...all.filter((e) => !gone.has(e.id)).map((e) => ({ id: e.id, kind: e.kind, data: finalOf(e.id) ?? e.data })),
    ...drafts.filter((d) => !d.existing && !gone.has(d.id))
  ];
  for (let changed = true; changed;) {
    changed = false;
    const now = live();
    for (const hit of asked) {
      if (!gone.has(hit.id)) continue;
      const title = titleOf(hit.kind, hit.data, look);
      let stays: string | null = null;
      if (hit.kind === 'text') {
        const held = now.filter((e) => e.kind === 'delivery' && ids(e.data, 'texts').includes(hit.id));
        if (held.length > 0) stays = t('scriptoriumFix.warn.textHasDeliveries', { title, count: held.length });
      } else if (hit.kind === 'project') {
        const nodes = now.filter((e) => e.kind === 'node' && ids(e.data, 'project').includes(hit.id)).length;
        const texts = now.filter((e) => e.kind === 'text' && ids(e.data, 'project').includes(hit.id)).length;
        if (nodes + texts > 0) stays = t('scriptoriumFix.warn.projectHasParts', { title, nodes, texts });
      } else if (hit.kind === 'node') {
        if (now.some((e) => e.kind === 'node' && ids(e.data, 'parent').includes(hit.id))) stays = t('scriptorium.json.warn.removeHasChildren', { title });
      }
      if (stays !== null) { warnings.push(stays); gone.delete(hit.id); clearRefs.delete(hit.id); changed = true; }
    }
  }

  /* -- what still points to a removed entry: listed, or cleared when the import says so ------------------------------------ */
  const removals: Removal[] = [];
  const nowLive = live();
  for (const id of gone) {
    const hit = ownGet(id);
    if (hit === undefined) continue;
    const refs: Consequence[] = [];
    for (const e of nowLive) {
      if (e.id === id) continue;
      const fields = fieldsHolding(e.data, id);
      if (fields.length === 0) continue;
      const title = titleOf(e.kind, e.data, look);
      if (clearRefs.has(id)) {
        const target = touch(e.id);
        if (target === undefined) continue;
        const kept = { text: false };
        for (const f of fields) {
          const next = clearIn(target[f], id, kept);
          const empty = next === undefined || next === '' || (Array.isArray(next) && next.length === 0);
          if (empty || (typeof target[f] === 'string' && (target[f] as string).toLowerCase() === id.toLowerCase())) delete target[f]; else target[f] = next;
        }
        if (kept.text) warnings.push(t('scriptoriumFix.warn.mentionKept', { title, removed: titleOf(hit.kind, hit.data, look) }));
        refs.push({ title, fields, cleared: true });
      } else refs.push({ title, fields, cleared: false });
    }
    const merged = mergedInto.get(id);
    removals.push({ id, kind: hit.kind, title: titleOf(hit.kind, hit.data, look), refs, files: filesIn(hit.kind, hit.data).length, ...(merged === undefined ? {} : { mergedInto: merged }) });
    if (merged === undefined) removalLines.push(t('scriptoriumFix.check.entry', { kind: label(hit.kind), title: titleOf(hit.kind, hit.data, look) }));
    else removalLines.push(t('scriptoriumFix.check.merged', { title: titleOf(hit.kind, hit.data, look), into: titleOf('text', finalOf(merged) ?? {}, look) }));
  }

  /* -- a plan point that something still uses: removed, with a warning that lists the uses -------------------------------- */
  const afterAll = live();
  for (const { text, point, title } of pointChecks) {
    const uses: string[] = [];
    const mine = (p: string) => p === point || p.startsWith(`${point}/`);
    for (const e of afterAll) {
      if (e.kind === 'delivery' && ids(e.data, 'texts').includes(text)) {
        if (itemsOf(e.data, 'coverage').some((c) => mine(str(c, 'point')))) uses.push(t('scriptoriumFix.use.coverage', { title: titleOf(e.kind, e.data, look) }));
        if (itemsOf(e.data, 'added').some((c) => mine(str(c, 'after')))) uses.push(t('scriptoriumFix.use.added', { title: titleOf(e.kind, e.data, look) }));
      }
      if (e.kind === 'text' && e.id !== text && itemsOf(e.data, 'plan').some((p) => ids(p, 'include').includes(text) && [...tagsOf(p, 'skip'), ...tagsOf(p, 'order')].includes(point))) {
        uses.push(t('scriptoriumFix.use.block', { title: titleOf(e.kind, e.data, look) }));
      }
    }
    const own = finalOf(text) ?? {};
    if (itemsOf(own, 'improve').some((n) => mine(str(n, 'point')) || mine(str(n, 'after')))) uses.push(t('scriptoriumFix.use.notes'));
    const board = isObject(own.board) ? own.board as EntryData : {};
    const onBoard = itemsOf(board, 'groups').some((g) => tagsOf(g, 'points').includes(point)) || itemsOf(board, 'links').some((l) => str(l, 'from') === point || str(l, 'to') === point)
      || itemsOf(board, 'ways').some((w) => tagsOf(w, 'points').includes(point)) || (isObject(board.pins) && point in board.pins);
    if (onBoard) uses.push(t('scriptoriumFix.use.board'));
    const marker = new RegExp(`\\{point=("?)${point.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}\\1\\}`, 'u');
    if (marker.test(str(own, 'body'))) uses.push(t('scriptoriumFix.use.marker'));
    if (uses.length > 0) warnings.push(t('scriptoriumFix.warn.pointUsed', { title, point, list: uses.join('; ') }));
  }

  /* -- a delivery attached to another text ---------------------------------------------------------------------------------- */
  const moves: Move[] = [];
  const name = (id: string) => { const d = finalOf(id) ?? ownGet(id)?.data; return d === undefined ? id : titleOf('text', d, look); };
  for (const d of drafts) {
    if (d.kind !== 'delivery' || !d.existing || gone.has(d.id)) continue;
    const before = ids(ownGet(d.id)?.data ?? {}, 'texts');
    const after = ids(d.data, 'texts');
    if (JSON.stringify([...before].sort()) === JSON.stringify([...after].sort())) continue;
    moves.push({ id: d.id, title: titleOf(d.kind, d.data, look), from: before.map(name), to: after.map(name) });
  }

  /* a removed entry is never also saved */
  const kept = drafts.filter((d) => !gone.has(d.id));
  return { drafts: kept, added, removals, itemRemovals, replaced, moves, merges, remove: [...gone], mergedInto, warnings: [...requests.warnings, ...warnings], lines, removalLines };
}

/* -- 3. The preview: what is new, changed, removed, moved, replaced ----------------------------------------------------- */

export interface PreviewGroup { readonly key: 'new' | 'changed' | 'removed' | 'moved' | 'replaced'; readonly title: string; readonly lines: readonly string[] }

export function previewGroups(changes: readonly { readonly id: string; readonly kind: string; readonly title: string; readonly change: string; readonly fields: readonly string[] }[], fix: Pick<FixResult, 'removals' | 'itemRemovals' | 'replaced' | 'moves' | 'merges'>): PreviewGroup[] {
  const label = (kind: string) => kindOf(kind)?.label ?? kind;
  const moved = new Set(fix.moves.map((m) => m.id));
  const created = changes.filter((c) => c.change === 'new').map((c) => t('scriptoriumFix.preview.entry', { kind: label(c.kind), title: c.title || label(c.kind) }));
  const changed = changes.filter((c) => c.change === 'changed' && !moved.has(c.id)).map((c) => t('scriptoriumFix.preview.changed', { kind: label(c.kind), title: c.title || label(c.kind), fields: c.fields.join(', ') }));
  const removed: string[] = [];
  for (const r of fix.removals) {
    if (r.mergedInto !== undefined) continue;
    removed.push(t('scriptoriumFix.preview.entry', { kind: label(r.kind), title: r.title }));
    for (const ref of r.refs) removed.push(t(ref.cleared ? 'scriptoriumFix.preview.refCleared' : 'scriptoriumFix.preview.refDangles', { title: ref.title, fields: ref.fields.join(', ') }));
    if (r.files > 0) removed.push(t('scriptoriumFix.preview.files', { count: r.files }));
  }
  for (const i of fix.itemRemovals) removed.push(t('scriptoriumFix.preview.item', { title: i.title, field: i.field, item: i.label }));
  const movedLines = [
    ...fix.moves.map((m) => t('scriptoriumFix.preview.moved', { title: m.title, from: m.from.join(', ') || '—', to: m.to.join(', ') || '—' })),
    ...fix.merges.map((m) => t('scriptoriumFix.preview.merged', { from: m.fromTitle, into: m.intoTitle, deliveries: m.deliveries, items: m.items, refs: m.refs }))
  ];
  const replacedLines = fix.replaced.map((r) => t(r.kept > 0 ? 'scriptoriumFix.preview.replacedKept' : 'scriptoriumFix.preview.replaced', { title: r.title, field: r.field, before: r.before, after: r.after, kept: r.kept }));
  const groups: PreviewGroup[] = [
    { key: 'new', title: t('scriptoriumFix.group.new', { count: created.length }), lines: created },
    { key: 'changed', title: t('scriptoriumFix.group.changed', { count: changed.length }), lines: changed },
    { key: 'removed', title: t('scriptoriumFix.group.removed', { count: fix.removals.filter((r) => r.mergedInto === undefined).length + fix.itemRemovals.length }), lines: removed },
    { key: 'moved', title: t('scriptoriumFix.group.moved', { count: movedLines.length }), lines: movedLines },
    { key: 'replaced', title: t('scriptoriumFix.group.replaced', { count: replacedLines.length }), lines: replacedLines }
  ];
  return groups.filter((g) => g.lines.length > 0);
}

/** A fresh import id (all records of one import carry it). */
export const newImportId = (): string => newId();
