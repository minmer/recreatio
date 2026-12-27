/**
 * 2026-12-27 — THE WORDS AND NOTES THAT MOVE ALONG (documentation/LIBRARY.md „Voices of a recording"): a recording names the sheet music it was
 * sung from (`score`) and the MusicXML file in it (`scoreFile`). Where this reader can open that file, the player shows the words of the
 * voice that is heard and its notes at the running place.
 */

import { readScoreFile } from '../../music/score/mxl';
import type { Score, TimedNote } from '../../music/score/score';
import { timedNotes } from '../../music/score/tempo';
import { findOnPage } from '../libraryOpen';
import { ids, itemsOf, str, type EntryData, type LibEntry } from '../libraryKinds';
import { loadedStores, type LibraryStore } from '../libraryStore';
import { mediaOf } from '../music';
import { voiceKey, type VoiceRow } from './lines';

const isNotes = (name: string | undefined): boolean => /\.(musicxml|mxl|xml)$/i.test(name ?? '');

/** The MusicXML file of sheet music: the one named, else the current one. */
export function notesFile(score: EntryData, file: string): { readonly id: string; readonly ref: NonNullable<ReturnType<typeof mediaOf>>; readonly version: string } | null {
  const all = itemsOf(score, 'files').flatMap((f) => { const ref = mediaOf(f.file); return ref !== null && isNotes(ref.name) ? [{ id: str(f, 'id'), ref, version: str(f, 'version'), current: str(f, 'current') === 'yes' }] : []; });
  return all.find((f) => f.id === file) ?? all.find((f) => f.current) ?? all[0] ?? null;
}

/** The score of a recording, or null where there is none for this reader. */
export async function scoreOfRecording(recording: LibEntry, home: string): Promise<Score | null> {
  const id = ids(recording.data, 'score')[0];
  if (id === undefined) return null;
  const mine: LibraryStore | undefined = loadedStores().find((s) => s.own(id) !== undefined);
  const found = mine === undefined ? await findOnPage(home, id) : { store: mine, entry: mine.own(id)! };
  const file = found === null ? null : notesFile(found.entry.data, str(recording.data, 'scoreFile'));
  const blob = file === null || found === null ? null : await found.store.fileBlob(file.ref);
  return blob === null || file === null ? null : readScoreFile(new Uint8Array(await blob.arrayBuffer()), file.ref.name ?? 'score.musicxml');
}

/** The notes of a written voice in seconds of the song. */
export function notesOf(score: Score, row: Pick<VoiceRow, 'name' | 'lines'>): TimedNote[] {
  const [part, voice] = (row.lines.find((l) => l.part !== '')?.part ?? '').split('/');
  const voices = score.parts.flatMap((p) => p.voices);
  const v = voices.find((x) => x.partId === part && x.voice === voice) ?? voices.find((x) => voiceKey(x.name) === voiceKey(row.name));
  return v === undefined ? [] : timedNotes(score, v.partId, v.voice);
}

export interface SungWord { readonly from: number; readonly to: number; readonly text: string }
/** The words of a voice in lines: a new line after a rest, a breath, or when it grows long. Pure. */
export function wordLines(notes: readonly TimedNote[]): SungWord[][] {
  const lines: SungWord[][] = [];
  let line: SungWord[] = [], length = 0;
  const now: { word: SungWord | null } = { word: null };
  const word = () => { if (now.word !== null) { line.push(now.word); length += now.word.text.length + 1; now.word = null; } };
  const end = () => { word(); if (line.length > 0) lines.push(line); line = []; length = 0; };
  notes.forEach((n, i) => {
    const before = notes[i - 1], text = n.lyric?.trim() ?? '';
    if (before !== undefined && (n.start - before.end >= 0.35 || before.breakAfter !== undefined)) end();
    if (text === '') { if (now.word !== null) now.word = { ...now.word, to: n.end }; else if (line.length > 0) line[line.length - 1] = { ...line[line.length - 1]!, to: n.end }; return; }
    if (n.syllabic === 'middle' || n.syllabic === 'end') now.word = now.word === null ? { from: n.start, to: n.end, text } : { from: now.word.from, to: n.end, text: now.word.text + text };
    else { word(); if (length > 42) end(); now.word = { from: n.start, to: n.end, text }; }
    if (n.syllabic !== 'begin' && n.syllabic !== 'middle') word();
  });
  end();
  return lines;
}
