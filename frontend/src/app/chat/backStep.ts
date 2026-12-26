/**
 * 2026-12-06 — „ZURÜCK" SCHLIESST, WAS OBEN LIEGT: die Bildansicht, die Übersicht „Multimedia".
 *
 * Jedes Offene legt einen Eintrag in die Geschichte (dieselbe Adresse, nur ein Zeichen im
 * Zustand). „Zurück" des Telefons oder des Browsers nimmt den obersten fort — und schliesst nur
 * ihn: liegt die Bildansicht über der Übersicht, bleibt die Übersicht offen.
 *
 * Geht etwas mit ✕ oder Esc zu, nimmt es seinen Eintrag selbst wieder fort. Gehen zwei auf
 * einmal zu („Pokaż w czacie" schliesst Ansicht und Übersicht), wird EIN Mal um beide
 * zurückgegangen — zwei `history.back()` hintereinander gingen in manchem Browser nur einen Schritt.
 */

import { useEffect, useRef } from 'react';

const steps: number[] = [];
const closers = new Map<number, () => void>();
/* 2026-12-23 — counted on from the clock: an entry kept from before a reload never carries a higher step than the ones made now (the
   listener closes what lies above the entry it lands on). */
let made = Date.now();
let owed = 0;
let listening = false;

const stepOf = (state: unknown): number | undefined => {
  const step = (state as { chStep?: unknown } | null)?.chStep;
  return typeof step === 'number' ? step : undefined;
};

function listen(): void {
  if (listening) return;
  listening = true;
  window.addEventListener('popstate', (e) => {
    const at = stepOf(e.state);
    const keep = at === undefined ? 0 : steps.filter((s) => s <= at).length;
    for (const gone of steps.splice(keep).reverse()) closers.get(gone)?.();
  });
}

function drop(step: number): void {
  const i = steps.indexOf(step);
  if (i < 0) return;
  /*
   * 2026-12-13 — ging die Adresse inzwischen woandershin (ein Knopf im Offenen wechselte die Ansicht: neuer Eintrag ohne
   * Zeichen), steht man nicht mehr auf dem Schritt: zurückzugehen hiesse, die alte Ansicht wieder zu öffnen.
   */
  const here = stepOf(window.history.state);
  const away = here === undefined || here < step;
  if (!away) owed += steps.length - i;
  steps.splice(i);
  queueMicrotask(() => {
    if (owed === 0) return;
    const n = owed;
    owed = 0;
    going += 1;
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      window.removeEventListener('popstate', end);
      window.clearTimeout(id);
      going -= 1;
      if (going === 0) for (const f of waiting.splice(0)) f();
    };
    const id = window.setTimeout(end, GOING_MS);
    window.addEventListener('popstate', end);
    window.history.go(-n);
  });
}

/*
 * 2026-12-26 — WHAT OPENS AFTER SOMETHING CLOSED WAITS FOR ITS WAY BACK: the history goes back a moment after `go`; a step laid in between
 * would be the one it takes, and what has just opened would close again (the map that opens again at another thing, `WorldScreen.tsx`).
 */
const GOING_MS = 600;
let going = 0;
const waiting: (() => void)[] = [];

/** Run `f` once the steps let go are out of the history (at once when none is on its way). */
export function afterStepsBack(f: () => void): void {
  if (going === 0) f(); else waiting.push(f);
}

/*
 * 2026-12-23 (seen in the running app, Z6) — A STEP TAKEN IN THE SAME MOMENT ANOTHER WAS LET GO (one place swapped for another; React's
 * second mounting in development) finds that one's entry still the current one, with its "back" still owed: it takes the entry over
 * instead of laying a new one — else the owed "back" would close it at once. What was owed below stays (a Back that changes nothing
 * later is better than a place that closes as it opens).
 */
function mark(step: number): void {
  const state = { ...(window.history.state as object | null), chStep: step };
  if (owed > 0) { owed = 0; window.history.replaceState(state, ''); } else window.history.pushState(state, '');
}

/**
 * 2026-12-22 (die eine Bühne, `ui/stage/`) — dasselbe ohne Komponente: ein Schritt in der Geschichte, bis `release` ihn fortnimmt.
 * Die Bühne legt einen je Ort, so sind ‹, Esc und „zurück" des Browsers derselbe Schritt.
 */
export function holdBackStep(onClose: () => void): { readonly step: number; readonly release: () => void } {
  if (typeof window === 'undefined') return { step: 0, release: () => undefined };
  listen();
  const step = ++made;
  mark(step);
  steps.push(step);
  closers.set(step, onClose);
  let done = false;
  return { step, release: () => { if (done) return; done = true; closers.delete(step); drop(step); } };
}

/** 2026-12-22 — wie viele Schritte über `step` liegen (ein offenes Feld über einem Ort der Bühne): ‹ und Esc nehmen erst sie. */
export function stepsAbove(step: number): number {
  const i = steps.indexOf(step);
  return i < 0 ? 0 : steps.length - 1 - i;
}

/** 2026-12-22 — einen Schritt zurück, als wäre „zurück" des Browsers gedrückt (schliesst das Oberste). */
export function backOne(): void {
  if (typeof window === 'undefined' || steps.length === 0) return;
  window.history.back();
}

/** Solange die Komponente steht, schliesst „zurück" sie (`onClose`) — und nur sie. */
export function useBackStep(onClose: () => void): void {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    listen();
    const step = ++made;
    mark(step);
    steps.push(step);
    closers.set(step, () => close.current());
    return () => {
      closers.delete(step);
      drop(step);
    };
  }, []);
}
