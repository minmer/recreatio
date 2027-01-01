/**
 * ONE PICKER, MANY PLACES — how a picked passage is written down where it goes. Whatever was picked (a place of a book, a quotation, a psalm, a song, a
 * text or a block of mine, a version), what is stored is the form that place has always had, so an installed app and a visitor read it too:
 *   a text, a point, a note, a slide   the words with `[@id, place]` behind them, only `[@id, place]`, or a quotation as `![@id]`
 *   a field, a material, a tower       the thing and its place (`{ value, locator }`, `{ source, locator }`, `{ ref, locator }`)
 *   an arrangement                     the carrier itself (`library/forms/`), which also says which words
 * Pure.
 */
import { timeText } from '../../scriptorium/sermon';
import { isSource, type LibEntry, type Lookup } from '../libraryKinds';
import type { Carrier, VUnit } from '../versions/types';
import { asWording } from '../versions/version';

export interface Picked {
  readonly entry: LibEntry;
  /** The place in the book; '' for a thing that is quoted as it is. */
  readonly locator: string;
  /** The words; '' where only the place is known. */
  readonly text: string;
  /** All words of the thing, not only marked ones. */
  readonly whole: boolean;
  readonly carrier: Carrier | null;
}

/** Where marked words of something spoken are heard: the minute at which their paragraph begins; '' where the transcript names no time. */
export const minuteAt = (units: readonly VUnit[], at: number): string => {
  const sec = units.reduce<number | undefined>((found, u) => (u.at <= at && u.sec !== undefined ? u.sec[0] : found), undefined);
  return sec === undefined ? '' : timeText(sec);
};

/** A place goes between brackets: signs that end it there are left out. */
const placeIn = (locator: string): string => locator.replace(/[[\]@]/g, ' ').replace(/;/g, ',').replace(/\s+/g, ' ').trim();

/**
 * What a footnote names. A version and a text of Liturgia that stand in a book are named by the book and the place: a footnote everybody can read,
 * also where the version itself lies in a collection the reader does not have. What stands nowhere is named itself.
 */
export function named(p: Picked, look: Lookup): { readonly id: string; readonly locator: string } {
  if (p.entry.kind === 'wording' || p.entry.kind === 'lit_text') {
    const at = asWording(p.entry, look)?.places.map((x) => ({ work: look.get(x.work), locator: x.locator })).find((x) => x.work !== undefined && isSource(x.work));
    if (at !== undefined) return { id: at.work!.id, locator: at.locator };
  }
  return { id: p.entry.id, locator: p.locator };
}
/** The same for a field that takes only some kinds; `null`: this passage stands in nothing it could take. */
export function takenBy(p: Picked, kinds: readonly string[], look: Lookup): { readonly id: string; readonly locator: string } | null {
  if (kinds.includes(p.entry.kind)) return { id: p.entry.id, locator: p.locator };
  const at = asWording(p.entry, look)?.places.map((x) => ({ entry: look.get(x.work), locator: x.locator })).find((x) => x.entry !== undefined && kinds.includes(x.entry.kind));
  return at === undefined ? null : { id: at.entry!.id, locator: at.locator };
}

/**
 * Several things in a list with one name (the same psalm in three books): what tells them apart, by id. `facts` of each: the same kind of fact at the same
 * place of the list (language, book and place, collection, first words); only those are said in which they differ.
 */
export function toldApart(list: readonly { readonly id: string; readonly name: string; readonly facts: readonly string[] }[]): ReadonlyMap<string, string> {
  const out = new Map<string, string>(), names = new Map<string, (typeof list)[number][]>();
  for (const one of list) names.set(one.name, [...names.get(one.name) ?? [], one]);
  for (const same of names.values()) if (same.length > 1) for (const one of same) out.set(one.id, one.facts.filter((f, i) => f !== '' && same.some((x) => x.facts[i] !== f)).join(' · '));
  return out;
}

/** Words that are written into a text are words, not marks. */
export const asWritten = (text: string): string => text.replace(/[\\*_`$~^|<{[\]]/g, '\\$&').replace(/!(?=\\\[)/g, '\\!');
const atStart = (line: string): string => line.replace(/^(\s*)([#>+-])/, '$1\\$2').replace(/^(\s*\d+)([.)])/, '$1\\$2');

export type How = 'words' | 'block' | 'place' | 'embed';
/** Which ways fit: a quotation can stand as it is; words must be known to be written. */
export const waysOf = (p: Picked): How[] => [...(p.text === '' ? [] : ['words', 'block'] as const), 'place', ...(p.entry.kind === 'quote' && p.whole ? ['embed'] as const : [])];
/** `token`: how an entry is called in this text (its key, or its id). */
export function markup(p: Picked, how: How, look: Lookup, token: (id: string) => string, quotes: readonly [string, string]): { readonly text: string; readonly block: boolean } {
  if (how === 'embed') return { text: `![@${token(p.entry.id)}]`, block: true };
  const { id, locator } = named(p, look), place = placeIn(locator), note = `[@${token(id)}${place === '' ? '' : `, ${place}`}]`;
  if (how === 'place') return { text: note, block: false };
  if (how === 'words') return { text: `${quotes[0]}${asWritten(p.text.replace(/\s+/g, ' ').trim())}${quotes[1]} ${note}`, block: false };
  const lines = p.text.trim().split('\n').map((l) => (l.trim() === '' ? '>' : `> ${atStart(asWritten(l.trim()))}`));
  return { text: `${lines.join('\n')} ${note}`, block: true };
}
