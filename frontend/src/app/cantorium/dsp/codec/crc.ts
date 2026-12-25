/**
 * 2026-12-25 — CHECKSUMS for the Cantorium's codecs: the two CRCs of a FLAC frame (RFC 9639 §9.1.8 and §9.3: CRC-8 with the
 * polynomial x⁸+x²+x+1, CRC-16 with x¹⁶+x¹⁵+x²+1, both MSB-first from zero) and MD5 (RFC 1321) for the STREAMINFO signature of
 * the decoded samples. Written from the RFCs; pure.
 */

function table(poly: number, width: number): Uint16Array {
  const t = new Uint16Array(256);
  const top = 1 << (width - 1);
  const mask = (1 << width) - 1;
  for (let i = 0; i < 256; i += 1) {
    let c = i << (width - 8);
    for (let b = 0; b < 8; b += 1) c = (c & top) !== 0 ? ((c << 1) ^ poly) & mask : (c << 1) & mask;
    t[i] = c;
  }
  return t;
}

const T8 = table(0x07, 8);
const T16 = table(0x8005, 16);

/** CRC-8 of `bytes[from..to)` (FLAC frame header). */
export function crc8(bytes: Uint8Array, from: number, to: number): number {
  let c = 0;
  for (let i = from; i < to; i += 1) c = T8[c ^ bytes[i]!]!;
  return c;
}

/** CRC-16 of `bytes[from..to)` (FLAC frame footer). */
export function crc16(bytes: Uint8Array, from: number, to: number): number {
  let c = 0;
  for (let i = from; i < to; i += 1) c = ((c << 8) & 0xffff) ^ T16[(c >>> 8) ^ bytes[i]!]!;
  return c;
}

const S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
const K = new Int32Array(64);
for (let i = 0; i < 64; i += 1) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0;

/** Incremental MD5 (RFC 1321). */
export class Md5 {
  private readonly h = new Int32Array([0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476]);
  private readonly block = new Uint8Array(64);
  private readonly words = new Int32Array(16);
  private fill = 0;
  private length = 0;

  /** Feed `bytes[from..to)`. */
  update(bytes: Uint8Array, from = 0, to = bytes.length): void {
    this.length += to - from;
    let i = from;
    if (this.fill > 0) {
      while (i < to && this.fill < 64) this.block[this.fill++] = bytes[i++]!;
      if (this.fill < 64) return;
      this.compress(this.block, 0);
      this.fill = 0;
    }
    for (; i + 64 <= to; i += 64) this.compress(bytes, i);
    while (i < to) this.block[this.fill++] = bytes[i++]!;
  }

  /** The 16-byte digest (the object must not be fed afterwards). */
  digest(): Uint8Array {
    const bits = this.length * 8;
    const pad = new Uint8Array(((this.fill < 56 ? 56 : 120) - this.fill) + 8);
    pad[0] = 0x80;
    for (let b = 0; b < 8; b += 1) pad[pad.length - 8 + b] = Math.floor(bits / 2 ** (8 * b)) & 0xff;
    const len = this.length;
    this.update(pad);
    this.length = len;
    const out = new Uint8Array(16);
    for (let w = 0; w < 4; w += 1) for (let b = 0; b < 4; b += 1) out[w * 4 + b] = (this.h[w]! >>> (8 * b)) & 0xff;
    return out;
  }

  private compress(bytes: Uint8Array, at: number): void {
    const x = this.words;
    for (let j = 0; j < 16; j += 1) {
      const p = at + j * 4;
      x[j] = bytes[p]! | (bytes[p + 1]! << 8) | (bytes[p + 2]! << 16) | (bytes[p + 3]! << 24);
    }
    let a = this.h[0]!, b = this.h[1]!, c = this.h[2]!, d = this.h[3]!;
    for (let i = 0; i < 64; i += 1) {
      let f: number, g: number;
      if (i < 16) { f = (b & c) | (~b & d); g = i; }
      else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) & 15; }
      else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) & 15; }
      else { f = c ^ (b | ~d); g = (7 * i) & 15; }
      const t = d;
      d = c;
      c = b;
      const sum = (a + f + K[i]! + x[g]!) | 0;
      const s = S[i]!;
      b = (b + ((sum << s) | (sum >>> (32 - s)))) | 0;
      a = t;
    }
    this.h[0] = (this.h[0]! + a) | 0;
    this.h[1] = (this.h[1]! + b) | 0;
    this.h[2] = (this.h[2]! + c) | 0;
    this.h[3] = (this.h[3]! + d) | 0;
  }
}
