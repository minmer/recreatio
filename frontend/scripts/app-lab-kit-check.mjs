/**
 * 2026-12-21 — A LABORATORY WITH ITS OWN KIT (the owner's lab „Laboratorium: migacz” on a copy of `electronics`).
 *
 *   1. B1: a finding's "take" reads a scene whose kit stands in the course ("kits": [{"ref": "@fiz/testkit", …}]) — in the import
 *      preview (layer checks), in check_import (with "run"), and in the runtime (the cards of the base) — exactly like a shipped kit.
 *
 *   2. The workbench's own small parts: a goal as a condition or as lines, which lines need a whole run, numbers with three digits in
 *      the content's language, a copied kit beside the app's, whose bench it is and that a state is taken over by the same bench only.
 *
 *   node scripts/app-lab-kit-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { useLocale } from './i18n-node.mjs';

await useLocale('pl');
const workspace = await mkdtemp(join(tmpdir(), 'app-lab-kit-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export { memoryBase, MemoryStore } from '${app}cogita/memoryBase';
export { CogitaLibrary } from '${app}cogita/store';
export { planImport, importProblems } from '${app}cogita/json';
export { layerProblems } from '${app}cogita/layers/layerChecks';
export { checkKnowledge } from '${app}importCheck/knowledge';
export { interactiveSpec, takenValue } from '${app}cogita/interactive';
export { clauseOf, looksBack, needsWhole, readGoal } from '${app}pages/motion/scene/goal';
export { quantityText, sigText } from '${app}pages/motion/scene/numbers';
export { contentLangNow, kitLang, setContentLang } from '${app}pages/motion/scene/contentLang';
export { kitDiff, kitLineage } from '${app}pages/motion/scene/kitDiff';
export { readBenchShot, writeBenchShot } from '${app}pages/motion/scene/benchContext';
export { benchName, benchOf, benchWho } from '${app}cogita/InteractiveAnswer';
export { benchOfPosition, deviceBench, learnerBench, windowBench } from '${app}cogita/benchStore';
export { BENCH_MAX, placesToSend } from '${app}cogita/learn';
export { offerPosition, offersOf, othersOn, ownOffer, shownData, SHOWN_MAX } from '${app}cogita/benchShare';
export { exportCourse } from '${app}cogita/json';
export { readWorkspace, workspaceJson } from '${app}cogita/workspace/workspace';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  loader: { '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const empty = (name) => new M.CogitaLibrary(new M.MemoryStore(name, `${name}-obszar`), true);
const electronics = JSON.parse(await readFile('src/app/pages/motion/scene/kits/electronics.json', 'utf8'));

/** A course: a capacitor charged through 10 kΩ — with the course's own kit, or (`kit` = "electronics") with the shipped one. */
const course = (kit) => ({
  format: 'recreatio.cogita.course', version: 1, name: 'Kondensator',
  ...(kit === 'electronics' ? {} : { kits: [{ ...electronics, ref: kit, name: { pl: 'Elektronika kursu', en: 'Course electronics', de: 'Elektronik des Kurses' } }] }),
  entities: [{
    ref: '@fiz/q/c', kind: 'question',
    data: {
      form: 'interactive', group: 'fiz/kondensator', prompt: 'Domknij obwód, żeby kondensator się naładował.',
      drawing: {
        size: [360, 240], alt: 'Bateria, opornik i kondensator', elements: [{ type: 'world' }],
        world: {
          kits: [kit],
          things: [
            { id: 'bat', kind: 'battery', x: 50, y: 120, turn: 270, lock: true, connect: true },
            { id: 'r1', kind: 'resistor', x: 180, y: 50, set: { R: 10000 }, lock: true },
            { id: 'c1', kind: 'capacitor', x: 300, y: 120, turn: 90, set: { C: 100 }, lock: true, connect: true },
            { id: 'w1', kind: 'wire', a: 'bat.plus', b: 'r1.a' },
            { id: 'w2', kind: 'wire', a: 'r1.b', b: 'c1.plus' }
          ]
        }
      },
      sceneTask: { kind: 'build', run: 3, goal: 'max(c1.uc) > 2', solved: { connect: [{ kind: 'wire', a: 'c1.minus', b: 'bat.minus' }] } }
    }
  }],
  worksheets: [{
    ref: '@fiz/ark/k', name: 'Laboratorium: kondensator', subject: 'fizyka',
    findings: [
      { id: 'f-uc', name: 'Napięcie (stan)', type: 'number', unit: 'V', task: 't1', question: '@fiz/q/c', take: 'c1.uc' },
      { id: 'f-u', name: 'Napięcie (zaciski)', type: 'number', unit: 'V', task: 't1', question: '@fiz/q/c', take: 'c1.u' },
      { id: 'f-t', name: 'Czas poniżej 2,84 V', type: 'number', unit: 's', task: 't1', question: '@fiz/q/c', take: 't - above(c1.uc, 2.84)' }
    ],
    phases: [{ id: 'p1', name: 'Budowa', purpose: 'core', tasks: [{ id: 't1', title: 'Naładuj kondensator', complete: 'correct', content: [{ question: '@fiz/q/c' }] }] }]
  }]
});
const takeProblems = (list) => list.filter((i) => i.code === 'workspace.findingTake').map((i) => i.message);

try {
  for (const [label, kit] of [['shipped kit', 'electronics'], ['course kit', '@fiz/testkit']]) {
    const doc = course(kit);
    const lib = empty(`lk-${label.replace(' ', '-')}`);
    const plan = M.planImport(lib, doc);
    check(`${label}: plans`, 'error' in plan ? plan.error : 'ok', 'ok');
    if ('error' in plan) continue;
    check(`${label}: import preview — every "take" can be read`, takeProblems(M.layerProblems(lib, plan)), []);
    check(`${label}: nothing blocks the import`, M.importProblems(lib, plan).blocked, []);
    const ck = await M.checkKnowledge(doc, undefined, undefined, undefined, 4);
    check(`${label}: check_import — no error`, ck.errors ?? [], []);
    const run = ck.runs?.scenes.find((s) => s.kind === 'question');
    check(`${label}: check_import with run — the scene ran, its solution reaches the goal`, [run !== undefined, run?.reachable], [true, true]);
    const made = await M.memoryBase(doc, { libraryId: `lk-${kit.replace(/\W/g, '')}`, areaId: 'lk-obszar' });
    check(`${label}: imports through the app import`, 'error' in made ? made.error : 'ok', 'ok');
    if ('error' in made) continue;
    const { cards } = await made.writer.cards();
    const card = cards.find((c) => c.answer?.form === 'interactive');
    const taken = ['c1.uc', 'c1.u', 't - above(c1.uc, 2.84)'].map((take) => (card === undefined ? null : M.takenValue(card.answer, null, take)));
    check(`${label}: runtime — the finding takes its values from the solved scene`, taken.map((v) => typeof v === 'number'), [true, true, true]);
    /* 4.5 V through 10 kΩ into 100 µF for 3 s: uc = 4.5·(1 − e^−3) ≈ 4.28 V; below 2.84 V for τ·ln(1/(1 − 2.84/4.5)) ≈ 1.0 s */
    check(`${label}: runtime — the values are the physics (uc ≈ 4.28 V, ~1.0 s below 2.84 V)`,
      [Math.abs((taken[0] ?? 0) - 4.28) < 0.1, Math.abs((taken[2] ?? 0) - 1.0) < 0.1], [true, true]);
  }

  /* -- 2. the workbench ------------------------------------------------------------------------------------------------------ */
  const parts = (goal) => M.readGoal(goal).parts.map((p) => [p.when, p.label]);
  check('goal: one condition is cut at its && (not inside brackets or quotes)', parts("a.x > 1 && contains(s.w, 'p && q') && (b.y < 2 && c.z == 3)"),
    [['a.x > 1', ''], ["contains(s.w, 'p && q')", ''], ['b.y < 2 && c.z == 3', '']]);
  check('goal: a list of lines keeps its labels and is graded as one condition',
    [M.readGoal([{ when: 'a.x > 1 || a.x < 0', label: 'far' }, 'b.y < 2', { label: 'nothing to ask' }]).text, parts([{ when: 'a.x > 1 || a.x < 0', label: 'far' }, 'b.y < 2'])],
    ['(a.x > 1 || a.x < 0) && (b.y < 2)', [['a.x > 1 || a.x < 0', 'far'], ['b.y < 2', '']]]);
  check('goal: nothing written', [M.readGoal(undefined).text, M.readGoal([]).text, M.readGoal('  ').text], [null, null, null]);
  const range = M.clauseOf('between(period(led1.i), 0.8, 1.2)');
  check('goal: what a line asks (range, no damage, raw)', [range.kind, range.lo, range.hi, range.what?.measure, range.what?.thing, M.clauseOf('!happened(any(things, damaged))').kind, M.clauseOf('tower.mirrored').kind],
    ['range', 0.8, 1.2, 'period', 'led1', 'noDamage', 'raw']);
  check('goal: a period needs the whole run, a maximum only looks back, a value neither',
    [M.needsWhole('period(led1.i) > 1'), M.needsWhole('max(led1.i) > 1'), M.looksBack('max(led1.i) > 1'), M.looksBack('led1.i > 1')], [true, false, true, false]);
  check('numbers: three digits, the language\'s sign, small values in thousandths', [M.sigText(0.93125, 3, 'pl'), M.sigText(0.93125, 3, 'en'), M.sigText(-4.5, 3, 'de'), M.quantityText(0.00045, 'A', 3, 'pl'), M.quantityText(17.38, 'mA', 3, 'en')],
    ['0,931', '0.931', '−4,5', '0,45\u00a0mA', '17.4\u00a0mA']);
  M.setContentLang('de'); const inGerman = [M.contentLangNow(), M.kitLang()]; M.setContentLang('xx'); const none = M.contentLangNow(); M.setContentLang(null);
  check('kits speak the content\'s language (an unknown one counts as none)', [inGerman, none, M.kitLang()], [['de', 'de'], null, 'pl']);
  const copy = structuredClone(electronics);
  copy.ref = '@fiz/kit'; copy.basedOn = { kit: 'electronics', version: 'older' };
  const led = copy.kinds.find((k) => k.name === 'led'); led.props.find((p) => p.name === 'Imax').value = 0.02;
  copy.kinds.push({ name: 'fuse', label: 'Fuse' });
  const line = M.kitLineage(copy);
  check('lineage: the app\'s kit, its version then and now', [line?.kit, line?.was, line?.changed, M.kitLineage(electronics), M.kitLineage({ basedOn: { kit: 'toString' } })], ['electronics', 'older', true, null, null]);
  check('a copy beside the app\'s kit: the changed value and the added kind, nothing else', M.kitDiff(copy, electronics).filter((d) => d.kind !== '').map((d) => [d.area, d.side]).sort(), [['kind', 'copy'], ['props', 'both']]);
  check('a kit beside itself: no difference', M.kitDiff(electronics, electronics), []);
  const sceneText = (world) => JSON.stringify({ world });
  const [t1, t2, t3] = [sceneText({ bench: 'blinker', things: [{ id: 'a' }] }), sceneText({ bench: 'blinker', things: [{ id: 'b' }] }), sceneText({ things: [{ id: 'a' }] })];
  check('bench: the same name — one bench; no name — only the same scene; another learner or worksheet — another bench',
    [M.benchName(t1) === M.benchName(t2), M.benchOf(t1).sign === M.benchOf(t2).sign, M.benchName(t1) === M.benchName(t3), M.benchWho('me') === M.benchWho('you'), M.benchName('no json')],
    [true, true, false, false, '']);
  check('bench of a text lab: another text — another bench, the same name does not help', M.benchOf(sceneText({ bench: 'x', texts: [{ id: 'a', loc: '1' }] })).sign === M.benchOf(sceneText({ bench: 'x', texts: [{ id: 'a', loc: '2' }] })).sign, false);
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } };
  M.writeBenchShot('k', 'sign-1', { things: [] });
  const back = M.readBenchShot('k', 'sign-1'); const foreign = M.readBenchShot('k', 'sign-2');
  M.writeBenchShot('k', 'sign-1', null);
  check('bench state: kept, given back to the same bench only, put away', [back?.shot, foreign, M.readBenchShot('k', 'sign-1'), M.readBenchShot('', 'sign-1')], [{ things: [] }, null, null, null]);

  /* 2026-12-21 — the bench goes with the learner: device, window, progress */
  const scene = (n) => ({ things: [{ id: 'a', kind: 'k', parent: null, props: { n } }] });
  const places = () => {
    const positions = new Map();
    return { sent: 0, progress: { positions }, async keepPosition(p) { this.sent += 1; positions.set(p.flow, p); } };
  };
  const at = (b) => b?.shot?.things?.[0]?.props?.n ?? null;
  const w = M.windowBench();
  w.write('ws', 'b', 's', scene(1));
  check('shown to others: only in this window, nothing on the device', [at(w.read('ws', 'b', 's')), w.read('ws', 'b', 'other'), store.size], [1, null, 0]);
  const mine = M.learnerBench(places(), 'me', 5);
  const L = places();
  const A = M.learnerBench(L, 'me', 100000);
  A.write('ws', 'b', 's', scene(1)); A.write('ws', 'b', 's', scene(2));
  const before = L.sent; A.flush(); A.flush();
  const pos = L.progress.positions.get('bench:ws|b');
  check('the learner\'s bench: many changes, one place, only when it is quiet', [before, L.sent, pos?.step, at(M.benchOfPosition(pos, 's')), M.benchOfPosition(pos, 'x')], [0, 1, 'bench', 2, null]);
  A.write('ws', 'b', 's', scene(2), true);
  check('the same state again is not sent again', L.sent, 1);
  check('two learners on one device: apart; the same learner finds it', [at(M.learnerBench(places(), 'you').read('ws', 'b', 's')), at(mine.read('ws', 'b', 's'))], [null, 2]);
  {
    const G = { ...places(), out: 0, async sendPositions() { this.out += 1; } };
    const quiet = M.learnerBench(G, 'go', 5);
    quiet.write('ws', 'go', 's', scene(1));
    await new Promise((done) => setTimeout(done, 60));
    const kept = [G.sent, G.out];
    quiet.flush(); quiet.flush();
    quiet.write('ws', 'go', 's', scene(2), true);
    check('a quiet moment keeps it with the progress; leaving and answering send it at once, once each', [kept, G.sent, G.out], [[1, 0], 2, 2]);
  }
  store.clear();
  check('another device: from the learner\'s progress', at(A.read('ws', 'b', 's')), 2);
  A.write('ws', 'b', 's', scene(3));
  check('changed here, not sent yet: this device\'s own state', at(A.read('ws', 'b', 's')), 3);
  L.progress.positions.set('bench:ws|b', { ...pos, at: Date.now() + 5000, bench: { sign: 's', shot: scene(4) } });
  check('built elsewhere later: that one', at(A.read('ws', 'b', 's')), 4);
  L.progress.positions.set('bench:ws|b', { ...pos, at: Date.now() + 6000, bench: { sign: 's', shot: null } });
  check('emptied elsewhere later: empty here', A.read('ws', 'b', 's'), null);
  const waited = M.learnerBench(L, 'me', 100000);
  waited.write('ws', 'late', 's', scene(5));
  L.progress.positions.set('bench:ws|late', { flow: 'bench:ws|late', step: 'bench', visited: [], at: Date.now() + 9000, bench: { sign: 's', shot: scene(6) } });
  const quietly = L.sent; waited.flush();
  check('built elsewhere while this one waited: not written over', [L.sent - quietly, at(waited.read('ws', 'late', 's'))], [0, 6]);
  A.flush();
  const big = { things: Array.from({ length: 1500 }, (_, i) => ({ id: `thing${i}`, kind: 'some-kind', at: [i, i], name: 'xxxxxxxx' })) };
  const n = L.sent;
  A.write('ws', 'big', 's', big, true);
  check('a very large bench stays on the device', [JSON.stringify(big).length > M.BENCH_MAX, L.sent - n, A.read('ws', 'big', 's')?.shot.things.length], [true, 0, 1500]);
  const wide = 'y'.repeat(50000);
  const list = [{ flow: 'f1', step: 's', visited: Array.from({ length: 900 }, (_, i) => String(i)), at: 1 }, ...[1, 2, 3, 4, 5].map((i) => ({ flow: `bench:${i}`, step: 'bench', visited: [], at: i, bench: { sign: 's', shot: { things: [], wide } } }))];
  const out = M.placesToSend(list);
  /* 2026-12-21 — others' benches in the debrief, without names */
  const said = (createdAt, body, kind = 'bench') => ({ kind, createdAt, body: { worksheet: 'ws', bench: 'b', sign: 's', ...body } });
  const { offers, withdrawn } = M.offersOf([
    said('2', { token: 'a', shot: scene(2) }), said('1', { token: 'a', shot: scene(1) }), said('1', { token: 'b', shot: scene(3) }), said('2', { token: 'b', withdrawn: true }),
    said('1', { token: 'c', shot: 'rubbish' }), said('1', { token: 'd', shot: scene(9) }, 'flags')
  ]);
  check('offered benches: the newest of each, taken back ones named, rubbish left out', [[...offers].map(([ws, l]) => [ws, l.map((x) => [x.token, at(x)])]), [...withdrawn]], [[['ws', [['a', 2]]]], ['b']]);
  const base = empty('shown');
  const five = Array.from({ length: 14 }, (_, i) => ({ token: `t${i}`, bench: 'b', sign: i === 1 ? 'other' : 's', shot: scene(i) }));
  await base.saveDoc('benchshow', M.shownData('ws', five));
  const seen = M.othersOn(base, 'ws', 's', 't0').map((x) => x.token);
  check('shown: at most twelve, only of this bench and worksheet, never one\'s own', [seen.length, seen.includes('t0'), seen.includes('t1'), M.othersOn(base, 'elsewhere', 's', null).length], [M.SHOWN_MAX - 2, false, false, 0]);
  check('learners\' benches are never in the JSON of a course', JSON.stringify(M.exportCourse(base, 'x')).includes('t5'), false);
  const L2 = places();
  await L2.keepPosition(M.offerPosition(L2.progress.positions, 'ws', { token: 'tok', of: 'k' }));
  const yes = M.ownOffer(L2.progress.positions, 'ws');
  await L2.keepPosition(M.offerPosition(L2.progress.positions, 'ws', null));
  check('one\'s own yes: kept with the progress, taken back', [yes, M.ownOffer(L2.progress.positions, 'ws'), M.ownOffer(L2.progress.positions, 'other')], [{ token: 'tok', of: 'k' }, null, null]);
  const sheet = { name: 'Lab', compare: true, phases: [{ id: 'p', name: 'P', tasks: [{ id: 't1', title: 'T' }] }] };
  check('"compare" of a worksheet: read and written, off by default', [M.workspaceJson(M.readWorkspace('w', sheet)).compare, 'compare' in M.workspaceJson(M.readWorkspace('w', { ...sheet, compare: 'yes' }))], [true, false]);
  check('what goes out: every story place (shortened), of the benches the youngest that fit', [out.map((p) => p.flow), out[0].visited.length], [['f1', 'bench:3', 'bench:4', 'bench:5'], 400]);
} finally {
  await rm(workspace, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
