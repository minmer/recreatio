/**
 * 2026-12-02 — Teile, die Leinwand, Pult und Gerät der Zawody teilen: die Frage, die Antwortfelder, die richtige Antwort.
 * 2026-12-03 — die Antwortfelder mit Form (▲ ◆ ● ■) und in DERSELBEN Folge auf Leinwand und jedem Gerät (`contestOrder`, aus
 * dem Schlüssel der Karte) — wer auf der Leinwand ▲ sieht, tippt auf dem Gerät ▲. Rangliste und Spiel: `ContestBoard.tsx`.
 */

import { useState, type ReactNode } from 'react';

import { useT } from '../../core/i18n';
import { TexText } from '../../ui/tex/Tex';
import { answerText } from '../CardFace';
import type { Card } from '../cardBasics';
import { Shape } from './ContestBoard';
import { contestOrder, type AnswerIn } from './contestModel';


/** Sekunden bis `at` (Dienstzeit), aufgerundet, nie unter 0. */
export const secondsLeft = (at: number | null, now: number): number | null => (at === null ? null : Math.max(0, Math.ceil((at - now) / 1000)));

export function PromptText({ card }: { card: Card }) {
  return <TexText text={card.prompt.map((p) => p.text).join(' ')} lines />;
}

/** Felder zum Antippen: eine Wahl, mehrere, wahr/falsch. Andere Formen: das gewöhnliche Eingabefeld. */
export const isChoice = (card: Card): boolean => card.answer.form === 'one' || card.answer.form === 'many' || card.answer.form === 'truefalse';

function OptionText({ card, i }: { card: Card; i: number }) {
  const t = useT();
  const a = card.answer;
  if (a.form === 'truefalse') return <>{i === 0 ? t('contest.true') : t('contest.false')}</>;
  return <TexText text={a.form === 'one' || a.form === 'many' ? a.options[i] ?? '' : ''} lines />;
}

const isRight = (card: Card, i: number): boolean => {
  const r = card.answer;
  return r.form === 'one' ? r.correct === i : r.form === 'many' ? r.correct.includes(i) : r.form === 'truefalse' ? r.value === (i === 0) : false;
};

const picked = (card: Card, given: unknown, i: number): boolean => {
  const a = card.answer;
  return a.form === 'truefalse' ? given === (i === 0) : a.form === 'one' ? given === i : Array.isArray(given) && given.includes(i);
};

/** Die Antwortfelder der Leinwand — nach dem Aufdecken: die richtigen hervorgehoben, wie viele welches wählten. */
export function ChoiceBars({ card, answers, reveal }: { card: Card; answers: readonly AnswerIn[]; reveal: Card | null }) {
  if (!isChoice(card)) return null;
  const options = contestOrder(card);
  const count = (i: number) => answers.filter((x) => picked(card, x.given, i)).length;
  const most = Math.max(1, ...options.map(count));
  return (
    <div className={`ct-choices${options.length > 4 ? ' is-many' : ''}`} data-contest-choices={options.length}>
      {options.map((i, at) => (
        <div key={i} className={`ct-choice is-c${at % 4}${reveal === null ? '' : isRight(reveal, i) ? ' is-right' : ' is-dim'}`}>
          <Shape at={at} />
          <span className="ct-choice-text"><OptionText card={card} i={i} /></span>
          {reveal !== null && (
            <span className="ct-choice-count">
              <span className="ct-choice-bar" data-share={Math.round((count(i) / most) * 10)} />
              <strong>{count(i)}</strong>
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * DIE FELDER AUF DEM GERÄT: groß, mit Form und Text, in der Folge der Leinwand. Eine Wahl und wahr/falsch gehen beim Antippen ab;
 * mehrere Wahl: antippen, dann „Senden".
 */
export function ChoiceButtons({ card, onSubmit }: { card: Card; onSubmit: (given: unknown) => void }) {
  const t = useT();
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const a = card.answer;
  const options = contestOrder(card);
  const many = a.form === 'many';
  const tap = (i: number) => {
    if (a.form === 'truefalse') onSubmit(i === 0);
    else if (a.form === 'one') onSubmit(i);
    else setChosen((was) => { const next = new Set(was); if (next.has(i)) next.delete(i); else next.add(i); return next; });
  };
  return (
    <div className="ct-answer" data-contest-buttons={options.length}>
      <div className={`ct-choices is-device${options.length > 4 ? ' is-many' : ''}`}>
        {options.map((i, at) => (
          <button key={i} type="button" className={`ct-choice is-c${at % 4}${chosen.has(i) ? ' is-on' : ''}`} aria-pressed={many ? chosen.has(i) : undefined} onClick={() => tap(i)} data-contest-option={i}>
            <Shape at={at} />
            <span className="ct-choice-text"><OptionText card={card} i={i} /></span>
          </button>
        ))}
      </div>
      {many && <button type="button" className="ct-send" disabled={chosen.size === 0} onClick={() => onSubmit([...chosen].sort((x, y) => x - y))} data-contest-send="">{t('contest.play.send')}</button>}
    </div>
  );
}

/** Die richtige Antwort als Zeile. */
export function RightAnswer({ card }: { card: Card }): ReactNode {
  return <TexText text={answerText(card)} />;
}
