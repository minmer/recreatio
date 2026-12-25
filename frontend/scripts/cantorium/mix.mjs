/**
 * 2026-12-25 — CHECKS OF THE MIX CHAIN (area `mix` of `app-cantorium-check.mjs`; documentation/CANTORIUM.md §6, §10):
 *
 *   loudness   BS.1770 on EBU Tech 3341 test signals (cases 1–5, an alternating −36/−26 dBFS case), true peak of a 0 dBFS
 *              fs/4 sine at 45° (+3.0 dBTP), the K-weighting formula against the recommendation's 48 kHz table;
 *              the screened true-peak scan against the exhaustive one on a mix; ideal (brick-wall) 4× interpolation of
 *              the mix as information (what any finite 4× meter misses near Nyquist);
 *   limiter    true peak ≤ ceiling after limiting a hot mix; a signal under the ceiling comes out bit for bit;
 *   demo       a synthetic a cappella mix (lead, harmonies, bass, VP, double) through the default chains and bus → −14 LUFS,
 *              ≤ −1 dBTP, measured again on the output; the master target leaves the loudness alone;
 *   stages     null (everything off: L = R = x·cos(π/4) exactly), high-pass slope, EQ curve, compressor static curve,
 *              leveling, denoise (10–12 dB in pauses, voiced < 0.5 dB, musical noise as a kurtosis ratio), breaths (set dB
 *              ± 0.5, consonants ± 0.2 dB), de-esser (a burst 8 dB above the voice's typical sibilance down ≥ 4 dB, vowels
 *              unchanged), clicks and plosives, saturation aliasing, reverb (RT60 per octave, ear correlation, convolution
 *              against direct), delay timing, VP (kick thump below 120 Hz on kicks only, transient shaper crest), sub-octave
 *              (follows f0 within ±5 ct);
 *   speed      processTrack on 3 min mono 48 kHz with the full default lead chain ≤ 1.5 s; processBus on 8 tracks of 3 min
 *              ≤ 1.5 s (best of two runs: the machine is shared).
 *
 * Every signal is synthetic (`bench/synthVoice.ts`) and seeded; spectral measurements use `dsp/fft.ts`, not the chain's own FFT.
 */

const SR = 48000;

export async function run(kit) {
  const A = kit.APP;
  const m = await kit.bundle(`
export * from '${A}cantorium/dsp/mix/chain';
export * from '${A}cantorium/dsp/mix/filters';
export * from '${A}cantorium/dsp/mix/loudness';
export * from '${A}cantorium/dsp/mix/limiter';
export * from '${A}cantorium/dsp/mix/dynamics';
export * from '${A}cantorium/dsp/mix/denoise';
export * from '${A}cantorium/dsp/mix/declick';
export * from '${A}cantorium/dsp/mix/breath';
export * from '${A}cantorium/dsp/mix/saturation';
export * from '${A}cantorium/dsp/mix/reverb';
export * from '${A}cantorium/dsp/mix/delay';
export * from '${A}cantorium/dsp/mix/vp';
export * from '${A}cantorium/dsp/mix/sub';
export * from '${A}cantorium/dsp/mix/eq';
export { fft, nextPow2, blackmanHarris } from '${A}cantorium/dsp/fft';
export { synthVoice, synthVP, rng } from '${A}cantorium/bench/synthVoice';
export { centsToHz } from '${A}cantorium/dsp/types';
`, 'mix');
  const rows = [];
  const row = (name, value, unit, limit, ok) => rows.push(kit.row('mix', name, value, unit, limit, ok));
  const ctx = { m, row, kit };
  loudnessChecks(ctx);
  stageChecks(ctx);
  await busChecks(ctx);
  await speedChecks(ctx);
  return rows;
}

/* -- helpers ------------------------------------------------------------------------------------------------------------ */

const db = (v) => 10 * Math.log10(v);
const sine = (hz, peakDb, seconds, phase = 0) => {
  const n = Math.round(seconds * SR), a = 10 ** (peakDb / 20), x = new Float32Array(n);
  for (let i = 0; i < n; i += 1) x[i] = a * Math.sin((2 * Math.PI * hz * i) / SR + phase);
  return x;
};
const concat = (...parts) => {
  const out = new Float32Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};
/** Energy of x over [a, b) seconds. */
const energy = (x, a = 0, b = x.length / SR) => {
  let s = 0;
  for (let i = Math.max(0, Math.round(a * SR)); i < Math.min(x.length, Math.round(b * SR)); i += 1) s += x[i] * x[i];
  return s;
};
/** Energy of x over [a, b) seconds within [lo, hi] Hz (FFT of the stretch, Parseval). */
function bandEnergy(m, x, a, b, lo, hi) {
  const from = Math.max(0, Math.round(a * SR)), to = Math.min(x.length, Math.round(b * SR));
  const n = m.nextPow2(to - from);
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = from; i < to; i += 1) re[i - from] = x[i];
  m.fft(re, im);
  let s = 0;
  for (let k = 0; k <= n / 2; k += 1) {
    const hz = (k * SR) / n;
    if (hz < lo || hz > hi) continue;
    s += (k === 0 || k === n / 2 ? 1 : 2) * (re[k] * re[k] + im[k] * im[k]);
  }
  return s / n;
}
const gauss = (r) => Math.sqrt(-2 * Math.log(Math.max(1e-12, r()))) * Math.cos(2 * Math.PI * r());
const white = (m, seconds, rmsDb, seed) => {
  const r = m.rng(seed), g = 10 ** (rmsDb / 20), x = new Float32Array(Math.round(seconds * SR));
  for (let i = 0; i < x.length; i += 1) x[i] = g * gauss(r);
  return x;
};
const percentile = (arr, p) => {
  const s = [...arr].sort((u, v) => u - v);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];
};
/** A chain of `role` with every stage off (gain 0, centre): the null chain, stages switched on by the caller. */
function offChain(m, role = 'lead') {
  const d = m.defaultChain(role);
  return {
    ...d, gainDb: 0, pan: 0,
    highpass: { ...d.highpass, on: false }, denoise: { ...d.denoise, on: false }, declick: { ...d.declick, on: false },
    breath: { ...d.breath, on: false }, deess: { ...d.deess, on: false }, leveling: { ...d.leveling, on: false },
    eq: { ...d.eq, on: false }, comp: { ...d.comp, on: false }, saturation: { ...d.saturation, on: false },
    sends: { reverb: -120, delay: -120 },
    ...(d.vp ? { vp: { ...d.vp, attack: 0, sustain: 0, kick: { ...d.vp.kick, on: false } } } : {}),
    ...(d.sub ? { sub: { ...d.sub, on: false } } : {})
  };
}
/** The processed mono signal of a centre-panned track (left / cos(π/4)). */
const mono = (out) => { const y = new Float32Array(out.left.length); for (let i = 0; i < y.length; i += 1) y[i] = out.left[i] / Math.SQRT1_2; return y; };

/* -- loudness, true peak ------------------------------------------------------------------------------------------------ */

function loudnessChecks({ m, row }) {
  const lufsOfMono = (x) => m.integratedLufs([x, x], SR);
  const t1 = lufsOfMono(sine(1000, -23, 20));
  row('Tech 3341 case 1: 1 kHz −23 dBFS stereo', t1, 'LUFS', '−23.0 ± 0.1', Math.abs(t1 + 23) <= 0.1);
  const t20 = lufsOfMono(sine(1000, -20, 20));
  row('1 kHz −20 dBFS stereo', t20, 'LUFS', '−20.0 ± 0.1', Math.abs(t20 + 20) <= 0.1);
  const t2 = lufsOfMono(sine(1000, -33, 20));
  row('Tech 3341 case 2: 1 kHz −33 dBFS', t2, 'LUFS', '−33.0 ± 0.1', Math.abs(t2 + 33) <= 0.1);
  const t3 = lufsOfMono(concat(sine(1000, -36, 10), sine(1000, -23, 60), sine(1000, -36, 10)));
  row('Tech 3341 case 3: −36/−23/−36 dBFS (relative gate)', t3, 'LUFS', '−23.0 ± 0.1', Math.abs(t3 + 23) <= 0.1);
  const t4 = lufsOfMono(concat(sine(1000, -72, 10), sine(1000, -36, 10), sine(1000, -23, 60), sine(1000, -36, 10), sine(1000, -72, 10)));
  row('Tech 3341 case 4: −72/−36/−23/−36/−72 dBFS (both gates)', t4, 'LUFS', '−23.0 ± 0.1', Math.abs(t4 + 23) <= 0.1);
  const t5 = lufsOfMono(concat(sine(1000, -26, 20), sine(1000, -20, 20.1), sine(1000, -26, 20)));
  row('Tech 3341 case 5: −26/−20/−26 dBFS', t5, 'LUFS', '−23.0 ± 0.1', Math.abs(t5 + 23) <= 0.1);
  /* Alternating −36 / −26 dBFS, 5 s each, six times: the expected value by the gating rules on ideal 100 ms powers. */
  const segs = [];
  const ideal = [];
  for (let k = 0; k < 6; k += 1) {
    const lvl = k % 2 === 0 ? -36 : -26;
    segs.push(sine(1000, lvl, 5));
    for (let j = 0; j < 50; j += 1) ideal.push(10 ** (lvl / 10));
  }
  const blocks = [];
  for (let j = 0; j + 4 <= ideal.length; j += 1) blocks.push((ideal[j] + ideal[j + 1] + ideal[j + 2] + ideal[j + 3]) / 4);
  const above = blocks.filter((p) => p > 10 ** (-70 / 10));
  const rel = (above.reduce((s, p) => s + p, 0) / above.length) * 0.1;
  const kept = above.filter((p) => p > rel);
  const expected = 10 * Math.log10(kept.reduce((s, p) => s + p, 0) / kept.length);
  const t6 = lufsOfMono(concat(...segs));
  row('alternating −36 / −26 dBFS (5 s each) against the gating rules', t6 - expected, 'LU', `± 0.1 (expected ${expected.toFixed(2)})`, Math.abs(t6 - expected) <= 0.1);
  /* K-weighting: the formula at 48 kHz against the table. */
  const table = m.kWeighting(48000);
  const formula = m.kWeighting(48000.000001);
  let dev = 0;
  for (let s = 0; s < 2; s += 1) for (const k of ['b0', 'b1', 'b2', 'a1', 'a2']) dev = Math.max(dev, Math.abs(table[s][k] - formula[s][k]));
  row('K-weighting formula vs the BS.1770 48 kHz table (max coefficient error)', dev, '', '< 1e-5', dev < 1e-5);
  /* True peak. */
  const isp = new Float32Array(SR);
  for (let i = 0; i < isp.length; i += 1) isp[i] = Math.SQRT2 * Math.sin((Math.PI * i) / 2 + Math.PI / 4);
  let samplePeak = 0;
  for (const v of isp) samplePeak = Math.max(samplePeak, Math.abs(v));
  const tp = m.truePeakDb([isp, isp]);
  row('true peak: 0 dBFS samples, fs/4 sine at 45° (inter-sample peak)', tp, 'dBTP', `+3.0 ± 0.2 (sample peak ${(20 * Math.log10(samplePeak)).toFixed(2)} dBFS)`, Math.abs(tp - 3.01) <= 0.2);
  const low = m.truePeakDb([sine(997, -6.0206, 1)]);
  row('true peak: 997 Hz sine at amplitude 0.5', low, 'dBTP', '−6.02 ± 0.1', Math.abs(low + 6.0206) <= 0.1);
  /* Near Nyquist: 20 kHz at amplitude 0.5, phase so that no sample sits near a crest. */
  const hf = m.truePeakDb([sine(20000, -6.0206, 1, 0.3)]);
  row('true peak: 20 kHz sine at amplitude 0.5 (interpolator near Nyquist)', hf, 'dBTP', '−6.02 ± 0.5', Math.abs(hf + 6.0206) <= 0.5);
}

/* -- stages ------------------------------------------------------------------------------------------------------------- */

function stageChecks({ m, row }) {
  /* Null: everything off, gain 0 dB, centre → L = R = x·cos(π/4), exactly. */
  const { audio: voice } = m.synthVoice([{ midi: 57, start: 0.2, end: 1.2, vowel: 'a' }, { midi: 60, start: 1.6, end: 2.6, vowel: 'o', consonant: 's' }], { sr: SR, vibrato: { rate: 5.5, extent: 40 }, noiseDb: -60, seed: 3 });
  const nul = m.processTrack(voice, offChain(m), { sr: SR });
  let nd = 0;
  for (let i = 0; i < voice.length; i += 1) nd = Math.max(nd, Math.abs(nul.left[i] - Math.fround(voice[i] * Math.cos(Math.PI / 4))), Math.abs(nul.right[i] - nul.left[i]));
  row('null: every stage off, 0 dB, centre → L = R = x·cos(π/4)', nd, '', '= 0 (bit exact)', nd === 0);
  row('null: sends at −120 dB come back empty', nul.reverbSend.length + nul.delaySend.length, 'samples', '0', nul.reverbSend.length + nul.delaySend.length === 0);
  /* Pan law: hard left keeps the power. */
  const hard = m.processTrack(voice, { ...offChain(m), pan: -1 }, { sr: SR });
  const pw = db((energy(hard.left) + energy(hard.right)) / energy(voice));
  row('pan law: hard left keeps the power (L² + R²)', pw, 'dB', '0 ± 0.01', Math.abs(pw) <= 0.01);

  /* High-pass by role: 4th order. */
  const hp = m.highpassSections(100, SR, 4);
  const at = (hz) => hp.reduce((s, f) => s + m.responseDb(f, hz, SR), 0);
  row('high-pass 100 Hz (4th order) at 100 Hz', at(100), 'dB', '−3.0 ± 0.1', Math.abs(at(100) + 3.01) <= 0.1);
  row('high-pass 100 Hz (4th order) at 50 Hz', at(50), 'dB', '−24 ± 0.5', Math.abs(at(50) + 24.1) <= 0.5);
  /* EQ: the lead preset at its presence band. */
  const eq = m.eqSections(m.EQ_PRESETS.lead, SR);
  const eqAt = (hz) => eq.reduce((s, f) => s + m.responseDb(f, hz, SR), 0);
  row('EQ lead preset at 3.2 kHz (presence +2 dB)', eqAt(3200), 'dB', '+2 ± 0.5', Math.abs(eqAt(3200) - 2) <= 0.5);
  row('EQ lead preset at 1 kHz (untouched)', eqAt(1000), 'dB', '0 ± 0.5', Math.abs(eqAt(1000)) <= 0.5);

  /* Compressor static curve: a 1 kHz sine 12 dB over the threshold, ratio 4, absolute threshold (ref 0). */
  const cs = sine(1000, -8 + 3.0103, 3);
  m.compress([cs], { thresholdDb: -20, ratio: 4, attackMs: 5, releaseMs: 50, kneeDb: 0, makeupDb: 0 }, SR, 0);
  const csOut = db(energy(cs, 2, 3) / SR);
  row('compressor: 12 dB over the threshold at 4:1 → 9 dB less', -8 - csOut, 'dB', '9 ± 0.3', Math.abs(-8 - csOut - 9) <= 0.3);

  /* Leveling: two phrases 12 dB apart, amount 0.5 → 6 dB apart. */
  const p1 = m.synthVoice([{ midi: 57, start: 0.2, end: 3.2 }], { sr: SR, levelDb: -24, seed: 4, tail: 0.3 }).audio;
  const p2 = m.synthVoice([{ midi: 60, start: 0.2, end: 3.2 }], { sr: SR, levelDb: -12, seed: 5, tail: 0.3 }).audio;
  const lev = concat(p1, p2);
  const before = db(energy(lev, 1, 3) / energy(lev, 1 + p1.length / SR, 3 + p1.length / SR));
  const levOut = lev.slice();
  const range = m.level(levOut, SR, 6, 0.5);
  const after = db(energy(levOut, 1, 3) / energy(levOut, 1 + p1.length / SR, 3 + p1.length / SR));
  row('leveling: phrases 12 dB apart, amount 0.5 → apart', -after, 'dB', `6 ± 1 (before ${(-before).toFixed(1)} dB)`, Math.abs(-after - 6) <= 1);
  row('leveling: gains stay within ±6 dB', Math.max(Math.abs(range.minDb), Math.abs(range.maxDb)), 'dB', '≤ 6', Math.max(Math.abs(range.minDb), Math.abs(range.maxDb)) <= 6.0001);

  denoiseChecks({ m, row });
  breathChecks({ m, row });
  deessChecks({ m, row });
  declickChecks({ m, row });
  saturationChecks({ m, row });
  reverbChecks({ m, row });
  vpChecks({ m, row });
  subChecks({ m, row });
}

function denoiseChecks({ m, row }) {
  const notes = [];
  for (let k = 0; k < 6; k += 1) notes.push({ midi: 55 + 2 * k, start: 0.5 + 1.5 * k, end: 1.3 + 1.5 * k, vowel: ['a', 'o', 'e', 'i', 'u', 'a'][k] });
  const { audio: clean } = m.synthVoice(notes, { sr: SR, levelDb: -12, vibrato: { rate: 5.5, extent: 40 }, seed: 11, tail: 0.8 });
  const noise = white(m, clean.length / SR, -45, 21);
  const x = new Float32Array(clean.length);
  for (let i = 0; i < x.length; i += 1) x[i] = clean[i] + noise[i];
  const room = white(m, 3, -45, 99);
  const chain = { ...offChain(m), denoise: { on: true, maxDb: m.defaultChain('lead').denoise.maxDb, mix: 1 } };
  const out = m.processTrack(x, chain, { sr: SR, roomTone: room });
  const y = mono(out);
  const pauses = [];
  for (let k = 0; k + 1 < notes.length; k += 1) pauses.push([notes[k].end + 0.15, notes[k + 1].start - 0.1]);
  pauses.push([0.05, notes[0].start - 0.1]);
  let ein = 0, eout = 0;
  for (const [a, b] of pauses) { ein += energy(x, a, b); eout += energy(y, a, b); }
  const red = db(ein / eout);
  row('denoise: −45 dBFS white noise, 3 s room tone → noise in pauses down', red, 'dB', '10 … 12', red >= 10 && red <= 12);
  let worst = 0;
  for (const n of notes) worst = Math.max(worst, Math.abs(db(energy(y, n.start + 0.1, n.end - 0.1) / energy(x, n.start + 0.1, n.end - 0.1))));
  row('denoise: voiced level change (worst note)', worst, 'dB', '< 0.5', worst < 0.5);
  row('denoise: the profile came from the room tone', out.stats.denoise, '', 'room', out.stats.denoise === 'room');
  /* Musical noise: the kurtosis of the STFT power in the pauses, after against before (Uemura et al. 2008). */
  const kurt = (sig) => {
    const n = 1024, vals = [];
    for (const [a, b] of pauses) {
      for (let s = Math.round(a * SR); s + n <= Math.round(b * SR); s += n / 2) {
        const re = new Float64Array(n), im = new Float64Array(n);
        for (let i = 0; i < n; i += 1) re[i] = sig[s + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
        m.fft(re, im);
        for (let k = 10; k < 400; k += 1) vals.push(re[k] * re[k] + im[k] * im[k]);
      }
    }
    const m2 = vals.reduce((u, v) => u + v * v, 0) / vals.length, m4 = vals.reduce((u, v) => u + v ** 4, 0) / vals.length;
    return m4 / (m2 * m2);
  };
  const kr = kurt(y) / kurt(x);
  row('denoise: musical noise — kurtosis ratio of the residual (pauses)', kr, '', '≤ 1.35 (log ratio ≤ 0.3)', kr <= 1.35);
  /* Without a room tone: the profile from the take's own pauses. */
  const ownOut = m.processTrack(x, chain, { sr: SR });
  const own = mono(ownOut);
  let e2 = 0;
  for (const [a, b] of pauses) e2 += energy(own, a, b);
  row('denoise: profile from the take itself → noise in pauses down', db(ein / e2), 'dB', `measured (profile: ${ownOut.stats.denoise})`, null);
}

function breathChecks({ m, row }) {
  const notes = [];
  const cons = ['s', 't', 'k', 's', 'p'];
  for (let k = 0; k < 5; k += 1) notes.push({ midi: 57 + k, start: 0.5 + 1.6 * k, end: 1.3 + 1.6 * k, consonant: cons[k], consonantMs: 80 });
  const { audio: x, truth } = m.synthVoice(notes, { sr: SR, breathGap: 0.3, breathDb: -32, seed: 12 });
  const chain = { ...offChain(m), breath: { on: true, db: 8 } };
  const y = mono(m.processTrack(x, chain, { sr: SR, breaths: truth.breaths }));
  let worst = 0;
  for (const [a, b] of truth.breaths) worst = Math.max(worst, Math.abs(db(energy(x, a + 0.025, b - 0.025) / energy(y, a + 0.025, b - 0.025)) - 8));
  row(`breaths (${truth.breaths.length}) lowered by the set 8 dB (worst deviation)`, worst, 'dB', '≤ 0.5', worst <= 0.5 && truth.breaths.length >= 3);
  let cw = 0;
  for (let k = 0; k < notes.length; k += 1) cw = Math.max(cw, Math.abs(db(energy(y, truth.preOnsets[k], notes[k].start) / energy(x, truth.preOnsets[k], notes[k].start))));
  row('breaths: consonants (unvoiced) untouched (worst)', cw, 'dB', '≤ 0.2', cw <= 0.2);
  /* From frame classes: BREATH frames → the same breaths. */
  const hop = 0.005, frames = Math.ceil(x.length / SR / hop);
  const cls = new Uint8Array(frames);
  for (const [a, b] of truth.breaths) for (let f = Math.round(a / hop); f < Math.round(b / hop); f += 1) cls[f] = 3;
  const found = m.breathsOf({ hop, cls });
  const match = found.length === truth.breaths.length && found.every(([a, b], i) => Math.abs(a - truth.breaths[i][0]) < 0.01 && Math.abs(b - truth.breaths[i][1]) < 0.01);
  row('breaths from BREATH frames (features fallback)', found.length, 'breaths', `${truth.breaths.length}, within 10 ms`, match);
}

/** An "s": noise between one-pole low-passes at 9 and 4.5 kHz, a sine envelope (as synthVoice draws it). */
function sibilant(m, seconds, seed) {
  const r = m.rng(seed), n = Math.round(seconds * SR), out = new Float32Array(n);
  const a1 = Math.exp((-2 * Math.PI * 9000) / SR), a2 = Math.exp((-2 * Math.PI * 4500) / SR);
  let l1 = 0, l2 = 0;
  for (let i = 0; i < n; i += 1) {
    const g = gauss(r);
    l1 = (1 - a1) * g + a1 * l1;
    l2 = (1 - a2) * g + a2 * l2;
    out[i] = (l1 - l2) * Math.sin((Math.PI * i) / n);
  }
  return out;
}

function deessChecks({ m, row }) {
  /* Six notes with an "s" before them at the voice's own level; one more "s" (before note 4) 8 dB above their median. */
  const notes = [];
  for (let k = 0; k < 7; k += 1) notes.push({ midi: 57 + (k % 4), start: 0.5 + 1.2 * k, end: 1.3 + 1.2 * k, vowel: ['a', 'e', 'i', 'o', 'u', 'a', 'e'][k], ...(k === 4 ? {} : { consonant: 's', consonantMs: 90 }) });
  const { audio: x, truth } = m.synthVoice(notes, { sr: SR, levelDb: -14, seed: 13 });
  const sib = (sig, a, b) => bandEnergy(m, sig, a, b, 5000, 9000);
  const typical = [];
  for (let k = 0; k < notes.length; k += 1) if (k !== 4) typical.push(db(sib(x, truth.preOnsets[k], notes[k].start) / ((notes[k].start - truth.preOnsets[k]) * SR)));
  const median = percentile(typical, 0.5);
  const burst = sibilant(m, 0.09, 77);
  const bStart = notes[4].start - 0.09;
  const raw = db(sib(burst, 0, 0.09) / (0.09 * SR));
  const k = 10 ** ((median + 8 - raw) / 20);
  const from = Math.round(bStart * SR);
  for (let i = 0; i < burst.length; i += 1) x[from + i] += burst[i] * k;
  const chain = { ...offChain(m), deess: m.defaultChain('lead').deess };
  const y = mono(m.processTrack(x, chain, { sr: SR }));
  const red = db(sib(x, bStart, notes[4].start) / sib(y, bStart, notes[4].start));
  row('de-esser: a burst 8 dB above the voice\'s typical sibilance → down', red, 'dB', '≥ 4', red >= 4);
  let tw = 0;
  for (let j = 0; j < notes.length; j += 1) if (j !== 4) tw = Math.max(tw, db(sib(x, truth.preOnsets[j], notes[j].start) / sib(y, truth.preOnsets[j], notes[j].start)));
  row('de-esser: typical sibilants (largest reduction)', tw, 'dB', 'measured', null);
  let vw = 0;
  for (const n of notes) vw = Math.max(vw, Math.abs(db(energy(y, n.start + 0.1, n.end - 0.05) / energy(x, n.start + 0.1, n.end - 0.05))));
  row('de-esser: vowels unchanged (worst note)', vw, 'dB', '≤ 0.1', vw <= 0.1);
}

function declickChecks({ m, row }) {
  const notes = [];
  for (let k = 0; k < 5; k += 1) notes.push({ midi: 52 + 3 * k, start: 0.4 + 1.2 * k, end: 1.2 + 1.2 * k, vowel: ['a', 'o', 'e', 'a', 'i'][k] });
  const { audio: clean } = m.synthVoice(notes, { sr: SR, levelDb: -18, vibrato: { rate: 5.5, extent: 40 }, noiseDb: -66, seed: 14 });
  const chain = { ...offChain(m), declick: { on: true, mix: 1 } };
  const same = m.processTrack(clean, chain, { sr: SR });
  let diff = 0;
  for (let i = 0; i < clean.length; i += 1) diff = Math.max(diff, Math.abs(same.left[i] - Math.fround(clean[i] * Math.SQRT1_2)));
  row('declick: a clean voice is left alone (detections, max change)', same.stats.clicks + same.stats.plosives, 'events', `0 (max change ${diff.toExponential(1)})`, same.stats.clicks + same.stats.plosives === 0 && diff === 0);
  /* Ten mouth clicks: five in pauses, five inside vowels. */
  const x = clean.slice();
  const at = [];
  for (let k = 0; k < 5; k += 1) at.push(notes[k].end + 0.15, notes[k].start + 0.35);
  for (const t of at) {
    const i0 = Math.round(t * SR);
    for (let j = 0; j < 14; j += 1) x[i0 + j] += 0.2 * (-0.7) ** j * Math.exp(-j / 4);
  }
  const out = m.processTrack(x, chain, { sr: SR });
  const y = mono(out);
  let ein = 0, eout = 0;
  for (const t of at) {
    const a = Math.round((t - 0.002) * SR), b = Math.round((t + 0.003) * SR);
    for (let i = a; i < b; i += 1) { ein += (x[i] - clean[i]) ** 2; eout += (y[i] - clean[i]) ** 2; }
  }
  row('declick: clicks found (5 in pauses, 5 in vowels)', out.stats.clicks, 'of 10', '≥ 9', out.stats.clicks >= 9);
  row('declick: click error energy against the clean voice reduced', db(ein / eout), 'dB', '≥ 15', db(ein / eout) >= 15);
  /* A plosive: 30 ms of low thump before a vowel; and a low sung note that must not count. */
  const pn = [{ midi: 57, start: 0.6, end: 1.6, vowel: 'a' }, { midi: 45, start: 2.2, end: 3.2, vowel: 'o' }];
  const { audio: pv } = m.synthVoice(pn, { sr: SR, levelDb: -16, seed: 15, noiseDb: -66 });
  const r = m.rng(5);
  let lp = 0, lp2 = 0;
  const a = Math.exp((-2 * Math.PI * 60) / SR);
  const p0 = Math.round(0.55 * SR);
  for (let i = 0; i < Math.round(0.03 * SR); i += 1) {
    lp = (1 - a) * gauss(r) + a * lp;
    lp2 = (1 - a) * lp + a * lp2;
    pv[p0 + i] += lp2 * 60 * Math.sin((Math.PI * i) / Math.round(0.03 * SR));
  }
  const hpOnly = mono(m.processTrack(pv, { ...offChain(m), highpass: { on: true, hz: 100 } }, { sr: SR }));
  const withP = m.processTrack(pv, { ...offChain(m), highpass: { on: true, hz: 100 }, declick: { on: true, mix: 1 } }, { sr: SR });
  const yp = mono(withP);
  const pr = db(bandEnergy(m, hpOnly, 0.545, 0.59, 20, 160) / bandEnergy(m, yp, 0.545, 0.59, 20, 160));
  row('plosive: low burst (< 160 Hz) against the static high-pass alone', pr, 'dB', '≥ 6', pr >= 6);
  row('plosive: detections (one burst; the low sung onset is not one)', withP.stats.plosives, '', '1', withP.stats.plosives === 1);
  let pvw = 0;
  for (const n of pn) pvw = Math.max(pvw, Math.abs(db(energy(yp, n.start + 0.1, n.end - 0.05) / energy(hpOnly, n.start + 0.1, n.end - 0.05))));
  row('plosive: vowels unchanged (worst)', pvw, 'dB', '≤ 0.1', pvw <= 0.1);
}

function saturationChecks({ m, row }) {
  /* A 7 kHz sine near full scale, drive 1: energy off the harmonics, oversampled against the curve at the base rate. */
  const x = sine(7000, -1, 1);
  const y = x.slice();
  m.saturate(y, 1, 1);
  const g = 10 ** (18 / 20);
  const clip = (v) => (v >= 3 ? 1 : v <= -3 ? -1 : (v * (27 + v * v)) / (27 + 9 * v * v));
  const naive = x.map((v) => clip(g * v) / g);
  const alias = (sig) => {
    const n = 32768, re = new Float64Array(n), im = new Float64Array(n), w = m.blackmanHarris(n);
    for (let i = 0; i < n; i += 1) re[i] = sig[8000 + i] * w[i];
    m.fft(re, im);
    let fund = 0, off = 0;
    for (let k = 1; k < n / 2; k += 1) {
      const hz = (k * SR) / n, p = re[k] * re[k] + im[k] * im[k];
      const near = (h) => Math.abs(hz - h) < 60;
      if (near(7000)) fund += p;
      else if (!near(21000)) off += p;
    }
    return db(off / fund);
  };
  const ao = alias(y), an = alias(naive);
  row('saturation ×2: alias energy off the harmonics (7 kHz, drive 1)', ao, 'dB', `≤ base rate − 10 (base rate ${an.toFixed(1)} dB)`, ao <= an - 10);
  /* Small signals pass at unity. */
  const q = sine(1000, -40, 0.5), qy = q.slice();
  m.saturate(qy, 1, 1);
  const qd = db(energy(qy, 0.1, 0.4) / energy(q, 0.1, 0.4));
  row('saturation: a −40 dBFS signal passes at unity', qd, 'dB', '0 ± 0.05', Math.abs(qd) <= 0.05);
}

/** RT60 from the Schroeder integral of one octave band of an IR (T30: −5 … −35 dB, doubled). */
function rt60(m, ir, center) {
  /* The octave band as ISO 3382-1 measures it: a time-domain filter (here Butterworth, 4th-order high-pass at center/√2 and
     low-pass at center·√2) whose own ringing is short, then Schroeder's backward integral and T30 (−5 … −35 dB) × 2.
     A brick-wall FFT band would smear the early reflections over the whole tail (its sinc decays only as 1/t). */
  const band = Float32Array.from(ir);
  m.runSections(band, m.highpassSections(center / Math.SQRT2, SR, 4));
  m.runSections(band, m.lowpassSections(center * Math.SQRT2, SR, 4));
  const e = new Float64Array(band.length);
  let acc = 0;
  for (let i = band.length - 1; i >= 0; i -= 1) { acc += band[i] * band[i]; e[i] = acc; }
  const t = (lvl) => { for (let i = 0; i < e.length; i += 1) if (db(e[i] / e[0]) <= lvl) return i / SR; return e.length / SR; };
  return 2 * (t(-35) - t(-5));
}

function reverbChecks({ m, row }) {
  const design = { room: [0.7, 0.6], plate: [1.8, 1.9], hall: [2.3, 2.0] };
  let worst = 0;
  const measured = [];
  for (const kind of ['room', 'plate', 'hall']) {
    const ir = m.makeIr(kind, SR, kind === 'room' ? 1.2 : 3.2, 1);
    const sum = new Float32Array(ir.left.length);
    for (let i = 0; i < sum.length; i += 1) sum[i] = ir.left[i];
    for (const [j, hz] of [[0, 500], [1, 2000]]) {
      const r = rt60(m, sum, hz);
      measured.push(`${kind} ${hz} Hz ${r.toFixed(2)} s`);
      worst = Math.max(worst, Math.abs(r / design[kind][j] - 1));
    }
  }
  row('reverb IRs: RT60 at 500 Hz and 2 kHz against the design (worst)', 100 * worst, '%', `≤ 10 (${measured.join(', ')})`, worst <= 0.1);
  const ir = m.irOf('plate', SR);
  let lr = 0, ll = 0, rr = 0;
  for (let i = Math.round(0.05 * SR); i < ir.left.length; i += 1) { lr += ir.left[i] * ir.right[i]; ll += ir.left[i] ** 2; rr += ir.right[i] ** 2; }
  const rho = lr / Math.sqrt(ll * rr);
  row('reverb: correlation of the ears in the tail (plate)', rho, '', '|ρ| < 0.3', Math.abs(rho) < 0.3);
  /* The convolution against a direct sum, on several blocks (a short room IR, 6.25 s of noise). */
  const short = m.makeIr('room', SR, 0.05, 2);
  const x = white(m, 6.25, -20, 31);
  const outL = new Float32Array(x.length + short.left.length), outR = new Float32Array(outL.length);
  m.convolveInto(x, short, outL, outR, 1, 0);
  let err = 0, peak = 0;
  for (let i = 0; i < outL.length; i += 37) {
    let sl = 0, sr = 0;
    for (let j = 0; j < short.left.length; j += 1) {
      const k = i - j;
      if (k < 0) break;
      if (k >= x.length) continue;
      sl += x[k] * short.left[j]; sr += x[k] * short.right[j];
    }
    err = Math.max(err, Math.abs(sl - outL[i]), Math.abs(sr - outR[i]));
    peak = Math.max(peak, Math.abs(sl), Math.abs(sr));
  }
  row('reverb: FFT convolution against the direct sum (max error)', 20 * Math.log10(err / peak), 'dB', '< −100', 20 * Math.log10(err / peak) < -100);
  /* Delay: an impulse gives echoes at ms, 2·ms. */
  const imp = new Float32Array(SR);
  imp[1000] = 1;
  const d = m.delayLine(imp, SR, { ms: 100, feedback: 0.5, highpassHz: 20, lowpassHz: 20000 });
  const peakIn = (a, b) => { let best = a; for (let i = a; i < b; i += 1) if (Math.abs(d[i]) > Math.abs(d[best])) best = i; return best; };
  const e1 = peakIn(5000, 7000) - 1000, e2 = peakIn(10000, 12000) - 1000;
  row('delay: echoes of an impulse at 100 ms and 200 ms', Math.max(Math.abs(e1 - 4800), Math.abs(e2 - 9600)), 'samples', '≤ 2', Math.abs(e1 - 4800) <= 2 && Math.abs(e2 - 9600) <= 2);
}

function vpChecks({ m, row }) {
  const hits = [];
  for (let b = 0; b < 12; b += 1) {
    const t = 0.3 + b * 0.6;
    hits.push({ at: t, kind: b % 2 === 0 ? 'kick' : 'snare' });
    hits.push({ at: t + 0.3, kind: 'hat' });
  }
  const x = m.synthVP(hits, SR, 8);
  const peakDb = (h) => { let p = 0; for (let i = Math.round(h.at * SR); i < Math.round((h.at + 0.03) * SR); i += 1) p = Math.max(p, Math.abs(x[i])); return 20 * Math.log10(p); };
  const vpHits = hits.map((h) => ({ at: h.at, end: h.at + 0.15, kind: h.kind, strength: peakDb(h) }));
  const y = x.slice();
  const count = m.enhanceKicks(y, SR, vpHits, -6, 55);
  const low = (sig, h) => bandEnergy(m, sig, h.at, h.at + 0.25, 20, 120);
  let kickGain = Infinity, other = 0;
  for (const h of vpHits) {
    if (h.kind === 'kick') kickGain = Math.min(kickGain, db(low(y, h) / low(x, h)));
    else if (h.kind === 'snare') other = Math.max(other, Math.abs(db(bandEnergy(m, y, h.at, h.at + 0.1, 20, 120) / bandEnergy(m, x, h.at, h.at + 0.1, 20, 120))));
  }
  row(`VP kick thump: energy < 120 Hz on kicks (least, ${count} thumps)`, kickGain, 'dB', '≥ +1', kickGain >= 1 && count === 6);
  row('VP kick thump: snares unchanged below 120 Hz (worst)', other, 'dB', '≤ 0.1', other <= 0.1);
  /* Without hits: the small kick finder. */
  const z = x.slice();
  const found = m.enhanceKicks(z, SR, undefined, -6, 55);
  let near = 0;
  for (const h of vpHits) if (h.kind === 'kick') { const d = bandEnergy(m, z, h.at, h.at + 0.25, 20, 120) / low(x, h); if (db(d) > 1) near += 1; }
  row('VP kick finder (no hits given): thumps on the 6 kicks, none elsewhere', found, 'thumps', `6 (${near} on kicks)`, found === 6 && near === 6);
  /* Transient shaper: attack 0.5 raises the crest of every hit. */
  const s = x.slice();
  m.shapeTransients(s, SR, 0.5, 0);
  const crest = (sig, h) => {
    let p = 0, e = 0;
    const a = Math.round(h.at * SR), b = Math.round((h.at + 0.1) * SR);
    for (let i = a; i < b; i += 1) { p = Math.max(p, Math.abs(sig[i])); e += sig[i] * sig[i]; }
    return 20 * Math.log10(p / Math.sqrt(e / (b - a)));
  };
  let rise = Infinity;
  for (const h of vpHits) if (h.kind !== 'hat') rise = Math.min(rise, crest(s, h) - crest(x, h));
  row('VP transient shaper (attack 0.5): crest factor of kicks and snares rises (least)', rise, 'dB', '> 0.5', rise > 0.5);
}

function subChecks({ m, row }) {
  const notes = [{ midi: 40, start: 0.3, end: 1.5 }, { midi: 43, start: 1.5, end: 2.6 }, { midi: 38, start: 3.0, end: 4.4 }];
  const { audio: x, truth } = m.synthVoice(notes, { sr: SR, levelDb: -14, vibrato: { rate: 5.5, extent: 30 }, seed: 16 });
  const voiced = new Float32Array(truth.cents.length).map((_, i) => (Number.isNaN(truth.cents[i]) ? 0 : 1));
  const f0 = { hop: truth.hop, a4: 440, cents: truth.cents, voiced, conf: voiced, source: 'truth' };
  const layer = m.subOctave(x, SR, f0, -8);
  /* Per cycle: upward zero crossings, interpolated. */
  const crossings = [];
  for (let i = 1; i < layer.length; i += 1) if (layer[i - 1] < 0 && layer[i] >= 0) crossings.push(i - 1 + layer[i - 1] / (layer[i - 1] - layer[i]));
  const truthAt = (t) => {
    const p = t / truth.hop, f = Math.floor(p), c0 = truth.cents[f], c1 = truth.cents[f + 1];
    if (Number.isNaN(c0) || Number.isNaN(c1)) return NaN;
    return c0 + (c1 - c0) * (p - f);
  };
  const errs = [];
  for (let k = 1; k < crossings.length; k += 1) {
    const t0 = crossings[k - 1] / SR, t1 = crossings[k] / SR, mid = (t0 + t1) / 2;
    const inside = notes.some((n, j) => mid > n.start + 0.06 && mid < n.end - 0.06 && !(j > 0 && Math.abs(mid - n.start) < 0.1));
    const c = truthAt(mid);
    if (!inside || Number.isNaN(c)) continue;
    errs.push(Math.abs(1200 * Math.log2(1 / (t1 - t0) / m.centsToHz(c - 1200))));
  }
  const p95 = percentile(errs, 0.95);
  row('sub-octave: follows f0/2 per cycle (95th percentile, vibrato ±30 ct)', p95, 'ct', `≤ 5 (max ${Math.max(...errs).toFixed(2)}, ${errs.length} cycles)`, p95 <= 5);
  let lw = 0;
  for (const n of notes) lw = Math.max(lw, Math.abs(db(energy(layer, n.start + 0.15, n.end - 0.1) / energy(x, n.start + 0.15, n.end - 0.1)) + 8));
  row('sub-octave: level against the voice at −8 dB (worst note)', lw, 'dB', '≤ 1', lw <= 1);
}

/* -- the bus: limiter, demo, master ------------------------------------------------------------------------------------- */

/** A small a cappella arrangement: lead, two harmonies, bass, VP, a double of the lead. */
function arrangement(m, seconds, seed = 1) {
  const beat = 0.5;
  const chords = [[57, 60, 64, 45], [55, 59, 62, 43], [53, 57, 60, 41], [55, 59, 62, 43]];
  const parts = { lead: [], h1: [], h2: [], bass: [] };
  for (let t = 0, c = 0; t + 2 * beat <= seconds - 0.5; t += 2 * beat, c += 1) {
    const ch = chords[c % chords.length];
    parts.lead.push({ midi: ch[2] + 7, start: t + 0.05, end: t + 2 * beat - 0.12, vowel: ['a', 'o', 'e', 'i'][c % 4], ...(c % 3 === 0 ? { consonant: 's', consonantMs: 70 } : {}) });
    parts.h1.push({ midi: ch[1], start: t + 0.05, end: t + 2 * beat - 0.1, vowel: 'o' });
    parts.h2.push({ midi: ch[0], start: t + 0.05, end: t + 2 * beat - 0.1, vowel: 'u' });
    parts.bass.push({ midi: ch[3], start: t + 0.05, end: t + beat - 0.05, vowel: 'u', consonant: 'm', consonantMs: 40 });
  }
  const opt = (s, lvl) => ({ sr: SR, levelDb: lvl, vibrato: { rate: 5.4, extent: 35 }, noiseDb: -62, breathGap: 0.1, seed: seed * 10 + s, tail: 0.5 });
  const lead = m.synthVoice(parts.lead, opt(1, -14));
  const double = m.synthVoice(parts.lead.map((n) => ({ ...n, detune: 6, start: n.start + 0.012 })), { ...opt(2, -16), formantScale: 1.04 });
  const h1 = m.synthVoice(parts.h1, opt(3, -17)), h2 = m.synthVoice(parts.h2, opt(4, -18));
  const bass = m.synthVoice(parts.bass, opt(5, -15));
  const hits = [];
  for (let t = 0.05, b = 0; t < seconds - 0.4; t += beat / 2, b += 1) hits.push({ at: t, kind: b % 4 === 0 ? 'kick' : b % 4 === 2 ? 'snare' : 'hat' });
  const vp = m.synthVP(hits, SR, seconds);
  const len = Math.round(seconds * SR);
  const fit = (x) => { const y = new Float32Array(len); y.set(x.subarray(0, Math.min(len, x.length))); return y; };
  return [
    { role: 'lead', x: fit(lead.audio), breaths: lead.truth.breaths },
    { role: 'double', x: fit(double.audio), breaths: double.truth.breaths, pan: -0.5 },
    { role: 'harmony', x: fit(h1.audio), breaths: h1.truth.breaths, pan: 0.35 },
    { role: 'harmony', x: fit(h2.audio), breaths: h2.truth.breaths, pan: -0.35 },
    { role: 'bass', x: fit(bass.audio), breaths: bass.truth.breaths },
    { role: 'vp', x: fit(vp) }
  ];
}

/**
 * The ideal true peak (dB) of a stereo signal: band-limited 4× interpolation by zero-padding the spectrum (dsp/fft.ts), the
 * two channels packed as one complex signal, in blocks of 2^16 whose outer 2048 samples are discarded (circular edges).
 */
function idealPeakDb(m, left, right) {
  const n = 1 << 16, M = 2048, core = n - 2 * M, up = 4 * n;
  const re = new Float64Array(n), im = new Float64Array(n), ur = new Float64Array(up), ui = new Float64Array(up);
  let best = 0;
  for (let s = 0; s < left.length; s += core) {
    re.fill(0); im.fill(0);
    for (let i = 0; i < n; i += 1) { const at = s - M + i; if (at >= 0 && at < left.length) { re[i] = left[at]; im[i] = right[at]; } }
    m.fft(re, im);
    ur.fill(0); ui.fill(0);
    for (let k = 0; k < n / 2; k += 1) { ur[k] = re[k]; ui[k] = im[k]; }
    for (let k = n / 2 + 1; k < n; k += 1) { ur[up - n + k] = re[k]; ui[up - n + k] = im[k]; }
    ur[n / 2] = 0.5 * re[n / 2]; ui[n / 2] = 0.5 * im[n / 2];
    ur[up - n / 2] = 0.5 * re[n / 2]; ui[up - n / 2] = 0.5 * im[n / 2];
    m.fft(ur, ui, true);
    const end = Math.min(4 * (M + core), 4 * (M + left.length - s));
    for (let j = 4 * M; j < end; j += 1) { const a = Math.max(Math.abs(ur[j]), Math.abs(ui[j])) * 4; if (a > best) best = a; }
  }
  return 20 * Math.log10(best);
}

async function busChecks({ m, row }) {
  const tracks = arrangement(m, 20);
  const outs = tracks.map((t) => m.processTrack(t.x, { ...m.defaultChain(t.role), pan: t.pan ?? 0 }, { sr: SR, breaths: t.breaths }));
  const demo = m.processBus(outs, m.defaultBus(), SR);
  /* Measured again on the output itself (the bus reports what its last stages saw). */
  const demoLufs = m.integratedLufs([demo.left, demo.right], SR), demoTp = m.truePeakDb([demo.left, demo.right]);
  row('demo export: integrated loudness of the mix', demoLufs, 'LUFS', `−14.0 ± 0.3 (reported ${demo.lufs.toFixed(3)})`, Math.abs(demoLufs + 14) <= 0.3 && Math.abs(demo.lufs - demoLufs) < 0.01);
  row('demo export: true peak of the mix', demoTp, 'dBTP', `≤ −1.0 (reported ${demo.truePeakDb.toFixed(3)})`, demoTp <= -1.0 && Math.abs(demo.truePeakDb - demoTp) < 0.01);
  /* The screened scan (only near local maxima that can matter) against the same 4× interpolator between every two samples. */
  const fullTp = 20 * Math.log10(m.truePeak([demo.left, demo.right], true));
  row('true peak: screened scan against the exhaustive one (demo mix)', demoTp - fullTp, 'dB', `0 (exhaustive ${fullTp.toFixed(3)} dBTP)`, Math.abs(demoTp - fullTp) < 1e-9);
  /* Any finite 4× meter (BS.1770's own: 12 taps per phase; here 16) under-reads content close to Nyquist; the synthetic VP's
     noise bursts reach it. How far, against ideal band-limited (brick-wall) interpolation: */
  const ideal = idealPeakDb(m, demo.left, demo.right);
  row('true peak: ideal band-limited 4× interpolation of the demo mix (near-Nyquist under-read of a 4× meter)', ideal, 'dBTP', `measured (meter ${demoTp.toFixed(2)} dBTP)`, null);
  row('demo export: limiter gain reduction / normalisation', demo.limitedDb, 'dB', `measured (gain ${demo.normalisedDb.toFixed(1)} dB, LRA ${demo.rangeLu.toFixed(1)} LU)`, null);
  /* Master: no normalisation; the limiter only holds the ceiling. */
  const master = m.processBus(outs, { ...m.defaultBus(), target: 'master' }, SR);
  row('master target: not normalised', master.normalisedDb, 'dB', '0', master.normalisedDb === 0);
  const masterTp = m.truePeakDb([master.left, master.right]);
  row('master target: true peak', masterTp, 'dBTP', `≤ −1.0 (reported ${master.truePeakDb.toFixed(3)})`, masterTp <= -1.0 && Math.abs(master.truePeakDb - masterTp) < 0.01);
  /* Mute and solo: a soloed track wins over everything, also over its own mute. */
  const solo = m.processBus(outs.map((o, i) => ({ ...o, solo: i === 4, mute: i === 4 })), { ...m.defaultBus(), target: 'master', limiter: { on: false, ceilingDb: -1 }, glue: { ...m.defaultBus().glue, on: false }, reverb: { ...m.defaultBus().reverb, returnDb: -120 }, delay: { ...m.defaultBus().delay, returnDb: -120 } }, SR);
  let sd = 0;
  for (let i = 0; i < outs[4].left.length; i += 1) sd = Math.max(sd, Math.abs(solo.left[i] - outs[4].left[i]));
  row('solo wins: the bus plays only the soloed track', sd, '', '0', sd === 0);
  /* Limiter: a hot signal held at the ceiling; a quiet one passes bit for bit. */
  const hot = [outs[0].left.map((v) => v * 6), outs[0].right.map((v) => v * 6)];
  const before = m.truePeakDb(hot);
  m.limit(hot, SR, -1);
  const tp = m.truePeakDb(hot);
  row('limiter: true peak after limiting a signal at ' + before.toFixed(1) + ' dBTP', tp, 'dBTP', '≤ −1.0', tp <= -1.0);
  const quiet = [outs[2].left.map((v) => v * 0.5), outs[2].right.map((v) => v * 0.5)];
  const qtp = m.truePeakDb(quiet);
  const copy = quiet.map((c) => c.slice());
  m.limit(quiet, SR, Math.max(-1, qtp + 0.5));
  let qd = 0;
  for (let c = 0; c < 2; c += 1) for (let i = 0; i < copy[c].length; i += 1) qd = Math.max(qd, Math.abs(copy[c][i] - quiet[c][i]));
  row('limiter: a signal under the ceiling passes unchanged', qd, '', '0 (bit exact)', qd === 0);
}

/* -- speed -------------------------------------------------------------------------------------------------------------- */

/** Repeat x until `seconds`. */
function tile(x, seconds) {
  const n = Math.round(seconds * SR), out = new Float32Array(n);
  for (let at = 0; at < n; at += x.length) out.set(x.subarray(0, Math.min(x.length, n - at)), at);
  return out;
}

async function speedChecks({ m, row, kit }) {
  const tracks = arrangement(m, 30, 2);
  const lead = tracks[0];
  const x = tile(lead.x, 180);
  const breaths = [];
  for (let k = 0; k < 6; k += 1) for (const [a, b] of lead.breaths) breaths.push([a + 30 * k, b + 30 * k]);
  const room = white(m, 3, -62, 5);
  let best = Infinity, last = null;
  for (let r = 0; r < 2; r += 1) {
    const t = await kit.timed(() => m.processTrack(x, m.defaultChain('lead'), { sr: SR, roomTone: room, breaths }));
    best = Math.min(best, t.ms);
    last = t.value;
  }
  row('speed: processTrack, 3 min mono 48 kHz, default lead chain (with sends)', best, 'ms', '≤ 1500 (best of 2)', best <= 1500);
  const all = { ...m.defaultChain('lead'), saturation: { on: true, drive: 0.3, mix: 0.5 } };
  const tAll = await kit.timed(() => m.processTrack(x, all, { sr: SR, roomTone: room, breaths }));
  row('speed: processTrack, 3 min, every stage on (saturation too)', tAll.ms, 'ms', 'measured', null);
  void last;
  /* Eight tracks of 3 min: the six parts (tiled) and two more voices panned out, through light chains (the bus is timed). */
  const outs = [];
  const sources = [...tracks, tracks[2], tracks[3]];
  for (let i = 0; i < 8; i += 1) {
    const s = sources[i];
    const ch = { ...offChain(m, s.role), pan: [0, -0.5, 0.35, -0.35, 0, 0, 0.7, -0.7][i], sends: m.defaultChain(s.role).sends };
    outs.push(m.processTrack(tile(s.x, 180), ch, { sr: SR }));
  }
  let bestBus = Infinity, res = null;
  for (let r = 0; r < 2; r += 1) {
    const t = await kit.timed(() => m.processBus(outs, m.defaultBus(), SR));
    if (t.ms < bestBus) { bestBus = t.ms; res = t.value; }
  }
  row('speed: processBus, 8 tracks × 3 min (plate, delay, glue, demo)', bestBus, 'ms', '≤ 1500 (best of 2)', bestBus <= 1500);
  row('speed: that bus — loudness and true peak', res.lufs, 'LUFS', `measured (${res.truePeakDb.toFixed(2)} dBTP)`, null);
}
