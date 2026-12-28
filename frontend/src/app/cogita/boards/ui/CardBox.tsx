/**
 * WHAT STANDS BEHIND AN ELEMENT (2026-12-28): the words of the card and its explanation, where it was said (every place with its beginning and
 * end, none of them the "real" one), and on which boards it stands under which name. Beside the board; on a phone from below.
 */

import type { ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import type { PlayedPiece } from '../../../scriptorium/sermons/playerBus';
import { toPlay, type SaidAll, type SaidPlace } from '../../../scriptorium/sermons/passages/said';
import { dateWords } from '../../../scriptorium/sermon';
import { TexText } from '../../../ui/tex/Tex';
import { Icon } from '../../../ui/icons';
import { depthWord } from './words';
import type { BoardWorld } from '../boardWorld';
import type { BoardWays } from './BoardPlace';
import { placesOf, rangeText, wordsAt, type Thing } from './things';

const MOST = 12;

export function CardBox({ world, said, here, thing, shownOn, onClose, onGo, onOpen, play, ways, extra }: {
  world: BoardWorld;
  said: SaidAll | null;
  here: string | null;
  thing: Thing;
  /** The board on the screen: the only one that is not listed. */
  shownOn: string;
  onClose: () => void;
  onGo: (board: string, item: string) => void;
  onOpen?: (() => void) | undefined;
  play?: (pieces: readonly PlayedPiece[]) => void;
  ways?: BoardWays;
  extra?: ReactNode;
}) {
  const t = useT();
  const card = thing.card === undefined ? undefined : world.card(thing.card);
  const board = thing.board === undefined ? undefined : world.board(thing.board);
  const id = thing.card ?? thing.board;
  const stands = id === undefined ? [] : world.standsOn(id).filter((s) => s.board !== shownOn);
  const behind = card === undefined || card.stands === '' ? undefined : world.card(card.stands);
  const places = placesOf(said, thing, here);
  const name = card?.text ?? board?.name ?? thing.words;
  const cardWay = card === undefined ? null : ways?.card?.(card.id) ?? null;
  return (
    <aside className="bd-box" aria-label={name} data-board-box={id ?? thing.at.item}>
      <div className="bd-box-head">
        <div>
          {card?.role !== undefined && <span className="bd-role">{card.role}</span>}
          {card?.gap === true && <span className="bd-role">{t('scheme.mark.gap')}</span>}
          <h3><TexText text={name} /></h3>
          {thing.words !== name && thing.words !== '' && <p className="bd-muted">{t('boards.box.hereCalled', { name: thing.words })}</p>}
        </div>
        <button type="button" className="wk-icon-btn" onClick={onClose} aria-label={t('common.close')}><Icon name="x" /></button>
      </div>
      {card?.source !== undefined && <p className="bd-muted">{card.source}</p>}
      {board !== undefined && board.short !== '' && <p>{board.short}</p>}
      {card !== undefined && card.explains !== '' && card.explains.split('\n\n').map((x, i) => <p key={i}><TexText text={x} /></p>)}
      {behind !== undefined && <p>{t('boards.box.stands')} <b>{behind.text}</b></p>}
      {onOpen !== undefined && <p><button type="button" className="wk-btn wk-btn-quiet wk-btn-small" onClick={onOpen}>{t('boards.box.open')}</button></p>}
      {board !== undefined && board.about.length > 0 && (
        <p className="bd-chips">{board.about.map((a) => { const i = world.issues.get(a); const href = ways?.issue?.(a) ?? null; return i === undefined ? null : href === null ? <span key={a} className="ui-tag">{i.name}</span> : <a key={a} className="ui-tag" href={href}>{i.name}</a>; })}</p>
      )}
      {extra}
      <section>
        <h4>{t('boards.box.said')}</h4>
        <p className="bd-muted" data-board-said={places.length}>{places.length === 0 ? t(here === null ? 'boards.said.not' : 'boards.said.notHere') : here === null ? '' : places.some((x) => x.of.id === here) ? t('boards.said.here') : t('boards.said.elsewhere')}</p>
        <Places places={places} here={here} {...(play === undefined ? {} : { play })} {...(ways === undefined ? {} : { ways })} />
        {cardWay !== null && places.length > 1 && <p><a className="wk-link" href={cardWay}>{t('boards.box.allAnswers')}</a></p>}
      </section>
      {stands.length > 0 && (
        <section>
          <h4>{t('boards.box.where')}</h4>
          <ul className="bd-list">
            {stands.slice(0, MOST).map((s) => {
              const on = world.board(s.board)!;
              const called = wordsAt(world, s.board, s.item);
              return <li key={`${s.board}#${s.item}`}><button type="button" className="wk-link-btn" onClick={() => onGo(s.board, s.item)}>{on.name}</button>{called !== name && called !== '' && <span className="bd-muted"> {t('boards.box.called', { name: called })}</span>}<span className="bd-muted"> {depthWord(on.depth)}</span></li>;
            })}
          </ul>
        </section>
      )}
    </aside>
  );
}

/** Where a thing was said: per sermon its places, each to be played alone, and all of them one after another. */
export function Places({ places, here, play, ways }: { places: readonly SaidPlace[]; here: string | null; play?: (pieces: readonly PlayedPiece[]) => void; ways?: BoardWays }) {
  const t = useT();
  if (places.length === 0) return null;
  const whole = places.reduce((n, x) => n + x.ranges.length, 0);
  return (
    <>
      <ul className="bd-list bd-places">
        {places.slice(0, MOST).map((x) => {
          const href = ways?.sermon?.(x.of, x.ranges[0]!.from) ?? null;
          const title = [x.of.date === '' ? '' : dateWords(x.of.date, t.lang), x.of.occasion].filter((v) => v !== '').join(', ') || x.of.title;
          return (
            <li key={x.of.id}>
              {x.of.id !== here && (href === null ? <span className="bd-when">{title}</span> : <a className="wk-link bd-when" href={href}>{title}</a>)}
              <span className="bd-times">{x.ranges.map((r) => (play === undefined ? <span key={r.from}>{rangeText(r)}</span> : <button key={r.from} type="button" className="lib-mark-time" onClick={() => play(toPlay(x, r))} aria-label={t('boards.box.play', { time: rangeText(r) })}>▶ {rangeText(r)}</button>))}</span>
              {x.passages.some((p) => p.proposed) && <span className="bd-muted">{t('boards.said.waits')}</span>}
            </li>
          );
        })}
      </ul>
      {places.length > MOST && <p className="bd-muted">{t('boards.tip.more', { count: places.length - MOST })}</p>}
      {play !== undefined && whole > 1 && <p><button type="button" className="wk-btn wk-btn-quiet wk-btn-small" onClick={() => play(places.slice(0, MOST).flatMap((x) => toPlay(x)))} data-board-play-all="">{t('boards.box.playAll', { count: whole })}</button></p>}
    </>
  );
}
