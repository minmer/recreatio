/**
 * 2026-12-25 — FLOAT TO INTEGER PCM for the Cantorium's lossless writers (FLAC, WAV): −1..1 floats → signed integers of 16 or 24
 * bits. 24 bits: round and clamp. 16 bits: TPDF dither of ±1 LSB (the sum of two uniform values) before rounding — unless the
 * signal already lies on the 16-bit grid (a 16-bit source read back), where dither would only add noise and break bit-exact
 * round trips. The dither generator is seeded, so the same input gives the same file. NaN counts as silence.
 */

/** Whether a 16-bit export is dithered: `auto` = only when the signal is not already on the 16-bit grid. */
export type Dither = boolean | 'auto';

/** mulberry32: a small seeded generator (uniform 0..1). */
function uniform(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** True when every sample of every channel is exactly an integer step of `2^-(bits−1)` inside the range. */
function onGrid(channels: readonly Float32Array[], bits: number): boolean {
  const scale = 2 ** (bits - 1);
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i += 1) {
      const v = ch[i]! * scale;
      if (v !== Math.round(v) || v < -scale || v >= scale) return false;
    }
  }
  return true;
}

/** The channels as integers of `bits` (8..32). `dither` applies to 16 bits and fewer. */
export function toIntegers(channels: readonly Float32Array[], bits: number, dither: Dither = 'auto'): Int32Array[] {
  const scale = 2 ** (bits - 1);
  const lo = -scale, hi = scale - 1;
  const useDither = bits <= 16 && (dither === 'auto' ? !onGrid(channels, bits) : dither);
  const r = uniform(0x5eed);
  return channels.map((ch) => {
    const out = new Int32Array(ch.length);
    for (let i = 0; i < ch.length; i += 1) {
      const x = ch[i]!;
      let v = x !== x ? 0 : x * scale;
      if (useDither) v += r() - r();
      v = Math.round(v);
      out[i] = v < lo ? lo : v > hi ? hi : v;
    }
    return out;
  });
}
