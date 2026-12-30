/**
 * THE EARLIER WORLDS OF AN ACCOUNT (Lexicon → earlier worlds): the knowledge collections made before Orbis in which somebody can learn. A plain
 * Lexicon and the knowledge of a work are none. "Put aside" is a date in the settings of the collection: whoever writes there sets it and takes
 * it back, for everybody; nothing is deleted, every address goes on working. It never takes a world away from somebody who has learned in it: for
 * them it stays in the list, and the entry in the menu stays (`earlierShown.ts`). The entry goes only when there is nothing: no earlier world left,
 * nothing due, no lesson, no answers. As long as one of these cannot be asked, it stays.
 *
 * What a collection is, is looked up once and remembered on this device: under the account, sealed (`core/copies.ts`), as `orbis/transfer/memory.ts`
 * does it for the way back. As long as nobody can say it, it counts as an earlier world: the entry is never missing by mistake.
 */

import { copiesOf, keepText, keptText } from '../../core/copies';
import { isObject, str } from '../../core/jsonKit';
import type { Ring } from '../../core/keys';
import { forgetOnLeaving } from '../../core/leaving';
import { loadMe } from '../../core/me';
import { call, whoNow } from '../../core/session';
import { libraryKindOf, openEntry, type LibraryRow, type SealedEntry } from '../../library/library';
import { storeOf } from '../../library/libraryStore';
import { areaKeysFor } from '../../chat/chat';
import { holderOfMe } from '../holders';
import { answeredThere, loadDue } from '../learn';
import { loadSessions } from '../live';
import { rememberEarlier } from './earlierShown';

export interface Earlier {
  readonly library: string;
  readonly version: string;
  /** Somebody can learn in it. */
  readonly world: boolean;
  /** Since when it is put aside. */
  readonly aside: string | null;
  /** Somebody of this account learned in it. Asked only where it is put aside. Missing: nobody could say yet, which counts as yes. */
  readonly mine?: boolean;
  /** When "no" was heard; it holds for a day. */
  readonly asked?: number;
}
/** Is it out of the way for this account? */
export const isAway = (one: Earlier | undefined): boolean => one !== undefined && one.aside !== null && one.mine === false;
const DAY = 86_400_000;

const NAME = 'earlier-worlds';
let held: { readonly account: string | null; readonly notes: Map<string, Earlier> } | null = null;

const idOf = (row: Pick<LibraryRow, 'libraryId'>): string => row.libraryId.toLowerCase();
const versionOf = (row: LibraryRow): string => (str(row.updatedAt) === '' ? '' : `${row.updatedAt}#${row.entries}`);

async function notes(): Promise<Map<string, Earlier>> {
  const account = copiesOf()?.accountId ?? null;
  if (held !== null && held.account === account) return held.notes;
  const found = new Map<string, Earlier>();
  try {
    const raw: unknown = JSON.parse(await keptText(NAME).catch(() => null) ?? '{}');
    if (isObject(raw) && raw.v === 1 && Array.isArray(raw.notes)) for (const n of raw.notes) if (isObject(n) && str(n.library) !== '') found.set(str(n.library), { library: str(n.library), version: str(n.version), world: n.world !== false, aside: str(n.aside) || null, ...(typeof n.mine === 'boolean' ? { mine: n.mine } : {}), ...(typeof n.asked === 'number' ? { asked: n.asked } : {}) });
  } catch { /* Damaged: looked up anew. */ }
  held = { account, notes: found };
  return found;
}

/** The first page of these kinds: enough to know whether there is one. */
const some = (row: LibraryRow, kinds: string): Promise<{ readonly entries: readonly SealedEntry[] }> =>
  call(`/workspace/library/${encodeURIComponent(row.libraryId)}/entries?light=1&kinds=${kinds}&paged=1`);
const living = (list: readonly SealedEntry[], kinds: string): boolean => list.some((e) => e.deletedAt === null && kinds.split(',').includes(e.kind));

async function look(ring: Ring, row: LibraryRow, had: Earlier | undefined): Promise<Earlier> {
  const few = 'settings,view,flow,episode,template', { entries } = await some(row, few);
  const settings = entries.find((e) => e.kind === 'settings' && e.deletedAt === null);
  const data = settings === undefined ? undefined : (await openEntry(await areaKeysFor(ring, row.areaId, [settings.epoch]), settings))?.data;
  const learnt = data?.purpose !== 'work' && (had?.world === true || living(entries, 'view,flow,episode,template') || living((await some(row, 'question')).entries, 'question'));
  return { library: idOf(row), version: versionOf(row), world: learnt, aside: str(data?.putAside) || null, ...(had?.mine === undefined ? {} : { mine: had.mine }), ...(had?.asked === undefined ? {} : { asked: had.asked }) };
}

/** Did anybody of this account learn in it? `null`: nobody can say now. */
async function learnedIn(library: string): Promise<boolean | null> {
  const who = whoNow(), me = who === null ? null : await loadMe(who).catch(() => null);
  if (me === null) return null;
  const said = await Promise.all(me.roles.filter((r) => r.kind === 'person').map((r) => answeredThere(holderOfMe(me, r.id), library).catch(() => null)));
  return said.includes(true) ? true : said.includes(null) ? null : false;
}
/** Something due, or a lesson that waits or runs, wherever it is: also where no collection of this account is left. Throws when nobody can say. */
async function waits(): Promise<boolean> {
  const [{ due }, { sessions }] = await Promise.all([loadDue(), loadSessions()]);
  return due.length > 0 || sessions.some((s) => s.state === 'lobby' || s.state === 'running');
}

/** What each of these collections is. One that cannot be looked at now counts as it was, a new one as an earlier world. */
export async function earlierOf(ring: Ring, rows: readonly LibraryRow[]): Promise<ReadonlyMap<string, Earlier>> {
  const known = await notes(), mine = rows.filter((r) => libraryKindOf(r) === 'knowledge'), out = new Map<string, Earlier>();
  let fresh = false;
  for (const row of mine) {
    const id = idOf(row), had = known.get(id);
    let now = had !== undefined && had.version !== '' && had.version === versionOf(row) ? had : undefined;
    if (now === undefined) { now = await look(ring, row, had).catch(() => undefined); if (now !== undefined) { known.set(id, now); fresh = true; } }
    let one = now ?? had ?? { library: id, version: '', world: true, aside: null };
    if (one.world && one.aside !== null && one.mine !== true && !(one.mine === false && Date.now() - (one.asked ?? 0) < DAY)) {
      const { mine: _was, asked: _then, ...rest } = one, mine = await learnedIn(id);
      one = mine === null ? rest : { ...rest, mine, ...(mine ? {} : { asked: Date.now() }) };
      if (known.has(id)) { known.set(id, one); fresh = true; }
    }
    out.set(id, one);
  }
  for (const id of [...known.keys()]) if (!out.has(id)) { known.delete(id); fresh = true; }
  if (fresh) void keepText(NAME, JSON.stringify({ v: 1, notes: [...known.values()] }));
  rememberEarlier([...out.values()].every((one) => !one.world || isAway(one)) && !await waits().catch(() => true));
  return out;
}

/** PUT IT ASIDE for everybody, or back on the list. Only for who writes there. */
export async function setAside(ring: Ring, row: LibraryRow, on: boolean): Promise<void> {
  const { CogitaLibrary } = await import('../store');
  const store = storeOf(ring, row);
  await store.sync();
  const aside = on ? new Date().toISOString() : undefined;
  await new CogitaLibrary(store, true).saveSettings({ putAside: aside });
  const known = await notes(), had = known.get(idOf(row));
  known.set(idOf(row), { library: idOf(row), world: had?.world ?? true, version: '', aside: aside ?? null, ...(had?.mine === true ? { mine: true } : {}) });
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => { held = null; });
