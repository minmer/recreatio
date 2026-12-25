/**
 * 2026-12-25 — THE WIZARD'S MEASUREMENTS ON THE REAL DEVICES (documentation/CANTORIUM.md "Recording engine", order §1.3/§1.5/§9):
 * the latency calibration (an MLS through the chosen output, recorded through the capture path itself, five runs), the 60 s drift
 * test, the level check (the loudest phrase → gain advice), and the three seconds of room tone. Everything plays through
 * `Recorder.out` (the same route as the headphone mix) and records through the same worklet and writer as a take — in memory only.
 * The arithmetic is `calibrate.ts`; the profile goes to `devices.ts`. Browser-only.
 */

import { mls, type LatencyRun } from '../dsp/latency';
import type { DeviceProfile } from '../store/model';
import {
  CALIBRATION_RUNS, DRIFT_TEST_S, MAX_LATENCY_S, MLS_ORDER, driftFromCapture, driftSignal, latencyFromCapture, makeProfile, summarizeCalibration,
  type CalibrationResult, type ProfileDevices
} from './calibrate';
import { saveProfile } from './devices';
import { CLIP_LEVEL, gainAdvice, gainOf, type GainAdvice } from './meters';
import type { Recorder } from './recorder';
import { ROOM_TONE_S, analyseRoomTone, type RoomTone } from './roomTone';

let serial = 0;
const calId = (what: string): string => `${what}-${Date.now().toString(36)}-${(serial += 1)}`;

/** Play `signal` through the output at a frame-aligned time and record it with margins; the capture and the frame it was played at. */
async function playAndRecord(rec: Recorder, signal: Float32Array): Promise<{ readonly captured: Float32Array; readonly capturedStart: number; readonly playedStart: number }> {
  const { ctx } = rec;
  const sr = ctx.sampleRate;
  const playedStart = Math.ceil((ctx.currentTime + 0.35) * sr);
  const t0 = playedStart / sr;
  const buf = ctx.createBuffer(1, signal.length, sr);
  buf.copyToChannel(signal as Float32Array<ArrayBuffer>, 0);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(rec.out);
  /* Scheduled before the recording is armed, so a slow main thread cannot make it late. */
  src.start(t0);
  const handle = await rec.record({ takeId: calId('cal'), memory: true, at: t0 - 0.1, stopAt: t0 + signal.length / sr + MAX_LATENCY_S, profile: null, latencyMs: 0 });
  const take = await handle.done;
  src.disconnect();
  return { captured: take.channels[0] ?? new Float32Array(0), capturedStart: take.startFrame, playedStart };
}

/** Five runs of the MLS → median and spread. `levelDb`: how loud the test signal plays. */
export async function measureLatency(rec: Recorder, o: { readonly runs?: number; readonly levelDb?: number; readonly onRun?: (i: number, run: LatencyRun) => void } = {}): Promise<CalibrationResult> {
  const sr = rec.sr;
  const g = gainOf(o.levelDb ?? -12);
  const base = mls(MLS_ORDER);
  const played = new Float32Array(base.length);
  for (let i = 0; i < base.length; i += 1) played[i] = base[i]! * g;
  const runs: LatencyRun[] = [];
  for (let i = 0; i < (o.runs ?? CALIBRATION_RUNS); i += 1) {
    const c = await playAndRecord(rec, played);
    const run = latencyFromCapture(played, c.captured, c.capturedStart, c.playedStart, sr);
    runs.push(run);
    o.onRun?.(i, run);
  }
  return summarizeCalibration(runs);
}

/** The drift test (default 60 s). */
export async function measureDrift(rec: Recorder, seconds = DRIFT_TEST_S): Promise<{ readonly ppm: number; readonly confidence: number }> {
  const sr = rec.sr;
  const played = driftSignal(sr, seconds);
  const c = await playAndRecord(rec, played);
  return driftFromCapture(played, c.captured, c.capturedStart, c.playedStart, sr);
}

/** Calibrate the devices of `rec` and keep the profile on this device. `drift`: also the 60 s drift test. */
export async function calibrate(rec: Recorder, devices: Omit<ProfileDevices, 'sampleRate' | 'bufferSize'>, o: { readonly drift?: boolean; readonly onRun?: (i: number, run: LatencyRun) => void } = {}): Promise<{ readonly profile: DeviceProfile; readonly result: CalibrationResult; readonly drift: { readonly ppm: number; readonly confidence: number } | null }> {
  const result = await measureLatency(rec, { onRun: o.onRun });
  const drift = o.drift === true ? await measureDrift(rec) : null;
  const ppm = drift !== null && drift.confidence >= 0.5 ? drift.ppm : 0;
  const profile = makeProfile({ ...devices, sampleRate: rec.sr, bufferSize: Math.max(128, Math.round((rec.ctx.baseLatency ?? 0) * rec.sr)) }, result, ppm);
  if (result.verdict !== 'unclear') saveProfile(profile, drift !== null);
  return { profile, result, drift };
}

/** The level check: the person sings the loudest phrase for `seconds`; the advice aims the peaks at −12 dBFS. */
export async function levelCheck(rec: Recorder, seconds = 8, onLevel?: (peakDb: number, rmsDb: number) => void): Promise<{ readonly peakDb: number; readonly clipped: boolean; readonly advice: GainAdvice }> {
  let peak = -120;
  const off = rec.capture.idle.on((l) => { if (l.peakDb > peak) peak = l.peakDb; onLevel?.(l.peakDb, l.rmsDb); });
  rec.capture.meter(true);
  await new Promise((r) => setTimeout(r, seconds * 1000));
  rec.capture.meter(false);
  off();
  const clipped = peak >= 20 * Math.log10(CLIP_LEVEL);
  return { peakDb: peak, clipped, advice: gainAdvice(peak, clipped) };
}

/** Three seconds of the quiet room (before the first take of a session): the analysis and the samples (kept with the session). */
export async function recordRoomTone(rec: Recorder, seconds = ROOM_TONE_S): Promise<{ readonly tone: RoomTone; readonly samples: Float32Array; readonly sr: number }> {
  const now = rec.ctx.currentTime + 0.05;
  const handle = await rec.record({ takeId: calId('room'), memory: true, at: now, stopAt: now + seconds + 0.25, profile: null, latencyMs: 0 });
  const take = await handle.done;
  const samples = take.channels[0] ?? new Float32Array(0);
  return { tone: analyseRoomTone(samples, take.sr), samples, sr: take.sr };
}
