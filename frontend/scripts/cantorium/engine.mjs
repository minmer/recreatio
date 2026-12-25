/**
 * 2026-12-25 — CHECKS OF THE RECORDING ENGINE (area `engine`, documentation/CANTORIUM.md "Recording engine"), in Node:
 *
 *   ring       the SPSC float ring under random producer/consumer interleavings across the 2^32 counter wrap, overflow counting,
 *              and two real threads (worker_threads, SharedArrayBuffer) — one writing like the audio thread at real-time pace;
 *   chunks     the chunk + journal format on a temp folder (the same `ChunkStore` interface as OPFS): a finished take bit-exact,
 *              a take "crashed" midway recovered up to its last flush, stereo, a torn journal, a missing chunk, the memory fallback
 *              when the store fails, finding and discarding takes;
 *   transport  count-in length, punch points, placing a take (latency off), cycle lanes, punch into a comp, auto-stop on silence;
 *   meters     true peak of an inter-sample peak sine, RMS, clip hold; gain advice; room tone (floor, hum);
 *   live       the live pitch feed drops frames (never audio) and keeps its times right; a failing tracker switches off;
 *   calib      the latency of a simulated loopback through the frame bookkeeping (±1 sample), drift, bleed classes;
 *   caps/ready capability gaps for Chrome / Firefox / Safari / Android stand-ins; the "everything ready" check;
 *   words      every i18n key the engine can emit exists in en, de and pl.
 *
 * Where `dsp/latency.ts` (agent "codec") is still a stub, the latency rows run on a stand-in written here and say so.
 */
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile, readFile, appendFile, readdir, mkdir, truncate, unlink } from 'node:fs/promises';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';

const AREA = 'engine';
const made = [];

async function bundleTo(kit, code, label, alias = []) {
  const dir = await mkdtemp(join(tmpdir(), `cantorium-${label}-`));
  made.push(dir);
  const entry = join(dir, 'entry.ts');
  await writeFile(entry, code);
  const out = join(dir, 'entry.mjs');
  await build({
    entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error',
    nodePaths: [join(kit.FRONTEND, 'node_modules')], loader: { '.json': 'json' },
    define: { 'import.meta.env': JSON.stringify({ DEV: false, BASE_URL: '/', VITE_APP_API: '' }) },
    plugins: [{ name: 'alias', setup(b) { for (const [filter, file] of alias) b.onResolve({ filter }, () => ({ path: file })); } }]
  });
  return { mod: await import(pathToFileURL(out).href), file: out, dir };
}

/* A stand-in for dsp/latency.ts while it is a stub: plain cross-correlation, parabolic peak, median of runs. Test code only. */
const LATENCY_STANDIN = (app) => `
import { crossCorrelate, peakOf } from '${app}cantorium/dsp/fft';
import { resample } from '${app}cantorium/dsp/resample';
export interface LatencyRun { readonly samples: number; readonly ms: number; readonly clarity: number }
export function mls(order: number): Float32Array {
  const taps: Record<number, number[]> = { 10: [10, 7], 12: [12, 6, 4, 1], 14: [14, 13, 12, 2], 15: [15, 14], 16: [16, 15, 13, 4] };
  const t = taps[order]!; const n = 2 ** order - 1; const out = new Float32Array(n); let s = 1;
  for (let i = 0; i < n; i += 1) { let bit = 0; for (const k of t) bit ^= (s >> (k - 1)) & 1; out[i] = (s & 1) ? 1 : -1; s = ((s << 1) | bit) & n; }
  return out;
}
export function sweep(sr: number, seconds: number, f0: number, f1: number): Float32Array { const n = Math.round(sr * seconds); const o = new Float32Array(n); const k = Math.log(f1 / f0); for (let i = 0; i < n; i += 1) o[i] = Math.sin(2 * Math.PI * f0 * seconds / k * (Math.exp(k * i / n) - 1)); return o; }
export function estimateLatency(played: Float32Array, recorded: Float32Array, sr: number): LatencyRun {
  const { r, lag0 } = crossCorrelate(recorded, played);
  let best = 0, at = 0; for (let i = lag0; i < r.length; i += 1) { const v = Math.abs(r[i]!); if (v > best) { best = v; at = i; } }
  const y0 = Math.abs(r[at - 1] ?? 0), y1 = best, y2 = Math.abs(r[at + 1] ?? 0); const d = (y0 - y2) / (2 * (y0 - 2 * y1 + y2) || 1);
  const guard = Math.round(sr * 0.002); let second = 0; for (let i = lag0; i < r.length; i += 1) if (Math.abs(i - at) > guard) second = Math.max(second, Math.abs(r[i]!));
  const samples = at - lag0 + d; return { samples, ms: samples / sr * 1000, clarity: best > 0 ? 1 - second / best : 0 };
}
export function summarizeRuns(runs: readonly LatencyRun[]) { const ok = runs.filter((r) => r.clarity > 0.3).map((r) => r.samples).sort((a, b) => a - b); const sr = runs[0] ? runs[0].samples / (runs[0].ms / 1000) : 48000; const med = ok.length ? ok[Math.floor(ok.length / 2)]! : 0; const mid = ok.slice(Math.max(0, Math.floor(ok.length / 2) - 1), Math.floor(ok.length / 2) + 2); return { ms: med / sr * 1000, samples: med, spreadMs: mid.length ? (mid[mid.length - 1]! - mid[0]!) / sr * 1000 : 0, used: ok.length }; }
export function estimateDrift(played: Float32Array, recorded: Float32Array, sr: number) { const w = Math.round(sr * 2); const lagAt = (from: number) => { const a = played.subarray(from, from + w); const b = recorded.subarray(Math.max(0, from - 2000), from + w + 2000); const { r, lag0 } = crossCorrelate(b, a); const p = peakOf(r); const y0 = r[p.at - 1] ?? 0, y1 = r[p.at]!, y2 = r[p.at + 1] ?? 0; return p.at - lag0 + (y0 - y2) / (2 * (y0 - 2 * y1 + y2) || 1) + Math.max(0, from - 2000) - from; }; const a = lagAt(sr), b = lagAt(played.length - w - sr); const span = played.length - w - 2 * sr; return { ppm: (b - a) / span * 1e6, confidence: 1 }; }
export function correctDrift(x: Float32Array, ppm: number): Float32Array { return resample(x, 1e6 + ppm, 1e6); }
export function bleedCorrelation(take: Float32Array, played: Float32Array, sr: number) { const max = Math.round(sr * 0.05); const { r, lag0 } = crossCorrelate(take, played); let best = 0, lag = 0; for (let i = Math.max(0, lag0 - max); i < Math.min(r.length, lag0 + max); i += 1) if (Math.abs(r[i]!) > best) { best = Math.abs(r[i]!); lag = i - lag0; } let ea = 0, eb = 0; for (let i = 0; i < take.length; i += 1) ea += take[i]! * take[i]!; for (let i = 0; i < played.length; i += 1) eb += played[i]! * played[i]!; return { correlation: ea > 0 && eb > 0 ? best / Math.sqrt(ea * eb) : 0, lagSamples: lag }; }
export function removeBleed(take: Float32Array): Float32Array { return take.slice(); }
`;

const ENGINE = ['ring', 'meters', 'chunks', 'recovery', 'transport', 'headphoneMix', 'roomTone', 'caps', 'ready', 'liveFeed', 'calibrate', 'monitor', 'opfs'];

/* A ChunkStore on a temp folder (what OPFS is in the browser). `failAfter`: appends that succeed before every call throws. */
function folderStore(root, failAfter = Infinity) {
  let appends = 0;
  const p = (path) => join(root, ...path.split('/'));
  const guard = () => { if (appends >= failAfter) throw new Error('disk full'); };
  return {
    kind: 'opfs-sync',
    async append(path, bytes) { guard(); appends += 1; await mkdir(dirname(p(path)), { recursive: true }); await appendFile(p(path), bytes); },
    async flush() { guard(); },
    async close() { /* nothing */ },
    async write(path, bytes) { guard(); await mkdir(dirname(p(path)), { recursive: true }); await writeFile(p(path), bytes); },
    async read(path) { try { return new Uint8Array(await readFile(p(path))); } catch { return null; } },
    async list(dir) { try { return await readdir(p(dir)); } catch { return []; } },
    async remove(path) { await rm(p(path), { recursive: true, force: true }); }
  };
}

const sameArrays = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
function maxDiff(a, b, n = Math.min(a.length, b.length)) { let m = 0; for (let i = 0; i < n; i += 1) m = Math.max(m, Math.abs(a[i] - b[i])); return m; }

/** The rows of the area; the bundles and temp folders go away even when a section throws. */
export async function run(kit) {
  try { return await rowsOf(kit); } finally { for (const d of made.splice(0)) await rm(d, { recursive: true, force: true }).catch(() => undefined); }
}

async function rowsOf(kit) {
  const rows = [];
  const row = (name, value, unit, limit, ok) => rows.push(kit.row(AREA, name, value, unit, limit, ok));
  const app = kit.APP;
  const code = (latencyFile) => `${ENGINE.map((m) => `export * from '${app}cantorium/engine/${m}';`).join('\n')}
export { synthVoice } from '${app}cantorium/bench/synthVoice';
export { crossCorrelate, peakOf } from '${app}cantorium/dsp/fft';
export { resample } from '${app}cantorium/dsp/resample';
export { LiveTracker } from '${app}cantorium/dsp/live';
export * as realLatency from '${latencyFile ?? `${app}cantorium/dsp/latency`}';
`;
  let { mod: m } = await bundleTo(kit, code(null), 'engine');
  let standIn = false;
  try { m.realLatency.mls(10); m.realLatency.estimateLatency(new Float32Array(64).fill(1), new Float32Array(64).fill(1), 48000); } catch (e) {
    if (!String(e?.message ?? e).includes('not built')) throw e;
    const dir = await mkdtemp(join(tmpdir(), 'cantorium-latency-standin-'));
    made.push(dir);
    const file = join(dir, 'latency.ts');
    await writeFile(file, LATENCY_STANDIN(app));
    ({ mod: m } = await bundleTo(kit, code(file.replace(/\\/g, '/')), 'engine-standin', [[/^\.\.\/dsp\/latency$/, file]]));
    standIn = true;
  }
  const L = standIn ? ' (stand-in latency.ts)' : '';
  const SR = 48000;

  /* -- ring: random interleavings across the counter wrap ------------------------------------------------------------------- */
  {
    let seed = 12345;
    const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
    const ring = m.FloatRing.create(1000, 2, (2 ** 32 - 7000) | 0);
    const total = 400000;
    let wrote = 0, readN = 0, bad = 0, wrapped = false;
    const planar = [new Float32Array(300), new Float32Array(300)];
    const out = new Float32Array(600);
    while (readN < total) {
      if (rnd() < 0.5 && wrote < total) {
        const want = Math.min(total - wrote, 1 + Math.floor(rnd() * 300));
        const n = Math.min(want, ring.space());
        for (let i = 0; i < n; i += 1) { planar[0][i] = (wrote + i) % 1048576; planar[1][i] = -((wrote + i) % 1048576) - 0.5; }
        const before = ring.written();
        const got = ring.write(planar, n);
        if (ring.written() < before) wrapped = true;
        wrote += got;
      } else {
        const n = ring.read(out, 1 + Math.floor(rnd() * 300));
        for (let i = 0; i < n; i += 1) {
          const v = (readN + i) % 1048576;
          if (out[2 * i] !== v || out[2 * i + 1] !== -v - 0.5) bad += 1;
        }
        readN += n;
      }
    }
    row('ring: random interleavings, frames out of order or wrong', bad, '', '= 0 of 400 000 (2 ch, across the 2^32 wrap)', bad === 0 && wrapped && ring.dropped() === 0);
    /* Overflow: the producer writes into a full ring — what does not fit is counted, nothing written is damaged. */
    const small = m.FloatRing.create(256, 1);
    const block = new Float32Array(200).map((_, i) => i);
    const w1 = small.write([block], 200), w2 = small.write([block], 200);
    const back = new Float32Array(256);
    const r1 = small.read(back);
    const okOverflow = w1 === 200 && w2 === 56 && small.dropped() === 144 && r1 === 256 && back[199] === 199 && back[200] === 0 && back[255] === 55;
    row('ring: overflow counts the frames that did not fit', small.dropped(), 'frames', '= 144 (200 + 200 into 256)', okOverflow);
  }

  /* -- ring: two real threads --------------------------------------------------------------------------------------------- */
  {
    const { file } = await bundleTo(kit, `export { FloatRing } from '${app}cantorium/engine/ring';`, 'ring');
    const wdir = await mkdtemp(join(tmpdir(), 'cantorium-ringworker-'));
    made.push(wdir);
    const wfile = join(wdir, 'producer.mjs');
    await writeFile(wfile, `import { workerData, parentPort } from 'node:worker_threads';
const { FloatRing } = await import(workerData.bundle);
const ring = new FloatRing(workerData.buffers);
const ch = workerData.buffers.channels, total = workerData.total, q = 128;
const planar = Array.from({ length: ch }, () => new Float32Array(q));
const sleeper = new Int32Array(new SharedArrayBuffer(4));
const t0 = performance.now();
for (let i = 0; i < total; i += q) {
  const n = Math.min(q, total - i);
  for (let c = 0; c < ch; c += 1) for (let k = 0; k < n; k += 1) planar[c][k] = ((i + k) % 1048576) * (c === 0 ? 1 : -1);
  if (workerData.realtime) {
    /* Like the audio thread: never wait for space; keep the pace of the clock. */
    const due = t0 + ((i + n) / workerData.sr) * 1000;
    const wait = due - performance.now();
    if (wait > 0) Atomics.wait(sleeper, 0, 0, wait);
  } else {
    while (ring.space() < n) { /* the consumer keeps up */ }
  }
  ring.write(planar, n);
}
ring.close();
parentPort.postMessage('done');
`);
    const runPair = async (total, realtime) => {
      const ring = m.FloatRing.create(realtime ? SR * 8 : 4096, 2);
      const worker = new Worker(wfile, { workerData: { bundle: pathToFileURL(file).href, buffers: ring.buffers, total, realtime, sr: SR } });
      const buf = new Float32Array(8192 * 2);
      let readN = 0, bad = 0;
      const check = (n) => { for (let i = 0; i < n; i += 1) { const v = (readN + i) % 1048576; if (buf[2 * i] !== v || buf[2 * i + 1] !== -v) bad += 1; } readN += n; };
      const t0 = performance.now();
      if (realtime) {
        /* The writer worker polls every 10 ms. */
        await new Promise((resolve) => {
          const tick = () => { let n; while ((n = ring.read(buf, 8192)) > 0) check(n); if (ring.closed() && ring.available() === 0) resolve(); else setTimeout(tick, 10); };
          tick();
        });
      } else {
        while (!(ring.closed() && ring.available() === 0)) { const n = ring.read(buf, 8192); if (n > 0) check(n); }
      }
      const ms = performance.now() - t0;
      await worker.terminate();
      return { readN, bad, dropped: ring.dropped(), ms };
    };
    const fast = await runPair(4_000_000, false);
    row('ring: two threads flat out, frames wrong or lost', fast.bad + (4_000_000 - fast.readN), '', '= 0 of 4 000 000 (2 ch, ring of 4096)', fast.bad === 0 && fast.readN === 4_000_000 && fast.dropped === 0);
    row('ring: two threads flat out, throughput', (fast.readN / fast.ms) * 1000 / SR, '× real time', 'information', null);
    const rt = await runPair(SR * 3, true);
    row('ring: real-time producer, consumer polling every 10 ms — dropped', rt.dropped + (SR * 3 - rt.readN) + rt.bad, 'frames', '= 0 (3 s, 128-frame quanta)', rt.dropped === 0 && rt.readN === SR * 3 && rt.bad === 0);
  }

  /* -- chunks + journal + recovery -------------------------------------------------------------------------------------------- */
  {
    const root = await mkdtemp(join(tmpdir(), 'cantorium-opfs-'));
    made.push(root);
    const store = folderStore(root);
    const voice = m.synthVoice([
      { midi: 62, start: 0.2, end: 1.4, vowel: 'a', consonant: 's' }, { midi: 65, start: 1.5, end: 2.6, vowel: 'o' }, { midi: 69, start: 2.7, end: 3.4, vowel: 'e' }
    ], { sr: SR, tail: 0.1, seed: 3 }).audio;
    const start = (takeId, channels = 1, extra = {}) => ({ takeId, sr: SR, channels, inputChannels: Array.from({ length: channels }, (_, i) => i), chunkFrames: m.chunkFramesFor(SR), device: null, latencyMs: 12.5, driftPpm: 0, ...extra });
    const pushAll = async (writer, x, ch, frames, flushEvery = 12, flushTail = true) => {
      const block = 1024;
      let blocks = 0;
      for (let at = 0; at < frames; at += block) {
        const n = Math.min(block, frames - at);
        const full = writer.push(x.subarray(at * ch, (at + n) * ch), n);
        blocks += 1;
        if (full || blocks % flushEvery === 0) await writer.flush();
      }
      if (flushTail) await writer.flush();
    };

    /* A finished take. */
    const w = new m.ChunkWriter(store, start('take-a'));
    await w.begin();
    await w.setStart(96000);
    await pushAll(w, voice, 1, voice.length);
    await w.finish(0);
    const names = (await store.list('cantorium/rec/take-a')).sort();
    const sizes = names.filter((n) => n.endsWith('.f32')).map((n) => readFileSync(join(root, 'cantorium', 'rec', 'take-a', n)).length);
    const nChunks = Math.ceil(voice.length / SR);
    const wantNames = [...Array.from({ length: nChunks }, (_, i) => `${i}.f32`), 'journal-0.json', 'journal-1.json'].sort();
    const formatOk = sameArrays(names, wantNames) && sizes.slice(0, -1).every((b) => b === SR * 4) && sizes[sizes.length - 1] === (voice.length - (nChunks - 1) * SR) * 4;
    row(`chunks: files of a ${(voice.length / SR).toFixed(2)} s take (1 s chunks + 2 journal slots)`, names.length, 'files', `0..${nChunks - 1}.f32 (192 000 B each, last shorter) + journal-0/1.json`, formatOk);
    const back = await m.recoverTake({ store, takeId: 'take-a' });
    const exact = back !== null && back.frames === voice.length && maxDiff(back.channels[0], voice) === 0;
    row('recovery: finished take rebuilt bit-exact', back?.frames ?? 0, 'frames', `= ${voice.length}, max |Δ| = 0`, exact && back.complete && back.startFrame === 96000 && back.latencyMs === 12.5);

    /* A crash midway: pushed but not flushed at the end, no finish. */
    const c = new m.ChunkWriter(store, start('take-crash'));
    await c.begin();
    await c.setStart(0);
    const crashAt = Math.round(2.7 * SR);
    let flushedAt = 0;
    {
      const block = 1024;
      let blocks = 0;
      for (let at = 0; at < crashAt; at += block) {
        const n = Math.min(block, crashAt - at);
        const full = c.push(voice.subarray(at, at + n), n);
        blocks += 1;
        /* A flush every 12 blocks (256 ms at 48 kHz), as the worker does every ¼ s. */
        if (full || blocks % 12 === 0) { await c.flush(); flushedAt = at + n; }
      }
    }
    const rec = await m.recoverTake({ store, takeId: 'take-crash' });
    const lostMs = ((crashAt - (rec?.frames ?? 0)) / SR) * 1000;
    const crashOk = rec !== null && rec.frames === flushedAt && maxDiff(rec.channels[0], voice, rec.frames) === 0 && !rec.complete;
    row('recovery: take interrupted midway — audio lost after the last flush', lostMs, 'ms', '≤ 256 ms (flush every ¼ s), the rest bit-exact', crashOk && lostMs <= 256);

    /* Stereo. */
    const st = new Float32Array(voice.length * 2);
    for (let i = 0; i < voice.length; i += 1) { st[2 * i] = voice[i]; st[2 * i + 1] = -0.5 * voice[i]; }
    const s2 = new m.ChunkWriter(store, start('take-st', 2));
    await s2.begin();
    await pushAll(s2, st, 2, voice.length);
    await s2.finish(0);
    const sb = await m.recoverTake({ store, takeId: 'take-st' });
    const stOk = sb !== null && sb.channels.length === 2 && maxDiff(sb.channels[0], voice) === 0 && maxDiff(sb.channels[1], voice.map((v) => -0.5 * v)) === 0;
    row('recovery: two interleaved channels apart again', sb?.channels.length ?? 0, 'channels', 'bit-exact', stOk);

    /* A torn journal: the newer slot is cut short; the older one still holds the take. */
    const j0 = await m.readJournal(store, 'take-a');
    const newer = `journal-${j0.seq % 2}.json`;
    await truncate(join(root, 'cantorium', 'rec', 'take-a', newer), 10);
    const torn = await m.recoverTake({ store, takeId: 'take-a' });
    row('recovery: newest journal slot torn → the other slot is used', torn?.frames ?? 0, 'frames', `= ${voice.length}`, torn !== null && torn.frames === voice.length && maxDiff(torn.channels[0], voice) === 0);

    /* A missing chunk in the middle: silence in its place, the time line stays. */
    await unlink(join(root, 'cantorium', 'rec', 'take-st', '1.f32'));
    const gap = await m.recoverTake({ store, takeId: 'take-st' });
    const gapOk = gap !== null && gap.frames === voice.length && gap.missing === SR && gap.channels[0][SR + 100] === 0 && gap.channels[0][2 * SR + 5] === voice[2 * SR + 5];
    row('recovery: missing middle chunk filled with silence, time line kept', gap?.missing ?? -1, 'frames', `= ${SR} missing, length unchanged`, gapOk);

    /* The store fails after a few appends: the writer goes on in memory; both stores together give the whole take. */
    const failing = folderStore(join(root, 'failing'), 7);
    const mem = m.memoryChunkStore();
    let warned = 0;
    const f = new m.ChunkWriter(failing, start('take-fail'), { fallback: mem, onFail: () => { warned += 1; } });
    await f.begin();
    await pushAll(f, voice, 1, voice.length);
    await f.finish(0);
    const raw = await m.readTake(f.stores, 'take-fail');
    const failOk = raw !== null && raw.frames === voice.length && maxDiff(raw.channels[0], voice) === 0 && warned === 1 && raw.journal.finished && f.stores.length === 2;
    row('chunks: store fails mid-take → goes on in memory, take whole', raw?.frames ?? 0, 'frames', `= ${voice.length}, one warning`, failOk);

    /* Finding and discarding. */
    const found = await m.findTakes([store]);
    const ids = found.map((x) => x.takeId).sort();
    await m.discardTake(store, 'take-crash');
    const after = (await m.findTakes([store])).map((x) => x.takeId).sort();
    row('recovery: takes found on opening, discarded after saving', ids.length, 'takes', 'take-a, take-crash, take-st → without take-crash', sameArrays(ids, ['take-a', 'take-crash', 'take-st']) && sameArrays(after, ['take-a', 'take-st']));

    /* A take being written — under its Web Lock, in this or another tab — is not offered (so never thrown away). */
    const release = await m.lockTake('take-a');
    const whileHeld = (await m.findTakes([store])).map((x) => x.takeId).sort();
    release?.();
    await new Promise((r) => setTimeout(r, 20)); /* a lock goes a moment after its release */
    const afterRelease = (await m.findTakes([store])).map((x) => x.takeId).sort();
    row('recovery: a take being written (Web Lock) is left alone', whileHeld.length, 'takes', 'take-st while take-a is held → both after', release !== null && sameArrays(whileHeld, ['take-st']) && sameArrays(afterRelease, ['take-a', 'take-st']));

    /* Files still held by a writer going away: not offered; reading them throws (never silence in their place). */
    const heldChunks = { ...store, async read(path) { if (path.endsWith('.f32')) throw new Error('held'); return store.read(path); } };
    const heldAll = { ...store, async read() { throw new Error('held'); } };
    let threw = false;
    try { await m.recoverTake({ store: heldChunks, takeId: 'take-a' }); } catch { threw = true; }
    const offered = (await m.findTakes([heldAll], new Set())).length;
    row('recovery: files that cannot be read yet → not offered, never silence', offered, 'takes', '= 0 offered; reading throws', offered === 0 && threw);

    /* Cost of writing while recording: chunks + meters (with true peak) for 3 minutes. */
    const long = new Float32Array(SR * 180);
    for (let i = 0; i < long.length; i += 1) long[i] = 0.3 * Math.sin(i * 0.0571) + 0.05 * Math.sin(i * 0.31);
    const memW = new m.ChunkWriter(m.memoryChunkStore(), start('take-long'));
    const meter = new m.Meter(SR, 1);
    const t0 = performance.now();
    await memW.begin();
    for (let at = 0; at < long.length; at += 1024) {
      const n = Math.min(1024, long.length - at);
      const blk = long.subarray(at, at + n);
      if (memW.push(blk, n)) await memW.flush();
      meter.push(blk, n);
    }
    await memW.finish(0);
    const ms = performance.now() - t0;
    row('writer: chunks + meters per second of audio', ms / 180, 'ms/s', '≤ 20 ms/s (< 2 % of a core)', ms / 180 <= 20);
  }

  /* -- transport -------------------------------------------------------------------------------------------------------------- */
  {
    const s44 = m.meterScore(120, 4, 4, 32);
    const s68 = m.meterScore(90, 6, 8, 32);
    const c1 = m.countInSeconds(s44, 0, 1), c2 = m.countInSeconds(s68, 0, 2), c3 = m.countInSeconds(m.meterScore(100, 3, 4, 8), 6, 2);
    row('transport: count-in 1 bar 4/4 at 120', c1, 's', '= 2', Math.abs(c1 - 2) < 1e-9);
    row('transport: count-in 2 bars 6/8 at ♩ = 90', c2, 's', '= 4', Math.abs(c2 - 4) < 1e-9);
    row('transport: count-in 2 bars 3/4 at 100', c3, 's', '= 3.6', Math.abs(c3 - 3.6) < 1e-9);
    const pr = m.preRollOnBeat(s44, 10, 1.2);
    row('transport: pre-roll rounded up to whole beats', pr, 's', '1.2 s at 120 → 1.5', Math.abs(pr - 1.5) < 1e-9);

    const plan = m.planTake({ from: 10, to: 20, end: 60, preRollS: 2, countInS: 2, referenceS: 1, punch: true, fadeMs: 10 });
    const planOk = plan.lead === 3 && plan.playFrom === 8 && plan.recordFrom === 1 && Math.abs(plan.recordTo - 15.5) < 1e-9 && plan.punch?.from === 10 && plan.punch?.to === 20;
    row('transport: punch plan (ref 1 s, count-in 2 s, pre-roll 2 s, 10–20 s)', plan.recordTo, 's (τ stop)', 'lead 3, play from 8, record τ 1 → 15.5, punch 10–20', planOk);
    let rt = 0;
    for (const s of [-1.5, 0, 8, 9.75, 19.9]) rt = Math.max(rt, Math.abs(m.sessionAt(plan, m.tauAt(plan, s)).session - s));
    row('transport: session ↔ transport time round trip', rt, 's', '≤ 1e-9', rt <= 1e-9);
    const t0 = 100;
    const at = m.placeTake(plan, t0, t0 + plan.recordFrom, 12);
    row('transport: take placed with the latency taken off', at, 's', '= 8 − 2 − 0.012 = 5.988', Math.abs(at - 5.988) < 1e-9);

    /* A cycle 4–8 s, 3 passes; the capture's samples carry the session time they captured. */
    const cyc = m.planTake({ from: 4, to: 8, end: 60, preRollS: 1, countInS: 2, cycle: true, passes: 3 });
    const lat = 10;
    const startAt = t0 + cyc.recordFrom;
    const frames = Math.round((cyc.recordTo - cyc.recordFrom) * SR);
    const cap = new Float32Array(frames);
    for (let i = 0; i < frames; i += 1) cap[i] = m.sessionAt(cyc, startAt - t0 + i / SR - lat / 1000).session;
    const lanes = m.cycleLanes(cyc, t0, startAt, frames, SR, lat);
    let worst = 0;
    for (const l of lanes) {
      for (let j = 0; j < l.length; j += 97) {
        const want = l.at + j / SR;
        if (want < cyc.cycle.from + 0.001 || want > cyc.cycle.to - 0.001) continue;
        worst = Math.max(worst, Math.abs(cap[l.start + j] - want) * SR);
      }
    }
    const lanesOk = lanes.length === 3 && Math.abs(lanes[1].at - 3.75) < 1e-6 && Math.abs(lanes[2].at - 3.75) < 1e-6 && worst <= 1.01 && !lanes[2].partial;
    row('transport: cycle 4–8 s × 3 → lanes on the right session time', worst, 'samples', '3 lanes, each sample within ±1 of its session time', lanesOk);
    const stopped = m.cycleLanes(cyc, t0, startAt, Math.round((cyc.lead + cyc.preRollS + 4 + 4 + 0.3 - cyc.recordFrom + lat / 1000) * SR), SR, lat);
    row('transport: cycle stopped 0.3 s into pass 3 → that pass left out', stopped.length, 'lanes', '= 2 (a pass needs ≥ 0.5 s)', stopped.length === 2);

    const comp = m.punchComp([{ take: 'a', from: -2, to: 30, fadeMs: 0 }], 'b', 10, 20, 10);
    const compOk = comp.length === 3 && comp[0].take === 'a' && comp[0].to === 10 && comp[1].take === 'b' && comp[1].from === 10 && comp[1].to === 20 && comp[2].take === 'a' && comp[2].from === 20 && comp[2].fadeMs === 10;
    row('transport: punch into a comp splits the lane underneath', comp.length, 'segments', 'a −2–10 · b 10–20 · a 20–30', compOk);

    const ss = new m.SilenceStop(3);
    let when = null;
    for (let k = 0; k < 1000 && when === null; k += 1) {
      const t = k * 0.02;
      const db = t < 2 ? -60 : t < 3 ? -20 : -62;
      if (ss.push(db, 0.02)) when = t;
    }
    row('transport: auto-stop after 3 s of silence (only after singing)', when ?? -1, 's', '≈ 6 (sang 2–3 s)', when !== null && Math.abs(when - 6) < 0.05);
  }

  /* -- meters, gain advice, room tone ---------------------------------------------------------------------------------------- */
  {
    const n = SR;
    const isp = new Float32Array(n);
    for (let i = 0; i < n; i += 1) isp[i] = Math.sin((Math.PI / 2) * i + Math.PI / 4);
    const meter = new m.Meter(SR, 1);
    meter.push(isp, n);
    const r = meter.reading();
    row('meters: inter-sample peak sine (fs/4, 45°) — sample peak', r.peakDb, 'dBFS', '≈ −3.01', Math.abs(r.peakDb + 3.0103) < 0.01);
    row('meters: inter-sample peak sine — true peak (4× polyphase)', r.truePeakDb, 'dBTP', '0 ± 0.3', Math.abs(r.truePeakDb) <= 0.3);
    const s997 = new Float32Array(n);
    for (let i = 0; i < n; i += 1) s997[i] = 0.5 * Math.sin((2 * Math.PI * 997 * i) / SR);
    const m2 = new m.Meter(SR, 1);
    m2.push(s997, n);
    const r2 = m2.reading();
    row('meters: 997 Hz sine at −6.02 dBFS — RMS', r2.rmsDb, 'dBFS', '−9.03 ± 0.05', Math.abs(r2.rmsDb + 9.0309) < 0.05);
    row('meters: 997 Hz sine at −6.02 dBFS — true peak', r2.truePeakDb, 'dBTP', '−6.02 ± 0.1', Math.abs(r2.truePeakDb + 6.0206) < 0.1);
    const m3 = new m.Meter(SR, 2);
    const clip = new Float32Array(256 * 2).fill(0.2);
    clip[101] = 1.0;
    m3.push(clip, 256);
    const held = m3.reading().clip && m3.reading().clip;
    m3.resetClip();
    const cleared = !m3.reading().clip;
    row('meters: clip held until reset (2 ch)', held && cleared ? 1 : 0, '', 'held, then cleared', held && cleared && m3.take().clipped && m3.take().clips === 1);
    const lv = m.levelsOf([isp]);
    row('meters: levels of a finished take (true peak)', lv.truePeakDb, 'dBTP', '0 ± 0.3', Math.abs(lv.truePeakDb) <= 0.3);

    const cases = [[-2, false, 'hot', -10], [-0.4, false, 'clip', -12], [-12, false, 'good', 0], [-24, false, 'low', 12], [-40, false, 'veryLow', 28], [-80, false, 'none', 0], [-8, true, 'clip', -6]];
    const wrong = cases.filter(([p, c, st, ch]) => { const a = m.gainAdvice(p, c); return a.state !== st || a.changeDb !== ch; });
    row('gain advice: peaks around −12 dBFS (7 cases)', wrong.length, 'wrong', '= 0', wrong.length === 0);

    let seed = 99;
    const noise = (db, len) => { const g = 10 ** (db / 20) * Math.sqrt(3); const x = new Float32Array(len); for (let i = 0; i < len; i += 1) { seed = (seed * 1664525 + 1013904223) >>> 0; x[i] = (seed / 4294967296 * 2 - 1) * g; } return x; };
    const quiet = m.analyseRoomTone(noise(-60, SR * 3), SR);
    const loud = m.analyseRoomTone(noise(-50, SR * 3), SR);
    row('room tone: −60 dBFS noise floor measured', quiet.noiseDb, 'dBFS', '−60 ± 1, no warning', Math.abs(quiet.noiseDb + 60) <= 1 && !quiet.warning);
    row('room tone: −50 dBFS → warning (above −55)', loud.noiseDb, 'dBFS', 'warning', loud.warning && loud.key.endsWith('.noisy'));
    const cough = noise(-62, SR * 3);
    for (let i = SR; i < SR * 1.2; i += 1) cough[i] += 0.1 * Math.sin(i * 0.05);
    const ct = m.analyseRoomTone(cough, SR);
    row('room tone: a 0.2 s cough does not raise the floor', ct.noiseDb, 'dBFS', '≤ −60', ct.noiseDb <= -60 && !ct.warning);
    const hum = noise(-72, SR * 3);
    for (let i = 0; i < hum.length; i += 1) hum[i] += 0.008 * Math.sin((2 * Math.PI * 50 * i) / SR) + 0.004 * Math.sin((2 * Math.PI * 100 * i) / SR);
    const ht = m.analyseRoomTone(hum, SR);
    row('room tone: mains hum named', ht.humHz ?? 0, 'Hz', '= 50, key hum', ht.humHz === 50 && ht.key.endsWith('.hum'));

    const ir = m.reverbImpulse(SR);
    const e = (x, a, b) => { let s = 0; for (let i = a; i < b; i += 1) s += x[i] * x[i]; return s; };
    const decay = 10 * Math.log10(e(ir[0], ir[0].length - SR / 10, ir[0].length) / e(ir[0], 0, SR / 10));
    row('monitor: reverb impulse decays', decay, 'dB', '≤ −40 (last vs first 100 ms)', decay <= -40);
  }

  /* -- live pitch feed -------------------------------------------------------------------------------------------------------- */
  {
    /* A tracker that reports the input sample at each 5 ms frame (the ramp = take time), and costs fake time. */
    let clock = 0;
    const tracker = (costMs) => () => {
      let pos = 0;
      return { push(block) { clock += (costMs * block.length) / 1024; const out = []; for (let i = 0; i < block.length; i += 1) { if ((pos + i) % 240 === 0) out.push({ t: (pos + i) / SR, cents: block[i], conf: 1 }); } pos += block.length; return out; } };
    };
    const runFeed = (costMs) => {
      clock = 0;
      const feed = new m.LiveFeed(SR, tracker(costMs), { clock: () => clock });
      const frames = [];
      const blk = new Float32Array(1024);
      for (let b = 0; b < 400; b += 1) {
        for (let i = 0; i < 1024; i += 1) blk[i] = (b * 1024 + i) / SR;
        feed.push(blk, 1024, b * 1024);
        frames.push(...feed.pump());
        clock += 21.33;
      }
      const err = frames.reduce((w, f) => Math.max(w, Math.abs(f.t - f.cents)), 0);
      return { frames, err, skipped: feed.skipped };
    };
    const ok = runFeed(1);
    const slow = runFeed(30);
    row('live: tracker keeps up — frames, none skipped', ok.frames.length, 'frames', `= ${Math.ceil((400 * 1024) / 240)}, 0 skipped`, ok.skipped === 0 && ok.frames.length === Math.ceil((400 * 1024) / 240) && ok.err < 1e-6);
    row('live: tracker at 140 % of real time — the live view skips', (slow.skipped / (400 * 1024)) * 100, '% of audio', '≈ 64 % skipped (half a core), frame times exact', slow.skipped > 0.5 * 400 * 1024 && slow.skipped < 0.75 * 400 * 1024 && slow.err < 1e-6 && slow.frames.length > 0);
    /* The real tracker (dsp/live.ts) through the feed, on a sung line with known pitch. */
    const sung = m.synthVoice([{ midi: 60, start: 0.1, end: 0.9, vowel: 'a' }, { midi: 64, start: 1.0, end: 1.9, vowel: 'o' }, { midi: 67, start: 2.0, end: 2.9, vowel: 'e' }], { sr: SR, tail: 0.1, seed: 11, vibrato: null });
    const realFeed = new m.LiveFeed(SR, () => new m.LiveTracker(SR, 440));
    const got = [];
    const tReal = performance.now();
    for (let at = 0; at < sung.audio.length; at += 1024) { const n = Math.min(1024, sung.audio.length - at); realFeed.push(sung.audio.subarray(at, at + n), n, at); got.push(...realFeed.pump()); }
    const realMs = performance.now() - tReal;
    const errs = [];
    for (const fr of got) { const k = Math.round(fr.t / sung.truth.hop); const truth = sung.truth.cents[k]; if (Number.isFinite(fr.cents) && Number.isFinite(truth)) errs.push(Math.abs(fr.cents - truth)); }
    errs.sort((a, b) => a - b);
    const med = errs.length ? errs[Math.floor(errs.length / 2)] : NaN;
    const perS = got.length / (sung.audio.length / SR);
    row('live: real LiveTracker through the feed — frames per second', perS, 'frames/s', '≥ 95 (10 ms frames), none skipped', perS >= 95 && realFeed.skipped === 0 && !realFeed.off);
    row('live: real LiveTracker through the feed — median pitch error', med, 'ct', '≤ 10 on voiced frames', med <= 10);
    row('live: real LiveTracker cost', realMs / (sung.audio.length / SR), 'ms/s', 'information', null);
    const bad = new m.LiveFeed(SR, () => ({ push() { throw new Error('not built yet'); } }));
    bad.push(new Float32Array(1024), 1024, 0);
    const none = bad.pump();
    row('live: a failing tracker switches the live view off', bad.off ? 1 : 0, '', 'off, no error', bad.off && none.length === 0);
  }

  /* -- headphone mix ---------------------------------------------------------------------------------------------------------- */
  {
    const a = new Float32Array(100).fill(1);
    const st = [new Float32Array(100).fill(0.5), new Float32Array(100).fill(-0.5)];
    const sources = [
      { id: 'guide:P1/1', kind: 'guide', audio: [a], at: 0.001, levelDb: -6.0206, pan: -1 },
      { id: 'track:t', kind: 'track', audio: st, at: 0, levelDb: 0, pan: 0 },
      { id: 'click', kind: 'click', audio: [a], at: 0, levelDb: 0, pan: 0, mute: true }
    ];
    const [L, R] = m.mixDown(sources, 1000, 0, 120);
    const [g0, g1] = m.panGains(0.3);
    const mixOk = Math.abs(L[0] - 0.5) < 1e-6 && Math.abs(R[0] + 0.5) < 1e-6 && Math.abs(L[1] - 1.0) < 1e-4 && Math.abs(R[1] + 0.5) < 1e-6 && L[100] === 0.5 && L[101] === 0 && Math.abs(g0 * g0 + g1 * g1 - 1) < 1e-12;
    row('headphone mix: levels, constant-power pan, mute, offsets', mixOk ? 1 : 0, '', 'exact sums', mixOk);
    const span = m.sourceSpan(sources[0], 1000, -0.01, 20);
    row('headphone mix: a source cut to a loop span (zero-padded)', span[0][10], '', 'sample 10 = 0, 11 = 1', span[0][10] === 0 && span[0][11] === 1);
  }

  /* -- calibration arithmetic ------------------------------------------------------------------------------------------------- */
  {
    const lat = m.realLatency;
    const played = lat.mls(m.MLS_ORDER).map((v) => v * 0.25);
    const playedStart = Math.round(1.3 * SR), capturedStart = playedStart - 4800, delay = 1234;
    const captured = new Float32Array(4800 + delay + played.length + SR / 2);
    let seed = 7;
    for (let i = 0; i < captured.length; i += 1) { seed = (seed * 1664525 + 1013904223) >>> 0; captured[i] = (seed / 4294967296 - 0.5) * 0.004; }
    for (let i = 0; i < played.length; i += 1) captured[4800 + delay + i] += 0.6 * played[i];
    const run = m.latencyFromCapture(played, captured, capturedStart, playedStart, SR);
    row(`calibration: simulated loopback, 1234 samples${L}`, run.samples, 'samples', '1234 ± 1', Math.abs(run.samples - delay) <= 1);
    const late = m.latencyFromCapture(played, captured.subarray(2400), capturedStart + 2400, playedStart, SR);
    row(`calibration: same, capture began later (frame bookkeeping)${L}`, late.samples, 'samples', '1234 ± 1', Math.abs(late.samples - delay) <= 1);
    const runs = [1234, 1234.3, 1233.8, 1234.1, 1233.9].map((s) => ({ samples: s, ms: (s / SR) * 1000, clarity: 20 }));
    const sum = m.summarizeCalibration(runs);
    row(`calibration: five runs summarised${L}`, sum.latencyMs, 'ms', `${((1234 / SR) * 1000).toFixed(3)} ms, verdict good`, Math.abs(sum.samples - 1234) <= 0.31 && sum.verdict === 'good');
    const unclear = m.summarizeCalibration(runs.map((r, i) => ({ ...r, clarity: i < 3 ? 1.2 : 20 })));
    row(`calibration: unclear runs → "unclear"${L}`, unclear.used, 'runs used', '< 3 → unclear', unclear.verdict === 'unclear');

    /* Drift: the capture runs 25 ppm fast. */
    const dsig = m.driftSignal(SR, 20);
    const fastCap = m.resample(dsig, 1e6, 1e6 + 25);
    const drift = m.driftFromCapture(dsig, fastCap, 0, 0, SR);
    row(`calibration: drift of a capture running 25 ppm fast${L}`, drift.ppm, 'ppm', '25 ± 3', Math.abs(drift.ppm - 25) <= 3);
    const prof = m.makeProfile({ inputId: 'in', inputLabel: 'Mic', outputId: 'out', outputLabel: 'Phones', channel: 0, sampleRate: SR, bufferSize: 128 }, sum, 25, new Date('2026-12-25T10:00:00Z'));
    row('calibration: device profile written', prof.latencyMs, 'ms', 'latency, spread, drift, date', prof.driftPpm === 25 && prof.measuredAt === '2026-12-25T10:00:00.000Z' && prof.spreadMs === sum.spreadMs);

    /* Bleed: the take is the voice plus some of what played. */
    const v0 = m.synthVoice([{ midi: 64, start: 0.1, end: 1.9, vowel: 'a' }], { sr: SR, tail: 0.2, seed: 5 }).audio;
    const mix0 = m.synthVoice([{ midi: 57, start: 0.05, end: 1.95, vowel: 'o' }], { sr: SR, tail: 0.2, seed: 9 }).audio;
    const nb = Math.min(v0.length, mix0.length);
    const v = v0.slice(0, nb), mix = mix0.slice(0, nb);
    const take = (k) => v.map((x, i) => x + k * mix[i]);
    const b0 = m.bleedCheck(v, mix, SR), b1 = m.bleedCheck(take(0.12), mix, SR), b2 = m.bleedCheck(take(0.6), mix, SR);
    row(`bleed: none / some / much of the mix in the take${L}`, b1.correlation, 'corr.', `${b0.level} < ${b1.level} < ${b2.level} (none < … < clear)`, b0.level === 'none' && b2.level === 'clear' && b0.correlation < b1.correlation && b1.correlation < b2.correlation);
    const silentMix = m.bleedCheck(v, new Float32Array(v.length), SR);
    row('bleed: nothing played → no bleed', silentMix.correlation, 'corr.', '= 0', silentMix.correlation === 0 && silentMix.level === 'none');

    /* A take recovered with a measured drift is corrected; a cycle take splits into lanes. */
    const raw = { journal: { format: 'recreatio.cantorium.rec', v: 1, seq: 3, takeId: 'd', sr: SR, channels: 1, inputChannels: [0], chunkFrames: SR, device: null, latencyMs: 5, driftPpm: 40, started: '', startFrame: 4800, startAt: 0.1, chunks: 2, frames: SR * 2, dropped: 0, finished: true, updated: '' }, channels: [new Float32Array(SR * 2).fill(0.1)], frames: SR * 2, missing: 0 };
    const fin = m.finalizeTake(raw);
    row(`recovery: a measured drift is corrected on the take${L}`, fin.frames, 'frames', `${SR * 2} × (1 − 40e-6) ± 2`, Math.abs(fin.frames - SR * 2 * (1 - 40e-6)) <= 2 && fin.driftPpm === 40 && fin.startAt === 0.1);
  }

  /* -- capabilities and the ready check --------------------------------------------------------------------------------------- */
  const emitted = new Set();
  {
    const F = function () {};
    const ctor = (methods) => { const c = function () {}; for (const k of methods) c.prototype[k] = F; return c; };
    const chrome = {
      isSecureContext: true, crossOriginIsolated: false, SharedArrayBuffer: F, AudioWorkletNode: F, OfflineAudioContext: F, WebAssembly: {}, indexedDB: {},
      AudioEncoder: F, AudioDecoder: F, AudioContext: ctor(['setSinkId']), HTMLMediaElement: ctor(['setSinkId']), FileSystemFileHandle: ctor(['createWritable']),
      navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0', userAgentData: { mobile: false }, maxTouchPoints: 0, gpu: {}, mediaDevices: { getUserMedia: F }, storage: { getDirectory: F, estimate: F, persist: F } }
    };
    const firefox = { ...chrome, AudioEncoder: undefined, AudioDecoder: undefined, AudioContext: ctor([]), navigator: { ...chrome.navigator, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0', userAgentData: undefined, gpu: undefined, mediaDevices: { getUserMedia: F, selectAudioOutput: F } } };
    const safari = { ...chrome, AudioContext: ctor([]), HTMLMediaElement: ctor([]), FileSystemFileHandle: ctor([]), navigator: { ...chrome.navigator, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15', userAgentData: undefined } };
    const android = { ...chrome, Capacitor: { isNativePlatform: () => true }, navigator: { ...chrome.navigator, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', userAgentData: { mobile: true }, maxTouchPoints: 5 } };
    const insecure = { ...chrome, isSecureContext: false };
    const isolated = { ...chrome, crossOriginIsolated: true };
    const cc = m.detectCaps(chrome), cf = m.detectCaps(firefox), cs = m.detectCaps(safari), ca = m.detectCaps(android), ci = m.detectCaps(insecure), cx = m.detectCaps(isolated);
    for (const c of [cc, cf, cs, ca, ci, cx]) for (const g of m.capGaps(c)) emitted.add(g.key);
    for (const mode of ['studio', 'reduced', 'rough']) emitted.add(`cantoriumEngine.mode.${mode}`);
    const gapIds = (c) => m.capGaps(c).map((g) => `${g.level}:${g.id}`);
    const capsOk =
      m.studioMode(cc) === 'studio' && m.capturePath(cc) === 'port' && !gapIds(cc).some((g) => g.startsWith('block') || g.startsWith('warn')) &&
      m.studioMode(cf) === 'reduced' && cf.browser === 'firefox' && gapIds(cf).includes('info:outputByElement') && cf.selectOutput &&
      m.studioMode(cs) === 'reduced' && cs.browser === 'safari' && gapIds(cs).includes('warn:noOutputChoice') && !cs.opfsWritable &&
      m.studioMode(ca) === 'rough' && ca.phone && ca.app && gapIds(ca).includes('warn:phone') &&
      gapIds(ci)[0] === 'block:insecure' && m.capturePath(cx) === 'sab' && cx.wasmThreads && !cc.wasmThreads;
    row('caps: Chrome/Edge, Firefox, Safari, Android app, http, isolated', [m.studioMode(cc), m.studioMode(cf), m.studioMode(cs), m.studioMode(ca)].join('/'), '', 'studio/reduced/reduced/rough, path port (sab when isolated)', capsOk);
    const wcaps = m.withWorkerCaps(cc, { opfsSync: true, opfs: true, idb: true });
    row('caps: the writer worker adds what only workers see (OPFS sync)', wcaps.opfsSync ? 1 : 0, '', 'opfsSync from the worker', wcaps.opfsSync === true && cc.opfsSync === null);

    const now = Date.parse('2026-12-25T12:00:00Z');
    const profile = { inputId: 'mic1', inputLabel: 'Focusrite In 1', outputId: 'ph1', outputLabel: 'Focusrite Out', channel: 0, sampleRate: 48000, bufferSize: 128, latencyMs: 9.8, spreadMs: 0.1, driftPpm: 0, measuredAt: '2026-12-20T12:00:00Z' };
    const good = {
      caps: wcaps, permission: 'granted', inputs: [{ id: 'mic1', label: 'Focusrite In 1', group: 'g1' }, { id: 'default', label: 'Laptop mic', group: 'g0' }],
      outputs: [{ id: 'ph1', label: 'Focusrite Out', group: 'g1' }], inputId: 'mic1', outputId: 'ph1', sampleRate: 48000, profile, driftMeasured: false,
      headphones: true, level: { peakDb: -11, clipped: false }, roomTone: { noiseDb: -66, humHz: null }, storage: { quota: 50e9, usage: 2e9 }, persisted: true, now
    };
    const g = m.readyCheck(good);
    const scen = [
      ['all good', good, true, null],
      ['31 days old', { ...good, profile: { ...profile, measuredAt: '2026-11-24T11:00:00Z' } }, false, ['calibration', 'todo', 'old']],
      ['other devices', { ...good, inputId: 'default' }, false, ['calibration', 'todo', 'otherDevices']],
      ['ids changed, same labels', { ...good, inputId: 'x9', outputId: 'y9', inputs: [{ id: 'x9', label: 'Focusrite In 1', group: 'g1' }], outputs: [{ id: 'y9', label: 'Focusrite Out', group: 'g1' }] }, true, ['calibration', 'ok', 'fresh']],
      ['other rate', { ...good, sampleRate: 44100 }, false, ['calibration', 'todo', 'otherRate']],
      ['no headphones', { ...good, headphones: false }, false, ['headphones', 'todo', 'confirm']],
      ['clipping', { ...good, level: { peakDb: -0.2, clipped: true } }, false, ['level', 'fail', 'clip']],
      ['150 MB free', { ...good, storage: { quota: 2.15e9, usage: 2e9 } }, false, ['storage', 'fail', 'full']],
      ['noisy room', { ...good, roomTone: { noiseDb: -48, humHz: 50 } }, true, ['roomTone', 'warn', 'hum']],
      ['two clocks, drift corrected', { ...good, outputs: [{ id: 'ph1', label: 'USB phones', group: 'g7' }], profile: { ...profile, outputLabel: 'USB phones', driftPpm: 31 } }, true, ['drift', 'warn', 'corrected']],
      ['mic blocked', { ...good, permission: 'denied' }, false, ['permission', 'fail', 'denied']],
      ['phone', { ...good, caps: m.detectCaps(android) }, true, ['browser', 'warn', 'phone']],
      ['no calibration, no level, no room tone', { ...good, profile: null, level: null, roomTone: null, storage: null, persisted: null, sampleRate: null }, false, ['calibration', 'todo', 'none']]
    ];
    const failed = [];
    for (const [name, facts, ready, item] of scen) {
      const r = m.readyCheck(facts);
      for (const i of r.items) emitted.add(i.key);
      let ok = r.ready === ready;
      if (item !== null) { const it = r.items.find((x) => x.id === item[0]); ok = ok && it !== undefined && it.state === item[1] && it.key.endsWith(`.${item[2]}`); }
      if (!ok) failed.push(name);
    }
    row('ready: "everything ready" check (13 situations)', failed.length, 'wrong', failed.length === 0 ? '= 0' : `= 0 (wrong: ${failed.join(', ')})`, failed.length === 0 && g.items.length === 12);
    for (const st of ['none', 'veryLow', 'low', 'good', 'hot', 'clip']) emitted.add(`cantoriumEngine.gain.${st}`);
    for (const k of ['quiet', 'noisy', 'hum']) emitted.add(`cantoriumEngine.roomTone.${k}`);
    for (const k of ['good', 'unsteady', 'unclear']) emitted.add(`cantoriumEngine.calibration.${k}`);
    for (const k of ['none', 'mild', 'clear']) emitted.add(`cantoriumEngine.bleed.${k}`);
    for (const k of ['opfs-sync', 'opfs', 'idb', 'memory']) emitted.add(`cantoriumEngine.storage.${k}`);
    for (const k of ['sab', 'port']) emitted.add(`cantoriumEngine.path.${k}`);
  }

  /* -- words: every key the engine names exists in en, de and pl -------------------------------------------------------------- */
  {
    const dir = join(kit.FRONTEND, 'src', 'app', 'cantorium', 'engine');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts'))) {
      const text = readFileSync(join(dir, f), 'utf8');
      for (const mm of text.matchAll(/['`](cantoriumEngine\.[A-Za-z0-9.-]+)['`]/g)) emitted.add(mm[1]);
    }
    const dicts = Object.fromEntries(['en', 'de', 'pl'].map((l) => [l, JSON.parse(readFileSync(join(kit.FRONTEND, 'src', 'locales', l, 'cantoriumEngine.json'), 'utf8'))]));
    const find = (d, key) => key.split('.').slice(1).reduce((o, k) => (o === undefined || typeof o === 'string' ? undefined : o[k]), d);
    const missing = [];
    for (const key of emitted) for (const l of ['en', 'de', 'pl']) { const v = find(dicts[l], key); if (v === undefined) missing.push(`${l}:${key}`); }
    row('words: engine keys present in en, de, pl', emitted.size, 'keys', missing.length === 0 ? 'all present' : `missing: ${missing.slice(0, 6).join(', ')}`, missing.length === 0);
  }

  return rows;
}
