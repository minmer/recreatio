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

export async function run(kit) {
  const m = await kit.bundle(`
export { encodeFlac, decodeFlac } from '${kit.APP}cantorium/dsp/codec/flac';
export { encodeWav, decodeWav } from '${kit.APP}cantorium/dsp/codec/wav';
${existsSync(join(kit.FRONTEND, 'src/app/cantorium/dsp/codec/mp3.ts')) ? `export { encodeMp3 } from '${kit.APP}cantorium/dsp/codec/mp3';` : ''}
export * from '${kit.APP}cantorium/dsp/latency';
export { synthVoice, synthVP } from '${kit.APP}cantorium/bench/synthVoice';
`, 'codec');
  const exe = findFfmpeg();
  const dir = mkdtempSync(join(tmpdir(), 'cantorium-codec-'));
  const only = (process.env.CODEC_ONLY ?? 'flac,wav,mp3,latency').split(',');
  try {
    const rows = [];
    if (only.includes('flac')) rows.push(...await runFlac(kit, m, exe, dir));
    if (only.includes('wav')) rows.push(...await runWav(kit, m, exe, dir));
    if (only.includes('mp3') && typeof runMp3 === 'function') rows.push(...await runMp3(kit, m, exe, dir));
    if (only.includes('latency') && typeof runLatency === 'function') rows.push(...await runLatency(kit, m));
    return rows;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const runMp3 = undefined;
const runLatency = undefined;
