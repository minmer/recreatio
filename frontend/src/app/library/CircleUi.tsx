/**
 * 2026-12-25 — CIRCLES ON THE PAGE (order „Circles", packages 2 and 3): the quiet line „You write in … · also shown …", the mark of
 * a circle, „Show as …", the statement „belongs to" in the settings, and what narrower circles add to one thing.
 * <code>
 *   useCircles(store)      the sets over the open stores (`circles.ts`), new when a store changes
 *   CircleMark             „◐ name" — the name of the circle a piece comes from, never colour alone
 *   CircleLine             at the top of a Library, Scriptorium or Liturgia that takes part in a set; switching keeps the page
 *   BelongsBox             settings: which wider collections this one belongs to (sealed here, rule 4)
 *   showAs                 „Show as …" for this tab: a circle of the set, or a visitor without an account
 *   CircleFills            gives a text page what the readable narrower circles put into its named places, and lists the rest
 * </code>
 * Rights stay where they are: nothing here opens a collection the reader could not open before; it only shows what is open.
 */

import { forgetOnLeaving } from '../core/leaving';
import { useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';

import { useT, type T } from '../core/i18n';
import { toast } from '../ui/dialogs';
import { additionsTo, combine, type Combined } from './additions';
import { CIRCLE_KIND, readByCircle, setsOfStores, statementData, statementEntry, statementOf, widerChoices, type CircleSets } from './circles';
import { containerPath, openedLibraryKind, openedLibraryNames, openedLibraryRow, type OpenLibrary } from './library';
import { kindOf, type LibEntry } from './libraryKinds';
import { librariesForgottenEpoch, loadedStores, onLibrariesForgotten, type LibraryStore } from './libraryStore';
import { parseMarkup } from './libraryMarkup';
import { Blocks, PlaceFillsContext } from './markupView';

function MarkupBlock({ source, look }: { source: string; look: LibraryStore }) {
  const blocks = useMemo(() => parseMarkup(source), [source]);
  return <div className="lib-text"><Blocks blocks={blocks} look={look} notes={null} prefix="add-" /></div>;
}

/* -- the sets ----------------------------------------------------------------------------------------------------------------- */

/** The sets over every open store; recomputed when one changes (a store's revision moves with its peers'). */
export function useCircles(store: Pick<LibraryStore, 'revision'> | null): CircleSets {
  /* 2026-12-25 — after signing out the open stores are gone: the page draws again, without what narrower circles added */
  const forgotten = useSyncExternalStore(onLibrariesForgotten, librariesForgottenEpoch, librariesForgottenEpoch);
  const stamp = loadedStores().map((s) => `${s.libraryId}:${s.revision}`).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => setsOfStores(loadedStores()), [stamp, store?.revision, forgotten]);
}

export const circleName = (libraryId: string): string => openedLibraryNames().get(libraryId) ?? openedLibraryNames().get(libraryId.toLowerCase()) ?? '';
const isPublic = (libraryId: string): boolean => openedLibraryRow(libraryId)?.areaPublic === true || openedLibraryRow(libraryId.toLowerCase())?.areaPublic === true;

/** The small mark of a circle: a sign and its name (the name says it, the sign only helps). */
export function CircleMark({ libraryId }: { libraryId: string }) {
  const t = useT();
  const name = circleName(libraryId) || t('circles.unnamed');
  return <span className="lib-circle-mark" data-circle-mark={libraryId.toLowerCase()} title={t('circles.markTitle', { name })}><span aria-hidden="true">◐ </span>{name}</span>;
}

/* -- „Show as …" -------------------------------------------------------------------------------------------------------------- */

type ShowAs = { readonly here: string; readonly as: string | 'visitor' } | null;
let showAsNow: ShowAs = null;
const showAsListeners = new Set<() => void>();
export const setShowAs = (next: ShowAs): void => { showAsNow = next; for (const l of showAsListeners) l(); };
/* signing out ends „Show as …" too */
onLibrariesForgotten(() => setShowAs(null));
const onShowAs = (l: () => void) => { showAsListeners.add(l); return () => { showAsListeners.delete(l); }; };
export const useShowAs = (): ShowAs => useSyncExternalStore(onShowAs, () => showAsNow, () => showAsNow);

/**
 * Which collections the page reads now: every open one — or, while „Show as …" is on for this set, only what a reader of that
 * circle reads (computed from that circle and its wider ones, not by hiding things).
 */
export function readableNow(sets: CircleSets, here: string, show: ShowAs): ((libraryId: string) => boolean) {
  if (show === null || !sets.setOf(here).includes(show.here.toLowerCase())) return () => true;
  const read = readByCircle(sets, here, show.as, isPublic);
  const set = new Set(sets.setOf(here));
  return (libraryId) => !set.has(libraryId.toLowerCase()) || read.has(libraryId.toLowerCase());
}

/* -- the line at the top ------------------------------------------------------------------------------------------------------ */

/**
 * „You write in: <this> · <who reads> · also shown: <the others>". Only for a collection in a set. Each other circle is a link to
 * the same page there (`containerPath` with the rest of the address). „Show as …" picks a wider circle or a visitor.
 */
export function CircleLine({ library, store, rest = [] }: { library: OpenLibrary; store: LibraryStore; rest?: readonly string[] }) {
  const t = useT();
  const sets = useCircles(store);
  const show = useShowAs();
  const here = library.libraryId.toLowerCase();
  if (!sets.inSet(here)) return null;
  const set = sets.setOf(here);
  const others = set.filter((x) => x !== here);
  const wider = sets.places.get(here)?.wider ?? [];
  const showing = show !== null && set.includes(show.here.toLowerCase()) ? show.as : '';
  const readers = library.areaPublic === true ? t('circles.readers.everyone') : t('circles.readers.members');
  return (
    <div className="lib-circle-line" data-circle-line={here}>
      <p className="wk-note">
        <span>{t('circles.line.writeIn', { name: library.name, readers })}</span>
        {others.length > 0 && <> · <span>{t('circles.line.alsoShown')}</span>{' '}
          {others.map((id, i) => <span key={id}>{i > 0 && ', '}<a href={containerPath(id, ...rest)} data-circle-switch={id}>{circleName(id) || t('circles.unnamed')}</a></span>)}</>}
      </p>
      {(wider.length > 0 || set.some(isPublic)) && (
        <label className="lib-circle-show">
          <span>{t('circles.showAs.label')}</span>{' '}
          <select value={showing} onChange={(e) => setShowAs(e.target.value === '' ? null : { here, as: e.target.value })} data-circle-show-as="">
            <option value="">{t('circles.showAs.me')}</option>
            {wider.map((id) => <option key={id} value={id}>{t('circles.showAs.reader', { name: circleName(id) || t('circles.unnamed') })}</option>)}
            <option value="visitor">{t('circles.showAs.visitor')}</option>
          </select>
        </label>
      )}
      {showing !== '' && <p className="wk-warn" data-circle-showing={showing}>{showing === 'visitor' ? t('circles.showAs.nowVisitor') : t('circles.showAs.now', { name: circleName(showing) || t('circles.unnamed') })}</p>}
    </div>
  );
}

/* -- the statement ------------------------------------------------------------------------------------------------------------ */

/**
 * „Belongs to": the wider collections of the same kind this one belongs to. Sealed in this collection only; the wider one never
 * learns of it. Narrower ones of this are not offered (that would close a cycle).
 */
export function BelongsBox({ library, store }: { library: OpenLibrary; store: LibraryStore }) {
  const t = useT();
  const sets = useCircles(store);
  const mine = statementOf(store);
  const kind = openedLibraryKind(library.libraryId);
  const sameKind = loadedStores().filter((s) => openedLibraryKind(s.libraryId) === kind).map((s) => s.libraryId);
  const choices = widerChoices(library.libraryId, sameKind, sets);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(mine?.wider ?? []));
  const [busy, setBusy] = useState(false);
  const changed = [...picked].sort().join(',') !== [...(mine?.wider ?? [])].sort().join(',');
  const save = async () => {
    setBusy(true);
    try {
      const had = statementEntry(store);
      if (picked.size === 0 && had !== undefined) await store.remove(had.id);
      else if (picked.size > 0) await store.save({ ...(had === undefined ? {} : { id: had.id }), kind: CIRCLE_KIND, data: statementData([...picked]) });
      toast(t('circles.belongs.saved'));
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  };
  return (
    <section className="wk-card lib-belongs" data-circle-belongs="">
      <h3 className="wk-h3">{t('circles.belongs.title')}</h3>
      <p className="wk-note">{t('circles.belongs.lede')}</p>
      {choices.length === 0 ? <p className="wk-empty">{t('circles.belongs.none')}</p> : (
        <fieldset className="lib-belongs-list" disabled={!library.writes || busy} aria-label={t('circles.belongs.title')}>
          {choices.map((id) => (
            <label key={id} className="wk-check">
              <input type="checkbox" checked={picked.has(id)} onChange={() => setPicked((now) => { const next = new Set(now); if (next.has(id)) next.delete(id); else next.add(id); return next; })} data-circle-wider={id} />
              <span>{circleName(id) || t('circles.unnamed')}{isPublic(id) && <> · {t('circles.readers.everyone')}</>}</span>
            </label>
          ))}
        </fieldset>
      )}
      {sets.cycles.some((c) => c.from === library.libraryId.toLowerCase()) && <p className="wk-warn">{t('circles.belongs.cycle')}</p>}
      {library.writes && <button type="button" className="wk-btn" disabled={!changed || busy} onClick={() => void save()} data-circle-belongs-save="">{t('common.save')}</button>}
    </section>
  );
}

/* -- one thing with what the circles add -------------------------------------------------------------------------------------- */

function combinedOf(entry: LibEntry, here: string, sets: CircleSets, show: ShowAs): Combined | null {
  const home = (entry as { libraryId?: string }).libraryId?.toLowerCase() ?? here.toLowerCase();
  const readable = readableNow(sets, here, show);
  const narrower = sets.places.get(home)?.narrower ?? [];
  if (narrower.length === 0) return null;
  const adds = additionsTo(entry.id, loadedStores().filter((s) => narrower.includes(s.libraryId.toLowerCase()) && readable(s.libraryId)));
  return adds.length === 0 ? null : combine(entry, adds, [home, ...narrower]);
}

/** 2026-12-26 — the same for several things of one page (a sermon and its deliveries), by id. */
export function useCombinedAll(entries: readonly LibEntry[], here: string, store: Pick<LibraryStore, 'revision'> | null): ReadonlyMap<string, Combined> {
  const sets = useCircles(store);
  const show = useShowAs();
  return useMemo(() => new Map(entries.flatMap((e) => { const c = combinedOf(e, here, sets, show); return c === null ? [] : [[e.id, c] as const]; })), [entries, here, sets, show]);
}

/** What the open, readable circles add to a thing (the widest first); nothing when it takes part in no set. */
export function useCombined(entry: LibEntry | undefined, here: string, store: Pick<LibraryStore, 'revision'> | null): { readonly combined: Combined | null; readonly sets: CircleSets } {
  const sets = useCircles(store);
  const show = useShowAs();
  const combined = useMemo(() => (entry === undefined ? null : combinedOf(entry, here, sets, show)), [entry, here, sets, show]);
  return { combined, sets };
}

/**
 * 2026-12-26 — IN THE EDITOR OF A THING, AT ITS HOME: that it stands here, and in which readable circles something is added to it (each a
 * way to the same thing there). The other side of `ThingElsewhere`, which says in the narrower circle where the home is. Nothing when
 * nobody adds: then the page is as it always was.
 */
export function AddedIn({ entry, here, store }: { entry: LibEntry; here: string; store: LibraryStore }) {
  const t = useT();
  const { combined } = useCombined(entry, here, store);
  if (combined === null) return null;
  const from = [...new Set([...combined.fields, ...combined.items, ...combined.notes, ...combined.placeless].map((x) => x.from).concat([...combined.fills.values()].flatMap((list) => list.map((x) => x.from))))];
  if (from.length === 0) return null;
  return (
    <section className="lib-box" data-added-in={from.length}>
      <p className="wk-note">
        {t('cogitaAdditions.added.homeHere')} {t('cogitaAdditions.added.addedIn')}{' '}
        {from.map((id, i) => <span key={id}>{i > 0 && ', '}<a href={containerPath(id, entry.id)} data-added-way={id}><CircleMark libraryId={id} /></a></span>)}. {t('cogitaAdditions.added.wins')}
      </p>
    </section>
  );
}

/** A text page's markup, with the fillings of its named places (only where the reader reads the circle that fills). */
export function CircleFills({ entry, here, store, children }: { entry: LibEntry | undefined; here: string; store: Pick<LibraryStore, 'revision'> | null; children: ReactNode }) {
  const { combined } = useCombined(entry, here, store);
  const value = useMemo(() => (combined === null || combined.fills.size === 0 ? null : { fills: combined.fills, mark: (id: string) => <CircleMark libraryId={id} /> }), [combined]);
  return value === null ? <>{children}</> : <PlaceFillsContext.Provider value={value}>{children}</PlaceFillsContext.Provider>;
}

/** An added item in a line: a correction as „was → right", a point with its answer, else its words, its name or its file. */
function itemWords(item: Record<string, unknown>, t: T): ReactNode {
  const was = plain(item.was);
  const right = plain(item.right);
  /* 2026-12-26 — a context note is no change: how it sounds alone, quietly, behind what was meant */
  if (item.kind === 'context') return <>{right}{was !== '' && <span className="lib-meta"> · {t('sermonPage.context.alone')} {was}</span>}</>;
  if (was !== '' || right !== '') return <>{was !== '' && <del>{was}</del>}{was !== '' && right !== '' && ' → '}{right !== '' && <ins>{right}</ins>}</>;
  const words = plain(item.text) || plain(item.label) || plain(item.title) || plain(item.term) || plain(item.note) || plain(item.reason) || plain((item.file as { name?: string } | undefined)?.name) || plain(item.url) || '—';
  const at = plain(item.at);
  const answer = plain(item.answer);
  return <>{at !== '' && <span className="lib-meta">{at} </span>}{words}{answer !== '' && <> — {answer}</>}</>;
}

const plain = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');

/**
 * WHAT THE OTHER CIRCLES ADD to a thing, below it: fields beside the wider one's (marked, never instead), list items, notes, and
 * fillings whose place is gone („without a place"). Nothing when nothing is added. `leaveOut`: items the page shows at their place.
 */
export function AdditionsBox({ entry, here, store, leaveOut }: { entry: LibEntry | undefined; here: string; store: LibraryStore | null; leaveOut?: (key: string, item: Record<string, unknown>) => boolean }) {
  const t = useT();
  const { combined } = useCombined(entry, here, store);
  if (entry === undefined || combined === null) return null;
  const def = kindOf(entry.kind);
  const label = (key: string) => def?.fields.find((f) => f.key === key)?.label ?? key;
  const rows: ReactNode[] = [
    ...combined.fields.map((f, i) => (
      <div key={`f${i}`} className="lib-added-row" data-added-field={f.key}>
        <dt>{label(f.key)} <CircleMark libraryId={f.from} /></dt>
        <dd>{store !== null && typeof f.value === 'string' && f.value.includes('\n') ? <MarkupBlock source={f.value} look={store} /> : plain(f.value)}</dd>
      </div>
    )),
    ...combined.items.filter((it) => leaveOut?.(it.key, it.item) !== true).map((it, i) => (
      <div key={`i${i}`} className="lib-added-row" data-added-item={it.key}>
        <dt>{it.key === 'corrections' && it.item.kind === 'context' ? t('sermonPage.context.title') : label(it.key)} <CircleMark libraryId={it.from} /></dt>
        <dd>{itemWords(it.item, t)}</dd>
      </div>
    )),
    ...combined.notes.map((n, i) => (
      <div key={`n${i}`} className="lib-added-row" data-added-note="">
        <dt>{t('circles.added.note')} <CircleMark libraryId={n.from} /></dt>
        <dd>{store !== null ? <MarkupBlock source={n.text} look={store} /> : n.text}</dd>
      </div>
    ))
  ];
  if (rows.length + combined.placeless.length === 0 && leaveOut !== undefined) return null;
  return (
    <section className="lib-added" data-additions={entry.id} aria-label={t('circles.added.title')}>
      {rows.length > 0 && <><h3 className="lib-section">{t('circles.added.title')}</h3><dl className="lib-added-list">{rows}</dl></>}
      {combined.placeless.length > 0 && (
        <p className="wk-warn" data-added-placeless={combined.placeless.length}>{t('circles.added.placeless', { count: combined.placeless.length, names: combined.placeless.map((p) => p.name).join(', ') })}</p>
      )}
    </section>
  );
}

/** Whether a store may be written by this reader (for „Add here"). */
export const writesIn = (libraryId: string): boolean => openedLibraryRow(libraryId)?.writes === true;

/** A failed save says so. */
export const sayError = (e: unknown): void => { toast(e instanceof Error ? e.message : String(e)); };

/**
 * THE LIST OF A COLLECTION IN A SET: the things of its wider circles stand there too (readable, marked, not editable). Under
 * „Show as …" only what that reader reads: the own things go when the reader does not read this circle.
 */
export function useCircleList(store: LibraryStore, here: string, kind: string): { readonly wider: readonly LibEntry[]; readonly ownShown: boolean } {
  const sets = useCircles(store);
  const show = useShowAs();
  return useMemo(() => {
    const low = here.toLowerCase();
    const readable = readableNow(sets, here, show);
    const wider = sets.places.get(low)?.wider ?? [];
    const stores = loadedStores().filter((s) => wider.includes(s.libraryId.toLowerCase()) && readable(s.libraryId));
    return { wider: stores.flatMap((s) => s.ofKind(kind)), ownShown: readable(low) };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sets, show, here, kind, store.revision]);
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  showAsNow = null; for (const l of showAsListeners) l();
});
