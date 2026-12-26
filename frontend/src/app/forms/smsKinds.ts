/**
 * AN WELCHE NUMMERN (2026-12-26) — ein Bogen fragt oft nach mehreren: Mutter, Vater, der Teilnehmer selbst. Vor dem
 * Schreiben wählt die Kanzlei, welche davon gemeint sind; gewählt wird nach der FRAGE, unter der die Nummer steht.
 *
 * Gemerkt wird, was ABGEWÄHLT ist: kommt eine Frage dazu, ist sie dabei und fällt auf, statt still zu fehlen.
 */

import { numbersOf, type DeskRow, type Numbered } from './entryDesk';
import type { OpenField } from './form';

/** Unter welcher Frage — alle, die es nicht mehr gibt, zusammen (`''`). */
export const kindOf = (one: Numbered): string => (one.orphan ? '' : one.fieldId);

export interface PhoneKind {
  readonly id: string;
  /** Die Beschriftung der Frage — `null`: Fragen, die es nicht mehr gibt (oder ohne Beschriftung). */
  readonly label: string | null;
  readonly count: number;
}

/** Welche Arten von Nummern in der Liste vorkommen, in der Reihenfolge der Fragen. */
export function phoneKinds(rows: readonly DeskRow[], fields: readonly OpenField[]): readonly PhoneKind[] {
  const counts = new Map<string, number>();
  for (const r of rows) for (const kind of new Set(numbersOf(r.values, fields).map(kindOf))) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  const known = fields.filter((f) => counts.has(f.fieldId)).map((f) => ({ id: f.fieldId, label: f.label, count: counts.get(f.fieldId)! }));
  const old = counts.get('');
  return old === undefined ? known : [...known, { id: '', label: null, count: old }];
}

export const readOff = (text: string): ReadonlySet<string> => {
  try {
    const list: unknown = JSON.parse(text === '' ? '[]' : text);
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
};

/**
 * Die gewählten Nummern eines Menschen, jede einmal. Aus den Antworten, nicht aus `row.phones`: steht dieselbe Nummer
 * unter zwei Fragen, kennt die Zeile nur die erste — und fiele weg, sobald die abgewählt ist.
 */
export function chosenPhones(row: DeskRow, off: ReadonlySet<string>, fields: readonly OpenField[]): readonly Numbered[] {
  const seen = new Set<string>();
  return numbersOf(row.values, fields).filter((one) => {
    if (off.has(kindOf(one)) || seen.has(one.dial)) return false;
    seen.add(one.dial);
    return true;
  });
}

/* -- Wann ----------------------------------------------------------------------------------- */

/** Worüber sich eine Wysyłka verteilt (Minuten; 0: so schnell es geht). */
export const SPREADS = [0, 30, 60, 120, 240, 480] as const;

/** Was das Telefon mindestens zwischen zweien lässt (`BatchPlan.gap` und im Mittel zwei Sekunden dazu) — ms. */
const stepMs = (parts: number): number => Math.max(8_000, 4_000 * parts) + 2_000;

/** Wann die letzte etwa hinausgeht: die gewählte Zeit, oder länger, wenn das Telefon nicht schneller darf. */
export const endOf = (start: number, spreadMin: number, count: number, parts: number): number =>
  start + Math.max(spreadMin * 60_000, Math.max(0, count - 1) * stepMs(parts));

/** Geht etwas davon nachts hinaus (zwischen 21 und 8 Uhr)? */
export function atNight(start: number, end: number): boolean {
  for (let at = start; ; at = Math.min(end, at + 30 * 60_000)) {
    const h = new Date(at).getHours();
    if (h >= 21 || h < 8) return true;
    if (at >= end) return false;
  }
}
