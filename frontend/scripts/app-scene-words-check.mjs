/**
 * 2026-12-21 — THE WORDS OF A SCENE AT EVERY ZOOM (`src/app/pages/motion/scene/wordLayout.ts`): no word on a part or on another word, no
 * jumping, the chosen part and what is wrong always say their words — on bare geometry and on the scenes of the fixtures.
 *
 *   node scripts/app-scene-words-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { useLocale } from './i18n-node.mjs';

await useLocale('en');
const workspace = await mkdtemp(join(tmpdir(), 'app-scene-words-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export { layoutWords, middleOf, sameWords } from '${app}pages/motion/scene/wordLayout';
export { drawingOf } from '${app}pages/motion/drawing';
export { Program } from '${app}pages/motion/liveRun';
`);
await build({ entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic', loader: { '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
const M = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const part = (id, x, y, over = {}) => ({ id, x, y, w: 40, h: 20, path: null, caption: ['150 Ω'], captionWidth: 32, num: 0, state: 0, upright: false, chosen: false, ...over });
const frame = { x: 0, y: 0, w: 400, h: 300 };
const lay = (things, over = {}, before = null) => M.layoutWords({ size: 12, frame, things, far: false, ...over }, before);
/** The boxes of everything said. */
const boxes = (things, laid, size) => things.flatMap((o) => {
  const w = laid.get(o.id);
  const box = (s, ww, h, kind) => (s === null || s === undefined || ww === 0 ? [] : [{ of: o.id, kind, x: o.x + s.dx - (s.anchor === 'start' ? 0 : s.anchor === 'end' ? ww : ww / 2), y: o.y + s.dy - h / 2, w: ww, h }]);
  return [...box(w?.caption, o.captionWidth, o.caption.length * size * 1.15, 'caption'), ...box(w?.num, o.num, size * 1.45, 'num'), ...box(w?.state, o.state, size * 1.45, 'state')];
});
const share = (a, b) => { const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x); const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return w <= 0 || h <= 0 ? 0 : (w * h) / (a.w * a.h); };
const clashes = (things, laid, size, forced = () => false) => {
  const all = boxes(things, laid, size);
  const parts = things.filter((o) => o.path === null).map((o) => ({ of: o.id, x: o.x - o.w / 2, y: o.y - o.h / 2, w: o.w, h: o.h }));
  const out = [];
  all.forEach((a, i) => {
    if (forced(a)) return;
    for (const b of parts) if (b.of !== a.of && share(a, b) > 0.05) out.push(`${a.of}.${a.kind} on ${b.of}`);
    for (const b of all.slice(0, i)) if (!forced(b) && share(a, b) > 0.05) out.push(`${a.of}.${a.kind} on ${b.of}.${b.kind}`);
  });
  return out;
};
const side = (laid, id) => { const s = laid.get(id)?.caption; return s === null || s === undefined ? 'none' : Math.abs(s.dx) > Math.abs(s.dy) ? (s.dx > 0 ? 'right' : 'left') : (s.dy > 0 ? 'under' : 'above'); };

try {
  check('alone: under the part; an upright one: beside it', [side(lay([part('a', 200, 150)]), 'a'), side(lay([part('a', 200, 150, { w: 20, h: 40, upright: true })]), 'a')], ['under', 'right']);
  check('a part that lies in a place says its words on it', side(lay([part('p', 200, 150, { w: 160, h: 120, caption: [], captionWidth: 0 }), part('a', 200, 150, { on: ['p'] })]), 'a'), 'under');
  check('something under it: above', side(lay([part('a', 200, 150), part('b', 200, 178, { caption: [], captionWidth: 0 })]), 'a'), 'above');
  check('at the right edge, upright: on the left', side(lay([part('a', 385, 150, { w: 20, h: 40, upright: true })]), 'a'), 'left');
  const ring = [part('a', 200, 150), ...[[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]].map(([x, y], i) => part(`n${i}`, 200 + x * 44, 150 + y * 24, { caption: [], captionWidth: 0 }))];
  check('no room: the caption gives way to the symbol', side(lay(ring), 'a'), 'none');
  check('… not when the part is chosen', side(lay(ring.map((o) => (o.id === 'a' ? { ...o, chosen: true } : o))), 'a') !== 'none', true);
  check('… and a state is said all the same', lay(ring.map((o) => (o.id === 'a' ? { ...o, state: 60 } : o))).get('a').state !== null, true);
  check('far away: only the chosen part and what is wrong', (() => { const l = lay([part('a', 60, 60), part('b', 160, 60, { chosen: true }), part('c', 260, 60, { state: 50 })], { far: true }); return [side(l, 'a'), side(l, 'b'), side(l, 'c'), l.get('c').state !== null]; })(), ['none', 'under', 'none', true]);
  const pair = [part('a', 200, 150), part('b', 200, 190, { caption: [], captionWidth: 0 })];
  const first = lay(pair);
  const back = lay([pair[0], { ...pair[1], y: 200 }], {}, first);
  check('a free place is kept: the words do not jump back at the first chance', [side(first, 'a'), side(back, 'a')], [side(first, 'a'), side(first, 'a')]);
  check('the words follow the part (kept from its middle)', (() => { const l1 = lay([part('a', 100, 100)]); const l2 = lay([part('a', 260, 190)]); return M.sameWords(l1, l2, 0.01); })(), true);
  const wire = (id, path, over = {}) => { const [x, y] = M.middleOf(path); return part(id, x, y, { w: 0, h: 0, path, caption: [], captionWidth: 0, ...over }); };
  const numbers = lay([wire('w', [[0, 100], [200, 100]], { num: 50 }), wire('v', [[300, 20], [300, 200]], { num: 50 })]);
  check('a number at a line stands off it — also a wide one at an upright line', [Math.abs(numbers.get('w').num.dy) >= 12 * 1.45 / 2, Math.abs(numbers.get('v').num.dx) >= 25], [true, true]);
  check('a relation always keeps its words', lay([wire('r', [[180, 150], [220, 150]], { caption: ['father of'], captionWidth: 50 }), part('x', 200, 150, { w: 80, h: 60, caption: [], captionWidth: 0 })]).get('r').caption !== null, true);

  /* many parts, every size of words: never one on another */
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const bad = [];
  let hidden = 0; let said = 0;
  const t0 = performance.now(); let rounds = 0;
  for (let k = 0; k < 60; k += 1) {
    const things = [];
    for (let i = 0; i < 24; i += 1) {
      const p = part(`p${i}`, 30 + rnd() * 340, 30 + rnd() * 240, { upright: rnd() > 0.6, captionWidth: 0, num: 0 });
      if (things.every((o) => Math.abs(o.x - p.x) > 46 || Math.abs(o.y - p.y) > 26)) things.push(p);
    }
    for (const size of [6, 10, 16, 26]) {
      const sized = things.map((o, i) => ({ ...o, captionWidth: size * 2.7, num: i % 4 === 0 ? size * 3 : 0 }));
      const laid = lay(sized, { size }); rounds += 1;
      bad.push(...clashes(sized, laid, size));
      for (const o of sized) { if (laid.get(o.id).caption === null) hidden += 1; else said += 1; }
    }
  }
  const ms = (performance.now() - t0) / rounds;
  check('240 crowded pictures at four sizes: no word on a part or on another word', bad.slice(0, 5), []);
  check('… and most still say what they are', said > hidden, true);
  console.log(`     ${ms.toFixed(2)} ms a picture; ${said} captions said, ${hidden} given way`);

  /* the scenes of the fixtures: from far away to close */
  const wrong = [];
  let scenes = 0;
  const all = (await Promise.all((await readdir('scripts/fixtures/scenes')).map(async (file) => {
    const f = JSON.parse(await readFile(join('scripts/fixtures/scenes', file), 'utf8'));
    return [...Object.entries(f.scenes ?? {}), ...(f.questions ?? []).map((q, i) => [i, q.drawing])].map(([k, d]) => [`${file.slice(0, -5)}:${k}`, d]);
  }))).flat();
  for (const [name, raw] of all) {
    const drawing = M.drawingOf(raw);
    if (drawing?.live?.world?.scene == null || drawing.live.world.scene.text != null) continue;
    const program = new M.Program(drawing.live);
    const scene = program.world?.scene;
    if (scene == null) continue;
    program.settle();
    scenes += 1;
    scene.frame({ x: 0, y: 0, w: drawing.w, h: drawing.h }, drawing.w / 330);
    const natural = scene.fontSize();
    for (const zoom of [0.5, 1, 1.7, 3]) {
      const size = natural / zoom;
      scene.words = null;
      scene.layWords(size, false, null);
      const parts = scene.world.ordered().filter((t) => !t.tray && t.ends === null && t.kind.spec.scene !== null);
      const things = parts.map((t) => { const [w, h] = scene.sizeOf(t); const lines = scene.captionLines(t); return part(t.id, Number(t.env.x), Number(t.env.y), { w, h, caption: lines, captionWidth: Math.max(0, ...lines.map((l) => l.length * size * 0.5)) }); });
      wrong.push(...clashes(things, scene.words.at, size).map((x) => `${name} ×${zoom}: ${x}`));
      if (zoom >= 1.7) for (const o of things) if (o.caption.length > 0 && scene.words.at.get(o.id).caption === null) wrong.push(`${name} ×${zoom}: ${o.id} says nothing although there is room`);
    }
  }
  check(`the scenes of the fixtures (${scenes}) at four zooms: nothing on anything, close up everything speaks`, [scenes > 3, wrong.slice(0, 8)], [true, []]);
} finally { await rm(workspace, { recursive: true, force: true }); }
console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
