/**
 * 2026-12-25 — THE CANTORIUM'S BENCHMARK (documentation/CANTORIUM.md "Checks and benchmarks"): one command that runs the analysis
 * on (1) synthetic renderings of the score fixtures in `scripts/fixtures/music/` — every voice sung by `synthVoice` with known
 * detunes and timing errors — and (2) the owner's own recordings in `scripts/fixtures/cantorium/own/`, and prints what it found.
 *
 *   node scripts/cantorium-bench.mjs            both
 *   node scripts/cantorium-bench.mjs synthetic  only the fixtures
 *   node scripts/cantorium-bench.mjs own        only the own recordings
 *
 * Own recordings: `<piece>__<voice>.wav` beside `<piece>.musicxml` (or `.mxl`) — `<voice>` is the part's name or id as the
 * score has it ("Tenor", "P3"); a WAV without a score is analysed in free mode. Results go to `scripts/cantorium/bench-results.json`.
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import { useLocale } from './i18n-node.mjs';
import { bundle, cleanup, APP, FIXTURES, FRONTEND } from './cantorium/kit.mjs';

useLocale('pl');
const wanted = process.argv.slice(2);
const doSynthetic = wanted.length === 0 || wanted.includes('synthetic');
const doOwn = wanted.length === 0 || wanted.includes('own');

const m = await bundle(`
  export { readScoreFile } from '${APP}music/score/mxl';
  export { voicesOf, timedNotes } from '${APP}music/score/tempo';
  export { analyseTake } from '${APP}cantorium/dsp/pipeline';
  export { decodeWav } from '${APP}cantorium/dsp/codec/wav';
  export { synthVoice, rng } from '${APP}cantorium/bench/synthVoice';
  export { SOLO_THRESHOLDS, STACK_THRESHOLDS } from '${APP}cantorium/dsp/types';
`, 'bench');

const SR = 48000;
const VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'y']);
/** The first vowel of a syllable as a synthVoice vowel (Polish ą/ę/ó → a/e/u). */
function vowelOf(text) {
  const plain = (text ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
  for (const ch of plain) if (VOWELS.has(ch)) return ch;
  return 'a';
}
/** A leading consonant synthVoice knows. */
function consonantOf(text) {
  const plain = (text ?? '').toLowerCase();
  if (plain.startsWith('sz')) return 'sz';
  const c = plain[0];
  return ['s', 't', 'k', 'p', 'm', 'n', 'l', 'w'].includes(c) ? c : undefined;
}
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length === 0 ? NaN : s[Math.floor(s.length / 2)]; };
const r1 = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : x);

async function scores() {
  const dir = join(FIXTURES, 'music');
  if (!existsSync(dir)) return [];
  const names = (await readdir(dir)).filter((f) => /\.(musicxml|mxl|xml)$/i.test(f));
  const out = [];
  for (const name of names) out.push({ name, score: await m.readScoreFile(new Uint8Array(await readFile(join(dir, name))), name) });
  return out;
}

/** One voice sung by synthVoice with known errors, analysed against its own notes. */
function synthetic(name, score, v, seed) {
  const targets = m.timedNotes(score, v.partId, v.voice).filter((n) => n.midi !== null && !n.unpitched);
  if (targets.length < 4) return null;
  const rand = m.rng(seed);
  const injected = targets.map(() => {
    const p = rand();
    const detune = p < 0.5 ? 0 : p < 0.7 ? (rand() < 0.5 ? -1 : 1) * (4 + rand() * 3) : (rand() < 0.5 ? -1 : 1) * (14 + rand() * 20);
    const q = rand();
    const late = q < 0.7 ? 0 : (rand() < 0.5 ? -1 : 1) * (15 + rand() * 30);
    return { detune, late: late / 1000 };
  });
  const lead = 0.6;
  const notes = targets.map((n, i) => ({
    midi: n.midi, start: lead + n.start + injected[i].late, end: lead + n.end - 0.03, vowel: vowelOf(n.lyric),
    consonant: consonantOf(n.lyric), detune: injected[i].detune
  }));
  const { audio, truth } = m.synthVoice(notes, { sr: SR, vibrato: { rate: 5.4, extent: 35 }, noiseDb: -60, seed });
  const shifted = targets.map((n) => ({ ...n, start: n.start + lead, end: n.end + lead }));
  const t0 = performance.now();
  const a = m.analyseTake(audio, SR, { role: 'lead', targets: shifted, thresholds: m.SOLO_THRESHOLDS });
  const ms = performance.now() - t0;
  const byId = new Map(a.align.notes.map((n) => [n.id, n]));
  let mapped = 0, onsetErr = [], centerErr = [], found = 0, shouldFind = 0, falseHits = 0, clean = 0;
  for (let i = 0; i < targets.length; i++) {
    const sung = byId.get(`t${i}`);
    if (sung !== undefined) {
      mapped += 1;
      onsetErr.push(Math.abs(sung.start - truth.vowelOnsets[i]) * 1000);
    }
    const shape = a.shapes.find((s) => s.id === `t${i}`);
    if (shape !== undefined && Number.isFinite(shape.center)) centerErr.push(Math.abs(shape.center - truth.centers[i]));
    const pitchSugg = a.suggestions.find((s) => s.note === `t${i}` && s.kind === 'pitch');
    const big = Math.abs(injected[i].detune) >= m.SOLO_THRESHOLDS.pitchLeave;
    if (big) { shouldFind += 1; if (pitchSugg !== undefined && Math.sign(pitchSugg.edit?.centerOffsetCents ?? 0) === -Math.sign(injected[i].detune)) found += 1; }
    else { clean += 1; if (pitchSugg !== undefined) falseHits += 1; }
  }
  return {
    file: name, voice: v.name, notes: targets.length, seconds: r1(audio.length / SR), analyseMs: Math.round(ms),
    mappedPct: r1((100 * mapped) / targets.length), onsetMedianMs: r1(median(onsetErr)), centerMedianCt: r1(median(centerErr)),
    pitchFoundPct: shouldFind === 0 ? null : r1((100 * found) / shouldFind), pitchFalsePct: clean === 0 ? null : r1((100 * falseHits) / clean)
  };
}

async function own() {
  const dir = join(FIXTURES, 'cantorium', 'own');
  if (!existsSync(dir)) return [];
  const files = (await readdir(dir)).filter((f) => f.toLowerCase().endsWith('.wav'));
  const out = [];
  for (const f of files) {
    const [piece, voiceName] = basename(f, '.wav').split('__');
    const { sr, channels } = m.decodeWav(new Uint8Array(await readFile(join(dir, f))));
    const x = channels[0];
    let targets, role = 'lead';
    const scoreFile = ['.musicxml', '.mxl', '.xml'].map((e) => join(dir, piece + e)).find((p) => existsSync(p));
    if (scoreFile !== undefined && voiceName !== undefined) {
      const score = await m.readScoreFile(new Uint8Array(await readFile(scoreFile)), basename(scoreFile));
      const v = m.voicesOf(score).find((x) => x.name === voiceName || x.partId === voiceName);
      if (v !== undefined) targets = m.timedNotes(score, v.partId, v.voice);
      if (v !== undefined && /bass|bas/i.test(v.name)) role = 'bass';
    }
    const t0 = performance.now();
    const a = m.analyseTake(x, sr, { role, ...(targets === undefined ? {} : { targets }) });
    const ms = performance.now() - t0;
    const voiced = a.f0.voiced.reduce((s, v) => s + (v ? 1 : 0), 0) / Math.max(1, a.f0.voiced.length);
    const kinds = {};
    for (const s of a.suggestions) kinds[s.kind] = (kinds[s.kind] ?? 0) + 1;
    const errors = a.measures.map((q) => q.pitchError).filter((e) => e !== null).map(Math.abs);
    out.push({
      file: f, mode: targets === undefined ? 'free' : 'score', seconds: r1(x.length / sr), analyseMs: Math.round(ms), voicedPct: r1(100 * voiced),
      notes: a.align.notes.length, missing: a.align.missing.length, alignConfidence: r1(a.align.confidence),
      pitchErrorMedianCt: r1(median(errors)), key: a.key === null ? null : `${a.key.tonic} ${a.key.mode}`, suggestions: kinds
    });
  }
  return out;
}

const results = { at: new Date().toISOString(), synthetic: [], own: [] };
try {
  if (doSynthetic) {
    let seed = 1;
    for (const { name, score } of await scores()) {
      for (const v of m.voicesOf(score)) {
        try { const one = synthetic(name, score, v, seed++); if (one !== null) results.synthetic.push(one); }
        catch (e) { results.synthetic.push({ file: name, voice: v.name, error: String(e?.message ?? e) }); }
      }
    }
    console.table(results.synthetic);
  }
  if (doOwn) {
    results.own = await own();
    if (results.own.length === 0) console.log(`No own recordings in ${join(FIXTURES, 'cantorium', 'own')} (see its README.md).`);
    else console.table(results.own.map(({ suggestions, ...rest }) => ({ ...rest, suggestions: JSON.stringify(suggestions) })));
  }
  await writeFile(join(FRONTEND, 'scripts', 'cantorium', 'bench-results.json'), JSON.stringify(results, null, 2) + '\n');
} finally {
  await cleanup();
}
