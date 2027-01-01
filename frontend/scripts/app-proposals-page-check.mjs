/**
 * "WHAT COULD BE PUT IN ORDER" in a real browser (`library/proposals/ProposalsPage.tsx`), inside the real Library, over made-up collections
 * (`harness/proposals.tsx`):
 *   1. before the button nothing is opened; after it seven groups; German and Polish, light and dark, 390 and 1280 px;
 *   2. notes stay on the device, come back after opening the page anew, filter the list, and go out and in again with the file;
 *   3. in all of it the service is only read from and no writing function of a collection is called;
 *   4. whoever leads nothing gets nothing; without the switch no trace;
 *   5. with 7,000 texts and 10,000 quotations the page stays awake, and "stop" is heard.
 *
 *   node scripts/app-proposals-page-check.mjs [<folder for pictures>]        (about 40 s; NO_BROWSER=1 skips)
 */
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), SHOTS = process.argv[2] ?? null;
if (process.env.NO_BROWSER === '1') { console.log('SKIP app-proposals-page-check: NO_BROWSER=1'); process.exit(0); }
if (findBrowser() === null) { console.error('FAIL no browser found (NO_BROWSER=1 skips)'); process.exit(1); }
if (SHOTS !== null) await mkdir(SHOTS, { recursive: true });
let failed = 0, passed = 0;
const check = (name, got, want = true) => { if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; console.log(`ok   ${name}`); return; } failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); };

const work = await mkdtemp(join(tmpdir(), 'app-proposals-page-'));
const page = await buildPage(work, 'proposals', join(HERE, 'harness/proposals.tsx'), {
  lang: 'pl', alias: [[/core\/trials$/, join(HERE, 'harness/stubTrials.ts')], [/(?:\.\.|\.)\/core\/me$/, join(HERE, 'harness/stubMe.ts')], [/maplibre-gl-worker\.mjs\?url$/, join(HERE, 'harness/stubMapWorker.ts')]],
  setup: (b) => {
    b.onLoad({ filter: /[\\/]library[\\/]libraryStore\.ts$/ }, async (a) => ({ contents: `${await readFile(a.path, 'utf8')}\nexport const __put = (s: LibraryStore): void => { stores.set(s.libraryId, s); };\n`, loader: 'ts', resolveDir: dirname(a.path) }));
    b.onLoad({ filter: /[\\/]library[\\/]library\.ts$/ }, async (a) => ({ contents: (await readFile(a.path, 'utf8')).replace("let name = 'Biblioteka';", "let name = (globalThis as any).__names?.[row.libraryId] ?? 'Biblioteka';"), loader: 'ts', resolveDir: dirname(a.path) }));
    /* what the page hands to the person as a file, kept for the check */
    b.onLoad({ filter: /[\\/]core[\\/]platform\.ts$/ }, async (a) => ({ contents: (await readFile(a.path, 'utf8')).replace('export async function saveBlob(', "export async function saveBlob(blob: Blob, name: string): Promise<'saved' | 'cancelled'> { (globalThis as any).__file = { name, text: await blob.text() }; return 'saved'; }\nasync function reallySaveBlob("), loader: 'ts', resolveDir: dirname(a.path) }));
  }
});
const S = JSON.stringify, b = await launch({ page, width: 1280, height: 1000 });
try {
  const open = async (query, wait = 'document.querySelector("[data-proposals-start], [data-proposals-none], #err") !== null') => { await b.eval('location.href = "about:blank"'); await b.sleep(120); await b.open(`${query}#/workspace/library/propozycje`, 150); const there = await b.until(wait, 20000), err = await b.eval('document.querySelector("#err")?.textContent ?? ""'); if (!there || err) throw new Error(`the page did not open: ${err} ${b.problems.join(' ')} ${await b.eval('document.body.innerText')}`); await b.sleep(150); };
  const click = async (sel) => { if (!await b.until(`document.querySelector(${S(sel)}) !== null`, 4000)) throw new Error(`nothing to press: ${sel}`); await b.eval(`document.querySelector(${S(sel)}).scrollIntoView({ block: 'center' }); document.querySelector(${S(sel)}).click()`); await b.sleep(150); };
  const run = async () => { await click('[data-proposals-start]'); if (!await b.until('document.querySelector("[data-proposals=done]") !== null', 30000)) throw new Error('it did not end'); await b.sleep(150); };
  const kinds = () => b.eval('[...document.querySelectorAll("[data-proposal]")].map((e) => e.dataset.proposal)'), at = () => b.eval('window.__asked.slice()'), wide = () => b.eval('document.documentElement.scrollWidth - document.documentElement.clientWidth');
  const quiet = async () => { check('… the service was only read from, no writing function was called', [(await at()).filter((x) => !x.startsWith('GET ')), await b.eval('window.__written')], [[], []]); };

  /* -- 1 -- */
  for (const [lang, dark, w] of [['de', 1, 390], ['pl', 0, 390], ['de', 0, 1280], ['pl', 1, 1280]]) {
    await b.size(w, 1500, w === 390); await open(`lang=${lang}&dark=${dark}`);
    const before = await at();
    check(`${lang}, ${dark ? 'dark' : 'light'}, ${w}: before the button only names are asked for, no entry`, [...new Set(before.map((x) => x.split('/').pop()))].sort(), ['areas', 'keys', 'libraries']);
    await run();
    check('… seven groups', await b.eval('[...document.querySelectorAll("[data-proposals-group]")].map((e) => [e.dataset.proposalsGroup, Number(e.dataset.proposalsCount)])'), [['same', 4], ['open', 1], ['psalms', 1], ['sermons', 1], ['gaps', 3], ['tests', 1], ['stays', 6]]);
    check('… nothing wider than the screen, no key as text', [await wide(), await b.eval('/proposals\\.[a-z]+|undefined|\\{\\w+\\}/i.test(document.body.innerText)')], [0, false]);
    check('… the collection that could not be opened is named', await b.eval('document.body.innerText.includes("Daleka biblioteka")'));
    if (w === 390) check('… things one can touch are high enough', await b.eval('[...document.querySelectorAll(".prp button, .prp summary")].filter((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 40).map((e) => e.outerHTML.slice(0, 90))'), []);
    await b.eval('document.querySelectorAll("[data-proposal] details").forEach((d, i) => { if (i < 2) d.open = true; })');
    check('… each way says what it does, costs, risks and how one gets back', await b.eval('[...document.querySelectorAll("[data-proposal-way]")].every((e) => e.querySelectorAll("dd").length === 4 && [...e.querySelectorAll("dd")].every((d) => d.textContent.length > 3))'));
    await quiet();
    if (SHOTS !== null) { await b.eval('scrollTo(0, 0)'); await b.shot(join(SHOTS, `top-${lang}-${dark}-${w}.png`)); await b.eval('document.querySelector("[data-proposals-group=open]").scrollIntoView()'); await b.shot(join(SHOTS, `open-${lang}-${dark}-${w}.png`)); }
  }
  check('one entry leads to its page', await b.eval('document.querySelector("[data-proposal=whole] a").getAttribute("href")'), '#/workspace/library/00000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000041');

  /* -- 2 -- */
  await b.eval('localStorage.clear()'); await open('lang=pl'); await run();
  await click('[data-proposal=sameWords] [data-proposal-answer=yes]'); await click('[data-proposal=samePsalm] [data-proposal-answer=later]'); await click('[data-proposal=noYears] [data-proposal-answer=no]'); await click('[data-proposal=noYears] [data-proposal-answer=no]');
  const pressed = () => b.eval('[...document.querySelectorAll("[data-proposal-answer][aria-pressed=true]")].map((e) => [e.closest("[data-proposal]").dataset.proposal, e.dataset.proposalAnswer])');
  check('noted, and taken back by a second press', await pressed(), [['sameWords', 'yes'], ['samePsalm', 'later']]);
  await click('[data-proposals-show=yes]'); check('only the ones with yes', (await kinds()).filter((k) => !['songs', 'songbooks', 'sermonDays', 'breviary', 'ids', 'answers'].includes(k)), ['sameWords']); await click('[data-proposals-show=all]');
  await click('[data-proposals-json]'); const json = await b.eval('window.__file'); await click('[data-proposals-text]'); const text = await b.eval('window.__file');
  check('two files', [/^uporzadkowac-\d{4}-\d\d-\d\d\.json$/.test(json.name), /\.txt$/.test(text.name), JSON.parse(json.text).groups.length, text.text.includes('[Tak]')], [true, true, 7, true]);
  await open('lang=pl'); await run(); check('still there after opening the page anew', await pressed(), [['sameWords', 'yes'], ['samePsalm', 'later']]);
  await click('[data-proposals-forget]'); check('all forgotten', [await pressed(), await b.eval('Object.keys(localStorage).filter((k) => k.includes("proposals"))')], [[], []]);
  const bring = async (content) => { await b.eval(`(() => { const f = document.querySelector('[data-proposals-back]'), d = new DataTransfer(); d.items.add(new File([${S(content)}], 'x.json')); f.files = d.files; f.dispatchEvent(new Event('change', { bubbles: true })); })()`); await b.sleep(200); return b.eval('document.querySelector("[data-proposals-took]")?.dataset.proposalsTook'); };
  check('brought back from the file', [await bring(json.text), await pressed()], ['2', [['sameWords', 'yes'], ['samePsalm', 'later']]]);
  check('another file is refused', await bring('{"format":"x"}'), 'wrong');
  await quiet(); await b.eval('localStorage.clear()');

  /* -- 4 -- */
  await open('lang=pl&leads=0'); check('whoever leads nothing gets nothing to start', await b.eval('[document.querySelector("[data-proposals-none]") !== null, document.querySelector("[data-proposals-start]")]'), [true, null]);
  await open('lang=pl&off=1', 'document.querySelector("#ready .wk-empty, #ready h1, #ready .wk-note") !== null'); check('without the switch no trace', await b.eval('document.querySelector("[data-proposals], [data-proposals-open]")'), null);

  /* -- 5 -- */
  await open('lang=pl&big=1');
  await b.eval('window.__long = 0; { let last = performance.now(); const beat = () => { const now = performance.now(); window.__long = Math.max(window.__long, now - last); last = now; setTimeout(beat, 0); }; beat(); }');
  const begun = Date.now(); await click('[data-proposals-start]');
  check('all seven groups while similar sentences are still looked for', await b.until('document.querySelectorAll("[data-proposals-group]").length === 7 && document.querySelector("[data-proposals=looking]") !== null', 30000));
  const six = Date.now() - begun; await b.sleep(1500); const stopAt = Date.now(); await click('[data-proposals-stop]');
  check('stop is heard, and what was found stays', [await b.until('document.querySelector("[data-proposals=stopped]") !== null', 3000), await b.eval('document.querySelectorAll("[data-proposals-group]").length')], [true, 7]);
  const halted = Date.now() - stopAt, longest = Math.round(await b.eval('window.__long'));
  console.log(`     seven groups after ${six} ms, stopped after ${halted} ms, the page was busy for at most ${longest} ms at a time`);
  check('quick and quiet', [six < 15000, longest < 700], [true, true]);
  await quiet();
  check('no error in the page', b.problems.filter((p) => !/404|Failed to load/.test(p)), []);
} catch (e) { failed += 1; console.error(`FAIL ${e.stack}`); } finally { await b.close?.(); await rm(work, { recursive: true, force: true }).catch(() => undefined); }
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
