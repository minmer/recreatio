/**
 * 2026-12-27 — THE FINISHED VOICES OF THE BASE (documentation/CANTORIUM.md "A song of a wider circle"): what stands in the recordings of this
 * session's sheet music, in a circle everybody in the studio can read, and is not from this session. Nothing of it is stored here: it is read
 * from the Library each time, so the base never learns who builds on it, and nobody changes it from here. In the session such a voice is heard
 * in the headphones, picked per written voice, and mixed with mine (`MixDoc.voices` only points at it).
 *   baseVoicesOf(…)   which they are            heardOf(…)      which are heard: my choice on this device, else one singer for every voice I have not sung
 *   mixVoiceNow(…)    how a voice a mix points at stands now: there, replaced by a newer one, gone — or nobody knows yet
 *   baseSound(…)      one for the headphones (the small copy)      baseMaster(…)   one for the mix (the lossless file; `null`: that file is gone)
 */
import { forgetOnLeaving } from '../../../core/leaving';
import { createContext, useContext, useMemo, useState } from 'react';
import type { MediaRef } from '../../../cogita/schema';
import type { Me } from '../../../core/me';
import { additionsTo } from '../../../library/additions';
import type { LibraryStore } from '../../../library/libraryStore';
import { addedLines, linesOf, rowsOf, type VoiceLine } from '../../../library/voices/lines';
import { storeOfLine, VoiceShelf } from '../../../library/voices/voiceAudio';
import { resample } from '../../dsp/resample';
import { FLAC_CODEC, readAudio } from '../../store/audio';
import { studioIndex, type Doc } from '../../store/docs';
import type { MixVoice, SessionDoc, TrackDoc } from '../../store/model';
import type { Place } from '../../store/publish';
import type { OpenStudio } from '../../store/studio';
import { isBaseFor } from '../libraryScores';
import type { BaseSource } from '../record/rig';
import { recordingsOfSong, useSongPlaces } from './songPlaces';

export interface BaseVoice {
  /** `base:` and the line: the same when the voice is replaced or moves to another circle. */
  readonly id: string;
  readonly line: VoiceLine;
  /** The written voice and the name of its circle. */
  readonly name: string;
  readonly circle: string;
  readonly part?: NonNullable<TrackDoc['part']>;
}

export const BASE = 'base:';
const low = (s: string): string => s.toLowerCase();

/** Session time of the first sample of a voice's file. Pure. */
export const startOf = (line: Pick<VoiceLine, 'lead'>): number => (line.lead === 0 ? 0 : -line.lead);

/** `isBase`: whether everybody in the studio reads this place. */
export function baseVoicesOf(session: SessionDoc, places: readonly Place[], isBase: (p: Place) => boolean, circleName: (libraryId: string) => string): BaseVoice[] {
  const wide = places.filter(isBase), own = new Set((session.published ?? []).flatMap((r) => Object.values(r.lines ?? {})));
  const lines = recordingsOfSong(session, wide).flatMap((r) => [
    ...linesOf(r.place.store.own(r.id)!, r.place.store.libraryId),
    ...additionsTo(r.id, wide.map((p) => p.store)).flatMap((a) => addedLines(a.entry, a.libraryId))
  ]);
  /* Only voices on the time line of the song: a file whose beginning nobody wrote down cannot be laid under the music. */
  return rowsOf(lines.filter((l) => l.seconds > 0 && !own.has(l.id))).flatMap((row) => row.lines.map((line): BaseVoice => {
    const [partId, voice] = line.part.split('/');
    return { id: `${BASE}${line.id}`, line, name: row.name, circle: circleName(line.library), ...(partId === undefined || partId === '' || voice === undefined ? {} : { part: { partId, voice } }) };
  }));
}

const rowKey = (v: BaseVoice): string => (v.part === undefined ? low(v.name) : `${v.part.partId}/${v.part.voice}`);

/** What sounds in the headphones: as chosen here, else the first singer of every written voice this session has not sung itself. Pure. */
export function heardOf(voices: readonly BaseVoice[], tracks: readonly Pick<Doc<TrackDoc>, 'doc'>[], chosen: Readonly<Record<string, boolean>>): ReadonlySet<string> {
  const sung = new Set(tracks.flatMap((x) => (x.doc.takes.length > 0 && x.doc.part !== undefined ? [`${x.doc.part.partId}/${x.doc.part.voice}`] : []))), taken = new Set<string>(), out = new Set<string>();
  for (const v of voices) if (chosen[v.id] === true) { out.add(v.id); taken.add(rowKey(v)); }
  for (const v of voices) {
    const key = rowKey(v);
    if (chosen[v.id] !== undefined || taken.has(key) || sung.has(key)) continue;
    out.add(v.id); taken.add(key);
  }
  return out;
}

/** A voice as a mix points at it from now on. Pure. */
export const mixVoiceOf = (v: BaseVoice): MixVoice => ({ file: { ...v.line.file, library: v.line.library }, name: v.name, at: startOf(v.line) });

export interface MixVoiceNow {
  /** `replaced`: another file stands there now — the mix keeps its own until somebody takes the new one. `waiting`: the Libraries are not read yet. */
  readonly state: 'here' | 'replaced' | 'gone' | 'waiting';
  /** What the mix plays (`null`: a voice that was taken away is not played, even where this device still has it). */
  readonly file: MediaRef | null;
  readonly voice?: BaseVoice;
}

/** Moved to another circle it has a new file number and is the same voice, byte for byte. Pure. */
export function mixVoiceNow(id: string, v: MixVoice, base: Pick<Base, 'voices' | 'known'>): MixVoiceNow {
  const voice = base.voices.find((x) => x.id === id);
  if (voice === undefined) return base.known ? { state: 'gone', file: null } : { state: 'waiting', file: v.file };
  const { file, library } = voice.line, now = { ...file, library };
  if (low(file.file) === low(v.file.file)) return { state: 'here', file: now, voice };
  return file.sha256 !== undefined && file.sha256 === v.file.sha256 && startOf(voice.line) === v.at ? { state: 'here', file: now, voice } : { state: 'replaced', file: v.file, voice };
}

/* -- Sound ---------------------------------------------------------------------------------------------------------------------------- */

const shelf = new VoiceShelf();
export interface BaseSound { readonly audio: Float32Array; readonly sr: number; readonly at: number }
const sounds = new Map<string, Promise<BaseSound>>();

/** For the headphones, at this rate and its suggested loudness; the small copy stays on this device for work without a network. */
export function baseSound(line: VoiceLine, sr: number): Promise<BaseSound> {
  const key = `${line.listen.file}@${sr}`;
  let p = sounds.get(key);
  if (p === undefined) {
    p = shelf.load(line).then((v) => {
      void storeOfLine(line.library).then((s) => s?.keepFileHere(line.listen)).catch(() => undefined);
      const gain = 10 ** (line.gain / 20), raw = v.buffer.getChannelData(0).subarray(v.skip).map((x) => x * gain);
      return { audio: v.buffer.sampleRate === sr ? raw : resample(raw, v.buffer.sampleRate, sr), sr, at: startOf(line) };
    });
    p.catch(() => sounds.delete(key));
    sounds.set(key, p);
  }
  return p;
}

/** The lossless file a mix points at, wherever it lies; `null`: it is gone from there and this device has not kept it. */
export async function baseMaster(studio: LibraryStore, file: MediaRef, homes: readonly string[]): Promise<{ readonly audio: Float32Array; readonly sr: number } | null> {
  for (const id of new Set([...(file.library === undefined ? [] : [file.library]), ...homes])) {
    const store = await studio.elsewhere(id), blob = await store?.fileBlob({ ...file, library: id }).catch(() => null) ?? null;
    if (blob === null || store === null) continue;
    void store.keepFileHere({ ...file, library: id }).catch(() => undefined);
    const a = await readAudio(blob, FLAC_CODEC);
    return { audio: a.channels[0]!, sr: a.sr };
  }
  return null;
}

/* -- On screen --------------------------------------------------------------------------------------------------------------------------- */

export interface Base {
  readonly voices: readonly BaseVoice[];
  /** The Libraries are read: what is not among `voices` is not there. */
  readonly known: boolean;
  readonly heard: ReadonlySet<string>;
  readonly hear: (id: string, on: boolean) => void;
}

const NONE: Base = { voices: [], known: false, heard: new Set(), hear: () => undefined };
export const BaseContext = createContext<Base>(NONE);
export const useBase = (): Base => useContext(BaseContext);
/** Those that are heard, as sources of the headphones (`record/rig.ts`). */
export const heardSources = (base: Base): BaseSource[] => base.voices.filter((v) => base.heard.has(v.id)).map(sourceOf);
export const sourceOf = (v: BaseVoice): BaseSource => ({ id: v.id, ...(v.part === undefined ? {} : { part: v.part }), sound: (sr) => baseSound(v.line, sr) });

const KEY = 'cantorium.base.v1.';
function stored(session: string): Record<string, boolean> {
  try { const v = JSON.parse(localStorage.getItem(KEY + session) ?? '{}') as unknown; return typeof v === 'object' && v !== null ? Object.fromEntries(Object.entries(v).filter((e): e is [string, boolean] => typeof e[1] === 'boolean')) : {}; } catch { return {}; }
}

export function useBaseVoices(me: Me, studio: OpenStudio, sessionId: string, session: SessionDoc | null): Base {
  const { libraries, places, failed } = useSongPlaces(me, studio, session);
  const [chosen, setChosen] = useState(() => stored(sessionId));
  const voices = useMemo(() => {
    if (session === null || libraries === null) return [];
    const row = (id: string) => libraries.find((l) => low(l.libraryId) === low(id));
    return baseVoicesOf(session, places, (p) => { const l = row(p.store.libraryId); return l !== undefined && isBaseFor(l, studio.library.areaId); }, (id) => row(id)?.name ?? '');
  }, [session, libraries, places, studio.library.areaId]);
  const tracks = studioIndex(studio.store).tracksOf.get(sessionId) ?? [];
  const heard = heardOf(voices, tracks, chosen), key = [...heard].join(' ');
  return useMemo((): Base => ({
    voices, known: failed === null && libraries !== null && places.length === libraries.length, heard,
    hear: (id, on) => setChosen((c) => {
      /* The one that sounded by itself stays chosen when another singer comes in beside it. */
      const next = { ...Object.fromEntries([...heard].map((x) => [x, true])), ...c, [id]: on };
      try { localStorage.setItem(KEY + sessionId, JSON.stringify(next)); } catch { /* only for now */ }
      return next;
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` names what is heard
  }), [voices, libraries, places, failed, key, sessionId]);
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  sounds.clear();
});
