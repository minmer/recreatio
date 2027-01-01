/**
 * THE PICTURES OF A TEXT AND "WHAT IS NOT RIGHT IN MY TEXTS", IN A BROWSER (`harness/sourcePictures.tsx`: an invented physics book in memory).
 *
 *   P1 the switch is off: the text as it always was, no picture, no button
 *   P2 without pictures: "picture missing", no file name and nothing of a converter — only for who may write, behind a press
 *   P3 an e-book brought in: preview, one press, the pictures stand at the printed numbers; another book is noticed; a protected one refused
 *   P4 "rysunku 6.4" opens the picture of the printed 6.4, "rys. 2.2" that of another chapter; closed with Escape
 *   P5 a formula instead of the picture in a sentence, at every place, and back; the text is not changed; a quotation keeps the words of the text
 *   P6 by hand: put, take away
 *   P7 the page: every line leads to its place, the filter, the second visit opens nothing
 *   P8 a ZIP with a text and its picture on the import of a text
 *   P9 40 parts and 320 pictures: brought in, read
 *   P10 390 and 1280 px, German and Polish, light and dark: nothing scrolls sideways
 *
 *   node scripts/app-source-pictures-check.mjs [shots-dir]      (NO_BROWSER=1: skipped)
 */
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
if (process.env.NO_BROWSER === '1') { console.log('SKIP app-source-pictures-check: NO_BROWSER=1'); process.exit(0); }
if (findBrowser() === null) { console.error('FAIL no browser found (NO_BROWSER=1 skips)'); process.exit(1); }
const SHOTS = process.argv[2] ?? null;
if (SHOTS !== null) await mkdir(SHOTS, { recursive: true });
let failed = 0, passed = 0;
const check = (name, got, want = true) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; return; }
  failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
};
const work = await mkdtemp(join(tmpdir(), 'source-pictures-'));
const page = await buildPage(work, 'src', join(HERE, 'harness/sourcePictures.tsx'), {
  lang: 'en',
  setup: (b) => b.onLoad({ filter: /[\\/]library[\\/]libraryStore\.ts$/ }, async (a) => ({ contents: `${await readFile(a.path, 'utf8')}\nexport const __put = (s: LibraryStore): void => { stores.set(s.libraryId, s); };\n`, loader: 'ts', resolveDir: dirname(a.path) }))
});
const b = await launch({ page, width: 1280, height: 900 });
try {
  const S = JSON.stringify;
  const open = async (query) => { await b.open(query, 150); if (!await b.until('document.querySelector("#ready, #err") !== null', 30000) || await b.eval('document.querySelector("#err") !== null')) throw new Error(`the page did not open (${query}): ${await b.eval('document.querySelector("#err")?.textContent ?? document.body.innerText.slice(0, 200)')} ${b.problems.join(' ')}`); await b.sleep(400); };
  const there = async (sel, ms = 8000) => { if (!await b.until(`document.querySelector(${S(sel)}) !== null`, ms)) throw new Error(`not there: ${sel}\n${await b.eval('document.body.innerText.slice(0, 1500)')}\n${b.problems.join(' ')}`); };
  const press = async (sel) => { await there(sel); if (!await b.until(`!document.querySelector(${S(sel)}).disabled`, 20000)) throw new Error(`stays disabled: ${sel}`); await b.eval(`document.querySelector(${S(sel)}).click()`); await b.sleep(150); };
  const type = (sel, text) => b.eval(`(() => { const e = document.querySelector(${S(sel)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, ${S(text)}); e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const body = () => b.eval('document.body.innerText');
  const count = (sel) => b.eval(`document.querySelectorAll(${S(sel)}).length`);
  const shot = async (name) => { if (SHOTS !== null) await b.shot(join(SHOTS, `${name}.png`)); };
  const r10 = 'at=' + encodeURIComponent('201');

  /* == P1 == */
  await open(`view=read&off=1&${r10}`);
  check('P1 as it always was', [(await body()).includes('OBRAZEK EPUB'), await count('[data-figure], [data-in-text], [data-figure-edit]')], [true, 0]);
  await open('view=box&off=1');
  check('P1 no button for pictures', await count('[data-source-pictures]'), 0);

  /* == P2 == */
  await open(`view=read&mode=read&${r10}`);
  await there('[data-figure="missing"]');
  let words = await body();
  check('P2 a reader: missing, and no word of a converter', [words.includes('Picture missing'), /p_7|EPUB|\(red\.\)|GRAFIKA/.test(words), await count('[data-figure-edit]'), words.includes('Rysunek 6.4')], [true, false, 0, true]);
  await open(`view=read&${r10}`);
  await there('[data-figure-edit]');
  check('P2 who writes: not at once', /p_78/.test(await body()), false);
  await press('[data-figure-edit]');
  check('P2 … but behind a press', /p_78/.test(await body()));

  /* == P3 == */
  await open('view=box');
  await press('[data-source-pictures]');
  await there('[data-bring-files]', 15000);
  await b.eval('window.__src.give("[data-bring-files]", "locked")');
  await there('[data-bring] [role="alert"]');
  check('P3 a protected book is refused', [/protect/i.test(await b.eval('document.querySelector("[data-bring] [role=alert]").innerText')), await count('[data-bring-plan]')], [true, 0]);
  await b.eval('window.__src.give("[data-bring-files]", "wrong")');
  await there('[data-bring-book]');
  check('P3 another book is noticed', await b.eval('document.querySelector("[data-bring-book]").dataset.bringBook'), 'other');
  await b.eval('window.__src.give("[data-bring-files]", "epub")');
  await there('[data-bring-book="same"]');
  const listed = (name) => b.eval(`Number(document.querySelector('[data-bring-list="${name}"] summary')?.innerText.match(/(\\d+)\\s*$/)?.[1] ?? 0)`);
  check('P3 fits, in sentences, missing, nowhere, small', [await listed('fits'), await listed('inText'), await listed('missing'), await listed('loose'), await listed('small')], [2, 1, 1, 1, 1]);
  await shot('bring-1280');
  check('P3 nothing is there before the press', await b.eval('window.__src.files'), 0);
  const before = await b.eval('window.__src.text()');
  await press('[data-bring-run]');
  await there('[data-bring-done]', 20000);
  check('P3 three files for four places, the text untouched', [await b.eval('window.__src.files'), await b.eval('window.__src.text()') === before], [3, true]);

  /* == P4 == */
  await open(`view=read&full=1&mode=read&${r10}`);
  await there('[data-figure-picture="shown"]');
  check('P4 the picture in its place, named for who cannot see it', await b.eval('[...document.querySelectorAll("[data-figure]")].map((e) => [e.dataset.figure, e.querySelector("img")?.alt ?? ""])'), [['shown', 'Rysunek 6.4'], ['missing', '']]);
  check('P4 a light ground', await b.eval('getComputedStyle(document.querySelector("[data-figure-picture]")).backgroundColor'), 'rgb(255, 255, 255)');
  const refs = await b.eval('[...document.querySelectorAll("button.src-ref")].map((e) => e.innerText)');
  check('P4 the figures a sentence names', refs, ['rysunku 6.4', 'rys. 2.2']);
  const pressRef = (n) => b.eval(`document.querySelectorAll("button.src-ref")[${n}].click()`);
  await pressRef(0);
  await there('[role="dialog"] img');
  await b.sleep(500);
  check('P4 "rysunku 6.4" is the printed one, on paper', await b.eval('(() => { const i = document.querySelector("[role=dialog] img"); return [document.querySelector("[role=dialog]").getAttribute("aria-label"), i.naturalWidth, getComputedStyle(i).backgroundColor]; })()'), ['Rysunek 6.4', 640, 'rgb(255, 255, 255)']);
  await shot('big-1280');
  await b.key('Escape'); await b.sleep(300);
  check('P4 closed', await count('[role="dialog"] img'), 0);
  await pressRef(1);
  await there('[role="dialog"] img');
  await b.until('document.querySelector("[role=dialog] img")?.naturalWidth > 0', 3000);
  check('P4 "rys. 2.2" is the one of chapter one', await b.eval('document.querySelector("[role=dialog] img").naturalWidth'), 500);

  /* == P5 == */
  await open(`view=read&full=1&${r10}`);
  await there('[data-in-text="shown"]');
  check('P5 the picture stands in the sentence, twice', await count('[data-in-text="shown"] img'), 2);
  check('P5 a quotation keeps the words of the text', await b.eval(`(() => { window.__src.select('[data-in-text]'); const p = document.querySelector('[data-in-text]').closest('p, div'); const s = getSelection(); s.selectAllChildren(p); let out = ''; const e = new ClipboardEvent('copy', { clipboardData: new DataTransfer(), bubbles: true, cancelable: true }); p.dispatchEvent(e); out = e.clipboardData.getData('text/plain'); return out === '' ? 'no handler' : out.includes('⟦OBRAZEK EPUB: p_77.jpg⟧'); })()`));
  const text5 = await b.eval('window.__src.text()');
  await press('[data-in-text-name="p_77.jpg"]');
  await there('[data-name-panel]');
  await type('[data-name-panel] [data-figure-tex]', '\\frac{1}{');
  await b.sleep(400);
  check('P5 a broken formula is not taken', await b.eval('document.querySelector("[data-figure-write]").disabled'));
  await type('[data-name-panel] [data-figure-tex]', 'd = vt');
  await b.sleep(200);
  await shot('formula-1280');
  await press('[data-figure-write]');
  await there('[data-in-text="formula"]');
  check('P5 read as a formula at both places, the text untouched', [await count('[data-in-text="formula"] [data-tex="d = vt"]'), await b.eval('window.__src.text()') === text5], [2, true]);
  await press('[data-figure-unwrite]');
  await b.until('document.querySelector("[data-in-text=formula]") === null', 3000);
  check('P5 and back', await count('[data-in-text="shown"]'), 2);

  /* == P6 == */
  await open(`view=read&full=1&${r10}`);
  await there('[data-figure="missing"] [data-figure-edit]');
  await press('[data-figure="missing"] [data-figure-edit]');
  await b.eval('window.__src.one("[data-figure=missing] [data-figure-file]")');
  await b.until('document.querySelectorAll("[data-figure=shown]").length === 2', 6000);
  check('P6 put by hand', [await count('[data-figure="shown"]'), await b.eval('window.__src.files')], [2, 4]);
  await press('[data-figure-remove]');
  await there('.ui-modal button, [role="dialog"] button');
  await b.eval('[...document.querySelectorAll("[role=dialog] button, [role=alertdialog] button")].find((e) => /take/i.test(e.innerText))?.click()');
  await b.until('window.__src.files === 3', 4000);
  check('P6 taken away, with its file', [await count('[data-figure="missing"]'), await b.eval('window.__src.files')], [1, 3]);

  /* == P7 == */
  await open('view=report');
  await there('[data-text-report="still"]', 20000);
  check('P7 what is not right', await b.eval('[...document.querySelectorAll("[data-text-kind]")].map((e) => [e.dataset.textKind, Number(e.querySelector(".lib-count").innerText)])'), [['picture', 4], ['formula', 1], ['ref', 1]]);
  await press('[data-text-book] button');
  await press('[data-text-kind="formula"]');
  check('P7 the filter', await b.eval('[...document.querySelectorAll("[data-text-line]")].map((e) => e.dataset.textLine)'), ['formula']);
  await shot('report-1280');
  await b.eval('document.querySelector("[data-text-line] a").click()');
  await there('.src-block.is-hit');
  check('P7 the line leads to its place', (await b.eval('document.querySelector(".src-block.is-hit").innerText')).includes('Zły wzór'));

  /* == P8 == */
  await open('view=box');
  await b.eval('[...document.querySelectorAll("button")].find((e) => /import|add|text/i.test(e.innerText) && !e.hasAttribute("data-source-pictures"))?.click()');
  await b.sleep(500);
  await there('input[type="file"][accept*=".zip"]');
  await b.eval('window.__src.give("input[type=file][accept*=\'.zip\']", "withText")');
  await b.until('/Rys\\. 11\\.2/.test(document.body.innerText) || /find their place/.test(document.body.innerText)', 6000);
  await b.eval('[...document.querySelectorAll("button")].find((e) => /check|preview/i.test(e.innerText))?.click()');
  await b.until('/find their place/.test(document.body.innerText)', 6000);
  words = await body();
  check('P8 text and pictures in one preview', [/find their place: 1/.test(words), /not in the package: 1/.test(words)], [true, true]);
  await shot('zip-1280');

  /* == P9 == */
  await open('view=box&big=1');
  await press('[data-source-pictures]');
  await there('[data-bring-files]', 15000);
  let from = Date.now();
  await b.eval('window.__src.give("[data-bring-files]", "big")');
  const madeIn = Date.now() - from; from = Date.now();
  await b.until('document.querySelector("[data-bring-run]") !== null && !document.querySelector("[data-bring-run]").disabled', 30000);
  const planIn = Date.now() - from;
  from = Date.now();
  await press('[data-bring-run]');
  await there('[data-bring-done]', 60000);
  console.log(`speed: 320 pictures — package made ${madeIn} ms, preview ${planIn} ms, brought in ${Date.now() - from} ms (memory instead of a net)`);
  check('P9 all of them, in one entry', [await b.eval('window.__src.files'), await b.eval('window.__src.entries.filter((e) => e[0] === "figures").length'), await b.eval('window.__src.entries.find((e) => e[0] === "figures")[1].items.length')], [320, 1, 320]);
  console.log(`the entry of 320 pictures: ${await b.eval('JSON.stringify(window.__src.entries.find((e) => e[0] === "figures")[1]).length')} bytes`);

  /* == P10 == */
  for (const [w, h] of [[390, 844], [1280, 900]]) for (const lang of ['de', 'pl']) for (const dark of [0, 1]) {
    await b.size(w, h, w < 500);
    for (const view of ['read', 'report', 'box']) {
      await open(`view=${view}&full=1&lang=${lang}&dark=${dark}&${r10}`);
      if (view === 'report') { await there('[data-text-report="still"]', 20000); await press('[data-text-book] button'); }
      if (view === 'read') { await there('[data-figure-edit]'); await press('[data-figure-edit]'); await b.sleep(300); }
      if (view === 'box') { await press('[data-source-pictures]'); await there('[data-bring-files]', 15000); await b.eval('window.__src.give("[data-bring-files]", "epub")'); await there('[data-bring-plan]'); await b.sleep(200); }
      check(`P10 ${view} ${w} ${lang} ${dark ? 'dark' : 'light'}: nothing sideways`, await b.eval('document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll("[role=dialog] *, .src-figure *, .tck *")].every((e) => e.closest(".katex") !== null || e.closest("[hidden]") !== null || e.getBoundingClientRect().right <= innerWidth + 1)'));
      check(`P10 ${view} ${w} ${lang}: no key instead of words`, /(?:sourceFigures|textCheck)\./.test(await body()), false);
      if (lang === 'pl' || dark === 1) await shot(`${view}-${w}-${lang}-${dark ? 'dark' : 'light'}`);
    }
  }
  check('nothing thrown', b.problems.filter((x) => !/Failed to load resource/.test(x)), []);
} finally { await b.close(); await rm(work, { recursive: true, force: true }).catch(() => undefined); }
console.log(failed === 0 ? `${passed} checks passed` : `${failed} FAILED, ${passed} passed`);
process.exit(failed === 0 ? 0 : 1);
