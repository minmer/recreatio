/**
 * 2026-12-25 — THE PAGE'S SIDE OF THE ORT WORKER: one worker for the Cantorium's models, started on first use (so onnxruntime-web
 * and the weights load only when a model is really wanted). Every call checks the model against the registry and the device's
 * settings first — a non-commercial model with NC switched off is refused with `ncOff`, and the caller uses the fallback the
 * registry names (pYIN, tier B, spectral gating, the classifier). Audio is copied and handed over; the caller's arrays stay usable.
 * A change of the settings stops the worker; the next call starts a fresh one with the new backend.
 *
 *   await prepareModel('fcpe', onProgress)            the files made local (cache → origin → account, `fetching.ts`) + the sessions
 *   await trackF0Model('fcpe', audio, 48000, 440)    → { track, candidates }
 *   vocoderTier()                                    → the AsyncTierRenderer of tier C for `renderEditsAsync`
 *   await denoiseModel(audio, 48000)                 DeepFilterNet3, attenuation limit 12 dB
 *   await alignLyricsModel(audio, 48000, syllables)  MMS forced alignment of the syllables
 */

import type { AsyncTierRenderer } from '../dsp/render/render';
import type { F0Candidates, F0Track } from '../dsp/types';
import { ModelLoadError, type Progress } from './loader';
import type { SyllableSpan } from './mms';
import { ensureLocal, isPhone, runtimeBuild } from './fetching';
import { modelById, type ModelId } from './registry';
import { isAllowed, offeredHere, readSettings, subscribeSettings } from './settings';
import type { BackendInfo, OrtJob, OrtReply } from './ortProtocol';

interface Waiting {
  readonly resolve: (r: OrtReply) => void;
  readonly reject: (e: Error) => void;
  readonly progress?: (p: Progress) => void;
}

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, Waiting>();
let unsubscribe: (() => void) | null = null;

function start(): Worker {
  if (worker !== null) return worker;
  const w = new Worker(new URL('./ort.worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = (e: MessageEvent<OrtReply>) => {
    const r = e.data;
    const one = waiting.get(r.id);
    if (one === undefined) return;
    if (r.progress !== undefined) { one.progress?.(r.progress); return; }
    waiting.delete(r.id);
    if (r.error !== undefined) one.reject(r.error.key === null ? new Error(r.error.message) : new ModelLoadError(r.error.key, r.error.message));
    else one.resolve(r);
  };
  w.onerror = (e) => { for (const one of waiting.values()) one.reject(new Error(e.message)); waiting.clear(); };
  unsubscribe ??= subscribeSettings(() => stopModels());
  worker = w;
  return w;
}

function ask(job: OrtJob, transfer: Transferable[] = [], progress?: (p: Progress) => void): Promise<OrtReply> {
  const w = start();
  const id = nextId++;
  return new Promise<OrtReply>((resolve, reject) => {
    waiting.set(id, { resolve, reject, ...(progress === undefined ? {} : { progress }) });
    w.postMessage({ ...job, id }, transfer);
  });
}

/**
 * Throws `ModelLoadError` when the model may not be used here (not shipped, NC switched off, switched off by hand, not one a phone
 * uses).
 */
function check(id: ModelId): void {
  const m = modelById(id);
  const s = readSettings();
  if (!isAllowed(m, s)) throw new ModelLoadError(m.nonCommercial && !s.allowNonCommercial ? 'ncOff' : 'unavailable', id);
  if (!offeredHere(m, isPhone())) throw new ModelLoadError('notOnPhone', id);
}

const prepared = new Set<ModelId>();

/**
 * The runtime and the model made local — from the cache, the own origin or the account, with the size asked first above about
 * 20 MB (`fetching.ts`; `asked`: the person pressed the download) — and its sessions built in the worker.
 */
export async function prepareModel(id: ModelId, onProgress?: (p: Progress) => void, asked = false): Promise<BackendInfo> {
  check(id);
  const build = await runtimeBuild();
  if (!prepared.has(id)) await ensureLocal(id, build, onProgress, asked);
  const r = await ask({ op: 'prepare', model: id, backend: readSettings().backend, build }, [], onProgress);
  prepared.add(id);
  if (r.info === undefined) throw new Error('cantorium models: no backend info');
  return r.info;
}

/** A neural f0 track (and candidates from the salience trackers) of a take. */
export async function trackF0Model(id: ModelId, audio: Float32Array, sr: number, a4 = 440): Promise<{ readonly track: F0Track; readonly candidates?: F0Candidates }> {
  check(id);
  await prepareModel(id);
  const copy = audio.slice();
  const r = await ask({ op: 'f0', model: id, audio: copy, sr, a4 }, [copy.buffer]);
  if (r.track === undefined) throw new Error('cantorium models: no track');
  return r.candidates === undefined ? { track: r.track } : { track: r.track, candidates: r.candidates };
}

/** Tier C (PC-NSF-HiFiGAN) for the render frame; every call goes to the worker. */
export function vocoderTier(): AsyncTierRenderer {
  return async (segment, sr, hop, cents, target, formantSemitones, a4 = 440) => {
    check('pc-nsf-hifigan');
    await prepareModel('pc-nsf-hifigan');
    const s = segment.slice(), c = cents.slice(), g = target.slice();
    const r = await ask({ op: 'vocode', segment: s, sr, hop, cents: c, target: g, formantSemitones, a4 }, [s.buffer, c.buffer, g.buffer]);
    if (r.audio === undefined) throw new Error('cantorium models: no audio');
    return r.audio;
  };
}

/** DeepFilterNet3 over a take; `attenLimDb` the most the noise is lowered (default 12 dB). */
export async function denoiseModel(audio: Float32Array, sr: number, attenLimDb = 12): Promise<Float32Array> {
  check('deepfilternet3');
  await prepareModel('deepfilternet3');
  const copy = audio.slice();
  const r = await ask({ op: 'denoise', audio: copy, sr, attenLimDb }, [copy.buffer]);
  if (r.audio === undefined) throw new Error('cantorium models: no audio');
  return r.audio;
}

/** The lyric syllables of a take (in order) aligned by the MMS aligner; `null` when they do not fit. */
export async function alignLyricsModel(audio: Float32Array, sr: number, syllables: readonly string[]): Promise<{ readonly spans: readonly SyllableSpan[]; readonly score: number } | null> {
  check('mms-fa');
  await prepareModel('mms-fa');
  const copy = audio.slice();
  const r = await ask({ op: 'align', audio: copy, sr, syllables }, [copy.buffer]);
  return r.spans === undefined || r.spans.length === 0 ? null : { spans: r.spans, score: r.score ?? -Infinity };
}

/** Stop the worker (frees every session); waiting calls fail. */
function stopModels(): void {
  prepared.clear();
  worker?.terminate();
  worker = null;
  for (const one of waiting.values()) one.reject(new Error('cantorium models: stopped'));
  waiting.clear();
}
