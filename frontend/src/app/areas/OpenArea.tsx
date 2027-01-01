/**
 * BEFORE AN AREA IS OPENED FOR EVERYONE (2026-12-26, order „Before the archive comes in", gap 4): what would become readable, what of it
 * nobody has checked, and whether private work or held points lie in it — with the way to each, and one button that puts everything a
 * visitor may not have into my narrower collection. The decision what a visitor sees: `library/visitorSees.ts`; the moving: `heldAside.ts`.
 *
 * `level: null` — the area is open already: the same look at what lies there from before.
 * Nothing is moved and nothing is opened here without a button being pressed.
 */

import { useEffect, useMemo, useState } from 'react';

import { useT } from '../core/i18n';
import { useTrial } from '../core/trials';
import type { Ring } from '../core/keys';
import { sayError } from '../library/CircleUi';
import { moveAside, privateCircleOf } from '../library/heldAside';
import { containerPath, loadLibraries, openedLibraryNames, openLibraries, type OpenLibrary } from '../library/library';
import { loadedStores, storeOf, type LibraryStore } from '../library/libraryStore';
import { contextLeft, openingOf, type BeforeOpen, type NotesLeft } from '../library/visitorSees';
import { viewPath } from '../routes';
import { DESK_WORDS } from '../scriptorium/workshop/workshopModel';
import { toast } from '../ui/dialogs';
import { Loading } from '../ui/Loading';

/** How many rows a list shows before „all". */
const FIRST = 30;

interface Seen { readonly library: OpenLibrary; readonly store: LibraryStore | null }

export function OpenArea({ areaId, ring, level, busy, onOpen, onCancel }: {
  areaId: string;
  ring: Ring;
  level: 'read' | 'write' | null;
  busy: boolean;
  onOpen: () => void;
  onCancel: () => void;
}) {
  const t = useT(), rights = useTrial('sources');
  const [seen, setSeen] = useState<readonly Seen[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [moving, setMoving] = useState(false);
  /** Goes up when something was moved: the lists are read again. */
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    let alive = true;
    setSeen(null); setFailed(false);
    void (async () => {
      const all = await openLibraries(ring, (await loadLibraries()).libraries);
      const here = all.filter((l) => l.areaId === areaId);
      /* the narrower collections are found through their own statement (`circles.ts`): they have to be open for that */
      const besides = all.filter((l) => l.areaId !== areaId && l.kind !== 'knowledge' && l.writes && l.areaPublic !== true);
      const open = async (l: OpenLibrary): Promise<LibraryStore> => { const s = storeOf(ring, l); await s.ready(); return s; };
      const [mine] = await Promise.all([
        Promise.all(here.map(async (library): Promise<Seen> => ({ library, store: library.kind === 'knowledge' ? null : await open(library) }))),
        Promise.all(besides.map((l) => open(l).catch(() => null)))
      ]);
      if (alive) setSeen(mine);
    })().catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [areaId, ring]);

  const parts = useMemo(() => (seen ?? []).map(({ library, store }) => ({ library, store, opening: store === null ? null : openingOf(store.all()), notes: store === null ? [] : contextLeft(store.libraryId, store.all(), loadedStores().filter((s) => s.libraryId !== store.libraryId)), to: store === null ? null : privateCircleOf(store, areaId) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seen, turn, areaId]);
  const rows = parts.flatMap((p) => p.opening?.rows ?? []);
  const sum = (of: (r: BeforeOpen) => number): number => rows.reduce((n, r) => n + of(r), 0);
  const total = { texts: parts.reduce((n, p) => n + (p.opening?.texts ?? 0), 0), unchecked: parts.reduce((n, p) => n + (p.opening?.unchecked ?? 0), 0), priv: sum((r) => r.privateCount), proposed: sum((r) => r.proposedCount), held: sum((r) => (r.held ? 1 : 0)) };

  const move = async (store: LibraryStore, to: LibraryStore) => {
    setMoving(true);
    try {
      const count = await moveAside(store, store.all(), to);
      toast(t('visitorSees.open.moved', { count, name: openedLibraryNames().get(to.libraryId) ?? '' }), { kind: 'ok' });
      setTurn((n) => n + 1);
    } catch (e) { sayError(e); } finally { setMoving(false); }
  };

  return (
    <section className="lib-box lib-open-area" aria-label={level === null ? t('visitorSees.open.titleNow') : t('visitorSees.open.title')} data-open-area={level ?? 'now'}>
      <h3 className="wk-h3">{level === null ? t('visitorSees.open.titleNow') : t('visitorSees.open.title')}</h3>
      {failed ? <p className="wk-error" role="alert">{t('visitorSees.open.failed')}</p> : seen === null ? <Loading lines={3} /> : (
        <>
          {parts.length === 0 ? <p className="wk-empty">{t('visitorSees.open.none')}</p> : (
            <p role="status" data-open-counts={`${total.texts}:${total.unchecked}:${total.priv}:${total.held}:${total.proposed}`}>
              {[t('visitorSees.open.texts', { count: total.texts }), t('visitorSees.open.unchecked', { count: total.unchecked }), t('visitorSees.open.private', { count: total.priv }),
                ...(total.held > 0 ? [t('visitorSees.open.held', { count: total.held })] : []), ...(total.proposed > 0 ? [t('visitorSees.open.proposed', { count: total.proposed })] : [])].join(' · ')}
            </p>
          )}
          {rights && <Sources parts={parts.flatMap((p) => p.opening?.sources ?? [])} />}
          <p className="wk-note">{t('visitorSees.open.rule')}</p>
          {parts.map(({ library, store, opening, to, notes }) => {
            const held = (opening?.rows ?? []).some((r) => r.privateCount + r.proposedCount > 0);
            return (
              <div key={library.libraryId} className="lib-open-part" data-open-library={library.libraryId}>
                <h4 className="lib-h"><a className="wk-link" href={containerPath(library.libraryId)}>{library.name}</a></h4>
                <p className="lib-row-meta">
                  {library.areaRuleAt === null ? t('visitorSees.open.closed') : opening === null ? t('visitorSees.open.base', { count: library.entries })
                    : `${t('visitorSees.open.texts', { count: opening.texts })} · ${t('visitorSees.open.others', { count: opening.others })}`}
                </p>
                {notes.length > 0 && store !== null && <NotesFirst notes={notes} store={store} />}
                {opening !== null && opening.rows.length > 0 && <LookFirst rows={opening.rows} library={library} store={store!} />}
                {held && store !== null && library.writes && (to === null
                  ? <p className="wk-warn">{t('visitorSees.open.noNarrower')}</p>
                  : <p><button type="button" className="wk-btn wk-btn-line" disabled={moving || busy} onClick={() => void move(store, to)} data-open-move="">{t('visitorSees.open.move', { name: openedLibraryNames().get(to.libraryId) ?? '' })}</button></p>)}
              </div>
            );
          })}
        </>
      )}
      <p className="wk-actions">
        {level !== null && <button type="button" className="wk-btn" disabled={busy || moving || seen === null} onClick={onOpen} data-open-confirm="">{total.priv + total.proposed > 0 || parts.some((p) => p.notes.length > 0) ? t('visitorSees.open.anyway') : t('visitorSees.open.confirm')}</button>}
        <button type="button" className="wk-link-btn" disabled={busy} onClick={onCancel}>{level === null ? t('common.close') : t('common.cancel')}</button>
      </p>
    </section>
  );
}

/** How much of others lies here: said before the group is opened, in every library, also in one that keeps no rights. */
function Sources({ parts }: { parts: readonly { readonly whole: number; readonly quotes: number; readonly pictures: number }[] }) {
  const t = useT(), sum = (of: 'whole' | 'quotes' | 'pictures'): number => parts.reduce((n, p) => n + p[of], 0);
  const whole = sum('whole'), quotes = sum('quotes'), pictures = sum('pictures');
  if (whole + quotes + pictures === 0) return null;
  return (
    <div className={whole + pictures > 0 ? 'wk-warn' : 'wk-note'} data-open-sources={`${whole}:${quotes}:${pictures}`}>
      <p>{(['whole', 'quotes', 'pictures'] as const).filter((k) => sum(k) > 0).map((k) => t(`visitorSees.open.${k}`, { count: sum(k) })).join(' · ')}</p>
      <p>{t('visitorSees.open.rightsSays')}{pictures > 0 && ` ${t('visitorSees.open.picturesSay')}`}</p>
    </div>
  );
}

/** Sermons whose context notes nobody accepted yet: their recordings would be public without them. Each row leads to its place on the desk. */
function NotesFirst({ notes, store }: { notes: readonly NotesLeft[]; store: LibraryStore }) {
  const t = useT();
  return (
    <div className="wk-warn" data-open-context={notes.length}>
      <p>{t('visitorSees.open.context', { count: new Set(notes.map((n) => n.entry.id)).size })}</p>
      <ul className="lib-list">
        {notes.map((n) => (
          <li key={`${n.libraryId}:${n.entry.id}`}>
            <a className="lib-row" href={viewPath('scriptorium', n.libraryId, 'warsztat', DESK_WORDS.context, n.entry.id)}>
              <span className="lib-row-title">{store.title(n.entry)}</span>
              <span className="lib-row-meta">{t('sermonPage.delivery.context', { count: n.count })}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What to look at first: private work and held points before what is only unchecked; each a way to its entry. */
function LookFirst({ rows, library, store }: { rows: readonly BeforeOpen[]; library: OpenLibrary; store: LibraryStore }) {
  const t = useT();
  const [all, setAll] = useState(false);
  const weight = (r: BeforeOpen): number => (r.held ? 4 : 0) + (r.privateCount > 0 ? 2 : 0) + (r.proposedCount > 0 ? 1 : 0);
  const sorted = useMemo(() => [...rows].sort((a, b) => weight(b) - weight(a) || store.title(a.entry).localeCompare(store.title(b.entry))), [rows, store]);
  return (
    <details className="wk-fold" data-open-list={rows.length}>
      <summary>{t('visitorSees.open.first', { count: rows.length })}</summary>
      <ul className="lib-list">
        {(all ? sorted : sorted.slice(0, FIRST)).map((r) => (
          <li key={r.entry.id}>
            <a className="lib-row" href={containerPath(library.libraryId, r.entry.id)}>
              <span className="lib-row-title">{store.title(r.entry)}</span>
              <span className="lib-row-meta">
                {[r.held ? t('visitorSees.open.heldHere') : '', r.privateCount > 0 ? t('visitorSees.open.private', { count: r.privateCount }) : '', r.proposedCount > 0 ? t('visitorSees.open.proposed', { count: r.proposedCount }) : '',
                  r.unchecked > 0 ? t('visitorSees.open.notChecked') : '', r.quoted ? t('visitorSees.open.quoted') : ''].filter((x) => x !== '').join(' · ')}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {sorted.length > FIRST && <p><button type="button" className="wk-link-btn" aria-expanded={all} onClick={() => setAll(!all)}>{all ? t('visitorSees.open.fewer') : t('visitorSees.open.all', { count: sorted.length })}</button></p>}
    </details>
  );
}
