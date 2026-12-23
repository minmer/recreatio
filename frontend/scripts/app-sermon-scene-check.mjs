/**
 * 2026-12-23 — THE BOARD OF A SERMON AS A SCENE (`scriptorium/sermons/board/boardScene.ts`, kit `sermon`, `sceneRef.ts`), without
 * a browser and without the service, on the owner's case of 7 June 2026 (`templates/sermons/tafla-2026-06-07.json`: 17 points,
 * 5 groups, 6 links, two deliveries) and on the C56 templates:
 *
 *   things     17 points, the core in the middle, 5 groups, the 6 links of their kinds, the unseen `in` links holding the rings
 *   ways       the plan; 11.00 in spoken order (z2a after z7a, z6 left out and faded); 12.30 (z5 before z4, z10 before z9)
 *   pins       the host's pins win over the board's; the layout leaves a pinned point where it is
 *   no board   a sermon without a board still gets a board (points of depth 0 as islands)
 *   checks     the scene check (`drawingLayout.ts` → `sceneCheck.ts`) and the kit check find nothing; a reference reads
 *   templates  a C56 sermon with and without a plan, a structure (roraty) — all without a problem
 *
 *   node scripts/app-sermon-scene-check.mjs [--verbose]
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const verbose = process.argv.includes('--verbose');
const workspace = await mkdtemp(join(tmpdir(), 'app-sermon-scene-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * as BS from '${app}scriptorium/sermons/board/boardScene';
export { readSceneRef, sceneOfRef, sceneRefOfText } from '${app}scriptorium/sermons/board/sceneRef';
export { planScriptoriumImport } from '${app}scriptorium/scriptoriumJson';
export { entryTitle } from '${app}library/libraryKinds';
export { readWork } from '${app}scriptorium/work/workModel';
export { layoutDrawing } from '${app}pages/motion/drawingLayout';
export { Program } from '${app}pages/motion/liveRun';
export { kitProblems } from '${app}pages/motion/scene/kitCheck';
export { SHIPPED_KITS } from '${app}pages/motion/scene/kits';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const X = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
const { BS } = X;

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

/* -- a store in memory (as app-sermon-check.mjs) --------------------------------------------------------------------------- */
function storeOf(libraryId) {
  const list = [];
  const backs = (id) => list.filter((e) => JSON.stringify(e.data).includes(id) && e.id !== id);
  const s = {
    libraryId, revision: 1, loaded: true, areaId: 'area', list,
    all: () => list, own: (id) => list.find((e) => e.id === id), ownByKey: (k) => list.find((e) => e.key === k),
    get: (id) => list.find((e) => e.id === id), byKey: (k) => { const key = k.replace(/^@/, ''); return list.find((e) => e.key === key); },
    ofKind: (k) => list.filter((e) => e.kind === k), backlinks: backs, title: (e) => X.entryTitle(e, s), subscribe: () => () => undefined, openFile: async () => null, texts: () => [],
    put: (inputs) => {
      for (const x of inputs) {
        const was = list.find((e) => e.id === x.id);
        const data = Object.fromEntries(Object.entries(x.data).filter(([, v]) => v !== undefined && v !== ''));
        if (was === undefined) list.push({ id: x.id ?? `n-${list.length}-${libraryId}`, kind: x.kind, ...(x.key === undefined ? {} : { key: x.key }), data, libraryId, updatedAt: '2026-12-01T10:00:00Z' });
        else list[list.indexOf(was)] = { ...was, data };
      }
      s.revision += 1;
      return s;
    }
  };
  return s;
}
const imported = async (file) => {
  const doc = JSON.parse(await readFile(join(process.cwd(), '..', 'templates', 'sermons', file), 'utf8'));
  const store = storeOf(`lib-${file}`);
  const plan = X.planScriptoriumImport(doc, store);
  ok(!('error' in plan), `${file}: the document plans (${plan.error ?? ''})`);
  store.put(plan.drafts);
  return store;
};

const thingsOf = (scene) => scene.doc.world.things;
const byId = (scene) => new Map(thingsOf(scene).map((t) => [t.id, t]));
const POINT_KINDS = new Set(['thought', 'quote', 'example', 'question', 'application', 'block']);
const LINKS = new Set(['returns', 'leads', 'contrasts', 'answers', 'illustrates']);
/** The scene check of the drawing (layout, texts, steps, kit) — the problems of the scene only. */
const sceneProblems = (doc) => {
  const report = X.layoutDrawing(doc, { devices: ['phone', 'desktop'] });
  assert.ok(report.ok !== false || report.error === undefined, report.error ?? '');
  return report.problems.filter((p) => String(p.code).startsWith('scene.'));
};
const show = (list) => list.map((p) => `${p.code} ${p.a ?? ''} ${p.b ?? ''}: ${p.message}`).join('\n  ');

try {
  /* == the kit ============================================================================================================ */
  ok(X.SHIPPED_KITS.sermon?.ref === 'sermon', 'the kit „sermon” is shipped');
  eq(X.kitProblems(X.SHIPPED_KITS.sermon), [], 'the kit „sermon” passes the kit check');

  /* == the owner's case of 7 June ========================================================================================= */
  const store = await imported('tafla-2026-06-07.json');
  const text = store.byKey('kazanie-2026-06-07');
  ok(text !== undefined && text.kind === 'text', 'the sermon of 7 June is there');
  const d1100 = store.list.find((e) => e.kind === 'delivery' && e.data.occasion === 'Msza 11.00');
  const d1230 = store.list.find((e) => e.kind === 'delivery' && e.data.occasion === 'Msza 12.30');
  ok(d1100 !== undefined && d1230 !== undefined, 'both deliveries are there');
  const scene = BS.sermonScene(text, store, { deliveries: [d1100, d1230] });
  const things = thingsOf(scene);
  const points = things.filter((t) => POINT_KINDS.has(t.kind));
  eq(points.length, 17, '17 point things');
  eq(points.map((t) => t.data.point), ['z1', 'z1a', 'z2', 'z2a', 'z3', 'z3a', 'z4', 'z4a', 'z5', 'z5a', 'z6', 'z7', 'z7a', 'z8', 'z9', 'z10', 'z11'], 'the points in plan order');
  const cores = things.filter((t) => t.kind === 'core');
  eq(cores.length, 1, 'one core');
  eq(cores[0].data.role, 'centre', 'the core stands in the middle (role centre)');
  eq(cores[0].levels.near, 'Świętość, która przenika do głębi — a nie pozłota', 'the core says the board’s core');
  const groups = things.filter((t) => t.kind === 'group');
  eq(groups.map((g) => g.text), ['Obraz', 'Świadkowie', 'Słowo', 'Ćwiczenie', 'Decyzja'], 'the five groups in order');
  eq(scene.groups.length, 5, 'scene.groups names them');
  const links = things.filter((t) => LINKS.has(t.kind));
  eq(links.map((l) => [scene.pointOf[l.a], scene.pointOf[l.b], l.kind]), [
    ['z8', 'z1', 'returns'], ['z3a', 'z1', 'returns'], ['z4', 'z5', 'answers'], ['z5', 'z4a', 'illustrates'], ['z7', 'z8', 'leads'], ['z9', 'z3', 'returns']
  ], 'the six links of their kinds');
  eq(things.filter((t) => t.kind === 'in').length, 0, 'no unseen connections (they would eat the world’s limit)');
  eq(things.filter((t) => t.data?.home !== undefined).length, 5 + 17, 'every group stands beside the core, every point beside its group (data.home)');
  eq(byId(scene).get(scene.groups[0]).data.home, scene.thingOf.core, 'a group’s home is the core');
  const groupOfPoint = (p) => scene.pointOf[byId(scene).get(scene.thingOf[p]).data.home];
  eq(['z1', 'z3a', 'z4a', 'z7a', 'z11'].map(groupOfPoint), ['g1', 'g2', 'g3', 'g4', 'g5'], 'points lie on their groups');
  const z4 = byId(scene).get(scene.thingOf.z4);
  eq([z4.levels.far, z4.levels.middle, z4.levels.near, z4.sub], ['', 'Ozeasz', 'Miłości chcę, nie ofiary', 'Oz 6,6'], 'a quotation: icon far, short words, the words near, its reference under it');
  for (const [point, id] of Object.entries(scene.thingOf)) eq(scene.pointOf[id], point, `ids map both ways (${point})`);
  ok(Object.values(scene.thingOf).every((id) => /^[\p{L}_][\p{L}\p{N}_-]{0,31}$/u.test(id)), 'every thing id is an id of a scene');

  /* the ways */
  eq(scene.ways.map((w) => [w.id, w.kind]), [['plan', 'plan'], ['d1', 'delivery'], ['d2', 'delivery']], 'ways: plan and the two deliveries');
  const plan = scene.ways[0];
  eq(plan.points, points.map((t) => t.data.point), 'the plan way goes through the plan');
  const w1100 = scene.ways[1];
  eq(w1100.of, d1100.id, 'the way of 11.00 names its delivery');
  ok(w1100.points.indexOf('z2a') > w1100.points.indexOf('z7a'), '11.00: z2a comes after z7a');
  ok(!w1100.points.includes('z6'), '11.00: z6 is left out');
  eq(w1100.points.length, 16, '11.00: 16 stations');
  const spec1100 = scene.doc.world.ways.find((w) => w.id === 'd1');
  ok(spec1100.faded.includes(scene.thingOf.z6), '11.00: z6 faded');
  eq(spec1100.half.map((id) => scene.pointOf[id]), ['z3a', 'z4', 'z10'], '11.00: what it said briefly at half strength');
  eq(spec1100.labels[scene.thingOf.z2a], '6:23', '11.00: the minute at a station');
  const w1230 = scene.ways[2];
  ok(w1230.points.indexOf('z5') < w1230.points.indexOf('z4'), '12.30: z5 before z4');
  ok(w1230.points.indexOf('z10') < w1230.points.indexOf('z9'), '12.30: z10 before z9');
  eq(w1230.points.length, 17, '12.30: all 17 points');
  eq(BS.wayOf(scene, 'delivery', d1230.id)?.id, 'd2', 'wayOf finds a delivery’s way');
  eq(BS.tonesFor(scene, { z5: 'chosen', z6: 'dim', nope: 'hi' }), { [scene.thingOf.z5]: 'chosen', [scene.thingOf.z6]: 'dim' }, 'tonesFor translates point ids');

  /* the drawing reads, the scene check finds nothing */
  ok(scene.drawing.live?.world?.scene != null, 'the drawing has a scene');
  eq(scene.drawing.live.world.things.length, things.length, 'every thing is read');
  ok((scene.drawing.live.world.scene.ways ?? []).length === 3, 'the ways are read');
  ok(scene.drawing.live.world.scene.zoom !== null && scene.drawing.live.world.scene.zoom !== undefined, 'the zoom levels are read');
  if (verbose) console.log('  zoom', JSON.stringify(scene.doc.world.zoom));
  const problems = sceneProblems(scene.doc);
  if (verbose && problems.length > 0) console.log(`  7 June:\n  ${show(problems)}`);
  eq(problems, [], `the scene check finds nothing on 7 June:\n  ${show(problems)}`);

  /* the layout of the running scene: everything inside the frame, the core in the middle */
  const program = new X.Program(scene.drawing.live, {});
  const sc = program.world.scene;
  sc.frame({ x: 0, y: 0, w: scene.drawing.w, h: scene.drawing.h }, scene.drawing.w / 330);
  program.settle();
  const envOf = (point) => program.world.get(scene.thingOf[point]).env;
  const core = envOf('core');
  ok(Math.abs(core.x - scene.drawing.w / 2) < 1 && Math.abs(core.y - scene.drawing.h / 2) < 1, 'the core stands in the middle');
  for (const t of program.world.ordered().filter((x) => x.ends === null)) {
    const [w, h] = sc.sizeOf(t);
    const x = Number(t.env.x);
    const y = Number(t.env.y);
    ok(x - w / 2 >= -0.5 && y - h / 2 >= -0.5 && x + w / 2 <= scene.drawing.w + 0.5 && y + h / 2 <= scene.drawing.h + 0.5, `${t.id} stands inside the frame`);
  }

  /* pins: the host's win over the board's, and the layout keeps them */
  const withBoardPin = { ...text, data: { ...text.data, board: { ...text.data.board, pins: { z5: { x: 300, y: 300 }, z9: { x: 1400, y: 820 } } } } };
  const pinned = BS.sermonScene(withBoardPin, store, { deliveries: [d1100, d1230], pins: { z5: { x: 220, y: 180 } } });
  const z5 = byId(pinned).get(pinned.thingOf.z5);
  eq([z5.x, z5.y], [220, 180], 'the host’s pin wins');
  const z9 = byId(pinned).get(pinned.thingOf.z9);
  eq([z9.x, z9.y], [1400, 820], 'the board’s pin stays where the host gives none');
  const p2 = new X.Program(pinned.drawing.live, {});
  p2.world.scene.frame({ x: 0, y: 0, w: pinned.drawing.w, h: pinned.drawing.h }, pinned.drawing.w / 330);
  p2.settle();
  const z5env = p2.world.get(pinned.thingOf.z5).env;
  eq([z5env.x, z5env.y], [220, 180], 'the layout leaves the pinned point where it is');
  ok(pinned.identity !== scene.identity, 'a pin changes the identity');
  eq(BS.sermonScene(text, store, { deliveries: [d1100, d1230] }).identity, scene.identity, 'the same sermon gives the same identity');

  /* author mode: things may be dragged; readers only look */
  eq(BS.sermonScene(text, store, { author: true }).doc.world.allow.drag, true, 'the author may move things');
  eq(scene.doc.world.allow.drag, false, 'readers may not');

  /* the notes „Do poprawki” as things beside their points */
  const noteThings = (sc) => thingsOf(sc).filter((t) => t.kind === 'note' || t.kind === 'unsaid');
  eq(noteThings(BS.sermonScene(text, store, { notes: 'all' })).length, 0, 'a reader sees no private note');
  const noted = BS.sermonScene(text, store, { notes: 'open', deliveries: [d1100, d1230], author: true });
  eq(noteThings(noted).length, 7, 'the author: seven open notes as things');
  const oneOpen = { ...text, data: { ...text.data, improve: text.data.improve.map((n, i) => (i === 0 ? { ...n, public: 'yes' } : n)) } };
  eq(noteThings(BS.sermonScene(oneOpen, store, { notes: 'all' })).map((t) => t.data.note), [text.data.improve[0].id], 'a reader sees the public note only');
  eq(byId(noted).get(noted.thingOf[`note:${text.data.improve[0].id}`]).data.home, noted.thingOf[text.data.improve[0].point], 'a note stands beside its point');
  eq(thingsOf(noted).find((t) => t.data?.note === 'i3').kind, 'unsaid', 'the note „unsaid” is a ghost');
  const notedProblems = sceneProblems(noted.doc);
  eq(notedProblems, [], `the scene check finds nothing with notes:\n  ${show(notedProblems)}`);

  /* a sermon without a board */
  const { board: _b, ...bare } = text.data;
  const plain = BS.sermonScene({ ...text, data: bare }, store, { deliveries: [d1100] });
  const pt = thingsOf(plain);
  eq(pt.filter((t) => t.kind === 'group').map((g) => g.data.point), ['z1', 'z2', 'z3', 'z4', 'z5', 'z6', 'z7', 'z8', 'z9', 'z10', 'z11'], 'no board: the points of depth 0 are islands');
  eq(pt.filter((t) => POINT_KINDS.has(t.kind)).map((t) => t.data.point), ['z1a', 'z2a', 'z3a', 'z4a', 'z5a', 'z7a'], 'no board: the deeper points on them');
  eq(Object.keys(plain.thingOf).filter((k) => k !== 'core').length, 17, 'no board: every point has a thing');
  eq(plain.ways.map((w) => w.id), ['plan', 'd1'], 'no board: the plan and the delivery');
  eq(plain.ways[0].points.length, 17, 'no board: the plan goes through all 17');
  const plainProblems = sceneProblems(plain.doc);
  eq(plainProblems, [], `the scene check finds nothing without a board:\n  ${show(plainProblems)}`);

  /* the article: the order of the {point=…} markers in the body; own ways */
  const withBody = { ...text, data: { ...text.data, body: '{point=z1} Kielich.\n\nDalej o kielichu.\n\n{point=z3} Świadkowie.\n\n{point=z1} Znowu kielich.\n\n{point=z11} Z czego jestem?', board: { ...text.data.board, ways: [{ id: 'krotko', name: 'Krótko', points: ['z1', 'z4', 'z11', 'nope'] }] } } };
  const art = BS.sermonScene(withBody, store, { deliveries: [] });
  eq(art.ways.map((w) => [w.id, w.kind, w.points]), [['plan', 'plan', plan.points], ['article', 'article', ['z1', 'z3', 'z11']], ['own_krotko', 'own', ['z1', 'z4', 'z11']]], 'the article’s order and an own way');

  /* a reference */
  const ref = X.readSceneRef({ scene: { sermon: '@kazanie-2026-06-07', library: 'lib-x', ways: ['plan', 'd1', 'd2'], play: 'd1', notes: 'open' } });
  eq(ref, { kind: 'sermon', ref: '@kazanie-2026-06-07', library: 'lib-x', ways: ['plan', 'd1'], play: 'd1', notes: 'open' }, 'a reference reads (at most two ways)');
  eq(X.readSceneRef({ scene: {} }), null, 'an empty reference is none');
  eq(X.sceneRefOfText(JSON.stringify({ scene: { structure: '@roraty-2026' } }))?.kind, 'structure', 'a reference in a drawing’s text');
  eq(X.sceneRefOfText('{"size":[10,10]}'), null, 'a drawing is no reference');
  const viaRef = X.sceneOfRef(ref, store);
  ok(viaRef !== null && thingsOf(viaRef).some((t) => t.kind === 'core'), 'the reference makes the board');
  eq(noteThings(viaRef), [], 'a reference never shows private notes');
  eq(X.sceneOfRef({ ...ref, ref: '@nope' }, store), null, 'a reference to nothing gives nothing');
  eq(X.sceneOfRef({ ...ref, ref: text.id }, store)?.identity, viaRef.identity, 'by id as by key');

  /* == big plans: the world's limit (120 things, connections included) ======================================================= */
  for (const n of [60, 100]) {
    const ids = Array.from({ length: n }, (_, i) => `p${i + 1}`);
    const big = { ...text, data: {
      ...text.data, body: '', improve: [],
      plan: ids.map((id, i) => ({ id, text: `Punkt numer ${i + 1} tej próby`, short: `Punkt ${i + 1}` })),
      board: { core: 'Rdzeń próby', groups: Array.from({ length: 6 }, (_, g) => ({ id: `g${g + 1}`, title: `Grupa ${g + 1}`, points: ids.filter((_, i) => i % 6 === g) })),
        links: ids.slice(1).filter((_, i) => i % 3 === 0).map((id, i) => ({ id: `l${i}`, from: id, to: ids[0], kind: 'leads' })),
        ways: [{ id: 'all', name: 'Wszystko', points: [...ids].reverse() }] }
    } };
    const sc = BS.sermonScene(big, store, { deliveries: [] });
    const all = thingsOf(sc);
    const cards = all.filter((t) => t.a === undefined);
    const lk = all.filter((t) => t.a !== undefined);
    ok(all.length <= 120, `${n} points: within the world's limit (${all.length})`);
    eq(cards.filter((t) => t.kind === 'thought').length, n, `${n} points: every point is a card`);
    eq(sc.drawing.live.world.things.length, all.length, `${n} points: the world reads every thing`);
    ok(lk.every((l) => cards.some((c) => c.id === l.a) && cards.some((c) => c.id === l.b)), `${n} points: no connection to a card that is not there`);
    eq(lk.length, Math.min(big.data.board.links.length, 120 - cards.length), `${n} points: the connections fill what is left`);
    for (const w of sc.ways) {
      const drawn = sc.doc.world.ways.find((x) => x.id === w.id);
      eq(drawn.points.length, w.points.length, `${n} points: way ${w.id} has as many stations drawn as for the host`);
      eq(drawn.points, w.points.map((p) => sc.thingOf[p]), `${n} points: way ${w.id} step for step`);
    }
    eq(sc.ways.map((w) => [w.id, w.points.length]), [['plan', n], ['own_all', n]], `${n} points: plan and own way through all`);
    const bigProblems = sceneProblems(sc.doc);
    eq(bigProblems, [], `${n} points: the scene check finds nothing (words ${sc.doc.world.zoom.words}):\n  ${show(bigProblems)}`);
    const prog = new X.Program(sc.drawing.live, {});
    prog.world.scene.frame({ x: 0, y: 0, w: sc.drawing.w, h: sc.drawing.h }, sc.drawing.w / 330);
    prog.settle();
    const c = prog.world.get(sc.thingOf.core).env;
    ok(Math.abs(c.x - sc.drawing.w / 2) < 1 && Math.abs(c.y - sc.drawing.h / 2) < 1, `${n} points: the core still stands in the middle`);
    if (verbose) console.log(`  ${n} points: ${cards.length} cards, ${lk.length} connections, words ${sc.doc.world.zoom.words}; problems: ${sceneProblems(sc.doc).map((p) => p.code).join(', ') || 'none'}`);
  }

  /* == the C56 templates ================================================================================================== */
  const drogaStore = await imported('droga.json');
  const meditation = drogaStore.byKey('rozwazanie-2026-04-03');
  const small = BS.sermonScene(meditation, drogaStore);
  eq(thingsOf(small).filter((t) => POINT_KINDS.has(t.kind) || t.kind === 'group').length, 3, 'droga: a meditation of three points');
  const smallProblems = sceneProblems(small.doc);
  eq(smallProblems, [], `droga: the scene check finds nothing:\n  ${show(smallProblems)}`);
  const sunday = (await imported('niedziela.json'));
  const noPlan = BS.sermonScene(sunday.list.find((e) => e.kind === 'text'), sunday);
  eq(thingsOf(noPlan).map((t) => t.kind), ['core'], 'niedziela: a sermon without a plan is its core');
  eq(sceneProblems(noPlan.doc), [], 'niedziela: no problem');
  const roraty = await imported('roraty.json');
  const project = roraty.list.find((e) => e.kind === 'project');
  const model = X.readWork(project, roraty);
  const struct = BS.structureScene(model, roraty);
  const sThings = thingsOf(struct);
  ok(sThings.filter((t) => t.kind === 'group').length === model.roots.length && model.roots.length >= 10, `roraty: one island per day (${model.roots.length})`);
  eq(struct.ways.map((w) => w.kind), ['order'], 'roraty: one way in order');
  const structProblems = sceneProblems(struct.doc);
  eq(structProblems, [], `roraty: the scene check finds nothing:\n  ${show(structProblems)}`);
  ok(X.sceneOfRef(X.readSceneRef({ scene: { structure: '@roraty-2026' } }), roraty) !== null, 'roraty: a reference to the structure');

  console.log(`app-sermon-scene-check: ${checks} checks passed`);
} finally {
  await rm(workspace, { recursive: true, force: true });
}
