/**
 * 2026-12-25 — THE CANTORIUM'S FRAME, STUDIOS, SESSIONS, RECORDING, DEVICES AND PRACTICE (area `browser`, agent "ui-studio";
 * documentation/CANTORIUM.md "Studios and sessions", "Recording", "Devices"). Two halves:
 *
 *   Node   every error code of the store, of the score reader and of a session import has its words in en/de/pl (no key, no
 *          placeholder left); the practice scoring (phrases, octave folding, hit/near/miss); the new-session draft read from the
 *          quartet fixture (5 voices, roles from the names); the loop helpers of the transport;
 *   Edge   the real router (`ui/CantoriumView.tsx`) over two studios in memory, with a fake microphone that sings a WAV made here:
 *          the studio list (two areas, one read only), a studio's home with sessions grouped by work and number, the new-session
 *          dialog with the quartet MusicXML (5 voices, a double added), the session frame with its four tabs, the room tone, a
 *          take of 4 s recorded and saved into a lane (analysed in the background by the real analysis worker, nothing left for
 *          the recovery), the devices page and its ready check, practice (nothing stored), the words in Polish; screenshots at
 *          1440×900 and 390×844 in light and dark (`CANTORIUM_SHOTS`, default a temp folder).
 *
 * `run(kit)` is imported by the `browser` area; NO_BROWSER=1 skips the Edge half. The browser profile and the page folder are
 * deleted at the end.
 */
import { build } from 'esbuild';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, rm, writeFile, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, extname, sep } from 'node:path';
import { findBrowser } from '../../harness/cdp.mjs';

const AREA = 'browser';
const SR = 48000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const QUARTET = 'music/cantorium-quartet.musicxml';
const PHONE_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

/* -- Node: words and pure logic ----------------------------------------------------------------------------------------------- */

async function nodeRows(kit, row) {
  const A = kit.APP;
  const m = await kit.bundle(`
    export { errorWords, importWarningWords, STUDIO_ERROR_CODES, SCORE_ERROR_CODES } from '${A}cantorium/ui/errors';
    export { StudioError } from '${A}cantorium/store/docs';
    export { EngineError } from '${A}cantorium/engine/engineError';
    export { tIn } from '${A}core/i18n';
    export { phrasesOf, scoreNote, phraseResult, foldOctave, HIT_CENTS, NEAR_CENTS } from '${A}cantorium/ui/practice/practiceScore';
    export { tracksFromScore, orderedTracks, titleFrom } from '${A}cantorium/ui/sessionDraft';
    export { readScoreFile } from '${A}music/score/mxl';
    export { timedNotes } from '${A}music/score/tempo';
    export { wrapLoop, cleanLoop } from '${A}cantorium/ui/session/transport';
  `, 'ui-studio');

  /* Every code in words, in the three languages. */
  const VALUES = { audioMismatch: { samples: 100, expected: 120 }, tooBig: { bytes: 5 * 1048576, max: 4 * 1048576 }, noStudio: { area: 'a' }, notFound: { id: 'x' }, wrongKind: { id: 'x' }, newerFormat: { version: '2' }, recoveredNoTrack: { take: 't' }, trackOfOtherSession: { track: 't' }, notFinished: { name: 'Alt' }, publishedElsewhere: { name: 'Alt' }, voiceInside: { name: 'Alt' }, voiceOld: { name: 'Alt' }, scoreGone: { name: 'song.mxl' }, scoreAway: { name: 'song.mxl' } };
  const bad = (s) => s === '' || /\{\w+\}/.test(s) || /^cantorium[A-Za-z]*\./.test(s);
  for (const lang of ['en', 'de', 'pl']) {
    const t = (key, params) => m.tIn(lang, key, params);
    const wrong = [];
    for (const code of m.STUDIO_ERROR_CODES) { const w = m.errorWords(new m.StudioError(code, VALUES[code] ?? {}), t); if (bad(w)) wrong.push(`${code}: ${w}`); }
    for (const code of m.SCORE_ERROR_CODES) { const w = m.errorWords(new Error(`score.${code}`), t); if (bad(w)) wrong.push(`score.${code}: ${w}`); }
    for (const w of [{ code: 'takeWithoutAudio', take: 'Take 3' }, { code: 'scoreWithoutFile' }, { code: 'roomToneWithoutFile' }, { code: 'analysisWithoutFile', take: 'Take 3' }]) {
      const s = m.importWarningWords(w, t); if (bad(s)) wrong.push(`${w.code}: ${s}`);
    }
    for (const name of ['AbortError', 'QuotaExceededError', 'NotAllowedError', 'NotFoundError', 'NotReadableError', 'SecurityError']) {
      const e = new Error('x'); e.name = name; const s = m.errorWords(e, t); if (bad(s) || s === m.errorWords(new Error('other'), t)) wrong.push(`${name}: ${s}`);
    }
    const tooBig = m.errorWords(new m.StudioError('tooBig', VALUES.tooBig), t);
    const total = m.STUDIO_ERROR_CODES.length + m.SCORE_ERROR_CODES.length + 4 + 6;
    row(`errors in words (${lang}): store ${m.STUDIO_ERROR_CODES.length}, score ${m.SCORE_ERROR_CODES.length}, import 4, browser 6`, total - wrong.length, `of ${total}`, `all, no key or {placeholder} left; tooBig: “${tooBig}”${wrong.length > 0 ? `; wrong: ${wrong.slice(0, 2).join(' | ')}` : ''}`, wrong.length === 0 && /5\.0/.test(tooBig) && /4\.0/.test(tooBig));
  }

  /* The quartet fixture as a new session's draft. */
  const bytes = await readFile(join(kit.FIXTURES, QUARTET));
  const score = await m.readScoreFile(new Uint8Array(bytes), 'cantorium-quartet.musicxml');
  const drafts = m.tracksFromScore(score);
  const names = drafts.map((d) => d.name).join(', ');
  const roles = drafts.map((d) => d.role).join(', ');
  row('new session from the quartet fixture: one track per voice, roles from the names', drafts.length, 'tracks', `5: Sopran, Alt, Tenor, Bas, VP — got ${names} (${roles}); title “${m.titleFrom(score, 'cantorium-quartet.musicxml')}”`,
    drafts.length === 5 && names === 'Sopran, Alt, Tenor, Bas, VP' && drafts[4].role === 'vp' && drafts[3].role === 'bass' && drafts.every((d) => d.part !== undefined));

  /* Practice scoring on the soprano line: a line sung exactly, 30 cents high, an octave low, silent. */
  const sop = drafts[0].part;
  const notes = m.timedNotes(score, sop.partId, sop.voice).filter((n) => n.unpitched !== true);
  const phrases = m.phrasesOf(notes);
  const line = (shift, pitched = true) => {
    const pts = [];
    for (const n of notes) for (let s = n.start; s < n.end; s += 0.01) pts.push({ s, cents: pitched ? n.midi * 100 + shift : Number.NaN });
    return pts;
  };
  const sum = (pts) => phrases.map((p) => m.phraseResult(p, pts)).reduce((a, r) => ({ hit: a.hit + r.hit, near: a.near + r.near, miss: a.miss + r.miss }), { hit: 0, near: 0, miss: 0 });
  const exact = sum(line(0)), high = sum(line(30)), octave = sum(line(-1200)), silent = sum(line(0, false));
  const n = notes.length;
  row('practice scoring: exact / 30 ct high / an octave low / silent (hit-near-miss)', `${exact.hit}-${exact.near}-${exact.miss} / ${high.hit}-${high.near}-${high.miss} / ${octave.hit}-${octave.near}-${octave.miss} / ${silent.hit}-${silent.near}-${silent.miss}`, `of ${n}`,
    `all hit / all near / all hit (folded) / all miss; ${phrases.length} phrases; ±${m.HIT_CENTS}/±${m.NEAR_CENTS} ct`,
    n > 10 && exact.hit === n && high.near === n && octave.hit === n && silent.miss === n && m.foldOctave(1190) === -10 && phrases.length >= 2);

  /* The loop of the transport. */
  const loop = { from: 2, to: 6 };
  const wraps = [m.wrapLoop(1, loop), m.wrapLoop(5, loop), m.wrapLoop(7, loop), m.wrapLoop(10.5, loop)];
  const cleaned = [m.cleanLoop({ from: 6, to: 2 }, 100), m.cleanLoop({ from: 2, to: 2.01 }, 100), m.cleanLoop({ from: 90, to: 120 }, 100)];
  row('transport loop: wrap 1/5/7/10.5 s in 2–6 s; regions cleaned', wraps.join(' / '), 's', `1 / 5 / 3 / 2.5; reversed → ordered, too short → none, past the end → cut (${JSON.stringify(cleaned)})`,
    wraps[0] === 1 && wraps[1] === 5 && Math.abs(wraps[2] - 3) < 1e-9 && Math.abs(wraps[3] - 2.5) < 1e-9 && cleaned[0]?.from === 2 && cleaned[0]?.to === 6 && cleaned[1] === null && (cleaned[2] === null || cleaned[2].to <= 100));
}

/* -- Edge: the page ----------------------------------------------------------------------------------------------------------- */

const PAGE = (app) => `
import { createRoot } from 'react-dom/client';
import { createElement } from 'react';
import '${app}styles/base.css';
import '${app}ui/ui.css';
import { MemoryStore } from '${app}cogita/memoryBase';
import { createSession, updateTrack } from '${app}cantorium/store/sessions';
import { saveTake } from '${app}cantorium/store/takes';
import { studioIndex } from '${app}cantorium/store/docs';
import { synthVoice } from '${app}cantorium/bench/synthVoice';
import { CantoriumView } from '${app}cantorium/ui/CantoriumView';
import { studiosPath, studioPath } from '${app}cantorium/ui/paths';
import { transportOf } from '${app}cantorium/ui/session/transport';

class FileStore extends MemoryStore {
  files = new Map();
  async upload(file) {
    const id = crypto.randomUUID();
    this.files.set(id, new Blob([await file.arrayBuffer()], { type: file.type }));
    return { file: id, type: file.type.startsWith('audio/') ? 'audio' : 'document', name: file.name, mime: file.type, library: this.libraryId };
  }
  async fileBlob(ref) { return this.files.get(ref.file) ?? null; }
  async removeFiles(files) { for (const f of files) this.files.delete(f.file); }
}

const w = window;
const SR = 48000;
const area = (areaId, name, extra = {}) => ({ areaId, name, currentEpoch: 1, heldEpochs: 1, publishedEpochs: 0, parentAreaId: null, publicLevel: 'none', seatLevel: 'none',
  myLevel: 'write', mayCertify: false, roleId: 'role-' + areaId, kind: 'group', wrapPublicKey: '', capabilities: [], ...extra });
const studioRow = (libraryId, areaId, name, writes, updatedAt) => ({ libraryId, areaId, epoch: 1, nameSealed: '', createdAt: '2026-12-01T09:00:00Z', updatedAt, entries: 0, published: 0, writes, kind: 'studio', name });
w.__me = { ring: {}, roles: [], person: {}, names: new Map() };
w.__stores = new Map();
let root = createRoot(document.getElementById('root'));
const base = studiosPath();
const trailOf = () => {
  const h = location.hash.split('?')[0];
  return h.startsWith(base) ? h.slice(base.length).split('/').filter((x) => x !== '').map(decodeURIComponent) : [];
};
const render = () => root.render(createElement('div', { className: 'wk-root', id: 'frame' }, createElement(CantoriumView, { who: {}, trail: trailOf() })));
window.addEventListener('hashchange', render);

w.__t = {
  async setup() {
    const t0 = performance.now();
    w.__areas = [area('area-choir', 'Parish choir'), area('area-quartet', 'Vocal quartet', { myLevel: 'read' }), area('area-youth', 'Youth group')];
    w.__studios = [studioRow('studio-choir', 'area-choir', 'Choir studio', true, '2026-12-24T18:00:00Z'), studioRow('studio-quartet', 'area-quartet', 'Quartet studio', false, '2026-12-20T10:00:00Z')];
    const choir = new FileStore('studio-choir', 'area-choir');
    const quartet = new FileStore('studio-quartet', 'area-quartet');
    w.__stores.set('studio-choir', choir);
    w.__stores.set('studio-quartet', quartet);
    const four = [{ name: 'Sopran', role: 'lead', color: 'v1' }, { name: 'Alt', role: 'harmony', color: 'v2' }, { name: 'Tenor', role: 'harmony', color: 'v3' }, { name: 'Bas', role: 'bass', color: 'v4' }];
    const made = [];
    for (const s of [
      { title: 'Kyrie', work: 'Missa brevis', number: 'No. 1' }, { title: 'Agnus Dei', work: 'Missa brevis', number: 'No. 1' }, { title: 'Gloria', work: 'Missa brevis', number: 'No. 2' },
      { title: 'Silent night', work: 'Christmas carols' }, { title: 'Warm-up' }
    ]) made.push(await createSession(choir, { ...s, mode: 'free', tracks: four }));
    await createSession(quartet, { title: 'Ave Maria', mode: 'free', tracks: four });
    /* One take on the Kyrie's soprano, so the counts show. */
    const sung = synthVoice([{ midi: 67, start: 0.2, end: 1.2, vowel: 'a' }, { midi: 69, start: 1.3, end: 2.3, vowel: 'e' }], { sr: SR, seed: 4, tail: 0.2, noiseDb: -70, levelDb: -12 }).audio;
    const device = { inputId: 'in-1', inputLabel: 'Interface', outputId: 'out-1', outputLabel: 'Headphones', channel: 0, sampleRate: SR, bufferSize: 128, latencyMs: 9.8, spreadMs: 0.1, driftPpm: 0, measuredAt: '2026-12-25T10:00:00Z' };
    const take = await saveTake(choir, { session: made[0].id, track: made[0].tracks[0], channels: [sung], sr: SR, at: 0, latencyMs: 9.8, driftPpm: 0, device });
    await updateTrack(choir, made[0].tracks[0], { active: take.id });
    render();
    return { ms: performance.now() - t0, sessions: made.length + 1 };
  },
  go(hash) { location.hash = hash; return true; },
  paths() { return { list: studiosPath(), all: studiosPath(true), choir: studioPath('studio-choir'), devices: studioPath('studio-choir', 'urzadzenia'), practice: studioPath('studio-choir', 'cwiczenie') }; },
  hash() { return location.hash; },
  remount() { root.unmount(); root = createRoot(document.getElementById('root')); render(); return true; },
  dark(on) { document.documentElement.dataset.mode = on ? 'dark' : 'light'; return true; },
  rect(sel) { const e = document.querySelector(sel); if (e === null) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; },
  rectText(sel, text) { const e = [...document.querySelectorAll(sel)].find((x) => (x.textContent ?? '').includes(text)); if (e === undefined) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; },
  click(sel) { const e = document.querySelector(sel); if (e === null) return false; e.click(); return true; },
  clickText(sel, text) { const e = [...document.querySelectorAll(sel)].find((x) => (x.textContent ?? '').includes(text)); if (e === undefined) return false; e.click(); return true; },
  text(sel) { return document.querySelector(sel)?.textContent ?? null; },
  texts(sel) { return [...document.querySelectorAll(sel)].map((e) => (e.textContent ?? '').trim()); },
  values(sel) { return [...document.querySelectorAll(sel)].map((e) => e.value); },
  attr(sel, name) { return document.querySelector(sel)?.getAttribute(name) ?? null; },
  attrs(sel, name) { return [...document.querySelectorAll(sel)].map((e) => e.getAttribute(name)); },
  has(sel) { return document.querySelector(sel) !== null; },
  count(sel) { return document.querySelectorAll(sel).length; },
  enabled(sel) { const e = document.querySelector(sel); return e !== null && !e.disabled; },
  select(sel, value) { const e = document.querySelector(sel); if (e === null) return false; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(e, value); e.dispatchEvent(new Event('change', { bubbles: true })); return true; },
  options(sel) { return [...(document.querySelector(sel)?.options ?? [])].map((o) => ({ value: o.value, text: o.textContent })); },
  sessions(studio) {
    const ix = studioIndex(w.__stores.get(studio));
    return [...ix.sessions.values()].map((s) => ({ id: s.id, title: s.doc.title, mode: s.doc.mode, file: s.doc.score?.fileName ?? null, roomTone: s.doc.roomTone !== undefined,
      tracks: (ix.tracksOf.get(s.id) ?? []).map((d) => ({ id: d.id, name: d.doc.name, role: d.doc.role, part: d.doc.part?.partId ?? null, guide: d.doc.guide ?? null, takes: d.doc.takes.length })) }));
  },
  groups() {
    return [...document.querySelectorAll('.ct-group')].map((g) => ({ work: g.querySelector('.ct-group-h')?.textContent ?? '',
      numbers: [...g.querySelectorAll('.ct-number')].map((n) => ({ number: n.querySelector('.ct-number-h')?.textContent ?? null, sessions: [...n.querySelectorAll('.ct-session-title')].map((x) => x.textContent).sort() })) }));
  },
  takes(studio, session) {
    const ix = studioIndex(w.__stores.get(studio));
    return [...ix.takes.values()].filter((t) => t.doc.session === session).map((t) => ({ id: t.id, track: t.doc.track, seconds: t.doc.samples / t.doc.sampleRate, at: t.doc.at, sr: t.doc.sampleRate,
      latencyMs: t.doc.latencyMs, peakDb: t.doc.peakDb, clipped: t.doc.clipped, calibrated: t.doc.device?.measuredAt !== '', bleed: t.doc.bleed ?? null }));
  },
  takeCount(studio) { return studioIndex(w.__stores.get(studio)).takes.size; },
  pos(session) { return transportOf(session).now(); }
};
w.__ready = true;
`;

const DICTS = async (fe, lang) => {
  const lit = (p) => JSON.stringify(p.split(sep).join('/'));
  let src = '';
  const parts = {};
  for (const one of ['pl', 'en', 'de']) {
    parts[one] = [];
    for (const f of (await readdir(join(fe, 'src/locales', one))).filter((x) => x.endsWith('.json'))) {
      const id = `${one}_${f.slice(0, -5).replace(/\W/g, '_')}`;
      src += `import ${id} from ${lit(join(fe, 'src/locales', one, f))};\n`;
      parts[one].push(`${JSON.stringify(f.slice(0, -5))}: ${id}`);
    }
  }
  src += `const q = new URLSearchParams(location.search);\n(globalThis as any).__recreatioI18n = { app: q.get('lang') ?? ${JSON.stringify(lang)}, dicts: { ${['pl', 'en', 'de'].map((l) => `${l}: { ${parts[l].join(', ')} }`).join(', ')} }, loading: {}, loader: null, version: 1, listeners: new Set() };\n`;
  return src;
};

/* What the service would answer, for the router and the studio's store (only where these modules import it). */
const STUBS = {
  'area.ts': `export async function loadAreas() { return { areas: (globalThis as any).__areas }; }\n`,
  'me.ts': `export function useMe() { return (globalThis as any).__me; }\n`,
  'studio.ts': `export async function readableStudios() { return (globalThis as any).__studios; }
export function studioStore(_ring: unknown, row: { libraryId: string }) { return (globalThis as any).__stores.get(row.libraryId); }\n`,
  'library.ts': `export const libraryKindOf = () => 'books';
export async function loadLibraries() { return { libraries: [] }; }
export const openedLibraryRow = () => undefined;
export const openedLibraryRows = () => [];
export async function openLibraries() { return []; }\n`,
  'assets.ts': `export const captureWorklet = (): string => '/out/worklet.js';
export const makeWriter = (): Worker => new Worker('/out/writer.js', { type: 'module' });\n`
};

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.ts': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.wav': 'audio/wav' };

function serve(dir) {
  const server = createServer(async (req, res) => {
    const path = (req.url ?? '/').split('?')[0];
    const file = join(dir, path === '/' ? 'index.html' : decodeURIComponent(path.slice(1)));
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` })));
}

async function buildPageFiles(kit, dir) {
  const fe = kit.FRONTEND;
  await mkdir(join(dir, 'out'), { recursive: true });
  await writeFile(join(dir, 'dicts.ts'), await DICTS(fe, 'en'));
  await writeFile(join(dir, 'page.tsx'), PAGE(kit.APP));
  await writeFile(join(dir, 'entry.ts'), `import './dicts';\nimport './page';\n`);
  for (const [name, text] of Object.entries(STUBS)) await writeFile(join(dir, `stub-${name}`), text);
  const common = {
    bundle: true, format: 'esm', platform: 'browser', logLevel: 'error', target: 'es2022', jsx: 'automatic',
    nodePaths: [join(fe, 'node_modules')], loader: { '.json': 'json', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty', '.wasm': 'empty', '.onnx': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ DEV: false, BASE_URL: '/', VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' }
  };
  const from = (a, file) => a.importer.replace(/\\/g, '/').endsWith(`/cantorium/ui/${file}`);
  const stub = (name) => ({ path: join(dir, `stub-${name}`) });
  await build({
    ...common, entryPoints: { page: join(dir, 'entry.ts') }, outdir: join(dir, 'out'),
    plugins: [{ name: 'stub', setup(b) {
      b.onResolve({ filter: /areas\/area$/ }, (a) => (from(a, 'CantoriumView.tsx') ? stub('area.ts') : undefined));
      b.onResolve({ filter: /core\/me$/ }, (a) => (from(a, 'CantoriumView.tsx') ? stub('me.ts') : undefined));
      b.onResolve({ filter: /store\/studio$/ }, (a) => (from(a, 'CantoriumView.tsx') || from(a, 'useStudio.ts') ? stub('studio.ts') : undefined));
      b.onResolve({ filter: /library\/library$/ }, (a) => (from(a, 'libraryScores.ts') ? stub('library.ts') : undefined));
      b.onResolve({ filter: /\.\/engineAssets$/ }, () => stub('assets.ts'));
    } }]
  });
  /* The workers and the worklet apart (as Vite builds them), where the page bundle's `new URL('./x.worker.ts', import.meta.url)` points. */
  const workers = [
    ['analysis.worker.ts', 'cantorium/analysis/analysis.worker.ts'], ['render.worker.ts', 'cantorium/analysis/render.worker.ts'], ['mix.worker.ts', 'cantorium/analysis/mix.worker.ts'],
    ['codec.worker.ts', 'cantorium/store/codec.worker.ts'], ['bleed.worker.ts', 'cantorium/ui/record/bleed.worker.ts'],
    ['worklet.js', 'cantorium/engine/capture.worklet.ts'], ['writer.js', 'cantorium/engine/writer.worker.ts']
  ];
  for (const [name, src] of workers) await build({ ...common, entryPoints: [join(kit.APP, src)], outfile: join(dir, 'out', name) });
  await writeFile(join(dir, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/out/page.css"><style>body{margin:0}#frame{min-height:100vh;padding:16px;box-sizing:border-box}</style></head><body><div id="root"></div><script type="module" src="/out/page.js"></script></body></html>');
}

/** A 16-bit mono WAV. */
function wav16(x, sr) {
  const data = Buffer.alloc(x.length * 2);
  for (let i = 0; i < x.length; i += 1) data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))), i * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

/** Headless Edge with a fake microphone (the launch of harness/cdp.mjs, plus the media flags, sizes, real taps and screenshots). */
async function launch(exe, profile, wavFile) {
  const port = 9300 + Math.floor(Math.random() * 600);
  const proc = spawn(exe, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wavFile}`,
    '--autoplay-policy=no-user-gesture-required', '--window-size=1440,900', 'about:blank'
  ], { stdio: 'ignore' });
  let ver = null;
  for (let i = 0; i < 80 && ver === null; i += 1) { try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(250); } }
  if (ver === null) { proc.kill(); throw new Error('browser did not start'); }
  const problems = [];
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === 'page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const waiting = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.method === 'Runtime.exceptionThrown') problems.push(`exception: ${JSON.stringify(msg.params.exceptionDetails).slice(0, 400)}`);
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') problems.push(`console: ${msg.params.args.map((a) => String(a.value ?? a.description ?? '')).join(' ').slice(0, 400)}`);
    if (msg.id !== undefined && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); }
  });
  const send = (method, params = {}) => new Promise((resolve) => { id += 1; waiting.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });
  await send('Page.enable');
  await send('Runtime.enable');
  const api = {
    problems, send,
    async eval(expr, ms = 90000) {
      let timer = null;
      const late = new Promise((r) => { timer = setTimeout(() => r({ late: true }), ms); });
      const r = await Promise.race([send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }), late]);
      clearTimeout(timer);
      if (r?.late === true) { problems.push(`timeout after ${ms / 1000} s: ${expr.slice(0, 60)}`); return undefined; }
      if (r?.result?.exceptionDetails) { problems.push(`eval: ${JSON.stringify(r.result.exceptionDetails).slice(0, 400)}`); return undefined; }
      return r?.result?.result?.value;
    },
    async until(expr, ms = 10000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await api.eval(expr)) return true; await sleep(100); } return false; },
    async size(w, h, mobile = false) {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
      await send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: mobile ? 5 : 1 });
      await send('Emulation.setUserAgentOverride', { userAgent: mobile ? PHONE_UA : ver['User-Agent'].replace('HeadlessEdg', 'Edg').replace('HeadlessChrome', 'Chrome') });
    },
    async mouse(type, x, y) { await send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1, pointerType: 'mouse' }); },
    async click(x, y) { await api.mouse('mouseMoved', x, y); await api.mouse('mousePressed', x, y); await api.mouse('mouseReleased', x, y); },
    async key(key) { const code = key === 'Escape' ? 27 : 0; await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode: code }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: code }); },
    async shot(file, full = false) {
      let clip;
      if (full) { const m = await send('Page.getLayoutMetrics'); const s = m.result.cssContentSize ?? m.result.contentSize; const v = m.result.cssLayoutViewport; clip = { x: 0, y: 0, width: v.clientWidth, height: Math.min(6000, Math.ceil(s.height)), scale: 1 }; }
      const r = await send('Page.captureScreenshot', { format: 'png', ...(full ? { captureBeyondViewport: true, clip } : {}) });
      await writeFile(file, Buffer.from(r.result.data, 'base64'));
    },
    async close() {
      try { ws.close(); } catch { /* gone */ }
      const exited = new Promise((r) => { if (proc.exitCode !== null) r(); else proc.once('exit', r); });
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
      else proc.kill();
      await Promise.race([exited, sleep(5000)]);
      for (let i = 0; i < 30; i += 1) { try { await rm(profile, { recursive: true, force: true }); break; } catch { await sleep(500); } }
    }
  };
  return api;
}

export async function run(kit) {
  const rows = [];
  const row = (name, value, unit, limit, ok) => rows.push(kit.row(AREA, name, value, unit, limit, ok));
  try { await nodeRows(kit, (n, v, u, l, ok) => row(`ui-studio: ${n}`, v, u, l, ok)); } catch (e) { row('ui-studio: words and pure logic in Node', 'broken', '', String(e?.stack ?? e).slice(0, 300), false); }
  if (process.env.NO_BROWSER === '1') { row('ui-studio: studios, sessions and recording in Edge', 'skipped', '', 'NO_BROWSER=1', null); return rows; }
  const exe = findBrowser();
  if (exe === null) { row('ui-studio: studios in Edge: a browser', 'none', '', 'Edge or Chrome (BROWSER_EXE), or NO_BROWSER=1', false); return rows; }

  const shots = process.env.CANTORIUM_SHOTS ?? join(tmpdir(), 'cantorium-shots', 'ui-studio');
  await mkdir(shots, { recursive: true });
  const dir = await mkdtemp(join(tmpdir(), 'cantorium-ui-studio-page-'));
  const profile = await mkdtemp(join(tmpdir(), 'cantorium-ui-studio-edge-'));
  let browser = null, server = null;
  const r = (name, value, unit, limit, ok) => row(`ui-studio Edge: ${name}`, value, unit, limit, ok);
  try {
    await buildPageFiles(kit, dir);
    /* The fake microphone: a sung line around the soprano's range, 8 s, looped by the browser. */
    const { synthVoice } = await kit.bundle(`export { synthVoice } from '${kit.APP}cantorium/bench/synthVoice';`, 'ui-studio-wav');
    const sung = synthVoice([
      { midi: 67, start: 0.2, end: 1.2, vowel: 'a', consonant: 'm' }, { midi: 69, start: 1.3, end: 2.3, vowel: 'o', consonant: 't' },
      { midi: 71, start: 2.4, end: 3.6, vowel: 'e', consonant: 's' }, { midi: 72, start: 3.8, end: 5.0, vowel: 'i' },
      { midi: 69, start: 5.1, end: 6.2, vowel: 'u', consonant: 'k' }, { midi: 67, start: 6.3, end: 7.8, vowel: 'a', consonant: 'p' }
    ], { sr: SR, seed: 31, noiseDb: -66, tail: 0.2, levelDb: -10, vibrato: { rate: 5.5, extent: 30 } }).audio;
    const wavFile = join(dir, 'mic.wav');
    await writeFile(wavFile, wav16(sung.slice(0, SR * 8), SR));
    const quartet = join(kit.FIXTURES, QUARTET).split('/').join(sep);

    const served = await serve(dir);
    server = served.server;
    browser = await launch(exe, profile, wavFile);
    const b = browser;
    await b.size(1440, 900, false);
    const go = async (query) => { await b.send('Page.navigate', { url: `${served.url}${query}` }); return b.until('window.__ready === true', 30000); };
    const shot = async (name, w, h, dark, full = false) => {
      await b.eval(`__t.dark(${dark})`);
      await sleep(350);
      await b.shot(join(shots, `${name}-${w}-${dark ? 'dark' : 'light'}.png`), full);
    };
    /* Both sizes, light and dark; the phone size remounts the screen with a phone's user agent (the phone layout is chosen once). */
    const four = async (name, ready, full = false) => {
      await shot(name, 1440, 900, false, full);
      await shot(name, 1440, 900, true, full);
      await b.size(390, 844, true);
      await b.eval('__t.remount()');
      await b.until(ready, 15000);
      await sleep(400);
      const wide = await b.eval('document.documentElement.scrollWidth');
      await shot(name, 390, 844, false, full);
      await shot(name, 390, 844, true, full);
      await b.size(1440, 900, false);
      await b.eval('__t.remount()');
      await b.until(ready, 15000);
      await b.eval('__t.dark(false)');
      return wide;
    };
    const tap = async (sel) => { const p = await b.eval(`__t.rect(${JSON.stringify(sel)})`); if (p === null || p === undefined) return false; await b.click(p.x, p.y); return true; };
    const tapText = async (sel, text) => { const p = await b.eval(`__t.rectText(${JSON.stringify(sel)}, ${JSON.stringify(text)})`); if (p === null || p === undefined) return false; await b.click(p.x, p.y); return true; };
    const phase = { at: 0 };
    const problemsSince = () => b.problems.slice(phase.at).filter((p) => !/favicon|ERR_FILE_NOT_FOUND|404/.test(p));

    if (!(await go('?lang=en'))) throw new Error(`page did not load: ${b.problems.slice(-3).join(' | ')}`);
    const setup = await b.eval('__t.setup()');
    if (setup === undefined) throw new Error(`setup failed: ${b.problems.slice(-3).join(' | ')}`);
    const P = await b.eval('__t.paths()');

    /* -- the studio list ---------------------------------------------------------------------------------------------------- */
    await b.eval(`__t.go(${JSON.stringify(P.list)})`);
    const listed = await b.until(`__t.count('[data-ct="studios"] li') === 2`, 15000);
    const cards = await b.eval(`__t.texts('[data-ct="studios"] li')`);
    r('the studio list: two studios in two areas, the read-only one marked', cards?.length ?? 0, 'studios', `2: ${(cards ?? []).join(' | ')}`,
      listed && /Choir studio/.test(cards?.[0] ?? '') && /Parish choir/.test(cards?.[0] ?? '') && /Vocal quartet/.test(cards?.[1] ?? '') && /read only/.test(cards?.[1] ?? '') && !/read only/.test(cards?.[0] ?? ''));
    const offer = await b.eval(`__t.has('.ct-new-studio')`);
    r('a studio can be founded in the area without one (one per area)', offer ? 'offered' : 'not offered', '', 'offered (Youth group or a private area)', offer === true);
    const wideList = await four('studios', `__t.count('[data-ct="studios"] li') === 2`);

    /* -- a studio's home: sessions grouped by work and number --------------------------------------------------------------- */
    await b.eval(`__t.go(${JSON.stringify(P.choir)})`);
    const home = await b.until(`__t.count('[data-ct="session-row"]') === 5`, 15000);
    const groups = (await b.eval('__t.groups()')) ?? [];
    const kyrieMeta = await b.eval(`__t.texts('.ct-session-meta')`);
    const shape = groups.map((g) => `${g.work} [${g.numbers.map((n) => `${n.number ?? '—'}: ${n.sessions.join(', ')}`).join('; ')}]`).join(' / ');
    r('studio home: sessions grouped by work (A–Z, without a work last), then number', `${groups.length} works`, '',
      `Christmas carols [—: Silent night] / Missa brevis [No. 1: Agnus Dei, Kyrie; No. 2: Gloria] / Without a work [—: Warm-up] — got ${shape}`,
      home && shape === 'Christmas carols [—: Silent night] / Missa brevis [No. 1: Agnus Dei, Kyrie; No. 2: Gloria] / Without a work [—: Warm-up]');
    r('a session row: tracks, takes, when', kyrieMeta?.find((x) => /1 take\b/.test(x)) ?? 'none', '', 'the Kyrie: 4 tracks · 1 take', (kyrieMeta ?? []).some((x) => /4 tracks/.test(x) && /1 take\b/.test(x)));
    const wideHome = await four('home', `__t.count('[data-ct="session-row"]') === 5`);

    /* -- the new-session dialog with the quartet ------------------------------------------------------------------------------ */
    await tap('[data-ct="new-session"]');
    const dialog = await b.until(`__t.has('[data-ct="new-session-dialog"]')`, 10000);
    const docNode = await b.send('DOM.getDocument', { depth: -1 });
    const input = await b.send('DOM.querySelector', { nodeId: docNode.result.root.nodeId, selector: 'input[data-ct="score-file"]' });
    await b.send('DOM.setFileInputFiles', { files: [quartet], nodeId: input.result.nodeId });
    const read = await b.until(`__t.count('[data-ct="draft-track"]') === 5`, 20000);
    const draftNames = await b.eval(`__t.values('[data-ct="draft-track"] .ct-draft-name')`);
    const draftRoles = await b.eval(`__t.values('[data-ct="draft-track"] select')`);
    const title = await b.eval(`__t.values('[data-ct="session-title"]')[0]`);
    r('new session: the quartet MusicXML gives 5 voices with roles', draftNames?.length ?? 0, 'voices', `Sopran, Alt, Tenor, Bas, VP — got ${(draftNames ?? []).join(', ')} (${(draftRoles ?? []).join(', ')}); title “${title}”; ${await b.eval(`__t.text('[data-ct="score-read"]')`)}`,
      dialog && read && (draftNames ?? []).join(', ') === 'Sopran, Alt, Tenor, Bas, VP' && draftRoles?.[4] === 'vp' && (title ?? '') !== '');
    /* A double of the soprano, from the add menu. */
    await tapText('button', 'Add a track');
    await sleep(300);
    await b.eval(`__t.clickText('[role="menuitem"]', 'Double of Sopran')`);
    const doubled = await b.until(`__t.count('[data-ct="draft-track"]') === 6`, 5000);
    await b.eval(`__t.go(${JSON.stringify(P.choir)})`);
    const wideDialog = await (async () => {
      await shot('new-session', 1440, 900, false);
      await shot('new-session', 1440, 900, true);
      await b.size(390, 844, true);
      await sleep(500);
      const wide = await b.eval('document.documentElement.scrollWidth');
      await shot('new-session', 390, 844, false);
      await shot('new-session', 390, 844, true);
      await b.size(1440, 900, false);
      await b.eval('__t.dark(false)');
      await sleep(300);
      return wide;
    })();
    const sessionsBefore = (await b.eval(`__t.sessions('studio-choir')`))?.length ?? 0;
    const t0 = Date.now();
    await tap('[data-ct="create-session"]');
    const opened = await b.until(`__t.has('[data-ct="session"]')`, 30000);
    const made = ((await b.eval(`__t.sessions('studio-choir')`)) ?? []).find((s) => s.file !== null);
    const double = made?.tracks.find((x) => x.role === 'double');
    const sopranId = made?.tracks.find((x) => x.name === 'Sopran')?.id;
    r('create: the session with its score, 6 tracks (a double guided by the soprano)', made === undefined ? 'none' : `${made.tracks.length} tracks`, '', `6 in ${((Date.now() - t0) / 1000).toFixed(1)} s; score ${made?.file}; double: ${JSON.stringify(double?.guide ?? null)}`,
      opened && doubled && sessionsBefore === 5 && made?.mode === 'score' && made.tracks.length === 6 && double?.guide?.track === sopranId && double?.guide?.tightness === 0.6
      /* Every track sings a voice of the score; the double the soprano's. */
      && made.tracks.every((x) => x.part !== null) && double?.part === made.tracks.find((x) => x.name === 'Sopran')?.part);

    /* -- the session frame: four tabs ---------------------------------------------------------------------------------------- */
    const tabs = await b.eval(`__t.texts('[data-ct="mode-tabs"] a')`);
    const recordOn = await b.until(`__t.has('[data-ct="record-mode"]') && __t.count('[data-ct="track"]') === 6`, 20000);
    r('the session frame: four tabs, recording first (nothing sung yet), the tracks listed', (tabs ?? []).join(' / '), '', 'Recording / Control room / Editing / Mix, record mode with 6 tracks', recordOn && (tabs ?? []).join('|') === 'Recording|Control room|Editing|Mix' && (await b.eval(`__t.attr('[data-ct="tab-record"]', 'aria-current')`)) === 'page');
    const sessionHash = await b.eval('__t.hash()');
    phase.at = b.problems.length;
    await tap('[data-ct="tab-mix"]');
    const toMix = await b.until(`__t.attr('[data-ct="session"]', 'data-mode') === 'mix' && __t.has('[data-ct="mode-mix"]')`, 15000);
    await tap('[data-ct="tab-edit"]');
    const toEdit = await b.until(`__t.attr('[data-ct="session"]', 'data-mode') === 'edit' && __t.has('[data-ct="mode-edit"]')`, 15000);
    const otherModes = problemsSince();
    await b.eval(`__t.go(${JSON.stringify(sessionHash)})`);
    const back = await b.until(`__t.has('[data-ct="record-mode"]')`, 15000);
    r('the tabs switch the mode (one transport stays)', `${toMix ? 'mix' : '—'} / ${toEdit ? 'edit' : '—'} / ${back ? 'record' : '—'}`, '', `mix / edit / record; errors of the other modes (theirs): ${otherModes.length === 0 ? 'none' : otherModes[0].slice(0, 160)}`, toMix && toEdit && back && (await b.eval(`__t.has('[data-ct="transport"]')`)) === true);
    phase.at = b.problems.length;

    /* -- room tone, the microphone, a take of 4 s ---------------------------------------------------------------------------- */
    const toneShown = await b.until(`__t.has('[data-ct="room-tone"]')`, 10000);
    const tt0 = Date.now();
    await tap('[data-ct="room-tone-record"]');
    const toneDone = await b.until(`!__t.has('[data-ct="room-tone"]') || [...document.querySelectorAll('[data-ct="room-tone"] button')].some((x) => x.textContent.includes('Keep it anyway'))`, 30000);
    const warned = await b.eval(`__t.has('[data-ct="room-tone"]')`);
    if (warned) await tapText('[data-ct="room-tone"] button', 'Keep it anyway');
    const toneGone = await b.until(`!__t.has('[data-ct="room-tone"]')`, 15000);
    const sid = made?.id ?? '';
    const toneStored = (await b.eval(`__t.sessions('studio-choir')`))?.find((s) => s.id === sid)?.roomTone === true;
    r('room tone before the first take: recorded and kept with the session', toneStored ? 'kept' : 'missing', '', `kept in ${((Date.now() - tt0) / 1000).toFixed(1)} s; the fake microphone sings, so the noise warning ${warned ? 'came (kept anyway)' : 'did not come'}`, toneShown && toneDone && toneGone && toneStored);
    await sleep(1200);
    const meter = await b.eval(`__t.text('.ct-meter-numbers')`);
    const peak = Number(/(-?[\d.]+)/.exec((meter ?? '').replace('−', '-'))?.[1] ?? 'NaN');
    r('the input meter with the microphone open', Number.isFinite(peak) ? peak : (meter ?? 'none'), 'dBFS peak', `a level shows (${meter})`, Number.isFinite(peak) && peak > -60);

    const armed = await b.eval(`__t.text('[data-ct="record"]')`);
    const rec0 = Date.now();
    await tap('[data-ct="record"]');
    const started = await b.until(`__t.has('[data-ct="stop"]')`, 20000);
    const startS = (Date.now() - rec0) / 1000;
    const reached = await b.until(`__t.pos(${JSON.stringify(sid)}) >= 4`, 30000);
    await sleep(300);
    await shot('recording', 1440, 900, false);
    await b.eval('__t.dark(false)');
    const karaoke = await b.eval(`__t.has('[data-ct="karaoke"] canvas, canvas[data-ct="karaoke"], [data-ct="karaoke"]')`);
    const stopAt = await b.eval(`__t.pos(${JSON.stringify(sid)})`);
    const s0 = Date.now();
    await tap('[data-ct="stop"]');
    /* It is asked first: kept with one tap. */
    const asked = await b.until(`__t.has('[data-ct="after-take"] [data-ct="rg-keep-take"]')`, 30000);
    const none = await b.eval(`__t.count('[data-ct="voice-head"]:first-child + [data-ct="track"] [data-ct="lane"]')`);
    r('a finished recording is no take before it is kept', none, 'lanes', '0', asked && none === 0);
    await tap('[data-ct="after-take"] [data-ct="rg-keep-take"]');
    const laned = await b.until(`__t.count('[data-ct="voice-head"]:first-child + [data-ct="track"] [data-ct="lane"]') === 1`, 60000);
    const saveS = (Date.now() - s0) / 1000;
    const saved = await b.until(`/saved/i.test(__t.text('[data-ct="after-take"]') ?? '')`, 30000);
    const takes = (await b.eval(`__t.takes('studio-choir', ${JSON.stringify(sid)})`)) ?? [];
    const take = takes[0];
    r('record: the button names the armed track and the take number', armed ?? 'none', '', 'Record take 1 on Sopran', /take 1 on Sopran/.test(armed ?? ''));
    /* From the top of the piece there is no pre-roll; the take keeps the count-in (1 bar of 4/4 at ♩ = 92: 2.61 s) before 0. */
    const music = take === undefined ? 0 : take.seconds + take.at;
    r('a take of 4 s of music (stopped at session time ≥ 4 s), the count-in kept before 0', music, 's of music', `≥ 4, ends where stopped (${Number(stopAt ?? 0).toFixed(2)} s ± 0.35); starts at ${take?.at?.toFixed(3)} s (count-in −2.61 s − latency); ${take?.seconds?.toFixed(2)} s in all; recording began ${startS.toFixed(1)} s after the tap`,
      started && reached && takes.length === 1 && music >= 4 && Math.abs(music - Number(stopAt ?? 0)) <= 0.35 && take.at <= -2.5 && take.at >= -2.9 && take.sr > 0);
    r('the take appears in the soprano\'s lane', laned ? 'yes' : 'no', '', `saved and drawn ${saveS.toFixed(1)} s after stop; after-take box “${(await b.eval(`__t.text('[data-ct="after-take"] h2')`)) ?? ''}”`, laned && saved);
    const next = await b.eval(`__t.text('[data-ct="record"]')`);
    r('after the take the same track stays armed (a retake is next)', next ?? 'none', '', 'Record take 2 on Sopran', /take 2 on Sopran/.test(next ?? ''));
    r('the take: voice present, latency from the browser (not calibrated), bleed measured', `${take?.peakDb?.toFixed(1)} dBFS`, 'peak', `peak > −40; latency ${take?.latencyMs?.toFixed(1)} ms, calibrated ${take?.calibrated}; bleed ${JSON.stringify(take?.bleed)}; karaoke ${karaoke}`,
      take !== undefined && take.peakDb > -40 && take.calibrated === false && take.latencyMs > 0);
    const analysed = await b.until(`!__t.has('[data-ct="lane"] .ct-analysis[data-state="queued"], [data-ct="lane"] .ct-analysis[data-state="running"]')`, 180000);
    const aState = (await b.eval(`__t.attr('[data-ct="lane"] .ct-analysis', 'data-state')`)) ?? 'done';
    r('the new take analysed in the background (real analysis worker)', aState, '', `done (the tag goes); ${analysed ? '' : 'still running after 180 s'}`, analysed && aState === 'done');
    const wideSession = await four('session', `__t.count('[data-ct="lane"]') >= 1`, true);
    const sessionProblems = problemsSince();
    r('errors while recording and saving', sessionProblems.length, '', sessionProblems.length === 0 ? 'none' : sessionProblems.slice(0, 2).join(' | ').slice(0, 300), sessionProblems.length === 0);

    /* After a saved take nothing is left for the recovery. */
    await b.eval(`__t.go(${JSON.stringify(P.choir)})`);
    await b.until(`__t.count('[data-ct="session-row"]') === 6`, 15000);
    await sleep(1500);
    const leftOver = await b.eval(`__t.has('[data-ct="recovery"]')`);
    r('after a saved take nothing is offered for recovery (capture discarded)', leftOver ? 'offered' : 'nothing', '', 'nothing', leftOver === false);

    /* -- devices and the ready check ------------------------------------------------------------------------------------------ */
    phase.at = b.problems.length;
    await b.eval(`__t.go(${JSON.stringify(P.devices)})`);
    await b.until(`__t.has('[data-ct="ready"]')`, 20000);
    if (await b.eval(`__t.has('[data-ct="allow"]')`)) { await tap('[data-ct="allow"]'); await sleep(800); }
    await tap('[data-ct="open-mic"]');
    const micOpen = await b.until(`__t.has('[data-ct="devices"] [data-ct="meter"]')`, 15000);
    await tap('[data-ct="headphones"]');
    await sleep(300);
    const l0 = Date.now();
    await tap('[data-ct="level-run"]');
    const levelDone = await b.until(`__t.has('#ct-step-level .ct-advice')`, 30000);
    const advice = await b.eval(`__t.text('#ct-step-level .ct-advice')`);
    await b.until(`__t.attr('[data-ct="ready-item"][data-id="level"]', 'data-state') !== 'todo'`, 5000);
    const items = await b.eval(`__t.attrs('[data-ct="ready-item"]', 'data-id')`);
    const states = await b.eval(`__t.attrs('[data-ct="ready-item"]', 'data-state')`);
    const of = (id) => states?.[items?.indexOf(id) ?? -1];
    const readyWord = await b.eval(`__t.text('[data-ct="ready"] [role="status"]')`);
    r('devices: permission, input open, headphones, level check', `${of('permission')}/${of('input')}/${of('headphones')}/${of('level')}`, '', `ok/ok/ok/ok or warn; level advice “${advice}” after ${((Date.now() - l0) / 1000).toFixed(1)} s`,
      micOpen && levelDone && of('permission') === 'ok' && of('headphones') === 'ok' && (of('level') === 'ok' || of('level') === 'warn'));
    r('the ready check: 12 items; latency not measured here, so not ready', items?.length ?? 0, 'items', `12; ${(items ?? []).map((x, i) => `${x}:${states?.[i]}`).join(' ')}; “${readyWord}”`,
      items?.length === 12 && of('calibration') !== 'ok' && (await b.eval(`__t.attr('[data-ct="ready"]', 'data-ready')`)) === 'no');
    await shot('devices', 1440, 900, false, true);
    await shot('devices', 1440, 900, true, true);
    await b.size(390, 844, true);
    await b.eval('__t.remount()');
    const calm = await b.until(`__t.has('[data-ct="devices"] [data-ct="needs-computer"]') && __t.has('[data-ct="ready"]')`, 15000);
    const wideDevices = await b.eval('document.documentElement.scrollWidth');
    await shot('devices', 390, 844, false, true);
    await shot('devices', 390, 844, true, true);
    r('devices on a phone: a calm note, the browser\'s gaps and the ready list', calm ? 'yes' : 'no', '', `yes; no sideways scrolling (${wideDevices} px)`, calm && wideDevices <= 391);
    await b.size(1440, 900, false);
    await b.eval('__t.remount()');
    await b.eval('__t.dark(false)');
    const devProblems = problemsSince();
    r('errors on the devices page', devProblems.length, '', devProblems.length === 0 ? 'none' : devProblems.slice(0, 2).join(' | ').slice(0, 300), devProblems.length === 0);

    /* -- practice: sing along, nothing stored --------------------------------------------------------------------------------- */
    phase.at = b.problems.length;
    const takesBefore = await b.eval(`__t.takeCount('studio-choir')`);
    await b.eval(`__t.go(${JSON.stringify(P.practice)})`);
    const prac = await b.until(`__t.has('[data-ct="practice"]') && __t.has('[data-ct="practice-session"]')`, 20000);
    await b.eval(`__t.select('[data-ct="practice-session"]', ${JSON.stringify(sid)})`);
    await sleep(500);
    await tapText('[data-ct="practice"] button', 'Start');
    const singing = await b.until(`__t.has('[data-ct="practice-stop"]')`, 20000);
    /* The first phrase of the soprano ends some 20 s in: a phrase is scored once the playhead has passed it. */
    const results = await b.until(`__t.has('[data-ct="practice-results"] strong')`, 45000);
    const total = await b.eval(`__t.text('[data-ct="practice-results"] strong')`);
    const phraseLine = await b.eval(`__t.text('[data-ct="practice-results"] .ct-phrase')`);
    await shot('practice', 1440, 900, false);
    await shot('practice', 1440, 900, true);
    await b.eval('__t.dark(false)');
    await tap('[data-ct="practice-stop"]');
    await sleep(800);
    const takesAfter = await b.eval(`__t.takeCount('studio-choir')`);
    r('practice: sing along with live scoring, nothing stored', total ?? 'no result', '', `a phrase scored while singing (${phraseLine ?? '—'}); takes ${takesBefore} → ${takesAfter} (unchanged)`, prac && singing && results && takesBefore === takesAfter);
    const pracProblems = problemsSince();
    r('errors in practice', pracProblems.length, '', pracProblems.length === 0 ? 'none' : pracProblems.slice(0, 2).join(' | ').slice(0, 300), pracProblems.length === 0);

    r('phone (390 px): no sideways scrolling on the list, home, dialog and session', `${wideList}/${wideHome}/${wideDialog}/${wideSession}`, 'px', '≤ 391 each', [wideList, wideHome, wideDialog, wideSession].every((x) => typeof x === 'number' && x <= 391));

    /* -- Polish words ---------------------------------------------------------------------------------------------------------- */
    phase.at = b.problems.length;
    await go('?lang=pl');
    await b.eval('__t.setup()');
    await b.eval(`__t.go(${JSON.stringify(P.choir)})`);
    await b.until(`__t.count('[data-ct="session-row"]') === 5`, 15000);
    const plNew = await b.eval(`__t.text('[data-ct="new-session"]')`);
    const plMeta = await b.eval(`__t.texts('.ct-session-meta')`);
    r('the studio home in Polish (plurals)', plNew ?? 'none', '', `Nowa sesja; ${(plMeta ?? [])[0] ?? ''}`, plNew === 'Nowa sesja' && (plMeta ?? []).some((x) => /4 ścieżki/.test(x) && /1 ujęcie/.test(x)));
    await shot('home-pl', 1440, 900, false);
    const plProblems = problemsSince();
    r('errors in the Polish page', plProblems.length, '', plProblems.length === 0 ? 'none' : plProblems.slice(0, 2).join(' | ').slice(0, 300), plProblems.length === 0);
    r('screenshots', shots, '', 'information', null);
  } catch (e) {
    r('studios, sessions and recording in Edge', 'broken', '', String(e?.stack ?? e).slice(0, 400), false);
  } finally {
    if (browser !== null) await browser.close();
    server?.close();
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    await rm(profile, { recursive: true, force: true }).catch(() => undefined);
  }
  return rows;
}
