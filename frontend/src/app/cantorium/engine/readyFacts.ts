/**
 * 2026-12-25 — THE FACTS OF THE "EVERYTHING READY" CHECK, GATHERED IN THE BROWSER (documentation/CANTORIUM.md "Recording engine",
 * order §9): the capabilities (with the writer worker's own answer about OPFS sync handles), the microphone permission, the
 * devices, the device profile kept on this device, the storage estimate, and persistent storage (asked for once — the browser may
 * grant it silently or refuse). The wizard adds what the person did (headphones confirmed, level check, room tone) and calls
 * `readyCheck` (`ready.ts`). Browser-only.
 */

import { detectCaps, withWorkerCaps, type WorkerCaps } from './caps';
import { listDevices, micPermission, profileFor } from './devices';
import type { ReadyFacts } from './ready';

export interface WizardFacts {
  readonly inputId: string | null;
  readonly outputId: string | null;
  readonly sampleRate: number | null;
  readonly channels?: number;
  readonly headphones: boolean;
  readonly level: ReadyFacts['level'];
  readonly roomTone: ReadyFacts['roomTone'];
  /** From an open recorder (`Capture.workerCaps`). */
  readonly workerCaps?: WorkerCaps;
  /** Ask for persistent storage when not yet granted. */
  readonly askPersist?: boolean;
}

export async function gatherReady(w: WizardFacts): Promise<ReadyFacts> {
  const base = detectCaps();
  const caps = w.workerCaps === undefined ? base : withWorkerCaps(base, w.workerCaps);
  const [permission, devices] = await Promise.all([micPermission(), listDevices().catch(() => ({ inputs: [], outputs: [], labelled: false }))]);
  const inLabel = devices.inputs.find((d) => d.id === (w.inputId ?? 'default'))?.label;
  const outLabel = devices.outputs.find((d) => d.id === (w.outputId ?? 'default'))?.label;
  const stored = profileFor(w.inputId, w.outputId, inLabel, outLabel);
  let storage: ReadyFacts['storage'] = null;
  let persisted: boolean | null = null;
  const sm = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  try {
    const e = await sm?.estimate();
    if (e?.quota !== undefined) storage = { quota: e.quota, usage: e.usage ?? 0 };
  } catch { /* unknown */ }
  try {
    persisted = (await sm?.persisted?.()) ?? null;
    if (persisted === false && w.askPersist === true) persisted = (await sm?.persist?.()) ?? false;
  } catch { /* unknown */ }
  return {
    caps, permission: permission === 'unknown' && devices.labelled ? 'granted' : permission, inputs: devices.inputs, outputs: devices.outputs,
    inputId: w.inputId, outputId: w.outputId, sampleRate: w.sampleRate, profile: stored?.profile ?? null, driftMeasured: stored?.driftMeasured ?? false,
    headphones: w.headphones, level: w.level, roomTone: w.roomTone, storage, persisted, channels: w.channels, now: Date.now()
  };
}
