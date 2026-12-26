/**
 * SHA-256, PIECE BY PIECE (2026-12-26) — WebCrypto wants the whole file in memory; a recording has hundreds of megabytes. Here the file goes
 * through in pieces, with a pause between them. The same number as `sha256sum` gives for the file.
 */

const K = new Uint32Array(64);
const FIRST = new Uint32Array(8);
{
  /* the first 32 bits of the fractions of the cube (and square) roots of the first primes, counted exactly */
  const root = (n: bigint, k: bigint): bigint => { let [lo, hi] = [0n, n]; while (lo < hi) { const mid = (lo + hi + 1n) / 2n; if (mid ** k <= n) lo = mid; else hi = mid - 1n; } return lo; };
  let found = 0;
  for (let n = 2; found < 64; n += 1) {
    let prime = true;
    for (let d = 2; d * d <= n; d += 1) if (n % d === 0) { prime = false; break; }
    if (!prime) continue;
    K[found] = Number(root(BigInt(n) << 96n, 3n) & 0xffffffffn);
    if (found < 8) FIRST[found] = Number(root(BigInt(n) << 64n, 2n) & 0xffffffffn);
    found += 1;
  }
}

export class Sha256 {
  private readonly h = FIRST.slice();
  private readonly w = new Int32Array(64);
  private readonly tail = new Uint8Array(64);
  private held = 0;
  private bytes = 0;

  private block(b: Uint8Array, at: number): void {
    const { w, h } = this;
    for (let i = 0; i < 16; i += 1, at += 4) w[i] = (b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!;
    for (let i = 16; i < 64; i += 1) {
      const x = w[i - 15]!, y = w[i - 2]!;
      w[i] = (w[i - 16]! + w[i - 7]! + (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10))) | 0;
    }
    let [a, c, d, e, f, g, i7, b1] = [h[0]! | 0, h[2]! | 0, h[3]! | 0, h[4]! | 0, h[5]! | 0, h[6]! | 0, h[7]! | 0, h[1]! | 0];
    for (let i = 0; i < 64; i += 1) {
      const t1 = (i7 + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[i]! + w[i]!) | 0;
      const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b1) ^ (a & c) ^ (b1 & c))) | 0;
      i7 = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b1; b1 = a; a = (t1 + t2) | 0;
    }
    h[0]! += a; h[1]! += b1; h[2]! += c; h[3]! += d; h[4]! += e; h[5]! += f; h[6]! += g; h[7]! += i7;
  }

  update(b: Uint8Array): this {
    this.bytes += b.length;
    let at = 0;
    if (this.held > 0) {
      const n = Math.min(64 - this.held, b.length);
      this.tail.set(b.subarray(0, n), this.held);
      this.held += n;
      at = n;
      if (this.held < 64) return this;
      this.block(this.tail, 0);
      this.held = 0;
    }
    for (; at + 64 <= b.length; at += 64) this.block(b, at);
    this.tail.set(b.subarray(at), 0);
    this.held = b.length - at;
    return this;
  }

  hex(): string {
    const bits = this.bytes * 8;
    const end = new Uint8Array(this.held < 56 ? 64 - this.held : 128 - this.held);
    end[0] = 0x80;
    const v = new DataView(end.buffer);
    v.setUint32(end.length - 8, Math.floor(bits / 2 ** 32));
    v.setUint32(end.length - 4, bits >>> 0);
    this.update(end);
    return [...this.h].map((x) => x.toString(16).padStart(8, '0')).join('');
  }
}

/** The SHA-256 of a file, read in pieces; the page answers in between. */
export async function sha256Of(file: Blob, signal?: AbortSignal, piece = 2 * 1024 * 1024): Promise<string> {
  const hash = new Sha256();
  for (let at = 0; at < file.size; at += piece) {
    signal?.throwIfAborted();
    hash.update(new Uint8Array(await file.slice(at, at + piece).arrayBuffer()));
    await new Promise((go) => { setTimeout(go, 0); });
  }
  return hash.hex();
}
