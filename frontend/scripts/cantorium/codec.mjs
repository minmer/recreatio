/**
 * 2026-12-25 — CANTORIUM CHECKS, area "codec": FLAC (bit-exact round trips of 16/24-bit integer signals, MD5, compression,
 * speed, and both directions against ffmpeg when it is installed), WAV (all three export formats, foreign layouts), MP3 (decoded
 * by ffmpeg: no errors, SNR, duration, speed) and the latency / drift / bleed tools on synthetic loopbacks.
 * ffmpeg is a test tool only: `FFMPEG` in the environment, `C:\Program Files\ffmpeg\bin\ffmpeg.exe`, or `ffmpeg` on PATH;
 * without it those rows are measured as skipped (ok: null).
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const A = 'codec';

/** The ffmpeg executable, or null. */
export function findFfmpeg() {
  const candidates = [process.env.FFMPEG, 'C:\\Program Files\\ffmpeg\\bin\\ffmpeg.exe', 'ffmpeg'].filter(Boolean);
  for (const c of candidates) {
    if (c !== 'ffmpeg' && !existsSync(c)) continue;
    const r = spawnSync(c, ['-version'], { encoding: 'utf8' });
    if (r.status === 0) return c;
  }
  return null;
}

/** Run ffmpeg quietly; returns { ok, err }. */
export function ffmpeg(exe, args) {
  const r = spawnSync(exe, ['-hide_banner', '-nostdin', '-y', '-v', 'error', ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
  return { ok: r.status === 0, err: (r.stderr ?? '').trim() };
}

/** A seeded uniform generator. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer test signals (Int32Array per channel) of `bits`. */
function intSignals(m, bits, sr) {
  const full = 2 ** (bits - 1);
  const r = seeded(bits * 7 + 1);
  const len = 48000 * 2 + 1234;
  const voice = m.synthVoice([
    { midi: 57, start: 0.1, end: 0.7, vowel: 'a' }, { midi: 60, start: 0.72, end: 1.3, vowel: 'o', consonant: 'l' },
    { midi: 64, start: 1.45, end: 2.0, vowel: 'e', consonant: 's' }
  ], { sr, vibrato: { rate: 5.5, extent: 50 }, seed: 3, levelDb: -12, noiseDb: -70 }).audio;
  const q = (x) => Math.max(-full, Math.min(full - 1, Math.round(x * full)));
  const mk = (fn, n = len) => { const a = new Int32Array(n); for (let i = 0; i < n; i += 1) a[i] = fn(i); return a; };
  const v = mk((i) => q(voice[i] ?? 0), voice.length);
  return [
    { name: 'silence, stereo', ch: [mk(() => 0), mk(() => 0)] },
    { name: 'full-scale noise, stereo', ch: [mk(() => Math.floor(r() * 2 * full) - full), mk(() => Math.floor(r() * 2 * full) - full)] },
    { name: 'sine 997 Hz −1 dBFS, mono', ch: [mk((i) => q(0.89 * Math.sin((2 * Math.PI * 997 * i) / sr)))] },
    { name: 'synthVoice, mono', ch: [v] },
    { name: 'synthVoice, stereo (R = 0.7·L late)', ch: [v, mk((i) => (i >= 37 ? Math.round(v[i - 37] * 0.7) : 0), v.length)] },
    { name: 'extremes ±full scale, mono', ch: [mk((i) => (i % 3 === 0 ? full - 1 : i % 3 === 1 ? -full : 0), 9000)] },
    { name: 'short (1, 5, 17 samples) stereo', ch: [mk((i) => i * 1000 - 3, 17), mk((i) => -i * 999, 17)], parts: [1, 5, 17] },
    { name: 'six channels, mixed content', ch: [0, 1, 2, 3, 4, 5].map((c) => mk((i) => (c === 0 ? 0 : c === 1 ? v[i % v.length] : Math.floor(r() * 512) - 256 + c), 10000)) }
  ];
}

const toFloat = (ints, bits) => ints.map((a) => { const f = new Float32Array(a.length); const s = 2 ** (bits - 1); for (let i = 0; i < a.length; i += 1) f[i] = a[i] / s; return f; });

/** Count samples that differ after scaling the decoded floats back to integers. */
function mismatches(ints, chans, bits) {
  if (chans.length !== ints.length) return Infinity;
  const s = 2 ** (bits - 1);
  let bad = 0;
  for (let c = 0; c < ints.length; c += 1) {
    if (chans[c].length !== ints[c].length) return Infinity;
    for (let i = 0; i < ints[c].length; i += 1) if (Math.round(chans[c][i] * s) !== ints[c][i]) bad += 1;
  }
  return bad;
}

/** MD5 of interleaved little-endian samples (the STREAMINFO signature) with node's crypto. */
function md5Of(ints, bits) {
  const bytes = bits / 8;
  const n = ints[0].length;
  const buf = Buffer.alloc(n * ints.length * bytes);
  let p = 0;
  for (let i = 0; i < n; i += 1) for (const ch of ints) { const v = ch[i]; buf[p] = v & 255; buf[p + 1] = (v >> 8) & 255; if (bytes === 3) buf[p + 2] = (v >> 16) & 255; p += bytes; }
  return createHash('md5').update(buf).digest('hex');
}

/** The STREAMINFO MD5 of a FLAC file (hex), assuming STREAMINFO is the first block. */
const streamInfoMd5 = (bytes) => Buffer.from(bytes.subarray(8 + 18, 8 + 34)).toString('hex');

/** Read raw little-endian signed 32-bit interleaved samples into integer channels of `bits`. */
function readS32(buf, nch, bits) {
  const n = Math.floor(buf.length / 4 / nch);
  const out = Array.from({ length: nch }, () => new Int32Array(n));
  const shift = 32 - bits;
  for (let i = 0; i < n; i += 1) for (let c = 0; c < nch; c += 1) out[c][i] = buf.readInt32LE((i * nch + c) * 4) >> shift;
  return out;
}

const sameInts = (a, b) => a.length === b.length && a.every((ch, c) => ch.length === b[c].length && ch.every((v, i) => v === b[c][i]));

async function runFlac(kit, m, exe, dir) {
  const rows = [];
  const sr = 48000;
  for (const bits of [16, 24]) {
    let worst = 0, md5Bad = 0, cases = 0;
    for (const sig of intSignals(m, bits, sr)) {
      const parts = sig.parts ?? [sig.ch[0].length];
      for (const len of parts) {
        const ints = sig.ch.map((a) => a.subarray(0, len));
        const bytes = m.encodeFlac(toFloat(ints, bits), sr, bits);
        const back = m.decodeFlac(bytes);
        const bad = back.sr === sr && back.bits === bits ? mismatches(ints, back.channels, bits) : Infinity;
        if (bad > 0) console.log(`  flac ${bits}: ${sig.name} (${len}): ${bad} samples differ`);
        worst = Math.max(worst, bad);
        if (streamInfoMd5(bytes) !== md5Of(ints, bits)) md5Bad += 1;
        cases += 1;
      }
    }
    rows.push(kit.row(A, `FLAC ${bits}-bit round trip: differing samples (${cases} signals)`, worst, '', '0', worst === 0));
    rows.push(kit.row(A, `FLAC ${bits}-bit STREAMINFO MD5 wrong`, md5Bad, '', '0', md5Bad === 0));
  }

  /* Compression on a sung signal and speed on three minutes. */
  const voice = m.synthVoice(Array.from({ length: 24 }, (_, i) => ({ midi: [57, 60, 62, 64, 65, 64, 62, 60][i % 8], start: 0.2 + i * 1.2, end: 1.25 + i * 1.2, vowel: ['a', 'o', 'e', 'u'][i % 4], consonant: i % 3 === 0 ? 's' : undefined })),
    { sr, vibrato: { rate: 5.5, extent: 45 }, driftRange: 10, seed: 5, levelDb: -14, noiseDb: -66, breathGap: 0.3 }).audio;
  const f24 = m.encodeFlac([voice], sr, 24);
  const f16 = m.encodeFlac([voice], sr, 16);
  rows.push(kit.row(A, 'FLAC size / PCM size, synthVoice 24-bit mono (−66 dBFS floor)', f24.length / (voice.length * 3), '', 'written', null));
  rows.push(kit.row(A, 'FLAC size / PCM size, synthVoice 16-bit mono (dithered)', f16.length / (voice.length * 2), '', 'written', null));
  rows.push(kit.row(A, 'FLAC MB per minute, 48 kHz 24-bit mono synthVoice', f24.length / 1e6 / (voice.length / sr / 60), 'MB', 'written (WAV: 8.64)', null));
  const long = new Float32Array(sr * 180);
  for (let i = 0; i < long.length; i += 1) long[i] = voice[i % voice.length] * (0.8 + 0.2 * Math.sin(i / 300000));
  /* Best of three: the machine is shared, the budget is about the code. */
  const best = async (fn) => { let b = null; for (let k = 0; k < 3; k += 1) { const t = await kit.timed(fn); if (b === null || t.ms < b.ms) b = t; } return b; };
  const enc = await best(() => m.encodeFlac([long], sr, 24));
  const dec = await best(() => m.decodeFlac(enc.value));
  const longBad = mismatches([Int32Array.from(long, (x) => Math.max(-8388608, Math.min(8388607, Math.round(x * 8388608))))], dec.value.channels, 24);
  rows.push(kit.row(A, 'FLAC encode, 3 min mono 48 kHz 24-bit (best of 3)', enc.ms / 1000, 's', '≤ 2', enc.ms <= 2000));
  rows.push(kit.row(A, 'FLAC decode, 3 min mono 48 kHz 24-bit (best of 3)', dec.ms / 1000, 's', '≤ 1', dec.ms <= 1000));
  rows.push(kit.row(A, 'FLAC 3 min round trip: differing samples', longBad, '', '0', longBad === 0));

  /* ffmpeg in both directions. */
  if (exe === null) {
    rows.push(kit.row(A, 'ffmpeg decodes our FLAC bit-exact', 'skipped (no ffmpeg)', '', '', null));
    rows.push(kit.row(A, 'our decoder reads ffmpeg FLAC bit-exact', 'skipped (no ffmpeg)', '', '', null));
    return rows;
  }
  let theirsBad = 0, theirsErr = 0, theirsCases = 0, oursBad = 0, oursErr = 0, oursCases = 0, md5Theirs = 0;
  const variants = [['-compression_level', '0'], ['-compression_level', '5'], ['-compression_level', '8', '-exact_rice_parameters', '1'],
    ['-compression_level', '12', '-lpc_type', 'cholesky', '-lpc_passes', '2'], ['-compression_level', '8', '-ch_mode', 'mid_side', '-frame_size', '1152'],
    ['-compression_level', '8', '-ch_mode', 'left_side', '-multi_dim_quant', '1'], ['-compression_level', '8', '-ch_mode', 'right_side']];
  for (const bits of [16, 24]) {
    for (const sig of intSignals(m, bits, sr)) {
      if (sig.parts !== undefined) continue;
      const ints = sig.ch;
      const nch = ints.length;
      /* Ours → ffmpeg. */
      const mine = join(dir, `mine${bits}.flac`), raw = join(dir, 'out.raw');
      writeFileSync(mine, m.encodeFlac(toFloat(ints, bits), sr, bits));
      const d = ffmpeg(exe, ['-err_detect', 'crccheck+bitstream+buffer+explode', '-i', mine, '-f', 's32le', '-c:a', 'pcm_s32le', raw]);
      oursCases += 1;
      if (!d.ok || d.err !== '') { oursErr += 1; console.log(`  ffmpeg on ours (${bits}, ${sig.name}): ${d.err}`); }
      else if (!sameInts(readS32(readFileSync(raw), nch, bits), ints)) { oursBad += 1; console.log(`  ffmpeg on ours differs (${bits}, ${sig.name})`); }
      /* ffmpeg → ours. */
      const wav = join(dir, `in${bits}.wav`);
      writeFileSync(wav, m.encodeWav(toFloat(ints, bits), sr, bits === 16 ? 'pcm16' : 'pcm24'));
      for (const v of nch <= 2 ? variants : variants.slice(0, 2)) {
        if (nch !== 2 && v.includes('-ch_mode')) continue;
        const theirs = join(dir, `theirs${bits}.flac`);
        const e = ffmpeg(exe, ['-i', wav, '-c:a', 'flac', ...(bits === 24 ? ['-sample_fmt', 's32'] : []), ...v, theirs]);
        if (!e.ok) { theirsErr += 1; console.log(`  ffmpeg encode failed: ${e.err}`); continue; }
        theirsCases += 1;
        const tb = readFileSync(theirs);
        try {
          const back = m.decodeFlac(new Uint8Array(tb.buffer, tb.byteOffset, tb.length));
          const bad = back.bits === bits ? mismatches(ints, back.channels, bits) : Infinity;
          if (bad > 0) { theirsBad += 1; console.log(`  ours on ffmpeg ${bits} ${sig.name} ${v.join(' ')}: ${bad} differ`); }
        } catch (err) { theirsErr += 1; console.log(`  ours on ffmpeg ${bits} ${sig.name} ${v.join(' ')}: ${err.message}`); }
        if (streamInfoMd5(tb) !== md5Of(ints, bits)) md5Theirs += 1;
      }
    }
  }
  rows.push(kit.row(A, `ffmpeg decodes our FLAC (strict CRC): errors / differing files of ${oursCases}`, `${oursErr} / ${oursBad}`, '', '0 / 0', oursErr === 0 && oursBad === 0));
  rows.push(kit.row(A, `our decoder on ffmpeg FLAC (7 settings): errors / differing of ${theirsCases}`, `${theirsErr} / ${theirsBad}`, '', '0 / 0', theirsErr === 0 && theirsBad === 0));
  rows.push(kit.row(A, 'ffmpeg STREAMINFO MD5 ≠ ours (same samples)', md5Theirs, '', '0', md5Theirs === 0));
  return rows;
}

/** A hand-made WAV: 24-bit EXTENSIBLE stereo with an odd LIST chunk (pad byte), a bext chunk and JUNK before the data. */
function oddWav(ints) {
  const n = ints[0].length;
  const parts = [];
  const chunk = (id, body) => { const h = Buffer.alloc(8); h.write(id, 0, 'latin1'); h.writeUInt32LE(body.length, 4); parts.push(h, body); if (body.length & 1) parts.push(Buffer.alloc(1)); };
  const fmt = Buffer.alloc(40);
  fmt.writeUInt16LE(0xfffe, 0); fmt.writeUInt16LE(2, 2); fmt.writeUInt32LE(44100, 4); fmt.writeUInt32LE(44100 * 6, 8); fmt.writeUInt16LE(6, 12); fmt.writeUInt16LE(24, 14);
  fmt.writeUInt16LE(22, 16); fmt.writeUInt16LE(24, 18); fmt.writeUInt32LE(3, 20); fmt.writeUInt16LE(1, 24); fmt.writeUInt16LE(0x10, 28);
  Buffer.from([0x80, 0, 0, 0xaa, 0, 0x38, 0x9b, 0x71]).copy(fmt, 32);
  chunk('LIST', Buffer.from('INFOINAM\x05\x00\x00\x00take\x00', 'latin1'));
  chunk('fmt ', fmt);
  chunk('bext', Buffer.alloc(603, 7));
  chunk('JUNK', Buffer.alloc(27));
  const data = Buffer.alloc(n * 6);
  for (let i = 0; i < n; i += 1) for (let c = 0; c < 2; c += 1) data.writeIntLE(ints[c][i], (i * 2 + c) * 3, 3);
  chunk('data', data);
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(12); head.write('RIFF', 0, 'latin1'); head.writeUInt32LE(body.length + 4, 4); head.write('WAVE', 8, 'latin1');
  const all = Buffer.concat([head, body]);
  return new Uint8Array(all.buffer, all.byteOffset, all.length);
}

async function runWav(kit, m, exe, dir) {
  const rows = [];
  const sr = 48000;
  const r = seeded(11);
  const n = 30000;
  const x = [new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i += 1) { x[0][i] = 0.6 * Math.sin(i * 0.0371) + 0.2 * (r() - 0.5); x[1][i] = 0.999 * Math.sin(i * 0.013) * (i % 7 === 0 ? -1 : 1); }
  const err = (a, b, scale) => { let worst = 0, sq = 0, c = 0; for (let k = 0; k < a.length; k += 1) for (let i = 0; i < a[k].length; i += 1) { const e = Math.abs(a[k][i] - b[k][i]) * scale; worst = Math.max(worst, e); sq += e * e; c += 1; } return { worst, rms: Math.sqrt(sq / c) }; };
  const f32 = m.decodeWav(m.encodeWav(x, sr, 'float32'));
  const fe = err(x, f32.channels, 1);
  rows.push(kit.row(A, 'WAV float32 round trip: largest difference', fe.worst, '', '0 (exact)', fe.worst === 0 && f32.sr === sr));
  const p24 = m.decodeWav(m.encodeWav(x, sr, 'pcm24'));
  const e24 = err(x, p24.channels, 2 ** 23);
  rows.push(kit.row(A, 'WAV pcm24 round trip: largest error', e24.worst, 'LSB', '≤ 1', e24.worst <= 1));
  const p16 = m.decodeWav(m.encodeWav(x, sr, 'pcm16', { dither: false }));
  const e16 = err(x, p16.channels, 2 ** 15);
  rows.push(kit.row(A, 'WAV pcm16 round trip without dither: largest error', e16.worst, 'LSB', '≤ 1', e16.worst <= 1));
  const d16 = m.decodeWav(m.encodeWav(x, sr, 'pcm16'));
  const ed = err(x, d16.channels, 2 ** 15);
  rows.push(kit.row(A, 'WAV pcm16 with TPDF dither: RMS error (TPDF + rounding ≈ 0.5)', ed.rms, 'LSB', '0.4 … 0.6', ed.rms > 0.4 && ed.rms < 0.6));
  rows.push(kit.row(A, 'WAV pcm16 with TPDF dither: largest error (bound 1.5)', ed.worst, 'LSB', '< 1.5', ed.worst < 1.5));
  const grid = d16.channels;
  const again = m.decodeWav(m.encodeWav(grid, sr, 'pcm16'));
  const ge = err(grid, again.channels, 2 ** 15);
  rows.push(kit.row(A, 'WAV pcm16 of a 16-bit signal: bit-exact (no second dither)', ge.worst, 'LSB', '0', ge.worst === 0));
  /* Foreign layouts. */
  const ints = [Int32Array.from({ length: 5001 }, (_, i) => Math.round(Math.sin(i / 9) * 8000000)), Int32Array.from({ length: 5001 }, (_, i) => (i * 7919) % 8388607 - 4194303)];
  const odd = m.decodeWav(oddWav(ints));
  const oddBad = odd.sr === 44100 ? mismatches(ints, odd.channels, 24) : Infinity;
  rows.push(kit.row(A, 'WAV EXTENSIBLE 24-bit with odd LIST, bext, JUNK: differing samples', oddBad, '', '0', oddBad === 0));
  if (exe === null) { rows.push(kit.row(A, 'WAV from ffmpeg (u8, s16, s24, s32, f32, f64, 6 ch)', 'skipped (no ffmpeg)', '', '', null)); return rows; }
  const src = join(dir, 'src.wav');
  writeFileSync(src, m.encodeWav(x, sr, 'float32'));
  let worstFfmpeg = 0;
  const codecs = [['pcm_u8', 2 ** -7], ['pcm_s16le', 2 ** -15], ['pcm_s24le', 2 ** -23], ['pcm_s32le', 2 ** -31], ['pcm_f32le', 0], ['pcm_f64le', 0]];
  let fails = 0;
  for (const [codec, step] of codecs) {
    for (const extra of [[], ['-ac', '6']]) {
      const out = join(dir, `${codec}.wav`);
      const e = ffmpeg(exe, ['-i', src, ...extra, '-c:a', codec, out]);
      if (!e.ok) { fails += 1; continue; }
      const b = readFileSync(out);
      const w = m.decodeWav(new Uint8Array(b.buffer, b.byteOffset, b.length));
      if (w.channels.length !== (extra.length > 0 ? 6 : 2) || w.channels[0].length !== n) { fails += 1; console.log(`  wav ${codec} ${extra}: ${w.channels.length} ch, ${w.channels[0].length}`); continue; }
      if (extra.length === 0) {
        const e2 = err(x, w.channels, 1);
        /* ffmpeg rounds (and pcm_u8 maps 0 to 128): within one step. */
        const lsb = step === 0 ? e2.worst : e2.worst / step;
        worstFfmpeg = Math.max(worstFfmpeg, step === 0 ? (e2.worst === 0 ? 0 : Infinity) : lsb);
      }
    }
  }
  rows.push(kit.row(A, 'WAV from ffmpeg (u8, s16, s24, s32, f32, f64; stereo and 6 ch): worst error', worstFfmpeg, 'LSB', '≤ 1', worstFfmpeg <= 1 && fails === 0));
  return rows;
}

/** A Gaussian generator. */
const gaussOf = (r) => () => Math.sqrt(-2 * Math.log(Math.max(1e-12, r()))) * Math.cos(2 * Math.PI * r());

/** RBJ biquad (Butterworth Q) as coefficients. */
function biquad(kind, f, sr) {
  const w = (2 * Math.PI * f) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * Math.SQRT1_2);
  const b = kind === 'lp' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : [(1 + c) / 2, -(1 + c), (1 + c) / 2];
  const a0 = 1 + al;
  return { b0: b[0] / a0, b1: b[1] / a0, b2: b[2] / a0, a1: (-2 * c) / a0, a2: (1 - al) / a0 };
}
function runBiquad(x, q, reverse = false) {
  const y = new Float64Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let k = 0; k < x.length; k += 1) {
    const i = reverse ? x.length - 1 - k : k;
    const v = x[i];
    const o = q.b0 * v + q.b1 * x1 + q.b2 * x2 - q.a1 * y1 - q.a2 * y2;
    x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o;
  }
  return y;
}
/** Zero-phase band limit (forward and backward: the delay stays exact): high-pass and low-pass. */
function zeroPhaseBand(x, sr, hp, lp) {
  let y = x;
  for (const q of [biquad('hp', hp, sr), biquad('lp', lp, sr)]) y = runBiquad(runBiquad(y, q), q, true);
  return y;
}
/** A causal headphone leak path: band-pass, a main path and one reflection. */
function leakPath(x, sr, delay, gain) {
  const y = runBiquad(runBiquad(x, biquad('hp', 400, sr)), biquad('lp', 5000, sr));
  const out = new Float32Array(x.length);
  const d2 = delay + Math.round(0.0031 * sr);
  for (let i = 0; i < x.length; i += 1) out[i] = gain * ((i >= delay ? y[i - delay] : 0) - 0.35 * (i >= d2 ? y[i - d2] : 0));
  return out;
}

/** `x` delayed by `d` samples (fractional, band-limited: a phase ramp in the frequency domain), length `len`. */
function fracDelay(m, x, d, len) {
  let n = 1;
  while (n < len + x.length + 4096) n *= 2;
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < x.length; i += 1) re[i] = x[i];
  m.fft(re, im);
  for (let k = 0; k < n; k += 1) {
    const f = k <= n / 2 ? k : k - n;
    const ph = (-2 * Math.PI * f * d) / n;
    const c = Math.cos(ph), s = Math.sin(ph);
    const a = re[k], b = im[k];
    re[k] = a * c - b * s; im[k] = a * s + b * c;
  }
  m.fft(re, im, true);
  return Float64Array.from({ length: len }, (_, i) => re[i]);
}
const power = (x, from = 0, to = x.length) => { let s = 0; for (let i = from; i < to; i += 1) s += x[i] * x[i]; return s / Math.max(1, to - from); };
const db = (x) => 10 * Math.log10(x);

async function runLatency(kit, m) {
  const rows = [];
  const sr = 48000;
  /* The test signals. */
  let mlsBad = 0;
  for (let order = 2; order <= 20; order += 1) {
    const s = m.mls(order);
    const n = s.length;
    let len = 1; while (len < n) len *= 2;
    /* Circular autocorrelation of an m-sequence: n at 0, −1 everywhere else. */
    const re = new Float64Array(2 * len), im = new Float64Array(2 * len);
    for (let i = 0; i < n; i += 1) { re[i] = s[i]; re[i + n] = s[i]; }
    const br = new Float64Array(2 * len), bi = new Float64Array(2 * len);
    for (let i = 0; i < n; i += 1) br[i] = s[i];
    m.fft(re, im); m.fft(br, bi);
    for (let k = 0; k < 2 * len; k += 1) { const a = re[k], b = im[k]; re[k] = a * br[k] + b * bi[k]; im[k] = b * br[k] - a * bi[k]; }
    m.fft(re, im, true);
    let worst = Math.abs(re[0] - n);
    for (let tau = 1; tau < n; tau += 1) worst = Math.max(worst, Math.abs(re[tau] + 1));
    if (n !== 2 ** order - 1 || worst > 1e-3 * n + 1e-6) { mlsBad += 1; console.log(`  mls ${order}: off by ${worst}`); }
  }
  for (let order = 21; order <= 24; order += 1) {
    const s = m.mls(order);
    let minus = 0;
    for (let i = 0; i < s.length; i += 1) if (s[i] < 0) minus += 1;
    if (minus !== 2 ** (order - 1)) { mlsBad += 1; console.log(`  mls ${order}: ${minus} of −1`); }
  }
  rows.push(kit.row(A, 'MLS orders 2–20: circular autocorrelation not two-valued; 21–24 unbalanced', mlsBad, '', '0', mlsBad === 0));
  const sw = m.sweep(sr, 1, 20, 20000);
  rows.push(kit.row(A, 'sweep 20 Hz–20 kHz 1 s: first/last sample (10 ms fades)', Math.max(Math.abs(sw[0]), Math.abs(sw[sw.length - 1])), '', '0', sw.length === sr && Math.abs(sw[0]) < 1e-9 && Math.abs(sw[sw.length - 1]) < 1e-9));

  /* Latency: delays with a headphone-to-mic band (100 Hz–8 kHz, zero phase) and 10 dB SNR, both test signals. */
  const g = gaussOf(seeded(21));
  const delays = [0, 37.3, 480.6, 12345.25];
  for (const [name, played] of [['MLS order 16', m.mls(16)], ['sweep 1 s', sw]]) {
    let worstClean = 0, worstNoisy = 0, minClarity = Infinity;
    for (const d of delays) {
      const len = played.length + Math.ceil(d) + 9600;
      const delayed = fracDelay(m, played, d, len);
      const clean = Float32Array.from(delayed);
      const band = zeroPhaseBand(delayed, sr, 100, 8000);
      const sigP = power(band, Math.ceil(d), Math.ceil(d) + played.length);
      const nAmp = Math.sqrt(sigP / 10);
      const noisy = Float32Array.from(band, (v) => v + nAmp * g());
      const a = m.estimateLatency(played, clean, sr);
      const b = m.estimateLatency(played, noisy, sr);
      worstClean = Math.max(worstClean, Math.abs(a.samples - d));
      worstNoisy = Math.max(worstNoisy, Math.abs(b.samples - d));
      minClarity = Math.min(minClarity, b.clarity);
      if (Math.abs(b.samples - d) > 0.1 || Math.abs(a.samples - d) > 0.1) console.log(`  latency ${name} d=${d}: got ${b.samples} (clean ${a.samples}) clarity ${b.clarity}`);
    }
    rows.push(kit.row(A, `latency, ${name}, clean delays 0 / 37.3 / 480.6 / 12345.25: worst error`, worstClean, 'samples', '≤ 0.1', worstClean <= 0.1));
    rows.push(kit.row(A, `latency, ${name}, 100 Hz–8 kHz + noise at 10 dB SNR: worst error`, worstNoisy, 'samples', '≤ 0.1', worstNoisy <= 0.1));
    rows.push(kit.row(A, `latency, ${name}, band-limited and noisy: lowest clarity`, minClarity, '', '≥ 3', minClarity >= 3));
  }
  /* Five runs, one an outlier with a clear peak, one unclear. */
  const runs = [480.4, 480.7, 900.2, 480.5, 480.6].map((s, i) => ({ samples: s, ms: (s / sr) * 1000, clarity: i === 1 ? 2.5 : 40 }));
  const sum = m.summarizeRuns(runs);
  rows.push(kit.row(A, 'summarizeRuns: median of runs (one outlier, one with clarity 2.5)', sum.samples, 'samples', '480.55, used 4', Math.abs(sum.samples - 480.55) < 1e-9 && sum.used === 4));
  const all = m.summarizeRuns([480.4, 480.7, 480.5, 480.6, 480.55].map((s) => ({ samples: s, ms: (s / sr) * 1000, clarity: 50 })));
  rows.push(kit.row(A, 'summarizeRuns: spread of the middle three of five', all.spreadMs, 'ms', `${((0.1 / sr) * 1000).toFixed(5)}`, Math.abs(all.spreadMs - (0.1 / sr) * 1000) < 1e-9 && Math.abs(all.samples - 480.55) < 1e-9));

  /* Drift: 60 s of noise played, recorded through a band, delayed and stretched, with noise. */
  const r60 = gaussOf(seeded(33));
  const played60 = Float32Array.from({ length: 60 * sr }, () => 0.3 * r60());
  let worstDrift = 0, minConf = 1, worstAfter = 0;
  const tDrift0 = performance.now();
  for (const ppm of [50, -50, 7.3, 0]) {
    const eps = ppm * 1e-6;
    const D = 1234.5;
    const pos = Float64Array.from({ length: Math.round((60 * sr + D) * (1 + eps)) + 2000 }, (_, j) => j / (1 + eps) - D);
    const rec = Float32Array.from(zeroPhaseBand(m.readAt(played60, pos), sr, 100, 8000), (v) => v + 0.03 * r60());
    const est = m.estimateDrift(played60, rec, sr);
    worstDrift = Math.max(worstDrift, Math.abs(est.ppm - ppm));
    minConf = Math.min(minConf, est.confidence);
    if (Math.abs(est.ppm - ppm) > 2) console.log(`  drift ${ppm}: got ${est.ppm} (confidence ${est.confidence})`);
    if (ppm === 50) {
      const fixed = m.correctDrift(rec, est.ppm);
      worstAfter = Math.abs(m.estimateDrift(played60, fixed, sr).ppm);
    }
  }
  const driftMs = (performance.now() - tDrift0) / 4;
  rows.push(kit.row(A, 'drift ±50 / 7.3 / 0 ppm over 60 s (band-limited, noisy): worst error', worstDrift, 'ppm', '≤ 2', worstDrift <= 2));
  rows.push(kit.row(A, 'drift: lowest confidence', minConf, '', '> 0.5', minConf > 0.5));
  rows.push(kit.row(A, 'drift +50 ppm after correctDrift: remaining', worstAfter, 'ppm', '≤ 2', worstAfter <= 2));
  rows.push(kit.row(A, 'drift test of 60 s (resampling + estimate), per case', driftMs / 1000, 's', 'written', null));

  /*
   * Bleed. The headphone mix: two other voices of the score (a third above, a fifth below) and a click; the singer sings the
   * melody. The leak: band-passed 400 Hz–5 kHz, 70 samples late, one reflection 3.1 ms later.
   */
  const secs = 60;
  const n = secs * sr;
  const notes = Math.floor((secs - 1) / 1.2);
  const melody = (shift, detune, transpose) => Array.from({ length: notes }, (_, i) => ({ midi: [60, 62, 64, 65, 67, 65, 64, 62][i % 8] + transpose, start: 0.4 + i * 1.2 + shift, end: 1.45 + i * 1.2 + shift, vowel: ['a', 'o', 'e', 'u'][i % 4], detune }));
  const harm1 = m.synthVoice(melody(0, 0, 4), { sr, vibrato: null, seed: 11, levelDb: -20, tail: 1 }).audio;
  const harm2 = m.synthVoice(melody(0, 0, -7), { sr, vibrato: null, seed: 13, levelDb: -20, tail: 1, formantScale: 0.9 }).audio;
  const click = m.synthVP(Array.from({ length: Math.floor(secs / 0.6) }, (_, i) => ({ at: 0.4 + i * 0.6, kind: i % 2 === 0 ? 'kick' : 'hat' })), sr, secs);
  const playedMix = Float32Array.from({ length: n }, (_, i) => (harm1[i] ?? 0) + (harm2[i] ?? 0) + 0.5 * (click[i] ?? 0));
  const voice = m.synthVoice(melody(0.02, -8, 0), { sr, vibrato: { rate: 5.5, extent: 40 }, seed: 12, levelDb: -16, noiseDb: -200, tail: 1 }).audio.subarray(0, n);
  const rn = gaussOf(seeded(44));
  const room = Float32Array.from({ length: n }, () => 10 ** (-62 / 20) * rn());
  const dry = Float32Array.from({ length: n }, (_, i) => (voice[i] ?? 0) + room[i]);
  const bc0 = m.bleedCorrelation(dry, playedMix, sr);
  rows.push(kit.row(A, 'bleed correlation, take without leak (other voices + click in the phones)', bc0.correlation, '', 'written', null));
  /* The worst case for the detector: the singer sings the very melody the phones play. */
  const unison = m.synthVoice(melody(0, 0, 0), { sr, vibrato: null, seed: 15, levelDb: -20, tail: 1 }).audio;
  const unisonMix = Float32Array.from({ length: n }, (_, i) => (unison[i] ?? 0) + 0.5 * (click[i] ?? 0));
  rows.push(kit.row(A, 'bleed correlation, take without leak, the phones play the sung melody', m.bleedCorrelation(dry, unisonMix, sr).correlation, '', 'written', null));
  for (const [gainDb, moving] of [[-14, false], [-20, false], [-14, true]]) {
    const leak = leakPath(playedMix, sr, 70, 10 ** (gainDb / 20));
    if (moving) for (let i = 0; i < n; i += 1) leak[i] *= 10 ** ((3 * Math.sin((2 * Math.PI * 0.07 * i) / sr)) / 20);
    const re = db(power(leak) / power(voice)).toFixed(1);
    const wet = Float32Array.from({ length: n }, (_, i) => dry[i] + leak[i]);
    const reductionOf = (out) => db(power(leak) / power(Float32Array.from(out, (v, i) => v - dry[i])));
    if (moving) {
      const fixed = reductionOf(m.removeBleed(wet, playedMix, sr));
      const tracked = reductionOf(m.removeBleed(wet, playedMix, sr, { mu: 0.002 }));
      rows.push(kit.row(A, `removeBleed, leak ${re} dB swinging ±3 dB at 0.07 Hz: fixed filter / NLMS μ 0.002`, `${fixed.toFixed(1)} / ${tracked.toFixed(1)}`, 'dB', 'written', null));
      continue;
    }
    const bc1 = m.bleedCorrelation(wet, playedMix, sr);
    rows.push(kit.row(A, `bleed correlation, leak ${re} dB re voice`, bc1.correlation, '', '> 5 × without', bc1.correlation > 5 * bc0.correlation));
    rows.push(kit.row(A, `bleed lag found, leak ${re} dB (at 70 samples, band-passed)`, bc1.lagSamples, 'samples', '65 … 85', bc1.lagSamples >= 65 && bc1.lagSamples <= 85));
    const tb = await kit.timed(() => m.removeBleed(wet, playedMix, sr));
    const reduction = reductionOf(tb.value);
    rows.push(kit.row(A, `removeBleed, ${secs} s take, leak ${re} dB re voice: bleed reduced`, reduction, 'dB', '≥ 15', reduction >= 15));
    if (gainDb === -14) rows.push(kit.row(A, `removeBleed, ${secs} s take, 512 taps: time`, tb.ms / 1000, 's', 'written', null));
  }
  const cleaned = m.removeBleed(dry, playedMix, sr);
  const snrBefore = db(power(voice) / power(room));
  const snrAfter = db(power(voice) / power(Float32Array.from(cleaned, (v, i) => v - voice[i])));
  rows.push(kit.row(A, 'removeBleed on a take without bleed: voice SNR change (room noise −62 dBFS)', snrBefore - snrAfter, 'dB', '< 0.5', snrBefore - snrAfter < 0.5));
  return rows;
}

/** Two singers panned apart (the sung test signal of the MP3 rows). */
function sungStereo(m, sr, secs) {
  const notes = Array.from({ length: Math.ceil(secs / 1.2) }, (_, i) => ({ midi: [57, 60, 62, 64, 65, 64, 62, 60][i % 8], start: 0.2 + i * 1.2, end: 1.25 + i * 1.2, vowel: ['a', 'o', 'e', 'u'][i % 4], consonant: i % 3 === 0 ? 's' : undefined }));
  const a = m.synthVoice(notes, { sr, vibrato: { rate: 5.5, extent: 45 }, seed: 21, levelDb: -14, noiseDb: -70 }).audio;
  const b = m.synthVoice(notes.map((x) => ({ ...x, midi: x.midi - 5, vowel: 'o' })), { sr, vibrato: { rate: 5, extent: 30 }, seed: 22, levelDb: -17, noiseDb: -70, formantScale: 0.9 }).audio;
  const n = Math.round(secs * sr);
  const l = new Float32Array(n), r = new Float32Array(n);
  for (let i = 0; i < n; i += 1) { const x = a[i] ?? 0, y = b[i] ?? 0; l[i] = x + 0.45 * y; r[i] = 0.45 * x + y; }
  return [l, r];
}

/** Decode an MP3 with ffmpeg (strict): { ok, err, channels } with the decoded samples per channel. */
function ffmpegMp3(exe, dir, bytes, nch) {
  const file = join(dir, 'x.mp3'), raw = join(dir, 'x.f32');
  writeFileSync(file, bytes);
  const d = ffmpeg(exe, ['-err_detect', 'crccheck+bitstream+buffer+explode', '-i', file, '-f', 'f32le', '-c:a', 'pcm_f32le', raw]);
  if (!d.ok) return { ok: false, err: d.err, channels: [] };
  const buf = readFileSync(raw);
  const all = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
  const n = Math.floor(all.length / nch);
  const channels = Array.from({ length: nch }, (_, c) => { const x = new Float32Array(n); for (let i = 0; i < n; i += 1) x[i] = all[i * nch + c]; return x; });
  return { ok: d.err === '', err: d.err, channels };
}

/** SNR (dB) of `y` against `x` with `y` shifted by `lag`, and the lag in ±range with the least error (3 s, every 11th sample). */
function snrAt(x, y, lag) {
  let num = 0, den = 0;
  for (let i = 0; i < x.length; i += 1) { const e = (y[i + lag] ?? 0) - x[i]; num += e * e; den += x[i] * x[i]; }
  return 10 * Math.log10(den / Math.max(num, 1e-30));
}
function bestLag(x, y, range) {
  let best = 0, bestErr = Infinity;
  const end = Math.min(x.length - range, range + 132300);
  for (let lag = -range; lag <= range; lag += 1) {
    let e = 0;
    for (let i = range; i < end; i += 11) { const d = (y[i + lag] ?? 0) - x[i]; e += d * d; }
    if (e < bestErr) { bestErr = e; best = lag; }
  }
  return best;
}

async function runMp3(kit, m, exe, dir) {
  const rows = [];
  const secs = 12;
  /* Speed first: three minutes of stereo at 192 kbit/s, best of three. */
  const tenth = sungStereo(m, 44100, secs);
  const long = [new Float32Array(44100 * 180), new Float32Array(44100 * 180)];
  for (let c = 0; c < 2; c += 1) for (let i = 0; i < long[c].length; i += 1) long[c][i] = tenth[c][i % tenth[c].length];
  let enc = null;
  for (let k = 0; k < 3; k += 1) { const t = await kit.timed(() => m.encodeMp3(long, 44100, 192)); if (enc === null || t.ms < enc.ms) enc = t; }
  rows.push(kit.row(A, 'MP3 encode, 3 min stereo 44.1 kHz 192 kbit/s (best of 3)', enc.ms / 1000, 's', '≤ 6', enc.ms <= 6000));
  const kbpsEff = (enc.value.length * 8) / 180 / 1000;
  rows.push(kit.row(A, 'MP3 3 min at 192 kbit/s: bytes as bit rate (incl. info frame)', kbpsEff, 'kbit/s', '≈ 192', Math.abs(kbpsEff - 192) < 1));
  try { m.encodeMp3([tenth[0], tenth[1], tenth[0]], 44100, 192); rows.push(kit.row(A, 'MP3 rejects 3 channels with a code', 'no error', '', 'mp3-channels', false)); }
  catch (e) { rows.push(kit.row(A, 'MP3 rejects 3 channels with a code', e.message, '', 'mp3-channels', e.message === 'mp3-channels')); }
  if (exe === null) {
    rows.push(kit.row(A, 'MP3 decoded by ffmpeg (SNR, errors, duration)', 'skipped (no ffmpeg)', '', '', null));
    return rows;
  }
  /* Every rate and bit rate, stereo; mono at 192. */
  let errors = 0, files = 0, worstLen = 0, worstLag = 0;
  const cases = [];
  for (const sr of [44100, 48000]) {
    const st = sungStereo(m, sr, secs);
    for (const kbps of [128, 192, 256, 320]) cases.push({ sr, kbps, ch: st, name: `stereo ${sr / 1000} kHz ${kbps}` });
    if (sr === 44100) cases.push({ sr, kbps: 192, ch: [st[0]], name: 'mono 44.1 kHz 192' });
  }
  for (const c of cases) {
    const bytes = m.encodeMp3(c.ch, c.sr, c.kbps);
    const d = ffmpegMp3(exe, dir, bytes, c.ch.length);
    files += 1;
    if (!d.ok) { errors += 1; console.log(`  ffmpeg on MP3 ${c.name}: ${d.err}`); continue; }
    const n = c.ch[0].length;
    worstLen = Math.max(worstLen, Math.abs(d.channels[0].length - n));
    let snr = Infinity;
    for (let k = 0; k < c.ch.length; k += 1) {
      worstLag = Math.max(worstLag, Math.abs(bestLag(c.ch[k], d.channels[k], 1200)));
      snr = Math.min(snr, snrAt(c.ch[k], d.channels[k], 0));
    }
    const hard = c.kbps === 192;
    rows.push(kit.row(A, `MP3 ${c.name} kbit/s, two sung voices: SNR after ffmpeg (worst channel)`, snr, 'dB', hard ? '≥ 20' : 'written', hard ? snr >= 20 : null));
  }
  rows.push(kit.row(A, `MP3 decoded by ffmpeg (strict): files with errors of ${files}`, errors, '', '0', errors === 0));
  rows.push(kit.row(A, 'MP3 decoded length − input length, worst (info tag: delay and padding)', worstLen, 'samples', '≤ 1152 (one frame)', worstLen <= 1152));
  rows.push(kit.row(A, 'MP3 decoded vs input: lag of the best SNR, worst', worstLag, 'samples', '0', worstLag === 0));
  /* Without the info frame (readers that ignore it): the audio frames alone decode, one silent frame + the codec delay. */
  const st = sungStereo(m, 44100, 4);
  const full = m.encodeMp3(st, 44100, 192);
  const bare = full.subarray(Math.floor((144000 * 192) / 44100));
  const db = ffmpegMp3(exe, dir, bare, 2);
  const bareLag = db.ok ? bestLag(st[0], db.channels[0], 1200) : NaN;
  rows.push(kit.row(A, 'MP3 without the info frame: ffmpeg errors / delay found', db.ok ? `0 / ${bareLag}` : db.err, 'samples', '0 / 1057', db.ok && bareLag === 1057));
  /* Tiny inputs. */
  let tinyBad = 0;
  for (const len of [0, 1, 1000]) {
    const x = Float32Array.from({ length: len }, (_, i) => Math.sin(i / 7) * 0.5);
    const d = ffmpegMp3(exe, dir, m.encodeMp3([x], 48000, 128), 1);
    if (!d.ok || d.channels[0].length !== len) { tinyBad += 1; console.log(`  MP3 of ${len} samples: ${d.err} ${d.channels[0]?.length}`); }
  }
  rows.push(kit.row(A, 'MP3 of 0, 1 and 1000 samples: files wrong (errors or length)', tinyBad, '', '0', tinyBad === 0));
  /* Pre-echo of long blocks: level in the 12 ms before percussive hits, relative to the 12 ms after. */
  const hits = Array.from({ length: 10 }, (_, i) => ({ at: 0.3 + i * 0.35, kind: i % 2 ? 'hat' : 'kick' }));
  const vp = m.synthVP(hits, 44100, 4);
  const dv = ffmpegMp3(exe, dir, m.encodeMp3([vp], 44100, 192), 1);
  if (dv.ok) {
    let pre = 0, post = 0;
    const w = Math.round(0.012 * 44100);
    for (const h of hits) {
      const at = Math.round(h.at * 44100);
      for (let k = at - w; k < at - 8; k += 1) pre += dv.channels[0][k] ** 2;
      for (let k = at; k < at + w; k += 1) post += vp[k] ** 2;
    }
    rows.push(kit.row(A, 'MP3 pre-echo before percussive hits (long blocks only), 192 kbit/s', 10 * Math.log10(pre / post), 'dB re hit', 'written', null));
  }
  return rows;
}

export async function run(kit) {
  const m = await kit.bundle(`
export { encodeFlac, decodeFlac } from '${kit.APP}cantorium/dsp/codec/flac';
export { encodeWav, decodeWav } from '${kit.APP}cantorium/dsp/codec/wav';
export { encodeMp3 } from '${kit.APP}cantorium/dsp/codec/mp3';
export * from '${kit.APP}cantorium/dsp/latency';
export { fft } from '${kit.APP}cantorium/dsp/fft';
export { readAt } from '${kit.APP}cantorium/dsp/resample';
export { synthVoice, synthVP } from '${kit.APP}cantorium/bench/synthVoice';
`, 'codec');
  const exe = findFfmpeg();
  const dir = mkdtempSync(join(tmpdir(), 'cantorium-codec-'));
  const only = (process.env.CODEC_ONLY ?? 'flac,wav,mp3,latency').split(',');
  try {
    const rows = [];
    if (only.includes('flac')) rows.push(...await runFlac(kit, m, exe, dir));
    if (only.includes('wav')) rows.push(...await runWav(kit, m, exe, dir));
    if (only.includes('mp3')) rows.push(...await runMp3(kit, m, exe, dir));
    if (only.includes('latency')) rows.push(...await runLatency(kit, m));
    return rows;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

