/**
 * THE BOARDS OF A BASE (2026-12-28; `#/workspace/knowledge/<base>/tablice`; documentation/COGITA.md "Boards") — the entrance of their own:
 *
 * <code>
 *   tablice                          the questions, the boards, the cards; with a search
 *   tablice/t/<board>[/<board>…]     a board; every step in is a step of the address, so Back goes the way one came
 *   tablice/z/<issue>                a question and the answers to it
 *   tablice/m/<card>                 one card and where it was said
 *   tablice/jezyk                    the language of the boards: every form, every line (for whoever writes here)
 * </code>
 * Loaded only when somebody comes here; the Scriptoria (for "where was this said") come in behind the list.
 */

import { lazy, Suspense, useCallback, useMemo, useState } from 'react';

import { useT } from '../../../core/i18n';

import { storeHolding, useSaid, useWritings, type BoardBase } from '../bases';
import { boardsWaiting, WaitingBoard } from '../../../scriptorium/sermons/passages/check/Waiting';
import { useChange } from './ChangeItem';
import { usePieces, type PieceHome } from '../../../scriptorium/sermons/passages/PieceBar';
import type { SaidAll } from '../../../scriptorium/sermons/passages/said';
import { sermonPath } from '../../../scriptorium/sermons/modes';
import { withMoment } from '../../../scriptorium/sermons/page/pageModel';
import { Loading } from '../../../ui/Loading';
import { Segment } from '../../../ui/Segment';
import { TexText } from '../../../ui/tex/Tex';
import { useCtx } from '../../ui';
import { towerHash } from '../../pointsHere/towerAddress';
import { boardWorld, type BoardWorld, type IssueInfo } from '../boardWorld';
import { BoardPlace, type BoardPlaceProps, type BoardWays } from './BoardPlace';
import { CardView, IssueView, type LearnWay } from './IssueView';
import { boardsOf } from '../boardModel';
import { BOARDS_WORD, depthWord, formWord, LANGUAGE_WORD } from './words';

const BoardLanguage = lazy(() => import('./BoardLanguage'));


const STEP = 60;

export default function BoardsPage({ trail }: { trail: readonly string[] }) {
  const t = useT();
  const { lib, href } = useCtx();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const world = useMemo(() => boardWorld(lib), [lib, lib.revision]);
  const moves = useMemo(() => lib.moves(), [lib, world]); // eslint-disable-line react-hooks/exhaustive-deps
  const stores = useWritings();
  const said = useSaid(stores, world, moves);
  const ways = useMemo<BoardWays>(() => ({
    issue: (id) => href(BOARDS_WORD, 'z', id), card: (id) => href(BOARDS_WORD, 'm', id),
    sermon: (of, at) => { const s = storeHolding(stores, of.sermon); return s === undefined ? null : withMoment(sermonPath(s.libraryId, of.sermon, 'tafla', null, of.id), at); }
  }), [href, stores]);
  const home = useMemo<PieceHome>(() => ({
    openFile: (d) => (ref) => storeHolding(stores, d.id)?.openFile(ref) ?? Promise.resolve(null),
    look: stores[0] ?? lib.store, sermon: (of, at) => ways.sermon?.(of, at) ?? null
  }), [stores, lib, ways]);
  const { play, bar } = usePieces(said, home);
  const learn = useCallback((token: string): LearnWay | null => {
    const id = lib.entity(token)?.id ?? lib.byImportRef(token.replace(/^@/, '').toLowerCase(), 'entity')?.id ?? null;
    const e = id === null ? undefined : lib.entity(id);
    return e === undefined ? null : { name: lib.label(e), href: towerHash(href, e.id, null, null) };
  }, [lib, href]);
  const about = { world, said, play, ways, look: home.look, learn };
  const base = useMemo<BoardBase>(() => ({ lib, world, moves }), [lib, world, moves]);
  const change = useChange(base, said);
  const [what = '', ...rest] = trail;
  const back = <p className="bd-chips"><a className="wk-link" href={href(BOARDS_WORD)}>‹ {t('boards.list.title')}</a></p>;
  return (
    <div className="bd-page" data-boards-page={what === '' ? 'list' : what}>
      {what === 'z' && rest[0] !== undefined ? <>{back}<IssueView key={rest[0]} issue={moves.id(rest[0])} {...about} /></>
        : what === 'm' && rest[0] !== undefined ? <>{back}<CardView key={rest[0]} card={moves.id(rest[0])} {...about} /></>
          : what === 't' && rest[0] !== undefined ? <>{back}<OneBoard ids={rest.map((id) => moves.id(id))} world={world} said={said} play={play} ways={ways} change={change} /><WaitingBoard key={rest[0]} base={base} said={said} board={moves.id(rest[0])} /></>
            : what === LANGUAGE_WORD ? <>{back}<Suspense fallback={<Loading />}><Language /></Suspense></>
            : <>{change !== undefined && <WaitingLine base={base} />}{change !== undefined && <p className="bd-chips"><a className="wk-link" href={href(BOARDS_WORD, LANGUAGE_WORD)} data-boards-language="">{t('boardLanguage.title')}</a></p>}<List world={world} said={said} ways={ways} /></>}
      {bar}
    </div>
  );
}

function Language() {
  const { lib } = useCtx();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const own = useMemo(() => boardsOf(lib.docs('board')), [lib, lib.revision]);
  return <BoardLanguage templates={own.templates} book={own.book} />;
}

/** For whoever writes here: that something on the boards still waits, and the way to the first of them. */
function WaitingLine({ base }: { base: BoardBase }) {
  const t = useT();
  const { href } = useCtx();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const list = useMemo(() => boardsWaiting(base.lib), [base]);
  if (list[0] === undefined) return null;
  return <p className="bd-chips" data-boards-waiting={list.length}><span>{t('sermonCheck.waiting.title', { count: list.length })}</span> <a className="wk-link" href={href(BOARDS_WORD, 't', list[0])}>{t('sermonCheck.waiting.start')}</a></p>;
}

/** One board, its way in the address: `#<item>` of a marked element rides in the state of the step. */
function OneBoard({ ids, world, said, play, ways, change }: { change: BoardPlaceProps['change'] | undefined; ids: readonly string[]; world: BoardWorld; said: SaidAll | null; play: NonNullable<BoardPlaceProps['play']>; ways: BoardWays }) {
  const { href } = useCtx();
  const key = ids.join('/');
  const trail = useMemo(() => key.split('/').map((board, i, all) => {
    const via = i === 0 ? undefined : world.board(all[i - 1]!)?.items.find((x) => x.board === board)?.id;
    return via === undefined ? { board } : { board, via };
  }), [key, world]);
  const [mark, setMark] = useState<{ readonly at: string; readonly item: string } | null>(null);
  const onTrail = useCallback<BoardPlaceProps['onTrail']>((next, by, item) => {
    const to = next.map((s) => s.board);
    setMark(item === undefined ? null : { at: to.join('/'), item });
    const was = key.split('/');
    /* one step out is the step back one came by, when there is one */
    if (by === 'back' && to.length === was.length - 1 && (window.history.state as { bdIn?: unknown } | null)?.bdIn === true) { window.history.back(); return; }
    window.location.hash = href(BOARDS_WORD, 't', ...to);
    if (by === 'open') window.history.replaceState({ ...(window.history.state as object | null), bdIn: true }, '');
  }, [key, href]);
  return <BoardPlace world={world} said={said} trail={trail} onTrail={onTrail} mark={mark !== null && mark.at === key ? mark.item : null} play={play} ways={ways} {...(change === undefined ? {} : { change })} />;
}

type Tab = 'issues' | 'boards' | 'cards';
type Only = 'all' | 'unsaid' | 'gaps';
type Counts = Map<string, number>;
const folded = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** In how many sermons a thing was said: counted once for all, over the passages. */
function countsOf(said: SaidAll | null, world: BoardWorld): { readonly issues: ReadonlyMap<string, number>; readonly things: ReadonlyMap<string, number> } {
  const issues: Counts = new Map();
  const things: Counts = new Map();
  const add = (ids: Set<string>, map: Counts) => { ids.forEach((id) => map.set(id, (map.get(id) ?? 0) + 1)); };
  const items = new Map([...world.boards.values()].map((b) => [b.id, new Map(b.items.map((x) => [x.id, x]))]));
  for (const s of said?.sermons ?? []) {
    const is = new Set<string>();
    const th = new Set<string>();
    for (const p of s.passages) {
      for (const i of p.issues) is.add(i.issue);
      for (const o of p.on) { th.add(o.board); const x = items.get(o.board)?.get(o.item.split('/')[0]!); const id = x?.card ?? x?.board; if (id !== undefined) th.add(id); }
    }
    add(is, issues); add(th, things);
  }
  return { issues, things };
}

function List({ world, said, ways }: { world: BoardWorld; said: SaidAll | null; ways: BoardWays }) {
  const t = useT();
  const { href } = useCtx();
  const [tab, setTab] = useState<Tab>(world.issues.size > 0 ? 'issues' : 'boards');
  const [find, setFind] = useState('');
  const [only, setOnly] = useState<Only>('all');
  const [most, setMost] = useState(STEP);
  const counts = useMemo(() => countsOf(said, world), [said, world]);
  const wanted = folded(find.trim()).split(/\s+/).filter((x) => x !== '');
  const has = (text: string): boolean => { const f = folded(text); return wanted.every((w) => f.includes(w)); };
  const saidWords = (n: number | undefined): string => (n === undefined ? t('boards.said.not') : t('boards.list.said', { count: n }));
  const pick = (next: Tab) => { setTab(next); setMost(STEP); };

  const issues = [...world.issues.values()].filter((i) => has([i.name, ...i.aliases].join(' '))).sort((a, b) => a.name.localeCompare(b.name));
  const boards = tab !== 'boards' ? [] : [...world.boards.values()].filter((b) => has(`${b.name} ${b.short}`)).sort((a, b) => a.name.localeCompare(b.name));
  const cards = tab !== 'cards' ? [] : world.cards().flatMap((id) => { const c = world.card(id); return c === undefined ? [] : [c]; })
    .filter((c) => (only === 'gaps' ? c.gap : only === 'unsaid' ? !counts.things.has(c.id) && !c.gap : true) && has(`${c.text} ${c.source ?? ''}`)).sort((a, b) => a.text.localeCompare(b.text));
  const count = tab === 'issues' ? issues.length : tab === 'boards' ? boards.length : cards.length;
  const row = (i: IssueInfo, depth: number, seen: readonly string[]) => {
    const below = wanted.length > 0 || depth >= 3 ? [] : world.smaller(i.id).filter((x) => !seen.includes(x.id));
    return (
      <li key={i.id}>
        <a className="bd-row" href={ways.issue!(i.id)!} data-list-issue={i.id}><b><TexText text={i.name} /></b><span className="bd-muted">{[saidWords(counts.issues.get(i.id)), i.mark === undefined ? '' : t('boards.said.waits')].filter((x) => x !== '').join(' · ')}</span></a>
        {below.length > 0 && <ul className="bd-list bd-under-list">{below.map((x) => row(x, depth + 1, [...seen, x.id]))}</ul>}
      </li>
    );
  };
  const top = wanted.length > 0 ? issues : issues.filter((i) => i.within.every((up) => world.issues.get(up) === undefined));
  return (
    <>
      <h2 className="wk-h2">{t('boards.list.title')}</h2>
      <div className="bd-list-head">
        <Segment<Tab> now={tab} busy={false} options={[{ value: 'issues', label: t('boards.list.issues') }, { value: 'boards', label: t('boards.list.boards') }, { value: 'cards', label: t('boards.list.cards') }]} onPick={pick} />
        <input type="search" className="wk-input" value={find} onChange={(e) => { setFind(e.target.value); setMost(STEP); }} placeholder={t('boards.list.search')} aria-label={t('boards.list.search')} />
        {tab === 'cards' && <Segment<Only> now={only} busy={false} options={[{ value: 'all', label: t('boards.list.all') }, { value: 'unsaid', label: t('boards.list.unsaid') }, { value: 'gaps', label: t('boards.list.gaps') }]} onPick={setOnly} />}
      </div>
      {count === 0 && <p className="wk-empty">{find.trim() === '' ? t(`boards.list.none.${tab}`) : t('boards.list.notFound')}</p>}
      {tab === 'issues' && <ul className="bd-list">{top.slice(0, most).map((i) => row(i, 0, [i.id]))}</ul>}
      {tab === 'boards' && (
        <ul className="bd-list">{boards.slice(0, most).map((b) => (
          <li key={b.id}><a className="bd-row" href={href(BOARDS_WORD, 't', b.id)} data-list-board={b.id}><b>{b.name}</b><span>{b.short}</span><span className="bd-muted">{[depthWord(b.depth), formWord(world.book, b.form), saidWords(counts.things.get(b.id)), world.markOf?.(b.id) === undefined ? '' : t('boards.said.waits')].filter((x) => x !== '').join(' · ')}</span></a></li>
        ))}</ul>
      )}
      {tab === 'cards' && (
        <ul className="bd-list">{cards.slice(0, most).map((c) => (
          <li key={c.id}><a className="bd-row" href={ways.card!(c.id)!} data-list-card={c.id}><b><TexText text={c.text} /></b><span className="bd-muted">{[c.gap ? t('scheme.mark.gap') : c.role ?? '', c.source ?? '', c.gap ? '' : saidWords(counts.things.get(c.id)), c.mark === undefined || c.mark === 'gap' ? '' : t('boards.said.waits')].filter((x) => x !== '').join(' · ')}</span></a></li>
        ))}</ul>
      )}
      {(tab === 'issues' ? top.length : count) > most && <p><button type="button" className="wk-btn wk-btn-quiet" onClick={() => setMost(most + STEP)}>{t('boards.list.more', { count: (tab === 'issues' ? top.length : count) - most })}</button></p>}
    </>
  );
}
