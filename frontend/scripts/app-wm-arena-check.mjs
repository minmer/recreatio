/**
 * 2026-12-24 (card "arena"; GUARDIANS-ORDER §1–§6, MOTION-ORDER §1, §4) — THE GUARDIANS' ARENA (`worldmap/play/arena/`: `Arena.tsx`,
 * `arenaModel.ts`, `arenaScene.ts`, `ArenaFlat.tsx`, the words in `locales/<lang>/cogitaArena.json`).
 *
 * Without a browser:
 *   1. the words: the same keys in en / de / pl, Polish plurals one/few/many/other, no warlike word; one who is won "comes over to
 *      your side" (2026-12-25, the owner: "we aren't fighting with the guardian");
 *   2. the plan of a moment (`arenaPlan`): the order W4 asker → W3 → W4 others → W6 → W9, the card's times, at most 5 s; wrong = W5;
 *      reduced has no W3 and no W9; a weak device has no W3 and no W9; off is all at once (0 ms); a change of asker 550 ms (400 without one before);
 *      2026-12-25 (owner: the spark) — with the answer's place the spark first (350 ms), then W4 / W5 at him; a plain right answer and
 *      the next asker's step together 1.5 s; never the spark when reduced, off or weak;
 *   3. growth: 13 % per wrong answer, never more than 160 % — the map's `growthOf`;
 *   4. the layout: one tower, a triangle centre (5), a pentagon centre of mixed plinths (12), a big centre (40) and more, on phone and
 *      desktop bands: every place on the floor, the centre (where the asker stands, 2026-12-25 "like in a quiz show") on the floor in
 *      front of the arc's middle, stable; no two guardians meet on the screen — at rest, with each one asking (he stands in front of
 *      them at the centre), with everybody grown to the limit, his dots included — and all stay inside the band; 2026-12-25
 *      (coordinator) — the column behind the centre is free: the asker's dots never lie on another guardian; every dot at least
 *      DOT_MIN_PX on the screen, never more than LIFE_ROWS_ARENA rows; longer lives: one bar for everybody (the same frame, one
 *      segment per question, segments BAR_PX high);
 *   4b. 2026-12-25 (owner: "all the guardians for all the towers … 40 guardians … in one amphitheater") — THE TIERS: more than
 *      ARC_MAX guardians stand on tiers behind the stage, one stand per sector (in their order, an aisle between two, the central
 *      aisle behind the centre), every guardian there; 13/2 … 300/6 on phone and desktop bands: on his tier, his way to the centre
 *      past nobody's plinth, nobody meets anybody (grown to the tiers' limit, GROW_TIERS), all inside the band; every target
 *      (`hitCells`) apart from every other and at least HIT_PX
 *      each way (up to 60 guardians on a phone band; on a desktop band always); a waiting one (`dim`): paler, one short solid bar, a right answer turns his segment as anybody's (W4); quick;
 *   5. the frames: the end of a moment is the rest of the props; a tap (skip) is the end at once; 2026-12-25 (owner: dots) — every
 *      life is ONE ROW of dots (two rows when long; longer: the arena's bar): light red = a life he still has, light green = one taken
 *      in this challenge, nothing else; one dot size in an arena; W4 turns the asker's dot red → green, growing to 1.4× and settling in 600 ms;
 *      W3 sends small green lights; W5 grows the asker by 13 % and a new light red dot grows in from 0.6×; the spark flies from the
 *      answer to the dot that changes in 350 ms (none when reduced); W6 (2026-12-25): he nods and his colours turn from white to his
 *      tone in 800 ms, he stays on his plinth (no fading, no
 *      sinking, no flowers); W9 raises the water; the asker walks back (300 ms), the next one sets off 150 ms later and walks to the
 *      centre (400 ms); reduced: no travelling light, the light does not grow, the asker cross-fades; the colours: white for a tower
 *      never conquered, green … red by the tone; the point under a guardian finds him (the chip).
 * In a browser (headless Edge/Chrome, `harness/arena.tsx`), at 390x844 with touch and at 1280x800 with a mouse:
 *   6. the four arenas (1, 5, 12, 40) in WebGL: one render, no frame at rest, no overlap, what is drawn = the rest, one mark per
 *      question (dots ≥ DOT_MIN_PX, or the bar); a picture of each; 2026-12-25 — the amphitheatre (40 in 4 sectors, 120 in 6, groups
 *      with three sectors waiting) on the challenge's band: every guardian drawn, tiers and sectors, at rest, no overlap, targets
 *      apart (≥ HIT_PX for 40), a tap on each of a sample finds him; the flat picture alike (day and night pictures);
 *   7. moments: right with spread and a guardian giving way (the basin rises), wrong, gave way, a new asker: frames while they run,
 *      none after, the plan ≤ 5 s, the end = the rest; a tap in the middle lands on the end at once and calls onSkip;
 *      reduced (frames, no W3) and off (no frame at all);
 *   8. a lost context: the flat SVG picture with every guardian, and moments still end at rest; unmounting frees the context;
 *   9. no visible text in the arena, the names for screen readers (en, pl); no errors on the page;
 *  10. the chip (2026-12-25): the mouse over a guardian shows his name, his questions and his strength; away it goes; a tap on a
 *      guardian (touch) shows it and never skips; a tap elsewhere closes it and skips; the arrow keys walk through the guardians;
 *  11. 2026-12-25 (owner: "a double click on the guardian, if there is more than one guardian, in the arena mode should give a
 *      question from this guardian") — a double click (mouse) / double tap (touch) picks him (onPick), a single tap only shows his
 *      chip; the chip's button "Let him ask" does the same by keyboard; nothing with one guardian left, nor on the asker; the one
 *      the host names as next (`next`, owner: "the question should be the same") has a still "Next" over him, never the asker;
 *  12. the spark in the page: it starts where the answer stood, flies towards the asker and is gone within 500 ms; Animacje off or
 *      reduced: no spark.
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
check('1 Polish counts have one, few, many and other', ['centre', 'guardian', 'asking', 'faded', 'chip.questions'].map((k) => ['one', 'few', 'many', 'other'].every((f) => typeof words.pl[`${k}.${f}`] === 'string')), [true, true, true, true, true]);
for (const l of ['en', 'de', 'pl']) check(`1 no warlike word in the ${l} words of the arena`, Object.entries(words[l]).filter(([, v]) => FORBIDDEN[l].test(v)).map(([k]) => k), []);
check('1 one who is won comes over to the learner\'s side (2026-12-25: not a fight; en, de, pl)', [words.en.gaveWay, words.de.gaveWay, words.pl.gaveWay].map((w) => w.replace('{name} ', '')), ['is on your side now', 'steht jetzt auf deiner Seite', 'jest teraz po twojej stronie']);

/* -- The pure model, bundled for node ------------------------------------------------------------------------------------------------ */
const A = `${join(FE, 'src/app/cogita/worldmap/').replace(/\\/g, '/')}`;
const M = await (async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wm-arena-'));
  writeFileSync(join(dir, 'entry.ts'), [`export * from '${A}play/arena/arenaModel';`, `export { growthOf, guardianColour, lifeColour, LIFE_LEFT, LIFE_TAKEN, LIFE_PEAK, LIFE_NEW } from '${A}map3d/m3Guardians';`].join('\n'));
  await build({ entryPoints: { e: join(dir, 'entry.ts') }, bundle: true, format: 'esm', platform: 'node', outdir: dir, logLevel: 'error', nodePaths: [join(FE, 'node_modules')] });
  const mod = await import(pathToFileURL(join(dir, 'e.js')).href);
  rmSync(dir, { recursive: true, force: true });
  return mod;
})();

/* -- 2. The plan ------------------------------------------------------------------------------------------------------------------- */
const ms = M.ARENA_MS;
check('2 the card\'s times (ms), the spark\'s flight (2026-12-25, the owner\'s change of W4/W5) at most 500', [ms.back, ms.forward, ms.lead, ms.lightOut, ms.spread, ms.grow, ms.turn, ms.turnNod, ms.basin, M.W6_MS, ms.spark, ms.spark <= 500], [300, 400, 150, 600, 1000, 600, 800, 350, 800, 800, 350, true]);
const rightAll = { kind: 'right', since: 0, tower: 'a', putOut: ['a', 'b', 'c'], gaveWay: ['b'] };
const pAll = M.arenaPlan(rightAll, {}, 'full');
check('2 right with spread and a guardian giving way: W4 asker, W3, W4 others, W6, W9', pAll.steps.map((s) => [s.rule, s.at, s.ms, s.towers.join(',')]),
  [['W4', 0, 600, 'a'], ['W3', 600, 1000, 'b,c'], ['W4', 1600, 600, 'b,c'], ['W6', 2200, 800, 'b'], ['W9', 3000, 800, '']]);
check('2 … all of it within 5 s', [pAll.total, pAll.total <= 5000, M.ARENA_TOTAL_MAX], [3800, true, 5000]);
check('2 right, only the asker\'s light: W4 alone', M.arenaPlan({ kind: 'right', since: 0, tower: 'a' }).steps.map((s) => s.rule), ['W4']);
check('2 wrong: W5 (600 ms)', [M.arenaPlan({ kind: 'wrong', since: 0, tower: 'a' }).steps.map((s) => s.rule), M.arenaPlan({ kind: 'wrong', since: 0, tower: 'a' }).total], [['W5'], 600]);
check('2 came over: W6 then W9 (1.6 s)', [M.arenaPlan({ kind: 'gaveWay', since: 0, tower: 'a', gaveWay: ['a'] }).steps.map((s) => s.rule), M.arenaPlan({ kind: 'gaveWay', since: 0, tower: 'a', gaveWay: ['a'] }).total], [['W6', 'W9'], 1600]);
check('2 without a basin: no W9', M.arenaPlan(rightAll, { basin: false }).steps.map((s) => s.rule), ['W4', 'W3', 'W4', 'W6']);
check('2 reduced: no travelling light (W3) and no basin glow (W9: the moment stays quick), the rest as fades', [M.arenaPlan(rightAll, {}, 'reduced').steps.map((s) => s.rule), M.arenaPlan(rightAll, {}, 'reduced').total], [['W4', 'W4', 'W6'], 2000]);
check('2 a weak device (< 30 frames a second): no W3, no W9', [M.arenaPlan(rightAll, { weak: true }, 'full').steps.map((s) => s.rule), M.arenaPlan(rightAll, { weak: true }, 'full').total], [['W4', 'W4', 'W6'], 2000]);
/* 2026-12-25 (owner: the spark) — where the answer stood is known: the spark flies first, then the dot changes. */
const SPK = { x: 0, y: 0, score: 1 };
const rightAllS = { ...rightAll, spark: SPK };
check('2 the spark first, then the dot: right with everything (spark, W4, W3, W4, W6, W9) still within 5 s', [M.arenaPlan(rightAllS, {}, 'full').steps.map((s) => [s.rule, s.at, s.ms]).slice(0, 2), M.arenaPlan(rightAllS, {}, 'full').total, M.arenaPlan(rightAllS, {}, 'full').total <= M.ARENA_TOTAL_MAX], [[['spark', 0, 350], ['W4', 350, 600]], 4150, true]);
check('2 the spark: right at the asker alone 950 ms, wrong 950 ms (spark, W5)', [M.arenaPlan({ kind: 'right', since: 0, tower: 'a', spark: SPK }).steps.map((s) => s.rule), M.arenaPlan({ kind: 'right', since: 0, tower: 'a', spark: SPK }).total, M.arenaPlan({ kind: 'wrong', since: 0, tower: 'a', spark: SPK }).steps.map((s) => s.rule), M.arenaPlan({ kind: 'wrong', since: 0, tower: 'a', spark: SPK }).total], [['spark', 'W4'], 950, ['spark', 'W5'], 950]);
check('2 no spark when reduced, off or weak, nor when his own dot does not change (only the others\' went out)', [M.arenaPlan(rightAllS, {}, 'reduced').steps.map((s) => s.rule), M.arenaPlan(rightAllS, {}, 'off').total, M.arenaPlan(rightAllS, { weak: true }, 'full').steps.map((s) => s.rule), M.arenaPlan({ kind: 'right', since: 0, tower: 'a', putOut: ['b'], spark: SPK }).steps[0].rule], [['W4', 'W4', 'W6'], 0, ['W4', 'W4', 'W6'], 'W3']);
check('2 a change of asker: 550 ms after one who stood there (back 300, the next sets off 150 ms later, 400), 400 ms for the first, 0 off',
  [M.askMs(true, 'full'), M.askMs(false, 'full'), M.askMs(true, 'reduced'), M.askMs(true, 'off')], [550, 400, 550, 0]);
check('2 the reaction and the next asker\'s step after a right answer at the asker only: ≤ 1.5 s (without the spark 1150, with it 1500)', [M.arenaPlan({ kind: 'right', since: 0, tower: 'a' }).total + M.askMs(true, 'full'), M.arenaPlan({ kind: 'right', since: 0, tower: 'a', spark: SPK }).total + M.askMs(true, 'full')], [1150, 1500]);
const pOff = M.arenaPlan(rightAll, {}, 'off');
check('2 off: everything at once', [pOff.total, pOff.steps.every((s) => s.at === 0 && s.ms === 0)], [0, true]);
check('2 no moment, no plan', M.arenaPlan(null), { steps: [], total: 0 });

/* -- 3. Growth ---------------------------------------------------------------------------------------------------------------------- */
check('3 13 % per wrong answer, at most 160 %', [0, 1, 2, 3, 4, 5, 9].map((g) => Math.round(M.arenaGrowth(g) * 100)), [100, 113, 126, 139, 152, 160, 160]);
check('3 … the map\'s growth (growthOf) up to the limit', [0, 1, 2, 3, 4, 5, 9].map((g) => Math.round(Math.min(M.GROW_LIMIT, M.growthOf(g)) * 1000) === Math.round(M.arenaGrowth(g) * 1000)), [true, true, true, true, true, true, true]);

/* -- 4. The layout ------------------------------------------------------------------------------------------------------------------ */
const SH = [{ sides: 3, star: false }, { sides: 4, star: false }, { sides: 5, star: false }];
const members = (n, mix) => Array.from({ length: n }, (_, i) => ({ id: `g${i}`, shape: mix ? SH[i % 3] : { sides: 3, star: false } }));
const guardiansOf = (L, extra = {}) => L.spots.map((s, i) => ({ id: s.id, name: s.id, hue: (i * 0.37) % 1, shape: s.shape, lights: 1 + ((i * 3) % 7), taken: i % 3 === 2 ? 1 : 0, warm: i % 4 === 1 ? 1 : 0, grown: 0, gaveWay: false, ...extra }));
const stateOf = (L, guardians, more = {}) => ({ layout: L, guardians, moment: null, plan: null, ask: { from: null, to: null, since: -Infinity }, won: { from: 0, to: 0 }, skipped: -Infinity, motion: 'full', dark: false, ...more });
/** 2026-12-25 — a tiers' spot stands on one of the tiers, at its height. */
const onTier = (L, s) => L.tiers.some((q) => s.x >= q.x0 - 1e-6 && s.x <= q.x1 + 1e-6 && s.y >= q.y0 - 1e-6 && s.y <= q.y1 + 1e-6 && Math.abs(q.z - s.z) < 1e-6);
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
    /* 2026-12-25 — the tiers: he stands on his tier (not on the stage), his way leads from his plinth to the centre */
    if (L.kind === 'tiers') {
      if (!onTier(L, s)) bad.push(`${tag}: ${s.id} on no tier`);
      if (s.way === null || Math.hypot(s.way[0] - s.x, s.way[1] - s.y) > 1e-9 || Math.hypot(s.way[s.way.length - 3] - s.fx, s.way[s.way.length - 2] - s.fy) > 1e-9) bad.push(`${tag}: ${s.id}'s way does not lead to the centre`);
    } else {
      if (!M.insideBy(L.floor.outline, s.x, s.y, L.plinthR)) bad.push(`${tag}: ${s.id} off the floor`);
      if (!M.insideBy(L.floor.outline, s.sx, s.sy, 0.3)) bad.push(`${tag}: ${s.id}'s step off the floor`);
    }
    if (!M.insideBy(L.floor.outline, s.fx, s.fy, 0.3)) bad.push(`${tag}: the centre off the floor`);
    if (s.fx !== L.centre.x || s.fy !== L.centre.y) bad.push(`${tag}: ${s.id} asks elsewhere than at the centre`);
    /* the centre lies in front of the arc's middle (its ends may come further forward: they stand far to the side) */
    if (Math.abs(s.x) < 1.5 && !(s.fy < s.y)) bad.push(`${tag}: the centre not in front of ${s.id}`);
  }
  if (JSON.stringify(M.arenaLayout(scope, members(n, n > 5), w, h).spots) !== JSON.stringify(L.spots)) bad.push(`${tag}: not stable`);
  for (const [grown, lives] of [[0, 12], [5, 12], [5, 30]]) for (const asker of [null, ...L.spots.map((s) => s.id)]) {
    const d = M.arenaFrame(stateOf(L, guardiansOf(L, { lights: lives, taken: 3, warm: 3, grown }), { ask: { from: null, to: asker, since: -Infinity }, motion: 'off' }), 0);
    const boxes = M.figureBoxes(L, d), ov = M.overlaps(boxes).filter(([x, y]) => x !== asker && y !== asker);
    if (ov.length > 0) bad.push(`${tag} grown ${grown} asker ${asker}: ${ov.slice(0, 2).map((p) => p.join('/')).join(' ')} meet`);
    /* 2026-12-25 (coordinator: the asker's dots lay on the body of the guardian behind him) — his dots (his 4th box) meet nobody */
    const his = asker === null ? undefined : boxes.filter((b) => b.id === asker)[3];
    const onOther = his === undefined ? [] : boxes.filter((b) => b.id !== asker && Math.min(b.x1, his.x1) - Math.max(b.x0, his.x0) > 0.5 && Math.min(b.y1, his.y1) - Math.max(b.y0, his.y0) > 0.5);
    if (onOther.length > 0) bad.push(`${tag} grown ${grown} asker ${asker}: his dots on ${onOther[0].id}`);
    /* … every dot at least DOT_MIN_PX, at most LIFE_ROWS_ARENA rows (the tiers: DOT_MIN_TIERS, LIFE_ROWS_TIERS); else one bar for all (segments BAR_PX high, one frame each) */
    const seen = (l) => Math.abs(M.projectAt(L.view, l.x + 0.5, l.y, l.z).x - M.projectAt(L.view, l.x - 0.5, l.y, l.z).x) * (l.h === undefined ? l.d * M.DOT_SEEN / M.DOT_BILL : l.h);
    const marks = d.lights.filter((l) => l.edge !== true), frames = d.lights.filter((l) => l.edge === true);
    if (marks.length !== d.figures.reduce((k, f) => k + f.lives, 0)) bad.push(`${tag} grown ${grown}: ${marks.length} marks for ${d.figures.reduce((k, f) => k + f.lives, 0)} questions`);
    if (d.bar === null && (d.grid.rows > (L.kind === 'tiers' ? M.LIFE_ROWS_TIERS : M.LIFE_ROWS_ARENA) || frames.length > 0 || marks.some((l) => seen(l) < (L.kind === 'tiers' ? M.DOT_MIN_TIERS : M.DOT_MIN_PX) - 0.05))) bad.push(`${tag} grown ${grown}: dots ${Math.min(...marks.map(seen)).toFixed(1)} px in ${d.grid.rows} rows`);
    if (d.bar !== null && (frames.length !== d.figures.length || marks.some((l) => l.h === undefined || seen(l) < M.BAR_PX - 0.05) || new Set(frames.map((l) => l.d.toFixed(6))).size !== 1)) bad.push(`${tag} grown ${grown}: the bar is not one look for all`);
    const out = boxes.filter((b) => b.x0 < -0.5 || b.y0 < -0.5 || b.x1 > w + 0.5 || b.y1 > h + 0.5);
    if (out.length > 0) bad.push(`${tag} grown ${grown} asker ${asker}: ${out[0].id} outside the band`);
  }
}
check('4 every arena: on the floor, the centre in front, stable, nobody meets anybody (the asker stands in front of them, his dots over nobody), all inside the band, dots ≥ 8 px in ≤ 2 rows (the tiers, 2026-12-26: ≥ 6 px in ≤ 4 rows) or one bar for all (6 groups × 4 bands × every asker × grown 0/5 × 15 and 33 dots)', bad.slice(0, 6), []);
check('4 the column behind the centre stays free: nobody stands within half a column of x = 0 (two or more guardians)', CASES.filter(([, n]) => n > 1).flatMap(([scope, n]) => { const L = M.arenaLayout(scope, members(n, n > 5), 390, 208); return L.spots.filter((s) => Math.abs(s.x) < L.col * 0.5).map((s) => `${n}:${s.id}`); }), []);
check('4 one tower: one row on a round floor; up to ARC_MAX (12) the arc (8: two rows); more: the tiers (2026-12-25)', [M.arenaLayout('tower', members(1), 390, 208).rows, M.arenaLayout('tower', members(1), 390, 208).floor.shape.sides, M.ARC_MAX, M.arenaLayout({ sides: 5, star: false }, members(12, true), 390, 208).kind, M.arenaLayout({ sides: 4, star: false }, members(8, true), 1280, 260).kind, M.arenaLayout({ sides: 6, star: false }, members(13, true), 390, 208).kind, M.arenaLayout({ sides: 6, star: false }, members(40, true), 390, 208).kind], [1, 0, 12, 'arc', 'arc', 'tiers', 'tiers']);
check('4 each guardian on his own plinth outline (a centre of mixed regions)', M.arenaLayout({ sides: 5, star: false }, members(6, true), 390, 208).spots.map((s) => s.shapeKey), ['s3', 's4', 's5', 's3', 's4', 's5']);
/* The best of five (a busy machine only slows single runs). */
const quick = Math.min(...Array.from({ length: 5 }, () => { const t0 = performance.now(); M.arenaLayout({ sides: 6, star: false }, members(40, true), 1280, 260); return performance.now() - t0; }));
console.log(`     (the slowest first layout took ${slowest.toFixed(1)} ms; 40 guardians on 1280x260, best of five: ${quick.toFixed(1)} ms)`);
check('4 the layout is quick enough to redo on a resize (40 guardians < 60 ms)', quick < 60, true);

/* -- 4b. The amphitheatre (2026-12-25) ---------------------------------------------------------------------------------------------- */
/*
 * The largest real regions (measured 2026-12-25 through readWorld → regionMapOf → buildModelWorld): the probe worlds 32 towers in 4
 * sub-regions (chemistry), 33 in 4 (gospels); the generated 86-tower world 60 in 5; the challenge check's 600-tower world 86 in 6; the
 * overlay's 600-tower world 300 in 6; a generated 1000-tower world 143 in 8.
 */
const sectorsOf = (n, k) => Array.from({ length: n }, (_, i) => ({ id: `g${i}`, shape: SH[i % 3], sector: Math.floor((i * k) / n) }));
const PHONE = [[390, 286], [390, 371]], DESK = [[1280, 620], [1280, 700]];
const THEATRES = [[13, 2], [40, 4], [60, 5], [86, 6], [120, 6], [143, 8], [300, 6]];
const tbad = [], small = [];
let tSlow = 0;
for (const [n, k] of THEATRES) for (const [w, h] of [...PHONE, ...DESK]) {
  const tag = `${n}/${k}@${w}x${h}`;
  const t0 = performance.now();
  const L = M.arenaLayout({ sides: 6, star: false }, sectorsOf(n, k), w, h);
  tSlow = Math.max(tSlow, performance.now() - t0);
  if (L.kind !== 'tiers' || L.spots.length !== n || new Set(L.spots.map((x) => x.id)).size !== n || L.sectors !== k) { tbad.push(`${tag}: ${L.kind} ${L.spots.length} spots ${L.sectors} sectors`); continue; }
  /* every tier: each sector one run of neighbours, an aisle between two sectors wider than any gap inside one; nobody behind the centre */
  for (let r = 0; r < L.rows; r += 1) {
    const row = L.spots.filter((x) => x.row === r).sort((a, b) => a.x - b.x);
    const runs = row.map((x) => x.sector).filter((v, i, a) => i === 0 || a[i - 1] !== v);
    if (new Set(runs).size !== runs.length) tbad.push(`${tag}: a sector split on tier ${r}`);
    const gaps = row.slice(1).map((x, i) => ({ d: x.x - row[i].x, other: x.sector !== row[i].sector, mid: row[i].x < 0 && x.x > 0 }));
    const inside = Math.max(0, ...gaps.filter((g) => !g.other && !g.mid).map((g) => g.d)), between = Math.min(Infinity, ...gaps.filter((g) => g.other).map((g) => g.d));
    if (between <= inside + 0.3 * L.col) tbad.push(`${tag}: no aisle between sectors on tier ${r} (${between.toFixed(2)} ≤ ${inside.toFixed(2)})`);
  }
  for (const x of L.spots) {
    if (!onTier(L, x)) tbad.push(`${tag}: ${x.id} on no tier`);
    if (Math.abs(x.x) < 0.5 * L.col) tbad.push(`${tag}: ${x.id} behind the centre`);
  }
  /* his way passes nobody's plinth */
  for (const x of L.spots.filter((_, i) => i % Math.max(1, Math.floor(n / 12)) === 0)) for (let j = 1; j < 40; j += 1) {
    const p = M.wayAt(x, j / 40);
    const hitP = L.spots.find((o) => o.id !== x.id && Math.abs(o.z - p.z) < 0.05 && Math.hypot(o.x - p.x, o.y - p.y) < L.plinthR - 0.02);
    if (hitP !== undefined) { tbad.push(`${tag}: ${x.id}'s way crosses ${hitP.id}'s plinth`); break; }
  }
  for (const grown of [0, 3]) {
    const d = M.arenaFrame(stateOf(L, guardiansOf(L, { grown, lights: 1 + (grown % 3) })), 0);
    const boxes = M.figureBoxes(L, d), ov = M.overlaps(boxes);
    if (ov.length > 0) tbad.push(`${tag} grown ${grown}: ${ov.slice(0, 2).map((p) => p.join('/')).join(' ')} meet`);
    if (boxes.some((b) => b.x0 < -0.5 || b.y0 < -0.5 || b.x1 > w + 0.5 || b.y1 > h + 0.5)) tbad.push(`${tag} grown ${grown}: outside the band`);
    if (d.figures.some((x) => x.scale > M.GROW_TIERS + 1e-9)) tbad.push(`${tag}: grown past GROW_TIERS`);
    const cells = M.hitCells(L, d), cov = M.overlaps(cells, 0.01);
    if (cells.length !== n || cov.length > 0) tbad.push(`${tag} grown ${grown}: ${cells.length} targets, ${cov.length} overlapping`);
    const minW = Math.min(...cells.map((c) => c.x1 - c.x0)), minH = Math.min(...cells.map((c) => c.y1 - c.y0));
    if (grown === 0) small.push(`${n}/${k}@${w}x${h} ${minW.toFixed(0)}×${minH.toFixed(0)}`);
    if ((w >= 1000 || n <= 60) && (minW < M.HIT_PX - 0.01 || minH < M.HIT_PX - 0.01)) tbad.push(`${tag} grown ${grown}: a target ${minW.toFixed(1)}×${minH.toFixed(1)} px`);
    /* a point in the middle of each target finds him */
    const lost = cells.filter((c) => M.guardianAt(L, d, (c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, 0) !== c.id);
    if (lost.length > 0) tbad.push(`${tag} grown ${grown}: ${lost.length} targets find somebody else (${lost[0].id})`);
  }
}
console.log(`     (the tiers' least targets, px: ${small.join(' · ')})`);
check('4b the tiers (13/2 … 300/6 on 390x286, 390x371, 1280x620, 1280x700): everybody on his tier in his sector, aisles between sectors and behind the centre, ways past nobody\'s plinth, nobody meets, inside the band, growth ≤ GROW_TIERS, targets apart and found, ≥ HIT_PX up to 60 on a phone and always on a desktop', tbad.slice(0, 6), []);
console.log(`     (the slowest tiers layout took ${tSlow.toFixed(1)} ms)`);
check('4b the tiers are quick to lay out (every case < 60 ms)', tSlow < 60, true);
{
  /* A waiting one (groups mode): paler, his life one short solid bar (DIM_BAR of his room); the lit ones keep the arena's marks. */
  const L = M.arenaLayout({ sides: 6, star: false }, sectorsOf(40, 4), 390, 371);
  const gs = guardiansOf(L).map((g, i) => (L.spots[i].sector > 0 ? { ...g, dim: true } : g));
  const d = M.arenaFrame(stateOf(L, gs), 0), d0 = M.arenaFrame(stateOf(L, guardiansOf(L)), 0);
  const dimF = d.figures.filter((x) => x.dim === true), lit = d.figures.filter((x) => x.dim !== true);
  const lw = L.spots[0].lightsW;
  const frames = d.lights.filter((l) => l.edge === true);
  const dimFrames = frames.filter((l) => Math.abs(l.d - M.DIM_BAR * lw) < 1e-9);
  const pale = dimF.every((x) => { const o = d0.figures.find((y) => y.id === x.id); return o !== undefined && JSON.stringify(o.colours) !== JSON.stringify(x.colours); });
  check('4b a waiting group: its guardians marked dim and paler, each one short bar (DIM_BAR of his room), the lit ones as before', [dimF.length, lit.length, pale, dimFrames.length, gs.filter((g) => g.dim === true && g.lights + (g.taken ?? 0) > 0).length, JSON.stringify(lit.map((x) => x.colours)) === JSON.stringify(d0.figures.filter((x) => lit.some((y) => y.id === x.id)).map((x) => x.colours))], [30, 10, true, 30, 30, true]);
  /* a right answer reaches a waiting one: his segment turns light green (W4 at the others), the light travels to him (W3) */
  const asker = L.spots.find((x) => x.sector === 0).id, far = L.spots.find((x) => x.sector === 2).id;
  const after = gs.map((g) => (g.id === asker || g.id === far ? { ...g, lights: g.lights - 1, taken: (g.taken ?? 0) + 1 } : g));
  const m = { kind: 'right', since: 0, tower: asker, putOut: [asker, far] };
  const plan = M.arenaPlan(m, {}, 'full'), w4b = plan.steps.find((x) => x.rule === 'W4' && x.towers.includes(far));
  const mid = M.arenaFrame(stateOf(L, after, { moment: m, plan, ask: { from: null, to: asker, since: -Infinity } }), w4b.at + w4b.ms / 2);
  const end = M.arenaFrame(stateOf(L, after, { moment: m, plan, ask: { from: null, to: asker, since: -Infinity } }), plan.total + 1);
  const at = (dd) => { const fx = dd.figures.find((x) => x.id === far); return dd.lights.filter((l) => l.edge !== true && Math.abs(l.y - fx.y) < 1e-6 && Math.abs(l.x - fx.x) <= (M.DIM_BAR * lw) / 2 + 1e-6); };
  check('4b … a right answer that reaches a waiting guardian: W3 travels to him, his short bar\'s segment turns light green (W4), and stays so', [w4b !== undefined, at(mid).some((l) => l.g > 0.01 && l.g < 0.99), at(end).filter((l) => l.g === 1).length, at(end).length], [true, true, (gs.find((g) => g.id === far).taken ?? 0) + 1, gs.find((g) => g.id === far).lights + (gs.find((g) => g.id === far).taken ?? 0)]);
}

/* -- 5. The frames ------------------------------------------------------------------------------------------------------------------ */
const r3 = (x) => Math.round(x * 1000) / 1000;
/* The same digest as the harness page (`window.__a.drawn/rest`). */
const digest = (d) => JSON.stringify({
  figures: d.figures.filter((f) => f.alpha > 0.01).map((f) => [f.id, r3(f.x), r3(f.y), r3(f.foot), r3(f.scale), r3(f.alpha), r3(f.here), r3(f.bow), r3(f.side), r3(f.colours.body[0] + f.colours.body[1] * 3 + f.colours.body[2] * 7)]),
  plinths: d.plinths.filter((p) => p.alpha > 0.01 && p.sink < 1).map((p) => [p.id, r3(p.sink), r3(p.alpha), r3(p.band[0] + p.band[1] * 3 + p.band[2] * 7)]),
  lights: [d.lights.filter((l) => l.a > 0.01).length, r3(d.lights.filter((l) => l.a > 0.01).reduce((a, l) => a + l.x + l.z * 3 + l.d * 7 + l.a * 11 + l.g * 13 + l.ring * 17, 0))],
  grid: [r3(d.grid.pitch), d.grid.perRow, d.grid.rows],
  spark: d.spark === null ? null : [r3(d.spark.x), r3(d.spark.y), r3(d.spark.d), r3(d.spark.g), r3(d.spark.a)],
  flowers: [d.flowers.filter((x) => x.a * x.k > 0.01).length, r3(d.flowers.reduce((a, x) => a + x.k * x.a, 0))],
  water: d.water.filter((w) => w.a > 0.01).map((w) => [r3(w.level), r3(w.a)])
});
{
  const L = M.arenaLayout({ sides: 5, star: false }, members(6, true), 390, 208);
  const before = guardiansOf(L).map((g) => (g.id === 'g1' ? { ...g, lights: 1 } : g));
  const T0 = 10_000;
  /* Right: g0 asks; his light, one of g1's (g1 had one: he gives way) and one of g2's go out (taken: light green). */
  const m = { kind: 'right', since: T0, tower: 'g0', putOut: ['g0', 'g1', 'g2'], gaveWay: ['g1'] };
  const after = before.map((g) => (g.id === 'g0' || g.id === 'g2' ? { ...g, lights: g.lights - 1, taken: g.taken + 1, warm: Math.min(g.warm, g.lights - 1) } : g.id === 'g1' ? { ...g, lights: 0, taken: g.taken + 1, warm: 0, gaveWay: true, tone: 1 } : g));
  const plan = M.arenaPlan(m, {}, 'full');
  const won = { from: 0, to: 1 / 6 };
  const S = (more = {}) => stateOf(L, after, { moment: m, plan, ask: { from: null, to: 'g0', since: -Infinity }, won, ...more });
  const rest = digest(M.arenaFrame(stateOf(L, after, { ask: { from: null, to: 'g0', since: -Infinity }, won: { from: won.to, to: won.to } }), T0 + 99_999));
  check('5 the end of a moment is the rest of the props', digest(M.arenaFrame(S(), T0 + plan.total + 1)) === rest, true);
  check('5 a tap (skip) is the end at once', digest(M.arenaFrame(S({ skipped: T0 + 20 }), T0 + 30)) === rest, true);
  check('5 off: the end at once', digest(M.arenaFrame(S({ plan: M.arenaPlan(m, {}, 'off'), motion: 'off' }), T0 + 1)) === rest, true);
  check('5 until: frames up to the plan\'s end, none after a tap', [M.arenaUntil(S()), M.arenaUntil(S({ skipped: T0 + 20 }))], [T0 + plan.total, 0]);
  /* 2026-12-25 (owner: dots) — one dot size in the arena: the rest's dots. */
  const restD = M.arenaFrame(stateOf(L, after, { ask: { from: null, to: 'g0', since: -Infinity } }), T0 + 99_999);
  const dotD = restD.lights[0]?.d ?? 0;
  check('5 dots (their lives fit two rows): one dot per life (held + taken), every dot the same size, only the two colours (light red 0, light green 1)',
    [restD.lights.length, after.reduce((n, g) => n + g.lights + g.taken, 0), restD.lights.every((l) => Math.abs(l.d - dotD) < 1e-9 && l.ring === 1), [...new Set(restD.lights.map((l) => l.g))].sort()], [after.reduce((n, g) => n + g.lights + g.taken, 0), after.reduce((n, g) => n + g.lights + g.taken, 0), true, [0, 1]]);
  check('5 … the two colours are the ones defined beside guardianColour (light red, light green)', [M.lifeColour(0).map(Math.round), M.lifeColour(1).map(Math.round)], [M.LIFE_LEFT.map(Math.round), M.LIFE_TAKEN.map(Math.round)]);
  const turning = (t) => M.arenaFrame(S(), T0 + t).lights.filter((l) => l.ring === 1 && l.g > 0.001 && l.g < 0.999);
  const k180 = turning(180), k300 = turning(300), k590 = turning(590);
  check('5 W4 (the owner\'s change): the asker\'s dot turns light red → light green, grows to 1.4× at 30 % and settles back',
    [k180.length >= 1, k180.every((l) => Math.abs(l.d / dotD - M.LIFE_PEAK) < 0.05), k300.every((l) => l.d / dotD > 1 && l.d / dotD < M.LIFE_PEAK), k590.every((l) => l.g > 0.9 && l.d / dotD < 1.05)], [true, true, true, true]);
  check('5 W4: … and is a light green dot of the same size by 600 ms', [turning(610).length, M.arenaFrame(S(), T0 + 610).lights.filter((l) => l.ring === 1).every((l) => Math.abs(l.d - dotD) < 1e-9)], [0, true]);
  const travellers = (t, s = S()) => M.arenaFrame(s, T0 + t).lights.filter((l) => l.ring === 0).length;
  check('5 W3: small green lights travel to g1 and g2 (after the asker\'s dot, before their own turn)', [travellers(300), travellers(1100) >= 2, travellers(1700), M.arenaFrame(S(), T0 + 1100).lights.filter((l) => l.ring === 0).every((l) => l.g === 1)], [0, true, 0, true]);
  check('5 reduced: no travelling light, the light does not grow', [travellers(1100, S({ plan: M.arenaPlan(m, {}, 'reduced'), motion: 'reduced' })), M.arenaFrame(S({ plan: M.arenaPlan(m, {}, 'reduced'), motion: 'reduced' }), T0 + 300).lights.every((l) => l.d <= dotD * 1.001 || l.ring === 0)], [0, true]);
  const w6 = plan.steps.find((s) => s.rule === 'W6').at;
  const at = (t) => M.arenaFrame(S(), T0 + w6 + t);
  const p1 = (t) => at(t).plinths.find((p) => p.id === 'g1');
  const f1 = (t) => at(t).figures.find((f) => f.id === 'g1');
  const sum = (c) => r3(c[0] + c[1] + c[2]);
  const white = M.guardianColour(after[1].hue, false, null).body, green = M.guardianColour(after[1].hue, false, 1).body;
  check('5 W6 (2026-12-25): he comes over — a nod, his colours turn from white to green in 800 ms; he stays on his plinth (no fading, no sinking)',
    [sum(f1(-10).colours.body) === sum(white), f1(-10).side, f1(200).bow > 0, f1(400).side > 0 && f1(400).side < 1, sum(f1(810).colours.body) === sum(green), f1(810).bow, f1(810).alpha, [150, 600, 900].map((t) => [p1(t).sink, p1(t).alpha])],
    [true, 0, true, true, true, 0, 1, [[0, 1], [0, 1], [0, 1]]]);
  check('5 W6: … his plinth\'s band turns with him; no flowers any more', [sum(p1(-10).band) === sum(white), sum(p1(810).band) === sum(green), at(1700).flowers.length], [true, true, 0]);
  check('5 W6 reduced: no nod, the colours only cross-fade', [M.arenaFrame(S({ plan: M.arenaPlan(m, {}, 'reduced'), motion: 'reduced' }), T0 + M.arenaPlan(m, {}, 'reduced').steps.find((x) => x.rule === 'W6').at + 400).figures.find((x) => x.id === 'g1').bow], [0]);
  check('5 colours: white while never conquered, green … red by the tone (green much greener than red, red much redder)', (() => {
    const c = (t) => M.guardianColour(0.3, false, t).body;
    const w = c(null), g = c(1), y = c(0.5), rd = c(0);
    return [Math.min(...w) > 200, Math.max(...w) - Math.min(...w) < 30, g[1] > g[0] + 40, rd[0] > rd[1] + 40, y[0] > y[2] + 40 && y[1] > y[2] + 40];
  })(), [true, true, true, true, true]);
  check('5 one row: 3 lives of which 1 taken — 3 dots side by side (1 light green first, 2 light red), no strength column', (() => {
    const L5 = M.arenaLayout('tower', [{ id: 'z', shape: { sides: 3, star: false } }], 390, 208);
    const g = { id: 'z', name: 'z', hue: 0.2, shape: { sides: 3, star: false }, lights: 2, taken: 1, warm: 1, grown: 1, gaveWay: false };
    const d = M.arenaFrame(stateOf(L5, [g]), 0);
    const xs = d.lights.map((l) => l.x);
    return [d.lights.length, new Set(d.lights.map((l) => r3(l.z))).size, d.lights.map((l) => l.g), xs.every((x, i) => i === 0 || x > xs[i - 1])];
  })(), [3, 1, [1, 0, 0], true]);
  check('5 a long life: 12 in a tower arena on a taller band wrap into 2 rows of dots ≥ 8 px; 30 there, and 2/12/5 of 5 guardians on the phone band, make one bar for all — the same frame over everybody, one segment per question (green first), one height', (() => {
    const z = { id: 'z', name: 'z', hue: 0.2, shape: { sides: 3, star: false }, taken: 0, warm: 0, grown: 0, gaveWay: false };
    const LT = M.arenaLayout('tower', [{ id: 'z', shape: { sides: 3, star: false } }], 390, 330);
    const d12 = M.arenaFrame(stateOf(LT, [{ ...z, lights: 12 }]), 0), d30 = M.arenaFrame(stateOf(LT, [{ ...z, lights: 28, taken: 2 }]), 0);
    const L3 = M.arenaLayout({ sides: 3, star: false }, members(5), 390, 208);
    const d3 = M.arenaFrame(stateOf(L3, guardiansOf(L3).map((g, i) => ({ ...g, lights: [2, 12, 5, 1, 3][i], taken: i === 1 ? 2 : 0 }))), 0);
    const segs = (d) => d.lights.filter((l) => l.edge !== true), frames = (d) => d.lights.filter((l) => l.edge === true);
    const px = (L, l) => Math.abs(M.projectAt(L.view, l.x + 0.5, l.y, l.z).x - M.projectAt(L.view, l.x - 0.5, l.y, l.z).x) * l.d * M.DOT_SEEN / M.DOT_BILL;
    return [
      [d12.bar, d12.grid.rows, new Set(d12.lights.map((l) => r3(l.z))).size, d12.lights.every((l) => px(LT, l) >= M.DOT_MIN_PX - 0.05)],
      [d30.bar !== null, segs(d30).length, frames(d30).length, segs(d30).slice(0, 3).map((l) => l.g), new Set(segs(d30).map((l) => r3(l.z))).size],
      [d3.bar !== null, segs(d3).length, frames(d3).length, new Set(frames(d3).map((l) => l.d.toFixed(6))).size, new Set(segs(d3).map((l) => (l.h ?? 0).toFixed(6))).size]
    ];
  })(), [[null, 2, 2, true], [true, 30, 1, [1, 1, 0], 1], [true, 25, 5, 1, 1]]);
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
  check('5 W5: one more dot, light red (a life he has again)', [nW(700) - nW(-1), SW(700).lights.filter((l) => l.g === 0).length - SW(-1).lights.filter((l) => l.g === 0).length], [1, 1]);
  const dW = SW(-1).lights[0].d, coming = (t) => SW(t).lights.filter((l) => l.a < 0.999 && l.g === 0);
  check('5 W5: … it grows in from 0.6× and fades in (half-way: smaller, half-seen), then stands as the others', [coming(150).length, coming(150).every((l) => l.d / dW > M.LIFE_NEW - 0.01 && l.d / dW < 1 && l.a > 0 && l.a < 1), coming(700).length, SW(700).lights.every((l) => Math.abs(l.d - SW(700).lights[0].d) < 1e-9)], [1, true, 0, true]);
  /* 2026-12-26 (the owner: "the colour … is referring to the knowness and is gradual from red by yellow to green") — a repetition: each dot
     in its own colour (`dots`); a right answer turns the one it was about, a wrong one reddens it while the new red one comes. */
  {
    const own = (lights, taken, dots, more = {}) => guardiansOf(L).map((g) => (g.id === 'g0' ? { ...g, lights, taken, warm: 0, dots, ...more } : { ...g, lights: 0, taken: 0, warm: 0, dots: [] }));
    const ask0 = { from: null, to: 'g0', since: -Infinity }, gsOf = (d) => d.lights.filter((l) => l.ring === 1).map((l) => r3(l.g));
    const was = [0.8, 0.37, 0], rest0 = M.arenaFrame(stateOf(L, own(3, 0, was), { ask: ask0 }), 0);
    check('5 a repetition: each dot in the colour of how well its question is known, without steps (three different ones), none put out yet', [gsOf(rest0), rest0.lights.map((l) => l.taken), new Set(was.map((g) => M.lifeColour(g).map(Math.round).join())).size], [was, [false, false, false], 3]);
    const ofG0 = { lights: 3, taken: 0, warm: 0, grown: 0, gaveWay: false, dots: was };
    const mr = { kind: 'right', since: T0, tower: 'g0', putOut: ['g0'], gaveWay: [], before: { g0: ofG0 } };
    const R0 = (t) => M.arenaFrame(stateOf(L, own(2, 1, [0.8, 1, 0]), { moment: mr, plan: M.arenaPlan(mr, {}, 'full'), ask: ask0 }), T0 + t);
    check('5 … right: the dot of that question turns green, the others keep their place and colour', [gsOf(R0(0)), gsOf(R0(250))[1] > 0.37 && gsOf(R0(250))[1] <= 1, gsOf(R0(5000))], [was, true, [0.8, 1, 0]]);
    const mx = { kind: 'wrong', since: T0, tower: 'g0', before: { g0: ofG0 } };
    const X0 = (t) => M.arenaFrame(stateOf(L, own(4, 0, [0, 0.37, 0, 0], { grown: 1, warm: 1 }), { moment: mx, plan: M.arenaPlan(mx, {}, 'full'), ask: ask0 }), T0 + t);
    check('5 … wrong: its dot turns red and one red dot comes', [gsOf(X0(0)).slice(0, 3), gsOf(X0(5000))], [was, [0, 0.37, 0, 0]]);
  }
  /* The spark (2026-12-25, the owner's change of W4/W5): from the answer (band px) to his dot that changes, then W4 / W5. */
  const START = { x: 120, y: 200 };
  const ms_ = { ...m, spark: { x: 0, y: 0, score: 1 } }, planS = M.arenaPlan(ms_, {}, 'full');
  const SS = (t, motion = 'full', plan = planS) => M.arenaFrame(stateOf(L, after, { moment: ms_, plan, ask: { from: null, to: 'g0', since: -Infinity }, won, motion, spark: START }), T0 + t);
  const dotAt = (t) => { const l = SS(t).lights.find((x) => x.ring === 1 && x.g > 0.001 && x.g < 0.999); return l === undefined ? null : M.projectAt(L.view, l.x, l.y, l.z); };
  const sp0 = SS(1).spark, spMid = SS(175).spark, spEnd = SS(345).spark, target = dotAt(400);
  check('5 the spark: from the answer (where the host said) in the answer\'s colour, arcing over, to the asker\'s dot by 350 ms; gone after',
    [sp0 !== null && Math.hypot(sp0.x - START.x, sp0.y - START.y) < 2, spMid !== null && spMid.y < START.y + (target.y - START.y) / 2, spEnd !== null && Math.hypot(spEnd.x - target.x, spEnd.y - target.y) < 3, sp0?.g, SS(352).spark, SS(352).lights.some((l) => l.g > 0.001 && l.g < 0.999)],
    [true, true, true, 1, null, true]);
  check('5 the spark grows from 12 px to the dot\'s size; before it lands the dot has not begun to turn', [r3(sp0?.d ?? 0), (spEnd?.d ?? 0) < r3(sp0?.d ?? 0), SS(300).lights.filter((l) => l.ring === 1 && l.g > 0.001 && l.g < 0.999).length], [12, true, 0]);
  check('5 no spark when reduced (the dot only changes), nor without the answer\'s place', [[1, 175, 345].map((t) => SS(t, 'reduced', M.arenaPlan(ms_, {}, 'reduced')).spark), [1, 175].map((t) => M.arenaFrame(stateOf(L, after, { moment: ms_, plan: planS, ask: { from: null, to: 'g0', since: -Infinity }, won }), T0 + t).spark)], [[null, null, null], [null, null]]);
  check('5 the end of a moment with the spark is the rest too; a tap lands there at once', [digest(SS(planS.total + 1)) === rest, digest(M.arenaFrame(stateOf(L, after, { moment: ms_, plan: planS, ask: { from: null, to: 'g0', since: -Infinity }, won, spark: START, skipped: T0 + 20 }), T0 + 30)) === rest], [true, true]);
  const mwS = { ...mw, spark: { x: 0, y: 0, score: 0.4 } }, pwS = M.arenaPlan(mwS, {}, 'full');
  const SWS = (t) => M.arenaFrame(stateOf(L, afterW, { moment: mwS, plan: pwS, ask: { from: null, to: 'g3', since: -Infinity }, spark: START }), T0 + t);
  const newDot = (t) => { const ls = SWS(t).lights.filter((l) => l.a < 0.999 && l.ring === 1); return ls.length === 0 ? null : M.projectAt(L.view, ls[0].x, ls[0].y, ls[0].z); };
  /* (the new dot just as it begins to come: then he grows and his dots rise with his head) */
  const wEnd = SWS(345).spark, wDot = newDot(360);
  check('5 a wrong (partly right) answer: the spark in a colour between red and green flies to where the new light red dot comes, then W5', [SWS(1).spark?.g, wEnd !== null && wDot !== null && Math.hypot(wEnd.x - wDot.x, wEnd.y - wDot.y) < 3, pwS.steps.map((s) => s.rule), SWS(300).lights.length === SWS(-1).lights.length], [0.4, true, ['spark', 'W5'], true]);
  /* A new asker (2026-12-25, "like in a quiz show"): the one who asked walks back (300 ms), the next sets off 150 ms later and walks to the centre (400 ms). */
  const ask = { from: 'g0', to: 'g4', since: T0 };
  const SA = (t, motion = 'full') => M.arenaFrame(stateOf(L, before, { ask, motion }), T0 + t);
  const pos = (d, id) => { const f = d.figures.find((x) => x.id === id), s = L.byId.get(id); return r3(Math.hypot(f.x - s.x, f.y - s.y) / Math.hypot(s.fx - s.x, s.fy - s.y)); };
  check('5 a new asker: the one who asked walks back (300 ms); the next sets off when he is half-way and stands at the centre at 550 ms',
    [pos(SA(0), 'g0'), pos(SA(150), 'g0') > 0 && pos(SA(150), 'g0') < 1, pos(SA(300), 'g0'), pos(SA(150), 'g4'), pos(SA(300), 'g4') > 0 && pos(SA(300), 'g4') < 1, pos(SA(550), 'g4')], [1, true, 0, 0, true, 1]);
  check('5 … his way bends through the step in front of his plinth (never through a neighbour\'s plinth)', (() => { const s = L.byId.get('g4'), mid = M.wayAt(s, 0.5); return mid.y < s.y && Math.abs(mid.x - s.x) < Math.abs(s.fx - s.x) + 1e-9; })(), true);
  check('5 … reduced: he cross-fades instead of walking', [[0, 1].includes(pos(SA(100, 'reduced'), 'g0')), SA(100, 'reduced').figures.find((f) => f.id === 'g0').alpha < 1], [true, true]);
  check('5 until (asker change): 550 ms', M.arenaUntil(stateOf(L, before, { ask })), T0 + 550);
  /* The chip: the point under a guardian finds him; empty floor finds nobody. */
  const dRest = M.arenaFrame(stateOf(L, before), 0);
  const hits = L.spots.map((s) => { const f = dRest.figures.find((x) => x.id === s.id); const p = M.projectAt(L.view, f.x, f.y, f.foot + 0.5 * f.scale); return M.guardianAt(L, dRest, p.x, p.y) === s.id; });
  check('5 the point under each guardian finds him; a corner of the band nobody; his chip points just over his lights', [hits.every(Boolean), M.guardianAt(L, dRest, 2, 2), (() => { const a = M.chipAnchor(L, dRest, 'g0'), b = M.figureBoxes(L, dRest).filter((x) => x.id === 'g0'); return a !== null && a.y < Math.min(...b.map((x) => x.y0)) + 1; })()], [true, null, true]);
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
    /* the floor in front of the basin (the column behind the centre is free since 2026-12-25: the band's middle may hold the asker) */
    const r = await api.eval(`(() => { const b = document.querySelector('.cg-arena').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height * 0.9 }; })()`);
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
      /* 2026-12-25 (owner: dots) — one dot per life, one size in the arena, only light red (0) and light green (1). */
      const dots = await A_(`(() => { const all = a.stats.last.lights, ls = all.filter((l) => l.edge !== true), fr = all.filter((l) => l.edge === true), bar = a.stats.last.bar !== null; const d0 = ls[0]?.d ?? 0; return [ls.length > 0, bar ? new Set(ls.map((l) => (l.h ?? 0).toFixed(6))).size === 1 && new Set(fr.map((l) => l.d.toFixed(6))).size === 1 && fr.length === a.props.guardians.length : ls.every((l) => Math.abs(l.d - d0) < 1e-9) && fr.length === 0, [...new Set(ls.map((l) => l.g))].sort().join(','), a.props.guardians.reduce((n, g) => n + g.lights + (g.taken ?? 0), 0) === ls.length]; })()`);
      check(`6 ${tag} ${name}: one mark per question — dots of one size, or one bar for all (the same frame, segments of one height) — light red and light green only`, dots, [true, true, name === 'tower' ? '0' : '0,1', true]);
      await shot(`arena-${name}-${tag}`);
    }
    /* 6. 2026-12-25 — the amphitheatre on the challenge's band (its height as the screen gives it there). */
    const bandH = view.touch ? 300 : 560;
    for (const [name, query, n] of [['tiers-40-4', `scope=s6&n=40&mix=1&sectors=4&h=${bandH}`, 40], ['tiers-40-groups', `scope=s6&n=40&mix=1&sectors=4&dim=1,2,3&h=${bandH}`, 40], ['tiers-120-6', `scope=s6&n=120&mix=1&sectors=6&h=${bandH}`, 120]]) {
      for (const dark of [false, true]) {
        await open('en', `${query}${dark ? '&dark=1' : ''}`, view);
        const e = await err();
        if (e) { check(`6 ${tag} ${name}: the page runs`, e.slice(0, 300), null); continue; }
        const info = await A_(`(() => { const el = document.querySelector('.cg-arena'), L = a.layout(), c = a.cells(); const minW = Math.min(...c.map((x) => x.x1 - x.x0)), minH = Math.min(...c.map((x) => x.y1 - x.y0)); return { mode: el.dataset.arena, kind: el.dataset.arenaKind, sectors: Number(el.dataset.arenaSectors), drawn: a.stats.last.figures.length, tiers: L.tiers > 0, ov: a.boxes().overlaps.length, same: a.drawn() === a.rest(), dim: a.stats.last.figures.filter((f) => f.dim === true).length, cells: c.length, min: [Math.round(minW), Math.round(minH)] }; })()`);
        const hitOk = n > 40 || (info.min[0] >= 24 && info.min[1] >= 24);
        check(`6 ${tag} ${name}${dark ? ' dark' : ''}: WebGL tiers, every guardian drawn in his sector, nobody overlaps, drawn = rest, a target for each but the asker (${info.min.join('×')} px)`, [info.mode, info.kind, info.sectors, info.drawn, info.tiers, info.ov, info.same, info.cells, hitOk, info.dim], ['gl', 'tiers', name === 'tiers-120-6' ? 6 : 4, n, true, 0, true, n - 1, true, name === 'tiers-40-groups' ? 30 : 0]);
        if (!dark) check(`6 ${tag} ${name}: it rests (no animation frame at all)`, [await rests(), await A_('a.stats.frames')], [true, 0]);
        await shot(`arena-${name}${dark ? '-dark' : ''}-${tag}`);
      }
      /* a sample of guardians: a tap on the middle of his target finds him (his chip opens) */
      if (name !== 'tiers-120-6') {
        const ids = await A_(`a.cells().filter((_, i) => i % 7 === 0).map((c) => ({ id: c.id, x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2 }))`);
        const box = await api.eval(`(() => { const b = document.querySelector('.cg-arena').getBoundingClientRect(); return { x: b.left, y: b.top }; })()`);
        const found = [];
        for (const c of ids) {
          if (view.touch) { await api.touch('touchStart', [[box.x + c.x, box.y + c.y]]); await api.touch('touchEnd', []); } else await api.click(box.x + c.x, box.y + c.y);
          await api.sleep(120);
          found.push((await api.eval(`document.querySelector('[data-arena-chip]')?.getAttribute('data-arena-chip') ?? null`)) === c.id);
          await api.eval(`(() => { const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }); window.dispatchEvent(ev); })()`);
          await api.sleep(60);
        }
        check(`6 ${tag} ${name}: a tap on a sample of targets (every 7th) finds each one`, found.every(Boolean) && found.length > 0, true);
      }
    }
    /* the flat picture of the amphitheatre (a lost context) */
    await open('en', `scope=s6&n=40&mix=1&sectors=4&dim=1,2,3&h=${bandH}`, view);
    await A_('a.lose()');
    await api.until(`document.querySelector('.cg-arena')?.dataset.arena === 'flat'`, 5000);
    await api.sleep(250);
    check(`6 ${tag} the flat amphitheatre: every guardian, his tier, the waiting ones dim`, await A_(`[document.querySelectorAll('[data-arena-figure]').length, document.querySelectorAll('[data-arena-tier]').length > 0, document.querySelectorAll('[data-arena-figure][data-arena-dim]').length]`), [40, true, 30]);
    await shot(`arena-tiers-flat-${tag}`);
    /* A long life wraps into rows (g2: 30 lives); nobody meets, it rests as drawn. */
    await open('en', 'scope=s3&n=5&long=30', view);
    check(`6 ${tag} a long life (30): never more than 2 rows (here one bar for all: the same frame, one segment height), nobody overlaps, drawn = rest`, await A_(`(() => { const g = a.grid(), all = a.stats.last.lights, ls = all.filter((l) => l.edge !== true), fr = all.filter((l) => l.edge === true); return [g.rows <= 2, a.stats.last.bar !== null && new Set(ls.map((l) => (l.h ?? 0).toFixed(6))).size === 1 && new Set(fr.map((l) => l.d.toFixed(6))).size === 1, a.boxes().overlaps, a.drawn() === a.rest()]; })()`), [true, true, [], true]);
    await shot(`arena-long-life-${tag}`);
    await open('en', 'scope=s3&n=5&long=30&dark=1', view);
    await shot(`arena-long-life-dark-${tag}`);
    await open('en', 'scope=s5&n=12&mix=1&dark=1', view);
    await shot(`arena-pentagon-12-mixed-dark-${tag}`);
    /* 7. Moments (12 guardians of a pentagon centre). */
    await open('en', 'scope=s5&n=12&mix=1', view);
    const r1 = await runs(`a.right('g0', ['g0', 'g1', 'g4'], ['g1'])`, 1000);
    check(`7 ${tag} right with spread and one coming over: ≤ 5 s, frames while it runs, rest after, the end = the rest`, [r1.total, r1.total <= 5000, r1.moving, r1.resting, r1.end], [3800, true, true, true, true]);
    check(`7 ${tag} … the basin holds the share won (1 of 12)`, await A_(`JSON.parse(a.drawn()).water.map((w) => w[0])`), [r3(1 / 12)]);
    await shot(`arena-after-right-${tag}`);
    const r2 = await runs(`a.wrong('g2')`);
    check(`7 ${tag} wrong: 600 ms, frames, rest, the end = the rest`, [r2.total, r2.moving, r2.resting, r2.end], [600, true, true, true]);
    const r3_ = await runs(`a.gaveWay(['g3'])`, 600);
    check(`7 ${tag} came over: 1.6 s, frames, rest, the end = the rest; the water rises to 2 of 12`, [r3_.total, r3_.moving, r3_.resting, r3_.end, await A_(`JSON.parse(a.drawn()).water.map((w) => w[0])`)], [1600, true, true, true, [r3(2 / 12)]]);
    {
      const c0 = await counts();
      await A_("a.ask('g5')");
      await api.sleep(250);
      const c1 = await counts();
      await api.sleep(800);
      check(`7 ${tag} a new asker (back 300 ms, to the centre 150 + 400 ms): frames, then rest at the new place`, [c1.frames > c0.frames, await rests(), (await A_('a.drawn()')) === (await A_('a.rest()'))], [true, true, true]);
    await shot(`arena-asker-at-centre-${tag}`);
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
    const g11 = await A_("(JSON.parse(a.drawn()).figures.find((f) => f[0] === 'g11') ?? [])[8] ?? null");
    await api.sleep(3800 - 1200 + 400);
    check(`7 ${tag} one who comes over, reported twice, turns once (1.2 s in his colours have not begun to turn), then rest at the end`, [g11, await rests(), (await A_('a.drawn()')) === (await A_('a.rest()'))], [0, true, true]);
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
    check(`8 ${tag} … moments in the flat picture: frames, rest, the end = the rest (only fading, as reduced: no W3, no W9)`, [await A_(`a.plan().steps.map((s) => s.rule).join(',')`), r7.moving, r7.resting, r7.end], ['W4,W4,W6', true, true, true]);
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
  /* 10. The chip over a guardian (mouse: hover; touch: a tap that never skips; keys: the arrows). */
  for (const view of VIEWS) {
    const tag = view.tag;
    await open('en', 'scope=s5&n=12&mix=1', view);
    const chip = () => api.eval(`(() => { const c = document.querySelector('[data-arena-chip]'); if (!c || c.style.visibility !== 'visible') return null; return { id: c.dataset.arenaChip, pinned: c.dataset.arenaChipPinned === '1', text: c.innerText.replace(/\\s+/g, ' ').trim() }; })()`);
    const sp = await A_("a.spot('g1')");
    const skips0 = await A_('a.skips');
    if (view.touch) {
      await api.touch('touchStart', [[sp.x, sp.y]]); await api.touch('touchEnd', []);
      await api.sleep(250);
      const c1 = await chip();
      check(`10 ${tag} a tap on a guardian shows his chip (name, questions waiting, strength, his tower) and does not skip`, [c1?.id ?? null, c1?.pinned ?? null, c1?.text ?? null, (await A_('a.skips')) - skips0], ['g1', true, 'Isaak 4 questions waiting for you Strength: 1 Not conquered yet', 0]);
      await shot(`arena-chip-${tag}`);
      const b = await api.eval(`(() => { const r = document.querySelector('.cg-arena').getBoundingClientRect(); return { x: r.left + 6, y: r.bottom - 6 }; })()`);
      await api.touch('touchStart', [[b.x, b.y]]); await api.touch('touchEnd', []);
      await api.sleep(250);
      check(`10 ${tag} a tap on the empty floor closes it and skips`, [await chip(), (await A_('a.skips')) - skips0], [null, 1]);
    } else {
      await api.mouse('mouseMoved', sp.x, sp.y);
      await api.sleep(250);
      const c1 = await chip();
      check(`10 ${tag} the mouse over a guardian shows his chip (name, questions waiting, strength, his tower)`, [c1?.id ?? null, c1?.pinned ?? null, c1?.text ?? null], ['g1', false, 'Isaak 4 questions waiting for you Strength: 1 Not conquered yet']);
      await shot(`arena-chip-${tag}`);
      const s3 = await A_("a.spot('g3')");
      await api.mouse('mouseMoved', s3.x, s3.y);
      await api.sleep(250);
      check(`10 ${tag} … over the faded one: conquered once, red (his tone), questions waiting`, (await chip())?.text ?? null, 'Josef 3 questions waiting for you Conquered once, but it has faded: repeat it');
      await api.mouse('mouseMoved', 4, 4);
      await api.sleep(250);
      check(`10 ${tag} the mouse away: the chip goes; nothing was skipped`, [await chip(), (await A_('a.skips')) - skips0], [null, 0]);
      await api.eval("document.querySelector('.cg-arena').focus()");
      await api.key('ArrowRight');
      await api.sleep(200);
      const k1 = await chip();
      await api.key('Escape');
      await api.sleep(200);
      check(`10 ${tag} keys: an arrow shows the first guardian's chip, Escape closes it`, [k1?.id ?? null, await chip()], ['g0', null]);
    }
  }
  /* 11. 2026-12-25 (owner: "a double click on the guardian … should give a question from this guardian"): a double click / double tap
     picks him (onPick: he asks next), a single one only shows his chip; the chip's button by keyboard; nothing with one guardian left. */
  for (const view of VIEWS) {
    const tag = view.tag, how = view.touch ? 'tap' : 'click';
    const tapAt = async (p) => { if (view.touch) { await api.touch('touchStart', [[p.x, p.y]]); await api.touch('touchEnd', []); } else await api.click(p.x, p.y); };
    /* A real double click (two presses, the second with clickCount 2); a double tap (two taps 110 ms apart). */
    const twice = async (p) => {
      if (view.touch) { await tapAt(p); await api.sleep(110); await tapAt(p); }
      else { await api.mouse('mouseMoved', p.x, p.y); for (const c of [1, 2]) { await api.mouse('mousePressed', p.x, p.y, { clickCount: c }); await api.mouse('mouseReleased', p.x, p.y, { clickCount: c }); } }
      await api.sleep(250);
    };
    await open('en', 'scope=s5&n=12&mix=1&pick=1', view);
    const skips0 = await A_('a.skips');
    await tapAt(await A_("a.spot('g1')"));
    await api.sleep(650);
    check(`11 ${tag} a single ${how} on a guardian: only his chip (with "Let him ask"), no pick, no skip`, [await A_('a.picks.length'), await api.eval(`document.querySelector('[data-arena-chip]')?.dataset.arenaChip ?? null`), await api.eval(`document.querySelector('[data-arena-pick]')?.textContent ?? null`), (await A_('a.skips')) - skips0], [0, 'g1', 'Let him ask', 0]);
    await shot(`arena-chip-pick-${tag}`);
    await twice(await A_("a.spot('g4')"));
    check(`11 ${tag} a double ${how} on a guardian: he asks next (picked once), his chip closes, nothing skipped`, [await A_('a.picks'), await api.eval(`!document.querySelector('[data-arena-chip]')`), (await A_('a.skips')) - skips0], [['g4'], true, 0]);
    await twice(await A_("a.spot('g0')"));
    check(`11 ${tag} … never the one asking now (g0 at the centre)`, await A_('a.picks'), ['g4']);
    /* 2026-12-25 (owner: "the question should be the same") — the host names the one picked meanwhile: a still "Next" over his dots,
       never over the asker; his chip says so and has no pick button; no frame for it (the arena rests) */
    await A_("a.set({ next: 'g4' })");
    await api.sleep(250);
    const nx = await api.eval(`(() => { const e = document.querySelector('[data-arena-next]'); return e ? [e.dataset.arenaNext, e.dataset.aboveOn, e.textContent, getComputedStyle(e).visibility, e.getAnimations({ subtree: true }).length] : null; })()`);
    check(`11 ${tag} "Next" stands still over the one picked (g4): placed, seen, no animation; the arena rests`, [nx, await rests()], [['g4', '1', 'Next', 'visible', 0], true]);
    await tapAt(await A_("a.spot('g4')"));
    await api.sleep(650);
    check(`11 ${tag} … his chip says "Asks next" and has no pick button (the mark gives the chip its place)`, [await api.eval(`document.querySelector('[data-arena-chip-next]')?.textContent ?? null`), await api.eval(`!document.querySelector('[data-arena-pick]')`), await api.eval(`!document.querySelector('[data-arena-next]')`)], ['Asks next', true, true]);
    await api.key('Escape');
    await A_("a.set({ next: 'g0' })");
    await api.sleep(200);
    check(`11 ${tag} … never over the one asking now`, await api.eval(`!document.querySelector('[data-arena-next]')`), true);
    await A_('a.set({ next: null })');
    if (!view.touch) {
      /* The keyboard: the arrows walk to g1, Tab reaches his chip's button, Enter picks him (M1 press, no new movement). */
      await api.eval("document.querySelector('.cg-arena').focus()");
      await api.key('ArrowRight'); await api.sleep(150);
      const onAsker = await api.eval(`[document.querySelector('[data-arena-chip]')?.dataset.arenaChip ?? null, !document.querySelector('[data-arena-pick]')]`);
      await api.key('ArrowRight'); await api.sleep(200);
      await api.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
      await api.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
      await api.sleep(120);
      const focused = await api.eval(`[document.activeElement?.dataset?.arenaPick ?? null, getComputedStyle(document.activeElement).outlineStyle !== 'none' || getComputedStyle(document.activeElement).boxShadow !== 'none', Math.round(document.activeElement.getBoundingClientRect().height) >= 44]`);
      await api.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
      await api.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      await api.sleep(150);
      check(`11 ${tag} keys: the asker's chip has no pick button; on g1 Tab reaches "Let him ask" (focus ring, ≥ 44 px), Enter picks him`, [onAsker, focused, await A_('a.picks')], [['g0', true], ['g1', true, true], ['g4', 'g1']]);
    }
    /* One guardian with lives left (the others came over): nobody is picked, his chip has no such button. */
    await open('en', 'scope=s3&n=5&gave=1,2,3,4&ask=-1&pick=1', view);
    await twice(await A_("a.spot('g0')"));
    await twice(await A_("a.spot('g2')"));
    await tapAt(await A_("a.spot('g0')"));
    await api.sleep(250);
    check(`11 ${tag} one guardian left with lives: a double ${how} picks nobody (nor one who came over), his chip has no "Let him ask"`, [await A_('a.picks.length'), await api.eval(`document.querySelector('[data-arena-chip]')?.dataset.arenaChip ?? null`), await api.eval(`!document.querySelector('[data-arena-pick]')`)], [0, 'g0', true]);
  }
  /* 12. The spark in the page (2026-12-25, the owner's change of W4/W5): from the answer to the asker's dot within 500 ms; none with
     Animacje off or reduced. */
  for (const view of VIEWS) {
    const tag = view.tag;
    await open('en', 'scope=s5&n=12&mix=1', view);
    const band = JSON.parse(await api.eval(`JSON.stringify(document.querySelector('.cg-arena').getBoundingClientRect())`));
    const start = { x: Math.round(band.left + band.width * 0.3), y: Math.round(band.bottom + 140), score: 1 };
    const fly = (call) => api.eval(`new Promise((res) => { const a = window.__a, out = []; const t0 = performance.now(); ${call}; const f = () => { const t = performance.now() - t0; const s = a.spark(); if (s) out.push({ t: Math.round(t), x: s.x, y: s.y, g: s.g, w: s.w, o: s.o }); if (t < 1000) requestAnimationFrame(f); else res(out); }; requestAnimationFrame(f); })`);
    const asker = await A_("a.spot('g0')");
    const sm = await fly(`a.right('g0', ['g0'], [], ${JSON.stringify(start)})`);
    const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
    const first = sm[0], last = sm[sm.length - 1];
    check(`12 ${tag} the spark: starts at the answer, flies to the asker (above his head), in light green, gone within 500 ms`,
      [sm.length >= 3, first !== undefined && dist(first, start) < 30, last !== undefined && dist(last, asker) < 0.4 * dist(start, asker) && last.y < asker.y, last?.t <= 500, sm.every((s) => s.g === '1.00'), (first?.w ?? 0) >= 10 && (first?.w ?? 99) <= 14],
      [true, true, true, true, true, true]);
    await A_('(a.set({ moment: null }), true)');
    await api.sleep(400);
    const smW = await fly(`a.wrong('g2', ${JSON.stringify({ ...start, score: 0 })})`);
    check(`12 ${tag} a wrong answer's spark is light red and lands where his new dot comes`, [smW.length >= 3, smW.every((s) => s.g === '0.00'), (smW[smW.length - 1]?.t ?? 999) <= 500], [true, true, true]);
    for (const motion of ['off', 'reduced']) {
      await open('en', `scope=s5&n=12&mix=1&motion=${motion}`, view);
      const none = await fly(`a.right('g0', ['g0'], [], ${JSON.stringify(start)})`);
      check(`12 ${tag} Animacje ${motion}: no spark at all (the dot only changes)`, [none.length, await A_('a.plan().steps.map((s) => s.rule).includes("spark")')], [0, false]);
    }
  }
  const problems = api.problems.filter((p) => !/favicon|ERR_FILE_NOT_FOUND|Download the React DevTools/.test(p));
  check('the pages ran without errors', problems.slice(0, 5), []);
  await api.close();
  try { rmSync(work, { recursive: true, force: true }); } catch { /* temp */ }
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
