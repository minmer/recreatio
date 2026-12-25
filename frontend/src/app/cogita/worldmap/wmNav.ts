/**
 * 2026-11-09 — „PROWADŹ MNIE TUTAJ" IN DER SITZUNG (spec §8, Entscheidung 14): das Ziel und die gewählten Abzweigungen leben nur
 * in dieser Sitzung (nie ein gespeichertes Ziel — „Ustaw jako cel" bleibt, wie es ist). Der Plan selbst (`wmPlan.ts`) wird nach
 * jeder Änderung des Lernstands neu gerechnet; hier steht, was der Fahrplan daraus macht:
 * <code>
 *   erledigt   was aus dem Plan verschwand, weil der Lernende es getan hat (nicht, weil er eine andere Abzweigung wählte)
 *   Fenster    2 erledigte darüber, der jetzige gross, 4 kommende (der Rest durch Blättern)
 *   Karte      die nächsten Fahrten leuchten kräftig, spätere nur blass; ein Wimpel am jetzigen Schritt, eine Fahne am Ziel, ein
 *              Gabelzeichen an Umsteigeorten, an denen man abbiegen kann
 * </code>
 * Rein (ohne React); `scripts/app-wm-interaction-check.mjs` prüft es.
 */

import type { Plan, PlanStep } from './wmPlan';
import { HOME, type Lines } from './wmTypes';

export interface NavSession {
  readonly target: string;
  /** Gewählte Abzweigungen: Ort → Abschnitt. */
  readonly choices: ReadonlyMap<string, string>;
  /**
   * 2026-11-10 (Eigentümer: „‚Zur Karte‘ und ‚Navigation beenden‘ behalten den Fortschritt — man kann weitermachen") — angehalten:
   * der Weg ist nicht zu sehen, aber nicht vergessen; „Weiter" nimmt ihn wieder auf (der Plan rechnet ohnehin aus dem Stand).
   */
  readonly paused?: boolean;
  /**
   * 2026-11-14 (Eigentümer: „alles soll überspringbar sein, auch gegen die Regeln — manchmal will man zu einem bestimmten Teil
   * des Weges") — ÜBERSPRUNGENE SCHRITTE (ihre Schlüssel): der Plan lässt sie weg, die Kette zeigt sie als übersprungen.
   */
  readonly skipped?: readonly string[];
  /** 2026-12-25 — a region learned whole: every one of these towers is conquered on the way (`wmPlan` `all`). */
  readonly all?: readonly string[];
}

/** Der Plan ohne die übersprungenen Schritte. */
export function withoutSkipped<P extends { readonly steps: readonly PlanStep[] }>(plan: P, skipped: readonly string[] | undefined): P {
  if (skipped === undefined || skipped.length === 0) return plan;
  const out = new Set(skipped);
  return { ...plan, steps: plan.steps.filter((s) => !out.has(stepKey(s))) };
}

/** Ein Schritt beim Namen (derselbe Schritt in zwei Plänen hat denselben Schlüssel). */
export const stepKey = (s: PlanStep): string =>
  s.kind === 'travel' ? `travel:${s.section}` : s.kind === 'review' ? `review:${s.section}` : s.kind === 'run' ? `run:${s.place}:${s.level}` : `${s.kind}:${s.place}`;

/**
 * 2026-12-03 (Eigentümer: „ich will direkt zum Pfad, nicht in eine Wiederholungsschleife") — VON EINER WIEDERHOLUNG GLEICH WEITER: der
 * Schritt, vor dem sie steht (der erste danach, der keine Wiederholung ist), und die Schlüssel der Wiederholungen bis dorthin (sie
 * gelten als übersprungen). `null`: kein Wiederholungsschritt, nicht unter den offenen, oder nichts danach.
 */
export function directAfter(upcoming: readonly PlanStep[], step: PlanStep): { readonly target: PlanStep; readonly skip: readonly string[] } | null {
  if (step.kind !== 'review') return null;
  const at = upcoming.findIndex((u) => stepKey(u) === stepKey(step));
  if (at < 0) return null;
  const until = upcoming.findIndex((u, i) => i > at && u.kind !== 'review');
  if (until < 0) return null;
  return { target: upcoming[until]!, skip: upcoming.slice(at, until).map(stepKey) };
}

export interface Timetable {
  readonly target: string;
  readonly done: readonly PlanStep[];
  readonly upcoming: readonly PlanStep[];
  /** Karten, die bis zum Ziel fehlen. */
  readonly cards: number;
  /** 2026-11-10 — der ganze Weg auf der Karte (zusammenhängend, auch gefahrene Spuren). */
  readonly route: readonly string[];
}

/**
 * DER FAHRPLAN NACH EINEM NEUEN PLAN. `replanned`: der Lernende hat eine Abzweigung gewählt (oder ein anderes Ziel) — was dabei
 * verschwindet, ist nicht erledigt. Sonst ist erledigt, was im alten Plan vor dem Neuen stand und nun fehlt.
 */
export function followPlan(prev: Timetable | null, plan: Plan, replanned = false, skipped: ReadonlySet<string> = new Set()): Timetable {
  if (prev === null || prev.target !== plan.target) return { target: plan.target, done: [], upcoming: plan.steps, cards: plan.cards, route: plan.route };
  const had = new Set(prev.done.map(stepKey));
  /* Ein übersprungener Schritt ist vorbei (in der Kette als übersprungen), auch wenn der Plan dabei neu gerechnet wurde. */
  if (replanned) return { ...prev, done: [...prev.done, ...prev.upcoming.filter((s) => skipped.has(stepKey(s)) && !had.has(stepKey(s)))], upcoming: plan.steps, cards: plan.cards, route: plan.route };
  const now = new Set(plan.steps.map(stepKey));
  const newly = prev.upcoming.filter((s) => !now.has(stepKey(s)) && !had.has(stepKey(s)));
  return { target: plan.target, done: [...prev.done, ...newly], upcoming: plan.steps, cards: plan.cards, route: plan.route };
}

/** Wo ein Schritt beginnt: eine Fahrt am Anfang ihres Abschnitts, alles andere an seinem Ort. */
export function stepPlace(step: PlanStep, lines: Lines): string {
  if (step.kind === 'travel') return lines.sections.get(step.section)?.from ?? HOME;
  return step.place;
}

interface NavMarks {
  /** Die Fahrten im Fenster (kräftig). */
  readonly next: readonly string[];
  /** Spätere Fahrten (blass). */
  readonly later: readonly string[];
  /** Der Wimpel „Tu zacznij": der Ort des jetzigen Schrittes (oder das Haus). */
  readonly start: string | null;
  /** Die Fahne. */
  readonly target: string;
  /** Umsteigeorte, an denen eine Fahrt eine andere Möglichkeit hat. */
  readonly forks: readonly string[];
}

export function navMarks(tt: Timetable, lines: Lines): NavMarks {
  /* 2026-11-10 (Eigentümer: „der ganze Weg leuchtet als eine Linie") — der ganze Weg kräftig, nichts blass. */
  const next: string[] = [...new Set(tt.route)];
  const later: string[] = [];
  const forks = new Set<string>();
  tt.upcoming.forEach((s) => {
    if (s.kind !== 'travel') return;
    if (!next.includes(s.section)) next.push(s.section);
    if (s.alternatives.length > 0) forks.add(lines.sections.get(s.section)?.from ?? HOME);
  });
  const first = tt.upcoming[0];
  return { next, later, start: first === undefined ? null : stepPlace(first, lines), target: tt.target, forks: [...forks] };
}

/* -- In der Sitzung behalten (ein Neuladen; nie im Konto) ---------------------------------------------------------------- */

const navKey = (scope: string) => `cg-wm-nav:${scope}`;

export function keptNav(scope: string): NavSession | null {
  try {
    const raw = window.sessionStorage.getItem(navKey(scope));
    if (raw === null) return null;
    const v = JSON.parse(raw) as { target?: unknown; choices?: unknown; paused?: unknown; skipped?: unknown; all?: unknown };
    if (typeof v.target !== 'string' || v.target === '') return null;
    const choices = new Map<string, string>();
    if (Array.isArray(v.choices)) for (const pair of v.choices) if (Array.isArray(pair) && typeof pair[0] === 'string' && typeof pair[1] === 'string') choices.set(pair[0], pair[1]);
    const skipped = Array.isArray(v.skipped) ? v.skipped.filter((x): x is string => typeof x === 'string') : [];
    const all = Array.isArray(v.all) ? v.all.filter((x): x is string => typeof x === 'string') : [];
    return { target: v.target, choices, ...(v.paused === true ? { paused: true } : {}), ...(skipped.length > 0 ? { skipped } : {}), ...(all.length > 0 ? { all } : {}) };
  } catch { return null; }
}

/*
  2026-11-20 — WAS IN DIESER SITZUNG SCHON WIEDERHOLT WURDE (`PlanOptions.refreshed`): Karte → wann; sechs Stunden lang (danach darf
  der Weg wieder fragen). Im Speicher der Sitzung, je Ansicht.
*/
const REFRESH_MS = 6 * 60 * 60 * 1000;
const refreshKey = (scope: string) => `cg-wm-refreshed:${scope}`;
export function keptRefreshed(scope: string, now = Date.now()): Map<string, number> {
  try {
    const raw = window.sessionStorage.getItem(refreshKey(scope));
    const v = raw === null ? null : JSON.parse(raw) as unknown;
    const out = new Map<string, number>();
    if (Array.isArray(v)) for (const p of v) if (Array.isArray(p) && typeof p[0] === 'string' && typeof p[1] === 'number' && now - p[1] < REFRESH_MS) out.set(p[0], p[1]);
    return out;
  } catch { return new Map(); }
}
export function keepRefreshed(scope: string, all: ReadonlyMap<string, number>): void {
  try { window.sessionStorage.setItem(refreshKey(scope), JSON.stringify([...all])); } catch { /* ohne Speicher: nur bis zum Neuladen */ }
}
/**
 * 2026-11-21 — DIE RUHIGE ZEIT NACH EINER WIEDERHOLUNG (3 Minuten): der Weg verlangt in ihr keine weitere; die Wiederholung fragte schon,
 * was in dieser Zeit fällig wird (`horizon` im Plan der Powtórka). Je Baza und Widok in dieser Sitzung des Browsers.
 */
export const REVIEW_QUIET = 3 * 60 * 1000;
const quietKey = (scope: string) => `cg-wm-quiet:${scope}`;
export function keptQuiet(scope: string, now = Date.now()): number {
  try { const v = Number(window.sessionStorage.getItem(quietKey(scope)) ?? 0); return Number.isFinite(v) && v > now && v - now <= REVIEW_QUIET ? v : 0; } catch { return 0; }
}
export function keepQuiet(scope: string, until: number): void {
  try { window.sessionStorage.setItem(quietKey(scope), String(until)); } catch { /* ohne Speicher: nur bis zum Neuladen */ }
}
/** Die Karten, die gerade als wiederholt gelten. */
export const refreshedNow = (all: ReadonlyMap<string, number>, now = Date.now()): Set<string> => new Set([...all].filter(([, at]) => now - at < REFRESH_MS).map(([k]) => k));

export function keepNav(scope: string, nav: NavSession | null): void {
  try {
    if (nav === null) window.sessionStorage.removeItem(navKey(scope));
    else window.sessionStorage.setItem(navKey(scope), JSON.stringify({ target: nav.target, choices: [...nav.choices], ...(nav.paused === true ? { paused: true } : {}), ...(nav.skipped !== undefined && nav.skipped.length > 0 ? { skipped: nav.skipped } : {}), ...(nav.all !== undefined && nav.all.length > 0 ? { all: nav.all } : {}) }));
  } catch { /* ohne Speicher: nur bis zum Neuladen */ }
}
