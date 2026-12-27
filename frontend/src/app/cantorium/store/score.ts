/**
 * 2026-12-27 — THE SHEET MUSIC OF A SESSION (documentation/CANTORIUM.md "A song of a wider circle"): sheet music of a wider circle is used
 * where it stands — the session names the file and its SHA-256 and copies nothing; this device keeps it for work without a network, sealed
 * as every file it opened. A file brought by hand, or sheet music not everybody in the studio can read, belongs to the session as a sealed copy.
 *   loadScoreFile(…)   the file, wherever it stands now (the work may have moved to another circle), and only with the same bytes
 *   attachScore(…)     another file or version: a take whose own notes read differently there keeps the version it was sung with
 *   scoreOfTake(…)     which one that is
 */

import type { MediaRef } from '../../cogita/schema';
import { itemsOf, str } from '../../library/libraryKinds';
import { loadedStores, type LibraryStore } from '../../library/libraryStore';
import { mediaOf } from '../../library/music';
import { readScoreFile } from '../../music/score/mxl';
import { targetsOf } from '../analysis/inputs';
import { filesOfDoc, mustGet, refOf, saveOf, studioIndex, StudioError } from './docs';
import { SESSION, TAKE, type ScoreSource, type SessionDoc, type SungAs, type TakeDoc } from './model';
import { sungOf } from './sung';

const low = (s: string): string => s.toLowerCase();

export async function sha256Hex(bytes: BufferSource): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Whether the session uses the file where it stands in a Library, without a copy. Pure. */
export const standsElsewhere = (source: Pick<ScoreSource, 'file'> | undefined, studio: string): boolean =>
  source !== undefined && source.file.library !== undefined && low(source.file.library) !== low(studio);

/** The file a session's sheet music names. A file with other bytes is never taken for it: then it is gone (`scoreGone`), or not on this device (`scoreAway`). */
export async function loadScoreFile(store: LibraryStore, source: ScoreSource | undefined): Promise<Blob | null> {
  const ref = refOf(source?.file);
  if (ref === null || source === undefined) return null;
  if (!standsElsewhere(source, store.libraryId)) return store.fileBlob(ref);
  const home = await store.elsewhere(ref.library!), there = await home?.fileBlob(ref) ?? null;
  if (there !== null) return there;
  /* Moved with its work to another circle: the same work, the same item, the same bytes. */
  const link = source.library;
  if (home !== null) await home.sync().catch(() => undefined);
  if (link !== undefined) {
    for (const s of loadedStores()) {
      const item = itemsOf(s.own(link.entryId)?.data ?? {}, 'files').find((f) => str(f, 'id') === link.fileId), now = mediaOf(item?.file);
      if (now === null || now.file === ref.file) continue;
      const blob = await s.fileBlob(now);
      if (blob !== null && await sha256Hex(await blob.arrayBuffer()) === source.sha256) return blob;
    }
  }
  throw new StudioError(home === null || (typeof navigator !== 'undefined' && navigator.onLine === false) ? 'scoreAway' : 'scoreGone', { name: source.fileName });
}

/** The version of the score a take was sung with: the session's, unless it says otherwise. Pure. */
export const scoreOfTake = (session: Pick<SessionDoc, 'score' | 'earlier'>, take: Pick<TakeDoc, 'score'>): ScoreSource | undefined =>
  (take.score === undefined || take.score === session.score?.sha256 ? session.score : session.earlier?.find((s) => s.sha256 === take.score) ?? session.score);

const notesText = (score: Parameters<typeof targetsOf>[0], sung: SungAs): string =>
  JSON.stringify(targetsOf(score, sung).map((n) => [Math.round(n.start * 1e4), Math.round(n.end * 1e4), n.midi, n.lyric ?? '']));

/**
 * ANOTHER SCORE FOR A SESSION, in one write. `there`: the file as it stands in a wider circle — then nothing is copied. A take whose notes
 * read differently in the new version keeps the one it was sung with. Copies nobody needs any more go.
 */
export async function attachScore(
  store: LibraryStore, sessionId: string, file: File, from: Omit<ScoreSource, 'file' | 'fileName' | 'sha256'>, there?: MediaRef
): Promise<SessionDoc> {
  const before = mustGet(studioIndex(store).sessions, sessionId).doc, bytes = new Uint8Array(await file.arrayBuffer()), sha256 = await sha256Hex(bytes);
  const old = before.score, changes = old !== undefined && old.sha256 !== sha256;
  const [was, next] = changes ? await Promise.all([
    loadScoreFile(store, old).then(async (b) => (b === null ? null : readScoreFile(new Uint8Array(await b.arrayBuffer()), old.fileName))).catch(() => null),
    readScoreFile(bytes, file.name).catch(() => null)
  ]) : [null, null];
  const ref = there ?? await store.upload(file);
  try {
    const index = studioIndex(store), now = mustGet(index.sessions, sessionId).doc, used = new Set<string>(), saves = [];
    for (const t of index.takes.values()) {
      if (t.doc.session !== sessionId) continue;
      const track = index.tracks.get(t.doc.track)?.doc, sung = track === undefined ? t.doc.sung ?? {} : sungOf(t.doc, track);
      const keeps = t.doc.score !== undefined && t.doc.score !== sha256 ? t.doc.score
        : changes && t.doc.score === undefined && was !== null && next !== null && notesText(was, sung) !== notesText(next, sung) ? old.sha256 : undefined;
      if (keeps !== undefined) used.add(keeps);
      if (keeps === t.doc.score) continue;
      const { score: _s, ...rest } = t.doc;
      void _s;
      saves.push(saveOf(t.id, TAKE, keeps === undefined ? rest : { ...rest, score: keeps }));
    }
    const earlier = [...(old === undefined ? [] : [old]), ...(now.earlier ?? [])].filter((s, i, all) => used.has(s.sha256) && all.findIndex((x) => x.sha256 === s.sha256) === i);
    const { earlier: _e, ...rest } = now;
    void _e;
    const doc: SessionDoc = { ...rest, mode: 'score', score: { ...from, file: ref, fileName: file.name, sha256 }, ...(earlier.length === 0 ? {} : { earlier }) };
    await store.saveAll([...saves, saveOf(sessionId, SESSION, doc)]);
    const kept = new Set(filesOfDoc(SESSION, { ...doc }, store.libraryId).map((f) => f.file));
    await store.removeFiles(filesOfDoc(SESSION, { ...now }, store.libraryId).filter((f) => !kept.has(f.file))).catch(() => undefined);
    return doc;
  } catch (e) {
    if (there === undefined) await store.removeFiles([ref]).catch(() => undefined);
    throw e;
  }
}
