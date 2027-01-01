/**
 * ORBIS — questions and slides: every supported form gives a card, a right and a wrong answer, the key of the known
 * mistake (stable under reordering and in another language), every fault, every warning; SlideFace rendered to text.
 *
 *   node scripts/app-orbis-questions-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

let failed = 0;
let passed = 0;
const check = (name, got, want = true) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; return; }
  failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
};
const work = await mkdtemp(join(tmpdir(), 'app-orbis-questions-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(work, 'entry.ts'), `
export * from '${app}orbis/questions/card';
export * from '${app}orbis/questions/answerKey';
export * from '${app}orbis/questions/connecting';
export * from '${app}orbis/ui/wordsOf';
export * from '${app}orbis/ui/SlideFace';
export { checkCard } from '${app}cogita/cards';
export { createElement } from 'react';
export { renderToStaticMarkup } from 'react-dom/server';
`);
await build({
  entryPoints: [join(work, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(work, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const O = await import(pathToFileURL(join(work, 'entry.mjs')).href);

check('wordsOf', [O.wordsOf('x', 'de', 'en'), O.wordsOf({ en: 'a', de: 'b' }, 'de', 'en'), O.wordsOf({ en: 'a' }, 'de', 'en'), O.wordsOf({ pl: 'c' }, 'de', 'en'), O.wordsOf(undefined, 'de', 'en')], ['x', 'b', 'a', 'c', '']);

/* == Forms: card, right, wrong → key, partly right ================================================================ */
const shownIndex = (card, text) => card.answer.options.indexOf(text);
const pos = (list, text) => list.indexOf(text);
const pairsGiven = (card, pairs) => pairs.map(([l, r]) => [pos(card.answer.left, l), pos(card.answer.right, r)]);

/** `tries`: [given (or a function of the card), authored wrong answer it matches, or null for an unknown mistake]. */
function form(name, ask, authored, right, tries, language = 'en') {
  check(`${name} no faults`, O.faultsOf(ask), []);
  const card = O.cardOf({ ask, name, n: 1 }, 'seed', language, 'en');
  check(`${name} card`, card !== null);
  if (card === null) return;
  const made = authored.map((a) => O.mistakeKey(ask, a, 'en'));
  check(`${name} keys`, made.filter((m) => 'fault' in m), []);
  const mistakes = made.map((m, i) => ({ answer: m.key, loss: { g: 0.1 * (i + 1) } }));
  const of = (x) => (typeof x === 'function' ? x(card) : x);
  check(`${name} right`, [O.checkCard(card, of(right)).correct, O.matchMistake(ask, mistakes, of(right), O.checkCard(card, of(right)), { card, language, world: 'en' }) ?? null], [true, null]);
  tries.forEach(([given, wanted], i) => {
    const g = of(given);
    const outcome = O.checkCard(card, g);
    check(`${name} wrong ${i}`, outcome.correct, false);
    check(`${name} match ${i}`, O.matchMistake(ask, mistakes, g, outcome, { card, language, world: 'en' }) ?? null, wanted === null ? null : mistakes[wanted].answer);
  });
  return card;
}

form('text', { prompt: 'Who?', answers: ['Newton'] }, ['Leibniz', ['Hooke', 'Robert Hooke']], 'newton', [['leibniz', 0], ['Robert Hooke', 1], ['Galilei', null], ['', null]]);
form('number', { form: 'number', prompt: 'g?', answers: ['9.81'], tolerance: 0.05 }, [9.9, 10], '9,8', [['9,9', 0], ['10.02', 1], ['3', null]]);
form('date', { form: 'date', prompt: 'When?', answers: ['1687'], precision: 'year' }, ['1678', 1700], '1687', [['1678', 0], ['1700', 1], ['1500', null]]);
form('gap typed', { form: 'gap', prompt: 'Force is mass times [[acceleration]].' }, ['velocity'], 'acceleration', [['Velocity', 0], ['speed', null]]);
form('gap several', { form: 'gap', prompt: '[[Force]] is mass times [[acceleration]].' }, [{ gap: 0, answer: 'Work' }, { gap: 1, answer: 'velocity' }], ['Force', 'acceleration'],
  [[['Force', 'velocity'], 1], [['Work', 'acceleration'], 0], [['x', 'y'], null]]);
const gapChoice = { form: 'gap', prompt: { en: 'The sun is a [[star]].', de: 'Die Sonne ist ein [[Stern]].' }, choices: [{ en: ['planet', 'moon'], de: ['Planet', 'Mond'] }] };
form('gap choice (de)', gapChoice, ['moon'], ['Stern'], [[['Mond'], 0], [['Planet'], null]], 'de');
const one = { form: 'one', prompt: { en: 'Heaviest?', de: 'Am schwersten?' }, options: { en: ['iron', 'gold', 'wood'], de: ['Eisen', 'Gold', 'Holz'] }, correct: [1] };
form('one', one, ['iron', 2], (c) => shownIndex(c, 'gold'), [[(c) => shownIndex(c, 'iron'), 0], [(c) => shownIndex(c, 'wood'), 1]]);
form('one (de)', one, ['iron', { de: 'Holz' }], (c) => shownIndex(c, 'Gold'), [[(c) => shownIndex(c, 'Eisen'), 0], [(c) => shownIndex(c, 'Holz'), 1]], 'de');
const many = { form: 'many', prompt: 'Planets?', options: ['Mars', 'Moon', 'Venus', 'Sun'], correct: [0, 2] };
const tick = (...names) => (c) => names.map((n) => shownIndex(c, n));
const manyCard = form('many', many, ['Moon', ['Mars', 'Moon'], { missed: 'Venus' }, []], tick('Mars', 'Venus'),
  [[tick('Mars', 'Moon'), 1], [tick('Mars', 'Venus', 'Moon'), 0], [tick('Mars'), 2], [[-1], 3], [tick('Sun', 'Venus'), null], [[], null]]);
check('many partly right', O.checkCard(manyCard, tick('Mars')(manyCard)).correctness, 0.75);
form('truefalse', { form: 'truefalse', prompt: 'The sun is a planet.', value: false }, [true], false, [[true, 0]]);
const match = { form: 'match', prompt: 'Charge', left: { en: ['proton', 'neutron', 'electron'], de: ['Proton', 'Neutron', 'Elektron'] }, right: ['+1', '0', '-1'] };
form('match', match, [['proton', '0'], { left: 'electron', right: '+1' }], (c) => pairsGiven(c, [['proton', '+1'], ['neutron', '0'], ['electron', '-1']]),
  [[(c) => pairsGiven(c, [['proton', '0'], ['neutron', '+1'], ['electron', '-1']]), 0], [(c) => pairsGiven(c, [['electron', '+1']]), 1], [(c) => pairsGiven(c, [['neutron', '-1']]), null]]);
form('match (de)', match, [['proton', '0']], (c) => pairsGiven(c, [['Proton', '+1'], ['Neutron', '0'], ['Elektron', '-1']]),
  [[(c) => pairsGiven(c, [['Proton', '0']]), 0]], 'de');
form('order', { form: 'order', prompt: 'Order', items: ['one', 'two', 'three'] }, [{ first: 'three', then: 'one' }, ['two', 'one', 'three']], ['one', 'two', 'three'],
  [[['two', 'one', 'three'], 1], [['three', 'two', 'one'], 0], [['one', 'three', 'two'], null]]);
form('build', { form: 'build', prompt: 'Build', items: ['F', '=', 'm', 'a'], extra: ['v', '+'] }, [{ uses: 'v' }, ['F', '=', 'm', '+', 'a'], { first: 'a', then: 'm' }], ['F', '=', 'm', 'a'],
  [[['F', '=', 'm', 'v'], 0], [['F', '=', 'm', '+', 'a'], 1], [['F', '=', 'a', 'm'], 2], [['F'], null]]);
form('point', { form: 'point', prompt: 'Where?', place: { lat: 50, lon: 20 }, radius: 10000 }, [{ lat: 52, lon: 21 }], { lat: 50, lon: 20.01 }, [[{ lat: 52.02, lon: 21 }, 0], [{ lat: 0, lon: 0 }, null]]);
const drawing = { vars: [{ name: 'x', value: 0 }], controls: [{ type: 'slider', var: 'x', min: 0, max: 10, step: 1, label: 'x' }], elements: [{ type: 'circle', x: 10, y: 10, r: 5 }] };
const interactive = { form: 'interactive', prompt: 'Set x to 3', drawing, goal: 'x == 3' };
check('interactive no faults', O.faultsOf(interactive), []);
check('interactive card', O.cardOf({ ask: interactive, name: 'i', n: 1 }, 's', 'en')?.answer.form, 'interactive');
const sums = { form: 'one', prompt: '{a}+1?', params: [{ name: 'a', values: [2, 5] }], options: ['{a + 1}', '{a}', '{a + 2}'], correct: [0] };
check('params no faults', O.faultsOf(sums), []);
{
  const card = O.cardOf({ ask: sums, name: 'p', n: 1 }, 's', 'en');
  const key = O.mistakeKey(sums, 1, 'en').key;
  const a = card.params.a;
  const given = shownIndex(card, String(a));
  check('params key is the template', key, 'has:"{a}"');
  check('params match', O.matchMistake(sums, [{ answer: key, loss: {} }], given, O.checkCard(card, given), { card, language: 'en', world: 'en' }), key);
}

/* == Keys stay when options are reordered and in another language ================================================== */
const turned = { ...one, options: { en: ['wood', 'iron', 'gold'], de: ['Holz', 'Eisen', 'Gold'] }, correct: [2] };
check('reordered key', O.mistakeKey(turned, 'iron', 'en'), O.mistakeKey(one, 'iron', 'en'));
check('other language key', O.mistakeKey(one, 'Eisen', 'en'), { key: 'has:"iron"' });
check('option index stable', O.resolveAsk({ options: [{ en: 'a', de: 'A' }, { en: 'b' }] }, 'de', 'en').options, ['A', 'b']);

/* == Faults ======================================================================================================== */
const has = (name, ask, part) => check(`fault ${name}`, O.faultsOf(ask).some((f) => f.includes(part)), true);
has('unknown', { form: 'nope' }, 'no question form');
has('flash', { form: 'flash', prompt: 'x', back: ['y'] }, 'alone');
check('flash has no card', O.cardOf({ ask: { form: 'flash', prompt: 'x', back: ['y'] }, name: 'f', n: 1 }, 's', 'en'), null);
has('code', { form: 'code', task: 't' }, 'laboratory');
for (const f of ['lines', 'label', 'span']) has(f, { form: f, prompt: 'x' }, 'passage');
has('graphic', { form: 'one', prompt: 'x', options: ['a', 'b'], correct: [0], drawing: '@atom' }, 'drawing');
has('scene', { form: 'interactive', sceneTask: {}, drawing }, 'scene');
has('show', { ...match, show: 2 }, 'all pairs');
has('entries', { prompt: 'x', params: [{ name: 'a', entry: { kind: 'person' } }], answers: ['y'] }, 'knowledge base');
has('same option', { form: 'one', prompt: 'x', options: ['a', 'a'], correct: [0] }, 'same text');
has('same side', { form: 'match', prompt: 'x', left: ['a', 'b'], right: ['c', 'c'] }, 'twice');
has('no goal', { form: 'interactive', drawing }, 'no goal');
has('no card', { form: 'interactive', goal: 'x', drawing: '{}' }, 'cannot be asked');
has('languages', { ...one, options: { en: ['a', 'b'], de: ['a'] } }, 'same number');
has('app problem', { form: 'one', prompt: 'x', options: ['a'], correct: [0] }, 'two options');
const faultOf = (ask, authored) => 'fault' in O.mistakeKey(ask, authored, 'en');
check('mistake: no such option', faultOf(one, 'silver'), true);
check('mistake: right option', faultOf(one, 'gold'), true);
check('mistake: right set', faultOf(many, ['Venus', 'Mars']), true);
check('mistake: not missable', faultOf(many, { missed: 'Moon' }), true);
check('mistake: right text', faultOf({ prompt: 'x', answers: ['Newton'] }, 'NEWTON'), true);
check('mistake: right number', faultOf({ form: 'number', prompt: 'x', answers: ['5'], tolerance: 1 }, 6), true);
check('mistake: right date', faultOf({ form: 'date', prompt: 'x', answers: ['1687'] }, '1687'), true);
check('mistake: right bool', faultOf({ form: 'truefalse', prompt: 'x', value: true }, true), true);
check('mistake: right pair', faultOf(match, ['proton', '+1']), true);
check('mistake: right order', faultOf({ form: 'order', prompt: 'x', items: ['a', 'b'] }, ['a', 'b']), true);
check('mistake: order pair', faultOf({ form: 'order', prompt: 'x', items: ['a', 'b'] }, { first: 'a', then: 'b' }), true);
check('mistake: which gap', faultOf({ form: 'gap', prompt: '[[a]] [[b]]' }, 'c'), true);
check('mistake: not a choice', faultOf(gapChoice, 'comet'), true);
check('mistake: varies', faultOf({ form: 'number', prompt: '{a}', params: [{ name: 'a', values: [1] }], answers: ['{a}'] }, 3), true);
check('mistake: no table', faultOf(interactive, 'x'), true);

/* == Warnings ====================================================================================================== */
const codes = (q) => O.connectingWarnings({ covers: [], mistakes: [], direct: ['L:1#1'], ...q }, 'en').map((w) => w.code);
const long = { form: 'one', prompt: 'x', options: ['no', 'because the pressure falls with height'], correct: [1] };
check('lengths, longest right, no mistake', codes({ ask: long }), ['optionLengths', 'rightLongest', 'noMistake']);
check('mistake named', codes({ ask: long, mistakes: [{ answer: 'has:"no"', loss: {} }] }), ['optionLengths', 'rightLongest']);
check('easy guess', codes({ ask: { form: 'truefalse', prompt: 'x', value: true }, covers: [['L:2#1', 0.5], ['L:3#1', 0.5]] }), ['easyGuess']);
check('many towers', codes({ ask: { prompt: 'x', answers: ['y'] }, direct: ['L:1#1', 'L:2#1', 'L:3#1', 'L:4#1'] }), ['manyTowers']);
check('quiet', codes({ ask: { form: 'one', prompt: 'x', options: ['iron', 'gold'], correct: [1] }, mistakes: [{ answer: 'has:"iron"', loss: {} }] }), []);

/* == SlideFace ===================================================================================================== */
/* The server renderer only says that layout effects do not run there. */
const error = console.error;
console.error = (...a) => { if (!String(a[0]).includes('useLayoutEffect')) error(...a); };
const slide = (more, lookup) => O.renderToStaticMarkup(O.createElement(O.SlideFace, { slide: { n: 1, name: 's', text: '', ...more }, language: 'de', fallback: 'en', identity: 't:1', lookup }));
const text = slide({ text: { en: 'hello', de: '## Titel\n\nDie [[Trägheit|lex:inertia]] bleibt.\n\n![Ein Satz.|bib:newton, S. 3]' } },
  { term: (ref) => (ref === 'lex:inertia' ? { title: 'Inertia' } : undefined), openTerm: () => undefined, quote: () => ({ origin: 'Newton, Principia' }) });
check('slide heading', text.includes('Titel</h'), true);
check('slide term is a button', /<button[^>]*lib-own-ref[^>]*>Trägheit<\/button>/.test(text), true);
check('slide quote', text.includes('Ein Satz.') && text.includes('Newton, Principia, S. 3'), true);
const quoted = (more) => slide({ text: '![Ein Satz.|bib:newton, S. 3]' }, { quote: () => ({ origin: 'Newton, Principia, S. 3' }), ...more });
check('slide quote: its place once', [quoted({}).match(/S\. 3/g).length, /figcaption>— Newton/.test(quoted({}))], [1, true]);
check('slide quote: the way to its source', /figcaption>— <button[^>]*>Newton, Principia, S\. 3<\/button>/.test(quoted({ openQuote: () => undefined })), true);
check('slide term unreadable keeps its words', slide({ text: 'Die [[Trägheit|lex:x]].' }).includes('Trägheit') , true);
check('slide table', slide({ text: '| a | b |\n|---|---|\n| 1 | 2 |' }).includes('<table'), true);
check('slide drawing', slide({ text: 'x', drawing }).includes('data-slide-drawing="ok"'), true);
const picture = slide({ text: 'x', image: { file: 'f', mime: 'image/png', alt: { en: 'A map', de: 'Eine Karte' } } });
check('slide picture alt', picture.includes('aria-label="Eine Karte"'), true);

await rm(work, { recursive: true, force: true });
console.log(`${passed} ok, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
