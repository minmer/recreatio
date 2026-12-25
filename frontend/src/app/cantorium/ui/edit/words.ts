/**
 * 2026-12-25 — NUMBERS IN THE EDITOR'S WORDS (documentation/LOCALIZATION.md): cents, milliseconds, decibels, semitones, factors and
 * per cents, written the page language's way (decimal comma in German and Polish, a real minus sign), with their unit from
 * `cantoriumEdit.unit.*`. Pure.
 */

import { fmtNumber, type T } from '../../../core/i18n';
import type { SuggestionKind } from '../../dsp/types';

export type Unit = 'cents' | 'ms' | 'db' | 'scale' | 'st' | 'pct' | 's';

const KIND_UNIT: Partial<Record<SuggestionKind, Unit>> = {
  pitch: 'cents', drift: 'cents', interval: 'cents', timing: 'ms', release: 'ms', 'vp-timing': 'ms',
  level: 'db', plosive: 'db', sibilance: 'db', breath: 'db', noise: 'db'
};

const DIGITS: Readonly<Record<Unit, number>> = { cents: 0, ms: 0, db: 1, scale: 2, st: 2, pct: 0, s: 2 };

/** A value with its unit; `signed` writes + and − (changes), else only − where negative. */
export function valueText(t: T, unit: Unit, v: number, signed = false): string {
  const d = DIGITS[unit];
  const num = fmtNumber(unit === 'pct' ? v * 100 : v, { maximumFractionDigits: d, minimumFractionDigits: unit === 'db' || unit === 'scale' ? d : 0, signDisplay: signed ? 'exceptZero' : 'auto' }, t.lang).replace('-', '−');
  return t(`cantoriumEdit.unit.${unit}`, { value: num });
}

/** The size of a suggestion in its unit ('' for kinds without one). */
export function sizeText(t: T, kind: SuggestionKind, size: number): string {
  const unit = KIND_UNIT[kind];
  return unit === undefined ? '' : valueText(t, unit, size);
}

/** What the pointer says while dragging: changes signed, factors as they are. */
export const tipText = (t: T, tip: { readonly unit: 'cents' | 'ms' | 'db' | 'scale' | 'st'; readonly value: number }): string =>
  valueText(t, tip.unit, tip.value, tip.unit !== 'scale');
