/**
 * 2026-12-24 (guardians order §4–§6) — A CHALLENGE OF THE GUARDIANS OF KNOWLEDGE. Replaces the attack, the battle, the prediction,
 * the self-rating and the page with the battle's size (AttackRun / RegionPlay / RegionPanel / SelfRating): one tap in the host's box
 * starts it (`challengeBox.ts` says there how much is new).
 * <code>
 *   start      startChallenge → the host shows the map: the guardians come down and gather (showMap 'gather', one quiet line)
 *   ask        nextAsk (the model decides who asks and what) → the question has the whole screen (QuestionScreen: the circle with
 *              the guardian and his lights, the ordinary CardFace, no clock); every answer is an ordinary answer, recorded with
 *              via = VIA.challenge(run id) and its ms
 *   right      answerChallenge → showMap 'right' (~2 s, the light runs along the paths to the guardians whose lights went out; a tap
 *              skips) → a guardian without lights gives way (showMap 'gaveWay'; his tower is kept at once: gaveWayWrites →
 *              model.keep) → a finished sub-region: the next one gathers (showMap 'gather') → the next question by itself
 *   wrong      answerChallenge → showMap 'wrong' (he grows and gets his light, one line) → the right answer and its explanation
 *              under the card, "Weiter" → on
 *   circle     a tap (or Escape) → showMap 'pause': the map with all guardians, "Weiter" / "Zurückziehen"; a guardian tapped there
 *              asks next (MomentEnd { prefer }). A host without that map: the same as a small panel here
 *   end        all gave way: calm, the learner's own time · retreat (any time, no warning): what is won, at most two close lines
 *              ("Isaak: Es fehlte nur 1 Frage."), the first button learns exactly what was missing (`onLearn`), the time
 * </code>
 * No visible text in code (`cogitaChallenge.*`); the logic is the model's (`model/challenge.ts`), the picture the host's.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { useT, type Lang } from '../../../core/i18n';
import { newId } from '../../../core/ids';
import { useCardsAhead } from '../../ahead';
import type { Card } from '../../cardBasics';
import { storedGiven } from '../../CardFace';
import type { Outcome } from '../../check';
import { gradeOf } from '../../knowness';
import type { Learner } from '../../learn';
import type { CogitaLibrary } from '../../store';
import { ownLast, pickVariant } from '../../variants';
import { VIA, type ModelState, type ModelWorld } from '../model';
import {
  answerChallenge, gaveWayWrites, lifeOf, nextAsk, preferGuardian, retreat, skipAsk, startChallenge,
  type AnswerEffect, type ChallengeState, type ChallengeTarget, type ChallengeWorld
} from '../model/challenge';
import { brightOf, fmtTime } from './challengeBox';
import { FigureCircle, QuestionScreen, type CircleFigure } from './QuestionScreen';
import './challenge.css';

/** What a run needs of the learner: `Learner` fits. */
export type RunLearner = Pick<Learner, 'record' | 'marks' | 'spacing'>;

/** What the run reads of `useWorldModel` (once it is ready). */
export interface RunModel {
  readonly world: ModelWorld;
  readonly state: ModelState;
  readonly keep: (changes: Readonly<Record<string, number>>) => Promise<void>;
}

/** What of the run is showing (the host holds the model still while the questions cover the map: 'run'). */
export type PlayMode = 'panel' | 'run' | 'result';

/** What the host shows on the map for a moment. */
export type MomentKind = 'gather' | 'right' | 'wrong' | 'gaveWay' | 'pause';

export interface MapMoment {
  readonly kind: MomentKind;
  /** The challenge now (the host draws the guardians from it). */
  readonly state: ChallengeState;
  /** The one quiet line (gather: what happens; right: only the names; wrong: he gets a light; pause: how much is missing). */
  readonly line: string;
  /** right / wrong / gaveWay: what the answer did (the light runs from `tower` along the paths to each `putOut` tower). */
  readonly effect?: AnswerEffect;
  /** right / wrong: the guardian who asked. */
  readonly tower?: string;
  /** right: 0..1, a quick answer's slightly brighter light. */
  readonly bright?: number;
}

/** How a moment ended: on (also after a tap that skips), the learner retreats (pause), or a tapped guardian asks next. */
export type MomentEnd = 'continue' | 'retreat' | { readonly prefer: string };

export interface ChallengeRunProps {
  readonly world: ChallengeWorld;
  readonly model: RunModel;
  readonly learner: RunLearner;
  /** Group → its cards (`groupCards(cards)`). */
  readonly cardsByGroup: ReadonlyMap<string, readonly Card[]>;
  /** A tower's or a region's name. */
  readonly nameOf: (id: string) => string;
  readonly target: ChallengeTarget;
  readonly lib?: CogitaLibrary;
  readonly lang?: Lang;
  /**
   * The host shows the map for a moment and resolves when it is over or tapped (after a right answer ~2 s, after a wrong one the
   * line). It must keep this component mounted meanwhile (the card keeps its answer). For 'pause' it resolves with what was chosen;
   * resolving a pause with nothing makes the run show its own small pause panel. Absent: every moment is over at once.
   */
  readonly showMap?: (moment: MapMoment) => Promise<MomentEnd | void>;
  /** Every change of the challenge (the host draws the guardians from it). */
  readonly onState?: (state: ChallengeState) => void;
  /**
   * Learn exactly what was missing (`retreat`): the towers still missing something (the close ones first) and exactly their
   * question groups that were still lit or answered wrongly.
   */
  readonly onLearn: (towers: readonly string[], groups: readonly string[]) => void;
  /** Back to the map. */
  readonly onClose: () => void;
  readonly onMode?: (mode: PlayMode) => void;
  /** Checks: the run's id and clock. */
  readonly id?: string;
  readonly now?: () => number;
}

type Ask = NonNullable<ReturnType<typeof nextAsk>>;
interface Shown { readonly n: number; readonly ask: Ask; readonly card: Card | null }
interface End {
  readonly how: 'done' | 'retreat';
  readonly won: readonly string[];
  readonly close: readonly { readonly tower: string; readonly missing: number }[];
  readonly learn: readonly string[];
  readonly groups: readonly string[];
  readonly ms: number;
  readonly waiting: number;
}

/**
 * The guardian as the circle draws him. A guest (a tower of the foundation outside the run asking an easier question) is not one of
 * the run's guardians: he shows his own life as it stands.
 */
function guardianFigure(w: ChallengeWorld, cs: ChallengeState, tower: string, name: string, of: number): CircleFigure {
  const g = cs.guardians.get(tower);
  const lights = g?.lights ?? lifeOf(w, cs.base, tower).map((group) => ({ group, warm: false }));
  return { kind: 'guardian', id: tower, name, lights, of: Math.max(of, lights.length), grown: g?.grown ?? 0 };
}

/** The lights of the current stage's guardians that have not given way. */
const lightsLeft = (cs: ChallengeState): number => [...cs.guardians.values()].reduce((n, g) => n + (g.gaveWay ? 0 : g.lights.length), 0);

export function ChallengeRun(p: ChallengeRunProps) {
  const t = useT();
  const { world, learner, cardsByGroup, nameOf } = p;
  const clock = useRef(p.now ?? Date.now);
  const runId = useMemo(() => p.id ?? newId(), []); // eslint-disable-line react-hooks/exhaustive-deps -- one run, one id
  const csRef = useRef<ChallengeState | null>(null);
  const [cs, setCsNow] = useState<ChallengeState>(() => {
    const s = startChallenge(world, p.model.state, p.target, clock.current(), runId);
    csRef.current = s;
    return s;
  });
  const onStateRef = useRef(p.onState);
  onStateRef.current = p.onState;
  const showRef = useRef(p.showMap);
  showRef.current = p.showMap;
  const onModeRef = useRef(p.onMode);
  onModeRef.current = p.onMode;
  const setCs = (s: ChallengeState): void => { csRef.current = s; setCsNow(s); onStateRef.current?.(s); };

  /* The life each guardian had when he first asked (the arc of a long life shortens against it). */
  const lifeAt = useRef(new Map<string, number>());
  const [shown, setShown] = useState<Shown | null>(null);
  const shownRef = useRef<Shown | null>(null);
  const [answered, setAnsweredNow] = useState<null | 'right' | 'wrong'>(null);
  const answeredRef = useRef<null | 'right' | 'wrong'>(null);
  const setAnswered = (a: null | 'right' | 'wrong'): void => { answeredRef.current = a; setAnsweredNow(a); };
  const [away, setAway] = useState(false);
  const busy = useRef(false);
  const [panel, setPanel] = useState(false);
  const [end, setEnd] = useState<End | null>(null);
  const endRef = useRef<End | null>(null);
  const [coming, setComing] = useState<Ask | null>(null);
  const variants = useRef(new Set<string>());
  const alive = useRef(true);
  const started = useRef(false);

  const cardFor = (group: string): Card | null => {
    const members = cardsByGroup.get(group) ?? [];
    if (members.length === 0) return null;
    const byKey = new Map(members.map((c) => [c.key, c] as const));
    const key = members.length < 2 ? members[0]!.key
      : pickVariant(members.map((c) => c.key), (k) => ownLast(learner.marks(k, byKey.get(k)?.fingerprint)), () => Math.random(), variants.current) ?? members[0]!.key;
    variants.current.add(key);
    return byKey.get(key) ?? null;
  };

  /* The host shows the map; the question screen stays mounted but unseen. */
  const moment = async (m: MapMoment): Promise<MomentEnd | void> => {
    const show = showRef.current;
    if (show === undefined) return undefined;
    busy.current = true;
    setAway(true);
    try { return await show(m); } catch { return undefined; } finally { busy.current = false; if (alive.current && endRef.current === null) setAway(false); }
  };

  const finish = (how: End['how'], s: ChallengeState): void => {
    if (endRef.current !== null) return;
    const r = retreat(world, s);
    const e: End = { how, won: r.won, close: how === 'done' ? [] : r.close.slice(0, 2), learn: r.learn, groups: r.groups, ms: s.ms, waiting: how === 'done' ? 0 : lightsLeft(s) };
    endRef.current = e;
    setEnd(e);
    setPanel(false);
    setAway(false);
    onModeRef.current?.('result');
  };

  const goOn = (s: ChallengeState): void => {
    if (endRef.current !== null) return;
    const a = s.done ? null : nextAsk(world, s);
    if (a === null) { finish('done', s); return; }
    if (!lifeAt.current.has(a.tower)) lifeAt.current.set(a.tower, s.guardians.get(a.tower)?.lights.length ?? 0);
    const next: Shown = { n: (shownRef.current?.n ?? 0) + 1, ask: a, card: cardFor(a.group) };
    shownRef.current = next;
    setShown(next);
    setAnswered(null);
    setComing(null);
  };

  /** A tapped guardian asks next; a retreat ends the run. True: the run goes on. */
  const took = (e: MomentEnd | void): boolean => {
    if (e === 'retreat') { finish('retreat', csRef.current!); return false; }
    if (typeof e === 'object' && e !== null && typeof e.prefer === 'string') setCs(preferGuardian(csRef.current!, e.prefer));
    return true;
  };

  const gatherLine = (s: ChallengeState): string => {
    if (s.stage > 0) return t('cogitaChallenge.gather.next', { name: nameOf(s.gathering.key) });
    if (p.target.kind === 'tower') return t('cogitaChallenge.gather.tower', { name: nameOf(p.target.tower) });
    if (p.target.kind === 'foundation') return t('cogitaChallenge.gather.foundation', { name: nameOf(p.target.tower) });
    return t('cogitaChallenge.gather.region');
  };

  /* The start: they gather, then the first question. Once (StrictMode mounts twice). */
  useEffect(() => {
    alive.current = true;
    onModeRef.current?.('run');
    if (!started.current) {
      started.current = true;
      onStateRef.current?.(csRef.current!);
      void (async () => {
        const s = csRef.current!;
        if (!s.done && nextAsk(world, s) !== null && took(await moment({ kind: 'gather', state: s, line: gatherLine(s) }))) goOn(csRef.current!);
        else if (endRef.current === null) goOn(csRef.current!);
      })();
    }
    return () => { alive.current = false; onModeRef.current?.('panel'); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- the run starts once

  const after = async (right: boolean, ask: Ask, next: ChallengeState, effect: AnswerEffect, ms: number, card: Card): Promise<void> => {
    if (right) {
      const names = [...new Set([ask.tower, ...effect.putOut.map((x) => x.tower)])].map(nameOf);
      if (!took(await moment({ kind: 'right', state: next, effect, tower: ask.tower, line: names.join(' · '), bright: brightOf(ms, card.time) }))) return;
      if (effect.gaveWay.length > 0) {
        const line = t('cogitaChallenge.moment.gaveWay', { count: effect.gaveWay.length, names: effect.gaveWay.map(nameOf).join(' · ') });
        if (!took(await moment({ kind: 'gaveWay', state: csRef.current!, effect, line }))) return;
      }
      const s = csRef.current!;
      if (effect.stageDone && !s.done && nextAsk(world, s) !== null) {
        if (!took(await moment({ kind: 'gather', state: s, line: gatherLine(s) }))) return;
      }
      goOn(csRef.current!);
      return;
    }
    /* A guest's question (nobody of the run holds it) changes nothing on the map: no moment, the card shows the right answer. */
    const who = effect.grew;
    if (who === null) return;
    const count = next.guardians.get(who)?.lights.length ?? 0;
    took(await moment({ kind: 'wrong', state: next, effect, tower: who, line: t('cogitaChallenge.moment.wrong', { name: nameOf(who), count }) }));
    /* The card now shows the right answer and its explanation, with "Weiter" (goOn). */
  };

  const onAnswered = (o: Outcome, given: unknown, ms: number): void => {
    const q = shownRef.current;
    const s0 = csRef.current;
    if (q === null || s0 === null || q.card === null || answeredRef.current !== null || endRef.current !== null) return;
    const card = q.card;
    const right = gradeOf(o.correctness) === 'correct';
    setAnswered(right ? 'right' : 'wrong');
    learner.record(card, o.correctness, { via: VIA.challenge(s0.id), ms, given: storedGiven(card, given), ...(o.hints === undefined ? {} : { hints: o.hints }) });
    const now = clock.current();
    const { state: next, effect } = answerChallenge(world, s0, { tower: q.ask.tower, group: q.ask.group }, right, ms, now);
    setCs(next);
    /* A guardian who gave way cannot come back: his tower is kept at once (the rest of the run cannot undo it). */
    if (effect.gaveWay.length > 0) void p.model.keep(gaveWayWrites(next, effect.gaveWay, now));
    setComing(next.done ? null : nextAsk(world, next));
    void after(right, q.ask, next, effect, ms, card);
  };

  /* What the next question needs loads while this one is read. */
  useCardsAhead(() => (coming === null ? [] : (cardsByGroup.get(coming.group) ?? []).slice(0, 4)), coming === null ? null : `${coming.tower}:${coming.group}`);

  const pause = async (): Promise<void> => {
    if (busy.current || endRef.current !== null || panel) return;
    const s = csRef.current!;
    const e = await moment({ kind: 'pause', state: s, line: t('cogitaChallenge.moment.pause', { count: lightsLeft(s) }) });
    if (e === undefined) { setPanel(true); return; }
    pauseEnd(e);
  };
  const pauseEnd = (e: MomentEnd): void => {
    setPanel(false);
    if (!took(e)) return;
    /* A guardian chosen while a question is still open asks at once. */
    if (typeof e === 'object' && answeredRef.current === null) goOn(csRef.current!);
  };

  /* Escape = the circle (the map with the guardians); in the small panel: on. */
  useEffect(() => {
    const onKey = (ev: KeyboardEvent): void => {
      if (ev.key !== 'Escape' || endRef.current !== null || busy.current) return;
      ev.preventDefault();
      if (panel) pauseEnd('continue'); else void pause();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /* The end page takes the focus (keyboard and screen reader land on it). */
  const endHead = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => { if (end !== null) endHead.current?.focus(); }, [end]);

  if (end !== null) {
    const single = p.target.kind === 'tower';
    const title = end.how === 'retreat' ? t('cogitaChallenge.end.retreatTitle')
      : single ? t('cogitaChallenge.moment.gaveWay', { count: 1, names: nameOf(p.target.kind === 'tower' ? p.target.tower : '') }) : t('cogitaChallenge.end.doneTitle');
    const learnFirst = end.how === 'retreat' && end.learn.length > 0;
    return (
      <section className="cg-ch-panel" data-ch-end={end.how} aria-labelledby={`cg-ch-end-${runId}`}>
        <h2 className="cg-ch-title" id={`cg-ch-end-${runId}`} tabIndex={-1} ref={endHead}>{title}</h2>
        {end.how === 'retreat' && (end.won.length > 0
          ? <p className="cg-ch-note" data-ch-won={end.won.length}>{t('cogitaChallenge.end.won', { count: end.won.length, names: end.won.map(nameOf).join(' · ') })}</p>
          : <p className="cg-ch-note" data-ch-won="0">{t('cogitaChallenge.end.wonNone')}</p>)}
        {end.close.length > 0 && (
          <ul className="cg-ch-close" data-ch-close-lines={end.close.length}>
            {end.close.map((c) => <li key={c.tower} data-ch-close={c.tower}>{t('cogitaChallenge.end.close', { name: nameOf(c.tower), count: c.missing })}</li>)}
          </ul>
        )}
        {end.how === 'retreat' && end.waiting > 0 && <p className="cg-ch-note">{t('cogitaChallenge.end.waits')}</p>}
        <p className="cg-ch-time" data-ch-time={end.ms}>{t('cogitaChallenge.end.time', { time: fmtTime(t, end.ms) })}</p>
        <div className="cg-ch-buttons">
          {learnFirst && <button type="button" className="wk-btn" data-ch="learn" onClick={() => p.onLearn(end.learn, end.groups)}>{t('cogitaChallenge.end.learn')}</button>}
          <button type="button" className={learnFirst ? 'wk-btn wk-btn-line' : 'wk-btn'} data-ch="map" onClick={p.onClose}>{t('cogitaChallenge.end.map')}</button>
        </div>
      </section>
    );
  }

  if (shown === null) return <div className="cg-ch-screen is-away" data-ch-run="gather" aria-hidden="true" />;

  const name = nameOf(shown.ask.tower);
  const figure = guardianFigure(world, cs, shown.ask.tower, name, lifeAt.current.get(shown.ask.tower) ?? 0);
  const count = figure.lights.length;
  return (
    <div className="cg-ch-run" data-ch-run="ask">
      <QuestionScreen figure={figure} ask={`${runId}:${shown.n}`} card={shown.card} away={away || panel}
        circleLabel={t('cogitaChallenge.ask.circle', { name, count })} status={t('cogitaChallenge.ask.status', { name, count })}
        onCircle={() => { void pause(); }}
        stats={shown.card === null ? null : { marks: () => learner.marks(shown.card!.key, shown.card!.fingerprint), ...(learner.spacing === undefined ? {} : { spacing: learner.spacing }) }}
        {...(p.lib === undefined ? {} : { lib: p.lib })} {...(p.lang === undefined ? {} : { lang: p.lang })}
        onAnswered={onAnswered}
        {...(answered === 'wrong' ? { onNext: () => goOn(csRef.current!), nextLabel: t('cogitaChallenge.ask.next') } : {})}
        noCard={(
          <div className="cg-ch-panel" data-ch-nocard="">
            <p className="cg-ch-note">{t('cogitaChallenge.ask.noCard')}</p>
            <div className="cg-ch-buttons">
              <button type="button" className="wk-btn" data-ch="skip" onClick={() => { const a = shownRef.current?.ask; if (a !== undefined) { const n = skipAsk(world, csRef.current!, a); setCs(n); goOn(n); } }}>{t('cogitaChallenge.ask.skip')}</button>
              <button type="button" className="wk-btn wk-btn-line" data-ch="retreat" onClick={() => finish('retreat', csRef.current!)}>{t('cogitaChallenge.pause.retreat')}</button>
            </div>
          </div>
        )} />
      {panel && <PausePanel cs={cs} nameOf={nameOf} onEnd={pauseEnd} />}
    </div>
  );
}

/** The pause without the host's map: the guardians of this stage (a tap: he asks next), "Weiter" and "Zurückziehen". */
function PausePanel({ cs, nameOf, onEnd }: { readonly cs: ChallengeState; readonly nameOf: (id: string) => string; readonly onEnd: (e: MomentEnd) => void }) {
  const t = useT();
  const first = useRef<HTMLButtonElement | null>(null);
  useEffect(() => { first.current?.focus(); }, []);
  const here = [...cs.guardians.values()].filter((g) => !g.gaveWay && g.lights.length > 0);
  return (
    <section className="cg-ch-panel" role="dialog" aria-label={t('cogitaChallenge.pause.title')} data-ch-pause="">
      <h2 className="cg-ch-title">{t('cogitaChallenge.pause.title')}</h2>
      <p className="cg-ch-note">{t('cogitaChallenge.moment.pause', { count: lightsLeft(cs) })}</p>
      <ul className="cg-ch-guardians">
        {here.map((g) => (
          <li key={g.tower}>
            <button type="button" className="cg-ch-guardian" data-ch-prefer={g.tower} aria-label={t('cogitaChallenge.pause.prefer', { name: nameOf(g.tower) })} onClick={() => onEnd({ prefer: g.tower })}>
              <FigureCircle figure={{ kind: 'guardian', id: g.tower, name: nameOf(g.tower), lights: g.lights, grown: g.grown }} />
              <span>{nameOf(g.tower)}</span>
              <b>{t('cogitaChallenge.pause.lights', { count: g.lights.length })}</b>
            </button>
          </li>
        ))}
      </ul>
      <div className="cg-ch-buttons">
        <button type="button" className="wk-btn" ref={first} data-ch="continue" onClick={() => onEnd('continue')}>{t('cogitaChallenge.pause.continue')}</button>
        <button type="button" className="wk-btn wk-btn-line" data-ch="retreat" onClick={() => onEnd('retreat')}>{t('cogitaChallenge.pause.retreat')}</button>
      </div>
    </section>
  );
}

/**
 * The quiet line the host shows over the map during a moment; in the pause also "Weiter" and "Zurückziehen". The host places it
 * (bottom centre), resolves the moment with `onEnd` (and also on a tap on the map, on its own timer, on a tapped guardian).
 */
export function ChallengeMoment({ moment, onEnd }: { readonly moment: MapMoment; readonly onEnd: (e: MomentEnd) => void }) {
  const t = useT();
  const first = useRef<HTMLButtonElement | null>(null);
  const isPause = moment.kind === 'pause';
  useEffect(() => { if (isPause) first.current?.focus(); }, [isPause]);
  useEffect(() => {
    const onKey = (ev: KeyboardEvent): void => { if (ev.key === 'Escape' || (!isPause && (ev.key === 'Enter' || ev.key === ' '))) { ev.preventDefault(); onEnd('continue'); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isPause, onEnd]);
  if (isPause) {
    return (
      <div className="cg-ch-moment" role="dialog" aria-label={t('cogitaChallenge.pause.title')} data-ch-moment="pause">
        <p className="cg-ch-moment-line">{moment.line}</p>
        <div className="cg-ch-buttons">
          <button type="button" className="wk-btn" ref={first} data-ch="continue" onClick={() => onEnd('continue')}>{t('cogitaChallenge.pause.continue')}</button>
          <button type="button" className="wk-btn wk-btn-line" data-ch="retreat" onClick={() => onEnd('retreat')}>{t('cogitaChallenge.pause.retreat')}</button>
        </div>
      </div>
    );
  }
  return (
    <div className="cg-ch-moment" data-ch-moment={moment.kind}>
      <button type="button" className="cg-ch-moment-skip" aria-label={`${moment.line}. ${t('cogitaChallenge.moment.skip')}`} onClick={() => onEnd('continue')}>
        <span className="cg-ch-moment-line" role="status">{moment.line}</span>
      </button>
    </div>
  );
}
