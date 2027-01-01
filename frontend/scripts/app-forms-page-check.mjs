/**
 * THE BREVIARY AS A FORM in a real browser (`library/forms/BreviaryPage.tsx`), over an invented breviary (`harness/forms.tsx`):
 *   1. open it and pray: today, the hour of the clock; German and Polish, light and dark, 390 and 1280 px; two choirs and alone; large letters;
 *   2. the page has what the present breviary has, read from both pages as a person sees them, for every hour of some days and the whole day;
 *   3. the choice of a text is read from where the present one keeps it and written nowhere; an optional day holds for this day only;
 *   4. "Compare with the present breviary" finds nothing where nothing is wrong, and the place where something is;
 *   5. a missing text says so and can be read from an invented website, after a tap or "always": beside its link, as foreign, only as long as the page is open, and never on
 *      paper, on the screen, in the comparison or in anything that is kept; why there is only the link; screen, sharing and paper go through what exists;
 *   6. speed with 7,100 texts and 10,200 uses: today opens no slower than the present breviary, both measured the same way.
 *
 *   node scripts/app-forms-page-check.mjs [<folder for pictures>]        (NO_BROWSER=1 skips)
 */
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), SHOTS = process.argv[2] ?? null;
if (process.env.NO_BROWSER === '1') { console.log('SKIP app-forms-page-check: NO_BROWSER=1'); process.exit(0); }
if (findBrowser() === null) { console.error('FAIL no browser found (NO_BROWSER=1 skips)'); process.exit(1); }
if (SHOTS !== null) await mkdir(SHOTS, { recursive: true });
let failed = 0, passed = 0;
const check = (name, got, want = true) => { if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; console.log(`ok   ${name}`); return; } failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)?.slice(0, 1500)}\n  want ${JSON.stringify(want)?.slice(0, 1500)}`); };

const work = await mkdtemp(join(tmpdir(), 'app-forms-page-'));
const page = await buildPage(work, 'forms', join(HERE, 'harness/forms.tsx'), {
  lang: 'pl', alias: [[/core\/trials$/, join(HERE, 'harness/stubTrials.ts')], [/core\/platform$/, join(HERE, 'harness/stubFetch.ts')], [/^\.\/appWire$/, join(HERE, 'harness/stubFetch.ts')], [/maplibre-gl-worker\.mjs\?url$/, join(HERE, 'harness/stubMapWorker.ts')]],
  setup: (b) => {
    b.onLoad({ filter: /[\\/]library[\\/]libraryStore\.ts$/ }, async (a) => ({ contents: `${await readFile(a.path, 'utf8')}\nexport const __put = (s: LibraryStore): void => { stores.set(s.libraryId, s); };\n`, loader: 'ts', resolveDir: dirname(a.path) }));
    b.onLoad({ filter: /[\\/]library[\\/]library\.ts$/ }, async (a) => ({ contents: (await readFile(a.path, 'utf8')).replace("let name = 'Biblioteka';", "let name = (globalThis as any).__names?.[row.libraryId] ?? 'Biblioteka';"), loader: 'ts', resolveDir: dirname(a.path) }));
  }
});
const LIT = '00000000-0000-4000-8000-000000000003', S = JSON.stringify;
const b = await launch({ page, width: 1280, height: 1000 });
try {
  const HERE_IT_IS = 'document.querySelector("article.lit-office, #err") !== null';
  const go = async (hash) => { await b.eval(`location.hash = ${S(`#/workspace/library/${hash}`)}`); await b.sleep(120); await b.until(HERE_IT_IS, 20000); await b.sleep(120); const err = await b.eval('document.querySelector("#err")?.textContent ?? ""'); if (err) throw new Error(err); };
  const open = async (query, hash) => { await b.eval('location.href = "about:blank"'); await b.sleep(100); await b.open(query, 150); if (!await b.until('document.querySelector("#empty, #err") !== null', 90000)) throw new Error(`did not open ${b.problems.join(' ')}`); await go(hash); };
  const press = async (label, inside = 'body') => { const js = `[...document.querySelectorAll(${S(`${inside} button, ${inside} a`)})].find((e) => e.innerText.trim() === ${S(label)} && !e.disabled)`; if (!await b.until(`${js} !== undefined`, 4000)) throw new Error(`nothing to press: ${label}`); await b.eval(`${js}.click()`); await b.sleep(200); };
  const wide = () => b.eval('Math.max(0, document.documentElement.scrollWidth - innerWidth)'), shot = async (name) => { if (SHOTS !== null) await b.shot(join(SHOTS, `${name}.png`)); };
  /** An hour as a person reads it: titles, states, choices, every line with its verse number, role and side. */
  const READ = `[...document.querySelectorAll('article.lit-office')].map((a) => [a.querySelector('h2').innerText, ...[...a.querySelectorAll('.lit-slot')].map((s) => [(s.querySelector('h3 > span') ?? s.querySelector('h3')).innerText, s.querySelector('.lit-status')?.innerText ?? '', [...s.querySelectorAll('.lit-choice-one')].map((c) => c.innerText + c.getAttribute('aria-pressed')),
    [...s.querySelectorAll('.lit-part')].map((p) => [p.className, p.querySelector('.lit-ant-label')?.innerText ?? '', [...p.querySelectorAll('.lit-line, .lit-note')].map((l) => l.className + '|' + l.innerText)])])])`;
  const same = async (date, hour, name) => {
    await go(`${LIT}/calendar/${date}`);
    await b.eval(`(() => { const s = [...document.querySelectorAll('.lit-controls select')].find((x) => [...x.options].some((o) => o.value === 'vespers')); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, ${S(hour)}); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await b.sleep(250);
    const present = await b.eval(READ);
    await go(`brewiarz/${LIT}/${date}/${hour === 'all' ? 'caly-dzien' : hour}`);
    const form = await b.eval(READ);
    check(`${name}: ${date} ${hour}: both pages read the same (${JSON.stringify(present).length} signs)`, form, present);
  };

  /* -- 1 -- */
  const SHOWN = '2026-12-09';
  for (const [lang, dark, w] of [['pl', 0, 390], ['de', 1, 390], ['de', 0, 1280], ['pl', 1, 1280]]) {
    await b.size(w, w === 390 ? 844 : 1000, w === 390);
    await open(`lang=${lang}&dark=${dark}`, `brewiarz/${LIT}/${SHOWN}/vespers`);
    check(`${lang}, ${dark ? 'dark' : 'light'}, ${w}: nothing wider than the screen, no key as text`, [await wide(), await b.eval('/arrangements\\.[a-z]+\\.|liturgy\\.[a-z]+\\./.test(document.body.innerText)')], [0, false]);
    if (w === 390) check('… the prayer begins on the first screen', await b.eval('document.querySelector(".lit-slot .lit-line").getBoundingClientRect().top < innerHeight'));
    if (w === 390) check('… everything to press is large enough for a finger', await b.eval('[...document.querySelectorAll(".brv-head a, .brv-head button")].filter((e) => e.getBoundingClientRect().height < 40).map((e) => e.innerText)'), []);
    await shot(`vespers-${lang}-${dark}-${w}`);
    const left = () => b.eval('(() => { const l = [...document.querySelectorAll(".lit-lines")].map((x) => x.querySelector(".lit-line.is-second .lit-words")).find((x) => x); const f = l.closest(".lit-lines").querySelector(".lit-line:not(.is-second) .lit-words"); return [l, f].map((e) => parseFloat(getComputedStyle(e).paddingLeft)); })()');
    const [a1, a2] = await left(); check('alone: no second side', a1 === a2);
    await press(lang === 'pl' ? 'Więcej' : 'Mehr'); await press(lang === 'pl' ? 'Na dwa chóry' : 'In zwei Chören');
    const [t1, t2] = await left(); check('two choirs: the second further in', t1 > t2 * 1.5);
    const size = () => b.eval('parseFloat(getComputedStyle(document.querySelector(".lit-lines")).fontSize)'), small = await size();
    await press(lang === 'pl' ? 'Bardzo duże' : 'Sehr groß'); check('very large letters', [await size() > small * 1.4, await wide()], [true, 0]);
    await shot(`more-${lang}-${dark}-${w}`);
  }
  await b.size(1280, 1000);
  await open('lang=pl', 'brewiarz'); const now = await b.eval('[document.querySelector("[data-breviary]").dataset.breviary, new Date().toLocaleDateString("sv", { timeZone: "Europe/Warsaw" })]');
  check('opened without anything: today, one hour', [now[0] === now[1], await b.eval('document.querySelectorAll("article.lit-office").length')], [true, 1]);

  /* -- 2 -- */
  for (const date of ['2026-12-09', '2027-03-28']) for (const hour of ['invitatory', 'readings', 'lauds', 'terce', 'sext', 'none', 'vespers', 'compline', 'all']) await same(date, hour, 'as a person sees them');

  /* -- 3 -- */
  const found = await b.eval(`(async () => { for (let d = 1; d < 28; d += 1) { const date = '2026-12-' + String(d).padStart(2, '0'); location.hash = '#/workspace/library/brewiarz/${LIT}/' + date + '/caly-dzien'; await new Promise((r) => setTimeout(r, 250)); if (document.querySelector('.lit-choice') !== null) return date; } return null; })()`);
  await go(`brewiarz/${LIT}/${found}/caly-dzien`);
  const other = () => b.eval('(() => { const c = document.querySelector(".lit-choice"), s = c.closest(".lit-slot"); return [[...c.children].map((x) => x.getAttribute("aria-pressed")), s.querySelector(".lit-part.is-main").innerText]; })()'), first = await other();
  await b.eval('document.querySelector(".lit-choice > :last-child").click()'); await b.sleep(200); const second = await other();
  check('another text by one tap', [first[0][0], second[0][0], first[1] !== second[1] || first[0].length > 0], ['true', 'false', true]);
  const presentDay = async () => { await go(`${LIT}/calendar/${found}`); await b.eval(`(() => { const s = [...document.querySelectorAll('.lit-controls select')].find((x) => [...x.options].some((o) => o.value === 'vespers')); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, 'all'); s.dispatchEvent(new Event('change', { bubbles: true })); })()`); await b.sleep(250); };
  await presentDay(); check('… and the present breviary keeps its own', await other(), first);
  await b.eval('document.querySelector(".lit-choice > :last-child").click()'); await b.sleep(200);
  await go(`brewiarz/${LIT}/${found}/caly-dzien`); check('what is chosen there holds here', await other(), second);

  /* -- 4 -- */
  await go(`brewiarz/${LIT}/${SHOWN}/lauds`); await press('Więcej');
  await press('Ten dzień'); await b.until('document.querySelector("[data-compare=done]") !== null', 60000);
  check('compared: no difference', (await b.eval('document.querySelector("[data-compare] [role=status]").innerText')).startsWith('Bez różnic. Dni: 1, godziny: 19, linijki: '));
  await press('31 dni od tego dnia'); await b.until('document.querySelector("[data-compare=done]") !== null', 120000);
  check('… nor in a month', (await b.eval('document.querySelector("[data-compare] [role=status]").innerText')).startsWith('Bez różnic. Dni: 31, godziny: 589, '));
  await shot('compare');

  /* -- 5 -- */
  const PAPER = `(() => { window.__paper = []; const make = URL.createObjectURL.bind(URL); URL.createObjectURL = (x) => { if (x instanceof Blob && x.type === 'text/html') { void x.text().then((s) => window.__paper.push(s)); return '#'; } return make(x); }; const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.target !== '_blank') click.call(this); }; })()`;
  /* the hymn, the reading and the prayer of lauds are not in this library */
  const gone = `(async () => { const lit = window.__lit; for (const e of lit.ofKind('lit_assignment').filter((x) => ['hymn', 'reading', 'prayer'].includes(x.data.slot_name) && (x.data.target_context.hours ?? []).includes('lauds'))) await lit.save({ id: e.id, kind: e.kind, data: { ...e.data, target_context: { dates: ['2090-01-01'] } } }); })()`;
  const PRINTS = `(async () => { const lit = window.__lit; for (const e of lit.ofKind('lit_edition')) await lit.save({ id: e.id, kind: e.kind, data: { ...e.data, permitted_usage: ['private', 'print'] } }); })()`;
  const TODAY = await b.eval('new Date().toLocaleDateString("sv", { timeZone: "Europe/Warsaw" })'), box = (place) => `[data-form-place="${place}"] [data-office]`, state = (place) => b.eval(`document.querySelector(${S(box(place))})?.dataset.officeState ?? null`);
  const asked = () => b.eval('window.__asked.length'), shown = (place) => b.until(`document.querySelector(${S(box(place))})?.dataset.officeState === 'shown'`, 6000), tap = (place, what = 'show') => b.eval(`document.querySelector(${S(`${box(place)} [data-fetch-${what}]`)}).click()`);
  const missing = async (query, hash = `brewiarz/${LIT}/${TODAY}/lauds`) => { await b.eval('try { localStorage.removeItem("recreatio:fetch-show"); } catch {} 0'); await open(query, hash); await b.eval(gone); await b.until(`document.querySelector(${S(box('hymn'))}) !== null`, 5000); await b.sleep(200); };
  const foreign = () => b.eval('(document.body.textContent.match(/ob[ck]\\w* /gi) ?? []).length > 3 && document.body.textContent.includes("Obca wydma")'), all = () => b.eval('JSON.stringify(window.__lit.all().map((e) => [e.id, e.version, e.data]))');
  /** Everything a browser can keep. */
  const kept = () => b.eval(`(async () => { const names = await caches?.keys?.().catch(() => []) ?? [], dbs = (await indexedDB.databases?.().catch(() => []) ?? []).map((d) => d.name); return JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state, document.cookie, names, dbs, location.href]); })()`);
  for (const [lang, dark, w] of [['pl', 0, 390], ['de', 1, 390], ['de', 0, 1280], ['pl', 1, 1280]]) {
    await b.size(w, w === 390 ? 844 : 1000, w === 390); await missing(`lang=${lang}&dark=${dark}&site=me&me=1&app=1`);
    check(`missing, ${lang}, ${dark ? 'dark' : 'light'}, ${w}: beside each missing place, and only there, its link and "show"; nothing asked`, [await b.eval('[...document.querySelectorAll("[data-office]")].map((e) => [e.closest("[data-form-place]").dataset.formPlace, e.querySelector("[data-fetch-link]") !== null, e.querySelector("[data-fetch-show]") !== null, e.dataset.officeState])'), await asked()], [['hymn', 'reading', 'prayer'].map((p) => [p, true, true, 'closed']), 0]);
    await tap('hymn'); check('… after a tap the words, as foreign ones: their own box, their language, their source', [await shown('hymn'), await b.eval(`(() => { const e = document.querySelector(${S(box('hymn'))}), x = e.querySelector('[data-office-text]'); return [x.lang, x.dataset.print, x.closest('.lit-lines') === null, x.innerText.includes('Obca wydma szumi'), e.innerText.includes('Hours'), x.querySelectorAll('script, img').length, window.__hit ?? 0]; })()`)], [true, ['pl', 'no', true, true, true, 0, 0]]);
    check('… nothing wider than the screen, no key as text, large enough for a finger', [await wide(), await b.eval('/arrangements\\.[a-z]+\\.|fetch\\.[a-z]+/.test(document.body.innerText)'), w === 390 ? await b.eval('[...document.querySelectorAll("[data-office] .fch-acts > *")].filter((e) => e.getBoundingClientRect().height < 40).length') : 0], [0, false, 0]);
    await b.eval(`document.querySelector(${S(box('hymn'))}).scrollIntoView({ block: 'center' })`); await shot(`fetched-${lang}-${dark}-${w}`);
  }
  await b.size(1280, 1000); await missing('lang=pl&site=me&me=1&app=1'); await b.eval(PRINTS); await b.sleep(400); const before = await all();
  await tap('hymn'); await shown('hymn'); await tap('reading'); await shown('reading'); await tap('prayer'); await b.until(`document.querySelector(${S(box('prayer'))}).dataset.officeState === 'part'`, 4000);
  check('three places, one question to the website; a part it does not mark is a link with one sentence', [await asked(), await b.eval(`document.querySelector(${S(box('prayer'))} + ' [role=status]').innerText`), await state('reading')], [1, 'Strona nie oznacza osobno tej części. Przeczytaj ją tam.', 'shown']);
  await press('Więcej'); await press('Ten dzień'); await b.until('document.querySelector("[data-compare=done]") !== null', 60000);
  check('the comparison leaves the pieces of the website out and says so', [(await b.eval('document.querySelector("[data-compare]").innerText')).includes('Fragmenty czytane ze strony internetowej nie są porównywane.'), (await b.eval('document.querySelector("[data-compare] [role=status]").innerText')).startsWith('Bez różnic.')], [true, true]);
  await b.eval(PAPER); await b.eval('[...document.querySelectorAll(".brv-together .wk-btn")].find((e) => e.dataset.act === undefined).click()'); await b.until('window.__paper.length === 1', 4000);
  check('on paper: the prayer, and not a word of the website', await b.eval('[window.__paper[0].length > 1000, /ob[ck][a-z]* /i.test(window.__paper[0].replace(/<style>[^]*?<\\/style>/g, ""))]'), [true, false]);
  await b.eval('[...document.querySelectorAll("[data-act=share]")][0].click()'); await b.sleep(500); check('the window for sharing does not know them', await b.eval('/Obca wydma|Obce czytanie/.test(document.querySelector("[role=dialog], dialog")?.textContent ?? "Obca wydma")'), false);
  await b.eval('document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); 0'); await b.sleep(200);
  check('nothing of it is kept anywhere: library, device, address', [await all() === before, /obc|wydma/i.test(await kept())], [true, false]);
  const media = async (type) => { await b.send('Emulation.setEmulatedMedia', { media: type }); await b.sleep(100); };
  await media('print'); check('printed by the browser itself: the words are hidden', await b.eval('[...document.querySelectorAll("[data-office-text]")].map((e) => getComputedStyle(e).display)'), ['none', 'none']); await media('');
  await b.eval(`location.hash = '#/workspace/library/brewiarz/${LIT}/${TODAY}/lauds/ekran'`); await b.until('document.querySelector("article.lit-office") === null', 5000); await b.sleep(400);
  check('on the screen for others: not a word of it', [await b.eval('document.querySelector("#err") === null && document.body.innerText.length > 20'), await foreign()], [true, false]); await shot('screen');
  await go(`brewiarz/${LIT}/${TODAY}/lauds`); check('… and back again it is closed; nothing is asked by itself', [await state('hymn'), await foreign(), await asked()], ['closed', false, 1]);
  await tap('hymn'); await shown('hymn'); await go(`brewiarz/${LIT}/${TODAY}/vespers`); await go(`brewiarz/${LIT}/${TODAY}/lauds`); check('another hour: gone', [await state('hymn'), await foreign()], ['closed', false]);
  await tap('hymn'); await shown('hymn'); await b.eval('window.dispatchEvent(new PageTransitionEvent("pagehide"))'); await b.sleep(150); check('the page is left: gone, also from what the browser keeps of it', [await state('hymn'), await foreign()], ['closed', false]);
  await b.eval('window.__site.psalms = [1, 2, 3]'); await tap('hymn'); await b.until(`document.querySelector(${S(box('hymn'))}).dataset.officeState === 'psalms'`, 4000);
  check('other psalms there: the link and one sentence', [await b.eval(`[document.querySelector(${S(box('hymn'))} + ' [role=status]').innerText, document.querySelector(${S(box('hymn'))} + ' [data-fetch-link]') !== null, document.querySelector(${S(box('hymn'))} + ' [data-fetch-show]') === null]`), await foreign()], [['Na stronie są w tej godzinie inne psalmy. Dlatego jest tu tylko link.', true, true], false]); await shot('other-psalms');

  await missing('lang=pl&site=me&me=1&app=1'); await b.eval('document.querySelector("[data-fetch-always]").click()'); await shown('hymn');
  check('"always" on this device: what is seen is asked by itself, once; one switch for the hour', [await asked(), await b.eval('document.querySelectorAll("[data-fetch-always]").length'), await b.eval('Object.entries(localStorage).filter(([k]) => k.includes("fetch"))')], [1, 1, [['recreatio:fetch-show', '1']]]);
  await tap('hymn', 'hide'); await b.sleep(300); check('… hidden stays hidden', await state('hymn'), 'closed'); await b.eval('document.querySelector("[data-fetch-always]").click()');
  await missing('lang=pl&site=me&me=1'); check('in a browser that may not ask: the link and one sentence, no button', [await b.eval(`[document.querySelector(${S(box('hymn'))}).innerText.includes('tylko aplikacja na telefonie'), document.querySelector(${S(box('hymn'))}).querySelectorAll('button').length, document.querySelector(${S(box('hymn'))} + ' a').href]`), await asked()], [[true, 0, await b.eval(`document.querySelector(${S(box('hymn'))} + ' a').href`)], 0]); await shot('only-link');
  await missing('lang=pl&site=me&app=1'); check('a website only for me: somebody else has the link', [await b.eval('document.querySelectorAll("[data-office]").length'), await b.eval('document.querySelectorAll("[data-fetch-show], [data-fetch-always]").length')], [3, 0]);
  await missing('lang=pl&site=link&me=1&app=1'); check('only a link: also for me', [await b.eval('document.querySelectorAll("[data-office]").length'), await b.eval('document.querySelectorAll("[data-fetch-show], [data-fetch-always]").length')], [3, 0]);
  await missing('lang=pl&site=all'); await tap('hymn'); check('allowed for everybody: read in the browser by anybody', [await shown('hymn'), await asked()], [true, 1]);
  await missing('lang=pl&site=all', `brewiarz/${LIT}/${Number(TODAY.slice(0, 4)) + 1}-08-11/lauds`); check('a day the website has not open: said, not asked', [await b.eval(`document.querySelector(${S(box('hymn'))} + ' [data-office-why]')?.dataset.officeWhy ?? null`), await asked()], ['closed', 0]);
  await go(`${LIT}/calendar/${TODAY}`); check('the present breviary knows nothing of it', await b.eval('document.querySelectorAll("[data-office]").length'), 0);
  await open('lang=pl&site=all', `brewiarz/${LIT}/${TODAY}/lauds`); check('nothing is missing: no website is named and none is asked', [await b.eval('document.querySelectorAll("[data-office]").length'), await asked(), await b.eval('window.__service.length')], [0, 0, 0]);

  await open('lang=pl', `brewiarz/${LIT}/${SHOWN}/lauds`); await b.eval(gone); await b.sleep(400);
  check('without any website: the place says what is missing', await b.eval('document.querySelector("[data-form-place=hymn] .lit-status").innerText'), 'Brak tekstu lub przypisania');
  await press('Więcej'); check('screen, sharing, second device and paper: the buttons that exist', await b.eval('[...document.querySelectorAll(".brv-together .wk-btn")].map((e) => e.dataset.act ?? "print")'), ['screen', 'share', 'device', 'print']);
  await b.eval(PRINTS); await b.sleep(400); await b.eval(PAPER); const print = () => b.eval('[...document.querySelectorAll(".brv-together .wk-btn")].find((e) => e.dataset.act === undefined).click()'); await print(); await b.sleep(400); const papers = await b.eval('window.__paper.length');
  await b.eval(`(async () => { const lit = window.__lit; for (const e of lit.ofKind('lit_text')) await lit.save({ kind: 'rights', data: { of: e.id, state: 'protected' } }); })()`); await b.sleep(400); await print(); await b.sleep(400);
  check('what a record of rights keeps back does not go on paper, and it is said', [papers, await b.eval('window.__paper.length'), await b.eval('(document.querySelector(".brv-together .wk-error")?.innerText ?? "").length > 10')], [1, 1, true]);

  /* -- 6 -- */
  const times = { present: [], form: [] };
  for (let round = 0; round < 3; round += 1) for (const side of round % 2 === 0 ? ['present', 'form'] : ['form', 'present']) {
    await b.eval('location.href = "about:blank"'); await b.sleep(150); await b.open('lang=pl&big=1', 200); await b.until('document.querySelector("#empty, #err") !== null', 120000); await b.sleep(800);
    /* both the same way: from the address to the first line on the screen, nothing read before */
    times[side].push(await b.eval(`new Promise((done) => { const t0 = performance.now(), look = () => (document.querySelector('.lit-office .lit-line') !== null ? requestAnimationFrame(() => setTimeout(() => done(Math.round(performance.now() - t0)), 0)) : setTimeout(look, 4)); location.hash = '#/workspace/library/' + ${S(side === 'present' ? `${LIT}/calendar/2026-12-09` : `brewiarz/${LIT}/2026-12-09/lauds`)}; look(); })`));
  }
  const middle = (list) => [...list].sort((x, y) => x - y)[1];
  console.log(`     ${JSON.stringify(await b.eval('window.__count'))}`);
  console.log(`     today opens: present breviary ${times.present.join(', ')} ms · form ${times.form.join(', ')} ms`);
  check('today opens no slower than the present breviary (10 % and 40 ms are noise)', middle(times.form) <= middle(times.present) * 1.1 + 40);
  const turn = await b.eval(`(async () => { const out = []; for (const h of ['terce', 'vespers', 'compline', 'readings']) { const t0 = performance.now(); location.hash = '#/workspace/library/brewiarz/${LIT}/2026-12-09/' + h; await new Promise((done) => { const look = () => (document.querySelector('[data-form-hour="' + h + '"]') !== null ? requestAnimationFrame(() => setTimeout(done, 0)) : setTimeout(look, 4)); look(); }); out.push(Math.round(performance.now() - t0)); } return out; })()`);
  console.log(`     another hour: ${turn.join(', ')} ms`); check('another hour in less than half a second', Math.max(...turn) < 500);
  check('nothing went wrong in the browser', b.problems, []);
} catch (e) { failed += 1; console.error(`FAIL ${e.stack ?? e}`); if (SHOTS !== null) await b.shot(join(SHOTS, 'failed.png')); } finally { await b.close(); await rm(work, { recursive: true, force: true }).catch(() => undefined); }
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
