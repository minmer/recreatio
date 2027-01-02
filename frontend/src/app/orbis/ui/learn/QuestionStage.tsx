/**
 * ORBIS — ONE QUESTION (order 4.5), the same in the tower, the arena, a repetition and the tree. The app's own card asks and
 * checks; the answer is saved before the next question stands. Under the options: how it was, why, and then "Next" (our own, so
 * it stands below the explanation). Right: on by itself, after the time it takes to read what is said (`explainRight`: tower
 * and tree). Wrong or "I don't know": it stays until the learner goes on.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import '../../../cogita/cogita.css';
import { answerText, CardFace, CardPrompt } from '../../../cogita/CardFace';
import { Markup } from '../../../cogita/ui';
import type { Outcome as Checked } from '../../../cogita/check';
import { useT } from '../../../core/i18n';
import { TexText } from '../../../ui/tex/Tex';
import { cardOf } from '../../questions/card';
import { needsEar } from '../../content/content';
import { wordsOf } from '../wordsOf';
import { SoundBox } from '../SoundBox';
import { matchMistake } from '../../questions/answerKey';
import type { Card } from '../../../cogita/cardBasics';
import type { Given, Session, Turn } from '../../run/session';

/** How long a right answer is seen before the next question comes. */
export const STRAIGHT_MS = 1100;
/* A right answer with something to read: this long per character, at most so long. */
const PER_CHARACTER_MS = 60;
const READ_MOST_MS = 6000;

export interface StageProps {
  readonly session: Session;
  readonly turn: Turn;
  /** Changes with every question asked, so the same question twice is a new card. */
  readonly number: number;
  /** Saves the answer. */
  readonly onAnswer: (given: Given) => Promise<unknown>;
  readonly onNext: () => void;
  /** "Not now, ask me in three hours": no answer. `sound`: everything that needs hearing. Whoever gives it puts off and goes on. */
  readonly onSkip: (sound: boolean) => void;
  /** Its sound begins or stops. */
  readonly onSound?: (plays: boolean) => void;
  /** The tree: no answer is recorded, the explanation comes instead. */
  readonly onUnknown?: () => void;
  readonly unknownLabel?: string;
  readonly straightMs?: number;
  /** Show why, also after a right answer, and wait until it can be read. */
  readonly explainRight?: boolean;
}

export function QuestionStage({ session, turn, number, onAnswer, onNext, onSkip, onSound, onUnknown, unknownLabel, straightMs = STRAIGHT_MS, explainRight = false }: StageProps) {
  const t = useT();
  const card = useMemo(() => cardOf(turn.content, turn.seed, t.lang, session.world.language), [turn, t.lang, session]);
  const [state, setState] = useState<'open' | 'answered' | 'unknown'>('open');
  const [unsaved, setUnsaved] = useState<Given | null>(null);
  const [right, setRight] = useState(false);
  const saving = useRef<Promise<boolean>>(Promise.resolve(true));
  const timer = useRef<number | undefined>(undefined);
  const left = useRef(false);
  const alive = useRef(true);
  const root = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; window.clearTimeout(timer.current); };
  }, []);

  const save = useCallback((given: Given) => {
    setUnsaved(null);
    saving.current = onAnswer(given).then(() => true, () => { if (alive.current) setUnsaved(given); return false; });
  }, [onAnswer]);

  const advance = useCallback(() => {
    window.clearTimeout(timer.current);
    void saving.current.then((ok) => {
      if (!ok || left.current || !alive.current) return;
      left.current = true;
      onNext();
    });
  }, [onNext]);

  const answered = (outcome: Checked, given: unknown) => {
    const key = matchMistake(turn.content.ask, turn.content.mistakes, given, outcome, { card: card!, language: t.lang, world: session.world.language });
    setState('answered');
    setRight(outcome.correct);
    save({ right: outcome.correctness, ...(key === undefined ? {} : { key }) });
    if (!outcome.correct) return;
    const reading = explainRight ? (card!.explanation ?? '').trim().length + wordsOf(turn.content.audio?.words, t.lang, session.world.language).length : 0;
    timer.current = window.setTimeout(advance, Math.max(straightMs, Math.min(READ_MOST_MS, reading * PER_CHARACTER_MS)));
  };

  /* After the answer: the explanation first (a screen reader starts there), "Next" one step further. */
  useEffect(() => {
    const el = root.current;
    if (el === null || state === 'open') return;
    const next = el.querySelector<HTMLElement>('[data-card-next]');
    const why = el.querySelector<HTMLElement>('.cg-explanation') ?? (right ? null : el.querySelector<HTMLElement>('.cg-verdict, [data-orl-answer]'));
    next?.scrollIntoView?.({ block: 'nearest' });
    if (why === null || why.offsetParent === null) { next?.focus({ preventScroll: true }); return; }
    why.tabIndex = -1;
    why.focus({ preventScroll: true });
    why.scrollIntoView?.({ block: 'nearest' });
  }, [state, right]);

  /* Enter goes on from wherever it is read; a tap does while a right answer is only waiting. */
  const control = (at: EventTarget) => (at as Element).closest('button, a, input, textarea, select, summary, audio') !== null;

  /* The keyboard goes to the question: its field or first choice. */
  useEffect(() => {
    const el = root.current;
    if (el === null || el.contains(document.activeElement)) return;
    (el.querySelector<HTMLElement>('input:not([disabled]), textarea:not([disabled]), select:not([disabled])')
      ?? el.querySelector<HTMLElement>('.cg-option:not([disabled])') ?? el).focus({ preventScroll: true });
  }, []);

  const dunno = () => {
    if (onUnknown !== undefined) { onUnknown(); return; }
    setState('unknown');
    save({ right: 0 });
  };

  if (card === null) {
    return (
      <div ref={root} className="orl-q" tabIndex={-1} data-orl-question="">
        <p className="wk-note">{t('orbisLearn.question.cannot')}</p>
        <button type="button" className="wk-btn orl-main" onClick={onNext} data-orl-next="">{t('common.next')}</button>
      </div>
    );
  }
  const done = state !== 'open', ear = needsEar(turn.content);
  const skip = (sound: boolean) => { if (left.current) return; left.current = true; onSkip(sound); };
  return (
    <div ref={root} className={`orl-q${number > 0 ? ' mo-next' : ''}${done ? ' is-answered' : ''}${right ? ' is-right' : ''}${explainRight ? ' is-explaining' : ''}`} tabIndex={-1} data-orl-question={turn.question}
      onKeyDown={(e) => { if (done && e.key === 'Enter' && !e.repeat && !control(e.target)) { e.preventDefault(); advance(); } }}
      onClick={(e) => { if (done && right && !control(e.target) && (window.getSelection()?.isCollapsed ?? true)) advance(); }}>
      {turn.content.audio !== undefined && <SoundBox sound={turn.content.audio} url={(file, mime) => session.picture(file, mime)} language={t.lang} fallback={session.world.language} words={done && (explainRight || !right) ? 'shown' : 'not'} {...(onSound === undefined ? {} : { onPlaying: onSound })} />}
      {state === 'unknown' ? (
        <section className="cg-face" aria-live="polite">
          <CardPrompt parts={card.prompt} />
          <Told card={card} />
        </section>
      ) : (
        <CardFace card={card} lang={t.lang} onAnswered={answered} />
      )}
      {done && (
        <div className="orl-after">
          <button type="button" className="wk-btn orl-main" onClick={advance} data-card-next="">{t('common.next')}</button>
        </div>
      )}
      {state === 'open' && (
        <div className="orl-dunno">
          <button type="button" className="wk-link-btn" onClick={dunno} data-orl-unknown="">{unknownLabel ?? t('orbisLearn.question.unknown')}</button>
          <button type="button" className="wk-link-btn" onClick={() => skip(false)} data-orl-later="">{t('orbisLearn.later.one')}</button>
          {ear && <button type="button" className="wk-link-btn" onClick={() => skip(true)} data-orl-later="sound">{t('orbisLearn.later.sound')}</button>}
        </div>
      )}
      {unsaved !== null && (
        <div className="orl-trouble" role="alert">
          <p className="wk-warn">{session.trouble?.text ?? t('orbisLearn.question.notSaved')}</p>
          <button type="button" className="wk-btn orl-main" onClick={() => { save(unsaved); advance(); }} data-orl-retry="">{t('common.retry')}</button>
        </div>
      )}
    </div>
  );
}

/** After "I don't know": no verdict, nothing red. The answer in a neutral line, then why. */
function Told({ card }: { readonly card: Card }) {
  const t = useT();
  const a = card.answer;
  return (
    <>
      {a.form === 'gap' && <div className="cg-prompt"><TexText text={a.shown} lines /></div>}
      <p className="orl-answer" data-orl-answer="">
        {a.form === 'truefalse'
          ? t(a.value ? 'orbisLearn.question.statementTrue' : 'orbisLearn.question.statementFalse')
          : <>{t('orbisLearn.question.answerIs')} <strong><TexText text={answerText(card)} /></strong></>}
      </p>
      {(card.explanation ?? '').trim() !== '' && (
        <section className="cg-explanation" data-explanation="" aria-label={t('cogitaLearnRun.card.explanation')}><Markup text={card.explanation!} /></section>
      )}
    </>
  );
}
