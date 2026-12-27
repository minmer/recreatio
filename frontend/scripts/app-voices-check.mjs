/**
 * 2026-12-27 — THE VOICES OF A RECORDING, CHECKED (documentation/LIBRARY.md „Voices of a recording"): the pure parts of
 * `src/app/library/voices/` — rows in the order of the score, a line that stands twice, one singer per voice at the beginning, what sounds,
 * the choice as a link (never a line of a narrower circle), what a visitor keeps, the gap of a compressed file, the words in lines.
 *   node scripts/app-voices-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'app').split('\\').join('/');
const dir = await mkdtemp(join(tmpdir(), 'voices-check-'));
let bad = 0;
const check = (name, ok, seen) => { if (!ok) bad += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` — ${JSON.stringify(seen)}`}`); };
try {
  const out = join(dir, 'm.mjs');
  await build({
    stdin: { contents: `export * from '${APP}/library/voices/lines'; export { codecGap } from '${APP}/library/voices/voiceEngine'; export { wordLines } from '${APP}/library/voices/songScore';`, resolveDir: APP, loader: 'ts' },
    bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', loader: { '.css': 'empty', '.wasm': 'empty' }, external: ['node:*'],
    define: { 'import.meta.env': '{}' }
  });
  globalThis.localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const m = await import(pathToFileURL(out).href);
  const media = (file) => ({ type: 'audio', file, name: `${file}.flac` });
  const track = (id, voice, singer, part, more = {}) => ({ id, label: `${voice} ${singer}`, role: 'part', voice, singer, part, file: media(`f-${id}`), listen: media(`l-${id}`), ...more });
  const recording = { id: 'rec', kind: 'work', data: { workType: 'recording', tracks: [track('b', 'Bass', 'Michał', 'P4/1'), track('s1', 'Soprano', 'Anna', 'P1/1', { gain: '-3', lead: 1 }), track('s2', 'soprano ', 'Michał', 'P1/1', { transpose: '-12' }), { id: 'mix', label: 'Mix', role: 'whole', sung: 'yes', file: media('f-mix') }] } };
  const addition = { id: 'add', kind: 'addition', data: { base: 'rec', items: { tracks: [track('a', 'Alto', 'Ola', 'P2/1'), track('s2', 'Soprano', 'Michał', 'P1/1')] } } };
  const lines = [...m.addedLines(addition, 'LIB-B'), ...m.linesOf(recording, 'LIB-A')], rows = m.rowsOf(lines);
  check('rows stand in the order of the score, spelling and spaces of a voice do not divide it', rows.map((r) => `${r.key}:${r.lines.map((l) => l.id)}`).join(' ') === 'soprano:s1,s2 alto:a bass:b', rows);
  check('a line that stands twice counts once, the wider circle first', rows[0].lines[1].circle === null && rows[1].lines[0].circle === 'lib-b', rows);
  check('numbers from text fields', lines.find((l) => l.id === 's1').gain === -3 && lines.find((l) => l.id === 's2' && l.circle === null).transpose === -12 && lines.find((l) => l.id === 's1').lead === 1, lines);
  const first = m.firstChoice(rows), choice = (mode, mine, set = first) => ({ lines: set, mode, mine });
  const ids = (list) => list.map((l) => l.id).join();
  check('one singer per voice at the beginning', [...first].join() === 's1,a,b', [...first]);
  check('without my voice, only my voice', ids(m.audible(rows, choice('without', 'soprano'))) === 'a,b' && ids(m.audible(rows, choice('only', 'soprano'))) === 's1', null);
  const both = m.choose(rows, first, 'soprano', 's2', true), other = m.choose(rows, first, 'soprano', 's2', false), off = m.choose(rows, first, 'soprano', null, false);
  check('another singer, two together, off', ids(m.audible(rows, choice('all', null, other))) === 's2,a,b' && ids(m.audible(rows, choice('all', null, both))) === 's1,s2,a,b' && ids(m.audible(rows, choice('all', null, off))) === 'a,b', null);
  check('only my voice sounds also when it is off', ids(m.audible(rows, choice('only', 'soprano', off))) === 's1', null);
  const text = m.choiceText(rows, choice('without', 'bass', other), 64.4), back = m.choiceOf(rows, new URLSearchParams(text));
  check('a link names no line of a narrower circle', text === 'glosy=s2.b&tryb=without&moj=bass&t=64' && !m.choiceText(rows, choice('only', 'alto')).includes('alto'), text);
  check('… and is read again', [...back.choice.lines].join() === 's2,b' && back.choice.mode === 'without' && back.choice.mine === 'bass' && back.seconds === 64, back);
  check('a link with a voice that is gone leaves it out', [...m.choiceOf(rows, new URLSearchParams('glosy=s1.gone&moj=nobody')).choice.lines].join() === 's1' && m.choiceOf(rows, new URLSearchParams('')) === null, null);
  const seen = m.shownToVisitors('work', recording.data, new Set(['f-s1', 'l-s1', 'f-b']));
  check('a visitor gets only voices whose files all have a yes, and no mix nobody was asked about', seen.tracks.map((x) => x.id).join() === 's1', seen);
  const plain = { workType: 'recording', tracks: [{ id: 't1', label: 'Sopran', role: 'part', file: media('x') }, { id: 't2', label: 'Alt', role: 'part', file: media('y') }] };
  check('an older recording stays as it is, for visitors and for the player', m.shownToVisitors('work', plain, new Set()) === plain && m.rowsOf(m.linesOf({ id: 'r', data: plain }, 'a')).length === 2 && m.linesOf({ id: 'r', data: { tracks: [plain.tracks[0]] } }, 'a').length === 0, null);
  check('all files of voices are asked for', m.voiceFilesOf('addition', addition.data).join() === 'f-a,l-a,f-s2,l-s2' && m.voiceFilesOf('work', plain).length === 0, null);
  const n = 48000 * 10, frames = Math.ceil((n + 1057) / 1152) * 1152;
  check('the gap of a compressed file: taken away by the decoder, left in, or with its info frame', m.codecGap(n, n) === 0 && m.codecGap(frames, n) === 1057 && m.codecGap(frames + 1152, n) === 2209 && m.codecGap(1, 0) === 0, null);
  const note = (start, end, lyric, syllabic) => ({ start, end, midi: 60, lyric, syllabic });
  const words = m.wordLines([note(0, 1, 'La', 'begin'), note(1, 2, 'ruma', 'end'), note(2, 3), note(4, 5, 'ti', 'single')]);
  check('syllables become words, a rest a new line, a held note its word longer', words.map((l) => l.map((w) => `${w.text}:${w.from}-${w.to}`).join(' ')).join(' | ') === 'Laruma:0-3 | ti:4-5', words);
} finally { await rm(dir, { recursive: true, force: true }); }
console.log(bad === 0 ? 'app-voices-check: all fine' : `app-voices-check: ${bad} failed`);
process.exit(bad === 0 ? 0 : 1);
