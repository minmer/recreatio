/**
 * PLACES OF SERVICE (2026-12-23) — kind `station`: where the author served, from when to when ({ place, parish, from, to, role }).
 * A text or delivery without its own `place` gets the station of its date — shown as derived, never stored; an explicit place
 * wins (guest preaching). Pure; the timeline „Droga" is `home/` .
 */

import { str, type EntryData, type LibEntry } from '../../library/libraryKinds';
import { readPicture, type Picture } from './picture';

export interface Station {
  readonly id: string;
  readonly place: string;
  readonly parish: string;
  /** YYYY-MM-DD (a year or month alone is read as its first day). */
  readonly from: string;
  /** YYYY-MM-DD, or '' = until now. */
  readonly to: string;
  readonly role: string;
  readonly note: string;
  readonly picture: Picture | null;
}

/** "2019" → "2019-01-01", "2019-08" → "2019-08-01"; to-dates fill up to the last day ("2019" → "2019-12-31"). */
export function dayOf(date: string, end = false): string {
  const d = date.trim();
  if (/^\d{4}$/.test(d)) return end ? `${d}-12-31` : `${d}-01-01`;
  if (/^\d{4}-\d{2}$/.test(d)) return end ? `${d}-${String(new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0)).getUTCDate()).padStart(2, '0')}` : `${d}-01`;
  return d.slice(0, 10);
}

export const readStation = (e: LibEntry): Station => ({
  id: e.id, place: str(e.data, 'place').trim(), parish: str(e.data, 'parish').trim(), from: dayOf(str(e.data, 'from')), to: dayOf(str(e.data, 'to'), true),
  role: str(e.data, 'role').trim(), note: str(e.data, 'note').trim(), picture: readPicture(e.data)
});

/** All stations, the earliest first. */
export const stationsIn = (look: { all(): readonly LibEntry[] }): Station[] =>
  look.all().filter((e) => e.kind === 'station').map(readStation).sort((a, b) => (a.from || '0').localeCompare(b.from || '0') || a.place.localeCompare(b.place));

/** The station of a day: the one whose time holds it (with two, the one that began later — a new post beats the old one's open end). */
export function stationAt(date: string, stations: readonly Station[]): Station | null {
  const d = dayOf(date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  let found: Station | null = null;
  for (const s of stations) if ((s.from === '' || s.from <= d) && (s.to === '' || d <= s.to) && (found === null || s.from > found.from)) found = s;
  return found;
}

/** The name of a station in one line: "Kraków-Mistrzowice, św. Maksymiliana". */
export const stationName = (s: Station): string => [s.place, s.parish].filter((x) => x !== '').join(', ');

export interface WhereSaid {
  /** What is shown. */
  readonly place: string;
  /** Taken from the station of the date, not written on the entry. */
  readonly derived: boolean;
  readonly station: Station | null;
}

/** Where a text or delivery was said: its own place, else (for a text) its first delivery's, else the station of its date. */
export function whereOf(data: EntryData, stations: readonly Station[], fallback: { readonly place?: string; readonly date?: string } = {}): WhereSaid {
  const own = str(data, 'place').trim() || (fallback.place ?? '').trim();
  const date = str(data, 'date').trim() || (fallback.date ?? '').trim();
  if (own !== '') return { place: own, derived: false, station: stationAt(date, stations) };
  const station = stationAt(date, stations);
  return { place: station === null ? '' : station.place, derived: station !== null, station };
}

/** Stations whose times overlap (the check warns). */
export function stationOverlaps(stations: readonly Station[]): [Station, Station][] {
  const out: [Station, Station][] = [];
  for (let i = 0; i < stations.length; i += 1) {
    for (let j = i + 1; j < stations.length; j += 1) {
      const [a, b] = [stations[i]!, stations[j]!];
      const aEnd = a.to || '9999-12-31';
      const bEnd = b.to || '9999-12-31';
      if ((a.from || '0000') <= bEnd && (b.from || '0000') <= aEnd) out.push([a, b]);
    }
  }
  return out;
}
