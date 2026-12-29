/**
 * `idbUpdate` (core/idb.ts) in a real browser: two instances of the module, each with a connection of its own as in two tabs, change the
 * same key at once, and nothing is lost. (NO_BROWSER=1: skipped.)
 *
 *   node scripts/app-idb-update-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findBrowser, launch } from './harness/cdp.mjs';

if (process.env.NO_BROWSER === '1') { console.log('skipped'); process.exit(0); }
if (findBrowser() === null) { console.error('FAIL no browser (or NO_BROWSER=1)'); process.exit(1); }
const workspace = await mkdtemp(join(tmpdir(), 'app-idb-update-'));
const idb = fileURLToPath(new URL('../src/app/core/idb.ts', import.meta.url)).replace(/\\/g, '/');
let ok = false;
try {
  await build({
    stdin: { contents: `import * as a from '${idb}?a';\nimport * as b from '${idb}?b';\nglobalThis.two = [a, b];`, resolveDir: workspace, loader: 'ts' },
    bundle: true, format: 'iife', platform: 'browser', outfile: join(workspace, 'two.js'), logLevel: 'error',
    plugins: [{ name: 'twice', setup(b) { b.onResolve({ filter: /idb\.ts\?[ab]$/ }, (a) => ({ path: a.path.slice(0, -2), suffix: a.path.slice(-2) })); } }]
  });
  await writeFile(join(workspace, 'two.html'), '<!doctype html><script src="two.js"></script>');
  const browser = await launch({ page: join(workspace, 'two.html') });
  await browser.open('', 300);
  const got = await browser.eval(`(async () => {
    const run = async (add) => {
      await two[0].idbDelete('progress', 'k');
      const said = await Promise.all(Array.from({ length: 40 }, (_, i) => add(i, two[i % 2])));
      return [said.every(Boolean), new Set(await two[1].idbGet('progress', 'k')).size];
    };
    const inOne = await run((i, m) => m.idbUpdate('progress', 'k', (had) => [...(had ?? []), i]));
    const apart = await run(async (i, m) => m.idbPut('progress', 'k', [...(await m.idbGet('progress', 'k') ?? []), i]));
    const broken = await two[0].idbUpdate('progress', 'k', () => { throw new Error('no'); });
    const after = (await two[0].idbGet('progress', 'k')) !== null;
    await two[1].idbUpdate('progress', 'k', () => undefined);
    /* The room runs out after the write was taken, before the transaction is through: nothing lies there, so nothing may be claimed. */
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) { const r = put.call(this, value, key); r.addEventListener('success', () => { this.transaction.abort(); }); return r; };
    const undone = [await two[0].idbPut('progress', 'late', 1), await two[1].idbUpdate('progress', 'late', () => 1)];
    IDBObjectStore.prototype.put = put;
    const lies = [await two[0].idbGet('progress', 'late'), await two[0].idbPut('progress', 'late', 0), await two[0].idbGet('progress', 'late'), await two[0].idbPut('progress', 'late', () => 1)];
    return { undone, lies, two: two[0] !== two[1], inOne, lostApart: apart[1] < 40, broken, after, gone: await two[0].idbGet('progress', 'k') === null };
  })()`);
  await browser.close();
  const want = { undone: [false, false], lies: [null, true, 0, false], two: true, inOne: [true, 40], lostApart: true, broken: false, after: true, gone: true };
  ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(ok ? 'ok   read, changed and written in one transaction: forty changes from two tabs, none lost; written means through' : `FAIL\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
} finally {
  await rm(workspace, { recursive: true, force: true });
}
process.exit(ok ? 0 : 1);
