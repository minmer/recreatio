/**
 * 2026-12-26 — ONE HOME, OTHERS ADD (documentation/COGITA-WORLDS.md, 4a). A knowledge base may be an ADDITION to one other base, its home.
 * Only the addition says so (the sealed entry `circle`, `library/circles.ts`, with exactly one id); the home holds no word of it, and who
 * reads only the home finds no trace — not here either: additions are found only among the bases this account reads (`near.ts`).
 * <code>
 *   homeIdOf(store)          the home this base names, or null
 *   additionsOf(home, …)     the bases that name this home
 *   homeChoice(…)            may this base become an addition to that one? no chains: a home is nobody's addition, an addition nobody's home
 *   saveHome(lib, …)         the statement, and in the same save the name the addition calls its home by (`settings.worlds`, for "@@name:@…")
 *   additionsKnown(home)     the additions this tab knows of now, without asking (the import holds a file that would name one, `homeChecks.ts`)
 * </code>
 * The hooks of the pages: `useHome.ts`.
 */

import { forgetOnLeaving } from '../../core/leaving';
import { newId } from '../../core/ids';
import { CIRCLE_KIND, statementData, statementEntry, statementOf } from '../../library/circles';
import type { LibraryStore } from '../../library/libraryStore';
import type { Learner } from '../learn';
import type { CogitaLibrary, WorldRef } from '../store';
import { handleFrom, withWorld } from '../worlds';
import { nearsNow, type Near } from './near';

/** The home this base says it belongs to (only the first: a knowledge base has exactly one). */
export const homeIdOf = (store: Pick<LibraryStore, 'libraryId' | 'all'>): string | null => statementOf(store)?.wider[0] ?? null;

/** What is known of a world, as far as it counts here (`Near`). */
export type Homed = Pick<Near, 'libraryId' | 'home'> & Partial<Pick<Near, 'worlds'>>;

/** The additions to `homeId` among these worlds. */
export const additionsOf = <W extends Homed>(homeId: string, nears: Iterable<W>): W[] =>
  [...nears].filter((n) => n.home === homeId.toLowerCase() && n.libraryId.toLowerCase() !== homeId.toLowerCase());

/** What a page found out about the additions of a home (`useHome.ts`), beside what the tab asked for itself. */
const found = new Map<string, readonly Near[]>();
export const noteAdditions = (homeId: string, list: readonly Near[]): void => { if (list.length === 0) found.delete(homeId); else found.set(homeId, list); };
export function additionsKnown(homeId: string): Near[] {
  const out = new Map((found.get(homeId) ?? []).map((n) => [n.libraryId, n] as const));
  for (const n of nearsNow()) if (n.known) { if (additionsOf(homeId, [n]).length > 0) out.set(n.libraryId, n); else out.delete(n.libraryId); }
  return [...out.values()];
}

/**
 * May `here` become an addition to `there`?  `added`: others add to `here`, it is a home itself · `adds`: `there` is an addition itself ·
 * `names`: `there` already names `here` in its list of worlds — it would hold a word of its addition, so it has to go there first.
 */
export function homeChoice(here: string, there: Homed, nears: Iterable<Homed>): 'ok' | 'self' | 'added' | 'adds' | 'names' {
  const self = here.toLowerCase();
  if (there.libraryId.toLowerCase() === self) return 'self';
  if (additionsOf(self, nears).length > 0) return 'added';
  if (there.home !== undefined) return 'adds';
  return (there.worlds ?? []).some((w) => w.id.toLowerCase() === self) ? 'names' : 'ok';
}

/** Say the home (or `null`: a world of its own again). One save: both entries or none. Nothing else changes, here or there. */
export async function saveHome(lib: CogitaLibrary, home: { readonly libraryId: string; readonly name: string; readonly handle?: string } | null): Promise<void> {
  const { store } = lib;
  const had = statementEntry(store);
  const all = store.all().filter((e) => e.kind === CIRCLE_KIND).map((e) => e.id);
  if (home === null) { if (all.length > 0) await store.saveAll([], undefined, all); return; }
  const settings = lib.settingsEntry();
  const add: WorldRef = { id: home.libraryId, handle: home.handle ?? handleFrom(home.name), name: home.name };
  const worlds = withWorld(lib.settings().worlds, add);
  await store.saveAll([
    { id: had?.id ?? newId(), kind: CIRCLE_KIND, data: statementData([home.libraryId]) },
    ...(worlds === null ? [] : [{ id: settings?.id ?? newId(), kind: 'settings', data: { ...(settings?.data ?? {}), worlds } }])
  ], undefined, all.filter((id) => id !== had?.id));
}

/** 2026-12-26 — the two learners inside the one of the joined view (`joinedLearner.ts`), asked for without loading it; `null`: an ordinary one. */
export function learnersOf(learner: Learner | null): { readonly home: Learner; readonly own: Learner } | null {
  const both = learner as (Learner & { readonly home?: Learner; readonly own?: Learner }) | null;
  return both?.home === undefined || both.own === undefined ? null : { home: both.home, own: both.own };
}

/** How many own entries are of a kind that stands only in the home: without it they are shown without their fields. */
export function leansOnHome(lib: CogitaLibrary): number {
  const lent = new Set(lib.refKinds.filter((k) => lib.isLent(k.id)).map((k) => k.id));
  return lent.size === 0 ? 0 : lib.entities().filter((e) => lib.isOwn(e.id) && e.kinds.some((k) => lent.has(k))).length;
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  found.clear();
});
