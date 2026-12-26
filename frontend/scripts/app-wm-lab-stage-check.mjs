/**
 * 2026-12-22 — THE LABORATORY ON THE MAP: A RUIN REBUILT IN TEN STAGES (workbench order C.8; ledger L1–L5, L7, L8, L10), on
 * synthetic data only:
 *   1. the stage from the tasks: 0, 1, half, all but one, all tasks done → 0, at least 1, 5, at most 9, 10 (also with weights);
 *      after a reload (the kept values read back) the same
 *   2. it never decays: a kept stage stays when the share falls (knowledge fades, the worksheet gets more tasks); only a rise is written
 *   3. several new stages are built one after the other (`buildSteps`); the finished tasks are read as `readWorkspaceState` reads them
 *   4. two laboratories of different subjects with the same share → exactly the same picture (the 3D kit's instances relative to the
 *      lab, and the flat map's state); every neighbouring pair of stages differs, near and far
 *   5. the look is a function of the stage only (`ruinPieces`); the flat map's three states; 5b. no ground of its own (2026-12-23):
 *      no plate under the house at any stage (in the pieces and in the instanced mesh), the grass shows between the stones
 *   6. draw calls: all laboratories together (40 labs, every stage) in at most 4 instanced meshes (the fortress took 6)
 *   7. no fortress, seal or defender word in any locale value (en, de, pl); 2026-12-24 (guardians order §1/§2): "Wächter des Wissens" /
 *      "Strażnik wiedzy" are the map's own words now (allowed in the map's namespaces, still not for a laboratory elsewhere), and no
 *      martial word (attack, battle, enemy, lost — and their German and Polish kin) in any text of the map
 *
 *   node scripts/app-wm-lab-stage-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-lab-stage-'));
const WM = resolve('src/app/cogita/worldmap');
const entry = `
export * as S from './model/labStage';
export * as Ruin from './map3d/gl/models/ruin';
export { LAB } from './map3d/m3Model';
export { lightUniforms } from './map3d/gl/m3Kit';
export { readWorkspaceState } from '../workspace/workspaceState';
export { Group, Matrix4, Vector3 } from 'three';
`;
await build({
  stdin: { contents: entry, resolveDir: WM, loader: 'ts', sourcefile: 'lab-stage-entry.ts' }, bundle: true, format: 'esm', platform: 'node',
  outfile: join(workspace, 'x.js'), logLevel: 'error', jsx: 'automatic', loader: { '.css': 'empty', '.json': 'json' },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const X = await import(pathToFileURL(join(workspace, 'x.js')).href);
await rm(workspace, { recursive: true, force: true });
const { S, Ruin } = X;

let failed = 0, passed = 0;
const check = (name, ok, detail = '') => {
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.log(`FAIL ${name}${detail === '' ? '' : `\n  ${detail}`}`); }
};
const same = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), `got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);

/* -- 1. The stage from the tasks, and after a reload ------------------------------------------------------------------------------ */
const tasks = (n, done, w = () => 1) => Array.from({ length: n }, (_, i) => ({ weight: w(i), done: i < done }));
for (const n of [1, 2, 4, 7, 10, 20]) {
  const got = [0, 1, n / 2, n - 1, n].filter((d) => Number.isInteger(d)).map((d) => S.labStageOf(tasks(n, d)));
  const ok = got[0] === 0 && got.at(-1) === 10 && (n === 1 || (got[1] >= 1 && got.at(-2) <= 9)) && (n % 2 !== 0 || n < 2 || got[2] === 5);
  check(`stage of ${n} tasks: none, one, half, all but one, all → 0, ≥1, 5, ≤9, 10 (${got.join(' · ')})`, ok);
}
same('stage by weight, in tenths rounded down: 3 of 10 → 3, weights 1+1+8 with the two light ones done → 2, a done task of weight 0 → 1',
  [S.labStageOf(tasks(10, 3)), S.labStageOf(tasks(3, 2, (i) => (i < 2 ? 1 : 8))), S.labStageOf([{ weight: 0, done: true }, { weight: 5, done: false }])], [3, 2, 1]);
same('stage 10 only when everything is done (19 of 20 → 9; the worksheet itself says done → 10)', [S.labStageOf(tasks(20, 19)), S.labStageOf(tasks(20, 19), 0, true)], [9, 10]);

const labs = [
  { id: 'ws-physics', tasks: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }] },
  { id: 'ws-history', tasks: [{ id: 'q1', weight: 2 }, { id: 'q2', weight: 2 }, { id: 'q3', weight: 4 }] },
  { id: 'ws-untouched', tasks: [{ id: 'x' }] }
];
const positions = new Map([
  ['worksheet:ws-physics', { flow: 'worksheet:ws-physics', step: 'c', visited: ['a'], chapters: ['ws:d|b', 'ws:m|a|1|5|i'], at: 1 }],
  ['worksheet:ws-history', { flow: 'worksheet:ws-history', step: 'q3', visited: ['q1', 'q2'], at: 1 }]
]);
let store = {};
const first = S.labStagesFor({ labs, position: (k) => positions.get(k), values: store });
same('map from the learner: physics 2 of 4 → 5, history 4 of 8 by weight → 5, untouched → 0', [...first.stages], [['ws-physics', 5], ['ws-history', 5], ['ws-untouched', 0]]);
same('what is stored: the risen stages as ~labstage.<lab> (nothing for a lab still at 0)', first.write, { '~labstage.ws-physics': 5, '~labstage.ws-history': 5 });
store = { ...store, ...first.write };
const reload = S.labStagesFor({ labs, position: (k) => positions.get(k), values: JSON.parse(JSON.stringify(store)) });
same('after a reload: the same stages, nothing new to store', [[...reload.stages], reload.write], [[...first.stages], {}]);
const otherDevice = S.labStagesFor({ labs, position: () => undefined, values: store });
same('on a device that has no worksheet positions yet: the kept stages stand', [...otherDevice.stages], [['ws-physics', 5], ['ws-history', 5], ['ws-untouched', 0]]);

/* -- 2. Never decays ----------------------------------------------------------------------------------------------------------------- */
same('kept 7, the tasks now give 3 → 7 (what is built stays built)', S.labStageOf(tasks(10, 3), 7), 7);
const grown = [{ id: 'ws-physics', tasks: [...labs[0].tasks, { id: 'e' }, { id: 'f' }, { id: 'g' }, { id: 'h' }] }];
const after = S.labStagesFor({ labs: grown, position: (k) => positions.get(k), values: store });
same('the worksheet gets four more tasks (2 of 8 → 2): it stays at the kept 5, nothing lower is written', [after.stages.get('ws-physics'), after.write], [5, {}]);
same('a kept value out of range or broken is read safely (12 → 10, -3 → 0, "x" → 0)', [S.keptStage({ '~labstage.a': 12 }, 'a'), S.keptStage({ '~labstage.a': -3 }, 'a'), S.keptStage({ '~labstage.a': 'x' }, 'a')], [10, 0, 0]);

/* -- 3. Built one after the other; finished tasks as the workspace reads them -------------------------------------------------------- */
same('several new stages are built one after the other (3 → 6: 4, 5, 6; nothing when it does not rise)', [S.buildSteps(3, 6), S.buildSteps(6, 6), S.buildSteps(6, 2)], [[4, 5, 6], [], []]);
for (const [k, pos] of positions) {
  same(`finished tasks of ${k} = readWorkspaceState(…).done`, [...S.finishedTasks(pos)].sort(), [...X.readWorkspaceState(pos).done].sort());
}

/* -- 4./5. One house: the same picture for the same stage; every neighbouring pair differs ------------------------------------------- */
const pieces = (s) => Ruin.ruinPieces(s);
same('the look is a function of the stage only: ruinPieces(4) twice is the same', JSON.stringify(pieces(4)), JSON.stringify(pieces(4)));
/*
  Far: what a small picture shows — the share of each colour in the area the pieces turn to the viewer (front and top faces, without
  their turns), in steps of 4 %: a tone that changes by less than that is not seen from far.
*/
const far = (s) => {
  const p = pieces(s);
  const area = new Map();
  for (const q of p) {
    const roofTop = q.shape === 'roof' ? q.sx * q.sz : 0;
    area.set(q.tone, (area.get(q.tone) ?? 0) + q.sx * q.sy + (q.shape === 'block' ? q.sx * q.sz * 0.5 : 0) + roofTop);
  }
  const total = [...area.values()].reduce((a, b) => a + b, 0) || 1;
  return [...area].map(([t, v]) => [t, Math.round((v / total) * 25)]).filter(([, k]) => k > 0).sort().map(([t, k]) => `${t}:${k * 4}`).join(',');
};
const pairs = [];
for (let s = 0; s < 10; s += 1) {
  const a = JSON.stringify(pieces(s)), b = JSON.stringify(pieces(s + 1));
  const fa = far(s), fb = far(s + 1);
  const farDiff = fa !== fb;
  pairs.push(`${s}↔${s + 1}: ${a !== b ? 'near' : '-'}/${farDiff ? 'far' : '-'}`);
  check(`stages ${s} and ${s + 1} differ near and far (pieces ${pieces(s).length} → ${pieces(s + 1).length}; far ${fa} → ${fb})`, a !== b && farDiff);
}
check('between two stages the house is in between (3.5 differs from 3 and 4)', JSON.stringify(pieces(3.5)) !== JSON.stringify(pieces(3)) && JSON.stringify(pieces(3.5)) !== JSON.stringify(pieces(4)));
same('stage 0 has grass and broken walls, no roof; stage 10 a roof, lit windows, smoke, a flag, trees; no scaffold at 10',
  [['grass', 'ruin'].every((t) => pieces(0).some((q) => q.tone === t)), pieces(0).some((q) => q.shape === 'roof'),
    ['roof'].every((sh) => pieces(10).some((q) => q.shape === sh)) && ['light', 'smoke', 'cloth', 'leaf'].every((t) => pieces(10).some((q) => q.tone === t)),
    pieces(9).some((q) => q.tone === 'light')],
  [true, false, true, false]);

const PAL = { water: [60, 120, 160], sand: [220, 200, 160], land: [200, 210, 170], floor: [230, 232, 220], surface: [245, 244, 238], ink: [40, 44, 40], lit: [240, 190, 60], sky: [200, 220, 240], tree: [90, 130, 70], treeShade: [60, 90, 50], treeLight: [140, 170, 100], trunk: [110, 80, 50], star: [250, 220, 90], tint: [255, 255, 255], tintK: 0, dark: false, glow: { x: 0.5, colour: [255, 255, 255], a: 0 }, key: 'check' };
const kit = Ruin.createRuins(new X.Group(), X.lightUniforms(), 'desktop');
/* 2026-12-23: one size for every laboratory (no hub or small variant); `named`: its name shown (inside the focused region). */
const labAt = (id, name, x, y) => ({ id, x, y, name, stage: 0, dim: false, pick: true, named: true });
/* The relative instances of each laboratory: matrices minus its place, colours — per shape, in order. */
const relative = (draws) => {
  kit.update(draws, PAL);
  const out = draws.map(() => ({}));
  const meshes = kit.group.children;
  for (const mesh of meshes) {
    if (mesh.count === 0) continue;
    const per = mesh.count / draws.length;
    const m = new X.Matrix4(), col = mesh.geometry.getAttribute('aCol');
    for (let i = 0; i < mesh.count; i += 1) {
      const d = Math.floor(i / per), l = draws[d].l;
      mesh.getMatrixAt(i, m);
      const e = [...m.elements];
      /* Float32 instance matrices: a place 340 units away keeps about 1e-4 — compare to 1/100 of a unit. */
      e[12] = Math.round((e[12] - l.x) * 100); e[13] = Math.round((e[13] - draws[d].foot) * 100); e[14] = Math.round((e[14] + l.y) * 100);
      for (let k = 0; k < 12; k += 1) e[k] = Math.round(e[k] * 1000);
      (out[d][mesh.uuid] ??= []).push([e, Array.from({ length: 4 }, (_, k) => Math.round(col.array[i * 4 + k] * 1000))]);
    }
  }
  return out.map((o) => JSON.stringify(Object.values(o)));
};
for (const st of [0, 4, 10]) {
  const [phys, hist] = relative([{ l: labAt('ws-physics', 'Ohm and circuits', 0, 0), foot: 2, stage: st }, { l: labAt('ws-history', 'Two reports of one battle', 340, -120), foot: 7.5, stage: st }]);
  /* Equal up to the Float32 of the instance matrices (a place 340 units away keeps about 1e-4: ±0.02 units here). */
  const A = JSON.parse(phys), B = JSON.parse(hist);
  const flat = (v) => JSON.stringify(v).match(/-?\d+(\.\d+)?/g).map(Number);
  const fa = flat(A), fb = flat(B);
  const worst = fa.length !== fb.length ? Infinity : Math.max(0, ...fa.map((x, i) => Math.abs(x - fb[i])));
  check(`stage ${st}: two laboratories of different subjects, places and names — exactly the same picture (${fa.length} numbers, worst ${worst / 100} units)`, worst <= 2, `${worst}`);
}
{
  const [a, b] = relative([{ l: labAt('p', 'a', 0, 0), foot: 0, stage: 5 }, { l: labAt('h', 'b', 100, 100), foot: 0, stage: 6 }]);
  check('different stages give different pictures (5 vs 6)', a !== b);
}
same('the flat map and the simple graphics: three states — ruin (0), being built (1–9), finished (10)', [0, 1, 5, 9, 10].map(S.labLookOf), ['ruin', 'building', 'building', 'building', 'finished']);

/* -- 5b. No ground of its own (2026-12-23, owner: "make it transparent, so that the grass is visible") ------------------------------- */
{
  const { A, B, P } = Ruin.HOUSE;
  /* A plate: a flat block (lower than a fifth of its smaller side) on the ground, wider than the walls plus two hundredths a side. */
  const fw = 2 * A + 0.04, fd = 2 * B + 0.04;
  const plate = (sx, sy, sz, y) => sy < 0.2 * Math.min(sx, sz) && y < P + 0.05 && (sx > fw + 1e-9 || sz > fd + 1e-9);
  const found = [];
  for (let k = 0; k <= 100; k += 1) for (const q of pieces(k / 10)) if (q.shape === 'block' && plate(q.sx, q.sy, q.sz, q.y)) found.push(`${k / 10}:${q.tone} ${q.sx.toFixed(2)}×${q.sz.toFixed(2)}`);
  const foot = pieces(2).filter((q) => q.tone === 'newStone').map((q) => `${q.sx.toFixed(3)}×${q.sz.toFixed(3)}`);
  check(`no plate under the house at any stage (0 … 10 in tenths): no flat piece on the ground wider than the walls (${(2 * A).toFixed(2)} × ${(2 * B).toFixed(2)}) and two hundredths a side; the foundation of 2 is the footprint (${foot.join(', ')}, lip ${Ruin.FOOT_LIP})`, found.length === 0 && foot.length === 1, found.slice(0, 6).join(' · '));
  /* Seen from above, the plot is mostly the map's own ground while the ruin lies there (the sum of the pieces' footprints: overlaps twice). */
  const plot = 4 * Ruin.PLOT.X * Ruin.PLOT.Z;
  const cover = [0, 0.5, 1].map((s) => pieces(s).reduce((a, q) => a + (q.shape === 'cone' || q.shape === 'puff' ? (Math.PI / 4) * q.sx * q.sz : q.sx * q.sz), 0) / plot);
  check(`the grass shows between the stones: at 0, ½ and 1 the pieces cover at most half the plot seen from above (${cover.map((c) => `${Math.round(c * 100)} %`).join(', ')})`, cover.every((c) => c <= 0.5));
  /* The same in the instanced mesh the map draws: eleven laboratories, one per stage, at different places and heights. */
  const draws = Array.from({ length: 11 }, (_, i) => ({ l: labAt(`g${i}`, `Lab ${i}`, -700 + i * 140, (i % 4) * 140), foot: 3 + i * 1.5, stage: i }));
  kit.update(draws, PAL);
  /* The blocks' mesh: the unit box has a top corner at (½, 1, ½) — the cone, the roof and the puff have none. */
  const isBox = (g) => { const p = g.getAttribute('position'); for (let i = 0; i < p.count; i += 1) if (Math.abs(p.getX(i) - 0.5) < 1e-6 && Math.abs(p.getY(i) - 1) < 1e-6 && Math.abs(p.getZ(i) - 0.5) < 1e-6) return true; return false; };
  const blocks = kit.group.children.find((mm) => mm.count > 0 && isBox(mm.geometry));
  const m = new X.Matrix4(), half = X.LAB.half;
  let plates = 0, seen = 0;
  for (let i = 0; i < (blocks?.count ?? 0); i += 1) {
    blocks.getMatrixAt(i, m);
    const e = m.elements, sx = Math.hypot(e[0], e[1], e[2]), sy = Math.hypot(e[4], e[5], e[6]), sz = Math.hypot(e[8], e[9], e[10]);
    const d = draws.reduce((b, dd) => (Math.hypot(dd.l.x - e[12], -dd.l.y - e[14]) < Math.hypot(b.l.x - e[12], -b.l.y - e[14]) ? dd : b));
    seen += 1;
    if (plate(sx / half, sy / half, sz / half, (e[13] - d.foot) / half)) plates += 1;
  }
  check(`no ground quad in the ruin mesh: eleven laboratories at stages 0 … 10, ${seen} block instances, none a plate under a house (${plates})`, blocks !== undefined && seen > 0 && plates === 0);
}

/* -- 6. Draw calls --------------------------------------------------------------------------------------------------------------------- */
{
  const many = Array.from({ length: 40 }, (_, i) => ({ l: labAt(`l${i}`, `Lab ${i}`, i * 90, (i % 7) * 80), foot: 0, stage: i % 11 }));
  kit.update(many, PAL);
  const calls = kit.group.children.filter((m) => m.visible && m.count > 0).length;
  const inst = kit.group.children.reduce((s, m) => s + m.count, 0);
  check(`draw calls: 40 laboratories at every stage take ${calls} instanced meshes (≤ 4; the fortress took 6), ${inst} instances`, calls <= 4 && calls >= 1, `${calls}`);
  kit.update([], PAL);
  check('no laboratory: no draw call at all', kit.group.children.filter((m) => m.visible && m.count > 0).length === 0);
}

/* -- 7. No fortress words ------------------------------------------------------------------------------------------------------------ */
{
  const BAD = [
    /\bfortress(es)?\b/i, /\bFestung(en)?\b/i, /\btwierdz(a|y|ą|om|ach|ami|e)(?!\p{L})/iu, /\bVerteidiger/i, /\bobrońc/i, /\bdefenders?\b/i,
    /\bSiegel\b/, /\bpieczę(ć|cie|ci|ciami)(?!\p{L})/iu, /\bstorming\b/i, /\bszturm/i, /\berstürm/i
  ];
  /* Inside cogita's own words "seal" never means encryption; elsewhere it does (left alone). */
  const COGITA_ONLY = [/\bseals?\b/i, /\bsentinels?\b/i];
  /* The guardian words: the guardians order (§2) wants them on the map — "Wächter des Wissens", "Strażnik wiedzy"; elsewhere in
     cogita (a laboratory, a workshop) they still name no defender. */
  const GUARD = [/\bWächter/i, /\bstrażni/i];
  /* The map's namespaces: there the guardians live, and there no martial word may stand (order §1). */
  /* 2026-12-24 (MOTION-ORDER P6): the guardians' arena between questions (play/arena/) is the map too */
  const MAP_FILES = /^(cogitaChallenge|cogitaGuardians|cogitaArena|cogitaRegions|cogitaMapView|cogitaMapOverlay|cogitaMap3d|cogitaClassMap|cogitaSubWorld|cogitaWorld\w*)\.json$/;
  const MARTIAL = {
    en: /\b(attack\w*|enem(y|ies)|battle\w*|lost)\b/i,
    de: /angriff|angreif|feind|schlacht|verlor/i,
    pl: /\batak|\bwr[óo]g|\bbitw|przegr(?!z)/iu
  };
  const hits = [];
  for (const lang of ['en', 'de', 'pl']) {
    const dir = resolve(`src/locales/${lang}`);
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const j = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      const walk = (o, p) => {
        for (const [k, v] of Object.entries(o)) {
          if (typeof v === 'object' && v !== null) { walk(v, `${p}${k}.`); continue; }
          if (typeof v !== 'string') continue;
          /* Stored keys stay readable and are named as keys: figures.defenders, "defenders". */
          /* 2026-12-26: the format text describes the map and names its Guardian by his own name. */
          const text = v.replace(/figures\.defenders|"defenders"|\bdefenders\]/g, '')
            .replace(f === 'cogitaDataFormat.json' ? /\bWächters? des Wissens|\bStrażnik\p{L}* wiedzy/giu : /(?!)/, '');
          const map = MAP_FILES.test(f);
          const res = [...BAD, ...(f.startsWith('cogita') || f === 'worldChecks.json' ? COGITA_ONLY : []), ...((f.startsWith('cogita') && !map) || f === 'worldChecks.json' ? GUARD : [])];
          /* A debug line of the 3D renderer ("WebGL context lost") is no text of the map a learner reads. */
          if (map && !`${p}${k}`.startsWith('debug.')) res.push(MARTIAL[lang]);
          for (const re of res) if (re.test(text)) hits.push(`${lang}/${f} ${p}${k}: ${text.match(re)[0]}`);
        }
      };
      walk(j, '');
    }
  }
  check(`no fortress, seal or defender word left in any locale value, no martial word on the map (${hits.length})`, hits.length === 0, hits.slice(0, 12).join('\n  '));
}

/* -- 8. Kept on the way to the server (source level): the learner API keeps the stage values ------------------------------------- */
{
  /* `learner.keepModelValues` (cogita/learn.ts) keeps only the value keys of its prefix list: `~labstage.` must be among them, or a
     stage reached would be dropped before it reaches the server (and fall back on another device). */
  const learn = readFileSync(resolve('src/app/cogita/learn.ts'), 'utf8');
  const at = learn.search(/keepModelValues\s*\([^)]*\)\s*:/);
  const body = at < 0 ? '' : learn.slice(at, learn.indexOf('\n  }', at));
  const list = body.match(/\[((?:\s*'[^']*'\s*,?)+)\]\.some\(/);
  const prefixes = list === null ? [] : [...list[1].matchAll(/'([^']*)'/g)].map((m) => m[1]);
  check(`learner.keepModelValues keeps the prefix of the stage values (${S.LAB_STAGE_PREFIX}; its list: ${prefixes.join(' ') || 'not found'})`, prefixes.includes(S.LAB_STAGE_PREFIX) && S.LAB_STAGE_PREFIX === '~labstage.');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
