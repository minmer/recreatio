/**
 * 2026-12-27 — A RECORDING ON THE PAGE OF ITS SONG: its voices together (`VoicePlayer.tsx`), and beside them what sounds alone — a ready mix, an
 * older recording as a whole (`MusicFiles.tsx`).
 */

import { useMemo } from 'react';

import { openedLibraryRow } from '../library';
import type { LibEntry } from '../libraryKinds';
import type { LibraryStore } from '../libraryStore';
import { MusicFiles } from '../MusicFiles';
import { tracksOf } from '../music';
import { VoicePlayer } from './VoicePlayer';
import { linesOf } from './lines';
import { songLink } from './link';

export function RecordingVoices({ recording, store, start }: { recording: LibEntry; store: LibraryStore; start?: URLSearchParams }) {
  const home = store.libraryId.toLowerCase();
  const rest = useMemo(() => {
    const inPlayer = new Set(linesOf(recording, home).map((l) => l.id)), known = tracksOf(recording.data);
    const list = Array.isArray(recording.data.tracks) ? recording.data.tracks as unknown[] : [];
    return { ...recording.data, tracks: list.filter((_, i) => !inPlayer.has(known[i]?.id ?? '')) };
  }, [recording, home]);
  return (
    <>
      <VoicePlayer recording={recording} home={home} link={songLink(home, recording.id)} everyone={openedLibraryRow(store.libraryId)?.areaPublic !== false} {...(start === undefined ? {} : { start })} />
      {rest.tracks.length > 0 && <MusicFiles store={store} data={rest} set={() => undefined} commit={() => Promise.resolve(null)} readOnly which="tracks" entryId={recording.id} />}
    </>
  );
}
