/**
 * 2026-12-25 — THE MESSAGES BETWEEN THE RECORDER'S THREE PLACES (documentation/CANTORIUM.md "Recording engine"): the main thread
 * (`recorder.ts`), the capture worklet on the audio thread (`capture.worklet.ts`) and the writer worker (`writer.worker.ts`). The
 * worklet talks to the writer over its own MessageChannel — audio never passes through the main thread. Types only.
 */

import type { WorkerCaps } from './caps';
import type { JournalStart, StoreKind } from './chunks';
import type { PitchFrame } from './liveFeed';
import type { MeterReading } from './meters';
import type { RecordedTake } from './recovery';
import type { RingBuffers } from './ring';

/** The processor's name (`registerProcessor`). */
export const CAPTURE_PROCESSOR = 'cantorium-capture';

/** Frames per posted block on the MessagePort path (≈ 21 ms at 48 kHz). */
export const BLOCK_FRAMES = 1024;

/** What the worklet is created with (`processorOptions`). */
export interface CaptureOptions {
  /** The input channels to keep (0-based), in this order. */
  readonly channels: readonly number[];
  readonly blockFrames: number;
  /** The SharedArrayBuffer ring (cross-origin isolated pages only), else null: blocks by MessagePort. */
  readonly ring: RingBuffers | null;
  /** Level frames for the idle meter, per second. */
  readonly meterRate: number;
}

/* main → worklet */
export type ToWorklet =
  | { readonly type: 'connect'; readonly port: MessagePort }
  /** Start with context frame `frame` (sample-accurate; a frame already past starts at once). */
  | { readonly type: 'start'; readonly takeId: string; readonly frame: number }
  /** Stop before context frame `frame` (a frame already past stops at once). */
  | { readonly type: 'stop'; readonly takeId: string; readonly frame: number }
  | { readonly type: 'meter'; readonly on: boolean };

/* worklet → main */
export type FromWorklet =
  | { readonly type: 'started'; readonly takeId: string; readonly frame: number }
  | { readonly type: 'stopped'; readonly takeId: string; readonly frame: number; readonly frames: number; readonly dropped: number }
  /** The idle meter (linear peak and RMS of the first kept channel). */
  | { readonly type: 'level'; readonly peak: number; readonly rms: number; readonly frame: number };

/* worklet ↔ writer */
export type WorkletToWriter =
  | { readonly type: 'started'; readonly takeId: string; readonly frame: number }
  /** Interleaved frames (MessagePort path); `at` = frames of the take before this block. */
  | { readonly type: 'block'; readonly takeId: string; readonly at: number; readonly frames: number; readonly buffer: ArrayBuffer }
  | { readonly type: 'stopped'; readonly takeId: string; readonly frames: number; readonly dropped: number };
export type WriterToWorklet = { readonly type: 'recycle'; readonly buffer: ArrayBuffer };

/* main → writer */
export type ToWriter =
  | { readonly type: 'init'; readonly port: MessagePort; readonly ring: RingBuffers | null; readonly prefer?: StoreKind }
  /** A take begins: `memory` keeps it in memory only (calibration, room tone); `live` switches on the live pitch. */
  | { readonly type: 'begin'; readonly journal: JournalStart; readonly memory: boolean; readonly live: { readonly a4: number } | null }
  | { readonly type: 'discard'; readonly takeId: string }
  | { readonly type: 'caps' };

/* writer → main */
export type FromWriter =
  | { readonly type: 'ready'; readonly storage: StoreKind }
  | { readonly type: 'begun'; readonly takeId: string; readonly storage: StoreKind }
  /** Meters and live pitch, at most 60 per second. `at`: seconds of the take stored so far. */
  | { readonly type: 'level'; readonly takeId: string; readonly at: number; readonly reading: MeterReading; readonly pitch: readonly PitchFrame[] }
  | { readonly type: 'pitchOff'; readonly takeId: string }
  /** Something the person should know; the recording goes on (an i18n key under `cantoriumEngine`). */
  | { readonly type: 'warn'; readonly takeId: string; readonly key: string }
  | { readonly type: 'done'; readonly take: RecordedTake; readonly storage: StoreKind; readonly skipped: number }
  | { readonly type: 'discarded'; readonly takeId: string }
  | { readonly type: 'caps'; readonly caps: WorkerCaps }
  | { readonly type: 'error'; readonly key: string; readonly detail: string };
