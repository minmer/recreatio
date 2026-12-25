/**
 * 2026-12-25 — CANTORIUM CHECKS, area "world": tier B, the WORLD vocoder (`src/app/cantorium/dsp/render/world/`), against the
 * order's §11.2 on synthetic sung vowels (`bench/synthVoice.ts`):
 *
 *   formants   after ±200 ct (vowels a e i o u, 110/220/330 Hz, vibrato off and on) F1–F3 within ±5 % of a fresh synthVoice at the
 *              target pitch, measured with `formantShift` (envelope stretch, same pitch so the harmonic bias cancels), judged where
 *              a control with formants moved with the pitch reads right within 2 %;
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

/** A peaking EQ (RBJ biquad) of `db` at `fc` Hz — a small, broad change of the spectrum to probe the formant metric. */
function peaking(x, fc, q, db, sr = SR) {
  const A = 10 ** (db / 40), w = (2 * Math.PI * fc) / sr, al = Math.sin(w) / (2 * q);
  const b0 = 1 + al * A, b1 = -2 * Math.cos(w), b2 = 1 - al * A, a0 = 1 + al / A, a1 = -2 * Math.cos(w), a2 = 1 - al / A;
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i += 1) {
    const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}

/** Harmonic powers (dB) of a steady note from one long Hann window around 0.65 s, harmonics below `maxHz`. */
function harmonicsDb(m, x, hz, maxHz = 5000, sr = SR) {
  const n = 32768;
  const mag = m.magnitudeSpectrum(x, Math.round(0.65 * sr) - n / 2, n);
  const out = [];
  for (let h = 1; h * hz < maxHz; h += 1) {
    const k = Math.round((h * hz * n) / sr);
    let peak = 0;
    for (let j = k - 6; j <= k + 6; j += 1) peak = Math.max(peak, mag[j]);
    out.push(20 * Math.log10(peak + 1e-12));
  }
  return out;
}

/** RMS (dB) of the harmonic-power difference between `out` and `ref` at `hz`, after removing the mean (the level). */
function harmonicError(m, out, ref, hz) {
  const a = harmonicsDb(m, out, hz), b = harmonicsDb(m, ref, hz);
  const d = a.map((v, i) => v - b[i]);
  const mean = d.reduce((s, v) => s + v, 0) / d.length;
  return Math.sqrt(d.reduce((s, v) => s + (v - mean) ** 2, 0) / d.length);
}

export async function run(kit) {
  const m = await kit.bundle(
    `export { tierB } from '${kit.APP}cantorium/dsp/render/world/tierB';
     export { synthVoice } from '${kit.APP}cantorium/bench/synthVoice';
     export { lpcFormants, formantShift } from '${kit.APP}cantorium/dsp/lpc';
     export { FORMANTS } from '${kit.APP}cantorium/bench/synthVoice';
     export { magnitudeSpectrum } from '${kit.APP}cantorium/dsp/fft';`, 'world');
  const rows = [];
  const R = (name, value, unit, limit, ok) => rows.push(kit.row('world', name, value, unit, limit, ok));
  const note = (midi, vowel, extra = {}) => [{ midi, start: 0.1, end: 1.1, vowel, ...extra }];
  const VIB = { rate: 5.5, extent: 50 };

  /* ---- Formants after ±200 ct against a fresh voice at the target pitch. ----
   * The metric (`formantShift`, dsp/lpc.ts): how far the averaged LPC envelope around each formant is stretched against the
   * reference's. It is trusted per case and formant only where it sees a known movement: a control voice whose formants moved WITH
   * the pitch (what plain resampling does, ±10.9/12.2 %) must read within 2 % of that, and a ±1 dB EQ on the reference within 2 % of 0.
   * Where harmonics are too sparse around a formant (F1 above ~150 Hz, close F1/F2 of o and u) no LPC reading is that exact. */
  const vowels = ['a', 'e', 'i', 'o', 'u'];
  const pitches = [110, 220, 330];
  let worst = 0, worstAt = '', judged = 0, total = 0, worstAll = 0, worstAllAt = '';
  const perPitch = new Map(pitches.map((p) => [p, { judged: 0, total: 0, worst: 0 }]));
  const perFormant = [0, 1, 2].map(() => ({ judged: 0, total: 0, worst: 0 }));
  const errors = [];
  let worstIdentity = 0, worstShiftPitch = 0;
  const envErrors = [];
  for (const hz of pitches) {
    for (const vowel of vowels) {
      const F = m.FORMANTS[vowel].slice(0, 3);
      for (const vib of [null, VIB]) {
        const options = { sr: SR, vibrato: vib, seed: 5 };
        const { audio, truth } = m.synthVoice(note(midiOf(hz), vowel), options);
        if (vib === null) {
          const same = m.tierB(audio, SR, HOP, truth.cents, truth.cents, 0);
          for (const v of m.formantShift(same, audio, SR, 0.3, 1.0, F)) if (Number.isFinite(v)) worstIdentity = Math.max(worstIdentity, Math.abs(v));
        }
        for (const by of [200, -200]) {
          const out = m.tierB(audio, SR, HOP, truth.cents, shifted(truth.cents, by), 0);
          const ref = m.synthVoice(note(midiOf(hz) + by / 100, vowel), options).audio;
          const ratio = 2 ** (by / 1200) - 1;
          const control = m.synthVoice(note(midiOf(hz) + by / 100, vowel), { ...options, formantScale: 1 + ratio }).audio;
          const so = m.formantShift(out, ref, SR, 0.3, 1.0, F);
          const sc = m.formantShift(control, ref, SR, 0.3, 1.0, F);
          const eqs = [1, -1].map((g) => m.formantShift(peaking(ref, 1500, 0.7, g), ref, SR, 0.3, 1.0, F));
          const at = `${vowel} ${hz} Hz ${by > 0 ? '+' : ''}${by} ct ${vib === null ? 'plain' : 'vibrato'}`;
          for (let k = 0; k < 3; k += 1) {
            const e = Number.isFinite(so[k]) ? Math.abs(so[k]) : 1;
            const trusted = Math.abs(sc[k] - ratio) <= 0.02 && eqs.every((q) => Math.abs(q[k]) <= 0.02);
            const pp = perPitch.get(hz), pf = perFormant[k];
            total += 1; pp.total += 1; pf.total += 1;
            if (e > worstAll) { worstAll = e; worstAllAt = `${at} F${k + 1}`; }
            if (!trusted) continue;
            judged += 1; pp.judged += 1; pf.judged += 1;
            errors.push(e);
            pp.worst = Math.max(pp.worst, e); pf.worst = Math.max(pf.worst, e);
            if (e > worst) { worst = e; worstAt = `${at} F${k + 1}: ${(so[k] * 100).toFixed(1)} %`; }
          }
          if (vib === null) envErrors.push(harmonicError(m, out, ref, hz * 2 ** (by / 1200)));
          if (vowel === 'a') {
            const pin = pitchTrack(audio, truth.cents), pout = pitchTrack(out, shifted(truth.cents, by));
            const d = pitchDiff(pout, pin, by, 0.3, 1.0);
            worstShiftPitch = Math.max(worstShiftPitch, Math.abs(d.mean));
          }
        }
      }
    }
  }
  errors.sort((p, q) => p - q);
  envErrors.sort((p, q) => p - q);
  R(`formants F1–F3 after ±200 ct, worst shift where the metric is trusted (${judged} of ${total})`, worst * 100, '%', '≤ 5', judged > 0 && worst <= 0.05);
  R('formants: worst trusted case', worstAt || '—', '', '', null);
  for (const hz of pitches) { const p = perPitch.get(hz); R(`formants after ±200 ct at ${hz} Hz: trusted ${p.judged} of ${p.total}, worst`, p.worst * 100, '%', 'measured', null); }
  perFormant.forEach((p, k) => R(`formants after ±200 ct, F${k + 1}: trusted ${p.judged} of ${p.total}, worst`, p.worst * 100, '%', 'measured', null));
  R('formants after ±200 ct, median shift (trusted)', errors.length ? errors[errors.length >> 1] * 100 : NaN, '%', 'measured', null);
  R('formants after ±200 ct, worst reading incl. untrusted', worstAll * 100, '%', 'measured', null);
  R('formants: worst reading incl. untrusted at', worstAllAt, '', '', null);
  R('formants after analysis/synthesis alone, worst shift', worstIdentity * 100, '%', 'measured', null);
  R('envelope at the target harmonics < 5 kHz vs the reference, RMS: median', envErrors[envErrors.length >> 1], 'dB', 'measured', null);
  R('envelope at the target harmonics < 5 kHz vs the reference, RMS: worst', envErrors[envErrors.length - 1], 'dB', 'measured', null);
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
    const raw = m.tierB(audio, SR, HOP, truth.cents, truth.cents, 0, 440, { ownLevel: true });
    R('identity: the vocoder\'s own level (level following off)', levelDb(audio, raw, 0.3, 1.0), 'dB', 'measured', null);
    R('identity, level following off: log-spectral distance', lsd(m, audio, raw, 0.3, 1.0), 'dB', 'measured', null);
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
  /* The rise is `formantShift(out, input)` (same pitch, so the harmonic bias cancels), trusted where a fresh voice with formants
     2^(2/12) higher reads 12.2 % within 2 %. */
  {
    const alpha = 2 ** (2 / 12);
    let lo = Infinity, hi = -Infinity, at = '', far = -1, judged = 0, total = 0, vsRef = 0;
    for (const hz of [110, 220]) {
      for (const vowel of vowels) {
        const options = { sr: SR, vibrato: null, seed: 4 };
        const F = m.FORMANTS[vowel].slice(0, 2);
        const { audio, truth } = m.synthVoice(note(midiOf(hz), vowel), options);
        const out = m.tierB(audio, SR, HOP, truth.cents, truth.cents, 2);
        const ref = m.synthVoice(note(midiOf(hz), vowel), { ...options, formantScale: alpha }).audio;
        const rise = m.formantShift(out, audio, SR, 0.3, 1.0, F), control = m.formantShift(ref, audio, SR, 0.3, 1.0, F);
        const left = m.formantShift(out, ref, SR, 0.3, 1.0, F);
        for (let k = 0; k < 2; k += 1) {
          total += 1;
          if (!(Math.abs(control[k] - (alpha - 1)) <= 0.02)) continue;
          judged += 1;
          const r = Number.isFinite(rise[k]) ? rise[k] : -1;
          lo = Math.min(lo, r);
          hi = Math.max(hi, r);
          vsRef = Math.max(vsRef, Number.isFinite(left[k]) ? Math.abs(left[k]) : 1);
          if (Math.abs(r - (alpha - 1)) > far) { far = Math.abs(r - (alpha - 1)); at = `${vowel} ${hz} Hz F${k + 1}`; }
        }
      }
    }
    R(`formant shift +2 st: F1, F2 rise, lowest (trusted ${judged} of ${total})`, lo * 100, '%', '12 ± 3', judged > 0 && lo >= 0.09 && lo <= 0.15);
    R('formant shift +2 st: F1, F2 rise, highest', hi * 100, '%', '12 ± 3', judged > 0 && hi >= 0.09 && hi <= 0.15);
    R('formant shift: farthest case', at || '—', '', '', null);
    R('formant shift +2 st: left against the fresh voice, worst', vsRef * 100, '%', 'measured', null);
  }

  /* ---- a4 other than 440: the cents are read at the session's A4. ---- */
  {
    const { audio, truth } = m.synthVoice(note(57, 'o'), { sr: SR, a4: 442, vibrato: null, seed: 2 });
    const out = m.tierB(audio, SR, HOP, truth.cents, shifted(truth.cents, 100), 0, 442);
    const pin = pitchTrack(audio, truth.cents.map((c) => c + 1200 * Math.log2(442 / 440)));
    const pout = pitchTrack(out, truth.cents.map((c) => c + 100 + 1200 * Math.log2(442 / 440)));
    const d = pitchDiff(pout, pin, 100, 0.3, 1.0);
    R('a4 = 442 Hz, +100 ct: pitch error', Math.abs(d.mean), 'ct', '≤ 1', Math.abs(d.mean) <= 1);
  }

  /* ---- The range of an a cappella group: a bass below WORLD's 71 Hz floor (4096-point envelope) and a high voice. ---- */
  for (const [hz, by] of [[45, -150], [55, 120], [880, -120], [1100, 80]]) {
    const { audio, truth } = m.synthVoice(note(midiOf(hz), 'o'), { sr: SR, vibrato: null, seed: 8 });
    const out = m.tierB(audio, SR, HOP, truth.cents, shifted(truth.cents, by), 0);
    const pin = pitchTrack(audio, truth.cents), pout = pitchTrack(out, shifted(truth.cents, by));
    const d = pitchDiff(pout, pin, by, 0.3, 1.0);
    R(`${hz} Hz ${by > 0 ? '+' : ''}${by} ct: pitch error`, Math.abs(d.mean), 'ct', '≤ 1', Math.abs(d.mean) <= 1);
    R(`${hz} Hz ${by > 0 ? '+' : ''}${by} ct: level`, levelDb(audio, out, 0.3, 1.0), 'dB', 'measured', null);
  }

  /* ---- Speed: a 1 s note at 48 kHz, +100 ct. ---- */
  for (const hz of [55, 110, 220, 330]) {
    const { audio, truth } = m.synthVoice([{ midi: midiOf(hz), start: 0, end: 1, vowel: 'a' }], { sr: SR, vibrato: VIB, tail: 0, seed: 6 });
    const target = shifted(truth.cents, 100);
    m.tierB(audio, SR, HOP, truth.cents, target, 0);
    const walls = [], cpus = [];
    const stats = {};
    for (let i = 0; i < 5; i += 1) {
      const c0 = process.cpuUsage();
      const t0 = performance.now();
      m.tierB(audio, SR, HOP, truth.cents, target, 0, 440, { stats });
      walls.push(performance.now() - t0);
      const c = process.cpuUsage(c0);
      cpus.push((c.user + c.system) / 1000);
    }
    /* The machine may be shared with other work: the fastest of five runs, and the median CPU time beside it. */
    const scale = SR / audio.length;
    const wall = Math.min(...walls) * scale;
    cpus.sort((p, q) => p - q);
    R(`speed: 1 s note at ${hz} Hz, analysis + synthesis (fastest of 5)`, wall, 'ms', '≤ 250', wall <= 250);
    R(`speed at ${hz} Hz: CPU time (median of 5)`, cpus[2] * scale, 'ms', 'measured', null);
    R(`speed at ${hz} Hz: analysis / synthesis (last run)`, `${stats.analysisMs.toFixed(0)} / ${stats.synthesisMs.toFixed(0)}`, 'ms', 'measured', null);
  }
  return rows;
}
