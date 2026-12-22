/**
 * THE WORKBENCH KNOWS NO SUBJECT (2026-12-22, order §12 "Proof that nothing is hard-coded", package KITS) — the five tests, with the
 * real objects of the bench (a text: `bench/objects/textObject.ts`, a circuit: `bench/objects/sceneObject.ts`), pure, no browser:
 *
 *   1. a foreign toolbox "Look / Cut / Sew" — on a text and on a circuit, every tool works, nothing in code was added for it
 *   2. two foreign tools: "mark an animal, small or large, with a reason" (a text) and "the next higher standard value" (a circuit)
 *   3. the world: with the app's originals taken away after the import nothing changes; a copy under other names behaves the same
 *   4. reuse: one lab kit, two worksheets with other material; a change of the lab reaches both, and the progress stays
 *   5. defaults: every default number set differently by the world kit, the laboratory and the task — the nearest wins
 *   +  the source search: no subject in the code of `pages/motion/bench/**` (comments left out), only in JSON
 *
 *   node scripts/app-bench-check.mjs
 */

import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-bench-'));
const entry = join(workspace, 'entry.tsx');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}pages/motion/bench/benchKits';
export * from '${app}pages/motion/bench/worldKits';
export * from '${app}pages/motion/bench/kitTrials';
export * from '${app}pages/motion/bench/labKits';
export * from '${app}pages/motion/bench/originals';
export * from '${app}pages/motion/bench/toolRun';
export { registerMakers } from '${app}cogita/kitReview';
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
const clone = (x) => JSON.parse(JSON.stringify(x));
const w3 = (en, de, pl) => ({ en, de, pl });

try {
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  const docsOf = (...data) => data.map((d, i) => ({ id: `k${i}`, data: d }));
  /* the world has a copy of the app's circuit kit (taken by the import), so that a circuit can be built */
  const circuitKit = m.takeOriginals([{ take: 'electronics' }], []).take[0];
  const groupsApi = () => m.memoryGroups(['v1', 'v2']);
  const ctxOf = (kits, objects, groups, a = [], b = [], choices = {}) => ({
    objects: new Map(objects.map((o) => [o.id, o])), a, b, choices, groups,
    view: { groups: groups.list(), members: objects.flatMap((o) => o.members()), only: null, found: [], zoom: 1, layers: [], ghost: null },
    bench: { open() {}, take() {}, check() {}, calculate() {}, show() {}, say() {} }, kits
  });
  /** A text and a circuit, made by the real makers from the samples (the samples are data of `bench-base`). */
  const objectsFor = (world, kits) => {
    m.registerMakers(m.worldKitSource(world, false));
    const text = m.makerOf('text').make(m.sampleOf('text', kits), kits);
    const circuit = m.makerOf('scene').make(m.sampleOf('scene', kits), kits);
    assert.ok(text !== null && circuit !== null, 'a text and a circuit');
    return { text, circuit };
  };

  /* -- 1. Look / Cut / Sew -------------------------------------------------------------------------------------------------- */
  {
    const tailor = {
      ref: 'tailor', name: w3('Tailor', 'Schneiderei', 'Krawiec'), version: '1',
      /* the world's own text kit says which of its tools a word, a piece, a mark offers; its sample text uses it */
      samples: { text: { size: [480, 320], elements: [{ type: 'world' }], world: { kits: ['tailor-text'], texts: [{ id: 'one', loc: '1', verses: [{ loc: '1', text: 'A coat of wool and a coat of silk.' }] }] } } },
      kits: [
        /* what every part of a scene offers (`fromCan`: without a "can", every kind) */
        { kind: 'tools', fromCan: [{ tool: 'cut' }, { tool: 'sew' }], tools: [
          { id: 'look', label: w3('Look', 'Schauen', 'Patrz'), icon: 'eye', do: [{ find: 'it', as: 'hits' }, { show: 'all', what: 'hits' }] },
          { id: 'cut', label: w3('Cut', 'Schneiden', 'Tnij'), icon: 'cut', on: ['mark', 'part'], do: [{ remove: 'a' }] },
          { id: 'sew', label: w3('Sew', 'Nähen', 'Szyj'), icon: 'needle', on: ['*'], with: ['*'],
            ask: [{ name: 'seam', label: w3('Which seam?', 'Welche Naht?', 'Który szew?'), choose: 'groups', new: true }],
            do: [{ mark: 'a', in: 'seam' }, { mark: 'b', in: 'seam' }] }
        ] },
        { kind: 'marks', marks: [{ id: 'seam', label: w3('Seam', 'Naht', 'Szew'), takes: ['*'], options: ['cut'] }] },
        { kind: 'toolbox', categories: [
          { id: 'look', label: w3('Look', 'Schauen', 'Patrz'), icon: 'eye', nodes: ['look'] },
          { id: 'cut', label: w3('Cut', 'Schneiden', 'Tnij'), icon: 'cut', nodes: ['cut'] },
          { id: 'sew', label: w3('Sew', 'Nähen', 'Szyj'), icon: 'needle', nodes: ['sew'] }
        ] }
      ]
    };
    const tailorText = { ref: 'tailor-text', kind: 'text', options: { word: ['tailor#sew'], phrase: ['tailor#sew'], verse: [], mark: ['tailor#cut'], link: [] } };
    const world = docsOf(tailor, tailorText, circuitKit);
    for (const lang of ['en', 'de', 'pl']) {
      const kits = m.benchKitsOfWorld({ docs: world, kits: ['tailor', 'electronics'], lang });
      /* the only note: no kit of this world says the defaults (the original's numbers are used) */
      assert.deepEqual(kits.notes.map((n) => n.code), ['noDefaults'], JSON.stringify(kits.notes));
      assert.deepEqual(kits.toolbox.categories.map((c) => c.label), lang === 'de' ? ['Schauen', 'Schneiden', 'Nähen'] : lang === 'pl' ? ['Patrz', 'Tnij', 'Szyj'] : ['Look', 'Cut', 'Sew']);
    }
    const kits = m.benchKitsOfWorld({ docs: world, kits: ['tailor', 'electronics'], lang: 'en' });
    const { text, circuit } = objectsFor(world, kits);
    for (const [name, o] of [['text', text], ['circuit', circuit]]) {
      const tries = m.tryTools(kits, [o]);
      /* the toolbox first; then what the object offers itself from its own data (a circuit: turning, renewing, back into the box) */
      assert.deepEqual(tries.map((x) => x.tool).slice(0, 3), ['tailor#look', 'tailor#cut', 'tailor#sew'], name);
      assert.ok(tries.every((x) => x.why === '' && x.ran && x.undo), `${name}: ${JSON.stringify(tries.filter((x) => x.why !== ''))}`);
    }
    /* sewing really puts two things into one seam, on both objects */
    for (const o of [text, circuit]) {
      const g = groupsApi();
      const seam = g.add('tailor#seam', 'S');
      const [a, b] = m.everyPlace(o);
      const out = m.runTool(kits.tools.get('tailor#sew'), ctxOf(kits, [o], g, [a], [b], { seam: seam.id }));
      assert.ok(out.ok, out.why);
      assert.equal(o.members().filter((x) => x.group === seam.id).length, 2, `${o.id}: two things in the seam`);
    }
    ok('a foreign toolbox Look / Cut / Sew in three languages: on a text and on a circuit every tool works, with undo');
  }

  /* -- 2. two foreign tools ------------------------------------------------------------------------------------------------- */
  {
    const zoo = {
      ref: 'zoo', series: { E12: [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2] },
      kits: [{ kind: 'tools', tools: [
        { id: 'animal', label: w3('An animal', 'Ein Tier', 'Zwierzę'), on: ['word'],
          ask: [
            { name: 'who', label: w3('Which group?', 'Welche Gruppe?', 'Która grupa?'), choose: 'groups', new: true },
            { name: 'size', label: w3('Small or large?', 'Klein oder groß?', 'Małe czy duże?'), choose: [{ id: 'small', label: w3('small', 'klein', 'małe') }, { id: 'large', label: w3('large', 'groß', 'duże') }] },
            { name: 'why', label: w3('Why?', 'Warum?', 'Dlaczego?'), text: true }
          ],
          do: [{ mark: 'a', in: 'who', fields: { size: 'size', why: 'why' } }] },
        { id: 'next', label: w3('Next standard value', 'Nächster Normwert', 'Następna wartość z szeregu'), on: ['*'], when: 'a.R > 0',
          why: w3('Only for a part with a resistance', 'Nur für ein Teil mit Widerstand', 'Tylko dla części z opornością'),
          ask: [{ name: 'v', label: 'R', number: true, from: 'E12', min: 'a.R', value: 'first(filter(E12, it > a.R))', unit: 'Ω' }],
          do: [{ set: { 'a.R': 'v' } }] }
      ] }]
    };
    /* the world's copy of the circuit kit lets the value of a resistance be changed (a change of the world's kit, not of a laboratory) */
    const editable = clone(circuitKit);
    const rKind = editable.kinds.find((k) => k.name === 'resistor');
    rKind.can = { ...rKind.can, edit: ['R'] };
    const world = docsOf(zoo, editable, clone(m.original('bench-base')));
    const kits = m.benchKitsOfWorld({ docs: world, kits: ['zoo', 'bench-base'], lang: 'en' });
    assert.deepEqual(kits.notes.filter((n) => n.code !== 'noDefaults'), [], JSON.stringify(kits.notes));
    const { text, circuit } = objectsFor(world, kits);

    const g = groupsApi();
    const animals = g.add('bench-base#group', 'Animals');
    const bell = text.find('lower(it.word) == "bell"');
    assert.equal(bell.length, 1, 'the word is found by an expression of the kit');
    const animal = kits.tools.get('zoo#animal');
    const views = m.askViews(animal, ctxOf(kits, [text], g, bell));
    assert.deepEqual(views.map((v) => v.options?.map((o) => o.id) ?? null), [[animals.id], ['small', 'large'], null]);
    const out = m.runTool(animal, ctxOf(kits, [text], g, bell, [], { who: animals.id, size: 'large', why: 'it rings loud' }));
    assert.ok(out.ok, out.why);
    const member = text.members().find((x) => x.group === animals.id);
    assert.ok(member !== undefined, 'marked');
    assert.deepEqual(member.fields, { size: 'large', why: 'it rings loud' }, JSON.stringify(member));

    const next = kits.tools.get('zoo#next');
    const r1 = m.everyPlace(circuit).find((at) => (circuit.valuesAt(at).R ?? 0) > 0);
    assert.ok(r1 !== undefined, 'a part with a resistance');
    const before = circuit.valuesAt(r1).R;
    const nv = m.askViews(next, ctxOf(kits, [circuit], g, [r1]))[0].number;
    const series = kits.series.get('E12');
    assert.ok(nv.value > before && series.includes(nv.value) && !series.some((x) => x > before && x < nv.value), `${before} → ${nv.value}`);
    const set = m.runTool(next, ctxOf(kits, [circuit], g, [r1], [], { v: nv.value }));
    assert.ok(set.ok, set.why);
    assert.equal(circuit.valuesAt(r1).R, nv.value);
    const battery = m.everyPlace(circuit).find((at) => !((circuit.valuesAt(at).R ?? 0) > 0) && circuit.kindsAt(at).includes('part'));
    assert.equal(m.toolUsable(next, ctxOf(kits, [circuit], g, [battery])).why, 'Only for a part with a resistance');
    ok(`two foreign tools: an animal marked large with a reason on a text; the next standard value ${before} → ${nv.value} on a circuit`);
  }

  /* -- 3. the world without the originals ---------------------------------------------------------------------------------- */
  {
    const taken = m.takeOriginals([{ take: 'bench-text' }], []).take;
    const world = docsOf(...taken, circuitKit);
    const look = () => {
      const kits = m.benchKitsOfWorld({ docs: world, kits: ['bench-text'], lang: 'en' });
      const { text } = objectsFor(world, kits);
      const trials = taken.flatMap((k) => m.runKitTrials(k, m.worldKitSource(world, false), 'en')).filter((x) => x.sort === 'text');
      return JSON.stringify({ cats: kits.toolbox.categories, tools: [...kits.tools.keys()], marks: [...kits.marks.values()], defaults: kits.defaults, tries: m.tryTools(kits, [text]), trials });
    };
    const withOriginals = look();
    const saved = { ...m.BENCH_ORIGINALS };
    for (const k of Object.keys(m.BENCH_ORIGINALS)) delete m.BENCH_ORIGINALS[k];
    let without;
    try { without = look(); } finally { Object.assign(m.BENCH_ORIGINALS, saved); }
    assert.equal(without, withOriginals, 'nothing changes when the app has no originals');
    assert.ok(JSON.parse(withOriginals).trials.length > 0 && JSON.parse(withOriginals).trials.every((x) => x.ok === true));

    /* a copy under other names (as an author would rename it): the same tools, the same tries */
    const rename = (doc) => JSON.parse(JSON.stringify(doc).replaceAll('bench-text', 'reading').replaceAll('bench-base', 'basis'));
    const renamed = docsOf(...taken.map(rename), circuitKit);
    const kitsA = m.benchKitsOfWorld({ docs: world, kits: ['bench-text'], lang: 'en' });
    const kitsB = m.benchKitsOfWorld({ docs: renamed, kits: ['reading'], lang: 'en' });
    const norm = (x) => JSON.stringify(x).replaceAll('bench-text', 'reading').replaceAll('bench-base', 'basis');
    assert.equal(norm(kitsA.toolbox.categories), JSON.stringify(kitsB.toolbox.categories));
    assert.equal(norm([...kitsA.tools.values()]), JSON.stringify([...kitsB.tools.values()]));
    const triesA = m.tryTools(kitsA, [objectsFor(world, kitsA).text]);
    const triesB = m.tryTools(kitsB, [objectsFor(renamed, kitsB).text]);
    assert.equal(norm(triesA), JSON.stringify(triesB));
    ok('the world: the originals taken away after the import change nothing; a copy under other names behaves the same');
  }

  /* -- 4. one method, two worksheets ---------------------------------------------------------------------------------------- */
  {
    const textOf = (label, line) => ({ label, drawing: { size: [480, 320], elements: [{ type: 'world' }], world: { texts: [{ id: 'main', loc: '1', label, verses: [{ loc: '1', text: line }] }] } } });
    const lab = (version, extra = []) => ({
      ref: 'lab/compare', kind: 'lab', version, name: w3('Who acts?', 'Wer handelt?', 'Kto działa?'), toolbox: 'bench-text', kits: ['bench-text'],
      params: [{ name: 'main', type: 'text' }, { name: 'actors', type: 'targets' }, { name: 'pace', type: 'value', default: 1 }],
      tasks: [
        { id: 'who', text: `Who acts in {main.label}?${version === '2' ? ' Mark every one.' : ''}`, lay: ['main'], check: { use: 'every-place', params: { of: 'actors' } } },
        ...extra,
        { id: 'alone', alone: true, text: 'Now on your own: {main.label}.' }
      ]
    });
    const sheets = [
      { ref: 'ws/bells', name: 'Bells', use: 'lab/compare', params: { main: textOf('The bells', 'The bell rang and the boy ran.'), actors: { boy: ['ran'] } } },
      { ref: 'ws/sea', name: 'Sea', use: 'lab/compare', params: { main: textOf('The sea', 'The fisher cast the net.'), actors: { fisher: ['cast'] } } }
    ];
    const taken = m.takeOriginals([{ take: 'bench-text' }], []).take;
    const expand = (labDoc) => sheets.map((s) => m.expandWorksheet(s, m.worldKitSource(docsOf(labDoc, ...taken), false)));
    const v1 = expand(lab('1'));
    assert.ok(v1.every((x) => x.notes.length === 0), JSON.stringify(v1.map((x) => x.notes)));
    assert.deepEqual(v1.map((x) => x.sheet.phases[0].tasks.map((t) => t.text)), [['Who acts in The bells?', 'Now on your own: The bells.'], ['Who acts in The sea?', 'Now on your own: The sea.']]);
    assert.deepEqual(v1.map((x) => x.sheet.targets.actors), [{ boy: ['ran'] }, { fisher: ['cast'] }]);
    assert.deepEqual(v1.map((x) => [x.sheet.name, x.sheet.basedOn]), [['Bells', { lab: 'lab/compare', version: '1' }], ['Sea', { lab: 'lab/compare', version: '1' }]]);
    /* the material is laid on a real bench */
    for (const x of v1) {
      const kits = m.benchKitsOfWorld({ docs: docsOf(...taken), kits: x.sheet.bench.kits, layers: x.sheet.bench.layers, lang: 'en' });
      m.registerMakers(m.worldKitSource(docsOf(...taken), false));
      const o = m.makerOf(x.sheet.bench.objects[0].sort).make(x.sheet.bench.objects[0], kits);
      assert.ok(o !== null && m.everyPlace(o).length >= 5, 'the text of the worksheet on the bench');
    }
    const progress = { 'ws/bells': ['who'], 'ws/sea': ['who', 'alone'] };
    const v2 = expand(lab('2', [{ id: 'source', text: 'Where does {main.label} come from?' }]));
    assert.deepEqual(v2.map((x) => x.sheet.phases[0].tasks.map((t) => t.id)), [['who', 'source', 'alone'], ['who', 'source', 'alone']], 'the change reaches both');
    assert.deepEqual(v2.map((x) => x.sheet.phases[0].tasks[0].text), ['Who acts in The bells? Mark every one.', 'Who acts in The sea? Mark every one.']);
    for (const [i, s] of sheets.entries()) assert.ok(progress[s.ref].every((id) => m.labTaskIds(v2[i].sheet).includes(id)), `${s.ref}: what was done is still there`);
    const wrong = m.expandWorksheet({ ref: 'ws/x', use: 'lab/compare', params: { colour: 'red' } }, m.worldKitSource(docsOf(lab('2'), ...taken), false));
    assert.deepEqual(wrong.notes.map((n) => n.code), ['missingParam', 'missingParam', 'unknownParam']);
    ok('one lab kit, two worksheets with other material; a new version reaches both, task ids stay, so does the progress');
  }

  /* -- 5. defaults, nearest wins ------------------------------------------------------------------------------------------- */
  {
    const keys = { trayMax: [0.3, 0.35, 0.45], groupsMax: [6, 8, 10], fit: [0.5, 0.55, 0.65], slack: [1, 3, 4], closeShare: [0.2, 0.3, 0.4], searchAllFrom: [10, 20, 30],
      searchFrom: [5, 6, 7], offerHelpAfter: [1, 2, 4], objectMin: [0.4, 0.45, 0.55], objectMinCalc: [0.25, 0.3, 0.35], optionsShown: [2, 3, 5] };
    const original = m.originalDefaults();
    for (const k of Object.keys(keys)) assert.ok(typeof original[k] === 'number', `${k} has an original number`);
    const pick = (i) => Object.fromEntries(Object.entries(keys).map(([k, v]) => [k, v[i]]));
    const base = { ...clone(m.original('bench-base')), defaults: { ...m.original('bench-base').defaults, ...pick(0) } };
    const world = docsOf(base);
    const read = (layers) => m.benchKitsOfWorld({ docs: world, kits: ['bench-base'], layers, lang: 'en' }).defaults;
    const lab = { level: 'lab', name: 'lab', defaults: pick(1) };
    const task = { level: 'task', name: 'task', defaults: pick(2) };
    for (const [layers, i] of [[[lab, task], 2], [[lab], 1], [[], 0]]) {
      const d = read(layers);
      for (const k of Object.keys(keys)) assert.equal(d[k], keys[k][i], `${k} from level ${i}`);
    }
    /* one number at a time: the others keep the farther value */
    const mixed = read([{ level: 'lab', name: 'lab', defaults: { fit: 0.55 } }, { level: 'task', name: 'task', defaults: { slack: 4 } }]);
    assert.deepEqual([mixed.fit, mixed.slack, mixed.trayMax], [0.55, 4, 0.3]);
    ok(`defaults: all ${Object.keys(keys).length} numbers set differently by world kit, laboratory and task — the nearest wins, each by itself`);
  }

  /* -- the source search ---------------------------------------------------------------------------------------------------- */
  {
    const root = join(process.cwd(), 'src/app/pages/motion/bench');
    const files = [];
    const walk = async (dir) => { for (const n of await readdir(dir)) { const p = join(dir, n); if ((await stat(p)).isDirectory()) await walk(p); else if (/\.(ts|tsx)$/.test(n)) files.push(p); } };
    await walk(root);
    /* comments explain with examples from the stories; the code itself may not know them */
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
    const words = [/\bverses?\b/i, /\bresistors?\b/i, /\bluke\b/i, /kind\s*===\s*['"]text['"]/, /\belectronics\b/i, /grupuj/i, /\bobok\b/i, /\bgive\b/i, /\bohm\b/i];
    const found = [];
    for (const f of files) {
      strip(await readFile(f, 'utf8')).split('\n').forEach((line, i) => { for (const w of words) if (w.test(line)) found.push(`${f.slice(root.length + 1)}:${i + 1} ${w}`); });
    }
    assert.deepEqual(found, [], found.join('\n'));
    assert.ok(files.length >= 10, `${files.length} files searched`);
    ok(`the source search: ${files.length} files of pages/motion/bench, no subject outside the JSON`);
  }

  console.log(`\napp-bench-check: ${passed} passed`);
} finally {
  await rm(workspace, { recursive: true, force: true });
}
