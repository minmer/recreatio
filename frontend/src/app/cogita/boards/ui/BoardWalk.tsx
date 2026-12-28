/**
 * THE SERMON WALKS THROUGH ITS BOARDS (2026-12-28; documentation/SCRIPTORIUM.md) — the view „Tafla" of a text with boards. The way is computed
 * from the passages (`passages/walk.ts`); here it only gets a clock:
 *
 * <code>
 *   the recording     while the page's player plays this delivery and "follow" is on
 *   by itself         without sound, at reading speed
 *   by hand           ‹ › and the arrow keys, PageUp/PageDown of a presenter
 * </code>
 * Whoever moves the board or goes in by themselves stops the following; one tap brings them back to where the sermon is.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';

import { useT } from '../../../core/i18n';
import type { Range, SaidPassage } from '../../../scriptorium/sermons/passages/passages';
import type { SaidAll } from '../../../scriptorium/sermons/passages/said';
import { atReadingSpeed, boardOf, frameAt, howFar, SHORT, walkOf, type Frame, type Step } from '../../../scriptorium/sermons/passages/walk';
import { usePlayerBus, usePlayerNow, type PlayedPiece } from '../../../scriptorium/sermons/playerBus';
import type { SchemeState } from '../../../pages/motion/scene/scheme/SchemeStage';
import { Icon } from '../../../ui/icons';
import type { BoardWorld } from '../boardWorld';
import { BoardPlace, type BoardPlaceProps } from './BoardPlace';
import { useOwnTrail } from './ownTrail';
import { WalkLine } from './WalkLine';
import { wordsAt } from './things';

const TICK_MS = 200;
const NO_RANGES: readonly Range[] = [];

export function BoardWalk({ world, said, delivery, roots, play, ways, change }: {
  world: BoardWorld;
  said: SaidAll | null;
  delivery: string | null;
  /** The boards of the text: the main one first. */
  roots: readonly string[];
  /** For places of other sermons. */
  play?: ((pieces: readonly PlayedPiece[]) => void) | undefined;
  ways?: BoardPlaceProps['ways'];
  change?: BoardPlaceProps['change'];
}) {
  const t = useT();
  const bus = usePlayerBus();
  const now = usePlayerNow();
  const look = world.board;
  const sermon = delivery === null || said === null ? undefined : said.get(delivery);
  const passages = useMemo<readonly SaidPassage[]>(() => sermon?.passages ?? [], [sermon]);
  const index = delivery === null || said === null ? undefined : said.index(delivery);
  const words = useCallback((p: SaidPassage): string => p.own || p.caption || p.on.map((o) => wordsAt(world, o.board, o.item.split('/')[0]!)).filter((x) => x !== '').join(', ') || p.quote, [world]);

  const frames = useMemo(() => walkOf(passages, roots, look), [passages, roots, look]);
  const slow = useMemo(() => atReadingSpeed(passages, words), [passages, words]);
  const slowFrames = useMemo(() => walkOf(slow, roots, look), [slow, roots, look]);

  const [follow, setFollow] = useState(true);
  const [clock, setClock] = useState<number | null>(null);
  const [step, setStep] = useState(-1);
  const [own, goOwn] = useOwnTrail();
  const [mark, setMark] = useState<string | null>(null);
  const [only, setOnly] = useState(false);
  const [lit, setLit] = useState<readonly Range[]>(NO_RANGES);
  const [roamed, setRoamed] = useState(false);
  /** A place was asked for from the box of a card: the board stays where the reader is. */
  const held = useRef(false);

  const heard = now.delivery !== null && now.delivery === delivery && now.playing;
  const was = useRef(false);
  useEffect(() => {
    if (heard && !was.current) { setClock(null); if (held.current) held.current = false; else setFollow(true); }
    was.current = heard;
  }, [heard]);

  /* by itself, without sound */
  const running = clock !== null;
  const end = slow.length === 0 ? 0 : slow[slow.length - 1]!.to + 1;
  useEffect(() => {
    if (!running) return undefined;
    const id = window.setInterval(() => { if (!document.hidden) setClock((c) => (c === null ? null : c + TICK_MS / 1000)); }, TICK_MS);
    return () => window.clearInterval(id);
  }, [running]);
  useEffect(() => { if (clock !== null && clock > end) { setStep(slow.length - 1); setClock(null); } }, [clock, end, slow.length]);

  /* where the sermon is */
  const settled = useCallback((i: number): Frame | undefined => { const id = passages[i]?.id; return id === undefined ? frames[0] : frames.filter((f) => f.passage === id).pop() ?? frames[0]; }, [frames, passages]);
  const frame: Frame | undefined = heard ? frames[frameAt(frames, now.seconds)] : clock !== null ? slowFrames[frameAt(slowFrames, clock)] : settled(step);
  const current = frame?.passage === undefined ? undefined : passages.find((p) => p.id === frame.passage);
  const second = heard ? now.seconds : clock !== null ? (current?.from ?? lastBefore(slow, clock, passages)) : step >= 0 ? passages[step]?.from ?? 0 : null;
  /* what is being listened to stays the place from which one goes on by hand */
  useEffect(() => { if ((heard || running) && current !== undefined) setStep(passages.indexOf(current)); }, [heard, running, current, passages]);

  const first = roots[0];
  const main = useMemo<readonly Step[]>(() => (first === undefined ? [] : [{ board: first }]), [first]);
  const trail = follow || own === null ? (follow ? frame?.trail ?? main : own ?? main) : own;
  const shownBoard = trail[trail.length - 1]?.board;

  const onTrail: BoardPlaceProps['onTrail'] = (next, by, m) => { setFollow(false); setMark(m ?? null); goOwn(next, by); };
  const bring = () => { setMark(null); setFollow(true); goOwn(null, 'walk'); };
  const go = (i: number) => {
    const p = passages[i];
    if (p === undefined) return;
    bring();
    setStep(i);
    if (heard && bus !== null && delivery !== null) bus.play(delivery, p.from); else if (running) setClock(slow[i]!.from);
  };
  const walk = () => { if (running) { setClock(null); return; } if (heard) bus?.pause(); bring(); setClock(step >= 0 && step < slow.length - 1 ? Math.max(0, slow[step]!.from - 0.2) : 0); };
  const listen = () => { if (delivery === null || bus === null) return; if (heard) { bus.pause(); return; } bring(); bus.play(delivery, step >= 0 ? passages[step]!.from : 0); };
  const place = useCallback((pieces: readonly PlayedPiece[]) => {
    if (bus !== null && delivery !== null && pieces.every((x) => x.delivery === delivery)) { if (!heard) held.current = true; setFollow(false); bus.playAll(pieces); } else { bus?.pause(); play?.(pieces); }
  }, [bus, delivery, heard, play]);

  const onKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented || (e.target as HTMLElement).closest('input, select, textarea') !== null) return;
    const by = e.key === 'ArrowRight' || e.key === 'PageDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'PageUp' ? -1 : 0;
    if (by === 0 || passages.length === 0) return;
    e.preventDefault();
    go(Math.max(0, Math.min(passages.length - 1, step + by)));
  };

  const state = useMemo<SchemeState | undefined>(() => {
    const board = shownBoard === undefined ? undefined : look(shownBoard);
    if (board === undefined || index === undefined || passages.length === 0) return undefined;
    const far = howFar(board, index, look, second ?? 0);
    if (second === null) return { never: far.never, only };
    const here = frame !== undefined && boardOf(frame) === shownBoard ? frame : undefined;
    const drawn = here?.links ?? [];
    return {
      now: new Set([...(here?.mark ?? []), ...drawn.map((l) => `l:${l}`)]), before: far.before, later: far.later, never: far.never, only,
      ...(here?.going !== true && current !== undefined && current.own !== '' && here !== undefined ? { caption: current.own } : {}),
      ...(drawn.length === 0 || current === undefined ? {} : { grow: { id: `l:${drawn[0]!}`, ms: Math.min(1500, Math.max(400, (current.to - current.from) * 600)) } })
    };
  }, [shownBoard, look, index, passages.length, second, only, frame, current]);

  /* a short passage moves nothing but the mark */
  const seen = useRef<readonly string[] | null>(null);
  const focus = useMemo(() => {
    if (!follow || frame === undefined || frame.going === true || frame.passage === undefined) return (seen.current = null);
    const p = passages.find((x) => x.id === frame.passage);
    if (p !== undefined && p.to - p.from < SHORT) return seen.current;
    return (seen.current = [...frame.mark, ...frame.links.map((l) => `l:${l}`)]);
  }, [follow, frame, passages]);

  if (first === undefined || trail.length === 0) return <p className="wk-empty">{t('boards.missing')}</p>;
  const away = passages.length > 0 && !follow && (heard || running || step >= 0 || own !== null);
  return (
    <div className="bd-walk" onKeyDown={onKey} data-board-walk={heard ? 'recording' : running ? 'reading' : 'hand'} data-walk-step={step}>
      {roots.length > 1 && (
        <p className="bd-chips">{roots.map((r) => <button key={r} type="button" className="ui-tag" aria-pressed={trail[0]?.board === r} onClick={() => onTrail([{ board: r }], 'jump')}>{look(r)?.name ?? '…'}</button>)}</p>
      )}
      <BoardPlace world={world} said={said} here={delivery} trail={trail} onTrail={onTrail} mark={follow ? null : mark} {...(state === undefined ? {} : { state })} focus={focus} play={place} {...(ways === undefined ? {} : { ways })} {...(change === undefined ? {} : { change })}
        onPlaces={setLit} onRoam={setRoamed}
        tools={passages.length === 0 ? undefined : <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" aria-pressed={only} onClick={() => setOnly(!only)} data-walk-only="">{t('boards.walk.only')}</button>}
        below={passages.length === 0 ? undefined : (
          <div className="bd-under">
            <WalkLine passages={passages} length={sermon!.length} at={heard ? now.seconds : second} current={current?.id ?? null} lit={lit} words={words} onGo={(p) => go(passages.indexOf(p))} />
            <div className="bd-controls">
              <button type="button" className="wk-icon-btn" onClick={() => go(Math.max(0, step - 1))} disabled={step <= 0} aria-label={t('boards.walk.previous')}><Icon name="prev" /></button>
              <button type="button" className="wk-icon-btn" onClick={() => go(step + 1)} disabled={step >= passages.length - 1} aria-label={t('boards.walk.next')} data-walk-next=""><Icon name="next" /></button>
              <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" aria-pressed={running} onClick={walk} data-walk-read=""><Icon name={running ? 'pause' : 'play'} /> {t('boards.walk.read')}</button>
              {bus !== null && <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" aria-pressed={heard} onClick={listen} data-walk-listen=""><Icon name={heard ? 'pause' : 'music'} /> {t('boards.walk.listen')}</button>}
              {bus !== null && <label className="wk-check"><input type="checkbox" checked={follow} onChange={(e) => (e.target.checked ? bring() : (goOwn(trail, 'walk'), setFollow(false)))} /><span>{t('sermonBoard.ways.follow')}</span></label>}
              {(away || (roamed && follow && (heard || running))) && <button type="button" className="wk-btn wk-btn-small" onClick={bring} data-walk-back="">{t('boards.walk.back')}</button>}
              <span className="bd-muted" aria-live="polite">{step < 0 ? t('boards.walk.count', { count: passages.length }) : `${step + 1} / ${passages.length}`}</span>
            </div>
          </div>
        )} />
    </div>
  );
}

/** Between two passages at reading speed: as far as the one before. */
function lastBefore(slow: readonly SaidPassage[], clock: number, passages: readonly SaidPassage[]): number {
  let at = 0;
  slow.forEach((p, i) => { if (p.from <= clock) at = passages[i]!.from; });
  return at;
}
