/**
 * 2026-12-25 — THE STUDIO'S ENTRIES, READ AND INDEXED (documentation/CANTORIUM.md "Data model"). Every entry of a `studio` collection
 * is one sealed document (`store/model.ts`); this module reads them back tolerantly (the shared store drops empty values at the top
 * level — `cleanData` — so an empty list comes back as missing), builds one index per store revision (sessions, their tracks in
 * order, takes per track, the mix per session, histories per take, voices) and names the errors of the store as codes
 * (`StudioError`: the interface turns `cantoriumStore.errors.<code>` into words; no words here).
 *
 * The files of an entry: `filesOfDoc` lists every `MediaRef` a studio document holds (take audio, analysis cache, renders, room tone,
 * the score copy). The shared store finds files only through the kinds of `library/libraryKinds.ts`, which do not include the studio's
 * kinds — so every module here removes the files of what it deletes itself (`LibraryStore.removeFiles`), never leaving one behind.
 */

import type { Entry, LibraryStore, SaveInput } from '../../library/libraryStore';
import type { EntryData } from '../../library/libraryKinds';
import type { MediaRef } from '../../cogita/schema';
import { WorkspaceError } from '../../core/session';
import { isObject } from '../../core/jsonKit';
import { EMPTY_EDITS, type EditList } from '../dsp/types';
import {
  DEFAULT_SETTINGS, HISTORY, MIX, MODEL, REVIEW, SESSION, TAKE, TRACK, VOICE,
  type MixDoc, type ModelFileDoc, type ReviewDoc, type SessionDoc, type SessionSettings, type TakeDoc, type TrackDoc, type VoiceDoc
} from './model';

/* -- Errors --------------------------------------------------------------------------------------------------------------------- */

export type StudioErrorCode =
  | 'noStudio' | 'notFound' | 'wrongKind' | 'notInSession' | 'noAudio' | 'channelsDiffer' | 'audioUnopenable' | 'audioMismatch'
  | 'tooBig' | 'notSession' | 'newerFormat' | 'brokenFile' | 'noJson' | 'recoveredNoTrack' | 'trackOfOtherSession' | 'noGzip'
  | 'noConsent' | 'notFinished' | 'publishedElsewhere' | 'voiceInside' | 'voiceOld' | 'scoreGone' | 'scoreAway';

/**
 * A refusal of the studio's store, as a code (and its values). Words live with the interface: `cantoriumStore.errors.<code>`.
 * It is a `WorkspaceError`, so every frame that shows those keeps working.
 */
export class StudioError extends WorkspaceError {
  constructor(readonly code: StudioErrorCode, readonly values: Readonly<Record<string, string | number>> = {}) {
    super(`cantorium.store: ${code}`, null, { code, ...values });
  }
}

/* -- Size --------------------------------------------------------------------------------------------------------------------- */

/** What one sealed entry may hold (the service takes 4 MiB of sealed bytes; the envelope and the wrapper need a little). */
export const ENTRY_MAX = 4 * 1024 * 1024 - 8 * 1024;

const utf8 = new TextEncoder();

/** The bytes of a document as it goes into its envelope. */
export const docBytes = (data: unknown): number => utf8.encode(JSON.stringify(data)).length;

/** A document as entry data — refused when it would not fit into one envelope. */
function asData(doc: object): EntryData {
  const size = docBytes(doc);
  if (size > ENTRY_MAX) throw new StudioError('tooBig', { bytes: size, max: ENTRY_MAX });
  return doc as unknown as EntryData;
}

/** A save of a studio document. */
export const saveOf = (id: string, kind: string, doc: object): SaveInput => ({ id, kind, data: asData(doc) });

/* -- Reading ------------------------------------------------------------------------------------------------------------------ */

const strOf = (v: unknown): string => (typeof v === 'string' ? v : '');
const numOf = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x !== '') : []);

/** A file reference as it is stored (`{ file, type, name, mime, library }`); anything else is none. */
export const refOf = (v: unknown): MediaRef | null => (isObject(v) && typeof v.file === 'string' && v.file !== '' ? v as unknown as MediaRef : null);

/** An edit list as stored — the empty one when it is missing or broken. */
export function editsOf(v: unknown): EditList {
  if (!isObject(v) || v.v !== 1) return EMPTY_EDITS;
  const notes = isObject(v.notes) ? v.notes : {};
  const regions = Array.isArray(v.regions) ? v.regions : [];
  return { ...(v as unknown as EditList), v: 1, notes: notes as EditList['notes'], regions: regions as EditList['regions'] };
}

export function readSession(data: EntryData): SessionDoc | null {
  if (data.v !== 1 || (data.mode !== 'score' && data.mode !== 'free')) return null;
  const settings: SessionSettings = { ...DEFAULT_SETTINGS, ...(isObject(data.settings) ? data.settings as Partial<SessionSettings> : {}) };
  return {
    ...(data as unknown as SessionDoc),
    v: 1, title: strOf(data.title), mode: data.mode, settings, tracks: strings(data.tracks)
  };
}

export function readTrack(data: EntryData): TrackDoc | null {
  if (data.v !== 1 || typeof data.session !== 'string' || typeof data.role !== 'string') return null;
  return { ...(data as unknown as TrackDoc), v: 1, name: strOf(data.name), takes: strings(data.takes) };
}

export function readTake(data: EntryData): TakeDoc | null {
  const file = refOf(data.file);
  if (data.v !== 1 || typeof data.session !== 'string' || typeof data.track !== 'string' || file === null) return null;
  if (typeof data.sampleRate !== 'number' || typeof data.samples !== 'number') return null;
  return {
    ...(data as unknown as TakeDoc),
    v: 1, file, bits: data.bits === 16 ? 16 : 24, at: numOf(data.at), latencyMs: numOf(data.latencyMs), driftPpm: numOf(data.driftPpm),
    peakDb: numOf(data.peakDb, -120), clipped: data.clipped === true, recordedAt: strOf(data.recordedAt),
    edits: editsOf(data.edits), accepted: strings(data.accepted), rejected: strings(data.rejected)
  };
}

export function readMix(data: EntryData): MixDoc | null {
  if (data.v !== 1 || typeof data.session !== 'string' || !isObject(data.bus)) return null;
  return { ...(data as unknown as MixDoc), v: 1, tracks: (isObject(data.tracks) ? data.tracks : {}) as MixDoc['tracks'] };
}

export function readVoice(data: EntryData): VoiceDoc | null {
  if (data.v !== 1) return null;
  const strengths = isObject(data.strengths) ? data.strengths : {};
  return {
    ...(data as unknown as VoiceDoc),
    v: 1, name: strOf(data.name), takes: numOf(data.takes),
    tendencies: Array.isArray(data.tendencies) ? data.tendencies as VoiceDoc['tendencies'] : [],
    strengths: { center: numOf(strengths.center, 0.7), drift: numOf(strengths.drift, 0.3), timing: numOf(strengths.timing, 0.5), leveling: numOf(strengths.leveling, 0.5) }
  };
}

/** The review of a track; its lists come back empty when the store dropped them. */
export function readReview(data: EntryData): ReviewDoc | null {
  if (data.v !== 1 || typeof data.session !== 'string' || typeof data.track !== 'string') return null;
  const list = (v: unknown): Record<string, never> => (isObject(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => isObject(x))) : {}) as Record<string, never>;
  return {
    ...(data as unknown as ReviewDoc), v: 1, marks: list(data.marks), answers: list(data.answers), locks: list(data.locks), retakes: list(data.retakes),
    undo: Array.isArray(data.undo) ? data.undo as ReviewDoc['undo'] : []
  };
}

export function readModelFile(data: EntryData): ModelFileDoc | null {
  const file = refOf(data.file);
  if (data.v !== 1 || file === null || typeof data.model !== 'string' || typeof data.name !== 'string') return null;
  if (typeof data.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(data.sha256) || typeof data.bytes !== 'number' || typeof data.epoch !== 'number') return null;
  return { v: 1, model: data.model, name: data.name, bytes: data.bytes, sha256: data.sha256, registry: strOf(data.registry), uploadedAt: strOf(data.uploadedAt), file, epoch: data.epoch };
}

/* -- Files of a document ------------------------------------------------------------------------------------------------------ */

/** Every file a studio document holds in its own collection (a reference into another collection is not its own). */
export function filesOfDoc(kind: string, data: EntryData, libraryId: string): MediaRef[] {
  const out: MediaRef[] = [];
  const add = (v: unknown) => { const ref = refOf(v); if (ref !== null && (ref.library ?? libraryId) === libraryId) out.push(ref); };
  if (kind === TAKE) {
    add(data.file);
    if (isObject(data.analysis)) add(data.analysis.file);
    if (Array.isArray(data.renders)) for (const r of data.renders) if (isObject(r)) add(r.file);
  } else if (kind === SESSION) {
    if (isObject(data.score)) add(data.score.file);
    if (Array.isArray(data.earlier)) for (const s of data.earlier) if (isObject(s)) add(s.file);
    if (isObject(data.roomTone)) add(data.roomTone.file);
  } else if (kind === TRACK) {
    if (isObject(data.finished)) add(data.finished.file);
  } else if (kind === MODEL) {
    add(data.file);
  }
  return out;
}

/** The files of entries that are about to go (read before they go). */
export function filesOfEntries(store: LibraryStore, ids: Iterable<string>): MediaRef[] {
  const out: MediaRef[] = [];
  for (const id of ids) {
    const e = store.own(id);
    if (e !== undefined) out.push(...filesOfDoc(e.kind, e.data, store.libraryId));
  }
  return out;
}

/* -- The index ---------------------------------------------------------------------------------------------------------------- */

export interface Doc<T> {
  readonly id: string;
  readonly doc: T;
  readonly entry: Entry;
}

export interface StudioIndex {
  readonly sessions: ReadonlyMap<string, Doc<SessionDoc>>;
  readonly tracks: ReadonlyMap<string, Doc<TrackDoc>>;
  readonly takes: ReadonlyMap<string, Doc<TakeDoc>>;
  readonly voices: ReadonlyMap<string, Doc<VoiceDoc>>;
  /** Per session id: its mix. */
  readonly mixes: ReadonlyMap<string, Doc<MixDoc>>;
  /** Per take id: the id of its history entry. */
  readonly histories: ReadonlyMap<string, string>;
  /** Per track id: what the control room keeps about it (two, from two devices at once: the newer one counts). */
  readonly reviews: ReadonlyMap<string, Doc<ReviewDoc>>;
  /** Per session id: its tracks in the order of `SessionDoc.tracks` (tracks of the session it does not list come last). */
  readonly tracksOf: ReadonlyMap<string, readonly Doc<TrackDoc>[]>;
  /** Per track id: its takes in lane order (`TrackDoc.takes`, then any other take of the track by recording time). */
  readonly takesOf: ReadonlyMap<string, readonly Doc<TakeDoc>[]>;
  /** 2026-12-25 — The model copies, per SHA-256 (two of the same file, from two devices at once: the older one counts). */
  readonly models: ReadonlyMap<string, Doc<ModelFileDoc>>;
}

const built = new WeakMap<LibraryStore, { readonly revision: number; readonly size: number; readonly index: StudioIndex }>();

/** The index of a studio's store — rebuilt when the store changed. */
export function studioIndex(store: LibraryStore): StudioIndex {
  const all = store.all();
  const known = built.get(store);
  if (known !== undefined && known.revision === store.revision && known.size === all.length) return known.index;
  const sessions = new Map<string, Doc<SessionDoc>>();
  const tracks = new Map<string, Doc<TrackDoc>>();
  const takes = new Map<string, Doc<TakeDoc>>();
  const voices = new Map<string, Doc<VoiceDoc>>();
  const mixes = new Map<string, Doc<MixDoc>>();
  const histories = new Map<string, string>();
  const reviews = new Map<string, Doc<ReviewDoc>>();
  const models = new Map<string, Doc<ModelFileDoc>>();
  for (const entry of all) {
    switch (entry.kind) {
      case SESSION: { const doc = readSession(entry.data); if (doc !== null) sessions.set(entry.id, { id: entry.id, doc, entry }); break; }
      case TRACK: { const doc = readTrack(entry.data); if (doc !== null) tracks.set(entry.id, { id: entry.id, doc, entry }); break; }
      case TAKE: { const doc = readTake(entry.data); if (doc !== null) takes.set(entry.id, { id: entry.id, doc, entry }); break; }
      case VOICE: { const doc = readVoice(entry.data); if (doc !== null) voices.set(entry.id, { id: entry.id, doc, entry }); break; }
      case MIX: {
        const doc = readMix(entry.data);
        const before = doc === null ? undefined : mixes.get(doc.session);
        /* Two mixes of one session (two devices at once): the newer one counts. */
        if (doc !== null && (before === undefined || before.entry.updatedAt < entry.updatedAt)) mixes.set(doc.session, { id: entry.id, doc, entry });
        break;
      }
      case HISTORY: if (typeof entry.data.take === 'string') histories.set(entry.data.take, entry.id); break;
      case REVIEW: {
        const doc = readReview(entry.data);
        const before = doc === null ? undefined : reviews.get(doc.track);
        if (doc !== null && (before === undefined || before.entry.updatedAt < entry.updatedAt)) reviews.set(doc.track, { id: entry.id, doc, entry });
        break;
      }
      case MODEL: {
        const doc = readModelFile(entry.data);
        const before = doc === null ? undefined : models.get(doc.sha256);
        if (doc !== null && (before === undefined || entry.createdAt < before.entry.createdAt)) models.set(doc.sha256, { id: entry.id, doc, entry });
        break;
      }
      default: break;
    }
  }
  const tracksOf = new Map<string, Doc<TrackDoc>[]>();
  for (const [id, s] of sessions) {
    const listed = s.doc.tracks.map((t) => tracks.get(t)).filter((t): t is Doc<TrackDoc> => t !== undefined && t.doc.session === id);
    const seen = new Set(listed.map((t) => t.id));
    const rest = [...tracks.values()].filter((t) => t.doc.session === id && !seen.has(t.id)).sort((a, b) => (a.entry.createdAt < b.entry.createdAt ? -1 : 1));
    tracksOf.set(id, [...listed, ...rest]);
  }
  const takesOf = new Map<string, Doc<TakeDoc>[]>();
  for (const [id, tr] of tracks) {
    const listed = tr.doc.takes.map((t) => takes.get(t)).filter((t): t is Doc<TakeDoc> => t !== undefined && t.doc.track === id);
    const seen = new Set(listed.map((t) => t.id));
    const rest = [...takes.values()].filter((t) => t.doc.track === id && !seen.has(t.id)).sort((a, b) => (a.doc.recordedAt < b.doc.recordedAt ? -1 : 1));
    takesOf.set(id, [...listed, ...rest]);
  }
  const index: StudioIndex = { sessions, tracks, takes, voices, mixes, histories, reviews, tracksOf, takesOf, models };
  built.set(store, { revision: store.revision, size: all.length, index });
  return index;
}

/** One document by id, of the given kind — or a refusal. */
export function mustGet<T>(map: ReadonlyMap<string, Doc<T>>, id: string): Doc<T> {
  const found = map.get(id);
  if (found === undefined) throw new StudioError('notFound', { id });
  return found;
}
