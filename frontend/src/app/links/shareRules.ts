/**
 * Pure — THE RULES OF THE ONE DIALOG FOR LINKS (documentation/recreatio, plan no. 4). First for whom a link is; from that follow how long it
 * works, for how many, and whether somebody lets each person in by name. Every place that makes a link takes its beginning from here, and
 * `scripts/app-links-dialog-check.mjs` checks the table.
 *
 *   one     one person                    30 days, once
 *   few     a family or a few people      end of the school year, 5 people
 *   group   people the leader knows       a day the leader names (begins with the end of the school year), a year at most
 *   all     everybody who gets it         letting in by name where that is possible: the address opens nothing by itself and has no end;
 *                                         elsewhere reading only, for a year
 *
 *   own     one person in a community      a year, on all their devices (`ownTerms`); made many at a time, changed in the plan of changes
 *
 * What a link says about people counts those who take it into their account; without an account it opens wherever it was sent, until it
 * ends. The texts say so.
 */

import { schoolYear } from '../areas/schoolYear';
import { fmtDate, type T } from '../core/i18n';
import type { LinkLevel, LinkRow } from './linkAccess';

export type ForWhom = 'one' | 'few' | 'group' | 'all';
export const FOR_WHOM: readonly ForWhom[] = ['one', 'few', 'group', 'all'];

export interface LinkTerms {
  readonly days: number;
  /** How many people may take it into their account; `null`: no limit. */
  readonly uses: number | null;
  /** The address only leads to the entrance; whoever leads the group lets each person in. */
  readonly byName: boolean;
}

export interface TermsCase {
  readonly whom: ForWhom;
  readonly level: LinkLevel;
  /** Here people can ask to be let in. */
  readonly mayAsk?: boolean;
  /** What a template of a group names as the longest time for this position. */
  readonly most?: number;
  readonly today?: Date;
}

export const MONTH = 30;
export const YEAR = 365;
/** "Until you end it": the longest the service keeps a link (`Roles.CheckInvite`). */
export const NO_END = 3650;
export const FEW = 5;
export const MOST_PEOPLE = 1000;
/** With less than this left of a school year a new link is for the next one. */
const LEFT_AT_LEAST = 60;
const DAY = 86_400_000;

const noon = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime();
const dayAt = (text: string): Date => new Date(`${text}T12:00:00`);

/** Days from today to a day of the calendar (`2027-06-25`). */
export const daysUntil = (day: string, today: Date = new Date()): number => Math.round((noon(dayAt(day)) - noon(today)) / DAY);

/** The moment a link made now ends: the service counts whole days from now. */
export const endOf = (days: number, today: Date = new Date()): Date => new Date(today.getTime() + days * DAY);

/** The same as a value of a date field. */
export function endDay(days: number, today: Date = new Date()): string {
  const d = endOf(days, today);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** To the end of the school year, or of the next one when this one is nearly over; a year at most. */
export function schoolYearDays(today: Date = new Date()): number {
  const now = daysUntil(schoolYear(today).until, today);
  if (now >= LEFT_AT_LEAST) return Math.min(YEAR, now);
  const next = new Date(today.getFullYear(), 8, 1);
  return Math.min(YEAR, daysUntil(schoolYear(next).until, today));
}

/** Who can be chosen: a link that lets somebody lead is never one for everybody. */
export const whomsFor = (level: LinkLevel): readonly ForWhom[] => (level === 'admin' ? FOR_WHOM.filter((w) => w !== 'all') : FOR_WHOM);

/** The longest a link of this kind may work. */
export const mostDays = ({ whom, level }: Pick<TermsCase, 'whom' | 'level'>): number => (whom === 'all' && level === 'read' ? NO_END : YEAR);

/** What a choice begins with. */
export function termsFor(c: TermsCase): LinkTerms {
  const year = schoolYearDays(c.today);
  switch (c.whom) {
    case 'one': return { days: MONTH, uses: 1, byName: false };
    case 'few': return { days: year, uses: FEW, byName: false };
    case 'group': return { days: Math.min(year, Math.max(1, c.most ?? YEAR)), uses: null, byName: false };
    case 'all': return { days: YEAR, uses: null, byName: c.mayAsk === true };
  }
}

/** The link of one person in a community: their own way in, on all their devices; it is made anew when what they do changes. */
export const ownTerms = (): LinkTerms => ({ days: YEAR, uses: null, byName: false });

/** What was changed, kept within what is possible. */
export function fitTerms(terms: LinkTerms, c: TermsCase): LinkTerms {
  const whole = (n: number, least: number, most: number) => Math.min(most, Math.max(least, Number.isFinite(n) ? Math.round(n) : least));
  return {
    days: whole(terms.days, 1, mostDays(c)),
    uses: terms.uses === null ? null : whole(terms.uses, 1, MOST_PEOPLE),
    byName: terms.byName && c.mayAsk === true
  };
}

/** What `createLink` takes. */
export const termsBody = (terms: LinkTerms): { once: boolean; maxUses: number | null; expiresDays: number } =>
  ({ once: terms.uses === 1, maxUses: terms.uses, expiresDays: terms.days });

/* -- In words ------------------------------------------------------------------------------------------------ */

/** "until 29 January 2027" or "until you end it" — inside a sentence. */
export const untilWords = (t: T, days: number, today: Date = new Date()): string => (days >= NO_END ? t('links.make.untilEnded')
  : t('links.make.untilDay', { date: fmtDate(endOf(days, today), { day: 'numeric', month: 'long', year: 'numeric' }, t.lang) }));

/** One sentence: what will happen. */
export function termsWords(t: T, terms: LinkTerms, level: LinkLevel, today: Date = new Date()): string {
  if (terms.byName) return t('links.make.says.byName');
  const until = untilWords(t, terms.days, today);
  if (terms.uses === null) return t(`links.make.says.many.${level}`, { until });
  return terms.uses === 1 ? t(`links.make.says.one.${level}`, { until }) : t(`links.make.says.some.${level}`, { until, count: terms.uses });
}

/** For whom a link of the list was made, as far as the link itself tells. */
export const rowWhom = (row: Pick<LinkRow, 'maxUses'>): 'one' | 'some' | 'many' => (row.maxUses === 1 ? 'one' : row.maxUses === null ? 'many' : 'some');

/** A link of the list that was made without an end. */
export const rowNoEnd = (row: Pick<LinkRow, 'createdAt' | 'expiresAt'>): boolean => Date.parse(row.expiresAt) - Date.parse(row.createdAt) >= (NO_END - 1) * DAY;

/* -- As whom somebody comes in -------------------------------------------------------------------------------- */

interface Reach { readonly roleId: string; readonly leads: boolean; readonly areas: readonly { readonly areaId: string; readonly capability: string }[] }

/**
 * The ones that open exactly these groups at exactly this level, those that open nothing else first. `own`: how many of them open nothing
 * else; such a one is chosen by itself only when there is no second.
 */
export function comersFor<R extends Reach>(roles: readonly R[], areaIds: readonly string[], level: LinkLevel): { readonly list: readonly R[]; readonly own: number } {
  const wanted = new Set(areaIds.map((id) => id.toLowerCase()));
  const fits = roles.filter((r) => r.leads && [...wanted].every((id) => r.areas.some((a) => a.areaId.toLowerCase() === id && a.capability === level))
    && r.areas.every((a) => !wanted.has(a.areaId.toLowerCase()) || a.capability === level));
  const own = fits.filter((r) => r.areas.every((a) => wanted.has(a.areaId.toLowerCase())));
  return { list: [...own, ...fits.filter((r) => !own.includes(r))], own: own.length };
}
