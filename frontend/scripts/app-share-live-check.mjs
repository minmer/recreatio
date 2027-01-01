/**
 * SHOWING SOMETHING LIVE, AND ITS RIGHTS (`liturgy/show/ShareWindow.tsx`, `rights/goesOut.ts`), in a browser: an edition nobody has allowed yet is no
 * refusal, the window offers to open it; only a record of rights holds it back, with its title; a record that allows it lets it go. The same with the switch,
 * and for everybody in a library that keeps rights.
 *
 *   node scripts/app-share-live-check.mjs
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPage } from './harness/build.mjs';
import { launch } from './harness/cdp.mjs';

const folder = await mkdtemp(join(tmpdir(), 'app-share-live-')), here = (name) => join(process.cwd(), 'scripts/harness', name);
const page = await buildPage(folder, 'shareLive', here('shareLive.tsx'), {
  alias: [[/core\/trials$/, here('stubShare.ts')], [/^\.\.\/persistence$/, here('stubShare.ts')], [/\.\.?\/libraryStore$/, here('stubPassageStore.ts')], [/^\.\.\/\.\.\/library$/, here('stubShareLibrary.ts')]], body: 'margin:0'
});
const b = await launch({ page });
let passed = 0;
const ok = (what) => { passed += 1; console.log(`ok   ${what}`); };
const text = (sel) => b.eval(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? null`);
/** Opened, looked at, pressed: how the window stood, what it said, what was asked of the service. */
async function share(query) {
  await b.open(query, 200);
  assert.ok(await b.until("['open','closed','stopped'].includes(document.querySelector('[data-share]')?.dataset.share)", 10000), query);
  const stood = await b.eval("document.querySelector('[data-share]').dataset.share"), button = await text('[data-share-go]');
  await b.eval("document.querySelector('[data-share-go]').click(); 0");
  assert.ok(await b.until("document.querySelector('[role=alert]') !== null", 10000), `${query}: no answer`);
  const asked = await b.eval('__asked');
  return { stood, button, said: await text('[role=alert]'), opened: asked.some((x) => /^PUT .*\/live$/.test(x)), wrote: asked.some((x) => x === 'WRITE river.book share,live'), began: asked.some((x) => /^POST/.test(x)) };
}
try {
  for (const [name, how] of [['with the switch', 'signed=1'], ['in a library that keeps rights, without the switch', 'keeps=1'], ['as today, without either', 'x=1']]) {
    const none = await share(how);
    assert.deepEqual([none.stood, none.opened, none.wrote, none.began], ['closed', true, true, true], `${name}: ${JSON.stringify(none)}`);
    assert.match(none.button, /Dopuść/); assert.match(none.said, /this service begins nothing/);
    const before = await share(`${how}&yes=1`);
    assert.deepEqual([before.stood, before.began], ['open', true], `${name}: ${JSON.stringify(before)}`);
    ok(`${name}: no record and no yes yet, the window offers to open it and does; a yes given before still holds`);
  }
  for (const how of ['signed=1', 'keeps=1']) {
    for (const yes of ['', '&yes=1']) {
      const no = await share(`${how}&record=no${yes}`);
      assert.deepEqual([no.opened, no.wrote, no.began], [false, false, false], JSON.stringify(no));
      assert.match(no.said, /Śpiewnik znad rzeki/);
    }
    const may = await share(`${how}&record=yes`);
    assert.deepEqual([may.stood, may.opened, may.began], ['closed', true, true], JSON.stringify(may));
    ok(`${how}: a record that says no is a refusal with its title, before anything is asked of the service; one that allows it lets it go`);
  }
  console.log(`\n${passed} checks passed`);
} finally { await b.close(); await rm(folder, { recursive: true, force: true }); }
