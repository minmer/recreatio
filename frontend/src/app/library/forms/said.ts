/** FORMS — the words of a place, as a page needs them: at once where they can be had at once, else when the book has been opened; and what they are called. */
import { useEffect, useMemo, useState } from 'react';

import { str, type LibEntry } from '../libraryKinds';
import { wordsOf, type Ground } from '../versions/load';
import { placeWords, versionName } from '../versions/names';
import { asWording } from '../versions/version';
import { targetOf, type Carrier, type Words } from '../versions/types';
import type { TextResource } from '../liturgy/schema';
import { fixed, type Row } from './arrangement';
import { readAtOnce, said } from './draw';

export interface Said { readonly from: Carrier; readonly words: Words; readonly r: TextResource | null }
/** Read now, or `null`: a book has to be opened. A place whose wording nobody has settled yet says the words of now. */
export function saidAtOnce(from: Carrier, ground: Ground, loose = false): Said | null {
  const got = readAtOnce(from, ground);
  if (got === null) return null;
  if (!loose || got.words.state !== 'changed') return { from, ...got };
  const now = fixed(from, got.words.now), again = readAtOnce(now, ground);
  return again === null ? null : { from: now, ...again };
}
export async function readSaid(from: Carrier, ground: Ground, loose = false): Promise<Said> {
  const words = await wordsOf(from, ground), r = from.in === 'liturgy' ? said(ground.get(targetOf(from))) : null;
  if (!loose || words.state !== 'changed') return { from, words, r };
  const now = fixed(from, words.now);
  return { from: now, words: await wordsOf(now, ground), r };
}
/** `null`: still being read. */
export function useSaid(from: Carrier, ground: Ground, loose = false): Said | null {
  const key = JSON.stringify(from) + String(loose), atOnce = useMemo(() => saidAtOnce(from, ground, loose), [key, ground]); // eslint-disable-line react-hooks/exhaustive-deps
  const [later, setLater] = useState<{ readonly key: string; readonly ground: Ground; readonly said: Said } | null>(null);
  useEffect(() => {
    if (atOnce !== null) return undefined;
    let alive = true;
    void readSaid(from, ground, loose).then((it) => { if (alive) setLater({ key, ground, said: it }); }, () => { if (alive) setLater({ key, ground, said: { from, words: { state: 'closed' }, r: null } }); });
    return () => { alive = false; };
  }, [key, ground, atOnce]); // eslint-disable-line react-hooks/exhaustive-deps
  /* what was read last stays until the next is there, so nothing jumps when something else in a library changes */
  return atOnce ?? (later?.key === key ? later.said : null);
}

type Passage = Extract<Row, { block: 'passage' }>;
const lookOn = (ground: Ground) => ({ get: (id: string): LibEntry | undefined => ground.get(id), byKey: () => undefined });
/** What a passage is called: its own heading here, else the title of the text. '' where it has none (a quotation). */
export function titleOfPassage(row: Pick<Passage, 'title' | 'name' | 'from'>, ground: Ground): string {
  if (row.title !== '') return row.title;
  if (row.name !== undefined && row.name !== '') return row.name;
  const entry = row.from.in === 'source' ? undefined : ground.get(row.from.entry);
  return entry === undefined ? '' : (asWording(entry, lookOn(ground))?.title || str(entry.data, 'title')).trim();
}
/** Where it comes from, in words: the book and the place. '' where nobody has said it. */
export function sourceWords(from: Carrier, ground: Ground): string {
  const place = from.in === 'source' ? { work: from.work, locator: from.locator, ...(from.part === undefined ? {} : { part: from.part }) } : placeOfEntry(ground.get(from.entry), ground);
  if (place === undefined) return '';
  const { book, at, counted } = placeWords(place, ground);
  return [book, counted ? '' : at].filter((x) => x !== '').join(', ');
}
const placeOfEntry = (entry: LibEntry | undefined, ground: Ground) => (entry === undefined ? undefined : asWording(entry, lookOn(ground))?.places[0]);
/** The source it stands in, as far as this reader sees it. */
export const sourceOf = (from: Carrier, ground: Ground): LibEntry | undefined => ground.get(from.in === 'source' ? from.work : placeOfEntry(ground.get(from.entry), ground)?.work ?? '');
/** For a list, where every row needs a name. */
export const nameOfPassage = (row: Pick<Passage, 'title' | 'name' | 'from'>, ground: Ground): string => {
  const title = titleOfPassage(row, ground), entry = row.from.in === 'source' ? undefined : ground.get(row.from.entry), v = entry === undefined ? null : asWording(entry, lookOn(ground));
  return title || (v === null ? '' : versionName(v, lookOn(ground))) || sourceWords(row.from, ground);
};
