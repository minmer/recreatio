/**
 * 2026-12-27 — A FINISHED VOICE (documentation/CANTORIUM.md "Finished voices"): the chosen takes, cuts and corrections of a row as ONE file
 * from the first to the last second of the song, sealed beside the takes (`TrackDoc.finished`). It holds the voice alone, without the
 * effects of the mix; the takes stay as they are. All finished voices of a session begin at the same moment and are equally long
 * (`SessionDoc.span`), so any choice of them fits together. Nothing is computed anew by itself: `finishedState` says when what a voice
 * was made of has changed since (`voicePrint`).
 *   finishVoice(…)      the file from the rendered takes, saved with the span (its caller renders: `ui/session/finishVoice.ts`)
 *   finishedAudio(…)    the finished voice opened again
 */

import type { LibraryStore, SaveInput } from '../../library/libraryStore';
import type { MediaRef } from '../../cogita/schema';
import { assembled, type TakeSamples } from '../dsp/regie/versions';
import { integratedLufs } from '../dsp/mix/loudness';
import { editsKey } from '../dsp/editList';
import { resample } from '../dsp/resample';
import { audioFile, FLAC_CODEC, readAudio, type AudioCodec } from './audio';
import { mustGet, saveOf, studioIndex, StudioError, type StudioIndex } from './docs';
import { SESSION, TRACK, type FinishedVoice, type SessionDoc, type TrackDoc } from './model';
import { printOf } from './review';
import { sungAs, sungOf } from './sung';

/** Room before the first beat (a breath) and after the last note, s; and the rate of every finished voice. */
export const LEAD_S = 1;
export const TAIL_S = 3;
export const FINISHED_RATE = 48000;

/** The takes a track plays and where: the comp's segments, else the active take whole. Pure. */
export function playedTakes(track: TrackDoc): { readonly take: string; readonly from?: number; readonly to?: number; readonly fadeMs?: number }[] {
  if (track.comp !== undefined && track.comp.segments.length > 0) return track.comp.segments.map((s) => ({ take: s.take, from: s.from, to: s.to, fadeMs: s.fadeMs }));
  return track.active === undefined ? [] : [{ take: track.active }];
}

/** A print of everything a finished voice is made of: takes, cuts, corrections, where they lie. */
export function voicePrint(index: StudioIndex, trackId: string): string {
  const track = index.tracks.get(trackId)?.doc;
  if (track === undefined) return '';
  return printOf(playedTakes(track).map((s) => {
    const take = index.takes.get(s.take)?.doc;
    return [take === undefined ? null : `${take.recordedAt}/${take.samples}`, take?.at ?? 0, take === undefined ? '' : editsKey(take.edits, 'A'), s.from ?? null, s.to ?? null, s.fadeMs ?? 0];
  }));
}

/** Everybody who is heard in a voice. */
export function singersIn(index: StudioIndex, trackId: string): string[] {
  const track = index.tracks.get(trackId)?.doc;
  if (track === undefined) return [];
  return [...new Set(playedTakes(track).flatMap((s) => { const take = index.takes.get(s.take)?.doc; return take === undefined ? [] : sungOf(take, track).voice ?? track.voice ?? []; }))];
}

export type FinishedState = { readonly kind: 'none' } | { readonly kind: 'work' } | { readonly kind: 'finished' | 'changed'; readonly voice: FinishedVoice };

/** Where a voice stands: nothing sung · in work · finished · changed since then. */
export function finishedState(index: StudioIndex, trackId: string): FinishedState {
  const track = index.tracks.get(trackId)?.doc;
  if (track?.finished !== undefined) return { kind: track.finished.print === voicePrint(index, trackId) ? 'finished' : 'changed', voice: track.finished };
  return { kind: track === undefined || !playedTakes(track).some((s) => index.takes.has(s.take)) ? 'none' : 'work' };
}

/** The stretch of the finished voices: the song with a little room; it only ever grows. Pure. */
export function spanFor(session: Pick<SessionDoc, 'span'>, songEnd: number | null, voiceEnd: number): { readonly from: number; readonly to: number } {
  const to = Math.ceil((songEnd ?? voiceEnd) + (songEnd === null ? 0 : TAIL_S));
  return { from: Math.min(session.span?.from ?? -LEAD_S, -LEAD_S), to: Math.max(session.span?.to ?? 0, to, 1) };
}

/** Silence at either end up to a longer span. Pure. */
function widened(x: Float32Array, was: { readonly from: number; readonly to: number }, span: { readonly from: number; readonly to: number }): Float32Array {
  const out = new Float32Array(Math.round((span.to - span.from) * FINISHED_RATE));
  const at = Math.round((was.from - span.from) * FINISHED_RATE);
  out.set(x.subarray(0, out.length - at), at);
  return out;
}

/** The voice over the span from its takes: the comp with its crossfades, 10 ms in and out at the very ends. Pure. */
export function voiceOver(track: TrackDoc, samples: ReadonlyMap<string, TakeSamples>, span: { readonly from: number; readonly to: number }): Float32Array {
  const at = new Map([...samples].map(([id, x]) => [id, x.sr === FINISHED_RATE ? x : { audio: resample(x.audio, x.sr, FINISHED_RATE), sr: FINISHED_RATE, at: x.at }] as const));
  const out = assembled(playedTakes(track).map((s) => ({ take: s.take, from: s.from ?? span.from, to: s.to ?? span.to, fadeMs: s.fadeMs ?? 0 })), (id) => at.get(id) ?? null, span.from, span.to, FINISHED_RATE);
  const n = Math.min(480, out.length >> 1);
  for (let i = 0; i < n; i += 1) { out[i]! *= i / n; out[out.length - 1 - i]! *= i / n; }
  return out;
}

export interface FinishInput {
  /** A take in its best quality, corrected. */
  readonly render: (take: string) => Promise<TakeSamples>;
  /** The end of the written song, session s (`null`: free singing). */
  readonly songEnd: number | null;
  readonly codec?: AudioCodec;
  readonly onProgress?: (done: number, total: number) => void;
}

/** FINISH A VOICE (or renew it). Finished voices that are shorter now get silence at their end, nothing else. */
export async function finishVoice(store: LibraryStore, trackId: string, input: FinishInput): Promise<FinishedVoice> {
  const codec = input.codec ?? FLAC_CODEC, start = studioIndex(store), track = mustGet(start.tracks, trackId).doc;
  /* What it is made of is noted before the work: a correction made meanwhile shows as „changed since". */
  const print = voicePrint(start, trackId), singers = singersIn(start, trackId), ids = [...new Set(playedTakes(track).map((s) => s.take))].filter((id) => start.takes.has(id));
  if (ids.length === 0) throw new StudioError('noAudio');
  const samples = new Map<string, TakeSamples>(), total = ids.length + 2;
  for (const id of ids) { samples.set(id, await input.render(id)); input.onProgress?.(samples.size, total); }
  const voiceEnd = Math.max(...playedTakes(track).flatMap((s) => { const x = samples.get(s.take); return x === undefined ? [] : [Math.min(s.to ?? Infinity, x.at + x.audio.length / x.sr)]; }));
  const span = spanFor(mustGet(start.sessions, track.session).doc, input.songEnd, voiceEnd);
  const y = voiceOver(track, samples, span), made: MediaRef[] = [];
  const put = async (x: Float32Array): Promise<MediaRef> => { const ref = await store.upload(await audioFile([x], FINISHED_RATE, 24, 'voice', codec)); made.push(ref); return ref; };
  const saves: SaveInput[] = [], gone: MediaRef[] = [];
  try {
    const file = await put(y);
    input.onProgress?.(ids.length + 1, total);
    const lufs = integratedLufs([y], FINISHED_RATE), now = studioIndex(store), session = mustGet(now.sessions, track.session).doc;
    const voice: FinishedVoice = { file, at: new Date().toISOString(), ...span, samples: y.length, print, sung: sungAs(track), ...(singers.length === 0 ? {} : { singers }), ...(Number.isFinite(lufs) ? { lufs: Math.round(lufs * 10) / 10 } : {}) };
    for (const other of now.tracksOf.get(track.session) ?? []) {
      const f = other.doc.finished;
      if (other.id === trackId || f === undefined || (f.from === span.from && f.to === span.to)) continue;
      const wider = widened(await finishedAudio(store, f, codec), f, span);
      saves.push(saveOf(other.id, TRACK, { ...mustGet(studioIndex(store).tracks, other.id).doc, finished: { ...f, ...span, samples: wider.length, file: await put(wider) } }));
      gone.push(f.file);
    }
    const mine = mustGet(studioIndex(store).tracks, trackId).doc;
    if (mine.finished !== undefined) gone.push(mine.finished.file);
    saves.push(saveOf(trackId, TRACK, { ...mine, finished: voice }), saveOf(track.session, SESSION, { ...session, span }));
    await store.saveAll(saves);
    input.onProgress?.(total, total);
    await store.removeFiles(gone).catch(() => undefined);
    return voice;
  } catch (e) {
    await store.removeFiles(made).catch(() => undefined);
    throw e;
  }
}

/** A finished voice opened: mono, `FINISHED_RATE`, from `voice.from`. */
export async function finishedAudio(store: LibraryStore, voice: FinishedVoice, codec: AudioCodec = FLAC_CODEC): Promise<Float32Array> {
  return (await readAudio(await store.fileBlob(voice.file), codec, voice.samples)).channels[0]!;
}
