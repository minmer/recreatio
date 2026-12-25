/**
 * 2026-12-11 — DER HALTEPUNKT EINES ODCINEK (documentation/cogita-layers/SPEC.md §3.2, DESIGN.md §4.2): das Angebot „Sprawdź, co
 * zostało" / „Słuchaj dalej" (nie erzwungen), dann die Gruppen der Reihe nach — je eine Fassung (`asksFor`), die Antwort zählt für
 * die Gruppe (`ContextQuestion`), nach einem Fehler die Hilfe der Basis und „Posłuchaj jeszcze raz od 14:20". Dieselbe Bahn für
 * die Prüfung am Ende (2026-12-20: `EndOffer` — alle Fragen, nur falsche und nicht gestellte, keine; mit „Zobacz slajd") und für eine Frage an einem Zeitpunkt.
 */

import { useState, type ReactNode } from 'react';
import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import type { Learner } from '../learn';
import { ContextQuestion, type ContextAnswer } from '../layers/ContextQuestion';
import type { CogitaLibrary } from '../store';
import type { Ask } from './episodeLib';

export interface CheckpointOfferProps {
  /** `checkpoint`: unterwegs; `now`: der Lernende will jetzt prüfen. */
  readonly kind: 'checkpoint' | 'now';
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
  const title = kind === 'now' ? t('cogitaEpisode.sheet.nowTitle')
    : name === undefined ? t('cogitaEpisode.sheet.checkpointTitle') : t('cogitaEpisode.sheet.checkpointNamed', { name });
  return (
    <section className="cg-card cg-ep-sheet" data-ep-offer={kind} aria-label={title}>
      <strong>{title}</strong>
      <p>{t('cogitaEpisode.sheet.says', { count: carried + fresh })}</p>
      {carried > 0 && fresh > 0 && <p className="cg-muted" data-ep-carried={carried}>{t('cogitaEpisode.sheet.carried', { count: carried })}</p>}
      <div className="wk-actions cg-ep-sheet-acts">
        <button type="button" className="wk-btn" onClick={onCheck} data-ep-check={kind}>{t('cogitaEpisode.sheet.check')}</button>
        <button type="button" className="wk-btn wk-btn-line" onClick={onLater} data-ep-later="">
          {kind === 'checkpoint' ? t('cogitaEpisode.sheet.keepListening') : t('cogitaEpisode.sheet.later')}
        </button>
      </div>
      <p className="cg-muted">{t('cogitaEpisode.sheet.noCredit')}</p>
    </section>
  );
}

export interface EndOfferProps {
  /** So viele Fragen hat die Geschichte (je Gruppe eine). */
  readonly all: number;
  /** So viele davon sind falsch beantwortet oder gar nicht gefragt. */
  readonly rest: number;
  readonly onAll: () => void;
  readonly onRest: () => void;
  readonly onNone: () => void;
}

/** 2026-12-20 (Eigentümer) — NACH DER GESCHICHTE, immer dieselben drei Wege: alles fragen, nur Falsches und nicht Gefragtes, nichts. */
export function EndOffer({ all, rest, onAll, onRest, onNone }: EndOfferProps) {
  const t = useT();
  const title = t('cogitaEpisode.sheet.endTitle');
  return (
    <section className="cg-card cg-ep-sheet" data-ep-offer="end" aria-label={title}>
      <strong>{title}</strong>
      <p>{rest === 0 ? t('cogitaEpisode.sheet.endAllRight') : t('cogitaEpisode.sheet.endSays', { count: all })}</p>
      <div className="wk-actions cg-ep-sheet-acts">
        <button type="button" className="wk-btn" onClick={onAll} data-ep-check="all">{t('cogitaEpisode.sheet.endAll', { n: all })}</button>
        <button type="button" className="wk-btn" onClick={onRest} disabled={rest === 0} data-ep-check="rest">{t('cogitaEpisode.sheet.endRest', { n: rest })}</button>
        <button type="button" className="wk-btn wk-btn-line" onClick={onNone} data-ep-later="">{t('cogitaEpisode.sheet.endNone')}</button>
      </div>
      <p className="cg-muted">{t('cogitaEpisode.sheet.endCounts')}</p>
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
  /** 2026-12-20 — was unter der Frage steht, vor und nach der Antwort („Zobacz slajd"); 2026-12-25: inside the card, closing it. */
  readonly below?: (ask: Ask) => ReactNode;
  /** 2026-12-25 — „Od początku" (the story from its start): a round ↺ in the header row, as in the story's own header; without it none. */
  readonly onRestart?: () => void;
}

/**
 * Die Fragen der Reihe nach; der Rest bleibt offen, wenn der Lernende aufhört oder noch einmal hören geht.
 * 2026-12-25 (owner: "rethink the layouting of this asking after the story") — one header row (the count; ↺ and „Zakończ"), then ONE
 * card in one column: the question, the answers, the verdict and the help under them, „Zobacz slajd" closing the card (episode.css).
 */
export function AskRun({ lib, learner, asks, via, record, onAsked, listenAgain, onFinish, onStop, title, below, onRestart }: AskRunProps) {
  const t = useT();
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<ContextAnswer[]>([]);
  const ask = asks[at];
  if (ask === undefined) return null;
  const last = at + 1 >= asks.length;
  return (
    <section className="cg-ep-ask" data-ep-ask={at} data-ep-ask-total={asks.length}>
      <div className="cg-row-between cg-ep-ask-head">
        {title ?? <strong>{t('cogitaEpisode.sheet.progress', { n: at + 1, total: asks.length })}</strong>}
        <span className="cg-ep-ask-tools">
          {onRestart !== undefined && (
            <button type="button" className="cg-round-btn mo-press" onClick={onRestart} aria-label={t('cogitaEpisode.restart')} title={t('cogitaEpisode.restart')} data-ep-ask-restart="">
              <Icon name="history" />
            </button>
          )}
          <button type="button" className="wk-link-btn" onClick={onStop} data-ep-stop="">{t('cogitaEpisode.sheet.stop')}</button>
        </span>
      </div>
      <ContextQuestion key={`${at}:${ask.card.key}`} lib={lib} learner={learner} card={ask.card} via={via} record={record}
        nextLabel={last ? t('cogitaEpisode.sheet.finish') : t('cogitaEpisode.sheet.next')}
        onAnswered={(a) => { setAnswers((xs) => [...xs, a]); onAsked(ask, a); }}
        extra={(a) => {
          const again = listenAgain?.(ask, a) ?? null;
          return again === null ? null : <button type="button" className="wk-btn wk-btn-line" onClick={again.go} data-ep-listen-again="">{again.label}</button>;
        }}
        {...(below === undefined ? {} : { tail: below(ask) })}
        onDone={(a) => { if (last) onFinish([...answers.filter((x) => x.card.key !== a.card.key), a]); else setAt(at + 1); }} />
    </section>
  );
}
