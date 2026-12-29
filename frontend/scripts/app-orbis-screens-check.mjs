/**
 * ORBIS — the learning screens (`orbis/ui/learn`, `orbis/ui/tree`) with a made-up session.
 *
 * Without a browser: the arena's data, the tree's shape and the suggestion, the one main action of a tower.
 * In a headless browser: every screen in every state, no page wider than 320 px, targets of 44 px, and each way walked by a
 * simulated person: right and wrong answers, "I don't know", leaving and coming back, where the focus goes.
 *
 *   node scripts/app-orbis-screens-check.mjs        (NO_BROWSER=1: the browser part is skipped)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findBrowser, launch } from './harness/cdp.mjs';
import { ANSWER, buildLearn } from './orbis-learn-look.mjs';

let failed = 0;
let passed = 0;
const check = (name, got, want = true) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

const workspace = await mkdtemp(join(tmpdir(), 'orbis-screens-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');

/* -- Pure ------------------------------------------------------------------------------------------------- */
{
  await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}orbis/ui/learn/arenaData';
export * from '${app}orbis/ui/tree/treeShape';
`);
  await build({ entryPoints: { pure: join(workspace, 'entry.ts') }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, outExtension: { '.js': '.mjs' }, logLevel: 'error', nodePaths: [join(process.cwd(), 'node_modules')] });
  const M = await import(pathToFileURL(join(workspace, 'pure.mjs')).href);

  const stand = (a, b) => [{ tower: 'p:1', right: a, of: 3, level: a === 3 ? 3 : 0 }, { tower: 'p:2', right: b, of: 4, level: 0 }];
  const name = (id) => id;
  const before = M.guardiansOf(stand(2, 0), name), after = M.guardiansOf(stand(3, 2), name);
  check('arena: a guardian holds what is not right yet', before.map((g) => [g.lights, g.taken, g.gaveWay]), [[1, 2, false], [4, 0, false]]);
  const m = M.momentOf(before, after, 'p:1', true, 7);
  check('arena: a right answer puts out one light per topic and the won tower comes over', [m.kind, m.putOut, m.gaveWay], ['right', ['p:1', 'p:2', 'p:2'], ['p:1']]);
  check('arena: a wrong answer is a moment of the asker', M.momentOf(before, before, 'p:2', false, 7).kind, 'wrong');
  check('arena: nothing changed, nothing moves', M.momentOf(before, before, 'p:2', true, 7), null);
  check('arena: influence in topics and towers', M.reachOf([{ tower: 'a' }, { tower: 'a' }, { tower: 'b' }]), { groups: 3, towers: 2 });

  const node = (tower, state, needs, above, goal = false) => [tower, { tower, state, needs, above, goal }];
  const tree = {
    nodes: new Map([node('d', 'later', ['b', 'c'], [], true), node('b', 'done', ['a'], ['d']), node('c', 'now', ['x'], ['d']), node('a', 'done', [], ['b']), node('x', 'done', [], ['c'])]),
    order: ['c', 'd'], goals: []
  };
  const folded = M.shapeOf(tree, new Set());
  check('tree: a finished branch is folded away, goals on top', [folded.rows[0], folded.rows.flat().includes('a'), folded.folded.get('b')], [['d'], false, 1]);
  const open = M.shapeOf(tree, new Set(['b']));
  check('tree: opened again it shows, every tower once', [open.rows.flat().length, new Set(open.rows.flat()).size], [5, 5]);
  check('tree: below what builds on it', open.rows.findIndex((r) => r.includes('a')) > open.rows.findIndex((r) => r.includes('b')));
  check('tree: the next one stays in the branch', [M.nextOf(tree), M.nextOf(tree, 'x')], ['c', 'c']);
}

if (process.env.NO_BROWSER === '1') {
  console.log('browser part skipped');
} else if (findBrowser() === null) {
  check('a browser is there (or NO_BROWSER=1)', false);
} else {
  const page = await buildLearn(workspace);
  const b = await launch({ page, width: 1100, height: 800 });
  const ev = (expr) => b.eval(expr);
  const text = () => ev('document.body.innerText');
  const has = (selector, ms = 6000) => b.until(`!!document.querySelector(${JSON.stringify(selector)})`, ms);
  const press = async (selector) => { if (!(await has(selector))) return false; await ev(`document.querySelector(${JSON.stringify(selector)}).click()`); await b.sleep(150); return true; };
  const path = () => ev("document.querySelector('[data-path]')?.dataset.path");
  const focused = () => ev("(() => { const a = document.activeElement; return a === document.body || !a ? 'body' : a.tagName + (a.closest('[data-orl-question]') ? ' in question' : '') + (a.dataset.cardNext !== undefined ? ' next' : ''); })()");
  const open = async (query, wait = 400) => { await b.open(query, 100); await has('[data-path]'); await b.sleep(wait); };
  /** Answers the question on screen and waits until it has been taken in. */
  const say = async (right) => {
    if (!(await has('[data-orl-question] .cg-face:not(:has(.cg-verdict))'))) return false;
    const n = await ev('window.__look.answers.length');
    await ev(ANSWER(right));
    return b.until(`window.__look.answers.length > ${n}`, 5000);
  };
  /** Right answers until something else stands there. */
  const allRight = async (stop, max = 14) => {
    for (let i = 0; i < max; i += 1) {
      if (await ev(`!!document.querySelector(${JSON.stringify(stop)})`)) return true;
      if (await ev("!!document.querySelector('[data-orl-question] .cg-face:not(:has(.cg-verdict))')")) await say(true);
      await b.sleep(1800);
    }
    return has(stop, 500);
  };

  /* -- Every screen in every state, narrow and wide -------------------------------------------------------- */
  const screens = [
    ['tower/p:4', 'fresh', '[data-orl-main]'], ['tower/p:4', 'ready', '[data-orl-main]'], ['tower/p:4', 'due', '[data-orl-main="refresh"]'],
    ['tower/p:4', 'fallen', '[data-orl-level="-1"]'], ['tower/p:4', 'expert', '[data-orl-level="3"]'], ['tower/p:4', 'loading', '[data-loading]'],
    ['tower/p:4', 'trouble', '[data-orl-retry]'], ['tower/p:4/ask', 'ready', '[data-orl-question]'], ['tower/p:4/ask', 'loading', '[data-loading]'],
    ['tower/p:4/ask', 'trouble', '[data-orl-retry]'], ['arena/p:r2', 'ready', '[data-orl-question]'], ['repeat', 'due', '[data-orl-intro]'],
    ['repeat', 'fresh', '[data-orl-nothing]'], ['tree', 'fresh', '[data-ort-picker]'], ['tree', 'tree', '[data-ort-tower]'], ['tree', 'treedue', '[data-ort-offer]'],
    ['tree', 'large', '.ort-region'], ['tree', 'reached', '[data-ort-reached]'], ['tree', 'empty', '[data-ort-picker]']
  ];
  for (const lang of ['en', 'de', 'pl']) {
    const narrow = [], missing = [], keys = [], small = [];
    await b.size(320, 700, true);
    for (const [screen, state, mark] of screens) {
      await open(`screen=${screen}&state=${state}&lang=${lang}&mode=${lang === 'de' ? 'dark' : 'light'}`, 350);
      const at = `${screen} ${state}`;
      if (!(await has(mark, 4000))) missing.push(at);
      const wide = await ev('document.documentElement.scrollWidth');
      if (wide > 320) narrow.push(`${at}: ${wide}`);
      if (/orbis[A-Za-z]+\.|\{[a-z]+\}/.test(await text())) keys.push(at);
      small.push(...await ev(`[...document.querySelectorAll('.orl button, .orl label.ort-pick, .orl input[type=search]')].filter((e) => e.closest('.cg-face') === null && e.getClientRects().length > 0 && e.getBoundingClientRect().height < 43.5).map((e) => ${JSON.stringify(at + ': ')} + e.className + ' ' + Math.round(e.getBoundingClientRect().height))`));
    }
    check(`${lang}: every screen and state is drawn`, missing, []);
    check(`${lang}: nothing wider than 320 px`, narrow, []);
    check(`${lang}: no key and no unfilled place`, keys, []);
    check(`${lang}: targets of 44 px`, small, []);
  }
  await b.size(1100, 800);

  /* -- The words of a tower ---------------------------------------------------------------------------------- */
  await open('screen=tower/p:4&state=due');
  check('tower: level, the count of topics and each topic in words', /You know this tower[\s\S]*2 secure · 2 due[\s\S]*Due for repetition/.test(await text()));
  await open('screen=tower/p:4&state=fallen');
  check('tower fallen: said without blame, one action to refresh', /Refresh it, and it stands again/.test(await text()) && (await ev("document.querySelectorAll('.orl-actions .wk-btn:not(.wk-btn-quiet)').length")) === 1);
  await open('screen=tower/p:4&state=fresh');
  check('tower fresh: the main action is to learn; prerequisites are links, nothing is locked', [await ev("document.querySelector('[data-orl-main]').dataset.orlMain"), await ev("document.querySelectorAll('[data-orl-missing]').length"), /Nothing is locked/.test(await text())], ['learn', 2, true]);
  await press('[data-orl-missing="p:3"]');
  check('tower: a prerequisite opens its tower', await path(), 'tower/p:3');

  /* -- The tower's way: explanation, practice, show, leave, come back ---------------------------------------- */
  await open('screen=tower/p:4&state=fresh');
  await press('[data-orl-main]');
  check('slides: the first stands and has the focus', [await ev("document.querySelector('[data-orl-count]').textContent"), await ev("document.activeElement.hasAttribute('data-orl-slides')")], ['1 of 3', true]);
  await b.key('ArrowRight'); await b.sleep(100);
  await b.key('ArrowRight'); await b.sleep(100);
  await b.key('ArrowLeft'); await b.sleep(100);
  check('slides: arrow keys go on and back', await ev("document.querySelector('[data-orl-count]').textContent"), '2 of 3');
  const word = async () => { await press('.orl-slide .cg-markup a, .orl-slide .cg-markup button'); return ev("document.querySelector('[data-reference]')?.innerText ?? ''"); };
  check('slides: a tapped word says what it is, from the Lexicon of the slide’s own layer', /Said by made-base\./.test(await word()));
  check('…its buttons are big enough for a finger', await ev("[...document.querySelectorAll('[data-reference] .wk-btn')].map((x) => x.getBoundingClientRect().height >= 43)"), [true, true]);
  if (process.env.SHOT_REFERENCE) await b.shot(process.env.SHOT_REFERENCE);
  await ev(`(() => { const s = document.querySelector('.orl-slide'); const o = { bubbles: true, pointerType: 'touch', clientY: 200 };
    s.dispatchEvent(new PointerEvent('pointerdown', { ...o, clientX: 250 })); s.dispatchEvent(new PointerEvent('pointerup', { ...o, clientX: 90 })); })()`);
  await b.sleep(150);
  check('slides: a swipe goes on', await ev("document.querySelector('[data-orl-count]').textContent"), '3 of 3');
  check('slides: the same shelf name in a layer above is that layer’s Lexicon', [await ev("document.querySelector('[data-reference]') === null"), /Said by made-upper\./.test(await word())], [true, true]);
  await press('[data-orl-next]');
  check('practice: announced as not counting for winning', (await has('[data-orl-practice]')) && /do not count for conquering/.test(await text()));
  await say(false);
  check('practice: after a wrong answer what is right and why stays, the focus on the explanation', [await has('[data-card-next]'), /Velocity changes only when a net force acts/.test(await text()), await ev("document.activeElement.classList.contains('cg-explanation')")], [true, true, true]);
  check('…options, then the word about it, then why, then Next', await ev(`(() => { const q = document.querySelector('[data-orl-question]'); const y = ['.cg-options', '.cg-verdict', '.cg-explanation', '[data-card-next]'].map((s) => q.querySelector(s).getBoundingClientRect()); return y.every((r, i) => i === 0 || r.top >= y[i - 1].bottom - 1) && q.querySelectorAll('[data-card-next]').length === 1; })()`));
  await press('[data-card-next]');
  await say(true);
  check('practice: a right answer goes straight on', await has('[data-orl-ready]', 4000));
  check('practice: went to the session as practice', await ev('[window.__look.practised.length, window.__look.answers.every((a) => a.way === "path")]'), [2, true]);
  check('ready: the focus is on its heading', await ev("document.activeElement.tagName"), 'H2');
  await press('[data-orl-ready] [data-orl-main]');
  check('ready: the step to the questions', await path(), 'tower/p:4/ask');
  await has('[data-orl-question]'); await b.sleep(200);
  check('questions: the focus is in the question', /in question$/.test(await focused()));
  const first = await ev("document.querySelector('[data-orl-question]').dataset.orlQuestion");
  await say(true);
  await b.until(`document.querySelector('[data-orl-question]')?.dataset.orlQuestion !== ${JSON.stringify(first)}`, 4000);
  check('questions: straight on, with a quiet line about what got better', /topic/.test(await ev("document.querySelector('[data-orl-gains]').textContent")));
  await press('[data-orl-back]');
  check('leaving in the middle goes to the tower and keeps the answers', [await path(), await ev('window.__look.answers.filter((a) => a.way === "tower").length')], ['tower/p:4', 1]);
  await has('[data-orl-main]'); await b.sleep(150);
  await ev("window.__go('tower/p:4/ask')");
  await has('[data-orl-question]');
  const n = await ev('window.__look.answers.length');
  await press('[data-orl-unknown]');
  check('"I don\'t know": saved as not right, the answer is shown, Next has the focus', [await ev(`window.__look.answers.length - ${n}`), await ev('window.__look.answers.at(-1).right'), await has('[data-orl-answer]'), await ev("/cg-explanation|orl-answer/.test(document.activeElement.className)")], [1, 0, true, true]);
  check('…no verdict, no cross, a neutral line with the answer', await ev("(() => { const q = document.querySelector('[data-orl-question]'); return [!!q.querySelector('.cg-verdict'), /✗|No answer/.test(q.innerText), /Here is the answer:|The statement is (true|false)\\./.test(q.innerText)]; })()"), [false, false, true]);
  await press('[data-card-next]');
  check('questions: the run ends with where the tower stands', await allRight('[data-orl-end="tower"]'));
  check('end: the focus is on the heading, one next step', [await ev('document.activeElement.tagName'), await ev("document.querySelectorAll('[data-orl-end] .wk-btn').length")], ['H1', 1]);
  await press('[data-orl-end] [data-orl-main]');
  check('end: back to the tower', await path(), 'tower/p:4');

  /* -- Reading time --------------------------------------------------------------------------------------- */
  await open('screen=tower/p:4/ask&state=ready');
  const q1 = await ev("document.querySelector('[data-orl-question]').dataset.orlQuestion");
  await say(true);
  await b.sleep(2000);
  check('a right answer with an explanation in the tower waits to be read', await ev("[document.querySelector('[data-orl-question]').dataset.orlQuestion, document.querySelector('.cg-explanation')?.getClientRects().length > 0]"), [q1, true]);
  await ev("document.querySelector('.cg-explanation').click()");
  check('…a tap goes on at once', await b.until(`document.querySelector('[data-orl-question]')?.dataset.orlQuestion !== ${JSON.stringify(q1)}`, 700));
  await open('screen=tower/p:4/ask&state=ready');
  await say(false);
  await b.key('Enter');
  check('Enter goes on from the explanation', await b.until(`document.querySelector('[data-orl-question]')?.dataset.orlQuestion !== ${JSON.stringify(q1)}`, 1500));

  /* -- Bridge ------------------------------------------------------------------------------------------------ */
  await open('screen=tower/p:4&state=ready');
  await press('[data-orl-bridge]');
  await press('[data-orl-next]');
  await press('[data-orl-next]');
  check('bridge: read to the end it counts as seen and is not offered again', [await ev('window.__look.bridges'), await has('[data-orl-main]'), await ev("!!document.querySelector('[data-orl-bridge]')")], [['b1'], true, false]);

  /* -- Arena -------------------------------------------------------------------------------------------------- */
  await open('screen=arena/p:r2&state=ready', 900);
  check('arena: the picture stands, the influence in words', [await has('[data-orl-arena="3"] .cg-arena', 8000), /A right answer strengthens 3 topics in 3 towers/.test(await text())], [true, true]);
  await say(false);
  await press('[data-card-next]');
  check('arena: the round ends with the towers won and their level', await allRight('[data-orl-end="arena"]'));
  check('arena: …in words', /of 3 towers are yours|of 3 tower is yours/.test(await text()));

  /* -- Repetition --------------------------------------------------------------------------------------------- */
  await open('screen=repeat&state=due');
  check('repetition: says first how many questions', /\d+ questions if everything is right/.test(await text()) && (await ev('window.__look.answers.length')) === 0);
  await press('[data-orl-start]');
  check('repetition: ends with what is secure and until when', (await allRight('[data-orl-end="repeat"]')) && /Secure until/.test(await text()));

  await open('screen=tower/p:4&state=due');
  await press('[data-orl-main="refresh"]');
  check('refresh: the repetition of this tower runs on its page and leads back', [await path(), await allRight('[data-orl-end="repeat"]'), (await press((await has('[data-orl-end] .wk-btn-line', 1500)) ? '[data-orl-end] .wk-btn-line' : '[data-orl-end] [data-orl-main]')) && (await has('[data-orl-main]')), await path()], ['tower/p:4', true, true, 'tower/p:4']);

  /* -- Tree --------------------------------------------------------------------------------------------------- */
  await open('screen=tree&state=fresh');
  await press('[data-ort-pick="region:p:r2"]');
  await press('[data-ort-save]');
  check('tree: a goal is chosen and saved', [await ev('window.__look.goals'), await has('[data-ort-tower]')], [[{ kind: 'region', id: 'p:r2' }], true]);
  check('tree: every tower once, one main action', [await ev("(() => { const a = [...document.querySelectorAll('[data-ort-tower]')].map((e) => e.dataset.ortTower); return a.length === new Set(a).size; })()"), await ev("document.querySelectorAll('.orl-actions .wk-btn').length")], [true, 1]);
  check('tree: states are words, not colour alone', await ev("[...document.querySelectorAll('[data-ort-tower] .ort-state')].every((e) => e.textContent.trim().length > 3)"));
  await press('[data-orl-main="next"]');
  await has('[data-ort-ask]');
  await press('[data-orl-unknown]');
  check('tree: "I don\'t know this yet" leads to the explanation, no answer recorded', [await has('[data-ort-explain]'), await ev('window.__look.answers.length')], [true, 0]);
  await press('[data-orl-next]'); await press('[data-orl-next]'); await press('[data-orl-next]');
  check('tree: after the explanation asked once more', (await has('[data-ort-ask]')) && /Once more/.test(await text()));
  await say(false);
  await press('[data-card-next]');
  await say(false);
  await press('[data-card-next]');
  check('tree: two mistakes of three and the explanation comes by itself', await has('[data-ort-explain]'));
  await press('[data-orl-next]'); await press('[data-orl-next]'); await press('[data-orl-next]');
  check('tree: shown enough, on to the next', await allRight('[data-ort-passed]'));
  check('tree: …the focus on its heading', await ev('document.activeElement.tagName'), 'H2');
  await press('[data-ort-totree]');
  check('tree: back in the tree the tower is done', await b.until("!!document.querySelector('[data-ort-state=\"done\"]')", 4000));

  await open('screen=tree&state=tree');
  await press('[data-ort-tower="p:4"]');
  check('tree: any other tower can be opened', await has('[data-ort-ask="p:4"]'));
  await press('[data-orl-back]');
  check('tree: leaving a visit returns to the tree', await has('[data-ort-tower]'));

  await open('screen=tree&state=treedue', 600);
  check('tree: a repetition is offered on opening, with its length', (await has('[data-ort-offer]')) && /2 questions if everything is right/.test(await text()));
  await press('[data-ort-later]');
  check('tree: "later" goes on to the tree', await has('[data-ort-tower]'));
  await ev('(() => { const real = Date.now; Date.now = () => real() + 31 * 60000; })()');
  await press('[data-orl-main="next"]');
  const offers = await ev('window.__look.offers');
  check('tree: after half an hour offered again, only between two towers', (await ev('window.__look.offers')) === offers && (await allRight('[data-ort-offer]', 8)));
  await press('[data-orl-start]');
  check('tree: the repetition runs and leads on', (await allRight('[data-orl-end="tree-repeat"]', 6)) && (await press('[data-orl-end] [data-orl-main]')) && (await has('[data-ort-passed]')));

  /* -- Trouble and offline ------------------------------------------------------------------------------------ */
  await open('screen=tower/p:4&state=trouble');
  await press('[data-orl-retry]');
  check('trouble: a sentence and try again, which works', await has('[data-orl-main]'));
  await open('screen=tower/p:4/ask&state=offline');
  await say(true);
  await b.sleep(1500);
  check('waiting answers are not mentioned at once', await has('.orl-waiting', 200), false);
  check('offline: the way goes on and says what waits, after half a minute', await b.until("!!document.querySelector('.orl-waiting')", 33000));
  await open('screen=tower/p:4/ask&state=offline');
  await ev("Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }); window.dispatchEvent(new Event('offline'))");
  await say(true);
  check('…at once when the browser says it is offline', await b.until("!!document.querySelector('.orl-waiting')", 1500));

  check('no errors in the page', b.problems.filter((p) => !/WebGL|GL Driver|swiftshader/i.test(p)).slice(0, 5), []);
  await b.close();
}

await rm(workspace, { recursive: true, force: true }).catch(() => undefined);
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
