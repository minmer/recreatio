/**
 * A SERMON WALKS THROUGH ITS BOARDS, IN A BROWSER (2026-12-28; `cogita/boards/ui/BoardWalk.tsx`) — the made-up sermon of about six minutes, with a
 * recording that has only a clock, without sound at reading speed, and by hand: the same boards in the same order, no stop left out; no sign
 * of the author at work, no error. The clocks run faster than life.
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
async function walk(how, [width, height], motion) {
  const b = await launch({ page, width, height });
  try {
    await b.size(width, height, width < 700);
    await b.open(`fast=${how === 'hand' ? 1 : 14}&motion=${motion}`, 800);
    await b.until("document.querySelector('[data-board-walk]') !== null && document.querySelector('.sch-t') !== null", 20000);
    const passages = await b.eval('window.__passages'); const names = await b.eval('window.__names');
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
      for (let k = 0; k < 1500 && await b.eval("document.querySelector('[data-board-walk]').dataset.boardWalk") !== 'hand'; k += 1) { await see(); await b.sleep(25); }
    }
    await b.sleep(400);
    return { boards: (await b.eval('window.__boards')).map((x) => names[x]), marked, author, last: await b.eval("document.querySelector('[data-board-walk]').dataset.walkStep"), passages, said, faults: b.problems.slice(0, 3) };
  } finally { await b.close(); }
}

const ways = [['recording', [1280, 720], 'off'], ['reading', [1280, 720], 'off'], ['hand', [1280, 720], 'off'], ['hand', [390, 844], 'off'], ['recording', [390, 844], 'full'], ['hand', [1280, 720], 'full']];
const got = await Promise.all(ways.map((w) => walk(...w)));
await rm(workspace, { recursive: true, force: true }).catch(() => undefined);
got.forEach((g, i) => {
  const name = `${ways[i][0]} ${ways[i][1].join('×')}, motion ${ways[i][2]}`;
  check(`${name}: it goes to the end without an error`, () => { assert.deepEqual(g.faults, []); assert.equal(Number(g.last), g.passages.length - 1); });
  check(`${name}: something is meant`, () => assert.ok(g.marked >= g.passages.length / 2, `${g.marked}`));
  check(`${name}: no sign of the author`, () => assert.equal(g.author, 0));
  /* with movement the way out and in is seen as well; without it the next board stands there at once */
  check(`${name}: the same boards in the same order`, () => assert.deepEqual(g.boards, got[ways[i][2] === 'full' ? 5 : 2].boards));
});
check('it walks: more than two boards, and home again', () => { const b = got[2].boards; assert.ok(new Set(b).size >= 4, b.join(' › ')); assert.equal(b[0], b[b.length - 1]); });
check('with movement every way leads over a common board', () => { const b = got[5].boards; const off = got[2].boards; let n = 0; for (const x of b) if (x === off[n]) n += 1; assert.equal(n, off.length); assert.ok(b.length >= off.length); });
check('no stop is left out by hand', () => assert.equal(got[2].said.size, got[2].passages.length));
console.log(`A sermon walks in the browser: ${passed} checks passed, ${problems.length} failed. ${got[2].boards.join(' › ')}`);
for (const p of problems) console.log(`  ✗ ${p}`);
process.exit(problems.length > 0 ? 1 : 0);
