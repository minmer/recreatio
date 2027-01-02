/** THE ONE IMPORT PAGE — the documents somebody put in, and what each of them is. No React: the check reads it. */

import { isObject } from '../core/jsonKit';
import { detect, readText, splitDocuments, type ImportId } from './formats';
import { saidBy, together, type Along, type Said } from './orbisFlow';
import { PLACES } from './places';

/** `why`: a ZIP that could not be taken apart says why. */
export interface Put { readonly name: string; readonly text: string; readonly why?: string; /** The files of an Orbis ZIP this document came in. */ readonly along?: Along }

export type Fault = 'empty' | 'notJson' | 'notObject' | 'noFormat' | 'unknownFormat' | 'zip' | 'zipText';
export interface Doc {
  /** The file name; empty: pasted. */
  readonly name: string;
  readonly text: string;
  readonly value: unknown;
  readonly format: string;
  /** `null`: nothing here can take it — `fault` says why. */
  readonly id: ImportId | null;
  readonly fault: Fault | null;
  readonly detail: string;
  /** Places mended to read it as JSON. */
  readonly repaired: number;
  readonly along?: Along;
}

export function readDocuments(put: readonly Put[]): Doc[] {
  return put.flatMap(({ name, text, why, along }): Doc[] => {
    const bad = (fault: Fault, detail = '', value: unknown = null, format = ''): Doc => ({ name, text, value, format, id: null, fault, detail, repaired: 0 });
    /* A ZIP with a text and its pictures comes with the text already taken out of it (`library/figures/importPictures.ts`). */
    if (/\.zip$/i.test(name) && text === '') return [bad(why === undefined ? 'zip' : 'zipText', why ?? '')];
    return splitDocuments(text).map((one) => {
      const read = readText(one);
      if ('fault' in read) return { ...bad(read.fault, read.detail), text: one };
      if (!isObject(read.value)) return { ...bad('notObject', '', read.value), text: one };
      const { id, format } = detect(read.value);
      if (id === null || PLACES[id] === undefined) return { ...bad(format === '' ? 'noFormat' : 'unknownFormat', format, read.value, format), text: one };
      return { name, text: one, value: read.value, format, id, fault: null, detail: '', repaired: read.repaired, ...(along === undefined ? {} : { along }) };
    });
  });
}

/** A knowledge base made of the ready-made Lexicon kinds: its import needs them in the base. */
export const isLexicon = (d: { readonly id: ImportId | null; readonly text: string }): boolean => d.id === 'knowledge-base' && d.text.includes('"@lexicon/');

/** The documents of a ZIP with an Orbis world or a part of it; `null`: it is none. */
export async function orbisPack(zip: Blob): Promise<Put[] | null> {
  const { unzip } = await import('../orbis/import/zip');
  const got = await unzip(zip).catch(() => null);
  if (got === null || !readDocuments(got.texts).some(isOrbis)) return null;
  const along: Along = { media: got.media, cleaned: got.cleaned, refused: got.refused };
  return got.texts.map((one) => ({ ...one, along }));
}

export const isOrbis = (d: Doc): boolean => d.id !== null && PLACES[d.id]?.way === 'orbis';

/** One import of the sequence: all Orbis documents of one collection, or one document of another part. */
export type Step =
  | { readonly kind: 'orbis'; readonly key: string; readonly texts: readonly string[]; readonly said: Said; readonly along?: Along | undefined }
  | { readonly kind: 'doc'; readonly key: string; readonly doc: Doc };

/**
 * IN WHICH ORDER. First what the others may point to (a Lexicon, a library: in the order they were put in), then the worlds — a world
 * before what lies on it.
 */
export function stepsOf(docs: readonly Doc[]): Step[] {
  const good = docs.filter((d) => d.fault === null);
  const others = good.filter((d) => !isOrbis(d)).map((doc): Step => ({ kind: 'doc', key: `doc:${doc.text}`, doc }));
  const groups = new Map<string, Doc[]>();
  for (const d of good.filter(isOrbis)) {
    const handle = saidBy([d.text]).handle ?? '';
    groups.set(handle, [...(groups.get(handle) ?? []), d]);
  }
  const waiting = [...groups].map(([handle, its]) => { const texts = its.map((d) => d.text); return { handle, texts, said: saidBy(texts), along: together(its.map((d) => d.along)) }; });
  const orbis: Step[] = [];
  while (waiting.length > 0) {
    const free = waiting.findIndex((g) => !waiting.some((o) => o !== g && o.handle === g.said.base));
    const [g] = waiting.splice(Math.max(0, free), 1);
    orbis.push({ kind: 'orbis', key: `orbis:${g!.handle}`, texts: g!.texts, said: g!.said, along: g!.along });
  }
  return [...others, ...orbis];
}
