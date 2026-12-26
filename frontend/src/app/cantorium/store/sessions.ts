/**
 * 2026-12-25 — SESSIONS, TRACKS, THE MIX AND VOICE PROFILES of a studio (documentation/CANTORIUM.md "Data model"). A session is a
 * piece (or free singing) with its tracks in their order on screen (`SessionDoc.tracks`); a track sings one voice of the score or is
 * an extra; the mix is one entry per session; a voice profile belongs to a singer and is shared by the sessions of the studio.
 * Every change that touches several entries is one write (all or nothing), and what goes away takes its files with it (take audio,
 * analysis caches, renders, room tone, the score copy) — the shared store does not know the studio's kinds (`docs.ts`).
 *
 * The list screen groups sessions by work and number (a musical and its „Nr 1”, „Nr 2” …): `groupSessions`, in natural order.
 */

import type { LibraryStore, SaveInput } from '../../library/libraryStore';
import { newId } from '../../core/ids';
import type { TrackRole } from '../dsp/types';
import {
  DEFAULT_SETTINGS, MIX, REVIEW, SESSION, TRACK, VOICE,
  type MixDoc, type ScoreSource, type SessionDoc, type SessionSettings, type TakeDoc, type TrackDoc, type VoiceDoc
} from './model';
import { filesOfEntries, mustGet, refOf, saveOf, studioIndex, StudioError, type Doc } from './docs';

/* -- Sessions ----------------------------------------------------------------------------------------------------------------- */

interface NewTrack {
  readonly name: string;
  readonly role: TrackRole;
  readonly part?: TrackDoc['part'];
  readonly voice?: string;
  readonly guide?: TrackDoc['guide'];
  readonly color?: string;
  readonly tier?: TrackDoc['tier'];
  readonly hard?: boolean;
}

export interface NewSession {
  readonly title: string;
  readonly work?: string;
  readonly number?: string;
  readonly mode: SessionDoc['mode'];
  readonly score?: ScoreSource;
  readonly settings?: Partial<SessionSettings>;
  readonly tracks?: readonly NewTrack[];
  /** The mix for the new tracks (their ids in order) — `chain.ts` gives the defaults per role. */
  readonly mix?: (tracks: readonly { readonly id: string; readonly role: TrackRole }[]) => Omit<MixDoc, 'v' | 'session'>;
}

const trackDoc = (session: string, t: NewTrack): TrackDoc => ({
  v: 1, session, name: t.name, role: t.role, takes: [],
  ...(t.part === undefined ? {} : { part: t.part }), ...(t.voice === undefined ? {} : { voice: t.voice }),
  ...(t.guide === undefined ? {} : { guide: t.guide }), ...(t.color === undefined ? {} : { color: t.color }),
  ...(t.tier === undefined ? {} : { tier: t.tier }), ...(t.hard === undefined ? {} : { hard: t.hard })
});

/** A NEW SESSION with its tracks (and mix), in one write. */
export async function createSession(store: LibraryStore, input: NewSession): Promise<{ readonly id: string; readonly tracks: readonly string[] }> {
  const id = newId();
  const tracks = (input.tracks ?? []).map((t) => ({ id: newId(), doc: trackDoc(id, t) }));
  const session: SessionDoc = {
    v: 1, title: input.title.trim(), mode: input.mode, settings: { ...DEFAULT_SETTINGS, ...input.settings }, tracks: tracks.map((t) => t.id),
    ...(input.work === undefined || input.work.trim() === '' ? {} : { work: input.work.trim() }),
    ...(input.number === undefined || input.number.trim() === '' ? {} : { number: input.number.trim() }),
    ...(input.score === undefined ? {} : { score: input.score })
  };
  const saves: SaveInput[] = [saveOf(id, SESSION, session), ...tracks.map((t) => saveOf(t.id, TRACK, t.doc))];
  if (input.mix !== undefined) saves.push(saveOf(newId(), MIX, { v: 1, session: id, ...input.mix(tracks.map((t) => ({ id: t.id, role: t.doc.role }))) } satisfies MixDoc));
  await store.saveAll(saves);
  return { id, tracks: tracks.map((t) => t.id) };
}

/** What may change on a session (its tracks change through the track functions). */
type SessionPatch = Partial<Pick<SessionDoc, 'title' | 'work' | 'number' | 'mode' | 'settings' | 'published'>>;

export async function updateSession(store: LibraryStore, id: string, patch: SessionPatch): Promise<SessionDoc> {
  const now = mustGet(studioIndex(store).sessions, id).doc;
  const next: Record<string, unknown> = { ...now };
  for (const [key, value] of Object.entries(patch)) { if (value === undefined) delete next[key]; else next[key] = value; }
  const doc = next as unknown as SessionDoc;
  await store.save(saveOf(id, SESSION, doc));
  return doc;
}

/** Everything of a session: its tracks, their takes, the mix, the takes' histories, the tracks' reviews. */
function sessionEntries(store: LibraryStore, id: string): string[] {
  const index = studioIndex(store);
  const tracks = [...index.tracks.values()].filter((t) => t.doc.session === id).map((t) => t.id);
  const takes = [...index.takes.values()].filter((t) => t.doc.session === id).map((t) => t.id);
  const histories = takes.map((t) => index.histories.get(t)).filter((h): h is string => h !== undefined);
  const mixes = store.all().filter((e) => (e.kind === MIX || e.kind === REVIEW) && e.data.session === id).map((e) => e.id);
  return [id, ...tracks, ...takes, ...histories, ...mixes];
}

/** DELETE A SESSION with everything of it and all their files, in one write. */
export async function deleteSession(store: LibraryStore, id: string): Promise<void> {
  mustGet(studioIndex(store).sessions, id);
  const remove = sessionEntries(store, id);
  const files = filesOfEntries(store, remove);
  await store.saveAll([], undefined, remove);
  await store.removeFiles(files);
}

/** THE SCORE OF A SESSION: the file sealed into this studio (the session uses this copy), its version noted; the copy before goes. */
export async function attachScore(
  store: LibraryStore, sessionId: string, file: File, from: Omit<ScoreSource, 'file' | 'fileName' | 'sha256'>
): Promise<SessionDoc> {
  mustGet(studioIndex(store).sessions, sessionId);
  const sha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const ref = await store.upload(file);
  const now = mustGet(studioIndex(store).sessions, sessionId).doc;
  const before = refOf(now.score?.file);
  const doc: SessionDoc = { ...now, mode: 'score', score: { ...from, file: ref, fileName: file.name, sha256 } };
  try {
    await store.save(saveOf(sessionId, SESSION, doc));
  } catch (e) {
    await store.removeFiles([ref]).catch(() => undefined);
    throw e;
  }
  if (before !== null && before.file !== ref.file) await store.removeFiles([before]).catch(() => undefined);
  return doc;
}

/** The score file of a session, as stored. */
export async function loadScoreFile(store: LibraryStore, session: SessionDoc): Promise<Blob | null> {
  const ref = refOf(session.score?.file);
  return ref === null ? null : store.fileBlob(ref);
}

/* -- Tracks ------------------------------------------------------------------------------------------------------------------- */

/** The tracks of a session in their order. */
export const sessionTracks = (store: LibraryStore, sessionId: string): readonly Doc<TrackDoc>[] => studioIndex(store).tracksOf.get(sessionId) ?? [];

/** The takes of a track in lane order. */
export const trackTakes = (store: LibraryStore, trackId: string): readonly Doc<TakeDoc>[] => studioIndex(store).takesOf.get(trackId) ?? [];

/** A list with one id moved to a place (clamped). Pure. */
function moveIn(list: readonly string[], id: string, to: number): string[] {
  const rest = list.filter((x) => x !== id);
  const at = Math.max(0, Math.min(rest.length, Math.round(to)));
  return [...rest.slice(0, at), id, ...rest.slice(at)];
}

/** A NEW TRACK in a session, at a place in the order (default: last). */
export async function addTrack(store: LibraryStore, sessionId: string, track: NewTrack, at?: number): Promise<string> {
  const session = mustGet(studioIndex(store).sessions, sessionId).doc;
  const id = newId();
  const order = moveIn(session.tracks, id, at ?? session.tracks.length);
  await store.saveAll([saveOf(id, TRACK, trackDoc(sessionId, track)), saveOf(sessionId, SESSION, { ...session, tracks: order })]);
  return id;
}

/** What may change on a track (its takes change through `takes.ts`). */
type TrackPatch = Partial<Pick<TrackDoc, 'name' | 'role' | 'part' | 'voice' | 'guide' | 'comp' | 'active' | 'color' | 'tier' | 'hard'>>;

export async function updateTrack(store: LibraryStore, id: string, patch: TrackPatch): Promise<TrackDoc> {
  const now = mustGet(studioIndex(store).tracks, id).doc;
  const next: Record<string, unknown> = { ...now };
  for (const [key, value] of Object.entries(patch)) { if (value === undefined) delete next[key]; else next[key] = value; }
  const doc = next as unknown as TrackDoc;
  await store.save(saveOf(id, TRACK, doc));
  return doc;
}

/** MOVE A TRACK to another place in its session's order. */
export async function moveTrack(store: LibraryStore, trackId: string, to: number): Promise<readonly string[]> {
  const index = studioIndex(store);
  const track = mustGet(index.tracks, trackId);
  const session = mustGet(index.sessions, track.doc.session);
  const listed = (index.tracksOf.get(session.id) ?? []).map((t) => t.id);
  const order = moveIn(listed, trackId, to);
  await store.save(saveOf(session.id, SESSION, { ...session.doc, tracks: order }));
  return order;
}

/** DELETE A TRACK with its takes (and their files and histories); out of the order, out of the mix, no longer a guide. One write. */
export async function removeTrack(store: LibraryStore, trackId: string): Promise<void> {
  const index = studioIndex(store);
  const track = mustGet(index.tracks, trackId);
  const session = mustGet(index.sessions, track.doc.session);
  const takes = (index.takesOf.get(trackId) ?? []).map((t) => t.id);
  const reviews = store.all().filter((e) => e.kind === REVIEW && e.data.track === trackId).map((e) => e.id);
  const remove = [trackId, ...takes, ...takes.map((t) => index.histories.get(t)).filter((h): h is string => h !== undefined), ...reviews];
  const saves: SaveInput[] = [saveOf(session.id, SESSION, { ...session.doc, tracks: session.doc.tracks.filter((t) => t !== trackId) })];
  for (const other of index.tracksOf.get(session.id) ?? []) {
    if (other.id === trackId || other.doc.guide?.track !== trackId) continue;
    const { guide: _guide, ...rest } = other.doc;
    void _guide;
    saves.push(saveOf(other.id, TRACK, rest));
  }
  const mix = index.mixes.get(session.id);
  if (mix !== undefined && trackId in mix.doc.tracks) {
    const { [trackId]: _chain, ...tracks } = mix.doc.tracks;
    void _chain;
    saves.push(saveOf(mix.id, MIX, { ...mix.doc, tracks }));
  }
  const files = filesOfEntries(store, remove);
  await store.saveAll(saves, undefined, remove);
  await store.removeFiles(files);
}

/* -- The mix ------------------------------------------------------------------------------------------------------------------ */

/** The mix of a session, if it has one. */
export const sessionMix = (store: LibraryStore, sessionId: string): Doc<MixDoc> | undefined => studioIndex(store).mixes.get(sessionId);

/** SAVE THE MIX of a session (its one mix entry; made on the first save). */
export async function saveMix(store: LibraryStore, mix: MixDoc): Promise<string> {
  const index = studioIndex(store);
  mustGet(index.sessions, mix.session);
  const id = index.mixes.get(mix.session)?.id ?? newId();
  await store.save(saveOf(id, MIX, mix));
  return id;
}

/* -- Voice profiles --------------------------------------------------------------------------------------------------------------- */

export const studioVoices = (store: LibraryStore): readonly Doc<VoiceDoc>[] =>
  [...studioIndex(store).voices.values()].sort((a, b) => a.doc.name.localeCompare(b.doc.name));

/** SAVE A VOICE PROFILE (a new one without `id`). */
export async function saveVoice(store: LibraryStore, doc: VoiceDoc, id?: string): Promise<string> {
  if (id !== undefined && store.own(id) !== undefined && store.own(id)!.kind !== VOICE) throw new StudioError('wrongKind', { id });
  const key = id ?? newId();
  await store.save(saveOf(key, VOICE, doc));
  return key;
}

/** DELETE A VOICE PROFILE; the tracks that named it keep singing, without a profile. One write. */
export async function removeVoice(store: LibraryStore, id: string): Promise<void> {
  const index = studioIndex(store);
  mustGet(index.voices, id);
  const saves = [...index.tracks.values()].filter((t) => t.doc.voice === id).map((t) => {
    const { voice: _voice, ...rest } = t.doc;
    void _voice;
    return saveOf(t.id, TRACK, rest);
  });
  await store.saveAll(saves, undefined, [id]);
}

/* -- The list screen ---------------------------------------------------------------------------------------------------------------- */

export interface SessionRow {
  readonly id: string;
  readonly doc: SessionDoc;
  readonly tracks: number;
  readonly takes: number;
  readonly updatedAt: string;
}

interface SessionGroup {
  /** `null`: sessions without a work. */
  readonly work: string | null;
  readonly numbers: readonly { readonly number: string | null; readonly sessions: readonly SessionRow[] }[];
}

/** The sessions of a studio for the list, with what they hold and when they last changed (a take counts as a change). */
export function sessionRows(store: LibraryStore): SessionRow[] {
  const index = studioIndex(store);
  return [...index.sessions.values()].map((s) => {
    const tracks = index.tracksOf.get(s.id) ?? [];
    const takes = tracks.flatMap((t) => index.takesOf.get(t.id) ?? []);
    const updatedAt = [s.entry.updatedAt, ...tracks.map((t) => t.entry.updatedAt), ...takes.map((t) => t.entry.updatedAt)].reduce((a, b) => (a > b ? a : b));
    return { id: s.id, doc: s.doc, tracks: tracks.length, takes: takes.length, updatedAt };
  });
}

const natural = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const fold = (s: string | undefined): string | null => { const t = (s ?? '').replace(/\s+/g, ' ').trim(); return t === '' ? null : t; };

/**
 * THE LIST GROUPED: by work (natural order, the same work however it is cased or spaced), inside by number („Nr 2” before „Nr 10”),
 * the newest session first within a number. Sessions without a work come last, without a number first in their work. Pure.
 */
export function groupSessions(rows: readonly SessionRow[]): SessionGroup[] {
  const works = new Map<string, { work: string | null; numbers: Map<string, { number: string | null; sessions: SessionRow[] }> }>();
  for (const row of rows) {
    const work = fold(row.doc.work);
    const wKey = work === null ? '' : work.toLocaleLowerCase();
    let w = works.get(wKey);
    if (w === undefined) { w = { work, numbers: new Map() }; works.set(wKey, w); }
    const number = fold(row.doc.number);
    const nKey = number === null ? '' : number.toLocaleLowerCase();
    let n = w.numbers.get(nKey);
    if (n === undefined) { n = { number, sessions: [] }; w.numbers.set(nKey, n); }
    n.sessions.push(row);
  }
  const byName = (a: string | null, b: string | null, nullLast: boolean): number =>
    a === b ? 0 : a === null ? (nullLast ? 1 : -1) : b === null ? (nullLast ? -1 : 1) : natural.compare(a, b);
  return [...works.values()]
    .sort((a, b) => byName(a.work, b.work, true))
    .map((w) => ({
      work: w.work,
      numbers: [...w.numbers.values()]
        .sort((a, b) => byName(a.number, b.number, false))
        .map((n) => ({ number: n.number, sessions: [...n.sessions].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0)) }))
    }));
}
