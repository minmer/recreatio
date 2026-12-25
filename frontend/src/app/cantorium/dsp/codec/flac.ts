/**
 * 2026-12-25 — FLAC for the Cantorium (RFC 9639): how a kept take is stored, losslessly. The encoder turns float channels into
 * 16- or 24-bit integers (TPDF dither only for 16 bits, and only when the signal is not already on the 16-bit grid), writes a
 * STREAMINFO with the MD5 of the samples (computed here, RFC 1321), and frames of 4096 samples: per channel the cheapest of
 * CONSTANT / VERBATIM / FIXED / LPC (`flacPredict.ts`), for stereo the cheapest of left/right, left/side, side/right and
 * mid/side, each frame closed by its CRC-8 header and CRC-16 footer. The decoder reads every stream the RFC defines (fixed or
 * variable block sizes, 4–32 bits, up to 8 channels, wasted bits, Rice and Rice2 partitions with escapes), skipping an ID3v2 tag
 * in front and any metadata blocks besides STREAMINFO; frames whose header CRC fails are skipped by searching the next sync code.
 * Written from the RFC; pure (workers, Node).
 */
import { BitReader, BitWriter } from './bits';
import { crc16, crc8, Md5 } from './crc';
import { Analyzer, type SubframePlan } from './flacPredict';
import { toIntegers, type Dither } from './pcm';

const BLOCK = 4096;

const RATE_CODES: Readonly<Record<number, number>> = { 88200: 1, 176400: 2, 192000: 3, 8000: 4, 16000: 5, 22050: 6, 24000: 7, 32000: 8, 44100: 9, 48000: 10, 96000: 11 };

/** The FLAC frame number (or sample number) in the extended UTF-8 coding. */
function writeCodedNumber(w: BitWriter, v: number): void {
  if (v < 0x80) { w.write(v, 8); return; }
  let bytes = 2;
  while (bytes < 7 && v >= 2 ** (5 * bytes + 1)) bytes += 1;
  const lead = bytes === 7 ? 0xfe : (0xff00 >> bytes) & 0xff;
  const top = Math.floor(v / 2 ** (6 * (bytes - 1)));
  w.write(lead | top, 8);
  for (let b = bytes - 2; b >= 0; b -= 1) w.write(0x80 | (Math.floor(v / 2 ** (6 * b)) & 0x3f), 8);
}

function writeSubframe(w: BitWriter, plan: SubframePlan, n: number, bps: number): void {
  const b = bps - plan.wasted;
  const type = plan.kind === 'constant' ? 0 : plan.kind === 'verbatim' ? 1 : plan.kind === 'fixed' ? 8 + plan.order : 32 + plan.order - 1;
  w.write(type << 1 | (plan.wasted > 0 ? 1 : 0), 8);
  if (plan.wasted > 0) w.writeUnary(plan.wasted - 1);
  const s = plan.samples;
  if (plan.kind === 'constant') { w.write(s[0]!, b); return; }
  if (plan.kind === 'verbatim') { for (let i = 0; i < n; i += 1) w.write(s[i]!, b); return; }
  for (let i = 0; i < plan.order; i += 1) w.write(s[i]!, b);
  if (plan.kind === 'lpc') {
    w.write(plan.precision - 1, 4);
    w.write(plan.shift, 5);
    for (let j = 0; j < plan.order; j += 1) w.write(plan.coefs[j]!, plan.precision);
  }
  const rice = plan.rice!;
  w.write(rice.method, 2);
  w.write(rice.order, 4);
  const count = 1 << rice.order;
  const psize = n >> rice.order;
  const paramBits = rice.method === 1 ? 5 : 4;
  const escape = rice.method === 1 ? 31 : 15;
  for (let p = 0; p < count; p += 1) {
    const from = p === 0 ? plan.order : p * psize;
    const to = (p + 1) * psize;
    const k = rice.params[p]!;
    if (k < 0) {
      const raw = rice.raw[p]!;
      w.write(escape, paramBits);
      w.write(raw, 5);
      if (raw > 0) {
        for (let i = from; i < to; i += 1) {
          const u = plan.folded[i]!;
          w.write(u % 2 === 0 ? u / 2 : -(u + 1) / 2, raw);
        }
      }
    } else {
      w.write(k, paramBits);
      w.writeRice(plan.folded, from, to, k);
    }
  }
}

/** The cheapest-looking stereo coding by a quick second-order estimate: 0 left/right, 8 left/side, 9 side/right, 10 mid/side. */
function stereoMode(l: Int32Array, r: Int32Array, n: number): number {
  let el = 0, er = 0, es = 0, em = 0;
  for (let i = 2; i < n; i += 1) {
    const l0 = l[i]!, l1 = l[i - 1]!, l2 = l[i - 2]!;
    const r0 = r[i]!, r1 = r[i - 1]!, r2 = r[i - 2]!;
    const dl = l0 - 2 * l1 + l2;
    const dr = r0 - 2 * r1 + r2;
    el += Math.abs(dl);
    er += Math.abs(dr);
    es += Math.abs(dl - dr);
    em += Math.abs(dl + dr);
  }
  em *= 0.5;
  const bits = (e: number) => Math.log2(1 + e / Math.max(1, n));
  const lr = bits(el) + bits(er), ls = bits(el) + bits(es), sr = bits(es) + bits(er), ms = bits(em) + bits(es);
  const min = Math.min(lr, ls, sr, ms);
  return min === lr ? 0 : min === ms ? 10 : min === ls ? 8 : 9;
}

/** Lossless FLAC of the channels (float −1..1 → `bits` integer). MD5 written. */
export function encodeFlac(channels: readonly Float32Array[], sr: number, bits: 16 | 24, options: { readonly dither?: Dither } = {}): Uint8Array {
  const nch = channels.length;
  if (nch < 1 || nch > 8) throw new Error('flac-channels');
  const total = channels[0]!.length;
  for (const ch of channels) if (ch.length !== total) throw new Error('flac-lengths');
  if (!(sr >= 1 && sr <= 1048575)) throw new Error('flac-rate');
  const ints = toIntegers(channels, bits, options.dither ?? 'auto');
  const bytesPer = bits / 8;

  /* MD5 of the interleaved little-endian samples. */
  const md5 = new Md5();
  const chunk = new Uint8Array(BLOCK * nch * bytesPer);
  for (let at = 0; at < total; at += BLOCK) {
    const n = Math.min(BLOCK, total - at);
    let p = 0;
    for (let i = 0; i < n; i += 1) {
      for (let c = 0; c < nch; c += 1) {
        const v = ints[c]![at + i]!;
        chunk[p] = v & 0xff;
        chunk[p + 1] = (v >> 8) & 0xff;
        if (bytesPer === 3) chunk[p + 2] = (v >> 16) & 0xff;
        p += bytesPer;
      }
    }
    md5.update(chunk, 0, p);
  }
  const digest = md5.digest();

  const w = new BitWriter(Math.ceil((total * nch * (bits + 1)) / 8 / 2) + 4096);
  /* "fLaC", then STREAMINFO as the last metadata block; frame sizes are patched in at the end. */
  for (const c of 'fLaC') w.write(c.charCodeAt(0), 8);
  w.write(0x80, 8);
  w.write(34, 24);
  w.write(BLOCK, 16);
  w.write(BLOCK, 16);
  const frameSizeAt = w.byteLength;
  w.write(0, 24);
  w.write(0, 24);
  w.write(sr, 20);
  w.write(nch - 1, 3);
  w.write(bits - 1, 5);
  w.write(Math.floor(total / 2 ** 32), 4);
  w.write(total % 2 ** 32, 32);
  w.writeBytes(digest);

  const analyzer = new Analyzer(BLOCK);
  const precision = bits <= 16 ? 14 : 15;
  const side = new Int32Array(BLOCK), mid = new Int32Array(BLOCK);
  let minFrame = Infinity, maxFrame = 0;
  const rateCode = RATE_CODES[sr] ?? (sr % 1000 === 0 && sr / 1000 <= 255 ? 12 : sr <= 65535 ? 13 : sr % 10 === 0 && sr / 10 <= 65535 ? 14 : 0);
  for (let frame = 0, at = 0; at < total; frame += 1, at += BLOCK) {
    const n = Math.min(BLOCK, total - at);
    const start = w.byteLength;
    const view = (c: number) => ints[c]!.subarray(at, at + n);
    /* Channel coding: independent, or for stereo the cheapest-looking of the three decorrelations. */
    let mode = nch - 1;
    let coded: { x: Int32Array; bps: number }[] = Array.from({ length: nch }, (_, c) => ({ x: view(c), bps: bits }));
    if (nch === 2 && n >= 32) {
      const l = view(0), r = view(1);
      const m = stereoMode(l, r, n);
      if (m >= 8) {
        mode = m;
        for (let i = 0; i < n; i += 1) { side[i] = l[i]! - r[i]!; mid[i] = (l[i]! + r[i]!) >> 1; }
        const s = { x: side.subarray(0, n), bps: bits + 1 };
        coded = m === 8 ? [{ x: l, bps: bits }, s] : m === 9 ? [s, { x: r, bps: bits }] : [{ x: mid.subarray(0, n), bps: bits }, s];
      }
    }
    /* Header. */
    w.write(0x3ffe, 14);
    w.write(0, 1);
    w.write(0, 1);
    const sizeCode = n === BLOCK ? 12 : n <= 256 ? 6 : 7;
    w.write(sizeCode, 4);
    w.write(rateCode, 4);
    w.write(mode, 4);
    w.write(bits === 16 ? 4 : 6, 3);
    w.write(0, 1);
    writeCodedNumber(w, frame);
    if (sizeCode === 6) w.write(n - 1, 8);
    else if (sizeCode === 7) w.write(n - 1, 16);
    if (rateCode === 12) w.write(sr / 1000, 8);
    else if (rateCode === 13) w.write(sr, 16);
    else if (rateCode === 14) w.write(sr / 10, 16);
    w.write(crc8(w.view(start), 0, w.byteLength - start), 8);
    for (const c of coded) writeSubframe(w, analyzer.plan(c.x, n, c.bps, precision), n, c.bps);
    w.alignZero();
    w.write(crc16(w.view(start), 0, w.byteLength - start), 16);
    const size = w.byteLength - start;
    if (size < minFrame) minFrame = size;
    if (size > maxFrame) maxFrame = size;
  }
  const out = w.bytes();
  if (total === 0) minFrame = 0;
  for (let b = 0; b < 3; b += 1) {
    out[frameSizeAt + b] = (minFrame >> (16 - 8 * b)) & 0xff;
    out[frameSizeAt + 3 + b] = (maxFrame >> (16 - 8 * b)) & 0xff;
  }
  return out;
}

interface StreamInfo { sr: number; nch: number; bps: number; total: number }

const SIZE_TABLE = [0, 192, 576, 1152, 2304, 4608, 0, 0, 256, 512, 1024, 2048, 4096, 8192, 16384, 32768];
const BPS_TABLE = [0, 8, 12, 0, 16, 20, 24, 32];

/** One subframe into `out[0..n)` (integers as doubles). */
function readSubframe(r: BitReader, out: Float64Array, n: number, bps: number): void {
  if (r.read(1) !== 0) throw new Error('flac-corrupt');
  const type = r.read(6);
  let wasted = 0;
  if (r.read(1) === 1) wasted = r.readUnary() + 1;
  const b = bps - wasted;
  if (type === 0) {
    const v = r.readSigned(b);
    out.fill(v, 0, n);
  } else if (type === 1) {
    for (let i = 0; i < n; i += 1) out[i] = r.readSigned(b);
  } else if (type >= 8 && type <= 12) {
    const order = type - 8;
    for (let i = 0; i < order; i += 1) out[i] = r.readSigned(b);
    readResidual(r, out, n, order);
    restoreFixed(out, n, order);
  } else if (type >= 32) {
    const order = type - 31;
    for (let i = 0; i < order; i += 1) out[i] = r.readSigned(b);
    const precision = r.read(4) + 1;
    if (precision === 16) throw new Error('flac-corrupt');
    const shift = r.readSigned(5);
    const coefs = new Float64Array(order);
    for (let j = 0; j < order; j += 1) coefs[j] = r.readSigned(precision);
    readResidual(r, out, n, order);
    restoreLpc(out, n, coefs, shift);
  } else {
    throw new Error('flac-corrupt');
  }
  if (wasted > 0) { const m = 2 ** wasted; for (let i = 0; i < n; i += 1) out[i] = out[i]! * m; }
}

function readResidual(r: BitReader, out: Float64Array, n: number, order: number): void {
  const method = r.read(2);
  if (method > 1) throw new Error('flac-corrupt');
  const paramBits = method === 1 ? 5 : 4;
  const escape = method === 1 ? 31 : 15;
  const porder = r.read(4);
  const count = 1 << porder;
  const psize = n >> porder;
  if (psize < order || (n & (count - 1)) !== 0) throw new Error('flac-corrupt');
  for (let p = 0, at = order; p < count; p += 1) {
    const c = p === 0 ? psize - order : psize;
    const k = r.read(paramBits);
    if (k === escape) {
      const raw = r.read(5);
      if (raw === 0) out.fill(0, at, at + c);
      else for (let i = 0; i < c; i += 1) out[at + i] = r.readSigned(raw);
    } else {
      r.readRice(out, at, c, k);
    }
    at += c;
  }
}

function restoreFixed(s: Float64Array, n: number, order: number): void {
  switch (order) {
    case 0: return;
    case 1: for (let i = 1; i < n; i += 1) s[i] = s[i]! + s[i - 1]!; return;
    case 2: for (let i = 2; i < n; i += 1) s[i] = s[i]! + 2 * s[i - 1]! - s[i - 2]!; return;
    case 3: for (let i = 3; i < n; i += 1) s[i] = s[i]! + 3 * s[i - 1]! - 3 * s[i - 2]! + s[i - 3]!; return;
    default: for (let i = 4; i < n; i += 1) s[i] = s[i]! + 4 * s[i - 1]! - 6 * s[i - 2]! + 4 * s[i - 3]! - s[i - 4]!;
  }
}

function restoreLpc(s: Float64Array, n: number, coefs: Float64Array, shift: number): void {
  const order = coefs.length;
  const scale = 2 ** -shift;
  if (order > 12) {
    for (let i = order; i < n; i += 1) {
      let sum = 0;
      for (let j = 0; j < order; j += 1) sum += coefs[j]! * s[i - 1 - j]!;
      s[i] = s[i]! + Math.floor(sum * scale);
    }
    return;
  }
  /* Up to twelve taps in registers (unused ones zero); samples before the first are zero too. */
  const c = new Float64Array(12);
  c.set(coefs);
  const c0 = c[0]!, c1 = c[1]!, c2 = c[2]!, c3 = c[3]!, c4 = c[4]!, c5 = c[5]!, c6 = c[6]!, c7 = c[7]!, c8 = c[8]!, c9 = c[9]!, c10 = c[10]!, c11 = c[11]!;
  const at = (i: number) => (i >= 0 ? s[i]! : 0);
  let p1 = at(order - 1), p2 = at(order - 2), p3 = at(order - 3), p4 = at(order - 4), p5 = at(order - 5), p6 = at(order - 6);
  let p7 = at(order - 7), p8 = at(order - 8), p9 = at(order - 9), p10 = at(order - 10), p11 = at(order - 11), p12 = at(order - 12);
  for (let i = order; i < n; i += 1) {
    const sum = c0 * p1 + c1 * p2 + c2 * p3 + c3 * p4 + c4 * p5 + c5 * p6 + c6 * p7 + c7 * p8 + c8 * p9 + c9 * p10 + c10 * p11 + c11 * p12;
    const v = s[i]! + Math.floor(sum * scale);
    s[i] = v;
    p12 = p11; p11 = p10; p10 = p9; p9 = p8; p8 = p7; p7 = p6; p6 = p5; p5 = p4; p4 = p3; p3 = p2; p2 = p1; p1 = v;
  }
}

function readStreamInfo(bytes: Uint8Array): { info: StreamInfo; frames: number } {
  let p = 0;
  /* An ID3v2 tag in front (some taggers put one there). */
  if (bytes.length > 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    p = 10 + ((bytes[6]! & 0x7f) << 21 | (bytes[7]! & 0x7f) << 14 | (bytes[8]! & 0x7f) << 7 | (bytes[9]! & 0x7f));
  }
  if (bytes.length < p + 42 || bytes[p] !== 0x66 || bytes[p + 1] !== 0x4c || bytes[p + 2] !== 0x61 || bytes[p + 3] !== 0x43) throw new Error('flac-corrupt');
  p += 4;
  let info: StreamInfo | null = null;
  for (;;) {
    if (p + 4 > bytes.length) throw new Error('flac-corrupt');
    const last = (bytes[p]! & 0x80) !== 0;
    const type = bytes[p]! & 0x7f;
    const len = (bytes[p + 1]! << 16) | (bytes[p + 2]! << 8) | bytes[p + 3]!;
    p += 4;
    if (type === 0) {
      const r = new BitReader(bytes, p);
      r.read(16); r.read(16); r.read(24); r.read(24);
      const sr = r.read(20);
      const nch = r.read(3) + 1;
      const bps = r.read(5) + 1;
      const total = r.read(4) * 2 ** 32 + r.read(32);
      info = { sr, nch, bps, total };
    }
    p += len;
    if (last) break;
  }
  if (info === null) throw new Error('flac-corrupt');
  return { info, frames: p };
}

/** Any FLAC stream (fixed, LPC, verbatim, constant subframes; stereo decorrelation) → float channels. */
export function decodeFlac(bytes: Uint8Array): { readonly sr: number; readonly bits: number; readonly channels: Float32Array[] } {
  const { info, frames } = readStreamInfo(bytes);
  const { nch } = info;
  let cap = info.total > 0 ? info.total : 1 << 20;
  let channels = Array.from({ length: nch }, () => new Float32Array(cap));
  const blocks = Array.from({ length: Math.max(2, nch) }, () => new Float64Array(65536));
  let written = 0;
  let p = frames;
  const end = bytes.length;
  while (p + 4 <= end) {
    if (bytes[p] !== 0xff || (bytes[p + 1]! & 0xfe) !== 0xf8) { p += 1; continue; }
    const head = parseHeader(bytes, p, info);
    if (head === null) { p += 1; continue; }
    const { n, mode, bps, headerEnd } = head;
    /* A header that passed its CRC starts a frame: from here on damage is an error, not a reason to search on. */
    const fch = mode >= 8 ? 2 : mode + 1;
    if (fch !== nch) throw new Error('flac-corrupt');
    const r = new BitReader(bytes, headerEnd);
    for (let c = 0; c < fch; c += 1) {
      const extra = (mode === 8 && c === 1) || (mode === 9 && c === 0) || (mode === 10 && c === 1) ? 1 : 0;
      readSubframe(r, blocks[c]!, n, bps + extra);
    }
    r.alignByte();
    const footer = r.bytePos;
    if (footer + 2 > end || crc16(bytes, p, footer) !== ((bytes[footer]! << 8) | bytes[footer + 1]!)) throw new Error('flac-corrupt');
    p = footer + 2;
    if (mode >= 8) {
      const a = blocks[0]!, b = blocks[1]!;
      for (let i = 0; i < n; i += 1) {
        const x = a[i]!, y = b[i]!;
        if (mode === 8) { b[i] = x - y; }
        else if (mode === 9) { a[i] = x + y; }
        else {
          const m = x * 2 + (((y % 2) + 2) % 2);
          a[i] = (m + y) / 2;
          b[i] = (m - y) / 2;
        }
      }
    }
    if (written + n > cap) {
      cap = Math.max(cap * 2, written + n);
      channels = channels.map((ch) => { const next = new Float32Array(cap); next.set(ch.subarray(0, written)); return next; });
    }
    const scale = 1 / 2 ** (bps - 1);
    for (let c = 0; c < nch; c += 1) {
      const src = blocks[c]!, dst = channels[c]!;
      for (let i = 0; i < n; i += 1) dst[written + i] = src[i]! * scale;
    }
    written += n;
  }
  const length = info.total > 0 ? Math.min(info.total, written) : written;
  return { sr: info.sr, bits: info.bps, channels: channels.map((ch) => (ch.length === length ? ch : ch.slice(0, length))) };
}

/** A frame header at `p` (CRC-8 checked), or null. */
function parseHeader(bytes: Uint8Array, p: number, info: StreamInfo): { n: number; mode: number; bps: number; headerEnd: number } | null {
  const b2 = bytes[p + 2]!, b3 = bytes[p + 3]!;
  const sizeCode = b2 >> 4;
  const rateCode = b2 & 15;
  const mode = b3 >> 4;
  const bpsCode = (b3 >> 1) & 7;
  if (sizeCode === 0 || rateCode === 15 || mode > 10 || bpsCode === 3 || (b3 & 1) !== 0) return null;
  let q = p + 4;
  /* The coded number: a UTF-8-like sequence of 1–7 bytes. */
  const lead = bytes[q];
  if (lead === undefined) return null;
  let extra = 0;
  if (lead >= 0x80) {
    if (lead < 0xc0 || lead === 0xff) return null;
    extra = lead >= 0xfe ? 6 : lead >= 0xfc ? 5 : lead >= 0xf8 ? 4 : lead >= 0xf0 ? 3 : lead >= 0xe0 ? 2 : 1;
  }
  q += 1;
  for (let i = 0; i < extra; i += 1, q += 1) if (((bytes[q] ?? 0) & 0xc0) !== 0x80) return null;
  let n = SIZE_TABLE[sizeCode]!;
  if (sizeCode === 6) { n = (bytes[q] ?? 0) + 1; q += 1; }
  else if (sizeCode === 7) { n = (((bytes[q] ?? 0) << 8) | (bytes[q + 1] ?? 0)) + 1; q += 2; }
  if (rateCode === 12) q += 1;
  else if (rateCode === 13 || rateCode === 14) q += 2;
  if (q >= bytes.length || crc8(bytes, p, q) !== bytes[q]) return null;
  const bps = bpsCode === 0 ? info.bps : BPS_TABLE[bpsCode]!;
  if (n > 65536) return null;
  return { n, mode, bps, headerEnd: q + 1 };
}
