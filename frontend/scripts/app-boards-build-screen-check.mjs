/**
 * A BOARD THAT IS BUILT UP, IN A BROWSER (`scheme/engine.ts`) — every form without a sermon: nothing moves between the first and the last
 * picture, the last one is the picture of the whole board, a place that is empty shows nothing and cannot be tapped; what comes, comes one
 * after another; what is hidden goes and comes back to its place.
 *
 *   node scripts/app-boards-build-screen-check.mjs
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPage } from './harness/build.mjs';
import { launch } from './harness/cdp.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-build-screen-'));
const page = await buildPage(join(workspace, 'page'), 'scheme', join(process.cwd(), 'scripts/harness/scheme.tsx'), { body: 'margin:0', lang: 'en' });
let passed = 0; const problems = [];
const check = (name, run) => { try { run(); passed += 1; } catch (e) { problems.push(`${name}: ${String(e.message).split('\n').slice(0, 6).join(' ')}`); } };
const SIZES = [[390, 844], [1280, 720], [1920, 1080]];
const stage = async ([w, h]) => { const b = await launch({ page, width: w, height: h }); await b.size(w, h, w < 700); return b; };
const at = (list) => new Map(list.map(([id, o, ...r]) => [id, { o, r }]));
const near = (a, b) => a.every((x, i) => Math.abs(x - b[i]) <= 1);

await Promise.all(SIZES.map(async (size) => {
  const b = await stage(size);
  try {
    await b.open('n=0&motion=off', 800); await b.until('window.__s !== undefined', 15000);
    const all = await b.eval('window.__s.all');
    for (let n = 0; n < all.length; n += 1) {
      const name = `${all[n]} at ${size[0]}`;
      await b.open(`n=${n}&motion=off`, 40); await b.until("window.__s !== undefined && document.querySelector('.sch-t') !== null", 8000);
      const r = await b.eval(`(async () => {
        const wait = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
        const pics = [window.__s.look()]; const empty = [];
        const count = window.__s.step(-1); await wait();
        for (const i of [-1, Math.floor((count - 1) / 2), count - 1]) { window.__s.step(i); await wait(); pics.push(window.__s.look()); empty.push([...document.querySelectorAll('.sch-svg .is-empty')].filter((e) => getComputedStyle(e).pointerEvents !== 'none').length + [...document.querySelectorAll('[data-hit]')].filter((h) => [...document.querySelectorAll('.sch-svg .is-empty')].some((e) => e.dataset.id === h.dataset.hit)).length); }
        return { pics, empty };
      })()`);
      const [plain, bones, half, whole] = r.pics.map(at);
      check(`${name}: nothing moves`, () => { for (const p of [bones, half, whole]) for (const [id, x] of p) if (!/stair:/.test(id)) assert.ok(near(x.r, plain.get(id).r), `${id} ${x.r} was ${plain.get(id).r}`); });
      check(`${name}: at the end the whole board`, () => { for (const [id, x] of whole) assert.equal(x.o, plain.get(id).o, id); });
      check(`${name}: it grows`, () => { const sum = (p) => [...p.values()].filter((x) => x.o > 0).length; assert.ok(sum(bones) <= sum(half) && sum(half) <= sum(whole) && sum(bones) < sum(whole), `${sum(bones)} ${sum(half)} ${sum(whole)}`); });
      check(`${name}: an empty place cannot be tapped`, () => assert.deepEqual(r.empty, [0, 0, 0]));
    }
    check(`${size[0]}: without an error`, () => assert.deepEqual(b.problems.slice(0, 3), []));
  } finally { await b.close(); }
}));

/* with movement: one after another, and back to its place */
{
  const b = await stage(SIZES[1]);
  try {
    await b.open('n=0&motion=full', 800); await b.until('window.__s !== undefined', 15000);
    const all = await b.eval('window.__s.all'); const n = all.findIndex((x) => x.startsWith('row'));
    await b.open(`n=${n}&motion=full`, 900); await b.until("document.querySelector('.sch-t') !== null", 8000);
    const ids = (await b.eval('window.__s.look()')).map((x) => x[0]).filter((x) => x.startsWith('sch-t ') && !x.includes('#')).map((x) => x.slice(6));
    const film = await b.eval(`(async () => {
      const ids = ${JSON.stringify(ids)}; const steps = [{ show: [ids[0]] }, { show: ids.slice(1) }, { hide: [ids[1]] }, { show: [ids[1]] }];
      const o = () => { const m = new Map(window.__s.look().map((x) => [x[0], x])); return ids.map((id) => m.get('sch-t ' + id)); };
      const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
      window.__s.step(0, steps); await sleep(900); const first = o();
      window.__s.step(1, steps, 4000); const seen = []; const t0 = performance.now(); while (performance.now() - t0 < 2600) { seen.push([performance.now() - t0, ...o().map((x) => x[1])]); await sleep(30); }
      const both = o(); window.__s.step(2, steps); await sleep(100); const going = o(); await sleep(700); const gone = o(); window.__s.step(3, steps); await sleep(900); return { first, seen, both, going, gone, again: o() };
    })()`);
    const begins = ids.slice(1).map((_x, i) => film.seen.find((s) => s[i + 2] > 0.05)?.[0]);
    check('with movement: what is there stays, the next ones come one after another', () => { assert.equal(film.first[0][1], 1); assert.equal(film.first[1][1], 0); assert.ok(film.seen.every((s) => s[1] === 1)); for (let i = 1; i < begins.length; i += 1) assert.ok(begins[i] - begins[i - 1] >= 300, begins.join(' ')); });
    check('hidden: it goes, its place stays, it comes back there', () => { assert.ok(film.going[1][1] > 0 && film.going[1][1] < 1, String(film.going[1][1])); assert.equal(film.gone[1][1], 0); assert.equal(film.again[1][1], 1); for (const x of [film.gone, film.again]) x.forEach((y, i) => assert.ok(near(y.slice(2), film.both[i].slice(2)), y.join(' '))); });
    check('with movement: without an error', () => assert.deepEqual(b.problems.slice(0, 3), []));
  } finally { await b.close(); }
}
await rm(workspace, { recursive: true, force: true }).catch(() => undefined);
for (const p of problems) console.log(`  ✗ ${p}`);
console.log(`boards built up in the browser: ${passed} checks passed, ${problems.length} failed`);
process.exit(problems.length > 0 ? 1 : 0);
