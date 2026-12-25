/**
 * 2026-12-25 — THE HIDDEN MARKOV MODELS of the offline pitch tracker (`dsp/pyin.ts`), after pYIN (Mauch & Dixon 2014), split in two
 * so each stays small:
 *
 *   voicing   two states (voiced, unvoiced), forward–backward with the frame's candidate mass as the voiced evidence and a stay
 *             probability per hop (0.99 at 5 ms: a voicing change costs as much as ~5 frames of 0.9-sure evidence) → the voicing
 *             posterior per frame;
 *   pitch     Viterbi over 20-cent bins inside each voiced segment, the emission of a bin being the candidate mass that falls into
 *             it (split linearly between the two nearest bins) plus a floor. Transitions: triangular weights over ±8 bins (±160 ct)
 *             per 5 ms hop. That follows a 7 Hz ±100 ct vibrato (at most 22 ct per hop) and a legato leap of an octave in 60 ms
 *             (smoothstep, at most 150 ct per hop), but an octave error (1200 ct in one hop) cannot be taken in one step: the path
 *             would have to cross ≥ 7 frames of empty bins, so a short octave flip of the candidates is ignored.
 *
 * Pure; runs in workers and in Node.
 */

/** Candidates of a whole take in flat arrays: frame i holds `count[i]` entries from `i·stride`. */
export interface CandidateTable {
  readonly stride: number;
  readonly count: Uint8Array;
  readonly cents: Float32Array;
  readonly p: Float32Array;
}

/** The voicing posterior per frame from the evidence (0..1) per frame. */
export function voicingPosterior(evidence: Float32Array, stay = 0.99): Float32Array {
  const n = evidence.length;
  const fv = new Float64Array(n), fu = new Float64Array(n);
  const sw = 1 - stay;
  let pv = 0.5, pu = 0.5;
  for (let t = 0; t < n; t += 1) {
    const ev = Math.min(0.995, Math.max(0.005, evidence[t]!));
    const v = ev * (pv * stay + pu * sw);
    const u = (1 - ev) * (pu * stay + pv * sw);
    const s = v + u;
    pv = v / s; pu = u / s;
    fv[t] = pv; fu[t] = pu;
  }
  const out = new Float32Array(n);
  let bv = 1, bu = 1;
  for (let t = n - 1; t >= 0; t -= 1) {
    const v = fv[t]! * bv, u = fu[t]! * bu;
    out[t] = v / (v + u);
    const ev = Math.min(0.995, Math.max(0.005, evidence[t]!));
    const nv = stay * ev * bv + sw * (1 - ev) * bu;
    const nu = stay * (1 - ev) * bu + sw * ev * bv;
    const s = nv + nu;
    bv = nv / s; bu = nu / s;
  }
  return out;
}

/** Half-width of the pitch transition (bins of 20 ct). */
const WIDTH = 8;
const LOG_T = (() => {
  const t = new Float64Array(2 * WIDTH + 1);
  let sum = 0;
  for (let d = -WIDTH; d <= WIDTH; d += 1) sum += WIDTH + 1 - Math.abs(d);
  for (let d = -WIDTH; d <= WIDTH; d += 1) t[d + WIDTH] = Math.log((WIDTH + 1 - Math.abs(d)) / sum);
  return t;
})();
const LOG_FLOOR = Math.log(1e-3);

/**
 * The most likely bin path through frames [from, to) of one voiced segment. Bins are `step` cents wide from `cents0`, `bins` of
 * them; the decoded bin of frame t goes to `out[t]`.
 */
export function decodePitch(table: CandidateTable, from: number, to: number, cents0: number, step: number, bins: number, out: Int32Array): void {
  const { stride, count, cents, p } = table;
  /* Only the bins the segment's candidates reach, with room for the path to move. */
  let lo = Infinity, hi = -Infinity;
  for (let t = from; t < to; t += 1) {
    for (let k = 0; k < count[t]!; k += 1) {
      const b = (cents[t * stride + k]! - cents0) / step;
      if (b < lo) lo = b;
      if (b > hi) hi = b;
    }
  }
  if (!Number.isFinite(lo)) { for (let t = from; t < to; t += 1) out[t] = -1; return; }
  const b0 = Math.max(0, Math.floor(lo) - 15);
  const b1 = Math.min(bins - 1, Math.ceil(hi) + 15);
  const m = b1 - b0 + 1;
  const frames = to - from;
  let v = new Float64Array(m), vn = new Float64Array(m);
  const e = new Float64Array(m);
  const mass = new Float64Array(m);
  const back = new Uint8Array(frames * m);
  const emit = (t: number): void => {
    e.fill(LOG_FLOOR);
    const n = count[t]!;
    for (let k = 0; k < n; k += 1) {
      const u = (cents[t * stride + k]! - cents0) / step - b0;
      const i0 = Math.floor(u), f = u - i0, q = p[t * stride + k]!;
      if (i0 >= 0 && i0 < m) mass[i0] = mass[i0]! + q * (1 - f);
      if (i0 + 1 >= 0 && i0 + 1 < m) mass[i0 + 1] = mass[i0 + 1]! + q * f;
    }
    for (let k = 0; k < n; k += 1) {
      const i0 = Math.floor((cents[t * stride + k]! - cents0) / step - b0);
      for (let i = i0; i <= i0 + 1; i += 1) {
        if (i < 0 || i >= m || mass[i] === 0) continue;
        e[i] = Math.log(1e-3 + mass[i]!);
        mass[i] = 0;
      }
    }
  };
  emit(from);
  v.set(e);
  for (let t = from + 1; t < to; t += 1) {
    emit(t);
    const row = (t - from) * m;
    for (let j = 0; j < m; j += 1) {
      let best = -Infinity, arg = WIDTH;
      const dLo = Math.max(-WIDTH, j - (m - 1)), dHi = Math.min(WIDTH, j);
      for (let d = dLo; d <= dHi; d += 1) {
        const s = v[j - d]! + LOG_T[d + WIDTH]!;
        if (s > best) { best = s; arg = d + WIDTH; }
      }
      vn[j] = best + e[j]!;
      back[row + j] = arg;
    }
    const swap = v; v = vn; vn = swap;
  }
  let j = 0;
  for (let i = 1; i < m; i += 1) if (v[i]! > v[j]!) j = i;
  for (let t = to - 1; t >= from; t -= 1) {
    out[t] = j + b0;
    if (t > from) j -= back[(t - from) * m + j]! - WIDTH;
  }
}
