/**
 * 2026-12-25 — CHECKS OF THE PITCH AREA (documentation/CANTORIUM.md §11.2): pYIN (`dsp/pyin.ts`), the fusion and octave repair
 * (`dsp/f0.ts`), the frame features and classes (`dsp/features.ts`), the live tracker (`dsp/live.ts`) and the vocal-percussion hits
 * (`dsp/vpHits.ts`) — all on `bench/synthVoice.ts` material with known truth. Run: `node scripts/app-cantorium-check.mjs pitch`.
 */

const SR = 48000;
const HOP = 0.005;
const VOWELS = ['a', 'e', 'i', 'o', 'u'];

/** A note at `hz` (MIDI number plus the remainder as detune) at a4. */
const noteAt = (hz, a4, start, end, extra = {}) => {
  const mf = 69 + 12 * Math.log2(hz / a4);
  const midi = Math.round(mf);
  return { midi, detune: (mf - midi) * 100, start, end, ...extra };
};

/** The truth as an F0Track. */
const truthTrack = (truth, a4) => {
  const n = truth.cents.length;
  const voiced = new Float32Array(n), conf = new Float32Array(n);
  for (let i = 0; i < n; i += 1) if (!Number.isNaN(truth.cents[i])) { voiced[i] = 1; conf[i] = 1; }
  return { hop: truth.hop, a4, cents: truth.cents, voiced, conf, source: 'truth' };
};

/** SungNotes from the truth: vowel onset to end, the stable part 100 ms in and 60 ms before the end. */
const sungFromTruth = (truth) => truth.vowelOnsets.map((s, i) => ({
  id: `t${i}`, target: i, pre: truth.preOnsets[i], start: s, end: truth.ends[i], stable: [s + 0.1, truth.ends[i] - 0.06], confidence: 1
}));

/** Mean of (est − truth) over the frames of [a, b) s where both have pitch; also how many truth frames there were and were found. */
function frameMean(est, truth, a, b) {
  let s = 0, c = 0, all = 0;
  for (let f = Math.round(a / HOP); f < Math.round(b / HOP); f += 1) {
    const y = truth.cents[f], x = est.cents[f];
    if (Number.isNaN(y)) continue;
    all += 1;
    if (Number.isNaN(x)) continue;
    s += x - y; c += 1;
  }
  return { mean: c > 0 ? s / c : NaN, found: c, all };
}

/** Voicing counts and octave errors of a track against the truth. */
function voicing(est, truth, acc) {
  const n = Math.min(est.cents.length, truth.cents.length);
  for (let f = 0; f < n; f += 1) {
    const t = !Number.isNaN(truth.cents[f]), e = !Number.isNaN(est.cents[f]);
    if (t && e) { acc.tp += 1; if (Math.abs(est.cents[f] - truth.cents[f]) > 600) acc.oct += 1; }
    else if (t) acc.fn += 1;
    else if (e) acc.fp += 1;
  }
}

const median = (v) => { const s = [...v].sort((a, b) => a - b); return s.length === 0 ? NaN : s[Math.floor((s.length - 1) / 2)]; };
const quantile = (v, q) => { const s = [...v].sort((a, b) => a - b); return s.length === 0 ? NaN : s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))]; };

export async function run(kit) {
  const m = await kit.bundle(`
    export { trackPyin } from '${kit.APP}cantorium/dsp/pyin';
    export { fuseF0 } from '${kit.APP}cantorium/dsp/f0';
    export { frameFeatures } from '${kit.APP}cantorium/dsp/features';
    export { LiveTracker } from '${kit.APP}cantorium/dsp/live';
    export { detectHits } from '${kit.APP}cantorium/dsp/vpHits';
    export { decompose } from '${kit.APP}cantorium/dsp/decompose';
    export { synthVoice, synthVP, rng } from '${kit.APP}cantorium/bench/synthVoice';
  `, 'pitch');
  const rows = [];
  const R = (name, value, unit, limit, ok) => rows.push(kit.row('pitch', name, value, unit, limit, ok));
  const acc = { tp: 0, fn: 0, fp: 0, oct: 0 };

  /* -- 1. Center error on stable notes: 42 Hz … 1200 Hz, vowels a/e/i/o/u, vibrato on/off, noise −50/−40 dB, a4 440/442. -- */
  const pitches = [42, 45, 65, 98, 131, 196, 262, 392, 523, 698, 880, 1000, 1200];
  let worst = 0, worstAt = '', worstDec = 0, stableFound = 0, stableAll = 0;
  let config = 0;
  for (const vib of [null, { rate: 5.5, extent: 50 }]) for (const noiseDb of [-50, -40]) for (const a4 of [440, 442]) {
    const notes = [];
    let t = 0.3;
    pitches.forEach((hz, i) => { notes.push(noteAt(hz, a4, t, t + 0.9, { vowel: VOWELS[(i + config) % 5] })); t += 1.2; });
    const { audio, truth } = m.synthVoice(notes, { sr: SR, a4, vibrato: vib, noiseDb, seed: 11 + config });
    const { track } = m.trackPyin(audio, SR, { a4 });
    const sung = sungFromTruth(truth);
    const est = m.decompose(track, null, sung), ref = m.decompose(truthTrack(truth, a4), null, sung);
    sung.forEach((n, i) => {
      const fm = frameMean(track, truth, n.stable[0], n.stable[1]);
      stableFound += fm.found; stableAll += fm.all;
      const e = Number.isNaN(fm.mean) ? Infinity : Math.abs(fm.mean);
      if (e > worst) { worst = e; worstAt = `${pitches[i]} Hz ${VOWELS[(i + config) % 5]}${vib ? ' vib' : ''} ${noiseDb} dB`; }
      worstDec = Math.max(worstDec, Math.abs(est[i].center - ref[i].center));
    });
    voicing(track, truth, acc);
    config += 1;
  }
  R(`f0 center error, stable notes 42–1200 Hz (max |mean est−truth| same frames; worst ${worstAt})`, worst, 'ct', '≤ 3', worst <= 3);
  R('f0 center via decompose(est) − decompose(truth), same notes (max)', worstDec, 'ct', 'measured', null);
  R('f0 frames found in the stable parts', (100 * stableFound) / stableAll, '%', 'measured', null);

  /* The same at 44.1 kHz (another decimation: 14.7 kHz and 3.7 kHz), and the hard vowels i/u at every height with −40 dB. */
  {
    let worst44 = 0, worstHard = 0;
    for (const sr of [44100, 48000]) {
      const notes = [];
      let t = 0.3;
      const hard = [42, 55, 82, 110, 165, 220, 330, 440, 660, 880, 1100];
      for (const hz of sr === 44100 ? pitches : hard) for (const v of sr === 44100 ? ['a'] : ['i', 'u']) { notes.push(noteAt(hz, 440, t, t + 0.7, { vowel: v })); t += 0.95; }
      const { audio, truth } = m.synthVoice(notes, { sr, vibrato: sr === 44100 ? { rate: 6, extent: 40 } : null, noiseDb: -40, seed: 13 });
      const { track } = m.trackPyin(audio, sr);
      for (const n of sungFromTruth(truth)) {
        const fm = frameMean(track, truth, n.stable[0], n.stable[1]);
        const e = Number.isNaN(fm.mean) ? Infinity : Math.abs(fm.mean);
        if (sr === 44100) worst44 = Math.max(worst44, e); else worstHard = Math.max(worstHard, e);
      }
      voicing(track, truth, acc);
    }
    R('f0 center error at 44.1 kHz, 42–1200 Hz with vibrato (max)', worst44, 'ct', '≤ 3', worst44 <= 3);
    R('f0 center error, vowels i and u 42–1100 Hz, −40 dB (max)', worstHard, 'ct', '≤ 3', worstHard <= 3);
  }

  /* Voicing onsets: the first voiced frame after silence or a consonant, against the truth's (voice above a fifth of its level). */
  {
    const notes = [];
    let t = 0.3;
    const cons = [undefined, 's', 't', 'k', 'p', 'm', 'n', 'sz'];
    for (let i = 0; i < 32; i += 1) { notes.push({ midi: 40 + ((i * 7) % 31), start: t, end: t + 0.5, vowel: VOWELS[i % 5], consonant: cons[i % 8], consonantMs: 80 }); t += 0.9; }
    const { audio, truth } = m.synthVoice(notes, { sr: SR, noiseDb: -55, seed: 8 });
    const { track } = m.trackPyin(audio, SR);
    const late = [], early = [];
    notes.forEach((n) => {
      const a = Math.round((n.start - 0.12) / HOP);
      let ft = -1, fe = -1, lt = -1, le = -1;
      for (let f = a; f < a + 60; f += 1) { if (ft < 0 && !Number.isNaN(truth.cents[f])) ft = f; if (fe < 0 && !Number.isNaN(track.cents[f])) fe = f; }
      for (let f = Math.round(n.end / HOP) - 20; f < Math.round(n.end / HOP) + 40; f += 1) { if (!Number.isNaN(truth.cents[f])) lt = f; if (!Number.isNaN(track.cents[f])) le = f; }
      late.push((fe - ft) * HOP * 1000);
      early.push((le - lt) * HOP * 1000);
    });
    R('voicing onset after silence or consonants: est − truth (median / max |Δ|)', `${median(late)} / ${Math.max(...late.map(Math.abs))}`, 'ms', 'measured', null);
    R('voicing end: est − truth (median / max |Δ|)', `${median(early)} / ${Math.max(...early.map(Math.abs))}`, 'ms', 'measured', null);
  }

  /* -- 2. Vibrato rate and extent through decompose: 4.5–7 Hz, ±20–±80 ct, at 110/220/440 Hz. -- */
  let rateErr = 0, extErr = 0, extErrRef = 0, missingVib = 0, vibNotes = 0;
  for (const rate of [4.5, 5.5, 6.5, 7]) for (const extent of [20, 50, 80]) {
    const notes = [110, 220, 440].map((hz, i) => noteAt(hz, 440, 0.3 + i * 1.9, 0.3 + i * 1.9 + 1.6, { vowel: VOWELS[i + 1] }));
    const { audio, truth } = m.synthVoice(notes, { sr: SR, vibrato: { rate, extent }, noiseDb: -50, seed: Math.round(rate * 10 + extent) });
    const { track } = m.trackPyin(audio, SR);
    const sung = sungFromTruth(truth);
    const est = m.decompose(track, null, sung), ref = m.decompose(truthTrack(truth, 440), null, sung);
    est.forEach((s, i) => {
      vibNotes += 1;
      if (s.vibrato === null) { missingVib += 1; return; }
      rateErr = Math.max(rateErr, Math.abs(s.vibrato.rate - rate));
      extErr = Math.max(extErr, Math.abs(s.vibrato.extent / extent - 1));
      if (ref[i].vibrato !== null) extErrRef = Math.max(extErrRef, Math.abs(s.vibrato.extent / ref[i].vibrato.extent - 1));
    });
    voicing(track, truth, acc);
  }
  R(`vibrato found on notes with vibrato (${vibNotes})`, vibNotes - missingVib, 'notes', `= ${vibNotes}`, missingVib === 0);
  R('vibrato rate error, 4.5–7 Hz (max)', rateErr, 'Hz', '≤ 0.2', rateErr <= 0.2);
  R('vibrato extent error against the synthesised extent, ±20–80 ct (max)', 100 * extErr, '%', '≤ 10', extErr <= 0.1);
  R('vibrato extent error against decompose of the truth curve (max)', 100 * extErrRef, '%', 'measured', null);
  /* Bass notes: the two-period window is long (55 Hz: 25 ms + the lag) and smooths a fast vibrato. */
  {
    let worstBass = 0;
    for (const rate of [4.5, 5.5, 7]) for (const extent of [20, 50]) {
      const notes = [55, 82].map((hz, i) => noteAt(hz, 440, 0.3 + i * 1.9, 0.3 + i * 1.9 + 1.6, { vowel: 'o' }));
      const { audio, truth } = m.synthVoice(notes, { sr: SR, vibrato: { rate, extent }, noiseDb: -50, seed: 21 });
      const est = m.decompose(m.trackPyin(audio, SR).track, null, sungFromTruth(truth));
      for (const sh of est) worstBass = Math.max(worstBass, sh.vibrato === null ? 1 : Math.abs(sh.vibrato.extent / extent - 1));
    }
    R('vibrato extent error at 55 and 82 Hz (bass), 4.5–7 Hz (max)', 100 * worstBass, '%', 'measured', null);
  }

  /* -- 3. Phrases: legato leaps (an octave too), scoops, overshoot, drift, consonants, breaths — three voices. -- */
  const phrases = [];
  const voices = [
    { name: 'bass', lo: 36, scale: 0.85, vowelSet: ['o', 'a', 'u'] },
    { name: 'tenor', lo: 50, scale: 1, vowelSet: ['a', 'e', 'o'] },
    { name: 'soprano', lo: 64, scale: 1.15, vowelSet: ['a', 'i', 'e'] }
  ];
  const consonants = ['s', 't', 'k', 'm', 'n', 'sz', 'p', 'l'];
  for (const [vi, v] of voices.entries()) {
    const r = m.rng(100 + vi);
    const notes = [];
    let t = 0.3;
    const steps = [0, 2, 4, 5, 7, 12, 7, 5, 4, 2, 0, 7, 0, 9, 5, 12, 0];
    steps.forEach((s, i) => {
      const dur = 0.25 + r() * 0.5;
      const legato = i % 4 !== 0;
      const start = legato ? t : t + 0.12;
      const extra = { vowel: v.vowelSet[i % 3] };
      if (!legato) Object.assign(extra, { consonant: consonants[i % consonants.length], consonantMs: 60 + Math.round(r() * 40) });
      if (i % 5 === 4) Object.assign(extra, { final: i % 2 ? 's' : 't' });
      notes.push({ midi: v.lo + s, start, end: start + dur, detune: (r() - 0.5) * 30, ...extra });
      t = start + dur + (legato ? 0.01 : 0.3 + r() * 0.3);
    });
    const { audio, truth } = m.synthVoice(notes, {
      sr: SR, vibrato: { rate: 5.8, extent: 35, onset: 0.2 }, driftRange: 12, scoop: { depth: -60, ms: 80 }, overshoot: { depth: 25, ms: 70 },
      preparation: { depth: 15, ms: 60 }, fine: 3, sag: -10, breathGap: 0.3, breathDb: -40, noiseDb: -55, formantScale: v.scale, seed: 200 + vi
    });
    const { track, candidates } = m.trackPyin(audio, SR);
    phrases.push({ audio, truth, track, candidates, notes });
    voicing(track, truth, acc);
  }
  const precision = acc.tp / (acc.tp + acc.fp), recall = acc.tp / (acc.tp + acc.fn);
  R('voicing F-measure (all material; truth voiced = amplitude > 0.2)', (200 * precision * recall) / (precision + recall), '%', 'measured', null);
  R('voicing precision / recall', `${(100 * precision).toFixed(1)} / ${(100 * recall).toFixed(1)}`, '%', 'measured', null);
  R('octave errors (frames > 600 ct off) among voiced frames', (100 * acc.oct) / acc.tp, '%', '≤ 1', acc.oct / acc.tp <= 0.01);

  /* -- 4. Fusion and octave repair. -- */
  {
    const { truth, track, candidates } = phrases[1];
    const same = m.fuseF0([track], candidates, null);
    let maxDiff = 0, voicingChanged = 0;
    for (let i = 0; i < track.cents.length; i += 1) {
      const a = track.cents[i], b = same.cents[i];
      if (Number.isNaN(a) !== Number.isNaN(b)) voicingChanged += 1;
      else if (!Number.isNaN(a)) maxDiff = Math.max(maxDiff, Math.abs(a - b));
    }
    R('fusion: one track, no prior — max |change|', maxDiff, 'ct', '< 0.01, voicing unchanged', maxDiff < 0.01 && voicingChanged === 0);

    /* The prior: the written note of each truth note over its frames (what the alignment pass gives), sigma 60 ct. */
    const priorOf = (tr, shift = 0) => {
      const mu = new Float32Array(tr.cents.length).fill(NaN);
      tr.centers.forEach((c, k) => {
        for (let f = Math.round(tr.preOnsets[k] / HOP); f <= Math.round(tr.ends[k] / HOP) && f < mu.length; f += 1) mu[f] = Math.round(c / 100) * 100 + shift;
      });
      return (f) => (f >= 0 && f < mu.length && !Number.isNaN(mu[f]) ? { cents: mu[f], sigma: 60 } : null);
    };
    const changed = (a, b) => {
      let n = 0;
      for (let i = 0; i < a.cents.length; i += 1) {
        if (Number.isNaN(a.cents[i]) !== Number.isNaN(b.cents[i])) n += 1;
        else if (!Number.isNaN(a.cents[i]) && Math.abs(a.cents[i] - b.cents[i]) > 1) n += 1;
      }
      return n;
    };
    const withPrior = m.fuseF0([track], candidates, priorOf(truth));
    R('fusion: one good track + candidates + agreeing prior — frames changed > 1 ct', changed(track, withPrior), 'frames', '0', changed(track, withPrior) === 0);
    const lowPrior = m.fuseF0([track], candidates, priorOf(truth, -1200));
    R('fusion: prior an octave below the singer throughout — frames changed', changed(track, lowPrior), 'frames', '0 (octave guard)', changed(track, lowPrior) === 0);

    /* Injected octave errors: 20 % of the frames of each of three long notes jumped +1200 ct (a contiguous block), conf kept. */
    const bad = { ...track, cents: track.cents.slice(), source: 'pyin' };
    const injected = [];
    const longNotes = truth.vowelOnsets.map((s, k) => [s, truth.ends[k], k]).filter(([s, e]) => e - s > 0.45).slice(0, 3);
    for (const [s, e] of longNotes) {
      const a = Math.round(s / HOP), b = Math.round(e / HOP);
      const from = a + Math.round((b - a) * 0.4), to = from + Math.round((b - a) * 0.2);
      for (let f = from; f < to; f += 1) if (!Number.isNaN(bad.cents[f])) { bad.cents[f] += 1200; injected.push(f); }
    }
    const left = (fused) => injected.filter((f) => Number.isNaN(fused.cents[f]) || Math.abs(fused.cents[f] - truth.cents[f]) > 600).length;
    /* A second, clean-ish tracker: the truth with 4 ct noise and 5 % dropouts, conf 0.8. */
    const r = m.rng(9);
    const second = { hop: HOP, a4: 440, cents: new Float32Array(truth.cents.length).fill(NaN), voiced: new Float32Array(truth.cents.length), conf: new Float32Array(truth.cents.length), source: 'other' };
    for (let i = 0; i < truth.cents.length; i += 1) {
      if (Number.isNaN(truth.cents[i]) || r() < 0.05) continue;
      second.cents[i] = truth.cents[i] + (r() + r() + r() - 1.5) * 4 * 2;
      second.voiced[i] = 0.9; second.conf[i] = 0.8;
    }
    const byTrack = m.fuseF0([bad, second], null, null);
    const byPrior = m.fuseF0([bad], null, priorOf(truth));
    const byBoth = m.fuseF0([bad], candidates, priorOf(truth));
    const pct = (fused) => (100 * left(fused)) / injected.length;
    R(`octave repair with a second tracker (${injected.length} injected frames; share left wrong)`, pct(byTrack), '%', '≤ 1', pct(byTrack) <= 1);
    R('octave repair with the score prior only', pct(byPrior), '%', '≤ 1', pct(byPrior) <= 1);
    R('octave repair with candidates + prior', pct(byBoth), '%', '≤ 1', pct(byBoth) <= 1);
    R('octave errors left without help (one track, no prior: unchanged by design)', pct(m.fuseF0([bad], candidates, null)), '%', 'measured', null);
    /* Unvoiced stays unvoiced in every fusion above. */
    let invented = 0;
    for (const fused of [byTrack, byPrior, byBoth, withPrior]) {
      for (let i = 0; i < fused.cents.length; i += 1) if (!Number.isNaN(fused.cents[i]) && Number.isNaN(bad.cents[i]) && Number.isNaN(second.cents[i]) && Number.isNaN(track.cents[i])) invented += 1;
    }
    R('fusion: pitch invented where every tracker is unvoiced', invented, 'frames', '0', invented === 0);
  }

  /* -- 5. Frame features and classes (lyrics option B). -- */
  {
    const notes = [];
    const r = m.rng(31);
    let t = 0.4;
    const cons = ['s', 'sz', 't', 'k', 'p', 's', 't', 'sz'];
    for (let i = 0; i < 16; i += 1) {
      const dur = 0.35 + r() * 0.3;
      const extra = { vowel: VOWELS[i % 5], consonant: cons[i % cons.length], consonantMs: 70 + Math.round(r() * 40) };
      if (i % 3 === 2) Object.assign(extra, { final: i % 2 ? 's' : 't', finalMs: 90 });
      notes.push({ midi: 52 + ((i * 5) % 12), start: t, end: t + dur, ...extra });
      t += dur + (i % 4 === 3 ? 0.9 : 0.35);
    }
    const { audio, truth } = m.synthVoice(notes, { sr: SR, vibrato: { rate: 5.5, extent: 30 }, breathGap: 0.5, breathDb: -36, noiseDb: -60, seed: 41 });
    const { track } = m.trackPyin(audio, SR);
    const f = m.frameFeatures(audio, SR, track);
    const n = f.cls.length;
    const truthCls = new Uint8Array(n);
    const set = (a, b, c) => { for (let i = Math.max(0, Math.round(a / HOP)); i < Math.min(n, Math.round(b / HOP)); i += 1) truthCls[i] = c; };
    for (let i = 0; i < Math.min(n, truth.cents.length); i += 1) if (!Number.isNaN(truth.cents[i])) truthCls[i] = 1;
    notes.forEach((nt, k) => {
      if (nt.consonant !== undefined) set(truth.preOnsets[k], truth.vowelOnsets[k], 2);
      if (nt.final !== undefined) set(nt.end, nt.end + (nt.finalMs ?? 90) / 1000, 2);
    });
    for (const [a, b] of truth.breaths) set(a, b, 3);
    /* Frames near a truth boundary are not scored (the attack and release below the truth's 0.2 amplitude are ambiguous). */
    const guard = 3;
    const hits = [0, 0, 0, 0], totals = [0, 0, 0, 0];
    let ok = 0, all = 0;
    for (let i = guard; i < n - guard; i += 1) {
      let edge = false;
      for (let k = i - guard; k <= i + guard; k += 1) if (truthCls[k] !== truthCls[i]) edge = true;
      if (edge) continue;
      all += 1; totals[truthCls[i]] += 1;
      if (f.cls[i] === truthCls[i]) { ok += 1; hits[truthCls[i]] += 1; }
    }
    R('frame classes: accuracy on synthesised vowels, consonants, breaths, silence', (100 * ok) / all, '%', 'measured', null);
    R('frame classes: recall silence / voiced / unvoiced / breath', hits.map((h, c) => (totals[c] > 0 ? ((100 * h) / totals[c]).toFixed(0) : '–')).join(' / '), '%', 'measured', null);
    let sibS = 0, cs = 0, sibV = 0, cv = 0;
    notes.forEach((nt, k) => {
      if (nt.consonant !== 's') return;
      for (let i = Math.round(truth.preOnsets[k] / HOP) + 2; i < Math.round(truth.vowelOnsets[k] / HOP) - 2; i += 1) { sibS += f.sibDb[i]; cs += 1; }
      for (let i = Math.round((truth.vowelOnsets[k] + 0.1) / HOP); i < Math.round((truth.ends[k] - 0.05) / HOP); i += 1) { sibV += f.sibDb[i]; cv += 1; }
    });
    const sibDelta = sibS / cs - sibV / cv;
    R('sibilance band: "s" against the vowel after it (mean sibDb)', sibDelta, 'dB', '≥ 10', sibDelta >= 10);
  }

  /* -- 6. The live tracker against offline pYIN on held notes; time per 128-sample block. -- */
  {
    let worstLive = 0, frames = 0, blocks = 0, ms = 0;
    for (const [sr, hz] of [[SR, 110], [SR, 220], [SR, 440], [SR, 880], [44100, 165], [44100, 660]]) {
      const { audio } = m.synthVoice([noteAt(hz, 440, 0.2, 2.2, { vowel: 'a' })], { sr, vibrato: { rate: 5.5, extent: 40 }, noiseDb: -50, seed: 5 });
      const { track } = m.trackPyin(audio, sr);
      const live = new m.LiveTracker(sr);
      const got = [];
      for (let s = 0; s < audio.length; s += 128) {
        const block = audio.subarray(s, Math.min(audio.length, s + 128));
        const t0 = performance.now();
        const out = live.push(block);
        ms += performance.now() - t0;
        blocks += 1;
        for (const fr of out) got.push(fr);
      }
      const errs = [];
      for (const fr of got) {
        if (fr.t < 0.45 || fr.t > 2.1 || Number.isNaN(fr.cents)) continue;
        const pos = fr.t / HOP, a = Math.floor(pos), w = pos - a;
        const ca = track.cents[a], cb = track.cents[a + 1];
        if (Number.isNaN(ca) || Number.isNaN(cb)) continue;
        errs.push(Math.abs(fr.cents - (ca + (cb - ca) * w)));
      }
      frames += errs.length;
      worstLive = Math.max(worstLive, errs.reduce((s, e) => s + e, 0) / Math.max(1, errs.length));
    }
    R('live tracker vs offline pYIN, held notes 110–880 Hz with vibrato, 48 and 44.1 kHz (mean |Δ|, worst note)', worstLive, 'ct', '≤ 10', worstLive <= 10 && frames > 500);
    R('live tracker time per 128-sample block (average)', ms / blocks, 'ms', '< 0.2', ms / blocks < 0.2);
    const big = new m.LiveTracker(SR);
    const { audio } = m.synthVoice([noteAt(220, 440, 0.1, 1.5)], { sr: SR, seed: 6 });
    const out = big.push(audio);
    R('live tracker: one push of 1.5 s computes only the latest frames', out.length, 'frames', '≤ 2', out.length <= 2 && out.length >= 1);
    /* A phrase with consonants, scoops and breaths, against the truth. */
    const notes = [];
    const r = m.rng(3);
    let t = 0.3;
    const cons = ['s', 't', 'k', 'p', 'm', 'n', 'sz', undefined];
    for (let i = 0; i < 30; i += 1) {
      const dur = 0.2 + r() * 0.4, legato = i % 3 !== 0, start = legato ? t : t + 0.1;
      notes.push({ midi: 45 + Math.floor(r() * 24), start, end: start + dur, vowel: VOWELS[i % 5], consonant: legato ? undefined : cons[i % 8] });
      t = start + dur + (legato ? 0.01 : 0.25);
    }
    const phrase = m.synthVoice(notes, { sr: SR, vibrato: { rate: 5.5, extent: 40 }, noiseDb: -55, breathGap: 0.3, scoop: { depth: -50, ms: 70 }, seed: 9 });
    const live = new m.LiveTracker(SR);
    let both = 0, octave = 0, wide = 0;
    for (let s = 0; s < phrase.audio.length; s += 128) {
      for (const fr of live.push(phrase.audio.subarray(s, s + 128))) {
        const y = phrase.truth.cents[Math.round(fr.t / HOP)];
        if (Number.isNaN(fr.cents) || Number.isNaN(y)) continue;
        both += 1;
        const d = Math.abs(fr.cents - y);
        if (d > 600) octave += 1; else if (d > 50) wide += 1;
      }
    }
    R('live tracker on a phrase (consonants, scoops, leaps): octave errors / frames > 50 ct off', `${((100 * octave) / both).toFixed(2)} / ${((100 * wide) / both).toFixed(1)}`, '%', 'measured', null);
  }

  /* -- 7. Vocal percussion: hits found, kinds, onset precision. -- */
  {
    /* A groove of 16ths at 125 ms with ±10 ms of play, hat pairs 60 ms apart, each hit at its own level (−18 … 0 dB), a room floor. */
    const r = m.rng(77);
    const truthHits = [];
    const kinds = ['kick', 'snare', 'hat'];
    for (let slot = 0; slot < 96; slot += 1) {
      const at = 0.3 + slot * 0.125 + (r() - 0.5) * 0.02;
      const beat = slot % 4;
      const kind = beat === 0 ? (slot % 8 === 0 ? 'kick' : 'snare') : r() < 0.35 ? null : kinds[Math.floor(r() * 3)];
      if (kind === null) continue;
      truthHits.push({ at, kind });
      if (kind === 'hat' && r() < 0.4) truthHits.push({ at: at + 0.06, kind: 'hat' });
    }
    const length = 0.3 + 96 * 0.125 + 0.5;
    const gains = truthHits.map(() => 10 ** ((-18 * r()) / 20));
    const mixed = new Float32Array(Math.ceil(length * SR));
    truthHits.forEach((h, k) => {
      const one = m.synthVP([h], SR, length, 3 + k);
      for (let i = 0; i < one.length; i += 1) mixed[i] += one[i] * gains[k];
    });
    for (let i = 0; i < mixed.length; i += 1) mixed[i] += (r() - 0.5) * 0.002;
    const f = m.frameFeatures(mixed, SR, null);
    const found = m.detectHits(mixed, SR, f);
    const used = new Set();
    const errs = [];
    let kindOk = 0;
    for (const h of truthHits) {
      let best = -1, bd = 0.03;
      found.forEach((g, k) => { const d = Math.abs(g.at - h.at); if (!used.has(k) && d < bd) { bd = d; best = k; } });
      if (best < 0) continue;
      used.add(best);
      errs.push(bd * 1000);
      if (found[best].kind === h.kind) kindOk += 1;
    }
    R(`VP hits found (${truthHits.length} hits, −18…0 dB, hat pairs 60 ms apart)`, (100 * errs.length) / truthHits.length, '%', '≥ 95', errs.length >= 0.95 * truthHits.length);
    R('VP extra hits (no truth within 30 ms)', found.length - used.size, 'hits', 'measured', null);
    R('VP kind accuracy (kick / snare / hat)', (100 * kindOk) / Math.max(1, errs.length), '%', 'measured', null);
    R('VP onset error (median |Δ|)', median(errs), 'ms', '≤ 5', median(errs) <= 5);
    R('VP onset error (90th percentile)', quantile(errs, 0.9), 'ms', 'measured', null);
  }

  /* -- 8. Speed: pYIN and the features of a 3-minute take at 48 kHz. -- */
  {
    const notes = [];
    const r = m.rng(55);
    let t = 0.2;
    while (t < 179) {
      const dur = 0.2 + r() * 0.6;
      notes.push({ midi: 45 + Math.floor(r() * 24), start: t, end: Math.min(179.5, t + dur), vowel: VOWELS[Math.floor(r() * 5)], consonant: r() < 0.3 ? 's' : undefined });
      t += dur + (r() < 0.2 ? 0.4 : 0.02);
    }
    const { audio } = m.synthVoice(notes, { sr: SR, vibrato: { rate: 5.5, extent: 40 }, noiseDb: -55, breathGap: 0.3, seed: 66, tail: 180 - t });
    const t0 = performance.now();
    const { track } = m.trackPyin(audio, SR);
    const t1 = performance.now();
    m.frameFeatures(audio, SR, track);
    const t2 = performance.now();
    const seconds = audio.length / SR;
    R(`speed: pYIN, ${seconds.toFixed(0)} s at 48 kHz`, (t1 - t0) / 1000, 's', '≤ 5', (t1 - t0) / 1000 <= 5);
    R('speed: frame features (with classes)', (t2 - t1) / 1000, 's', 'measured', null);
    R('speed: pYIN + features together', (t2 - t0) / 1000, 's', '≤ 8', (t2 - t0) / 1000 <= 8);
  }
  return rows;
}
