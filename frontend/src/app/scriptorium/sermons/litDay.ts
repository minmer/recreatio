/**
 * DER LITURGISCHE TAG EINES KAZANIE (2026-12-20) — ein Schlüssel, der jedes Jahr derselbe ist, und wie er heisst.
 *
 * <code>
 *   ordinary-18-7        die 18. Woche im Jahreskreis, Sonntag (die Zeiten wie in `library/liturgy/calendar.ts`)
 *   12-17                ein fester Tag: der 17. Dezember, die Tage der Weihnachtszeit
 *   roman.assumption     ein Fest — die Kennung seiner Feier in der Liturgia
 * </code>
 *
 * „Alle Kazania zur 3. Adventssonntag, Lesejahr B" ist damit ein Vergleich zweier Worte. Aus einem Datum macht den Schlüssel
 * `litDayOf.ts` (mit dem Kalender der Liturgia); hier steht nur, was auch die öffentliche Seite braucht — ohne Kalender.
 */

import { appLang, fmtDate, t, tIn, type Lang } from '../../core/i18n';

export const LIT_SEASONS = ['advent', 'christmas', 'ordinary', 'lent', 'holy_week', 'triduum', 'easter_octave', 'easter'] as const;
export type LitSeason = (typeof LIT_SEASONS)[number];

/** Die Feste des Kerns, in der Ordnung des Kirchenjahrs: Kennung → wo sie stehen (Zeit, Woche, Tag) für die Reihenfolge. */
export const LIT_FEASTS: Readonly<Record<string, number>> = {
  'roman.immaculate-conception': 108, 'roman.christmas': 2000, 'roman.holy-family': 2005, 'roman.mary-mother': 2010, 'roman.epiphany': 2020, 'roman.baptism': 2030,
  'roman.joseph': 4205, 'roman.annunciation': 4206, 'roman.ascension': 8700, 'PL.queen-mary': 8305, 'roman.pentecost': 8807, 'roman.trinity': 9001, 'roman.corpus-christi': 9002,
  'roman.sacred-heart': 9003, 'roman.assumption': 9204, 'roman.all-saints': 9310, 'roman.all-souls': 9311, 'roman.christ-king': 9347
};

export type LitKey =
  | { readonly t: 'season'; readonly season: LitSeason; readonly week: number; readonly weekday: number }
  | { readonly t: 'fixed'; readonly month: number; readonly day: number }
  | { readonly t: 'feast'; readonly id: string };

/** Einen Schlüssel lesen — `null`: keiner. Ein Fest, das hier keinen Namen hat, ist eine eigene Feier der Liturgia. */
export function readLitKey(raw: string): LitKey | null {
  const key = raw.trim();
  const season = /^([a-z_]+)-(\d{1,2})-([1-7])$/.exec(key);
  if (season !== null && (LIT_SEASONS as readonly string[]).includes(season[1]!)) return { t: 'season', season: season[1] as LitSeason, week: Number(season[2]), weekday: Number(season[3]) };
  const fixed = /^(\d{2})-(\d{2})$/.exec(key);
  if (fixed !== null && Number(fixed[1]) >= 1 && Number(fixed[1]) <= 12 && Number(fixed[2]) >= 1 && Number(fixed[2]) <= 31) return { t: 'fixed', month: Number(fixed[1]), day: Number(fixed[2]) };
  return /^[A-Za-z][\w-]*\.[\w.-]+$/.test(key) ? { t: 'feast', id: key } : null;
}

const ROMAN: readonly [number, string][] = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
function roman(n: number): string {
  let rest = n;
  let out = '';
  for (const [value, sign] of ROMAN) while (rest >= value) { out += sign; rest -= value; }
  return out;
}

/** Die Zahl eines Sonntags, wie man sie sagt: „3rd“, „3.“, „III“. */
function numberOf(week: number, lang: Lang): string {
  if (lang === 'pl') return roman(week);
  if (lang === 'de') return `${week}.`;
  const tail = week % 100 >= 11 && week % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][week % 10] ?? 'th');
  return `${week}${tail}`;
}

/** Montag … Sonntag in der Sprache der Anwendung (der 1. Januar 2024 ist ein Montag). */
const weekdayName = (weekday: number, lang?: Lang): string => fmtDate(new Date(2024, 0, weekday), { weekday: 'long' }, lang);
const say = (key: string, vars: Record<string, string | number>, lang?: Lang): string => (lang === undefined ? t(key, vars) : tIn(lang, key, vars));

/** Wie der Tag heisst: „XVIII Niedziela zwykła", „3rd Sunday of Advent". `known`: der Name einer eigenen Feier. */
export function litDayName(raw: string, known = '', lang?: Lang): string {
  const key = readLitKey(raw);
  if (key === null) return known || raw;
  if (key.t === 'fixed') {
    const date = fmtDate(new Date(2000, key.month - 1, key.day), { day: 'numeric', month: 'long' }, lang);
    const season = litSeasonOf(raw);
    return season === 'advent' || season === 'christmas' ? say(`sermons.days.${season}Fixed`, { date }, lang) : date;
  }
  if (key.t === 'feast') return LIT_FEASTS[key.id] === undefined ? known || key.id : say(`sermons.feasts.${key.id.replace('.', '_')}`, {}, lang);
  const { season, week, weekday } = key;
  const vars = { no: numberOf(week, lang ?? appLang()), weekday: weekdayName(weekday, lang) };
  if (season === 'holy_week') return say(weekday === 7 ? 'sermons.days.palm' : 'sermons.days.holyWeek', vars, lang);
  if (season === 'triduum') return say(`sermons.days.triduum${weekday}`, vars, lang);
  if (season === 'easter_octave') return say(weekday === 7 ? (week === 1 ? 'sermons.days.easterDay' : 'sermons.days.mercy') : 'sermons.days.easterOctave', vars, lang);
  if (season === 'lent' && week === 0) return say(weekday === 3 ? 'sermons.days.ash' : 'sermons.days.afterAsh', vars, lang);
  return say(`sermons.days.${season}${weekday === 7 ? 'Sunday' : 'Weekday'}`, vars, lang);
}

const SEASON_AT: Readonly<Record<LitSeason, number>> = { advent: 0, christmas: 2000, ordinary: 3000, lent: 4000, holy_week: 5000, triduum: 6000, easter_octave: 7000, easter: 8000 };

/** Wo der Tag im Kirchenjahr steht — eine Zahl zum Ordnen; Unbekanntes ans Ende. */
export function litOrder(raw: string): number {
  const key = readLitKey(raw);
  if (key === null) return 99999;
  if (key.t === 'feast') return LIT_FEASTS[key.id] ?? 99000;
  if (key.t === 'fixed') return key.month === 12 ? (key.day < 25 ? 400 + key.day : 2000 + key.day - 25) : key.month === 1 ? 2010 + key.day : 9100 + key.month * 10 + key.day / 10;
  /* Sonntag beginnt die Woche. Die Zeit im Jahreskreis nach Pfingsten steht nach Ostern. */
  const base = key.season === 'ordinary' && key.week >= 10 ? 9020 : SEASON_AT[key.season];
  return base + key.week * 10 + (key.weekday % 7);
}

/** Der Abschnitt, unter dem der Tag in einer Liste steht. */
export function litSeasonOf(raw: string): LitSeason | 'feast' | '' {
  const key = readLitKey(raw);
  if (key === null) return '';
  if (key.t === 'season') return key.season === 'easter_octave' ? 'easter' : key.season;
  if (key.t === 'fixed') return key.month === 12 && key.day < 25 ? 'advent' : key.month === 12 || key.month === 1 ? 'christmas' : 'feast';
  return 'feast';
}

/** Die Tage zur Wahl: jeder Sonntag des Jahres, die Karwoche, die Feste — in der Ordnung des Kirchenjahrs. */
export function litDayChoices(): string[] {
  const out: string[] = [];
  for (let w = 1; w <= 4; w += 1) out.push(`advent-${w}-7`);
  for (let w = 2; w <= 33; w += 1) out.push(`ordinary-${w}-7`);
  out.push('lent-0-3');
  for (let w = 1; w <= 5; w += 1) out.push(`lent-${w}-7`);
  out.push('holy_week-6-7', 'triduum-6-4', 'triduum-6-5', 'triduum-6-6', 'easter_octave-1-7', 'easter_octave-2-7');
  for (let w = 3; w <= 6; w += 1) out.push(`easter-${w}-7`);
  out.push(...Object.keys(LIT_FEASTS));
  return out.sort((a, b) => litOrder(a) - litOrder(b));
}

export const LIT_SUNDAY = new Set(['A', 'B', 'C']);
/** Das Lesejahr, das an diesem Tag gilt: an Sonntagen und Festen A–C, werktags I/II. */
export const usesSundayCycle = (raw: string): boolean => {
  const key = readLitKey(raw);
  return key === null || key.t === 'feast' || (key.t === 'season' && key.weekday === 7);
};
