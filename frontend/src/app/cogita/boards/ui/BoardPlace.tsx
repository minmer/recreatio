/**
 * A BOARD WITH ITS PLACE (2026-12-28; documentation/COGITA.md "Boards") — the one component in which a board is seen: in the base, on the
 * page of a sermon, on the page of an issue, in the check view. The drawing itself is `pages/motion/scene/scheme/`, which knows no card.
 *
 * <code>
 *   in and out    a tap goes into a child (`onTrail`), the path above, Esc and the back button go back the way one came; zoom never does
 *   times         none is written on the board; pointing at an element shows its places, the open sermon first
 *   box           a tap on an element: its words, where it was said, on which boards it stands (`CardBox.tsx`)
 *   other form    one tap: the same things in the next suitable form, always also as an outline
 *   large         the board alone, readable from far away
 * </code>
 */

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import type { PlayedPiece } from '../../../scriptorium/sermons/playerBus';
import type { Range } from '../../../scriptorium/sermons/passages/passages';
import type { SaidAll, SaidSermon } from '../../../scriptorium/sermons/passages/said';
import type { Step } from '../../../scriptorium/sermons/passages/walk';
import { dateWords } from '../../../scriptorium/sermon';
import { formsFor, inForm } from '../../../pages/motion/scene/scheme/otherForm';
import type { SchemeItem } from '../../../pages/motion/scene/scheme/scheme';
import { SchemeStage, type SchemeState } from '../../../pages/motion/scene/scheme/SchemeStage';
import { Icon } from '../../../ui/icons';
import { boardKey, schemeOf } from '../boardScheme';
import type { BoardWorld } from '../boardWorld';
import { CardBox } from './CardBox';
import { placesOf, rangesText, thingAt } from './things';
import { formWord } from './words';
import './boards.css';

export interface BoardWays {
  readonly issue?: (id: string) => string | null;
  readonly card?: (id: string) => string | null;
  /** The whole sermon, at a second. */
  readonly sermon?: (of: SaidSermon, at: number) => string | null;
}
export interface BoardPlaceProps {
  readonly world: BoardWorld;
  readonly said: SaidAll | null;
  /** The delivery that is open: its places stand first. */
  readonly here?: string | null;
  readonly trail: readonly Step[];
  /** `jump`: to a board that does not lie on this way (from the box of a card), with this element marked. */
  readonly onTrail: (next: readonly Step[], by: 'open' | 'back' | 'jump', mark?: string) => void;
  /** An element that is marked when the board comes. */
  readonly mark?: string | null;
  readonly state?: SchemeState;
  readonly focus?: readonly string[] | null;
  readonly onRoam?: (roamed: boolean) => void;
  /** Another number: the view goes back to the whole board. */
  readonly home?: number;
  readonly play?: (pieces: readonly PlayedPiece[]) => void;
  readonly ways?: BoardWays;
  /** The places of what is pointed at, in the open delivery (for its timeline). */
  readonly onPlaces?: (ranges: readonly Range[]) => void;
  /** Above the board, at the right; under it. */
  readonly tools?: ReactNode;
  readonly below?: ReactNode;
  /** Something of the author beside the box of an element ("Change"). */
  readonly change?: (board: string, item: string) => ReactNode;
  /** In the check view: small, without tools, with the signs of the author's work. */
  readonly small?: boolean;
}

const NONE: readonly Range[] = [];

export function BoardPlace(p: BoardPlaceProps) {
  const { world, said, here = null, trail, onTrail, mark = null, ways, small = false } = p;
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  const at = trail[trail.length - 1]!.board;
  const board = world.board(at);
  const [picked, setPicked] = useState<string | null>(mark);
  const [box, setBox] = useState<'item' | 'board' | null>(null);
  const [forms, setForms] = useState<Readonly<Record<string, string>>>({});
  const [variant, setVariant] = useState<Readonly<Record<string, string>>>({});
  const [large, setLarge] = useState(false);
  /* a board without a sermon can show its movement once */
  const [showing, setShowing] = useState(0);
  useEffect(() => { setPicked(mark); setBox(null); setShowing(0); }, [at, mark]);

  const own = useMemo(() => (board === undefined ? null : schemeOf(board, world, variant[at])), [board, world, variant, at]);
  const others = useMemo(() => (own === null ? [] : formsFor(own, world.book)), [own, world.book]);
  const form = forms[at];
  const scheme = useMemo(() => (own === null ? null : form === undefined ? own : inForm(own, form, world.book) ?? own), [own, form, world.book]);

  const openItem = (x: SchemeItem) => { if (x.opens !== undefined) { setBox(null); setPicked(null); onTrail([...trail, { board: x.opens, via: x.id }], 'open'); } };
  const back = useCallback(() => { if (box !== null) { setBox(null); setPicked(null); return true; } if (trail.length < 2) return false; onTrail(trail.slice(0, -1), 'back'); return true; }, [box, trail, onTrail]);

  /* -- the times of an element, in small lines */
  const placesHere = useCallback((id: string) => { const thing = thingAt(world, at, id); return thing === null ? [] : placesOf(said, thing, here); }, [world, at, said, here]);
  const tip = useCallback((id: string): readonly string[] | null => {
    const places = placesHere(id);
    if (places.length === 0) return null;
    const lines = places.slice(0, 3).map((x) => (x.of.id === here ? rangesText(x.ranges, 6) : `${dateWords(x.of.date, t.lang) || x.of.title}: ${rangesText(x.ranges, 4)}`));
    return places.length > 3 ? [...lines, t('boards.tip.more', { count: places.length - 3 })] : lines;
  }, [placesHere, here, t]);
  const { onPlaces } = p;
  const near = useCallback((id: string | null) => { onPlaces?.(id === null || id.startsWith('l:') ? NONE : placesHere(id).find((x) => x.of.id === here)?.ranges ?? NONE); }, [onPlaces, placesHere, here]);

  /* -- alone on the whole screen */
  useEffect(() => {
    if (!large) return undefined;
    const e = root.current;
    void e?.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => undefined);
    const left = () => { if (document.fullscreenElement === null) setLarge(false); };
    const key = (ev: globalThis.KeyboardEvent) => { if (ev.key === 'Escape' && !ev.defaultPrevented) setLarge(false); };
    document.addEventListener('fullscreenchange', left);
    window.addEventListener('keydown', key);
    return () => { document.removeEventListener('fullscreenchange', left); window.removeEventListener('keydown', key); if (document.fullscreenElement === e && e !== null) void document.exitFullscreen().catch(() => undefined); };
  }, [large]);

  /* the name of the board one came from is the small way back above the title */
  const from = trail.length > 1 ? world.board(trail[trail.length - 2]!.board) : undefined;
  const back2 = useMemo(() => (from === undefined ? undefined : { key: boardKey(from.id), text: from.name }), [from]);
  const focus = p.focus ?? (mark === null ? null : [mark]);
  if (board === undefined || scheme === null) return <p className="wk-empty">{t('boards.missing')}</p>;
  const next = form === undefined ? others[0] : others[others.indexOf(form) + 1];
  const nextWords = next === undefined ? t('boards.ownForm') : t('boards.otherForm', { form: formWord(world.book, next) });
  const plays = !small && p.state === undefined && board.items.length > 0;
  const change = () => setForms(({ [at]: _was, ...rest }) => (next === undefined ? rest : { ...rest, [at]: next }));
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && back()) e.preventDefault(); };
  const thing = box === 'board' ? { board: at, at: { board: at, item: '' }, words: board.name } : box === 'item' && picked !== null ? thingAt(world, at, picked) : null;
  const goTo = (to: string, item: string) => { setBox(null); if (to === at) { setPicked(item); return; } onTrail([{ board: to }], 'jump', item); };

  return (
    <div ref={root} className={`bd-place${large ? ' is-large' : ''}${small ? ' is-small' : ''}`} data-board={at} data-board-depth={trail.length} onKeyDown={onKey}>
      {(!small || trail.length > 1) && (
        <div className="bd-head">
          <nav className="bd-path" aria-label={t('boards.path')}>
            {trail.length > 1 && <button type="button" className="wk-icon-btn" onClick={() => back()} aria-label={t('boards.back')} data-board-back=""><Icon name="back" /></button>}
            {trail.slice(0, -1).map((s, i) => <span key={i}><button type="button" className="wk-link-btn" onClick={() => onTrail(trail.slice(0, i + 1), 'back')}>{world.board(s.board)?.name ?? '…'}</button><i aria-hidden="true">›</i></span>)}
            {trail.length > 1 && <b aria-current="page">{board.name}</b>}
          </nav>
          {!small && (
            <div className="bd-tools">
              {p.tools}
              {board.variants.length > 0 && (
                <select className="bd-variant" value={variant[at] ?? ''} aria-label={t('boards.variant')} onChange={(e) => setVariant((v) => ({ ...v, [at]: e.target.value }))}>
                  <option value="">{t('boards.ownWords')}</option>
                  {board.variants.map((v) => <option key={v.id} value={v.id}>{v.name || v.id}</option>)}
                </select>
              )}
              <button type="button" className="wk-icon-btn" onClick={() => { setPicked(null); setBox(box === 'board' ? null : 'board'); }} aria-pressed={box === 'board'} aria-label={t('boards.about')} title={t('boards.about')} data-board-about=""><Icon name="info" /></button>
              {plays && <button type="button" className="wk-icon-btn" onClick={() => setShowing(showing > 0 ? 0 : 1)} aria-pressed={showing > 0} aria-label={t(showing > 0 ? 'boards.movement.stop' : 'boards.movement.show')} title={t(showing > 0 ? 'boards.movement.stop' : 'boards.movement.show')} data-board-show=""><Icon name={showing > 0 ? 'pause' : 'play'} /></button>}
              {others.length > 0 && <button type="button" className="wk-icon-btn" onClick={change} aria-label={nextWords} title={nextWords} data-board-form={form ?? ''}><Icon name="layers" /></button>}
              <button type="button" className="wk-icon-btn" onClick={() => setLarge(!large)} aria-pressed={large} aria-label={t('boards.large')} title={t('boards.large')} data-board-large=""><Icon name={large ? 'x' : 'fit'} /></button>
            </div>
          )}
        </div>
      )}
      <div className={`bd-main${thing === null ? '' : ' has-box'}`}>
        <div className="bd-stage">
          <SchemeStage scheme={scheme} book={world.book} purpose={small ? 'check' : 'show'} showing={plays ? showing : 0} onShown={() => setShowing(0)} {...(back2 === undefined ? {} : { back: back2 })} {...(p.state === undefined ? {} : { state: p.state })} focus={focus} onOpen={openItem} onPick={(id) => { if (id.startsWith('l:')) return; setPicked(id); setBox('item'); }}
            tip={tip} onNear={near} picked={box === 'board' ? null : picked} onBack={() => { back(); }} label={board.name} {...(p.home === undefined ? {} : { home: p.home })} {...(p.onRoam === undefined ? {} : { onRoam: p.onRoam })} />
        </div>
        {thing !== null && (
          <CardBox world={world} said={said} here={here} thing={thing} shownOn={at} onClose={() => { setBox(null); setPicked(null); }} onGo={goTo} {...(p.play === undefined ? {} : { play: p.play })} {...(ways === undefined ? {} : { ways })}
            onOpen={thing.board === undefined || thing.board === at ? undefined : () => onTrail([...trail, { board: thing.board!, ...(picked === null ? {} : { via: picked.split('/')[0]! }) }], 'open')}
            extra={box === 'item' && picked !== null ? p.change?.(at, picked) : undefined} />
        )}
      </div>
      {p.below}
    </div>
  );
}
