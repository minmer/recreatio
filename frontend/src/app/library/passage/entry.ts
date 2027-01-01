/**
 * PASSAGES — BETWEEN THE HINTS AND A STORED `passage` (`kinds.ts`). Pure. Check: `scripts/app-passage-check.mjs`.
 */
import { t } from '../../core/i18n';
import { num, str, type EntryData } from '../libraryKinds';
import { cutLetters, MOST_LETTERS, settleHints, type Hints } from './hintWords';

/** The computed fields; whatever stands in `hand` is not computed again. */
export const HINT_FIELDS = ['first', 'last', 'search', 'around', 'chapter', 'chapterNumber', 'volume', 'paragraph', 'percent', 'percentTo'] as const;
const wordsIn = (data: EntryData, key: string): string[] => (Array.isArray(data[key]) ? (data[key] as unknown[]).filter((x): x is string => typeof x === 'string' && x.trim() !== '') : []);

export function hintsOfEntry(data: EntryData): Hints {
  const n = (k: string): number | undefined => num(data, k) ?? undefined, w = (k: string): string | undefined => str(data, k).trim() || undefined;
  const label = w('chapter'), number = n('chapterNumber'), volume = n('volume'), around = wordsIn(data, 'around');
  const out: Record<string, unknown> = { paragraph: n('paragraph'), first: w('first'), last: w('last'), search: w('search'), percent: n('percent'), percentTo: n('percentTo') };
  if (label !== undefined || number !== undefined) out.chapter = { ...(label === undefined ? {} : { label }), ...(number === undefined ? {} : { number }), ...(volume === undefined ? {} : { volume }) };
  if (around.length > 0) out.around = around;
  return settleHints(Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as Hints);
}
/** The hints as fields, without the page: it belongs to one edition and stands there. */
export function dataOfHints(h: Hints, before: EntryData = {}): EntryData {
  const byHand = new Set(wordsIn(before, 'hand')), out: Record<string, unknown> = { ...before };
  const now: Readonly<Record<string, unknown>> = {
    first: h.first, last: h.last, search: h.search, around: h.around, chapter: h.chapter?.label, chapterNumber: h.chapter?.number, volume: h.chapter?.volume,
    paragraph: h.paragraph, percent: h.percent, percentTo: h.percentTo
  };
  for (const key of HINT_FIELDS) if (!byHand.has(key)) { if (now[key] === undefined) delete out[key]; else out[key] = now[key]; }
  return out;
}
/** What a person changed is marked, so that it stays. */
export const withHand = (before: EntryData, after: EntryData): EntryData => {
  const changed = HINT_FIELDS.filter((k) => JSON.stringify(before[k] ?? '') !== JSON.stringify(after[k] ?? '')), hand = [...new Set([...wordsIn(before, 'hand'), ...changed])];
  return hand.length === 0 ? after : { ...after, hand };
};

export interface EditionPages { readonly name: string; readonly first: number; readonly last: number; readonly page: number | null }
export const editionsIn = (data: EntryData): EditionPages[] => (Array.isArray(data.editions) ? data.editions as EntryData[] : []).flatMap((x) => {
  if (typeof x !== 'object' || x === null) return [];
  const first = num(x, 'first'), last = num(x, 'last'), name = cutLetters(str(x, 'name'), MOST_LETTERS.name);
  return name === '' || first === null || last === null || last < first ? [] : [{ name, first, last, page: num(x, 'page') }];
});

const SCENE = 400, NOTE = 1000;
/** What happens there, in somebody's own words, as it is shown: also where an entry came in another way. */
export const sceneOf = (data: EntryData): string => cutLetters(str(data, 'scene'), SCENE);
/** Whatever is stored or read in: never more than a handful of words of the book, no room for its text in a name or a note, percentages between 0 and 100. Says what it changed. */
export function settlePassage(data: EntryData, warn: (line: string) => void = () => undefined): EntryData {
  const h = settleHints({ ...(str(data, 'first') === '' ? {} : { first: str(data, 'first') }), ...(str(data, 'last') === '' ? {} : { last: str(data, 'last') }), ...(str(data, 'search') === '' ? {} : { search: str(data, 'search') }), ...(wordsIn(data, 'around').length === 0 ? {} : { around: wordsIn(data, 'around') }) });
  const out: Record<string, unknown> = { ...data };
  let cut = false;
  for (const key of ['first', 'last', 'search', 'around'] as const) {
    if (data[key] === undefined) continue;
    if (JSON.stringify(h[key] ?? '') !== JSON.stringify(typeof data[key] === 'string' ? (data[key] as string).trim() : data[key])) cut = true;
    if (h[key] === undefined) delete out[key]; else out[key] = h[key];
  }
  if (cut) warn(t('passageKinds.warn.words'));
  if (str(data, 'scene').length > SCENE) { out.scene = `${str(data, 'scene').slice(0, SCENE - 1).trim()}…`; warn(t('passageKinds.warn.scene', { count: SCENE })); }
  if (str(data, 'note').length > NOTE) { out.note = `${str(data, 'note').slice(0, NOTE - 1).trim()}…`; warn(t('passageKinds.warn.note', { count: NOTE })); }
  let long = false;
  const name = (text: string): string => { const cut = cutLetters(text, MOST_LETTERS.name); if (cut !== text.trim()) long = true; return cut; };
  if (str(data, 'chapter') !== '') out.chapter = name(str(data, 'chapter'));
  if (Array.isArray(data.editions)) out.editions = (data.editions as EntryData[]).map((x) => (typeof x === 'object' && x !== null && typeof x.name === 'string' ? { ...x, name: name(x.name) } : x));
  if (long) warn(t('passageKinds.warn.name', { count: MOST_LETTERS.name }));
  for (const key of ['percent', 'percentTo']) { const n = num(data, key); if (n !== null && (n < 0 || n > 100)) { delete out[key]; warn(t('passageKinds.warn.percent')); } }
  return out;
}
