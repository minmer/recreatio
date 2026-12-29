/**
 * ORBIS STORE — ONE ANSWER, ONE WIN, ONE BATCH OF THEM as they are stored: read tolerantly, cut to size. Where they go: `learner.ts`.
 */

import { isObject } from '../../core/jsonKit';
import { readInnerId, readTowerId } from '../core/ids';
import type { Answer, LayerId, Place, Win } from '../core/types';
import { finite, text } from './read';

export type StoredAnswer = Answer;
export interface StoredWin extends Win { readonly id: string }

/** Bytes of one batch before sealing. The service takes 512 KiB sealed; this stays below 400. */
const BATCH_BYTES = 380 * 1024;
/** A longer answer is cut: no mistake table holds one like it, and one answer must never outgrow a batch. */
const KEY_MAX = 4000;

const WAYS: ReadonlySet<unknown> = new Set(['path', 'tower', 'arena', 'repeat', 'tree']);
const share = (v: number): number => Math.max(0, Math.min(1, v));

export function readAnswer(raw: unknown): StoredAnswer | null {
  if (!isObject(raw) || text(raw.id) === '' || !finite(raw.at) || !finite(raw.right) || readInnerId(text(raw.question))?.kind !== 'question') return null;
  const place = isObject(raw.place) && WAYS.has(raw.place.way) ? raw.place as unknown as Place : null;
  if (place === null) return null;
  return {
    id: text(raw.id), question: text(raw.question), at: raw.at, right: share(raw.right),
    ...(text(raw.key) === '' ? {} : { key: text(raw.key).slice(0, KEY_MAX) }), place: { way: place.way, ...(text(place.at) === '' ? {} : { at: text(place.at) }) }
  };
}

export function readWin(raw: unknown): StoredWin | null {
  if (!isObject(raw) || text(raw.id) === '' || !finite(raw.at) || !finite(raw.holds) || readTowerId(text(raw.tower)) === null) return null;
  if ((raw.level !== 1 && raw.level !== 2 && raw.level !== 3) || (raw.by !== 'arena' && raw.by !== 'moment')) return null;
  return { id: text(raw.id), tower: text(raw.tower), at: raw.at, level: raw.level, by: raw.by, holds: raw.holds };
}

export interface Body { readonly v: 1; readonly kind: 'answers'; readonly orbis: 1; readonly answers: readonly StoredAnswer[]; readonly wins: readonly StoredWin[] }
export interface Kept { readonly answers: readonly unknown[]; readonly wins: readonly unknown[] }

/** The body of an Orbis batch — `null`: one of Cogita's, or not to be read. */
export function readBody(raw: unknown): Kept | null {
  if (!isObject(raw) || raw.orbis !== 1) return null;
  return { answers: Array.isArray(raw.answers) ? raw.answers : [], wins: Array.isArray(raw.wins) ? raw.wins : [] };
}

/** Bodies that each fit one batch. */
export function bodies(answers: readonly StoredAnswer[], wins: readonly StoredWin[], most = BATCH_BYTES): Body[] {
  const out: { answers: StoredAnswer[]; wins: StoredWin[]; size: number }[] = [];
  const add = (size: number) => {
    let at = out[out.length - 1];
    if (at === undefined || at.size + size > most) { at = { answers: [], wins: [], size: 100 }; out.push(at); }
    at.size += size;
    return at;
  };
  const sizeOf = (one: unknown): number => new TextEncoder().encode(JSON.stringify(one)).length + 1;
  for (const a of answers) add(sizeOf(a)).answers.push(a);
  for (const w of wins) add(sizeOf(w)).wins.push(w);
  return out.map((b) => ({ v: 1, kind: 'answers', orbis: 1, answers: b.answers, wins: b.wins }));
}

/** The collection a question comes from: in the long form of its id not the one of its tower. */
export const layerOfQuestion = (answer: Pick<Answer, 'question'>): LayerId => readInnerId(answer.question)?.layer ?? '';
