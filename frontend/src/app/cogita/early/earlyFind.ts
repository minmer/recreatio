/**
 * 2026-12-26 — WHERE THE FIRST QUESTION COMES FROM: the pack of this device; without one (a new device, or one that keeps nothing) the
 * service — the learner's answers say which questions are due, and only those questions are fetched, never the world (`readOnlyStore`:
 * it keeps nothing and stands in no list). Until the world is here its settings are unknown, so the usual spacing is used.
 */

import { areaKeysFor } from '../../chat/chat';
import { keptText } from '../../core/copies';
import type { Ring } from '../../core/keys';
import { loadEntries } from '../../library/library';
import { readOnlyStore } from '../../library/libraryStore';
import { dueAt, type Mark } from '../knowness';
import { holderKey, readOwn, type AnswerRecord, type Holder } from '../learn';
import { CogitaLibrary } from '../store';
import { contentLangOf } from '../lang';
import { pickEarly, readPack, type EarlyPack } from './earlyPack';

export const packName = (libraryId: string, holder: Holder): string => `early:${libraryId.toLowerCase()}:${holderKey(holder)}`;
export const answersName = (libraryId: string, holder: Holder): string => `early-said:${libraryId.toLowerCase()}:${holderKey(holder)}`;

/** So many questions are fetched: some of them are not askable. */
const FETCH = 24;

export async function packHere(libraryId: string, holder: Holder): Promise<EarlyPack | null> {
  return readPack(await keptText(packName(libraryId, holder)).catch(() => null));
}

/** An answer of a question, with what was right then: a question changed since is a new one. */
interface Said extends Mark { readonly fingerprint: string }

/** The questions behind these answers that are due first — known (right the last time), the longest overdue first. */
export function dueQuestions(answers: readonly Pick<AnswerRecord, 'id' | 'key' | 'question' | 'at' | 'correctness' | 'fingerprint'>[], now: number, most = FETCH): { readonly ids: string[]; readonly marks: ReadonlyMap<string, readonly Said[]> } {
  const by = new Map<string, Map<string, Said>>();
  const question = new Map<string, string>();
  for (const a of answers) {
    const one = by.get(a.key) ?? new Map<string, Said>();
    one.set(a.id, { at: a.at, correctness: a.correctness, fingerprint: a.fingerprint });
    by.set(a.key, one);
    question.set(a.key, a.question);
  }
  const marks = new Map([...by].map(([key, m]) => [key, [...m.values()].sort((x, y) => x.at - y.at)] as const));
  const list: { id: string; due: number }[] = [];
  for (const [key, m] of marks) {
    /* A question written by hand is one entry; a card of a template needs its entry, its kind and its template. */
    const id = question.get(key)!;
    const due = dueAt(m);
    if (due !== null && due <= now && m[m.length - 1]!.correctness >= 0.999 && /^[0-9a-f-]{36}$/i.test(id)) list.push({ id, due });
  }
  return { ids: [...new Set(list.sort((a, b) => a.due - b.due).map((x) => x.id))].slice(0, most), marks };
}

/** `going`: false as soon as nobody waits any more. */
export async function packFromService(ring: Ring, library: { readonly libraryId: string; readonly areaId: string }, holder: Holder, going: () => boolean): Promise<EarlyPack | null> {
  const own = await readOwn(holder, library.libraryId, ['answers'], null, going);
  if (own === null || !going()) return null;
  const now = Date.now();
  const { ids, marks } = dueQuestions(own.answers, now);
  if (ids.length === 0) return null;
  const store = readOnlyStore(library, () => loadEntries(library.libraryId, null, ids), (areaId, epochs) => areaKeysFor(ring, areaId, epochs), 'aside');
  await store.sync();
  if (!going()) return null;
  const lib = new CogitaLibrary(store, false);
  const { cards } = await lib.cards();
  return { v: 1, lang: contentLangOf(lib), items: pickEarly(cards, (c) => (marks.get(c.key) ?? []).filter((m) => m.fingerprint === '' || m.fingerprint === c.fingerprint), dueAt, now) };
}
