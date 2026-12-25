/**
 * 2026-12-25 — THE LAYER III ANALYSIS of the Cantorium's MP3 writer (ISO/IEC 11172-3 §C.1.3 and §C.1.5.3, written from the
 * standard's description): the 32-band polyphase filterbank (the 512-tap window C = D / 32 of Table B.3; the 64-point matrixing
 * folded by its symmetries to 32 × 32), then per subband the 36-point MDCT of two granules with the long-block sine window
 * (odd subbands frequency-inverted first, as the decoder undoes after its IMDCT), then the alias-reduction butterflies the
 * decoder inverts. Long blocks only (see mp3.ts). Pure.
 */
import { WINDOW_D } from './mp3tables';

/** Analysis window C[i] = D[i] / 32. */
const C = Float64Array.from(WINDOW_D, (d) => d / 65536 / 32);

/** The folded matrixing: S[k] = Σ_j MATRIX[k·32 + j]·A[j], A built from Y by the cosine symmetries. */
const MATRIX = new Float64Array(32 * 32);
for (let k = 0; k < 32; k += 1) {
  for (let j = 0; j < 32; j += 1) {
    const i = j <= 16 ? j : j + 16;
    MATRIX[k * 32 + j] = Math.cos(((2 * k + 1) * (i - 16) * Math.PI) / 64);
  }
}

/** MDCT rows with the sine window and the scale that makes the decoder's IMDCT and overlap-add an identity. */
const MDCT = new Float64Array(18 * 36);
for (let k = 0; k < 18; k += 1) {
  for (let n = 0; n < 36; n += 1) {
    const w = Math.sin((Math.PI / 36) * (n + 0.5));
    MDCT[k * 36 + n] = (w * Math.cos((Math.PI / 72) * (2 * n + 1 + 18) * (2 * k + 1))) / 9;
  }
}

/* Alias reduction: c[i] of Table B.9. */
const CI = [-0.6, -0.535, -0.33, -0.185, -0.095, -0.041, -0.0142, -0.0037];
const CS = CI.map((c) => 1 / Math.sqrt(1 + c * c));
const CA = CI.map((c) => c / Math.sqrt(1 + c * c));

/** One channel's analysis: call `granule` for g = 0, 1, 2 … in order. */
export class Mp3Analysis {
  private readonly x: Float32Array;
  /** Subband samples of the previous and the current granule: [k·18 + t]. */
  private prev = new Float64Array(32 * 18);
  private cur = new Float64Array(32 * 18);
  private readonly y = new Float64Array(64);
  private readonly a = new Float64Array(32);
  private readonly z = new Float64Array(36);

  constructor(x: Float32Array) {
    this.x = x;
  }

  /** The 576 spectral lines of granule `g` (its subband samples and the previous granule's), alias-reduced, into `out`. */
  granule(g: number, out: Float64Array): void {
    const t = this.prev;
    this.prev = this.cur;
    this.cur = t;
    const x = this.x, n = x.length, y = this.y, a = this.a, cur = this.cur;
    for (let s = 0; s < 18; s += 1) {
      /* Chunk c: X[i] = x[32c + 31 − i]; Y[i] = Σ_j C[i + 64j]·X[i + 64j]. */
      const top = 32 * (18 * g + s) + 31;
      if (top >= 511 && top < n) {
        for (let i = 0; i < 64; i += 1) {
          const at = top - i;
          y[i] = C[i]! * x[at]! + C[i + 64]! * x[at - 64]! + C[i + 128]! * x[at - 128]! + C[i + 192]! * x[at - 192]!
            + C[i + 256]! * x[at - 256]! + C[i + 320]! * x[at - 320]! + C[i + 384]! * x[at - 384]! + C[i + 448]! * x[at - 448]!;
        }
      } else {
        for (let i = 0; i < 64; i += 1) {
          let acc = 0;
          for (let j = 0; j < 8; j += 1) {
            const at = top - i - 64 * j;
            if (at >= 0 && at < n) acc += C[i + 64 * j]! * x[at]!;
          }
          y[i] = acc;
        }
      }
      for (let j = 0; j < 16; j += 1) a[j] = y[j]! + y[32 - j]!;
      a[16] = y[16]!;
      for (let j = 17; j < 32; j += 1) a[j] = y[j + 16]! - y[80 - j]!;
      for (let k = 0; k < 32; k += 1) {
        let acc = 0;
        const row = k * 32;
        for (let j = 0; j < 32; j += 1) acc += MATRIX[row + j]! * a[j]!;
        cur[k * 18 + s] = acc;
      }
    }
    const prev = this.prev, z = this.z;
    for (let k = 0; k < 32; k += 1) {
      const invert = (k & 1) === 1;
      for (let i = 0; i < 18; i += 1) {
        const sign = invert && (i & 1) === 1 ? -1 : 1;
        z[i] = sign * prev[k * 18 + i]!;
        z[18 + i] = sign * cur[k * 18 + i]!;
      }
      for (let m = 0; m < 18; m += 1) {
        let acc = 0;
        const row = m * 36;
        for (let i = 0; i < 36; i += 1) acc += MDCT[row + i]! * z[i]!;
        out[k * 18 + m] = acc;
      }
    }
    for (let sb = 1; sb < 32; sb += 1) {
      for (let i = 0; i < 8; i += 1) {
        const li = 18 * sb - 1 - i, ui = 18 * sb + i;
        const lo = out[li]!, hi = out[ui]!;
        out[li] = lo * CS[i]! + hi * CA[i]!;
        out[ui] = hi * CS[i]! - lo * CA[i]!;
      }
    }
  }
}
