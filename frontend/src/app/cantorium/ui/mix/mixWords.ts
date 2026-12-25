/**
 * 2026-12-25 — THE MIXER'S NUMBERS IN WORDS: decibels, hertz, milliseconds, percent, ratios, pan positions, LUFS and times, in the
 * reader's language (`fmtNumber`, units from `cantoriumMix.unit.*`). Pure (takes the `t` of the caller).
 */

import { fmtNumber, type T } from '../../../core/i18n';

const num = (t: T, v: number, digits: number): string => fmtNumber(v, { minimumFractionDigits: digits, maximumFractionDigits: digits }, t.lang);

/** −3.0 dB (a sign always; −∞ below −119). */
export function dbText(t: T, v: number, digits = 1): string {
  if (!Number.isFinite(v) || v <= -119) return t('cantoriumMix.unit.dbOff');
  const s = num(t, Math.abs(v), digits);
  return t('cantoriumMix.unit.db', { value: v > 0 ? `+${s}` : v < 0 ? `−${s}` : s });
}

/** A reduction, always shown as a cut: 6 dB → −6.0 dB. */
export const cutText = (t: T, v: number): string => dbText(t, -Math.abs(v));

export const hzText = (t: T, v: number): string => (v >= 1000 ? t('cantoriumMix.unit.khz', { value: num(t, v / 1000, 1) }) : t('cantoriumMix.unit.hz', { value: num(t, v, 0) }));
export const msText = (t: T, v: number): string => t('cantoriumMix.unit.ms', { value: num(t, v, v < 10 ? 1 : 0) });
export const pctText = (t: T, v01: number): string => t('cantoriumMix.unit.pct', { value: num(t, v01 * 100, 0) });
export const ratioText = (t: T, v: number): string => t('cantoriumMix.unit.ratio', { value: num(t, v, 1) });
export const lufsText = (t: T, v: number): string => (Number.isFinite(v) ? t('cantoriumMix.unit.lufs', { value: num(t, v, 1).replace('-', '−') }) : t('cantoriumMix.unit.lufsNone'));
export const dbtpText = (t: T, v: number): string => (Number.isFinite(v) ? t('cantoriumMix.unit.dbtp', { value: num(t, v, 1).replace('-', '−') }) : t('cantoriumMix.unit.lufsNone'));
export const luText = (t: T, v: number): string => t('cantoriumMix.unit.lu', { value: num(t, v, 1) });
export const plainText = (t: T, v: number, digits = 2): string => num(t, v, digits);

/** L 30 · C · R 30. */
export function panText(t: T, pan: number): string {
  const p = Math.round(pan * 100);
  if (p === 0) return t('cantoriumMix.pan.center');
  return t(p < 0 ? 'cantoriumMix.pan.left' : 'cantoriumMix.pan.right', { value: Math.abs(p) });
}

/** m:ss.d */
export function timeText(seconds: number): string {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest < 10 ? '0' : ''}${rest.toFixed(1)}`;
}
