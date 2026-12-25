/**
 * 2026-12-25 — FUSION OF PITCH TRACKERS AND OCTAVE REPAIR (documentation/CANTORIUM.md §2.1). Several `F0Track`s of one take (pYIN
 * from `dsp/pyin.ts`, neural trackers of the model registry — same shape) become one:
 *
 *   grid      the first track's hop and a4; the others are read at its frame times (linear between two voiced frames) and moved to
 *             its a4. The candidates (pYIN's, in the first track's a4) are read at their own hop;
 *   voicing   a frame is voiced when more than half of the trackers give it a pitch (a tie: when their mean voicing probability is
 *             ≥ 0.5, or when it is a gap of ≤ 10 ms inside a voiced run). A frame no tracker voices stays unvoiced — pitch is never invented, nothing is interpolated through
 *             consonants;
 *   states    per voiced frame: every tracker's value, the same value ±1200 ct (the octave alternatives), and the candidates;
 *             states closer than 25 ct are one (a tracker's own value wins);
 *   score     support = Σ over trackers of conf·G(state − value) (G a Gaussian of 35 ct), + 0.05 × the same for the octave-shifted
 *             values, + 0.3 × Σ p·G over the candidates; the emission is log(10⁻⁴ + support). With a score-informed prior (the
 *             expected note ± sigma from the alignment pass) each state also gets log(0.003 + exp(−Δ²/2σ²)) — at most −5.8 nats a
 *             frame, more than an octave alternative costs (−3), so a confident octave error on a note is pulled back, while the
 *             prior alone never moves a pitch within its note. Before use the prior's octave is checked against the take: when
 *             ≥ 60 % of the frames are a whole octave from it in the same direction (the singer took the line an octave down), the
 *             prior is moved by that octave instead of "repairing" the whole take;
 *   path      Viterbi over the states of each voiced run; a hop moves at a Gaussian cost (40 ct) with a wide tail (2 % weight,
 *             e^{−|Δ|/150 ct}) for leaps — an octave jump costs ~ 12 nats, so a short flip is outvoted by its neighbours;
 *   output    the first track's value at the chosen state (pYIN: the precise one), else the conf-weighted mean of the others'
 *             values there (octave-shifted ones count half), a candidate's own pitch when no tracker is there. With one tracker
 *             and no prior the track is returned as it is (nothing to add: pYIN's own HMM already used its candidates).
 *
 * Pure; runs in workers and in Node.
 */

import type { F0Candidates, F0Prior, F0Track } from './types';

/** States per frame at most. */
const MAX_STATES = 24;
const AGREE = 35;
const MERGE = 25;
const ALT_WEIGHT = 0.05;
const CAND_WEIGHT = 0.3;
const PRIOR_FLOOR = 0.003;
const MOVE_SIGMA = 40;
const LEAP_WEIGHT = 0.02;
const LEAP_SCALE = 150;

const own = 0, cand = 1, alt = 2;
const OCTAVES = [0, 1200, -1200] as const;

/** A track's cents, voicing and confidence at the frame times of the base grid. */
function onGrid(t: F0Track, frames: number, hop: number, a4: number): { cents: Float64Array; voiced: Float64Array; conf: Float64Array } {
  const cents = new Float64Array(frames).fill(NaN);
  const voiced = new Float64Array(frames);
  const conf = new Float64Array(frames);
  const shift = 1200 * Math.log2(t.a4 / a4);
  const n = t.cents.length;
  for (let i = 0; i < frames; i += 1) {
    const pos = (i * hop) / t.hop;
    const a = Math.floor(pos), f = pos - a;
    if (a < 0 || a >= n) continue;
    const ca = t.cents[a]!, cb = a + 1 < n ? t.cents[a + 1]! : NaN;
    const near = f < 0.5 || a + 1 >= n ? a : a + 1;
    if (f === 0 || (!Number.isNaN(ca) && !Number.isNaN(cb))) cents[i] = (f === 0 ? ca : ca + (cb - ca) * f) + shift;
    else if (!Number.isNaN(t.cents[near]!)) cents[i] = t.cents[near]! + shift;
    voiced[i] = t.voiced[near]!;
    conf[i] = t.conf[near]!;
  }
  return { cents, voiced, conf };
}

/** Fuse trackers weighted by confidence; with a prior, repair octave errors by a Viterbi pass over the candidates. Unvoiced stays unvoiced. */
export function fuseF0(tracks: readonly F0Track[], candidates: F0Candidates | null, prior?: F0Prior | null): F0Track {
  const base = tracks[0];
  if (base === undefined) throw new Error('fuseF0: no track to fuse');
  if (tracks.length === 1 && (prior === null || prior === undefined)) {
    return { hop: base.hop, a4: base.a4, cents: base.cents.slice(), voiced: base.voiced.slice(), conf: base.conf.slice(), source: base.source };
  }
  const { hop, a4 } = base;
  const frames = base.cents.length;
  const grid = tracks.map((t, k) => (k === 0 ? { cents: Float64Array.from(t.cents), voiced: Float64Array.from(t.voiced), conf: Float64Array.from(t.conf) } : onGrid(t, frames, hop, a4)));
  const nk = grid.length;

  /* The prior per frame, its octave checked against the take. */
  const mu = new Float64Array(frames).fill(NaN);
  const sg = new Float64Array(frames);
  if (prior !== null && prior !== undefined) {
    for (let i = 0; i < frames; i += 1) {
      const q = prior(i);
      if (q === null) continue;
      mu[i] = q.cents;
      sg[i] = Math.max(1, q.sigma);
    }
    const votes = new Map<number, number>();
    let total = 0;
    for (let i = 0; i < frames; i += 1) {
      if (Number.isNaN(mu[i]!)) continue;
      for (const g of grid) {
        const v = g.cents[i]!;
        if (Number.isNaN(v)) continue;
        const o = Math.round((v - mu[i]!) / 1200);
        votes.set(o, (votes.get(o) ?? 0) + 1);
        total += 1;
      }
    }
    let bestO = 0, bestN = 0;
    for (const [o, c] of votes) if (c > bestN) { bestO = o; bestN = c; }
    if (bestO !== 0 && bestN >= 0.6 * total) for (let i = 0; i < frames; i += 1) mu[i] = mu[i]! + 1200 * bestO;
  }

  /* Voicing by majority; the path runs through every frame some tracker gives a pitch (a one-frame dropout of one tracker
     must not cut the run and lose the continuity that outvotes an octave flip). */
  const outCents = new Float32Array(frames).fill(NaN);
  const outVoiced = new Float32Array(frames);
  const outConf = new Float32Array(frames);
  const isVoiced = new Uint8Array(frames);
  const present = new Uint8Array(frames);
  const tie = new Uint8Array(frames);
  for (let i = 0; i < frames; i += 1) {
    let has = 0, vp = 0;
    for (const g of grid) { if (!Number.isNaN(g.cents[i]!)) has += 1; vp += g.voiced[i]!; }
    vp /= nk;
    outVoiced[i] = vp;
    present[i] = has > 0 ? 1 : 0;
    tie[i] = has > 0 && 2 * has === nk ? 1 : 0;
    isVoiced[i] = has > 0 && (2 * has > nk || (tie[i] === 1 && vp >= 0.5)) ? 1 : 0;
  }
  /* A tie of at most two frames inside a voiced run (one tracker's dropout) stays voiced. */
  for (let i = 1; i < frames - 1; i += 1) {
    if (tie[i] === 0 || isVoiced[i] === 1 || isVoiced[i - 1] === 0) continue;
    let j = i;
    while (j < frames && j - i < 3 && tie[j] === 1 && isVoiced[j] === 0) j += 1;
    if (j - i <= 2 && j < frames && isVoiced[j] === 1) for (let k = i; k < j; k += 1) isVoiced[k] = 1;
  }

  /* States and their emissions per frame. */
  const st = new Float64Array(frames * MAX_STATES);
  const kind = new Uint8Array(frames * MAX_STATES);
  const em = new Float64Array(frames * MAX_STATES);
  const ns = new Uint8Array(frames);
  const candAt = (i: number) => {
    if (candidates === null) return null;
    const j = Math.round((i * hop) / candidates.hop);
    return j >= 0 && j < candidates.frames.length ? candidates.frames[j]! : null;
  };
  for (let i = 0; i < frames; i += 1) {
    if (present[i] === 0) continue;
    const at = i * MAX_STATES;
    let n = 0;
    const add = (c: number, k: number) => {
      for (let s = 0; s < n; s += 1) {
        if (Math.abs(st[at + s]! - c) >= MERGE) continue;
        if (k < kind[at + s]!) { st[at + s] = c; kind[at + s] = k; }
        return;
      }
      if (n >= MAX_STATES) return;
      st[at + n] = c; kind[at + n] = k; n += 1;
    };
    for (const g of grid) { const v = g.cents[i]!; if (!Number.isNaN(v)) add(v, own); }
    const cs = candAt(i);
    if (cs !== null) for (const c of cs) if (c.p >= 0.02 && Number.isFinite(c.cents)) add(c.cents, cand);
    for (const g of grid) { const v = g.cents[i]!; if (!Number.isNaN(v)) { add(v + 1200, alt); add(v - 1200, alt); } }
    ns[i] = n;
    for (let s = 0; s < n; s += 1) {
      const c = st[at + s]!;
      let support = 0;
      for (const g of grid) {
        const v = g.cents[i]!;
        if (Number.isNaN(v)) continue;
        const w = Math.max(0.05, g.conf[i]!);
        support += w * gauss(c - v, AGREE) + ALT_WEIGHT * w * (gauss(c - v - 1200, AGREE) + gauss(c - v + 1200, AGREE));
      }
      if (cs !== null) for (const q of cs) if (Number.isFinite(q.cents)) support += CAND_WEIGHT * q.p * gauss(c - q.cents, AGREE);
      let e = Math.log(1e-4 + support);
      if (!Number.isNaN(mu[i]!)) e += Math.log(PRIOR_FLOOR + gauss(c - mu[i]!, sg[i]!)) - Math.log(1 + PRIOR_FLOOR);
      em[at + s] = e;
    }
  }

  /* Viterbi over each run of frames with a pitch. */
  const score = new Float64Array(frames * MAX_STATES);
  const back = new Uint8Array(frames * MAX_STATES);
  const pick = new Int16Array(frames).fill(-1);
  for (let i = 0; i < frames;) {
    if (present[i] === 0) { i += 1; continue; }
    let j = i;
    while (j < frames && present[j] === 1) j += 1;
    for (let s = 0; s < ns[i]!; s += 1) score[i * MAX_STATES + s] = em[i * MAX_STATES + s]!;
    for (let t = i + 1; t < j; t += 1) {
      const at = t * MAX_STATES, pa = (t - 1) * MAX_STATES;
      for (let s = 0; s < ns[t]!; s += 1) {
        let best = -Infinity, arg = 0;
        for (let r = 0; r < ns[t - 1]!; r += 1) {
          const v = score[pa + r]! + moveCost(st[at + s]! - st[pa + r]!);
          if (v > best) { best = v; arg = r; }
        }
        score[at + s] = best + em[at + s]!;
        back[at + s] = arg;
      }
    }
    let s = 0;
    for (let r = 1; r < ns[j - 1]!; r += 1) if (score[(j - 1) * MAX_STATES + r]! > score[(j - 1) * MAX_STATES + s]!) s = r;
    for (let t = j - 1; t >= i; t -= 1) {
      pick[t] = s;
      if (t > i) s = back[t * MAX_STATES + s]!;
    }
    i = j;
  }

  /* The value at the chosen state. */
  for (let i = 0; i < frames; i += 1) {
    const s = pick[i]!;
    if (s < 0 || isVoiced[i] === 0) continue;
    const c = st[i * MAX_STATES + s]!;
    let sum = 0, wsum = 0, confSum = 0, one = NaN, count = 0, first = NaN;
    for (let k = 0; k < nk; k += 1) {
      const g = grid[k]!;
      const v = g.cents[i]!;
      if (Number.isNaN(v)) continue;
      for (const o of OCTAVES) {
        if (Math.abs(v + o - c) > 2 * MERGE) continue;
        const w = Math.max(0.05, g.conf[i]!) * (o === 0 ? 1 : 0.5);
        sum += (v + o) * w; wsum += w; confSum += g.conf[i]! * (o === 0 ? 1 : 0.5);
        one = v + o; count += 1;
        if (k === 0) first = v + o;
        break;
      }
    }
    /* The first track (pYIN) gives the value wherever it is at the chosen state: on the benchmark's stable notes it is within
       0.4 ct, the neural trackers up to 16–30 ct off on the same notes (models area). They decide voicing and octave with it,
       and give the value only where pYIN has none. */
    if (count > 1 && !Number.isNaN(first)) { one = first; count = 1; }
    if (count === 0) {
      outCents[i] = c;
      const cs = candAt(i);
      let p = 0;
      if (cs !== null) for (const q of cs) if (Math.abs(q.cents - c) < MERGE) p = Math.max(p, q.p);
      outConf[i] = CAND_WEIGHT * p;
    } else {
      outCents[i] = count === 1 ? one : sum / wsum;
      outConf[i] = confSum / nk;
    }
  }
  return { hop, a4, cents: outCents, voiced: outVoiced, conf: outConf, source: 'fused' };
}

const gauss = (d: number, sigma: number): number => Math.exp(-(d * d) / (2 * sigma * sigma));

/** Log-probability of a move of `d` cents in one hop: a Gaussian with a wide tail for leaps. */
const moveCost = (d: number): number => Math.log((1 - LEAP_WEIGHT) * gauss(d, MOVE_SIGMA) + LEAP_WEIGHT * Math.exp(-Math.abs(d) / LEAP_SCALE));
