/**
 * THE VIEW „TAFLA" OF A TEXT WITH BOARDS (2026-12-28; documentation/SCRIPTORIUM.md) — finds the base in which they lie, and lets the sermon
 * walk through them. The same for its author and for a visitor; the pages load it only for a text that names boards. Where the base cannot be
 * read, the page shows what it showed before (`fallback`).
 */

import { useMemo, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { ADDITION_KIND } from '../../../library/additions';
import type { LibEntry, Lookup } from '../../../library/libraryKinds';
import type { LibraryStore } from '../../../library/libraryStore';
import { boardsOfText, issuesOfText, passagesOf } from '../../../scriptorium/sermons/passages/passages';
import { usePieces, type PieceHome } from '../../../scriptorium/sermons/passages/PieceBar';
import type { SaidGiven, SaidSermon } from '../../../scriptorium/sermons/passages/said';
import { withPieces } from '../../../scriptorium/sermons/passages/settlePieces';
import { reviewPath } from '../../../scriptorium/sermons/modes';
import type { OpenFile } from '../../../scriptorium/sermons/SermonPlayer';
import { Loading } from '../../../ui/Loading';
import { homeIn, storeHolding, useBoardBase, useSaid, useWritings } from '../bases';
import { cogitaPath } from '../../parts';
import type { BoardPlaceProps, BoardWays } from './BoardPlace';
import { BoardWalk } from './BoardWalk';
import { useChange } from './ChangeItem';
import { thoughtsWaiting } from './things';
import { BOARDS_WORD } from './words';

const NO_STORES: readonly LibraryStore[] = [];

export interface SermonBoardsProps {
  readonly text: LibEntry;
  readonly deliveries: readonly LibEntry[];
  /** The delivery that is chosen on the page. */
  readonly delivery: string | null;
  /** The store of the page, for the files of its recordings; a public room gives `openFile` instead. */
  readonly store?: LibraryStore;
  readonly look: Lookup;
  /** The sermons of a public room; without it every Scriptorium of this account. */
  readonly given?: readonly SaidGiven[];
  readonly openFile?: OpenFile;
  readonly sermon: (of: SaidSermon, at: number) => string | null;
  /** A way to the page of a question where there is no workspace. */
  readonly issue?: (id: string) => string | null;
  /** The page is shown as a visitor would see it. */
  readonly visitor?: boolean;
  readonly change?: BoardPlaceProps['change'];
  readonly fallback: ReactNode;
}

export default function SermonBoards(p: SermonBoardsProps) {
  const t = useT();
  const { text, given, store, visitor = false } = p;
  const writings = useWritings();
  const stores = given === undefined ? writings : NO_STORES;
  const sig = stores.map((s) => s.revision).join();
  const data = useMemo(() => {
    if (visitor || stores.length === 0) return text.data;
    const more = stores.flatMap((s) => s.all().filter((e) => e.kind === ADDITION_KIND && String(e.data.of).toLowerCase() === text.id.toLowerCase()).map((e) => e.data));
    return more.length === 0 ? text.data : withPieces(text.data, more);
  }, [text, stores, sig, visitor]); // eslint-disable-line react-hooks/exhaustive-deps
  const named = useMemo(() => [...boardsOfText(data)].sort((a, b) => Number(a.role === 'side') - Number(b.role === 'side')), [data]);
  const ids = useMemo(() => [...named.map((b) => b.board), ...issuesOfText(data).map((i) => i.issue), ...p.deliveries.flatMap((d) => passagesOf(d.data).flatMap((x) => x.on.map((o) => o.board)))], [named, data, p.deliveries]);
  const base = useBoardBase(ids, visitor ? 'visitor' : given !== undefined ? 'room' : 'mine');
  /* as a visitor: only this sermon, as the page itself shows it */
  const own = useMemo(() => (visitor ? p.deliveries.map((delivery): SaidGiven => ({ text, delivery })) : given), [visitor, p.deliveries, text, given]);
  const said = useSaid(visitor ? NO_STORES : stores, base?.world ?? null, base?.moves ?? null, own);
  const ways = useMemo<BoardWays>(() => {
    const at = (id: string): string | undefined => (base == null ? undefined : homeIn(base.lib, id));
    const way = (what: string) => (id: string): string | null => { const lib = at(id); return lib === undefined ? null : cogitaPath(lib, BOARDS_WORD, what, id); };
    return given === undefined ? { issue: way('z'), card: way('m'), sermon: p.sermon } : { sermon: p.sermon, ...(p.issue === undefined ? {} : { issue: p.issue }) };
  }, [base, given, p.sermon, p.issue]);
  const { look, openFile } = p;
  const home = useMemo<PieceHome>(() => ({ openFile: (d) => openFile ?? ((ref) => (storeHolding(stores, d.id) ?? store)?.openFile(ref) ?? Promise.resolve(null)), look, sermon: p.sermon }), [openFile, stores, store, look, p.sermon]);
  const { play, bar } = usePieces(said, home);
  const canChange = useChange(visitor || given !== undefined ? null : base, said);
  const change = p.change ?? canChange;

  if (base === undefined) return <Loading label={t('common.loading')} />;
  const world = base?.world;
  const roots = world === undefined || base === null ? [] : [...new Set(named.map((b) => base.moves.id(b.board)))].filter((id) => world.board(id) !== undefined);
  if (world === undefined || base === null || roots.length === 0) return <>{p.fallback}</>;
  const issues = issuesOfText(data).flatMap((i) => { const x = world.issues.get(base.moves.id(i.issue)); return x === undefined ? [] : [x]; });
  /* the signs of the author's work stay in the check; here one line leads there */
  const waiting = canChange === undefined ? 0 : thoughtsWaiting(world, roots);
  const desk = (storeHolding(stores, text.id) ?? store)?.libraryId;
  return (
    <>
      {waiting > 0 && desk !== undefined && <p className="bd-waits"><a className="wk-link" href={reviewPath(desk, text.id)} data-boards-thoughts={waiting}>{t('boards.thoughts', { count: waiting })}</a></p>}
      {issues.length > 0 && <p className="bd-chips">{issues.map((i) => { const href = ways.issue?.(i.id) ?? null; return href === null ? <span key={i.id} className="ui-tag">{i.name}</span> : <a key={i.id} className="ui-tag" href={href}>{i.name}</a>; })}</p>}
      <BoardWalk world={world} said={said} delivery={p.delivery} roots={roots} play={play} ways={ways} {...(change === undefined ? {} : { change })} />
      {bar}
    </>
  );
}
