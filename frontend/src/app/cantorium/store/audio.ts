/**
 * 2026-12-25 — AUDIO FILES OF THE STUDIO: how float audio becomes a stored file and back. A take, a render and the room tone are
 * stored as lossless FLAC (24-bit by default, `dsp/codec/flac.ts`, agent "codec"); a stored source is never lossy. On a page the
 * coding runs in a worker of its own (`codec.worker.ts`, made on first use, ended after a quiet half minute), so a 3-minute take
 * does not stop the interface; inside a worker and in Node it runs in place. The codec is a parameter everywhere (`AudioCodec`), so
 * a check can store through a stand-in while the encoder is missing. Also the level of a take (peak, clipping) when the recorder
 * did not measure it.
 */

import { decodeFlac, encodeFlac } from '../dsp/codec/flac';
import { encodeMp3 } from '../dsp/codec/mp3';
import type { CodecJob, CodecReply, CodecRequest } from './codec.worker';
import { StudioError } from './docs';

export interface DecodedAudio {
  readonly sr: number;
  readonly bits: number;
  readonly channels: Float32Array[];
}

/** Float channels in, file bytes out — and back. */
export interface AudioCodec {
  readonly mime: string;
  readonly ext: string;
  encode(channels: readonly Float32Array[], sr: number, bits: 16 | 24): Promise<Uint8Array>;
  decode(bytes: Uint8Array): Promise<DecodedAudio>;
}

/* -- The worker ---------------------------------------------------------------------------------------------------------------- */

let worker: Worker | null = null;
let quiet: ReturnType<typeof setTimeout> | null = null;
let asked = 0;
const waiting = new Map<number, { resolve: (reply: CodecReply) => void; reject: (e: unknown) => void }>();

const onPage = (): boolean => typeof window !== 'undefined' && typeof Worker !== 'undefined';

function failAll(error: unknown): void {
  for (const w of waiting.values()) w.reject(error);
  waiting.clear();
  worker?.terminate();
  worker = null;
}

function codecWorker(): Worker | null {
  if (!onPage()) return null;
  if (worker !== null) return worker;
  try {
    worker = new Worker(new URL('./codec.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return null;
  }
  worker.onmessage = (e: MessageEvent<CodecReply>) => {
    const w = waiting.get(e.data.id);
    if (w === undefined) return;
    waiting.delete(e.data.id);
    w.resolve(e.data);
    if (waiting.size === 0) {
      if (quiet !== null) clearTimeout(quiet);
      quiet = setTimeout(() => { if (waiting.size === 0) { worker?.terminate(); worker = null; } }, 30_000);
    }
  };
  worker.onerror = (e) => failAll(e.error ?? new StudioError('audioUnopenable'));
  return worker;
}

/** One job for the worker; `null` when there is no worker here (the caller codes in place). */
function viaWorker(request: CodecJob, transfer: Transferable[]): Promise<CodecReply> | null {
  const w = codecWorker();
  if (w === null) return null;
  const id = ++asked;
  return new Promise<CodecReply>((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    w.postMessage({ ...request, id } as CodecRequest, transfer);
  });
}

const replyError = (reply: CodecReply): Error => (reply.error === undefined ? new StudioError('audioUnopenable') : new Error(reply.error));

/** FLAC through the worker on a page, in place elsewhere. The caller's arrays are copied, never taken. */
export const FLAC_CODEC: AudioCodec = {
  mime: 'audio/flac',
  ext: 'flac',
  async encode(channels, sr, bits) {
    if (codecWorker() === null) return encodeFlac(channels, sr, bits);
    const copies = channels.map((c) => c.slice());
    const reply = await viaWorker({ op: 'encode', channels: copies, sr, bits }, copies.map((c) => c.buffer as ArrayBuffer))!;
    if (reply.bytes === undefined) throw replyError(reply);
    return reply.bytes;
  },
  async decode(bytes) {
    if (codecWorker() === null) return decodeFlac(bytes);
    const copy = bytes.slice();
    const reply = await viaWorker({ op: 'decode', bytes: copy }, [copy.buffer as ArrayBuffer])!;
    if (reply.audio === undefined) throw replyError(reply);
    return reply.audio;
  }
};

/** THE SMALL COPY FOR LISTENING: MP3 at 48 kHz (128 kbit/s for one voice, 192 for a mix), the one format every browser plays. */
export async function listeningFile(channels: readonly Float32Array[], name: string): Promise<File> {
  const kbps = channels.length > 1 ? 192 : 128;
  let bytes: Uint8Array;
  if (codecWorker() === null) bytes = encodeMp3(channels, 48000, kbps);
  else {
    const copies = channels.map((c) => c.slice());
    const reply = await viaWorker({ op: 'listen', channels: copies, kbps }, copies.map((c) => c.buffer as ArrayBuffer))!;
    if (reply.bytes === undefined) throw replyError(reply);
    bytes = reply.bytes;
  }
  return new File([bytes as BlobPart], `${name}.mp3`, { type: 'audio/mpeg' });
}

/* -- Files --------------------------------------------------------------------------------------------------------------------- */

/** The channels of one piece of audio: at least one, all of the same length. */
export function checkChannels(channels: readonly Float32Array[]): number {
  const first = channels[0];
  if (first === undefined || first.length === 0) throw new StudioError('noAudio');
  if (channels.some((c) => c.length !== first.length)) throw new StudioError('channelsDiffer');
  return first.length;
}

/** Audio as a file to upload. The name is neutral on purpose (`take.flac`): what it is lies in the sealed entry. */
export async function audioFile(channels: readonly Float32Array[], sr: number, bits: 16 | 24, name: string, codec: AudioCodec): Promise<File> {
  checkChannels(channels);
  const bytes = await codec.encode(channels, sr, bits);
  return new File([bytes as BlobPart], `${name}.${codec.ext}`, { type: codec.mime });
}

/** A stored audio file opened again; `samples` (when known) must match, else the file is not the one the entry names. */
export async function readAudio(blob: Blob | null, codec: AudioCodec, samples?: number): Promise<DecodedAudio> {
  if (blob === null) throw new StudioError('audioUnopenable');
  let audio: DecodedAudio;
  try {
    audio = await codec.decode(new Uint8Array(await blob.arrayBuffer()));
  } catch {
    throw new StudioError('audioUnopenable');
  }
  const length = audio.channels[0]?.length ?? 0;
  if (samples !== undefined && length !== samples) throw new StudioError('audioMismatch', { samples: length, expected: samples });
  return audio;
}

/** Peak level (dBFS) and whether the take clipped (two samples in a row at full scale). Pure. */
export function levelOf(channels: readonly Float32Array[]): { readonly peakDb: number; readonly clipped: boolean } {
  let peak = 0;
  let clipped = false;
  for (const c of channels) {
    let run = 0;
    for (let i = 0; i < c.length; i++) {
      const a = Math.abs(c[i]!);
      if (a > peak) peak = a;
      if (a >= 0.999) { run += 1; if (run >= 2) clipped = true; } else run = 0;
    }
  }
  return { peakDb: peak > 0 ? Math.max(-120, 20 * Math.log10(peak)) : -120, clipped };
}
