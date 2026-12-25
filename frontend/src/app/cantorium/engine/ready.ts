/**
 * 2026-12-25 — "EVERYTHING READY" (documentation/CANTORIUM.md "Recording engine", order §9): the checklist of the device and
 * calibration wizard before the first take — the browser, the microphone permission, the input and output devices, the sample
 * rate, a fresh latency calibration (younger than 30 days, made with the same devices and rate), the clock drift, closed
 * headphones confirmed, the input level, the room tone, storage space and persistent storage. `readyCheck` turns the facts
 * (`readyFacts.ts` gathers them in the browser) into items with a state and an i18n key + values; the UI draws them. Pure.
 */

import type { DeviceProfile } from '../store/model';
import { capGaps, studioMode, type Caps } from './caps';
import { gainAdvice } from './meters';
import { DRIFT_MIN_PPM } from './recovery';
import { NOISE_WARN_DB } from './roomTone';

export type ReadyState = 'ok' | 'warn' | 'fail' | 'todo';

export type ReadyId =
  | 'browser' | 'permission' | 'input' | 'output' | 'sampleRate' | 'calibration' | 'drift' | 'headphones' | 'level' | 'roomTone' | 'storage' | 'persistent';

export interface ReadyItem {
  readonly id: ReadyId;
  readonly state: ReadyState;
  /** i18n key (`cantoriumEngine.ready.<id>.<case>`) and its values. */
  readonly key: string;
  readonly values: Readonly<Record<string, number | string>>;
  /** Must be ok or warn before recording. */
  readonly required: boolean;
}

/** An audio device as `devices.ts` lists it. */
export interface DeviceInfo {
  readonly id: string;
  readonly label: string;
  readonly group: string;
}

export interface ReadyFacts {
  readonly caps: Caps;
  readonly permission: 'granted' | 'denied' | 'prompt' | 'unknown';
  readonly inputs: readonly DeviceInfo[];
  readonly outputs: readonly DeviceInfo[];
  /** The chosen devices (null: the system default). */
  readonly inputId: string | null;
  readonly outputId: string | null;
  /** The context's rate on this device (null: not opened yet). */
  readonly sampleRate: number | null;
  readonly profile: DeviceProfile | null;
  /** The 60 s drift test was made for this profile. */
  readonly driftMeasured: boolean;
  readonly headphones: boolean;
  /** The loudest phrase of the level check. */
  readonly level: { readonly peakDb: number; readonly clipped: boolean } | null;
  readonly roomTone: { readonly noiseDb: number; readonly humHz: number | null } | null;
  readonly storage: { readonly quota: number; readonly usage: number } | null;
  readonly persisted: boolean | null;
  /** Recorded channels (for the minutes of space left). */
  readonly channels?: number;
  /** ms since 1970 (Date.now()). */
  readonly now: number;
}

/** A calibration counts for 30 days. */
export const CALIBRATION_DAYS = 30;
/** Spread of the five runs above which the calibration is not trusted (ms). */
export const SPREAD_WARN_MS = 1;
/** Free space: below this nothing can be recorded safely; below the second a warning (bytes). */
export const SPACE_FAIL = 200e6;
export const SPACE_WARN = 1e9;

const DAY = 86_400_000;

/** Same devices as the profile: by id, or — ids change when site data is cleared — by label. */
export function sameDevices(profile: DeviceProfile, inputId: string | null, outputId: string | null, inputLabel?: string, outputLabel?: string): boolean {
  const input = (inputId ?? 'default') === (profile.inputId || 'default') || (inputLabel !== undefined && inputLabel !== '' && inputLabel === profile.inputLabel);
  const output = (outputId ?? 'default') === (profile.outputId || 'default') || (outputLabel !== undefined && outputLabel !== '' && outputLabel === profile.outputLabel);
  return input && output;
}

export type CalibrationState = 'none' | 'otherDevices' | 'otherRate' | 'old' | 'unsteady' | 'fresh';

/** Is the stored calibration good for these devices, at this rate, now? */
export function calibrationState(profile: DeviceProfile | null, f: Pick<ReadyFacts, 'inputId' | 'outputId' | 'sampleRate' | 'inputs' | 'outputs' | 'now'>): CalibrationState {
  if (profile === null) return 'none';
  const inLabel = f.inputs.find((d) => d.id === (f.inputId ?? 'default'))?.label;
  const outLabel = f.outputs.find((d) => d.id === (f.outputId ?? 'default'))?.label;
  if (!sameDevices(profile, f.inputId, f.outputId, inLabel, outLabel)) return 'otherDevices';
  if (f.sampleRate !== null && f.sampleRate !== profile.sampleRate) return 'otherRate';
  const age = f.now - Date.parse(profile.measuredAt);
  if (!(age >= 0) || age > CALIBRATION_DAYS * DAY) return 'old';
  if (profile.spreadMs > SPREAD_WARN_MS) return 'unsteady';
  return 'fresh';
}

/** Recording minutes that fit into `bytes` (raw chunks while recording + the FLAC kept: ≈ 4 + 1.5 bytes per sample). */
export const minutesIn = (bytes: number, sr: number, channels: number): number => Math.floor(bytes / (sr * channels * 5.5 * 60));

export function readyCheck(f: ReadyFacts): { readonly items: ReadyItem[]; readonly ready: boolean } {
  const items: ReadyItem[] = [];
  const add = (id: ReadyId, state: ReadyState, which: string, values: Record<string, number | string> = {}, required = true): void => {
    items.push({ id, state, key: `cantoriumEngine.ready.${id}.${which}`, values, required });
  };

  /* The browser. */
  const gaps = capGaps(f.caps);
  const blocking = gaps.find((g) => g.level === 'block');
  const mode = studioMode(f.caps);
  if (blocking !== undefined) add('browser', 'fail', 'blocked', { gap: blocking.id });
  else if (mode === 'rough') add('browser', 'warn', 'phone');
  else if (mode === 'reduced') add('browser', 'warn', 'reduced', { browser: f.caps.browser });
  else add('browser', 'ok', 'studio', { browser: f.caps.browser });

  /* Permission and devices. */
  if (f.permission === 'granted') add('permission', 'ok', 'granted');
  else if (f.permission === 'denied') add('permission', 'fail', 'denied');
  else add('permission', 'todo', 'ask');

  const input = f.inputs.find((d) => d.id === (f.inputId ?? 'default')) ?? (f.inputId === null ? f.inputs[0] : undefined);
  if (f.inputs.length === 0) add('input', f.permission === 'granted' ? 'fail' : 'todo', 'none');
  else if (input === undefined) add('input', 'fail', 'missing');
  else add('input', 'ok', 'chosen', { name: input.label });

  const output = f.outputs.find((d) => d.id === (f.outputId ?? 'default'));
  if (f.outputId !== null && output === undefined && f.outputs.length > 0) add('output', 'warn', 'missing', {}, false);
  else if (output !== undefined && f.outputId !== null) add('output', 'ok', 'chosen', { name: output.label }, false);
  else if (f.outputs.length === 0 && f.caps.selectOutput) add('output', 'warn', 'choose', {}, false);
  else add('output', 'ok', 'default', {}, false);

  /* Sample rate. */
  const sr = f.sampleRate;
  if (sr === null) add('sampleRate', 'todo', 'unknown', {}, false);
  else if (sr === 48000 || sr === 44100) add('sampleRate', 'ok', 'usual', { rate: sr }, false);
  else if (sr === 88200 || sr === 96000) add('sampleRate', 'ok', 'high', { rate: sr }, false);
  else add('sampleRate', 'warn', 'odd', { rate: sr }, false);

  /* Calibration and drift. */
  const cal = calibrationState(f.profile, f);
  const p = f.profile;
  const days = p === null ? 0 : Math.max(0, Math.floor((f.now - Date.parse(p.measuredAt)) / DAY));
  if (cal === 'fresh') add('calibration', 'ok', 'fresh', { ms: Math.round((p?.latencyMs ?? 0) * 10) / 10, count: days });
  else if (cal === 'unsteady') add('calibration', 'warn', 'unsteady', { ms: Math.round((p?.latencyMs ?? 0) * 10) / 10, spread: Math.round((p?.spreadMs ?? 0) * 10) / 10 });
  else add('calibration', 'todo', cal, { count: days, limit: CALIBRATION_DAYS });

  const inGroup = input?.group ?? '';
  const outGroup = (output ?? f.outputs.find((d) => d.id === 'default'))?.group ?? '';
  const oneDevice = inGroup !== '' && inGroup === outGroup;
  if (oneDevice) add('drift', 'ok', 'oneDevice', {}, false);
  else if (p !== null && Math.abs(p.driftPpm) >= DRIFT_MIN_PPM) add('drift', 'warn', 'corrected', { ppm: Math.round(p.driftPpm * 10) / 10 }, false);
  else if (p !== null && f.driftMeasured) add('drift', 'ok', 'none', { ppm: Math.round(p.driftPpm * 10) / 10 }, false);
  else add('drift', 'warn', 'untested', {}, false);

  /* The person's part. */
  add('headphones', f.headphones ? 'ok' : 'todo', f.headphones ? 'confirmed' : 'confirm');

  if (f.level === null) add('level', 'todo', 'check');
  else {
    const g = gainAdvice(f.level.peakDb, f.level.clipped);
    const state: ReadyState = g.state === 'good' ? 'ok' : g.state === 'low' || g.state === 'hot' ? 'warn' : 'fail';
    items.push({ id: 'level', state, key: g.key, values: g.values, required: true });
  }

  if (f.roomTone === null) add('roomTone', 'todo', 'record');
  else if (f.roomTone.noiseDb > NOISE_WARN_DB) add('roomTone', 'warn', f.roomTone.humHz !== null ? 'hum' : 'noisy', { db: Math.round(f.roomTone.noiseDb), limit: NOISE_WARN_DB, hz: f.roomTone.humHz ?? 0 });
  else add('roomTone', 'ok', 'quiet', { db: Math.round(f.roomTone.noiseDb) });

  /* Storage. */
  if (f.storage === null) add('storage', 'warn', 'unknown', {}, false);
  else {
    const free = Math.max(0, f.storage.quota - f.storage.usage);
    const values = { mb: Math.round(free / 1e6), count: minutesIn(free, sr ?? 48000, f.channels ?? 1) };
    if (free < SPACE_FAIL) add('storage', 'fail', 'full', values);
    else if (free < SPACE_WARN) add('storage', 'warn', 'low', values);
    else add('storage', 'ok', 'enough', values);
  }
  if (f.persisted === true) add('persistent', 'ok', 'granted', {}, false);
  else if (f.persisted === false) add('persistent', 'warn', 'refused', {}, false);
  else add('persistent', 'warn', 'unknown', {}, false);

  const ready = items.every((i) => !i.required || i.state === 'ok' || i.state === 'warn');
  return { items, ready };
}
