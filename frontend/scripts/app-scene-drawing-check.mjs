/**
 * 2026-12-18 — THE GEOMETRY CHECK OF A SCENE (`pages/motion/scene/sceneCheck.ts`, called by `drawingLayout.ts` → import
 * warnings, MCP `check_drawing`, `preview_drawing`), without a browser:
 *
 *   1. A clean scene (a lamp circuit with steps, a camera flight, a callout) gives no problem.
 *   2. Every new problem code is triggered by a small scene and named with the ids: scene.port.duplicate, scene.port.unknown,
 *      scene.link.endMissing, scene.link.pair, scene.port.full, scene.net.floating / short / open / singular, scene.layout,
 *      scene.step.unknown, scene.text.overlap, scene.text.cut (whole picture and camera), scene.text.small.
 *   3. Texts are measured at EVERY step: two cards that only meet in step 2, a step whose zoom cuts a card.
 *   4. The words come in pl, en and de.
 *   5. Old drawings give exactly what they gave before (scripts/fixtures/drawing-layout-golden.json, made from the version
 *      of drawingLayout.ts before the scene check: LIVE_EXAMPLES + four old pictures, full and quick).
 *   6. The example kits in scripts/fixtures/scenes/ (when present) are run through it and their problems listed.
 *
 *   node scripts/app-scene-drawing-check.mjs [--verbose]
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-scene-drawing-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { layoutDrawing, layoutWarnings } from '${app}pages/motion/drawingLayout';
export { LIVE_EXAMPLES } from '${app}pages/motion/liveExamples';
export { useDicts } from '${app}core/i18n';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
await rm(workspace, { recursive: true, force: true });

let passes = 0;
let failures = 0;
const check = (name, ok, detail = '') => {
  if (ok) { passes += 1; return; }
  failures += 1;
  console.error(`FAIL ${name}${detail === '' ? '' : `\n     ${detail}`}`);
};
const verbose = process.argv.includes('--verbose');

/* -- a small kit: battery, lamp, resistor, wire — and a concept card ------------------------------------------------------------ */
const pole = (name, x, y, max = 0) => ({ name, x, y, sort: 'pole', max });
const KINDS = [
  { name: 'bateria', label: 'Battery', box: [60, 24], can: { connect: true }, ports: [pole('minus', -30, 0), pole('plus', 30, 0)], net: { type: 'source', value: 'U', a: 'minus', b: 'plus' } },
  { name: 'lampa', label: 'Lamp', box: [60, 24], can: { connect: true }, props: [{ name: 'R', value: 4 }], ports: [pole('a', -30, 0), pole('b', 30, 0)], net: { type: 'lamp', value: 'R' } },
  { name: 'opornik', label: 'Resistor', box: [60, 24], can: { connect: true }, props: [{ name: 'R', value: 2 }], ports: [pole('a', -30, 0), pole('b', 30, 0, 1)], net: { type: 'resistor', value: 'R' } },
  { name: 'przewod', label: 'Wire', link: { sort: 'wire', pairs: [['pole', 'pole']] }, can: { connect: true, remove: true } },
  { name: 'rura', label: 'Pipe', link: { sort: 'pipe', pairs: [['water', 'water']] } },
  { name: 'pojecie', label: 'Concept', box: [90, 26], can: { connect: true } },
  { name: 'relacja', label: 'Relation', link: { sort: 'relation' } }
];
const wire = (id, a, b) => ({ id, kind: 'przewod', a, b });
const scene = (world, top = {}) => ({
  size: [340, 240], elements: [{ type: 'world' }], vars: [{ name: 'U', value: 6, min: 0, max: 12, step: 0.5 }],
  world: { kinds: KINDS, kernel: { type: 'network' }, ...world }, ...top
});
const CLEAN_THINGS = [
  { id: 'bat', kind: 'bateria', x: 70, y: 70 },
  { id: 'lamp', kind: 'lampa', x: 270, y: 70 },
  { id: 'res', kind: 'opornik', x: 170, y: 170 },
  wire('w1', 'bat.plus', 'lamp.a'), wire('w2', 'lamp.b', 'res.a'), wire('w3', 'res.b', 'bat.minus')
];
const CLEAN = scene({
  things: CLEAN_THINGS, look: { flow: { value: 'through' } },
  callouts: [{ id: 'c1', to: 'lamp', at: [270, 20], text: 'Lamp' }],
  steps: [{ say: 'Circuit' }, { focus: ['lamp'], zoom: 1.6, say: 'Lamp' }, { focus: ['bat', 'res'], say: 'Both' }]
});
const SEEDS = { devices: ['phone'] };
/** the same scene, but the learner may not connect (a finished drawing: unfinished parts are errors) */
const fixed = (world) => scene({ ...world, allow: { connect: false } });
const run = (d, opts = SEEDS) => M.layoutDrawing(d, opts);
const codes = (r, c) => r.problems.filter((p) => p.code === c);
const sceneCodes = (r) => [...new Set(r.problems.filter((p) => p.code.startsWith('scene.')).map((p) => p.code))];
const show = (r) => JSON.stringify(r.problems.map((p) => `${p.code}: ${p.message}`));

/* == 1. A clean scene ================================================================================================ */
{
  const r = run(CLEAN);
  check('clean: no error', r.error === undefined, r.error);
  check('clean: no scene problem', sceneCodes(r).length === 0, show(r));
  check('clean: no problem at all', r.problems.filter((p) => p.code !== 'text.small').length === 0, show(r));
  const q = run(CLEAN, { devices: ['phone'], quick: true, maxBoxes: 0 });
  check('clean (quick): no scene problem', sceneCodes(q).length === 0, show(q));
  check('clean: layoutWarnings has none', M.layoutWarnings(q, { slide: true }).length === 0);
}

/* == 2. Every code ===================================================================================================== */
const withKinds = (kinds, things) => scene({ things }, { world: { kinds, kernel: { type: 'network' }, things } });
{
  /* duplicate ports */
  const kinds = KINDS.map((k) => (k.name === 'lampa' ? { ...k, ports: [pole('a', -30, 0), pole('a', 0, 0), pole('b', 30, 0)] } : k));
  const r = run(withKinds(kinds, CLEAN_THINGS));
  check('port.duplicate found', codes(r, 'scene.port.duplicate').some((p) => p.a === 'lampa' && p.message.includes('„a”')), show(r));
}
{
  /* unknown port, a port where the element has none, and a missing element */
  const things = [...CLEAN_THINGS, wire('w4', 'bat.zzz', 'lamp.a'), wire('w5', 'bat.plus', 'ghost.a'), { id: 'x1', kind: 'pojecie', x: 30, y: 200 }, wire('w6', 'x1.top', 'bat.plus')];
  const r = run(scene({ things }));
  check('port.unknown: a port the kind lacks', codes(r, 'scene.port.unknown').some((p) => p.a === 'w4' && p.message.includes('bat')), show(r));
  check('port.unknown: a port on an element without ports', codes(r, 'scene.port.unknown').some((p) => p.a === 'w6'), show(r));
  check('link.endMissing: an element that does not exist', codes(r, 'scene.link.endMissing').some((p) => p.a === 'w5' && p.message.includes('ghost.a')), show(r));
}
{
  /* a pair the kit does not allow: a pipe (water–water) between two poles */
  const r = run(scene({ things: [...CLEAN_THINGS, { id: 'p1', kind: 'rura', a: 'bat.plus', b: 'res.a' }] }));
  check('link.pair found', codes(r, 'scene.link.pair').some((p) => p.a === 'p1' && p.message.includes('water')), show(r));
  check('link.pair: the allowed pair is silent', codes(run(CLEAN), 'scene.link.pair').length === 0);
}
{
  /* the resistor's port b takes one connection: two wires there are too many */
  const r = run(scene({ things: [...CLEAN_THINGS, wire('w7', 'res.b', 'lamp.a')] }));
  check('port.full found', codes(r, 'scene.port.full').some((p) => p.a === 'res.b' && (p.paths ?? []).includes('w3') && (p.paths ?? []).includes('w7')), show(r));
}
{
  /* network: a part joined to nothing (floating), a short circuit, an open branch, singular */
  const floating = run(fixed({ things: [...CLEAN_THINGS, { id: 'l2', kind: 'lampa', x: 250, y: 190 }, { id: 'l3', kind: 'lampa', x: 300, y: 190 }, wire('wf', 'l2.b', 'l3.a')] }));
  check('net.floating found, with the ids', codes(floating, 'scene.net.floating').some((p) => (p.paths ?? []).some((id) => id === 'l2' || id === 'l3')), show(floating));
  const short = run(scene({ things: [{ id: 'bat', kind: 'bateria', x: 70, y: 70 }, wire('w1', 'bat.plus', 'bat.minus')] }));
  check('net.short found, with the ids', codes(short, 'scene.net.short').some((p) => (p.paths ?? []).includes('w1')), show(short));
  const open = run(fixed({ things: [...CLEAN_THINGS, { id: 'l2', kind: 'lampa', x: 250, y: 190 }, wire('wo', 'lamp.a', 'l2.a')] }));
  check('net.open found: a branch on no closed loop', codes(open, 'scene.net.open').some((p) => (p.paths ?? []).includes('wo') || (p.paths ?? []).includes('l2')), show(open));
  const sw = [{ name: 'wylacznik', label: 'Switch', box: [50, 20], can: { connect: true }, props: [{ name: 'on', value: 0 }], ports: [pole('a', -25, 0), pole('b', 25, 0)], net: { type: 'switch', value: 'on' } }];
  const swOpen = run(fixed({ kinds: [...KINDS, ...sw], things: [...CLEAN_THINGS.filter((x) => x.id !== 'w3'), { id: 'sw', kind: 'wylacznik', x: 170, y: 120 }, wire('w3', 'res.b', 'sw.a'), wire('w4', 'sw.b', 'bat.minus')] }));
  check('net.open: an open switch is by design (not reported)', codes(swOpen, 'scene.net.open').length === 0 && codes(swOpen, 'scene.net.short').length === 0, show(swOpen));
  const twin = run(scene({ things: [{ id: 'b1', kind: 'bateria', x: 70, y: 70 }, { id: 'b2', kind: 'bateria', x: 70, y: 150 }, wire('w1', 'b1.plus', 'b2.minus'), wire('w2', 'b1.minus', 'b2.plus')] }));
  check('net: two ideal sources in a closed loop give a network problem (singular or short)', codes(twin, 'scene.net.singular').length + codes(twin, 'scene.net.short').length > 0, show(twin));
}
{
  /* layout: two pinned elements on top of each other; a tree with a cycle */
  const things = [
    { id: 'a', kind: 'pojecie', x: 100, y: 100, text: 'Alpha' }, { id: 'b', kind: 'pojecie', x: 110, y: 104, text: 'Beta' }
  ];
  const r = run(scene({ things, kernel: undefined, space: { kind: 'free' } }));
  check('scene.layout found: overlap of two pinned elements', codes(r, 'scene.layout').some((p) => p.a === 'overlap' && p.b.includes('a') && p.b.includes('b')), show(r));
  const cyc = run(scene({
    things: ['a', 'b', 'c'].map((id) => ({ id, kind: 'pojecie', text: id.toUpperCase() })).concat([{ id: 'r1', kind: 'relacja', a: 'a', b: 'b' }, { id: 'r2', kind: 'relacja', a: 'b', b: 'c' }, { id: 'r3', kind: 'relacja', a: 'c', b: 'a' }]),
    kernel: undefined, space: { kind: 'tree' }
  }));
  check('scene.layout found: a cycle in a tree', codes(cyc, 'scene.layout').some((p) => p.a === 'tree.cycle'), show(cyc));
}
{
  /* a step naming an id that does not exist */
  const r = run(scene({ things: CLEAN_THINGS, steps: [{ focus: 'nope' }, { highlight: ['bat', 'ghost'] }] }));
  check('step.unknown found: focus and highlight', codes(r, 'scene.step.unknown').length === 2 && codes(r, 'scene.step.unknown').every((p) => p.message.includes('Step')), show(r));
}

{
  /* the learner may connect: unfinished = open/floating are silent at the start; short and singular stay */
  const unfinished = scene({ things: [...CLEAN_THINGS.filter((x) => x.id !== 'w3'), { id: 'l2', kind: 'lampa', x: 250, y: 190 }] });
  const r = run(unfinished);
  check('unfinished (connectable): no open, no floating', codes(r, 'scene.net.open').length === 0 && codes(r, 'scene.net.floating').length === 0, show(r));
  const shortAt = run(scene({ things: [{ id: 'bat', kind: 'bateria', x: 70, y: 70 }, wire('w1', 'bat.plus', 'bat.minus')] }));
  check('unfinished (connectable): a short circuit is still reported', codes(shortAt, 'scene.net.short').length > 0, show(shortAt));
  const closedWorld = run(fixed({ things: unfinished.world.things }));
  check('the same scene with allow.connect false: open/floating are reported', codes(closedWorld, 'scene.net.open').length + codes(closedWorld, 'scene.net.floating').length > 0, show(closedWorld));
  /* the solution state: w3 is missing; the solution adds it (clean) — or adds a second wire across the battery (short) */
  const good = run(unfinished, { ...SEEDS, solved: { connect: [{ kind: 'przewod', a: 'res.b', b: 'bat.minus' }, { kind: 'przewod', a: 'lamp.b', b: 'l2.a' }, { kind: 'przewod', a: 'l2.b', b: 'res.a' }], remove: ['w2'] } });
  check('solution: a good solution has no network problem', good.problems.filter((p) => p.code.startsWith('scene.net.')).length === 0, show(good));
  const bad = run(unfinished, { ...SEEDS, solved: { connect: [{ kind: 'przewod', a: 'lamp.a', b: 'bat.minus' }], remove: [] } });
  /* 2026-12-20: a step of the solution the learner could not do himself is named (a wire from a part to itself) */
  const never = run(unfinished, { ...SEEDS, solved: { connect: [{ kind: 'przewod', a: 'bat.plus', b: 'bat.minus' }], remove: [] } });
  check('solution: a step nobody can do by hand is reported', codes(never, 'scene.solved').some((p) => p.b === 'connect'), show(never));
  check('solution: a solution with a short circuit is reported, at the solution state', codes(bad, 'scene.net.short').some((p) => p.at.includes('solution')), show(bad));
  const open = run(unfinished, { ...SEEDS, solved: { connect: [{ kind: 'przewod', a: 'res.b', b: 'bat.minus' }], remove: [] } });
  check('solution: a solution that stays open/floating is reported', codes(open, 'scene.net.open').length + codes(open, 'scene.net.floating').length > 0 && codes(open, 'scene.net.open').concat(codes(open, 'scene.net.floating')).every((p) => p.at.includes('solution')), show(open));
  check('solution: none given — skipped', !run(unfinished).problems.some((p) => p.at.includes('solution')));
  check('solution: without a network kernel — skipped', run(scene({ things: [{ id: 'a', kind: 'pojecie', x: 80, y: 100 }], kernel: undefined }), { ...SEEDS, solved: { connect: [], remove: ['a'] } }).problems.every((p) => !p.code.startsWith('scene.net.')));
}

/* == 3. Texts at every step and every camera position ====================================================================== */
{
  /* two cards, 40 units apart: separate at the start; step 2 shows only them and a callout lands on one of them */
  const things = [{ id: 'a', kind: 'pojecie', x: 80, y: 100, text: 'Water' }, { id: 'b', kind: 'pojecie', x: 260, y: 100, text: 'Vapour' }];
  const ok = run(scene({ things, kernel: undefined, steps: [{ say: 'one' }, { focus: ['a'], zoom: 2 }] }));
  check('text: separate cards give no overlap', codes(ok, 'scene.text.overlap').length === 0, show(ok));
  /* a callout that is only shown in step 2 and sits on top of card a */
  const hit = run(scene({
    things, kernel: undefined,
    callouts: [{ id: 'k', to: 'b', at: [86, 100], text: 'Boiling point' }],
    steps: [{ hide: ['k'], say: 'plain' }, { say: 'with the callout' }]
  }));
  const ov = codes(hit, 'scene.text.overlap');
  check('text.overlap: only in step 2 (callout over a card)', ov.length > 0 && ov.every((p) => p.at.includes('step 2')), show(hit));
  check('text.overlap: names both texts', ov.some((p) => p.a.includes('Water') || p.b.includes('Water')), show(hit));
}
{
  /* a card near the edge: whole picture cuts it; a step with zoom cuts another */
  const edge = run(scene({ things: [{ id: 'a', kind: 'pojecie', x: 8, y: 100, text: 'A long concept at the edge' }], kernel: undefined }));
  check('text.cut: a card beyond the edge of the picture', codes(edge, 'scene.text.cut').some((p) => p.a.includes('A long concept')), show(edge));
  const cam = run(scene({
    things: [{ id: 'a', kind: 'pojecie', x: 170, y: 120, text: 'Mid' }, { id: 'b', kind: 'pojecie', x: 170, y: 150, text: 'Half-seen neighbour concept' }],
    kernel: undefined, steps: [{ say: 'all' }, { focus: ['a'], zoom: 4, say: 'close' }]
  }));
  check('text.cut: the camera of a step cuts a neighbour (zoom)', codes(cam, 'scene.text.cut').some((p) => p.a.includes('Half-seen') && p.at.includes('step 2')), show(cam));
  check('text.cut: … and not at step 1', !codes(cam, 'scene.text.cut').some((p) => p.at.includes('step 1')), show(cam));
}
{
  /* both sides of a comparison are measured */
  const r = run(scene({
    things: [{ id: 'a', kind: 'pojecie', x: 6, y: 100, text: 'Left edge concept' }], kernel: undefined,
    steps: [{ say: 's', compare: { a: { label: 'Before', set: {} }, b: { label: 'After', set: {} } } }]
  }));
  check('compare: a text cut on a side is named with the side', codes(r, 'scene.text.cut').some((p) => p.at.includes('Before')), show(r));
}
{
  /* under 11 px at 330 px: the scene's fonts are 11.5 px at 330 px wide (cards, pills, relations, callouts) — nothing is small */
  const numbers = run(scene({ things: CLEAN_THINGS, look: { number: { value: 'abs(through)', unit: 'A', digits: 1, on: ['lampa'] } } }));
  check('text.small: numbers next to elements are not small (pill font = card font)', codes(numbers, 'scene.text.small').length === 0, show(numbers));
  check('text.small: a number pill is measured (one close to a card overlaps it)', codes(numbers, 'scene.text.overlap').length === 0, show(numbers));
  check('text.small: not in the import warnings (like text.small)', M.layoutWarnings(numbers, { slide: true }).every((w) => !w.includes('330 px')));
}

/* == 4. Words in three languages =========================================================================================== */
{
  const bad = scene({ things: [...CLEAN_THINGS, wire('w5', 'bat.plus', 'ghost.a')] });
  const words = {};
  for (const lang of ['pl', 'en', 'de']) {
    await useLocale(lang);
    words[lang] = codes(run(bad), 'scene.link.endMissing')[0]?.message ?? '';
  }
  await useLocale('en');
  check('words: pl, en and de differ and name the connection', new Set(Object.values(words)).size === 3 && Object.values(words).every((w) => w.includes('w5')), JSON.stringify(words));
  check('words: no key left unresolved', Object.values(words).every((w) => !w.includes('pageMotion.')), JSON.stringify(words));
}

/* == 5. Old drawings: exactly the same as before ============================================================================ */
{
  const golden = JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/drawing-layout-golden.json'), 'utf8'));
  const extra = JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/drawing-layout-inputs.json'), 'utf8'));
  const inputs = [...M.LIVE_EXAMPLES.map((e) => ({ key: `example:${e.key}`, drawing: e.drawing })), ...extra];
  let same = 0;
  for (const inp of inputs) {
    for (const mode of ['full', 'quick']) {
      const r = M.layoutDrawing(inp.drawing, mode === 'quick' ? { devices: ['phone'], quick: true, maxBoxes: 0 } : {});
      const hash = createHash('sha256').update(JSON.stringify(r)).digest('hex').slice(0, 16);
      const want = golden.result[`${inp.key}#${mode}`];
      if (want === undefined) { check(`old ${inp.key}#${mode}: has a golden entry (run scripts/drawing-layout-golden.mjs)`, false); continue; }
      check(`old ${inp.key}#${mode}: identical report`, hash === want.hash, `${hash} vs ${want.hash}; problems ${r.problems.length} vs ${want.problems}`);
      if (hash === want.hash) same += 1;
    }
  }
  const total = Object.values(golden.result).reduce((a, r) => a + r.problems, 0);
  check('old: the golden covers every fixture', Object.keys(golden.result).length === inputs.length * 2, `${Object.keys(golden.result).length} vs ${inputs.length * 2}`);
  console.log(`  old drawings: ${same} of ${inputs.length * 2} reports identical (${total} problems in total, before and after)`);
}

/* == 6. The example kits (written by another agent), when they exist ======================================================== */
{
  const dir = join(process.cwd(), 'scripts/fixtures/scenes');
  let files = [];
  try { files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort(); } catch { /* none yet */ }
  for (const f of files) {
    let doc;
    try { doc = JSON.parse(await readFile(join(dir, f), 'utf8')); } catch (e) { console.log(`  kit ${f}: not JSON (${e.message})`); continue; }
    const drawings = doc.scenes !== undefined && typeof doc.scenes === 'object' ? Object.entries(doc.scenes) : [['', doc.drawing ?? doc]];
    for (const [key, drawing] of drawings) {
      const name = key === '' ? f : `${f}:${key}`;
      let r;
      try { r = M.layoutDrawing(drawing, {}); } catch (e) { check(`kit ${name}: lays out`, false, String(e)); continue; }
      check(`kit ${name}: lays out`, r.error === undefined, r.error);
      const ps = r.problems.filter((p) => p.code !== 'text.small');
      console.log(`  kit ${name}: ${ps.length} problem(s) [${[...new Set(ps.map((p) => p.code))].join(', ')}]`);
      if (verbose) for (const p of ps) console.log(`      ${p.code}: ${p.message}`);
    }
    for (const [qi, q] of (Array.isArray(doc.questions) ? doc.questions : []).entries()) {
      const solved = q.sceneTask?.solved;
      if (typeof q.drawing !== 'object' || q.drawing === null) continue;
      const r = M.layoutDrawing(q.drawing, { solved });
      const ps = r.problems.filter((p) => p.code !== 'text.small');
      check(`kit ${f} question ${qi}: lays out`, r.error === undefined, r.error);
      console.log(`  kit ${f}:question${qi} (task ${q.sceneTask?.kind ?? '-'}, solution ${solved === undefined ? 'not given' : 'checked'}): ${ps.length} problem(s) [${[...new Set(ps.map((p) => p.code))].join(', ')}]`);
      if (verbose) for (const p of ps) console.log(`      ${p.code}: ${p.message}`);
    }
  }
  if (files.length === 0) console.log('  kits: scripts/fixtures/scenes/ has no JSON yet');
}

console.log(`${passes} checks passed${failures > 0 ? `, ${failures} FAILED` : ''}`);
if (failures > 0) process.exit(1);
