/**
 * REFERENCES — FOR THE SLIDES OF ORBIS (`lookup` of `orbis/ui/SlideFace.tsx`, which asks without waiting): the references of what is on
 * screen are opened beforehand, and the slide is drawn again as they come. Until then, and where something cannot be read, the words as
 * written stay.
 */

import { useEffect, useMemo, useState } from 'react';

import { useTrial } from '../core/trials';
import type { SlideLookup } from '../orbis/ui/SlideFace';
import type { Words } from '../orbis/content/content';
import { refsInWords } from './names';
import { openReference, shelvesIn, type OpenedReference, type OpenReferenceOptions, type ShelfLayer, type ShelfPlace } from './openReference';

const keyOf = (ref: string, place: string): string => `${ref.toLowerCase()}|${place}`;
export type Opened = ReadonlyMap<string, OpenedReference>;

/** Opens every reference in these words, each once. */
export async function openWords(words: readonly Words[], options: OpenReferenceOptions): Promise<Opened> {
  const wanted = new Map(words.flatMap((w) => (typeof w === 'string' ? [w] : Object.values(w))).flatMap(refsInWords).map((r) => [keyOf(r.ref, r.quote ? r.place : ''), r]));
  const out = new Map<string, OpenedReference>();
  await Promise.all([...wanted].map(async ([key, r]) => { const got = await openReference(r.ref, { ...options, place: r.quote ? r.place : '' }); if (got.ok) out.set(key, got); }));
  return out;
}

/** `quotes`: the line under a quotation opens too. */
export const lookupFrom = (opened: Opened, openTerm?: (reference: OpenedReference) => void, quotes = false): SlideLookup => ({
  term: (ref) => { const r = opened.get(keyOf(ref, '')); return r === undefined ? undefined : { title: r.title }; },
  ...(openTerm === undefined ? {} : { openTerm: (ref: string) => { const r = opened.get(keyOf(ref, '')); if (r !== undefined) openTerm(r); } }),
  ...(openTerm === undefined || !quotes ? {} : { openQuote: (ref: string, place: string) => { const r = opened.get(keyOf(ref, place)); if (r !== undefined) openTerm(r); } }),
  quote: (ref, place) => { const r = opened.get(keyOf(ref, place)); return r === undefined ? undefined : { origin: r.origin || r.title, ...(r.text === '' ? {} : { text: r.text }) }; }
});

/** Something with words that names entries, and the layer it stands in: `lex:` of a base and `lex:` of a layer above may be two collections. */
export interface InLayer { readonly layer: string; readonly text: Words }
const NOTHING: Opened = new Map();

/** For the slides on screen (or of a whole tower): the lookup of each layer. `openTerm`: what a tap on a word does with the entry. */
export function useSlideLookups(slides: readonly InLayer[], layers: readonly ShelfLayer[], language: string, openTerm?: (reference: OpenedReference) => void): (layer: string) => SlideLookup {
  const [opened, setOpened] = useState<ReadonlyMap<string, Opened>>(new Map()), quotes = useTrial('sources');
  const what = JSON.stringify([language, [...new Set(slides.map((s) => s.layer))].map((layer) => [layer, shelvesIn(layers, layer), slides.filter((s) => s.layer === layer).map((s) => s.text)])]);
  useEffect(() => {
    let live = true;
    for (const [layer, shelves, words] of (JSON.parse(what) as [string, [string, ShelfPlace[], Words[]][]])[1]) {
      void openWords(words, { shelves, language }).then((got) => { if (live && got.size > 0) setOpened((had) => new Map(had).set(layer, new Map([...had.get(layer) ?? [], ...got]))); });
    }
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [what]);
  return useMemo(() => {
    const made = new Map<string, SlideLookup>();
    return (layer) => { const had = made.get(layer) ?? lookupFrom(opened.get(layer) ?? NOTHING, openTerm, quotes); made.set(layer, had); return had; };
  }, [opened, openTerm, quotes]);
}
