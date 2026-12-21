/**
 * 2026-12-02 — DIE UHR DES DIENSTES IM BROWSER (Zawody, `contestModel.ts`).
 *
 * Wie NTP, nur einfacher: das Gerät fragt `GET /cogita/clock` und misst die Laufzeit hin und zurück mit `performance.now()` (die
 * Uhr des Geräts darf falsch gehen oder springen — die gemessenen Abstände nicht). Die Zeit des Dienstes lag in der Mitte der
 * Laufzeit; von mehreren Proben zählt die mit der KÜRZESTEN Laufzeit (sie hatte am wenigsten Platz für Ungleichheit von Hin- und
 * Rückweg). Am Anfang fünf Proben kurz nacheinander, dann alle 10 s eine, die letzten acht zählen.
 *
 * `now()` gibt die Dienstzeit in ms; `rtt` die beste Laufzeit (für den Vorlauf der Fragen und die Gnadenfrist), `latency` die
 * mittlere der letzten Proben (was ein Mensch als „Verbindung" sieht).
 */

import { useEffect, useState } from 'react';

import { API } from '../../core/session';

interface Sample { readonly offset: number; readonly rtt: number }

const KEEP = 8;
const samples: Sample[] = [];
let offset: number | null = null;
/** 2026-12-21 — wall clock minus running clock at the last probe: it changes when the device slept (the running clock may stand still then). */
let slept: number | null = null;
/** A probe that takes longer says nothing about the time. */
const PROBE_MS = 8000;
let users = 0;
let timer: number | null = null;
const listeners = new Set<() => void>();

/** Dienstzeit (ms) — bis zur ersten Probe die Uhr des Geräts. */
export const serverNow = (): number => (offset === null ? Date.now() : performance.now() + offset);

export interface ClockState {
  readonly ready: boolean;
  /** Die beste gemessene Laufzeit (ms). */
  readonly rtt: number;
  /** Die mittlere Laufzeit der letzten Proben (ms). */
  readonly latency: number;
  /** Wie weit die Uhr des Geräts von der des Dienstes abweicht (ms, Dienst − Gerät). */
  readonly skew: number;
}

function stateNow(): ClockState {
  if (samples.length === 0 || offset === null) return { ready: false, rtt: 1000, latency: 1000, skew: 0 };
  const rtts = samples.map((s) => s.rtt).sort((a, b) => a - b);
  return { ready: true, rtt: Math.round(rtts[0]!), latency: Math.round(rtts[Math.floor(rtts.length / 2)]!), skew: Math.round(serverNow() - Date.now()) };
}

async function probe(): Promise<void> {
  const sent = performance.now();
  try {
    const answer = await fetch(`${API}/cogita/clock`, { cache: 'no-store', credentials: 'omit', ...(typeof AbortSignal.timeout === 'function' ? { signal: AbortSignal.timeout(PROBE_MS) } : {}) });
    const back = performance.now();
    if (!answer.ok) return;
    const { now } = await answer.json() as { now?: unknown };
    if (typeof now !== 'number') return;
    /* The device slept (or its clock was set): what was measured before no longer holds. */
    const gap = Date.now() - performance.now();
    if (slept !== null && Math.abs(gap - slept) > 400) samples.length = 0;
    slept = gap;
    samples.push({ offset: now - (sent + back) / 2, rtt: back - sent });
    while (samples.length > KEEP) samples.shift();
    offset = samples.reduce((best, s) => (s.rtt < best.rtt ? s : best)).offset;
    for (const listen of listeners) listen();
  } catch {
    /* ohne Netz: die letzte Messung gilt weiter */
  }
}

async function burst(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await probe();
    await new Promise((done) => window.setTimeout(done, 200));
  }
}

/** Die Uhr, solange eine Ansicht sie braucht (geteilt zwischen allen). Neue Probe nach einem Wechsel in den Vordergrund. */
export function useServerClock(): ClockState {
  const [state, setState] = useState<ClockState>(stateNow);
  useEffect(() => {
    const listen = () => setState(stateNow());
    listeners.add(listen);
    users += 1;
    if (users === 1) {
      void burst();
      timer = window.setInterval(() => { void probe(); }, 10_000);
    }
    const seen = () => { if (document.visibilityState === 'visible') void burst(); };
    document.addEventListener('visibilitychange', seen);
    return () => {
      listeners.delete(listen);
      document.removeEventListener('visibilitychange', seen);
      users -= 1;
      if (users === 0 && timer !== null) { window.clearInterval(timer); timer = null; }
    };
  }, []);
  return state;
}

/** Ein Takt, der neu zeichnet (ms) — für Countdowns. */
export function useTick(ms: number): number {
  const [n, setN] = useState(0);
  useEffect(() => { const id = window.setInterval(() => setN((x) => x + 1), ms); return () => window.clearInterval(id); }, [ms]);
  return n;
}
