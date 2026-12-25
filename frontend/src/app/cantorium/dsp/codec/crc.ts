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

/* MD5 round steps (RFC 1321 §3.4). */
const rot = (x: number, s: number): number => (x << s) | (x >>> (32 - s));
const ff = (a: number, b: number, c: number, d: number, x: number, s: number, t: number): number => (rot((a + ((b & c) | (~b & d)) + x + t) | 0, s) + b) | 0;
const gg = (a: number, b: number, c: number, d: number, x: number, s: number, t: number): number => (rot((a + ((b & d) | (c & ~d)) + x + t) | 0, s) + b) | 0;
const hh = (a: number, b: number, c: number, d: number, x: number, s: number, t: number): number => (rot((a + (b ^ c ^ d) + x + t) | 0, s) + b) | 0;
const ii = (a: number, b: number, c: number, d: number, x: number, s: number, t: number): number => (rot((a + (c ^ (b | ~d)) + x + t) | 0, s) + b) | 0;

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
    const h = this.h;
    let a = h[0]!, b = h[1]!, c = h[2]!, d = h[3]!;
    a = ff(a, b, c, d, x[0]!, 7, -680876936); d = ff(d, a, b, c, x[1]!, 12, -389564586); c = ff(c, d, a, b, x[2]!, 17, 606105819); b = ff(b, c, d, a, x[3]!, 22, -1044525330);
    a = ff(a, b, c, d, x[4]!, 7, -176418897); d = ff(d, a, b, c, x[5]!, 12, 1200080426); c = ff(c, d, a, b, x[6]!, 17, -1473231341); b = ff(b, c, d, a, x[7]!, 22, -45705983);
    a = ff(a, b, c, d, x[8]!, 7, 1770035416); d = ff(d, a, b, c, x[9]!, 12, -1958414417); c = ff(c, d, a, b, x[10]!, 17, -42063); b = ff(b, c, d, a, x[11]!, 22, -1990404162);
    a = ff(a, b, c, d, x[12]!, 7, 1804603682); d = ff(d, a, b, c, x[13]!, 12, -40341101); c = ff(c, d, a, b, x[14]!, 17, -1502002290); b = ff(b, c, d, a, x[15]!, 22, 1236535329);
    a = gg(a, b, c, d, x[1]!, 5, -165796510); d = gg(d, a, b, c, x[6]!, 9, -1069501632); c = gg(c, d, a, b, x[11]!, 14, 643717713); b = gg(b, c, d, a, x[0]!, 20, -373897302);
    a = gg(a, b, c, d, x[5]!, 5, -701558691); d = gg(d, a, b, c, x[10]!, 9, 38016083); c = gg(c, d, a, b, x[15]!, 14, -660478335); b = gg(b, c, d, a, x[4]!, 20, -405537848);
    a = gg(a, b, c, d, x[9]!, 5, 568446438); d = gg(d, a, b, c, x[14]!, 9, -1019803690); c = gg(c, d, a, b, x[3]!, 14, -187363961); b = gg(b, c, d, a, x[8]!, 20, 1163531501);
    a = gg(a, b, c, d, x[13]!, 5, -1444681467); d = gg(d, a, b, c, x[2]!, 9, -51403784); c = gg(c, d, a, b, x[7]!, 14, 1735328473); b = gg(b, c, d, a, x[12]!, 20, -1926607734);
    a = hh(a, b, c, d, x[5]!, 4, -378558); d = hh(d, a, b, c, x[8]!, 11, -2022574463); c = hh(c, d, a, b, x[11]!, 16, 1839030562); b = hh(b, c, d, a, x[14]!, 23, -35309556);
    a = hh(a, b, c, d, x[1]!, 4, -1530992060); d = hh(d, a, b, c, x[4]!, 11, 1272893353); c = hh(c, d, a, b, x[7]!, 16, -155497632); b = hh(b, c, d, a, x[10]!, 23, -1094730640);
    a = hh(a, b, c, d, x[13]!, 4, 681279174); d = hh(d, a, b, c, x[0]!, 11, -358537222); c = hh(c, d, a, b, x[3]!, 16, -722521979); b = hh(b, c, d, a, x[6]!, 23, 76029189);
    a = hh(a, b, c, d, x[9]!, 4, -640364487); d = hh(d, a, b, c, x[12]!, 11, -421815835); c = hh(c, d, a, b, x[15]!, 16, 530742520); b = hh(b, c, d, a, x[2]!, 23, -995338651);
    a = ii(a, b, c, d, x[0]!, 6, -198630844); d = ii(d, a, b, c, x[7]!, 10, 1126891415); c = ii(c, d, a, b, x[14]!, 15, -1416354905); b = ii(b, c, d, a, x[5]!, 21, -57434055);
    a = ii(a, b, c, d, x[12]!, 6, 1700485571); d = ii(d, a, b, c, x[3]!, 10, -1894986606); c = ii(c, d, a, b, x[10]!, 15, -1051523); b = ii(b, c, d, a, x[1]!, 21, -2054922799);
    a = ii(a, b, c, d, x[8]!, 6, 1873313359); d = ii(d, a, b, c, x[15]!, 10, -30611744); c = ii(c, d, a, b, x[6]!, 15, -1560198380); b = ii(b, c, d, a, x[13]!, 21, 1309151649);
    a = ii(a, b, c, d, x[4]!, 6, -145523070); d = ii(d, a, b, c, x[11]!, 10, -1120210379); c = ii(c, d, a, b, x[2]!, 15, 718787259); b = ii(b, c, d, a, x[9]!, 21, -343485551);
    h[0] = (h[0]! + a) | 0;
    h[1] = (h[1]! + b) | 0;
    h[2] = (h[2]! + c) | 0;
    h[3] = (h[3]! + d) | 0;
  }
}
