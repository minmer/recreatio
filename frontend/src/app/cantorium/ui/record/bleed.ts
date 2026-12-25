/**
 * 2026-12-25 — "USUŃ PRZESŁUCH" (documentation/CANTORIUM.md "Recording engine", order §1.6): a take with clear bleed can have what
 * the headphones played taken out — never silently: the person asks for it after the take, and the result is saved as a NEW take of
 * the same track (`bleed.removed: true`, the original stays as it was recorded). The reference is exactly what played
 * (`engine/calibrate.ts` `playedDuring` over the sources of the take). The work runs in `bleed.worker.ts`; where a worker cannot
 * start it runs here, on the page. Browser glue.
 */

import { removeBleed } from '../../dsp/latency';
import { playedDuring } from '../../engine/calibrate';
import type { MixSource } from '../../engine/headphoneMix';
import type { LibraryStore } from '../../../library/libraryStore';
import type { Doc } from '../../store/docs';
import type { TakeDoc } from '../../store/model';
import { saveTake, updateTake } from '../../store/takes';

function inWorker(take: Float32Array, played: Float32Array, sr: number): Promise<Float32Array> {
  return new Promise((resolve, reject) => {
    let w: Worker;
    try {
      w = new Worker(new URL('./bleed.worker.ts', import.meta.url), { type: 'module' });
    } catch (e) {
      reject(e);
      return;
    }
    w.onmessage = (e: MessageEvent<{ ok: boolean; out?: Float32Array; error?: string }>) => {
      w.terminate();
      if (e.data.ok && e.data.out !== undefined) resolve(e.data.out); else reject(new Error(e.data.error ?? 'cantorium: bleed worker'));
    };
    w.onerror = (e) => { w.terminate(); e.preventDefault(); reject(new Error('cantorium: bleed worker did not start')); };
    const t = take.slice();
    const p = played.slice();
    w.postMessage({ take: t, played: p, sr }, [t.buffer, p.buffer]);
  });
}

/** The take with the played mix taken out (in a worker, else here). */
export async function cleanTake(take: Float32Array, sources: readonly MixSource[], sr: number, at: number): Promise<Float32Array> {
  const played = playedDuring(sources, sr, at, take.length);
  try {
    return await inWorker(take, played, sr);
  } catch {
    return removeBleed(take, played, sr);
  }
}

/** Save the cleaned take as a new take beside the original (it becomes the track's playing take). */
export async function saveCleaned(store: LibraryStore, original: Doc<TakeDoc>, cleaned: Float32Array, sr: number, correlation: number, note: string, onProgress?: (done: number, total: number) => void): Promise<Doc<TakeDoc>> {
  const o = original.doc;
  const made = await saveTake(store, {
    session: o.session, track: o.track, channels: [cleaned], sr, at: o.at, latencyMs: o.latencyMs, driftPpm: o.driftPpm, device: o.device,
    bleed: { correlation, removed: true }, edits: o.edits
  }, { activate: true, ...(onProgress === undefined ? {} : { onProgress }) });
  await updateTake(store, made.id, { note });
  return made;
}
