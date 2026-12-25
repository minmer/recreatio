/**
 * 2026-12-25 — WAV for the Cantorium: the export writer (16-bit PCM with TPDF dither, 24-bit PCM, 32-bit float) and a reader for
 * what people bring (PCM 8/16/24/32, float 32/64, WAVE_FORMAT_EXTENSIBLE, odd chunk sizes with their pad byte, LIST/bext/JUNK
 * and other chunks skipped, a data size that runs past the end clamped to the file). Written from the RIFF/WAVE description
 * (Microsoft "Multimedia Programming Interface and Data Specifications 1.0" and the WAVEFORMATEXTENSIBLE note). Pure.
 */
import { toIntegers, type Dither } from './pcm';

const FORMAT_PCM = 1;
const FORMAT_FLOAT = 3;
const FORMAT_EXTENSIBLE = 0xfffe;

/** Interleaved WAV bytes of the channels (equal lengths). `pcm16` is dithered unless the signal is already 16-bit. */
export function encodeWav(channels: readonly Float32Array[], sr: number, format: 'pcm16' | 'pcm24' | 'float32', options: { readonly dither?: Dither } = {}): Uint8Array {
  const nch = channels.length;
  if (nch < 1 || nch > 18) throw new Error('wav-channels');
  const frames = channels[0]!.length;
  for (const ch of channels) if (ch.length !== frames) throw new Error('wav-lengths');
  const bytesPer = format === 'pcm16' ? 2 : format === 'pcm24' ? 3 : 4;
  const dataBytes = frames * nch * bytesPer;
  if (dataBytes > 0xffffffff - 100) throw new Error('wav-too-large');
  const extensible = nch > 2;
  const isFloat = format === 'float32';
  const fmtSize = extensible ? 40 : isFloat ? 18 : 16;
  const factSize = isFloat ? 12 : 0;
  const total = 12 + 8 + fmtSize + factSize + 8 + dataBytes + (dataBytes & 1);
  const out = new Uint8Array(total);
  const v = new DataView(out.buffer);
  let p = 0;
  const tag = (s: string) => { for (let i = 0; i < 4; i += 1) out[p++] = s.charCodeAt(i); };
  const u32 = (x: number) => { v.setUint32(p, x, true); p += 4; };
  const u16 = (x: number) => { v.setUint16(p, x, true); p += 2; };
  tag('RIFF'); u32(total - 8); tag('WAVE');
  tag('fmt '); u32(fmtSize);
  u16(extensible ? FORMAT_EXTENSIBLE : isFloat ? FORMAT_FLOAT : FORMAT_PCM);
  u16(nch); u32(sr); u32(sr * nch * bytesPer); u16(nch * bytesPer); u16(bytesPer * 8);
  if (extensible) {
    u16(22); u16(bytesPer * 8);
    /* Speaker positions for the usual layouts, none beyond. */
    u32(nch === 4 ? 0x33 : nch === 6 ? 0x3f : nch === 8 ? 0x63f : 0);
    /* KSDATAFORMAT_SUBTYPE_PCM / _IEEE_FLOAT: {0000000x-0000-0010-8000-00aa00389b71}. */
    u16(isFloat ? FORMAT_FLOAT : FORMAT_PCM); u16(0); u16(0); u16(0x10);
    for (const b of [0x80, 0x00, 0x00, 0xaa, 0x00, 0x38, 0x9b, 0x71]) out[p++] = b;
  } else if (isFloat) {
    u16(0);
  }
  if (isFloat) { tag('fact'); u32(4); u32(frames); }
  tag('data'); u32(dataBytes);
  if (isFloat) {
    for (let i = 0; i < frames; i += 1) {
      for (let c = 0; c < nch; c += 1) {
        const x = channels[c]![i]!;
        v.setFloat32(p, x !== x ? 0 : x, true);
        p += 4;
      }
    }
  } else {
    const ints = toIntegers(channels, bytesPer * 8, options.dither ?? 'auto');
    for (let i = 0; i < frames; i += 1) {
      for (let c = 0; c < nch; c += 1) {
        const s = ints[c]![i]!;
        out[p] = s & 0xff;
        out[p + 1] = (s >> 8) & 0xff;
        if (bytesPer === 3) out[p + 2] = (s >> 16) & 0xff;
        p += bytesPer;
      }
    }
  }
  return out;
}

/** The channels of a WAV file as floats (−1..1 for PCM), its rate and its sample width. */
export function decodeWav(bytes: Uint8Array): { readonly sr: number; readonly channels: Float32Array[]; readonly bits: number; readonly float: boolean } {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const str = (at: number) => String.fromCharCode(bytes[at]!, bytes[at + 1]!, bytes[at + 2]!, bytes[at + 3]!);
  if (bytes.length < 12 || str(0) !== 'RIFF' || str(8) !== 'WAVE') throw new Error('wav-invalid');
  let p = 12;
  let fmt: { tag: number; nch: number; sr: number; align: number; bits: number } | null = null;
  let data: { from: number; size: number } | null = null;
  while (p + 8 <= bytes.length) {
    const id = str(p);
    const size = v.getUint32(p + 4, true);
    const body = p + 8;
    if (id === 'fmt ') {
      if (size < 16) throw new Error('wav-invalid');
      let tag = v.getUint16(body, true);
      const nch = v.getUint16(body + 2, true);
      const sr = v.getUint32(body + 4, true);
      const align = v.getUint16(body + 12, true);
      /* The container width; fewer valid bits (EXTENSIBLE) sit left-justified in it, so full scale stays the same. */
      const bits = v.getUint16(body + 14, true);
      if (tag === FORMAT_EXTENSIBLE && size >= 40) tag = v.getUint16(body + 24, true);
      fmt = { tag, nch, sr, align, bits };
    } else if (id === 'data') {
      /* Streaming writers leave 0 or 0xFFFFFFFF: take what the file has. */
      const avail = bytes.length - body;
      data = { from: body, size: size === 0 || size > avail ? avail : size };
      if (fmt !== null) break;
    }
    p = body + size + (size & 1);
    if (size > bytes.length) break;
  }
  if (fmt === null || data === null) throw new Error('wav-invalid');
  const { tag, nch, sr, bits } = fmt;
  if (nch < 1) throw new Error('wav-invalid');
  const isFloat = tag === FORMAT_FLOAT;
  if (!isFloat && tag !== FORMAT_PCM) throw new Error('wav-unsupported');
  const width = Math.ceil(bits / 8);
  if (isFloat ? width !== 4 && width !== 8 : width < 1 || width > 4) throw new Error('wav-unsupported');
  const align = fmt.align >= width * nch ? fmt.align : width * nch;
  const frames = Math.floor(data.size / align);
  const channels = Array.from({ length: nch }, () => new Float32Array(frames));
  let at = data.from;
  for (let i = 0; i < frames; i += 1, at += align) {
    for (let c = 0; c < nch; c += 1) {
      const q = at + c * width;
      let x: number;
      if (isFloat) x = width === 4 ? v.getFloat32(q, true) : v.getFloat64(q, true);
      else if (width === 1) x = (bytes[q]! - 128) / 128;
      else if (width === 2) x = v.getInt16(q, true) / 32768;
      else if (width === 3) x = (((bytes[q]! | (bytes[q + 1]! << 8) | (bytes[q + 2]! << 16)) << 8) >> 8) / 8388608;
      else x = v.getInt32(q, true) / 2147483648;
      channels[c]![i] = x;
    }
  }
  return { sr, channels, bits: isFloat ? width * 8 : bits, float: isFloat };
}
