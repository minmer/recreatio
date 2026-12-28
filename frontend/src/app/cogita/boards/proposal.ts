/**
 * WHAT AN IMPORT BRINGS IS A PROPOSAL UNTIL THE AUTHOR ACCEPTS IT (2026-12-27) — for cards, issues and boards: not a mark inside the entry,
 * but an entry of its own (kind `proposal`): "this is what X should become". The accepted entry stays exactly as it was. Why so:
 *
 * <code>
 *   visitors   a public base is handed out whole, sealed under a key everybody has; the service cannot look inside. It leaves out the KIND
 *              `proposal` (as `trash` and `importlog`, `Library.Areas.cs`), so an unaccepted word never reaches anybody
 *   the old words   lie beside the new ones without being kept twice
 * </code>
 *
 * For the author the base is shown as it would be with everything accepted (`seenOf`): a proposed entry stands under its future id, with
 * `_proposed` ("new" or "changed"), `_was` (the accepted data) and `_pid` (the entry that proposes it). Only entries of kinds that serve the
 * boards (`KindDef.boards`) and documents `board` are ever proposed; everything else of a base is imported as before.
 */

import type { Entry, LibraryStore, SaveInput } from '../../library/libraryStore';
import type { EntryData } from '../../library/libraryKinds';
import { isObject, trimmed as str } from '../../core/jsonKit';

export const PROPOSAL = 'proposal';

/** What a proposal says: the id and kind of the entry it wants to become, and its data. */
export interface ProposalData {
  readonly of: string;
  readonly as: string;
  readonly data: EntryData;
  /** The author has accepted the board itself; it only waits for cards that are not accepted yet. */
  readonly ok?: boolean;
  /** "Not mine": kept only so that the same file does not ask again. */
  readonly no?: boolean;
  /** Not refused but the same as another one (`join.ts`): the entry that stands for it. */
  readonly to?: string;
  readonly at?: string;
}

export function readProposal(data: EntryData): ProposalData | null {
  const of = str(data.of);
  const as = str(data.as);
  if (of === '' || as === '' || !isObject(data.data)) return null;
  return { of, as, data: data.data, ...(data.ok === true ? { ok: true } : {}), ...(data.no === true ? { no: true } : {}), ...(str(data.to) === '' ? {} : { to: str(data.to) }), ...(str(data.at) === '' ? {} : { at: str(data.at) }) };
}

/** The marks `seenOf` puts on what it shows; never stored. */
export const SHOWN_MARKS = ['_proposed', '_was', '_pid', '_waits'] as const;
export const withoutShown = (data: Readonly<Record<string, unknown>>): Record<string, unknown> => Object.fromEntries(Object.entries(data).filter(([k]) => !(SHOWN_MARKS as readonly string[]).includes(k)));

export type ProposedState = 'new' | 'changed';
/** Whether an entry (or an entity) is shown from a proposal: `null` — accepted. */
export const proposedState = (data: Readonly<Record<string, unknown>> | undefined): ProposedState | null => (data?._proposed === 'new' || data?._proposed === 'changed' ? data._proposed : null);
export const oldWords = (data: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> | null => (isObject(data._was) ? data._was : null);

export interface Seen {
  readonly list: readonly Entry[]; readonly byId: ReadonlyMap<string, Entry>; readonly pending: ReadonlyMap<string, Entry>;
  /** What the author did not want, under its id: shown nowhere, only its name is still known (an import does not bring it back). */
  readonly refused: ReadonlyMap<string, Entry>;
}

type Readable = Pick<LibraryStore, 'all' | 'revision'> & { readonly content?: number };
const made = new WeakMap<object, { readonly at: number; readonly seen: Seen }>();
const NOTHING: ReadonlyMap<string, Entry> = new Map();

/** The entries of a store as its author sees them. Without proposals: the store's own list, at no cost. */
export function seenOf(store: Readable): Seen {
  const at = store.content ?? store.revision;
  const had = made.get(store);
  if (had !== undefined && had.at === at) return had.seen;
  const all = store.all();
  const seen = all.some((e) => e.kind === PROPOSAL) ? overlay(all) : { list: all, byId: NOTHING, pending: NOTHING, refused: NOTHING };
  made.set(store, { at, seen });
  return seen;
}

export function overlay(all: readonly Entry[]): Seen {
  const pending = new Map<string, Entry>();
  const refused = new Map<string, Entry>();
  for (const e of all) {
    if (e.kind !== PROPOSAL) continue;
    const p = readProposal(e.data);
    if (p === null) continue;
    if (p.no === true) { refused.set(p.of, { ...e, id: p.of, kind: p.as, data: { ...p.data, _pid: e.id, ...(p.to === undefined ? {} : { _to: p.to }) } }); continue; }
    const had = pending.get(p.of);
    if (had === undefined || had.updatedAt < e.updatedAt) pending.set(p.of, e);
  }
  const byId = new Map<string, Entry>();
  const shown = (from: Entry, was: Entry | undefined): Entry => {
    const p = readProposal(from.data)!;
    const data: Record<string, unknown> = { ...p.data, _proposed: was === undefined ? 'new' : 'changed', _pid: from.id, ...(p.ok === true ? { _waits: true } : {}) };
    if (was !== undefined) { data._was = was.data; for (const k of ['_ref', '_refs'] as const) if (was.data[k] !== undefined) data[k] = was.data[k]; }
    const one: Entry = { ...from, id: p.of, kind: was?.kind ?? p.as, data };
    byId.set(p.of, one);
    return one;
  };
  const list = all.map((e) => { const p = pending.get(e.id); return p === undefined ? e : shown(p, e); });
  for (const [of, p] of pending) if (!byId.has(of)) list.push(shown(p, undefined));
  return { list, byId, pending, refused };
}

const plain = (data: Readonly<Record<string, unknown>>): string => JSON.stringify(Object.entries(data).filter(([k, v]) => k !== '_part' && v !== undefined && v !== null && v !== '').sort(([a], [b]) => (a < b ? -1 : 1)));

/**
 * What is written for a proposed entry: a row of kind `proposal`; the one that waits already is changed, not a second one laid beside it.
 * `null`: the file says what is accepted anyway, so nothing waits (any more).
 */
export function proposalRow(input: SaveInput, accepted: Entry | undefined, waiting: Entry | undefined, newId: () => string): SaveInput | null {
  if (accepted !== undefined && plain(accepted.data) === plain(input.data)) return null;
  const had = waiting === undefined ? null : readProposal(waiting.data);
  const same = had !== null && plain(had.data) === plain(input.data);
  return {
    id: waiting?.id ?? newId(), kind: PROPOSAL,
    data: { of: input.id ?? '', as: input.kind, data: input.data, at: same && had.at !== undefined ? had.at : new Date().toISOString(), ...(same && had.ok === true ? { ok: true } : {}), ...(same && had.no === true ? { no: true } : {}) }
  };
}
