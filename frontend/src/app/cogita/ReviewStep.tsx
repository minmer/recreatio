/**
 * 2026-11-05 (Prompt 23, D4) — DER PRZEGLĄD IN EINEM SCHRITT im Spieler (`reviewStep.ts` rechnet): ein Satz, was geprüft
 * wird, dann jede noch nicht gekonnte Frage der Erzählung einmal (eine falsche kommt in dieser Runde nicht wieder), zuletzt
 * das Ergebnis — „Dalej" geht über „passed" oder „notyet". Die Antworten zählen wie jede andere (dieselbe Karte, dieselbe
 * Geschichte).
 */

import { useEffect, useRef, useState } from 'react';

import type { Card } from './cardBasics';
import { useCardsAhead } from './ahead';
import { CardFace, type CardStats } from './CardFace';
import type { Outcome } from './check';
import type { Words } from './lang';
import { reviewPlan, reviewResult } from './reviewRound';
import { NextQuestion } from '../ui/swap';

export function ReviewStep({ cards, known, threshold, W, onAnswer, onDone, stats }: {
  /** 2026-11-10 — „Statistik dieser Karte" (die Antworten des Lernenden). */
  stats?: (card: Card) => CardStats | null;
  /** Die Karten der Erzählung (jede einmal). */
  cards: readonly Card[];
  /** Sitzt die Karte schon (die Regel des Spielers)? */
  known: (card: Card) => boolean;
  threshold: number;
  W: Words;
  onAnswer: (card: Card, outcome: Outcome, given: unknown) => void;
  onDone: (passed: boolean) => void;
}) {
  /* Was gefragt wird, steht beim Betreten fest (die Kenntnis ändert sich mit jeder Antwort). */
  const [plan] = useState(() => reviewPlan(cards, known));
  /*
    2026-11-10 (Eigentümer: „keine leeren Seiten, die nur sagen, dass die Wiederholung jetzt beginnt oder zu Ende ist") — die
    Fragen beginnen sofort; ist die Runde zu Ende (oder gibt es nichts zu fragen), geht es gleich weiter.
  */
  const [at, setAt] = useState(0);
  const [right, setRight] = useState(0);
  const [answered, setAnswered] = useState(false);
  const pct = Math.round(threshold * 100);
  const done = at >= plan.pending.length;
  const r = reviewResult(plan, plan.pending.length === 0 ? 0 : right, threshold);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const over = plan.pending.length === 0 || done;
  useCardsAhead(() => plan.pending.slice(at + 1, at + 4), at);
  useEffect(() => { if (over) onDoneRef.current(r.passed); }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  if (over) {
    return (
      <div className="cg-review-step" data-flow-review-step="result" data-flow-review-passed={r.passed ? '1' : '0'} data-flow-review-share={r.share.toFixed(3)}>
        <p className="cg-run-closing-h">{W.reviewStepHead}</p>
        {plan.pending.length === 0 ? <p>{W.reviewStepNone}</p> : <p>{W.reviewStepScore(r.good, plan.total, Math.round(r.share * 100))}</p>}
        <p className={r.passed ? 'wk-note' : 'cg-muted'}>{r.passed ? W.reviewStepPassed : W.reviewStepNotYet(pct)}</p>
      </div>
    );
  }
  const card = plan.pending[at]!;
  const nextOne = () => { setAnswered(false); setAt((x) => x + 1); };
  return (
    <div className="cg-review-step" data-flow-review-step="ask" data-flow-review-at={at + 1}>
      <p className="cg-muted" data-flow-review-of="">{W.reviewStepHead} · {W.reviewStepOf(at + 1, plan.pending.length)}</p>
      {/* 2026-12-24 (MOTION-ORDER M9) — every question after the first fades in rising 6 px; the old one is gone at once (the key). */}
      <NextQuestion key={`${card.key}:${at}`} is={at > 0}>
        <CardFace key={`${card.key}:${at}`} card={card} lang={W.lang} stats={stats?.(card) ?? null}
          onAnswered={(outcome, given) => { if (answered) return; setAnswered(true); if (outcome.correct) setRight((x) => x + 1); onAnswer(card, outcome, given); }}
          onNext={nextOne} />
      </NextQuestion>
    </div>
  );
}
