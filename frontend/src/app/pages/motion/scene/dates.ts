/**
 * DATES OF DERIVATIONS (scene module) — used by the rules of a kit (`rules.ts`), by the functions `addmonths`,
 * `adddays`, `dayno`, `sameday` of the drawing language (`expr.ts`) and by date fields the learner writes into.
 *
 * ISO 'YYYY-MM-DD' (year 1–4 digits or negative; written back with 4 digits, '0029-12-25') or, for a day of the year
 * without a year, 'MM-DD' ('03-25'). Calendar arithmetic is the proleptic Gregorian calendar, integers only (no JS
 * Date: it maps years 0–99 to 1900–1999). addMonths keeps the day and clamps at the month end (Jan 31 + 1 month =
 * Feb 28, or 29 in a leap year; a date without a year counts in a common year and stays without a year).
 * There is no Julian ↔ Gregorian conversion: month arithmetic on a Julian date gives the same day of month, so
 * derivations like "6 April + 9 months = 6 January" hold in either calendar (only Feb 29 may differ).
 * Invalid dates give '' (addMonths, addDays) or NaN (compareDates, dayNumber).
 */

import MONTHS from './months.json';

export interface CivilDate { y: number; m: number; d: number; }

/** The year a date without a year is counted in (a common year). */
const PLAIN_YEAR = 2001;

export const isLeapYear = (y: number): boolean => ((y % 4) + 4) % 4 === 0 && (y % 100 !== 0 || ((y % 400) + 400) % 400 === 0);
export const daysInMonth = (y: number, m: number): number => (m === 2 ? (isLeapYear(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31);

const YEARLESS = /^(\d{2})-(\d{2})$/;
const pad = (n: number): string => String(n).padStart(2, '0');

/** Is it a day of the year without a year ('03-25')? */
export const isYearless = (s: string): boolean => YEARLESS.test(s.trim()) && parseDate(s) !== null;

export function parseDate(s: string): CivilDate | null {
  const text = typeof s === 'string' ? s.trim() : '';
  const short = YEARLESS.exec(text);
  const hit = short === null ? /^(-?\d{1,6})-(\d{1,2})-(\d{1,2})$/.exec(text) : null;
  if (hit === null && short === null) return null;
  const y = short === null ? Number(hit![1]) : PLAIN_YEAR;
  const m = Number(short === null ? hit![2] : short[1]);
  const d = Number(short === null ? hit![3] : short[2]);
  if (m < 1 || m > 12 || d < 1 || d > (short === null ? daysInMonth(y, m) : m === 2 ? 29 : daysInMonth(y, m))) return null;
  return { y, m, d };
}

export function formatDate({ y, m, d }: CivilDate): string {
  const year = `${y < 0 ? '-' : ''}${String(Math.abs(y)).padStart(4, '0')}`;
  return `${year}-${pad(m)}-${pad(d)}`;
}

/** Days since 1970-01-01 (H. Hinnant's days_from_civil). NaN for an invalid date. */
export function dayNumber(iso: string): number {
  const c = parseDate(iso);
  if (c === null) return NaN;
  const y = c.m <= 2 ? c.y - 1 : c.y;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (c.m + (c.m > 2 ? -3 : 9)) + 2) / 5) + c.d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function civilOf(n: number): CivilDate {
  const z = Math.trunc(n) + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d };
}

export const fromDayNumber = (n: number): string => (Number.isFinite(n) ? formatDate(civilOf(n)) : '');

/** A result written the way its start was: with a year, or only month and day. */
const like = (start: string, c: CivilDate): string => (isYearless(start) ? `${pad(c.m)}-${pad(c.d)}` : formatDate(c));

/** '0029-03-25' + 9 → '0029-12-25', '03-25' + 9 → '12-25'; the day clamps at the month end. '' for an invalid date. */
export function addMonths(date: string, months: number): string {
  const c = parseDate(date);
  if (c === null || !Number.isFinite(months)) return '';
  const total = c.y * 12 + (c.m - 1) + Math.trunc(months);
  const y = Math.floor(total / 12);
  const m = total - y * 12 + 1;
  return like(date, { y, m, d: Math.min(c.d, daysInMonth(isYearless(date) ? PLAIN_YEAR : y, m)) });
}

export const addYears = (isoDate: string, years: number): string => addMonths(isoDate, 12 * Math.trunc(years));

export function addDays(date: string, days: number): string {
  const n = dayNumber(date);
  return Number.isNaN(n) || !Number.isFinite(days) ? '' : like(date, civilOf(n + Math.trunc(days)));
}

/** −1, 0, 1 — or NaN when either date is invalid. */
export function compareDates(a: string, b: string): number {
  const x = dayNumber(a), y = dayNumber(b);
  return Number.isNaN(x) || Number.isNaN(y) ? NaN : Math.sign(x - y);
}

/** The same day of the year (month and day), whatever the year. */
export function sameDay(a: string, b: string): boolean {
  const x = parseDate(a), y = parseDate(b);
  return x !== null && y !== null && x.m === y.m && x.d === y.d;
}

/* -- a date as a person writes it ----------------------------------------------------------------------------------- */

const fold = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/ß/g, 'ss'); // i18n-ignore: letters, not words
const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];

/** A month as it is written: a number, a Roman number, a name in Polish, German or English (also its first three letters). 0: none. */
function monthOf(word: string): number {
  const w = fold(word).replace(/\.$/, '');
  if (/^\d{1,2}$/.test(w)) return Number(w) >= 1 && Number(w) <= 12 ? Number(w) : 0;
  const r = ROMAN.indexOf(w);
  if (r >= 0) return r + 1;
  for (const names of Object.values(MONTHS) as string[][][]) {
    const i = names.findIndex((forms) => forms.some((f) => fold(f) === w || (w.length >= 3 && fold(f).startsWith(w))));
    if (i >= 0) return i + 1;
  }
  return 0;
}

/**
 * WHAT SOMEBODY WROTE AS A DATE: „25 marca", „25. März 30", „March 25", „25.03", „25 III", „25/3/0030", „0030-03-25" →
 * 'MM-DD' or, with a year, 'YYYY-MM-DD'. '' when it is no date.
 */
export function readDate(written: string): string {
  const s = written.trim().replace(/\s+/g, ' ');
  if (s === '') return '';
  if (parseDate(s) !== null) return isYearless(s) ? s : formatDate(parseDate(s)!);
  const parts = s.replace(/[,]/g, ' ').split(/[\s./-]+/).filter((p) => p !== '' && !/^(r|rok|roku|n|e|ne|ad|a|d|the|of|am|den|anno)$/i.test(p)).map((p) => p.replace(/(st|nd|rd|th)$/i, (x, _y, at: number) => (at > 0 && /\d/.test(p[0] ?? '') ? '' : x)));
  if (parts.length < 2 || parts.length > 3) return '';
  const dayFirst = /^\d+$/.test(parts[0]!);
  const d = Number(dayFirst ? parts[0] : parts[1]);
  const m = monthOf(dayFirst ? parts[1]! : parts[0]!);
  if (!Number.isInteger(d) || m === 0) return '';
  const year = parts[2];
  if (year !== undefined && !/^\d{1,4}$/.test(year)) return '';
  const out = year === undefined ? `${pad(m)}-${pad(d)}` : formatDate({ y: Number(year), m, d });
  return parseDate(out) === null ? '' : out;
}
