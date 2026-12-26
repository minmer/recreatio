/**
 * WAS DIE KI VORSCHLÄGT, PRÜFT DER AUTOR, BEVOR ES ÖFFENTLICH WIRD (2026-12-20).
 *
 * Ein Import ist die einzige Tür der KI (sie bleibt draussen: ein Polecenie zum Kopieren, ein JSON zurück). Was er an einem
 * Kazanie ändert, trägt danach eine Marke:
 *
 * <code>
 *   aiUnchecked: "yes", aiFields: "konspekt, kinds"    am Text, am Wygłoszenie, am Knoten, am Ganzen — die geänderten Felder
 *   proposed: "yes"                                    an jedem neuen oder geänderten Punkt: Berichtigung, Material, Paralleles
 * </code>
 *
 * Die Veröffentlichung (`publish.ts`) lässt Ungeprüftes weg. Was schon geprüft ist, geht durch einen Import nie verloren:
 * Punkte, die das Dokument nicht nennt, bleiben.
 */

import type { ImportBase } from '../../library/libraryJson';
import { ids, itemsOf, str, tagsOf, type EntryData } from '../../library/libraryKinds';
import { sameNote } from './context';

/** Je Art: die Felder, die öffentlich werden und darum eine Prüfung brauchen, und die Listen, deren Punkte einzeln zählen. */
export const CHECKED_FIELDS: Readonly<Record<string, readonly string[]>> = {
  text: ['subtitle', 'summary', 'readings', 'kinds', 'audience', 'topics', 'about', 'litDay', 'litCycle', 'konspekt', 'plan', 'body', 'further', 'board', 'origin', 'source', 'fiction', 'fictionNote', 'lang'],
  delivery: ['summary', 'transcript', 'readings'],
  node: ['intro', 'konspekt', 'readings', 'terms', 'tags'],
  project: ['intro', 'konspekt', 'readings', 'terms', 'kinds', 'topics']
};
export const ITEM_LISTS: Readonly<Record<string, readonly string[]>> = { text: ['materials', 'parallels', 'improve'], delivery: ['corrections'], node: ['materials'], project: ['materials'] };

type Item = Record<string, unknown>;
/** What an item says, whatever its id and its mark: two items that say the same are one. */
export const bareItem = (item: Item): string => JSON.stringify(Object.entries(item).filter(([k, v]) => k !== 'proposed' && k !== 'id' && v !== '' && v !== undefined).sort(([a], [b]) => a.localeCompare(b)));

/** Whether `there` is an accepted context note about the same words as `coming`. */
export const acceptedNote = (there: Item, coming: Item): boolean => there.proposed !== 'yes' && sameNote(there, coming);

/** Die Punkte einer Liste nach einem Import: bekannte behalten ihre Kennung, neue und geänderte sind Vorschläge, ungenannte bleiben. */
export function mergeItems(before: readonly Item[], incoming: readonly Item[]): Item[] {
  const used = new Set<Item>();
  const taken = new Set<string>();
  const out: Item[] = [];
  const put = (item: Item) => {
    let id = typeof item.id === 'string' && item.id !== '' ? item.id : 'm1';
    for (let n = 1; taken.has(id); n += 1) id = `m${n}`;
    taken.add(id);
    out.push({ ...item, id });
  };
  const next = incoming.map((one) => {
    /* 2026-12-26 — a context note I accepted is mine, also with words I changed: the file does not bring its own words back */
    const mine = before.find((b) => !used.has(b) && acceptedNote(b, one));
    if (mine !== undefined) { used.add(mine); return mine; }
    const match = before.find((b) => !used.has(b) && b.id === one.id) ?? before.find((b) => !used.has(b) && bareItem(b) === bareItem(one));
    if (match !== undefined) used.add(match);
    const { proposed: _given, ...rest } = one;
    if (match !== undefined && bareItem(match) === bareItem(one)) return match;
    return { ...rest, ...(match === undefined ? {} : { id: match.id }), proposed: 'yes' };
  });
  /* Erst, was schon da war (an seiner Stelle), dann das Neue. */
  for (const b of before) put(used.has(b) ? next.find((n) => n.id === b.id) ?? b : b);
  for (const n of next) if (!before.some((b) => b.id === n.id && used.has(b))) put(n);
  return out;
}

const emptyAsNull = (v: unknown): unknown => (v === undefined || v === '' || (Array.isArray(v) && v.length === 0) ? null : v);
const differs = (a: unknown, b: unknown): boolean => JSON.stringify(emptyAsNull(a)) !== JSON.stringify(emptyAsNull(b));
export const aiFieldsOf = (data: EntryData): string[] => (str(data, 'aiUnchecked') === 'yes' ? str(data, 'aiFields').split(',').map((f) => f.trim()).filter((f) => f !== '') : []);

interface Draft { readonly id: string; readonly kind: string; readonly data: EntryData; readonly existing: boolean }

/** Ein Text, dessen Daten schon sagen, dass er ein Kazanie ist. */
const saysSermon = (d: EntryData): boolean =>
  tagsOf(d, 'kinds').length > 0 || str(d, 'konspekt') !== '' || str(d, 'litDay') !== '' || itemsOf(d, 'materials').length > 0 || itemsOf(d, 'parallels').length > 0;

/** Nach dem Planen eines Imports, zuerst: die Listen zusammenführen — an Ort und Stelle, wie der übrige Plan. */
export function mergeProposals(drafts: readonly Draft[], base: ImportBase): void {
  for (const draft of drafts) {
    if (draft.kind === 'delivery' && str(draft.data, 'classArea') !== '') continue;
    const before: EntryData = draft.existing ? base.get(draft.id)?.data ?? {} : {};
    const data = draft.data as Record<string, unknown>;
    for (const list of ITEM_LISTS[draft.kind] ?? []) {
      const merged = mergeItems(itemsOf(before, list), itemsOf(data, list));
      if (merged.length === 0) delete data[list]; else data[list] = merged;
    }
  }
}

/** … und zuletzt: die geänderten Felder als ungeprüft merken. */
export function markProposals(drafts: readonly Draft[], base: ImportBase & { backlinks?(id: string): readonly { kind: string; data: EntryData }[] }): void {
  const held = new Set(drafts.filter((d) => d.kind === 'delivery' && str(d.data, 'classArea') === '').flatMap((d) => ids(d.data, 'texts')));
  for (const draft of drafts) {
    const fields = CHECKED_FIELDS[draft.kind];
    if (fields === undefined || (draft.kind === 'delivery' && str(draft.data, 'classArea') !== '')) continue;
    const before: EntryData = draft.existing ? base.get(draft.id)?.data ?? {} : {};
    const data = draft.data as Record<string, unknown>;
    if (draft.kind === 'text') {
      const sermon = saysSermon(data) || held.has(draft.id) || (base.backlinks?.(draft.id) ?? []).some((e) => e.kind === 'delivery' && str(e.data, 'classArea') === '');
      if (!sermon) continue;
    }
    /* Ein schon bestehender Knoten und das Ganze: die Marke setzt der Import selbst (`aiImproved`), für jedes Feld. */
    if (draft.existing && (draft.kind === 'node' || draft.kind === 'project')) continue;
    const changed = fields.filter((f) => differs(before[f], data[f]) && emptyAsNull(data[f]) !== null);
    const had = aiFieldsOf(before);
    const all = [...new Set([...had, ...changed])];
    if (all.length === 0) { delete data.aiUnchecked; delete data.aiFields; continue; }
    data.aiUnchecked = 'yes';
    data.aiFields = all.join(', ');
  }
}

/* -- Prüfen --------------------------------------------------------------------------------------------- */

/** Was an einem Eintrag noch niemand geprüft hat: Felder und Punkte. */
export interface Unchecked { readonly fields: readonly string[]; readonly items: readonly { readonly list: string; readonly id: string }[] }

export function uncheckedOf(kind: string, data: EntryData): Unchecked {
  const known = CHECKED_FIELDS[kind] ?? [];
  return {
    fields: aiFieldsOf(data).filter((f) => known.includes(f)),
    items: (ITEM_LISTS[kind] ?? []).flatMap((list) => itemsOf(data, list).flatMap((i) => (str(i, 'proposed') === 'yes' ? [{ list, id: str(i, 'id') }] : [])))
  };
}
export const uncheckedCount = (kind: string, data: EntryData): number => { const u = uncheckedOf(kind, data); return u.fields.length + u.items.length; };

/** Geprüft: ein Feld, ein Punkt — oder alles (`what` fehlt). */
export function checkedPatch(kind: string, data: EntryData, what?: { readonly field?: string; readonly list?: string; readonly id?: string }): EntryData {
  const out: EntryData = {};
  if (what === undefined || what.field !== undefined) {
    const left = what === undefined ? [] : aiFieldsOf(data).filter((f) => f !== what.field);
    out.aiFields = left.join(', ');
    out.aiUnchecked = left.length === 0 ? '' : 'yes';
  }
  for (const list of ITEM_LISTS[kind] ?? []) {
    if (what !== undefined && what.list !== list) continue;
    if (!itemsOf(data, list).some((i) => str(i, 'proposed') === 'yes')) continue;
    out[list] = itemsOf(data, list).map((i) => { if (what?.id !== undefined && str(i, 'id') !== what.id) return i; const { proposed: _p, ...rest } = i; return rest; });
  }
  return out;
}
