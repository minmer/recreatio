/**
 * THE SERMON WALKS THROUGH ITS BOARDS (2026-12-28; documentation/SCRIPTORIUM.md) — the view „Tafla" of a text with boards. The way is computed
 * from the passages (`passages/walk.ts`); here it only gets a clock:
 *
 * <code>
 *   the recording     while the page's player plays this delivery and "follow" is on
 *   by itself         without sound, at reading speed
 *   by hand           ‹ › and the arrow keys, PageUp/PageDown of a presenter
 * </code>
 * All three show the same boards in the same order, and go from one to the next by the same way (`way.ts` where no clock carries it).
 * The speed of the recording (`media/rate.ts`) is known to the walk: at 2× it plans for real seconds, and a change of speed goes on from where
 * the picture is. Whoever moves the board or goes in by themselves stops the following; one tap brings them back to where the sermon is.
 *
 * BUILD UP (2027-01-02): while it is followed, a board holds what was said so far (`growth.ts`, `scheme/standing.ts`); the switch stands beside the
 * speed. Whoever looks around by themselves has the whole board before them.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';

import { useT } from '../../../core/i18n';
import { useRate } from '../../media/rate';
import { SpeedButton } from '../../media/SpeedButton';
import type { Range, SaidPassage } from '../../../scriptorium/sermons/passages/passages';
import type { SaidAll } from '../../../scriptorium/sermons/passages/said';
import { atSpeed, boardOf, frameAt, holds, neverOn, planWalk, readWalk, sameMoment, trailTo, walkOf, type Frame, type Pin, type Step } from '../../../scriptorium/sermons/passages/walk';
import { growthOf } from '../../../scriptorium/sermons/passages/growth';
import { usePlayerBus, usePlayerNow, type PlayedPiece } from '../../../scriptorium/sermons/playerBus';
import { buildKey, BuildUpButton, useBuildUp } from '../../../pages/motion/scene/scheme/BuildUp';
import type { SchemeState } from '../../../pages/motion/scene/scheme/SchemeStage';
import { comesWith, standsAt, thingsOf } from '../../../pages/motion/scene/scheme/standing';
import { Icon } from '../../../ui/icons';
import { useMotion } from '../../../ui/motion';
import { schemeOf } from '../boardScheme';
import type { BoardWorld } from '../boardWorld';
import { BoardPlace, type BoardPlaceProps } from './BoardPlace';
import { useOwnTrail } from './ownTrail';
import { WalkLine } from './WalkLine';
import { wordsAt } from './things';
import { useWay } from './way';

const TICK_MS = 200;
const NO_RANGES: readonly Range[] = [];
const NOTHING: readonly string[] = [];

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

  const [speed] = useRate();
  /** The speed this walk is planned for; it follows `speed` below, where the present place is known. */
  const [rate, setRate] = useState(speed);
  /** The speed changed on the way: what had begun goes on, the rest is planned anew. */
  const [turn, setTurn] = useState<{ readonly pin: Pin | null; readonly was: readonly Frame[]; readonly at: number; readonly factor: number } | null>(null);
  const pin = turn?.pin ?? null;
  const plan = useMemo(() => planWalk(passages, roots, look, rate, pin), [passages, roots, look, rate, pin]);
  /* where nothing travels, there are no stations on the way either: the next board stands there at once, as by hand */
  const travels = useMotion() === 'full';
  const shown = useCallback((all: readonly Frame[]) => (travels ? all : all.filter((f) => f.going !== true)), [travels]);
  const whole = useMemo(() => (turn === null ? walkOf(plan, rate) : atSpeed(turn.was, plan, rate, turn.at, turn.factor)), [plan, rate, turn]);
  const frames = useMemo(() => shown(whole), [whole, shown]);
  const { passages: slow, frames: slowFrames } = useMemo(() => { const r = readWalk(plan, words, rate); return { passages: r.passages, frames: shown(r.frames) }; }, [plan, words, shown, rate]);

  const [follow, setFollow] = useState(true);
  const [clock, setClock] = useState<number | null>(null);
  const [step, setStep] = useState(-1);
  const [own, goOwn] = useOwnTrail();
  const [mark, setMark] = useState<string | null>(null);
  const [only, setOnly] = useState(false);
  const [lit, setLit] = useState<readonly Range[]>(NO_RANGES);
  const [roamed, setRoamed] = useState(false);
  const [home, setHome] = useState(0);
  const builds = useBuildUp();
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
  const frame: Frame | undefined = useMemo(() => {
    if (heard) return frames[frameAt(frames, now.seconds)];
    if (clock !== null) return slowFrames[frameAt(slowFrames, clock)];
    const s = plan.stops[step];
    return s === undefined ? frames[0] : { at: s.passage.from, stop: step, trail: s.trail, mark: s.mark, links: s.links, first: s.first, passage: s.passage.id };
  }, [heard, now.seconds, clock, frames, slowFrames, plan, step]);
  const spoken = heard ? lastBefore(passages, now.seconds) : clock !== null ? lastBefore(slow, clock) : step;
  const current = passages[spoken];
  if (speed !== rate) {
    const stop = heard ? whole[frameAt(whole, now.seconds)]?.stop ?? -1 : clock !== null ? slowFrames[frameAt(slowFrames, clock)]?.stop ?? -1 : step;
    const s = plan.stops[stop];
    const next: Pin | null = s === undefined ? null : { passage: s.passage.id, trail: s.trail };
    setRate(speed);
    setTurn({ pin: next, was: whole, at: now.seconds, factor: speed / rate });
    if (clock !== null) setClock(sameMoment(slow, readWalk(planWalk(passages, roots, look, speed, next), words, speed).passages, clock));
  }
  /* what is being listened to stays the place from which one goes on by hand */
  useEffect(() => { if ((heard || running) && spoken >= 0) setStep(spoken); }, [heard, running, spoken]);

  const first = roots[0];
  const main = useMemo<readonly Step[]>(() => (first === undefined ? [] : [{ board: first }]), [first]);
  const wanted = follow ? frame?.trail ?? main : own ?? main;
  const byHand = follow && !heard && !running;
  const { trail, mark: onWay, finish } = useWay(wanted, byHand);
  const shownBoard = trail[trail.length - 1]?.board;

  /* there is one home: also what stands elsewhere is entered from it */
  const onTrail: BoardPlaceProps['onTrail'] = (next, by, m) => { setFollow(false); setMark(m ?? null); goOwn(by === 'jump' ? trailTo(trail, next[next.length - 1]!.board, roots, look) : next, by); };
  const bring = () => { if (roamed) setHome((n) => n + 1); setTurn(null); setMark(null); setFollow(true); goOwn(null, 'walk'); };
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

  /* a second press on the way: at once there */
  const move = (by: 1 | -1) => { if (byHand && onWay !== null) finish(); else go(Math.max(0, Math.min(passages.length - 1, step + by))); };

  const onKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented || (e.target as HTMLElement).closest('input, select, textarea') !== null) return;
    if (passages.length > 0 && buildKey(e)) { e.preventDefault(); return; }
    const by = e.key === 'ArrowRight' || e.key === 'PageDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'PageUp' ? -1 : 0;
    if (by === 0 || passages.length === 0) return;
    e.preventDefault();
    move(by);
  };

  const never = useMemo(() => { const b = shownBoard === undefined ? undefined : look(shownBoard); return b === undefined || index === undefined || passages.length === 0 ? null : neverOn(b, index, look); }, [shownBoard, look, index, passages.length]);
  const here = follow && frame !== undefined && boardOf(frame) === shownBoard ? frame : undefined;
  const marked = onWay ?? here?.mark ?? NOTHING;
  const drawn = onWay === null && here !== undefined ? here.links : NOTHING;
  const fresh = onWay === null && here?.passage !== undefined ? here.first ?? NOTHING : NOTHING;
  /* -- what is there: what was said so far of this board; on the way also the thing one goes into */
  const growth = useMemo(() => {
    const b = shownBoard === undefined || passages.length === 0 ? undefined : look(shownBoard); const scheme = b === undefined ? null : schemeOf(b, world);
    return scheme === null ? null : { things: thingsOf(scheme, world.book), steps: growthOf(b!.id, passages, look) };
  }, [shownBoard, look, world, passages]);
  const stop = frame?.stop ?? -1;
  /* going back by hand nothing is new, and nothing is taken away that will be there again */
  const before = useRef(stop); const onward = useRef(true);
  if (before.current !== stop) { onward.current = stop > before.current; before.current = stop; }
  const arriving = onward.current && (onWay !== null || here === undefined || here.going === true);
  const upTo = arriving ? stop - 1 : stop;
  const also = useMemo(() => (arriving ? marked : NOTHING), [arriving, marked]);
  const grows = builds && follow && !roamed && growth !== null;
  const stands = useMemo(() => (grows ? standsAt(growth.things, growth.steps, upTo, also) : undefined), [grows, growth, upTo, also]);
  const lasts = current === undefined ? 0 : heard ? (current.to - current.from) / rate : clock === null ? current.to - current.from : slow[spoken]!.to - slow[spoken]!.from;
  const comes = useMemo(() => {
    if (!grows || arriving || stands === undefined || upTo < 0 || !onward.current) return undefined;
    const ids = comesWith(growth.things, standsAt(growth.things, growth.steps, upTo - 1), stands);
    return ids.length === 0 ? undefined : { key: `${passages[upTo]?.id} ${shownBoard}`, ids, ms: lasts * 1000 };
  }, [grows, arriving, stands, upTo, growth, passages, shownBoard, lasts]);
  const state = useMemo<SchemeState | undefined>(() => (never === null ? undefined : {
    now: new Set([...marked, ...drawn.map((l) => `l:${l}`)]), never, only, ...(stands === undefined ? {} : { stands }), ...(comes === undefined ? {} : { comes }),
    ...(fresh.length === 0 || current === undefined ? {} : { first: { key: `${current.id} ${shownBoard}`, ids: fresh.filter((x) => !x.startsWith('l:')), links: drawn.map((l) => `l:${l}`), ms: lasts * 1000 } })
  }), [never, only, marked, drawn, fresh, shownBoard, current, stands, comes, lasts]);
  /* what is marked is in the picture; the way in as well */
  const focus = useMemo(() => (follow ? [...marked, ...drawn.map((l) => `l:${l}`)] : null), [follow, marked, drawn]);

  /* the words of the sermon have one place: with the sound only what the author wrote, without it also what is said */
  const line = current === undefined ? '' : current.own || current.caption || (heard ? '' : current.quote);

  if (first === undefined || trail.length === 0) return <p className="wk-empty">{t('boards.missing')}</p>;
  const away = passages.length > 0 && !follow && (heard || running || step >= 0 || own !== null);
  /* chips only where something lies outside the main board */
  const apart = roots.some((r, i) => i > 0 && !holds(first, r, look));
  const open = [...trail].reverse().find((s) => roots.includes(s.board))?.board;
  return (
    <div className="bd-walk" onKeyDown={onKey} data-board-walk={heard ? 'recording' : running ? 'reading' : 'hand'} data-walk-step={step} data-walk-going={onWay === null ? undefined : ''}>
      {apart && (
        <p className="bd-chips">{roots.map((r) => <button key={r} type="button" className="ui-tag" aria-pressed={open === r} onClick={() => onTrail([{ board: r }], 'jump')}>{look(r)?.name ?? '…'}</button>)}</p>
      )}
      <BoardPlace world={world} said={said} here={delivery} trail={trail} onTrail={onTrail} mark={follow ? null : mark} {...(state === undefined ? {} : { state })} focus={focus} play={place} {...(ways === undefined ? {} : { ways })} {...(change === undefined ? {} : { change })}
        onPlaces={setLit} onRoam={setRoamed} home={home}
        tools={passages.length === 0 ? undefined : <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" aria-pressed={only} onClick={() => setOnly(!only)} data-walk-only="">{t('boards.walk.only')}</button>}
        below={passages.length === 0 ? undefined : (
          <div className="bd-under">
            <p className="bd-said" title={line} data-walk-said={line === '' ? '' : current!.id}>{line}</p>
            <WalkLine passages={passages} length={sermon!.length} at={heard ? now.seconds : current?.from ?? null} current={current?.id ?? null} lit={lit} words={words} onGo={(p) => go(passages.indexOf(p))} />
            <div className="bd-controls">
              <button type="button" className="wk-icon-btn" onClick={() => move(-1)} disabled={step <= 0} aria-label={t('boards.walk.previous')}><Icon name="prev" /></button>
              <button type="button" className="wk-icon-btn" onClick={() => move(1)} disabled={step >= passages.length - 1 && !(byHand && onWay !== null)} aria-label={t('boards.walk.next')} data-walk-next=""><Icon name="next" /></button>
              <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" aria-pressed={running} onClick={walk} data-walk-read=""><Icon name={running ? 'pause' : 'play'} /> {t('boards.walk.read')}</button>
              {bus !== null && <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" aria-pressed={heard} onClick={listen} data-walk-listen=""><Icon name={heard ? 'pause' : 'music'} /> {t('boards.walk.listen')}</button>}
              <SpeedButton />
              <BuildUpButton />
              {bus !== null && <label className="wk-check"><input type="checkbox" checked={follow} onChange={(e) => (e.target.checked ? bring() : (goOwn(trail, 'walk'), setFollow(false)))} /><span>{t('sermonBoard.ways.follow')}</span></label>}
              {(away || (roamed && follow)) && <button type="button" className="wk-btn wk-btn-small" onClick={bring} data-walk-back="">{t('boards.walk.back')}</button>}
              <span className="bd-muted" aria-live="polite">{step < 0 ? t('boards.walk.count', { count: passages.length }) : `${step + 1} / ${passages.length}`}</span>
            </div>
          </div>
        )} />
    </div>
  );
}

/** The passage that is spoken at a second, or the last one before it; -1: none yet. */
function lastBefore(list: readonly SaidPassage[], at: number): number {
  let n = -1;
  list.forEach((p, i) => { if (p.from <= at) n = i; });
  return n;
}
