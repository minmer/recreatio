/**
 * 2026-12-02 — Teile, die Leinwand, Pult und Gerät der Zawody teilen: die Rangliste, das Podest, der Countdown, die Frage.
 */

import type { ReactNode } from 'react';

import { useT } from '../../core/i18n';
import { TexText } from '../../ui/tex/Tex';
import { answerText } from '../CardFace';
import { screenOrder, type Card } from '../cardBasics';
import type { AnswerIn, Score } from './contestModel';

/** Sekunden bis `at` (Dienstzeit), aufgerundet, nie unter 0. */
export const secondsLeft = (at: number | null, now: number): number | null => (at === null ? null : Math.max(0, Math.ceil((at - now) / 1000)));

export function PromptText({ card }: { card: Card }) {
  return <TexText text={card.prompt.map((p) => p.text).join(' ')} />;
}

/** Die Rangliste: Platz, Name (Team), Punkte, dazu was die letzte Runde brachte. */
export function Leaderboard({ scores, limit, me = null, showLast = true }: { scores: readonly Score[]; limit?: number; me?: string | null; showLast?: boolean }) {
  const t = useT();
  const shown = limit === undefined ? scores : scores.slice(0, limit);
  if (shown.length === 0) return <p className="cg-muted">{t('contest.board.empty')}</p>;
  return (
    <ol className="cg-ct-board" data-contest-board={scores.length}>
      {shown.map((s, i) => (
        <li key={s.participant} className={s.participant === me ? 'is-me' : undefined}>
          <span className="cg-ct-place">{i + 1}</span>
          <span className="cg-ct-who">{s.name || t('contest.someone')}{s.team !== null && <span className="cg-muted"> · {s.team}</span>}</span>
          {showLast && s.last !== null && s.last.total !== 0 && <span className={`cg-ct-delta${s.last.total > 0 ? ' is-up' : ' is-down'}`}>{s.last.total > 0 ? `+${s.last.total}` : s.last.total}</span>}
          <strong className="cg-ct-points">{s.total}</strong>
        </li>
      ))}
    </ol>
  );
}

/** Das Podest: die ersten drei, dann die anderen. */
export function Podium({ scores, me = null }: { scores: readonly Score[]; me?: string | null }) {
  const t = useT();
  const top = scores.slice(0, 3);
  return (
    <div className="cg-ct-podium-wrap" data-contest-podium="">
      <div className="cg-ct-podium">
        {[1, 0, 2].map((i) => top[i] === undefined ? null : (
          <div key={top[i]!.participant} className={`cg-ct-step is-${i + 1}${top[i]!.participant === me ? ' is-me' : ''}`}>
            <span className="cg-ct-step-name">{top[i]!.name || t('contest.someone')}</span>
            <span className="cg-ct-step-points">{top[i]!.total}</span>
            <span className="cg-ct-step-block">{i + 1}</span>
          </div>
        ))}
      </div>
      {scores.length > 3 && <Leaderboard scores={scores.slice(3)} me={me} showLast={false} />}
    </div>
  );
}

/** Wie viele wählten welche Möglichkeit (eine/mehrere Wahl) — für das Aufdecken auf der Leinwand. */
export function ChoiceBars({ card, answers, reveal }: { card: Card; answers: readonly AnswerIn[]; reveal: Card | null }) {
  const a = card.answer;
  if (a.form !== 'one' && a.form !== 'many' && a.form !== 'truefalse') return null;
  const options = a.form === 'truefalse' ? [0, 1] : screenOrder(card);
  const count = (i: number) => answers.filter((x) => (a.form === 'truefalse' ? x.given === (i === 0) : a.form === 'one' ? x.given === i : Array.isArray(x.given) && x.given.includes(i))).length;
  const right = (i: number): boolean => {
    if (reveal === null) return false;
    const r = reveal.answer;
    return r.form === 'one' ? r.correct === i : r.form === 'many' ? r.correct.includes(i) : r.form === 'truefalse' ? r.value === (i === 0) : false;
  };
  const most = Math.max(1, ...options.map(count));
  return (
    <div className="cg-live-buttons cg-ct-choices">
      {options.map((i, at) => (
        <div key={i} className={`cg-ct-choice is-c${at % 4}${right(i) ? ' is-right' : reveal !== null ? ' is-dim' : ''}`}>
          <span className="cg-ct-choice-text">{a.form === 'truefalse' ? <TrueFalse value={i === 0} /> : <TexText text={a.options[i] ?? ''} />}</span>
          {reveal !== null && <span className="cg-ct-choice-count"><span className="cg-ct-choice-bar" data-share={Math.round((count(i) / most) * 10)} />{count(i)}</span>}
        </div>
      ))}
    </div>
  );
}

function TrueFalse({ value }: { value: boolean }) {
  const t = useT();
  return <>{value ? t('contest.true') : t('contest.false')}</>;
}

/** Die richtige Antwort als Zeile. */
export function RightAnswer({ card }: { card: Card }): ReactNode {
  return <TexText text={answerText(card)} />;
}
