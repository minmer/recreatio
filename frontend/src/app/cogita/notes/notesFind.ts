/**
 * WHAT A CONNECTION CAN LEAD TO, AND WHAT IT IS CALLED (Cogita package 3) — the account's way. A connection leads to any
 * address of joint 1 (`core/address.ts`): a person, a group, an appointment, a text, a tower. To choose one, the window asks
 * what Ctrl K already finds (people, appointments: `askSources`; what this tab has open of the libraries and bases:
 * `libraryHits`; the groups) — READING them; my notes are never a source of any search (joint 8). An address typed or pasted
 * (or the lasting address of a tower, `#/workspace/learn/<base>/swiat/…/wieza/<id>`) is taken as it is.
 *
 * Names are read, never stored for a person (people are addressed by id): from „Osoby", the address book, the names
 * this browser may open, the groups, and what the open libraries call an entry.
 */

import { t } from '../../core/i18n';
import { containerPath, openedLibraryKind } from '../../library/library';
import { loadedStores } from '../../library/libraryStore';
import { contactPeople } from '../../people/knownPeople';
import { namesFor } from '../../people/names';
import { keptPeople, peopleHere } from '../../people/peopleList';
import { refKey } from '../../people/refs';
import { areasNow } from '../../people/sheetData';
import { searchHits, type SearchEntry } from '../../shell/search';
import { cogitaPath } from '../parts';
import { cleanAddress, refOf } from './notesModel';

/** One thing the picker offers. */
export interface Target {
  readonly address: string;
  readonly label: string;
  /** What it is, in words („Person", „Appointment"…). */
  readonly kind: string;
}

const UUID = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i;

/** What was typed, as an address: one of joint 1, or an app link that ends in an entry (a tower's lasting address). */
export function typedAddress(text: string): string | null {
  const clean = text.trim();
  const direct = cleanAddress(clean);
  if (direct !== null) return direct;
  if (!/^(#\/|https?:\/\/)/.test(clean)) return null;
  const m = UUID.exec(decodeURIComponent(clean.split('?')[0]!));
  return m === null ? null : m[1]!.toLowerCase();
}

/** A hit of Ctrl K's sources as an address — `null`: nothing a connection can lead to. */
export function addressOfHit(id: string): string | null {
  if (id.startsWith('person:')) return refOf(id.slice('person:'.length)) === null ? null : cleanAddress(id.slice('person:'.length));
  if (id.startsWith('event:') || id.startsWith('area:')) return cleanAddress(id);
  if (id.startsWith('entry:') || id.startsWith('doc:')) return cleanAddress(id.slice(id.indexOf(':') + 1));
  return null;
}

/** The account's way to find a target. */
export async function findTargets(query: string, max = 12): Promise<Target[]> {
  const q = query.trim();
  if (q === '') return [];
  const out: Target[] = [];
  const typed = typedAddress(q);
  if (typed !== null) out.push({ address: typed, label: q, kind: t('cogitaNotes.target.address') });
  const [more, opened, areas] = await Promise.all([
    import('../../shell/searchSourcesAll').then(() => import('../../shell/searchSources')).then((m) => m.askSources(q)).catch(() => [] as SearchEntry[]),
    import('../search').then((m) => m.libraryHits()).catch(() => [] as SearchEntry[]),
    areasNow().catch(() => [])
  ]);
  const groups: SearchEntry[] = areas.filter((a) => a.personal !== true && (a.name ?? '') !== '')
    .map((a) => ({ id: `area:${a.areaId}`, label: a.name ?? '', kind: t('cogitaNotes.target.group'), href: '' }));
  const seen = new Set(out.map((x) => x.address));
  for (const hit of searchHits(q, [...more, ...groups, ...opened], max * 2)) {
    const address = addressOfHit(hit.id);
    if (address === null || seen.has(address)) continue;
    seen.add(address);
    out.push({ address, label: hit.label, kind: hit.kind });
    if (out.length >= max) break;
  }
  return out;
}

/** The account's way to name addresses (people by what this browser may open; never stored). */
export async function namesOf(addresses: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const wanted = new Set(addresses);
  const rows = peopleHere()?.rows ?? (await keptPeople().catch(() => null))?.rows ?? [];
  for (const row of rows) for (const r of row.refs) if (wanted.has(refKey(r)) && row.name.trim() !== '') out.set(refKey(r), row.name);
  const left = () => [...wanted].filter((a) => !out.has(a));
  if (left().some((a) => a.startsWith('contact:'))) {
    for (const c of (await contactPeople().catch(() => null))?.people ?? []) if (wanted.has(refKey(c.ref))) out.set(refKey(c.ref), c.name);
  }
  const ids = left().filter((a) => a.startsWith('person:') || a.startsWith('link:')).map((a) => a.slice(a.indexOf(':') + 1));
  if (ids.length > 0) {
    const names = await namesFor(ids).catch(() => new Map<string, string>());
    for (const a of left()) { const n = names.get(a.slice(a.indexOf(':') + 1)); if (n !== undefined && n.trim() !== '') out.set(a, n); }
  }
  if (left().some((a) => a.startsWith('area:'))) {
    for (const area of await areasNow().catch(() => [])) if (wanted.has(`area:${area.areaId}`) && (area.name ?? '') !== '') out.set(`area:${area.areaId}`, area.name ?? '');
  }
  for (const a of left()) {
    const store = loadedStores().find((s) => s.get(a) !== undefined);
    const entry = store?.get(a);
    if (store !== undefined && entry !== undefined) out.set(a, store.title(entry));
  }
  return out;
}

/** Where a tap on a thing leads — `null`: it does not open from here (a person and a group open their windows instead). */
export function hrefOf(address: string): string | null {
  if (cleanAddress(address) !== address || address.includes(':')) return null;
  const store = loadedStores().find((s) => s.own(address) !== undefined);
  if (store === undefined) return null;
  return openedLibraryKind(store.libraryId) === 'knowledge' ? cogitaPath(store.libraryId, 'wpisy', address) : containerPath(store.libraryId, address);
}
