/**
 * RIGHTS (`rights`) — ONE RECORD BESIDE EACH THING: a work, a source text, a liturgy edition or text, a recording, a score, one part of a text, one
 * picture or file. It says whether the thing is free, why, and what may be done with it. The thing itself never gets a new field: an older app goes on
 * reading it as before.
 *
 * <code>
 *   { of: "<entry>", item?: "<part, picture or file>", state, why?, licence?, from?, for?, until?, uses?, by, on, run?, before? }
 * </code>
 *
 * The id of a record follows from what it speaks about (`rightsId`), so a thing cannot have two. A part of a book may have a record of its own: a free
 * novel with a protected introduction. What nobody said is not guessed here but translated from what the older fields say (`old.ts`), and where nothing
 * says anything it is "unclear". What the records mean for a person is decided in one place, `decide.ts`.
 *
 * Pure — `scripts/app-rights-check.mjs`.
 */

import { ids, str, type EntryData, type LibEntry } from '../libraryKinds';
import { RIGHTS_KIND } from './kind';

export { RIGHTS_KIND } from './kind';

/** From the one that allows most to the one that allows least; `permission` and `licence` allow what was said. */
export const STATES = ['free', 'own', 'licence', 'permission', 'unclear', 'protected'] as const;
export type RightsState = (typeof STATES)[number];
/** What may be done with the whole text: read it, show it live, print it, give it to a class, to everybody, to an assistant. */
export const USES = ['read', 'live', 'print', 'class', 'public', 'assistant'] as const;
export type Use = (typeof USES)[number];
/** Who said it: a person at this thing, the list on the page "Rights", a table, the years of death, or an older field. */
export const SAID_BY = ['hand', 'list', 'table', 'years', 'old'] as const;
export type SaidBy = (typeof SAID_BY)[number];

/** What is known about a thing. `why` is a code of `rights.why.*` or words somebody wrote. */
export interface Rights {
  readonly state: RightsState;
  readonly uses: ReadonlySet<Use>;
  readonly why: string;
  readonly licence?: string;
  readonly from?: string;
  readonly until?: string;
  readonly by: SaidBy;
}

const isState = (v: unknown): v is RightsState => STATES.includes(v as RightsState);
const isUse = (v: unknown): v is Use => USES.includes(v as Use);

/** For a stranger's eyes as good as protected. */
export const closed = (state: RightsState): boolean => state === 'protected' || state === 'unclear';

/** What a state allows when nothing else is said. */
export function usesOf(state: RightsState): Use[] {
  switch (state) {
    case 'free': case 'licence': return [...USES];
    /* My own words: with whom I share them I say myself. */
    case 'own': return ['read', 'live', 'print', 'class'];
    default: return ['read'];
  }
}

/** A state with what it allows by itself. */
export const said = (state: RightsState, why: string, by: SaidBy = 'old'): Rights => ({ state, uses: new Set(usesOf(state)), why, by });

/**
 * What a state can never allow, whatever is ticked: a text that is protected, or of which nobody knows, goes to no class and not to everybody. Whoever has a
 * yes for that has a permission and says so.
 */
const NEVER: Readonly<Record<RightsState, readonly Use[]>> = { free: [], own: [], licence: [], permission: [], unclear: ['class', 'public'], protected: ['class', 'public'] };

export const usable = (state: RightsState, use: Use): boolean => !NEVER[state].includes(use);
const cut = (state: RightsState, uses: Iterable<Use>): ReadonlySet<Use> => new Set([...uses].filter((u) => usable(state, u)));

/* -- The record --------------------------------------------------------------------------------------------------------- */

/** 128 bits out of a text, always the same: four rounds of a well-known mixing (FNV-1a with a final spread). Not a secret, only a name. */
function mix(text: string): string {
  let out = '';
  for (let round = 0; round < 4; round += 1) {
    let h = (0x811c9dc5 ^ Math.imul(round + 1, 0x9e3779b1)) >>> 0;
    for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b) >>> 0; h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0; h ^= h >>> 16;
    out += (h >>> 0).toString(16).padStart(8, '0');
  }
  return out;
}

/** The id of the record about a thing. Two devices that speak about the same thing write the same record, never two. */
export function rightsId(entry: string, item = ''): string {
  const h = mix(`recreatio.rights|${entry.toLowerCase()}|${item.toLowerCase()}`);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** The last day still counts, by the clock of the one who said it: the end of that day. */
export const untilTime = (day: string | undefined): string | null => (day === undefined || !DAY.test(day) ? null : new Date(`${day}T23:59:59`).toISOString());
const over = (day: string | undefined, now: Date): boolean => { const at = untilTime(day); return at !== null && Date.parse(at) < now.getTime(); };

/** What a record says; `null`: it is none, or its state cannot be read. A permission that has ended is protected. */
export function readRights(data: EntryData, now: Date = new Date()): Rights | null {
  const said = str(data, 'state');
  if (!isState(said)) return null;
  const until = str(data, 'until').trim();
  const ended = (said === 'permission' || said === 'licence') && over(until, now);
  const state: RightsState = ended ? 'protected' : said;
  const given = Array.isArray(data.uses) ? data.uses.filter(isUse) : null;
  /* What a permission allowed is over with it, only reading for oneself stays. */
  const uses = cut(state, ended || given === null ? usesOf(state) : given);
  const by = str(data, 'by');
  const word = (key: string): string | undefined => { const v = str(data, key).trim(); return v === '' ? undefined : v; };
  return {
    state, uses, why: ended ? 'ended' : word('why') ?? '', by: SAID_BY.includes(by as SaidBy) ? by as SaidBy : 'hand',
    ...(word('licence') === undefined ? {} : { licence: word('licence')! }), ...(word('from') === undefined ? {} : { from: word('from')! }),
    ...(DAY.test(until) ? { until } : {})
  };
}

export const UNCLEAR: Rights = { state: 'unclear', uses: new Set(['read']), why: 'nothing', by: 'old' };

/** Of two the stricter: the state that allows less, and only what both allow. */
export function stricter(a: Rights, b: Rights): Rights {
  const [first, second] = STATES.indexOf(b.state) > STATES.indexOf(a.state) ? [b, a] : [a, b];
  const until = [a.until, b.until].filter((d): d is string => d !== undefined).sort()[0];
  const { until: _u, ...rest } = first;
  return { ...rest, uses: cut(first.state, [...first.uses].filter((u) => second.uses.has(u))), ...(until === undefined ? {} : { until }) };
}
export const strictest = (list: readonly Rights[]): Rights | null => (list.length === 0 ? null : list.reduce(stricter));

/** Does `next` allow anything `before` did not? Then somebody has to say it by hand; no import does. */
export function wider(next: Rights, before: Rights): boolean {
  if ([...next.uses].some((u) => !before.uses.has(u))) return true;
  if (closed(before.state) && !closed(next.state)) return true;
  return before.until !== undefined && (next.until === undefined || next.until > before.until);
}

/* -- Which record speaks about a thing ------------------------------------------------------------------------------- */

export interface Records {
  /** The record about this thing itself (`item`: a part, a picture, a file). */
  about(entry: string, item?: string): Rights | null;
  readonly size: number;
}
export const NO_RECORDS: Records = { about: () => null, size: 0 };

/** The records of these entries, found by what they speak about. */
export function recordsOf(entries: Iterable<LibEntry>, now: Date = new Date()): Records {
  const by = new Map<string, Rights>();
  for (const e of entries) {
    if (e.kind !== RIGHTS_KIND) continue;
    const of = ids(e.data, 'of')[0] ?? str(e.data, 'of');
    const said = readRights(e.data, now);
    if (of === '' || said === null) continue;
    const key = `${of}|${str(e.data, 'item')}`.toLowerCase();
    const had = by.get(key);
    /* Two about one thing cannot arise here; they can when libraries were joined by hand. Then the stricter counts. */
    by.set(key, had === undefined ? said : stricter(had, said));
  }
  return { size: by.size, about: (entry, item = '') => by.get(`${entry}|${item}`.toLowerCase()) ?? null };
}
