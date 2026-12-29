/**
 * 2026-12-29 — "TAKE INTO ORBIS" ON A SCREEN (`orbis/ui/transfer/`), in a headless browser with a made-up session and a service that is only a
 * map in the memory (harness/orbisMemory.mjs). The earlier world is the invented one of `app-orbis-transfer-check.mjs`. On every state: its
 * words are there, nothing is wider than the phone, what one touches is at least 44 px, every field has a name, no key stands where words
 * should, no error in the console.
 *
 *   node scripts/app-orbis-transfer-view-check.mjs [folder for pictures]
 */
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { findBrowser, launch } from './harness/cdp.mjs';
import { transferPage } from './harness/transferPage.mjs';

const shots = process.argv[2] === undefined ? null : resolve(process.argv[2]);
if (findBrowser() === null) { console.log(process.env.NO_BROWSER === '1' ? 'SKIP: no browser' : 'FAIL: no browser'); process.exit(process.env.NO_BROWSER === '1' ? 0 : 1); }

const out = mkdtempSync(join(tmpdir(), 'app-orbis-transfer-view-'));
const page = await transferPage(out, JSON.parse(readFileSync(new URL('./fixtures/orbis-earlier-world.json', import.meta.url), 'utf8')));

let failed = 0, passed = 0;
const check = (name, got, want = true) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; console.log(`ok   ${name}`); return; }
  failed += 1;
  console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)?.slice(0, 900)}\n  want ${JSON.stringify(want)?.slice(0, 900)}`);
};
const api = await launch({ page, width: 390, height: 844 });
if (shots !== null) mkdirSync(shots, { recursive: true });
const PROBE = `(() => {
  const root = document.body;
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && e.closest('details:not([open]) > :not(summary)') === null; };
  const touch = [...root.querySelectorAll('button, a[href]:not(p a), select, input:not([type=file]):not([type=checkbox]), textarea, summary')].filter((e) => seen(e) && e.textContent !== '×');
  return {
    wide: document.documentElement.scrollWidth > window.innerWidth + 1,
    small: touch.filter((e) => e.getBoundingClientRect().height < 43).map((e) => e.tagName + ' ' + (e.textContent || e.getAttribute('aria-label') || '').slice(0, 30)),
    unnamed: [...root.querySelectorAll('select, input:not([type=file]), textarea')].filter((e) => seen(e) && !e.closest('label') && !e.getAttribute('aria-label')).length,
    keys: (root.innerText.match(/(orbisTransfer|orbisAuthor|orbisImport|orbisStore|app)\\.[a-zA-Z0-9_.-]+/g) || []),
    text: root.innerText
  };
})()`;
const has = (selector) => `document.querySelector(${JSON.stringify(selector)}) !== null`;
const click = (selector) => api.eval(`document.querySelector(${JSON.stringify(selector)}).click()`);
async function state(name, open, wait, words, then = null) {
  const before = api.problems.length;
  await api.open(open, 300);
  const there = await api.until(wait, 15000);
  if (there && then !== null) await then();
  const found = await api.eval(PROBE);
  check(`${name}: rendered`, [there, words.filter((w) => !found.text.includes(w))], [true, []]);
  if (!there) console.error(found.text.slice(0, 600), api.problems.slice(before));
  check(`${name}: nothing wider than the screen, targets 44 px, fields named, no bare keys`, [found.wide, found.small, found.unnamed, found.keys], [false, [], 0, []]);
  check(`${name}: no errors in the console`, api.problems.slice(before), []);
  if (shots !== null) await api.shot(join(shots, `${name}.png`));
}
const libraries = () => api.eval('globalThis.__mem.libs.size');
const complete = async () => { await click('[data-tr-complete]'); await api.until(has('[data-tr-go]')); };
const make = async () => { await complete(); await click('[data-tr-go]'); await api.until(has('[data-tr="done"]'), 15000); };
const trial = has('[data-tr="trial"]');

try {
  await api.size(390, 844, true);
  await state('trial', 'x=1', trial, ['Take “Water in the valley” into Orbis', 'This is a trial run', '8 towers', '1 tower without a slide', 'What you should look at', 'What stays behind', 'stays with the earlier world'], async () => {
    check('trial: refused as it is, so there is no button that makes anything, and nothing was made', [await api.eval(has('[data-tr-go]')), await libraries()], [false, 1]);
  });
  await state('trial-opened', 'x=1', trial, ['Harbours', 'Soil'], async () => { await api.eval("document.querySelectorAll('details').forEach((d) => { d.open = true; })"); await api.until(has('[data-tr-copy="prompt"]')); });
  await state('complete', 'x=1', trial, ['6 towers', 'Who sees the new world', 'Make the Orbis world'], async () => { await complete(); check('complete: still nothing was made', await libraries(), 1); });
  await state('done', 'x=1', trial, ['is in Orbis now', 'Open it', 'could not be read', 'starts fresh'], async () => {
    await make();
    await click('[data-tr-open]');
    check('done: one new world, and its address', [await libraries(), await api.eval('/orbis\\/[0-9a-f-]{36}$/.test(window.__went)')], [2, true]);
  });
  await state('existing', 'x=1', trial, ['Already in Orbis', 'Nothing has changed here since then', 'Make another one', 'Also in Orbis:'], async () => {
    await make(); await api.eval('window.__anew()'); await api.until(has('[data-tr-existing]')); await click('[data-tr-compare]'); await api.until(has('[data-tr-compared]')); await api.until(has('[data-also-in-orbis]'));
  });
  const again = async () => { await make(); await api.eval('window.__anew()'); await api.until(has('[data-in-orbis]')); };
  await state('tower-line', 'at=swiat~wieza~@vw/t/rain', trial, ['This tower also stands in Orbis: open it there'], async () => {
    await again();
    check('tower-line: one line instead of the general one, and the same in the panel of the map', [await api.eval(has('[data-also-in-orbis]')), await api.eval("document.querySelectorAll('[data-line] [data-in-orbis=tower]').length"), await api.until(has('[data-panel] [data-in-orbis=tower]'))], [false, 1, true]);
    check('tower-line: straight to the new tower', await api.eval("/orbis\\/[0-9a-f-]{36}\\/tower\\/[0-9a-f-]{36}(%3A|:)\\d+$/.test(document.querySelector('[data-in-orbis-go]').getAttribute('href'))"));
  });
  await state('question-line', 'lang=de&at=wpisy~@vw/q/river-date', trial, ['Diese Frage steht auch in Orbis: dort öffnen'], again);
  await state('undo-asked', 'x=1', trial, ['Take “Water in the valley” away again?', 'The earlier world stays as it is', 'Keep it'], async () => {
    await make(); await api.eval('window.__anew()'); await api.until(has('[data-tr-undo]')); await click('[data-tr-undo]'); await api.until('document.body.innerText.includes("Keep it")');
  });
  await state('undone', 'x=1', trial, ['Taken away. The earlier world is as it was.', 'This is a trial run'], async () => {
    await make(); await api.eval('window.__anew()'); await api.until(has('[data-tr-undo]')); await click('[data-tr-undo]'); await api.until('document.body.innerText.includes("Keep it")');
    await api.eval(`[...document.querySelectorAll('button')].find((b) => b.textContent === 'Take it away').click()`); await api.until(trial);
    check('undone: only the earlier world is left', await libraries(), 1);
  });
  /* A world made by hand: the same one, without the entry that says where it came from. */
  const byHand = async () => {
    await make();
    await api.eval("(() => { for (const l of globalThis.__mem.libs.values()) for (const [id, e] of l.entries) if (e.kind === 'orbis-origin') l.entries.delete(id); window.__anew(); })()");
    await api.until(trial);
    await api.eval("document.querySelector('[data-tr-more]').open = true");
    await api.until(has('[data-tr-candidate]'));
  };
  await state('by-hand', 'x=1', trial, ['looks like this draft, brought in by hand', '6 of its 6 towers have the name of one here', 'Connecting changes nothing in either world', 'Connect it with this world'], async () => { await byHand(); await api.eval("document.querySelector('[data-tr-candidate]').scrollIntoView()"); });
  const connected = async () => { await byHand(); await click('[data-tr-candidate] button'); await api.until(has('[data-tr-undo]')); };
  await state('separate-asked', 'x=1', trial, ['made by hand, connected on', 'Separate “Water in the valley” from this world?', 'The world in Orbis stays as it is', 'Keep the connection'], async () => {
    await connected(); await click('[data-tr-undo]'); await api.until('document.body.innerText.includes("Keep the connection")');
  });
  await state('separated', 'x=1', trial, ['Separated. Both worlds are as they were.'], async () => {
    await connected(); await click('[data-tr-undo]'); await api.until('document.body.innerText.includes("Keep the connection")');
    await api.eval("[...document.querySelectorAll('button')].find((b) => b.textContent === 'Separate').click()"); await api.until('document.body.innerText.includes("Separated.")');
    check('separated: both worlds are still there', await libraries(), 2);
  });
  /* Nobody can look now whether something stands in it, so it is noted instead of deleted; the next attempt clears it away. */
  await state('offline', 'x=1', trial, ['Nothing was saved. An empty collection may be left'], async () => { await complete(); await api.eval('globalThis.__mem.down = true'); await click('[data-tr-go]'); await api.until(has('[role=alert]')); });
  const left = await api.eval("[...globalThis.__mem.libs.keys()].filter((id) => !id.startsWith('9999'))");
  await api.eval('globalThis.__mem.down = false'); await click('[data-tr-go]'); await api.until(has('[data-tr="done"]'), 15000);
  check('offline, then again: the leftover is gone, the new world is there', await api.eval(`[globalThis.__mem.libs.size, ${JSON.stringify(left)}.some((id) => globalThis.__mem.libs.has(id))]`), [2, false]);
  await state('reader', 'reader=1', has('[role=alert]'), ['Only people who may change this world']);
  await state('unknown', 'id=11111111-1111-4111-8111-111111111111', has('[role=alert]'), ['cannot be opened with your account']);
  await state('off', 'off=1', has('[data-orbis] [role=status]'), ['not switched on']);

  await api.size(320, 640, true);
  const everything = async () => { await api.eval("document.querySelectorAll('details').forEach((d) => { d.open = true; })"); await api.until(has('[data-tr-copy="prompt"]')); };
  await state('narrow-pl', 'lang=pl&mode=dark', trial, ['To jest próba', '8 wież', 'Co zostaje'], everything);
  await state('narrow-de', 'lang=de&mode=dark', trial, ['Das ist ein Probelauf', '8 Türme', 'Was zurückbleibt'], everything);
  await api.size(1100, 800, false);
  await state('wide', 'x=1', trial, ['Make the Orbis world'], complete);
} finally { api.close(); }
console.log(`\norbis-transfer-view: ${passed} ok, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
