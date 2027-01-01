/**
 * VERSIONS — THE WORDS UNDER A POINTER WERE CORRECTED. The page shows the difference and asks; three answers:
 *   keep    the old wording stays, from now on as words of its own; the place remembers what stands there now
 *   take    the new wording: the pointer means the words that stand there now
 *   print   it is really printed so there: the old wording stays, and the place says that this book has it differently
 * The old words are not kept in the pointer (a copy would be readable for people who may not read the book). They are looked up in the earlier
 * states of the entry they stood in, by the hash.
 */
import type { LibEntry } from '../libraryKinds';
import { textsOfWork } from '../sourceText';
import { wordForm } from '../words';
import { piecesAt, takeWords, type Piece } from './carrier';
import { diffWords } from './diff';
import { openParts, partsAt, wordsOf, type Ground } from './load';
import { formsOf, markOf } from './revision';
import { ownPieces, readPlaces } from './version';
import type { Carrier, WordRange } from './types';

/** The earlier states of an entry, the newest first. */
export type History = (entryId: string) => AsyncIterable<LibEntry>;
const LOOK_BACK = 40;

/** The words a carrier meant, from an earlier state of what it points at; `null`: they are not to be found. */
export async function earlierWords(c: Carrier, ground: Ground, history: History): Promise<string | null> {
  const entries = c.in === 'source' ? textsOfWork(ground.texts, c.work).flatMap((t) => partsAt(t.manifest, c.locator, c.part).map((p) => p.id)) : [c.entry];
  for (const id of entries.slice(0, 6)) {
    let n = 0;
    for await (const old of history(id)) {
      const then: Ground = { ...ground, get: (x) => (x === id ? old : ground.get(x)), part: (x) => (x === id ? Promise.resolve(old) : ground.part(x)) };
      const said = await wordsOf(c, then);
      if (said.state === 'same' && said.signs === undefined) return said.text;
      if ((n += 1) >= LOOK_BACK) break;
    }
  }
  return null;
}

/** Where the old words stand best among the new ones. */
export function bestRange(old: readonly string[], pieces: readonly Piece[], had: WordRange | undefined): WordRange | null {
  const now = pieces.flatMap((p) => p.spans.map(([a, b]) => wordForm(p.raw.slice(a, b))));
  if (now.length === 0) return null;
  const same = diffWords(old, now).filter((s) => s.same);
  if (same.length === 0) return had === undefined || had[1] > now.length ? null : had;
  const first = same[0]!, last = same[same.length - 1]!;
  const from = Math.max(0, first.b[0] - first.a[0]), to = Math.min(now.length, last.b[1] + old.length - last.a[1]);
  return [from + 1, Math.max(from + 1, to)];
}

export interface Now { readonly text: string; readonly carrier: Carrier }
/** What stands there now, as a pointer that would mean it. */
export async function wordsNow(c: Carrier, old: string | null, ground: Ground): Promise<Now | null> {
  if (c.words !== undefined && (c.in === 'source' || c.in === 'text')) {
    const grounds = c.in === 'text' ? [] : await openSource(c, ground);
    const own = c.in === 'text' ? ground.get(c.entry) : undefined;
    const pieces = c.in === 'text' ? (own === undefined ? [] : ownPieces(own.data, c.field)) : piecesAt(grounds, c.locator);
    const range = old === null ? c.words : bestRange(formsOf(old), pieces, c.words), got = range === null ? null : takeWords(pieces, range);
    return got === null || range === null ? null : { text: got.text, carrier: { ...c, words: range, ...markOf(got.text) } };
  }
  const said = await wordsOf(c, ground);
  const text = said.state === 'changed' ? said.now : said.state === 'same' ? said.text : null;
  return text === null || text === '' ? null : { text, carrier: { ...c, ...markOf(text) } };
}
async function openSource(c: Extract<Carrier, { in: 'source' }>, ground: Ground) {
  for (const { manifest } of textsOfWork(ground.texts, c.work)) {
    const parts = partsAt(manifest, c.locator, c.part), opened = parts.length === 0 ? null : await openParts(ground, manifest, parts);
    if (opened !== null) return opened;
  }
  return [];
}

export type Answer = 'keep' | 'take' | 'print';
type Data = Readonly<Record<string, unknown>>;
/** The version after the answer. `old`: its words before; needed for "keep" and "print". */
export function answered(data: Data, from: Carrier, answer: Answer, old: string | null, now: Now): Data | null {
  if (answer === 'take') return { ...data, from: now.carrier };
  if (old === null) return null;
  const { from: _, ...rest } = data;
  if (from.in !== 'source') return { ...rest, text: old };
  const places = readPlaces(data as never), range = now.carrier.in === 'source' ? now.carrier.words : undefined;
  const at = places.findIndex((p) => p.work === from.work && p.locator === from.locator && (p.words === undefined || String(p.words) === String(from.words)));
  const { asPrinted: ___, ...had } = at < 0 ? { id: freeId(places.map((p) => p.id)), work: from.work, locator: from.locator, role: 'printed' as const, ...(from.part === undefined ? {} : { part: from.part }) } as (typeof places)[number] : places[at]!;
  const place = { ...had, ...(range === undefined ? {} : { words: range }), rev: now.carrier.rev, ...(answer === 'print' ? { asPrinted: 'yes' } : {}) };
  const list = places.map((p) => ({ ...p, ...(p.asPrinted === true ? { asPrinted: 'yes' } : {}) }));
  return { ...rest, text: old, places: at < 0 ? [place, ...list] : list.map((p, i) => (i === at ? place : p)) };
}
export const freeId = (taken: readonly string[]): string => { for (let n = 1; ; n += 1) if (!taken.includes(`p${n}`)) return `p${n}`; };
