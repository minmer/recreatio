/**
 * FETCHING — THE PRAYER OF THE HOURS ELSEWHERE: is there a link, or a text to fetch, for this day and this hour? For the forms of the breviary. Which
 * office is prayed (of the day, of a saint) is decided by the person: the link leads to the day, where the website offers the choice. A text is only
 * fetched for the days the website leaves open, only by whom the source is allowed for, and only parts that match safely; otherwise the whole hour is
 * a link. It is never printed, never kept, never shown to a room.
 *
 * Pure but for `fetchOffice`. Check: `scripts/app-fetch-check.mjs`.
 */
import { formsIn } from '../passage/stream';
import { vulgatePsalm } from './plan';
import { partsOf, type OfficePart } from './recognise';
import { askPage, type Wire } from './request';
import { fillAddress, type Template } from './template';

/** Our names of the hours; the template says how the website writes them. */
export const OFFICE_HOURS = ['invitatory', 'readings', 'lauds', 'terce', 'sext', 'none', 'vespers', 'compline'] as const;
export type OfficeHour = (typeof OFFICE_HOURS)[number];
export interface OfficeAsk { /** The operator of the service: whom "only me" means. */ readonly me: boolean; /** Which office of the day, as the website marks it in its addresses; the person chose it there. */ readonly office?: string; readonly /** `2026-12-31` */ date: string; readonly hour: OfficeHour; readonly today: string }
export interface OfficeThere {
  readonly key: string;
  readonly name: string;
  readonly edition: string;
  /** The day on the website: there the person chooses the office and the hour. */
  readonly link: string;
  /** The text can be fetched when this device can; `closed`: the website does not leave this day open. */
  readonly text: 'fetch' | 'closed' | 'no';
  readonly print: false;
  readonly live: false;
}

const DAY = /^(\d{4})-(\d\d)-(\d\d)$/, ROMANS = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];
const real = (iso: string): boolean => { const m = DAY.exec(iso); if (m === null) return false; const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))); return d.toISOString().slice(0, 10) === iso; };
const months = (iso: string): number => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7));

/** The month of today, and the next one from so many days before it begins. */
export function officeOpen(date: string, today: string, nextFrom: number): boolean {
  if (!real(date) || !real(today)) return false;
  const ahead = months(date) - months(today);
  if (ahead === 0) return true;
  if (ahead !== 1 || nextFrom === 0) return false;
  const last = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).getUTCDate();
  return last - Number(today.slice(8, 10)) + 1 <= nextFrom;
}
/** The mark of the office is one letter, or nothing on a day with only one. */
const withOffice = (pattern: string, office = ''): string => pattern.replace('{office}', /^[a-z]?$/.test(office) ? office : '');
function valuesOf(t: Template, date: string, hour: OfficeHour): Record<string, string> {
  const m = DAY.exec(date)!;
  return { yyyy: m[1]!, yy: m[1]!.slice(2), mm: m[2]!, dd: m[3]!, roman: ROMANS[Number(m[2]) - 1]!, ...(t.hours[hour] === undefined ? {} : { hour: t.hours[hour]! }) };
}

/** `null`: this source has no such prayer. */
export function officeFor(t: Template, ask: OfficeAsk): OfficeThere | null {
  if (t.of !== 'office' || !real(ask.date)) return null;
  const link = fillAddress(withOffice(t.link), valuesOf(t, ask.date, ask.hour), t.site, t.blank);
  if (link === null) return null;
  const may = t.read !== undefined && (t.use === 'allowed' || (t.use === 'me' && ask.me)) && t.checked?.ok !== false && t.hours[ask.hour] !== undefined;
  return { key: t.key, name: t.name, edition: t.edition, link, text: !may ? 'no' : officeOpen(ask.date, ask.today, t.nextFrom) ? 'fetch' : 'closed', print: false, live: false };
}

/** What the form itself has: the psalms it prays, in their order, in the usual (Hebrew) counting; canticles as they are called. */
export interface OfficeForm { readonly psalms: readonly number[] }
const numbersOf = (parts: readonly OfficePart[]): number[] => {
  const all = parts.flatMap((p) => { const m = p.psalm === undefined ? null : /\d{1,3}/.exec(p.psalm); return m === null || !/^psalm/i.test(p.psalm!) ? [] : [Number(m[0])]; });
  /* the parts of one long psalm are one psalm */
  return all.filter((n, i) => n !== all[i - 1]);
};
/** Is this the same prayer? Every psalm, in the same order. Without psalms to compare, nobody can say so. */
export function officeMatches(t: Template, parts: readonly OfficePart[], form: OfficeForm): boolean {
  const there = numbersOf(parts), own = form.psalms.map((n) => (t.psalms === 'vulgate' ? vulgatePsalm(n) : n)).filter((n, i, all) => n !== all[i - 1]);
  return own.length > 0 && !own.includes(null) && there.length === own.length && there.every((n, i) => n === own[i]);
}

export type OfficeGot = { readonly ok: true; readonly parts: readonly OfficePart[]; readonly link: string } | { readonly ok: false; readonly link: string; /** The website did not answer · gave another page than this hour · prays other psalms · the source or the day is not open. */ readonly why: 'net' | 'page' | 'psalms' | 'closed' };
/** The text of the hour, in parts, where all of it matches the form; else only its link. Lives with whoever asked and nowhere else. */
export async function fetchOffice(t: Template, ask: OfficeAsk, form: OfficeForm, wire: Wire, signal?: AbortSignal): Promise<OfficeGot | null> {
  const there = officeFor(t, ask);
  if (there === null) return null;
  const only = (why: 'net' | 'page' | 'psalms' | 'closed') => ({ ok: false as const, link: there.link, why });
  if (there.text !== 'fetch' || t.read === undefined) return only('closed');
  const values = valuesOf(t, ask.date, ask.hour), url = fillAddress(withOffice(t.read.url, ask.office), values, t.site, t.blank);
  if (url === null) return only('closed');
  const page = await askPage(wire, url, t.site, t.read, signal);
  if (!page.ok) return only(['net', 'slow', 'device'].includes(page.why) ? 'net' : 'page');
  const got = partsOf(page.text, t.read, values);
  if (!got.ok || !got.got.every((p) => formsIn(p.lines.join(' ')).length > 0)) return only('page');
  return officeMatches(t, got.got, form) ? { ok: true, parts: got.got, link: there.link } : only('psalms');
}
