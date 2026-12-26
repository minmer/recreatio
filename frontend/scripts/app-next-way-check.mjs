/**
 * 2026-12-26 (documentation/COGITA-ORDER.md §4, H "Package 3") — THE LEARNER'S WAY, IN THE BROWSER: a made-up learner is led by the card
 * "next" alone from the first opening of a small world to the review (`harness/nextWay.tsx`, the real page of a knowledge base):
 *   choose a region → arena → lost → the path, left in the middle → card → path → arena won → region conquered → story → towers →
 *   laboratory → nothing left → later: the round of what fades → reviews page → progress
 * and nowhere stands a page without a next step. Then the card outside the base (start page, class). Afterwards the entrance, the reviews and the end of a story on a desk, dark, in German and
 * Polish and with reduced motion.
 *
 *   node scripts/app-next-way-check.mjs              everything (about three minutes)
 *   PART=way|home|looks node scripts/app-next-way-check.mjs
 *   PICTURES=<dir> node scripts/app-next-way-check.mjs   with pictures `way-*.png`
 * No browser: NO_BROWSER=1 skips it.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

if (findBrowser() === null) { console.log(process.env.NO_BROWSER === '1' ? 'SKIP no browser' : 'FAIL no browser found'); process.exit(process.env.NO_BROWSER === '1' ? 0 : 1); }

const here = dirname(fileURLToPath(import.meta.url));
const PICTURES = process.env.PICTURES ?? '';
const PART = process.env.PART ?? '';
if (PICTURES !== '') mkdirSync(PICTURES, { recursive: true });
let passed = 0;
let failed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

const pre = '(function(){try{localStorage.clear();localStorage.setItem("cg-wm-graphics","simple");}catch(e){}Element.prototype.requestFullscreen=function(){return Promise.resolve()};})()';
const dir = await mkdtemp(join(tmpdir(), 'app-next-way-'));
/* What a start page opens over the network (`learnHere/learnHereOpen.ts`): here the base and the learner of the page. */
const open = join(dir, 'open.ts');
writeFileSync(open, `const G = globalThis as any;
export const openBase = async () => G.__way.lib;
export const cardsOf = async (lib: any) => (await lib.cards('learn')).cards;
export const learnerOf = async () => G.__wayLearner();
`);
const page = await buildPage(dir, 'next-way', join(here, 'harness', 'nextWay.tsx'), { pre, body: 'margin:0;padding:0', lang: 'en', alias: [[/learnHere\/learnHereOpen$/, open]] });

/* == The hands ======================================================================================================================= */
const WAIT = 45_000;
const seen = (sel) => `[...document.querySelectorAll(${JSON.stringify(sel)})].filter((x) => x.getClientRects().length > 0)`;
const hands = (b) => ({
  click: (sel) => b.eval(`(() => { const e = ${seen(sel)}.find((x) => !x.disabled); e?.click(); return e !== undefined; })()`),
  wait: (sel, ms = WAIT) => b.until(`${seen(sel)}.length > 0`, ms),
  /** The card "next" on this page: what it names, its sentence, where its button leads. */
  card: async () => {
    await b.until(`${seen('[data-next-step]')}.some((x) => x.dataset.nextStep !== 'finding')`, WAIT);
    return JSON.parse(await b.eval(`JSON.stringify((() => { const n = ${seen('[data-next-step]')}[0]; const g = n?.querySelector('[data-next-go]'); return { what: n?.dataset.nextStep ?? null, say: n?.querySelector('[data-next-say]')?.textContent ?? null, go: g?.textContent ?? null, to: g === null || g === undefined ? null : g.getAttribute('href').replace(/^.*?\\/learn\\/[^/]+\\//, '') }; })())`));
  },
  shot: async (name) => { if (PICTURES !== '') { await b.sleep(400); await b.shot(join(PICTURES, `way-${name}.png`)); } },
  text: (sel) => b.eval(`${seen(sel)}[0]?.textContent ?? null`)
});

const RIGHT = ['Voltage', 'Charge passing each second', 'Holds the current back', 'Two plates with a gap', 'From the capacitor back to the battery', 'Charge'];
const optionsIn = (scope) => `${seen(`${scope} .cg-option`)}.filter((x) => !x.disabled)`;

/**
 * Answer what is asked in `scope`, rightly or not, until `done` stands there (at most a minute): one look at a time, because an arena and a
 * path go on by themselves in their own time.
 */
async function answer(b, right, scope, done) {
  const until = Date.now() + 60_000;
  while (Date.now() < until) {
    const did = await b.eval(`(() => {
      if (${done}) return 'done';
      const on = ${seen(`${scope} [data-card-next]`)}.find((x) => !x.disabled);
      if (on !== undefined) { on.click(); return 'on'; }
      const list = ${optionsIn(scope)};
      if (list.length < 2 || list.some((x) => x.matches('.is-right, .is-wrong, .is-hit'))) return 'wait';
      const x = list.find((x) => ${JSON.stringify(RIGHT)}.includes(x.textContent.trim()) === ${right});
      x?.click();
      return x === undefined ? 'no such option' : 'answered';
    })()`);
    if (did === 'done') return true;
    await b.sleep(did === 'wait' ? 250 : 700);
  }
  return false;
}
const ARENA = '[data-ch-screen]:not(.is-away)';
/** Everything the arena asks, until its last page (an arena at the end of a path has none: it ends on the map). */
async function arena(b, h, right) {
  await h.wait('[data-ch-screen]', 20_000);
  await b.sleep(600);
  await answer(b, right, ARENA, `${seen('[data-ch-end]')}.length > 0 || document.querySelector('[data-ch-screen]') === null`);
  await b.sleep(400);
}
/** Out of the map: the world's entrance with its card stands there again. */
async function out(b, h) {
  await h.wait('[data-rg-out]', 10_000);
  await h.click('[data-rg-out]');
  check('   out of the map: the entrance, and the map does not open again', [await h.wait('.cg-world-card', 8000), await (async () => { await b.sleep(900); return b.eval(`document.querySelector('[data-rg-map]') === null`); })()], [true, true]);
}
const back = `location.hash.replace(/^.*?\\/learn\\/[^/]+\\//, '')`;
const inMap = `document.querySelector('[data-world-gate="open"]') !== null`;

/* == The whole way, by the card alone ================================================================================================= */
async function theWay() {
  const b = await launch({ page, width: 390, height: 844, touch: true });
  const h = hands(b);
  const said = [];
  const next = async (at) => { const c = await h.card(); said.push([at, c.say]); return c; };
  try {
    await b.open('lang=en', 400);
    await h.wait('[data-next-region]');
    let c = await next('first opening');
    check('W1 the first opening: the base says its own sentence, two regions to begin with, the map stays shut', [
      await h.text('[data-world-about]'), c.what, await b.eval(`${seen('[data-next-region]')}.map((x) => x.textContent)`), await b.eval(`document.querySelector('[data-rg-map]') === null`)
    ], ['What makes a lamp shine? Follow the charge around the circuit.', 'choose', ['The moving charge', 'Holding and storing'], true]);
    check('W1 … and "Open the map", the goal and "Keep on this device" stand there once each', await b.eval(`[${seen('[data-world-start-go]')}.length, ${seen('[data-goal-pick]')}.length, ${seen('[data-world-device]')}.length]`), [1, 1, 1]);
    await h.shot('1-first-opening-phone-light');

    await h.click('[data-next-region]');
    await b.until(`${seen('[data-next-step="tower"]')}.length > 0`, 6000);
    c = await next('a region chosen');
    check('W2 the region chosen is the goal, and the step is its first tower', [c.what, c.say, await b.eval(`document.querySelector('[data-goal-pick]').selectedOptions[0].textContent`)], ['tower', 'Next in The moving charge: Voltage.', 'The moving charge']);
    await h.shot('2-goal-phone-light');

    await h.click('[data-next-go]');
    check('W3 the button opens the map at the tower', [await b.until(`${inMap} && ${seen('[data-rg-challenge]')}.length > 0`, WAIT), (await b.eval(back)).startsWith('swiat/wieza/')], [true, true]);
    await b.sleep(900);
    await h.click('[data-rg-challenge]');
    await arena(b, h, false);
    check('W4 lost: the way to what was missing is offered', await b.eval(`${seen('[data-ch="learn"]')}.length`), 1);
    await h.shot('3-lost-phone-light');
    await h.click('[data-ch="learn"]');
    await h.wait('[data-world-next-go]', 10_000); await b.sleep(500);
    await h.click('[data-world-next-go]');
    await h.wait('[data-world-sheet-start]', 10_000); await b.sleep(400);
    await h.click('[data-world-sheet-start]');
    await h.wait('[data-world-running]', 10_000); await b.sleep(1500);
    await h.click('[data-flow-go]');
    await b.until(`document.body.innerText.includes('Without a closed way')`, 8000);
    await b.eval('history.back()'); await b.sleep(1500);
    await out(b, h);
    c = await next('the path left in the middle');
    check('W5 the path left in the middle is the next step, by its name', [c.what, c.say, c.go], ['path', 'You left the path to Voltage in the middle.', 'Go on with the path']);
    check('W5 … its address says what to do in the map', /^swiat\?go=path:/.test(c.to ?? ''), true);
    await h.shot('4-path-left-phone-light');

    await h.click('[data-next-go]');
    check('W6 the button goes on where the learner stopped, and the address forgets the task', [
      await b.until(`${seen('[data-world-running]')}.length > 0 && document.body.innerText.includes('Without a closed way')`, WAIT), await b.eval(`location.hash.includes('go=')`)
    ], [true, false]);
    await b.sleep(800);
    await h.shot('5-path-again-phone-light');
    await h.click('[data-flow-go]');
    await answer(b, true, '[data-world-running]', `${seen('[data-world-running]')}.length === 0`);
    check('W7 the end of the path is the arena of its tower', await h.wait(ARENA, 15_000), true);
    await arena(b, h, true);
    await h.shot('6-won-phone-light');
    await h.click('[data-ch="map"]');
    await h.wait('[data-rg-next-invite]', 10_000);
    check('W8 won: on the map stands the next step, too, and it leads on (no round for what was won a minute ago)', [await h.text('[data-rg-next-invite]'), await b.eval(`document.querySelector('[data-rg-next-invite]')?.getAttribute('aria-label') ?? ''`)], ['Here', 'Here: your next tower']); // 2026-12-26 (owner): one word on the map, the rest is its name
    await h.shot('7-map-next-phone-light');
    await out(b, h);

    for (const [name, what] of [['Current', 'tower']]) {
      c = await next('one tower won');
      check(`W9 the next tower of the goal: ${name}`, [c.what, c.say], [what, `Next in The moving charge: ${name}.`]);
      await h.click('[data-next-go]');
      await b.until(`${inMap} && ${seen('[data-rg-challenge]')}.length > 0`, WAIT); await b.sleep(900);
      await h.click('[data-rg-challenge]');
      await arena(b, h, true);
      await h.click('[data-ch="map"]'); await b.sleep(2500);
      await out(b, h);
    }
    c = await next('the region conquered');
    check('W10 the goal is reached and falls away; a story is next', [c.what, c.say, await b.eval(`document.querySelector('[data-goal-pick]').value`)], ['story', '“Mia\'s circuit” asks what this region is about.', '']);
    await h.shot('8-story-next-phone-light');

    await h.click('[data-next-go]');
    await h.wait('[data-episode-player]', 15_000); await b.sleep(800);
    for (let i = 0; i < 9 && !(await b.eval(`${seen('[data-ep-later], [data-ep-finished]')}.length > 0`)); i += 1) {
      if (await b.eval(`${seen('[data-episode-player] input')}.some((x) => !x.disabled)`)) {
        await b.eval(`${seen('[data-episode-player] input')}.find((x) => !x.disabled).focus()`);
        await b.send('Input.insertText', { text: '3' }); await b.sleep(200);
        await b.eval(`${seen('[data-episode-player] button')}.find((x) => x.textContent.trim() === 'Check')?.click()`); await b.sleep(700);
        await h.click('[data-card-next]');
      } else await h.click('[data-flow-go]');
      await b.sleep(1000);
    }
    await h.click('[data-ep-later]');
    await h.wait('[data-ep-finished]', 6000);
    c = await next('the story ended');
    check('W11 the end of a story opened from the card: the next step stands in its last sheet', [c.what, c.say], ['tower', 'Next in Holding and storing: Resistor.']);
    await h.shot('9-story-end-phone-light');
    await h.click('[data-next-go]');
    check('W11 … and its button leads there, out of the story', [await b.until(`${inMap} && ${seen('[data-rg-challenge]')}.length > 0`, WAIT), (await b.eval(back)).startsWith('swiat/wieza/')], [true, true]);
    await b.sleep(900);
    await h.click('[data-rg-challenge]');
    await arena(b, h, true);
    await h.click('[data-ch="map"]'); await b.sleep(2000);
    await out(b, h);

    c = await next('the third tower won');
    check('W12 then the last tower', [c.what, c.say], ['tower', 'Next in Holding and storing: Capacitor.']);
    await h.click('[data-next-go]');
    await b.until(`${inMap} && ${seen('[data-rg-challenge]')}.length > 0`, WAIT); await b.sleep(900);
    await h.click('[data-rg-challenge]');
    await arena(b, h, true);
    await h.click('[data-ch="map"]'); await b.sleep(2500);
    await out(b, h);
    c = await next('every tower won');
    check('W13 every tower won: the laboratory', [c.what, c.go, (c.to ?? '').startsWith('arkusze/')], ['lab', 'Go into the laboratory', true]);
    await h.shot('10-laboratory-next-phone-light');

    await h.click('[data-next-go]');
    await h.wait('[data-worksheet-next]', 20_000); await b.sleep(600);
    await h.click('[data-worksheet-next]');
    for (let i = 0; i < 2; i += 1) {
      await answer(b, true, '[data-worksheet-task-run]', `${seen('[data-worksheet-next-task], [data-worksheet-task-run] [data-worksheet-back]')}.length > 0`); await b.sleep(300);
      if (!(await h.click('[data-worksheet-next-task]'))) await h.click('[data-worksheet-back]');
      await b.sleep(800);
    }
    check('W14 a task of the laboratory has its own address, and the learner stays in the place', [(await b.eval(back)).startsWith('arkusze/'), await b.eval(`document.querySelectorAll('[data-stage-layer]').length`)], [true, 1]);
    c = await next('the laboratory ended');
    check('W14 the end of the laboratory has a next step', c.say !== null, true);
    await h.shot('11-laboratory-end-phone-light');
    const last = c;

    await b.eval(`__way.go('swiat')`);
    await b.until(`${seen('.cg-world-card')}.length > 0`, 8000);
    c = await next('nothing left to win');
    check('W15 the entrance says the same as the laboratory\'s end', [c.what, c.say], [last.what, last.say]);
    await h.shot('12-all-done-phone-light');

    await b.eval(`__way.later(5)`);
    await b.eval(`__way.go('nauka')`);
    await h.wait('[data-review-go]', 15_000); await b.sleep(500);
    check('W16 five hours later the reviews page offers the round of what fades', [await b.eval(`${seen('[data-review-go]')}.length`), await b.eval(`${seen('[data-review-go]')}[0].getAttribute('href').includes('?go=review:')`)], [1, true]);
    said.push(['reviews', await b.eval(`${seen('[data-review-go]')}[0].closest('section')?.textContent ?? null`)]);
    await h.shot('13-reviews-phone-light');
    await h.click('[data-review-go]');
    check('W17 its button starts the round in the arena', [await h.wait('[data-ch-screen]', WAIT), await b.eval(`location.hash.includes('go=')`)], [true, false]);
    await b.sleep(900);
    await h.shot('14-round-phone-light');
    await arena(b, h, true);
    await h.shot('15-round-end-phone-light');
    await h.click('[data-ch="map"]'); await b.sleep(1500);
    await b.eval(`__way.go('postepy')`);
    await h.wait('[data-known-region]', 15_000); await b.sleep(500);
    check('W18 my progress: a line for each region, with the towers of the map', await b.eval(`${seen('[data-known-region]')}.length`), 2);
    await h.shot('16-progress-phone-light');

    check('W19 nowhere a page without a next step', said.filter(([, s]) => s === null || s === ''), []);
    check('W19 nothing went wrong on the page', b.problems, []);
    console.log(said.map(([at, s]) => `     ${at}: ${s}`).join('\n'));
  } finally { await b.close(); }
}

/* == The card outside the base: the start page, a class's page ========================================================================= */
async function theHome() {
  const b = await launch({ page, width: 390, height: 844, touch: true });
  const h = hands(b);
  try {
    await b.open('lang=de&home=1', 400);
    const first = await h.card();
    check('H1 on a start page: the step, its way into the base; the choice itself is made there', [first.what, first.to, await b.eval(`${seen('[data-next-region], [data-goal-pick]')}.length`)], ['choose', 'swiat', 0]);
    await h.shot('start-page-phone-de');
    await b.eval(`__way.know('@wst/t/voltage', '@wst/t/current')`);
    await b.until(`${seen('[data-next-step="story"]')}.length > 0`, 8000);
    const then = await h.card();
    check('H2 it follows what the learner does', [then.what, /^swiat\/opowiesc\/|^odcinki\//.test(then.to ?? '')], ['story', true]);
    check('H3 it keeps nothing', await b.eval(`__way.kept.progress.positions.size ?? Object.keys(__way.kept.progress.positions).length`), 0);
    check('H3 nothing went wrong on the page', b.problems, []);
  } finally { await b.close(); }
}

/* == The same card in other looks ===================================================================================================== */
async function theLooks() {
  for (const look of [
    { name: 'desktop-dark-de', w: 1280, h: 800, touch: false, query: 'lang=de&dark=1', still: false },
    { name: 'phone-dark-pl', w: 390, h: 844, touch: true, query: 'lang=pl&dark=1', still: true },
    { name: 'desktop-light-en', w: 1280, h: 800, touch: false, query: 'lang=en', still: false }
  ]) {
    const b = await launch({ page, width: look.w, height: look.h, touch: look.touch });
    const h = hands(b);
    try {
      if (look.still) await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await b.open(look.query, 400);
      await h.wait('[data-next-region]');
      await b.sleep(400);
      const small = () => b.eval(`(() => { const c = ${seen('.cg-world-card, [data-reviews], [data-ep-finished]')}[0]; if (!c) return ['no card']; return [...c.querySelectorAll('button, a, select')].filter((x) => x.getClientRects().length > 0).map((x) => [x.textContent.slice(0, 24), Math.round(x.getBoundingClientRect().height)]).filter(([, n]) => n < 44); })()`);
      const wide = `document.documentElement.scrollWidth <= innerWidth`;
      check(`L ${look.name}: the entrance — everything to tap is 44 px high, nothing hangs over the edge`, [await small(), await b.eval(wide)], [[], true]);
      await h.shot(`entrance-${look.name}`);
      await b.eval(`__way.know('@wst/t/voltage', '@wst/t/current')`);
      await b.until(`${seen('[data-next-step="story"]')}.length > 0`, 6000); await b.sleep(400);
      await h.shot(`story-next-${look.name}`);
      await b.eval(`__way.know('@wst/t/resistor')`);
      await b.eval(`__way.later(5)`);
      await b.eval(`__way.go('nauka')`);
      await h.wait('[data-review-go]', 15_000); await b.sleep(400);
      check(`L ${look.name}: the reviews`, [await small(), await b.eval(wide)], [[], true]);
      await h.shot(`reviews-${look.name}`);
      await b.eval(`__way.go('postepy')`);
      await h.wait('[data-known-region]', 15_000); await b.sleep(400);
      check(`L ${look.name}: my progress`, await b.eval(wide), true);
      await h.shot(`progress-${look.name}`);
      check(`L ${look.name}: nothing went wrong`, b.problems, []);
    } finally { await b.close(); }
  }
}

try {
  if (PART === '' || PART === 'way') await theWay();
  if (PART === '' || PART === 'home') await theHome();
  if (PART === '' || PART === 'looks') await theLooks();
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
