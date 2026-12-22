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
let made = 0;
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
    window.history.go(-n);
  });
}

/**
 * 2026-12-22 (die eine Bühne, `ui/stage/`) — dasselbe ohne Komponente: ein Schritt in der Geschichte, bis `release` ihn fortnimmt.
 * Die Bühne legt einen je Ort, so sind ‹, Esc und „zurück" des Browsers derselbe Schritt.
 */
export function holdBackStep(onClose: () => void): { readonly step: number; readonly release: () => void } {
  if (typeof window === 'undefined') return { step: 0, release: () => undefined };
  listen();
  const step = ++made;
  window.history.pushState({ ...(window.history.state as object | null), chStep: step }, '');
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
    window.history.pushState({ ...(window.history.state as object | null), chStep: step }, '');
    steps.push(step);
    closers.set(step, () => close.current());
    return () => {
      closers.delete(step);
      drop(step);
    };
  }, []);
}
