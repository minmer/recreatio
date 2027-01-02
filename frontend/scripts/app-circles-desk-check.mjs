/**
 * 2026-12-26 — THE DESK, THE SERMON PAGE AND THE OPENING OF AN AREA, IN A BROWSER (order „Before the archive comes in", gaps 3 and 4;
 * `harness/circlesDesk.tsx`: two made-up Scriptoria in memory, the narrower one belongs to the wider one).
 *
 *   D1 the desk of the narrower circle: the three lists with their numbers; an item shows the thing it belongs to and its moment
 *   D2 an answer is saved in the addition; the wider circle is not touched
 *   D3 taking a correction asks once whether everyone may see it: „only here" keeps it, „show" moves it into the wider delivery
 *   D4 the sermon page: corrections, points at their moment, a note in the panel of its point; „Still open" with the desk's numbers
 *   D5 the form of an addition keeps what it does not show
 *   D6 before an area is opened: what would be readable, the list, everything private moved at once; then the button
 *   D8 the set import on its page: preview, the missing recording named, chosen beside it, saved, again nothing, undone
 *   D7 320 and 360 px and a computer, three languages, light and dark: nothing scrolls sideways, nothing too small
 *
 *   node scripts/app-circles-desk-check.mjs [shots-dir]      (NO_BROWSER=1: skipped)
 */
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
if (process.env.NO_BROWSER === '1') { console.log('SKIP app-circles-desk-check: NO_BROWSER=1'); process.exit(0); }
if (findBrowser() === null) { console.error('FAIL no browser found (NO_BROWSER=1 skips)'); process.exit(1); }
const SHOTS = process.argv[2] ?? null;
if (SHOTS !== null) await mkdir(SHOTS, { recursive: true });

let failed = 0;
let passed = 0;
const check = (name, got, want = true) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; return; }
  failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
};

const work = await mkdtemp(join(tmpdir(), 'circles-desk-'));
const page = await buildPage(work, 'desk', join(HERE, 'harness/circlesDesk.tsx'), {
  lang: 'en',
  setup: (b) => {
    /* the harness puts its stores where the account's are, and names them (names are sealed: there is no account here) */
    b.onLoad({ filter: /[\\/]library[\\/]libraryStore\.ts$/ }, async (a) => ({ contents: `${await readFile(a.path, 'utf8')}\nexport const __put = (s: LibraryStore): void => { stores.set(s.libraryId, s); };\n`, loader: 'ts', resolveDir: dirname(a.path) }));
    b.onLoad({ filter: /[\\/]library[\\/]library\.ts$/ }, async (a) => {
      const src = await readFile(a.path, 'utf8');
      if (!src.includes("let name = 'Biblioteka';")) throw new Error('harness: openLibraries no longer starts with that name');
      return { contents: src.replace("let name = 'Biblioteka';", "let name = (globalThis as any).__names?.[row.libraryId] ?? 'Biblioteka';"), loader: 'ts', resolveDir: dirname(a.path) };
    });
  }
});

const b = await launch({ page, width: 1280, height: 900 });
try {
  const open = async (query) => { await b.open(query, 150); const there = await b.until('document.querySelector("#ready, #err") !== null', 20000); if (!there || await b.eval('document.querySelector("#err")?.textContent ?? ""') !== '') throw new Error(`the page did not open (${query}): ${await b.eval('document.querySelector("#err")?.textContent ?? document.body.innerText.slice(0, 200)')} ${b.problems.join(' ')}`); await b.sleep(120); };
  const press = async (sel) => { const there = await b.until(`document.querySelector(${JSON.stringify(sel)}) !== null && !document.querySelector(${JSON.stringify(sel)}).disabled`, 5000); if (!there) throw new Error(`nothing to press: ${sel}`); await b.eval(`document.querySelector(${JSON.stringify(sel)}).click()`); await b.sleep(120); };
  const type = (sel, text) => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, ${JSON.stringify(text)}); e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const text = (sel) => b.eval(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? null`);
  const items = (which) => b.eval(`window.__desk.mine.find((e) => e[0] === window.__desk.ids.${which})?.[2].items ?? null`);
  const outside = () => b.eval('JSON.stringify(window.__desk.wide)');

  /* == D1, D2 == */
  await open('view=desk');
  check('D1 the numbers of the desk', await b.eval('[...document.querySelectorAll("[data-desk-list]")].map((e) => [e.dataset.deskList, Number(e.querySelector(".lib-count").textContent)])'), [['decide', 2], ['listen', 1], ['corrections', 2]]);
  await open('view=desk&list=odsluchaj');
  const item = await text('[data-desk-item]');
  check('D1 an item names its thing, its moment and the circle it lies in', ['A quiet harbour', '0:05', 'Only me', 'Was it really dawn?'].map((w) => item.includes(w)), [true, true, true, true]);
  check('D1 it opens on the sermon page at its second', await b.eval('document.querySelector("[data-desk-open]").getAttribute("href").includes("?t=5")'));
  const before = await outside();
  await type('.ws-item textarea', 'Yes, just before.');
  await press('[data-desk-answer]');
  await b.until('document.querySelector("[data-desk-item]") === null', 3000);
  check('D2 the answer lies in the addition', (await items('ADD_T')).questions[0], { id: 'q1', text: 'Was it really dawn?', at: '0:05', answer: 'Yes, just before.', done: 'yes' });
  check('D2 the wider circle is not touched', await outside() === before);

  /* == D3 == */
  await open('view=desk&list=sprostowania');
  await press('[data-desk-take]');
  check('D3 it asks, with the name of the circle', (await text('[data-desk-ask]')).includes('Harbour sermons for everyone'));
  check('D3 the keyboard stands on an answer', await b.eval('document.activeElement?.hasAttribute("data-desk-out") ?? false'));
  check('D3 nothing is saved before the answer', (await items('ADD_D')).corrections.filter((c) => c.proposed === 'yes').length, 2);
  await press('[data-desk-out]');
  await b.until('document.querySelector("[data-desk-left=\'1\']") !== null', 3000);
  check('D3 shown to everyone: it stands in the wider delivery, taken, and left the addition', [await b.eval('window.__desk.wide.find((e) => e[0] === window.__desk.ids.SAID)[2].corrections.map((c) => [c.right, c.proposed ?? ""])'), (await items('ADD_D')).corrections.map((c) => c.right)], [[['lit', '']], ['rung']]);
  check('D3 the next one is asked anew', await b.eval('document.querySelector("[data-desk-ask]") === null'));
  const now = await outside();
  await press('[data-desk-take]');
  await press('[data-desk-here]');
  await b.until('document.querySelector("[data-desk-left=\'0\']") !== null', 3000);
  check('D3 only here: taken in the addition, nothing outside', [(await items('ADD_D')).corrections.map((c) => [c.right, c.proposed ?? '']), await outside() === now], [[['rung', '']], true]);

  /* == D4 == */
  await open('view=page&at=transkrypt&point=p1');
  check('D4 „Still open" says the numbers of the desk', await b.eval('[...document.querySelectorAll("[data-sermon-open]")].map((e) => e.dataset.sermonOpen)'), ['2:2']);
  check('D4 the corrections stand in the transcript, with their circle', await b.eval('[...document.querySelectorAll(".sm-pg-transcript [data-sermon-fix]")].map((e) => e.querySelector("[data-circle-mark]") !== null)'), [true, true]);
  check('D4 the point stands at its moment', await b.eval('[...document.querySelectorAll("[data-sermon-aside]")].map((e) => [e.dataset.sermonAside, e.closest(".sm-pg-seg").innerText.includes("lamp was lid")])'), [['point', true]]);
  check('D4 and in the panel of the point spoken then', (await text('[data-sermon-panel="p1"]')).includes('Was it really dawn?'));
  check('D4 what stands at its place is not said again below', await b.eval('[...document.querySelectorAll("[data-additions]")].map((e) => [...e.querySelectorAll("[data-added-item]")].map((x) => x.innerText.replace(/\\s+/g, " ")))').then((l) => l.flat().map((x) => x.includes('A shorter beginning.'))), [true]);
  await open('view=page&at=plan&point=p2');
  check('D4 a note stands at its plan point', (await text('[data-sermon-panel="p2"]')).includes('Say what the bell means.'));
  await open('view=page&at=tafla');
  check('D4 the board counts the notes, only to read', [await b.eval('document.querySelector(".tf-tools button")?.innerText.match(/\\d+/)?.[0] ?? null'), await b.eval('document.querySelectorAll(".tf-hint").length')], ['2', 0]);
  await open('view=page&here=wide&at=transkrypt');
  check('D4 opened in the wider circle by who reads both: marked as the narrower one\'s', await b.eval('document.querySelector("[data-sermon-open] [data-circle-mark]")?.innerText.includes("Only me") ?? false'));

  /* == D5 == */
  await open('view=form');
  await type('[data-addition-items="questions"]', 'Was it really dawn?\nWho was there?\nA third one?');
  await press('[data-addition-save]');
  await b.sleep(200);
  const kept = await items('ADD_T');
  check('D5 a changed list keeps moments, ids and the other lists', [kept.questions.map((x) => [x.id, x.text, x.at ?? '']), kept.improve.length], [[['q1', 'Was it really dawn?', '0:05'], ['q2', 'Who was there?', ''], ['q3', 'A third one?', '']], 2]);

  /* == D6 == */
  await open('view=open');
  await b.until('document.querySelector("[data-open-counts]") !== null', 5000);
  check('D6 texts, unchecked, private pieces, held entries, proposed items', await b.eval('document.querySelector("[data-open-counts]").dataset.openCounts'), '1:1:1:1:1');
  check('D6 a way to each', await b.eval('[...document.querySelectorAll("[data-open-list] a")].map((a) => a.getAttribute("href").includes(window.__desk.ids.TEXT))'), [true]);
  await press('[data-open-move]');
  await b.until('document.querySelector("[data-open-counts]").dataset.openCounts === "1:1:0:0:0"', 4000);
  check('D6 moved at once, nothing private is left', await b.eval('document.querySelector("[data-open-counts]").dataset.openCounts'), '1:1:0:0:0');
  check('D6 it lies in the narrower addition, beside what was there', [(await items('ADD_T')).questions.map((x) => x.text), (await items('ADD_T')).materials.length], [['Was it really dawn?', 'Who was there?', 'May this be told?'], 1]);
  check('D6 a visitor\'s response holds none of it', await b.eval('/May this be told|made-up story|questions|proposed/.test(JSON.stringify(window.__desk.wide))'), false);
  check('D6 nothing opens by itself', await b.eval('window.__desk.opened'), 0);
  await press('[data-open-confirm]');
  check('D6 the button opens', await b.eval('window.__desk.opened'), 1);

  /* == D8 == */
  const SET = { format: 'recreatio/collection-set', version: 1, name: 'Made-up archive', circles: [{ id: 'all', name: 'Everyone', suggest: 'public' }, { id: 'me', name: 'Only me', suggest: 'private', belongsTo: ['all'] }], parts: [
    { circle: 'all', part: 'scriptorium', document: { format: 'recreatio/scriptorium', version: 1, entries: [{ kind: 'text', key: 'quiet', data: { title: 'A quiet harbour', kinds: ['sunday'], body: 'At dawn.' } }, { kind: 'delivery', key: 'quiet-said', data: { texts: ['@quiet'], date: '2020-05-10', transcript: '[00:01] The lamp was lid.', recordings: [{ package: 'recordings/quiet.mp3' }] } }] } },
    { circle: 'me', part: 'scriptorium', document: { format: 'recreatio/scriptorium', version: 1, entries: [{ kind: 'addition', data: { of: '@quiet', items: { questions: [{ id: 'q1', text: 'Was it dawn?' }] } } }] } }] };
  const give = async () => {
    await b.eval('document.querySelector("[data-collection-set]").open = true');
    await b.eval(`window.__desk.file('[data-collection-set-file]', 'set.json', ${JSON.stringify(JSON.stringify(SET))})`);
    await press('[data-collection-set-plan]');
    await b.until('document.querySelector("[data-collection-set-preview]") !== null && !document.querySelector("[data-collection-set-file]").disabled', 8000);
  };
  await open('view=import');
  await give();
  check('D8 the missing recording is named; the button waits for the tick', await b.eval('[document.querySelector("[data-collection-set-missing] code")?.textContent, document.querySelector("[data-collection-set-save]").disabled]'), ['recordings/quiet.mp3', true]);
  await b.eval('window.__desk.file("[data-collection-set-more]", "quiet.mp3", "sound")');
  await b.until('document.querySelector("[data-collection-set-files]") !== null && !document.querySelector("[data-collection-set-file]").disabled', 8000);
  check('D8 chosen beside it, it goes up; the points of the addition are counted', [await b.eval('document.querySelector("[data-collection-set-files]")?.dataset.collectionSetFiles ?? null'), (await text('[data-collection-set-part="me:scriptorium"]')).includes('1 open point')], ['1', true]);
  await press('[data-collection-set-tick]');
  if (SHOTS !== null) await b.shot(join(SHOTS, 'import-1280.png'));
  await press('[data-collection-set-save]');
  await b.until('document.querySelector("[data-collection-set-done]") !== null', 8000);
  check('D8 one button: everything stands, the file at its delivery', [await b.eval('window.__desk.files'), await b.eval('window.__desk.mine.filter((e) => e[1] === "addition" || e[1] === "circle").length')], [[1, 0], 2]);
  await press('[data-collection-set-plan]');
  await b.until('document.querySelector("[data-collection-set-nothing]") !== null', 8000);
  check('D8 again: nothing to save', await b.eval('document.querySelector("[data-collection-set-nothing]") !== null && document.querySelector("[data-collection-set-save]").disabled'));
  await press('[data-collection-set-undo]');
  await press('dialog[open] .wk-btn-danger, [role="dialog"] .wk-btn-danger, [role="alertdialog"] button');
  await b.until('window.__desk.files[0] === 0', 8000);
  await b.sleep(200);
  check('D8 one undo: the entries and the file are gone', [await b.eval('window.__desk.files'), await b.eval('[...window.__desk.wide, ...window.__desk.mine].filter((e) => e[1] !== "importlog").length')], [[0, 0], 0]);

  /* == D9 (2027-01-02) — broken off at the upload: what is saved, what is missing, one button that goes on == */
  for (const [lang, w, h] of [['pl', 390, 844], ['en', 1280, 900]]) {
    await b.size(w, h, w < 600);
    await open(`view=import&lang=${lang}`);
    await give();
    await b.eval('window.__desk.file("[data-collection-set-more]", "quiet.mp3", "sound")');
    await b.until('document.querySelector("[data-collection-set-files]") !== null && !document.querySelector("[data-collection-set-file]").disabled', 8000);
    await press('[data-collection-set-tick]');
    await b.eval('(window.__refuse = "words en ab12cd34: 429", true)');
    await press('[data-collection-set-save]');
    await b.until('document.querySelector("[data-collection-set-failed]") !== null', 8000);
    const said = await b.eval('(() => { const e = document.querySelector("[data-collection-set-failed]"); return [e.dataset.collectionSetFailed, [...e.children].filter((x) => x.tagName !== "DETAILS").map((x) => x.innerText).join(" "), e.querySelectorAll("li").length, e.querySelector("details")?.open]; })()');
    check(`D9 ${lang}: no number in the sentence, what is saved and what is not stands there`, [said[0], /429|ab12/.test(said[1]), said[2], said[3]], ['part', false, 2, false]);
    if (SHOTS !== null) { await b.eval('document.querySelector("[data-collection-set-failed]").scrollIntoView({ block: "center" })'); await b.shot(join(SHOTS, `stopped-${w}.png`)); }
    await b.eval('(window.__refuse = undefined, true)');
    await press('[data-collection-set-on]');
    await b.until('document.querySelector("[data-collection-set-done]") !== null', 8000);
    check(`D9 ${lang}: one press, the same files: everything stands, nothing twice`, [await b.eval('window.__desk.files'), await b.eval('["text", "delivery"].map((k) => window.__desk.wide.filter((e) => e[1] === k).length)'), await b.eval('window.__desk.mine.filter((e) => e[1] === "addition").length')], [[1, 0], [1, 1], 1]);
  }
  await b.size(1280, 900, false);

  /* == D7 == */
  const flaws = () => b.eval(`(() => {
    const out = [];
    if (document.documentElement.scrollWidth > innerWidth) out.push('scrolls sideways ' + document.documentElement.scrollWidth);
    const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    for (const e of document.querySelectorAll('button, summary, a, textarea, select')) if (seen(e) && e.getBoundingClientRect().right > innerWidth + 1 && e.closest('.sm-pg-views, .tf-tafla') === null) out.push('out ' + e.innerText.trim().slice(0, 40));
    /* nor out of the box it stands in */
    for (const e of document.querySelectorAll('.lib-box button, .lib-box details, .lib-set-import button, .lib-set-import select, .lib-set-import details, .ws-item button, .ws-item textarea, .lib-addition-form textarea')) if (seen(e) && e.getBoundingClientRect().right > e.closest('.lib-box, .ws-item, .lib-addition-form, .lib-set-import').getBoundingClientRect().right) out.push('out of its box ' + e.innerText.trim().slice(0, 40));
    /* nor pressed against the edge of a fold */
    for (const e of document.querySelectorAll('.lib-set-import button')) if (seen(e) && e.getBoundingClientRect().left < e.closest('.lib-set-import').getBoundingClientRect().left + 8) out.push('at the edge ' + e.innerText.trim().slice(0, 40));
    return [...new Set(out)].slice(0, 8);
  })()`);
  const views = [['import', 'view=import'], ['desk', 'view=desk'], ['ask', 'view=desk&list=sprostowania'], ['page', 'view=page&at=transkrypt&point=p1'], ['open', 'view=open'], ['form', 'view=form']];
  for (const [w, h, touch, lang, dark] of [[320, 700, true, 'de', false], [360, 740, true, 'pl', true], [1280, 900, false, 'en', false]]) {
    await b.size(w, h, touch);
    for (const [name, query] of views) {
      await open(`${query}&lang=${lang}${dark ? '&dark=1' : ''}`);
      if (name === 'import') await give();
      if (name === 'ask') await press('[data-desk-take]');
      if (name === 'open') await b.until('document.querySelector("[data-open-counts]") !== null', 5000);
      await b.eval('document.querySelectorAll("details").forEach((d) => { d.open = true; })');
      await b.sleep(120);
      check(`D7 ${name}, ${w} px, ${lang}${dark ? ', dark' : ''}`, await flaws(), []);
      if (SHOTS !== null) { const high = await b.eval('Math.ceil(document.querySelector("#ready").getBoundingClientRect().height + 24)'); await b.size(w, Math.min(5000, Math.max(h, high)), touch); await b.sleep(200); await b.shot(join(SHOTS, `${name}-${w}${dark ? '-dark' : ''}.png`)); await b.size(w, h, touch); }
    }
  }
  check('no error in the console', b.problems, []);
} catch (e) { failed += 1; console.error(`FAIL ${e.stack ?? e}`); } finally { await b.close(); await rm(work, { recursive: true, force: true }).catch(() => undefined); }
console.log(`app-circles-desk-check: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
