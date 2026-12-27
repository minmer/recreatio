/**
 * 2026-12-18 — GRAPHICS OF THE WORLD MAP (`src/app/cogita/worldmap/wmGraphics.ts`), without a browser, on a fake localStorage:
 *   1. decideGraphics: every choice × WebGL × power saving × remembered answer;
 *   2. powerSaving: any power signal on (slow frames are not one: since r7 they are a sticky fallback of auto, see 5);
 *   3. the power question: answer kept while on, asked again after off → on, not after on → on;
 *   4. setGraphicsChoice: stored on this device, 'auto' removes the key, listeners hear it;
 *   5. reportFrame: slowFrames after 3 s above 40 ms, back after 3 s under 30 ms (hysteresis); the fallback stays (slowFallback)
 *      until a menu choice; the figures switch (B10) lives in memory only;
 *   6. every `cogitaWorld.graphics.*` key in en, de and pl, and a notice (`cogitaMap3d.notice.*`) for every failure reason.
 *
 *   node scripts/app-wm-graphics-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
  clear: () => { store.clear(); }
};

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-graphics-'));
await build({
  entryPoints: { gfx: 'src/app/cogita/worldmap/wmGraphics.ts' }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error',
  jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
const G = await import(pathToFileURL(join(workspace, 'gfx.js')).href);

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

/* -- 1. decideGraphics ---------------------------------------------------------------------------------------------------------- */
const want = (choice, glOk, saving, answer) => {
  if (choice === 'simple' || !glOk) return { mode: 'simple', ask: false };
  if (choice === 'full' || !saving) return { mode: 'full', ask: false };
  return answer === null ? { mode: 'simple', ask: true } : { mode: answer, ask: false };
};
let table = 0;
const bad = [];
for (const choice of ['auto', 'full', 'simple']) for (const glOk of [true, false]) for (const saving of [true, false]) for (const answer of [null, 'full', 'simple']) {
  const got = G.decideGraphics({ choice, glOk, saving, answer });
  table += 1;
  if (JSON.stringify(got) !== JSON.stringify(want(choice, glOk, saving, answer))) bad.push({ choice, glOk, saving, answer, got });
}
check(`decideGraphics: all ${table} cases`, bad, []);
check('decideGraphics: auto, saving, no answer → ask, simple while asking', G.decideGraphics({ choice: 'auto', glOk: true, saving: true, answer: null }), { mode: 'simple', ask: true });
check('decideGraphics: full without WebGL → simple', G.decideGraphics({ choice: 'full', glOk: false, saving: false, answer: null }), { mode: 'simple', ask: false });
check('decideGraphics: full chosen ignores power saving', G.decideGraphics({ choice: 'full', glOk: true, saving: true, answer: 'simple' }), { mode: 'full', ask: false });
check('decideGraphics: auto, saving, answered full → full', G.decideGraphics({ choice: 'auto', glOk: true, saving: true, answer: 'full' }), { mode: 'full', ask: false });

/* -- 2. powerSaving ------------------------------------------------------------------------------------------------------------- */
const off = { battery: false, saveData: false, reducedMotion: false, nativeSaver: false, slowFrames: false };
check('powerSaving: nothing on → false', G.powerSaving(off), false);
check('powerSaving: each power signal alone → true, slow frames alone → false', Object.keys(off).map((k) => G.powerSaving({ ...off, [k]: true })), [true, true, true, true, false]);

/* -- 3. The power question ------------------------------------------------------------------------------------------------------ */
store.clear();
check('question: nothing stored → no answer', G.savingAnswer(), null);
G.noteSituation(true);
check('question: first time on → still no answer (asked)', G.savingAnswer(), null);
G.answerSaving('full');
check('question: answered full', [G.savingAnswer(), JSON.parse(store.get('cg-wm-power'))], ['full', { answer: 'full', armed: false }]);
G.noteSituation(true); G.noteSituation(true);
check('question: on → on without off → answer kept (not asked)', G.savingAnswer(), 'full');
G.noteSituation(false);
check('question: off → armed, answer still there', JSON.parse(store.get('cg-wm-power')), { answer: 'full', armed: true });
G.noteSituation(true);
check('question: off → on again → answer forgotten (asked again)', G.savingAnswer(), null);
check('question: … and auto asks again', G.decideGraphics({ choice: 'auto', glOk: true, saving: true, answer: G.savingAnswer() }), { mode: 'simple', ask: true });
G.answerSaving('simple');
G.noteSituation(true);
check('question: new answer kept while on', G.savingAnswer(), 'simple');
store.set('cg-wm-power', '{broken');
check('question: broken value → no answer, never throws', G.savingAnswer(), null);

/* -- 4. setGraphicsChoice ------------------------------------------------------------------------------------------------------- */
store.clear();
check('choice: default auto', G.graphicsChoice(), 'auto');
G.setGraphicsChoice('simple');
check('choice: simple stored', [G.graphicsChoice(), store.get('cg-wm-graphics')], ['simple', 'simple']);
G.setGraphicsChoice('full');
check('choice: full stored', [G.graphicsChoice(), store.get('cg-wm-graphics')], ['full', 'full']);
G.setGraphicsChoice('auto');
check('choice: auto removes the key', [G.graphicsChoice(), store.has('cg-wm-graphics')], ['auto', false]);
store.set('cg-wm-graphics', 'weird');
check('choice: unknown value → auto', G.graphicsChoice(), 'auto');

/* -- 5. reportFrame ------------------------------------------------------------------------------------------------------------- */
const run = (ms, from, to, step = 16) => { for (let t = from; t <= to; t += step) G.reportFrame(ms, t); };
const slow = () => G.slowFramesForCheck();
G.resetFramesForCheck();
run(50, 0, 2900);
check('frames: 2.9 s above 40 ms → not yet slow', slow(), false);
run(50, 2916, 3100);
check('frames: 3 s above 40 ms → slow', slow(), true);
run(35, 3116, 8000);
check('frames: 30–40 ms keeps slow (hysteresis)', slow(), true);
run(20, 8016, 10900);
check('frames: 2.9 s under 30 ms → still slow', slow(), true);
run(20, 10916, 11100);
check('frames: 3 s under 30 ms → fast again', slow(), false);
G.resetFramesForCheck();
run(50, 0, 2000); run(20, 2016, 2100); run(50, 2116, 4500);
check('frames: a fast frame breaks the slow streak', slow(), false);
G.resetFramesForCheck();
run(50, 0, 1500); run(50, 5000, 6000);
check('frames: a pause (nothing moving) does not count', slow(), false);
run(50, 9000, 9700);
check('frames: short slow moves add up to 3 s → slow', slow(), true);
G.resetFramesForCheck();
G.reportFrame(60000, 60000); G.reportFrame(60000, 120000);
check('frames: a picture that took a minute (a hidden tab) counts as one second', slow(), false);
for (let t = 121200; t <= 124800; t += 1200) G.reportFrame(1200, t);
check('frames: pictures of more than a second each are slow, too', slow(), true);
G.resetFramesForCheck();
run(50, 0, 2900); G.slowAnew(); run(50, 2916, 5000);
check('frames: fewer pixels from now on → counted anew', slow(), false);
G.resetFramesForCheck();
check('fallback: none before slow frames', G.slowFallback(), false);
run(50, 0, 3100);
check('fallback: slow frames set the sticky fallback', G.slowFallback(), true);
run(20, 3116, 7000);
check('fallback: stays after the frames are fast again (until the next load or a menu choice)', [slow(), G.slowFallback()], [false, true]);
G.setGraphicsChoice('auto');
check('fallback: a menu choice clears it (and the streaks)', [slow(), G.slowFallback()], [false, false]);
run(50, 8000, 9000);
check('fallback: … and counting starts anew', G.slowFallback(), false);
store.clear();
G.resetFramesForCheck();
check('figures: on by default', G.figuresWanted(), true);

G.setFiguresWanted(false);
check('figures: off, kept in memory only (nothing stored)', [G.figuresWanted(), store.size], [false, 0]);
G.setFiguresWanted(true);
check('figures: on again', G.figuresWanted(), true);

/* -- 6. Texts ------------------------------------------------------------------------------------------------------------------- */
const keysOf = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' && v !== null ? keysOf(v, `${p}${k}.`) : [`${p}${k}`]));
const used = ['title', 'choice.full', 'choice.simple', 'choice.auto', 'ask', 'askLabel', 'answerFull', 'answerSimple'];
const langs = {};
for (const lang of ['en', 'de', 'pl']) {
  const j = JSON.parse(await readFile(`src/locales/${lang}/cogitaWorld.json`, 'utf8'));
  langs[lang] = j.graphics === undefined ? [] : keysOf(j.graphics).sort();
  check(`texts (${lang}): every cogitaWorld.graphics key used by the code`, used.filter((k) => !langs[lang].includes(k)), []);
  const empty = langs[lang].filter((k) => k.split('.').reduce((o, p) => o?.[p], j.graphics) === '');
  check(`texts (${lang}): none empty`, empty, []);
}
check('texts: same keys in en, de, pl', [langs.de, langs.pl], [langs.en, langs.en]);
const reasons = ['nowebgl', 'blocked', 'lost', 'compile', 'draw', 'blank', 'load', 'detached', 'slow'];
const src = await readFile('src/app/cogita/worldmap/wmGraphics.ts', 'utf8');
check('every GlFailure reason is listed here', (src.match(/export type GlFailure = ([^;]+);/)?.[1] ?? '').split('|').map((x) => x.trim().replace(/'/g, '')).sort(), [...reasons].sort());
for (const lang of ['en', 'de', 'pl']) {
  const m = JSON.parse(await readFile(`src/locales/${lang}/cogitaMap3d.json`, 'utf8'));
  check(`texts (${lang}): a notice for every failure reason, the figures switch`, [reasons.filter((r) => typeof m.notice?.[r] !== 'string' || m.notice[r] === ''), typeof m.figures, typeof m.figuresSays], [[], 'string', 'string']);
}
const pl = JSON.parse(await readFile('src/locales/pl/cogitaWorld.json', 'utf8')).graphics;
check('texts (pl): the question word for word', pl?.ask, 'Oszczędzanie energii jest włączone. Chcesz mapę w 3D czy w 2D?');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
