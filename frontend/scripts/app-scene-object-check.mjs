/**
 * A SCENE AS AN OBJECT OF THE WORKBENCH (2026-12-22, order WB-SCENE, `pages/motion/bench/objects/sceneObject.ts`) — pure, without a
 * browser. The blinker of the fixture (the fifth question: four empty places), with one wire of a place taken away so that the learner
 * connects it again:
 *
 *   1. what the object is: its steps, what stands at an address (`kindsAt`), its stock, its link kinds, its layers
 *   2. a resistor out of the box into a place, set to 18 kΩ (a value between two of the box snaps to the nearer), the second one with
 *      its value given, two capacitors of 47 µF, the wire connected — then run as the task runs: the goal line "blinks about once a
 *      second" does NOT hold before the wire and holds after it (the line compiled by the object, looking back over the run)
 *   3. undo as the bench does it: snapshot before, load it back, load the later one again
 *   4. parts into a group and out of it, a part given to another group, the group functions of a goal line
 *   5. the options of a resistor read from the data (its box value, a note, back into the box), with and without the bench's kits
 *   6. properties in the inspector's words, find by expression and by words, a note, turning, back into the box, renew, run
 *   7. old stored benches: a plain WorldShot and the old `{ sign, shot }` load; the object's own snapshot keeps groups and notes
 *
 *   node scripts/app-scene-object-check.mjs
 */

import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-scene-object-'));
const entry = join(workspace, 'entry.tsx');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { drawingOf } from '${app}pages/motion/drawing';
export { sceneObject, SCENE_TOOL, valueTool } from '${app}pages/motion/bench/objects/sceneObject';
export { readBenchKits } from '${app}pages/motion/bench/benchKits';
export { original } from '${app}pages/motion/bench/originals';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});

globalThis.BroadcastChannel = undefined;
let passed = 0;
const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };
const truthy = (v) => (typeof v === 'number' ? v !== 0 && !Number.isNaN(v) : typeof v === 'string' ? v !== '' : Array.isArray(v) ? v.length > 0 : false);

try {
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  const blinker = JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/scenes/blinker.json'), 'utf8'));
  const q = blinker.questions[4];
  const task = q.sceneTask;
  /* the synthetic variant: the wire to the base of T1 is gone, and the learner may connect */
  const drawingRaw = JSON.parse(JSON.stringify(q.drawing));
  drawingRaw.world.things = drawingRaw.world.things.filter((t) => t.id !== 'w14');
  drawingRaw.world.allow = { ...drawingRaw.world.allow, connect: true };
  const drawing = m.drawingOf(drawingRaw);
  assert.ok(drawing?.live?.world?.scene, 'the variant is a scene');
  const make = (extra = {}) => m.sceneObject({ id: 'scene', name: 'Migacz', drawing, ...extra });
  const A = (at) => ({ object: 'scene', at });
  const o = make();
  assert.ok(o !== null, 'a scene object');

  /* -- 1. what it is ---------------------------------------------------------------------------------------------------- */
  for (const s of ['insert', 'connect', 'set', 'move', 'remove', 'renew', 'write', 'run', 'mark', 'find', 'show']) assert.ok(o.steps.has(s), `step ${s}`);
  assert.equal(o.runs, true);
  assert.deepEqual([...o.kindsAt(A({ part: 's1' }))], ['socket', 'part', 'place']);
  assert.deepEqual([...o.kindsAt(A({ part: 's1', port: 'b' }))], ['port']);
  assert.deepEqual([...o.kindsAt(A({ link: 'w21' }))], ['wire', 'link']);
  assert.deepEqual([...o.kindsAt(A({ point: [100, 100] }))], ['place', 'point']);
  const stock = o.stock();
  assert.equal(stock[0].id, 'part:0');
  assert.equal(stock[1].id, 'part:1');
  assert.ok(stock[0].label.length > 0 && stock[0].left === null, 'the box of parts has no limit here');
  assert.deepEqual(o.linkKinds().map((k) => k.id), ['wire']);
  const layerIds = o.layers().map((l) => l.id);
  assert.ok(layerIds.includes('readouts') && layerIds.includes('scopes') && layerIds.includes('rc1.through'), `layers: ${layerIds.join(' ')}`);
  ok('the object: steps, kinds at addresses, stock, link kinds, layers (readouts, scopes, a measurement of a part)');

  /* -- 2. built with the steps of tools, then run as the task runs ------------------------------------------------------- */
  const goalBefore = o.line(task.goal);
  assert.ok(goalBefore !== null, 'the goal compiles');
  assert.equal(o.perform({ insert: 'what', at: 'p' }, { what: 'part:0', p: [A({ part: 's1' })] }), true, 'a resistor into the first place');
  const r1 = o.lastMade();
  assert.ok(r1 !== null && typeof r1.at.part === 'string');
  const r1id = r1.at.part;
  assert.equal(o.program.world.get(r1id).place?.id, 's1');
  assert.equal(o.perform({ set: { 'a.R': 'v' } }, { a: [r1], v: 18000 }), true, '18 kΩ');
  assert.equal(o.program.world.get(r1id).env.R, 18000);
  assert.equal(o.perform({ set: { 'a.R': 'v' } }, { a: [r1], v: '18400' }), true, 'between two values of the box: the nearer one (which it already has)');
  assert.equal(o.program.world.get(r1id).env.R, 18000);
  assert.deepEqual(o.properties(r1)[0].value.replace(/\s/g, ' '), '18 kΩ');
  /* a place that is no place */
  assert.equal(o.perform({ insert: 'what', at: 'p' }, { what: 'part:0', p: [A({ part: 'rc1' })] }), false, 'not into a part that is no place');
  /* onto a free point: only a part that is laid freely (the kit's `drag`); taken back into the box again */
  const free = o.program.world.kinds.get('resistor').spec.scene?.drag === true;
  assert.equal(o.perform({ insert: 'what', at: 'p' }, { what: 'part:0', p: [A({ point: [330, 260] })] }), free, 'onto a point as the kit says');
  if (free) assert.equal(o.perform({ remove: 'a' }, { a: [o.lastMade()] }), true, 'and back into the box');
  /* into a full place: the part there goes back into the box, as when one drags onto it — and undo brings it back */
  const swap = JSON.parse(JSON.stringify(o.snapshot()));
  assert.equal(o.perform({ insert: 'what', at: 'p' }, { what: 'part:0', value: 10000, p: [A({ part: 's1' })] }), true, 'into a full place');
  assert.equal(o.program.world.get(r1id), undefined, 'the one there went back into the box');
  o.load(swap);
  assert.equal(o.program.world.get(r1id)?.env.R, 18000, 'undo brings it back');
  assert.equal(o.perform({ insert: 'what', at: 'p' }, { what: 'part:0', value: 18000, p: [A({ part: 's2' })] }), true);
  assert.equal(o.program.world.get(o.lastMade().at.part).env.R, 18000, 'the value chosen with the part');
  assert.equal(o.perform({ insert: 'what', at: 'p' }, { what: 'part:1', value: 47, p: [A({ part: 's3' })] }), true);
  assert.equal(o.perform({ insert: 'what', at: 'p' }, { what: 'part:1', value: 47, p: [A({ part: 's4' })] }), true);
  const run = () => { const line = o.line(task.goal); o.program.runFor(task.run, task.after); return line.run(); };
  assert.equal(truthy(run()), false, 'without the wire it does not blink');
  const before = JSON.parse(JSON.stringify(o.snapshot()));
  assert.equal(o.perform({ connect: ['a', 'b'], as: 'k' }, { a: [A({ part: 'b1', port: 'p' })], b: [A({ part: 't1', port: 'b' })], k: 'wire' }), true, 'the wire connected');
  assert.equal(o.perform({ connect: ['a', 'b'], as: 'k' }, { a: [A({ part: 't1', port: 'b' })], b: [A({ part: 't1', port: 'b' })], k: 'wire' }), false, 'not a terminal to itself');
  const after = JSON.parse(JSON.stringify(o.snapshot()));
  assert.equal(truthy(run()), true, 'the goal line holds after the run');
  ok('built by steps: insert at a place, set 18 kΩ (snapping to the box), capacitors, connect — the goal "blinks about once a second" holds only with the wire');

  /* -- 3. undo as the bench does it -------------------------------------------------------------------------------------- */
  const wires = () => o.program.world.ordered().filter((t) => t.ends !== null && ((t.ends[0] === 'b1.p' && t.ends[1] === 't1.b') || (t.ends[1] === 'b1.p' && t.ends[0] === 't1.b'))).length;
  assert.equal(wires(), 1);
  o.load(before);
  assert.equal(wires(), 0, 'undo: the wire is gone');
  assert.equal(o.program.world.ordered().filter((t) => t.kind.spec.name === 'resistor' && t.place !== null).length, 2, 'undo keeps what came before');
  assert.equal(truthy(run()), false);
  o.load(after);
  assert.equal(wires(), 1, 'redo: the wire is back');
  assert.equal(truthy(run()), true);
  ok('undo and redo through snapshot/load; the run judges the state it finds');

  /* -- 4. groups ---------------------------------------------------------------------------------------------------------- */
  const r2 = A({ part: o.program.world.ordered().find((t) => t.place?.id === 's2').id });
  assert.equal(o.perform({ mark: 'a', in: 'g' }, { a: [r1, r2], g: 'g1' }), true);
  assert.deepEqual(o.members().map((x) => `${x.group}:${x.at.at.part}`).sort(), [`g1:${r1id}`, `g1:${r2.at.part}`].sort());
  assert.deepEqual([...o.kindsAt(A({ part: r1id, group: 'g1' }))], ['mark']);
  const groups = [{ id: 'g1', kind: 'bench-base#group', name: 'Bazy', color: 'v1', letter: 'B' }, { id: 'g2', kind: 'bench-base#group', name: 'Inne', color: 'v2', letter: 'I' }];
  o.env({ groups, members: o.members() });
  assert.equal(o.line('memberCount("Bazy")').run(), 2, 'a goal line counts a group by its name');
  assert.equal(o.line(`inGroup("${r1id}", "g1")`).run(), 1);
  /* a mark stays where it is: `mark` puts its part into another group too (KITS: `give` failed on scenes while `mark` moved it) */
  assert.equal(o.perform({ mark: 'a', in: 'g' }, { a: [A({ part: r1id, group: 'g1' })], g: 'g2' }), true, 'a mark into another group too');
  assert.deepEqual(o.members().filter((x) => x.at.at.part === r1id).map((x) => x.group).sort(), ['g1', 'g2'], 'the mark stays where it was');
  assert.equal(o.perform({ remove: 'a' }, { a: [A({ part: r1id, group: 'g2' })] }), true);
  /* the kit's own `give` (mark there, then remove the old mark), step by step as the runner does it: every step succeeds */
  const give = m.readBenchKits({ kits: ['bench-scene'], lookup: m.original, scenes: [m.original('electronics')] }).tools.get('bench-base#give');
  assert.ok(give !== undefined && give.do.length === 2 && 'mark' in give.do[0] && 'remove' in give.do[1], `bench-base#give: ${JSON.stringify(give?.do)}`);
  for (const step of give.do) assert.equal(o.perform(step, { a: [A({ part: r1id, group: 'g1' })], [give.do[0].in]: 'g2' }), true, `give: ${JSON.stringify(step)}`);
  assert.deepEqual(o.members().filter((x) => x.at.at.part === r1id).map((x) => x.group), ['g2'], 'given to another group');
  assert.equal(o.perform({ mark: 'a', in: 'who' }, { a: [A({ part: r1id, group: 'g2' })], who: 'g2' }), false, 'into its own group: nothing to do (the tool stops, the mark stays)');
  assert.deepEqual(o.members().filter((x) => x.at.at.part === r1id).map((x) => x.group), ['g2']);
  assert.equal(o.perform({ remove: 'a' }, { a: [A({ part: r1id, group: 'g2' })] }), true, 'out of the group');
  assert.equal(o.members().some((x) => x.at.at.part === r1id), false);
  assert.ok(o.program.world.get(r1id) !== undefined, 'the part itself stays');
  assert.equal(o.perform({ mark: 'a', in: 'g', fields: { why: '"baza"' } }, { a: [r1], g: 'g1' }), true, 'a mark with a field');
  assert.deepEqual(o.members().find((x) => x.at.at.part === r1id)?.fields, { why: 'baza' });
  ok('parts into a group and out; a mark stays where it is, the kit\'s give moves it, into its own group nothing; group functions in a goal line, a field of a mark');

  /* -- 5. options from the data ------------------------------------------------------------------------------------------- */
  const opts = o.options(r1);
  assert.equal(opts[0], m.valueTool('resistor', 'R'), `first the value out of the box: ${opts.join(' ')}`);
  assert.ok(opts.includes(m.SCENE_TOOL.note) && opts.includes(m.SCENE_TOOL.toBox), opts.join(' '));
  assert.ok(!opts.some((x) => x.endsWith('#value.resistor.x')), 'a position is no value to set');
  const valueTool = o.tools().find((t) => t.id === m.valueTool('resistor', 'R'));
  assert.ok(valueTool !== undefined && Array.isArray(valueTool.ask[0].choose) && valueTool.ask[0].choose.some((c) => c.id === '18000'), 'the value tool chooses among the values of the box');
  assert.deepEqual(valueTool.do, [{ set: { 'a.R': 'v' } }]);
  assert.deepEqual([...o.options(A({ link: 'w21' }))], [m.SCENE_TOOL.note], 'a locked wire: only a note');
  /* the bench's kits: options written for a kind win; a name is the kits' own lasting name */
  const kits = { tools: new Map([['bench-scene#turn', {}], ['bench-base#noteOn', {}], ['mykit#value.resistor.R', {}]]), options: new Map([['capacitor', ['bench-base#noteOn']]]) };
  const k = make({ kits, start: after });
  const kr = A({ part: k.program.world.ordered().find((t) => t.place?.id === 's1').id });
  const kc = A({ part: k.program.world.ordered().find((t) => t.place?.id === 's3').id });
  assert.equal(k.options(kr)[0], 'mykit#value.resistor.R', 'the value tool by the kits\' name');
  assert.deepEqual([...k.options(kc)], [m.valueTool('capacitor', 'C'), 'bench-base#noteOn'], 'the options written for a kind, after the value it was chosen with out of the box');
  /* the bench's own kits as KITS reads them (bench-scene over the electronics kit): every option is a tool there, or this object's own */
  const real = m.readBenchKits({ kits: ['bench-scene'], lookup: m.original, scenes: [m.original('electronics')] });
  const rk = make({ kits: real, start: after });
  const rr = A({ part: rk.program.world.ordered().find((t) => t.place?.id === 's1').id });
  const own = new Set(rk.tools().map((t) => t.id));
  const named = rk.options(rr);
  assert.equal(named[0], m.valueTool('resistor', 'R'));
  for (const n of named) assert.ok(real.tools.has(n) || own.has(n), `${n}: a tool of the kits or of the object`);
  assert.ok(named.includes('bench-scene#toBox') && named.includes('bench-base#noteOn'), named.join(' '));
  ok('options of a resistor from data (box value, note, back into the box); the kits\' options and names win');

  /* -- 6. properties, find, note, turn, box, renew, run ------------------------------------------------------------------ */
  const props = o.properties(r1);
  assert.ok(props[0].label.length > 0 && props.some((p) => p.label === 'R' || /R/.test(p.label)), JSON.stringify(props));
  const found = o.find('it.kind == "resistor" && it.R > 1000').map((a) => a.at.part).sort();
  assert.deepEqual(found, [r1id, r2.at.part].sort(), 'find by an expression over it');
  assert.ok(o.find('Rb1').some((a) => a.at.part === 's1'), 'find by words');
  assert.equal(o.find('it.kind == "nothing"').length, 0);
  /* "1" is every place (the contract; KITS found 1 of 2 where the words matched), and a query may read the tool's names */
  const every = o.find('1').map((a) => a.at.part ?? a.at.link);
  assert.deepEqual(every, o.program.world.ordered().filter((t) => !t.tray).map((t) => t.id), '"1" finds every place');
  assert.ok(every.includes(r1id) && every.includes(r2.at.part) && every.length > 10);
  assert.deepEqual(o.find('it.kind == a.kind && it.R == a.R', { a: [r1] }).map((a) => a.at.part).sort(), found, 'a query reads the tool\'s names (a)');
  assert.equal(o.perform({ write: 'a', text: 'text' }, { a: [r1], text: 'zmierzyć' }), true);
  assert.ok(o.properties(r1).some((p) => p.value === 'zmierzyć'), 'the note stands in the properties');
  assert.equal(o.line(`noteOf("${r1id}")`).run(), 'zmierzyć');
  const turnable = o.program.world.canTurn(o.program.world.get(r1id));
  assert.equal(o.perform({ set: { 'a.rot': '(a.rot + 90) % 360' } }, { a: [r1] }), turnable, 'turning as far as the part may turn');
  assert.equal(o.perform({ run: 'start' }, {}), true);
  assert.ok(o.program.status === 'running' || o.program.sleeping);
  assert.equal(o.running(), true, 'the bench sees it run');
  assert.equal(o.perform({ run: 'pause' }, {}), true);
  assert.notEqual(o.program.status, 'running');
  assert.equal(o.running(), false, 'the bench sees it stand');
  const kept = JSON.parse(JSON.stringify(o.snapshot()));
  assert.equal(o.perform({ remove: 'a' }, { a: [r2] }), true, 'back into the box');
  assert.equal(o.program.world.get(r2.at.part), undefined);
  assert.equal(o.members().some((x) => x.at.at.part === r2.at.part), false, 'its marks go with it');
  assert.equal(o.perform({ renew: 'a' }, { a: [r1] }), true, 'renewed');
  ok('properties, find ("1" every place, an expression over it and the tool\'s names, words), a note, turning, run and pause, back into the box (its marks go), renew');

  /* -- 7. stored benches -------------------------------------------------------------------------------------------------- */
  const fresh = make({ start: kept });
  assert.equal(fresh.program.world.get(r1id)?.env.R, 18000, 'its own snapshot');
  assert.ok(fresh.members().some((x) => x.at.at.part === r1id), 'with the groups');
  assert.equal(fresh.line(`noteOf("${r1id}")`).run(), 'zmierzyć', 'with the notes');
  const plain = { things: kept.things };
  const old1 = make({ start: plain });
  assert.equal(old1.program.world.get(r1id)?.env.R, 18000, 'an old WorldShot');
  assert.equal(old1.members().length, 0);
  const old2 = make({ start: { sign: 'blinker', shot: plain } });
  assert.equal(old2.program.world.get(r1id)?.env.R, 18000, 'an old { sign, shot }');
  const nothing = make({ start: { what: 'else' } });
  assert.equal(nothing.program.world.ordered().filter((t) => t.kind.spec.name === 'resistor' && t.place !== null).length, 0, 'something unreadable: the scene as written');
  ok('old stored benches load (WorldShot, { sign, shot }); its own snapshot keeps groups and notes; nonsense gives the scene as written');

  /* -- 8. where a thing of the stock can be laid (WB-SCENE-15): named by the object, never built outside ------------------- */
  {
    /* the blinker: a part into the free places (its four take any part), and onto a free point only when its kind may lie freely */
    const b = make();
    const placesOf = (stockId) => b.insertPlaces(stockId).map((x) => x.at.part ?? 'point');
    const lies = (kind) => b.program.world.kinds.get(kind)?.spec.scene?.drag === true;
    assert.deepEqual(placesOf('part:0'), ['s1', 's2', 's3', 's4', ...(lies('resistor') ? ['point'] : [])], 'the places of a resistor');
    assert.deepEqual(placesOf('part:1'), ['s1', 's2', 's3', 's4', ...(lies('capacitor') ? ['point'] : [])], 'the places of a capacitor');
    assert.equal(b.perform({ insert: 'w', at: 'p' }, { w: 'part:0', value: 18000, p: [b.insertPlaces('part:0')[0]] }), true, 'laid at the first place named');
    assert.deepEqual(placesOf('part:0').filter((x) => x !== 'point'), ['s2', 's3', 's4'], 'that place is taken now');
    for (const x of b.insertPlaces('part:1')) { const c = make(); assert.equal(c.perform({ insert: 'w', at: 'p' }, { w: 'part:1', value: 47, p: [x] }), true, `a capacitor at ${JSON.stringify(x.at)}`); }
    assert.equal(b.insertPlaces('part:9').length, 0, 'nothing for what is not in the box');
    /* the cell: six name cards on six blank callouts — every card has a place, laying fills one, the last card finds the last blank */
    const cellDoc = JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/scenes/cell.json'), 'utf8'));
    const cell = m.sceneObject({ id: 'cell', name: 'Komórka', drawing: m.drawingOf(cellDoc.questions[1].drawing) });
    const cards = cell.stock().filter((s) => s.id.startsWith('card:'));
    assert.equal(cards.length, 6, cards.map((c) => c.id).join(' '));
    assert.equal(cell.find('1').some((a) => 'slot' in a.at), false, '"1" stays the things of the scene');
    for (const [i, c] of cards.entries()) {
      const places = cell.insertPlaces(c.id);
      assert.equal(places.length, 6 - i, `${c.id}: the empty blanks (${places.length})`);
      assert.ok(places.every((p) => typeof p.at.slot === 'string' && cell.kindsAt(p).includes('slot')));
      assert.equal(cell.perform({ insert: 'w', at: 'p' }, { w: c.id, p: [places[0]] }), true, `${c.id} on a blank`);
    }
    assert.equal(cell.stock().filter((s) => s.id.startsWith('card:')).length, 0, 'every card laid');
    /* one blank emptied again: a card finds just that one */
    const full = Object.keys(cell.snapshot().cards ?? {});
    assert.equal(full.length, 6);
    assert.equal(cell.perform({ remove: 'a' }, { a: [{ object: 'cell', at: { slot: full[0] } }] }), true);
    assert.deepEqual(cell.insertPlaces(cards[0].id).map((p) => p.at.slot), [full[0]], 'the one blank left empty');
    /* a free scene (the gifts on a board): what lies in its box goes onto one free point, and lies there */
    const giftsDoc = JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/scenes/gifts.json'), 'utf8'));
    const gifts = m.sceneObject({ id: 'gifts', name: 'Prezenty', drawing: m.drawingOf(giftsDoc.questions[0].drawing) });
    const tray = gifts.stock().find((s) => s.id.startsWith('tray:'));
    assert.ok(tray !== undefined, gifts.stock().map((s) => s.id).join(' '));
    const spot = gifts.insertPlaces(tray.id);
    assert.ok(spot.length >= 1 && Array.isArray(spot.at(-1).at.point), JSON.stringify(spot));
    assert.equal(gifts.perform({ insert: 'w', at: 'p' }, { w: tray.id, p: [spot.at(-1)] }), true, 'a thing of the box laid on the free point');
    assert.equal(gifts.program.world.get(tray.id.slice(5))?.tray, false, 'out of the box');
    ok('where a thing of the stock can be laid: a part\'s free places, every name card\'s blanks (the cell, six cards), a free point for a thing of the box');
  }

  /* -- 9. a kit that changed (WB-SCENE-16): nothing stored is lost; a scene stored empty stays empty ------------------------ */
  {
    /* the learner's work with the kit of today: a resistor, and a capacitor in a group with a note */
    const w = make();
    assert.equal(w.perform({ insert: 'w', at: 'p' }, { w: 'part:0', value: 18000, p: [A({ part: 's1' })] }), true);
    assert.equal(w.perform({ insert: 'w', at: 'p' }, { w: 'part:1', value: 47, p: [A({ part: 's3' })] }), true);
    const cap = w.lastMade();
    assert.equal(w.perform({ mark: 'a', in: 'g' }, { a: [cap], g: 'g1' }), true);
    assert.equal(w.perform({ write: 'a', text: 't' }, { a: [cap], t: 'sprawdzić' }), true);
    assert.equal(w.perform({ connect: ['a', 'b'] }, { a: [A({ part: cap.at.part, port: 'plus' })], b: [A({ part: 'b1', port: 'p' })] }), true, 'a wire of its own to the capacitor');
    const wire = w.program.world.ordered().find((t) => t.ends !== null && t.ends.some((x) => x.startsWith(`${cap.at.part}.`)));
    assert.ok(wire !== undefined);
    const stored = JSON.parse(JSON.stringify(w.snapshot()));
    const capShot = stored.things.find((t) => t.id === cap.at.part);
    assert.ok(capShot !== undefined && capShot.kind === 'capacitor');
    /* a later version of the kit without the capacitor: it cannot be shown — loaded, worked on, saved */
    const kitDoc = JSON.parse(await readFile(join(process.cwd(), 'src/app/pages/motion/scene/kits/electronics.json'), 'utf8'));
    const without = JSON.parse(JSON.stringify(drawingRaw));
    without.world.kits = [{ ...kitDoc, ref: 'electronics', kinds: kitDoc.kinds.filter((k) => k.name !== 'capacitor') }];
    const v2 = m.sceneObject({ id: 'scene', name: 'Migacz', drawing: m.drawingOf(without) });
    assert.equal(v2.program.world.kinds.has('capacitor'), false, 'the kit of tomorrow has no capacitor');
    v2.load(stored);
    assert.equal(v2.program.world.get(cap.at.part), undefined, 'the capacitor cannot be shown');
    assert.equal(v2.program.world.get(wire.id), undefined, 'nor the wire to it');
    const rv = v2.program.world.ordered().find((t) => t.place?.id === 's1');
    assert.ok(rv !== undefined, 'the resistor can');
    assert.equal(v2.members().some((x) => x.at.at.part === cap.at.part), false, 'its group is not on the bench');
    assert.equal(v2.perform({ set: { 'a.R': '22000' } }, { a: [A({ part: rv.id })] }), true, 'the learner goes on working');
    const saved = JSON.parse(JSON.stringify(v2.snapshot()));
    assert.deepEqual(saved.things.find((t) => t.id === cap.at.part), capShot, 'the capacitor is written back as it came');
    assert.deepEqual(saved.things.find((t) => t.id === wire.id), stored.things.find((t) => t.id === wire.id), 'and the wire to it');
    assert.ok(saved.members?.some((x) => x.part === cap.at.part && x.group === 'g1') && saved.notes?.[cap.at.part] === 'sprawdzić', 'with its group and its note');
    const again = m.sceneObject({ id: 'scene', name: 'Migacz', drawing: m.drawingOf(without), start: saved });
    assert.deepEqual(JSON.parse(JSON.stringify(again.snapshot())).things.find((t) => t.id === cap.at.part), capShot, 'and again after one more load');
    /* the kit as it was: the capacitor is back in its place, in its group, with its note — and the change made meanwhile stays */
    const v3 = make();
    v3.load(saved);
    const back = v3.program.world.get(cap.at.part);
    assert.ok(back !== undefined && back.place?.id === 's3', 'the capacitor is back in its place');
    assert.equal(back.env.C, capShot.props.C, 'with its value');
    assert.deepEqual([...(v3.program.world.get(wire.id)?.ends ?? [])], [...wire.ends], 'the wire to it is back');
    assert.ok(v3.members().some((x) => x.group === 'g1' && x.at.at.part === cap.at.part), 'in its group');
    assert.equal(v3.line(`noteOf("${cap.at.part}")`).run(), 'sprawdzić', 'with its note');
    assert.equal(v3.program.world.get(rv.id)?.env.R, 22000, 'and what was changed meanwhile stays');
    /* a scene the learner emptied stays empty: loaded, and after undo (a snapshot loaded back); nothing stored: the scene as written */
    const e = make();
    const written = e.program.world.ordered().length;
    assert.ok(written > 0);
    e.load({ things: [] });
    assert.equal(e.program.world.ordered().length, 0, 'stored empty: empty');
    const s0 = e.snapshot();
    assert.deepEqual(s0.things, []);
    e.load(s0);
    assert.equal(e.program.world.ordered().length, 0, 'after undo still empty');
    assert.equal(make({ start: s0 }).program.world.ordered().length, 0, 'and when the bench opens again');
    assert.equal(make({ start: { what: 'else' } }).program.world.ordered().length, written, 'nothing stored: the scene as written');
    ok('a kit that changed: a part it cannot show and a wire to it are kept and written back, and with the kit again they are back (place, value, group, note); a scene stored empty stays empty');
  }

  /* -- 9. (SCREEN §8, §9, 2026-12-24) the learner's wires as links, around the parts; what it measures and reports ------------------ */
  {
    const o9 = make();
    assert.deepEqual(o9.links(), [], 'the wires the author wrote are no links of the learner');
    assert.equal(o9.perform({ connect: ['a', 'b'], as: 'k' }, { a: [A({ part: 'b1', port: 'p' })], b: [A({ part: 't1', port: 'b' })], k: 'wire' }), true);
    const ls = o9.links();
    assert.equal(ls.length, 1, 'the wire drawn is a link');
    const lw = o9.program.world.get(ls[0].at.at.link);
    assert.ok(lw !== undefined && lw.ends !== null, 'with its own address');
    assert.equal(ls[0].kind, 'wire');
    assert.deepEqual([ls[0].a.at, ls[0].b.at].map((x) => `${x.part}.${x.port}`).sort(), ['b1.p', 't1.b']);
    /* its way runs through no part (the boxes the scene routes around; a joint's box holds its own end) */
    const sc = o9.program.world.scene;
    const way = sc.route(lw);
    const inside = (b, [x, y]) => x > b.x + 1 && x < b.x + b.w - 1 && y > b.y + 1 && y < b.y + b.h - 1;
    const through = ([x1, y1], [x2, y2], b) => Math.max(x1, x2) > b.x + 1 && Math.min(x1, x2) < b.x + b.w - 1 && Math.max(y1, y2) > b.y + 1 && Math.min(y1, y2) < b.y + b.h - 1;
    const boxes = sc.elements().filter((t) => t.place === null).map((t) => { const [w, h] = sc.sizeOf(t); return { id: t.id, x: t.env.x - w / 2, y: t.env.y - h / 2, w, h }; })
      .filter((b) => !inside(b, way[0]) && !inside(b, way[way.length - 1]));
    const hit = boxes.filter((b) => way.some((p, i) => i > 0 && through(way[i - 1], p, b))).map((b) => b.id);
    assert.deepEqual(hit, [], `the learner's wire runs through no part (${JSON.stringify(way)})`);
    /* what it measures: the readouts of the drawing, in its words, with units */
    const ms = o9.measures();
    assert.deepEqual(ms.map((x) => x.label), q.drawing.controls.filter((c) => c.type === 'readout').map((c) => c.label), 'the readouts are its measurements');
    assert.ok(ms.every((x) => /\d/.test(x.value) && /s|mA/.test(x.value)), `with their units (${ms.map((x) => x.value).join(', ')})`);
    assert.equal(typeof o9.MeasureView, 'function', 'the table and the graph as a component');
    /* what it reports: no danger now; a wire from the battery's plus to its minus is a short circuit — danger, and the listeners hear it */
    const n0 = o9.notice();
    assert.ok(n0 === null || n0.danger === false, 'no danger without a short circuit');
    let heard = 0;
    const off = o9.subscribe(() => { heard += 1; });
    const before9 = JSON.parse(JSON.stringify(o9.snapshot()));
    assert.equal(o9.perform({ connect: ['a', 'b'], as: 'k' }, { a: [A({ part: 'p0', port: 'p' })], b: [A({ part: 'm0', port: 'p' })], k: 'wire' }), true, 'plus and minus joined');
    const n1 = o9.notice();
    assert.ok(n1 !== null && n1.danger === true && n1.text.length > 0, `a short circuit is danger (${JSON.stringify(n1)})`);
    await new Promise((r) => setTimeout(r, 150));
    assert.ok(heard > 0, 'the listeners heard it');
    off();
    o9.load(before9);
    const n2 = o9.notice();
    assert.ok(n2 === null || n2.danger === false, 'undone: no danger');
    assert.equal(o9.rectOf(A({ part: 't1' })), null, 'rectOf without a canvas: nothing');
    /* what can be connected can be disconnected: the learner's wire offers `remove`, a wire the author locked does not */
    assert.ok(o9.options(ls[0].at).includes(m.SCENE_TOOL.remove), 'the learner\'s wire can be removed');
    const lockedWire = o9.program.world.ordered().find((t) => t.ends !== null && t.lock === true);
    if (lockedWire !== undefined) assert.equal(o9.options(A({ link: lockedWire.id })).includes(m.SCENE_TOOL.remove), false, 'a wire the author locked cannot');
    assert.equal(o9.perform({ remove: 'a' }, { a: [ls[0].at] }), true, 'removed with the remove step');
    assert.deepEqual(o9.links(), [], 'and it is no link any more');
    ok('the learner\'s wire is a link with its own address and goes around the parts; measures() are the readouts with units; a short circuit is a notice of danger');
  }

  console.log(`\napp-scene-object-check: ${passed} groups passed`);
} finally {
  await rm(workspace, { recursive: true, force: true });
}
