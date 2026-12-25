/**
 * 2026-12-25 — THE MIX WORKER (documentation/CANTORIUM.md "Mix"): the session's tracks and their chains off the main thread. It holds
 * one `MixEngine` (`ui/mix/mixEngine.ts`): the tracks' inputs, their cached pre-fader signals, and it answers one request at a time,
 * in order — set or drop a track's input, take the model's denoised input, mix (chains that changed run again, then the bus, with
 * meters), a track's input, stem or processed signal, one take through a chain, and encoding (WAV 24-bit, FLAC 24-bit, MP3) so
 * that no export stops the page. Big arrays travel transferred. The page's side is `mixClient.ts`. No DOM.
 */

import { MixEngine, type MixOptions, type MixResult, type MixTrack, type TrackInput } from '../ui/mix/mixEngine';
import type { BusChain, TrackChain } from '../dsp/mix/types';
import { encodeWav } from '../dsp/codec/wav';
import { encodeFlac } from '../dsp/codec/flac';
import { encodeMp3 } from '../dsp/codec/mp3';

/** The export formats (24-bit PCM / FLAC, MP3 at a bit rate). */
export type EncodeFormat = 'wav24' | 'flac24' | 'mp3-320' | 'mp3-192';

export type MixJob =
  | { readonly op: 'track'; readonly track: string; readonly input: TrackInput }
  | { readonly op: 'drop'; readonly track: string }
  | { readonly op: 'denoised'; readonly track: string; readonly denoised: { readonly maxDb: number; readonly audio: Float32Array } | null }
  | { readonly op: 'mix'; readonly bus: BusChain; readonly tracks: readonly MixTrack[]; readonly options: MixOptions }
  | { readonly op: 'input'; readonly track: string }
  | { readonly op: 'stem'; readonly track: string; readonly chain: TrackChain; readonly mono: boolean }
  | { readonly op: 'oneOff'; readonly input: TrackInput; readonly chain: TrackChain | null }
  | { readonly op: 'encode'; readonly channels: readonly Float32Array[]; readonly sr: number; readonly format: EncodeFormat };

type MixRequest = MixJob & { readonly id: number };

export interface MixReply {
  readonly id: number;
  readonly error?: string;
  readonly length?: number;
  readonly mix?: MixResult;
  readonly channels?: Float32Array[];
  readonly bytes?: Uint8Array;
}

const engine = new MixEngine();

/** The bytes of one export file. */
function encode(channels: readonly Float32Array[], sr: number, format: EncodeFormat): Uint8Array {
  if (format === 'wav24') return encodeWav(channels, sr, 'pcm24');
  if (format === 'flac24') return encodeFlac(channels, sr, 24);
  if (sr !== 44100 && sr !== 48000) throw new Error('mp3-rate');
  return encodeMp3([...channels], sr, format === 'mp3-320' ? 320 : 192);
}

const buf = (a: ArrayBufferView): ArrayBuffer => a.buffer as ArrayBuffer;

function answer(job: MixJob): { readonly reply: Omit<MixReply, 'id'>; readonly transfer: ArrayBuffer[] } {
  switch (job.op) {
    case 'track': return { reply: { length: engine.setTrack(job.track, job.input) }, transfer: [] };
    case 'drop': engine.drop(job.track); return { reply: {}, transfer: [] };
    case 'denoised': engine.setDenoised(job.track, job.denoised); return { reply: {}, transfer: [] };
    case 'mix': {
      const mix = engine.mix(job.bus, job.tracks, job.options);
      const transfer = [buf(mix.left), buf(mix.right)];
      if (mix.envL !== null) transfer.push(buf(mix.envL));
      if (mix.envR !== null) transfer.push(buf(mix.envR));
      for (const t of mix.tracks) if (t.env !== null) transfer.push(buf(t.env));
      return { reply: { mix }, transfer };
    }
    case 'input': { const x = engine.input(job.track); return { reply: { channels: [x] }, transfer: [buf(x)] }; }
    case 'stem': { const c = engine.stem(job.track, job.chain, job.mono); return { reply: { channels: c }, transfer: c.map(buf) }; }
    case 'oneOff': { const x = engine.oneOff(job.input, job.chain); return { reply: { channels: [x] }, transfer: [buf(x)] }; }
    case 'encode': { const bytes = encode(job.channels, job.sr, job.format); return { reply: { bytes }, transfer: [buf(bytes)] }; }
  }
}

const scope = self as unknown as { onmessage: ((e: MessageEvent<MixRequest>) => void) | null; postMessage(m: MixReply, transfer: Transferable[]): void };

scope.onmessage = (e) => {
  const { id } = e.data;
  try {
    const { reply, transfer } = answer(e.data);
    /* Arrays may share one buffer: each buffer is handed over once. */
    scope.postMessage({ id, ...reply }, [...new Set(transfer)]);
  } catch (err) {
    scope.postMessage({ id, error: err instanceof Error ? err.message : String(err) }, []);
  }
};
