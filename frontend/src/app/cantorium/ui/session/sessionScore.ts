/**
 * 2026-12-25 — THE SESSION'S SCORE AND TIME LINE ON SCREEN (documentation/CANTORIUM.md "Data model", MUSIC.md): the sheet
 * music of a session read once per file (`store/score.ts` `loadScoreFile` → `music/score/mxl.ts` `readScoreFile`, cached by the file's
 * SHA-256), and the time line every screen draws against. In free mode there is no MusicXML: the time line is a score of empty bars
 * at the session's tempo and meter (`engine/headphoneMix.ts` `meterScore`), so the click, the count-in and the bar numbers come from
 * the same score core.
 *
 * The free-mode tempo and meter are kept in the session's settings under `free` (`{ bpm, beats, beatType }`; the stored settings
 * keep keys the model does not name — `store/docs.ts` `readSession` spreads them). `SessionSettings` in `store/model.ts` does not
 * declare it yet (CANTORIUM.md "Decisions"); until it does, it is read and written here only.
 */

import { forgetOnLeaving } from '../../../core/leaving';
import { useEffect, useState } from 'react';
import { readScoreFile } from '../../../music/score/mxl';
import type { Score } from '../../../music/score/score';
import { beatOf, quartersAt, secondsAt } from '../../../music/score/tempo';
import type { LibraryStore } from '../../../library/libraryStore';
import { meterScore } from '../../engine/headphoneMix';
import type { SessionDoc, SessionSettings } from '../../store/model';
import { loadScoreFile } from '../../store/score';

/** The tempo and meter of a session without a score. */
export interface FreeMeter {
  readonly bpm: number;
  readonly beats: number;
  readonly beatType: number;
}

export const DEFAULT_FREE: FreeMeter = { bpm: 90, beats: 4, beatType: 4 };

/** The meters a free session offers. */
export const METERS: readonly (readonly [number, number])[] = [[2, 4], [3, 4], [4, 4], [6, 8], [2, 2], [5, 4], [7, 8], [12, 8]];

/** How many bars the free time line holds (at 90 bpm in 4/4 about 21 minutes). */
const FREE_BARS = 480;

/** The free-mode tempo and meter of a session's settings. Pure. */
export function freeMeterOf(settings: SessionSettings): FreeMeter {
  const f: Partial<FreeMeter> | undefined = settings.free;
  const bpm = typeof f?.bpm === 'number' && f.bpm >= 30 && f.bpm <= 300 ? f.bpm : DEFAULT_FREE.bpm;
  const beats = typeof f?.beats === 'number' && f.beats >= 1 && f.beats <= 16 ? Math.round(f.beats) : DEFAULT_FREE.beats;
  const beatType = f?.beatType === 2 || f?.beatType === 4 || f?.beatType === 8 ? f.beatType : DEFAULT_FREE.beatType;
  return { bpm, beats, beatType };
}

/** Settings with another free-mode tempo and meter. Pure. */
export const withFreeMeter = (settings: SessionSettings, free: FreeMeter): SessionSettings =>
  ({ ...settings, free: { bpm: free.bpm, beats: free.beats, beatType: free.beatType === 2 || free.beatType === 8 ? free.beatType : 4 } });

/** The time line of a session: its score, or empty bars at its free tempo. Pure. */
export function timelineOf(session: SessionDoc, score: Score | null): Score {
  if (score !== null) return score;
  const f = freeMeterOf(session.settings);
  return meterScore(f.bpm, f.beats, f.beatType, FREE_BARS);
}

/** The length of a score's music, seconds. Pure. */
export const scoreSeconds = (score: Score): number => secondsAt(score, score.length);

/** The tempo in force at a session time (quarter notes per minute). Pure. */
export function bpmAt(score: Score, seconds: number): number {
  const q = quartersAt(score, Math.max(0, seconds));
  let bpm = score.tempo[0]?.bpm ?? 120;
  for (const p of score.tempo) if (p.at <= q + 1e-9) bpm = p.bpm;
  return bpm;
}

/** Bar (its printed number) and beat (1-based, whole) of a session time. Pure. */
export function barBeatAt(score: Score, seconds: number): { readonly bar: string; readonly beat: number } {
  const b = beatOf(score, quartersAt(score, Math.max(0, seconds)));
  return { bar: b.label, beat: Math.floor(b.beat + 1e-6) };
}

/** Minutes and seconds with tenths: 1:05.3. Pure. */
export function clockLabel(seconds: number): string {
  /* Rounded to tenths first: 129.96 s is 2:10.0, never 2:010.0 (the seconds rounded up to 10.0 after the padding was chosen). */
  const tenths = Math.round(Math.max(0, seconds) * 10);
  const m = Math.floor(tenths / 600);
  const rest = tenths - m * 600;
  return `${m}:${rest < 100 ? '0' : ''}${(rest / 10).toFixed(1)}`;
}

const parsed = new Map<string, Promise<Score>>();

/** The score of a session (null without one), read once per file. */
export function sessionScore(store: LibraryStore, session: SessionDoc): Promise<Score | null> {
  const src = session.score;
  if (src === undefined) return Promise.resolve(null);
  const key = `${store.libraryId}:${src.sha256}:${src.file.file}`;
  let p = parsed.get(key);
  if (p === undefined) {
    p = (async () => {
      const blob = await loadScoreFile(store, src);
      if (blob === null) throw new Error('score.notMusicXml');
      return readScoreFile(new Uint8Array(await blob.arrayBuffer()), src.fileName);
    })();
    p.catch(() => parsed.delete(key));
    parsed.set(key, p);
  }
  return p;
}

type ScoreLoad =
  | { readonly state: 'none' }
  | { readonly state: 'loading' }
  | { readonly state: 'ready'; readonly score: Score }
  | { readonly state: 'failed'; readonly error: unknown };

/** The session's score as a screen needs it (loading, ready, failed, or none in free mode). */
export function useSessionScore(store: LibraryStore, session: SessionDoc | null): ScoreLoad {
  const key = session?.score === undefined ? '' : `${session.score.sha256}:${session.score.file.file}`;
  const [load, setLoad] = useState<ScoreLoad>({ state: key === '' ? 'none' : 'loading' });
  useEffect(() => {
    if (session === null || key === '') { setLoad({ state: 'none' }); return undefined; }
    let alive = true;
    setLoad({ state: 'loading' });
    sessionScore(store, session).then(
      (score) => { if (alive) setLoad(score === null ? { state: 'none' } : { state: 'ready', score }); },
      (error: unknown) => { if (alive) setLoad({ state: 'failed', error }); }
    );
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, key]);
  return load;
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  parsed.clear();
});
