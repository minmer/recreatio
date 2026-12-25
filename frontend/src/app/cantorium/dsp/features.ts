/**
 * 2026-12-25 — FRAME FEATURES at the analysis hop (documentation/CANTORIUM.md §2.2, §2.3): what alignment, suggestions, the mix
 * chain (plosives, sibilance, breaths) and the vocal-percussion hits read about a take, frame by frame at t = i·HOP.
 *
 *   levels     RMS over 25 ms centred on the frame and the sample peak of the frame's own 5 ms (dBFS, floor −120); zero crossings
 *              per second over the same 25 ms;
 *   spectrum   a Hann-windowed FFT of ~21 ms (1024 at 48 kHz) centred on the frame (`pitch/rfft.ts`): flatness (geometric over
 *              arithmetic mean of the power, 60 Hz–8 kHz), the share of energy above 4 kHz, the 5–9 kHz band against the frame
 *              (sibilance, dB) and the band below 120 Hz against the frame (plosive bursts, dB);
 *   onsets     SuperFlux (`pitch/superflux.ts`, Böck & Widmer 2013) in `flux`, and in `onset` a combined strength 0..1 — a soft OR
 *              of the flux (over its 99th percentile in the take), the level rise over 10 ms (12 dB = full) and, with a pitch
 *              track, the start of voicing or a pitch step (the mean pitch of the next 50 ms against the last 50 ms, 60…200 ct);
 *   classes    SILENCE / VOICED / UNVOICED / BREATH by the rules of `pitch/classify.ts` (lyrics option B).
 *
 * Pure; runs in workers and in Node. One pass over the samples for the levels, one FFT per frame.
 */

import { classifyFrames } from './pitch/classify';
import { realFft } from './pitch/rfft';
import { SuperFlux } from './pitch/superflux';
import { HOP, type F0Track, type Features } from './types';

const db = (power: number): number => (power > 1e-12 ? 10 * Math.log10(power) : -120);

/** Frame features at the analysis hop: levels, spectral shape, onsets, and the frame classes (silence, voiced, unvoiced, breath). */
export function frameFeatures(x: Float32Array, sr: number, f0?: F0Track | null): Features {
  const hop = HOP;
  const frames = Math.floor(x.length / sr / hop) + 1;
  const len = x.length;
  const block = hop * sr;

  /* Levels from blocks of one hop centred on each frame: block j = [(j − ½)·hop, (j + ½)·hop). */
  const bEnergy = new Float64Array(frames), bPeak = new Float32Array(frames), bCross = new Float64Array(frames), bCount = new Float64Array(frames);
  for (let j = 0; j < frames; j += 1) {
    const a = Math.max(0, Math.round((j - 0.5) * block)), b = Math.min(len, Math.round((j + 0.5) * block));
    let e = 0, p = 0, z = 0;
    let prev = a > 0 ? x[a - 1]! : 0;
    for (let s = a; s < b; s += 1) {
      const v = x[s]!;
      e += v * v;
      const m = v < 0 ? -v : v;
      if (m > p) p = m;
      if ((v < 0) !== (prev < 0)) z += 1;
      prev = v;
    }
    bEnergy[j] = e; bPeak[j] = p; bCross[j] = z; bCount[j] = Math.max(0, b - a);
  }
  const rmsDb = new Float32Array(frames), peakDb = new Float32Array(frames), zcr = new Float32Array(frames);
  for (let i = 0; i < frames; i += 1) {
    let e = 0, z = 0, c = 0;
    for (let j = Math.max(0, i - 2); j <= Math.min(frames - 1, i + 2); j += 1) { e += bEnergy[j]!; z += bCross[j]!; c += bCount[j]!; }
    rmsDb[i] = c > 0 ? db(e / c) : -120;
    peakDb[i] = bPeak[i]! > 1e-6 ? 20 * Math.log10(bPeak[i]!) : -120;
    zcr[i] = c > 0 ? (z * sr) / c : 0;
  }

  /* Spectral features and SuperFlux, one FFT per frame. */
  let n = 4;
  while (n < 0.0213 * sr) n <<= 1;
  const fft = realFft(n);
  const half = n >> 1;
  const re = new Float64Array(half + 1), im = new Float64Array(half + 1), mag = new Float64Array(half + 1);
  const window = new Float64Array(n);
  for (let i = 0; i < n; i += 1) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
  const toAmp = 4 / n;
  const binHz = sr / n;
  const bin = (hz: number) => Math.max(1, Math.min(half, Math.round(hz / binHz)));
  const fl0 = bin(60), fl1 = bin(8000), hf0 = bin(4000), sib0 = bin(5000), sib1 = bin(9000), low1 = Math.max(1, Math.floor(120 / binHz));
  const flux = new SuperFlux(n, sr);
  const flatness = new Float32Array(frames), hf = new Float32Array(frames), sibDb = new Float32Array(frames), lowDb = new Float32Array(frames);
  const fluxOut = new Float32Array(frames);
  for (let i = 0; i < frames; i += 1) {
    const c = Math.round(i * block);
    fft.forward(x, c - half, n, re, im, window);
    let total = 0, high = 0, sib = 0, low = 0, logSum = 0, linSum = 0;
    for (let k = 1; k <= half; k += 1) {
      const p = re[k]! * re[k]! + im[k]! * im[k]!;
      mag[k] = Math.sqrt(p) * toAmp;
      total += p;
      if (k >= hf0) high += p;
      if (k >= sib0 && k <= sib1) sib += p;
      if (k <= low1) low += p;
      if (k >= fl0 && k <= fl1) { logSum += Math.log(p + 1e-24); linSum += p; }
    }
    mag[0] = Math.abs(re[0]!) * toAmp;
    const bandBins = fl1 - fl0 + 1;
    flatness[i] = linSum > 1e-20 ? Math.min(1, Math.exp(logSum / bandBins) / (linSum / bandBins)) : 1;
    hf[i] = total > 1e-20 ? high / total : 0;
    sibDb[i] = total > 1e-20 ? Math.max(-120, db(sib / total)) : -120;
    lowDb[i] = total > 1e-20 ? Math.max(-120, db(low / total)) : -120;
    fluxOut[i] = flux.next(mag);
  }

  /* Pitch per frame (the track's own grid may differ). */
  let periodic: Uint8Array | null = null;
  let pitch: Float32Array | null = null;
  if (f0 !== null && f0 !== undefined) {
    periodic = new Uint8Array(frames);
    pitch = new Float32Array(frames).fill(NaN);
    for (let i = 0; i < frames; i += 1) {
      const j = Math.round((i * hop) / f0.hop);
      const c = j >= 0 && j < f0.cents.length ? f0.cents[j]! : NaN;
      pitch[i] = c;
      periodic[i] = Number.isNaN(c) ? 0 : 1;
    }
  }

  const onset = combineOnsets(fluxOut, rmsDb, pitch, hop);
  const cls = classifyFrames({ rmsDb, flatness, zcr, hf, periodic, hop });
  return { hop, rmsDb, peakDb, flatness, zcr, hf, sibDb, lowDb, flux: fluxOut, onset, cls };
}

/** The combined onset strength 0..1: a soft OR of the normalised flux, the level rise and (with pitch) voicing starts and pitch steps. */
function combineOnsets(flux: Float32Array, rmsDb: Float32Array, pitch: Float32Array | null, hop: number): Float32Array {
  const n = flux.length;
  const positive: number[] = [];
  for (let i = 0; i < n; i += 1) if (flux[i]! > 0) positive.push(flux[i]!);
  positive.sort((a, b) => a - b);
  const scale = Math.max(5, positive.length > 0 ? positive[Math.floor(0.99 * (positive.length - 1))]! : 0);
  const quiet = (() => {
    const all = Array.from(rmsDb).filter((v) => v > -119).sort((a, b) => a - b);
    return all.length > 0 ? all[Math.floor(0.1 * (all.length - 1))]! : -120;
  })();
  const span = Math.max(1, Math.round(0.05 / hop));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const f = Math.min(1, flux[i]! / scale);
    const rise = i >= 2 && rmsDb[i]! > quiet + 6 ? Math.min(1, Math.max(0, (rmsDb[i]! - rmsDb[i - 2]!) / 12)) : 0;
    let p = 0;
    if (pitch !== null && !Number.isNaN(pitch[i]!)) {
      if (i > 0 && Number.isNaN(pitch[i - 1]!)) p = 1;
      else {
        let sa = 0, ca = 0, sb = 0, cb = 0;
        for (let k = Math.max(0, i - span); k < i; k += 1) if (!Number.isNaN(pitch[k]!)) { sb += pitch[k]!; cb += 1; }
        for (let k = i; k < Math.min(n, i + span); k += 1) if (!Number.isNaN(pitch[k]!)) { sa += pitch[k]!; ca += 1; }
        if (ca > span / 2 && cb > span / 2) p = Math.min(1, Math.max(0, (Math.abs(sa / ca - sb / cb) - 60) / 140));
      }
    }
    out[i] = 1 - (1 - 0.85 * f) * (1 - 0.5 * rise) * (1 - 0.35 * p);
  }
  return out;
}
