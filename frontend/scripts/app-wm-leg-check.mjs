/**
 * 2026-12-26 — THE WAY GOES ON BY ITSELF, on the real world screen (`fixtures/world-story-page.tsx`: four towers in a row, a path to each;
 * in memory, a local learner, no network):
 * <code>
 *   1  led to the last tower; the first step is started by hand, every later one begins by itself: what was done (with a small firework),
 *      where it goes, then the step — paths as stories, conquests and reviews in the arena, no end page between, the goal at the end
 *   2  a path left in the middle: nothing goes on by itself; gone again, it opens where it was left, and its box offers both ways
 *   3  a touch on the map during the pause stays on the map
 *   4  a long question in the arena (`long=1`): once answered, the whole answer is in the picture
 * </code>
 *   node scripts/app-wm-leg-check.mjs [shots-dir|-] [WxH] [1|2]      (1: only the whole way, 2: only the pause; both: about 70 s)
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch } from './harness/cdp.mjs';
import { buildPage } from './harness/build.mjs';

const shots = (process.argv[2] ?? '-') === '-' ? null : process.argv[2];
const part = process.argv[4] ?? 'all';
const [W, H] = (process.argv[3] ?? '1280x800').split('x').map(Number);
let passed = 0, failed = 0;
const check = (name, ok, detail = '') => { if (ok) passed += 1; else failed += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === '' ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`); };
const dir = await mkdtemp(join(tmpdir(), 'wm-leg-'));
const pre = `(function(){try{localStorage.clear();sessionStorage.clear();localStorage.setItem("cg-wm-graphics","simple");}catch(e){}Element.prototype.requestFullscreen=function(){return Promise.resolve()};})()`;
const page = await buildPage(dir, 'world-story', join(process.cwd(), 'scripts/fixtures/world-story-page.tsx'), { pre, body: 'margin:0;padding:0' });
const b = await launch({ page, width: W, height: H, touch: W < 700 });
const J = async (x) => { const v = await b.eval(`JSON.stringify(${x})`); return v === undefined ? null : JSON.parse(v); };
let pics = 0;
const pic = async (n) => { if (shots !== null) { pics += 1; await b.shot(join(shots, `leg-${W}-${String(pics).padStart(2, '0')}-${n}.png`)); } };

const STATE = `(() => { const q = (s) => document.querySelector(s); return {
  leg: q('[data-world-leg]')?.dataset.worldLeg ?? null, words: q('[data-world-leg]')?.innerText.replace(/\\s+/g, ' ') ?? null, next: q('[data-world-leg]') ? q('[data-world-next-go]')?.dataset.worldNextGo ?? null : null,
  run: q('[data-world-running]')?.dataset.worldRunning ?? null, flow: q('[data-world-running-flow]')?.dataset.worldRunningFlow ?? null,
  arena: q('.rg-duel[data-rg-challenge]') ? q('.rg-duel[data-rg-challenge]').dataset.rgChallengeKind : null, end: q('[data-ch-end]')?.dataset.chEnd ?? null,
  fire: document.querySelectorAll('.wk-burst').length, arrive: !!q('.cg-wm-arrive'), sheet: !!q('[data-world-sheet]') }; })()`;
/** One tap forward in whatever runs: "Next", a right answer, "Check". */
const FORWARD = `(() => { const r = document.querySelector('.rg-duel[data-rg-challenge]') ?? document.querySelector('[data-world-running]'); if (!r) return null;
  const free = [...r.querySelectorAll('button')].filter((x) => !x.disabled && x.offsetParent !== null && x.closest('.mo-gone') === null);
  const next = free.find((x) => x.dataset.cardNext !== undefined); if (next) { next.click(); return 'next'; }
  const right = free.find((x) => /^(Voltage|Charge passing each second|Holds the current back|Two plates with a gap)$/.test(x.textContent.trim()) && x.closest('.is-revealed') === null);
  if (right) { right.click(); return 'answer'; }
  const go = free.find((x) => /^(Dalej|Sprawdź|Rozpocznij|Zacznij|Zakończ)/.test(x.textContent.trim())); if (go) { go.click(); return go.textContent.trim(); } return null; })()`;
const open = async () => {
  await b.open('gfx=simple&motion=full&levels=1', 400);
  await b.until(`document.querySelector('[data-world-gate="open"]') !== null`, 60000);
  await b.sleep(1000);
};
const leadTo = async (n) => {
  await b.eval(`document.querySelector('.cg-wm-list > summary')?.click()`);
  await b.sleep(250);
  await b.eval(`[...document.querySelectorAll('[data-world-list-place] .cg-ref')].find((x) => x.textContent === ${JSON.stringify(n)})?.click()`);
  await b.until(`!!document.querySelector('.rg-box [data-rg-train], .rg-box [data-world-lead]')`, 5000);
  await b.eval(`document.querySelector('.rg-box [data-rg-train], .rg-box [data-world-lead]').click()`);
  await b.until(`!!document.querySelector('[data-world-next-go]')`, 5000);
};
const begin = async () => {
  await b.eval(`document.querySelector('[data-world-next-go]').click()`);
  await b.until(`!!document.querySelector('[data-world-sheet-start]')`, 3000);
  await b.eval(`document.querySelector('[data-world-sheet-start]').click()`);
  await b.until(`!!document.querySelector('[data-world-running], .rg-duel[data-rg-challenge]')`, 6000);
};
try {
  /* 1 */
  if (part !== '2') {
  await open();
  await leadTo('Capacitor');
  const plan = await J(`[...document.querySelectorAll('[data-world-way-part]')].map((x) => x.dataset.worldWayPart.split(':')[0])`);
  await pic('way');
  await begin();
  const seen = [], legs = [];
  let last = '', ends = 0, sheets = 0, arrived = false, fired = 0;
  for (let t0 = Date.now(); Date.now() - t0 < 60000;) {
    const s = await J(STATE);
    const key = JSON.stringify([s.leg, s.run, s.flow, s.arena, s.arrive]);
    if (s.fire > 0) fired += 1;
    if (s.end !== null) ends += 1;
    if (s.sheet) sheets += 1;
    if (key !== last) {
      last = key;
      if (s.arena !== null) seen.push(`arena:${s.arena}`); else if (s.run !== null) seen.push(s.run);
      if (s.leg !== null) legs.push([s.leg, s.words, s.next]);
      if (pics < 14) { await b.sleep(s.leg === 'won' ? 850 : 350); await pic(s.arrive ? 'arrive' : s.leg ?? s.arena ?? s.run ?? 'map'); }
    }
    if (s.arrive) { arrived = true; break; }
    if (s.run !== null || s.arena !== null) await b.eval(FORWARD);
    await b.sleep(110);
  }
  console.log(`     plan ${plan.join(' ')}\n     ran  ${seen.join(' ')}\n     legs ${legs.map((l) => l.join(' | ')).join('\n          ')}`);
  check('1 every step after the first began by itself, to the goal', arrived && sheets === 0 && seen.length >= plan.length, { plan, seen, sheets });
  check('1 paths run as stories, conquests in the arena, no end page between them', seen.includes('story') && seen.some((x) => x === 'arena:tower') && !seen.includes('run') && ends === 0, { seen, ends });
  check('1 first what was done, then where it goes', legs.length >= 2 && legs.every((l, i) => (i % 2 === 0 ? l[0] === 'won' : l[0] === 'go') && l[1] !== ''), legs.slice(-5));
  check('1 a small firework where something was finished', fired > 0);
  }
  /* 2 */
  if (part !== '1') {
  await open();
  await leadTo('Capacitor');
  const goal = await J(`window.__ws.ids['@wst/f/capacitor']`);
  await b.eval(`document.querySelector('[data-world-next-go]').click()`);
  await b.sleep(300);
  await b.eval(`document.querySelector('[data-world-sheet-close]')?.click()`);
  /* straight to the last path: its step in the strip, "Go here" */
  await b.eval(`[...document.querySelectorAll('[data-world-way-show^="travel:"]')].pop().click()`);
  await b.until(`!!document.querySelector('[data-world-picked-go]')`, 3000);
  const walk = async () => { await b.eval(`document.querySelector('[data-world-picked-go]').click()`); await b.until(`!!document.querySelector('[data-world-sheet-start]')`, 3000); await b.eval(`document.querySelector('[data-world-sheet-start]').click()`); await b.until(`document.querySelector('[data-world-running-flow]')?.dataset.worldRunningFlow === ${JSON.stringify(goal)}`, 6000); await b.sleep(900); };
  const text = () => J(`(document.querySelector('[data-world-running]')?.innerText ?? '').replace(/\\s+/g, ' ')`);
  await walk();
  const one = await text();
  await b.eval(FORWARD);
  await b.until(`(document.querySelector('[data-world-running]')?.innerText ?? '').includes('Charge gathers')`, 5000);
  await b.eval(`document.querySelector('[data-stage-back]').click()`);
  await b.until(`document.querySelector('[data-world-running]') === null`, 6000);
  await b.sleep(2600);
  const idle = await J(STATE);
  check('2 left in the middle: nothing goes on by itself', idle.leg === null && idle.run === null && idle.arena === null, idle);
  await b.eval(`[...document.querySelectorAll('[data-world-way-show^="travel:"]')].pop().click()`);
  await b.until(`!!document.querySelector('[data-world-picked-go]')`, 3000);
  await walk();
  const two = await text();
  await pic('resumed');
  check('2 gone again, the path opens where it was left', one.includes('two plates') && two.includes('Charge gathers'), { one: one.slice(0, 120), two: two.slice(0, 120) });
  /* 3 */
  for (const t0 = Date.now(); Date.now() - t0 < 20000 && await J(`!!document.querySelector('[data-world-running]')`);) { await b.eval(FORWARD); await b.sleep(150); }
  const led = await b.until(`document.querySelector('[data-world-leg]') !== null`, 6000);
  await b.eval(`document.querySelector('[data-world-leg-stay]').click()`);
  await b.sleep(4200);
  const stays = await J(STATE);
  check('3 "Stay on the map": the next step does not begin', led && stays.leg === null && stays.run === null && stays.arena === null, stays);
  }
  /* 4 */
  if (part !== '1') {
    await b.open('gfx=simple&motion=full&levels=1&long=1', 400);
    await b.until(`document.querySelector('[data-world-gate="open"]') !== null`, 60000);
    await b.sleep(1000);
    await b.eval(`document.querySelector('.cg-wm-list > summary')?.click()`);
    await b.sleep(250);
    await b.eval(`[...document.querySelectorAll('[data-world-list-place] .cg-ref')].find((x) => x.textContent === 'Voltage')?.click()`);
    await b.until(`!!document.querySelector('.rg-box [data-rg-challenge]')`, 5000);
    await b.eval(`document.querySelector('.rg-box [data-rg-challenge]').click()`);
    await b.until(`!!document.querySelector('.rg-duel .cg-option')`, 8000);
    await b.sleep(1200);
    await b.eval(`[...document.querySelectorAll('.rg-duel .cg-option')].find((x) => x.textContent.includes('used up')).click()`);
    await b.sleep(1500);
    await pic('long');
    const s = await J(`(() => { const c = document.querySelector('.rg-duel-card').getBoundingClientRect(), f = document.querySelector('.rg-duel .cg-face'); const r = (e) => e?.getBoundingClientRect();
      const right = r([...f.querySelectorAll('.cg-option')].find((x) => x.textContent.includes('open at the switch'))), last = r(f.querySelector('.cg-face-after').lastElementChild), said = r(f.querySelector('.cg-face-after').firstElementChild);
      return { top: Math.round(right.top - c.top), bottom: Math.round(innerHeight - last.bottom), said: Math.round(innerHeight - said.bottom), side: [...document.querySelectorAll('.rg-duel *')].filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX)).length }; })()`);
    check('4 a long question answered: the right answer and the verdict are in the picture, the explanation too (or the right answer stands at the very top), nothing scrolls sideways', s.top >= 0 && s.said >= 0 && (s.bottom >= 0 || s.top <= 16) && s.side === 0, s);
  }
  if (b.problems.length > 0) check('no script errors', false, b.problems.slice(0, 3));
} finally { await b.close(); await rm(dir, { recursive: true, force: true }); }
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
