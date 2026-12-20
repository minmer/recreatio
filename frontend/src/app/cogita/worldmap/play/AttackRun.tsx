/**
 * 2026-12-18 — THE ATTACK ON A REGION AND THE BATTLE FOR A TOWER (spec B5): prediction first ("Ile wież utrzymasz?"), then the
 * questions one by one with a visible clock (the attack clock × the question's `time`), a calm speed bonus, and the honest result
 * with the next sensible step. The questions are the ordinary `CardFace` (the same answering as in every run); each answer is
 * recorded as an ordinary answer with `via = question.via`, and the engine's state machine (`model/attack.ts`) decides what comes next.
 *
 * Battle: its size is shown before it starts, with both choices — fight now, or the towers beneath first.
 * A late answer (after the clock) is recorded as wrong, as the engine counts it; it is said calmly, nothing is lost.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '../../../core/i18n';
import { newId } from '../../../core/ids';
import type { Card } from '../../cardBasics';
import { useCardsAhead } from '../../ahead';
import { CardFace, storedGiven } from '../../CardFace';
import type { Learner } from '../../learn';
import type { CogitaLibrary } from '../../store';
import { ownLast, pickVariant } from '../../variants';
import { ReadingList } from '../../ReadingList';
import type { ReadAnswer } from '../../toReadList';
import type { Lang } from '../../../core/i18n';
import {
  answer, attackableIn, attackBudget, battleSize, nextQuestion, predict, result, skipQuestion, startAttack, startBattle,
  type AttackClock, type AttackResult, type AttackState, type ModelState, type ModelWorld, type Rank, type SelfRating, type Verdict
} from '../model';
import './play.css';
import { PrereqBar } from '../regions/PrereqBar';
import { prereqOf } from '../regions/rgEffort';

/** What the run needs of the learner: `Learner` fits. */
export type RunLearner = Pick<Learner, 'record' | 'marks' | 'spacing'>;

/** What the run reads of `useWorldModel` (once it is ready). */
export interface RunModel {
  readonly world: ModelWorld;
  readonly state: ModelState;
  readonly keep: (changes: Readonly<Record<string, number>>) => Promise<void>;
}

export type AttackTarget =
  | { readonly kind: 'attack'; readonly region: string; readonly rank?: Rank; readonly self?: SelfRating | null }
  | { readonly kind: 'battle'; readonly tower: string };

export interface AttackRunProps {
  readonly target: AttackTarget;
  readonly model: RunModel;
  readonly learner: RunLearner;
  /** Group → its cards (`groupCards(cards)`). */
  readonly cardsByGroup: ReadonlyMap<string, readonly Card[]>;
  /** Tower or region name. */
  readonly nameOf: (id: string) => string;
  readonly lib?: CogitaLibrary;
  readonly lang?: Lang;
  /** The contest clock (`clockOfRules(rules)`); default the contest's own. */
  readonly clock?: AttackClock;
  /** Trenuj: the towers to learn (the result's unsure and not-yet towers, or the towers beneath a battle). */
  readonly onTrain: (towers: readonly string[]) => void;
  /** The next sensible step: fight for this tower. */
  readonly onBattle: (tower: string) => void;
  /** Leave (with the result when there is one). */
  readonly onClose: (result: AttackResult | null) => void;
  /** r8 Part 1: which part is showing (the host gives the questions the whole stage and the result a docked sheet). */
  readonly onPhase?: (phase: RunPhase) => void;
  /** Round 3 part B: every answer as it is given (the map's shield over the tower breaks a segment or flickers). */
  /** Each answer of an attack (2026-12-19: `hinted` — a hint was used; the map's shield flickers amber). */
  readonly onAnswer?: (tower: string, right: boolean, hinted?: boolean) => void;
}

export type RunPhase = 'size' | 'predict' | 'ask' | 'result';
type Phase = RunPhase;

const mmss = (s: number): string => { const n = Math.max(0, Math.ceil(s)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };

/** r8 Part 1: leave the run at any time (the answers given stay recorded — each is an ordinary answer). */
function AbortButton({ onClick }: { readonly onClick: () => void }) {
  const t = useT();
  return <button type="button" className="cg-play-abort" aria-label={t('cogitaMapOverlay.run.leave')} title={t('cogitaMapOverlay.run.leave')} onClick={onClick} data-play="abort">×</button>;
}

/** The clock of one question: counts down in whole seconds (no animation), stops when answered. */
function QuestionClock({ seconds, stopped }: { readonly seconds: number; readonly stopped: boolean }) {
  const t = useT();
  const [left, setLeft] = useState(seconds);
  const from = useRef(Date.now());
  useEffect(() => {
    from.current = Date.now();
    setLeft(seconds);
  }, [seconds]);
  useEffect(() => {
    if (stopped) return undefined;
    const id = window.setInterval(() => setLeft(Math.max(0, seconds - (Date.now() - from.current) / 1000)), 250);
    return () => window.clearInterval(id);
  }, [seconds, stopped]);
  return (
    <div className="cg-play-clock" role="timer" aria-label={t('cogitaPlay.run.clock')} data-play-clock={Math.ceil(left)}>
      <progress className="cg-play-clockbar" max={Math.max(1, Math.round(seconds * 1000))} value={Math.round(left * 1000)} aria-hidden="true" />
      <span>{left > 0 || stopped ? mmss(left) : t('cogitaPlay.run.timeUp')}</span>
    </div>
  );
}

export function AttackRun({ target, model, learner, cardsByGroup, nameOf, lib, lang, clock, onTrain, onBattle, onClose, onPhase, onAnswer }: AttackRunProps) {
  const t = useT();
  const { world, state } = model;
  const isBattle = target.kind === 'battle';
  const [phase, setPhase] = useState<Phase>(isBattle ? 'size' : 'predict');
  const id = useMemo(() => newId(), []);
  const now = useMemo(() => Date.now(), []);
  const [run, setRun] = useState<AttackState | null>(() => (target.kind === 'attack'
    ? startAttack({ id, world, state, region: target.region, now, ...(target.rank === undefined ? {} : { rank: target.rank }), ...(target.self === undefined ? {} : { self: target.self }), ...(clock === undefined ? {} : { clock }) })
    : null));
  const size = useMemo(() => (target.kind === 'battle' ? battleSize(world, state, target.tower) : null), [world, state, target]);
  /* The answered question waits for "next": the next state is held until then. */
  const [pending, setPending] = useState<{ readonly next: AttackState; readonly late: boolean; readonly speed: number } | null>(null);
  const shown = useRef<{ readonly id: string; readonly keys: Set<string> }>({ id: '', keys: new Set() });
  const picked = useRef<{ readonly index: number; readonly card: Card | null } | null>(null);
  const wrote = useRef(false);
  /* 2026-12-19 — this run's own answers: „Do przeczytania” under the result is built from them. */
  const answersGiven = useRef<ReadAnswer[]>([]);
  const allCards = useMemo(() => [...cardsByGroup.values()].flat(), [cardsByGroup]);
  const onPhaseRef = useRef(onPhase);
  onPhaseRef.current = onPhase;
  useEffect(() => { onPhaseRef.current?.(phase); }, [phase]);
  const q = run === null ? null : nextQuestion(run);
  /* 2026-12-20 — the next question is known as soon as this one is answered: what it needs loads while the verdict is read. */
  const coming = pending === null ? null : nextQuestion(pending.next);
  useCardsAhead(() => (coming === null ? [] : (cardsByGroup.get(coming.group) ?? []).slice(0, 4)), coming?.index ?? null);

  /* Store the result once, when the round ends. */
  const final = phase === 'result' && run !== null ? result(run) : null;
  useEffect(() => {
    if (final === null || wrote.current) return;
    wrote.current = true;
    void model.keep(final.write);
  }, [final, model]);

  if (phase === 'size' && size !== null && target.kind === 'battle') {
    const name = nameOf(target.tower);
    return (
      <section className="cg-play-panel" data-play-run="size" aria-label={t('cogitaPlay.battle.title', { name })}>
        <h3 className="cg-play-name">{t('cogitaPlay.battle.title', { name })}</h3>
        <AbortButton onClick={() => onClose(null)} />
        {size.size === 'none' ? <p data-play-battle-size="none">{t('cogitaPlay.battle.none')}</p>
          : <p data-play-battle-size={size.size}>{t('cogitaPlay.battle.questions', { count: size.questions, minutes: size.minutes })}{size.below.length > 0 ? ` · ${t('cogitaPlay.battle.orBelow', { count: size.below.length })}` : ''}</p>}
        {/* Feedback 2026-12-19 (point 6): the prerequisites bar instead of the battle's size word. */}
        <p className="cg-play-prereq"><PrereqBar prereq={prereqOf(world.towers.get(target.tower)?.needs ?? [], (n) => state.towers.get(n)?.conquered === true)} t={t} /></p>
        <div className="cg-play-buttons">
          {size.size !== 'none' && <button type="button" className="wk-btn" data-play="fight" onClick={() => { setRun(startBattle({ id, world, state, tower: target.tower, now, ...(clock === undefined ? {} : { clock }) })); setPhase('ask'); }}>{t('cogitaPlay.battle.fight')}</button>}
          {size.below.length > 0 && <button type="button" className="wk-btn wk-btn-line" data-play="below" onClick={() => onBattle(size.below[0]!)}>{t('cogitaPlay.battle.below', { count: size.below.length })}</button>}
          <button type="button" className="wk-btn wk-btn-line" data-play="close" onClick={() => onClose(null)}>{t('cogitaPlay.back')}</button>
        </div>
      </section>
    );
  }

  if (run === null) return null;

  if (phase === 'predict') {
    const max = Math.min(10, attackBudget(world, run.region));
    return (
      <section className="cg-play-panel" data-play-run="predict" aria-label={t('cogitaPlay.predict.title')}>
        <h3 className="cg-play-name">{t('cogitaPlay.predict.title')}</h3>
        <AbortButton onClick={() => onClose(null)} />
        <p className="cg-play-note">{t('cogitaPlay.predict.says', { name: nameOf(run.region), questions: run.budget })}</p>
        <div className="cg-play-choices cg-play-numbers">
          {Array.from({ length: max + 1 }, (_, n) => (
            <button key={n} type="button" className="wk-btn wk-btn-line" data-play-predict={n} onClick={() => { setRun(predict(run, n)); setPhase(nextQuestion(run) === null ? 'result' : 'ask'); }}>{n}</button>
          ))}
        </div>
        <p><button type="button" className="wk-link-btn" data-play="skip-predict" onClick={() => setPhase(nextQuestion(run) === null ? 'result' : 'ask')}>{t('cogitaPlay.predict.skip')}</button></p>
      </section>
    );
  }

  if (phase === 'ask' && q !== null) {
    if (shown.current.id !== id) shown.current = { id, keys: new Set() };
    if (picked.current?.index !== q.index) {
      const members = cardsByGroup.get(q.group) ?? [];
      const byKey = new Map(members.map((c) => [c.key, c] as const));
      const key = members.length < 2 ? members[0]?.key : pickVariant(members.map((c) => c.key), (k) => ownLast(learner.marks(k, byKey.get(k)?.fingerprint)), () => Math.random(), shown.current.keys) ?? members[0]?.key;
      if (key !== undefined) shown.current.keys.add(key);
      picked.current = { index: q.index, card: key === undefined ? null : byKey.get(key) ?? null };
    }
    const card = picked.current.card;
    const answered = pending !== null;
    /* 2026-12-19 (owner: "skip a question without any bad consequences") — „Pomiń”: the next question; nothing recorded, no shield damage (`skipQuestion`). */
    const skipNow = () => {
      if (pending !== null) return;
      const next = skipQuestion(run);
      setRun(next);
      if (nextQuestion(next) === null) setPhase('result');
    };
    const advance = () => {
      if (pending === null) return;
      const next = pending.next;
      setPending(null);
      setRun(next);
      if (nextQuestion(next) === null) setPhase('result');
    };
    return (
      <div className="cg-play-ask" data-play-run="ask" data-play-q={q.index} data-play-tower={q.tower} data-play-phase={q.phase}>
        <AbortButton onClick={() => onClose(null)} />
        <p className="cg-play-progress" data-play-count="">
          {t('cogitaPlay.run.of', { n: Math.min(run.budget, run.log.length + 1), all: run.budget })}{' · '}<span className="cg-play-where">{nameOf(q.tower)}</span>
        </p>
        <QuestionClock key={q.index} seconds={q.seconds} stopped={answered} />
        {card === null ? (
          <div className="wk-note"><p>{t('cogitaPlay.run.noCard')}</p>
            <button type="button" className="wk-btn wk-btn-line" data-play="skip" onClick={skipNow}>{t('cogitaPlay.run.skip')}</button></div>
        ) : (
          <CardFace key={`${id}:${q.index}:${card.key}`} card={card} {...(lib === undefined ? {} : { lib })} {...(lang === undefined ? {} : { lang })}
            stats={{ marks: () => learner.marks(card.key, card.fingerprint), spacing: learner.spacing }}
            onAnswered={(o, given, ms) => {
              if (pending !== null) return;
              const late = ms > q.seconds * 1000;
              const correctness = late ? 0 : o.correctness;
              learner.record(card, correctness, { via: q.via, ms, given: storedGiven(card, given), ...(o.hints === undefined ? {} : { hints: o.hints }) });
              answersGiven.current = [...answersGiven.current, { key: card.key, at: Date.now(), correctness, ...(o.hints === undefined ? {} : { hints: o.hints }) }];
              onAnswer?.(q.tower, correctness >= 0.5, (o.hints ?? 0) > 0);
              const next = answer(run, { correct: correctness, ms });
              const rec = next.log[next.log.length - 1];
              setPending({ next, late, speed: rec?.speed ?? 0 });
            }}
            onNext={advance} nextLabel={t('cogitaPlay.run.next')} onSkip={skipNow} />
        )}
        {pending !== null && pending.late && <p className="cg-play-note" data-play-late="">{t('cogitaPlay.run.late')}</p>}
        {pending !== null && !pending.late && pending.speed > 0 && <p className="cg-play-note" data-play-speed={Math.round(100 * pending.speed)}>{t('cogitaPlay.run.speed', { pct: Math.round(100 * pending.speed) })}</p>}
      </div>
    );
  }

  /* The honest result. */
  const res = final ?? result(run);
  const verdictWord: Record<Verdict, string> = { held: t('cogitaPlay.verdict.held'), unsure: t('cogitaPlay.verdict.unsure'), notYet: t('cogitaPlay.verdict.notYet') };
  const toLearn = [...res.unsure, ...res.notYet];
  const nextTower = res.kind === 'attack' ? attackableIn(world, run.model, run.region)[0] : undefined;
  return (
    <section className="cg-play-panel cg-play-result" data-play-run="result" aria-label={t('cogitaPlay.result.title')}>
      <h3 className="cg-play-name">{res.kind === 'battle' ? (res.won ? t('cogitaPlay.result.won', { name: nameOf(res.target ?? res.region) }) : t('cogitaPlay.result.notWon', { name: nameOf(res.target ?? res.region) })) : t('cogitaPlay.result.title')}</h3>
      <p className="cg-play-summary" data-play-summary={`${res.summary.held}/${res.summary.of}`}>{t('cogitaPlay.result.summary', { held: res.summary.held, of: res.summary.of })}</p>
      {res.tooEarly && <p className="cg-play-note" data-play-too-early="">{t('cogitaPlay.result.tooEarly')}</p>}
      <ul className="cg-play-towers">
        {res.towers.map((x) => (
          <li key={x.tower} data-play-verdict={x.verdict} data-play-tower={x.tower}><span className={`cg-play-mark cg-play-mark-${x.verdict}`} aria-hidden="true" />{nameOf(x.tower)}<b>{verdictWord[x.verdict]}</b></li>
        ))}
      </ul>
      {res.below.length > 0 && <p className="cg-play-note" data-play-below="">{t('cogitaPlay.result.below', { count: res.below.length })}</p>}
      {res.prediction !== null && res.predictionOff !== null && (
        <p className="cg-play-note" data-play-prediction={`${res.prediction}/${res.summary.held}`}>
          {t('cogitaPlay.result.prediction', { guess: res.prediction, held: res.summary.held })}{' '}
          {res.predictionOff === 0 ? t('cogitaPlay.result.predictionSame') : res.predictionOff > 0 ? t('cogitaPlay.result.predictionMore') : t('cogitaPlay.result.predictionLess')}
        </p>
      )}
      {res.fast > 0 && <p className="cg-play-note" data-play-fast={res.fast}>{t('cogitaPlay.result.fast', { count: res.fast })}</p>}
      {res.late > 0 && <p className="cg-play-note">{t('cogitaPlay.result.late', { count: res.late })}</p>}
      {(run.skipped?.length ?? 0) > 0 && <p className="cg-play-note" data-play-skipped={run.skipped!.length}>{t('cogitaLearnRun.run.skipped', { count: run.skipped!.length })}</p>}
      {lib !== undefined && <ReadingList lib={lib} cards={allCards} answers={answersGiven.current} learner={learner} />}
      <div className="cg-play-buttons">
        {toLearn.length > 0 && <button type="button" className={res.tooEarly ? 'wk-btn' : 'wk-btn wk-btn-line'} data-play="train-result" onClick={() => onTrain(toLearn)}>{t('cogitaPlay.result.train')}</button>}
        {nextTower !== undefined && !res.tooEarly && <button type="button" className="wk-btn" data-play="battle-next" onClick={() => onBattle(nextTower)}>{t('cogitaPlay.result.battle', { name: nameOf(nextTower) })}</button>}
        <button type="button" className="wk-btn wk-btn-line" data-play="done" onClick={() => onClose(res)}>{t('cogitaPlay.result.close')}</button>
      </div>
    </section>
  );
}
