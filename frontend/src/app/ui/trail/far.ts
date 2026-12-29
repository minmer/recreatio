/** 2026-12-29 — how far off something is, in the words of the language: "in 50 minutes", "tomorrow", "in 8 days". Days count by the calendar, not by 24 hours. */

const MINUTE = 60_000;

const dayOf = (at: Date): number => Date.UTC(at.getFullYear(), at.getMonth(), at.getDate()) / 86_400_000;

export function farWords(to: Date, now: Date, locale: string, allDay = false): string {
  const words = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const days = dayOf(to) - dayOf(now);
  if (allDay || days !== 0) {
    if (Math.abs(days) < 14) return words.format(days, 'day');
    return Math.abs(days) < 60 ? words.format(Math.round(days / 7), 'week') : words.format(Math.round(days / 30.4), 'month');
  }
  const minutes = Math.round((to.getTime() - now.getTime()) / MINUTE);
  return Math.abs(minutes) < 90 ? words.format(minutes, 'minute') : words.format(Math.round(minutes / 60), 'hour');
}
