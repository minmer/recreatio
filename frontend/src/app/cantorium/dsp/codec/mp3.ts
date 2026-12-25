/**
 * 2026-12-25 — THE CANTORIUM'S MP3 WRITER: MPEG-1 Layer III (ISO/IEC 11172-3; the patents have expired), written from the
 * standard's description, not from any existing encoder. Constant bit rate (128/192/256/320 kbit/s) at 44.1 or 48 kHz, mono or
 * joint stereo (mid/side chosen per frame where it costs fewer perceptual bits). Per granule: the analysis of mp3analysis.ts,
 * a lowpass by bit rate, a simple masking model (band energies spread over the Bark scale with Schroeder's spreading function,
 * Johnston's tonality offsets from the spectral flatness, Terhardt's threshold in quiet), the bits of the frame shared among its
 * four granule-channels by perceptual entropy, and the loops of mp3quant.ts. No bit reservoir across frames
 * (main_data_begin = 0); long blocks only, so sharp attacks get pre-echo spread over up to one granule (≈ 12 ms); see the test
 * rows. The first frame is an "Info" frame in the layout of the LAME info tag with the encoder delay and the end padding, so
 * that decoders that read it (ffmpeg, browsers) return exactly the input's samples; others play one silent frame first.
 */
import { BitWriter } from './bits';
import { Mp3Analysis } from './mp3analysis';
import { GranuleCoder, newGranuleCode, writeMainGranule, writeSideGranule, type GranuleCode } from './mp3quant';
import { BITRATES, SFB_LONG } from './mp3tables';

/** Samples from the input to an ISO decoder's output (filterbank 481 + one granule of MDCT), measured. */
const DELAY = 1057;
/** The decoder delay that readers of the info tag add to its encoder delay field (529 by that tag's convention). */
const TAG_DECODER_DELAY = 529;
/** Σ xr² of a full-scale sine in one granule (measured) and the loudness taken for full scale. */
const FULL_SCALE_ENERGY = 1.1;
const FULL_SCALE_DB = 96;
const LOWPASS: Readonly<Record<number, number>> = { 128: 16500, 192: 19000, 256: 20000, 320: 20000 };

function bark(f: number): number {
  return 13 * Math.atan(0.00076 * f) + 3.5 * Math.atan((f / 7500) ** 2);
}

/** Terhardt's threshold in quiet (dB SPL). */
function quietDb(f: number): number {
  const k = Math.max(f, 20) / 1000;
  return 3.64 * k ** -0.8 - 6.5 * Math.exp(-0.6 * (k - 3.3) ** 2) + 1e-3 * k ** 4;
}

/** The masking model of one sample rate: allowed noise per scalefactor band of a granule. */
class Masking {
  private readonly sfb: readonly number[];
  private readonly spread = new Float64Array(22 * 22);
  private readonly z = new Float64Array(22);
  private readonly quiet = new Float64Array(22);
  /** Lines below the lowpass per band. */
  readonly width = new Float64Array(22);
  private readonly masker = new Float64Array(22);

  constructor(sr: number, sfb: readonly number[], cut: number) {
    this.sfb = sfb;
    const hz = sr / 1152;
    for (let j = 0; j < 22; j += 1) {
      const a = sfb[j]!, b = sfb[j + 1]!;
      this.z[j] = bark(((a + b) / 2) * hz);
      let q = Infinity;
      for (let i = a; i < b; i += 1) q = Math.min(q, quietDb((i + 0.5) * hz));
      this.quiet[j] = FULL_SCALE_ENERGY * 10 ** ((q - FULL_SCALE_DB) / 10);
      this.width[j] = Math.max(0, Math.min(b, cut) - a);
    }
    for (let i = 0; i < 22; i += 1) {
      for (let j = 0; j < 22; j += 1) {
        /* Schroeder's spreading function, dz = maskee − masker in Bark. */
        const dz = this.z[j]! - this.z[i]! + 0.474;
        const db = 15.81 + 7.5 * dz - 17.5 * Math.sqrt(1 + dz * dz);
        this.spread[i * 22 + j] = 10 ** (db / 10);
      }
    }
  }

  /** Band energies of `xr` into `en`. */
  energies(xr: Float64Array, en: Float64Array): void {
    const sfb = this.sfb;
    for (let j = 0; j < 22; j += 1) {
      let e = 0;
      for (let i = sfb[j]!; i < sfb[j + 1]!; i += 1) e += xr[i]! * xr[i]!;
      en[j] = e;
    }
  }

  /** Allowed noise per band of `xr` (band energies `en`) into `out`. */
  threshold(xr: Float64Array, en: Float64Array, out: Float64Array): void {
    const sfb = this.sfb, masker = this.masker;
    for (let j = 0; j < 22; j += 1) {
      const w = this.width[j]!;
      if (w === 0 || en[j]! <= 0) { masker[j] = 0; continue; }
      /* Spectral flatness → tonality α; offset α(14.5 + z) + (1 − α)·5.5 dB below the masker. */
      let logSum = 0;
      const a = sfb[j]!;
      for (let i = a; i < a + w; i += 1) logSum += Math.log(xr[i]! * xr[i]! + 1e-30);
      const mean = en[j]! / w;
      const flatDb = (10 / Math.LN10) * (logSum / w - Math.log(mean + 1e-30));
      const alpha = Math.min(1, Math.max(0, flatDb / -60));
      const offset = alpha * (14.5 + this.z[j]!) + (1 - alpha) * 5.5;
      masker[j] = en[j]! * 10 ** (-offset / 10);
    }
    for (let j = 0; j < 22; j += 1) {
      let t = 0;
      for (let i = 0; i < 22; i += 1) t += masker[i]! * this.spread[i * 22 + j]!;
      out[j] = Math.max(t, this.quiet[j]!, 1e-20);
    }
  }

  /** Perceptual entropy (bits) of band energies `en` against `allowed`. */
  entropy(en: Float64Array, allowed: Float64Array): number {
    let pe = 0;
    for (let j = 0; j < 22; j += 1) {
      const r = en[j]! / allowed[j]!;
      if (r > 1) pe += this.width[j]! * 0.5 * Math.log2(r);
    }
    return pe;
  }
}

/** CRC-16 (polynomial 0x8005, reflected, initial 0) as the info tag uses it. */
function crc16r(bytes: Uint8Array, from: number, to: number, crc = 0): number {
  for (let i = from; i < to; i += 1) {
    crc ^= bytes[i]!;
    for (let k = 0; k < 8; k += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
  }
  return crc;
}

/** The input as finite samples in [−1, 1] (copied only when needed). */
function clean(x: Float32Array): Float32Array {
  for (let i = 0; i < x.length; i += 1) {
    const v = x[i]!;
    if (!(v >= -1 && v <= 1)) return Float32Array.from(x, (s) => (s >= -1 && s <= 1 ? s : s > 1 ? 1 : s < -1 ? -1 : 0));
  }
  return x;
}

/**
 * Encode `channels` (one or two, equal lengths, samples in [−1, 1]) as an MPEG-1 Layer III stream at `kbps`. Throws
 * 'mp3-channels', 'mp3-lengths', 'mp3-rate' or 'mp3-bitrate'.
 */
export function encodeMp3(channels: readonly Float32Array[], sr: 44100 | 48000, kbps: 128 | 192 | 256 | 320): Uint8Array {
  const nch = channels.length;
  if (nch < 1 || nch > 2) throw new Error('mp3-channels');
  const n = channels[0]!.length;
  if (channels.some((c) => c.length !== n)) throw new Error('mp3-lengths');
  if (sr !== 44100 && sr !== 48000) throw new Error('mp3-rate');
  const brIndex = BITRATES.indexOf(kbps);
  if (!(kbps in LOWPASS) || brIndex < 0) throw new Error('mp3-bitrate');
  const sfb = SFB_LONG[sr]!;
  const cutHz = Math.min(LOWPASS[kbps]!, sr / 2);
  const cut = Math.min(576, Math.floor((cutHz / (sr / 2)) * 576));
  const masking = new Masking(sr, sfb, cut);
  const coder = new GranuleCoder(sfb);
  const analysis = channels.map((c) => new Mp3Analysis(clean(c)));
  /* At least two audio frames: readers check that a second frame follows the first. */
  const frames = Math.max(2, Math.ceil((n + DELAY) / 1152));
  const side = nch === 1 ? 17 : 32;
  const srIndex = sr === 44100 ? 0 : 1;
  const mode = nch === 1 ? 3 : 1;
  const slot = 144000 * kbps;
  const base = Math.floor(slot / sr), frac = slot % sr;

  const units = nch * 2;
  const xr = Array.from({ length: units }, () => new Float64Array(576));
  const en = Array.from({ length: units }, () => new Float64Array(22));
  const allowed = Array.from({ length: units }, () => new Float64Array(22));
  const enMs = [new Float64Array(22), new Float64Array(22)];
  const tmin = [new Float64Array(22), new Float64Array(22)];
  const codes: GranuleCode[] = Array.from({ length: units }, () => newGranuleCode());
  const pe = new Float64Array(units);
  const order = Array.from({ length: units }, (_, u) => u);

  /* Frame sizes first: the output is allocated once. */
  const sizes = new Int32Array(frames);
  let acc = 0, total = 0;
  for (let f = 0; f < frames; f += 1) {
    acc += frac;
    const pad = acc >= sr ? 1 : 0;
    if (pad) acc -= sr;
    sizes[f] = base + pad;
    total += base + pad;
  }
  const info = base;
  const w = new BitWriter(total + 64);

  for (let f = 0; f < frames; f += 1) {
    const bytes = sizes[f]!;
    const start = w.byteLength;
    /* Spectra: unit u = granule · nch + channel. */
    for (let gr = 0; gr < 2; gr += 1) {
      for (let ch = 0; ch < nch; ch += 1) {
        const x = xr[gr * nch + ch]!;
        analysis[ch]!.granule(2 * f + gr, x);
        x.fill(0, cut);
      }
    }
    let ms = false;
    for (let u = 0; u < units; u += 1) {
      masking.energies(xr[u]!, en[u]!);
      masking.threshold(xr[u]!, en[u]!, allowed[u]!);
    }
    if (nch === 2) {
      /* Mid/side where the two granules need fewer perceptual bits that way (noise kept under the lower of L and R). */
      let peLr = 0, peMs = 0;
      for (let gr = 0; gr < 2; gr += 1) {
        const l = xr[gr * 2]!, r = xr[gr * 2 + 1]!, aL = allowed[gr * 2]!, aR = allowed[gr * 2 + 1]!, t = tmin[gr]!;
        for (let j = 0; j < 22; j += 1) t[j] = Math.min(aL[j]!, aR[j]!);
        peLr += masking.entropy(en[gr * 2]!, aL) + masking.entropy(en[gr * 2 + 1]!, aR);
        const em = enMs[0]!, es = enMs[1]!;
        for (let j = 0; j < 22; j += 1) {
          let sm = 0, ss = 0;
          for (let i = sfb[j]!; i < sfb[j + 1]!; i += 1) {
            const m = l[i]! + r[i]!, s = l[i]! - r[i]!;
            sm += m * m;
            ss += s * s;
          }
          em[j] = 0.5 * sm;
          es[j] = 0.5 * ss;
        }
        peMs += masking.entropy(em, t) + masking.entropy(es, t);
      }
      ms = peMs < peLr;
      if (ms) {
        for (let gr = 0; gr < 2; gr += 1) {
          const l = xr[gr * 2]!, r = xr[gr * 2 + 1]!;
          for (let i = 0; i < cut; i += 1) {
            const a = l[i]!, b = r[i]!;
            l[i] = (a + b) * Math.SQRT1_2;
            r[i] = (a - b) * Math.SQRT1_2;
          }
          allowed[gr * 2]!.set(tmin[gr]!);
          allowed[gr * 2 + 1]!.set(tmin[gr]!);
          masking.energies(l, en[gr * 2]!);
          masking.energies(r, en[gr * 2 + 1]!);
        }
      }
    }
    /* Bits shared by perceptual entropy; units that need less are coded first and leave their rest to the others. */
    let peRest = 0;
    for (let u = 0; u < units; u += 1) {
      pe[u] = masking.entropy(en[u]!, allowed[u]!) + 20;
      peRest += pe[u]!;
    }
    order.sort((a, b) => pe[a]! - pe[b]!);
    let remaining = (bytes - 4 - side) * 8;
    for (const u of order) {
      const budget = Math.min(4095, Math.floor((remaining * pe[u]!) / peRest));
      coder.code(xr[u]!, allowed[u]!, budget, codes[u]!);
      remaining -= codes[u]!.part2 + codes[u]!.part3;
      peRest -= pe[u]!;
    }
    /* Header, side information, main data, zero fill. */
    const header = (0xfffb << 16) | (brIndex << 12) | (srIndex << 10) | ((bytes - base) << 9) | (mode << 6) | ((ms ? 2 : 0) << 4);
    w.write(header >>> 0, 32);
    w.write(0, 9);
    w.write(0, nch === 1 ? 5 : 3);
    w.write(0, 4 * nch);
    for (let u = 0; u < units; u += 1) writeSideGranule(w, codes[u]!);
    for (let u = 0; u < units; u += 1) writeMainGranule(w, codes[u]!, sfb);
    const used = w.bitLength - start * 8;
    if (used > bytes * 8) throw new Error('mp3-internal');
    let rest = bytes * 8 - used;
    while (rest > 0) { const k = Math.min(24, rest); w.write(0, k); rest -= k; }
  }

  const audio = w.bytes();
  const out = new Uint8Array(info + audio.length);
  out.set(audio, info);
  writeInfoFrame(out, { info, side, brIndex, srIndex, mode, frames, total: out.length, kbps, sr, cutHz, nch, endPad: frames * 1152 - (DELAY - TAG_DECODER_DELAY) - n });
  return out;
}

/** The "Info" frame (Xing layout for constant bit rate) with the info-tag fields: frames, bytes, TOC, delays, CRCs. */
function writeInfoFrame(out: Uint8Array, o: {
  info: number; side: number; brIndex: number; srIndex: number; mode: number; frames: number; total: number;
  kbps: number; sr: number; cutHz: number; nch: number; endPad: number;
}): void {
  const header = ((0xfffb << 16) | (o.brIndex << 12) | (o.srIndex << 10) | (o.mode << 6)) >>> 0;
  const be32 = (at: number, v: number): void => {
    out[at] = (v >>> 24) & 255; out[at + 1] = (v >>> 16) & 255; out[at + 2] = (v >>> 8) & 255; out[at + 3] = v & 255;
  };
  out.fill(0, 0, o.info);
  be32(0, header);
  const x = 4 + o.side;
  out.set([0x49, 0x6e, 0x66, 0x6f], x); // "Info"
  be32(x + 4, 0x0f); // frames, bytes, TOC, quality
  be32(x + 8, o.frames);
  be32(x + 12, o.total);
  for (let i = 0; i < 100; i += 1) out[x + 16 + i] = Math.floor((i * 256) / 100);
  be32(x + 116, 0);
  /* Info tag: 4-byte signature that readers look for, version blank. */
  const t = x + 120;
  out.set([0x4c, 0x41, 0x4d, 0x45, 0x20, 0x20, 0x20, 0x20, 0x20], t);
  out[t + 9] = 0x01; // revision 0, constant bit rate
  out[t + 10] = Math.min(255, Math.round(o.cutHz / 100));
  out[t + 20] = Math.min(255, o.kbps);
  const delays = ((DELAY - TAG_DECODER_DELAY) << 12) | (o.endPad & 4095);
  out[t + 21] = (delays >>> 16) & 255; out[t + 22] = (delays >>> 8) & 255; out[t + 23] = delays & 255;
  out[t + 24] = ((o.sr === 44100 ? 1 : 2) << 6) | ((o.nch === 1 ? 0 : 3) << 2);
  be32(t + 28, o.total);
  const music = crc16r(out, o.info, out.length);
  out[t + 32] = (music >>> 8) & 255; out[t + 33] = music & 255;
  const tag = crc16r(out, 0, t + 34);
  out[t + 34] = (tag >>> 8) & 255; out[t + 35] = tag & 255;
}
