/* i18n-ignore-file: words people write in tables and lines, no words of the app */
/**
 * A PROPOSAL FOR ONE SOURCE — from the years of its people, never more than a proposal: somebody confirms it.
 *
 * Free: author AND translator dead for more than seventy years, counted from the end of the year of death. Years nobody wrote, or that cannot be read
 * with certainty, are "to check" — the usual case, and no fault of anybody. An edition made later than that may have a new introduction, notes or
 * pictures: then the words are free and somebody should still look.
 *
 * Pure — `scripts/app-rights-check.mjs`.
 */

import { ids, personName, str, type LibEntry, type Lookup } from '../libraryKinds';
import { said, type Rights, type RightsState, type SaidBy } from './rights';

export const TERM = 70;

/* -- The years of a person, a free line ------------------------------------------------------------------------------------- */

export type Years = { readonly died: number } | { readonly alive: true } | null;

/** Words that may stand beside a year without changing what it says. Any other word, and the line is not read. */
const ABOUT = '(?:ok|około|c|ca|circa|um|przed|before|vor)\\.?';
/** "Around 1950" may be 1958. ("After 1850" may be any year: it is not read.) */
const AROUND = new RegExp(`(?:ok|około|c|ca|circa|um)\\.?\\s*\\d{3,4}\\s*(?:r\\.)?$`, 'u');
const BC = '(?:p\\.?\\s?n\\.?\\s?e\\.?|przed\\s+chr\\.?|b\\.?\\s?c\\.?(?:\\s?e\\.?)?|v\\.?\\s?chr\\.?)';
const YEAR = '(\\d{3,4})';
const DATE = `(?:\\d{1,2}[.\\s/-]\\s?(?:\\d{1,2}|[ivx]{1,4})[.\\s/-]\\s?)?(?:${ABOUT}\\s*)?${YEAR}`;
const RANGE = new RegExp(`^(?:\\*|ur\\.?|geb\\.?|b\\.|born)?\\s*${DATE}\\s*(?:r\\.)?\\s*(?:[-–—]|,)\\s*(?:†|\\+|✝|zm\\.?|gest\\.?|d\\.|died)?\\s*${DATE}\\s*(?:r\\.)?$`, 'u');
const DEATH = new RegExp(`^(?:†|\\+|✝|zm\\.?|gest\\.?|d\\.|died)\\s*${DATE}\\s*(?:r\\.)?$`, 'u');
const OPEN = new RegExp(`^(?:(?:\\*|ur\\.?|geb\\.?|b\\.|born)\\s*${DATE}\\s*(?:r\\.)?|${DATE}\\s*[-–—]\\s*)$`, 'u');
const OLD = new RegExp(`^(?:${ABOUT}\\s*)?\\d{1,4}\\s*(?:[-–—]\\s*(?:${ABOUT}\\s*)?\\d{1,4}\\s*)?${BC}$`, 'u');

/** `null`: not written, or not certain. */
export function readYears(line: string, now: number): Years {
  const around = (died: number): Years => ({ died: died + (AROUND.test(s) ? 10 : 0) });
  const s = line.trim().toLowerCase().replace(/^\((.*)\)$/u, '$1').trim();
  if (s === '') return null;
  if (OLD.test(s)) return { died: 0 };
  const range = RANGE.exec(s);
  if (range !== null) {
    const born = Number(range[1]), died = Number(range[2]);
    /* Two numbers that are no life — years of work, a slip of the pen — say nothing. */
    return died <= now && died > born && died - born <= 115 && died - born >= 10 ? around(died) : null;
  }
  const death = DEATH.exec(s);
  if (death !== null) { const died = Number(death[1]); return died <= now ? around(died) : null; }
  const open = OPEN.exec(s);
  if (open !== null) { const born = Number(open[1] ?? open[2]); return born <= now && now - born <= 115 ? { alive: true } : null; }
  return null;
}

/** From the first of January on after seventy full years. */
export const freeSince = (died: number): number => died + TERM + 1;
export const isFree = (died: number, year: number): boolean => year >= freeSince(died);

/* -- The proposal ------------------------------------------------------------------------------------------------------------- */

export interface PersonSaid { readonly id: string; readonly name: string; readonly role: 'author' | 'translator' | 'composer' | 'lyricist' | 'arranger'; readonly years: Years }
export interface Proposal {
  readonly state: RightsState;
  /** A code of `rights.why.*`. */
  readonly why: string;
  /** May it be confirmed with all the others? Otherwise somebody looks at it first. */
  readonly sure: boolean;
  readonly by: SaidBy;
  readonly people: readonly PersonSaid[];
  readonly licence?: string;
  readonly from?: string;
  readonly until?: string;
}

const ROLES = [['authors', 'author'], ['translators', 'translator'], ['composers', 'composer'], ['lyricists', 'lyricist'], ['arrangers', 'arranger']] as const;

export function peopleOf(work: LibEntry, look: Lookup, now: number, died: ReadonlyMap<string, number> = new Map()): PersonSaid[] {
  return ROLES.flatMap(([field, role]) => ids(work.data, field).map((id): PersonSaid => {
    const person = look.get(id), year = died.get(id.toLowerCase());
    /* An organisation does not die: its works are counted from the year they came out, and that is looked at by hand. */
    const years: Years = year !== undefined ? { died: year } : person === undefined || str(person.data, 'personType') === 'organization' ? null : readYears(str(person.data, 'years'), now);
    return { id, name: person === undefined ? '' : personName(person.data), role, years };
  }));
}

const yearIn = (work: LibEntry): number | null => { const m = /\b(1[4-9]\d\d|20\d\d)\b/.exec(str(work.data, 'year')); return m === null ? null : Number(m[1]); };

/** What the data says about a source. `died`: years of death somebody brought along (a table), before they are written down. */
export function propose(work: LibEntry, look: Lookup, today: Date = new Date(), died?: ReadonlyMap<string, number>): Proposal {
  const year = today.getFullYear(), people = peopleOf(work, look, year, died);
  const is = (state: RightsState, why: string, sure: boolean): Proposal => ({ state, why, sure, by: 'years', people });
  const type = str(work.data, 'workType');
  if (type === 'recording' || type === 'album') return is('unclear', 'recording', false);
  if (people.length === 0) return is('unclear', 'nobody', false);
  /* One of them is protected: then the whole is, whatever is known of the others. */
  if (people.some((p) => p.years !== null && ('alive' in p.years || !isFree(p.years.died, year)))) return is('protected', 'years', true);
  if (people.some((p) => p.years === null)) return is('unclear', 'noYears', false);
  /* A Bible or a book with a title in another language is a translation; nobody named who made it. */
  if (!people.some((p) => p.role === 'translator') && (type === 'bible' || str(work.data, 'originalTitle').trim() !== '')) return is('unclear', 'translator', false);
  if (type === 'score' || ids(work.data, 'editors').length > 0) return is('free', 'newEdition', false);
  const out = yearIn(work);
  if (out !== null && year - out < TERM + 1) return is('free', 'newEdition', false);
  return is('free', 'years', true);
}

/** The record a proposal or a choice becomes. */
export const rightsFrom = (p: Pick<Proposal, 'state' | 'why' | 'by' | 'licence' | 'from' | 'until'>): Rights => ({
  ...said(p.state, p.why, p.by), ...(p.licence === undefined ? {} : { licence: p.licence }), ...(p.from === undefined ? {} : { from: p.from }), ...(p.until === undefined ? {} : { until: p.until })
});
