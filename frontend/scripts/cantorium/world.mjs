/**
 * 2026-12-25 — CANTORIUM CHECKS, area "world": tier B, the WORLD vocoder (`src/app/cantorium/dsp/render/world/`), against the
 * order's §11.2 on synthetic sung vowels (`bench/synthVoice.ts`):
 *
 *   formants   after ±200 ct (vowels a e i o u, 110/220/330 Hz, vibrato off and on) F1–F3 within ±5 % of a fresh synthVoice at the
 *              target pitch, both measured with `lpcFormants` (its harmonic bias then cancels);
 *   identity   analysis/synthesis with target = cents: log-spectral distance and SNR (measured), pitch within ±1 ct;
 *   round trip +50 then −50 ct (two passes): distance (measured), pitch back within ±1 ct;
 *   unvoiced   frames without a pitch are the input bit for bit;
 *   formant +2 st: F1, F2 rise by 12 % ± 3 %;
 *   speed      a 1 s note at 48 kHz analysed and resynthesised ≤ 250 ms.
 *
 * The pitch of input and output is measured here by a local stand-in (a YIN difference minimum near the known period, refined by
 * a parabola), the same way for both, so the comparison does not wait for the pitch agent's trackers.
 */

const SR = 48000;
const HOP = 0.005;

/** Pitch (cents, MIDI scale at 440 Hz) at frame centres, searched within ±15 % of the expected cents `near`. NaN where `near` is. */
function pitchTrack(x, near, sr = SR, hop = HOP) {
  const out = new Float64Array(near.length).fill(NaN);
  for (let f = 0; f < near.length; f += 1) {
    const c = near[f];
    if (!Number.isFinite(c)) continue;
    const period = sr / (440 * 2 ** ((c - 6900) / 1200));
    const lo = Math.max(2, Math.floor(period * 0.85)), hi = Math.ceil(period * 1.15);
    const w = Math.max(Math.round(0.02 * sr), Math.round(2.2 * period));
    const start = Math.round(f * hop * sr) - (w >> 1);
    if (start < 0 || start + w + hi + 1 >= x.length) continue;
    let best = -1, bestD = Infinity;
    const d = new Float64Array(hi + 2);
    for (let tau = lo - 1; tau <= hi + 1; tau += 1) {
      let acc = 0;
      for (let i = 0; i < w; i += 1) { const e = x[start + i] - x[start + i + tau]; acc += e * e; }
      d[tau] = acc;
    }
    for (let tau = lo; tau <= hi; tau += 1) if (d[tau] < bestD) { bestD = d[tau]; best = tau; }
    const y0 = d[best - 1], y1 = d[best], y2 = d[best + 1];
    const den = y0 - 2 * y1 + y2;
    const shift = den > 0 ? (0.5 * (y0 - y2)) / den : 0;
    out[f] = 6900 + 1200 * Math.log2(sr / (best + shift) / 440);
  }
  return out;
}

/** Mean and RMS of (a − b − offset) over frames whose time is in [from, to) s and both are finite. */
function pitchDiff(a, b, offset, from, to, hop = HOP) {
  let sum = 0, sq = 0, count = 0;
  for (let f = Math.ceil(from / hop); f < Math.min(a.length, b.length, Math.floor(to / hop)); f += 1) {
    if (!Number.isFinite(a[f]) || !Number.isFinite(b[f])) continue;
    const d = a[f] - b[f] - offset;
    sum += d; sq += d * d; count += 1;
  }
  return { mean: count === 0 ? NaN : sum / count, rms: count === 0 ? NaN : Math.sqrt(sq / count), count };
}

/** Log-spectral distance (dB) between x and y over [from, to) s: 2048-point Hann frames every 10 ms, 60 Hz–8 kHz, floor −80 dB. */
function lsd(m, x, y, from, to, sr = SR) {
  const n = 2048;
  const lo = Math.ceil((60 * n) / sr), hi = Math.floor((8000 * n) / sr);
  let total = 0, frames = 0;
  for (let at = Math.round(from * sr); at + n <= Math.round(to * sr); at += Math.round(0.01 * sr)) {
    const a = m.magnitudeSpectrum(x, at, n), b = m.magnitudeSpectrum(y, at, n);
    let peak = 0;
    for (let k = lo; k <= hi; k += 1) peak = Math.max(peak, a[k] * a[k]);
    const floor = peak * 1e-8;
    let acc = 0;
    for (let k = lo; k <= hi; k += 1) {
      const d = 10 * Math.log10((a[k] * a[k] + floor) / (b[k] * b[k] + floor));
      acc += d * d;
    }
    total += Math.sqrt(acc / (hi - lo + 1));
    frames += 1;
  }
  return total / frames;
}

/** SNR (dB) of y against x over [from, to) s. */
function snr(x, y, from, to, sr = SR) {
  let s = 0, e = 0;
  for (let i = Math.round(from * sr); i < Math.round(to * sr); i += 1) { s += x[i] * x[i]; const d = x[i] - y[i]; e += d * d; }
  return 10 * Math.log10(s / e);
}

/** RMS level of y against x (dB) over [from, to) s. */
function levelDb(x, y, from, to, sr = SR) {
  let a = 0, b = 0;
  for (let i = Math.round(from * sr); i < Math.round(to * sr); i += 1) { a += x[i] * x[i]; b += y[i] * y[i]; }
  return 10 * Math.log10(b / a);
}

const shifted = (cents, by) => cents.map((c) => (Number.isFinite(c) ? c + by : NaN));
const midiOf = (hz) => 69 + 12 * Math.log2(hz / 440);

export async function run(kit) {
  const m = await kit.bundle(
    `export { tierB } from '${kit.APP}cantorium/dsp/render/world/tierB';
     export { synthVoice } from '${kit.APP}cantorium/bench/synthVoice';
     export { lpcFormants } from '${kit.APP}cantorium/dsp/lpc';
     export { magnitudeSpectrum } from '${kit.APP}cantorium/dsp/fft';`, 'world');
  const rows = [];
  const R = (name, value, unit, limit, ok) => rows.push(kit.row('world', name, value, unit, limit, ok));
  const note = (midi, vowel, extra = {}) => [{ midi, start: 0.1, end: 1.1, vowel, ...extra }];
  const VIB = { rate: 5.5, extent: 50 };

  /* ---- Formants after ±200 ct against a fresh voice at the target pitch. ---- */
  const vowels = ['a', 'e', 'i', 'o', 'u'];
  const pitches = [110, 220, 330];
  let worst = 0, worstAt = '';
  const perPitch = new Map(pitches.map((p) => [p, 0]));
  let worstIdentity = 0;
  let worstShiftPitch = 0;
  for (const hz of pitches) {
    for (const vowel of vowels) {
      for (const vib of [null, VIB]) {
        const options = { sr: SR, vibrato: vib, seed: 5 };
        const { audio, truth } = m.synthVoice(note(midiOf(hz), vowel), options);
        if (vib === null) {
          const same = m.tierB(audio, SR, HOP, truth.cents, truth.cents, 0);
          const fa = m.lpcFormants(audio, SR, 0.3, 1.0), fb = m.lpcFormants(same, SR, 0.3, 1.0);
          for (let k = 0; k < 3; k += 1) worstIdentity = Math.max(worstIdentity, Math.abs(fb[k] / fa[k] - 1));
        }
        for (const by of [200, -200]) {
          const out = m.tierB(audio, SR, HOP, truth.cents, shifted(truth.cents, by), 0);
          const ref = m.synthVoice(note(midiOf(hz) + by / 100, vowel), options).audio;
          const fo = m.lpcFormants(out, SR, 0.3, 1.0), fr = m.lpcFormants(ref, SR, 0.3, 1.0);
          for (let k = 0; k < 3; k += 1) {
            const err = Math.abs(fo[k] / fr[k] - 1);
            const e = Number.isFinite(err) ? err : 1;
            perPitch.set(hz, Math.max(perPitch.get(hz), e));
            if (e > worst) { worst = e; worstAt = `${vowel} ${hz} Hz ${by > 0 ? '+' : ''}${by} ct ${vib === null ? 'plain' : 'vibrato'} F${k + 1}`; }
          }
          if (vowel === 'a') {
            const pin = pitchTrack(audio, truth.cents), pout = pitchTrack(out, shifted(truth.cents, by));
            const d = pitchDiff(pout, pin, by, 0.3, 1.0);
            worstShiftPitch = Math.max(worstShiftPitch, Math.abs(d.mean));
          }
        }
      }
    }
  }
  R('formants F1–F3 after ±200 ct, worst error', worst * 100, '%', '≤ 5', worst <= 0.05);
  R('formants: worst case', worstAt, '', '', null);
  for (const hz of pitches) R(`formants after ±200 ct at ${hz} Hz, worst`, perPitch.get(hz) * 100, '%', 'measured', null);
  R('formants after analysis/synthesis alone, worst', worstIdentity * 100, '%', 'measured', null);
  R('pitch after ±200 ct, mean error (a, all f0)', worstShiftPitch, 'ct', '≤ 1', worstShiftPitch <= 1);

  /* ---- Identity and round trip on a 220 Hz vowel with vibrato. ---- */
  {
    const { audio, truth } = m.synthVoice(note(57, 'a'), { sr: SR, vibrato: VIB, seed: 9, fine: 3 });
    const same = m.tierB(audio, SR, HOP, truth.cents, truth.cents, 0);
    const pin = pitchTrack(audio, truth.cents);
    const pSame = pitchTrack(same, truth.cents);
    const dSame = pitchDiff(pSame, pin, 0, 0.3, 1.0);
    R('identity (target = cents): log-spectral distance', lsd(m, audio, same, 0.3, 1.0), 'dB', 'measured', null);
    R('identity: SNR', snr(audio, same, 0.3, 1.0), 'dB', 'measured', null);
    R('identity: level', levelDb(audio, same, 0.3, 1.0), 'dB', 'measured', null);
    R('identity: pitch, mean offset', Math.abs(dSame.mean), 'ct', '≤ 1', Math.abs(dSame.mean) <= 1);
    R('identity: pitch, RMS per frame', dSame.rms, 'ct', 'measured', null);
    const up = m.tierB(audio, SR, HOP, truth.cents, shifted(truth.cents, 50), 0);
    const back = m.tierB(up, SR, HOP, shifted(truth.cents, 50), truth.cents, 0);
    const pBack = pitchTrack(back, truth.cents);
    const dBack = pitchDiff(pBack, pin, 0, 0.3, 1.0);
    R('round trip +50/−50 ct: log-spectral distance', lsd(m, audio, back, 0.3, 1.0), 'dB', 'measured', null);
    R('round trip: SNR', snr(audio, back, 0.3, 1.0), 'dB', 'measured', null);
    R('round trip: level', levelDb(audio, back, 0.3, 1.0), 'dB', 'measured', null);
    R('round trip: pitch back, mean offset', Math.abs(dBack.mean), 'ct', '≤ 1', Math.abs(dBack.mean) <= 1);
    R('round trip: pitch, RMS per frame', dBack.rms, 'ct', 'measured', null);
  }

  /* ---- Unvoiced frames are the input, bit for bit. ---- */
  {
    const notes = [
      { midi: 57, start: 0.25, end: 0.75, vowel: 'a', consonant: 's', consonantMs: 120 },
      { midi: 60, start: 0.95, end: 1.45, vowel: 'o', consonant: 't', final: 's' },
      { midi: 62, start: 1.9, end: 2.4, vowel: 'e', consonant: 'k', final: 't' }
    ];
    const { audio, truth } = m.synthVoice(notes, { sr: SR, vibrato: { rate: 5.5, extent: 40 }, breathGap: 0.25, noiseDb: -70, seed: 3 });
    const out = m.tierB(audio, SR, HOP, truth.cents, shifted(truth.cents, 120), 0);
    const H = HOP * SR;
    let differ = 0, checked = 0;
    for (let f = 0; f < truth.cents.length; f += 1) {
      if (Number.isFinite(truth.cents[f])) continue;
      const lo = Math.max(0, Math.round((f - 0.5) * H)), hi = Math.min(audio.length, Math.round((f + 0.5) * H));
      for (let i = lo; i < hi; i += 1) { checked += 1; if (out[i] !== audio[i]) differ += 1; }
    }
    R('unvoiced frames: samples not bit-exact', differ, '', `0 of ${checked}`, differ === 0);
  }

  /* ---- Formant shift +2 semitones: F1 and F2 rise by 12 % ± 3 %. ---- */
  {
    let lo = Infinity, hi = -Infinity, at = '';
    for (const hz of [110, 220]) {
      for (const vowel of vowels) {
        const { audio, truth } = m.synthVoice(note(midiOf(hz), vowel), { sr: SR, vibrato: null, seed: 4 });
        const out = m.tierB(audio, SR, HOP, truth.cents, truth.cents, 2);
        const fa = m.lpcFormants(audio, SR, 0.3, 1.0), fb = m.lpcFormants(out, SR, 0.3, 1.0);
        for (let k = 0; k < 2; k += 1) {
          const rise = fb[k] / fa[k] - 1;
          if (rise < lo) { lo = rise; if (Math.abs(rise - 0.12) > Math.abs(hi - 0.12)) at = `${vowel} ${hz} Hz F${k + 1}`; }
          if (rise > hi) { hi = rise; if (Math.abs(rise - 0.12) >= Math.abs(lo - 0.12)) at = `${vowel} ${hz} Hz F${k + 1}`; }
        }
      }
    }
    R('formant shift +2 st: F1, F2 rise, lowest', lo * 100, '%', '12 ± 3', lo >= 0.09 && lo <= 0.15);
    R('formant shift +2 st: F1, F2 rise, highest', hi * 100, '%', '12 ± 3', hi >= 0.09 && hi <= 0.15);
    R('formant shift: farthest case', at, '', '', null);
  }

  /* ---- a4 other than 440: the cents are read at the session's A4. ---- */
  {
    const { audio, truth } = m.synthVoice(note(57, 'o'), { sr: SR, a4: 442, vibrato: null, seed: 2 });
    const out = m.tierB(audio, SR, HOP, truth.cents, shifted(truth.cents, 100), 0, { a4: 442 });
    const pin = pitchTrack(audio, truth.cents.map((c) => c + 1200 * Math.log2(442 / 440)));
    const pout = pitchTrack(out, truth.cents.map((c) => c + 100 + 1200 * Math.log2(442 / 440)));
    const d = pitchDiff(pout, pin, 100, 0.3, 1.0);
    R('a4 = 442 Hz, +100 ct: pitch error', Math.abs(d.mean), 'ct', '≤ 1', Math.abs(d.mean) <= 1);
  }

  /* ---- Speed: a 1 s note at 48 kHz, +100 ct. ---- */
  for (const hz of [110, 220, 330]) {
    const { audio, truth } = m.synthVoice([{ midi: midiOf(hz), start: 0, end: 1, vowel: 'a' }], { sr: SR, vibrato: VIB, tail: 0, seed: 6 });
    const target = shifted(truth.cents, 100);
    m.tierB(audio, SR, HOP, truth.cents, target, 0);
    const times = [];
    const stats = {};
    for (let i = 0; i < 3; i += 1) {
      const t0 = performance.now();
      m.tierB(audio, SR, HOP, truth.cents, target, 0, { stats });
      times.push(performance.now() - t0);
    }
    times.sort((p, q) => p - q);
    const ms = times[1] * (SR / audio.length);
    R(`speed: 1 s note at ${hz} Hz, analysis + synthesis`, ms, 'ms', '≤ 250', ms <= 250);
    R(`speed at ${hz} Hz: analysis / synthesis (last run)`, `${stats.analysisMs.toFixed(0)} / ${stats.synthesisMs.toFixed(0)}`, 'ms', 'measured', null);
  }
  return rows;
}
