/**
 * MY OWN WORKS AND THE ONE PICKER in a real browser, over a made-up library (`harness/ownWorks.tsx`):
 *   1. the shelf: finished works with what became of them; German and Polish, light and dark, 390 and 1280 px;
 *   2. the page of an edition leads back to the text and the days it was spoken; perhaps the same work: yes and no;
 *   3. who cannot open the Scriptorium learns nothing of it;
 *   4. quotations that could be connected: things at once, books on asking, a yes writes beside, the text stays;
 *   5. the one picker in a text, a plan, a material, a field, a note and blocks; marked words stay;
 *   6. without the switch the old pickers, and no trace of the new.
 *
 *   node scripts/app-own-page-check.mjs [<folder for pictures>]        (1 to 3 minutes; NO_BROWSER=1 skips)
 */
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), SHOTS = process.argv[2] ?? null;
if (process.env.NO_BROWSER === '1') { console.log('SKIP app-own-page-check: NO_BROWSER=1'); process.exit(0); }
if (findBrowser() === null) { console.error('FAIL no browser found (NO_BROWSER=1 skips)'); process.exit(1); }
if (SHOTS !== null) await mkdir(SHOTS, { recursive: true });
let failed = 0, passed = 0;
const check = (name, got, want = true) => { if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; console.log(`ok   ${name}`); return; } failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); };

const work = await mkdtemp(join(tmpdir(), 'app-own-page-'));
const page = await buildPage(work, 'ownWorks', join(HERE, 'harness/ownWorks.tsx'), {
  lang: 'pl', alias: [[/core\/trials$/, join(HERE, 'harness/stubTrials.ts')], [/cogita\/versions$/, join(HERE, 'harness/stubVersions.ts')], [/maplibre-gl-worker\.mjs\?url$/, join(HERE, 'harness/stubMapWorker.ts')]],
  setup: (b) => {
    b.onLoad({ filter: /[\\/]library[\\/]libraryStore\.ts$/ }, async (a) => ({ contents: `${await readFile(a.path, 'utf8')}\nexport const __put = (s: LibraryStore): void => { stores.set(s.libraryId, s); };\n`, loader: 'ts', resolveDir: dirname(a.path) }));
    b.onLoad({ filter: /[\\/]library[\\/]library\.ts$/ }, async (a) => ({ contents: (await readFile(a.path, 'utf8')).replace("let name = 'Biblioteka';", "let name = (globalThis as any).__names?.[row.libraryId] ?? 'Biblioteka';"), loader: 'ts', resolveDir: dirname(a.path) }));
  }
});
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, S = JSON.stringify, RIVER = 'Rzeka nie pyta nikogo o drogę, a jednak zawsze trafia do morza';
const b = await launch({ page, width: 1280, height: 1000 });
try {
  const open = async (query, hash, there = '.ver-page h1, #probe, #shelf, .shelf') => { await b.eval('location.href = "about:blank"'); await b.sleep(120); await b.until('location.href === "about:blank"'); /* on a busy computer this can take a while */ await b.open(`${query}#/workspace/library/${hash}`, 150); const ok = await b.until(`document.querySelector(${S(`${there}, #err`)}) !== null`, 20000), err = await b.eval('document.querySelector("#err")?.textContent ?? ""'); if (!ok || err) throw new Error(`the page did not come up: ${hash}\n${err}\n${await b.eval('document.body.innerText')}`); };
  const text = (sel) => b.eval(`document.querySelector(${S(sel)})?.innerText ?? null`), all = (sel, js) => b.eval(`[...document.querySelectorAll(${S(sel)})].map((e) => ${js})`);
  const press = async (label, inside = 'body') => { const js = `[...document.querySelectorAll(${S(`${inside} button, ${inside} a`)})].find((e) => (e.innerText || e.textContent).trim() === ${S(label)} && !e.disabled)`; if (!await b.until(`${js} !== undefined`, 5000)) throw new Error(`nothing to press: ${label}\n${await b.eval('document.body.innerText')}`); await b.eval(`${js}.click()`); await b.sleep(150); };
  const hit = async (sel) => { if (!await b.until(`document.querySelector(${S(sel)}) !== null && !document.querySelector(${S(sel)}).disabled`, 5000)) throw new Error(`not there: ${sel}\n${await b.eval('document.body.innerText')}`); await b.eval(`document.querySelector(${S(sel)}).click()`); await b.sleep(120); };
  const put = async (sel, value) => { await b.eval(`(() => { const f = document.querySelector(${S(sel)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(f, ${S(value)}); f.dispatchEvent(new Event('input', { bubbles: true })); })()`); await b.sleep(150); };
  const wide = () => b.eval('document.documentElement.scrollWidth - innerWidth'), keys = () => b.eval('/(ownWorks|passagePick|versions)\\.[a-z]+/i.test(document.body.innerText)'), shot = async (name) => { if (SHOTS !== null) await b.shot(join(SHOTS, `${name}.png`)); };
  const data = () => b.eval('window.__data'), pointers = () => b.eval('window.__books.ofKind("wording").map((e) => e.data)');

  /* -- 1 -- */
  for (const [lang, dark, w] of [['pl', 0, 1280], ['de', 1, 390], ['de', 0, 390], ['pl', 1, 1280]]) {
    await b.size(w, 1300, w === 390); await open(`lang=${lang}&dark=${dark}`, 'polka/moje', '[data-own=works]'); await b.until('document.querySelector("[data-own=maybe]") !== null');
    check(`the shelf, ${lang}, ${dark ? 'dark' : 'light'}, ${w}: three works, no sketch`, await all('[data-own-work]', 'e.dataset.ownWork'), [id(31), id(35), id(34)]);
    check('… nothing wider than the screen, no key as text', [await wide(), await keys()], [0, false]); await shot(`shelf-${lang}-${dark}-${w}`);
  }
  check('… the homily with its days', await text(`[data-own-work="${id(31)}"] .sh-row-meta`), 'napisane · wygłoszone 2 razy · z nagraniem · opublikowane 6 maja 2024');
  check('… the line leads to where it is written', (await b.eval(`document.querySelector('[data-own-work="${id(31)}"] a').getAttribute('href')`)).includes(id(31)));
  await open('lang=pl', 'probe/shelf', '#shelf a'); check('the entrance stands on the shelf', await b.eval('document.querySelector("[data-shelf-entrance=moje]")?.getAttribute("href")'), '#/workspace/library/polka/moje');

  /* -- 2 -- */
  await b.size(1280, 1300); await open('lang=pl', `wersje/${id(51)}`); await b.until('document.querySelector("[data-ver=editions]") !== null');
  check('what was published leads back: written, spoken twice, published', await all('[data-ver=editions] [data-step]', '[e.dataset.step, e.dataset.here]'), [['written', 'false'], ['spoken', 'false'], ['spoken', 'false'], ['published', 'true']]);
  check('… and the text itself is not proposed as something alike', (await all('[data-ver=others] li a', 'e.textContent')).filter((x) => x.startsWith('Droga rzeki')), []);
  await shot('edition'); const before = await b.eval(`JSON.stringify(window.__stores[${S(id(2))}].all())`);
  await open('lang=pl', `wersje/${id(31)}`); await b.until('document.querySelector("[data-ver=editions]") !== null'); check('perhaps the same work is asked', (await text('[data-ver=editions]')).includes('Rzeka i my'));
  await press('Tak, to samo', '[data-ver=editions]'); await b.until('document.querySelector("[data-ver=editions]").innerText.includes("To samo dzieło:")');
  check('a yes: versions beside, the texts as they were', [(await pointers()).map((d) => [d.from?.entry, d.text ?? null]).sort(), await b.eval(`JSON.stringify(window.__stores[${S(id(2))}].all())`) === before], [[[id(31), null], [id(36), null]], true]);
  check('… in a Library of the same group with their name', (await pointers()).map((d) => d.title).filter((x) => x !== undefined).length > 0);
  await open('lang=pl&apart=1', `wersje/${id(31)}`); await b.until('document.querySelector("[data-ver=editions]") !== null'); await press('Tak, to samo', '[data-ver=editions]'); await b.until('window.__books.ofKind("wording").length === 2', 5000);
  check('… in a Library of another group without a title or a word of mine', await b.eval('/Droga rzeki|Rzeka i my|szuka/.test(JSON.stringify([...window.__books.ofKind("wording"), ...window.__books.ofKind("textwork")]))'), false);
  await open('lang=pl', 'polka/moje', '[data-own=maybe]'); await press('Nie', '[data-own=maybe]'); await b.sleep(200); check('a no is remembered', await b.eval('document.querySelector("[data-own=maybe]") === null'));
  await b.eval('localStorage.clear()');

  /* -- 3 -- */
  await open('lang=pl&guest=1', `wersje/${id(51)}`); await b.sleep(600);
  check('without the Scriptorium: the edition, and not a word of an original', [(await text('.ver-page')).includes('Każdy czegoś szuka'), await b.eval('document.querySelector("[data-ver=editions], [data-ver=connected]")'), await b.eval(`document.body.innerHTML.includes(${S(id(31))})`)], [true, null, false]); await shot('guest');
  await open('lang=pl&guest=1', 'polka/moje', '[data-own=works]'); check('… and the shelf is empty', await all('[data-own-work]', 'e.dataset.ownWork'), []);

  /* -- 4 -- */
  for (const [lang, dark, w] of [['de', 1, 390], ['pl', 0, 1280]]) {
    await b.size(w, 1300, w === 390); await open(`lang=${lang}&dark=${dark}`, 'polaczenia'); await b.until('document.querySelector("[data-now=still]") !== null');
    check(`connect, ${lang}, ${w}: three texts of mine, the quotation`, await all('[data-proposal]', '[...e.querySelectorAll("[data-hit]")].map((h) => h.dataset.hit)'), [[id(13)], [id(13)], [id(13)]]);
    check('… nothing wider than the screen, no key as text', [await wide(), await keys()], [0, false]); await shot(`connect-${lang}-${w}`);
  }
  await b.eval(`[...document.querySelectorAll('.wk-btn')].find((e) => e.innerText.includes('całe teksty') || e.innerText.includes('cały tekst')).click()`); await b.until('document.querySelector("[data-now=still]") !== null && document.querySelectorAll("[data-hit]").length === 6', 6000);
  check('with the books: the place in the letters beside each', await all('[data-proposal]', '[...e.querySelectorAll("[data-hit] a")].map((h) => h.textContent)'), Array.from({ length: 3 }, () => ['Listy znad wody, nr 2 (cytat)', 'Listy znad wody, nr 2']).map((x) => x));
  const own = await b.eval(`JSON.stringify(window.__stores[${S(id(2))}].all())`);
  await b.eval(`[...document.querySelectorAll('[data-hit="${id(11)}"]')][0].querySelector('button').click()`); await b.until('document.body.innerText.includes("Połączono.")', 5000);
  const made = await pointers(); check('a yes writes the place beside, without copying words', [made.length, made[0]?.text ?? null, made[0]?.from.in, made[0]?.places.map((p) => [p.work, p.locator])], [1, null, 'text', [[id(11), 'nr 2']]]);
  check('… my text stays letter for letter', await b.eval(`JSON.stringify(window.__stores[${S(id(2))}].all())`), own);

  /* -- 5 -- */
  const find = async (words, one) => { await put('[data-passage-pick] input', words); await hit(`[data-pick="${id(one)}"]`); }, probe = async (which, lang = 'pl') => { await open(`lang=${lang}`, `probe/${which}`, '#probe [data-pick-open]'); await hit('[data-pick-open]'); };
  const thought = async (which, first = false) => { const q = `probe/thought-${which}`; if (first) await open('lang=pl', q, '#probe .cg'); else { await b.eval(`location.hash = '#/workspace/library/${q}'`); await b.sleep(200); } if (which !== 'blocks') await hit('[data-pick-open]'); };
  await b.size(390, 1100, true); await probe('text'); await find('Listy', 11); await put('[data-passage-pick] input', 'nr 2'); await b.until('document.querySelectorAll("[data-passage-pick] [data-w]").length > 10', 5000);
  await hit('[data-w="3"]'); await hit('[data-w="5"]'); check('words of a book, marked', [await text('[data-passage-pick] [role=status]'), await wide()], ['Zaznaczono: Rzeka nie pyta', 0]); await shot('pick-390');
  await hit('[data-way=words]'); check('into a text: the words with their place', (await data()).body.includes(`„Rzeka nie pyta” [@${id(11)}, nr 2]`)); check('… and the picker is closed', await b.eval('document.querySelector("[data-passage-pick]")'), null);
  await probe('text'); await find('chleb', 34); await hit('[data-way=place]'); check('nobody was in the field yet: what is put in stands at the end', (await data()).body, `Pierwsze zdanie. Drugie zdanie. [@${id(34)}]`);
  await probe('text'); await find('Brzeg', 33); await b.until('document.querySelectorAll("[data-passage-pick] [data-w]").length > 6', 5000); await hit('[data-w="4"]'); await hit('[data-w="5"]'); await hit('[data-way=words]');
  check('something spoken: the words with their minute', /Woda idzie. \[@[^\]]*, 0:14\]/.test((await data()).body), true);
  await b.size(1280, 1000); await open('lang=pl', 'probe/text', '#probe textarea'); await b.eval('(() => { const a = document.querySelector("#probe textarea"); a.focus(); a.setSelectionRange(0, 16); a.dispatchEvent(new Event("select", { bubbles: true })); })()'); await hit('[data-pick-open]');
  await find('Modlitwa', 41); check('behind marked words only the place is offered', await all('[data-way]', 'e.dataset.way'), ['place']); await hit('[data-way=place]'); check('… the words stay', (await data()).body, `Pierwsze zdanie. [@${id(41)}] Drugie zdanie.`);
  await probe('text'); await find('most', 12); await hit('[data-way=block]'); check('a song in lines of its own', (await data()).body.includes(`> Stoi most nad rzeką,`) || (await data()).body.includes('Stoi most nad rzeką,\n>'), true);
  await probe('plan'); await find('chleb', 34); check('a block in the same picker; in a point no lines of their own', await all('[data-way]', 'e.dataset.way'), ['words', 'place']); await hit('[data-way=place]'); check('… stands in the plan', JSON.stringify((await data()).plan).includes(`[@${id(34)}]`)); await shot('plan');
  await probe('plan'); await find('Rzeka nie', 13); await hit('[data-way=embed]'); check('a quotation becomes a point of its own', (await data()).plan.map((p) => p.text), ['Zacznij od domu.', `![@${id(13)}]`]);
  await probe('materials'); await find('Listy', 11); await put('[data-passage-pick] input', 'nr 1'); await hit('[data-way=source]'); check('a material: the book and the place', (await data()).materials.map((m) => [m.ref, m.locator]), [[id(11), 'nr 1']]);
  await thought('source', true); await find('Listy', 11); await put('[data-passage-pick] input', 'nr 2'); await hit('[data-way=source]'); const field = (await data()).source; check('a field of a thought: the same', [field.value, field.locator], [id(11), 'nr 2']);
  await thought('sure'); await find('Listy', 11); await put('[data-passage-pick] input', 'nr 2'); await hit('[data-way=source]'); const sure = (await data()).sure; check('… and with a state', [sure.value, sure.locator], [id(11), 'nr 2']);
  await thought('note'); await find('Modlitwa', 41); await hit('[data-way=words]'); check('a note', (await data()).note.startsWith('„Panie wody i brzegu, prowadź nas przez dzień i przez noc.” [@'));
  await thought('blocks'); await press('+ Lista punktów', '#probe'); await b.eval('[...document.querySelectorAll("#probe button")].find((e) => e.innerText.includes("odwołanie") || e.innerText.includes("Odwołanie"))?.click()'); await hit('#probe [data-pick-open]'); await find('Listy', 11); await put('[data-passage-pick] input', 'nr 2'); await hit('[data-way=source]'); check('blocks in a thought: the book and the place', JSON.stringify((await data()).blocks).includes(`{"ref":"${id(11)}","locator":"nr 2"}`));

  /* -- 6 -- */
  for (const which of ['text', 'plan', 'materials', 'thought-source', 'thought-sure', 'thought-note', 'thought-blocks']) { if (/-(sure|note|blocks)/.test(which)) { await b.eval(`location.hash = '#/workspace/library/probe/${which}'`); await b.sleep(200); } else await open('lang=pl&off=1', `probe/${which}`, '#probe *'); check(`without the switch, ${which}: no new button`, await b.eval('document.querySelector("[data-pick-open]")'), null); }
  await open('lang=pl&off=1', 'probe/text'); check('… the old buttons are there', (await all('#probe .lib-tools button', 'e.innerText')).filter((x) => ['Źródło', 'Cytat', 'Przypis'].includes(x)).length > 0);
  await open('lang=pl&off=1', 'probe/shelf', '#shelf a'); check('… no entrance on the shelf', await b.eval('document.querySelector("[data-shelf-entrance=moje]")'), null);
  check('nothing went wrong in the browser', b.problems, []);
} catch (e) { failed += 1; console.error(`FAIL ${e.stack ?? e}`); if (SHOTS !== null) await b.shot(join(SHOTS, 'failed.png')); } finally { await b.close(); await rm(work, { recursive: true, force: true }).catch(() => undefined); }
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
