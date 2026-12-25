/**
 * 2026-12-25 — BIT I/O for the Cantorium's codecs (FLAC, MP3): an MSB-first writer with a growing buffer and an MSB-first reader
 * with a 32-bit window, both on plain typed arrays. Pure; runs in workers and in Node.
 */

/** MSB-first bit writer. Values are written as unsigned fields; negative numbers are written in two's complement. */
export class BitWriter {
  private buf: Uint8Array;
  private pos = 0;
  /** Pending bits (fewer than 8 between calls) in the low end of `acc`. */
  private acc = 0;
  private n = 0;

  constructor(capacity = 1 << 16) {
    this.buf = new Uint8Array(Math.max(16, capacity));
  }

  /** Bits written so far. */
  get bitLength(): number { return this.pos * 8 + this.n; }

  /** Whole bytes written so far (pending bits not counted). */
  get byteLength(): number { return this.pos; }

  private grow(): void {
    const next = new Uint8Array(this.buf.length * 2);
    next.set(this.buf.subarray(0, this.pos));
    this.buf = next;
  }

  /** Write the low `bits` (0..32) of `value`. */
  write(value: number, bits: number): void {
    if (bits > 24) {
      const low = bits - 16;
      this.write(Math.floor(value / 2 ** low) & 0xffff, 16);
      this.write(value - Math.floor(value / 2 ** low) * 2 ** low, low);
      return;
    }
    if (bits === 0) return;
    if (this.pos + 8 > this.buf.length) this.grow();
    let acc = (this.acc << bits) | (value & ((1 << bits) - 1));
    let n = this.n + bits;
    const buf = this.buf;
    while (n >= 8) {
      n -= 8;
      buf[this.pos++] = (acc >>> n) & 0xff;
    }
    acc &= (1 << n) - 1;
    this.acc = acc;
    this.n = n;
  }

  /** Write `q` zero bits and then a one (unary). */
  writeUnary(q: number): void {
    while (q >= 24) { this.write(0, 24); q -= 24; }
    this.write(1, q + 1);
  }

  /**
   * Rice codes of zigzag-folded residuals `u[from..to)` with parameter `k` (each: unary quotient, then `k` low bits). The hot
   * loop of the FLAC encoder, kept here with the writer's state in locals.
   */
  writeRice(u: Uint32Array, from: number, to: number, k: number): void {
    const mask = k === 0 ? 0 : (k >= 31 ? 0x7fffffff : (1 << k) - 1);
    for (let i = from; i < to; i += 1) {
      const v = u[i]!;
      const q = k >= 31 ? Math.floor(v / 2 ** k) : v >>> k;
      if (q + 1 + k <= 24) {
        this.write((1 << k) | (v & mask), q + 1 + k);
      } else {
        this.writeUnary(q);
        if (k > 0) this.write(k >= 31 ? v - q * 2 ** k : v & mask, k);
      }
    }
  }

  /** Pad with zero bits to the next byte. */
  alignZero(): void {
    if (this.n > 0) this.write(0, 8 - this.n);
  }

  /** Write whole bytes (the writer must be byte-aligned). */
  writeBytes(bytes: Uint8Array): void {
    if (this.n !== 0) { for (const b of bytes) this.write(b, 8); return; }
    while (this.pos + bytes.length + 8 > this.buf.length) this.grow();
    this.buf.set(bytes, this.pos);
    this.pos += bytes.length;
  }

  /** The bytes from `from` to the current (byte-aligned) end, as a view into the buffer. */
  view(from = 0): Uint8Array { return this.buf.subarray(from, this.pos); }

  /** Overwrite one byte already written. */
  patch(at: number, byte: number): void { this.buf[at] = byte; }

  /** A copy of everything written (pending bits padded with zeros). */
  bytes(): Uint8Array {
    this.alignZero();
    return this.buf.slice(0, this.pos);
  }
}

/** MSB-first bit reader with a 32-bit window. */
export class BitReader {
  private readonly buf: Uint8Array;
  private pos: number;
  /** Valid bits sit MSB-aligned in `win`; the rest are zero. */
  private win = 0;
  private have = 0;

  constructor(bytes: Uint8Array, byteOffset = 0) {
    this.buf = bytes;
    this.pos = byteOffset;
  }

  /** The bit position in the stream. */
  get bitPos(): number { return this.pos * 8 - this.have; }

  /** True when every bit has been read. */
  get atEnd(): boolean { return this.have === 0 && this.pos >= this.buf.length; }

  private fill(): void {
    const buf = this.buf;
    while (this.have <= 24) {
      const b = this.pos < buf.length ? buf[this.pos]! : 0;
      if (this.pos >= buf.length + 8) throw new Error('bits-eof');
      this.pos += 1;
      this.win = (this.win | (b << (24 - this.have))) >>> 0;
      this.have += 8;
    }
  }

  /** Read `bits` (0..32) as an unsigned number. */
  read(bits: number): number {
    if (bits === 0) return 0;
    if (bits > 24) {
      const hi = this.read(bits - 16);
      return hi * 65536 + this.read(16);
    }
    if (this.have < bits) this.fill();
    const v = this.win >>> (32 - bits);
    this.win = (this.win << bits) >>> 0;
    this.have -= bits;
    return v;
  }

  /** Read `bits` (1..33) as a two's-complement signed number. */
  readSigned(bits: number): number {
    if (bits === 0) return 0;
    const v = this.read(bits > 32 ? 32 : bits);
    if (bits > 32) {
      const low = this.read(bits - 32);
      const all = v * 2 ** (bits - 32) + low;
      return all >= 2 ** (bits - 1) ? all - 2 ** bits : all;
    }
    return v >= 2 ** (bits - 1) ? v - 2 ** bits : v;
  }

  /** Count zero bits up to the next one bit and consume both. */
  readUnary(): number {
    let count = 0;
    for (;;) {
      if (this.have === 0) this.fill();
      if (this.win === 0) {
        count += this.have;
        this.have = 0;
        continue;
      }
      const z = Math.clz32(this.win);
      count += z;
      this.win = z === 31 ? 0 : (this.win << (z + 1)) >>> 0;
      this.have -= z + 1;
      return count;
    }
  }

  /**
   * `count` Rice codes with parameter `k` (0..30), unfolded from zigzag to signed values, into `out[at..)` — the hot loop of the
   * FLAC decoder with the window in locals.
   */
  readRice(out: Float64Array, at: number, count: number, k: number): void {
    const buf = this.buf;
    const end = buf.length;
    const pow = 2 ** k;
    /* Below this quotient the folded value fits 31 bits and unfolds with integer operations. */
    const small = 2 ** (31 - Math.min(k, 30));
    let win = this.win, have = this.have, pos = this.pos;
    for (let i = 0; i < count; i += 1) {
      let q = 0;
      for (;;) {
        if (win === 0) {
          q += have;
          have = 0;
          if (pos >= end + 8) throw new Error('bits-eof');
          while (have <= 24) { win = (win | ((pos < end ? buf[pos]! : 0) << (24 - have))) >>> 0; pos += 1; have += 8; }
          continue;
        }
        const z = Math.clz32(win);
        q += z;
        win = z === 31 ? 0 : (win << (z + 1)) >>> 0;
        have -= z + 1;
        break;
      }
      let low = 0;
      if (k > 24) {
        this.win = win; this.have = have; this.pos = pos;
        low = this.read(k);
        win = this.win; have = this.have; pos = this.pos;
      } else if (k > 0) {
        if (have < k) {
          while (have <= 24) { win = (win | ((pos < end ? buf[pos]! : 0) << (24 - have))) >>> 0; pos += 1; have += 8; }
        }
        low = win >>> (32 - k);
        win = (win << k) >>> 0;
        have -= k;
      }
      if (q < small) {
        const u = (q << k) | low;
        out[at + i] = (u >>> 1) ^ -(u & 1);
      } else {
        const u = q * pow + low;
        out[at + i] = u % 2 === 0 ? u / 2 : -(u + 1) / 2;
      }
    }
    if (pos > end + 8) throw new Error('bits-eof');
    this.win = win; this.have = have; this.pos = pos;
  }

  /** Skip to the next byte boundary. */
  alignByte(): void {
    const drop = this.have & 7;
    this.win = (this.win << drop) >>> 0;
    this.have -= drop;
  }

  /** The byte position (only meaningful when aligned). */
  get bytePos(): number { return this.pos - (this.have >> 3); }
}
