/**
 * 2026-12-25 — CHECKS OF THE MODELS AREA (documentation/CANTORIUM.md "Models and licences", §11.2 "Licences"): the licence check
 * (every npm package the Cantorium and the music code import, transitively, is permissive; a GPL package is caught — self-test;
 * every file in `public/cantorium/models/` is in the registry with its size and SHA-256; every registry entry has licence, source,
 * size, `nonCommercial`; NC entries have a permissive fallback; no GPL/AGPL word in the registry), the NC switch, the size budget,
 * the pure parts of the integrations (mixed-radix FFT, archives, CTC alignment, DeepFilterNet's STFT/filter frame as a null test),
 * and — when the model files are present (`node scripts/cantorium-models.mjs [--all]`) — benchmarks with onnxruntime-web's WASM
 * backend in Node: f0 trackers against pYIN on `synthVoice` material, tier C (PC-NSF-HiFiGAN) pitch and formants after ±200 ct,
 * DeepFilterNet3 on a noisy voice, the MMS aligner. A missing model gives "not installed" rows, never a failure.
 * Run: `node scripts/app-cantorium-check.mjs models`.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const SR = 48000;
const HOP = 0.005;
const VOWELS = ['a', 'e', 'i', 'o', 'u'];
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const median = (v) => { const s = [...v].filter(Number.isFinite).sort((a, b) => a - b); return s.length === 0 ? NaN : s[Math.floor((s.length - 1) / 2)]; };

/* -- The licence walker -------------------------------------------------------------------------------------------------------- */

const PERMISSIVE = new Set(['MIT', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'ISC', 'Zlib', '0BSD', 'Unlicense']);
const COPYLEFT = /\b(A|L)?GPL\b|GPL-|AGPL|LGPL/i;

/** Is an SPDX expression permissive (OR: one option suffices; AND: all)? */
export function permissive(expr) {
  if (typeof expr !== 'string' || expr.trim() === '') return false;
  const e = expr.replace(/[()]/g, ' ').trim();
  if (/\sOR\s/i.test(e)) return e.split(/\s+OR\s+/i).some((p) => permissive(p));
  if (/\sAND\s/i.test(e)) return e.split(/\s+AND\s+/i).every((p) => permissive(p));
  return PERMISSIVE.has(e) && !COPYLEFT.test(e);
}

const licenceOf = (pkg) => typeof pkg.license === 'string' ? pkg.license : pkg.license?.type ?? (Array.isArray(pkg.licenses) ? pkg.licenses.map((l) => l.type ?? l).join(' OR ') : '');

/** Bare imports (package names) of the .ts/.tsx files under `dirs`. */
function importedPackages(dirs) {
  const names = new Map();
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(ts|tsx|mts|js|mjs)$/.test(e.name)) {
        const text = readFileSync(p, 'utf8');
        for (const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)['"]([^'"./][^'"]*)['"]/g)) {
          const spec = m[1];
          if (spec.startsWith('node:')) continue;
          /* Only what can be a package name: `Pick<Phrase, 'from' | 'to'>` reads like `from ' | '` to the pattern above. */
          if (!/^(@[\w.-]+\/)?[\w.-]+(\/[\w./@-]*)?$/.test(spec)) continue;
          const name = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
          if (!names.has(name)) names.set(name, []);
          names.get(name).push(p);
        }
      }
    }
  };
  for (const d of dirs) if (existsSync(d)) walk(d);
  return names;
}

/** Walk packages and their dependencies (node resolution from each package's folder up to `root`). */
export function walkLicences(root, names) {
  const seen = new Map();
  const bad = [];
  const find = (name, from) => {
    let dir = from;
    for (;;) {
      const p = join(dir, 'node_modules', name, 'package.json');
      if (existsSync(p)) return p;
      if (dir === root || dir.length <= root.length) return null;
      dir = join(dir, '..');
      if (dir.endsWith('node_modules')) dir = join(dir, '..');
    }
  };
  const visit = (name, from, via) => {
    const p = find(name, from);
    if (p === null) { if (!seen.has(`?${name}`)) { seen.set(`?${name}`, null); bad.push({ name, licence: 'not installed', via }); } return; }
    if (seen.has(p)) return;
    const pkg = JSON.parse(readFileSync(p, 'utf8'));
    const lic = licenceOf(pkg);
    seen.set(p, { name, version: pkg.version, licence: lic });
    if (!permissive(lic)) bad.push({ name, licence: lic || 'none', via });
    const dir = join(p, '..');
    for (const dep of Object.keys({ ...(pkg.dependencies ?? {}), ...(pkg.optionalDependencies ?? {}) })) {
      if (find(dep, dir) === null && pkg.optionalDependencies?.[dep] !== undefined) continue;
      visit(dep, dir, [...via, name]);
    }
  };
  for (const name of names) visit(name, root, []);
  return { packages: [...seen.values()].filter(Boolean), bad };
}

/* -- Small helpers for the benchmarks ------------------------------------------------------------------------------------------- */

const noteAt = (hz, a4, start, end, extra = {}) => {
  const mf = 69 + 12 * Math.log2(hz / a4);
  const midi = Math.round(mf);
  return { midi, detune: (mf - midi) * 100, start, end, ...extra };
};
const sungFromTruth = (truth) => truth.vowelOnsets.map((s, i) => ({
  id: `t${i}`, target: i, pre: truth.preOnsets[i], start: s, end: truth.ends[i], stable: [s + 0.1, truth.ends[i] - 0.06], confidence: 1
}));

/** A careful YIN on a stable stretch near an expected pitch: the period by CMNDF + parabola, median over 40 ms frames → cents. */
function pitchOf(x, sr, from, to, expectHz, a4 = 440) {
  const out = [];
  const lo = Math.floor(sr / (expectHz * 1.25)), hi = Math.ceil(sr / (expectHz * 0.8));
  const n = Math.max(hi * 2, Math.round(0.04 * sr));
  const d = new Float64Array(hi + 2);
  for (let at = Math.round(from * sr); at + n + hi + 1 < Math.round(to * sr); at += Math.round(0.01 * sr)) {
    let run = 0;
    d[0] = 1;
    for (let tau = 1; tau <= hi + 1; tau += 1) {
      let s = 0;
      for (let i = 0; i < n; i += 1) { const e = x[at + i] - x[at + i + tau]; s += e * e; }
      run += s;
      d[tau] = run > 0 ? (s * tau) / run : 1;
    }
    let best = lo;
    for (let tau = lo; tau <= hi; tau += 1) if (d[tau] < d[best]) best = tau;
    const y0 = d[best - 1], y1 = d[best], y2 = d[best + 1];
    const den = y0 - 2 * y1 + y2;
    const shift = den === 0 ? 0 : (0.5 * (y0 - y2)) / den;
    out.push(6900 + 1200 * Math.log2(sr / (best + Math.max(-0.5, Math.min(0.5, shift))) / a4));
  }
  return median(out);
}

const db = (x) => 20 * Math.log10(Math.max(1e-12, x));
const rms = (x, a, b) => { let s = 0, n = 0; for (let i = Math.max(0, a); i < Math.min(x.length, b); i += 1) { s += x[i] * x[i]; n += 1; } return n === 0 ? 0 : Math.sqrt(s / n); };

/* -- The area ------------------------------------------------------------------------------------------------------------------- */

export async function run(kit) {
  const m = await kit.bundle(`
    export * from '${kit.APP}cantorium/models/registry';
    export { parseSettings, isAllowed, pickModel, fallbackFor, DEFAULT_MODEL_SETTINGS } from '${kit.APP}cantorium/models/settings';
    export { readZip, readTar } from '${kit.APP}cantorium/models/archive';
    export { trackSwiftF0, swiftFrames } from '${kit.APP}cantorium/models/swiftf0';
    export { trackSalience, decodeSalience } from '${kit.APP}cantorium/models/salience';
    export { renderNsf, nsfHifiganTier } from '${kit.APP}cantorium/models/nsfHifigan';
    export { denoiseDfn, erbWidths } from '${kit.APP}cantorium/models/denoise';
    export { fftMixed } from '${kit.APP}cantorium/models/fftMixed';
    export { romanize, ctcAlign, alignSyllables } from '${kit.APP}cantorium/models/mms';
    export { calibrate } from '${kit.APP}cantorium/models/f0Frames';
    export { sha256Hex } from '${kit.APP}cantorium/models/loader';
    export { trackPyin } from '${kit.APP}cantorium/dsp/pyin';
    export { fuseF0 } from '${kit.APP}cantorium/dsp/f0';
    export { decompose } from '${kit.APP}cantorium/dsp/decompose';
    export { lpcFormants } from '${kit.APP}cantorium/dsp/lpc';
    export { synthVoice } from '${kit.APP}cantorium/bench/synthVoice';
  `, 'models');
  const rows = [];
  const R = (name, value, unit, limit, ok) => rows.push(kit.row('models', name, value, unit, limit, ok));
  const FRONTEND = kit.FRONTEND;
  const MODELS_DIR = join(FRONTEND, 'public', 'cantorium', 'models');

  /* == 1. Licences of the code ================================================================================================= */
  const imported = importedPackages([join(FRONTEND, 'src/app/cantorium'), join(FRONTEND, 'src/app/music')]);
  const walk = walkLicences(FRONTEND, [...imported.keys()]);
  R(`npm packages in the Cantorium/music code, transitively (${walk.packages.length}: ${walk.packages.map((p) => p.name).join(', ') || '—'})`,
    walk.bad.length === 0 ? 'all permissive' : walk.bad.map((b) => `${b.name}: ${b.licence}`).join('; '), '', 'MIT/BSD/Apache/ISC/zlib/0BSD/Unlicense', walk.bad.length === 0);
  {
    /* Self-test: a GPL package behind a permissive one must be caught. */
    const root = mkdtempSync(join(tmpdir(), 'cantorium-licence-'));
    const pkg = (name, license, deps = {}) => { mkdirSync(join(root, 'node_modules', name), { recursive: true }); writeFileSync(join(root, 'node_modules', name, 'package.json'), JSON.stringify({ name, version: '1.0.0', license, dependencies: deps })); };
    pkg('nice', 'MIT', { evil: '1' }); pkg('evil', 'GPL-3.0-or-later'); pkg('dual', '(MIT OR GPL-2.0)'); pkg('lesser', 'LGPL-2.1');
    const t1 = walkLicences(root, ['nice']), t2 = walkLicences(root, ['dual']), t3 = walkLicences(root, ['lesser']);
    rmSync(root, { recursive: true, force: true });
    const caught = t1.bad.some((b) => b.name === 'evil') && t2.bad.length === 0 && t3.bad.some((b) => b.name === 'lesser');
    R('licence check catches GPL behind MIT and LGPL, accepts "MIT OR GPL" (self-test)', caught ? 'caught' : 'missed', '', 'caught', caught);
  }
  {
    const codeIds = new Set(m.CODE.map((c) => c.id));
    const missing = [...imported.keys()].filter((n) => !codeIds.has(n));
    R('every imported npm package is listed in the registry\'s code list (the licence panel)', missing.length === 0 ? 'all listed' : missing.join(', '), '', 'all listed', missing.length === 0);
    const badCode = m.CODE.filter((c) => !m.PERMISSIVE.includes(c.licence));
    R('code list: every licence permissive or our own implementation', badCode.length === 0 ? `${m.CODE.length} entries` : badCode.map((c) => `${c.id}: ${c.licence}`).join('; '), '', 'all', badCode.length === 0);
    /* onnxruntime-web only as types in the app code: the runtime comes from the own origin (never bundled by Vite). */
    const valueImports = (imported.get('onnxruntime-web') ?? []).filter((file) => /import\s+(?!type\b)[^;]*from\s*['"]onnxruntime-web/.test(readFileSync(file, 'utf8')) || /import\(\s*['"]onnxruntime-web/.test(readFileSync(file, 'utf8')));
    R('onnxruntime-web imported only as types (runtime loaded from cantorium/models/ort/)', valueImports.length === 0 ? 'types only' : valueImports.map((f) => relative(FRONTEND, f)).join(', '), '', 'types only', valueImports.length === 0);
  }

  /* == 2. The registry ========================================================================================================== */
  {
    const problems = [];
    const builtin = new Set(['pyin', 'tier-b', 'spectral-gating', 'classifier']);
    for (const e of m.MODELS) {
      if (!e.licence || !e.codeLicence || !e.homepage || !e.licenceUrl || typeof e.nonCommercial !== 'boolean') problems.push(`${e.id}: licence/source/nonCommercial`);
      if (e.available && (e.files.length === 0 || e.files.some((f) => !(f.bytes > 0) || !/^[0-9a-f]{64}$/.test(f.sha256) || !f.from?.url?.startsWith('https://')))) problems.push(`${e.id}: files`);
      if (e.available && e.io === null) problems.push(`${e.id}: input format`);
      if (!permissive(e.codeLicence)) problems.push(`${e.id}: code licence ${e.codeLicence}`);
      if (COPYLEFT.test(e.licence)) problems.push(`${e.id}: weights ${e.licence}`);
      if (!e.nonCommercial && !permissive(e.licence)) problems.push(`${e.id}: ${e.licence} is neither permissive nor flagged NC`);
      if (e.nonCommercial && !/NC/.test(e.licence)) problems.push(`${e.id}: flagged NC with ${e.licence}`);
      if (/NC/.test(e.licence) && !e.nonCommercial) problems.push(`${e.id}: NC licence not flagged`);
      if (e.nonCommercial) {
        const fb = e.fallback;
        const ok = builtin.has(fb) || (m.MODELS.find((x) => x.id === fb)?.nonCommercial === false);
        if (!ok) problems.push(`${e.id}: NC without a permissive fallback`);
      }
    }
    R(`registry: ${m.MODELS.length} models with licence, source, size, sha256, nonCommercial, input format; NC → permissive fallback`, problems.length === 0 ? 'complete' : problems.join('; '), '', 'complete', problems.length === 0);
    /* Every entry's texts (about, attribution, reason when not shipped) in all three languages. */
    const missingTexts = [];
    for (const lang of ['en', 'de', 'pl']) {
      const dict = { cantoriumModels: JSON.parse(readFileSync(join(FRONTEND, 'src', 'locales', lang, 'cantoriumModels.json'), 'utf8')) };
      const has = (key) => typeof key.split('.').reduce((o, k) => (o === undefined || o === null ? undefined : o[k]), dict) === 'string';
      for (const e of m.MODELS) for (const part of ['about', 'attribution', ...(e.available ? [] : ['reason'])]) if (!has(`${e.text}.${part}`)) missingTexts.push(`${lang}: ${e.text}.${part}`);
    }
    R('every model\'s about / attribution (/ reason) text in en, de, pl', missingTexts.length === 0 ? 'all there' : missingTexts.join(', '), '', 'all there', missingTexts.length === 0);
    const text = JSON.stringify({ models: m.MODELS, code: m.CODE, runtime: m.RUNTIME });
    const words = text.match(/\b(A|L)?GPL\b|AGPL|LGPL/gi) ?? [];
    R('registry and code list: no GPL/AGPL/LGPL anywhere', words.length === 0 ? 'none' : words.join(', '), '', 'none', words.length === 0);
  }

  /* == 3. The files on disk ====================================================================================================== */
  {
    const known = new Map(m.MODELS.flatMap((e) => e.files.map((f) => [f.name, f])));
    const runtime = new Map(['wasm', 'webgpu'].flatMap((b) => m.runtimeFiles(b).map((f) => [f.name, f])));
    const files = [];
    const walkDir = (dir) => { if (!existsSync(dir)) return; for (const e of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, e.name); if (e.isDirectory()) walkDir(p); else files.push(p); } };
    walkDir(MODELS_DIR);
    const unknown = [], wrong = [], ortBad = [];
    let modelFiles = 0, ortFiles = 0, bytes = 0;
    for (const p of files) {
      const name = relative(MODELS_DIR, p).replace(/\\/g, '/');
      if (name === '.gitignore') continue;
      const data = readFileSync(p);
      bytes += data.length;
      if (name.startsWith('ort/')) {
        ortFiles += 1;
        const want = runtime.get(name);
        const dist = join(FRONTEND, 'node_modules', 'onnxruntime-web', 'dist', name.slice(4));
        if (want === undefined || !existsSync(dist) || sha256(data) !== want.sha256 || sha256(readFileSync(dist)) !== want.sha256) ortBad.push(name);
        continue;
      }
      modelFiles += 1;
      const want = known.get(name);
      if (want === undefined) unknown.push(name);
      else if (data.length !== want.bytes || sha256(data) !== want.sha256) wrong.push(name);
    }
    const gi = join(MODELS_DIR, '.gitignore');
    const ignored = !existsSync(MODELS_DIR) || (existsSync(gi) && readFileSync(gi, 'utf8').split(/\r?\n/).includes('*'));
    R(`public/cantorium/models: ${modelFiles} model files (${(bytes / 1e6).toFixed(1)} MB with the runtime) — each in the registry with size and sha256`,
      unknown.length + wrong.length === 0 ? 'all registered' : [...unknown.map((n) => `unknown ${n}`), ...wrong.map((n) => `mismatch ${n}`)].join('; '), '', 'all registered', unknown.length + wrong.length === 0);
    R(`public/cantorium/models/ort: ${ortFiles} runtime files = onnxruntime-web ${m.ORT_VERSION} dist (MIT)`, ortBad.length === 0 ? 'identical' : ortBad.join(', '), '', 'identical', ortBad.length === 0);
    R('public/cantorium/models is git-ignored (.gitignore "*")', ignored ? 'yes' : 'no', '', 'yes', ignored);
    {
      /* The runtime registry matches the installed onnxruntime-web. */
      const off = [...runtime.values()].filter((f) => { const d = join(FRONTEND, 'node_modules', 'onnxruntime-web', 'dist', f.name.slice(4)); return !existsSync(d) || statSync(d).size !== f.bytes; });
      R('registry RUNTIME matches node_modules/onnxruntime-web', off.length === 0 ? 'matches' : off.map((f) => f.name).join(', '), '', 'matches', off.length === 0);
    }
  }

  /* == 4. The NC switch and the size budget ======================================================================================== */
  {
    const all = new Set(m.MODELS.filter((e) => e.available).map((e) => e.id));
    const off = { ...m.DEFAULT_MODEL_SETTINGS, allowNonCommercial: false };
    const on = m.DEFAULT_MODEL_SETTINGS;
    const tasks = ['f0', 'vocoder', 'denoise', 'align'];
    const chosenOff = tasks.map((t) => m.pickModel(t, off, all));
    const ncChosen = chosenOff.filter((x) => x?.nonCommercial);
    const paths = tasks.map((t, i) => `${t}: ${chosenOff[i]?.id ?? m.fallbackFor(t)}`).join(', ');
    R(`NC switched off: no NC model is chosen, every task has a path (${paths})`, ncChosen.length === 0 ? 'none NC' : ncChosen.map((x) => x.id).join(', '), '', 'none NC', ncChosen.length === 0);
    const vocOn = m.pickModel('vocoder', on, all)?.id ?? null, alignOn = m.pickModel('align', on, all)?.id ?? null;
    R('NC allowed (default): tier C and lyrics option A are chosen', `${vocOn}, ${alignOn}`, '', 'pc-nsf-hifigan, mms-fa', vocOn === 'pc-nsf-hifigan' && alignOn === 'mms-fa');
    const parsed = m.parseSettings('{"allowNonCommercial":false,"backend":"nope","off":["fcpe","x"]}');
    R('settings parse field by field (bad backend → auto, unknown ids dropped)', JSON.stringify(parsed), '', 'NC off, auto, [fcpe]', parsed.allowNonCommercial === false && parsed.backend === 'auto' && parsed.off.length === 1);
    for (const b of m.SIZE_BUDGET) {
      const need = m.downloadBytes(b.build, b.models);
      R(`size budget ${b.tier} (${b.build ?? 'no runtime'}${b.models.length > 0 ? ` + ${b.models.join(', ')}` : ''})`, need / 1e6, 'MB', `≤ ${b.budget / 1e6} MB`, need <= b.budget);
    }
  }

  /* == 5. Pure parts ============================================================================================================== */
  {
    /* Mixed-radix FFT against the direct DFT, n = 960. */
    const n = 960;
    const re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i += 1) { re[i] = Math.sin(i * 0.37) + 0.3 * Math.cos(i * 1.91); im[i] = 0.2 * Math.sin(i * 0.05); }
    const r0 = re.slice(), i0 = im.slice();
    m.fftMixed(re, im);
    let err = 0;
    for (let k = 0; k < n; k += 7) {
      let sr = 0, si = 0;
      for (let j = 0; j < n; j += 1) { const a = (-2 * Math.PI * j * k) / n; sr += r0[j] * Math.cos(a) - i0[j] * Math.sin(a); si += r0[j] * Math.sin(a) + i0[j] * Math.cos(a); }
      err = Math.max(err, Math.hypot(re[k] - sr, im[k] - si));
    }
    m.fftMixed(re, im, true);
    let back = 0;
    for (let i = 0; i < n; i += 1) back = Math.max(back, Math.abs(re[i] - r0[i]), Math.abs(im[i] - i0[i]));
    R('mixed-radix FFT 960: max error against the direct DFT / round trip', `${err.toExponential(2)} / ${back.toExponential(2)}`, '', '< 1e-9', err < 1e-9 && back < 1e-12);
    const t0 = performance.now();
    for (let i = 0; i < 2000; i += 1) m.fftMixed(re, im);
    R('mixed-radix FFT 960: time per transform', (performance.now() - t0) / 2000, 'ms', 'measured', null);
  }
  {
    /* Archives: a ZIP (stored + deflated) and a TAR made here are read back. */
    const a = new TextEncoder().encode('first entry, stored'), b = new Uint8Array(5000).map((_, i) => (i * 7) & 255);
    const parts = [], central = [];
    let off = 0;
    for (const [name, data, method] of [['a.txt', a, 0], ['dir/b.bin', b, 8]]) {
      const comp = method === 0 ? data : new Uint8Array(deflateRawSync(data));
      const nm = new TextEncoder().encode(name);
      const local = new Uint8Array(30 + nm.length); const dv = new DataView(local.buffer);
      dv.setUint32(0, 0x04034b50, true); dv.setUint16(8, method, true); dv.setUint32(18, comp.length, true); dv.setUint32(22, data.length, true); dv.setUint16(26, nm.length, true); local.set(nm, 30);
      const cen = new Uint8Array(46 + nm.length); const cv = new DataView(cen.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(10, method, true); cv.setUint32(20, comp.length, true); cv.setUint32(24, data.length, true); cv.setUint16(28, nm.length, true); cv.setUint32(42, off, true); cen.set(nm, 46);
      parts.push(local, comp); central.push(cen); off += local.length + comp.length;
    }
    const cenLen = central.reduce((s, c) => s + c.length, 0);
    const end = new Uint8Array(22); const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, 2, true); ev.setUint16(10, 2, true); ev.setUint32(12, cenLen, true); ev.setUint32(16, off, true);
    const zip = Buffer.concat([...parts, ...central, end]);
    const z = await m.readZip(new Uint8Array(zip), () => true, async (x) => new Uint8Array((await import('node:zlib')).inflateRawSync(x)));
    const tarHead = (name, size) => { const h = new Uint8Array(512); h.set(new TextEncoder().encode(name), 0); h.set(new TextEncoder().encode(size.toString(8).padStart(11, '0')), 124); h[156] = 48; return h; };
    const tar = Buffer.concat([tarHead('x/one.bin', b.length), b, new Uint8Array(512 - (b.length % 512)), new Uint8Array(1024)]);
    const t = m.readTar(new Uint8Array(tar), (n) => n === 'x/one.bin');
    const ok = sha256(z.get('a.txt')) === sha256(a) && sha256(z.get('dir/b.bin')) === sha256(b) && sha256(t.get('x/one.bin')) === sha256(b);
    R('archives: ZIP (stored, deflated) and TAR entries read back bit-exact', ok ? 'exact' : 'differ', '', 'exact', ok);
    const h = await m.sha256Hex(new TextEncoder().encode('abc'));
    R('loader sha256 (crypto.subtle) = node:crypto', h === sha256('abc') ? 'equal' : h, '', 'equal', h === sha256('abc'));
  }
  {
    /* CTC: emissions that say "k" on frames 3–5, "o" on 8–12, "t" on 15 → those spans. */
    const romanized = m.romanize(['Zmi', 'łuj', 'się', 'Ż']);
    const word = romanized.map((l) => l.letter).join('');
    R('Polish romanised with the syllable kept per letter', `${word} [${romanized.map((l) => l.syllable).join('')}]`, '', 'zmilujsiez', word === 'zmilujsiez' && romanized[3].syllable === 1 && romanized[9].syllable === 3);
    const frames = 20, classes = 31, logp = new Float32Array(frames * classes).fill(Math.log(0.01 / 30));
    const say = (f, tok) => { for (let c = 0; c < classes; c += 1) logp[f * classes + c] = Math.log(c === tok ? 0.99 : 0.01 / 30); };
    for (let f = 0; f < frames; f += 1) say(f, 0);
    for (const f of [3, 4, 5]) say(f, 14);
    for (const f of [8, 9, 10, 11, 12]) say(f, 8);
    say(15, 10);
    const path = m.ctcAlign(logp, frames, classes, [14, 8, 10]);
    const spans = path?.spans.map(([a, b]) => `${a}-${b}`).join(' ');
    R('CTC Viterbi alignment on known emissions', spans ?? 'none', '', '3-5 8-12 15-15', spans === '3-5 8-12 15-15');
    const dbl = m.ctcAlign(logp, frames, classes, [8, 8]);
    R('CTC: a doubled letter needs a blank between (two spans)', dbl === null ? 'none' : dbl.spans.length, 'spans', '2', dbl !== null && dbl.spans.length === 2 && dbl.spans[0][1] < dbl.spans[1][0]);
  }
  {
    /* DeepFilterNet's frame with an identity network: mask 1, deep filter = the frame itself → the input back (null test). */
    const { audio } = m.synthVoice([noteAt(220, 440, 0.2, 1.4, { consonant: 's' })], { sr: SR, vibrato: { rate: 5.5, extent: 40 }, noiseDb: -50, seed: 3 });
    const ident = {
      enc: async (f) => { const n = f.feat_erb.dims[2]; const z = (dims) => ({ type: 'float32', data: new Float32Array(dims.reduce((a, b) => a * b, 1)), dims }); return { e0: z([1, 1, n, 1]), e1: z([1, 1, n, 1]), e2: z([1, 1, n, 1]), e3: z([1, 1, n, 1]), emb: z([1, n, 1]), c0: z([1, 1, n, 1]), lsnr: z([1, n, 1]) }; },
      erbDec: async (f) => { const n = f.emb.dims[1]; return { m: { type: 'float32', data: new Float32Array(n * 32).fill(1), dims: [1, 1, n, 32] } }; },
      dfDec: async (f) => { const n = f.emb.dims[1]; const c = new Float32Array(n * 96 * 10); for (let i = 0; i < n * 96; i += 1) c[i * 10 + 4] = 1; return { coefs: { type: 'float32', data: c, dims: [1, n, 96, 10] } }; }
    };
    const out = await m.denoiseDfn(ident, audio, SR, { chunkFrames: 70 });
    let e = 0, s = 0;
    for (let i = 0; i < audio.length; i += 1) { e += (out[i] - audio[i]) ** 2; s += audio[i] ** 2; }
    const widths = m.erbWidths();
    R('DeepFilterNet frame with an identity network: output = input (STFT, ERB, deep filter, chunks)', 10 * Math.log10(e / s + 1e-30), 'dB', '< −90', 10 * Math.log10(e / s + 1e-30) < -90);
    R('DeepFilterNet ERB bands: 32 bands, ≥ 2 bins, 481 bins in all', `${widths.length} / ${Math.min(...widths)} / ${widths.reduce((a, b) => a + b, 0)}`, '', '32 / 2 / 481', widths.length === 32 && Math.min(...widths) === 2 && widths.reduce((a, b) => a + b, 0) === 481);
  }

  /* == 6. Benchmarks with the models (ORT's WASM backend in Node, one thread as in a page without cross-origin isolation) ======== */
  const present = (id) => m.MODELS.find((e) => e.id === id).files.every((f) => existsSync(join(MODELS_DIR, f.name)) && statSync(join(MODELS_DIR, f.name)).size === f.bytes);
  const anyPresent = m.MODELS.some((e) => e.available && present(e.id));
  if (!anyPresent) {
    for (const e of m.MODELS.filter((x) => x.available)) R(`${e.name}: benchmark`, 'not installed', '', 'node scripts/cantorium-models.mjs --all', null);
    return rows;
  }
  const require = createRequire(join(FRONTEND, 'package.json'));
  const ort = await import(pathToFileURL(require.resolve('onnxruntime-web')).href);
  ort.env.wasm.numThreads = 1;
  const session = async (name) => ort.InferenceSession.create(readFileSync(join(MODELS_DIR, name)), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  const runnerOf = (s) => async (feeds) => {
    const input = {};
    for (const [k, t] of Object.entries(feeds)) input[k] = new ort.Tensor(t.type, t.data, t.dims);
    const got = await s.run(input);
    const out = {};
    for (const [k, t] of Object.entries(got)) out[k] = { type: t.type, data: t.data, dims: t.dims };
    return out;
  };
  const runners = {};
  for (const e of m.MODELS) {
    if (!e.available || !present(e.id)) { if (e.available) R(`${e.name}: benchmark`, 'not installed', '', 'node scripts/cantorium-models.mjs --all', null); continue; }
    const r = {};
    for (const f of e.files) if (f.name.endsWith('.onnx')) r[f.name.split('/').pop().replace(/\.onnx$/, '')] = runnerOf(await session(f.name));
    runners[e.id] = r;
  }
  const one = (id) => Object.values(runners[id])[0];

  /* -- 6a. f0: the stable-note and vibrato material of the pitch area, every tracker against the truth, pYIN beside them. -------- */
  const neural = ['swiftf0', 'crepe-tiny', 'fcpe', 'rmvpe'].filter((id) => runners[id] !== undefined).map((id) => [id, one(id)]);
  /* Each model alone, and fused with pYIN the way the analysis uses it (`dsp/f0.ts`: pYIN gives the value, the model helps with
     voicing and octave): the fused rows must keep the pitch target. */
  const trackers = [['pyin', null], ...neural, ...neural.map(([id, run]) => [`pyin+${id}`, run])];
  const track = async (id, run, audio, a4) => {
    if (id === 'pyin') return m.trackPyin(audio, SR, { a4 }).track;
    if (id.startsWith('pyin+')) {
      const p = m.trackPyin(audio, SR, { a4 });
      return m.fuseF0([p.track, await track(id.slice(5), run, audio, a4)], p.candidates, null);
    }
    if (id === 'swiftf0') return m.trackSwiftF0(run, audio, SR, { a4 });
    return (await m.trackSalience(id, run, audio, SR, a4)).track;
  };
  const pitches = [42, 45, 65, 98, 131, 196, 262, 392, 523, 698, 880, 1000, 1200];
  const sets = [];
  for (const [c, vib, noiseDb] of [[0, null, -50], [1, { rate: 5.5, extent: 50 }, -40]]) {
    const notes = [];
    let t = 0.3;
    pitches.forEach((hz, i) => { notes.push(noteAt(hz, 440, t, t + 0.9, { vowel: VOWELS[(i + c) % 5] })); t += 1.2; });
    sets.push({ kind: 'stable', ...m.synthVoice(notes, { sr: SR, vibrato: vib, noiseDb, seed: 11 + c }) });
  }
  for (const rate of [4.5, 7]) for (const extent of [20, 80]) {
    const notes = [110, 220, 440].map((hz, i) => noteAt(hz, 440, 0.3 + i * 1.9, 0.3 + i * 1.9 + 1.6, { vowel: VOWELS[i + 1] }));
    sets.push({ kind: 'vibrato', rate, extent, ...m.synthVoice(notes, { sr: SR, vibrato: { rate, extent }, noiseDb: -50, seed: Math.round(rate * 10 + extent) }) });
  }
  const seconds = sets.reduce((s, x) => s + x.audio.length / SR, 0);
  for (const [id, run] of trackers) {
    let worst = 0, worstAt = '', found = 0, all = 0, tp = 0, fn = 0, fp = 0, oct = 0, rateErr = 0, extErr = 0, missingVib = 0, ms = 0, gross = 0, inside = 0, notes = 0, none = 0;
    const missed = new Set();
    for (const set of sets) {
      const t0 = performance.now();
      const est = await track(id, run, set.audio, 440);
      ms += performance.now() - t0;
      const truth = set.truth;
      const n = Math.min(est.cents.length, truth.cents.length);
      for (let f = 0; f < n; f += 1) {
        const tv = !Number.isNaN(truth.cents[f]), ev = !Number.isNaN(est.cents[f]);
        if (tv && ev) { tp += 1; if (Math.abs(est.cents[f] - truth.cents[f]) > 600) oct += 1; } else if (tv) fn += 1; else if (ev) fp += 1;
      }
      const sung = sungFromTruth(truth);
      if (set.kind === 'stable') {
        sung.forEach((note, i) => {
          let s = 0, k = 0;
          for (let f = Math.round(note.stable[0] / HOP); f < Math.round(note.stable[1] / HOP); f += 1) {
            if (Number.isNaN(truth.cents[f])) continue;
            all += 1;
            if (Number.isNaN(est.cents[f])) continue;
            s += est.cents[f] - truth.cents[f]; k += 1;
          }
          found += k;
          notes += 1;
          if (k === 0) { missed.add(pitches[i]); none += 1; return; }
          const e = Math.abs(s / k);
          if (e > 50) { gross += 1; return; }
          if (e <= 3) inside += 1;
          if (e > worst) { worst = e; worstAt = `${pitches[i]} Hz`; }
        });
      } else {
        m.decompose(est, null, sung).forEach((shape) => {
          if (shape.vibrato === null) { missingVib += 1; return; }
          rateErr = Math.max(rateErr, Math.abs(shape.vibrato.rate - set.rate));
          extErr = Math.max(extErr, Math.abs(shape.vibrato.extent / set.extent - 1));
        });
      }
    }
    const fmeasure = (2 * tp) / Math.max(1, 2 * tp + fn + fp);
    R(`f0 ${id}: center error on stable notes 42–1200 Hz (max over notes found and within 50 ct; worst at ${worstAt || '—'})`, worst, 'ct', '≤ 3 (pitch target)', id.startsWith('pyin+') ? worst <= 3 : null);
    R(`f0 ${id}: stable notes within ±3 ct / off by > 50 ct / without pitch (${[...missed].map((hz) => `${hz} Hz`).join(', ') || 'none'})`, `${inside} / ${gross} / ${none}`, `of ${notes}`, 'measured', null);
    R(`f0 ${id}: frames found in the stable parts`, (100 * found) / Math.max(1, all), '%', 'measured', null);
    R(`f0 ${id}: voicing F-measure / octave errors`, `${fmeasure.toFixed(3)} / ${((100 * oct) / Math.max(1, tp)).toFixed(2)} %`, '', 'measured', null);
    R(`f0 ${id}: vibrato rate / extent error via decompose (max; ${missingVib} notes without vibrato found)`, `${rateErr.toFixed(3)} Hz / ${(100 * extErr).toFixed(1)} %`, '', '±0.2 Hz / ±10 %', null);
    R(`f0 ${id}: time per minute of 48 kHz audio (${id === 'pyin' ? 'JS' : id.startsWith('pyin+') ? 'both' : 'ORT WASM, 1 thread'})`, (ms / seconds) * 60 / 1000, 's/min', '3 min ≤ 15 s → ≤ 5 s/min', null);
  }
  if (runners.swiftf0 !== undefined) {
    /* The 30 s windows with context give the same frames as one pass over the whole input. */
    const { audio } = m.synthVoice([noteAt(196, 440, 0.2, 40, { vowel: 'o' })], { sr: 16000, vibrato: { rate: 5.5, extent: 40 }, noiseDb: -50, seed: 9 });
    const win = await m.swiftFrames(one('swiftf0'), audio);
    const whole = await one('swiftf0')({ audio: { type: 'float32', data: audio.slice(), dims: [1, audio.length] }, fmin: { type: 'float32', data: Float32Array.of(46.875), dims: [] }, fmax: { type: 'float32', data: Float32Array.of(2093.75), dims: [] } });
    let worst = 0;
    const p = whole.pitch.data;
    for (let k = 0; k < win.hz.length; k += 1) if (win.conf[k] >= 0.5) worst = Math.max(worst, Math.abs(1200 * Math.log2(win.hz[k] / p[k])));
    R('SwiftF0: 30 s windows with context = one pass (max pitch difference, 40 s note)', worst, 'ct', '< 0.5', worst < 0.5);
  }

  /* -- 6b. Tier C: PC-NSF-HiFiGAN, ±200 ct on sustained vowels, pitch and formants against a reference at the target pitch. ---- */
  if (runners['pc-nsf-hifigan'] !== undefined) {
    const run = one('pc-nsf-hifigan');
    /* Through the AsyncTierRenderer the render frame calls (the worker's vocoderTier runs the same renderNsf). */
    const tierC = m.nsfHifiganTier(run);
    let pitchErr = 0, ms = 0, secs = 0;
    const lsd = [], vsRef = [], vsIn = [];
    for (const [vowel, hz, shift] of [['a', 196, 200], ['e', 196, 200], ['i', 196, 200], ['o', 196, 200], ['u', 196, 200], ['a', 131, -200], ['i', 262, -200]]) {
      const note = [noteAt(hz, 440, 0.15, 1.05, { vowel })];
      const { audio, truth } = m.synthVoice(note, { sr: SR, noiseDb: -70, seed: 21 });
      const target = truth.cents.map((c) => (Number.isNaN(c) ? NaN : c + shift));
      const t0 = performance.now();
      const out = await tierC(audio, SR, truth.hop, truth.cents, Float32Array.from(target), 0, 440);
      ms += performance.now() - t0; secs += audio.length / SR;
      const wantHz = hz * 2 ** (shift / 1200);
      const got = pitchOf(out, SR, 0.4, 0.95, wantHz);
      pitchErr = Math.max(pitchErr, Math.abs(got - (truth.centers[0] + shift)));
      const ref = m.synthVoice([noteAt(wantHz, 440, 0.15, 1.05, { vowel })], { sr: SR, noiseDb: -70, seed: 21 }).audio;
      const fo = m.lpcFormants(out, SR, 0.4, 0.95, 3), fref = m.lpcFormants(ref, SR, 0.4, 0.95, 3), fin = m.lpcFormants(audio, SR, 0.4, 0.95, 3);
      for (let k = 0; k < 3; k += 1) {
        if (Number.isFinite(fo[k]) && Number.isFinite(fref[k])) vsRef.push({ e: Math.abs(fo[k] / fref[k] - 1), at: `${vowel} F${k + 1}` });
        if (Number.isFinite(fo[k]) && Number.isFinite(fin[k])) vsIn.push({ e: Math.abs(fo[k] / fin[k] - 1), at: `${vowel} F${k + 1}` });
      }
      if (vowel === 'a' && shift === 200) {
        /* Copy synthesis (no shift) for the log-spectral distance. */
        const copy = await m.renderNsf(run, audio, SR, truth.hop, truth.cents, truth.cents, 0, { a4: 440 });
        const n = 2048, a0 = Math.round(0.35 * SR);
        let s = 0, c = 0;
        for (let at = a0; at + n < Math.round(0.95 * SR); at += n / 2) {
          const spec = (x) => { const re = new Float64Array(n), im = new Float64Array(n); for (let i = 0; i < n; i += 1) re[i] = x[at + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)); dft(re, im); return re.map((v, i) => Math.hypot(v, im[i])); };
          const A = spec(audio), B = spec(copy);
          for (let k = 2; k < n / 2 * 0.7; k += 1) { s += (db(A[k]) - db(B[k])) ** 2; c += 1; }
        }
        lsd.push(Math.sqrt(s / Math.max(1, c)));
      }
    }
    R('tier C (PC-NSF-HiFiGAN): pitch after ±200 ct, vowels a e i o u at 131–262 Hz (max)', pitchErr, 'ct', '±5', null);
    const sum = (v) => { const w = v.reduce((a, b) => (b.e > a.e ? b : a), { e: 0, at: '—' }); return `${(100 * median(v.map((x) => x.e))).toFixed(1)} % / ${(100 * w.e).toFixed(1)} % (${w.at})`; };
    R('tier C: formants F1–F3 (LPC) vs a synthesised reference at the target pitch, ±200 ct (median / worst)', sum(vsRef), '', '±5 % (tiers A, B target)', null);
    R('tier C: formants F1–F3 (LPC) of the output vs the input — formants kept (median / worst)', sum(vsIn), '', 'measured', null);
    R('tier C: copy synthesis log-spectral distance, voiced frames to 15 kHz (mean)', lsd.reduce((a, b) => a + b, 0) / Math.max(1, lsd.length), 'dB', 'measured', null);
    R('tier C: real-time factor, ORT WASM 1 thread (WebGPU is the intended backend)', ms / 1000 / secs, '× real time', 'measured', null);
  }

  /* -- 6c. DeepFilterNet3 on a noisy voice: noise in the pauses lowered, the voice kept. ------------------------------------------ */
  if (runners.deepfilternet3 !== undefined) {
    const r = runners.deepfilternet3;
    const notes = [noteAt(196, 440, 0.5, 2.0, { vowel: 'a', consonant: 's' }), noteAt(262, 440, 2.6, 4.2, { vowel: 'o', consonant: 't' }), noteAt(330, 440, 4.8, 6.4, { vowel: 'e', consonant: 'm' })];
    const opts = { sr: SR, vibrato: { rate: 5.5, extent: 40 }, seed: 31, tail: 1 };
    const clean = m.synthVoice(notes, opts).audio;
    const noisy = m.synthVoice(notes, { ...opts, noiseDb: -45 }).audio;
    for (const atten of [12, 100]) {
      const t0 = performance.now();
      const out = await m.denoiseDfn({ enc: r.enc, erbDec: r.erb_dec, dfDec: r.df_dec }, noisy, SR, { attenLimDb: atten });
      const ms = performance.now() - t0;
      const pause = (x) => rms(x, Math.round(2.1 * SR), Math.round(2.4 * SR)) + rms(x, Math.round(6.6 * SR), Math.round(7.2 * SR));
      const reduction = db(pause(noisy)) - db(pause(out));
      let e = 0, s = 0, en = 0;
      for (const n of notes) for (let i = Math.round((n.start + 0.1) * SR); i < Math.round((n.end - 0.1) * SR); i += 1) { e += (out[i] - clean[i]) ** 2; en += (noisy[i] - clean[i]) ** 2; s += clean[i] ** 2; }
      const lvl = 10 * Math.log10(notes.reduce((acc, n) => acc + rms(out, Math.round((n.start + 0.1) * SR), Math.round((n.end - 0.1) * SR)) ** 2, 0) / notes.reduce((acc, n) => acc + rms(clean, Math.round((n.start + 0.1) * SR), Math.round((n.end - 0.1) * SR)) ** 2, 0));
      const label = atten >= 100 ? 'no limit' : `limit ${atten} dB`;
      R(`denoise DeepFilterNet3 (${label}): noise in the pauses lowered (−45 dBFS noise)`, reduction, 'dB', atten >= 100 ? 'measured' : '≤ 12–13', null);
      R(`denoise DeepFilterNet3 (${label}): SNR on synthetic sung notes before → after (sample by sample)`, `${(10 * Math.log10(s / en)).toFixed(1)} → ${(10 * Math.log10(s / e)).toFixed(1)}`, 'dB', 'measured', null);
      R(`denoise DeepFilterNet3 (${label}): level of the synthetic sung notes against the clean voice`, lvl, 'dB', 'measured', null);
      if (atten === 12) R('denoise DeepFilterNet3: time per minute of 48 kHz audio (ORT WASM, 1 thread)', (ms / (noisy.length / SR)) * 60 / 1000, 's/min', 'measured', null);
    }
  }

  /* -- 6d. MMS aligner on synthetic syllables (formant vowels, noise consonants — not speech: a smoke test and the speed). ------- */
  if (runners['mms-fa'] !== undefined) {
    const sylls = [['ta', 't', 'a'], ['se', 's', 'e'], ['ki', 'k', 'i'], ['po', 'p', 'o'], ['tu', 't', 'u'], ['sa', 's', 'a']];
    const notes = sylls.map(([, c, v], i) => noteAt(220 * 2 ** ((i % 3) / 12), 440, 0.4 + i * 0.7, 0.4 + i * 0.7 + 0.45, { vowel: v, consonant: c, consonantMs: 80 }));
    const { audio, truth } = m.synthVoice(notes, { sr: SR, seed: 41, noiseDb: -60 });
    const t0 = performance.now();
    const got = await m.alignSyllables(one('mms-fa'), audio, SR, sylls.map(([s]) => s));
    const ms = performance.now() - t0;
    const errs = got === null ? [] : got.spans.map((s) => (s.vowel === null ? NaN : Math.abs(s.vowel - truth.vowelOnsets[s.syllable]) * 1000));
    R('MMS aligner: vowel onset error on synthetic syllables (median; synthetic vowels are not speech)', median(errs), 'ms', 'measured', null);
    R('MMS aligner: path score (mean log-probability per frame)', got?.score ?? NaN, '', 'measured', null);
    R('MMS aligner: time per minute of audio (ORT WASM, 1 thread, 4-bit weights)', (ms / (audio.length / SR)) * 60 / 1000, 's/min', 'measured', null);
  }
  return rows;
}

/** A direct power-of-two FFT for the test's spectra (radix-2, in place). */
function dft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k += 1) {
      const c = Math.cos(a * k), s = Math.sin(a * k);
      const xr = re[i + k + len / 2] * c - im[i + k + len / 2] * s, xi = re[i + k + len / 2] * s + im[i + k + len / 2] * c;
      re[i + k + len / 2] = re[i + k] - xr; im[i + k + len / 2] = im[i + k] - xi; re[i + k] += xr; im[i + k] += xi;
    }
  }
}
