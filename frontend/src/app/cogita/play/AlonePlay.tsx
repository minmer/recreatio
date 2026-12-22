/**
 * 2026-12-21 — ALLEIN SPIELEN (Baustein `cogita-play`): Frage für Frage mit den Regeln des Besitzers, alles in diesem Browser — nichts
 * wird gespeichert, ausser als Weg im „Wybór nauki": dort zählt jede Antwort wie jede andere (`learner`). Jede Runde stellt ihre Fragen neu zusammen (neuer Same: Aufgaben mit Zufall rechnen sich neu).
 */

import { useEffect, useRef, useState } from 'react';

import { useT } from '../../core/i18n';
import { newId } from '../../core/ids';
import { Loading } from '../../ui/Loading';
import type { PlayConfig } from '../../pages/parts/play';
import type { Card } from '../cardBasics';
import { AnswerInput, storedGiven, Verdict } from '../CardFace';
import { checkCard } from '../cards';
import { PromptText } from '../contest/ContestBits';
import { PointsParts } from '../contest/ContestBoard';
import { WorthTag } from '../DifficultyTag';
import type { Learner } from '../learn';
import { creditOf, scoreRound, type LiveRules, type Points } from '../rules';
import type { CogitaLibrary } from '../store';
import { useAsync } from '../ui';
import { aloneRules, deckOf, poolOf, rulesForPick, type PlayPick } from './playModel';

interface Done { readonly card: Card; readonly given: unknown; readonly points: Points }

export function AlonePlay({ lib, config, pick, learner = null, via = 'play', onExit }: { lib: CogitaLibrary; config: PlayConfig; pick: PlayPick; learner?: Learner | null; via?: string; onExit: () => void }) {
  const [round, setRound] = useState(0);
  const cards = useAsync(async () => deckOf(await poolOf(lib, config, newId()), pick), [lib, round]);
  if (cards == null) return <Loading />;
  return <Round key={round} cards={cards} rules={rulesForPick(config, pick)} raceSeconds={pick.mode === 'race' ? config.minutes * 60 : null} onAgain={() => setRound((n) => n + 1)} onExit={onExit}
    {...(learner === null ? {} : { onAnswer: (card, given, correctness, ms) => {
      learner.record(card, correctness, { via, given: storedGiven(card, given), ms, ...(card.params === undefined ? {} : { params: card.params }), ...(card.seed === undefined ? {} : { seed: card.seed }) });
    } })} />;
}

const clock = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function Round({ cards, rules, raceSeconds, onAgain, onExit, onAnswer }: {
  cards: readonly Card[]; rules: LiveRules; raceSeconds: number | null; onAgain: () => void; onExit: () => void;
  /** Jede gegebene Antwort (nicht: die Zeit war um). */
  onAnswer?: (card: Card, given: unknown, correctness: number, ms: number) => void;
}) {
  const t = useT();
  const V = 'pagePlay.view';
  const [at, setAt] = useState(0);
  const [done, setDone] = useState<readonly Done[]>([]);
  const [shown, setShown] = useState<Done | null>(null);
  const [begun] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const started = useRef(Date.now());
  const next = useRef<HTMLButtonElement | null>(null);

  const raceLeft = raceSeconds === null ? null : Math.max(0, raceSeconds - Math.floor((now - begun) / 1000));
  const card = raceLeft === 0 && shown === null ? undefined : cards[at];
  const mine = aloneRules(rules, card);
  /* Im Rennen läuft nur die gemeinsame Uhr. */
  const limit = raceSeconds === null && mine.roundTimer.enabled ? Math.round(mine.roundTimer.seconds) : 0;
  const left = limit === 0 ? null : Math.max(0, limit - Math.floor((now - started.current) / 1000));

  const answer = (given: unknown) => {
    if (card === undefined || shown !== null) return;
    const correctness = creditOf(card, given, checkCard(card, given).correctness);
    const history = done.map((d) => d.points.correct).reverse();
    /* Keine Antwort (die Zeit war um): nichts gewonnen, nichts verloren — wie in der Gruppe. */
    const points = scoreRound(mine, [{ participant: 'me', at: Date.now(), correctness }], started.current, () => history).get('me');
    if (given !== null) onAnswer?.(card, given, correctness, Date.now() - started.current);
    if (points !== undefined) setShown({ card, given, points: given === null ? { ...points, total: 0 } : points });
  };
  const forward = () => {
    if (shown !== null) setDone((d) => [...d, shown]);
    setShown(null);
    setAt((n) => n + 1);
  };

  useEffect(() => { started.current = Date.now(); setNow(Date.now()); }, [at]);
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 250); return () => window.clearInterval(id); }, []);
  useEffect(() => { if (left === 0 && shown === null) answer(null); }, [left]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (shown !== null) next.current?.focus({ preventScroll: true }); }, [shown !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  const all = shown === null ? done : [...done, shown];
  const total = all.reduce((s, d) => s + d.points.total, 0);

  if (card === undefined) {
    const right = done.filter((d) => d.points.correct).length;
    return (
      <div className="cg cg-quiz cg-quiz-end" data-play-result={total}>
        <p className="cg-quiz-total">{t(`${V}.total`, { points: total })}</p>
        <p>{t(`${V}.rightOf`, { right, all: cards.length })}</p>
        <ol className="cg-quiz-dots" aria-hidden="true">{cards.map((c, i) => <li key={c.key} className={done[i] === undefined ? '' : done[i]!.points.correct ? 'is-right' : (done[i]!.points.share ?? 0) > 0 ? 'is-partly' : 'is-wrong'} />)}</ol>
        <div className="wk-actions">
          <button type="button" className="wk-btn" onClick={onAgain} data-play-again="">{t(`${V}.again`)}</button>
          <button type="button" className="wk-btn wk-btn-line" onClick={onExit}>{t(`${V}.back`)}</button>
        </div>
      </div>
    );
  }
  return (
    <div className="cg cg-quiz" data-play-at={at}>
      <div className="cg-quiz-bar">
        <span>{t(`${V}.of`, { n: at + 1, all: cards.length })}</span>
        <WorthTag card={card} rules={mine} usual={rules} />
        {raceLeft !== null && <span className={`cg-quiz-clock${raceLeft <= 10 ? ' is-low' : ''}`} data-play-clock="">{clock(raceLeft)}</span>}
        {left !== null && shown === null && <span className={`cg-quiz-clock${left <= 5 ? ' is-low' : ''}`} data-play-clock="">{t(`${V}.seconds`, { count: left })}</span>}
        <span data-play-points={total}>{t(`${V}.points`, { points: total })}</span>
      </div>
      <div className="cg-prompt"><PromptText card={card} /></div>
      {shown === null ? (
        <AnswerInput key={card.key} card={card} onSubmit={answer} />
      ) : (
        <>
          <AnswerInput key={`${card.key}:r`} card={card} reveal={{ outcome: checkCard(card, shown.given), given: shown.given }} onSubmit={() => undefined} autoFocus={false} />
          {shown.given === null ? <p className="wk-note">{t(`${V}.timeUp`)}</p> : <Verdict card={card} outcome={checkCard(card, shown.given)} given={shown.given} />}
          <p className="cg-quiz-gain" data-play-gain={shown.points.total}>{t(`${V}.gain`, { points: `${shown.points.total > 0 ? '+' : ''}${shown.points.total}` })}</p>
          {shown.given !== null && <div className="ct-theme ct-panel cg-quiz-parts" data-ct-theme="studio"><PointsParts points={shown.points} rules={mine} /></div>}
          <div className="wk-actions">
            <button ref={next} type="button" className="wk-btn" onClick={forward} data-play-next="">{at + 1 < cards.length ? t(`${V}.next`) : t(`${V}.finish`)}</button>
          </div>
        </>
      )}
    </div>
  );
}
