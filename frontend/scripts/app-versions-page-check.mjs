/**
 * THE PAGE OF A TEXT in a real browser (`library/versions/VersionPage.tsx`), over a made-up library (`harness/versions.tsx`):
 *   1. one sentence with its places in three works, a homily and a tower on one page; German and Polish, light and dark, 390 and 1280 px;
 *   2. from the reader: marked words become a passage; the same words are proposed as a second place; keeping them copies nothing;
 *   3. marking with mouse, keys and touch; leaving something out gives words of its own and keeps the place;
 *   4. dividing by marking words; the counted strophes of a breviary are no verses;
 *   5. the book was corrected: the difference and three answers;
 *   6. an own translation beside its original, only where the rights allow it; similar sentences are joined by a person;
 *   7. without the switch no trace; speed with 7,000 texts of Liturgia, 250 books and 2,000 quotations.
 *
 *   node scripts/app-versions-page-check.mjs [<folder for pictures>]        (about 60 s; NO_BROWSER=1 skips)
 */
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), SHOTS = process.argv[2] ?? null;
if (process.env.NO_BROWSER === '1') { console.log('SKIP app-versions-page-check: NO_BROWSER=1'); process.exit(0); }
if (findBrowser() === null) { console.error('FAIL no browser found (NO_BROWSER=1 skips)'); process.exit(1); }
if (SHOTS !== null) await mkdir(SHOTS, { recursive: true });
let failed = 0, passed = 0;
const check = (name, got, want = true) => { if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; console.log(`ok   ${name}`); return; } failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); };

const work = await mkdtemp(join(tmpdir(), 'app-versions-page-'));
const page = await buildPage(work, 'versions', join(HERE, 'harness/versions.tsx'), {
  lang: 'pl', alias: [[/core\/trials$/, join(HERE, 'harness/stubTrials.ts')], [/cogita\/versions$/, join(HERE, 'harness/stubVersions.ts')], [/maplibre-gl-worker\.mjs\?url$/, join(HERE, 'harness/stubMapWorker.ts')]],
  setup: (b) => {
    b.onLoad({ filter: /[\\/]library[\\/]libraryStore\.ts$/ }, async (a) => ({ contents: `${await readFile(a.path, 'utf8')}\nexport const __put = (s: LibraryStore): void => { stores.set(s.libraryId, s); };\n`, loader: 'ts', resolveDir: dirname(a.path) }));
    b.onLoad({ filter: /[\\/]library[\\/]library\.ts$/ }, async (a) => ({ contents: (await readFile(a.path, 'utf8')).replace("let name = 'Biblioteka';", "let name = (globalThis as any).__names?.[row.libraryId] ?? 'Biblioteka';"), loader: 'ts', resolveDir: dirname(a.path) }));
  }
});
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, S = JSON.stringify;
const b = await launch({ page, width: 1280, height: 1000 });
try {
  const open = async (query, hash, wait = 20000) => { await b.eval('location.href = "about:blank"'); await b.sleep(120); await b.open(`${query}#/workspace/library/${hash}`, 150); const there = await b.until('document.querySelector(".ver-page h1, .src-flow, #quote, #err") !== null', wait); const err = await b.eval('document.querySelector("#err")?.textContent ?? ""'); if (!there || err) throw new Error(`the page did not open (${hash}): ${err} ${b.problems.join(' ')}`); await b.sleep(350); };
  const text = (sel) => b.eval(`document.querySelector(${S(sel)})?.innerText ?? null`);
  const press = async (label, inside = 'body') => { const js = `[...document.querySelectorAll(${S(`${inside} button, ${inside} a, ${inside} summary`)})].find((e) => (e.innerText || e.textContent).split('\\n').some((l) => l.trim() === ${S(label)}) && !e.disabled)`; if (!await b.until(`${js} !== undefined`, 4000)) throw new Error(`nothing to press: ${label}\n${await b.eval('document.body.innerText')}`); await b.eval(`${js}.scrollIntoView({ block: 'center' }); ${js}.click()`); await b.sleep(250); };
  const fill = (label, value) => b.eval(`(() => { const f = [...document.querySelectorAll('label')].find((l) => l.querySelector('span')?.textContent === ${S(label)})?.querySelector('input, textarea, select'); const p = f.tagName === 'TEXTAREA' ? HTMLTextAreaElement : f.tagName === 'SELECT' ? HTMLSelectElement : HTMLInputElement; Object.getOwnPropertyDescriptor(p.prototype, 'value').set.call(f, ${S(value)}); f.dispatchEvent(new Event(f.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); })()`);
  const word = (n) => b.eval(`(() => { const e = document.querySelector('[data-w="${n}"]'); e.scrollIntoView({ block: 'center' }); const r = e.getClientRects()[0]; return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  const marked = () => b.eval('[...document.querySelectorAll(".ver-w.is-on")].map((e) => Number(e.dataset.w))');
  const key = async (k, shift = false) => { await b.eval(`document.querySelector('.ver-marks').dispatchEvent(new KeyboardEvent('keydown', { key: ${S(k)}, shiftKey: ${shift}, bubbles: true, cancelable: true }))`); await b.sleep(40); };
  const kept = (n) => b.eval(`window.__books.own(${S(id(n))})?.data ?? null`), here = () => b.eval('window.__books.own(location.hash.split("/")[4])?.data ?? null');
  const wide = () => b.eval('document.documentElement.scrollWidth - innerWidth'), shot = async (name) => { if (SHOTS !== null) await b.shot(join(SHOTS, `${name}.png`)); };

  /* -- 1 -- */
  for (const [lang, dark, w] of [['pl', 0, 1280], ['de', 1, 390], ['de', 0, 390], ['pl', 1, 1280]]) {
    await b.size(w, 1500, w === 390); await open(`lang=${lang}&dark=${dark}&free=1`, `wersje/${id(22)}`); await b.until('[...document.querySelectorAll(".ver-place")].every((e) => e.dataset.there !== undefined)');
    check(`one page, ${lang}, ${dark ? 'dark' : 'light'}, ${w}: three works`, await b.eval('[...document.querySelectorAll(".ver-place")].map((e) => [e.dataset.role, e.querySelector("a").textContent, e.dataset.there])'), [['original', 'Confessiones, nr 1', 'same'], ['quoted', 'Listy z drogi, nr 4', 'same'], ['printed', 'Mały katechizm, nr 30', 'signs']]);
    check('… the homily and the tower', await b.eval('[...document.querySelectorAll("[data-ver=made] li a")].map((e) => e.textContent).sort()'), ['Kazanie o drodze', 'Wieża: wiosło człowieka']);
    check('… nothing wider than the screen, no key as text', [await wide(), await b.eval('/versions\\.[a-z]+\\./.test(document.body.innerText)')], [0, false]);
    await shot(`page-${lang}-${dark}-${w}`);
  }
  await b.size(390, 1500, true); await open('lang=pl', `wersje/${id(22)}`); await press('Porównaj', '[data-ver=others]'); await b.sleep(200);
  check('original beside the translation on 390 px, one under the other', [await wide(), (await text('.ver-compare')).includes('inquietum'), await b.eval('(() => { const [a, c] = document.querySelectorAll(".ver-pair:not(.ver-pair-head) p"); return c.getBoundingClientRect().top >= a.getBoundingClientRect().bottom; })()')], [0, true, true]);
  check('nobody has said the original is free: no own translation', await b.eval('document.querySelector("[data-ver=no-translation]") !== null'));
  await shot('compare-390');

  /* -- 2 -- */
  await b.size(1280, 1000);
  const select = (block, from, to) => b.eval(`(() => { const w = document.createTreeWalker(document.querySelector('[data-block="${block}"]'), NodeFilter.SHOW_TEXT); let n, r = document.createRange(); while ((n = w.nextNode())) { const i = n.data.indexOf(${S(from)}), j = n.data.indexOf(${S(to)}); if (i >= 0) r.setStart(n, i); if (j >= 0) { r.setEnd(n, j + ${to.length}); break; } } const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.querySelector('[data-block]').dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); return s.toString(); })()`);
  await open('lang=pl', `${id(1)}/${id(13)}/tekst`); await b.until('document.querySelector("[data-block]") !== null');
  await select(0, 'Niecierpliwe', 'Porcie7.'); await b.sleep(100); await press('Tekst i wersje', '.src-pick'); await b.until('document.querySelector(".ver-page") !== null && document.querySelector("[data-ver=twin]") !== null', 6000);
  check('the address says the words, with the note number', [await b.eval('decodeURIComponent(location.hash).split("/").slice(3)'), await text('.ver-words .lit-reading')], [['wersje', id(13), 'nr 30', '3-11'], 'Niecierpliwe jest wiosło nasze, dopóki nie dobije w Porcie7.']);
  await press('Dopisz tam ten fragment'); await b.until(`location.hash.includes(${S(id(22))})`);
  const added = (await kept(22)).places;
  check('a second place of the same version, the other signs noted there', [added.length, added[2]?.work, added[2]?.locator, added[2]?.words, typeof added[2]?.breaks], [3, id(13), 'nr 30', [3, 11], 'string']);
  await open('lang=pl', `${id(1)}/${id(15)}/tekst`); await b.until('document.querySelector("[data-block]") !== null'); await select(1, 'kupiec', 'wodę'); await b.sleep(100); await press('Tekst i wersje', '.src-pick'); await b.until('document.querySelector("[data-ver=keep]") !== null');
  check('a book without pages: the place is called counted', (await text('[data-ver=places]')).includes('policzone przez aplikację'));
  await press('Zachowaj'); await b.until('document.querySelector("[data-ver=about]") !== null');
  const pointer = await here(); check('kept: it points and copies nothing', [pointer.text, pointer.from.in, pointer.from.part, pointer.from.words], [undefined, 'source', 'part-4', [7, 10]]);

  /* what is public names only what is public: a private library is proposed, and a place that could not be saved is not offered */
  const passage = async (pub) => { await open(`lang=de&pub=${pub}`, `${id(1)}/${id(13)}/tekst`); await b.until('document.querySelector("[data-block]") !== null'); await select(0, 'Niecierpliwe', 'Porcie7.'); await b.sleep(100); await press('Text und Fassungen', '.src-pick'); await b.until('document.querySelector("[data-ver=keep]") !== null && document.querySelector("[data-ver=twin]") !== null', 6000); };
  const offered = () => b.eval('[document.querySelector("[data-ver=keep] select")?.selectedOptions[0].text ?? null, document.querySelectorAll("[data-ver=twin] button").length, document.querySelector("[data-twin-apart]") !== null]');
  await passage(1); check('the book is public: the private library is proposed', await offered(), ['Druga', 1, false]);
  await passage(2); check('the kept sentence is public, the book is not: no button that must fail, and why', await offered(), ['Biblioteka', 0, true]); await shot('twin-apart');

  /* -- 3 -- */
  await open('lang=pl', `wersje/${id(22)}`); await press('Zaznacz słowa');
  await b.click(...await word(1)); await b.click(...await word(3)); check('two clicks', await marked(), [1, 2, 3]);
  const [x0, y0] = await word(2), [x1, y1] = await word(4); await b.mouse('mouseMoved', x0, y0); await b.mouse('mousePressed', x0, y0); await b.mouse('mouseMoved', x1, y1, { buttons: 1, button: 'left' }); await b.mouse('mouseReleased', x1, y1); await b.sleep(80); check('drawn with the mouse', await marked(), [2, 3, 4]);
  await key('Home'); await key('ArrowRight'); await key('ArrowRight', true); await key('ArrowRight', true); check('with the keys', await marked(), [1, 2, 3]); await key('Escape'); check('Esc lets go', await marked(), []);
  await b.size(390, 900, true); const tap = async (n) => { const [x, y] = await word(n); await b.touch('touchStart', [[x, y]]); await b.touch('touchEnd', []); await b.sleep(120); };
  await tap(3); await tap(0); check('with a finger', await marked(), [0, 1, 2, 3]); await shot('mark-390');
  await b.size(1280, 1000); await press('Dalej z tymi słowami'); await b.until('document.querySelector("[data-ver=keep]") !== null');
  await press('Pomiń coś albo napisz inaczej'); await fill('Słowa', 'Niecierpliwe […] wiosło nasze'); await b.sleep(100); check('it says that something is left out', (await text('[data-ver=keep]')).includes('Coś zostało pominięte'));
  await press('Zachowaj'); await b.until('document.querySelector("[data-ver=about]") !== null'); const short = await here();
  check('own words, and the place stays', [short.text, short.from, short.places.map((p) => [p.work, p.locator, /^v/.test(p.rev)])], ['Niecierpliwe […] wiosło nasze', undefined, added.slice(0, 2).map((p) => [p.work, p.locator, true])]);

  /* -- 4 -- */
  await open('lang=pl', `wersje/${id(41)}`); check('a psalm of the breviary: half verses, no verse numbers', [await b.eval('document.querySelectorAll(".ver-words .lit-verse").length'), (await text('.ver-words')).split('*').length], [0, 3]);
  await press('Podziel'); await b.click(...await word(2)); await press('wiersz'); await key('Escape'); await b.click(...await word(0)); await b.click(...await word(2)); await fill('Kto to mówi', 'choir1'); await fill('Nazwa podziału', 'Na lekcję'); await b.sleep(80); await shot('divide');
  await press('Cofnij'); await fill('Kto to mówi', 'choir1'); await b.sleep(80); await press('Zapisz'); await b.until('location.hash.split("/")[4] !== undefined && !location.hash.includes("0041")', 6000); await b.until('document.querySelector("[data-ver=about]") !== null'); const divided = await here();
  check('the division stands in a version that points at the psalm', [divided.from.entry, divided.text, divided.divisions[0].title, divided.divisions[0].units[0].role, divided.divisions[0].units[0].end, divided.divisions[0].units.some((u) => u.verse !== undefined)], [id(41), undefined, 'Na lekcję', 'choir1', 'line', false]);
  check('… and the psalm itself is as it was', await b.eval(`window.__stores[${S(id(3))}].own(${S(id(41))}).version`), 1);

  await open('lang=pl', `wersje/${id(14)}/Ps%2022,1-3`); await press('Zachowaj'); await b.until('document.querySelector("[data-ver=about]") !== null'); await press('To ten sam tekst'); await b.sleep(300);
  const psalm = await b.eval(`window.__books.all().find((e) => e.kind === 'wording' && e.data.from?.entry === ${S(id(41))})?.id ?? null`); await b.eval(`location.hash = '#/workspace/library/wersje/${psalm}'`); await b.sleep(500);
  await press('Podziel'); await press('Przejmij wersety z: Biblia Wujka'); await b.sleep(150); await shot('verses'); await press('Zapisz'); await b.sleep(500);
  check('the verses of the Bible, taken over from a version that has them', [(await here())?.divisions?.[0].units.map((u) => u.verse), await b.eval('[...document.querySelectorAll(".ver-words .lit-verse")].map((e) => e.textContent)')], [[1, 2, 3], ['1', '2', '3']]);

  /* -- 5 -- */
  const correct = async () => { await open('lang=pl', `wersje/${id(24)}`); await b.eval(`(async () => { const p = window.__books.own(${S(id(201))}); await window.__books.save({ id: p.id, kind: p.kind, data: { ...p.data, blocks: p.data.blocks.map((x, i) => (i === 0 ? { ...x, text: 'Przyjaciel pisze do przyjaciela o drodze i o moście.' } : x)) } }); })()`); await b.until('document.querySelector("[data-ver=changed] .ver-compare") !== null', 6000); };
  for (const [label, want] of [['Weź nowe brzmienie', (d) => [d.text, d.from.rev !== undefined, d.places]], ['Zostaw stare brzmienie', (d) => [d.text, d.from, d.places.map((p) => [p.locator, p.asPrinted])]], ['Tak naprawdę jest wydrukowane', (d) => [d.text, d.from, d.places.map((p) => [p.locator, p.asPrinted])]]]) {
    await correct(); if (label.startsWith('Weź')) { check('corrected: only the changed word is marked', await b.eval('[...document.querySelectorAll("[data-ver=changed] mark")].map((e) => e.textContent)'), ['domu', 'moście']); await shot('changed'); }
    await press(label); await b.until('document.querySelector("[data-ver=changed]") === null', 6000); const d = await kept(24), old = 'Przyjaciel pisze do przyjaciela o drodze i o domu.';
    check(`answer: ${label}`, JSON.parse(S(want(d))), JSON.parse(S(label.startsWith('Weź') ? [undefined, true, undefined] : [old, undefined, [['nr 3', label.startsWith('Tak') ? 'yes' : undefined]]])));
  }

  /* -- 6 -- */
  await open('lang=de&free=1', `wersje/${id(21)}`); await press('Eine eigene Übersetzung schreiben'); await fill('Übersetzung', 'Unruhig ist unser Herz, bis es ruht in dir.'); await b.eval('[...document.querySelectorAll("[data-ver=translate] input[type=checkbox]")][0].click()'); await shot('translate'); await press('Speichern'); await b.until('document.querySelector("[data-ver=about]") !== null && document.body.innerText.includes("Unruhig")', 6000);
  const mine = await here(); check('an own translation is marked as one', [mine.own, mine.ai, mine.readBy, mine.translates, mine.lang, mine.of], ['yes', 'yes', undefined, id(21), 'de', [id(20)]]);
  check('… and says so on its page', await b.eval('[...document.querySelectorAll(".ver-badges .lib-badge")].map((e) => e.textContent)'), ['eigene Übersetzung', 'mit KI', 'noch von keinem Menschen gelesen']);
  await open('lang=de&free=1', `wersje/${id(21)}`); await press('Eine eigene Übersetzung schreiben'); await fill('Übersetzung', 'Unruhig bleibt das Herz, bis es ruht.'); await press('Speichern'); await b.until('document.querySelector("[data-ver=about]") !== null && document.body.innerText.includes("Unruhig bleibt")', 6000);
  check('… and one I wrote without an AI was read by a person: nothing to say', await b.eval('[...document.querySelectorAll(".ver-badges .lib-badge")].map((e) => e.textContent)'), ['eigene Übersetzung']);
  await open('lang=pl', `wersje/${id(22)}`); await press('To ten sam tekst'); await b.sleep(400);
  check('a similar sentence is joined by a person', await b.eval(`window.__books.all().filter((e) => e.kind === 'wording' && e.data.from?.entry === ${S(id(31))}).map((e) => [e.data.of, e.data.text ?? null])`), [[[id(20)], null]]);

  /* -- 7 -- */
  await open('lang=pl', ''); check('from a quotation', await b.eval('document.querySelector("#quote p a")?.getAttribute("href")'), `#/workspace/library/wersje/${id(23)}`);
  await open('lang=pl&off=1', ''); check('without the switch: no way there', await b.eval('document.querySelector("#quote p a")'), null);
  await open('lang=pl&off=1', `${id(1)}/${id(13)}/tekst`); await b.until('document.querySelector("[data-block]") !== null'); await select(0, 'Niecierpliwe', 'Porcie7.'); await b.sleep(100); check('… and the bar of the reader is as before', (await text('.src-pick')).includes('Tekst i wersje'), false);
  await open('lang=pl&big=1', '', 60000); await b.eval('window.__long = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long = Math.max(window.__long, e.duration); }).observe({ entryTypes: ["longtask"] })');
  const t0 = Date.now(); await b.eval(`location.hash = ${S(`#/workspace/library/wersje/${id(22)}`)}`); await b.until('document.querySelector(".ver-page h1") !== null', 20000); const shown = Date.now() - t0;
  await b.until('document.querySelectorAll(".ver-place").length === 3', 30000); const places = Date.now() - t0; await b.until('document.body.innerText.includes("Czy to też tu należy?")', 30000); const all = Date.now() - t0, long = await b.eval('Math.round(window.__long)');
  console.log(`     7,000 texts of Liturgia, 250 books, 2,000 quotations: the page after ${shown} ms, all places after ${places} ms, similar words after ${all} ms, longest pause meanwhile ${long} ms`);
  check('the page is there in 2 s, the search does not hold it up', [shown < 2000, long < 400], [true, true]);
  check('nothing went wrong in the browser', b.problems, []);
} catch (e) { failed += 1; console.error(`FAIL ${e.stack ?? e}`); if (SHOTS !== null) await b.shot(join(SHOTS, 'failed.png')); } finally { await b.close(); await rm(work, { recursive: true, force: true }).catch(() => undefined); }
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
