/**
 * REFERENCES — `publicOnly.ts` AT WORK (decision D70). What the owner could do before keeps working: in the collections that existed before
 * nothing is refused; the preview of an import says in one line how many references lead visitors to a closed door (`hiddenInPlan`), and the
 * editor says it quietly beside the reference (`HiddenNote.tsx`). Refused, before a save (`library/libraryStore.ts` `prepare`), are only
 * the new ready-made kinds `lexicon/…`, and texts with their versions.
 */

import { t } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { openedLibraryKind, openedLibraryNames, openedLibraryRow, orbisRows } from '../library/library';
import type { LibraryStore } from '../library/libraryStore';
import { lexiconKindOf } from '../cogita/lexicon/scheme';
import { CHECKED_COLLECTIONS, hiddenIn, newlyHidden, readByAll, type Hidden, type PublicWorld } from './publicOnly';

type Data = Readonly<Record<string, unknown>>;
type Stores = readonly LibraryStore[];
interface Names { readonly entry: (id: string, store: LibraryStore) => string }

/** Is this a collection whose references are checked: public, and not one that saves while one writes? */
export const checksReferences = (libraryId: string): boolean =>
  readByAll(openedLibraryRow(libraryId)) === true && CHECKED_COLLECTIONS.has(openedLibraryKind(libraryId) ?? '');

const worldOf = (resolve: (token: string) => string | undefined, stores: Stores, names: Names): PublicWorld => ({
  resolve,
  homeOf: (id) => {
    const store = stores.find((s) => s.own(id) !== undefined || s.ownsHeavy(id));
    return store === undefined ? undefined : { libraryId: store.libraryId, name: openedLibraryNames().get(store.libraryId) ?? '', title: names.entry(id, store) };
  },
  isPublic: (id) => readByAll(openedLibraryRow(id) ?? orbisRows().find((r) => r.libraryId === id))
});
const bare: Names = { entry: () => '' };
async function titles(): Promise<Names> {
  const { hitTitle } = await import('../library/refLabels');
  return { entry: (id, store) => { const e = store.own(id); return e === undefined ? '' : hitTitle(e, store); } };
}

/** An entry of a ready-made kind of the new Lexicon (`lexicon/term` …), its kind own or from a source. */
export const ofNewKind = (data: Data, stores: Stores): boolean => (Array.isArray(data._kinds) ? data._kinds as unknown[] : []).some((k) => {
  if (typeof k !== 'string') return false;
  for (const s of stores) { const kind = s.get(k); if (kind !== undefined) return lexiconKindOf({ entry: () => kind }, k) !== null; }
  return false;
});

/** What is wrong and what to do, one sentence each; `here`: the name of the public collection. */
export function hiddenText(list: readonly Hidden[], here: string): string[] {
  const seen = new Set<string>();
  return list.flatMap((h) => {
    if (seen.has(h.target)) return [];
    seen.add(h.target);
    return [t('refs.public.entry', { here, name: h.name || t('refs.unnamed'), title: h.title || t('refs.anEntry') })];
  });
}
/** One line for all of them: how many, and the first names. */
export function hiddenLine(list: readonly Hidden[]): string {
  const names = [...new Map(list.map((h) => [h.target, h])).values()].map((h) => (h.target === h.libraryId ? h.name || t('refs.unnamed') : t('refs.public.one', { title: h.title || t('refs.anEntry'), name: h.name || t('refs.unnamed') })));
  return names.length === 0 ? '' : t('refs.public.warning', { count: names.length, names: names.slice(0, 3).join(', ') + (names.length > 3 ? ' …' : '') });
}

/** Refuses an entry of a new kind that would lead visitors of a public collection into a hidden one. What stood there before stays. */
export async function refuseHidden(libraryId: string, kind: string, data: Data, before: Data | undefined, resolve: (token: string) => string | undefined, stores: Stores): Promise<void> {
  if (!checksReferences(libraryId) || !guarded(kind, data, stores)) return;
  if (newlyClosed(kind, data, before, worldOf(resolve, stores, bare), stores).length === 0) return;
  const found = newlyClosed(kind, data, before, worldOf(resolve, stores, await titles()), stores);
  throw new WorkspaceError(hiddenText(found, openedLibraryNames().get(libraryId) ?? '').slice(0, 5).join(' '));
}

/** The names of the hidden collections these fields lead into, for the line beside a reference; never a refusal. */
export function hiddenNames(libraryId: string, kind: string, data: Data, resolve: (token: string) => string | undefined, stores: Stores): string[] {
  if (!checksReferences(libraryId)) return [];
  return [...new Set(hiddenIn(kind, data, worldOf(resolve, stores, bare)).map((h) => h.name || t('refs.unnamed')))];
}

/** The kinds of texts and their versions (`library/versions/kinds.ts`) came with the rule: nothing public of theirs leads to something closed. */
const VERSIONED: ReadonlySet<string> = new Set(['wording', 'textwork', 'passage']);
const guarded = (kind: string, data: Data, stores: Stores): boolean => VERSIONED.has(kind) || (kind === 'entity' && ofNewKind(data, stores));

/**
 * A version that only points at its words (`from`) shows nothing where the book's text lies in closed collections only, also when the book itself
 * stands in a public one. A text nobody here has open is not judged.
 */
function hiddenWords(data: Data, before: Data | undefined, world: PublicWorld, stores: Stores): Hidden[] {
  const workOf = (d: Data | undefined): string => { const from = d?.from as { in?: unknown; work?: unknown } | undefined; return from?.in === 'source' && typeof from.work === 'string' ? from.work : ''; };
  const work = workOf(data);
  if (work === '' || workOf(before) === work) return [];
  const homes = stores.filter((s) => s.ownTexts(work).length > 0);
  if (homes.length === 0 || homes.some((s) => world.isPublic(s.libraryId) !== false)) return [];
  const home = homes[0]!;
  return [{ target: work, field: 'from', libraryId: home.libraryId, name: openedLibraryNames().get(home.libraryId) ?? '', title: world.homeOf(work)?.title ?? '' }];
}
const newlyClosed = (kind: string, data: Data, before: Data | undefined, world: PublicWorld, stores: Stores): Hidden[] =>
  [...newlyHidden(kind, data, before, world), ...(kind === 'wording' ? hiddenWords(data, before, world, stores) : [])];

interface Planned { readonly id: string; readonly kind?: string; readonly data: Data }
/** The same for a whole import, before anything is saved: what saving will refuse (`refused`, new kinds only), and one line about all others. */
export async function hiddenInPlan(libraryId: string, planned: readonly Planned[], beforeOf: (id: string) => Data | undefined, resolve: (token: string) => string | undefined, stores: Stores): Promise<{ readonly refused: readonly string[]; readonly warning: string }> {
  if (!checksReferences(libraryId)) return { refused: [], warning: '' };
  const world = worldOf(resolve, stores, bare);
  const some = planned.filter((p) => hiddenIn(p.kind ?? 'entity', p.data, world).length > 0 || (p.kind === 'wording' && hiddenWords(p.data, beforeOf(p.id), world, stores).length > 0));
  if (some.length === 0) return { refused: [], warning: '' };
  const named = worldOf(resolve, stores, await titles());
  const refused = some.filter((p) => guarded(p.kind ?? 'entity', p.data, stores)).flatMap((p) => newlyClosed(p.kind ?? 'entity', p.data, beforeOf(p.id), named, stores));
  const ids = new Set(refused.map((h) => h.target));
  const others = some.flatMap((p) => hiddenIn(p.kind ?? 'entity', p.data, named)).filter((h) => !ids.has(h.target));
  return { refused: hiddenText(refused, openedLibraryNames().get(libraryId) ?? ''), warning: hiddenLine(others) };
}
