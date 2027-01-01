/**
 * Was ein Baustein weiss, wenn er in einem PORTAL gezeichnet wird.
 *
 * <b>Warum ein Kontext und kein Durchreichen.</b> `PageParts` zeichnet, was in
 * `slug_part` steht, und weiss nichts über Plätze — das ist richtig so: ein
 * Baustein ist dasselbe, gleich wo er hängt (0020). Die persönlichen Bausteine
 * eines Portals brauchen aber die geöffneten Plätze. Sie durch jede Ebene zu
 * reichen hiesse, jeden Baustein etwas tragen zu lassen, was nur drei brauchen.
 *
 * <b>Eine Liste, nicht ein Platz.</b> Wer mehrere Links geöffnet hat, hält
 * mehrere Schlüssel — und eine Seite, die nur einen davon benutzte, zeigte
 * die übrigen Menschen nicht, obwohl ihr Schlüssel im Browser lag.
 *
 * <b>Leer ist der Normalfall.</b> Dieselben Bausteine stehen auf einer
 * öffentlichen Seite im Editor — dort gibt es keinen Platz, und sie sagen das,
 * statt leer zu bleiben.
 */

import { createContext, useContext } from 'react';

import type { OwnAnswer } from '../forms/submissions';
import type { SubmittedValue } from './seat';
import { t } from '../core/i18n';
import type { SeatChallenge } from './seatCheck';
import type { SeatForm } from '../steps/steps';

export interface SeatView {
  readonly token: string;

  /** Die Kennung des Platzes — zum Binden an eine eigene Person. */
  readonly seatId: string;

  /** `null`, wenn der Schlüssel im Link fehlt — dann bleibt alles zu. */
  readonly seatKey: Uint8Array | null;

  readonly recipientName: string | null;

  /** 0095 — eine Person aus einem Link: durch welchen Link sie da ist. */
  readonly via: string | null;

  /** Die eigene Einsendung, roh — zum Berichtigen braucht es die Hüllen. */
  readonly submitted: readonly SubmittedValue[];

  /** Dieselbe Einsendung, aufgemacht: Frage und Antwort — je Einsendung und Formular. */
  readonly opened: readonly OwnAnswer[];

  /** Was er noch tun muss (0047) — je Einsendung, die Schritte schon aufgemacht. */
  readonly forms: readonly SeatForm[];

  /** Was dieser Platz ausserdem aufschliesst — Termine der Gruppe. */
  readonly shared: readonly { name: string; when: string; what: string | null }[];
  readonly sharedNames: readonly string[];
  /** 2026-11-25 — dieselben Bereiche mit Kennung (die Seite einer Klasse nennt so ihren Namen). */
  readonly sharedAreas: readonly { readonly areaId: string; readonly name: string }[];

  readonly expiresAt: string | null;

  /** 0171 — the personal link belongs to the person (`LinkCare.tsx`); only they have this one; a place only for learning: no conversation, no dates. */
  readonly links?: boolean;
  readonly linkOwn?: boolean;
  readonly accounts?: number;
  readonly leaderHolds?: boolean;
  readonly claimed?: boolean;
  readonly learnOnly?: boolean;

  /** Nach einer Berichtigung: alles noch einmal holen. */
  readonly reload: () => void;
}

export const SeatContext = createContext<readonly SeatView[]>([]);

/**
 * WIE ES UM JEDEN PLATZ STEHT, den diese Seite aufzumachen versucht — auch um
 * die, die nicht aufgingen.
 *
 * `SeatContext` trägt nur die offenen; eine Seite, auf die gerade ein Link
 * geführt hat, muss aber sagen können, warum ER nicht aufging: zurückgenommen,
 * abgelaufen, oder ein Schlüssel, der beim Kopieren abgeschnitten wurde.
 */
export interface SeatState {
  readonly token: string;
  readonly state: 'loading' | 'open' | 'gone' | 'locked' | 'verify';
  readonly failed: string | null;

  /** Der Link wartet auf seine erste Bestätigung (0046) — die Fragen dazu. */
  readonly challenge: SeatChallenge | null;

  /** 0171 — why it does not open, as the service calls it (`handed`, `link-ended`). */
  readonly code: string | null;

  /** Nach der richtigen Antwort: alles noch einmal holen. */
  readonly reload: () => void;
}

export const SeatStateContext = createContext<readonly SeatState[]>([]);

export const useSeatStates = (): readonly SeatState[] => useContext(SeatStateContext);

/** Alle geöffneten Plätze — der für diese Seite zuerst. */
export const useSeats = (): readonly SeatView[] => useContext(SeatContext);

/** Wie ein Platz in einer Liste heisst: der Name, den er trägt, sonst seine Stelle. */
export const seatName = (seat: SeatView, at: number): string =>
  seat.recipientName?.trim() || t('seats.entryN', { n: at + 1 });
