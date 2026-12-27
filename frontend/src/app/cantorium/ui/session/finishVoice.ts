/**
 * 2026-12-27 — „FINISH THIS VOICE” ON THE PAGE (documentation/CANTORIUM.md "Finished voices"): every take in final quality through the
 * render client, the end of the song from its score, then the one file (`store/finished.ts`). One voice at a time.
 */
import type { LibraryStore } from '../../../library/libraryStore';
import { sessionScore } from '../../analysis/client';
import { renderFinal } from '../../analysis/renderClient';
import { mustGet, studioIndex } from '../../store/docs';
import { finishVoice } from '../../store/finished';
import type { FinishedVoice } from '../../store/model';
import { scoreSeconds } from './sessionScore';

let last: Promise<unknown> = Promise.resolve();

export function finishRow(store: LibraryStore, trackId: string, onProgress?: (done: number, total: number) => void): Promise<FinishedVoice> {
  const run = async (): Promise<FinishedVoice> => {
    const index = studioIndex(store), session = mustGet(index.sessions, mustGet(index.tracks, trackId).doc.session).doc;
    const score = await sessionScore(store, session);
    return finishVoice(store, trackId, {
      songEnd: score === null ? null : scoreSeconds(score), ...(onProgress === undefined ? {} : { onProgress }),
      render: async (id) => { const r = await renderFinal(store, id); return { audio: r.audio, sr: r.sr, at: mustGet(studioIndex(store).takes, id).doc.at }; }
    });
  };
  const mine = last.then(run, run);
  last = mine.catch(() => undefined);
  return mine;
}
