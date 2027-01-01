/**
 * WHAT MAY THIS PERSON SEE OF THIS PASSAGE, HERE? — the one decision about rights, asked by everything that shows, prints, writes out or hands over a text.
 * The answer is a step of the ladder, the first that is allowed and there, and why:
 *
 * <code>
 *   1  the whole text, from the library
 *   2  the short quotation, inside the explanation that needs it (always stands)
 *   3  the passage, fetched from its website on this person's own device
 *   4  the link, with "Find it in your copy"
 *   5  the description of the source
 * </code>
 *
 * IT PROTECTS NOTHING BY ITSELF. For a text in our library the service enforces the same (`Library.Rights.cs`), by the mark that is written together with
 * the record (`marks.ts`): what is not for a reader never arrives. This function is what the screen does with that, and what an export or a print asks.
 *
 * Pure — `scripts/app-rights-check.mjs`.
 */

import { closed, stricter, type Rights, type Use } from './rights';

/**
 * What can be asked. `translate` stands in no record and is ticked nowhere: a new translation is a new text out of somebody's, so it is made only of what is
 * free or my own. A licence or a permission says a lot, but not surely that.
 */
export type Ask = Use | 'translate';

/** Who reads. `me`: whoever may write where the text stands. */
export type ReaderKind = 'me' | 'members' | 'class' | 'link' | 'everybody' | 'assistant';
export type Step = 1 | 2 | 3 | 4 | 5;
/** The words for each stand in `rights.decide.*`. */
export type Why = 'free' | 'own' | 'licence' | 'permission' | 'mine' | 'today' | 'quotation' | 'fetch' | 'protected' | 'unclear' | 'notFor' | 'ended' | 'absent';
export interface Decision { readonly step: Step; readonly why: Why }

/** Step 3, built elsewhere: the source can be fetched on this device (a template of the service, a website that allows it). */
export interface Fetchable { readonly template: string; readonly place: string }
/** Step 4, built elsewhere: where the source stands on the web, and what helps to find the place in one's own copy. */
export interface Findable { readonly link?: string; readonly hints?: unknown }

export interface Question {
  /** What is known about the thing itself; `null`: nothing. */
  readonly thing: Rights | null;
  /** … and about the source it comes from: it counts where the thing says nothing, and otherwise the stricter of the two. */
  readonly source?: Rights | null;
  readonly reader: ReaderKind;
  readonly use?: Ask;
  /** Can the whole text be had here at all? `false`: it did not arrive, or it does not exist. */
  readonly there?: boolean;
  /** There is a quotation of it here. */
  readonly quotation?: boolean;
  readonly template?: Fetchable | null;
  readonly find?: Findable | null;
}

/** The thing's own word before that of its source; where both speak, the stricter. Nothing said: `null`. */
export const together = (thing: Rights | null, source: Rights | null | undefined): Rights | null =>
  (thing === null ? source ?? null : source == null ? thing : stricter(thing, source));

/** What a reader needs a yes for. */
const NEEDS: Readonly<Record<Exclude<ReaderKind, 'me'>, Use>> = { members: 'read', class: 'class', link: 'public', everybody: 'public', assistant: 'assistant' };

/** May this reader have the whole text, for this use? */
export function mayHave(rights: Rights | null, reader: ReaderKind, use: Ask = 'read'): { readonly may: boolean; readonly why: Why } {
  if (use === 'translate') {
    if (rights === null) return { may: false, why: 'unclear' };
    const may = reader === 'me' && (rights.state === 'free' || rights.state === 'own');
    return { may, why: rights.why === 'ended' ? 'ended' : may || closed(rights.state) ? rights.state : 'notFor' };
  }
  if (rights === null) return reader === 'me' && use !== 'class' && use !== 'public' ? { may: true, why: 'today' } : { may: false, why: 'unclear' };
  const why: Why = rights.why === 'ended' ? 'ended' : rights.state;
  if (reader === 'me') {
    if (use === 'read') return { may: true, why: closed(rights.state) ? 'mine' : why };
    /* Nobody knows yet: towards oneself everything stays as it is today. */
    if (rights.state === 'unclear' && use !== 'class' && use !== 'public') return { may: true, why: 'today' };
    return rights.uses.has(use) ? { may: true, why } : { may: false, why: closed(rights.state) ? why : 'notFor' };
  }
  /* What stands in a library of others may be read by its members when the author allowed reading; a protected text only by whoever keeps it. */
  if (closed(rights.state) && reader !== 'assistant') return { may: false, why };
  const needs = rights.uses.has(NEEDS[reader]) && (use === 'read' || use === NEEDS[reader] || rights.uses.has(use));
  return needs ? { may: true, why } : { may: false, why: closed(rights.state) ? why : 'notFor' };
}

export function decide(q: Question): Decision {
  const { may, why } = mayHave(together(q.thing, q.source), q.reader, q.use);
  if (may && q.there !== false) return { step: 1, why };
  const no: Why = may ? 'absent' : why;
  if (q.quotation === true) return { step: 2, why: 'quotation' };
  if (q.template != null) return { step: 3, why: 'fetch' };
  if (q.find != null && (q.find.link !== undefined || q.find.hints !== undefined)) return { step: 4, why: no };
  return { step: 5, why: no };
}

/* -- Quotations ------------------------------------------------------------------------------------------------------------ */

/** From here on a quotation is unusually long. No limit of the law: only where the app asks the author whether all of it is needed. */
export const LONG_QUOTE_WORDS = 150;
/** The same for words that stand without blanks between them. */
export const LONG_QUOTE_LETTERS = 1500;
/** Its beginning, where it is longer than that; `null`: it is short. */
export function shortened(text: string): string | null {
  const said = text.trim(), over = [...said.matchAll(/\S+/gu)][LONG_QUOTE_WORDS];
  const at = Math.min(over?.index ?? Infinity, said.length > LONG_QUOTE_LETTERS ? LONG_QUOTE_LETTERS : Infinity);
  if (at === Infinity) return null;
  const cut = said.slice(0, at).replace(/[\ud800-\udbff]$/u, '');
  /* not through the middle of a formula */
  return `${((cut.match(/\$/g) ?? []).length % 2 === 1 ? cut.slice(0, cut.lastIndexOf('$')) : cut).trim()} …`;
}
/** Is this a question to the author? Only for what is not free. */
export const longQuote = (text: string, rights: Rights | null): boolean => (rights === null || closed(rights.state)) && shortened(text) !== null;

/* -- What goes out together ------------------------------------------------------------------------------------------------- */

export interface Outgoing<T> { readonly goes: readonly T[]; readonly stays: readonly { readonly one: T; readonly why: Why }[] }
/** For a print, a file, a copy: what of all this may go, and what stays here and why. */
export function sortOut<T>(all: Iterable<T>, rightsOf: (one: T) => Rights | null, use: Use, reader: ReaderKind = 'me'): Outgoing<T> {
  const goes: T[] = [], stays: { one: T; why: Why }[] = [];
  for (const one of all) { const { may, why } = mayHave(rightsOf(one), reader, use); if (may) goes.push(one); else stays.push({ one, why }); }
  return { goes, stays };
}
