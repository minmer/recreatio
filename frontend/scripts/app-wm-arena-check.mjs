/**
 * 2026-12-24 (card "arena"; GUARDIANS-ORDER §1–§6, MOTION-ORDER §1, §4) — THE GUARDIANS' ARENA (`worldmap/play/arena/`: `Arena.tsx`,
 * `arenaModel.ts`, `arenaScene.ts`, `ArenaFlat.tsx`, the words in `locales/<lang>/cogitaArena.json`).
 *
 * Without a browser:
 *   1. the words: the same keys in en / de / pl, Polish plurals one/few/many/other, no warlike word;
 *   2. the plan of a moment (`arenaPlan`): the order W4 asker → W3 → W4 others → W6 → W9, the card's times, at most 5 s; wrong = W5;
 *      reduced has no W3; off is all at once (0 ms);
 *   3. growth: 13 % per wrong answer, never more than 160 % — the map's `growthOf`;
 *   4. the layout: one tower, a triangle centre (5), a pentagon centre of mixed plinths (12), a big centre (40) and more, on phone and
 *      desktop bands: every place on the floor, the asker one step in front, stable; no two guardians meet on the screen — at rest,
 *      with each one asking, with everybody grown to the limit — and all stay inside the band;
 *   5. the frames: the end of a moment is the rest of the props; a tap (skip) is the end at once; W4 grows the going light to 2.4×
 *      and fades it in 600 ms; W3 sends small warm lights; W5 grows the asker by 13 % and adds one warm light; W6 bows and fades, the
 *      plinth sinks only after 200 ms, the flowers come; W9 raises the water; the asker steps back (300 ms), then the next forward
 *      (400 ms); reduced: no travelling light, the light does not grow, the asker cross-fades.
 * In a browser (headless Edge/Chrome, `harness/arena.tsx`), at 390x844 with touch and at 1280x800 with a mouse:
 *   6. the four arenas (1, 5, 12, 40) in WebGL: one render, no frame at rest, no overlap, what is drawn = the rest; a picture of each;
 *   7. moments: right with spread and a guardian giving way (the basin rises), wrong, gave way, a new asker: frames while they run,
 *      none after, the plan ≤ 5 s, the end = the rest; a tap in the middle lands on the end at once and calls onSkip;
 *      reduced (frames, no W3) and off (no frame at all);
 *   8. a lost context: the flat SVG picture with every guardian, and moments still end at rest; unmounting frees the context;
 *   9. no visible text in the arena, the names for screen readers (en, pl); no errors on the page.
 * Pictures: SHOTS=<dir> (default the scratch folder of the order).
 *
 *   node scripts/app-wm-arena-check.mjs        (NO_BROWSER=1: the browser part is skipped)
 */
import { build } from 'esbuild';
import { mkdtempSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const FE = process.cwd();

/* -- 1. The words ------------------------------------------------------------------------------------------------------------------ */
const FORBIDDEN = {
  en: /\b(attack\w*|enem(y|ies)|battle\w*|lost|lose|losing|fight\w*|defeat\w*|kill\w*)\b/i,
  de: /angriff|angreif|feind|schlacht|kampf|kämpf|verlor|verlier|besieg/i,
  pl: /atak|wr[óo]g|bitw|walk[aię]|walcz|przegr|strac|pokona/i
};
const flat = (o, p = '', out = {}) => { for (const [k, v] of Object.entries(o)) { const q = p ? `${p}.${k}` : k; if (typeof v === 'string') out[q] = v; else if (v && typeof v === 'object') flat(v, q, out); } return out; };
const words = Object.fromEntries(['en', 'de', 'pl'].map((l) => [l, flat(JSON.parse(readFileSync(join(FE, 'src/locales', l, 'cogitaArena.json'), 'utf8')))]));
const keysOf = (l) => Object.keys(words[l]).map((k) => k.replace(/\.(one|few|many|other)$/, '')).filter((k, i, a) => a.indexOf(k) === i).sort();
check('1 the same keys in en, de and pl', [keysOf('de'), keysOf('pl')], [keysOf('en'), keysOf('en')]);
check('1 Polish counts have one, few, many and other', ['centre', 'guardian', 'asking', 'faded'].map((k) => ['one', 'few', 'many', 'other'].every((f) => typeof words.pl[`${k}.${f}`] === 'string')), [true, true, true, true]);
for (const l of ['en', 'de', 'pl']) check(`1 no warlike word in the ${l} words of the arena`, Object.entries(words[l]).filter(([, v]) => FORBIDDEN[l].test(v)).map(([k]) => k), []);
check('1 "gave way" in the order\'s words (de, pl)', [words.de.gaveWay.replace('{name}: ', ''), words.pl.gaveWay.replace('{name}: ', '')], ['Er gibt den Turm frei', 'strażnik ustępuje']);

/* -- The pure model, bundled for node ------------------------------------------------------------------------------------------------ */
const A = `${join(FE, 'src/app/cogita/worldmap/').replace(/\\/g, '/')}`;
const M = await (async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wm-arena-'));
  writeFileSync(join(dir, 'entry.ts'), [`export * from '${A}play/arena/arenaModel';`, `export { growthOf } from '${A}map3d/m3Guardians';`].join('\n'));
  await build({ entryPoints: { e: join(dir, 'entry.ts') }, bundle: true, format: 'esm', platform: 'node', outdir: dir, logLevel: 'error', nodePaths: [join(FE, 'node_modules')] });
  const mod = await import(pathToFileURL(join(dir, 'e.js')).href);
  rmSync(dir, { recursive: true, force: true });
  return mod;
})();

/* -- 2. The plan ------------------------------------------------------------------------------------------------------------------- */
const ms = M.ARENA_MS;
check('2 the card\'s times (ms)', [ms.back, ms.forward, ms.lightOut, ms.spread, ms.grow, ms.gaveFade, ms.sinkAfter, ms.sink, ms.flowers, ms.basin], [300, 400, 600, 1000, 600, 800, 200, 900, 600, 800]);
const rightAll = { kind: 'right', since: 0, tower: 'a', putOut: ['a', 'b', 'c'], gaveWay: ['b'] };
const pAll = M.arenaPlan(rightAll, {}, 'full');
check('2 right with spread and a guardian giving way: W4 asker, W3, W4 others, W6, W9', pAll.steps.map((s) => [s.rule, s.at, s.ms, s.towers.join(',')]),
  [['W4', 0, 600, 'a'], ['W3', 600, 1000, 'b,c'], ['W4', 1600, 600, 'b,c'], ['W6', 2200, 1700, 'b'], ['W9', 3900, 800, '']]);
check('2 … all of it within 5 s', [pAll.total, pAll.total <= 5000, M.ARENA_TOTAL_MAX], [4700, true, 5000]);
check('2 right, only the asker\'s light: W4 alone', M.arenaPlan({ kind: 'right', since: 0, tower: 'a' }).steps.map((s) => s.rule), ['W4']);
check('2 wrong: W5 (600 ms)', [M.arenaPlan({ kind: 'wrong', since: 0, tower: 'a' }).steps.map((s) => s.rule), M.arenaPlan({ kind: 'wrong', since: 0, tower: 'a' }).total], [['W5'], 600]);
check('2 gave way: W6 then W9 (2.5 s)', [M.arenaPlan({ kind: 'gaveWay', since: 0, tower: 'a', gaveWay: ['a'] }).steps.map((s) => s.rule), M.arenaPlan({ kind: 'gaveWay', since: 0, tower: 'a', gaveWay: ['a'] }).total], [['W6', 'W9'], 2500]);
check('2 without a basin: no W9', M.arenaPlan(rightAll, { basin: false }).steps.map((s) => s.rule), ['W4', 'W3', 'W4', 'W6']);
check('2 reduced: no travelling light (W3), the rest as it is', [M.arenaPlan(rightAll, {}, 'reduced').steps.map((s) => s.rule), M.arenaPlan(rightAll, {}, 'reduced').total], [['W4', 'W4', 'W6', 'W9'], 3700]);
const pOff = M.arenaPlan(rightAll, {}, 'off');
check('2 off: everything at once', [pOff.total, pOff.steps.every((s) => s.at === 0 && s.ms === 0)], [0, true]);
check('2 no moment, no plan', M.arenaPlan(null), { steps: [], total: 0 });

/* -- 3. Growth ---------------------------------------------------------------------------------------------------------------------- */
check('3 13 % per wrong answer, at most 160 %', [0, 1, 2, 3, 4, 5, 9].map((g) => Math.round(M.arenaGrowth(g) * 100)), [100, 113, 126, 139, 152, 160, 160]);
check('3 … the map\'s growth (growthOf) up to the limit', [0, 1, 2, 3, 4, 5, 9].map((g) => Math.round(Math.min(M.GROW_LIMIT, M.growthOf(g)) * 1000) === Math.round(M.arenaGrowth(g) * 1000)), [true, true, true, true, true, true, true]);

/* -- 4. The layout ------------------------------------------------------------------------------------------------------------------ */
const SH = [{ sides: 3, star: false }, { sides: 4, star: false }, { sides: 5, star: false }];
const members = (n, mix) => Array.from({ length: n }, (_, i) => ({ id: `g${i}`, shape: mix ? SH[i % 3] : { sides: 3, star: false } }));
const guardiansOf = (L, extra = {}) => L.spots.map((s, i) => ({ id: s.id, name: s.id, hue: (i * 0.37) % 1, shape: s.shape, lights: 1 + ((i * 3) % 7), warm: i % 4 === 1 ? 1 : 0, grown: 0, gaveWay: false, ...extra }));
const stateOf = (L, guardians, more = {}) => ({ layout: L, guardians, moment: null, plan: null, ask: { from: null, to: null, since: -Infinity }, won: { from: 0, to: 0 }, skipped: -Infinity, motion: 'full', dark: false, ...more });
const CASES = [['tower', 1], [{ sides: 3, star: false }, 5], [{ sides: 5, star: false }, 12], [{ sides: 6, star: false }, 40], [{ sides: 4, star: false }, 8], [{ sides: 7, star: true }, 20]];
const BANDS = [[390, 208], [360, 208], [1280, 260], [768, 260]];
let slowest = 0;
const bad = [];
for (const [scope, n] of CASES) for (const [w, h] of BANDS) {
  const t0 = performance.now();
  const L = M.arenaLayout(scope, members(n, n > 5), w, h);
  slowest = Math.max(slowest, performance.now() - t0);
  const tag = `${scope === 'tower' ? 'tower' : M.shapeKey(scope)}/${n}@${w}x${h}`;
  if (L.spots.length !== n) bad.push(`${tag}: ${L.spots.length} places`);
  for (const s of L.spots) {
    if (!M.insideBy(L.floor.outline, s.x, s.y, L.plinthR)) bad.push(`${tag}: ${s.id} off the floor`);
    if (!M.insideBy(L.floor.outline, s.fx, s.fy, 0.3)) bad.push(`${tag}: ${s.id}'s step off the floor`);
    if (!(s.fy < s.y)) bad.push(`${tag}: ${s.id}'s step not in front`);
  }
  if (JSON.stringify(M.arenaLayout(scope, members(n, n > 5), w, h).spots) !== JSON.stringify(L.spots)) bad.push(`${tag}: not stable`);
  for (const grown of [0, 5]) for (const asker of [null, ...L.spots.map((s) => s.id)]) {
    const d = M.arenaFrame(stateOf(L, guardiansOf(L, { lights: 12, warm: 3, grown }), { ask: { from: null, to: asker, since: -Infinity }, motion: 'off' }), 0);
    const boxes = M.figureBoxes(L, d), ov = M.overlaps(boxes);
    if (ov.length > 0) bad.push(`${tag} grown ${grown} asker ${asker}: ${ov.slice(0, 2).map((p) => p.join('/')).join(' ')} meet`);
    const out = boxes.filter((b) => b.x0 < -0.5 || b.y0 < -0.5 || b.x1 > w + 0.5 || b.y1 > h + 0.5);
    if (out.length > 0) bad.push(`${tag} grown ${grown} asker ${asker}: ${out[0].id} outside the band`);
  }
}
check('4 every arena: on the floor, the step in front, stable, nobody meets anybody, all inside the band (6 groups × 4 bands × every asker × grown 0/5)', bad.slice(0, 6), []);
check('4 one tower: one row on a round floor; many guardians: two rows', [M.arenaLayout('tower', members(1), 390, 208).rows, M.arenaLayout('tower', members(1), 390, 208).floor.shape.sides, M.arenaLayout({ sides: 6, star: false }, members(40, true), 390, 208).rows], [1, 0, 2]);
check('4 each guardian on his own plinth outline (a centre of mixed regions)', M.arenaLayout({ sides: 5, star: false }, members(6, true), 390, 208).spots.map((s) => s.shapeKey), ['s3', 's4', 's5', 's3', 's4', 's5']);
/* The best of five (a busy machine only slows single runs). */
const quick = Math.min(...Array.from({ length: 5 }, () => { const t0 = performance.now(); M.arenaLayout({ sides: 6, star: false }, members(40, true), 1280, 260); return performance.now() - t0; }));
console.log(`     (the slowest first layout took ${slowest.toFixed(1)} ms; 40 guardians on 1280x260, best of five: ${quick.toFixed(1)} ms)`);
check('4 the layout is quick enough to redo on a resize (40 guardians < 60 ms)', quick < 60, true);

/* -- 5. The frames ------------------------------------------------------------------------------------------------------------------ */
const r3 = (x) => Math.round(x * 1000) / 1000;
/* The same digest as the harness page (`window.__a.drawn/rest`). */
const digest = (d) => JSON.stringify({
  figures: d.figures.filter((f) => f.alpha > 0.01).map((f) => [f.id, r3(f.x), r3(f.y), r3(f.foot), r3(f.scale), r3(f.alpha), r3(f.here), r3(f.bow)]),
  plinths: d.plinths.filter((p) => p.alpha > 0.01 && p.sink < 1).map((p) => [p.id, r3(p.sink), r3(p.alpha)]),
  lights: [d.lights.filter((l) => l.a > 0.01).length, r3(d.lights.filter((l) => l.a > 0.01).reduce((a, l) => a + l.x + l.z * 3 + l.d * 7 + l.a * 11 + (l.warm ? 13 : 0), 0))],
  flowers: [d.flowers.filter((x) => x.a * x.k > 0.01).length, r3(d.flowers.reduce((a, x) => a + x.k * x.a, 0))],
  water: d.water.filter((w) => w.a > 0.01).map((w) => [r3(w.level), r3(w.a)])
});
{
  const L = M.arenaLayout({ sides: 5, star: false }, members(6, true), 390, 208);
  const before = guardiansOf(L);
  const T0 = 10_000;
  /* Right: g0 asks; his light, one of g1's (g1 had one: he gives way) and one of g2's go out. */
  const m = { kind: 'right', since: T0, tower: 'g0', putOut: ['g0', 'g1', 'g2'], gaveWay: ['g1'] };
  const after = before.map((g) => (g.id === 'g0' || g.id === 'g2' ? { ...g, lights: g.lights - 1, warm: Math.min(g.warm, g.lights - 1) } : g.id === 'g1' ? { ...g, lights: 0, gaveWay: true } : g));
  const plan = M.arenaPlan(m, {}, 'full');
  const won = { from: 0, to: 1 / 6 };
  const S = (more = {}) => stateOf(L, after, { moment: m, plan, ask: { from: null, to: 'g0', since: -Infinity }, won, ...more });
  const rest = digest(M.arenaFrame(stateOf(L, after, { ask: { from: null, to: 'g0', since: -Infinity }, won: { from: won.to, to: won.to } }), T0 + 99_999));
  check('5 the end of a moment is the rest of the props', digest(M.arenaFrame(S(), T0 + plan.total + 1)) === rest, true);
  check('5 a tap (skip) is the end at once', digest(M.arenaFrame(S({ skipped: T0 + 20 }), T0 + 30)) === rest, true);
  check('5 off: the end at once', digest(M.arenaFrame(S({ plan: M.arenaPlan(m, {}, 'off'), motion: 'off' }), T0 + 1)) === rest, true);
  check('5 until: frames up to the plan\'s end, none after a tap', [M.arenaUntil(S()), M.arenaUntil(S({ skipped: T0 + 20 }))], [T0 + plan.total, 0]);
  const dotD = 1.7 * L.u;
  const going = (t) => M.arenaFrame(S(), T0 + t).lights.filter((l) => !l.warm && l.d > dotD * 1.001);
  const g300 = going(300), g590 = going(590);
  check('5 W4: the going light grows and fades (half-way: larger, half-seen)', [g300.length >= 1, g300.every((l) => l.d / dotD > 1 && l.d / dotD < M.LIGHT_OUT_SCALE && l.a > 0 && l.a < 1)], [true, true]);
  check('5 W4: … to 2.4× and gone by 600 ms', [g590.length >= 1 && g590.every((l) => l.d / dotD > 2.35 && l.a < 0.03), M.LIGHT_OUT_SCALE], [true, 2.4]);
  const travellers = (t, s = S()) => M.arenaFrame(s, T0 + t).lights.filter((l) => l.warm && l.ring === 0).length;
  check('5 W3: small warm lights travel to g1 and g2 (after the asker\'s light, before their own go out)', [travellers(300), travellers(1100) >= 2, travellers(1700)], [0, true, 0]);
  check('5 reduced: no travelling light, the light does not grow', [travellers(1100, S({ plan: M.arenaPlan(m, {}, 'reduced'), motion: 'reduced' })), M.arenaFrame(S({ plan: M.arenaPlan(m, {}, 'reduced'), motion: 'reduced' }), T0 + 300).lights.every((l) => l.d <= dotD * 1.001 || l.ring === 0)], [0, true]);
  const w6 = plan.steps.find((s) => s.rule === 'W6').at;
  const at = (t) => M.arenaFrame(S(), T0 + w6 + t);
  const p1 = (t) => at(t).plinths.find((p) => p.id === 'g1');
  const f1 = (t) => at(t).figures.find((f) => f.id === 'g1');
  check('5 W6: he bows and fades; his plinth sinks only after 200 ms', [p1(150)?.sink ?? 0, (p1(600)?.sink ?? 0) > 0 && (p1(600)?.sink ?? 1) < 1, f1(300).bow > 0, f1(300).alpha < 1, f1(900)?.alpha ?? 0], [0, true, true, true, 0]);
  check('5 W6: then the flowers come up (5)', [at(1000).flowers.length, at(1700).flowers.filter((x) => x.k * x.a > 0.99).length], [0, 5]);
  const w9 = plan.steps.find((s) => s.rule === 'W9').at;
  const level = (t) => (M.arenaFrame(S(), T0 + w9 + t).water[0]?.level ?? 0);
  check('5 W9: the water rises once, to the share won', [level(-10), level(400) > 0 && level(400) < won.to, r3(level(800))], [0, true, r3(won.to)]);
  check('5 W9: … its surface covers that share of the basin (a quarter won: half the radius; all: the whole inside)', [r3(M.waterSurface(L.basin, 0.25).r / M.waterSurface(L.basin, 1).r), r3(M.waterSurface(L.basin, 1).r / (L.basin.r * M.BASIN_IN))], [0.5, 0.985]);
  /* Wrong: g3 grows by 13 % and gets one warm light. */
  const mw = { kind: 'wrong', since: T0, tower: 'g3' };
  const afterW = before.map((g) => (g.id === 'g3' ? { ...g, lights: g.lights + 1, warm: g.warm + 1, grown: 1 } : g));
  const SW = (t, motion = 'full') => M.arenaFrame(stateOf(L, afterW, { moment: mw, plan: M.arenaPlan(mw, {}, motion), ask: { from: null, to: 'g3', since: -Infinity }, motion }), T0 + t);
  const sc = (t) => SW(t).figures.find((f) => f.id === 'g3').scale;
  check('5 W5: the asker grows 13 % in 600 ms', [r3(sc(0)), sc(300) > 1 && sc(300) < 1.13, r3(sc(600))], [1, true, 1.13]);
  const nW = (t) => SW(t).lights.filter((l) => l.a > 0.01).length;
  check('5 W5: one more (warm) light', nW(700) - nW(-1), 1);
  /* A new asker: back 300 ms, then forward 400 ms. */
  const ask = { from: 'g0', to: 'g4', since: T0 };
  const SA = (t, motion = 'full') => M.arenaFrame(stateOf(L, before, { ask, motion }), T0 + t);
  const pos = (d, id) => { const f = d.figures.find((x) => x.id === id), s = L.byId.get(id); return r3((f.y - s.y) / (s.fy - s.y)); };
  check('5 a new asker: the one who asked steps back first (300 ms), then the next steps forward (400 ms)', [pos(SA(0), 'g0'), pos(SA(150), 'g0') > 0 && pos(SA(150), 'g0') < 1, pos(SA(300), 'g0'), pos(SA(300), 'g4'), pos(SA(500), 'g4') > 0 && pos(SA(500), 'g4') < 1, pos(SA(700), 'g4')], [1, true, 0, 0, true, 1]);
  check('5 … reduced: he cross-fades instead of walking', [[0, 1].includes(pos(SA(100, 'reduced'), 'g0')), SA(100, 'reduced').figures.find((f) => f.id === 'g0').alpha < 1], [true, true]);
  check('5 until (asker change): 700 ms', M.arenaUntil(stateOf(L, before, { ask })), T0 + 700);
  check('5 a fall reported twice (with the right answer, then as its own moment) is played once', [
    M.takeMoment({ kind: 'gaveWay', since: 1, tower: 'g1', gaveWay: ['g1'] }, new Set(['g1'])), M.takeMoment({ kind: 'gaveWay', since: 1, tower: 'g1' }, new Set(['g1'])),
    M.takeMoment({ kind: 'right', since: 1, tower: 'g0', putOut: ['g0', 'g1', 'g2'], gaveWay: ['g1', 'g2'] }, new Set(['g1']))?.gaveWay, M.takeMoment(rightAll, new Set(['x'])) === rightAll
  ], [null, null, ['g2'], true]);
}

/* -- 6.–9. In a browser -------------------------------------------------------------------------------------------------------------- */
if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') { console.log('SKIP the browser part: no browser found (NO_BROWSER=1)'); }
  else { console.error('FAIL no Edge/Chrome found. Install one, set BROWSER_EXE, or run with NO_BROWSER=1.'); failed += 1; }
} else {
  const SHOTS = process.env.SHOTS ?? 'C:/Users/AKM.LAPTOP-AKM/AppData/Local/Temp/claude/s/408688534574/scratchpad/agents/arena/shots';
  try { mkdirSync(SHOTS, { recursive: true }); } catch { /* no folder: no pictures */ }
  const work = mkdtempSync(join(tmpdir(), 'wm-arena-page-'));
  const pages = {};
  for (const lang of ['en', 'pl']) pages[lang] = await buildPage(join(work, lang), 'arena', join(FE, 'scripts/harness/arena.tsx'), { body: 'margin:0;padding:0', lang });
  const VIEWS = [{ tag: '390x844', w: 390, h: 844, touch: true, band: 208 }, { tag: '1280x800', w: 1280, h: 800, touch: false, band: 260 }];
  const api = await launch({ page: pages.en, width: 390, height: 844 });
  const shot = async (name) => { try { await api.shot(join(SHOTS, `${name}.png`)); } catch { /* a picture is a bonus */ } };
  const open = async (lang, query, view) => {
    await api.size(view.w, view.h, view.touch);
    await api.send('Page.navigate', { url: `${pathToFileURL(pages[lang]).href}?${query}` });
    await api.sleep(200);
    const ok = await api.until(`!!(window.__a && window.__a.ready && window.__a.stats.renders > 0) || !!document.getElementById('err')`, 10000);
    await api.sleep(250);
    return ok;
  };
  const A_ = (expr) => api.eval(`(() => { const a = window.__a; return ${expr}; })()`);
  const err = () => api.eval(`document.getElementById('err')?.textContent ?? null`);
  const counts = () => A_(`({ frames: a.stats.frames, raf: a.raf, renders: a.stats.renders })`);
  /** No frame for a while: the arena rests. */
  const rests = async () => { const c0 = await counts(); await api.sleep(450); const c1 = await counts(); return c1.frames === c0.frames && c1.raf === c0.raf; };
  /** Frames while a moment runs (sampled a little after it began), then rest after its plan's end; the end equals the rest. */
  const runs = async (start, wait = 300) => {
    const c0 = await counts();
    const total = await A_(`(${start}, a.plan().total)`);
    await api.sleep(Math.min(wait, Math.max(0, total - 100)));
    const c1 = await counts();
    await api.sleep(Math.max(0, total - wait) + 350);
    const resting = await rests();
    return { total, moving: total === 0 ? c1.frames === c0.frames : c1.frames > c0.frames && c1.raf > c0.raf, resting, end: (await A_('a.drawn()')) === (await A_('a.rest()')) };
  };
  const tapBand = async (view) => {
    const r = await api.eval(`(() => { const b = document.querySelector('.cg-arena').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
    if (view.touch) { await api.touch('touchStart', [[r.x, r.y]]); await api.touch('touchEnd', []); }
    else await api.click(r.x, r.y);
  };
  const ARENAS = [['tower', 'scope=tower&n=1'], ['triangle-5', 'scope=s3&n=5'], ['pentagon-12-mixed', 'scope=s5&n=12&mix=1'], ['hexagon-40-mixed', 'scope=s6&n=40&mix=1']];
  for (const view of VIEWS) {
    const tag = view.tag;
    /* 6. The four arenas at rest. */
    for (const [name, query] of ARENAS) {
      await open('en', query, view);
      const e = await err();
      if (e) { check(`6 ${tag} ${name}: the page runs`, e.slice(0, 300), null); continue; }
      const info = await A_(`({ mode: document.querySelector('.cg-arena').dataset.arena, h: Math.round(document.querySelector('.cg-arena').getBoundingClientRect().height), contexts: a.stats.contexts, ov: a.boxes().overlaps, same: a.drawn() === a.rest() })`);
      check(`6 ${tag} ${name}: WebGL, one context, the band ${view.band} px high, nobody overlaps, drawn = rest`, [info.mode, info.contexts, info.h, info.ov, info.same], ['gl', 1, view.band, [], true]);
      check(`6 ${tag} ${name}: it rests (no animation frame at all)`, [await rests(), await A_('a.stats.frames'), await A_('a.raf')], [true, 0, 0]);
      await shot(`arena-${name}-${tag}`);
    }
    await open('en', 'scope=s5&n=12&mix=1&dark=1', view);
    await shot(`arena-pentagon-12-mixed-dark-${tag}`);
    /* 7. Moments (12 guardians of a pentagon centre). */
    await open('en', 'scope=s5&n=12&mix=1', view);
    const r1 = await runs(`a.right('g0', ['g0', 'g1', 'g4'], ['g1'])`, 1000);
    check(`7 ${tag} right with spread and one giving way: ≤ 5 s, frames while it runs, rest after, the end = the rest`, [r1.total, r1.total <= 5000, r1.moving, r1.resting, r1.end], [4700, true, true, true, true]);
    check(`7 ${tag} … the basin holds the share won (1 of 12)`, await A_(`JSON.parse(a.drawn()).water.map((w) => w[0])`), [r3(1 / 12)]);
    await shot(`arena-after-right-${tag}`);
    const r2 = await runs(`a.wrong('g2')`);
    check(`7 ${tag} wrong: 600 ms, frames, rest, the end = the rest`, [r2.total, r2.moving, r2.resting, r2.end], [600, true, true, true]);
    const r3_ = await runs(`a.gaveWay(['g3'])`, 600);
    check(`7 ${tag} gave way: 2.5 s, frames, rest, the end = the rest; the water rises to 2 of 12`, [r3_.total, r3_.moving, r3_.resting, r3_.end, await A_(`JSON.parse(a.drawn()).water.map((w) => w[0])`)], [2500, true, true, true, [r3(2 / 12)]]);
    {
      const c0 = await counts();
      await A_("a.ask('g5')");
      await api.sleep(250);
      const c1 = await counts();
      await api.sleep(800);
      check(`7 ${tag} a new asker (back 300 ms, forward 400 ms): frames, then rest at the new place`, [c1.frames > c0.frames, await rests(), (await A_('a.drawn()')) === (await A_('a.rest()'))], [true, true, true]);
    }
    /* A tap in the middle of a moment: the end at once, onSkip called, no more frames. */
    const skips0 = await A_('a.skips');
    await A_(`a.right('g6', ['g6', 'g7'], ['g7'])`);
    await api.sleep(150);
    await tapBand(view);
    await api.sleep(120);
    check(`7 ${tag} a tap in the middle: onSkip, the end at once, then rest`, [(await A_('a.skips')) - skips0, (await A_('a.drawn()')) === (await A_('a.rest()')), await rests()], [1, true, true]);
    /* A fall reported twice: with the right answer and 100 ms later as its own moment — W6 comes once, in the right answer's order. */
    await A_("a.right('g10', ['g10', 'g11'], ['g11'])");
    await api.sleep(100);
    await A_("a.gaveWay(['g11'])");
    await api.sleep(1100);
    const g11 = await A_("(JSON.parse(a.drawn()).figures.find((f) => f[0] === 'g11') ?? [])[5] ?? null");
    await api.sleep(4700 - 1200 + 400);
    check(`7 ${tag} a fall reported twice is played once (1.2 s in he still stands), then rest at the end`, [g11, await rests(), (await A_('a.drawn()')) === (await A_('a.rest()'))], [1, true, true]);
    /* reduced and off */
    await A_(`a.set({ motion: 'reduced' })`);
    const r5 = await runs(`a.right('g8', ['g8', 'g9'])`, 300);
    check(`7 ${tag} reduced: no travelling light (W3), frames (fading), rest, the end = the rest`, [await A_(`a.plan().steps.map((s) => s.rule).join(',')`), r5.moving, r5.resting, r5.end], ['W4,W4', true, true, true]);
    await A_(`a.set({ motion: 'off' })`);
    const c0 = await counts();
    const r6 = await runs(`a.wrong('g9')`, 200);
    const c1 = await counts();
    check(`7 ${tag} off: no animation frame at all, one render, the end at once`, [r6.total, c1.frames - c0.frames, c1.raf - c0.raf, c1.renders > c0.renders, r6.end], [0, 0, 0, true, true]);
    /* 8. A lost context: the flat picture. */
    await open('en', 'scope=s5&n=12&mix=1', view);
    const lost = await A_('a.lose()');
    const flatOk = await api.until(`document.querySelector('.cg-arena')?.dataset.arena === 'flat' && !!document.querySelector('[data-arena-flat]')`, 4000);
    check(`8 ${tag} a lost context: the flat SVG picture, every guardian in it, the WebGL part freed`, [lost, flatOk, await api.eval(`document.querySelectorAll('[data-arena-flat] [data-arena-figure]').length`), await A_('a.stats.lost'), await A_('a.stats.disposed'), !!(await api.eval(`document.querySelector('.cg-arena-canvas')`))], [true, true, 12, 1, 1, false]);
    const r7 = await runs(`a.right('g0', ['g0', 'g1'], ['g1'])`, 400);
    check(`8 ${tag} … moments in the flat picture: frames, rest, the end = the rest (only fading: no W3)`, [await A_(`a.plan().steps.map((s) => s.rule).join(',')`), r7.moving, r7.resting, r7.end], ['W4,W4,W6,W9', true, true, true]);
    await shot(`arena-flat-${tag}`);
    await open('en', 'scope=s3&n=5', view);
    await A_('a.unmount()');
    await api.sleep(150);
    check(`8 ${tag} unmounting frees its one context`, await A_(`[a.stats.contexts, a.stats.disposed]`), [1, 1]);
  }
  /* 9. Words: none visible; the names for screen readers. */
  {
    const view = VIEWS[0];
    for (const lang of ['en', 'pl']) {
      await open(lang, 'scope=s3&n=5&won=0.4', view);
      const seen = await api.eval(`(() => { const r = document.querySelector('.cg-arena'); const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT); const out = []; while (w.nextNode()) { const n = w.currentNode; if (!n.parentElement.closest('.cg-arena-sr') && n.textContent.trim() !== '') out.push(n.textContent); } return out; })()`);
      const sr = await api.eval(`[...document.querySelectorAll('.cg-arena-sr li')].map((l) => l.textContent)`);
      const hidden = await api.eval(`(() => { const r = document.querySelector('.cg-arena-sr').getBoundingClientRect(); return r.width <= 1 && r.height <= 1; })()`);
      check(`9 ${lang}: no visible text in the arena; the guardians and the share won for screen readers (hidden)`, [seen, sr.length, hidden], [[], 6, true]);
      check(`9 ${lang}: … the asker and a missing count`, lang === 'en' ? [sr[0], sr[5]] : [sr[0], sr[5]], lang === 'en' ? ['Abraham asks now: 1 question still missing', 'Already yours here: 40 %'] : ['Abraham pyta teraz: brakuje jeszcze 1 pytania', 'Tutaj jest już twoje: 40 %']);
      check(`9 ${lang}: the arena is named (role group)`, await api.eval(`document.querySelector('.cg-arena').getAttribute('role') + ' / ' + document.querySelector('.cg-arena').getAttribute('aria-label')`), lang === 'en' ? 'group / 5 guardians of knowledge' : 'group / 5 strażników wiedzy');
    }
  }
  const problems = api.problems.filter((p) => !/favicon|ERR_FILE_NOT_FOUND|Download the React DevTools/.test(p));
  check('the pages ran without errors', problems.slice(0, 5), []);
  await api.close();
  try { rmSync(work, { recursive: true, force: true }); } catch { /* temp */ }
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
