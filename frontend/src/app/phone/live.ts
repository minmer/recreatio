/**
 * 2026-12-26 — TELEFON UND BROWSER IM GESPRÄCH (`Phone.Live.cs`), ohne Akku und Netz zu leeren.
 *
 * <code>
 *   Telefon → Netz     sofort: jede Nachricht, die kommt oder geht, stösst das Archivieren an (App offen: `phoneJobs.ts`,
 *                      App zu: `PhoneWork.java`). Dazu einmal in der Minute ein Blick NUR im Telefon, solange die App offen ist.
 *   Netz → Telefon     eine Antwort aus dem Browser weckt das Telefon (FCM). Die offene App fragt ausserdem den Puls: einmal in
 *                      der Minute, und alle sieben Sekunden, solange im Browser jemand auf die SMS schaut (`watched`).
 *   Netz → Browser     der Puls alle fünf Sekunden, solange die Seite vorn ist und jemand etwas tut; nach fünf Minuten ohne
 *                      eine Regung alle dreissig, und das Telefon fragt dann wieder ruhig.
 * </code>
 *
 * DER PULS sind zwei Stempel, rund hundert Bytes. Geladen wird erst, wenn einer anders ist als beim letzten Mal.
 * Kennt der Dienst ihn noch nicht (`absent`), bleibt es beim Nachsehen im alten Takt.
 */

import { useEffect, useState } from 'react';

import { asLane } from '../core/lanes';
import { call } from '../core/session';

export interface Pulse {
  /** Ändert sich mit jedem Stapel des Archivs. */
  readonly archive: string;
  /** Ändert sich mit jedem Schritt der Warteschlange (abgelegt, übernommen, gesendet, abgesagt). */
  readonly outbox: string;
  /** So vieles soll ein Telefon jetzt tun: übernehmen oder ein Absagen bestätigen. */
  readonly waiting: number;
  /** Im Browser schaut gerade jemand auf die SMS dieses Bereichs. */
  readonly watched: boolean;
}

/** `absent`: der Dienst kennt den Puls (oder diesen Bereich) nicht. `null`: gerade keine Antwort. */
export type PulseAnswer = Pulse | 'absent' | null;

/** `reader`: jemand schaut im Browser zu — das merkt sich der Dienst für das Telefon. `quiet`: nur fragen. */
export async function pulseOf(areaId: string, side: 'reader' | 'quiet'): Promise<PulseAnswer> {
  try {
    /* Darauf wartet niemand am Bildschirm: es soll nichts anderes aufhalten. */
    return await asLane('auto', () => call<Pulse>(`/workspace/phone/${encodeURIComponent(areaId)}/pulse?side=${side}`));
  } catch (e) {
    return (e as { status?: number }).status === 404 ? 'absent' : null;
  }
}

/* -- Im Browser ---------------------------------------------------------------------------------- */

export const READER_EVERY = 5_000;
export const READER_IDLE_EVERY = 30_000;
/** So lange nach der letzten Regung gilt jemand als da. */
export const PRESENT_FOR = 5 * 60_000;

/** Wann der Browser wieder fragt: ohne Antwort und ohne jemanden davor selten. */
export const readerPause = (answer: PulseAnswer, present: boolean): number =>
  (answer === null || !present ? READER_IDLE_EVERY : READER_EVERY);

/**
 * Der Puls eines Archivs, solange die Seite vorn ist. `watching`: eine Person im Browser (nicht das Archiv auf dem Telefon selbst).
 * Der Zustand ändert sich nur, wenn sich ein Stempel ändert.
 */
export function useArchivePulse(areaId: string | null, watching: boolean): { readonly archive: string | null; readonly outbox: string | null; readonly absent: boolean } {
  const [state, setState] = useState<{ archive: string | null; outbox: string | null; absent: boolean }>({ archive: null, outbox: null, absent: false });
  useEffect(() => {
    setState({ archive: null, outbox: null, absent: false });
    if (areaId === null) return undefined;
    let alive = true;
    let timer = 0;
    let asking = false;
    let idle = false;
    let touched = Date.now();

    const ask = async () => {
      window.clearTimeout(timer);
      if (!alive || asking || document.visibilityState !== 'visible') return;
      asking = true;
      const present = Date.now() - touched < PRESENT_FOR;
      idle = !present;
      const answer = await pulseOf(areaId, watching && present ? 'reader' : 'quiet');
      asking = false;
      if (!alive) return;
      if (answer === 'absent') { setState((s) => (s.absent ? s : { ...s, absent: true })); return; }
      if (answer !== null) {
        setState((s) => (s.archive === answer.archive && s.outbox === answer.outbox && !s.absent ? s : { archive: answer.archive, outbox: answer.outbox, absent: false }));
      }
      timer = window.setTimeout(() => void ask(), readerPause(answer, present));
    };
    const touch = () => { touched = Date.now(); if (idle) { idle = false; void ask(); } };
    const back = () => { if (document.visibilityState === 'visible') touch(); void ask(); };

    void ask();
    const moves = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;
    for (const one of moves) window.addEventListener(one, touch, { passive: true });
    document.addEventListener('visibilitychange', back);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      for (const one of moves) window.removeEventListener(one, touch);
      document.removeEventListener('visibilitychange', back);
    };
  }, [areaId, watching]);
  return state;
}

/* -- Auf dem Telefon ----------------------------------------------------------------------------- */

export const PHONE_EVERY = 60_000;
export const PHONE_WATCHED_EVERY = 7_000;

export const phonePause = (answers: readonly PulseAnswer[]): number =>
  (answers.some((a) => a !== null && a !== 'absent' && a.watched) ? PHONE_WATCHED_EVERY : PHONE_EVERY);

/** Muss das Telefon die Warteschlange holen? Nur, wenn etwas auf eines wartet und sich seit dem letzten Mal etwas getan hat. */
export const mustFetch = (answer: PulseAnswer, last: string | undefined): boolean =>
  answer === 'absent' || (answer !== null && answer.waiting > 0 && answer.outbox !== last);

/** Ist im Telefon etwas neuer als der letzte ganze Lauf? Was nicht hineinging, wird erst nach einer Weile wieder versucht. */
export const RETRY_EVERY = 10 * 60_000;
export function archiveDue(o: { newest: number | null; archivedAt: number | null; incomplete: boolean; triedAt: number; now: number }): boolean {
  if (o.archivedAt === null || o.incomplete) return o.now - o.triedAt >= RETRY_EVERY;
  return o.newest !== null && o.newest > o.archivedAt;
}
