/**
 * 2026-12-25 — CHECKS OF THE RENDERER (area `render`; documentation/CANTORIUM.md §5, §11.2): the null test, formants after ±200 ct
 * (tier A against a fresh synthetic voice at the target pitch), pitch accuracy and kept vibrato, the +50/−50 round trip, timing
 * edits (onset moved, consonant kept, neighbours unchanged), vocal-percussion hits, splices without clicks, the gains, the robot
 * effect, the async frame with its tier fallback, and the speed budgets. Every take is `synthVoice` with known truth; the pitch
 * of a render is measured by a careful normalised-autocorrelation tracker local to this file (the same on original and render,
 * so its bias cancels). Timings are the minimum of repeated runs (the machine is shared).
 */

const SR = 48000;
const HOP = 0.005;

export async function run(kit) {
  const A = kit.APP;
  const m = await kit.bundle(`
    export * from '${A}cantorium/dsp/render/render';
    export { tierA } from '${A}cantorium/dsp/render/psola';
    export { GATE_LIMITS } from '${A}cantorium/dsp/render/gates';
    export { synthVoice, synthVP, FORMANTS } from '${A}cantorium/bench/synthVoice';
    export { decompose } from '${A}cantorium/dsp/decompose';
    export { formantShift } from '${A}cantorium/dsp/lpc';
    export { fft } from '${A}cantorium/dsp/fft';
  `, 'render');
  const rows = [];
  const row = (name, value, unit, limit, ok) => rows.push(kit.row('render', name, value, unit, limit, ok));
  const cents2hz = (c) => 440 * 2 ** ((c - 6900) / 1200);
  const hz2cents = (hz) => 6900 + 1200 * Math.log2(hz / 440);

  /* -- The analysis a renderer gets: f0 = the synth's truth, features from the audio, notes from the truth. ---------------- */
  function analysisOf(audio, truth, notes, opts = {}) {
    const frames = truth.cents.length;
    const cents = Float32Array.from(truth.cents, (c) => (Number.isFinite(c) ? c + (opts.centsShift ?? 0) : NaN));
    const voiced = Float32Array.from(cents, (c) => (Number.isFinite(c) ? 1 : 0));
    const rmsDb = new Float32Array(frames), cls = new Uint8Array(frames);
    for (let f = 0; f < frames; f += 1) {
      const c = Math.round(f * HOP * SR);
      let s = 0, n = 0;
      for (let i = Math.max(0, c - 240); i < Math.min(audio.length, c + 240); i += 1) { s += audio[i] * audio[i]; n += 1; }
      rmsDb[f] = n > 0 && s > 0 ? 10 * Math.log10(s / n) : -120;
      const t = f * HOP;
      const inBreath = (truth.breaths ?? []).some(([a, b]) => t >= a && t <= b);
      cls[f] = voiced[f] === 1 ? 1 : inBreath ? 3 : rmsDb[f] > -60 ? 2 : 0;
    }
    const z = new Float32Array(frames);
    const f0 = { hop: HOP, a4: 440, cents, voiced, conf: voiced, source: 'truth' };
    const features = { hop: HOP, rmsDb, peakDb: rmsDb, flatness: z, zcr: z, hf: z, sibDb: z, lowDb: z, flux: z, onset: z, cls };
    const sung = notes.map((n, i) => {
      const d = n.end - n.start;
      return { id: `t${i}`, target: i, pre: truth.preOnsets[i], start: n.start, end: n.end, stable: [n.start + Math.min(0.12, d / 4), n.end - Math.min(0.1, d / 4)], confidence: 1 };
    });
    const align = { notes: sung, missing: [], confidence: 1, method: 'hmm' };
    return { f0, features, align, shapes: m.decompose(f0, features, sung) };
  }
  const edits = (notes = {}, extra = {}) => ({ v: 1, notes, regions: [], ...extra });
  const render = (audio, an, e, quality = 'preview', more = {}) => m.renderEdits({ audio, sr: SR, ...an, edits: e, quality, ...more });

  /* -- Measuring: pitch (NSDF), vibrato, cross-correlation lags, spectra. -------------------------------------------------- */
  function trackCents(x, t0, t1, hzGuess, hop = 0.01) {
    const P = SR / hzGuess, lagLo = Math.max(2, Math.floor(P / 1.3)), lagHi = Math.ceil(P * 1.3);
    const W = Math.round(Math.max(0.025 * SR, 2.5 * P));
    const r = new Float64Array(lagHi + 2);
    const out = [];
    for (let t = t0; t <= t1 - (W + lagHi + 1) / SR; t += hop) {
      const a = Math.round(t * SR);
      for (let lag = lagLo - 1; lag <= lagHi + 1; lag += 1) {
        let s = 0, e = 0;
        for (let i = 0; i < W; i += 1) { const u = x[a + i], v = x[a + i + lag]; s += u * v; e += u * u + v * v; }
        r[lag] = e > 0 ? (2 * s) / e : 0;
      }
      let best = -Infinity, bl = 0;
      for (let lag = lagLo; lag <= lagHi; lag += 1) if (r[lag] > best && r[lag] >= r[lag - 1] && r[lag] >= r[lag + 1]) { best = r[lag]; bl = lag; }
      if (bl === 0) { out.push(NaN); continue; }
      const y0 = r[bl - 1], y1 = r[bl], y2 = r[bl + 1], d = y0 - 2 * y1 + y2;
      out.push(hz2cents(SR / (bl + (d === 0 ? 0 : (0.5 * (y0 - y2)) / d))));
    }
    return out.filter(Number.isFinite);
  }
  const mean = (a) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
  /** Rate (Hz, autocorrelation of the detrended curve at 100 frames/s) and extent (√2·RMS, cents) of a cents track. */
  function vibratoOf(c) {
    const n = c.length, mu = mean(c);
    let sx = 0, sxy = 0, sxx = 0;
    for (let i = 0; i < n; i += 1) { sx += i; sxy += i * (c[i] - mu); sxx += i * i; }
    const slope = (sxy - (sx * 0) / n) / (sxx - (sx * sx) / n);
    const d = c.map((v, i) => v - mu - slope * (i - sx / n));
    const extent = Math.SQRT2 * Math.sqrt(mean(d.map((v) => v * v)));
    const r = [];
    for (let lag = 0; lag <= 32; lag += 1) { let s = 0; for (let i = 0; i + lag < n; i += 1) s += d[i] * d[i + lag]; r.push(s / (n - lag)); }
    let bl = 0, best = -Infinity;
    for (let lag = 11; lag <= 29; lag += 1) if (r[lag] > best && r[lag] >= r[lag - 1] && r[lag] >= r[lag + 1]) { best = r[lag]; bl = lag; }
    if (bl === 0) return { rate: NaN, extent };
    const y0 = r[bl - 1], y1 = r[bl], y2 = r[bl + 1], q = y0 - 2 * y1 + y2;
    return { rate: 100 / (bl + (q === 0 ? 0 : (0.5 * (y0 - y2)) / q)), extent };
  }
  /** Where `x[from, to)` (seconds) sits in `y`, seconds (normalised cross-correlation over lags [lo, hi] s, refined). */
  function lagOf(x, y, from, to, lo, hi) {
    const a = Math.round(from * SR), n = Math.round((to - from) * SR);
    let ex = 0;
    for (let i = 0; i < n; i += 1) ex += x[a + i] * x[a + i];
    const L0 = Math.round(lo * SR), L1 = Math.round(hi * SR);
    const r = new Float64Array(L1 - L0 + 1);
    for (let L = L0; L <= L1; L += 1) {
      let s = 0, ey = 0;
      for (let i = 0; i < n; i += 1) { const v = y[a + L + i] ?? 0; s += x[a + i] * v; ey += v * v; }
      r[L - L0] = ex > 0 && ey > 0 ? s / Math.sqrt(ex * ey) : 0;
    }
    let b = 0;
    for (let i = 1; i < r.length; i += 1) if (r[i] > r[b]) b = i;
    const y0 = r[b - 1] ?? r[b], y1 = r[b], y2 = r[b + 1] ?? r[b], d = y0 - 2 * y1 + y2;
    return { lag: (L0 + b + (d === 0 ? 0 : (0.5 * (y0 - y2)) / d)) / SR, rho: y1 };
  }
  /** Clicks at the splices: the largest sample-to-sample jump around each fade against the original's there, dB. */
  const spliceJumps = [];
  function checkSplices(label, x, res) {
    for (const s of res.spans) {
      for (const at of [s.from, s.to]) {
        const a = Math.max(1, Math.round((at - 0.014) * SR)), b = Math.min(Math.min(x.length, res.audio.length) - 1, Math.round((at + 0.014) * SR));
        let jo = 0, jx = 0;
        for (let i = a; i <= b; i += 1) { jo = Math.max(jo, Math.abs(res.audio[i] - res.audio[i - 1])); jx = Math.max(jx, Math.abs(x[i] - x[i - 1])); }
        if (jx > 1e-6) spliceJumps.push({ label, db: 20 * Math.log10(Math.max(1e-9, jo) / jx) });
      }
    }
  }
  const finite = (a) => a.every((v) => Number.isFinite(v));

  /* -- 1. Null test. --------------------------------------------------------------------------------------------------- */
  {
    const notes = [{ midi: 57, start: 0.2, end: 0.8, vowel: 'a' }, { midi: 60, start: 1.0, end: 1.6, vowel: 'e', consonant: 's' }];
    const { audio, truth } = m.synthVoice(notes, { sr: SR, seed: 5, vibrato: { rate: 5.5, extent: 40 }, noiseDb: -70 });
    const an = analysisOf(audio, truth, notes);
    const diff = (y) => { let d = 0, e = 0; for (let i = 0; i < audio.length; i += 1) { d += (y[i] - audio[i]) ** 2; e += audio[i] ** 2; } return y.length !== audio.length ? 0 : d === 0 ? -Infinity : 10 * Math.log10(d / e); };
    const r0 = render(audio, an, m.EMPTY_EDITS ?? edits());
    const zero = edits(
      { t0: { centerOffsetCents: 0, driftScale: 1, vibratoRateScale: 1, vibratoDepthScale: 1, transition: { retuneMs: 30, timeScale: 1, depthScale: 1 }, onsetShiftMs: 0, endShiftMs: 0, formantSemitones: 0, gainDb: 0, tier: 'B', byHand: true }, t1: { gainDb: 0 } },
      { regions: [{ id: 'r', from: 0.9, to: 1.0, gainDb: 0, sibilanceDb: 0, breathDb: 0, formantSemitones: 0 }], track: { gainDb: 0, formantSemitones: 0, hard: false }, warp: { source: [0, 1], target: [0, 1] } });
    const r1 = render(audio, an, zero, 'final');
    const d0 = diff(r0.audio), d1 = diff(r1.audio);
    const show = (d) => (d === -Infinity ? '−∞ (bit-exact)' : d);
    row('null test: empty edit list, difference', show(d0), 'dB', '< −90', d0 < -90);
    row('null test: only zero/neutral values, difference', show(d1), 'dB', '< −90', d1 < -90);
  }

  /* -- 2. Formants after ±200 ct (tier A), against a fresh synth at the target pitch. -----------------------------------
   * The metric is `formantShift` (dsp/lpc.ts; the same reading as world.mjs): how far the averaged LPC envelope around each formant
   * of the render is stretched against the reference's (same pitch, so the harmonic bias of LPC cancels). It is trusted per case and
   * formant only where it sees a known movement: a control voice whose formants moved WITH the pitch must read within 2 % of that
   * ratio, and a ±1 dB peaking EQ at 1.5 kHz on the reference within 2 % of 0. */
  const peaking = (x, fc, q, gain) => {
    const A = 10 ** (gain / 40), w = (2 * Math.PI * fc) / SR, al = Math.sin(w) / (2 * q);
    const b0 = 1 + al * A, b1 = -2 * Math.cos(w), b2 = 1 - al * A, a0 = 1 + al / A, a1 = -2 * Math.cos(w), a2 = 1 - al / A;
    const y = new Float32Array(x.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i += 1) { const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
    return y;
  };
  /** RMS (dB, level removed) of the harmonic levels of `out` against `ref` below 4 kHz (ref's top 50 dB), frames of 40 ms. */
  const envelopeError = (out, ref, refTruth) => {
    const N = 16384, n = Math.round(0.04 * SR), re1 = new Float64Array(N), im1 = new Float64Array(N), re2 = new Float64Array(N), im2 = new Float64Array(N);
    let s = 0, k = 0;
    for (let t = 0.5; t <= 1.0; t += 0.05) {
      const hz = cents2hz(refTruth.cents[Math.round(t / refTruth.hop)]);
      const a = Math.round(t * SR) - (n >> 1);
      re1.fill(0); im1.fill(0); re2.fill(0); im2.fill(0);
      for (let i = 0; i < n; i += 1) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)); re1[i] = out[a + i] * w; re2[i] = ref[a + i] * w; }
      m.fft(re1, im1); m.fft(re2, im2);
      const lv = (re, im, h) => { const B = (hz * N) / SR; let p = 0; for (let j = Math.round((h - 0.2) * B); j <= Math.round((h + 0.2) * B); j += 1) p = Math.max(p, re[j] ** 2 + im[j] ** 2); return 10 * Math.log10(p + 1e-30); };
      const lo = [], lr = [];
      for (let h = 1; h * hz < 4000; h += 1) { lo.push(lv(re1, im1, h)); lr.push(lv(re2, im2, h)); }
      const top = Math.max(...lr), idx = lr.map((_, i) => i).filter((i) => lr[i] > top - 50);
      const mu = mean(idx.map((i) => lo[i] - lr[i]));
      for (const i of idx) { s += (lo[i] - lr[i] - mu) ** 2; k += 1; }
    }
    return Math.sqrt(s / Math.max(1, k));
  };
  const gateVals = { formant: [], phasiness: [], level: [] };
  const calib = [];
  {
    let worst = 0, worstAt = '', judged = 0, total = 0, worstAll = 0, worstAllAt = '';
    const perPitch = new Map([45, 57, 64].map((p) => [p, { judged: 0, total: 0, worst: 0 }]));
    const perFormant = [0, 1, 2].map(() => ({ judged: 0, total: 0, worst: 0 }));
    const trustedErrors = [];
    for (const vib of [false, true]) for (const vowel of ['a', 'e', 'i', 'o', 'u']) for (const midi of [45, 57, 64]) for (const shift of [200, -200]) {
      const vibrato = vib ? { rate: 5.5, extent: 50 } : null;
      const notes = [{ midi, start: 0.1, end: 1.4, vowel }];
      const { audio, truth } = m.synthVoice(notes, { sr: SR, seed: 3, tail: 0.3, vibrato });
      const res = render(audio, analysisOf(audio, truth, notes), edits({ t0: { centerOffsetCents: shift } }));
      for (const g of res.gates) if (gateVals[g.gate] !== undefined) gateVals[g.gate].push(g.value);
      const target = [{ ...notes[0], midi: midi + shift / 100 }];
      const R = m.synthVoice(target, { sr: SR, seed: 3, tail: 0.3, vibrato });
      const ratio = 2 ** (shift / 1200) - 1;
      const control = m.synthVoice(target, { sr: SR, seed: 3, tail: 0.3, vibrato, formantScale: 1 + ratio }).audio;
      const F = m.FORMANTS[vowel].slice(0, 3);
      const so = m.formantShift(res.audio, R.audio, SR, 0.3, 1.2, F);
      const sc = m.formantShift(control, R.audio, SR, 0.3, 1.2, F);
      const eqs = [1, -1].map((gain) => m.formantShift(peaking(R.audio, 1500, 0.7, gain), R.audio, SR, 0.3, 1.2, F));
      const tag = `${vowel} ${Math.round(cents2hz(midi * 100))} Hz ${shift > 0 ? '+' : ''}${shift}${vib ? ' vib' : ''}`;
      for (let k = 0; k < 3; k += 1) {
        const e = Number.isFinite(so[k]) ? Math.abs(so[k]) : 1;
        const trusted = Math.abs(sc[k] - ratio) <= 0.02 && eqs.every((q) => Math.abs(q[k]) <= 0.02);
        const pp = perPitch.get(midi), pf = perFormant[k];
        total += 1; pp.total += 1; pf.total += 1;
        if (e > worstAll) { worstAll = e; worstAllAt = `${tag} F${k + 1}`; }
        if (!trusted) continue;
        judged += 1; pp.judged += 1; pf.judged += 1;
        trustedErrors.push(e);
        pp.worst = Math.max(pp.worst, e); pf.worst = Math.max(pf.worst, e);
        if (e > worst) { worst = e; worstAt = `${tag} F${k + 1}: ${(so[k] * 100).toFixed(1)} %`; }
      }
      calib.push({ tag, formant: res.gates.find((g) => g.gate === 'formant')?.value ?? NaN, err: envelopeError(res.audio, R.audio, R.truth) });
    }
    trustedErrors.sort((p, q) => p - q);
    row(`formants F1–F3 after ±200 ct, tier A: worst shift where the metric is trusted (${judged} of ${total})`, worst * 100, '%', '≤ 5', judged > 0 && worst <= 0.05);
    row('formants, tier A: worst trusted case', worstAt || '—', '', '', null);
    for (const [midi, p] of perPitch) row(`formants after ±200 ct at ${Math.round(cents2hz(midi * 100))} Hz: trusted ${p.judged} of ${p.total}, worst`, p.worst * 100, '%', 'measured', null);
    perFormant.forEach((p, k) => row(`formants after ±200 ct, F${k + 1}: trusted ${p.judged} of ${p.total}, worst`, p.worst * 100, '%', 'measured', null));
    row('formants after ±200 ct, median shift (trusted)', trustedErrors.length ? trustedErrors[trustedErrors.length >> 1] * 100 : NaN, '%', 'measured', null);
    row('formants after ±200 ct, worst reading incl. untrusted', worstAll * 100, '%', `measured (${worstAllAt})`, null);
    const envs = calib.map((c) => c.err).sort((p, q) => p - q);
    row('harmonic envelope < 4 kHz vs the reference (RMS, level removed): median / worst', `${envs[envs.length >> 1].toFixed(2)} / ${envs[envs.length - 1].toFixed(2)}`, 'dB', 'measured', null);
  }

  /* -- 2b. Gate calibration: clean shifts (±50 … ±200 ct) against how far the render really is from the reference; broken renders
   *        through stand-in tiers (rough noise below 1 kHz at −15 dB for phasiness, formants moved 9 % for the formant gate). ------------------------ */
  {
    for (const vib of [false, true]) for (const vowel of ['a', 'i', 'o']) for (const midi of [45, 57, 64]) for (const shift of [50, -100]) {
      const vibrato = vib ? { rate: 5.5, extent: 50 } : null;
      const notes = [{ midi, start: 0.1, end: 1.4, vowel }];
      const { audio, truth } = m.synthVoice(notes, { sr: SR, seed: 3, tail: 0.3, vibrato });
      const res = render(audio, analysisOf(audio, truth, notes), edits({ t0: { centerOffsetCents: shift } }));
      for (const g of res.gates) if (gateVals[g.gate] !== undefined) gateVals[g.gate].push(g.value);
      const R = m.synthVoice([{ ...notes[0], midi: midi + shift / 100 }], { sr: SR, seed: 3, tail: 0.3, vibrato });
      calib.push({ tag: `${vowel} ${Math.round(cents2hz(midi * 100))} Hz ${shift > 0 ? '+' : ''}${shift}${vib ? ' vib' : ''}`, formant: res.gates.find((g) => g.gate === 'formant')?.value ?? NaN, err: envelopeError(res.audio, R.audio, R.truth) });
    }
    const broken = { noise: [], moved: [], octave: [] };
    let seed = 99;
    const noise = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 - 0.5; };
    /* Rough noise inside the voice's band: white noise low-passed at 1 kHz (one pole), 15 dB below the render's RMS. */
    const hiss = (...a) => {
      const y = m.tierA(...a), nz = new Float32Array(y.length), c = Math.exp((-2 * Math.PI * 1000) / SR);
      let e = 0, en = 0, lp = 0;
      for (let i = 0; i < y.length; i += 1) { lp = c * lp + (1 - c) * noise(); nz[i] = lp; e += y[i] * y[i]; en += lp * lp; }
      const g = Math.sqrt(e / Math.max(1e-30, en)) * 10 ** (-15 / 20);
      return y.map((v, i) => v + g * nz[i]);
    };
    const moved = (seg, sr, hop, cents, target, fs, a4) => m.tierA(seg, sr, hop, cents, target, fs + 1.5, a4);
    for (const vowel of ['a', 'e', 'o']) for (const midi of [45, 57, 64]) {
      const notes = [{ midi, start: 0.1, end: 1.4, vowel }];
      const { audio, truth } = m.synthVoice(notes, { sr: SR, seed: 3, tail: 0.3, vibrato: { rate: 5.5, extent: 40 } });
      const an = analysisOf(audio, truth, notes);
      const forced = edits({ t0: { centerOffsetCents: 100, tier: 'B' } });
      const gateOf = (res, gate) => res.gates.find((g) => g.note === 't0' && g.gate === gate)?.value ?? NaN;
      broken.noise.push(gateOf(render(audio, an, forced, 'final', { tiers: { B: hiss } }), 'phasiness'));
      broken.moved.push(gateOf(render(audio, an, forced, 'final', { tiers: { B: moved } }), 'formant'));
      const off = render(audio, analysisOf(audio, truth, notes, { centsShift: 1200 }), edits({ t0: { centerOffsetCents: 100 } }));
      broken.octave.push(off.gates.some((g) => g.note === 't0' && !g.ok) ? 1 : 0);
    }
    const mx = (a) => (a.length === 0 ? NaN : Math.max(...a));
    const mn = (a) => (a.length === 0 ? NaN : Math.min(...a));
    const fails = (a, lim) => a.filter((v) => v > lim).length;
    const L = m.GATE_LIMITS;
    const flagged = calib.filter((c) => c.formant > L.formant), passed = calib.filter((c) => !(c.formant > L.formant));
    const passedErr = passed.map((c) => c.err).sort((p, q) => p - q);
    const p90 = passedErr[Math.floor(0.9 * (passedErr.length - 1))];
    row(`formant gate on clean shifts (±50 … ±200 ct, ${calib.length} notes): max`, mx(gateVals.formant), '%', `≤ ${L.formant}: ${flagged.length} flagged (${flagged.map((c) => `${c.tag}: ${c.err.toFixed(1)} dB`).join(', ') || 'none'})`, null);
    row('formant gate: true envelope error of the flagged notes (min) vs the passed ones (90th percentile / max)', `${flagged.length ? mn(flagged.map((c) => c.err)).toFixed(2) : '—'} vs ${p90.toFixed(2)} / ${passedErr[passedErr.length - 1].toFixed(2)}`, 'dB',
      'flags only renders that are really off: min(flagged) > p90(passed)', flagged.length === 0 || mn(flagged.map((c) => c.err)) > p90);
    row('phasiness gate on clean shifts: max', mx(gateVals.phasiness), 'dB', `≤ ${L.phasiness}: ${fails(gateVals.phasiness, L.phasiness)} of ${gateVals.phasiness.length} flagged`, fails(gateVals.phasiness, L.phasiness) === 0);
    row('level gate on clean shifts: max |Δ|', mx(gateVals.level.map(Math.abs)), 'dB', `≤ ${L.level}`, mx(gateVals.level.map(Math.abs)) <= L.level);
    row('phasiness gate on rough noise (< 1 kHz, −15 dB, 9 notes): min', mn(broken.noise), 'dB', `> ${L.phasiness}: ${fails(broken.noise, L.phasiness)} of 9 flagged`, fails(broken.noise, L.phasiness) === 9);
    row('formant gate on formants moved 9 % (9 notes): min', mn(broken.moved), '%', `> ${L.formant}: ${fails(broken.moved, L.formant)} of 9 flagged`, fails(broken.moved, L.formant) === 9);
    row('gates on a pitch track an octave off (9 notes, tier A)', broken.octave.reduce((p, q) => p + q, 0), 'of 9 flagged', 'measured', null);
  }

  /* -- 3. Pitch accuracy and kept vibrato. ------------------------------------------------------------------------------- */
  {
    let worst = 0, worstRate = 0, worstExt = 0, worstTag = '';
    const cases = [];
    for (const [vowel, midi] of [['a', 45], ['e', 57], ['o', 64], ['i', 57]]) for (const vib of [false, true]) for (const off of [30, -45, 120, -200]) cases.push({ vowel, midi, vib, off });
    for (const c of cases) {
      const vibrato = c.vib ? { rate: 5.5, extent: 50 } : null;
      const notes = [{ midi: c.midi, start: 0.1, end: 1.6, vowel: c.vowel }];
      const { audio, truth } = m.synthVoice(notes, { sr: SR, seed: 9, tail: 0.3, vibrato });
      const an = analysisOf(audio, truth, notes);
      const res = render(audio, an, edits({ t0: { centerOffsetCents: c.off } }));
      checkSplices('pitch', audio, res);
      const hz = cents2hz(c.midi * 100);
      /* Whole vibrato cycles: 0.5 s … 0.5 + 4/5.5 s. */
      const t0 = 0.5, t1 = c.vib ? 0.5 + 4 / 5.5 + 0.06 : 1.3;
      const co = trackCents(audio, t0, t1, hz), cr = trackCents(res.audio, t0, t1, hz * 2 ** (c.off / 1200));
      const err = mean(cr) - mean(co) - c.off;
      if (Math.abs(err) > Math.abs(worst)) { worst = err; worstTag = `${c.vowel} ${Math.round(hz)} Hz ${c.off > 0 ? '+' : ''}${c.off} ct${c.vib ? ' vib' : ''}`; }
      if (c.vib) {
        const lo = trackCents(audio, 0.45, 1.4, hz), lr = trackCents(res.audio, 0.45, 1.4, hz * 2 ** (c.off / 1200));
        const vo = vibratoOf(lo), vr = vibratoOf(lr);
        worstRate = Math.max(worstRate, Math.abs(vr.rate - vo.rate));
        worstExt = Math.max(worstExt, Math.abs(vr.extent / vo.extent - 1));
      }
    }
    row('pitch: rendered center vs wanted (max |error|), 32 notes', Math.abs(worst), 'ct', `≤ 2 (worst: ${worstTag})`, Math.abs(worst) <= 2);
    row('vibrato kept: rate (max |Δ|), center shifts only', worstRate, 'Hz', '≤ 0.2', worstRate <= 0.2);
    row('vibrato kept: extent (max |ratio − 1|)', worstExt * 100, '%', '≤ 10', worstExt <= 0.1);
  }

  /* -- 4. Round trip +50 then −50. -------------------------------------------------------------------------------------- */
  {
    let worstPitch = 0, worstLsd = 0, worstSnr = Infinity;
    for (const [vowel, midi, vib] of [['a', 57, true], ['i', 45, false], ['o', 64, true], ['e', 52, false]]) {
      const vibrato = vib ? { rate: 5.5, extent: 50 } : null;
      const notes = [{ midi, start: 0.1, end: 1.5, vowel }];
      const { audio, truth } = m.synthVoice(notes, { sr: SR, seed: 4, tail: 0.3, vibrato });
      const an = analysisOf(audio, truth, notes);
      const up = render(audio, an, edits({ t0: { centerOffsetCents: 50 } }), 'final');
      const an2 = analysisOf(up.audio, truth, notes, { centsShift: 50 });
      const back = render(up.audio, an2, edits({ t0: { centerOffsetCents: -50 } }), 'final');
      const y = back.audio;
      const hz = cents2hz(midi * 100);
      const t0 = 0.45, t1 = vib ? 0.45 + 4 / 5.5 + 0.06 : 1.3;
      worstPitch = Math.max(worstPitch, Math.abs(mean(trackCents(y, t0, t1, hz)) - mean(trackCents(audio, t0, t1, hz))));
      /* Log-spectral distance on the voiced frames (2048, hop 1024, up to 8 kHz) and the SNR over the note. */
      const N = 2048, w = (i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
      let lsd = 0, frames = 0;
      for (let a = Math.round(0.3 * SR); a + N < Math.round(1.4 * SR); a += 1024) {
        const re1 = new Float64Array(N), im1 = new Float64Array(N), re2 = new Float64Array(N), im2 = new Float64Array(N);
        for (let i = 0; i < N; i += 1) { re1[i] = audio[a + i] * w(i); re2[i] = y[a + i] * w(i); }
        m.fft(re1, im1); m.fft(re2, im2);
        let s = 0, k = 0;
        for (let b = 1; b < (8000 * N) / SR; b += 1, k += 1) { const p1 = re1[b] ** 2 + im1[b] ** 2 + 1e-12, p2 = re2[b] ** 2 + im2[b] ** 2 + 1e-12; s += (10 * Math.log10(p2 / p1)) ** 2; }
        lsd += Math.sqrt(s / k); frames += 1;
      }
      let e = 0, d = 0;
      for (let i = Math.round(0.3 * SR); i < Math.round(1.4 * SR); i += 1) { e += audio[i] ** 2; d += (y[i] - audio[i]) ** 2; }
      worstLsd = Math.max(worstLsd, lsd / frames);
      worstSnr = Math.min(worstSnr, 10 * Math.log10(e / d));
    }
    row('round trip +50/−50: pitch back (max |error|)', worstPitch, 'ct', '≤ 1', worstPitch <= 1);
    row('round trip +50/−50: log-spectral distance (worst)', worstLsd, 'dB', 'info', null);
    row('round trip +50/−50: SNR against the original (worst)', worstSnr, 'dB', 'info (PSOLA keeps the waveform only up to a fraction of a period)', null);
  }

  /* -- 5. Timing. ------------------------------------------------------------------------------------------------------ */
  {
    const notes = [
      { midi: 57, start: 0.25, end: 0.75, vowel: 'a' },
      { midi: 59, start: 1.0, end: 1.6, vowel: 'e', consonant: 's', consonantMs: 90 },
      { midi: 60, start: 1.9, end: 2.5, vowel: 'o', consonant: 't', consonantMs: 50 }
    ];
    const { audio, truth } = m.synthVoice(notes, { sr: SR, seed: 6, vibrato: { rate: 5.5, extent: 40 }, noiseDb: -75 });
    const an = analysisOf(audio, truth, notes);
    const res = render(audio, an, edits({ t1: { onsetShiftMs: 40 } }));
    checkSplices('timing', audio, res);
    const y = res.audio;
    const pre = truth.preOnsets[1];
    const vowel = lagOf(audio, y, 1.0, 1.06, -0.01, 0.07);
    const cons = lagOf(audio, y, pre + 0.005, 1.0 - 0.005, -0.01, 0.07);
    const next = lagOf(audio, y, truth.preOnsets[2] - 0.01, 1.95, -0.02, 0.02);
    const first = lagOf(audio, y, 0.25, 0.4, -0.02, 0.02);
    row('timing: onset moved +40 ms lands at (error)', Math.abs(vowel.lag - 0.04) * 1000, 'ms', '≤ 2', Math.abs(vowel.lag - 0.04) <= 0.002);
    row('timing: the consonant before keeps its length (|Δ|)', Math.abs(vowel.lag - cons.lag) * 1000, 'ms', '≤ 1', Math.abs(vowel.lag - cons.lag) <= 0.001);
    row('timing: the next note\'s onset unchanged (|shift|)', Math.abs(next.lag) * 1000, 'ms', '≤ 2', Math.abs(next.lag) <= 0.002);
    row('timing: the previous note unchanged (|shift|)', Math.abs(first.lag) * 1000, 'ms', '≤ 2', Math.abs(first.lag) <= 0.002);
    row('timing: output length unchanged', y.length - audio.length, 'samples', '0', y.length === audio.length);
    /* Legato: no consonant, the joint moves as one. */
    const lnotes = [{ midi: 57, start: 0.25, end: 0.85, vowel: 'a' }, { midi: 60, start: 0.85, end: 1.5, vowel: 'o' }];
    const L = m.synthVoice(lnotes, { sr: SR, seed: 6, vibrato: { rate: 5.5, extent: 40 }, overshoot: { depth: 25, ms: 70 } });
    const lan = analysisOf(L.audio, L.truth, lnotes);
    const lres = render(L.audio, lan, edits({ t1: { onsetShiftMs: 30 } }));
    checkSplices('legato', L.audio, lres);
    const joint = lagOf(L.audio, lres.audio, 0.84, 0.94, -0.01, 0.05);
    row('timing, legato: the joint moved +30 ms lands at (error)', Math.abs(joint.lag - 0.03) * 1000, 'ms', 'info', null);
    /* Unvoiced frames untouched by a pitch edit: the consonant 's' before an edited note. */
    const pres = render(audio, an, edits({ t1: { centerOffsetCents: 100 } }));
    let maxd = 0;
    for (let i = Math.round((pre + 0.001) * SR); i < Math.round((1.0 - 0.001) * SR); i += 1) maxd = Math.max(maxd, Math.abs(pres.audio[i] - audio[i]));
    row('unvoiced frames of an edited note untouched (max |Δ|, consonant)', maxd, '', '= 0', maxd === 0);
    checkSplices('pitch+consonant', audio, pres);
  }

  /* -- 6. Vocal percussion: whole hits move, only tails and silences stretch, no pitch processing. ---------------------- */
  {
    const hits = [{ at: 0.2, kind: 'kick' }, { at: 0.45, kind: 'snare' }, { at: 0.7, kind: 'hat' }, { at: 0.95, kind: 'kick' }, { at: 1.2, kind: 'snare' }];
    const audio = m.synthVP(hits, SR, 1.6);
    const frames = Math.floor(1.6 / HOP) + 1;
    const nan = new Float32Array(frames).fill(NaN), zero = new Float32Array(frames);
    const rmsDb = new Float32Array(frames), cls = new Uint8Array(frames);
    for (let f = 0; f < frames; f += 1) { const c = Math.round(f * HOP * SR); let s = 0; for (let i = Math.max(0, c - 240); i < Math.min(audio.length, c + 240); i += 1) s += audio[i] ** 2; rmsDb[f] = s > 0 ? 10 * Math.log10(s / 480) : -120; cls[f] = rmsDb[f] > -60 ? 2 : 0; }
    const len = { kick: 0.25, snare: 0.18, hat: 0.06 };
    const notes = hits.map((h, i) => ({ id: `h${i}`, target: i, pre: h.at, start: h.at, end: h.at + len[h.kind], stable: [h.at, h.at + len[h.kind]], confidence: 1, hit: h.kind }));
    const an = { f0: { hop: HOP, a4: 440, cents: nan, voiced: zero, conf: zero, source: 'none' }, features: { hop: HOP, rmsDb, peakDb: rmsDb, flatness: zero, zcr: zero, hf: zero, sibDb: zero, lowDb: zero, flux: zero, onset: zero, cls }, align: { notes, missing: [], confidence: 1, method: 'free' }, shapes: [] };
    const res = render(audio, an, edits({ h1: { onsetShiftMs: 20, centerOffsetCents: 80 } }));
    const moved = lagOf(audio, res.audio, 0.45, 0.6, -0.01, 0.04);
    const still = lagOf(audio, res.audio, 0.7, 0.76, -0.01, 0.04);
    row('VP: hit moved +20 ms lands at (error), pitch edit ignored', Math.abs(moved.lag - 0.02) * 1000, 'ms', '≤ 0.5', Math.abs(moved.lag - 0.02) <= 0.0005 && moved.rho > 0.999);
    row('VP: the next hit unchanged (|shift|)', Math.abs(still.lag) * 1000, 'ms', '≤ 0.5', Math.abs(still.lag) <= 0.0005);
  }

  /* -- 7. Large shifts: ±700 ct must not crash or click; the gates report. ------------------------------------------------ */
  {
    let ok = true;
    const report = [];
    for (const off of [700, -700]) {
      const notes = [{ midi: 55, start: 0.2, end: 1.2, vowel: 'a' }, { midi: 57, start: 1.4, end: 2.0, vowel: 'o', consonant: 'k' }];
      const { audio, truth } = m.synthVoice(notes, { sr: SR, seed: 8, vibrato: { rate: 5.5, extent: 40 } });
      const an = analysisOf(audio, truth, notes);
      const res = render(audio, an, edits({ t0: { centerOffsetCents: off } }));
      ok = ok && finite(res.audio) && res.audio.length === audio.length;
      checkSplices(`±700`, audio, res);
      report.push(`${off > 0 ? '+' : ''}${off}: ${res.gates.filter((g) => !g.ok).map((g) => `${g.gate} ${g.value}`).join(', ') || 'all gates pass'}`);
    }
    row('±700 ct renders: finite, same length', ok ? 'yes' : 'no', '', `gates: ${report.join('; ')}`, ok);
  }

  /* -- 8. Splices (collected over the renders above). ------------------------------------------------------------------- */
  {
    const worst = spliceJumps.reduce((w, s) => (s.db > w.db ? s : w), { db: -Infinity, label: '' });
    row('splices: largest jump at a fade vs the original\'s local maximum', worst.db, 'dB', `≤ 3 (${spliceJumps.length} fades; worst ${worst.label})`, worst.db <= 3);
  }

  /* -- 9. Gains, de-essing, formant shift, robot effect, vibrato scaling. ------------------------------------------------ */
  {
    const notes = [{ midi: 57, start: 0.2, end: 1.4, vowel: 'e' }, { midi: 60, start: 2.2, end: 2.8, vowel: 'a', consonant: 's', consonantMs: 110 }];
    const { audio, truth } = m.synthVoice(notes, { sr: SR, seed: 11, vibrato: { rate: 5.5, extent: 45 }, breathGap: 0.2, breathDb: -36 });
    const an = analysisOf(audio, truth, notes);
    const lvl = (x, a, b) => { let s = 0; for (let i = Math.round(a * SR); i < Math.round(b * SR); i += 1) s += x[i] * x[i]; return 10 * Math.log10(s / Math.round((b - a) * SR)); };
    const g = render(audio, an, edits({}, { regions: [{ id: 'g', from: 0.5, to: 0.9, gainDb: -6 }] }));
    row('region gain −6 dB applied (inside the region)', lvl(g.audio, 0.55, 0.85) - lvl(audio, 0.55, 0.85), 'dB', '−6 ± 0.05', Math.abs(lvl(g.audio, 0.55, 0.85) - lvl(audio, 0.55, 0.85) + 6) <= 0.05);
    row('region gain: outside untouched (|Δ|)', Math.abs(lvl(g.audio, 1.0, 1.3) - lvl(audio, 1.0, 1.3)), 'dB', '0', lvl(g.audio, 1.0, 1.3) === lvl(audio, 1.0, 1.3));
    const tg = render(audio, an, edits({ t1: { gainDb: -3 } }, { track: { gainDb: 2 } }));
    row('track +2 dB and note −3 dB', `${(lvl(tg.audio, 0.4, 1.2) - lvl(audio, 0.4, 1.2)).toFixed(2)} / ${(lvl(tg.audio, 2.35, 2.7) - lvl(audio, 2.35, 2.7)).toFixed(2)}`, 'dB', '+2 / −1 ± 0.05',
      Math.abs(lvl(tg.audio, 0.4, 1.2) - lvl(audio, 0.4, 1.2) - 2) <= 0.05 && Math.abs(lvl(tg.audio, 2.35, 2.7) - lvl(audio, 2.35, 2.7) + 1) <= 0.05);
    const [ba, bb] = truth.breaths[0];
    const br = render(audio, an, edits({}, { regions: [{ id: 'b', from: ba - 0.05, to: bb + 0.05, breathDb: -8 }] }));
    const mid = (ba + bb) / 2;
    row('breath region −8 dB (breath lowered, not removed)', lvl(br.audio, mid - 0.04, mid + 0.04) - lvl(audio, mid - 0.04, mid + 0.04), 'dB', '−8 ± 0.3', Math.abs(lvl(br.audio, mid - 0.04, mid + 0.04) - lvl(audio, mid - 0.04, mid + 0.04) + 8) <= 0.3);
    /* De-essing: the 's' (110 ms before the second note). */
    const sa = truth.preOnsets[1], sb = 2.2;
    const ds = render(audio, an, edits({}, { regions: [{ id: 's', from: sa, to: sb, sibilanceDb: -10 }] }));
    const band = (x, a, b, lo, hi) => { const N = 4096, re = new Float64Array(N), im = new Float64Array(N), i0 = Math.round(((a + b) / 2) * SR) - N / 2; for (let i = 0; i < N; i += 1) re[i] = x[i0 + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); m.fft(re, im); let s = 0; for (let k = Math.round((lo * N) / SR); k <= Math.round((hi * N) / SR); k += 1) s += re[k] ** 2 + im[k] ** 2; return 10 * Math.log10(s); };
    row('de-essing −10 dB: 5–9 kHz in the "s" / below 3 kHz', `${(band(ds.audio, sa, sb, 5000, 9000) - band(audio, sa, sb, 5000, 9000)).toFixed(1)} / ${(band(ds.audio, sa, sb, 200, 3000) - band(audio, sa, sb, 200, 3000)).toFixed(1)}`, 'dB', 'info (dynamic)', null);
    /* Formant shift +2 semitones on tier A (no pitch change): F1 and F2 rise by 12 % ± 3 %, read as in world.mjs —
       `formantShift(out, input)` (same pitch), trusted where a fresh voice with formants 2^(2/12) higher reads 12.2 % within 2 %. */
    {
      const alpha = 2 ** (2 / 12);
      let lo = Infinity, hi = -Infinity, judged = 0, total = 0, far = -1, at = '';
      for (const midi of [45, 57]) for (const vowel of ['a', 'e', 'i', 'o', 'u']) {
        const fn = [{ midi, start: 0.1, end: 1.4, vowel }];
        const S = m.synthVoice(fn, { sr: SR, seed: 4, tail: 0.3 });
        const out = render(S.audio, analysisOf(S.audio, S.truth, fn), edits({ t0: { formantSemitones: 2 } })).audio;
        const control = m.synthVoice(fn, { sr: SR, seed: 4, tail: 0.3, formantScale: alpha }).audio;
        const F = m.FORMANTS[vowel].slice(0, 2);
        const rise = m.formantShift(out, S.audio, SR, 0.3, 1.2, F), ctl = m.formantShift(control, S.audio, SR, 0.3, 1.2, F);
        for (let k = 0; k < 2; k += 1) {
          total += 1;
          if (!(Math.abs(ctl[k] - (alpha - 1)) <= 0.02)) continue;
          judged += 1;
          const r = Number.isFinite(rise[k]) ? rise[k] : -1;
          lo = Math.min(lo, r); hi = Math.max(hi, r);
          if (Math.abs(r - (alpha - 1)) > far) { far = Math.abs(r - (alpha - 1)); at = `${vowel} ${Math.round(cents2hz(midi * 100))} Hz F${k + 1}`; }
        }
      }
      row(`formant shift +2 st (tier A): F1, F2 rise, lowest / highest (trusted ${judged} of ${total})`, `${(lo * 100).toFixed(1)} / ${(hi * 100).toFixed(1)}`, '%', `12 ± 3 (farthest: ${at})`, judged > 0 && lo >= 0.09 && hi <= 0.15);
    }
    /* Robot effect: flat on the semitone. */
    const hard = render(audio, an, edits({}, { track: { hard: true } }));
    const hc = trackCents(hard.audio, 0.5, 1.2, cents2hz(5700));
    const hv = vibratoOf(hc);
    row('robot effect (track.hard): residual vibrato / center error', `${hv.extent.toFixed(2)} / ${(mean(hc) - 5700).toFixed(2)}`, 'ct', '≤ 3 / ≤ 2', hv.extent <= 3 && Math.abs(mean(hc) - 5700) <= 2);
    /* Vibrato scaling. */
    const vo = vibratoOf(trackCents(audio, 0.45, 1.25, cents2hz(5700)));
    const vr = vibratoOf(trackCents(render(audio, an, edits({ t0: { vibratoRateScale: 1.2 } })).audio, 0.45, 1.25, cents2hz(5700)));
    const vd = vibratoOf(trackCents(render(audio, an, edits({ t0: { vibratoDepthScale: 0.5 } })).audio, 0.45, 1.25, cents2hz(5700)));
    row('vibrato rate ×1.2 / depth ×0.5: measured ratios', `${(vr.rate / vo.rate).toFixed(3)} / ${(vd.extent / vo.extent).toFixed(3)}`, '', 'info', null);
  }

  /* -- 10. The async frame, tiers and the fallback after a failing gate. ------------------------------------------------- */
  {
    const notes = [{ midi: 55, start: 0.2, end: 1.2, vowel: 'a' }, { midi: 57, start: 1.4, end: 2.0, vowel: 'o', consonant: 'k' }];
    const { audio, truth } = m.synthVoice(notes, { sr: SR, seed: 8, vibrato: { rate: 5.5, extent: 40 } });
    const an = analysisOf(audio, truth, notes);
    let calls = 0;
    const later = (seg, sr, hop, cents, target, fs, a4) => new Promise((resolve) => { calls += 1; setTimeout(() => resolve(m.tierA(seg, sr, hop, cents, target, fs, a4)), 5); });
    const asked = await m.renderEditsAsync({ audio, sr: SR, ...an, edits: edits({ t0: { centerOffsetCents: 40, tier: 'C' }, t1: { centerOffsetCents: -30 } }), quality: 'final', tiers: { C: later } });
    const viaC = asked.spans.filter((s) => s.tier === 'C').length;
    row('async: a note asking for tier C is rendered by it', `${viaC} span(s), ${calls} call(s)`, '', '≥ 1', viaC >= 1 && calls >= 1 && finite(asked.audio));
    /* A tier-A render whose gate fails in final quality goes to B (a stand-in tier here), and the result says so: tier A forced
       on an "i" at 330 Hz moved −200 ct, where TD-PSOLA's two-period grains leak the strong first harmonic into the second. */
    const hiNotes = [{ midi: 64, start: 0.1, end: 1.4, vowel: 'i' }];
    const hi = m.synthVoice(hiNotes, { sr: SR, seed: 3, tail: 0.3 });
    const broken = analysisOf(hi.audio, hi.truth, hiNotes);
    const forced = edits({ t0: { centerOffsetCents: -200, tier: 'A' } });
    const pre = render(hi.audio, broken, forced, 'preview');
    const failing = pre.gates.filter((g) => !g.ok && g.note === 't0').length;
    let bCalls = 0;
    const fin = render(hi.audio, broken, forced, 'final', { tiers: { B: (...a) => { bCalls += 1; return m.tierA(...a); } } });
    const fb = fin.fallbacks ?? [];
    const okB = fb.some((f) => f.note === 't0' && f.from === 'A' && f.to === 'B') && fin.spans.some((s) => s.tier === 'B') && bCalls >= 1;
    row('final: a note failing a gate on A is re-rendered with B, the result says so', `${fb.map((f) => `${f.note} ${f.from}→${f.to} (${f.gate})`).join(', ') || 'none'}`, '', `fallback (preview: ${failing} failing gate(s), only reported)`, failing > 0 && okB && pre.spans.every((s) => s.tier === 'A'));
  }

  /* -- 11. Speed. ------------------------------------------------------------------------------------------------------- */
  {
    const notes = [{ midi: 57, start: 0.2, end: 0.7, vowel: 'a' }, { midi: 59, start: 0.9, end: 1.9, vowel: 'e', consonant: 'l' }, { midi: 60, start: 2.1, end: 2.6, vowel: 'o', consonant: 't' }];
    const { audio, truth } = m.synthVoice(notes, { sr: SR, seed: 2, vibrato: { rate: 5.5, extent: 45 } });
    const an = analysisOf(audio, truth, notes);
    const e = edits({ t1: { centerOffsetCents: 35 } });
    const times = [];
    for (let k = 0; k < 18; k += 1) { const { ms } = await kit.timed(() => render(audio, an, e)); if (k >= 3) times.push(ms); }
    times.sort((a, b) => a - b);
    row('speed: one 1 s note edit (preview, min of 15)', times[0], 'ms', `≤ 15 (median ${times[Math.floor(times.length / 2)].toFixed(1)} ms, machine shared)`, times[0] <= 15);

    /* A 3-minute take, 100 edited notes, final quality, tier A. */
    let seed = 12345;
    const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
    const long = [];
    let t = 0.3, midi = 57;
    const cons = [undefined, 's', 't', 'k', 'm', 'n', undefined];
    while (t < 178.5) {
      const d = 0.45 + rnd() * 0.6;
      midi = Math.max(50, Math.min(64, midi + Math.round((rnd() - 0.5) * 5)));
      const c = cons[Math.floor(rnd() * cons.length)];
      long.push({ midi, start: t, end: t + d, vowel: ['a', 'e', 'i', 'o', 'u'][Math.floor(rnd() * 5)], consonant: c, consonantMs: c === undefined ? undefined : 60 });
      t += d + (rnd() < 0.3 ? 0.02 : 0.12 + rnd() * 0.2);
    }
    const L = m.synthVoice(long, { sr: SR, seed: 21, vibrato: { rate: 5.5, extent: 35 }, driftRange: 12 });
    const lan = analysisOf(L.audio, L.truth, long);
    const ne = {};
    let k = 0;
    for (let i = 0; i < long.length && k < 100; i += 2, k += 1) {
      const ed = { centerOffsetCents: (rnd() < 0.5 ? -1 : 1) * (8 + rnd() * 52) };
      if (k % 3 === 0) ed.driftScale = 0.5;
      if (k % 5 === 0) ed.onsetShiftMs = (rnd() - 0.5) * 50;
      if (k % 10 === 0) ed.gainDb = -2;
      ne[`t${i}`] = ed;
    }
    const big = edits(ne);
    const runs = [];
    for (let r = 0; r < 2; r += 1) { const { value, ms } = await kit.timed(() => render(L.audio, lan, big, 'final')); runs.push(ms); if (r === 0) checkSplices('3 min', L.audio, value); }
    runs.sort((a, b) => a - b);
    row('speed: 100 edited notes of a 3-minute take (final, tier A, min of 2)', runs[0], 'ms', '≤ 2000', runs[0] <= 2000);
  }
  return rows;
}
