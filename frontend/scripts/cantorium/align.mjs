/**
 * 2026-12-25 — CHECK AREA `align` (documentation/CANTORIUM.md §11.2): score alignment, free mode, key detection, measures and the
 * full analysis pipeline, on synthetic sung takes with known truth (`bench/synthVoice.ts`).
 *
 *   alignment   100 % of the sung notes mapped to the right written note on clean renders (rubato ±100 ms, per-note timing
 *               errors ±40 ms and detune ±30 ct, legato, consonant onsets, breaths between phrases) in three ranges; median vowel-
 *               onset error ≤ 20 ms; the 90th percentile written down;
 *   robustness  a skipped note, an extra note, a late entry (300 ms), a repeated pitch split at its consonants, nasal consonants,
 *               a held note cut short — measured;
 *   free mode   12 notes with vibrato → 12 notes; a G major melody → G major;
 *   measures    pitch error = injected detune ±3 ct; onset = injected timing error ±10 ms;
 *   pipeline    a 3-minute 48 kHz take (≈ 300 notes) analysed end to end ≤ 15 s, the stage times as rows;
 *   placement   a take placed 70 ms late as a whole (a device latency underestimated, decision 48): the lag found within 8 ms and
 *               sure, the take placed right not sure, the timing suggestions, the timing macro and the take score no worse than for
 *               the take placed right, and after the move it offers the take sits within 5 ms; `placementOf` on made-up notes.
 *
 * While the pitch tracker and the features (agent "pitch") are stubs, the alignment rows run on a stand-in built here: the
 * synthesiser's own pitch truth with a little noise, and frame features from the audio. The row "f0 source" says which was used.
 */

const ALIGN_SR = 48000;

/** A seeded generator (mulberry32). */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CONS_MS = { s: 100, sz: 120, t: 50, k: 55, p: 45, m: 70, n: 70, l: 60, w: 60 };
const isStub = (e) => e instanceof Error && /not built yet/.test(e.message);

/**
 * A melody: written notes (beats) and how they are sung. `spec` items: { midi, beats, cons?, legato?, rest? (beats after) }.
 * Returns the synth notes, the written targets (session times = take time + offset) and the truth per written note.
 */
function makeTake(spec, o = {}) {
  const bpm = o.bpm ?? 100, spb = 60 / bpm, lead = o.lead ?? 0.6, offset = o.offset ?? 0;
  const r = rng(o.seed ?? 3);
  const rubato = o.rubato ?? 0.1, jitter = o.jitter ?? 0.04, detuneMax = o.detune ?? 30;
  const ph = r() * 6.28;
  const rub = (t) => rubato * (0.7 * Math.sin((2 * Math.PI * t) / 9 + ph) + 0.3 * Math.sin((2 * Math.PI * t) / 3.7 + 2 * ph));
  let t = lead;
  const written = spec.map((n) => {
    const w = { ...n, start: t, end: t + n.beats * spb };
    t = w.end + (n.rest ?? 0) * spb;
    return w;
  });
  /* Sung onsets: written + rubato + jitter (monotonic, at least 120 ms apart). */
  const onsets = [];
  written.forEach((w, i) => {
    let on = w.start + rub(w.start) + (o.timing?.[i] ?? (r() * 2 - 1) * jitter) + (o.late?.[i] ?? 0);
    if (i > 0) on = Math.max(on, onsets[i - 1] + 0.12);
    onsets.push(on);
  });
  const detunes = written.map((_, i) => o.detunes?.[i] ?? Math.round((r() * 2 - 1) * detuneMax));
  const synth = [];
  const truth = [];
  for (let i = 0; i < written.length; i += 1) {
    const w = written[i];
    if (o.skip?.includes(i)) { truth.push(null); continue; }
    const next = written[i + 1];
    const nextOn = i + 1 < written.length ? onsets[i + 1] : Infinity;
    const nextCons = next?.cons === undefined ? 0 : (CONS_MS[next.cons] ?? 70) / 1000;
    let end;
    if (next !== undefined && next.legato === true && next.cons === undefined && (w.rest ?? 0) === 0 && !o.skip?.includes(i + 1)) end = nextOn;
    else if ((w.rest ?? 0) > 0 || next === undefined) end = w.end + rub(w.end) - 0.05;
    else end = nextOn - nextCons - 0.04;
    if (o.cut?.[i] !== undefined) end = onsets[i] + o.cut[i];
    end = Math.max(end, onsets[i] + 0.1);
    const note = { midi: w.midi, start: onsets[i], end, vowel: w.vowel ?? 'a', detune: detunes[i] };
    if (w.cons !== undefined) { note.consonant = w.cons; note.consonantMs = CONS_MS[w.cons] ?? 70; }
    synth.push(note);
    truth.push({ on: onsets[i], pre: w.cons === undefined ? onsets[i] : onsets[i] - (CONS_MS[w.cons] ?? 70) / 1000, end, detune: detunes[i], timing: onsets[i] - w.start, midi: w.midi });
  }
  for (const x of o.extra ?? []) synth.push(x);
  synth.sort((a, b) => a.start - b.start);
  const targets = written.map((w, i) => ({
    id: `P1/1/${i}`, index: i, start: w.start + offset, end: w.end + offset, startQ: 0, endQ: 0, midi: w.midi, measure: 1, beat: 1, lyric: `la${i}`
  }));
  return { synth, targets, truth, written };
}

/** A stand-in f0 track from the synthesiser's truth (±1 ct noise) and features from the audio. */
function standIn(audio, sr, truth) {
  const hop = 0.005;
  const n = truth.cents.length;
  const r = rng(11);
  const cents = new Float32Array(n), voiced = new Float32Array(n), conf = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const c = truth.cents[i];
    if (Number.isNaN(c)) { cents[i] = NaN; continue; }
    cents[i] = c + (r() - 0.5) * 2;
    voiced[i] = 1; conf[i] = 1;
  }
  const rmsDb = new Float32Array(n), zcr = new Float32Array(n), cls = new Uint8Array(n), onset = new Float32Array(n);
  const half = Math.round(0.006 * sr);
  for (let i = 0; i < n; i += 1) {
    const c = Math.round(i * hop * sr);
    let e = 0, z = 0, cnt = 0;
    for (let k = Math.max(1, c - half); k < Math.min(audio.length, c + half); k += 1) { e += audio[k] * audio[k]; if ((audio[k] >= 0) !== (audio[k - 1] >= 0)) z += 1; cnt += 1; }
    rmsDb[i] = cnt > 0 && e > 0 ? 10 * Math.log10(e / cnt) : -120;
    zcr[i] = cnt > 0 ? (z / cnt) * sr : 0;
    cls[i] = !Number.isNaN(cents[i]) ? 1 : rmsDb[i] < -58 ? 0 : zcr[i] > 2500 ? 2 : 3;
  }
  for (let i = 0; i < n; i += 1) onset[i] = Math.max(0, Math.min(1, (rmsDb[i] - rmsDb[Math.max(0, i - 3)]) / 20));
  const zeros = new Float32Array(n);
  const track = { hop, a4: 440, cents, voiced, conf, source: 'truth+noise' };
  const features = { hop, rmsDb, peakDb: rmsDb, flatness: zeros, zcr, hf: zeros, sibDb: zeros, lowDb: zeros, flux: onset, onset, cls };
  return { track, features };
}

/** Evaluate an alignment against the truth of the written notes. */
function score(al, truth) {
  const byId = new Map(al.notes.map((n) => [n.id, n]));
  let sung = 0, right = 0;
  const onsetErr = [];
  const wrong = [];
  truth.forEach((tr, i) => {
    if (tr === null) return;
    sung += 1;
    const n = byId.get(`t${i}`);
    if (n === undefined) { wrong.push(`t${i} missing`); return; }
    const ov = Math.min(n.end, tr.end) - Math.max(n.start, tr.on);
    if (ov >= 0.5 * (tr.end - tr.on)) { right += 1; onsetErr.push(Math.abs(n.start - tr.on) * 1000); }
    else wrong.push(`t${i} at ${n.start.toFixed(3)}–${n.end.toFixed(3)} (truth ${tr.on.toFixed(3)}–${tr.end.toFixed(3)})`);
  });
  const extras = al.notes.filter((n) => n.target === null).length;
  return { sung, right, onsetErr, wrong, extras };
}

const quant = (v, q) => { if (v.length === 0) return NaN; const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.round(q * (s.length - 1)))]; };

/* The melodies. */
const PHRASES = [
  [
    { midi: 0, beats: 1 }, { midi: 2, beats: 1, cons: 't' }, { midi: 4, beats: 1, legato: true }, { midi: 5, beats: 0.5, cons: 'm' },
    { midi: 7, beats: 0.5, legato: true }, { midi: 9, beats: 1, cons: 's' }, { midi: 7, beats: 1, legato: true }, { midi: 4, beats: 2, cons: 'l', rest: 1 }
  ],
  [
    { midi: 5, beats: 1, cons: 'p' }, { midi: 5, beats: 1, cons: 'k' }, { midi: 4, beats: 0.5, legato: true }, { midi: 2, beats: 0.5, legato: true },
    { midi: 0, beats: 1, cons: 'n' }, { midi: 2, beats: 1, cons: 'sz' }, { midi: 4, beats: 1.5, legato: true }, { midi: 2, beats: 1.5, cons: 't', rest: 1 }
  ],
  [
    { midi: 7, beats: 1, cons: 's' }, { midi: 9, beats: 0.5, legato: true }, { midi: 11, beats: 0.5, legato: true }, { midi: 12, beats: 1, cons: 'k' },
    { midi: 11, beats: 1, cons: 'w' }, { midi: 9, beats: 1, legato: true }, { midi: 7, beats: 1, cons: 'p' }, { midi: 0, beats: 3, cons: 'm' }
  ]
];
const melodyAt = (base) => PHRASES.flat().map((n) => ({ ...n, midi: base + n.midi }));

export async function run(kit) {
  const A = kit.APP;
  const m = await kit.bundle(`
    export { alignToScore } from '${A}cantorium/dsp/align';
    export { freeNotes, detectKey, snapTargets } from '${A}cantorium/dsp/freeNotes';
    export { measureNotes } from '${A}cantorium/dsp/measure';
    export { crossCheckLyrics } from '${A}cantorium/dsp/align/lyricCheck';
    export { analyseTake } from '${A}cantorium/dsp/pipeline';
    export { placementOf, againstPlacement } from '${A}cantorium/dsp/placement';
    export { applyMacros } from '${A}cantorium/dsp/macros';
    export { scoreTake } from '${A}cantorium/dsp/takes';
    export { decompose } from '${A}cantorium/dsp/decompose';
    export { trackPyin } from '${A}cantorium/dsp/pyin';
    export { frameFeatures } from '${A}cantorium/dsp/features';
    export { detectHits } from '${A}cantorium/dsp/vpHits';
    export { synthVoice, synthVP } from '${A}cantorium/bench/synthVoice';
    export { parseMusicXml } from '${A}music/score/musicxml';
    export { voicesOf, timedNotes } from '${A}music/score/tempo';
  `, 'align');
  const rows = [];
  const R = (name, value, unit, limit, ok) => rows.push(kit.row('align', name, value, unit, limit, ok));

  /* Pitch and features: the real ones when built, else the stand-in. */
  let source = 'pyin';
  const analyse = (audio, truth) => {
    if (source === 'pyin') {
      try {
        const { track } = m.trackPyin(audio, ALIGN_SR);
        const features = m.frameFeatures(audio, ALIGN_SR, track);
        return { track, features };
      } catch (e) {
        if (!isStub(e)) throw e;
        source = 'stand-in (truth + noise)';
      }
    }
    return standIn(audio, ALIGN_SR, truth);
  };
  const synth = (notes, opts = {}) => m.synthVoice(notes, { sr: ALIGN_SR, vibrato: { rate: 5.5, extent: 50 }, fine: 3, breathGap: 0.35, noiseDb: -70, seed: 5, ...opts });

  /* -- 1. Alignment on clean renders: three ranges, two seeds each (room noise at −70 and −48 dBFS) ------------------- */
  let sung = 0, right = 0, extras = 0;
  const errs = [];
  const wrongAll = [];
  /* The same takes without the score (free mode): how many notes it finds, and its onsets against the nearest sung note. */
  let freeExact = 0, freeTakes = 0;
  const freeCounts = [], freeErrs = [];
  const VOICES = [['lead', 60, {}], ['bass', 43, { formantScale: 0.9 }], ['high', 72, { formantScale: 1.12 }]];
  for (const [label, base, extraOpts] of VOICES) for (const [seed, noiseDb] of [[3, -70], [17, -48]]) {
    const take = makeTake(melodyAt(base), { seed: seed + base, offset: 2.5 });
    const { audio, truth } = synth(take.synth, { ...extraOpts, noiseDb, seed });
    const { track, features } = analyse(audio, truth);
    const local = take.targets.map((t) => ({ ...t, start: t.start - 2.5, end: t.end - 2.5 }));
    const al = m.alignToScore(track, features, local);
    const s = score(al, take.truth);
    sung += s.sung; right += s.right; extras += s.extras; errs.push(...s.onsetErr);
    wrongAll.push(...s.wrong.map((w) => `${label}: ${w}`));
    const free = m.freeNotes(track, features);
    freeTakes += 1;
    if (free.notes.length === take.truth.length) freeExact += 1;
    freeCounts.push(`${label} ${free.notes.length}/${take.truth.length}`);
    for (const n of free.notes) {
      let best = Infinity;
      for (const t of take.truth) if (Math.abs(n.start - t.on) < Math.abs(best)) best = n.start - t.on;
      freeErrs.push(Math.abs(best) * 1000);
    }
  }
  R('f0 source for the alignment rows', source, '', '', null);
  R('clean renders: notes mapped to the right written note', (100 * right) / sung, '%', '100 %', right === sung);
  R('clean renders: vowel-onset error, median', quant(errs, 0.5), 'ms', '≤ 20', quant(errs, 0.5) <= 20);
  R('clean renders: vowel-onset error, 90th percentile', quant(errs, 0.9), 'ms', '', null);
  R('clean renders: extra notes found (none sung)', extras, '', '0', null);
  if (wrongAll.length > 0) R('clean renders: wrong mappings', wrongAll.slice(0, 4).join('; '), '', '', null);
  R('clean renders, free mode: takes with exactly the sung number of notes', `${freeExact} of ${freeTakes} (${freeCounts.join(', ')})`, '', '', null);
  R('clean renders, free mode: onset error to the nearest sung note, median', quant(freeErrs, 0.5), 'ms', '', null);
  R('clean renders, free mode: onset error, 90th percentile', quant(freeErrs, 0.9), 'ms', '', null);

  /* -- 2. Robustness -------------------------------------------------------------------------------------------------- */
  const phrase = melodyAt(60).slice(0, 16);
  {
    const take = makeTake(phrase, { seed: 7, skip: [9] });
    const { audio, truth } = synth(take.synth);
    const { track, features } = analyse(audio, truth);
    const al = m.alignToScore(track, features, take.targets);
    const s = score(al, take.truth);
    R('skipped note: it is in `missing`', al.missing.includes(9) ? 'yes' : `no (missing ${JSON.stringify(al.missing)})`, '', 'yes', null);
    R('skipped note: the others mapped right', `${s.right}/${s.sung}`, '', '', null);
  }
  {
    /* An extra note a fourth below t3, with its own consonant, after t3 (sung shorter); every later note sung 0.3 s later. */
    const late = Object.fromEntries(phrase.map((_, i) => [i, i >= 4 ? 0.3 : 0]));
    const take = makeTake(phrase, { seed: 8, late });
    const t3 = take.synth[3], t4 = take.synth[4];
    t3.end = Math.min(t3.end, t3.start + 0.25);
    const ex = { midi: t3.midi - 5, start: t3.end + 0.09, end: t4.start - (t4.consonantMs ?? 0) / 1000 - 0.05, consonant: 't', consonantMs: 50 };
    const take2 = { ...take, synth: [...take.synth, ex].sort((x, y) => x.start - y.start) };
    take2.truth[3] = { ...take2.truth[3], end: t3.end };
    const { audio, truth } = synth(take2.synth);
    const { track, features } = analyse(audio, truth);
    const al = m.alignToScore(track, features, take2.targets);
    const xs = al.notes.filter((n) => n.target === null);
    const hit = xs.find((n) => Math.min(n.end, ex.end) - Math.max(n.start, ex.start) > 0.5 * (ex.end - ex.start));
    const s = score(al, take2.truth);
    R('extra note: found as x<n>', hit !== undefined ? hit.id : `no (${xs.length} extras)`, '', 'x<n>', null);
    R('extra note: the written notes mapped right', `${s.right}/${s.sung}`, '', '', null);
  }
  {
    const take = makeTake(phrase, { seed: 9, rubato: 0.02, jitter: 0.005, late: Object.fromEntries(phrase.map((_, i) => [i, 0.3])) });
    const { audio, truth } = synth(take.synth);
    const { track, features } = analyse(audio, truth);
    const al = m.alignToScore(track, features, take.targets);
    const s = score(al, take.truth);
    R('late entry by 300 ms: notes mapped right', `${s.right}/${s.sung}`, '', '', null);
    R('late entry by 300 ms: vowel-onset error, median', quant(s.onsetErr, 0.5), 'ms', '', null);
  }
  for (const [label, conses] of [['unvoiced', ['t', 'k', 's', 'p']], ['nasal', ['m', 'n', 'm', 'n']]]) {
    const rep = [{ midi: 62, beats: 1 }, ...conses.map((c) => ({ midi: 64, beats: 1, cons: c })), { midi: 62, beats: 2, cons: 'l' }];
    const take = makeTake(rep, { seed: 10 });
    const { audio, truth } = synth(take.synth);
    const { track, features } = analyse(audio, truth);
    const al = m.alignToScore(track, features, take.targets);
    const s = score(al, take.truth);
    R(`repeated pitch ×4 with ${label} consonants: notes split and mapped`, `${s.right}/${s.sung}`, '', `${s.sung}/${s.sung}`, null);
    R(`repeated pitch ×4 with ${label} consonants: onset error, max`, quant(s.onsetErr, 1), 'ms', '', null);
  }
  {
    const take = makeTake(phrase, { seed: 12, cut: { 7: 0.35 } });
    const { audio, truth } = synth(take.synth);
    const { track, features } = analyse(audio, truth);
    const al = m.alignToScore(track, features, take.targets);
    const n7 = al.notes.find((n) => n.id === 't7');
    R('held note cut short: its end error', n7 === undefined ? 'missing' : Math.abs(n7.end - take.truth[7].end) * 1000, 'ms', '', null);
  }
  {
    const take = makeTake(phrase, { seed: 13 });
    const { audio, truth } = synth(take.synth);
    const { track, features } = analyse(audio, truth);
    const dtw = m.alignToScore(track, features, take.targets, { method: 'dtw' });
    const s = score(dtw, take.truth);
    R('method dtw (map only, cross-check): notes mapped right', `${s.right}/${s.sung}`, '', '', null);
  }

  /* -- 3. Free mode and key ------------------------------------------------------------------------------------------- */
  {
    /* 12 notes, G major, with vibrato, mixed legato and consonants. */
    const g = [67, 71, 74, 72, 71, 69, 67, 66, 67, 69, 71, 67];
    const spec = g.map((midi, i) => ({ midi, beats: i === 11 ? 3 : 1.5, ...(i % 3 === 1 ? { legato: true } : { cons: ['s', 'm', 't', 'l'][i % 4] }) }));
    const take = makeTake(spec, { seed: 14, rubato: 0.05, detune: 15 });
    const { audio, truth } = synth(take.synth);
    const { track, features } = analyse(audio, truth);
    const free = m.freeNotes(track, features);
    R('free mode: notes found on a 12-note melody with vibrato', free.notes.length, '', '12', free.notes.length === 12);
    const shapes = m.decompose(track, features, free.notes);
    const key = m.detectKey(free.notes, shapes);
    const names = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
    const got = key === null ? 'none' : `${names[key.tonic]} ${key.mode}`;
    R('free mode: key of a G major melody', got, '', 'G major', got === 'G major');
    const snapped = m.snapTargets(free.notes, shapes, key, track);
    const snapRight = free.notes.length === 12 ? snapped.filter((t, i) => t.midi === g[i]).length : 0;
    R('free mode: notes snapped to the written scale tone', snapRight, '', '12', null);
  }

  /* -- 4. Measures: the same melody at two tempi; pitch is judged on stable notes (sung ≥ 0.8 s, whole vibrato cycles), the
     short notes of the faster take are written down (their vibrato never settles: decompose's center is the limit there). */
  {
    const pStable = [], pShort = [], tErr = [];
    for (const [bpm, seed] of [[100, 22], [60, 23]]) {
      const spec = melodyAt(60);
      const r = rng(seed);
      const detunes = spec.map(() => Math.round((r() * 2 - 1) * 40));
      const timing = spec.map(() => Math.round((r() * 2 - 1) * 60) / 1000);
      const take = makeTake(spec, { seed, bpm, rubato: 0, timing, detunes });
      const { audio, truth } = synth(take.synth);
      const { track, features } = analyse(audio, truth);
      const al = m.alignToScore(track, features, take.targets);
      const shapes = m.decompose(track, features, al.notes);
      const measures = m.measureNotes(track, features, al, take.targets, shapes, () => 60 / bpm);
      const byId = new Map(measures.map((x) => [x.id, x]));
      take.truth.forEach((tr, i) => {
        const x = byId.get(`t${i}`);
        if (tr === null || x === undefined) return;
        if (x.pitchError !== null) (tr.end - tr.on >= 0.8 ? pStable : pShort).push(Math.abs(x.pitchError - tr.detune));
        if (x.onsetMs !== null) tErr.push(Math.abs(x.onsetMs - tr.timing * 1000));
      });
    }
    R(`measures: pitch error vs injected detune, stable notes (${pStable.length}), max deviation`, quant(pStable, 1), 'ct', '≤ 3', quant(pStable, 1) <= 3);
    R(`measures: pitch error vs injected detune, short notes (${pShort.length}), max deviation`, quant(pShort, 1), 'ct', '', null);
    R('measures: onset vs injected timing error, max deviation', quant(tErr, 1), 'ms', '≤ 10', quant(tErr, 1) <= 10);
    R('measures: onset vs injected timing error, median deviation', quant(tErr, 0.5), 'ms', '', null);
  }

  /* -- 5. The pipeline end to end: 3 minutes, ≈ 300 notes ------------------------------------------------------------- */
  {
    const r = rng(31);
    const spec = [];
    let beats = 0;
    while (beats < 298) {
      const len = [0.5, 0.5, 1, 1, 1, 1.5][Math.floor(r() * 6)];
      const n = { midi: 55 + Math.floor(r() * 14), beats: len };
      if (r() < 0.5) n.cons = ['t', 's', 'm', 'k', 'l', 'p'][Math.floor(r() * 6)];
      else if (r() < 0.6) n.legato = true;
      if (r() < 0.1) n.rest = 1;
      spec.push(n);
      beats += len + (n.rest ?? 0);
    }
    /* The take starts 1.5 s into the session: written times are session times, the result is take-relative. */
    const take = makeTake(spec, { seed: 32, bpm: 100, lead: 1, offset: 1.5 });
    const { audio } = synth(take.synth);
    const seconds = audio.length / ALIGN_SR;
    let result = null, failed = null;
    try {
      result = m.analyseTake(audio, ALIGN_SR, { role: 'lead', targets: take.targets, beatSeconds: () => 0.6, offset: 1.5 });
    } catch (e) {
      if (!isStub(e)) throw e;
      failed = e.stack?.split('\n').find((l) => /dsp\//.test(l)) ?? 'a stub';
    }
    if (result === null) {
      R(`pipeline: ${seconds.toFixed(0)} s take, ${spec.length} notes, total time`, `stub (${String(failed).trim().replace(/^at /, '')})`, '', '≤ 15 s', false);
    } else {
      R(`pipeline: ${seconds.toFixed(0)} s take, ${spec.length} notes, total time`, result.timing.total / 1000, 's', '≤ 15', result.timing.total <= 15000);
      for (const [k, v] of Object.entries(result.timing)) if (k !== 'total') R(`pipeline: stage ${k}`, v, 'ms', '', null);
      const s = score(result.align, take.truth);
      R('pipeline: notes mapped right (3-minute take)', (100 * s.right) / s.sung, '%', '', null);
      R('pipeline: vowel-onset error, median (3-minute take)', quant(s.onsetErr, 0.5), 'ms', '', null);
      const byId = new Map(result.measures.map((x) => [x.id, x]));
      const dev = [];
      take.truth.forEach((tr, i) => { const x = byId.get(`t${i}`); if (tr !== null && x?.onsetMs != null) dev.push(Math.abs(x.onsetMs - tr.timing * 1000)); });
      R('pipeline: measured onset vs sung timing (offset 1.5 s), median deviation', quant(dev, 0.5), 'ms', '', null);
      R('pipeline: suggestions', result.suggestions.length, '', '', null);
    }
  }

  /* -- 6. Free mode end to end: the G major melody without a score -------------------------------------------------- */
  {
    const g = [67, 71, 74, 72, 71, 69, 67, 66, 67, 69, 71, 67];
    const spec = g.map((midi, i) => ({ midi, beats: i === 11 ? 3 : 1.5, ...(i % 3 === 1 ? { legato: true } : { cons: ['s', 'm', 't', 'l'][i % 4] }) }));
    const take = makeTake(spec, { seed: 41, rubato: 0.05, detune: 25 });
    const { audio } = synth(take.synth);
    const res = m.analyseTake(audio, ALIGN_SR, { role: 'harmony' });
    const names = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
    R('free pipeline: notes, key', `${res.align.notes.length} notes, ${res.key === null ? 'no key' : `${names[res.key.tonic]} ${res.key.mode}`}`, '', '12 notes, G major', null);
    const errsP = [];
    res.measures.forEach((x, i) => { if (x.pitchError !== null && res.align.notes.length === 12) errsP.push(Math.abs(x.pitchError - take.truth[i].detune)); });
    R('free pipeline: pitch error vs injected detune (snapped targets), max deviation', quant(errsP, 1), 'ct', '', null);
  }

  /* -- 7. The quartet fixture: each sung voice rendered with its lyrics and injected errors (±40 ms, ±30 ct) ----------- */
  {
    const { readFile } = await import('node:fs/promises');
    const file = `${kit.FIXTURES}/music/cantorium-quartet.musicxml`;
    let xml = null;
    try { xml = await readFile(file, 'utf8'); } catch { /* not there */ }
    let score0 = null;
    if (xml !== null) { try { score0 = m.parseMusicXml(xml); } catch (e) { if (!isStub(e)) throw e; } }
    if (score0 === null) R('quartet fixture: alignment', 'fixture or parser missing', '', '', null);
    else {
      const voices = m.voicesOf(score0);
      let qs = 0, qr = 0, qv = 0;
      const qe = [];
      for (const [vi, v] of voices.entries()) {
        const tn = m.timedNotes(score0, v.partId, v.voice);
        if (tn.length === 0 || tn.some((t) => t.unpitched === true)) continue;
        const take = singTimed(tn, 50 + vi);
        const { audio, truth } = synth(take.synth, { seed: 60 + vi, formantScale: tn[0].midi < 55 ? 0.9 : 1 });
        const { track, features } = analyse(audio, truth);
        const s = score(m.alignToScore(track, features, tn), take.truth);
        qs += s.sung; qr += s.right; qv += 1; qe.push(...s.onsetErr);
      }
      R(`quartet fixture, ${qv} sung voices: notes mapped right`, (100 * qr) / qs, '%', '100 %', qr === qs);
      R('quartet fixture: vowel-onset error, median', quant(qe, 0.5), 'ms', '≤ 20', quant(qe, 0.5) <= 20);
      /* The VP part: unpitched notes against the take's hits. */
      const vp = voices.find((v) => { const t = m.timedNotes(score0, v.partId, v.voice); return t.length > 0 && t.every((x) => x.unpitched === true); });
      if (vp !== undefined) {
        const tn = m.timedNotes(score0, vp.partId, vp.voice);
        const sound = new Map(vp.notes.map((n) => [n.id, n.sound ?? '']));
        const r = rng(71);
        const hits = tn.map((t) => {
          const snd = (sound.get(t.id) ?? '').toLowerCase();
          return { at: t.start + (r() * 2 - 1) * 0.02, kind: snd.includes('kick') ? 'kick' : snd.includes('snare') ? 'snare' : 'hat' };
        });
        const audio = m.synthVP(hits, ALIGN_SR, tn[tn.length - 1].end + 1);
        const { track } = m.trackPyin(audio, ALIGN_SR);
        const features = m.frameFeatures(audio, ALIGN_SR, track);
        const found = m.detectHits(audio, ALIGN_SR, features);
        const al = m.alignToScore(track, features, tn, { hits: found });
        const byId = new Map(al.notes.map((n) => [n.id, n]));
        let right = 0;
        hits.forEach((h, i) => { const n = byId.get(`t${tn[i].index}`); if (n !== undefined && Math.abs(n.start - h.at) <= 0.03) right += 1; });
        R(`quartet fixture, VP part (${tn.length} hits): hits mapped to their written note`, (100 * right) / tn.length, '%', '', null);
      }
    }
  }
  /* -- 7. Lyrics option A (MMS vowels) checked against option B (the frame classes), `dsp/align/lyricCheck.ts` ------------- */
  {
    const take = makeTake(melodyAt(60), { seed: 81, offset: 0 });
    const { audio, truth } = synth(take.synth, { seed: 81 });
    const { track, features } = analyse(audio, truth);
    const al = m.alignToScore(track, features, take.targets);
    const r = rng(82);
    const onOf = (i) => take.truth[i]?.on;
    const errOf = (notes, pick) => notes.filter((n) => n.target !== null && onOf(n.target) !== undefined && pick(n)).map((n) => Math.abs(n.start - onOf(n.target)) * 1000);
    const truthVowels = take.truth.map((t, i) => (t === null ? null : { target: i, at: t.on + (r() * 2 - 1) * 0.008 })).filter((v) => v !== null);
    /* (a) A right: nothing gets worse. */
    const a1 = m.crossCheckLyrics(al, features, truthVowels);
    const before = quant(errOf(al.notes, () => true), 0.5), after = quant(errOf(a1.align.notes, () => true), 0.5);
    R(`lyrics A right (±8 ms): agreed / moved / disputed of ${truthVowels.length}`, `${a1.check.agreed} / ${a1.check.moved} / ${a1.check.disputed}`, '', '', null);
    R('lyrics A right: vowel-onset error median, B alone → with A', `${before.toFixed(1)} → ${after.toFixed(1)}`, 'ms', 'not worse (+1 ms)', after <= before + 1);
    /* (b) A wrong by 150 ms on every 4th note: those notes never move away from the truth, they are marked for review. */
    const wrongA = new Set(truthVowels.filter((_, k) => k % 4 === 1).map((v) => v.target));
    const a2 = m.crossCheckLyrics(al, features, truthVowels.map((v) => (wrongA.has(v.target) ? { ...v, at: v.at + 0.15 } : v)));
    const worse = a2.align.notes.filter((n, i) => wrongA.has(n.target) && Math.abs(n.start - onOf(n.target)) > Math.abs(al.notes[i].start - onOf(n.target)) + 0.005).length;
    const flagged = a2.align.notes.filter((n) => wrongA.has(n.target) && n.review === true).length;
    R(`lyrics A wrong by 150 ms on ${wrongA.size} notes: notes moved away from the truth`, worse, '', '0', worse === 0);
    R('lyrics A wrong by 150 ms: of those notes marked for review', `${flagged} of ${wrongA.size}`, '', 'all', flagged === wrongA.size);
    /* (c) B wrong: notes with a clear consonant onset placed 50 ms late; A (right) brings them back. */
    const CLEAR = new Set(['s', 'sz', 't', 'k', 'p']);
    const late = new Set(take.written.map((w, i) => (CLEAR.has(w.cons) ? i : -1)).filter((i) => i >= 0));
    const shifted = { ...al, notes: al.notes.map((n) => (late.has(n.target) ? { ...n, start: n.start + 0.05, stable: [Math.max(n.stable[0], n.start + 0.05), n.stable[1]] } : n)) };
    const a3 = m.crossCheckLyrics(shifted, features, truthVowels);
    const back = errOf(a3.align.notes, (n) => late.has(n.target));
    R(`lyrics B placed ${late.size} consonant onsets 50 ms late, A right: error after the check, median`, quant(back, 0.5), 'ms', '≤ 10', quant(back, 0.5) <= 10);
    R('lyrics B late: notes moved back by A', `${a3.check.moved} of ${late.size}`, '', '', null);
  }

  /* -- 8. A take placed late as a whole: the device's latency 70 ms longer than the one used (decision 48) --------------- */
  {
    const r = rng(51);
    const spec = [];
    let beats = 0;
    while (beats < 46) {
      const len = [0.5, 1, 1, 1.5][Math.floor(r() * 4)];
      const n = { midi: 57 + Math.floor(r() * 10), beats: len };
      if (r() < 0.5) n.cons = ['t', 's', 'm', 'k', 'l'][Math.floor(r() * 5)];
      else if (r() < 0.5) n.legato = true;
      spec.push(n);
      beats += len;
    }
    /* Sung on time (±40 ms per note, a little rubato) from session time 1.5 s; placed at 1.57 s, as a 70 ms short latency would. */
    const take = makeTake(spec, { seed: 52, bpm: 100, lead: 1, offset: 1.5, rubato: 0.03 });
    const { audio } = synth(take.synth);
    const at = (offset) => m.analyseTake(audio, ALIGN_SR, { role: 'lead', targets: take.targets, beatSeconds: () => 0.6, offset });
    const right = at(1.5), late = at(1.57);
    const p = late.placement, q = right.placement;
    R(`placement: take placed 70 ms late (${spec.length} notes), lag found`, p?.lagMs ?? 'none', 'ms', '70 ± 8', p !== undefined && Math.abs(p.lagMs - 70) <= 8);
    R('placement: take placed 70 ms late, sure', p === undefined ? 'none' : `${p.sure ? 'sure' : 'not sure'} (${p.notes} notes, ±${p.spreadMs} ms)`, '', 'sure', p?.sure === true);
    R('placement: the same take placed right', q === undefined ? 'none' : `${q.sure ? 'sure' : 'not sure'} (${q.lagMs} ms)`, '', 'not sure', q?.sure !== true);
    const onsetSugg = (a) => a.suggestions.filter((x) => x.kind === 'timing' && !x.id.endsWith(':end')).length;
    /* What each note would have been told judged on its own (before decision 48): every note off by the device's 70 ms. */
    const raw = late.measures.map((x) => x.onsetMs).filter((x) => x !== null && Number.isFinite(x));
    R('placement: the late take judged note by note (no placement): notes ≥ 10 ms off, median |onset|', `${raw.filter((x) => Math.abs(x) >= 10).length} of ${raw.length}, ${quant(raw.map(Math.abs), 0.5).toFixed(1)} ms`, '', '', null);
    R('placement: onset timing suggestions, placed late vs placed right', `${onsetSugg(late)} vs ${onsetSugg(right)}`, '', 'late ≤ right + 2', onsetSugg(late) <= onsetSugg(right) + 2);
    const med = (v) => quant(v, 0.5);
    const shifts = (a) => Object.values(m.applyMacros(a, { v: 1, notes: {}, regions: [] }, { timing: 1 }).notes).map((e) => Math.abs(e.onsetShiftMs ?? 0));
    const sl = med(shifts(late)), sr = med(shifts(right));
    R('placement: timing macro at 100 %, median onset shift, late vs right', `${sl} vs ${sr}`, 'ms', 'late ≤ right + 5', sl <= sr + 5);
    const tl = m.scoreTake(late, take.targets, { at: 1.57 }).aspects.timing, tr = m.scoreTake(right, take.targets, { at: 1.5 }).aspects.timing;
    R('placement: take score, timing aspect, late vs right', `${tl} vs ${tr}`, '', 'within 5', Math.abs(tl - tr) <= 5);
    if (p !== undefined) {
      const moved = at(1.57 - p.lagMs / 1000).placement;
      R('placement: after the move it offers, lag', moved === undefined ? 'none' : `${moved.lagMs} (${moved.sure ? 'sure' : 'not sure'})`, 'ms', '|lag| ≤ 5, not sure', moved !== undefined && Math.abs(moved.lagMs) <= 5 && !moved.sure);
    }
    /* Made-up notes: too few, half late and half early, steady at +70 ± 15 ms. */
    const made = (ons) => m.placementOf(ons.map((_, i) => ({ id: `t${i}`, target: i, confidence: 0.9 })), ons.map((on, i) => ({ id: `t${i}`, onsetMs: on })));
    const g = rng(53);
    const few = made([60, 62, 58, 61, 59]);
    const split = made(Array.from({ length: 20 }, (_, i) => (i % 2 === 0 ? 60 : -60) + (g() - 0.5) * 10));
    const steady = made(Array.from({ length: 20 }, () => 70 + (g() * 2 - 1) * 15));
    R('placementOf: 5 notes at +60 ms / 20 notes half ±60 ms / 20 notes at 70 ± 15 ms', `${few.sure} / ${split.sure} / ${steady.sure}`, '', 'false / false / true', !few.sure && !split.sure && steady.sure);
    R('placementOf: against a sure placement, a note at +80 ms', m.againstPlacement(80, steady), 'ms', `80 − ${steady.lagMs}`, Math.abs(m.againstPlacement(80, steady) - (80 - steady.lagMs)) < 1e-9);
  }

  return rows;
}

/** Polish spelling → the synthesiser's consonant and vowel of a syllable. */
const INITIAL = [['sz', 'sz'], ['cz', 'sz'], ['ch', 'sz'], ['rz', 'sz'], ['dz', 't'], ['ś', 's'], ['s', 's'], ['c', 's'], ['ć', 's'], ['z', 's'], ['ż', 'sz'], ['ź', 's'], ['t', 't'], ['d', 't'], ['k', 'k'], ['g', 'k'], ['p', 'p'], ['b', 'p'], ['m', 'm'], ['n', 'n'], ['ń', 'n'], ['l', 'l'], ['ł', 'w'], ['w', 'w'], ['r', 'l'], ['h', 'sz'], ['f', 's']];
const VOWEL = { a: 'a', e: 'e', i: 'i', o: 'o', u: 'u', y: 'y', ó: 'u', ą: 'o', ę: 'e' };

/** Sing timed notes (a voice of a score) with ±40 ms and ±30 ct errors: consonants from the lyrics, legato under melismas. */
function singTimed(tn, seed) {
  const r = rng(seed);
  const cons = tn.map((t) => {
    const w = (t.lyric ?? '').toLowerCase();
    const hit = INITIAL.find(([p]) => w.startsWith(p));
    return hit === undefined ? undefined : hit[1];
  });
  const vowel = tn.map((t) => { for (const ch of (t.lyric ?? '').toLowerCase()) if (VOWEL[ch] !== undefined) return VOWEL[ch]; return 'a'; });
  const onsets = [];
  tn.forEach((t, i) => {
    let on = t.start + (r() * 2 - 1) * 0.04;
    if (i > 0) on = Math.max(on, onsets[i - 1] + 0.12);
    onsets.push(Math.max(0.05 + (cons[i] === undefined ? 0 : 0.12), on));
  });
  const synth = [], truth = [];
  tn.forEach((t, i) => {
    const next = tn[i + 1];
    const joined = next !== undefined && Math.abs(next.start - t.end) < 1e-6;
    const legatoNext = joined && cons[i + 1] === undefined;
    let end;
    if (legatoNext) end = onsets[i + 1];
    else if (joined) end = onsets[i + 1] - (CONS_MS[cons[i + 1]] ?? 70) / 1000 - 0.03;
    else end = t.end - 0.05;
    end = Math.max(end, onsets[i] + 0.1);
    const detune = Math.round((r() * 2 - 1) * 30);
    const note = { midi: t.midi, start: onsets[i], end, vowel: vowel[i], detune };
    if (cons[i] !== undefined) { note.consonant = cons[i]; note.consonantMs = CONS_MS[cons[i]] ?? 70; }
    synth.push(note);
    truth.push({ on: onsets[i], pre: onsets[i] - (note.consonantMs ?? 0) / 1000, end, detune, timing: onsets[i] - t.start, midi: t.midi });
  });
  return { synth, truth };
}
