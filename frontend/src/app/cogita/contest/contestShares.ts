/**
 * 2026-12-04 (Eigentümer: „wie viele welche Antwort wählten, soll der Hintergrund zeigen — wie voll er ist") — WIE VIELE WAS
 * ANTWORTETEN, je Teil einer Frage: je Möglichkeit, je richtigem Paar, je Stelle der richtigen Folge, je Lücke. Rein, aus
 * gezählten Antworten (`Tally`), damit Leinwand, Pult und Gerät dasselbe zeigen (geprüft in `scripts/app-contest-check.mjs`).
 */

import type { Card } from '../cardBasics';
import { choseNone } from '../check';
import { contestOrder, type Tally } from './contestModel';

/** Wie viele antworteten (die Summe der gezählten). */
export const answeredIn = (tally: Tally): number => tally.reduce((sum, x) => sum + x.count, 0);

/** Hat diese Antwort die Möglichkeit `i` gewählt? (wahr/falsch: 0 = wahr, 1 = falsch) */
export function picks(card: Card, given: unknown, i: number): boolean {
  const a = card.answer;
  if (a.form === 'truefalse') return given === (i === 0);
  if (a.form === 'one') return given === i;
  return a.form === 'many' && Array.isArray(given) && given.includes(i);
}

/** Ist die Möglichkeit `i` richtig? */
export function rightOption(card: Card, i: number): boolean {
  const a = card.answer;
  if (a.form === 'one') return a.correct === i;
  if (a.form === 'many') return a.correct.includes(i);
  return a.form === 'truefalse' && a.value === (i === 0);
}

/** Je Möglichkeit (Stelle der Karte), wie viele sie wählten. */
export function optionCounts(card: Card, tally: Tally): number[] {
  const a = card.answer;
  const n = a.form === 'truefalse' ? 2 : a.form === 'one' || a.form === 'many' ? a.options.length : 0;
  return Array.from({ length: n }, (_, i) => tally.reduce((sum, x) => sum + (picks(card, x.given, i) ? x.count : 0), 0));
}

/** 2026-12-26 — „nichts davon" bei „kilka z kilku": gibt es das Feld, stimmt es, wie viele wählten es (`null`: eine andere Form). */
export function noneShare(card: Card, tally: Tally): { readonly right: boolean; readonly count: number } | null {
  const a = card.answer;
  if (a.form !== 'many') return null;
  return { right: a.correct.length === 0, count: tally.reduce((sum, x) => sum + (choseNone(x.given) ? x.count : 0), 0) };
}

/** Je richtigem Paar (Stelle in `pairs`), wie viele es so verbanden. */
export function pairCounts(card: Card, tally: Tally): number[] {
  const a = card.answer;
  if (a.form !== 'match') return [];
  const has = (given: unknown, l: number, r: number) => Array.isArray(given) && given.some((p) => Array.isArray(p) && p[0] === l && p[1] === r);
  return a.pairs.map(([l, r]) => tally.reduce((sum, x) => sum + (has(x.given, l, r) ? x.count : 0), 0));
}

/** Je Stelle der richtigen Folge, wie viele dort das richtige Stück legten. */
export function orderCounts(card: Card, tally: Tally): number[] {
  const a = card.answer;
  if (a.form !== 'order') return [];
  return a.items.map((item, i) => tally.reduce((sum, x) => sum + (Array.isArray(x.given) && x.given[i] === item ? x.count : 0), 0));
}

/** Je Lücke, wie viele sie richtig füllten — `marks`: je Antwort, welche Lücken richtig sind (aus der Prüfung der Karte). */
export function gapCounts(gaps: number, tally: Tally, marks: (given: unknown) => readonly boolean[]): number[] {
  const out = Array.from({ length: gaps }, () => 0);
  for (const x of tally) marks(x.given).forEach((m, i) => { if (m && i < gaps) out[i] += x.count; });
  return out;
}

/** Eine feste Mischung (aus dem Schlüssel der Karte) — überall gleich: die rechte Spalte der Paare, die Kacheln zum Bauen. */
export function stableMix<T>(card: Card, list: readonly T[], salt: string): T[] {
  const order = contestOrder({ ...card, key: `${card.key}|${salt}`, answer: { form: 'one', options: list.map(() => ''), correct: 0 } });
  return order.map((i) => list[i]!);
}

/** Anteil (0…1), nie durch 0 geteilt. */
export const shareOf = (count: number, of: number): number => (of <= 0 ? 0 : Math.max(0, Math.min(1, count / of)));
