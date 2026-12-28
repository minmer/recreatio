/**
 * 2026-12-28 — A STEP THAT ASKS A QUESTION WITHOUT A CARD, AND A CHOICE IN WHICH THE LEARNER ANSWERS:
 *   A  the import preview (`json.ts` `flowIssues`, `generatorImport.ts` `noCardReason`) names every such step by its flow, its id and its
 *      question — "one" and "many" without "correct", predictions, lessons, episodes; a question that makes a card: nothing; a stored story
 *      whose question the import changes; what the stored base says itself (`worldChecks.ts`);
 *   B  the import check of the service (`backend/Api/Library/ImportCheck.js`), in a bare context as Jint runs it: the same;
 *   C  the player asks with the base's world: a question drawn from the base's entries has a card in a story (it had none);
 *   D  a choice: "ask" (a text, false, nothing) and "hideWork", in the player, through import and export, with wrong values;
 *   E  the texts: format, guides — an opinion is a "choice", "mode" only where something is calculated.
 *
 *   node scripts/app-step-card-check.mjs [shots-dir]
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findBrowser, launch } from './harness/cdp.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-step-card-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export { memoryBase } from '${app}cogita/memoryBase';
export { worldChecks } from '${app}cogita/worldChecks';
export { exportCourse, planImport } from '${app}cogita/json';
export { choiceAsk } from '${app}cogita/flow';
export { contentOfLibrary } from '${app}cogita/FlowPlayer';
export { toggleOut, withoutOut } from '${app}cogita/crossOut';
`);
await build({
  entryPoints: { e: join(workspace, 'entry.ts') }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  loader: { '.css': 'empty', '.worker.ts': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'e.js')).href);
await rm(workspace, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

const q = (ref, data) => ({ ref: `@sc/${ref}`, kinds: ['question'], data: { form: 'one', options: ['Yes', 'No', 'Perhaps'], ...data } });
const step = (id, ref, more = {}) => ({ id, type: 'question', config: { of: `@sc/${ref}`, ...more } });
const flow = (ref, name, steps, more = {}) => ({
  ref: `@sc/${ref}`, name, ...more,
  graph: { nodes: [...steps, { id: 'end', type: 'end' }], edges: [...steps.map((s, i) => ({ id: `e${i + 1}`, from: s.id, out: s.type === 'question' ? 'right' : 'next', to: steps[i + 1]?.id ?? 'end' }))] }
});
const world = {
  format: 'recreatio.cogita.course', version: 1, name: 'Steps and cards',
  kinds: [{ ref: '@sc/k/number', name: 'Number', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }, { key: 'n', label: 'N', type: 'number' }] }],
  entities: [
    ...[3, 5, 7].map((n) => ({ ref: `@sc/n${n}`, kinds: ['@sc/k/number'], data: { name: `Number ${n}`, n } })),
    q('one', { prompt: 'Opinion one?' }), q('many', { prompt: 'Opinion many?', form: 'many' }), q('guess', { prompt: 'Guess what?' }), q('vote', { prompt: 'What does the class think?', use: 'lesson' }),
    q('good', { prompt: 'Is two even?', correct: [0] }), q('none', { prompt: 'Which is odd?', form: 'many', correct: [] }), q('empty', { prompt: 'How many?', form: 'number', options: undefined }),
    q('drawn', { prompt: 'What is the double of {z.n}?', form: 'number', options: undefined, params: [{ name: 'z', entry: { kind: '@sc/k/number' } }], answers: ['{2 * z.n}'] }),
    q('lonely', { prompt: 'Never asked?', form: 'many' })
  ],
  flows: [
    flow('f1', 'First story', [step('a', 'one'), step('b', 'many'), step('c', 'guess', { predict: true }), step('d', 'good'), step('e', 'none'), step('g', 'empty'), step('h', 'drawn')]),
    flow('f2', 'A lesson', [step('v', 'vote', { predict: true })], { use: 'lesson' }),
    flow('f3', 'An episode', [step('p', 'one')], { use: 'episode' })
  ]
};

/** The warnings about steps without a card: flow, step, question — as they read. */
const cardless = (texts) => texts.map((x) => /[“"„](?<f>[^”"“]+)[”"“]: step “(?<s>[^”]+)” asks the question “(?<q>[^”]+)”/u.exec(x)?.groups).filter((g) => g !== undefined).map((g) => `${g.f} · ${g.s} · ${g.q}`);
const EXPECTED = ['First story · a · Opinion one?', 'First story · b · Opinion many?', 'First story · c · Guess what?', 'First story · g · How many?', 'A lesson · v · What does the class think?', 'An episode · p · Opinion one?'];

/* -- A. the preview and the stored base ---------------------------------------------------------------------------------------------- */
const empty = await M.memoryBase({ format: 'recreatio.cogita.course', version: 1, name: 'Empty', entities: [q('else', { prompt: 'Another?', correct: [1] })] }, { libraryId: 'sc-0', areaId: 'sc-0-a' });
if ('error' in empty) { console.error(empty.error); process.exit(1); }
const plan = M.planImport(empty.writer, world);
check('A the import names every step without a card: its flow, its step, its question', cardless(plan.warnings), EXPECTED);
const of = (s) => plan.warnings.find((w) => w.includes(`step “${s}” asks`)) ?? '';
check('A … and says what to do: "one" → "correct" or a "choice"; "many" also "correct": []; a number: its answer', [/"choice".*"of".*"hold".*"label".*"hint"/.test(of('a')), of('a').includes('"correct": []'), of('b').includes('"correct": []'), of('g').includes('"choice"')], [true, false, true, false]);
check('A a "many" that no step asks is still said once; one a step asks is not said twice', plan.warnings.filter((w) => w.includes('no option is named as correct')).map((w) => /“([^”]+)”|„([^“”]+)[“”]/u.exec(w)?.slice(1).find((x) => x) ?? w), ['Never asked?']);

const made = await M.memoryBase(world, { libraryId: 'sc-1', areaId: 'sc-1-a' });
if ('error' in made) { console.error(made.error); process.exit(1); }
const lib = made.writer;
const { cards } = await lib.cards();
const found = M.worldChecks(lib, { cards }).findings.filter((f) => cardless([f.message]).length > 0);
check('A get_world_checks: the same steps, as "should", each with its flow and its step', [cardless(found.map((f) => f.message)).sort(), [...new Set(found.map((f) => f.weight))], found.map((f) => f.step).sort()], [[...EXPECTED].sort(), ['should'], ['a', 'b', 'c', 'g', 'p', 'v']]);
const later = M.planImport(lib, { format: 'recreatio.cogita.course', version: 1, entities: [{ ref: '@sc/good', kinds: ['question'], data: { form: 'one', prompt: 'Is two even?', options: ['Yes', 'No'], correct: null } }] });
check('A an import that takes the answer away names the stored stories that ask it', cardless(later.warnings), ['First story · d · Is two even?']);

/* -- B. the service ------------------------------------------------------------------------------------------------------------------- */
{
  const vm = await import('node:vm');
  const raw = await readFile('../backend/Api/Library/ImportCheck.js', 'utf8');
  check('B the import check of the service carries the rule (sh night/tools/regen.sh after a change)', /stepNoCard/.test(raw) && (await readFile('../backend/Api/Library/ImportCheck.locales.json', 'utf8')).includes('stepNoCard'), true);
  check('B … and still parses', (() => { try { return new vm.Script(raw) !== null; } catch (e) { return String(e); } })(), true);
}

/* -- C. the player ---------------------------------------------------------------------------------------------------------------------- */
const content = M.contentOfLibrary(lib, cards);
const idOf = (ref) => lib.byImportRef(`sc/${ref}`, 'entity').id;
const drawn = content.card(idOf('drawn'));
check('C a question drawn from the entries of the base has a card in a story', [drawn !== null, [6, 10, 14].includes(drawn?.answer.values[0])], [true, true]);
check('C … one without "correct" has none (the player and the check agree)', ['one', 'many', 'empty', 'good', 'none'].map((x) => content.card(idOf(x)) !== null), [false, false, false, true, true]);

/* -- D. a choice in which the learner answers --------------------------------------------------------------------------------------------- */
const choiceWorld = (config) => ({
  format: 'recreatio.cogita.course', version: 1, name: 'Talk',
  kinds: [{ ref: '@ta/k/slide', name: 'Slide', label: '{title}', fields: [{ key: 'title', label: 'Title', type: 'line' }, { key: 'text', label: 'Text', type: 'blocks' }] }],
  entities: ['ask', 'x', 'y'].map((x) => ({ ref: `@ta/s/${x}`, kinds: ['@ta/k/slide'], data: { title: `Slide ${x}`, text: [{ type: 'paragraph', text: `Words of ${x}.` }] } })),
  flows: [{ ref: '@ta/f', name: 'Talk', graph: {
    nodes: [{ id: 'c', type: 'choice', config: { of: '@ta/s/ask', hold: true, options: [{ label: 'I will help', hint: 'a promise' }, { label: 'Not now' }], ...config } },
      { id: 'x', type: 'show', config: { of: '@ta/s/x' } }, { id: 'y', type: 'show', config: { of: '@ta/s/y' } }, { id: 'end', type: 'end' }],
    edges: [{ id: 'e2', from: 'c', out: 'o0', to: 'x' }, { id: 'e3', from: 'c', out: 'o1', to: 'y' }, { id: 'e4', from: 'x', out: 'next', to: 'end' }, { id: 'e5', from: 'y', out: 'next', to: 'end' }]
  } }]
});
const kept = async (config, n) => {
  const base = await M.memoryBase(choiceWorld(config), { libraryId: `ta-${n}`, areaId: `ta-${n}-a` });
  if ('error' in base) return base.error;
  const c = base.writer.docs('flow')[0].data.graph.nodes.find((x) => x.id === 'c').config;
  const again = M.exportCourse(base.writer, 'Talk').flows[0].graph.nodes.find((x) => x.id === 'c').config;
  return { stored: [c.ask, c.hideWork], exported: [again.ask, again.hideWork], warnings: M.planImport(empty.writer, choiceWorld(config)).warnings.filter((x) => /"ask"|"hideWork"/.test(x)).length };
};
check('D "ask" and "hideWork" are kept and exported', await kept({ ask: 'What do you say to her?', hideWork: true }, 2), { stored: ['What do you say to her?', true], exported: ['What do you say to her?', true], warnings: 0 });
check('D "ask": false too; without them nothing is added', [(await kept({ ask: false }, 3)).exported, (await kept({}, 1))], [[false, null], { stored: [null, null], exported: [null, null], warnings: 0 }]);
check('D wrong values: the import says it', (await kept({ ask: 5, hideWork: 'yes' }, 4)).warnings, 2);
check('D an empty text is no text', [M.choiceAsk({ ask: '  ' }), M.choiceAsk({ ask: false }), M.choiceAsk({ ask: ' A ' })], [undefined, false, 'A']);

/* the same on the screen */
if (findBrowser() === null) console.log('SKIP no Edge or Chrome: the choice on the screen');
else {
  const FE = process.cwd().replace(/\\/g, '/');
  const work = await mkdtemp(join(tmpdir(), 'choice-ask-'));
  const { readdirSync } = await import('node:fs');
  const files = readdirSync(join(FE, 'src/locales/en')).filter((x) => x.endsWith('.json')).map((x) => x.slice(0, -5));
  await writeFile(join(work, 'dicts.ts'), `${files.map((n) => `import ${n} from '${FE}/src/locales/en/${n}.json';`).join('\n')}\n(globalThis as any).__recreatioI18n = { app: 'en', dicts: { en: { ${files.join(', ')} } }, loading: {}, loader: null, version: 1, listeners: new Set() };\n`);
  await writeFile(join(work, 'entry.ts'), `import './dicts';\nimport '${FE}/scripts/harness/choiceAsk.tsx';\n`);
  await build({
    entryPoints: { page: join(work, 'entry.ts') }, bundle: true, format: 'iife', platform: 'browser', outdir: join(work, 'out'), logLevel: 'error', jsx: 'automatic', nodePaths: [join(FE, 'node_modules')],
    loader: { '.json': 'json', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' }
  });
  const page = join(work, 'page.html');
  await writeFile(page, '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="out/page.css"></head><body><div id="root"></div><script src="out/page.js"></script></body></html>');
  const b = await launch({ page, width: 390, height: 844 });
  try {
    await b.size(390, 844, true);
    const see = async (config, name) => {
      await b.open(`config=${encodeURIComponent(JSON.stringify(config))}`, 200);
      await b.until("document.querySelector('[data-flow-option]') !== null || document.getElementById('err') !== null", 20_000);
      if (process.argv[2] !== undefined) { await b.sleep(500); await b.shot(join(process.argv[2], `choice-${name}.png`)); }
      return b.eval("({ line: document.querySelector('[data-flow-choice-ask]')?.textContent ?? null, own: document.querySelector('[data-flow-choice-ask]')?.dataset.flowChoiceAsk ?? null, work: [...document.querySelectorAll('[data-flow-option-work]')].map((x) => x.textContent), hints: document.querySelectorAll('[data-flow-option-hint]').length, options: document.querySelectorAll('[data-flow-option]').length })");
    };
    const usual = await see({}, 'usual');
    check('D on the screen without the keys: our line and what waits behind each option, as before', [usual.line, usual.own, usual.work.length, usual.options], ['Choose the road (1 of 2):', '0', 2, 2]);
    check('D "ask" and "hideWork": the author\'s line, nothing behind the options, the hint stays', await see({ ask: 'What do you say to her?', hideWork: true }, 'own'), { line: 'What do you say to her?', own: '1', work: [], hints: 1, options: 2 });
    check('D "ask": false — no line', (await see({ ask: false }, 'none')).line, null);
    check('D wrong values: ours stay', await see({ ask: 5, hideWork: 'yes' }, 'wrong').then((x) => [x.own, x.work.length]), ['0', 2]);
    const lesson = async (config) => { await b.open(`at=lesson&config=${encodeURIComponent(JSON.stringify(config))}`, 200); await b.until("document.querySelector('[data-lesson-option]') !== null", 20_000); return b.eval("document.querySelector('.cg-lesson-kicker')?.textContent ?? null"); };
    const said = await lesson({});
    check('D the class votes under the same words', [said !== null && said !== '', await lesson({ ask: 'What do you say to her?' }), await lesson({ ask: false })], [true, 'What do you say to her?', null]);
  } finally { await b.close(); await rm(work, { recursive: true, force: true }); }
}

/* -- E. the texts -------------------------------------------------------------------------------------------------------------------------- */
for (const l of ['en', 'de', 'pl']) {
  const f = JSON.parse(await readFile(`src/locales/${l}/cogitaDataFormat.json`, 'utf8'));
  const credit = f.layers.s03Credit;
  check(`E ${l}: the format says no card without "correct", an opinion is a "choice", and names "ask" and "hideWork"`, [/KEINE KARTE|NO CARD|NIE POWSTAJE KARTA/.test(credit), /"choice".*"of".*"hold".*"label".*"hint"/.test(credit), f.course.main.s30Type.includes('"ask": "') && f.course.main.s30Type.includes('"hideWork": true'), f.question.body.s22Calculator.split('"calculator": false').length > 1], [true, true, true, true]);
}
const good = await readFile('../templates/cogita/dobry-swiat-AI.md', 'utf8');
check('E guide-good-world: no "mode" for a known amount, an opinion is a "choice"', [/known amount[^\n]*no `"mode"`/.test(good), /opinion without a right answer is a `choice` step/.test(good)], [true, true]);
check('E no guide says any more that a question without "correct" is shown', (await Promise.all(['warstwy-AI', 'opowiesci-AI', 'ksiazka-AI'].map((n) => readFile(`../templates/cogita/${n}.md`, 'utf8')))).map((x) => /jest pokazywane i nigdy nie liczone — także w odcinku; przewidywanie z dobrą|`one`\/`many` without `correct`, a `predict` step\) never|i o opinię\)/.test(x)), [false, false, false]);

/* -- F. crossing out, the rule without a screen (on the screens: `app-none-right-check.mjs` H) -------------------------------------------- */
check('F crossed out and back; ticking one takes only its crossing away', [[...M.toggleOut(new Set([1]), 2)], [...M.toggleOut(new Set([1, 2]), 2)], [...M.withoutOut(new Set([1, 2]), 1)]], [[1, 2], [1], [2]]);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
