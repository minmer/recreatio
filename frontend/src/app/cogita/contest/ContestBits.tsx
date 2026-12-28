/**
 * 2026-12-02 — Teile, die Leinwand, Pult und Gerät der Zawody teilen: die Frage, die Antwortfelder, die richtige Antwort.
 * 2026-12-03 — die Antwortfelder mit Form (▲ ◆ ● ■) und in DERSELBEN Folge auf Leinwand und jedem Gerät (`contestOrder`, aus
 * dem Schlüssel der Karte) — wer auf der Leinwand ▲ sieht, tippt auf dem Gerät ▲. Rangliste und Spiel: `ContestBoard.tsx`.
 * 2026-12-04 (Eigentümer: „die Paare fehlen, die Lücke ist leer, die Folge zeigt nichts, lange Texte zerfallen in Buchstaben; wie
 * viele was wählten, zeigt der Hintergrund, wie voll er ist") — DIE FRAGE IN JEDER FORM (`QuestionView`): Wahl, Paare, Folge,
 * Lücken, Bauen, Text/Zahl/Datum — beim Fragen, live fürs Pult, nach dem Aufdecken; dieselbe Ansicht zeigt dem Gerät, was richtig
 * war und was es selbst wählte.
 */

import { useState, type ReactNode } from 'react';

import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import { TexText } from '../../ui/tex/Tex';
import { VisualInQuestion } from '../../library/visualPlace';
import { answerText, givenText, RichText } from '../CardFace';
import { CardDrawing, OptionDrawing } from '../CardDrawing';
import { Markup } from '../ui';
import type { Card } from '../cardBasics';
import { checkCard } from '../cards';
import { choseNone, NONE_OF_THESE } from '../check';
import { useCrossOut } from '../crossOut';
import { Shape } from './ContestBoard';
import { contestOrder, type Tally } from './contestModel';
import { answeredIn, gapCounts, noneShare, optionCounts, orderCounts, pairCounts, picks, rightOption, shareOf, stableMix } from './contestShares';

/** Sekunden bis `at` (Dienstzeit), aufgerundet, nie unter 0. */
export const secondsLeft = (at: number | null, now: number): number | null => (at === null ? null : Math.max(0, Math.ceil((at - now) / 1000)));

/** 2026-12-10 — the question with its picture (`questionDrawing.ts`) above it, as on every card. */
export function PromptText({ card }: { card: Card }) {
  if (card.drawing === undefined) return <PromptWords card={card} />;
  return <><CardDrawing text={card.drawing} identity={card.key} /><PromptWords card={card} /></>;
}

function PromptWords({ card }: { card: Card }) {
  /* 2026-12-10 — eine Frage mit Grafik oder Tabelle wird gezeichnet (`markup`), nie als ihre Beschreibung. */
  if (card.prompt.some((p) => p.markup !== undefined)) return <VisualInQuestion.Provider value>{card.prompt.map((p, i) => <Markup key={i} text={p.markup ?? p.text} />)}</VisualInQuestion.Provider>;
  return <TexText text={card.prompt.map((p) => p.text).join(' ')} lines />;
}

/** Felder zum Antippen: eine Wahl, mehrere, wahr/falsch. Andere Formen: das gewöhnliche Eingabefeld. */
export const isChoice = (card: Card): boolean => card.answer.form === 'one' || card.answer.form === 'many' || card.answer.form === 'truefalse';

function OptionText({ card, i }: { card: Card; i: number }) {
  const t = useT();
  const a = card.answer;
  if (a.form === 'truefalse') return <>{i === 0 ? t('contest.true') : t('contest.false')}</>;
  const picture = card.optionDrawings?.[i] ?? '';
  const words = <RichText text={a.form === 'one' || a.form === 'many' ? a.options[i] ?? '' : ''} />;
  return picture === '' ? words : <><OptionDrawing text={picture} identity={`${card.key}:o${i}`} />{words}</>;
}

/** Lange Möglichkeiten stehen untereinander (eine Spalte) — nie in schmalen Spalten Buchstabe für Buchstabe. */
const LONG_OPTION = 48;
const longOptions = (card: Card): boolean => {
  const a = card.answer;
  return (a.form === 'one' || a.form === 'many') && a.options.some((o) => o.length > LONG_OPTION);
};

/** Die Füllung eines Felds (0…1): eine Variable am Element, gesetzt beim Zeichnen (kein Stil im Code). */
const fill = (share: number) => (el: HTMLElement | null) => { el?.style.setProperty('--ct-fill', `${Math.round(share * 1000) / 10}%`); };

/** Wie viele und wie viel Prozent — rechts im Feld. */
function Count({ count, of }: { count: number; of: number }) {
  return <span className="ct-count-tag"><strong>{count}</strong><span>{Math.round(shareOf(count, of) * 100)}%</span></span>;
}

/**
 * Was die Ansicht zeigt: `ask` — die Frage, wie sie gestellt ist (nichts verraten); `live` — fürs Pult: die richtige Antwort und
 * wie viele was wählten, während die Runde läuft; `reveal` — nach dem Aufdecken, für alle.
 */
export type ViewShow = 'ask' | 'live' | 'reveal';

/**
 * DIE FRAGE IN IHRER FORM. `tally`: die gezählten Antworten (Leinwand und Pult aus den Antworten, das Gerät aus dem Aufdecken);
 * `mine`: was dieses Gerät selbst gab (es wird markiert); `size`: `screen` (gross), `panel`, `device`.
 */
export function QuestionView({ card, tally, show, mine, size }: { card: Card; tally: Tally; show: ViewShow; mine?: unknown; size: 'screen' | 'panel' | 'device' }) {
  const a = card.answer;
  const shown = show !== 'ask';
  const of = answeredIn(tally);
  const t = useT();
  const body = (() => {
    if (isChoice(card)) {
      const options = contestOrder(card);
      const counts = optionCounts(card, tally);
      const long = longOptions(card);
      /* 2026-12-26 — „nichts davon" steht unter jeder Frage „kilka z kilku", über alle Spalten, ohne Form. */
      const none = noneShare(card, tally);
      const noneMine = none !== null && mine !== undefined && choseNone(mine);
      return (
        <div className={`ct-choices is-${size}${options.length > 4 ? ' is-many' : ''}${long ? ' is-long' : ''}`} data-contest-choices={options.length}>
          {options.map((i, at) => {
            const right = rightOption(card, i);
            const own = mine !== undefined && picks(card, mine, i);
            const state = !shown ? '' : right ? ' is-right' : show === 'reveal' ? ' is-dim' : '';
            return (
              <div key={i} className={`ct-choice is-c${at % 4}${state}${own ? ' is-mine' : ''}${shown ? ' has-fill' : ''}`} ref={shown ? fill(shareOf(counts[i] ?? 0, of)) : undefined} data-contest-option={i}>
                <Shape at={at} />
                <span className="ct-choice-text"><OptionText card={card} i={i} /></span>
                {shown && right && <span className="ct-choice-mark is-right" role="img" aria-label={t('contest.view.right')}><Icon name="check" /></span>}
                {own && !right && shown && <span className="ct-choice-mark is-wrong" role="img" aria-label={t('contest.view.yourWrong')}><Icon name="x" /></span>}
                {own && <span className="ct-choice-mine">{t('contest.view.yours')}</span>}
                {shown && <Count count={counts[i] ?? 0} of={of} />}
              </div>
            );
          })}
          {none !== null && (
            <div className={`ct-choice is-none${!shown ? '' : none.right ? ' is-right' : show === 'reveal' ? ' is-dim' : ''}${noneMine ? ' is-mine' : ''}${shown ? ' has-fill' : ''}`} ref={shown ? fill(shareOf(none.count, of)) : undefined} data-contest-none={shown && none.right ? 'right' : ''}>
              <span className="ct-choice-text">{t('cogitaLearn.choice.none')}</span>
              {shown && none.right && <span className="ct-choice-mark is-right" role="img" aria-label={t('contest.view.right')}><Icon name="check" /></span>}
              {noneMine && !none.right && shown && <span className="ct-choice-mark is-wrong" role="img" aria-label={t('contest.view.yourWrong')}><Icon name="x" /></span>}
              {noneMine && <span className="ct-choice-mine">{t('contest.view.yours')}</span>}
              {shown && <Count count={none.count} of={of} />}
            </div>
          )}
        </div>
      );
    }
    if (a.form === 'match') {
      if (!shown) {
        const right = stableMix(card, a.right.map((_, j) => j), 'r');
        return (
          <div className={`ct-match is-${size}`} data-contest-match={a.left.length}>
            <ul className="ct-match-col">{a.heads?.[0] && <li className="ct-match-head">{a.heads[0]}</li>}{a.left.map((l, i) => <li key={i} className="ct-piece"><TexText text={l} lines /></li>)}</ul>
            <ul className="ct-match-col">{a.heads?.[1] && <li className="ct-match-head">{a.heads[1]}</li>}{right.map((j) => <li key={j} className="ct-piece"><TexText text={a.right[j] ?? ''} lines /></li>)}</ul>
          </div>
        );
      }
      const counts = pairCounts(card, tally);
      return (
        <ul className={`ct-pairs is-${size}`} data-contest-pairs={a.pairs.length}>
          {a.pairs.map(([l, r], k) => (
            <li key={k} className="ct-pair has-fill" ref={fill(shareOf(counts[k] ?? 0, of))}>
              <span className="ct-pair-side"><TexText text={a.left[l] ?? ''} lines /></span>
              <span className="ct-pair-link" aria-hidden="true">—</span>
              <span className="ct-pair-side"><TexText text={a.right[r] ?? ''} lines /></span>
              <Count count={counts[k] ?? 0} of={of} />
            </li>
          ))}
        </ul>
      );
    }
    if (a.form === 'order') {
      /* 2026-12-04 — die Stücke als Liste untereinander, mit Buchstaben (die Folge, in der sie auf den Geräten beginnen), nicht als lose Kacheln. */
      if (!shown) {
        return (
          <>
            <ol className={`ct-pieces is-list is-${size}`} data-contest-order={a.shown.length}>
              {a.shown.map((x, i) => <li key={i} className="ct-piece"><span className="ct-piece-no" aria-hidden="true">{i < 26 ? String.fromCharCode(65 + i) : i + 1}</span><span className="ct-piece-text"><TexText text={x} lines /></span></li>)}
            </ol>
            <p className="ct-typehint">{t('contest.view.orderOnDevice')}</p>
          </>
        );
      }
      const counts = orderCounts(card, tally);
      return (
        <ol className={`ct-seqlist is-${size}`} data-contest-order={a.items.length}>
          {a.items.map((x, i) => (
            <li key={i} className="ct-seq-row has-fill" ref={fill(shareOf(counts[i] ?? 0, of))}>
              <span className="ct-seq-no">{i + 1}</span>
              <span className="ct-seq-text"><TexText text={x} lines /></span>
              <Count count={counts[i] ?? 0} of={of} />
            </li>
          ))}
        </ol>
      );
    }
    if (a.form === 'gap') {
      if (a.gaps !== undefined && a.pieces !== undefined) {
        const gaps = a.gaps;
        const counts = shown ? gapCounts(gaps.length, tally, (given) => checkCard(card, given).marks ?? []) : [];
        return (
          <div className={`ct-gaptext is-${size}`} data-contest-gaps={gaps.length}>
            {a.pieces.map((piece, i) => (
              <span key={i}>
                {piece !== '' && <TexText text={piece} lines />}
                {gaps[i] !== undefined && (shown
                  ? <span className="ct-gap is-filled has-fill" ref={fill(shareOf(counts[i] ?? 0, of))}><TexText text={gaps[i]!.accepted[0] ?? ''} /><span className="ct-gap-share">{Math.round(shareOf(counts[i] ?? 0, of) * 100)}%</span></span>
                  : <span className="ct-gap" aria-label={t('contest.view.gap', { n: i + 1 })}>{gaps.length > 1 ? i + 1 : ''}</span>)}
              </span>
            ))}
          </div>
        );
      }
      return (
        <>
          <div className={`ct-gaptext is-${size}`} data-contest-gaps="1"><TexText text={a.shown} lines /></div>
          {shown && <TopAnswers card={card} tally={tally} of={of} />}
        </>
      );
    }
    if (a.form === 'build') {
      if (!shown) return <ul className={`ct-pieces is-tiles is-${size}`} data-contest-build={a.items.length + a.extra.length}>{stableMix(card, [...a.items, ...a.extra], 'b').map((x, i) => <li key={i} className="ct-piece"><TexText text={x} /></li>)}</ul>;
      return <TopAnswers card={card} tally={tally} of={of} />;
    }
    if (a.form === 'text' || a.form === 'number' || a.form === 'date') return shown ? <TopAnswers card={card} tally={tally} of={of} /> : <p className="ct-typehint" data-contest-typed="">{t('contest.view.typeOnDevice')}</p>;
    return shown ? <TopAnswers card={card} tally={tally} of={of} /> : <p className="ct-typehint">{t('contest.view.answerOnDevice')}</p>;
  })();
  const needsRight = shown && !isChoice(card) && a.form !== 'match' && a.form !== 'order' && !(a.form === 'gap' && a.gaps !== undefined);
  return (
    <div className={`ct-qview is-${size} is-${show}`} data-contest-view={a.form} data-contest-show={show}>
      {body}
      {needsRight && <p className="ct-right"><span className="ct-muted">{t('contest.screen.rightIs')}</span> <strong><RightAnswer card={card} /></strong></p>}
    </div>
  );
}

/** Die häufigsten Antworten (Text, Zahl, Datum, Bauen, eine Lücke) — richtig oder nicht, wie viele. */
function TopAnswers({ card, tally, of }: { card: Card; tally: Tally; of: number }) {
  const t = useT();
  const list = tally.slice(0, 5);
  if (list.length === 0) return <p className="ct-muted ct-none">{t('contest.view.noAnswers')}</p>;
  return (
    <ul className="ct-top" data-contest-top={list.length}>
      {list.map((x, k) => {
        const ok = checkCard(card, x.given).correct;
        return (
          <li key={k} className={`ct-top-row has-fill${ok ? ' is-right' : ' is-wrong'}`} ref={fill(shareOf(x.count, of))}>
            <span className="ct-top-mark" role="img" aria-label={ok ? t('contest.view.right') : t('contest.view.wrong')}><Icon name={ok ? 'check' : 'x'} /></span>
            <span className="ct-top-text">{shownGiven(card, x.given) || '—'}</span>
            <Count count={x.count} of={of} />
          </li>
        );
      })}
      {tally.length > 5 && <li className="ct-muted ct-top-more">{t('contest.view.others', { count: tally.slice(5).reduce((s, x) => s + x.count, 0) })}</li>}
    </ul>
  );
}

/** Eine gegebene Antwort als Text (Bauen und Folgen als ihre Stücke). */
export function shownGiven(card: Card, given: unknown): string {
  const a = card.answer;
  if (a.form === 'build' && Array.isArray(given)) return given.map(String).join(a.join);
  if (a.form === 'order' && Array.isArray(given)) return given.map(String).join(' → ');
  if (a.form === 'match' && Array.isArray(given)) return given.map((p) => (Array.isArray(p) ? `${a.left[p[0] as number] ?? '?'} — ${a.right[p[1] as number] ?? '?'}` : '')).join('; ');
  return givenText(card, given);
}

/**
 * DIE FELDER AUF DEM GERÄT: groß, mit Form und Text, in der Folge der Leinwand. Eine Wahl und wahr/falsch gehen beim Antippen ab;
 * mehrere Wahl: antippen, dann „Senden". 2026-12-26 — dort auch „nichts davon": nimmt die Haken weg, und ein Haken nimmt es weg.
 */
export function ChoiceButtons({ card, onSubmit }: { card: Card; onSubmit: (given: unknown) => void }) {
  const t = useT();
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const a = card.answer;
  const options = contestOrder(card);
  const many = a.form === 'many';
  /* 2026-12-28 — crossing out by holding, as on every „many" question (`crossOut.ts`): only a note, never sent. */
  const crossed = useCrossOut(`${card.key}:${card.fingerprint}`, (i) => setChosen((was) => (was.has(i) ? new Set([...was].filter((x) => x !== i)) : was)));
  const hold = (i: number) => (many ? { ...crossed.holdOf(i), title: t('cogitaLearn.choice.outHow'), 'data-choice-out': crossed.out.has(i) ? '1' : '0' } : {});
  const outClass = (i: number) => (many && crossed.out.has(i) ? ' is-out' : '');
  const outNote = (i: number) => (many && crossed.out.has(i) ? <span className="cg-sr"> — {t('cogitaLearn.choice.out')}</span> : null);
  const tap = (i: number) => {
    if (a.form === 'truefalse') onSubmit(i === 0);
    else if (a.form === 'one') onSubmit(i);
    else setChosen((was) => (was.has(i) ? new Set([...was].filter((x) => x !== i)) : i === NONE_OF_THESE ? new Set([i]) : new Set([...was, i].filter((x) => x !== NONE_OF_THESE))));
  };
  return (
    <div className="ct-answer" data-contest-buttons={options.length}>
      {many && <p className="ct-muted ct-many-hint">{t('contest.view.pickAll')}</p>}
      <div className={`ct-choices is-device is-tap${options.length > 4 ? ' is-many' : ''}${longOptions(card) ? ' is-long' : ''}`} role={many ? 'group' : undefined} aria-label={many ? t('cogitaLearn.choice.all') : undefined}>
        {options.map((i, at) => (
          <button key={i} type="button" className={`ct-choice is-c${at % 4}${chosen.has(i) ? ' is-on' : ''}${outClass(i)}`} aria-pressed={many ? chosen.has(i) : undefined} {...hold(i)} onClick={(e) => { if (!many || crossed.tapped(i, e)) tap(i); }} data-contest-option={i}>
            <Shape at={at} />
            <span className="ct-choice-text"><OptionText card={card} i={i} />{outNote(i)}</span>
            {many && chosen.has(i) && <span className="ct-choice-mark"><Icon name="check" /></span>}
          </button>
        ))}
        {many && (
          <button type="button" className={`ct-choice is-none${chosen.has(NONE_OF_THESE) ? ' is-on' : ''}${outClass(NONE_OF_THESE)}`} aria-pressed={chosen.has(NONE_OF_THESE)} {...hold(NONE_OF_THESE)} onClick={(e) => { if (crossed.tapped(NONE_OF_THESE, e)) tap(NONE_OF_THESE); }} data-contest-none="">
            <span className="ct-choice-text">{t('cogitaLearn.choice.none')}{outNote(NONE_OF_THESE)}</span>
            {chosen.has(NONE_OF_THESE) && <span className="ct-choice-mark"><Icon name="check" /></span>}
          </button>
        )}
      </div>
      {many && <button type="button" className="ct-send" disabled={chosen.size === 0} onClick={() => onSubmit([...chosen].sort((x, y) => x - y))} data-contest-send="">{t('contest.play.send')}</button>}
    </div>
  );
}

/** Die richtige Antwort als Zeile. */
export function RightAnswer({ card }: { card: Card }): ReactNode {
  return <TexText text={answerText(card)} />;
}
