/**
 * 2026-12-25 — PUBLISH A MIX TO THE LIBRARY (documentation/CANTORIUM.md "Links between the parts", LIBRARY.md "Music"): a finished
 * mix — and, when wanted, a stem per voice — becomes a Library `recording` (a `work` with `workType: "recording"`) whose tracks are
 * the whole (`role: "whole"`) and the voices (`role: "part"`), the files sealed anew into the chosen Library collection under its
 * area's key (audio in pieces). The Library points only at itself: the recording names no studio and no session; it is the session
 * that records where its mix went (`SessionDoc.published`). Cogita's story episodes can then use it like any Library recording.
 *
 * The recording's piece: the `piece` of the session's Library score, when the score came from the Library and that entry is
 * readable from the target collection (or given). A failed save takes the uploaded files away again.
 */

import type { LibraryStore } from '../../library/libraryStore';
import type { EntryData } from '../../library/libraryKinds';
import type { MediaRef } from '../../cogita/schema';
import { SESSION, type SessionDoc } from './model';
import { audioFile, FLAC_CODEC, type AudioCodec } from './audio';
import { mustGet, saveOf, studioIndex } from './docs';

/** Audio to publish: an encoded file (WAV, MP3, FLAC from the mix's export) or float channels (stored as FLAC 24-bit). */
type PublishAudio =
  | { readonly blob: Blob; readonly name: string; readonly seconds: number }
  | { readonly channels: readonly Float32Array[]; readonly sr: number };

interface PublishInput {
  readonly session: string;
  /** The recording's title (default: the session's). */
  readonly title?: string;
  readonly mix: PublishAudio;
  readonly stems?: readonly { readonly track: string; readonly label?: string; readonly audio: PublishAudio }[];
  /** The label of the whole track, in the words of whoever publishes (the caller passes it through `t()`); stored as content. */
  readonly wholeLabel: string;
  /** The Library piece (`work` with `workType: "piece"`); default: the piece of the session's Library score; `null`: no piece. */
  readonly piece?: string | null;
  readonly performers?: readonly string[];
  readonly year?: string;
  readonly voicing?: string;
  readonly codec?: AudioCodec;
  readonly onProgress?: (done: number, total: number) => void;
}

/** `m:ss` (or `h:mm:ss`) — how the Library writes a duration. Pure. */
function durationText(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const two = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

const secondsOf = (a: PublishAudio): number => ('blob' in a ? a.seconds : (a.channels[0]?.length ?? 0) / a.sr);

async function fileOf(a: PublishAudio, name: string, codec: AudioCodec): Promise<File> {
  if ('blob' in a) return a.blob instanceof File ? a.blob : new File([a.blob], a.name, { type: a.blob.type });
  return audioFile(a.channels, a.sr, 24, name, codec);
}

/** The Library recording's data (`work`, `workType: "recording"`) with its tracks. Pure. */
function recordingData(input: {
  readonly title: string; readonly whole: MediaRef; readonly wholeLabel: string; readonly stems: readonly { readonly label: string; readonly file: MediaRef }[];
  readonly seconds: number; readonly piece?: string; readonly performers?: readonly string[]; readonly year?: string; readonly voicing?: string;
}): EntryData {
  return {
    workType: 'recording',
    title: input.title,
    tracks: [
      { id: 't1', label: input.wholeLabel, role: 'whole', file: input.whole },
      ...input.stems.map((s, i) => ({ id: `t${i + 2}`, label: s.label, role: 'part', file: s.file }))
    ],
    duration: durationText(input.seconds),
    ...(input.piece === undefined ? {} : { piece: input.piece }),
    ...(input.performers === undefined || input.performers.length === 0 ? {} : { performers: [...input.performers] }),
    ...(input.year === undefined ? {} : { year: input.year }),
    ...(input.voicing === undefined ? {} : { voicing: input.voicing })
  };
}

/** The piece behind the session's Library score, if the target collection can read that score entry. */
function pieceOfScore(session: SessionDoc, library: LibraryStore): string | undefined {
  const entryId = session.score?.library?.entryId;
  if (entryId === undefined) return undefined;
  const score = library.get(entryId);
  if (score === undefined) return undefined;
  if (score.data.workType === 'piece') return score.id;
  const piece = score.data.piece;
  return typeof piece === 'string' && piece !== '' ? piece : undefined;
}

/** PUBLISH: files into `library`, the recording saved there, the session told. Returns the new recording's entry id. */
export async function publishToLibrary(studio: LibraryStore, library: LibraryStore, input: PublishInput): Promise<string> {
  const index = studioIndex(studio);
  const session = mustGet(index.sessions, input.session);
  const codec = input.codec ?? FLAC_CODEC;
  const stems = (input.stems ?? []).map((s) => ({ ...s, label: s.label ?? mustGet(index.tracks, s.track).doc.name }));
  const parts = [{ audio: input.mix, name: 'mix' }, ...stems.map((s, i) => ({ audio: s.audio, name: `stem-${i + 1}` }))];
  const made: MediaRef[] = [];
  let entryId: string;
  try {
    for (const [i, p] of parts.entries()) {
      made.push(await library.upload(await fileOf(p.audio, p.name, codec)));
      input.onProgress?.(i + 1, parts.length);
    }
    const piece = input.piece === null ? undefined : input.piece ?? pieceOfScore(session.doc, library);
    const data = recordingData({
      title: (input.title ?? session.doc.title).trim() || session.doc.title, whole: made[0]!, wholeLabel: input.wholeLabel,
      stems: stems.map((s, i) => ({ label: s.label, file: made[i + 1]! })), seconds: secondsOf(input.mix),
      year: input.year ?? String(new Date().getFullYear()),
      ...(piece === undefined ? {} : { piece }), ...(input.performers === undefined ? {} : { performers: input.performers }),
      ...(input.voicing === undefined ? {} : { voicing: input.voicing })
    });
    entryId = (await library.save({ kind: 'work', data })).id;
  } catch (e) {
    await library.removeFiles(made).catch(() => undefined);
    throw e;
  }
  const now = mustGet(studioIndex(studio).sessions, input.session).doc;
  const published = [...(now.published ?? []), { libraryId: library.libraryId, entryId, at: new Date().toISOString() }];
  await studio.save(saveOf(input.session, SESSION, { ...now, published } satisfies SessionDoc));
  return entryId;
}
