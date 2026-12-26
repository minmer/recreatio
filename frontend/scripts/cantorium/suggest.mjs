/**
 * 2026-12-25 — CHECKS OF THE SUGGESTIONS, MACROS, ENSEMBLE INTONATION, TAKES AND COMPING, DOUBLES, EDIT LISTS AND THE VOICE PROFILE
 * (documentation/CANTORIUM.md §3, §4, §7; §11.2 "Suggestions"): rows of area `suggest`.
 *
 * The material is sung by `synthVoice` phrase by phrase with known errors (detunes 0, ±4, ±12, ±25, ±40 ct, sags, timing errors
 * 15 and 40 ms, loud and soft notes, falls, sibilance bursts, plosive thumps, a clipped note, breaths, a missing and an extra note,
 * wrong syllables). The analysis around it is a stand-in built here: f0 = the synth's truth + 0.5 ct noise, the alignment from the
 * truth onsets, frame features measured on the audio (levels, peaks, low band, 5–9 kHz band, onsets) with the frame classes from the
 * truth, `decompose` for the shapes, measures from agent "align"'s `measureNotes` when it works, else computed here. Once
 * `analyseTake` (agent "align") runs, the same rows are measured end to end — there the falls count as untouched notes: they are
 * drawn on the truth curve only (synthVoice has no per-note fall), so the audio does not have them. The sag rows render the edits
 * through `render/curve.ts` (`pitchCurves`) and judge what is left of the synth's known sag curve, on the stand-in and end to end.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const SR = 24000;
const HOP = 0.005;
/** The voice's level, dBFS RMS (loud notes +9 dB still stay under full scale). */
const LEVEL = -24;

/* -- Small helpers ----------------------------------------------------------------------------------------------------- */

function gaussOf(r) { return () => Math.sqrt(-2 * Math.log(Math.max(1e-12, r()))) * Math.cos(2 * Math.PI * r()); }
const median = (v) => { const s = [...v].filter(Number.isFinite).sort((a, b) => a - b); return s.length === 0 ? NaN : s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const quant = (v, q) => { const s = [...v].filter(Number.isFinite).sort((a, b) => a - b); return s.length === 0 ? NaN : s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const pct = (a, b) => (b === 0 ? 100 : (100 * a) / b);
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const round1 = (x) => Math.round(x * 10) / 10;

/** RBJ biquads (low-pass / high-pass) run in series over a signal. */
function biquad(type, f0, sr, q = Math.SQRT1_2) {
  const w0 = (2 * Math.PI * f0) / sr, cw = Math.cos(w0), alpha = Math.sin(w0) / (2 * q), a0 = 1 + alpha;
  const b = type === 'lp' ? [(1 - cw) / 2, 1 - cw, (1 - cw) / 2] : [(1 + cw) / 2, -(1 + cw), (1 + cw) / 2];
  return { b0: b[0] / a0, b1: b[1] / a0, b2: b[2] / a0, a1: (-2 * cw) / a0, a2: (1 - alpha) / a0 };
}
function cascade(x, filters) {
  let y = Float32Array.from(x);
  for (const f of filters) {
    const out = new Float32Array(y.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < y.length; i += 1) {
      const v = f.b0 * y[i] + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
      x2 = x1; x1 = y[i]; y2 = y1; y1 = v; out[i] = v;
    }
    y = out;
  }
  return y;
}

/** Frame features measured on the audio; the classes come from the truth (`cls`). */
function featuresOf(audio, sr, cls) {
  const H = Math.round(HOP * sr), n = cls.length;
  const low = cascade(audio, [biquad('lp', 120, sr), biquad('lp', 120, sr)]);
  const sib = cascade(audio, [biquad('hp', 5000, sr), biquad('hp', 5000, sr), biquad('lp', 9000, sr), biquad('lp', 9000, sr)]);
  const hfx = cascade(audio, [biquad('hp', 4000, sr), biquad('hp', 4000, sr)]);
  const prefix = (x) => { const p = new Float64Array(x.length + 1); for (let i = 0; i < x.length; i += 1) p[i + 1] = p[i] + x[i] * x[i]; return p; };
  const pa = prefix(audio), pl = prefix(low), ps = prefix(sib), ph = prefix(hfx);
  const f = {
    hop: HOP, rmsDb: new Float32Array(n), peakDb: new Float32Array(n), flatness: new Float32Array(n), zcr: new Float32Array(n), hf: new Float32Array(n),
    sibDb: new Float32Array(n), lowDb: new Float32Array(n), flux: new Float32Array(n), onset: new Float32Array(n), cls
  };
  for (let i = 0; i < n; i += 1) {
    const a = Math.max(0, i * H - H), b = Math.min(audio.length, i * H + H);
    const len = Math.max(1, b - a);
    const e = pa[b] - pa[a] + 1e-14;
    f.rmsDb[i] = 10 * Math.log10(e / len);
    f.lowDb[i] = 10 * Math.log10((pl[b] - pl[a] + 1e-15) / e);
    f.sibDb[i] = 10 * Math.log10((ps[b] - ps[a] + 1e-15) / e);
    f.hf[i] = (ph[b] - ph[a]) / e;
    let peak = 0, zc = 0;
    for (let s = i * H; s < Math.min(audio.length, (i + 1) * H); s += 1) { peak = Math.max(peak, Math.abs(audio[s])); if (s > 0 && (audio[s] >= 0) !== (audio[s - 1] >= 0)) zc += 1; }
    f.peakDb[i] = 20 * Math.log10(peak + 1e-12);
    f.zcr[i] = zc / HOP;
    f.flatness[i] = cls[i] === 1 ? 0.1 : Math.min(1, f.hf[i] + 0.3);
  }
  for (let i = 0; i < n; i += 1) {
    const rise = i >= 2 ? Math.max(0, f.rmsDb[i] - f.rmsDb[i - 2]) : 0;
    f.flux[i] = rise;
    f.onset[i] = Math.min(1, rise / 20);
  }
  return f;
}

/* -- Rendering phrases with known errors -------------------------------------------------------------------------------- */

/**
 * Sing a plan: `phrases` = [{ vib, sag, scoop, notes: [{ midi, start, end (written), vowel, consonant, consonantMs, detune, timing,
 * gainDb, lyric, unsung, sib, plo, clip, fall, review }] }], `extras` = sung notes outside the score. Returns the audio, the
 * truth per frame, the targets, the sung notes (ids, take times), the frame classes and the breaths.
 */
export function render(m, plan, { seed = 11, noiseDb = -75, breaths = true, at = 0 } = {}) {
  const r = m.rng(seed), gauss = gaussOf(r);
  const targets = [];
  plan.phrases.forEach((p) => p.notes.forEach((n) => { n.index = targets.length; targets.push({ id: `P1/1/${targets.length}`, index: targets.length, start: n.start, end: n.end, startQ: n.start * 2, endQ: n.end * 2, midi: n.midi, measure: 1 + Math.floor(targets.length / 4), beat: 1 + (targets.length % 4), ...(n.lyric === undefined ? {} : { lyric: n.lyric, syllabic: 'single' }), ...(n.dynamic === undefined ? {} : { dynamic: n.dynamic }) }); }));
  const lastEnd = Math.max(...targets.map((t) => t.end), ...(plan.extras ?? []).map((x) => x.end));
  const length = Math.ceil((lastEnd + 1.2 - at) * SR);
  const audio = new Float32Array(length);
  const frames = Math.floor(length / SR / HOP) + 1;
  const truth = new Float32Array(frames).fill(NaN);
  const cls = new Uint8Array(frames);
  const sung = [];
  const breathSpans = [];
  const put = (t0, t1, c) => { for (let i = Math.max(0, Math.round((t0 - at) / HOP)); i < Math.min(frames, Math.round((t1 - at) / HOP)); i += 1) cls[i] = c; };
  const groups = [...plan.phrases.map((p, pi) => ({ ...p, pi })), ...(plan.extras ?? []).map((x) => ({ notes: [{ cat: 'extra', ...x, extra: true }], vib: false }))];
  for (const p of groups) {
    const notes = p.notes.filter((n) => !n.unsung);
    if (notes.length === 0) continue;
    const first = Math.min(...notes.map((n) => n.start + (n.timing ?? 0) / 1000 - (n.consonant ? (n.consonantMs ?? 70) / 1000 : 0)));
    const off = Math.round((first - 0.3 - at) / HOP) * HOP + at;
    const local = notes.map((n) => {
      const start = n.start + (n.timing ?? 0) / 1000;
      const end = n.end + (n.endTiming ?? 0) / 1000;
      return { midi: n.midi, start: start - off, end: end - off, vowel: n.vowel ?? 'a', consonant: n.consonant, consonantMs: n.consonantMs, detune: n.detune ?? 0, gainDb: n.gainDb ?? 0 };
    });
    const { audio: a, truth: tr } = m.synthVoice(local, {
      sr: SR, levelDb: LEVEL, seed: seed + 7 * (p.pi ?? 99), tail: 0.3, fine: 1.2,
      vibrato: p.vib ? { rate: 5.5, extent: 50, onset: 0.15 } : null, ...(p.sag ? { sag: p.sag } : {}),
      scoop: p.scoop ? { depth: -35, ms: 60 } : null, overshoot: { depth: 12, ms: 60 }, preparation: { depth: 6, ms: 50 }
    });
    const s0 = Math.round((off - at) * SR), f0 = Math.round((off - at) / HOP);
    for (let i = 0; i < a.length && s0 + i < length; i += 1) if (s0 + i >= 0) audio[s0 + i] += a[i];
    for (let i = 0; i < tr.cents.length; i += 1) if (f0 + i >= 0 && f0 + i < frames && Number.isFinite(tr.cents[i])) truth[f0 + i] = tr.cents[i];
    notes.forEach((n, k) => {
      const pre = tr.preOnsets[k] + off, start = tr.vowelOnsets[k] + off, end = tr.ends[k] + off;
      if (n.consonant) put(pre, start, ['m', 'n', 'l', 'w'].includes(n.consonant) ? 1 : 2);
      sung.push({ n, id: n.extra ? `x${sung.filter((x) => x.n.extra).length}` : `t${n.index}`, target: n.extra ? null : n.index, pre: pre - at, start: start - at, end: end - at, center: n.midi * 100 + (n.detune ?? 0) });
    });
  }
  for (let i = 0; i < frames; i += 1) if (Number.isFinite(truth[i]) && cls[i] === 0) cls[i] = 1;
  sung.sort((a, b) => a.start - b.start);

  /* Breaths in the rests between phrases (lowered noise, 500–2800 Hz), at varying levels. */
  if (breaths) {
    for (let k = 0; k + 1 < sung.length; k += 1) {
      const a = sung[k].end + at + 0.12, b = sung[k + 1].pre + at - 0.12;
      if (b - a < 0.35 || sung[k + 1].n.extra || sung[k].n.extra || plan.noBreathAfter?.includes(sung[k].n.index)) continue;
      const lvl = LEVEL - 13 - 10 * r();
      const from = Math.round((a - at) * SR), len = Math.round(Math.min(0.45, b - a) * SR);
      const lp = biquad('lp', 2800, SR), hp = biquad('hp', 500, SR);
      const noise = new Float32Array(len);
      for (let i = 0; i < len; i += 1) noise[i] = gauss();
      const band = cascade(noise, [lp, hp]);
      let e = 0; for (const x of band) e += x * x;
      const g = 10 ** (lvl / 20) / Math.sqrt(e / len);
      for (let i = 0; i < len && from + i < length; i += 1) audio[from + i] += band[i] * g * Math.sin((Math.PI * i) / len) * Math.SQRT2;
      breathSpans.push([a - at, a - at + len / SR, lvl]);
      put(a, a + len / SR, 3);
    }
  }

  /* Injected problems on the audio: sibilance bursts, plosive thumps, a clipped stretch; falls on the truth curve. */
  for (const s of sung) {
    const n = s.n;
    if (n.sib) {
      const from = Math.round(s.pre * SR), len = Math.round((s.start - s.pre) * SR);
      const noise = new Float32Array(len); for (let i = 0; i < len; i += 1) noise[i] = gauss();
      const band = cascade(noise, [biquad('hp', 5000, SR), biquad('lp', 9000, SR)]);
      const g = 10 ** ((LEVEL + 2) / 20);
      for (let i = 0; i < len && from + i < length; i += 1) audio[from + i] += band[i] * g * Math.sin((Math.PI * i) / len);
    }
    if (n.plo) {
      const from = Math.round(s.pre * SR), len = Math.round(0.04 * SR), amp = 10 ** ((LEVEL + 6) / 20);
      for (let i = 0; i < len && from + i < length; i += 1) audio[from + i] += amp * Math.sin((2 * Math.PI * 60 * i) / SR) * Math.exp(-i / (0.015 * SR));
    }
    if (n.clip) {
      const from = Math.round((s.start + 0.1) * SR);
      for (let i = 0; i < Math.round(0.005 * SR); i += 1) audio[from + i] = Math.max(-1, Math.min(1, audio[from + i] * 40));
    }
    if (n.fall) {
      const { depth, ms } = n.fall;
      const f1 = Math.round(s.end / HOP), f0 = f1 - Math.round(ms / 1000 / HOP);
      for (let i = f0; i <= f1 && i < frames; i += 1) if (Number.isFinite(truth[i])) truth[i] -= depth * smooth((i - f0) / (f1 - f0));
    }
  }
  if (Number.isFinite(noiseDb)) {
    const g = 10 ** (noiseDb / 20) * Math.SQRT2;
    for (let i = 0; i < length; i += 1) audio[i] += gauss() * g * 0.7;
  }
  const missing = plan.phrases.flatMap((p) => p.notes.filter((n) => n.unsung).map((n) => n.index));
  return { audio, sr: SR, truth, cls, targets, sung, breaths: breathSpans, missing, at, duration: length / SR };
}

/** The measures here (pitch error, onset/end against the written times, level against the phrase median). */
function ownMeasures(notes, shapes, targets, at) {
  const shape = new Map(shapes.map((s) => [s.id, s]));
  const phraseOf = new Map();
  let p = 0, lastEnd = -Infinity;
  for (const t of [...targets].sort((a, b) => a.start - b.start)) { if (t.start - lastEnd >= 0.25) p += 1; phraseOf.set(t.index, p); lastEnd = Math.max(lastEnd, t.end); }
  const levels = new Map();
  for (const n of notes) { const k = n.target === null ? `x${n.id}` : phraseOf.get(n.target); const lv = shape.get(n.id)?.levelDb ?? -120; if (lv > -100) levels.set(k, [...(levels.get(k) ?? []), lv]); }
  return notes.map((n) => {
    const s = shape.get(n.id), t = n.target === null ? null : targets[n.target];
    const k = n.target === null ? `x${n.id}` : phraseOf.get(n.target);
    const lv = s?.levelDb ?? -120;
    return {
      id: n.id, pitchError: t && s && Number.isFinite(s.center) ? s.center - t.midi * 100 : null, driftRange: s?.driftRange ?? 0, sag: s?.sag ?? 0,
      onsetMs: t ? (n.start - (t.start - at)) * 1000 : null, onsetBeats: t ? (n.start - (t.start - at)) / 0.5 : null, endMs: t ? (n.end - (t.end - at)) * 1000 : null,
      levelDb: lv > -100 ? lv - median(levels.get(k) ?? [lv]) : 0
    };
  });
}

/**
 * What is left of the synth's sag (sag · smooth((t − start − 0.66·dur) / (0.34·dur)), known for every sagging note) after an edit
 * list: sag + delta (the renderer's pitch change, `render/curve.ts`), mean over the last 15 % of the sung note up to the renderer's
 * end ramp (it takes every pitch change back to 0 over the last 40 ms of the analysis's note when it does not join the next), the
 * same with the ramp, and the worst frame against driftScale × sag. `pairs` = [sung note, id of the analysis note].
 */
function sagLeftOf(m, analysis, edits, pairs, plan) {
  const RAMP = 0.04;
  const ordered = [...analysis.align.notes].sort((x, y) => x.start - y.start);
  const { delta } = m.pitchCurves(analysis.f0, ordered, analysis.shapes, edits);
  return pairs.map(([s, id]) => {
    const dur = s.end - s.start, sag = plan.phrases.find((q) => q.notes.includes(s.n)).sag;
    const curve = (f) => sag * smooth((f * HOP - s.start - 0.66 * dur) / (0.34 * dur));
    /* The ramp sits at the end of the analysis's note (the pipeline's may end before the sung one). */
    const end = Math.min(s.end, analysis.align.notes.find((x) => x.id === id)?.end ?? s.end);
    const f0 = Math.round((s.end - 0.15 * dur) / HOP), f1 = Math.round((end - RAMP) / HOP), f2 = Math.round(s.end / HOP);
    const mean = (a, b, g) => { let q = 0; for (let f = a; f < b; f += 1) q += g(f); return q / (b - a); };
    const scale = edits.notes[id]?.driftScale ?? 1;
    let worst = 0;
    for (let f = Math.round(s.start / HOP); f < f2; f += 1) worst = Math.max(worst, Math.abs(curve(f) + delta[f] - scale * curve(f)));
    return { id, was: mean(f0, f1, curve), left: mean(f0, f1, (f) => curve(f) + delta[f]), withRamp: mean(f0, f2, (f) => curve(f) + delta[f]), scale, worst };
  });
}

/** The stand-in analysis of a rendering. */
export function analysisOf(m, rd, { seed = 3, measureNotes = null, role = 'lead', thresholds } = {}) {
  const gauss = gaussOf(m.rng(seed));
  const n = rd.truth.length;
  const cents = new Float32Array(n), voiced = new Float32Array(n), conf = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    if (Number.isFinite(rd.truth[i])) { cents[i] = rd.truth[i] + 0.5 * gauss(); voiced[i] = 1; conf[i] = 0.9; } else cents[i] = NaN;
  }
  const f0 = { hop: HOP, a4: 440, cents, voiced, conf, source: 'truth' };
  const features = featuresOf(rd.audio, rd.sr, rd.cls);
  const notes = rd.sung.map((s) => {
    const dur = s.end - s.start;
    return {
      id: s.id, target: s.target, pre: s.pre, start: s.start, end: s.end, stable: [s.start + Math.min(0.08, 0.2 * dur), s.end - Math.min(0.06, 0.15 * dur)],
      confidence: s.n.review ? 0.4 : 0.95, ...(s.n.review ? { review: true } : {}), ...(s.target !== null && rd.targets[s.target].lyric ? { syllable: rd.targets[s.target].lyric } : {})
    };
  });
  const align = { notes, missing: rd.missing, confidence: 0.95, method: 'hmm' };
  const shapes = m.decompose(f0, features, notes);
  let measures = null, from = 'own';
  if (measureNotes !== null) {
    try { measures = measureNotes(f0, features, align, rd.targets.map((t) => ({ ...t, start: t.start - rd.at, end: t.end - rd.at })), shapes); from = 'align'; } catch { measures = null; }
  }
  if (measures === null) measures = ownMeasures(notes, shapes, rd.targets, rd.at);
  const input = { track: f0, features, align, targets: rd.targets, shapes, measures, role, thresholds: thresholds ?? m.SOLO_THRESHOLDS, offset: rd.at };
  const suggestions = m.suggest(input);
  const analysis = { v: 1, sr: rd.sr, duration: rd.duration, f0, features, align, shapes, measures, suggestions, key: null, timing: {} };
  return { input, analysis, suggestions, measuresFrom: from };
}

/* -- The main corpus: ~200 notes with injected errors ------------------------------------------------------------------- */

function mainPlan(m, seed = 5) {
  const r = m.rng(seed);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const scale = [55, 57, 59, 60, 62, 64, 65, 67, 69];
  const phrases = [];
  let t = 0.8, deg = 4;
  const CONS = ['s', 't', 'm', 'k', 'p', 'l', 'sz'];
  for (let p = 0; p < 30; p += 1) {
    const count = 6 + Math.floor(r() * 3);
    const notes = [];
    for (let k = 0; k < count; k += 1) {
      const dur = k === count - 1 ? pick([0.9, 1.2]) : pick([0.3, 0.45, 0.45, 0.6, 0.9]);
      const consonant = k === 0 || r() < 0.45 ? pick(CONS) : undefined;
      const consonantMs = consonant ? 50 + Math.floor(r() * 40) : undefined;
      if (k > 0 && consonant) t += consonantMs / 1000 + 0.04;
      deg = Math.max(0, Math.min(scale.length - 1, deg + pick([-2, -1, 1, 2])));
      const vowel = pick(['a', 'e', 'o']);
      notes.push({ midi: scale[deg], start: t, end: t + dur, vowel, consonant, consonantMs, lyric: `${consonant ?? ''}${vowel}`, cat: 'none' });
      t += dur;
    }
    phrases.push({ notes, vib: r() < 0.6, scoop: p % 3 === 0, sag: r() < 0.22 ? -35 : undefined });
    t += 0.75 + 0.3 * r();
  }
  /* The synth sags the notes longer than 0.6 s: a written 0.6 s note would sag or not by rounding, so in a sagging phrase it is
     shortened to 0.55 s. */
  for (const p of phrases) if (p.sag) for (const n of p.notes) if (Math.abs(n.end - n.start - 0.6) < 1e-6) n.end = n.start + 0.55;
  /* Injections: one per note, by chance; held notes of a sagging phrase sag. */
  const all = phrases.flatMap((p) => p.notes.map((n, k) => ({ n, p, k })));
  for (const { n, p } of all) {
    if (p.sag && n.end - n.start > 0.6) { n.cat = 'sag'; continue; }
    const u = r(), sign = r() < 0.5 ? -1 : 1;
    const cat = u < 0.36 ? 'none' : u < 0.46 ? 'det4' : u < 0.56 ? 'det12' : u < 0.64 ? 'det25' : u < 0.71 ? 'det40' : u < 0.79 ? 'time15' : u < 0.86 ? 'time40' : u < 0.9 ? 'loud' : u < 0.93 ? 'soft' : 'none';
    n.cat = cat;
    if (cat.startsWith('det')) n.detune = sign * Number(cat.slice(3));
    if (cat.startsWith('time')) n.timing = sign * Number(cat.slice(4));
    if (cat === 'loud') n.gainDb = 9;
    if (cat === 'soft') n.gainDb = -9;
  }
  /* Phrase-level sags without their phrase's own sag (all other phrases) are not sags. */
  const plain = (x) => x.n.cat === 'none' && !x.p.sag;
  const free = all.filter(plain);
  const take = (pred, k) => { const out = []; for (const x of free) { if (out.length >= k) break; if (!x.used && pred(x)) { x.used = true; out.push(x); } } return out; };
  const nextOf = (x) => x.p.notes[x.k + 1];
  /* Accidental falls in the middle of a phrase (next note after a consonant) and stylistic ones at phrase ends. */
  for (const x of take((x) => x.k < x.p.notes.length - 1 && nextOf(x).consonant && x.n.end - x.n.start >= 0.45 && x.n.end - x.n.start < 0.9, 3)) { x.n.fall = { depth: 60, ms: 120 }; x.n.cat = 'fall'; }
  for (const x of take((x) => x.k === x.p.notes.length - 1, 2)) { x.n.fall = { depth: 120, ms: 200 }; x.n.cat = 'fallStyle'; }
  for (const x of take((x) => x.n.consonant === 's' || x.n.consonant === 'sz', 5)) { x.n.sib = true; x.n.cat = 'sib'; }
  for (const x of take((x) => x.n.consonant === 'p', 4)) { x.n.plo = true; x.n.cat = 'plo'; }
  for (const x of take((x) => x.n.end - x.n.start >= 0.45, 1)) { x.n.clip = true; x.n.cat = 'clip'; }
  for (const x of take((x) => x.k > 0 && x.k < x.p.notes.length - 1, 1)) { x.n.unsung = true; x.n.cat = 'missing'; }
  for (const x of take((x) => x.k > 0 && !x.n.consonant && x.n.end - x.n.start >= 0.3, 2)) { x.n.lyric = `${x.n.cat === 'none' ? 'sz' : 's'}${x.n.vowel}`; x.n.cat = 'sylNo'; }
  for (const x of take((x) => x.k > 0 && x.n.consonant === 's' && x.n.consonantMs >= 70 && !x.n.sib, 1)) { x.n.lyric = x.n.vowel; x.n.cat = 'sylExtra'; }
  /* Review notes: a mild one is not suggested, a clear one is, with less confidence; short notes the same. */
  const rv = take((x) => x.n.end - x.n.start >= 0.3, 2);
  rv.forEach((x, i) => { x.n.review = true; x.n.detune = i === 0 ? 12 : -40; x.n.cat = i === 0 ? 'reviewMild' : 'reviewClear'; });
  const sh = take((x) => x.k > 0 && x.k < x.p.notes.length - 1 && x.n.end - x.n.start <= 0.45 && nextOf(x).consonant, 4);
  sh.forEach((x, i) => { x.n.end = x.n.start + 0.1; x.n.detune = i < 2 ? 12 : -40; x.n.cat = i < 2 ? 'shortMild' : 'shortClear'; });
  /* One extra note in a rest. */
  const p0 = phrases[4], p1 = phrases[5];
  const gapAt = p0.notes[p0.notes.length - 1].end + 0.32;
  const extras = p1.notes[0].start - gapAt > 0.6 ? [{ midi: 60, start: gapAt, end: gapAt + 0.3, vowel: 'a' }] : [];
  return { phrases, extras, noBreathAfter: [p0.notes[p0.notes.length - 1].index] };
}

/* -- The rows ---------------------------------------------------------------------------------------------------------- */

export async function run(kit) {
  const m = await kit.bundle(`
export * from '${kit.APP}cantorium/dsp/suggest';
export * from '${kit.APP}cantorium/dsp/macros';
export * from '${kit.APP}cantorium/dsp/ensemble';
export * from '${kit.APP}cantorium/dsp/takes';
export * from '${kit.APP}cantorium/dsp/doubles';
export * from '${kit.APP}cantorium/dsp/editList';
export * from '${kit.APP}cantorium/dsp/voiceProfile';
export { reasonText } from '${kit.APP}cantorium/dsp/suggest/words';
export { decompose } from '${kit.APP}cantorium/dsp/decompose';
export { pitchCurves } from '${kit.APP}cantorium/dsp/render/curve';
export { synthVoice, rng } from '${kit.APP}cantorium/bench/synthVoice';
export { SOLO_THRESHOLDS, STACK_THRESHOLDS, EMPTY_EDITS } from '${kit.APP}cantorium/dsp/types';
`, 'suggest');
  const rows = [];
  const row = (name, value, unit, limit, ok) => rows.push(kit.row('suggest', name, value, unit, limit, ok));

  /* Agent "align"'s measures, when they are built. */
  let measureNotes = null;
  if (existsSync(join(kit.FRONTEND, 'src/app/cantorium/dsp/measure.ts'))) {
    try { measureNotes = (await kit.bundle(`export { measureNotes } from '${kit.APP}cantorium/dsp/measure';`, 'suggest-measure')).measureNotes ?? null; } catch { measureNotes = null; }
  }

  /* ---- 1. Suggestions on the main corpus ---- */
  const plan = mainPlan(m);
  const rd = render(m, plan, { seed: 21 });
  const main = analysisOf(m, rd, { measureNotes });
  const sug = main.suggestions;
  /* suggest() alone, on the same input once more (the first call above warmed it up). */
  const t0 = performance.now();
  m.suggest(main.input);
  const sugMs = performance.now() - t0;
  row('measures from', main.measuresFrom, '', 'align when built', null);
  const byNote = new Map();
  for (const s of sug) if (s.note !== null) byNote.set(s.note, [...(byNote.get(s.note) ?? []), s]);
  const NOTE_KINDS = new Set(['pitch', 'drift', 'release', 'timing', 'level', 'syllable']);
  const has = (id, kind, dir) => (byNote.get(id) ?? []).some((s) => s.kind === kind && (dir === undefined || dir(s)));
  let found = 0, injected = 0, untouched = 0, falseHits = 0, wrongKind = 0, injectedNotes = 0;
  const missed = [];
  const falses = [];
  const expectOf = (n) => {
    if (n.cat.startsWith('det') && Math.abs(n.detune) >= 8) return { kind: 'pitch', dir: (s) => Math.sign(s.edit.centerOffsetCents) === -Math.sign(n.detune) };
    if (n.cat.startsWith('time')) return { kind: 'timing', dir: (s) => s.edit?.onsetShiftMs !== undefined && Math.sign(s.edit.onsetShiftMs) === -Math.sign(n.timing) };
    if (n.cat === 'sag') return { kind: 'drift', dir: (s) => s.edit.driftScale < 1 };
    if (n.cat === 'loud' || n.cat === 'soft') return { kind: 'level', dir: (s) => Math.sign(s.edit.gainDb) === -Math.sign(n.gainDb) };
    if (n.cat === 'fall') return { kind: 'release', dir: undefined };
    if (n.cat === 'sylNo' || n.cat === 'sylExtra') return { kind: 'syllable', dir: undefined };
    return null;
  };
  const SPECIAL = new Set(['reviewMild', 'reviewClear', 'shortMild', 'shortClear', 'fallStyle', 'missing']);
  for (const s of rd.sung) {
    if (s.n.extra || SPECIAL.has(s.n.cat)) continue;
    const e = expectOf(s.n);
    const kinds = (byNote.get(s.id) ?? []).filter((x) => NOTE_KINDS.has(x.kind));
    if (e === null) {
      untouched += 1;
      if (kinds.length > 0) { falseHits += 1; falses.push(`${s.id}:${s.n.cat}:${kinds.map((k) => k.kind).join('+')}`); }
      continue;
    }
    injected += 1; injectedNotes += 1;
    if (has(s.id, e.kind, e.dir)) found += 1; else missed.push(`${s.id}:${s.n.cat}`);
    if (kinds.some((k) => k.kind !== e.kind)) wrongKind += 1;
  }
  row('injected note errors found (pitch, drift, timing, level, release, syllable)', pct(found, injected), '%', '≥ 95', pct(found, injected) >= 95);
  row('suggestions on untouched notes (nothing or below leave)', pct(falseHits, untouched), '%', '≤ 2', pct(falseHits, untouched) <= 2);
  row('injected notes with a further suggestion of another kind', pct(wrongKind, injectedNotes), '%', 'measured', null);
  if (missed.length > 0) row('missed (first 6)', missed.slice(0, 6).join(' '), '', '', null);
  if (falses.length > 0) row('false (first 6)', falses.slice(0, 6).join(' '), '', '', null);
  row('notes in the corpus', rd.sung.length, '', '~ 200', null);

  /* Per kind: pitch by size. */
  for (const size of [12, 25, 40]) {
    const list = rd.sung.filter((s) => s.n.cat === `det${size}`);
    const ok = list.filter((s) => has(s.id, 'pitch', (x) => Math.sign(x.edit.centerOffsetCents) === -Math.sign(s.n.detune))).length;
    const strengthOk = list.filter((s) => (byNote.get(s.id) ?? []).some((x) => x.kind === 'pitch' && x.strength === (size >= 20 ? 'clear' : 'mild'))).length;
    row(`pitch ±${size} ct found (strength ${size >= 20 ? 'clear' : 'mild'})`, `${ok}/${list.length}, strength ${strengthOk}/${list.length}`, '', 'all', ok === list.length);
  }
  const det4 = rd.sung.filter((s) => s.n.cat === 'det4');
  row('pitch ±4 ct (below leave) left alone', `${det4.filter((s) => !has(s.id, 'pitch')).length}/${det4.length}`, '', 'all', det4.every((s) => !has(s.id, 'pitch')));

  /* Accepted pitch edits against the truth: |detune + offset|. */
  const residuals = [];
  for (const s of rd.sung) {
    const p = (byNote.get(s.id) ?? []).find((x) => x.kind === 'pitch');
    if (p !== undefined && s.n.cat.startsWith('det')) residuals.push(Math.abs(s.n.detune + p.edit.centerOffsetCents));
  }
  row('accepted pitch edit: error left (max over the found)', Math.max(...residuals), 'ct', '< 2', Math.max(...residuals) < 2);
  row('accepted pitch edit: error left (median)', median(residuals), 'ct', 'measured', null);
  row('vibrato changed by any suggestion', sug.filter((s) => s.edit !== null && (s.edit.vibratoRateScale !== undefined || s.edit.vibratoDepthScale !== undefined)).length, '', '0', sug.every((s) => s.edit === null || (s.edit.vibratoRateScale === undefined && s.edit.vibratoDepthScale === undefined)));
  const driftEdits = sug.filter((s) => s.kind === 'drift').map((s) => s.edit.driftScale);
  row('drift suggestions: driftScale range', driftEdits.length === 0 ? 'none' : `${Math.min(...driftEdits)} … ${Math.max(...driftEdits)}`, '', '0.4 … 0.6, never 0', driftEdits.every((x) => x >= 0.4 && x <= 0.6));

  /* Special notes. */
  const cat = (c) => rd.sung.filter((s) => s.n.cat === c);
  const rvMild = cat('reviewMild'), rvClear = cat('reviewClear');
  const rvClearSug = rvClear.flatMap((s) => (byNote.get(s.id) ?? []).filter((x) => x.kind === 'pitch'));
  const normalClear = sug.filter((x) => x.kind === 'pitch' && x.strength === 'clear' && !rd.sung.find((s) => s.id === x.note)?.n.review);
  row('review notes: mild left alone, clear suggested with less confidence', `mild ${rvMild.filter((s) => !has(s.id, 'pitch')).length}/${rvMild.length}, clear ${rvClearSug.length}/${rvClear.length} at ${rvClearSug[0]?.confidence ?? '-'} (others ≥ ${Math.min(...normalClear.map((x) => x.confidence))})`, '', 'all', rvMild.every((s) => !has(s.id, 'pitch')) && rvClearSug.length === rvClear.length && rvClearSug.every((x) => x.confidence < Math.min(...normalClear.map((y) => y.confidence))));
  const shMild = cat('shortMild'), shClear = cat('shortClear');
  row('short notes (100 ms): mild left alone, clear suggested', `mild ${shMild.filter((s) => !has(s.id, 'pitch')).length}/${shMild.length}, clear ${shClear.filter((s) => has(s.id, 'pitch')).length}/${shClear.length}`, '', 'all', shMild.every((s) => !has(s.id, 'pitch')) && shClear.every((s) => has(s.id, 'pitch')));
  const style = cat('fallStyle');
  row('stylistic falls at phrase ends (120 ct / 200 ms) left alone', `${style.filter((s) => !has(s.id, 'release')).length}/${style.length}`, '', 'all', style.every((s) => !has(s.id, 'release')));

  /* Problems from the features. */
  const overlaps = (s, a, b) => s.region !== undefined ? s.region.from < b && s.region.to > a : s.at >= a - 0.05 && s.at <= b + 0.05;
  const kindOf = (k) => sug.filter((s) => s.kind === k);
  const sibs = cat('sib'), plos = cat('plo'), clips = cat('clip');
  const sibFound = sibs.filter((s) => kindOf('sibilance').some((x) => overlaps(x, s.pre, s.start))).length;
  const sibFalse = kindOf('sibilance').filter((x) => !sibs.some((s) => overlaps(x, s.pre, s.start))).length;
  const ploFound = plos.filter((s) => kindOf('plosive').some((x) => overlaps(x, s.pre - 0.01, s.pre + 0.06))).length;
  const ploFalse = kindOf('plosive').filter((x) => !plos.some((s) => overlaps(x, s.pre - 0.01, s.pre + 0.06))).length;
  const clipFound = clips.filter((s) => kindOf('clip').some((x) => x.at >= s.start && x.at <= s.end)).length;
  const brFound = rd.breaths.filter(([a, b]) => kindOf('breath').some((x) => overlaps(x, a, b))).length;
  const brFalse = kindOf('breath').filter((x) => !rd.breaths.some(([a, b]) => overlaps(x, a, b))).length;
  const brCuts = kindOf('breath').map((x) => x.region.breathDb);
  const missFound = rd.missing.filter((i) => sug.some((s) => s.kind === 'missing' && s.id === `missing:t${i}`)).length;
  const extraFound = rd.sung.filter((s) => s.n.extra).filter((s) => sug.some((x) => x.kind === 'extra' && x.note === s.id)).length;
  const extraN = rd.sung.filter((s) => s.n.extra).length;
  const probs = sibs.length + plos.length + clips.length + rd.breaths.length + rd.missing.length + extraN;
  const probFound = sibFound + ploFound + clipFound + brFound + missFound + extraFound;
  row('injected problems found (sibilance, plosive, clip, breath, missing, extra)', pct(probFound, probs), '%', '≥ 95', pct(probFound, probs) >= 95);
  row('problems: per kind found', `sib ${sibFound}/${sibs.length}, plo ${ploFound}/${plos.length}, clip ${clipFound}/${clips.length}, breath ${brFound}/${rd.breaths.length}, missing ${missFound}/${rd.missing.length}, extra ${extraFound}/${extraN}`, '', '', null);
  row('problem suggestions where nothing was injected', `sib ${sibFalse}, plo ${ploFalse}, breath ${brFalse}, clip ${kindOf('clip').length - clipFound}, noise ${kindOf('noise').length}`, '', 'none', sibFalse + ploFalse + brFalse + (kindOf('clip').length - clipFound) + kindOf('noise').length === 0);
  row('breath cuts within −12 … −6 dB (never removed)', brCuts.length === 0 ? 'none' : `${Math.min(...brCuts)} … ${Math.max(...brCuts)}`, 'dB', '−12 … −6', brCuts.length > 0 && brCuts.every((x) => x >= -12 && x <= -6));

  /* Every reason has its words in all three languages. */
  const langs = ['en', 'de', 'pl'];
  let unworded = 0;
  const reasonsSeen = new Set();
  for (const s of sug) for (const lang of langs) {
    reasonsSeen.add(s.reason.key);
    const text = m.reasonText(s.reason, lang);
    if (text.includes('{') || text.startsWith('cantoriumWords.')) unworded += 1;
  }
  row('reasons without words or with an unfilled value (en, de, pl)', unworded, '', '0', unworded === 0);
  const sample = sug.find((s) => s.reason.key === 'pitchFlatSag') ?? sug.find((s) => s.kind === 'pitch');
  if (sample !== undefined) row('a reason in Polish', m.reasonText(sample.reason, 'pl'), '', '', null);
  row('suggest() time, ~200 notes', sugMs, 'ms', 'measured (analysis budget §10)', null);

  /* Noise warning: the same voice in a noisy room. */
  const noisy = analysisOf(m, render(m, { phrases: plan.phrases.slice(0, 3) }, { seed: 23, noiseDb: -46 }));
  const quiet = analysisOf(m, render(m, { phrases: plan.phrases.slice(0, 3) }, { seed: 23, noiseDb: -75 }));
  row('noise floor −46 dBFS warned, −75 dBFS not', `${noisy.suggestions.some((s) => s.kind === 'noise')} / ${quiet.suggestions.some((s) => s.kind === 'noise')}`, '', 'true / false', noisy.suggestions.some((s) => s.kind === 'noise') && !quiet.suggestions.some((s) => s.kind === 'noise'));

  /* Stacked thresholds on the same takes (measured). */
  const stacked = m.suggest({ ...main.input, thresholds: m.STACK_THRESHOLDS });
  const stackPitch = rd.sung.filter((s) => s.n.cat === 'det12').filter((s) => stacked.some((x) => x.note === s.id && x.kind === 'pitch' && x.strength === 'clear')).length;
  row('stacked thresholds: ±12 ct become clear', `${stackPitch}/${rd.sung.filter((s) => s.n.cat === 'det12').length}`, '', 'measured', null);

  /* Profile: a known tendency makes matching suggestions surer. */
  const profile = { v: 1, name: 'x', range: [5500, 6900], tendencies: [{ key: 'lateOnsets', size: 20, notes: 30 }], strengths: { center: 0.7, drift: 0.5, timing: 0.6, leveling: 0.4 }, takes: 3 };
  const withProfile = m.suggest({ ...main.input, profile });
  const late = sug.filter((s) => s.kind === 'timing' && s.edit?.onsetShiftMs < 0);
  const lateP = late.map((s) => withProfile.find((x) => x.id === s.id));
  row('profile "late onsets": late-onset suggestions surer', `${lateP.filter((x, i) => x !== undefined && x.confidence > late[i].confidence).length}/${late.length}`, '', 'all', late.length > 0 && lateP.every((x, i) => x !== undefined && (x.confidence > late[i].confidence || late[i].confidence >= 0.98)));

  /* Ids stable for the same analysis. */
  const again = m.suggest(main.input);
  row('ids stable for the same analysis', again.map((s) => s.id).join() === sug.map((s) => s.id).join(), '', 'true', again.map((s) => s.id).join() === sug.map((s) => s.id).join());

  /* ---- 2. Macros ---- */
  const A = main.analysis, E = m.EMPTY_EDITS;
  const pe = new Map(A.measures.map((x) => [x.id, x.pitchError]));
  const sugE = new Map(sug.filter((s) => s.kind === 'pitch').map((s) => [s.note, -s.edit.centerOffsetCents]));
  const errOf = (id) => sugE.get(id) ?? pe.get(id);
  const full = m.applyMacros(A, E, { center: 1 });
  const fullLeft = Object.entries(full.notes).map(([id, e]) => Math.abs(errOf(id) + (e.centerOffsetCents ?? 0)));
  row('macro center 100 %: every note onto its target (max error left)', Math.max(...fullLeft), 'ct', '≤ 0.05', Math.max(...fullLeft) <= 0.051);
  const c70 = m.applyMacros(A, E, { center: 0.7 });
  const fr = (lo, hi) => Object.entries(c70.notes).filter(([id]) => Math.abs(errOf(id)) >= lo && Math.abs(errOf(id)) < hi).map(([id, e]) => -e.centerOffsetCents / errOf(id));
  const clearFr = fr(20, 999), smallFr = fr(0.5, 8);
  row('macro center 70 %: clear errors move 70 % of the way', `${Math.min(...clearFr).toFixed(3)} … ${Math.max(...clearFr).toFixed(3)}`, '', '0.70 ± 0.01', clearFr.every((x) => Math.abs(x - 0.7) <= 0.01));
  row('macro center 70 %: errors under 8 ct move less', `${Math.min(...smallFr).toFixed(2)} … ${Math.max(...smallFr).toFixed(2)}`, '', '< 0.7', smallFr.length > 0 && smallFr.every((x) => x < 0.7));
  const zero = m.applyMacros(A, c70, { center: 0 });
  row('macro center 0 %: offsets removed', Object.values(zero.notes).filter((e) => e.centerOffsetCents !== undefined).length, '', '0', Object.values(zero.notes).every((e) => e.centerOffsetCents === undefined));
  const handId = A.align.notes.find((n) => errOf(n.id) !== null && Math.abs(errOf(n.id)) > 10).id;
  const hand = m.setNoteEdit(E, handId, { centerOffsetCents: 3 });
  const kept = m.applyMacros(A, hand, { center: 1 }), taken = m.applyMacros(A, hand, { center: 1, includeByHand: true });
  row('macros leave hand-edited notes (unless asked)', `${kept.notes[handId].centerOffsetCents} / ${taken.notes[handId].centerOffsetCents}`, 'ct', '3 / moved', kept.notes[handId].centerOffsetCents === 3 && taken.notes[handId].centerOffsetCents !== 3);
  const allMacro = m.applyMacros(A, E, { center: 1, drift: 1, timing: 1, leveling: 1, retuneMs: 40 });
  row('macros never touch the vibrato', Object.values(allMacro.notes).filter((e) => e.vibratoRateScale !== undefined || e.vibratoDepthScale !== undefined).length, '', '0', Object.values(allMacro.notes).every((e) => e.vibratoRateScale === undefined && e.vibratoDepthScale === undefined));
  const eff = m.macroEffects(A, E, { center: 0.7, drift: 0.5, timing: 0.5, leveling: 0.5 });
  const app = m.applyMacros(A, E, { center: 0.7, drift: 0.5, timing: 0.5, leveling: 0.5 });
  const counts = { center: 0, drift: 0, timing: 0, leveling: 0 };
  for (const e of Object.values(app.notes)) { if (e.centerOffsetCents !== undefined) counts.center += 1; if (e.driftScale !== undefined) counts.drift += 1; if (e.onsetShiftMs !== undefined) counts.timing += 1; if (e.gainDb !== undefined) counts.leveling += 1; }
  row('macro effects = what applying changes (counts)', `${eff.center.notes}/${counts.center} ${eff.drift.notes}/${counts.drift} ${eff.timing.notes}/${counts.timing} ${eff.leveling.notes}/${counts.leveling}`, '', 'equal', eff.center.notes === counts.center && eff.drift.notes === counts.drift && eff.timing.notes === counts.timing && eff.leveling.notes === counts.leveling);
  const sagIds = rd.sung.filter((s) => s.n.cat === 'sag').map((s) => s.id);
  const d1 = m.applyMacros(A, E, { drift: 1 });
  row('macro drift 100 %: sagging notes held straight', `${sagIds.filter((id) => d1.notes[id]?.driftScale === 0).length}/${sagIds.length}`, '', 'all', sagIds.every((id) => d1.notes[id]?.driftScale === 0));
  /* The sag in the render (`sagLeftOf`): an accepted sag suggestion should leave driftScale × the sag, the drift macro at 100 %
     (driftScale 0) none. */
  const sagged = rd.sung.filter((s) => s.n.cat === 'sag');
  const sagLeft = (edits) => sagLeftOf(m, A, edits, sagged.map((s) => [s, s.id]), plan);
  const sagSug = new Map(sug.filter((x) => x.kind === 'drift' && sagIds.includes(x.note)).map((x) => [x.note, x.edit.driftScale]));
  let accepted = E;
  for (const [id, driftScale] of sagSug) accepted = m.setNoteEdit(accepted, id, { driftScale });
  const acc = sagLeft(accepted).filter((x) => sagSug.has(x.id));
  const accOff = acc.length === 0 ? Infinity : Math.max(...acc.map((x) => Math.abs(x.left - x.scale * x.was)));
  row(`accepted sag suggestions (${acc.length}): sag left in the render vs driftScale × sag, last 15 % before the end ramp (max |Δ|)`, round1(accOff), 'ct', '≤ 3', accOff <= 3);
  row('accepted sag suggestions: sag before the end ramp, before → after (driftScale)', acc.length === 0 ? 'none' : `${round1(Math.min(...acc.map((x) => x.was)))} … ${round1(Math.max(...acc.map((x) => x.was)))} → ${round1(Math.min(...acc.map((x) => x.left)))} … ${round1(Math.max(...acc.map((x) => x.left)))} (${Math.min(...acc.map((x) => x.scale))} … ${Math.max(...acc.map((x) => x.scale))})`, 'ct', 'measured', null);
  const flat = sagLeft(d1);
  const flatLeft = Math.max(...flat.map((x) => Math.abs(x.left)));
  row('macro drift 100 %: sag left in the render, last 15 % before the end ramp (max)', round1(flatLeft), 'ct', '≤ 3', flatLeft <= 3);
  row('macro drift 100 %: sag left, last 15 % with the 40 ms end ramp (max) / worst frame', `${round1(Math.max(...flat.map((x) => Math.abs(x.withRamp))))} / ${round1(Math.max(...flat.map((x) => x.worst)))}`, 'ct', 'measured (render/curve.ts ramp)', null);
  /* Leveling also evens out whole phrases, so a loud note is judged against the gain the rest of its phrase gets. */
  const lev = m.applyMacros(A, E, { leveling: 1 });
  const gainOf = (x) => lev.notes[x.id]?.gainDb ?? 0;
  const loud = rd.sung.filter((s) => s.n.cat === 'loud').map((s) => {
    const rest = plan.phrases.find((q) => q.notes.includes(s.n)).notes.map((n) => rd.sung.find((x) => x.n === n)).filter((x) => x !== undefined && x.n.cat !== 'loud');
    return gainOf(s) - median(rest.map(gainOf));
  });
  row('macro leveling 100 %: the loud notes (+9 dB) come down against their phrase', loud.map((x) => x.toFixed(1)).join(' '), 'dB', '≈ −9', loud.length > 0 && loud.every((x) => x < -6));
  const tm = m.applyMacros(A, E, { timing: 1 });
  const tLeft = rd.sung.filter((s) => s.n.cat.startsWith('time')).map((s) => Math.abs((s.n.timing ?? 0) + (tm.notes[s.id]?.onsetShiftMs ?? 0)));
  row('macro timing 100 %: onsets onto the beat (max error left)', Math.max(...tLeft), 'ms', '≤ 1', Math.max(...tLeft) <= 1);

  /* ---- 3. Edit lists ---- */
  let st = { edits: E, accepted: [], rejected: [] };
  st = m.accept(st, sug, { by: 'all' });
  const wrote = sug.filter((s) => s.edit !== null && s.note !== null).every((s) => Object.entries(s.edit).every(([k, v]) => st.edits.notes[s.note]?.[k] === v || (k === 'transition')));
  const regionsIn = sug.filter((s) => s.region !== undefined).every((s) => st.edits.regions.some((r) => r.id === s.region.id));
  row('accept all: every edit and region written, every id accepted', wrote && regionsIn && st.accepted.length === sug.length, '', 'true', wrote && regionsIn && st.accepted.length === sug.length);
  const onePitch = sug.find((s) => s.kind === 'pitch');
  const st2 = m.reject(st, sug, { by: 'ids', ids: [onePitch.id] });
  row('reject an accepted suggestion: its edit taken back', st2.edits.notes[onePitch.note]?.centerOffsetCents === undefined && st2.rejected.includes(onePitch.id) && !st2.accepted.includes(onePitch.id), '', 'true', st2.edits.notes[onePitch.note]?.centerOffsetCents === undefined && st2.rejected.includes(onePitch.id));
  const ph = { from: rd.sung[10].start - 0.01, to: rd.sung[30].end };
  const st3 = m.accept({ edits: E, accepted: [], rejected: [] }, sug, { by: 'phrase', ...ph });
  row('accept per phrase: only suggestions inside it', st3.accepted.every((id) => { const s = sug.find((x) => x.id === id); return s.at >= ph.from && s.at < ph.to; }) && st3.accepted.length > 0, '', 'true', st3.accepted.every((id) => { const s = sug.find((x) => x.id === id); return s.at >= ph.from && s.at < ph.to; }) && st3.accepted.length > 0);
  const st4 = m.accept({ edits: E, accepted: [], rejected: [] }, sug, { by: 'above', size: 20, kinds: ['pitch'] });
  row('accept "everything above 20 ct"', st4.accepted.every((id) => { const s = sug.find((x) => x.id === id); return s.kind === 'pitch' && s.size >= 20; }) && st4.accepted.length > 0, '', 'true', st4.accepted.every((id) => { const s = sug.find((x) => x.id === id); return s.kind === 'pitch' && s.size >= 20; }) && st4.accepted.length > 0);
  row('isEmpty: empty and zero-valued lists, not a 1 ct offset', `${m.isEmpty(E)} ${m.isEmpty({ v: 1, notes: { t1: { centerOffsetCents: 0, driftScale: 1, byHand: true } }, regions: [{ id: 'r', from: 0, to: 1, gainDb: 0 }], warp: { source: [0, 2], target: [0, 2] } })} ${m.isEmpty({ v: 1, notes: { t1: { centerOffsetCents: 1 } }, regions: [] })}`, '', 'true true false', m.isEmpty(E) && m.isEmpty({ v: 1, notes: { t1: { centerOffsetCents: 0, driftScale: 1, byHand: true } }, regions: [{ id: 'r', from: 0, to: 1, gainDb: 0 }] }) && !m.isEmpty({ v: 1, notes: { t1: { centerOffsetCents: 1 } }, regions: [] }));
  const ka = m.editsKey({ v: 1, notes: { t1: { centerOffsetCents: 5, driftScale: 0.5 }, t2: { gainDb: -3 } }, regions: [{ id: 'a', from: 1, to: 2, breathDb: -8 }] }, 'A');
  const kb = m.editsKey({ regions: [{ breathDb: -8, to: 2, from: 1, id: 'zz' }], notes: { t2: { gainDb: -3, onsetShiftMs: 0 }, t1: { driftScale: 0.5, centerOffsetCents: 5, byHand: true } }, v: 1 }, 'A');
  const kc = m.editsKey({ v: 1, notes: { t1: { centerOffsetCents: 5.1, driftScale: 0.5 }, t2: { gainDb: -3 } }, regions: [{ id: 'a', from: 1, to: 2, breathDb: -8 }] }, 'A');
  const kd = m.editsKey({ v: 1, notes: { t1: { centerOffsetCents: 5, driftScale: 0.5 }, t2: { gainDb: -3 } }, regions: [{ id: 'a', from: 1, to: 2, breathDb: -8 }] }, 'B');
  row('editsKey stable across key order and neutral values, changes with a value or the tier', `${ka === kb} ${ka !== kc} ${ka !== kd} (${ka})`, '', 'true true true', ka === kb && ka !== kc && ka !== kd && /^A-[0-9a-f]{16}$/.test(ka));
  /* Undo history: 150 steps back and forth; 300 steps compacted to 200; JSON round trip; a drag is one step. */
  const r0 = m.rng(9);
  const steps = [E];
  let h = m.EMPTY_HISTORY, cur = E;
  for (let i = 0; i < 150; i += 1) {
    const ids = A.align.notes.map((n) => n.id);
    const next = m.setNoteEdit(cur, ids[Math.floor(r0() * ids.length)], { centerOffsetCents: Math.round(r0() * 400 - 200) / 10 });
    h = m.record(h, cur); cur = next; steps.push(cur);
  }
  let back = cur, hb = h, undone = 0;
  for (;;) { const u = m.undo(hb, back); if (u === null) break; back = u.edits; hb = u.history; undone += 1; }
  let fwd = back, hf = hb;
  for (;;) { const u = m.redo(hf, fwd); if (u === null) break; fwd = u.edits; hf = u.history; }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  row('undo all 150 steps → the start, redo all → the end', `${undone} ${same(back, E)} ${same(fwd, cur)}`, '', '150 true true', undone === 150 && same(back, E) && same(fwd, cur));
  let h3 = m.EMPTY_HISTORY, c3 = E;
  for (let i = 0; i < 300; i += 1) { const nx = m.setNoteEdit(c3, `t${i % 40}`, { gainDb: (i % 13) - 6 }); h3 = m.record(h3, c3); c3 = nx; }
  const h3json = JSON.parse(JSON.stringify(h3));
  const u3 = m.undo(h3json, c3);
  row('history of 300 steps compacted to ≤ 200, survives JSON', `${h3.past.length} ${u3 !== null && same(u3.edits, h3.past[h3.past.length - 1])}`, '', '200 true', h3.past.length <= 200 && h3.past.length >= 199 && u3 !== null && same(u3.edits, h3.past[h3.past.length - 1]));
  let hd = m.EMPTY_HISTORY, cd = E;
  for (let i = 0; i < 10; i += 1) { const nx = m.setNoteEdit(cd, 't3', { centerOffsetCents: i }); hd = m.record(hd, cd, { key: 'drag:t3' }); cd = nx; }
  const ud = m.undo(hd, cd);
  row('a drag (10 moves, one key) is one undo step', `${hd.past.length} ${ud !== null && same(ud.edits, E)}`, '', '1 true', hd.past.length === 1 && ud !== null && same(ud.edits, E));
  /* Splits and merges keep ids. */
  const al = A.align;
  const ordered = [...al.notes].sort((a, b) => a.start - b.start);
  const n5 = ordered.find((n, i) => i > 10 && n.id.startsWith('t') && n.end - n.start >= 0.4);
  const pairAt = ordered.findIndex((n, i) => i > ordered.indexOf(n5) + 1 && n.id.startsWith('t') && ordered[i + 1]?.id.startsWith('t'));
  const n6 = ordered[pairAt], n7 = ordered[pairAt + 1];
  const id5 = n5.id;
  let se = m.splitNote(E, id5, (n5.start + n5.end) / 2);
  se = m.splitNote(se, `${id5}.1`, n5.start + 0.75 * (n5.end - n5.start));
  se = m.splitNote(se, id5, n5.start + 0.25 * (n5.end - n5.start));
  se = m.mergeNotes(m.setNoteEdit(se, n7.id, { gainDb: -2 }), n6.id, n7.id);
  const sa = m.applySplits(al, se);
  const ids5 = sa.notes.filter((n) => n.id === id5 || n.id.startsWith(`${id5}.`)).map((n) => n.id).join(',');
  const merged = sa.notes.find((n) => n.id === n6.id);
  const want5 = [id5, `${id5}.3`, `${id5}.1`, `${id5}.2`].join(',');
  row('splits and merges: stable ids, merged end', `${ids5}; ${n7.id} gone ${!sa.notes.some((n) => n.id === n7.id)}; ${n6.id} ends at ${n7.id}'s end ${Math.abs(merged.end - n7.end) < 1e-9}; its edit dropped ${se.notes[n7.id] === undefined}`, '', want5, ids5 === want5 && !sa.notes.some((n) => n.id === n7.id) && Math.abs(merged.end - n7.end) < 1e-9 && se.notes[n7.id] === undefined);

  /* ---- 4. Ensemble intonation ---- */
  const chordVoice = (midi, detune, role, seed, moving = false) => {
    const notes = moving
      ? Array.from({ length: 8 }, (_, i) => ({ midi: midi + [0, 2, 4, 2, 0, 2, 4, 5][i], start: 0.5 + i * 0.2, end: 0.5 + (i + 1) * 0.2, vowel: 'a', detune }))
      : [{ midi, start: 0.5, end: 2.1, vowel: 'a', detune }, { midi: midi + 2, start: 2.1, end: 2.4, vowel: 'a' }];
    const rdv = render(m, { phrases: [{ notes, vib: !moving, sag: undefined }] }, { seed, breaths: false });
    return { track: `${role}-${midi}`, analysis: analysisOf(m, rdv, { seed }).analysis, role, offset: 0 };
  };
  const bass = chordVoice(48, 0, 'bass', 31), third = chordVoice(64, 0, 'harmony', 32), fifth = chordVoice(67, 15, 'lead', 33), mover = chordVoice(72, 0, 'harmony', 34, true);
  const voices = [bass, third, fifth, mover];
  const chords = m.heldChords(voices);
  row('held chords found (one, three voices; the moving line not in it)', `${chords.length} chord(s), ${chords[0]?.voices.length ?? 0} voices, root ${chords[0]?.root}`, '', '1, 3, 0', chords.length >= 1 && chords[0].voices.length === 3 && chords[0].root === 0 && chords.every((c) => !c.voices.some((v) => v.track === mover.track)));
  const et = m.ensembleSuggestions(voices, { pureIntervals: false, thresholds: m.STACK_THRESHOLDS });
  const etFifth = et.get(fifth.track) ?? [];
  row('ensemble: the voice 15 ct sharp is flagged, the others not', `fifth ${etFifth.length} (${etFifth[0]?.edit?.centerOffsetCents} ct), third ${et.get(third.track).length}, bass ${et.get(bass.track).length}, moving ${et.get(mover.track).length}`, '', 'fifth ≈ −15, others 0', etFifth.length === 1 && Math.abs(etFifth[0].edit.centerOffsetCents + 15) <= 2 && et.get(third.track).length === 0 && et.get(bass.track).length === 0 && et.get(mover.track).length === 0);
  const pure = m.ensembleSuggestions(voices, { pureIntervals: true, thresholds: m.STACK_THRESHOLDS });
  const pThird = pure.get(third.track)?.[0]?.edit?.centerOffsetCents, pFifth = pure.get(fifth.track)?.[0]?.edit?.centerOffsetCents;
  row('ensemble pure intervals: the major third', pThird, 'ct', '≈ −14 (−13.7 ± 1.5)', pThird !== undefined && Math.abs(pThird + 13.7) <= 1.5);
  row('ensemble pure intervals: the (sharp) fifth, the bass stays', `${pFifth} ct, bass ${pure.get(bass.track).length}`, '', '≈ +2 − 15, bass 0', pFifth !== undefined && Math.abs(pFifth - (1.96 - 15)) <= 2 && pure.get(bass.track).length === 0);
  if (pure.get(third.track)?.[0] !== undefined) row('ensemble reason in Polish', m.reasonText(pure.get(third.track)[0].reason, 'pl'), '', '', null);

  /* ---- 5. Takes and the auto-comp ---- */
  /* Four phrases of five notes; `bad(p, k)` says how a note goes wrong: { detune, timing, unsung }. */
  const compPlan = (seed, bad) => {
    const r = m.rng(seed);
    const phrases = [];
    let t = 0.6;
    for (let p = 0; p < 4; p += 1) {
      const notes = [];
      for (let k = 0; k < 5; k += 1) {
        const consonant = k % 2 === 0 ? 't' : undefined;
        if (k > 0 && consonant) t += 0.1;
        const dur = k === 4 ? 0.9 : 0.4;
        const b = bad(p, k, r) ?? {};
        notes.push({ midi: [60, 62, 64, 65, 67][k], start: t, end: t + dur, vowel: 'a', consonant, consonantMs: consonant ? 60 : undefined, detune: b.detune ?? (r() - 0.5) * 4, timing: b.timing ?? 0, unsung: b.unsung === true });
        t += dur;
      }
      phrases.push({ notes, vib: true });
      t += 0.8;
    }
    return { phrases };
  };
  const badIn = (list) => (p, k, r) => (list.includes(p) ? { detune: r() < 0.5 ? -35 : 35, timing: 45 } : null);
  const takeOf = (id, plan2, seed, at = 0) => { const rr = render(m, plan2, { seed, at }); return { id, analysis: analysisOf(m, rr, { seed }).analysis, at, rr }; };
  const tA = takeOf('A', compPlan(41, badIn([1])), 41), tB = takeOf('B', compPlan(42, badIn([0, 2])), 42, 0.02);
  const phrases = m.phrasesOf(tA.rr.targets);
  const sA = m.scoreTake(tA.analysis, tA.rr.targets), sB = m.scoreTake(tB.analysis, tB.rr.targets, { at: 0.02 });
  row('take scores per phrase (A: phrase 2 bad; B: phrases 1 and 3 bad)', `A ${sA.phrases.map((p) => Math.round(p.score)).join('/')} · B ${sB.phrases.map((p) => Math.round(p.score)).join('/')}`, '', 'bad < good', sA.phrases[1].score < sA.phrases[0].score && sB.phrases[0].score < sA.phrases[0].score && sB.phrases[1].score > sA.phrases[1].score);
  if (sA.phrases[1].reasons[0]) row('take reason in Polish', m.reasonText(sA.phrases[1].reasons[0], 'pl', 'take.reason'), '', '', null);
  const comp = m.autoComp([tA, tB], phrases);
  const playing = (t) => comp.segments.find((s) => t >= s.from && t < s.to)?.take;
  const mid = (p) => (p.from + p.to) / 2;
  const chosen = phrases.map((p) => playing(mid(p))).join('');
  const lanesOf = { A: tA, B: tB };
  /* Inside a vowel: more than half an analysis frame (2.5 ms) from its edges — a cut at a legato joint is on the boundary. */
  const inVowel = (take, t) => take.analysis.align.notes.some((n) => t > take.at + n.start + HOP / 2 && t < take.at + n.end - HOP / 2);
  let badCuts = 0;
  for (let i = 1; i < comp.segments.length; i += 1) { const t = comp.segments[i].from; if (inVowel(lanesOf[comp.segments[i - 1].take], t) || inVowel(lanesOf[comp.segments[i].take], t)) badCuts += 1; }
  row('auto-comp picks the good take per phrase', chosen, '', 'ABAA', chosen === 'ABAA');
  row('auto-comp cuts inside a vowel', `${badCuts} of ${comp.segments.length - 1}`, '', '0', badCuts === 0);
  const fades = comp.segments.map((s) => s.fadeMs);
  row('auto-comp crossfades', fades.join(' '), 'ms', '10 … 30', fades.every((x) => x >= 10 && x <= 30));
  /* C misses one note of the last phrase; D sang the last phrase out of tune except that very note. */
  const tC = takeOf('C', compPlan(43, (p, k) => (p === 3 && k === 2 ? { unsung: true } : null)), 43);
  const tD = takeOf('D', compPlan(44, (p, k) => (p === 3 && k !== 2 ? { detune: 25 } : null)), 44);
  const comp2 = m.autoComp([tC, tD], m.phrasesOf(tC.rr.targets));
  const p3 = m.phrasesOf(tC.rr.targets)[3];
  const inP3 = comp2.segments.filter((s) => s.to > p3.from && s.from < p3.to).map((s) => s.take).join('');
  const lanes2 = { C: tC, D: tD };
  let bad2 = 0;
  for (let i = 1; i < comp2.segments.length; i += 1) { const t = comp2.segments[i].from; if (inVowel(lanes2[comp2.segments[i - 1].take], t) || inVowel(lanes2[comp2.segments[i].take], t)) bad2 += 1; }
  row('auto-comp: a missing note is taken from the other take (2 switches in that phrase)', `${inP3}, cuts in vowels ${bad2}`, '', 'CDC, 0', inP3 === 'CDC' && bad2 === 0);

  /* ---- 6. Doubles ---- */
  const dPlan = (seed, shiftMs, consMs, detune = 0) => {
    const r = m.rng(seed);
    const notes = [];
    let t = 0.6;
    for (let k = 0; k < 16; k += 1) {
      const consonant = k % 3 === 2 ? undefined : k % 2 === 0 ? 's' : 't';
      if (k > 0) t += consonant ? 0.12 : 0;
      const dur = [0.35, 0.5, 0.7][k % 3];
      notes.push({ midi: [57, 60, 62, 64, 62, 60][k % 6], start: t, end: t + dur, vowel: ['a', 'o', 'e'][k % 3], consonant, consonantMs: consonant ? consMs : undefined, timing: shiftMs ? Math.round((r() * 2 - 1) * shiftMs) : 0, endTiming: shiftMs ? Math.round((r() * 2 - 1) * 30) : 0, detune });
      t += dur;
      if (k % 6 === 5) t += 0.6;
    }
    return { phrases: [{ notes, vib: true }] };
  };
  const gR = render(m, dPlan(51, 0, 60), { seed: 51, at: 0.3 }), dR = render(m, dPlan(52, 40, 100, 10), { seed: 52, at: 0.5 });
  const G = { analysis: analysisOf(m, gR, { seed: 51 }).analysis, at: 0.3 }, D = { analysis: analysisOf(m, dR, { seed: 52 }).analysis, at: 0.5 };
  const warpAt = (w, s) => {
    const xs = w.source, ys = w.target;
    if (s <= xs[0]) return ys[0] + (s - xs[0]);
    for (let i = 0; i + 1 < xs.length; i += 1) if (s <= xs[i + 1]) return ys[i] + ((ys[i + 1] - ys[i]) * (s - xs[i])) / (xs[i + 1] - xs[i]);
    return ys[ys.length - 1] + (s - xs[xs.length - 1]);
  };
  const errs = (w, pick) => {
    const out = [];
    for (const n of D.analysis.align.notes) {
      const g = G.analysis.align.notes.find((x) => x.id === n.id);
      if (g === undefined) continue;
      const [ds, gs] = pick(n, g);
      if (ds === null) continue;
      out.push(Math.abs(warpAt(w, ds) + D.at - (gs + G.at)) * 1000);
    }
    return out;
  };
  const before = errs({ source: [0, 1], target: [0, 1] }, (n, g) => [n.start, g.start]);
  const t1 = performance.now();
  const aligned = m.alignDouble(G, D, { tightness: 1, endings: true, consonants: true });
  const alignMs = performance.now() - t1;
  const after = errs(aligned.warp, (n, g) => [n.start, g.start]);
  row('double: onset error before aligning (median)', median(before), 'ms', 'measured (±40 ms injected)', null);
  row('double: onset error after aligning at tightness 1 (median)', median(after), 'ms', '≤ 10', median(after) <= 10);
  row('double: onset error after aligning, 90th percentile', quant(after, 0.9), 'ms', 'measured', null);
  const consErr = errs(aligned.warp, (n, g) => [n.start - n.pre >= 0.01 ? n.pre : null, g.pre]);
  row('double: consonant start error with "consonants" (median)', median(consErr), 'ms', 'measured', null);
  const endErr = errs(aligned.warp, (n, g) => [n.end, g.end]);
  row('double: note end error with "endings" (median)', median(endErr), 'ms', 'measured', null);
  const keepCons = m.alignDouble(G, D, { tightness: 1, endings: false, consonants: false });
  const consLen = D.analysis.align.notes.filter((n) => n.start - n.pre >= 0.01).map((n) => Math.abs((warpAt(keepCons.warp, n.start) - warpAt(keepCons.warp, n.pre)) - (n.start - n.pre)) * 1000);
  row('double without "consonants": consonants keep their length (max change)', Math.max(...consLen), 'ms', '≤ 2', Math.max(...consLen) <= 2);
  const idw = m.alignDouble(G, D, { tightness: 0, endings: true, consonants: true });
  const identity = idw.warp.source.every((s, i) => s === idw.warp.target[i]) && Object.keys(idw.pitch).length === 0;
  row('double at tightness 0: the warp is the identity', identity, '', 'true', identity);
  const half = m.alignDouble(G, D, { tightness: 0.5, endings: true, consonants: true });
  row('double at tightness 0.5: onset error (median)', median(errs(half.warp, (n, g) => [n.start, g.start])), 'ms', 'measured (≈ half)', null);
  const pulls = Object.values(aligned.pitch).map((e) => e.centerOffsetCents);
  row('double pitch pull (double 10 ct sharp, tightness 1)', `${round1(median(pulls))} ct on ${pulls.length} notes`, '', '≈ −7 (70 %)', pulls.length > 10 && Math.abs(median(pulls) + 7) <= 1.5);
  row('double warp anchors / DTW time', `${aligned.warp.source.length} anchors, ${alignMs.toFixed(0)} ms`, '', 'measured', null);
  const ew = m.withWarp(E, aligned.warp, aligned.pitch);
  row('double written into the edit list (warp + pulls)', ew.warp === aligned.warp && Object.keys(ew.notes).length === pulls.length, '', 'true', ew.warp === aligned.warp && Object.keys(ew.notes).length === pulls.length);

  /* ---- 7. Voice profile ---- */
  const singer = (seed, flat, late) => {
    const p2 = mainPlan(m, seed);
    for (const p of p2.phrases) for (const n of p.notes) {
      n.unsung = false; n.review = false; n.sib = false; n.plo = false; n.clip = false; n.fall = undefined; n.gainDb = 0;
      n.detune = (n.midi >= 67 && n.end - n.start >= 0.6 ? flat : 0) + (m.rng(seed + n.index)() - 0.5) * 6;
      n.timing = late + (m.rng(seed * 3 + n.index)() - 0.5) * 8;
    }
    for (const p of p2.phrases) p.sag = undefined;
    return analysisOf(m, render(m, { phrases: p2.phrases.slice(0, 15) }, { seed }), { seed }).analysis;
  };
  const a1 = singer(61, -12, 18), a2 = singer(62, -12, 18);
  const prof = m.learnVoice(null, 'Ich', [a1, a2]);
  const tend = (p, k) => p.tendencies.find((x) => x.key === k);
  row('voice profile: tendencies found', prof.tendencies.map((x) => `${x.key} ${x.size}`).join(', '), '', 'flatHighSustained ≈ 12, lateOnsets ≈ 18', tend(prof, 'flatHighSustained') !== undefined && Math.abs(tend(prof, 'flatHighSustained').size - 12) <= 3 && tend(prof, 'lateOnsets') !== undefined && Math.abs(tend(prof, 'lateOnsets').size - 18) <= 3 && tend(prof, 'sharpLoud') === undefined);
  row('voice profile: range and vibrato', `${prof.range?.join('–')} ct, ${prof.vibrato?.rate} Hz ±${prof.vibrato?.extent} ct`, '', 'G3–A4, 5.5 Hz ±50 ct', prof.range !== undefined && prof.range[0] >= 5490 && prof.range[1] <= 6920 && Math.abs(prof.vibrato.rate - 5.5) <= 0.2 && Math.abs(prof.vibrato.extent - 50) <= 5);
  const clean = singer(63, 0, 0);
  const prof2 = m.learnVoice(prof, 'Ich', [clean], [{ accepted: sug.filter((s) => s.kind === 'pitch').map((s) => s.id), rejected: sug.filter((s) => s.kind === 'timing').map((s) => s.id) }]);
  row('voice profile updated by a clean take: tendencies weaker, takes counted, strengths learned', `${tend(prof2, 'lateOnsets')?.size ?? 'gone'} ms, ${prof2.takes} takes, center ${prof2.strengths.center}, timing ${prof2.strengths.timing}`, '', '< 18, 3, center up, timing down', (tend(prof2, 'lateOnsets')?.size ?? 0) < tend(prof, 'lateOnsets').size && prof2.takes === 3 && prof2.strengths.center > prof.strengths.center && prof2.strengths.timing < prof.strengths.timing);
  if (prof.tendencies[0]) row('a tendency in Polish', m.reasonText({ key: prof.tendencies[0].key, values: { size: prof.tendencies[0].size, count: prof.tendencies[0].notes } }, 'pl', 'tendency'), '', '', null);

  /* ---- 8. End to end through the real pipeline (agent "align"), when it runs ---- */
  let pipe = null;
  try {
    pipe = await kit.bundle(`export { analyseTake } from '${kit.APP}cantorium/dsp/pipeline';`, 'suggest-pipe');
  } catch { pipe = null; }
  let e2e = null, why = 'not built';
  if (pipe !== null) {
    try {
      const t2 = performance.now();
      e2e = pipe.analyseTake(rd.audio, rd.sr, { role: 'lead', targets: rd.targets, thresholds: m.SOLO_THRESHOLDS, a4: 440 });
      row('end to end: analyseTake time', performance.now() - t2, 'ms', 'measured', null);
    } catch (e) { why = String(e?.message ?? e).slice(0, 60); e2e = null; }
  }
  if (e2e === null) {
    row('end to end through analyseTake', why, '', 'once agent "align" is built', null);
  } else {
    const es = e2e.suggestions;
    /* Map the pipeline's notes by target. */
    const noteOfTarget = new Map(e2e.align.notes.filter((n) => n.target !== null).map((n) => [n.target, n.id]));
    const eBy = new Map();
    for (const s of es) if (s.note !== null) eBy.set(s.note, [...(eBy.get(s.note) ?? []), s]);
    let ef = 0, ei = 0, eu = 0, efa = 0;
    const eFalse = [], eMissed = [], eOnsets = [];
    for (const s of rd.sung) {
      if (s.n.extra || SPECIAL.has(s.n.cat)) continue;
      const id = noteOfTarget.get(s.target);
      const list = (id === undefined ? [] : eBy.get(id) ?? []).filter((x) => NOTE_KINDS.has(x.kind));
      /* Falls are drawn on the truth curve only (synthVoice has no per-note fall): the audio has none, so here they are untouched. */
      const e = s.n.cat === 'fall' ? null : expectOf(s.n);
      if (e === null) {
        eu += 1;
        const on = e2e.measures.find((x) => x.id === id)?.onsetMs;
        if (Number.isFinite(on)) eOnsets.push(on);
        if (list.length > 0) { efa += 1; eFalse.push(`${s.id}:${list.map((x) => `${x.kind} ${x.size}`).join('+')}${s.n.consonant ? ` after ${s.n.consonant}` : ''}`); }
        continue;
      }
      ei += 1;
      if (list.some((x) => x.kind === e.kind && (e.dir === undefined || e.dir(x)))) ef += 1; else eMissed.push(`${s.id}:${s.n.cat}`);
    }
    row('end to end: injected note errors found', pct(ef, ei), '%', '≥ 95', pct(ef, ei) >= 95);
    row('end to end: suggestions on untouched notes', pct(efa, eu), '%', '≤ 2', pct(efa, eu) <= 2);
    row('end to end: missed', eMissed.join(' ') || 'none', '', 'measured', null);
    row('end to end: suggestions on untouched notes, which', eFalse.join(' ') || 'none', '', 'measured', null);
    /* The sag in the render of the pipeline's own analysis (pYIN, its own note bounds; the audio has the synth's sag). */
    const ePairs = sagged.map((s) => [s, noteOfTarget.get(s.target)]).filter(([, id]) => id !== undefined);
    const eFlat = sagLeftOf(m, e2e, m.applyMacros(e2e, E, { drift: 1 }), ePairs, plan);
    const eFlatLeft = eFlat.length === 0 ? Infinity : Math.max(...eFlat.map((x) => Math.abs(x.left)));
    row(`end to end: macro drift 100 %: sag left in the render, last 15 % before the end ramp (max of ${eFlat.length})`, round1(eFlatLeft), 'ct', '≤ 4', eFlatLeft <= 4);
    const eSag = new Map(es.filter((x) => x.kind === 'drift' && ePairs.some(([, id]) => id === x.note)).map((x) => [x.note, x.edit.driftScale]));
    let eAccepted = E;
    for (const [id, driftScale] of eSag) eAccepted = m.setNoteEdit(eAccepted, id, { driftScale });
    const eAcc = sagLeftOf(m, e2e, eAccepted, ePairs.filter(([, id]) => eSag.has(id)), plan);
    const eAccOff = eAcc.length === 0 ? Infinity : Math.max(...eAcc.map((x) => Math.abs(x.left - x.scale * x.was)));
    row(`end to end: accepted sag suggestions (${eAcc.length}): sag left vs driftScale × sag, before the end ramp (max |Δ|)`, round1(eAccOff), 'ct', '≤ 4', eAccOff <= 4);
    row('end to end: measured onset of untouched notes (sung on the beat): median, 10th percentile', `${median(eOnsets).toFixed(1)}, ${quant(eOnsets, 0.1).toFixed(1)}`, 'ms', 'measured (agent "align")', null);
  }
  return rows;
}
