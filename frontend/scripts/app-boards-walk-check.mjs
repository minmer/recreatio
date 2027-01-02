/**
 * A SERMON WALKS THROUGH ITS BOARDS, IN A BROWSER (2026-12-28; `cogita/boards/ui/BoardWalk.tsx`) — the made-up sermon of about six minutes, with a
 * recording that has only a clock, without sound at reading speed, and by hand: the same boards in the same order, no stop left out; no sign
 * of the author at work, no error. The clocks run faster than life. Also at 1.5× and 2×, with every board there when its passage begins; and the board
 * that is built up: the same at every stop forwards, backwards and after a jump, whole for whoever looks around, with a switch that acts at once.
 *
 *   node scripts/app-boards-walk-check.mjs [folder for pictures]
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPage } from './harness/build.mjs';
import { launch } from './harness/cdp.mjs';

const pictures = process.argv[2];
const workspace = await mkdtemp(join(tmpdir(), 'app-boards-walk-'));
const page = await buildPage(join(workspace, 'page'), 'boardWalk', join(process.cwd(), 'scripts/harness/boardWalk.tsx'), { body: 'margin:0', lang: 'en' });
let passed = 0;
const problems = [];
const check = (name, run) => { try { run(); passed += 1; } catch (e) { problems.push(`${name}: ${String(e.message).split('\n').slice(0, 14).join(' ')}`); } };
const signs = "document.querySelectorAll('.sch-signs > *').length";

/** One way through the sermon on a page of its own; gives the boards in the order they were seen. */
async function walk(how, [width, height], motion, speed = 1) {
  const b = await launch({ page, width, height });
  try {
    await b.size(width, height, width < 700);
    await b.open(`fast=${how === 'hand' ? 1 : 14}&motion=${motion}&speed=${speed}`, 800);
    await b.until("document.querySelector('[data-board-walk]') !== null && document.querySelector('.sch-t') !== null", 20000);
    const passages = await b.eval('window.__passages'); const names = await b.eval('window.__names');
    const late = [];
    const said = new Set(); let marked = 0; let author = 0; let n = 0;
    const see = async () => {
      const [id, now, s] = await b.eval(`[document.querySelector('[data-walk-said]')?.dataset.walkSaid ?? '', document.querySelectorAll('.is-now').length, ${signs}]`);
      if (id !== '') said.add(id); if (now > 0) marked += 1; author += s;
    };
    if (how === 'hand') {
      for (let i = 0; i < passages.length; i += 1) {
        await b.eval("document.querySelector('[data-walk-next]').click(); 0");
        /* on the way until the board of the passage stands there: a press before that only shortens the way */
        await b.sleep(60);
        await b.until(`(() => { const d = document.querySelector('[data-board-walk]').dataset; return d.walkStep === '${i}' && d.walkGoing === undefined; })()`, 15000);
        if (motion === 'full' && pictures !== undefined) await b.sleep(300);
        await see();
        if (pictures !== undefined && i % 6 === 2) await b.shot(join(pictures, `walk-${width}-${String(n += 1).padStart(2, '0')}.png`));
      }
    } else {
      await b.eval(`document.querySelector('[data-walk-${how === 'recording' ? 'listen' : 'read'}]').click(); 0`); await b.sleep(150);
      for (let k = 0; k < 1500 && await b.eval("document.querySelector('[data-board-walk]').dataset.boardWalk") !== 'hand'; k += 1) { await see(); if (how === 'recording') { const x = await b.eval(`(() => { const s = window.__bus.now(); const p = [...window.__passages].reverse().find((q) => q.from <= s.seconds - 4.6 * ${speed}); const step = Number(document.querySelector('[data-board-walk]').dataset.walkStep); return p === undefined || !s.playing ? null : [step, window.__passages.indexOf(p)]; })()`); if (x !== null && x[0] < x[1]) late.push(x); } await b.sleep(25); }
    }
    await b.sleep(400);
    return { boards: (await b.eval('window.__boards')).map((x) => names[x]), marked, author, last: await b.eval("document.querySelector('[data-board-walk]').dataset.walkStep"), passages, said, late, empty: await b.eval("document.querySelectorAll('.sch-svg .is-empty').length"), rate: await b.eval("document.querySelector('[data-speed]').dataset.speed"), faults: b.problems.slice(0, 3) };
  } finally { await b.close(); }
}

const ways = [['recording', [1280, 720], 'off'], ['reading', [1280, 720], 'off'], ['hand', [1280, 720], 'off'], ['hand', [390, 844], 'off'], ['recording', [390, 844], 'full'], ['hand', [1280, 720], 'full']];
const quick = [['recording', [1280, 720], 'off', 1.5], ['recording', [1280, 720], 'off', 2]];

/** What is to be seen at a stop: the board and everything on it that is there. */
const seen = "JSON.stringify([document.querySelector('[data-board]').dataset.board, [...new Set([...document.querySelectorAll('.sch-svg [data-id]')].filter((e) => e.closest('.sch-hits') === null && !e.classList.contains('is-empty')).map((e) => e.dataset.id))].sort()])";
const empties = "document.querySelectorAll('.sch-svg .is-empty').length";
async function built() {
  const b = await launch({ page, width: 1280, height: 720 });
  try {
    await b.size(1280, 720, false);
    const open = async (q) => { await b.open(q, 600); await b.until("document.querySelector('[data-board-walk]') !== null && document.querySelector('.sch-t') !== null", 20000); await b.sleep(150); };
    await open('fast=1&motion=off&speed=1&build=1');
    const out = { start: await b.eval(empties), on: [], back: [], jump: [] };
    const n = (await b.eval('window.__passages')).length;
    const at = (i) => b.until(`document.querySelector('[data-board-walk]').dataset.walkStep === '${i}'`, 5000).then(() => b.sleep(90)).then(() => b.eval(seen));
    for (let i = 0; i < n; i += 1) { await b.eval("document.querySelector('[data-walk-next]').click(); 0"); out.on.push(await at(i)); }
    out.end = await b.eval(empties);
    for (let i = n - 2; i >= 0; i -= 1) { await b.eval("document.querySelector('[data-walk-next]').previousElementSibling.click(); 0"); out.back.unshift(await at(i)); }
    for (const i of [n - 2, 4, 11, 1]) { await b.eval(`document.querySelectorAll('.bd-line-piece')[${i}].click(); 0`); out.jump.push([i, await at(i)]); }
    /* looking around by hand: everything; back: what was said */
    await b.eval("document.querySelectorAll('.bd-line-piece')[2].click(); 0"); out.before = await at(2);
    await b.eval("document.querySelector('.sch-stage').dispatchEvent(new WheelEvent('wheel', { deltaY: -240, ctrlKey: true, bubbles: true, cancelable: true, clientX: 600, clientY: 300 })); 0"); await b.sleep(250);
    out.roamed = await b.eval(empties); await b.eval("document.querySelector('[data-walk-back]').click(); 0"); await b.sleep(250); out.after = await b.eval(seen); out.home = await b.eval("document.querySelector('.sch-stage').classList.contains('is-roamed')");
    /* the switch while it plays */
    await b.eval("document.querySelector('[data-walk-listen]').click(); 0"); await b.sleep(300);
    const now = "(() => { const d = document.querySelector('[data-board-walk]').dataset; const s = window.__bus.now(); return [d.boardWalk, d.walkStep, s.playing, s.seconds, document.querySelectorAll('.sch-svg .is-empty').length, document.querySelector('.sch-svg > g').getAttribute('transform')]; })()";
    out.play = [await b.eval(now)];
    await b.eval("document.querySelector('[data-build-up]').click(); 0"); await b.sleep(250); out.play.push(await b.eval(now));
    await b.eval("document.querySelector('[data-board-walk]').querySelector('button').dispatchEvent(new KeyboardEvent('keydown', { key: 'b', bubbles: true, cancelable: true })); 0"); await b.sleep(250); out.play.push(await b.eval(now));
    /* on paper everything is there */
    out.print = await b.eval("(() => { window.dispatchEvent(new Event('beforeprint')); const n = document.querySelectorAll('.sch-svg .is-empty').length; window.dispatchEvent(new Event('afterprint')); return [n, document.querySelectorAll('.sch-svg .is-empty').length]; })()");
    /* both choices are kept for the next time */
    await b.eval("document.querySelector('[data-build-up]').click(); document.querySelector('[data-speed]').click(); document.querySelector('[data-speed]').click(); 0"); await open('fast=1&motion=off');
    out.kept = await b.eval("[document.querySelector('[data-build-up]').dataset.buildUp, document.querySelector('[data-speed]').dataset.speed, document.querySelectorAll('.sch-svg .is-empty').length]");
    /* with movement: into another board; what is new there comes when the picture has arrived */
    await open('fast=1&motion=full&speed=1&build=1');
    await b.eval("document.querySelectorAll('.bd-line-piece')[3].click(); 0"); await b.sleep(1800);
    out.film = await b.eval(`(async () => { const list = []; const t0 = performance.now(); document.querySelector('[data-walk-next]').click(); while (performance.now() - t0 < 5200) { await new Promise((ok) => requestAnimationFrame(ok)); const e = document.querySelector('.sch-texts > g[data-id="mowie"]'); list.push([Math.round(performance.now() - t0), document.querySelectorAll('.sch-svg .is-leaving').length, e === null ? -1 : e.style.opacity === '' ? 1 : Number(e.style.opacity)]); } return list; })()`);
    return { ...out, faults: b.problems.slice(0, 3) };
  } finally { await b.close(); }
}
/* not all at once: a picture every few milliseconds needs a quiet machine */
const got = await Promise.all(ways.map((w) => walk(...w)));
const [build, ...fast] = await Promise.all([built(), ...quick.map((w) => walk(...w))]);
await rm(workspace, { recursive: true, force: true }).catch(() => undefined);
got.forEach((g, i) => {
  const name = `${ways[i][0]} ${ways[i][1].join('×')}, motion ${ways[i][2]}`;
  check(`${name}: it goes to the end without an error`, () => { assert.deepEqual(g.faults, []); assert.equal(Number(g.last), g.passages.length - 1); });
  check(`${name}: something is meant`, () => assert.ok(g.marked >= g.passages.length / 2, `${g.marked}`));
  check(`${name}: no sign of the author`, () => assert.equal(g.author, 0));
  /* with movement the way out and in is seen as well; without it the next board stands there at once */
  check(`${name}: the same boards in the same order`, () => assert.deepEqual(g.boards, got[ways[i][2] === 'full' ? 5 : 2].boards));
});
got.forEach((g, i) => check(`${ways[i].slice(0, 1)} ${ways[i][1][0]}: at the end everything stands there`, () => assert.equal(g.empty, 0)));
fast.forEach((g, i) => check(`at ${quick[i][3]}×: to the end, every passage in time, no fault`, () => { assert.deepEqual(g.faults, []); assert.equal(Number(g.rate), quick[i][3]); assert.equal(Number(g.last), g.passages.length - 1); assert.deepEqual(g.late, []); assert.equal(g.empty, 0); }));
check('1×: every passage in time', () => assert.deepEqual(got[0].late, []));
check('built up: the walk begins with the bones, and ends with everything', () => { assert.ok(build.start > 0); assert.equal(build.end, 0); assert.deepEqual(build.faults, []); });
check('built up: backwards the same as forwards', () => build.back.forEach((x, i) => assert.equal(x, build.on[i], `stop ${i + 1}`)));
check('built up: after a jump the same', () => { for (const [i, x] of build.jump) assert.equal(x, build.on[i], `stop ${i + 1}`); });
check('looking around: everything; back to the sermon: what was said', () => { assert.equal(build.roamed, 0); assert.equal(build.after, build.before); assert.equal(build.home, false); });
check('the switch: the sound goes on, the place and the view stay, only what is there changes', () => { const [a, b, c] = build.play; for (const x of [a, b, c]) { assert.equal(x[0], 'recording'); assert.equal(x[2], true); assert.equal(x[1], a[1]); assert.equal(x[5], a[5]); } assert.ok(a[3] < b[3] && b[3] < c[3]); assert.ok(a[4] > 0); assert.equal(b[4], 0); assert.equal(c[4], a[4]); });
check('while the picture travels nothing appears; then it comes', () => { const on = build.film.filter((x) => x[2] >= 0); const moving = on.filter((x) => x[1] > 0); assert.ok(moving.length > 3, `${moving.length} pictures on the way`); assert.ok(moving.every((x) => x[2] === 0), JSON.stringify(moving.find((x) => x[2] !== 0))); assert.ok(on.some((x) => x[2] > 0 && x[2] < 1)); assert.equal(on[on.length - 1][2], 1); });
check('on paper everything is there', () => { assert.equal(build.print[0], 0); assert.ok(build.print[1] > 0); });
check('both choices are kept', () => assert.deepEqual(build.kept, ['off', '1.5', 0]));
check('it walks: more than two boards, and home again', () => { const b = got[2].boards; assert.ok(new Set(b).size >= 4, b.join(' › ')); assert.equal(b[0], b[b.length - 1]); });
check('with movement every way leads over a common board', () => { const b = got[5].boards; const off = got[2].boards; let n = 0; for (const x of b) if (x === off[n]) n += 1; assert.equal(n, off.length); assert.ok(b.length >= off.length); });
check('no stop is left out by hand', () => assert.equal(got[2].said.size, got[2].passages.length));
console.log(`A sermon walks in the browser: ${passed} checks passed, ${problems.length} failed. ${got[2].boards.join(' › ')}`);
for (const p of problems) console.log(`  ✗ ${p}`);
process.exit(problems.length > 0 ? 1 : 0);
