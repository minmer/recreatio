/**
 * 2026-12-25 — TAKES (documentation/CANTORIUM.md "Data model", order §0.1, §1.2): a kept take is stored as lossless FLAC (24-bit),
 * sealed and uploaded in pieces (`LibraryStore.upload`: every recording goes pieced), and named by a `TakeDoc` with where it sits,
 * how it was made and its edits. Its audio is NEVER changed after that: `updateTake` cannot touch the file, the rate, the length or
 * the bit depth; corrections are edit lists, renders are a cache (`renders.ts`). Saving a take and adding it to its track's lanes is
 * one write (all or nothing); a failed write takes the uploaded file away again.
 *
 * Also: the take the recording engine recovered after a crash (`engine/recovery.ts` `RecordedTake`: `{ takeId, channels, sr, journal }`
 * and its levels) — each lane saved under an id fixed by the recording's id, so saving it twice keeps one take — and the room tone of
 * a session (3 s before the first take).
 */

import type { LibraryStore } from '../../library/libraryStore';
import { isUuid } from '../../library/library';
import { newId } from '../../core/ids';
import { isObject } from '../../core/jsonKit';
import { EMPTY_EDITS, type EditList } from '../dsp/types';
import { REVIEW, SESSION, TAKE, TRACK, type DeviceProfile, type SessionDoc, type SungAs, type TakeDoc, type TrackDoc } from './model';
import { reviewWithoutTake } from './review';
import { audioFile, checkChannels, FLAC_CODEC, levelOf, readAudio, type AudioCodec, type DecodedAudio } from './audio';
import { filesOfDoc, mustGet, refOf, saveOf, studioIndex, StudioError, type Doc } from './docs';
import { sungAs } from './sung';

/* -- Saving a take ------------------------------------------------------------------------------------------------------------ */

/** A take as the recorder hands it over (`engine/recorder.ts`), placed in a session and on a track. */
interface NewTake {
  readonly session: string;
  readonly track: string;
  readonly channels: readonly Float32Array[];
  readonly sr: number;
  /** Session time (s) of the first sample, latency already taken off. */
  readonly at: number;
  readonly latencyMs: number;
  readonly driftPpm: number;
  readonly device: DeviceProfile;
  readonly bits?: 16 | 24;
  /** Measured by the recorder; measured here when missing. */
  readonly peakDb?: number;
  readonly clipped?: boolean;
  readonly recordedAt?: string;
  readonly bleed?: TakeDoc['bleed'];
  readonly edits?: EditList;
  readonly aligned?: boolean;
  /** What it was sung as (default: what its row says now). */
  readonly sung?: SungAs;
  /** Its sound, already as a file. */
  readonly file?: File;
  /** An id chosen before (a recovered take keeps the id it was recorded under). */
  readonly id?: string;
}

interface FileOptions {
  readonly codec?: AudioCodec;
  readonly onProgress?: (done: number, total: number) => void;
  readonly signal?: AbortSignal;
}

interface SaveTakeOptions extends FileOptions {
  /** Make it the track's playing take (default: when the track has neither an active take nor a comp). */
  readonly activate?: boolean;
}

/** The track a new take goes onto: its lanes with the take at the end, and the take playing when asked (or nothing else plays). */
function trackWithTake(track: TrackDoc, takeId: string, activate?: boolean): TrackDoc {
  const takes = track.takes.includes(takeId) ? track.takes : [...track.takes, takeId];
  const plays = activate ?? (track.active === undefined && track.comp === undefined);
  return { ...track, takes, ...(plays ? { active: takeId } : {}) };
}

/**
 * SAVE A KEPT TAKE: FLAC (24-bit unless said), sealed, in pieces; then the take and its track in one write. Returns the stored take.
 * An `id` that already names a take of this store returns that take unchanged (nothing is uploaded twice).
 */
export async function saveTake(store: LibraryStore, take: NewTake, options: SaveTakeOptions = {}): Promise<Doc<TakeDoc>> {
  const index = studioIndex(store);
  if (take.id !== undefined) {
    const known = index.takes.get(take.id);
    if (known !== undefined) return known;
  }
  const track = mustGet(index.tracks, take.track);
  if (track.doc.session !== take.session) throw new StudioError('trackOfOtherSession', { track: take.track });
  mustGet(index.sessions, take.session);
  const samples = checkChannels(take.channels);
  const bits = take.bits ?? 24;
  const codec = options.codec ?? FLAC_CODEC;
  const level = take.peakDb === undefined || take.clipped === undefined ? levelOf(take.channels) : null;
  const file = take.file ?? await audioFile(take.channels, take.sr, bits, 'take', codec);
  const ref = await store.upload(file, options.onProgress, options.signal);
  const id = take.id ?? newId();
  const doc: TakeDoc = {
    v: 1, session: take.session, track: take.track, file: ref, sampleRate: take.sr, samples, bits, at: take.at,
    latencyMs: take.latencyMs, driftPpm: take.driftPpm, device: take.device,
    peakDb: take.peakDb ?? level!.peakDb, clipped: take.clipped ?? level!.clipped,
    recordedAt: take.recordedAt ?? new Date().toISOString(), edits: take.edits ?? EMPTY_EDITS, accepted: [], rejected: [],
    ...(take.bleed === undefined ? {} : { bleed: take.bleed }), ...(take.aligned === undefined ? {} : { aligned: take.aligned }),
    sung: take.sung ?? sungAs(track.doc)
  };
  try {
    const now = mustGet(studioIndex(store).tracks, take.track);
    await store.saveAll([saveOf(id, TAKE, doc), saveOf(take.track, TRACK, trackWithTake(now.doc, id, options.activate))]);
  } catch (e) {
    await store.removeFiles([ref]).catch(() => undefined);
    throw e;
  }
  return mustGet(studioIndex(store).takes, id);
}

/** A take's audio, decoded — exactly what was stored (the length is checked against the take). */
export async function loadTakeAudio(store: LibraryStore, take: TakeDoc, options: { readonly codec?: AudioCodec } = {}): Promise<DecodedAudio> {
  return readAudio(await store.fileBlob(take.file), options.codec ?? FLAC_CODEC, take.samples);
}

/* -- Changing a take: never its audio ------------------------------------------------------------------------------------------ */

/** What may change on a stored take. Its audio (file, rate, length, bits, device, time of recording) never does. */
type TakePatch = Partial<Pick<TakeDoc, 'at' | 'edits' | 'accepted' | 'rejected' | 'bleed' | 'aligned' | 'note'>>;

/** A take with a patch: only the fields of `TakePatch`, whatever else the patch carries. Pure. */
function patchTake(doc: TakeDoc, patch: TakePatch): TakeDoc {
  const allowed: (keyof TakePatch)[] = ['at', 'edits', 'accepted', 'rejected', 'bleed', 'aligned', 'note'];
  const next: Record<string, unknown> = { ...doc };
  for (const key of allowed) if (key in patch) { const v = patch[key]; if (v === undefined) delete next[key]; else next[key] = v; }
  return next as unknown as TakeDoc;
}

export async function updateTake(store: LibraryStore, id: string, patch: TakePatch): Promise<TakeDoc> {
  const take = mustGet(studioIndex(store).takes, id);
  const doc = patchTake(take.doc, patch);
  await store.save(saveOf(id, TAKE, doc));
  return doc;
}

/* -- Deleting a take ------------------------------------------------------------------------------------------------------------ */

/** A track without a take: out of its lanes, out of the comp, not playing it; another track no longer guided by it. Pure. */
export function trackWithoutTake(track: TrackDoc, takeId: string): TrackDoc {
  const takes = track.takes.filter((t) => t !== takeId);
  const next: Record<string, unknown> = { ...track, takes };
  if (track.active === takeId) { if (takes[0] === undefined) delete next.active; else next.active = takes[0]; }
  if (track.comp !== undefined) {
    const segments = track.comp.segments.filter((s) => s.take !== takeId);
    if (segments.length === 0) delete next.comp; else next.comp = { ...track.comp, segments };
  }
  if (track.guide?.take === takeId) { const { take: _gone, ...guide } = track.guide; void _gone; next.guide = guide; }
  return next as unknown as TrackDoc;
}

/** DELETE A TAKE with its files (audio, analysis cache, renders) and its saved history, and out of the track's review, in one write. */
export async function deleteTake(store: LibraryStore, id: string): Promise<void> {
  const index = studioIndex(store);
  const take = mustGet(index.takes, id);
  const changed = [...index.tracks.values()].filter((t) => t.id === take.doc.track || t.doc.guide?.take === id || t.doc.takes.includes(id));
  const history = index.histories.get(id);
  const remove = [id, ...(history === undefined ? [] : [history])];
  const files = filesOfDoc(TAKE, take.entry.data, store.libraryId);
  const review = index.reviews.get(take.doc.track);
  await store.saveAll([
    ...changed.map((t) => saveOf(t.id, TRACK, trackWithoutTake(t.doc, id))), ...(review === undefined ? [] : [saveOf(review.id, REVIEW, reviewWithoutTake(review.doc, id))])
  ], undefined, remove);
  await store.removeFiles(files);
}

/* -- A take recovered after a crash ------------------------------------------------------------------------------------------- */

/** What the recording engine rebuilt from its chunks (`engine/recovery.ts` `RecordedTake`; only these of its fields are read). */
interface RecoveredTake {
  readonly takeId: string;
  readonly channels: readonly Float32Array[];
  readonly sr: number;
  /** The journal written while recording (`RecJournal`: started, device, latency — and the session and track, when it knew them). */
  readonly journal: Readonly<Record<string, unknown>>;
  /** As the engine finished it: latency to take off, drift corrected by resampling (absent: none), levels (absent: measured here). */
  readonly latencyMs?: number;
  readonly driftPpm?: number;
  readonly peakDb?: number;
  readonly clipped?: boolean;
  readonly sung?: SungAs;
}

/**
 * Where a recovered take goes: `session`/`track`/`device` when the journal did not know them; `at` its session time (latency off);
 * `pass` one lane of a cycle take (`lanesOfTake` gives each lane's channels and `at`) — every lane is a take of its own.
 */
interface RecoveredPlace {
  readonly session?: string;
  readonly track?: string;
  readonly device?: DeviceProfile;
  readonly at?: number;
  readonly pass?: number;
}

/**
 * The id of the take of lane `pass` of the recording `takeId`: pass 0 is the recording's own id, any other a fixed id made from it
 * (the same on every try, so saving a lane twice keeps one take). Pure.
 */
export function laneTakeId(takeId: string, pass: number): string {
  const id = takeId.toLowerCase();
  if (pass === 0) return id;
  const s = `${id}/${pass}`;
  let a = 0x811c9dc5;
  let b = 0x050c5d1f;
  for (let i = 0; i < s.length; i++) {
    a = Math.imul(a ^ s.charCodeAt(i), 0x01000193) >>> 0;
    b = Math.imul(b ^ s.charCodeAt(i), 0x01000193) >>> 0;
  }
  return `${id.slice(0, 24)}${a.toString(16).padStart(8, '0')}${b.toString(16).padStart(8, '0').slice(0, 4)}`;
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const text = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined);

/** The device profile the journal names, if it names a whole one (`null`: recorded without a calibrated profile). Pure. */
function journalDevice(v: unknown): DeviceProfile | undefined {
  if (!isObject(v) || typeof v.inputId !== 'string' || typeof v.sampleRate !== 'number') return undefined;
  return v as unknown as DeviceProfile;
}

/** When the recording started (ISO), from a journal that wrote a time (ISO or milliseconds). Pure. */
function journalStart(j: Readonly<Record<string, unknown>>): string | undefined {
  const at = j.started ?? j.startedAt ?? j.recordedAt;
  if (typeof at === 'string' && !Number.isNaN(Date.parse(at))) return new Date(at).toISOString();
  if (typeof at === 'number' && at > 1e11) return new Date(at).toISOString();
  return undefined;
}

/**
 * A RECOVERED TAKE AS A TAKE: placed where the journal says (or `where` says, when the journal did not know), under the id it was
 * recorded with (`laneTakeId`; an id that is no UUID gets a new one). Not made the playing take. `already`: it had been saved
 * before. When every lane is saved (`already` or not), the engine deletes the chunks (`discardTake`).
 */
export async function saveRecoveredTake(
  store: LibraryStore, recovered: RecoveredTake, where: RecoveredPlace = {}, options: FileOptions = {}
): Promise<{ readonly take: Doc<TakeDoc>; readonly already: boolean }> {
  const j = recovered.journal;
  const id = isUuid(recovered.takeId) ? laneTakeId(recovered.takeId, where.pass ?? 0) : newId();
  const known = studioIndex(store).takes.get(id);
  if (known !== undefined) return { take: known, already: true };
  const session = text(j.session) ?? text(j.sessionId) ?? where.session;
  const track = text(j.track) ?? text(j.trackId) ?? where.track;
  const device = journalDevice(j.device) ?? where.device;
  if (session === undefined || track === undefined || device === undefined) throw new StudioError('recoveredNoTrack', { take: recovered.takeId });
  const latencyMs = num(recovered.latencyMs) ?? num(j.latencyMs) ?? device.latencyMs;
  const recordedAt = journalStart(j);
  const take = await saveTake(store, {
    id, session, track, channels: recovered.channels, sr: recovered.sr, at: where.at ?? num(j.at) ?? 0, latencyMs,
    driftPpm: num(recovered.driftPpm) ?? 0, device,
    ...(recovered.peakDb === undefined || recovered.clipped === undefined ? {} : { peakDb: recovered.peakDb, clipped: recovered.clipped }),
    ...(recordedAt === undefined ? {} : { recordedAt }), ...(recovered.sung === undefined ? {} : { sung: recovered.sung })
  }, { ...options, activate: false });
  return { take, already: false };
}

/* -- Room tone --------------------------------------------------------------------------------------------------------------- */

/** THE ROOM TONE OF A SESSION (3 s before the first take): stored like a take; the one before goes. */
export async function setRoomTone(
  store: LibraryStore, sessionId: string, tone: { readonly channels: readonly Float32Array[]; readonly sr: number; readonly noiseDb: number; readonly at?: string },
  options: FileOptions = {}
): Promise<SessionDoc> {
  mustGet(studioIndex(store).sessions, sessionId);
  const file = await audioFile(tone.channels, tone.sr, 24, 'room', options.codec ?? FLAC_CODEC);
  const ref = await store.upload(file, options.onProgress, options.signal);
  const now = mustGet(studioIndex(store).sessions, sessionId);
  const before = refOf(now.doc.roomTone?.file);
  const doc: SessionDoc = { ...now.doc, roomTone: { file: ref, noiseDb: tone.noiseDb, at: tone.at ?? new Date().toISOString() } };
  try {
    await store.save(saveOf(sessionId, SESSION, doc));
  } catch (e) {
    await store.removeFiles([ref]).catch(() => undefined);
    throw e;
  }
  if (before !== null) await store.removeFiles([before]).catch(() => undefined);
  return doc;
}

/** The room tone's audio. */
export async function loadRoomTone(store: LibraryStore, session: SessionDoc, options: { readonly codec?: AudioCodec } = {}): Promise<DecodedAudio | null> {
  const ref = refOf(session.roomTone?.file);
  return ref === null ? null : readAudio(await store.fileBlob(ref), options.codec ?? FLAC_CODEC);
}
