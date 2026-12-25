/**
 * 2026-12-11 — EINE FRAGE IM KONTEXT (documentation/cogita-layers/DESIGN.md §4.1), für alle drei Schichten gleich: die Karte
 * (`CardFace`), die Antwort als gewöhnliche Antwort (`learner.record`, `via` = `episode:<id>` / `worksheet:<id>` / `class:<id>`) —
 * sie zählt für die Gruppe wie jede andere —, und nach einem Fehler die Hilfe der Basis (`BaseHelp`) mit der eigenen Tat des
 * Aufrufers darunter (`extra`, etwa „Posłuchaj jeszcze raz od 14:20").
 */

import { useEffect, useState, type ReactNode } from 'react';
import { useT } from '../../core/i18n';
import type { Card } from '../cardBasics';
import { CardFace } from '../CardFace';
import type { Outcome } from '../check';
import { answerSignals } from '../adaptive';
import type { Learner } from '../learn';
import type { CogitaLibrary } from '../store';
import { BaseHelp } from './BaseHelpPanel';
import { baseHelpFor, type BaseHelp as Help } from './baseHelp';

/** Was eine Antwort im Kontext ergab. */
export interface ContextAnswer {
  readonly card: Card;
  readonly outcome: Outcome;
  readonly given: unknown;
  readonly ms: number;
  /** Die Hilfe der Basis (nach einem Fehler), sonst `null`. */
  readonly help: Help | null;
  /** Wurde die Antwort gemerkt (ein Lernender, `record` nicht aus)? */
  readonly recorded: boolean;
}

export interface ContextQuestionProps {
  readonly lib: CogitaLibrary;
  readonly learner: Learner | null;
  readonly card: Card;
  /** Woher die Antwort kommt (`contextVia(kind, id)` aus `layers.ts`). */
  readonly via: string;
  /** Nach „Dalej": die Antwort ist durch. */
  readonly onDone: (answer: ContextAnswer) => void;
  /** Gleich nach der Antwort (vor „Dalej") — etwa um die offenen Gruppen nachzuführen. */
  readonly onAnswered?: (answer: ContextAnswer) => void;
  /** Was der Aufrufer nach einer falschen Antwort unter die Hilfe stellt. */
  readonly extra?: ReactNode | ((answer: ContextAnswer) => ReactNode);
  /** 2026-12-13 (L3) — was nach JEDER Antwort darunter steht (nach einem Fehler unter der Hilfe), etwa „Ins Notizbuch: …“. */
  readonly after?: (answer: ContextAnswer) => ReactNode;
  /** 2026-12-25 — what closes the card, before and after the answer (the end check of a story: „Zobacz slajd"), inside the card. */
  readonly tail?: ReactNode;
  /** `false`: nichts merken (eine Vorhersage, die Leinwand der Zajęcia) — gesagt wird es auch. */
  readonly record?: boolean;
  readonly head?: ReactNode;
  readonly nextLabel?: string;
  /** Eine Folie der Hilfe öffnen (sonst steht sie aufklappbar unter der Karte). */
  readonly onSlide?: (id: string) => void;
}

export function ContextQuestion({ lib, learner, card, via, onDone, onAnswered, extra, after, tail, record = true, head, nextLabel, onSlide }: ContextQuestionProps) {
  const t = useT();
  const [done, setDone] = useState<ContextAnswer | null>(null);
  useEffect(() => { setDone(null); }, [card.key, card.fingerprint]);
  const recorded = record && learner !== null;
  /* The same places before and after the answer: what closes the card (`tail`, e.g. an opened slide) stays as it is when the answer comes. */
  const foot = done === null && record && tail === undefined ? undefined : (
    <>
      {(done === null ? !record : !recorded) && <p className="cg-muted" data-context-not-counted="">{t('cogitaLayers.ask.notCounted')}</p>}
      {done !== null && done.help !== null && <BaseHelp help={done.help} lib={lib} {...(onSlide === undefined ? {} : { onSlide })} />}
      {done !== null && done.help !== null && (typeof extra === 'function' ? extra(done) : extra)}
      {done !== null && after?.(done)}
      {tail}
    </>
  );
  return (
    <div className="cg-context-question" data-context-question={card.key} data-context-via={via}>
      <CardFace key={`${card.key}:${card.fingerprint}`} card={card} lib={lib} head={head} foot={foot} nextLabel={nextLabel ?? t('cogitaLayers.ask.next')}
        stats={learner === null ? null : { marks: () => learner.marks(card.key, card.fingerprint), spacing: learner.spacing }}
        onAnswered={(outcome, given, ms) => {
          if (recorded) {
            const tags = outcome.correct ? [] : answerSignals(card, card.entity === undefined ? null : lib.entity(card.entity)?.data ?? null, given, outcome).tags;
            learner!.record(card, outcome.correctness, {
              via, ms, ...(outcome.hints === undefined ? {} : { hints: outcome.hints }), ...(card.params === undefined ? {} : { params: card.params }),
              ...(card.seed === undefined ? {} : { seed: card.seed }), ...(tags.length === 0 ? {} : { tags })
            });
          }
          const help = outcome.correct ? null : baseHelpFor(lib, card, outcome, given);
          const answer: ContextAnswer = { card, outcome, given, ms, help, recorded };
          setDone(answer);
          onAnswered?.(answer);
        }}
        onNext={() => { if (done !== null) onDone(done); }} />
    </div>
  );
}
