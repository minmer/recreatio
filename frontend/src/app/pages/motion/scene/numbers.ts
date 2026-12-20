/**
 * 2026-12-21 (A5) — NUMBERS AS A PERSON READS THEM, everywhere a lab shows a measured value (the inspector, the checklist, the
 * notebook, statements, the deliverable): three significant digits, never more than four, the decimal sign of the language
 * („0,0416 mA", „1,51 s"); the digits before the decimal sign are never cut. Small values of a plain unit read in its thousandths
 * or millionths („0,45 mA", not „0,00045 A").
 */

import { appLang, localeOf, type Lang } from '../../../core/i18n';

const MOST = 4;
const FORMATS = new Map<string, Intl.NumberFormat>();

function format(lang: Lang, decimals: number, group: boolean): Intl.NumberFormat {
  const key = `${lang}|${decimals}|${group}`;
  let f = FORMATS.get(key);
  if (f === undefined) { f = new Intl.NumberFormat(localeOf(lang), { maximumFractionDigits: decimals, minimumFractionDigits: 0, useGrouping: group }); FORMATS.set(key, f); }
  return f;
}

/** A number with `sig` significant digits (1–4; 3 when not said), without zeros at the end. */
export function sigText(value: number, sig = 3, lang: Lang = appLang()): string {
  if (!Number.isFinite(value)) return Number.isNaN(value) ? '–' : value > 0 ? '∞' : '−∞';
  if (value === 0) return '0';
  const n = Math.max(1, Math.min(MOST, Math.round(sig)));
  const magnitude = Math.floor(Math.log10(Math.abs(value)));
  const decimals = Math.max(0, Math.min(12, n - 1 - magnitude));
  const text = format(lang, decimals, Math.abs(value) >= 10000).format(value);
  return text.replace(/^-/, '−').replace(/^−0$/, '0');
}

/** Units that take a prefix: a small value of them reads in milli-, micro-, nano-. */
const PREFIXED: ReadonlySet<string> = new Set(['V', 'A', 'W', 'Ω', 'F', 'H', 'J', 'C', 's', 'N', 'g', 'l', 'mol', 'T', 'Pa']);

/** A value with its unit („0,45 mA", „1,51 s", „4,28 V") — `unit` '' : the number alone. */
export function quantityText(value: number, unit: string, sig = 3, lang: Lang = appLang()): string {
  let v = value;
  let u = unit.trim();
  const a = Math.abs(value);
  if (Number.isFinite(value) && a > 0 && a < 0.1 && PREFIXED.has(u)) {
    const [times, p] = a >= 1e-4 ? [1e3, 'm'] : a >= 1e-7 ? [1e6, 'µ'] : [1e9, 'n'];
    v = value * times;
    u = `${p}${u}`;
  }
  const text = sigText(v, sig, lang);
  return u === '' ? text : `${text}\u00a0${u}`;
}
