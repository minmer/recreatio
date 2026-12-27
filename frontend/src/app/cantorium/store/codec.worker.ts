/**
 * 2026-12-25 — THE STUDIO'S CODING WORKER (`store/audio.ts`): FLAC encoding and decoding of takes, renders and room tone off the
 * page's thread; the small copy for listening too. One job per message; the answer names the job. No DOM.
 */

import { decodeFlac, encodeFlac } from '../dsp/codec/flac';
import { encodeMp3 } from '../dsp/codec/mp3';

export type CodecJob =
  | { readonly op: 'encode'; readonly channels: Float32Array[]; readonly sr: number; readonly bits: 16 | 24 }
  | { readonly op: 'listen'; readonly channels: Float32Array[]; readonly kbps: 128 | 192 }
  | { readonly op: 'decode'; readonly bytes: Uint8Array };

export type CodecRequest = CodecJob & { readonly id: number };

export interface CodecReply {
  readonly id: number;
  readonly bytes?: Uint8Array;
  readonly audio?: { readonly sr: number; readonly bits: number; readonly channels: Float32Array[] };
  readonly error?: string;
}

const scope = self as unknown as { onmessage: ((e: MessageEvent<CodecRequest>) => void) | null; postMessage(m: CodecReply, transfer: Transferable[]): void };

scope.onmessage = (e) => {
  const job = e.data;
  try {
    if (job.op !== 'decode') {
      const bytes = job.op === 'listen' ? encodeMp3(job.channels, 48000, job.kbps) : encodeFlac(job.channels, job.sr, job.bits);
      scope.postMessage({ id: job.id, bytes }, [bytes.buffer as ArrayBuffer]);
    } else {
      const audio = decodeFlac(job.bytes);
      /* Channels may share one buffer: each buffer is handed over once. */
      scope.postMessage({ id: job.id, audio }, [...new Set(audio.channels.map((c) => c.buffer as ArrayBuffer))]);
    }
  } catch (error) {
    scope.postMessage({ id: job.id, error: error instanceof Error ? error.message : String(error) }, []);
  }
};
