/** 2026-12-29 — times and distances in the words of a document page, from `Intl`, in the language of the page. No texts of its own. */

import { fmtDate, localeOf, type Lang } from '../../core/i18n';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const dayNo = (d: Date): number => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / (24 * HOUR));

export const clock = (d: Date, lang: Lang): string => fmtDate(d, { hour: 'numeric', minute: '2-digit' }, lang);

export const upper = (s: string, lang: Lang): string => s.charAt(0).toLocaleUpperCase(localeOf(lang)) + s.slice(1);

/** "in 25 minutes", "in 3 hours", "tomorrow", "in 8 days". `null`: now, or gone, or so far that the date says more. */
export function farOf(at: Date, now: Date, lang: Lang): string | null {
  const rel = new Intl.RelativeTimeFormat(localeOf(lang), { numeric: 'auto' });
  const ms = at.getTime() - now.getTime();
  if (ms <= 0) return null;
  if (ms < HOUR) return rel.format(Math.max(1, Math.round(ms / MINUTE)), 'minute');
  if (ms < 10 * HOUR) return rel.format(Math.round(ms / HOUR), 'hour');
  const days = dayNo(at) - dayNo(now);
  if (days === 0) return rel.format(Math.round(ms / HOUR), 'hour');
  if (days <= 60) return rel.format(days, 'day');
  return null;
}

/** The year is said only when the day is not the next one of its name: "6 January" in December needs none. */
const nearYear = (d: Date, now: Date): boolean => d.getFullYear() === now.getFullYear() || Math.abs(dayNo(d) - dayNo(now)) < 200;

/** Weekday and day. */
export const dayWords = (d: Date, now: Date, lang: Lang, short = false): string =>
  fmtDate(d, { weekday: short ? 'short' : 'long', day: 'numeric', month: short ? 'short' : 'long', ...(nearYear(d, now) ? {} : { year: 'numeric' }) }, lang);

/** When something is, in one line: "Saturday 14 March, 18:00–20:00" · "13–15 March 2027". */
export function whenWords(at: Date, end: Date | null, allDay: boolean, now: Date, lang: Lang): string {
  /* A whole day ends at the midnight after it. */
  const last = end === null ? at : allDay ? new Date(Math.max(at.getTime(), end.getTime() - 1)) : end;
  if (dayNo(last) === dayNo(at) || (!allDay && last.getTime() - at.getTime() < 12 * HOUR)) {
    const day = upper(dayWords(at, now, lang), lang);
    if (allDay) return day;
    return end === null ? `${day}, ${clock(at, lang)}` : `${day}, ${clock(at, lang)}–${clock(end, lang)}`;
  }
  const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', ...(nearYear(at, now) && nearYear(last, now) ? {} : { year: 'numeric' }) };
  const format = new Intl.DateTimeFormat(localeOf(lang), opts) as Intl.DateTimeFormat & { formatRange?: (a: Date, b: Date) => string };
  const span = format.formatRange?.(at, last) ?? `${format.format(at)} – ${format.format(last)}`;
  return allDay ? span : `${span}, ${fmtDate(at, { weekday: 'short' }, lang)} ${clock(at, lang)}`;
}

/** Is it open at this moment — from "16:00–18:00", also several on a line. `null`: the line does not say it that way. */
export function openNow(value: string, now: Date): boolean | null {
  const spans = [...value.matchAll(/(\d{1,2})(?:[:.](\d{2}))?\s*[–—-]\s*(\d{1,2})(?:[:.](\d{2}))?/g)];
  if (spans.length === 0) return null;
  const minute = now.getHours() * 60 + now.getMinutes();
  return spans.some((s) => {
    const from = Number(s[1]) * 60 + Number(s[2] ?? 0);
    const to = Number(s[3]) * 60 + Number(s[4] ?? 0);
    return minute >= from && minute < to;
  });
}
