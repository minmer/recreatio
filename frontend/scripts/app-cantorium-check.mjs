/**
 * 2026-12-25 — THE CANTORIUM'S CHECKS (documentation/CANTORIUM.md §11.2), without a browser where possible:
 *
 *   score     MusicXML and .mxl into the score model, the tempo map, ties, lyrics, the guide synth;
 *   pitch     f0 on synthetic sung tones: center error ≤ 3 ct on stable notes, voicing F-measure, octave repair, range 40 Hz–1.2 kHz;
 *   align     vibrato rate ±0.2 Hz, extent ±10 %; alignment: 100 % note mapping, median onset error ≤ 20 ms on injected-error renders;
 *             suggestions: ≥ 95 % of the injected errors found, ≤ 2 % on untouched notes;
 *   render    null test < −90 dB, formants F1–F3 within ±5 % after ±200 ct (tiers A and B), +50/−50 ct round trip, splice gates;
 *   codec     FLAC bit-exact round trip, WAV, MIDI, sizes;
 *   mix       loudness (BS.1770) on reference tones, true peak, the chain's stages bypass to the input, limiter ceiling;
 *   engine    the ring buffer, crash recovery from the chunks, the latency estimator on a simulated loopback (±1 sample), drift;
 *   hearing   what the singer hears while singing: the presets, the levels, the real headphone sources per preset, time labels;
 *   models    every model in the registry, no GPL/AGPL or unflagged NC artefact in the bundle;
 *   models-account   the copies in the account: install from file (runtime, package), load order, sealed round trip, resume,
 *             no duplicates, NC switch, phones, the question above 20 MB; in Edge the worker from file + account, then offline;
 *   store     JSON round trip, the analysis cache, the voice profile;
 *   voices    finished voices in the Library: one recording per song, moving between circles, consent;
 *   base      a session on a song of a wider circle: its score without a copy, its voices in the headphones and in a mix;
 *   aibrief   the session summary of the AI link and MCP (per note: bar, syllable, cents, ms, corrected, open);
 *   browser   (headless Edge, `NO_BROWSER=1` skips) OfflineAudioContext loopback, worklet capture into OPFS, the editor's frame rate;
 *   perf      analysis and render times of a 3-minute take against the budgets of §10.
 *
 *   node scripts/app-cantorium-check.mjs            every area
 *   node scripts/app-cantorium-check.mjs pitch align only these areas
 *
 * Each area is `scripts/cantorium/<area>.mjs` exporting `run(kit)` → rows (`kit.row`). An area that does not exist yet is reported,
 * not failed. The rows go to `scripts/cantorium/last-results.json` (the tables in CANTORIUM.md are written from it). A failing row
 * named in `scripts/cantorium/gaps.json` (a target measured and not met, written down in CANTORIUM.md) prints as GAP and does not
 * fail the run; every other failing row does.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { existsSync, readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as kit from './cantorium/kit.mjs';

const AREAS = ['score', 'pitch', 'align', 'suggest', 'regie', 'places', 'render', 'world', 'codec', 'mix', 'engine', 'hearing', 'models', 'models-account', 'store', 'voices', 'base', 'aibrief', 'ui', 'browser', 'perf'];
const wanted = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const areas = wanted.length === 0 ? AREAS : AREAS.filter((a) => wanted.includes(a));

const rows = [];
const broken = [];
const GAPS = JSON.parse(readFileSync(join(kit.FRONTEND, 'scripts', 'cantorium', 'gaps.json'), 'utf8')).gaps;
const gapOf = (r) => r.ok === false && GAPS.some((g) => g.area === r.area && String(r.name).startsWith(g.row));
for (const area of areas) {
  const file = join(kit.FRONTEND, 'scripts', 'cantorium', `${area}.mjs`);
  if (!existsSync(file)) { console.log(`--   ${area}: not built`); continue; }
  const t0 = performance.now();
  try {
    const mod = await import(pathToFileURL(file).href);
    const got = await mod.run(kit);
    rows.push(...got);
    const failed = got.filter((r) => r.ok === false && !gapOf(r));
    console.log(`${failed.length === 0 ? 'ok  ' : 'FAIL'} ${area} (${((performance.now() - t0) / 1000).toFixed(1)} s, ${got.length} rows)`);
  } catch (e) {
    broken.push(area);
    console.log(`FAIL ${area}: ${e instanceof Error ? e.stack ?? e.message : String(e)}`);
  }
}
await kit.cleanup();

const pad = (s, n) => String(s).padEnd(n);
for (const r of rows) console.log(`${gapOf(r) ? 'GAP ' : r.ok === false ? 'FAIL' : r.ok === true ? 'ok  ' : '·   '} ${pad(r.area, 8)} ${pad(r.name, 58)} ${pad(`${r.value}${r.unit === '' ? '' : ` ${r.unit}`}`, 18)} ${r.limit ?? ''}`);
if (wanted.length === 0) await writeFile(join(kit.FRONTEND, 'scripts', 'cantorium', 'last-results.json'), `${JSON.stringify({ at: new Date().toISOString(), rows }, null, 1)}\n`);
const failed = rows.filter((r) => r.ok === false && !gapOf(r));
const gaps = rows.filter(gapOf);
console.log(`\n${rows.length - failed.length - gaps.length} of ${rows.length} rows pass${gaps.length > 0 ? `, ${gaps.length} known gap(s) (scripts/cantorium/gaps.json)` : ''}${broken.length > 0 ? `; broken areas: ${broken.join(', ')}` : ''}`);
process.exit(failed.length > 0 || broken.length > 0 ? 1 : 0);
