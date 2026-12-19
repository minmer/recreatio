/**
 * 2026-12-11 — DER HALTEPUNKT EINES ODCINEK (documentation/cogita-layers/SPEC.md §3.2, DESIGN.md §4.2): das Angebot „Sprawdź, co
 * zostało" / „Słuchaj dalej" (nie erzwungen), dann die Gruppen der Reihe nach — je eine Fassung (`asksFor`), die Antwort zählt für
 * die Gruppe (`ContextQuestion`), nach einem Fehler die Hilfe der Basis und „Posłuchaj jeszcze raz od 14:20". Dieselbe Bahn für
 * die Prüfung am Ende (2026-12-20: eigene Fragen des Odcinek zuerst, mit „Zobacz slajd"), die Powtórka (S16: nur Fragen der Basis) und für eine Frage an einem Zeitpunkt.
 */

import { useState, type ReactNode } from 'react';
import { useT } from '../../core/i18n';
import type { Learner } from '../learn';
import { ContextQuestion, type ContextAnswer } from '../layers/ContextQuestion';
import type { CogitaLibrary } from '../store';
import type { Ask } from './episodeLib';

export interface CheckpointOfferProps {
  /**
   * `checkpoint`: unterwegs; `now`: der Lernende will jetzt prüfen; `end` (2026-12-20): das EINE Angebot am Ende — „ile zapamiętałeś
   * z tego odcinka?" (die Powtórka steht seither nur als Knopf auf der Schlusskarte und in der Liste).
   */
  readonly kind: 'checkpoint' | 'end' | 'now';
  readonly name?: string;
  /** Mitgenommene Gruppen (von früheren Haltepunkten) und neue. */
  readonly carried: number;
  readonly fresh: number;
  readonly onCheck: () => void;
  readonly onLater: () => void;
}

/** Das Angebot: wie viel offen ist, und die zwei Wege. */
export function CheckpointOffer({ kind, name, carried, fresh, onCheck, onLater }: CheckpointOfferProps) {
  const t = useT();
  const title = kind === 'end' ? t('cogitaEpisode.sheet.endTitle') : kind === 'now' ? t('cogitaEpisode.sheet.nowTitle')
    : name === undefined ? t('cogitaEpisode.sheet.checkpointTitle') : t('cogitaEpisode.sheet.checkpointNamed', { name });
  return (
    <section className="cg-card cg-ep-sheet" data-ep-offer={kind} aria-label={title}>
      <strong>{title}</strong>
      <p>{kind === 'end' ? t('cogitaEpisode.sheet.endSays', { count: carried + fresh }) : t('cogitaEpisode.sheet.says', { count: carried + fresh })}</p>
      {kind !== 'end' && carried > 0 && fresh > 0 && <p className="cg-muted" data-ep-carried={carried}>{t('cogitaEpisode.sheet.carried', { count: carried })}</p>}
      <div className="wk-actions cg-ep-sheet-acts">
        <button type="button" className="wk-btn" onClick={onCheck} data-ep-check={kind}>{kind === 'end' ? t('cogitaEpisode.sheet.endCheck') : t('cogitaEpisode.sheet.check')}</button>
        <button type="button" className="wk-btn wk-btn-line" onClick={onLater} data-ep-later="">
          {kind === 'checkpoint' ? t('cogitaEpisode.sheet.keepListening') : t('cogitaEpisode.sheet.later')}
        </button>
      </div>
      <p className="cg-muted">{kind === 'end' ? t('cogitaEpisode.sheet.endCounts') : t('cogitaEpisode.sheet.noCredit')}</p>
    </section>
  );
}

export interface AskRunProps {
  readonly lib: CogitaLibrary;
  readonly learner: Learner | null;
  readonly asks: readonly Ask[];
  /** `contextVia('episode', id)`. */
  readonly via: string;
  /** `false`: nichts merken (die Leinwand der Zajęcia). */
  readonly record: boolean;
  /** Gleich nach jeder Antwort (die Gruppe ist gefragt). */
  readonly onAsked: (ask: Ask, answer: ContextAnswer) => void;
  /** Der Knopf „Posłuchaj jeszcze raz …" nach einem Fehler (`null`: keiner). */
  readonly listenAgain?: (ask: Ask, answer: ContextAnswer) => { readonly label: string; readonly go: () => void } | null;
  /** Alle gefragt. */
  readonly onFinish: (answers: readonly ContextAnswer[]) => void;
  /** Aufhören: der Rest bleibt offen (wie „Słuchaj dalej"). */
  readonly onStop: () => void;
  readonly title?: ReactNode;
  /** 2026-12-20 — was unter der Frage steht, vor und nach der Antwort („Zobacz slajd"). */
  readonly below?: (ask: Ask) => ReactNode;
}

/** Die Fragen der Reihe nach; der Rest bleibt offen, wenn der Lernende aufhört oder noch einmal hören geht. */
export function AskRun({ lib, learner, asks, via, record, onAsked, listenAgain, onFinish, onStop, title, below }: AskRunProps) {
  const t = useT();
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<ContextAnswer[]>([]);
  const ask = asks[at];
  if (ask === undefined) return null;
  const last = at + 1 >= asks.length;
  return (
    <section className="cg-ep-ask" data-ep-ask={at} data-ep-ask-total={asks.length}>
      <div className="cg-row-between">
        {title ?? <strong>{t('cogitaEpisode.sheet.progress', { n: at + 1, total: asks.length })}</strong>}
        <button type="button" className="wk-link-btn" onClick={onStop} data-ep-stop="">{t('cogitaEpisode.sheet.stop')}</button>
      </div>
      <ContextQuestion key={`${at}:${ask.card.key}`} lib={lib} learner={learner} card={ask.card} via={via} record={record}
        nextLabel={last ? t('cogitaEpisode.sheet.finish') : t('cogitaEpisode.sheet.next')}
        onAnswered={(a) => { setAnswers((xs) => [...xs, a]); onAsked(ask, a); }}
        extra={(a) => {
          const again = listenAgain?.(ask, a) ?? null;
          return again === null ? null : <button type="button" className="wk-btn wk-btn-line" onClick={again.go} data-ep-listen-again="">{again.label}</button>;
        }}
        onDone={(a) => { if (last) onFinish([...answers.filter((x) => x.card.key !== a.card.key), a]); else setAt(at + 1); }} />
      {below !== undefined && <div key={`below:${at}`}>{below(ask)}</div>}
    </section>
  );
}
