/**
 * 2026-12-25 — A BASE OPENED FROM OUTSIDE COGITA, FOR JOINT 9 (Cogita package 4). The cheapest path there is, the same the links
 * between worlds take (`worlds.ts` `openWorld`): the list of readable bases (once per tab), the base's store (the copy of this device,
 * then what changed since, opened in the browser), its sources; its questions (`lib.cards`, kept per store state: the world screen
 * finds them made); the learner of this account as the world screen makes it (`holderOfMe`, read only: no answer goes out from here),
 * kept per base for this account — loading it again only fetches what came since, and takes in what another learner of the same
 * person held in this window (the map's answers are there at once). Browser-only; `learnHereLoad.ts` reads it.
 */

import type { Me } from '../../core/me';
import { libraryWhere } from '../../library/library';
import { loadedStores } from '../../library/libraryStore';
import type { Card } from '../cardBasics';
import { holderOfMe } from '../holders';
import { learnFeatures, Learner } from '../learn';
import type { CogitaLibrary } from '../store';
import { along } from '../worlds/cut/along';
import { openWorld } from '../worlds';

/** The bases these entries are in, in the order of the entries (the open stores of this tab first, else `/library/where`). */
export async function basesOf(ids: readonly string[]): Promise<string[]> {
  const home = new Map<string, string>();
  const ask: string[] = [];
  const open = loadedStores();
  for (const id of ids) {
    const s = open.find((x) => x.own(id) !== undefined);
    if (s === undefined) ask.push(id); else home.set(id.toLowerCase(), s.libraryId);
  }
  if (ask.length > 0) {
    const found = await libraryWhere(ask.slice(0, 400)).catch(() => ({ found: [] as readonly { entryId: string; libraryId: string }[] }));
    for (const f of found.found) home.set(f.entryId.toLowerCase(), f.libraryId);
  }
  const out: string[] = [];
  for (const id of ids) { const b = home.get(id.toLowerCase()); if (b !== undefined && !out.includes(b)) out.push(b); }
  return out;
}

/** The base, read only (`null`: no knowledge base this account reads). */
export const openBase = (me: Me, libraryId: string): Promise<CogitaLibrary | null> => openWorld(me, libraryId);

/** Its questions, as the world screen makes them. */
export async function cardsOf(lib: CogitaLibrary): Promise<readonly Card[]> {
  return lib.cardsReady('learn') ?? (await lib.cards('learn')).cards;
}

/* Per account (a new sign-in is a new `Me`): one learner per base. */
const learners = new WeakMap<Me, Map<string, { readonly learner: Learner; loading: Promise<void> | null }>>();

/** The learner of this account in this base, with what is known now (not read at all, e.g. without network and copy: nothing conquered). */
export async function learnerOf(me: Me, lib: CogitaLibrary): Promise<Learner> {
  const { libraryId } = lib;
  /* whether the service keeps runs (the levels of the map depend on it), once per window */
  await learnFeatures().catch(() => undefined);
  let mine = learners.get(me);
  if (mine === undefined) { mine = new Map(); learners.set(me, mine); }
  let held = mine.get(libraryId);
  if (held === undefined) { held = { learner: new Learner(libraryId, holderOfMe(me), null), loading: null }; mine.set(libraryId, held); }
  const h = held;
  await along(h.learner, lib);
  const loading = h.loading ?? (h.loading = h.learner.load().finally(() => { h.loading = null; }));
  await loading.catch(() => undefined);
  return h.learner;
}
