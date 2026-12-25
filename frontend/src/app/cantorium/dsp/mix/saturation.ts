/**
 * 2026-12-25 — SOFT SATURATION, oversampled ×2 (documentation/CANTORIUM.md §6.1, item 9). The signal is raised by `drive`
 * (0..1 → 0..18 dB), bent by a smooth tanh curve (a Padé approximant, flat beyond ±3) and brought back down by the same amount,
 * so quiet passages pass at unity and only the peaks thicken. The curve runs at twice the sample rate: the in-between samples
 * come from a 24-tap Kaiser-windowed half-sample interpolator, and the way down is the matching half-band low-pass, both
 * zero-phase (offline), so harmonics above the original Nyquist are filtered instead of folding back as aliases, and the dry
 * and wet signals stay aligned for `mix`. Pure.
 */

const SIDE = 12;

function besselI0(x: number): number {
  let sum = 1, term = 1;
  for (let k = 1; k < 40; k += 1) {
    term *= (x / (2 * k)) ** 2;
    sum += term;
    if (term < 1e-14 * sum) break;
  }
  return sum;
}

/** c[j] weighs x[n − j] and x[n + 1 + j] for the point n + ½; Σ c = ½ (unit gain at DC). */
const C: Float64Array = (() => {
  const beta = 7;
  const c = new Float64Array(SIDE);
  let sum = 0;
  for (let j = 0; j < SIDE; j += 1) {
    const d = j + 0.5;
    const r = d / (SIDE + 0.5);
    c[j] = (Math.sin(Math.PI * d) / (Math.PI * d)) * (besselI0(beta * Math.sqrt(1 - r * r)) / besselI0(beta));
    sum += c[j]!;
  }
  for (let j = 0; j < SIDE; j += 1) c[j] = (c[j]! * 0.5) / sum;
  return c;
})();

/** A smooth tanh: exact at 0 and ±3 with zero slope there, ±1 beyond. */
function softClip(v: number): number {
  if (v >= 3) return 1;
  if (v <= -3) return -1;
  const v2 = v * v;
  return (v * (27 + v2)) / (27 + 9 * v2);
}

/** Saturate `x` in place with `drive` 0..1, blended by `mix` 0..1. */
export function saturate(x: Float32Array, drive: number, mix: number): void {
  const n = x.length;
  const amount = Math.max(0, Math.min(1, mix));
  if (n === 0 || amount === 0) return;
  const g = 10 ** ((Math.max(0, Math.min(1, drive)) * 18) / 20);
  const inv = 1 / g;
  const at = (i: number): number => (i < 0 || i >= n ? 0 : x[i]!);
  /* The ×2 signal after the curve: v[2i] from the sample, v[2i + 1] from the half-sample point. */
  const v = new Float32Array(2 * n);
  for (let i = 0; i < n; i += 1) {
    let mid = 0;
    if (i >= SIDE - 1 && i + SIDE < n) for (let j = 0; j < SIDE; j += 1) mid += C[j]! * (x[i - j]! + x[i + 1 + j]!);
    else for (let j = 0; j < SIDE; j += 1) mid += C[j]! * (at(i - j) + at(i + 1 + j));
    v[2 * i] = softClip(g * x[i]!) * inv;
    v[2 * i + 1] = softClip(g * mid) * inv;
  }
  /* Half-band low-pass and back to the original rate: z[i] = ½·v[2i] + Σ ½·c_j·(v[2i − 2j − 1] + v[2i + 2j + 1]). */
  const m = 2 * n;
  for (let i = 0; i < n; i += 1) {
    const c0 = 2 * i;
    let acc = 0;
    if (c0 - 2 * SIDE + 1 >= 0 && c0 + 2 * SIDE - 1 < m) {
      for (let j = 0; j < SIDE; j += 1) acc += C[j]! * (v[c0 - 2 * j - 1]! + v[c0 + 2 * j + 1]!);
    } else {
      for (let j = 0; j < SIDE; j += 1) {
        const a = c0 - 2 * j - 1, b = c0 + 2 * j + 1;
        acc += C[j]! * ((a >= 0 ? v[a]! : 0) + (b < m ? v[b]! : 0));
      }
    }
    const z = 0.5 * (v[c0]! + acc);
    x[i] = x[i]! + amount * (z - x[i]!);
  }
}
