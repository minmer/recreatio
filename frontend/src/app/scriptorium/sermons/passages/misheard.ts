/**
 * WORDS THAT WERE MISHEARD (2026-12-27) — an error of the transcript, not of the speaker: an open point with the place in the recording, what
 * the transcript says and what was probably said. Taking the proposal changes the words in the transcript at that place and nowhere else;
 * the cues stay as they were heard, so the corrected word keeps its time (`alignWords`).
 */

import { isAnswered } from '../../openPoints';
import { itemsOf, str, type EntryData } from '../../../library/libraryKinds';
import { alignWords, foldWord, readCues, timedWords, type TimedWord } from './cues';

export interface Misheard { readonly id: string; readonly text: string; readonly from: number; readonly to: number; readonly heard: string; readonly likely: string }

export const misheardIn = (data: EntryData): Misheard[] => itemsOf(data, 'questions').flatMap((q) => {
  const heard = str(q, 'heard').trim();
  if (isAnswered(q) || heard === '' || typeof q.from !== 'number') return [];
  return [{ id: str(q, 'id'), text: str(q, 'text').trim(), from: q.from, to: typeof q.to === 'number' && q.to > q.from ? q.to : q.from + 4, heard, likely: str(q, 'likely').trim() }];
}).sort((a, b) => a.from - b.from);

export interface TextWord { readonly word: string; readonly start: number; readonly end: number }
/** The words of a transcript with their place in it, without its time marks ("[12:40]"). */
export function textWords(text: string): TextWord[] {
  const out: TextWord[] = [];
  for (const m of text.matchAll(/\[(?:\d+:)?\d+:\d{2}\]|\S+/g)) if (!/^\[(?:\d+:)?\d+:\d{2}\]$/.test(m[0])) out.push({ word: m[0], start: m.index, end: m.index + m[0].length });
  return out;
}

/** Every word of the transcript with its time in the recording: the cues say when, the transcript says what. */
export function transcriptTimes(transcript: string, cues: readonly TimedWord[]): { readonly words: readonly TextWord[]; readonly times: readonly { at: number; end: number }[] } {
  const words = textWords(transcript);
  return { words, times: cues.length === 0 ? [] : alignWords(words.map((w) => w.word), cues) };
}

/** Where `heard` stands in the transcript nearest to its moment; `null`: it does not stand there (any more). */
export function heardAt(data: EntryData, heard: string, from: number): { readonly start: number; readonly end: number } | null {
  const transcript = str(data, 'transcript');
  const wanted = heard.split(/\s+/).map(foldWord).filter((w) => w !== '');
  if (wanted.length === 0 || transcript === '') return null;
  const { words, times } = transcriptTimes(transcript, timedWords(readCues(str(data, 'cues'))));
  const folded = words.map((w) => foldWord(w.word));
  let best: { start: number; end: number; away: number } | null = null;
  for (let i = 0; i + wanted.length <= folded.length; i += 1) {
    if (!wanted.every((w, k) => folded[i + k] === w)) continue;
    const away = times[i] === undefined ? i : Math.abs(times[i]!.at - from * 1000);
    if (best === null || away < best.away) best = { start: words[i]!.start, end: words[i + wanted.length - 1]!.end, away };
  }
  return best === null ? null : { start: best.start, end: best.end };
}

/** Where `heard` stands among words that are shown, nearest to a moment (ms); `to` 0: nowhere. */
export function heardAmong(words: readonly { readonly word: string; readonly at: number }[], heard: string, near: number): { readonly from: number; readonly to: number } {
  const wanted = heard.split(/\s+/).map(foldWord).filter((w) => w !== '');
  let best = { from: 0, to: 0, away: Infinity };
  if (wanted.length === 0) return best;
  const folded = words.map((w) => foldWord(w.word));
  for (let i = 0; i + wanted.length <= folded.length; i += 1) { const away = Math.abs(words[i]!.at - near); if (away < best.away && wanted.every((w, k) => folded[i + k] === w)) best = { from: i, to: i + wanted.length, away }; }
  return best;
}

/** The new words in the place of the old, with the sign that closed the old ones and their capital letter. */
function fitting(old: string, words: string): string {
  const close = /[.,;:!?…”"»)]+$/u.exec(old)?.[0] ?? '';
  const open = /^[„“"«(]+/u.exec(old)?.[0] ?? '';
  const first = old.slice(open.length).charAt(0);
  const cap = first !== first.toLowerCase() ? words.charAt(0).toUpperCase() + words.slice(1) : words;
  return `${open !== '' && cap.startsWith(open) ? '' : open}${cap}${/[.,;:!?…”"»)]$/u.test(cap) ? '' : close}`;
}

export type HeardAnswer = { readonly how: 'likely' } | { readonly how: 'heard' } | { readonly how: 'other'; readonly words: string };

/**
 * The patch of a delivery that answers a misheard place. `placed: false`: the words are no longer in the transcript; the point is answered all
 * the same, with the words, and nothing is changed. Undo: the fields as they were (`undo`).
 */
export function answerHeard(data: EntryData, id: string, answer: HeardAnswer): { readonly patch: EntryData; readonly undo: EntryData; readonly placed: boolean } {
  const one = misheardIn(data).find((m) => m.id === id);
  const undo: EntryData = { transcript: str(data, 'transcript'), questions: itemsOf(data, 'questions') };
  if (one === undefined) return { patch: {}, undo, placed: false };
  const words = answer.how === 'heard' ? one.heard : answer.how === 'likely' ? one.likely : answer.words.trim();
  const questions = itemsOf(data, 'questions').map((q) => (str(q, 'id') === id ? { ...q, answer: words, done: 'yes' } : q));
  if (answer.how === 'heard' || words === '') return { patch: { questions }, undo, placed: true };
  const at = heardAt(data, one.heard, one.from);
  if (at === null) return { patch: { questions }, undo, placed: false };
  const t = str(data, 'transcript');
  return { patch: { questions, transcript: `${t.slice(0, at.start)}${fitting(t.slice(at.start, at.end), words)}${t.slice(at.end)}` }, undo, placed: true };
}
