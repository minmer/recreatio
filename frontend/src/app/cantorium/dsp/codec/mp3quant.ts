/**
 * 2026-12-25 — THE LAYER III QUANTISER AND HUFFMAN CODER of the Cantorium's MP3 writer, written from ISO/IEC 11172-3 (§2.4.2.7
 * side information, §2.4.3.4 requantisation, Annex C.1.5.4 the informative iteration loops). One granule of one channel at a
 * time: the inner loop finds the smallest global gain whose Huffman bits fit the budget; the outer loop raises the scalefactors
 * of the bands whose quantisation noise exceeds the allowed noise and runs the inner loop again, keeping the best try. Long
 * blocks only, scalefac_scale = 0, no preflag, no scfsi. Afterwards the region split of the big values is searched for the
 * fewest bits. Pure, no allocation per granule.
 */
import type { BitWriter } from './bits';
import { HUFFMAN, QUAD, SLEN } from './mp3tables';

/** The largest quantised magnitude (table 15 + 13 linbits). */
const MAX_IX = 8206;
/** ix^(4/3), for the distortion of a try. */
const POW43 = Float64Array.from({ length: MAX_IX + 1 }, (_, i) => i ** (4 / 3));
/** 2^(q/16) for q = −256 … 767 (quantiser gain) and 2^(e/4) for e = −256 … 63 (requantised step). */
const POW16 = Float64Array.from({ length: 1024 }, (_, i) => 2 ** ((i - 256) / 16));
const POW4 = Float64Array.from({ length: 320 }, (_, i) => 2 ** ((i - 256) / 4));

/** Per big-values table: code length + sign bits (+ linbits where a value escapes), index x · size + y. */
const LENS: (Uint8Array | null)[] = HUFFMAN.map((t) => {
  if (!t) return null;
  const out = new Uint8Array(t.size * t.size);
  for (let x = 0; x < t.size; x += 1) {
    for (let y = 0; y < t.size; y += 1) {
      let bits = t.codes[x * t.size + y]! & 31;
      if (x > 0) bits += 1;
      if (y > 0) bits += 1;
      if (t.linbits > 0 && x === 15) bits += t.linbits;
      if (t.linbits > 0 && y === 15) bits += t.linbits;
      out[x * t.size + y] = bits;
    }
  }
  return out;
});
/** count1 table A lengths + signs, by quadruple index. */
const QLEN_A = Uint8Array.from({ length: 16 }, (_, i) => (QUAD[0]![i]! & 31) + ((i >> 3) & 1) + ((i >> 2) & 1) + ((i >> 1) & 1) + (i & 1));
const LIN16 = [1, 2, 3, 4, 6, 8, 10, 13];
const LIN24 = [4, 5, 6, 7, 8, 9, 11, 13];
/** Candidate tables by the largest value of a region (≤ 15). */
const SMALL: readonly (readonly number[])[] = [
  [0], [1], [2, 3], [5, 6], [7, 8, 9], [7, 8, 9], [10, 11, 12], [10, 11, 12],
  [13, 15], [13, 15], [13, 15], [13, 15], [13, 15], [13, 15], [13, 15], [13, 15]
];
/** Tables priced per band in the region search (1 … 15 without 4 and 14); the escape families are priced apart. */
const SEARCHED = [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15];

/** The coded form of one granule of one channel. */
export interface GranuleCode {
  /** Quantised magnitudes (576) and signs (1 = negative). */
  readonly ix: Int32Array;
  readonly sign: Uint8Array;
  /** Scalefactors of the 21 long bands (index 21 is always 0). */
  readonly sf: Int32Array;
  readonly tables: Int32Array;
  globalGain: number;
  scalefacCompress: number;
  /** End of the big values (lines, even) and of the count1 quadruples. */
  bigEnd: number;
  count1End: number;
  count1Table: number;
  region0: number;
  region1: number;
  part2: number;
  part3: number;
}

export function newGranuleCode(): GranuleCode {
  return {
    ix: new Int32Array(576), sign: new Uint8Array(576), sf: new Int32Array(22), tables: new Int32Array(3),
    globalGain: 0, scalefacCompress: 0, bigEnd: 0, count1End: 0, count1Table: 0, region0: 0, region1: 0, part2: 0, part3: 0
  };
}

/** The smallest escape table of a family that holds `max`. */
function escapeTable(first: number, lins: readonly number[], max: number): number {
  for (let i = 0; i < lins.length; i += 1) if (max - 15 < 1 << lins[i]!) return first + i;
  return first + lins.length - 1;
}

/** Bits of the pairs [a, b) of `ix` in table `t`. */
function pairBits(ix: Int32Array, a: number, b: number, t: number): number {
  const lens = LENS[t]!;
  const size = HUFFMAN[t]!.size;
  let s = 0;
  if (size < 16 || HUFFMAN[t]!.linbits === 0) {
    for (let i = a; i < b; i += 2) s += lens[ix[i]! * size + ix[i + 1]!]!;
  } else {
    for (let i = a; i < b; i += 2) {
      const x = ix[i]!, y = ix[i + 1]!;
      s += lens[(x > 15 ? 15 : x) * 16 + (y > 15 ? 15 : y)]!;
    }
  }
  return s;
}

/** Largest magnitude in [a, b). */
function maxOf(ix: Int32Array, a: number, b: number): number {
  let m = 0;
  for (let i = a; i < b; i += 1) if (ix[i]! > m) m = ix[i]!;
  return m;
}

/** Best table and its bits for the pairs [a, b): writes the table into `pick[at]`, returns the bits. */
function regionBits(ix: Int32Array, a: number, b: number, pick: Int32Array, at: number): number {
  if (b <= a) { pick[at] = 0; return 0; }
  const max = maxOf(ix, a, b);
  if (max === 0) { pick[at] = 0; return 0; }
  const cands = max <= 15 ? SMALL[max]! : [escapeTable(16, LIN16, max), escapeTable(24, LIN24, max)];
  let best = Infinity, tb = 0;
  for (const t of cands) {
    const bits = pairBits(ix, a, b, t);
    if (bits < best) { best = bits; tb = t; }
  }
  pick[at] = tb;
  return best;
}

/** One granule coder for a sample rate's band layout; holds its scratch. */
export class GranuleCoder {
  private readonly sfb: readonly number[];
  private readonly axr = new Float64Array(576);
  private readonly xr34 = new Float64Array(576);
  private readonly bandMax = new Float64Array(22);
  private readonly ratio = new Float64Array(22);
  private readonly tryIx = new Int32Array(576);
  private readonly sf = new Int32Array(22);
  private readonly pick = new Int32Array(3);
  private top = 0;
  /** Fast-count results of the last quantisation. */
  private bigEnd = 0;
  private count1End = 0;
  private count1Table = 0;
  private region0 = 0;
  private region1 = 0;
  /* Region search scratch: per band and table, the bits (prefix sums). */
  private readonly prefix = new Float64Array(SEARCHED.length * 23);
  private readonly escBase = new Float64Array(2 * 23);
  private readonly escCount = new Float64Array(23);
  private readonly bandTop = new Int32Array(22);

  constructor(sfb: readonly number[]) {
    this.sfb = sfb;
  }

  /** Quantise with global gain `gg` and the current scalefactors into `tryIx`; false when a value overflows. */
  private quantize(gg: number): boolean {
    const sfb = this.sfb, x34 = this.xr34, ix = this.tryIx, sf = this.sf, top = this.top;
    for (let j = 0; j < 22; j += 1) {
      const a = sfb[j]!;
      if (a >= top) break;
      const b = Math.min(sfb[j + 1]!, top);
      const f = POW16[256 + 630 - 3 * gg + 6 * sf[j]!]!;
      if (this.bandMax[j]! * f + 0.4054 >= MAX_IX + 1) return false;
      for (let i = a; i < b; i += 1) ix[i] = (x34[i]! * f + 0.4054) | 0;
    }
    return true;
  }

  /** Bits of `tryIx` with a fixed region split (the search later only lowers them); sets the region fields. */
  private countFast(): number {
    const ix = this.tryIx, sfb = this.sfb;
    let k = this.top + (this.top & 1);
    while (k >= 2 && ix[k - 1] === 0 && ix[k - 2] === 0) k -= 2;
    const c1 = k;
    while (k >= 4 && ix[k - 1]! <= 1 && ix[k - 2]! <= 1 && ix[k - 3]! <= 1 && ix[k - 4]! <= 1) k -= 4;
    this.bigEnd = k;
    this.count1End = c1;
    let bitsA = 0, bitsB = 0;
    for (let i = k; i < c1; i += 4) {
      const q = (ix[i]! << 3) | (ix[i + 1]! << 2) | (ix[i + 2]! << 1) | ix[i + 3]!;
      bitsA += QLEN_A[q]!;
      bitsB += 4 + ix[i]! + ix[i + 1]! + ix[i + 2]! + ix[i + 3]!;
    }
    this.count1Table = bitsB < bitsA ? 1 : 0;
    let bits = Math.min(bitsA, bitsB);
    /* Bands touched by the big values; region 0 about the lowest third, region 1 the next. */
    let nb = 0;
    while (nb < 22 && sfb[nb]! < k) nb += 1;
    const r0 = Math.max(0, Math.min(15, Math.round(nb / 3) - 1));
    const r1 = Math.max(0, Math.min(7, Math.round(nb / 3) - 1, 20 - r0));
    this.region0 = r0;
    this.region1 = r1;
    const b1 = Math.min(sfb[r0 + 1]!, k), b2 = Math.min(sfb[r0 + r1 + 2]!, k);
    bits += regionBits(ix, 0, b1, this.pick, 0) + regionBits(ix, b1, b2, this.pick, 1) + regionBits(ix, b2, k, this.pick, 2);
    return bits;
  }

  /** The smallest feasible global gain for `avail` bits, starting near `hint`; leaves its quantisation in `tryIx`. */
  private inner(avail: number, hint: number): { gg: number; bits: number } {
    let evaluated = -1, lastBits = 0, lastOk = false;
    const fits = (g: number): boolean => {
      evaluated = g;
      lastOk = false;
      if (!this.quantize(g)) return false;
      lastBits = this.countFast();
      lastOk = lastBits <= avail;
      return lastOk;
    };
    let good: number, bad: number;
    const h = Math.max(0, Math.min(255, hint));
    if (fits(h)) {
      good = h;
      let step = 1;
      bad = h - step;
      while (bad >= 0 && fits(bad)) { good = bad; step *= 2; bad = good - step; }
      if (bad < 0) bad = -1;
    } else {
      bad = h;
      let step = 1;
      good = Math.min(255, h + step);
      while (good < 255 && !fits(good)) { bad = good; step *= 2; good = Math.min(255, bad + step); }
      if (good === 255 && evaluated !== 255) fits(255);
    }
    while (good - bad > 1) {
      const mid = (good + bad) >> 1;
      if (fits(mid)) good = mid; else bad = mid;
    }
    if (evaluated !== good) fits(good);
    if (!lastOk) {
      /* Not even the coarsest gain fits: send silence for this granule. */
      this.tryIx.fill(0);
      lastBits = this.countFast();
    }
    return { gg: good, bits: lastBits };
  }

  /** scalefac_compress for the current scalefactors and the part2 bits it costs. */
  private compress(): { index: number; bits: number } {
    let m1 = 0, m2 = 0;
    for (let j = 0; j < 11; j += 1) m1 = Math.max(m1, this.sf[j]!);
    for (let j = 11; j < 21; j += 1) m2 = Math.max(m2, this.sf[j]!);
    let index = 15, bits = Infinity;
    for (let c = 0; c < 16; c += 1) {
      const [s1, s2] = SLEN[c]!;
      if (m1 >= 1 << s1 || m2 >= 1 << s2) continue;
      const b = 11 * s1 + 10 * s2;
      if (b < bits) { bits = b; index = c; }
    }
    return { index, bits };
  }

  /**
   * Code the spectrum `xr` (576 lines) with at most `budget` bits for scalefactors and Huffman codes, the noise of band j kept
   * under `allowed[j]` where the bits allow; the result goes to `out`.
   */
  code(xr: Float64Array, allowed: Float64Array, budget: number, out: GranuleCode, maxIter = 6): void {
    const sfb = this.sfb, axr = this.axr, x34 = this.xr34, sf = this.sf;
    let top = 0;
    for (let i = 0; i < 576; i += 1) {
      const v = xr[i]!;
      const a = v < 0 ? -v : v;
      axr[i] = a;
      x34[i] = Math.sqrt(a * Math.sqrt(a));
      out.sign[i] = v < 0 ? 1 : 0;
      if (a > 0) top = i + 1;
    }
    this.top = top;
    for (let j = 0; j < 22; j += 1) {
      let m = 0;
      for (let i = sfb[j]!; i < sfb[j + 1]!; i += 1) if (x34[i]! > m) m = x34[i]!;
      this.bandMax[j] = m;
    }
    sf.fill(0);
    out.ix.fill(0);
    out.sf.fill(0);
    out.tables.fill(0);
    out.globalGain = 0; out.scalefacCompress = 0; out.bigEnd = 0; out.count1End = 0; out.count1Table = 0;
    out.region0 = 0; out.region1 = 0; out.part2 = 0; out.part3 = 0;
    if (top === 0 || budget <= 0) { out.globalGain = 210; return; }
    this.tryIx.fill(0);
    let bestScore = Infinity, gg = 180;
    for (let iter = 0; iter < maxIter; iter += 1) {
      const c = this.compress();
      const avail = budget - c.bits;
      if (avail < 0) break;
      const r = this.inner(avail, gg);
      gg = r.gg;
      /* Noise of the try against the allowed noise. */
      let score = 0, over = 0;
      const ix = this.tryIx;
      for (let j = 0; j < 22; j += 1) {
        const a = sfb[j]!, b = sfb[j + 1]!;
        const step = POW4[256 + gg - 210 - 2 * sf[j]!]!;
        let d = 0;
        for (let i = a; i < b; i += 1) {
          const e = axr[i]! - POW43[ix[i]!]! * step;
          d += e * e;
        }
        const q = d / allowed[j]!;
        this.ratio[j] = q;
        if (q > 1) { over += 1; score += Math.log2(q); }
      }
      if (score < bestScore) {
        bestScore = score;
        out.ix.set(ix);
        out.sf.set(sf);
        out.tables.set(this.pick);
        out.globalGain = gg; out.scalefacCompress = c.index; out.part2 = c.bits; out.part3 = r.bits;
        out.bigEnd = this.bigEnd; out.count1End = this.count1End; out.count1Table = this.count1Table;
        out.region0 = this.region0; out.region1 = this.region1;
      }
      if (over === 0 || iter === maxIter - 1) break;
      /* Amplify the bands over their allowed noise (one step halves the noise power). */
      let changed = false;
      for (let j = 0; j < 21; j += 1) {
        const q = this.ratio[j]!;
        if (q <= 1) continue;
        const limit = j < 11 ? 15 : 7;
        const next = Math.min(limit, sf[j]! + Math.max(1, Math.min(4, Math.round(0.5 * Math.log2(q)))));
        if (next !== sf[j]) { sf[j] = next; changed = true; }
      }
      if (!changed) break;
    }
    this.searchRegions(out);
  }

  /** The region split (region0_count, region1_count) and tables with the fewest bits for the coded big values. */
  private searchRegions(c: GranuleCode): void {
    const ix = c.ix, sfb = this.sfb, big = c.bigEnd;
    if (big === 0) { c.tables.fill(0); c.region0 = 0; c.region1 = 0; return; }
    const prefix = this.prefix, escBase = this.escBase, escCount = this.escCount, bandTop = this.bandTop;
    const T = SEARCHED.length;
    for (let t = 0; t < T; t += 1) prefix[t * 23] = 0;
    escBase[0] = 0; escBase[23] = 0; escCount[0] = 0;
    const l16 = LENS[16]!, l24 = LENS[24]!;
    for (let j = 0; j < 22; j += 1) {
      const a = Math.min(sfb[j]!, big), b = Math.min(sfb[j + 1]!, big);
      const m = maxOf(ix, a, b);
      bandTop[j] = m;
      for (let t = 0; t < T; t += 1) {
        const tb = SEARCHED[t]!;
        const fits = m < HUFFMAN[tb]!.size;
        prefix[t * 23 + j + 1] = prefix[t * 23 + j]! + (fits ? pairBits(ix, a, b, tb) : 1e9);
      }
      let e16 = 0, e24 = 0, esc = 0;
      for (let i = a; i < b; i += 2) {
        const x = ix[i]!, y = ix[i + 1]!;
        const k = (x > 15 ? 15 : x) * 16 + (y > 15 ? 15 : y);
        /* Base lengths of the escape families without their linbits (table 16 has 1, table 24 has 4 per escape). */
        const n = (x >= 15 ? 1 : 0) + (y >= 15 ? 1 : 0);
        e16 += l16[k]! - n * 1;
        e24 += l24[k]! - n * 4;
        esc += n;
      }
      escBase[j + 1] = escBase[j]! + e16;
      escBase[23 + j + 1] = escBase[23 + j]! + e24;
      escCount[j + 1] = escCount[j]! + esc;
    }
    /* Bits and table of the bands [p, q). */
    const pick = (p: number, q: number): { bits: number; table: number } => {
      if (q <= p) return { bits: 0, table: 0 };
      let m = 0;
      for (let j = p; j < q; j += 1) if (bandTop[j]! > m) m = bandTop[j]!;
      if (m === 0) return { bits: 0, table: 0 };
      let bits = Infinity, table = 0;
      if (m <= 15) {
        for (let t = 0; t < T; t += 1) {
          const v = prefix[t * 23 + q]! - prefix[t * 23 + p]!;
          if (v < bits) { bits = v; table = SEARCHED[t]!; }
        }
      }
      const n = escCount[q]! - escCount[p]!;
      const t16 = escapeTable(16, LIN16, m), t24 = escapeTable(24, LIN24, m);
      const v16 = escBase[q]! - escBase[p]! + n * HUFFMAN[t16]!.linbits;
      const v24 = escBase[23 + q]! - escBase[23 + p]! + n * HUFFMAN[t24]!.linbits;
      if (v16 < bits) { bits = v16; table = t16; }
      if (v24 < bits) { bits = v24; table = t24; }
      return { bits, table };
    };
    let nb = 0;
    while (nb < 22 && sfb[nb]! < big) nb += 1;
    let best = Infinity;
    for (let r0 = 0; r0 < 16; r0 += 1) {
      const a1 = r0 + 1;
      if (a1 > 22) break;
      for (let r1 = 0; r1 < 8; r1 += 1) {
        const a2 = r0 + r1 + 2;
        if (a2 > 22) break;
        const p0 = pick(0, Math.min(a1, nb)), p1 = pick(Math.min(a1, nb), Math.min(a2, nb)), p2 = pick(Math.min(a2, nb), nb);
        const bits = p0.bits + p1.bits + p2.bits;
        if (bits < best) {
          best = bits;
          c.region0 = r0; c.region1 = r1;
          c.tables[0] = p0.table; c.tables[1] = p1.table; c.tables[2] = p2.table;
        }
        if (a2 >= nb) break;
      }
      if (a1 >= nb) break;
    }
    let count1 = 0;
    for (let i = big; i < c.count1End; i += 4) {
      const q = (ix[i]! << 3) | (ix[i + 1]! << 2) | (ix[i + 2]! << 1) | ix[i + 3]!;
      count1 += c.count1Table === 0 ? QLEN_A[q]! : 4 + ix[i]! + ix[i + 1]! + ix[i + 2]! + ix[i + 3]!;
    }
    c.part3 = best + count1;
  }
}

/** Write the side information fields of one granule of one channel (59 bits, long blocks). */
export function writeSideGranule(w: BitWriter, c: GranuleCode): void {
  w.write(c.part2 + c.part3, 12);
  w.write(c.bigEnd >> 1, 9);
  w.write(c.globalGain, 8);
  w.write(c.scalefacCompress, 4);
  w.write(0, 1);
  w.write(c.tables[0]!, 5);
  w.write(c.tables[1]!, 5);
  w.write(c.tables[2]!, 5);
  w.write(c.region0, 4);
  w.write(c.region1, 3);
  w.write(0, 1);
  w.write(0, 1);
  w.write(c.count1Table, 1);
}

/** Write the scalefactors and the Huffman codes of one granule of one channel (exactly part2 + part3 bits). */
export function writeMainGranule(w: BitWriter, c: GranuleCode, sfb: readonly number[]): void {
  const [s1, s2] = SLEN[c.scalefacCompress]!;
  for (let j = 0; j < 11; j += 1) w.write(c.sf[j]!, s1);
  for (let j = 11; j < 21; j += 1) w.write(c.sf[j]!, s2);
  const ix = c.ix, sign = c.sign, big = c.bigEnd;
  const b1 = Math.min(sfb[c.region0 + 1]!, big), b2 = Math.min(sfb[c.region0 + c.region1 + 2]!, big);
  for (let r = 0; r < 3; r += 1) {
    const t = c.tables[r]!;
    const a = r === 0 ? 0 : r === 1 ? b1 : b2, b = r === 0 ? b1 : r === 1 ? b2 : big;
    if (t === 0) continue;
    const tb = HUFFMAN[t]!;
    const size = tb.size, lin = tb.linbits, codes = tb.codes;
    for (let i = a; i < b; i += 2) {
      const x = ix[i]!, y = ix[i + 1]!;
      const xx = lin > 0 && x > 15 ? 15 : x, yy = lin > 0 && y > 15 ? 15 : y;
      const code = codes[xx * size + yy]!;
      w.write(code >>> 5, code & 31);
      if (lin > 0 && xx === 15) w.write(x - 15, lin);
      if (x !== 0) w.write(sign[i]!, 1);
      if (lin > 0 && yy === 15) w.write(y - 15, lin);
      if (y !== 0) w.write(sign[i + 1]!, 1);
    }
  }
  const quad = QUAD[c.count1Table]!;
  for (let i = big; i < c.count1End; i += 4) {
    const q = (ix[i]! << 3) | (ix[i + 1]! << 2) | (ix[i + 2]! << 1) | ix[i + 3]!;
    const code = quad[q]!;
    w.write(code >>> 5, code & 31);
    for (let k = 0; k < 4; k += 1) if (ix[i + k] !== 0) w.write(sign[i + k]!, 1);
  }
}
