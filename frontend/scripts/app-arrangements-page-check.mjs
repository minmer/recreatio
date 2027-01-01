/**
 * ARRANGEMENTS in a real browser (`library/forms/ArrangementView.tsx`, `Arrange.tsx`), over an invented world (`harness/arrangements.tsx`):
 *   1. reading one: headings, instructions, own words, texts; what is closed says so and is never an empty box; German and Polish, light and dark, 390 and 1280 px;
 *   2. making one: new, a heading, an instruction, a text found by its title; dragging with the mouse, moving with the keys; numbers; JSON;
 *   3. from the page of a text and from the reader; the page of a text says in which arrangements it stands;
 *   4. a text was corrected: the difference, and the answers; whoever only reads gets no buttons;
 *   5. one song in two songbooks with different words, side by side, with its recording; a songbook read as an arrangement stays as it is stored;
 *   6. by date; what the rights do not allow is said with its link;
 *   7. shown, shared and printed: what the rights, an edition or a correction keep here is named and does not go; the rest goes in its order;
 *   8. without the switch no trace.
 *
 *   node scripts/app-arrangements-page-check.mjs [<folder for pictures>]        (about 40 s; NO_BROWSER=1 skips)
 */
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), SHOTS = process.argv[2] ?? null;
if (process.env.NO_BROWSER === '1') { console.log('SKIP app-arrangements-page-check: NO_BROWSER=1'); process.exit(0); }
if (findBrowser() === null) { console.error('FAIL no browser found (NO_BROWSER=1 skips)'); process.exit(1); }
if (SHOTS !== null) await mkdir(SHOTS, { recursive: true });
let failed = 0, passed = 0;
const check = (name, got, want = true) => { if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; console.log(`ok   ${name}`); return; } failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); };

const work = await mkdtemp(join(tmpdir(), 'app-arrangements-'));
const page = await buildPage(work, 'arrangements', join(HERE, 'harness/arrangements.tsx'), {
  lang: 'pl', alias: [[/core\/trials$/, join(HERE, 'harness/stubTrials.ts')], [/cogita\/versions$/, join(HERE, 'harness/stubVersions.ts')], [/maplibre-gl-worker\.mjs\?url$/, join(HERE, 'harness/stubMapWorker.ts')]],
  setup: (b) => {
    const add = (file, change) => b.onLoad({ filter: file }, async (a) => ({ contents: change(await readFile(a.path, 'utf8')), loader: a.path.endsWith('x') ? 'tsx' : 'ts', resolveDir: dirname(a.path) }));
    add(/[\\/]library[\\/]libraryStore\.ts$/, (s) => `${s}\nexport const __put = (s: LibraryStore): void => { stores.set(s.libraryId, s); };\n`);
    add(/[\\/]library[\\/]library\.ts$/, (s) => s.replace("let name = 'Biblioteka';", "let name = (globalThis as any).__names?.[row.libraryId] ?? 'Biblioteka';"));
    add(/[\\/]scriptorium[\\/]ScriptoriumView\.tsx$/, (s) => `${s}\nexport { ScriptoriumHome as __Home };\n`);
  }
});
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, S = JSON.stringify;
const b = await launch({ page, width: 1280, height: 1000 });
try {
  const open = async (query, hash, ready = '.arr, .ver-page h1, .src-flow, .wk-tabs, .sb, #empty, #err') => { await b.eval('location.href = "about:blank"'); await b.sleep(120); await b.open(`${query}#/workspace/${hash}`, 150); const there = await b.until(`document.querySelector(${S(ready)}) !== null`, 20000); const err = await b.eval('document.querySelector("#err")?.textContent ?? ""'); if (!there || err) throw new Error(`the page did not open (${hash}): ${err} ${b.problems.join(' ')}\n${await b.eval('document.body.innerText.slice(0, 600)')}`); await b.sleep(400); };
  const form = (n, ...rest) => `scriptorium/${id(2)}/${id(n)}${rest.map((r) => `/${r}`).join('')}`;
  const text = (sel) => b.eval(`document.querySelector(${S(sel)})?.innerText ?? null`), flat = async (sel) => (await text(sel))?.replace(/\s+/g, ' ').trim() ?? null;
  const press = async (label, inside = 'body') => { const js = `[...document.querySelectorAll(${S(`${inside} button, ${inside} a, ${inside} summary`)})].find((e) => (e.innerText || e.textContent).trim() === ${S(label)} && !e.disabled)`; if (!await b.until(`${js} !== undefined`, 5000)) throw new Error(`nothing to press: ${label}\n${await b.eval('document.body.innerText')}`); await b.eval(`${js}.scrollIntoView({ block: 'center' }); ${js}.click()`); await b.sleep(300); };
  const put = (sel, value) => b.eval(`(() => { const f = document.querySelector(${S(sel)}); f.focus(); const p = f.tagName === 'TEXTAREA' ? HTMLTextAreaElement : f.tagName === 'SELECT' ? HTMLSelectElement : HTMLInputElement; Object.getOwnPropertyDescriptor(p.prototype, 'value').set.call(f, ${S(value)}); f.dispatchEvent(new Event(f.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); })()`);
  const wide = () => b.eval('document.documentElement.scrollWidth - innerWidth'), shot = async (name) => { if (SHOTS !== null) await b.shot(join(SHOTS, `arr-${name}.png`)); };
  const stored = (shelf, n) => b.eval(`window.__${shelf}.own(${S(typeof n === 'number' ? id(n) : n)})?.data ?? null`);
  const rows = () => b.eval('[...document.querySelectorAll(".sb-row .sb-words > :first-child")].map((e) => e.textContent)');
  const everything = () => b.eval('JSON.stringify([window.__books, window.__writing, window.__lit].map((s) => s.all().map((e) => [e.id, e.version, e.data])))');

  /* -- 1 -- */
  for (const [lang, dark, w] of [['pl', 0, 390], ['de', 1, 390], ['de', 0, 1280], ['pl', 1, 1280]]) {
    await b.size(w, 1400, w === 390); await open(`lang=${lang}&dark=${dark}`, form(50)); await b.until('[...document.querySelectorAll("[data-said]")].every((e) => e.dataset.said !== "reading")');
    check(`read, ${lang}, ${dark ? 'dark' : 'light'}, ${w}: everything in its order`, await b.eval('[...document.querySelectorAll(".arr-body > *")].map((e) => e.dataset.place.slice(-2) + (e.dataset.said ?? ""))'), ['51', '52', '53same', '54same', '55', '56closed']);
    check('… nothing wider than the screen, no key as text, no empty box', [await wide(), await b.eval('/arrangements\\.[a-z]+\\./.test(document.body.innerText)'), await b.eval('[...document.querySelectorAll(".arr-body > *")].filter((e) => e.innerText.trim().length < 5 || (e.querySelector("h3") !== null && e.innerText.trim() === e.querySelector("h3").innerText.trim())).length')], [0, false, 0]);
    await shot(`read-${lang}-${dark}-${w}`);
  }
  check('the words of a text, divided as its version is', [await flat(`[data-place="${id(53)}"]`), await b.eval(`document.querySelector('[data-place="${id(54)}"]').innerText.includes('Hej, wiosła')`)], ['1 Woda Woda idzie powoli przez dolinę i nikogo nie budzi. Tekst i wersje', true]);

  /* -- 2 -- */
  await open('lang=pl', `scriptorium/${id(2)}/projekty`); await put('[data-arrangements] form input', 'Rekolekcje'); await b.sleep(80); await press('Nowy układ'); await b.until('document.querySelector("[data-arrange]") !== null');
  const made = (await b.eval('location.hash')).split('/')[4];
  check('a new one opens to be put together', [(await stored('writing', made)).projectType, (await stored('writing', made)).title], ['form', 'Rekolekcje']);
  await press('Nagłówek', '.sb-add'); await put('.sb-add form input', 'Pierwszy wieczór'); await b.sleep(80); await press('Dodaj', '.sb-add form'); await b.until('document.querySelectorAll(".sb-row").length === 1');
  await press('Wskazówka', '.sb-add'); await put('.sb-add form textarea', 'Zapalamy świecę.'); await b.sleep(80); await press('Dodaj', '.sb-add form'); await b.until('document.querySelectorAll(".sb-row").length === 2');
  await press('Fragment', '.sb-add'); await put('.sb-add [data-passage-pick] input', 'Woda'); await b.sleep(400); await shot('find'); await b.eval('[...document.querySelectorAll(".sb-add [data-pick]")].find((e) => e.textContent.includes("Woda")).click()'); await b.until('document.querySelector(".sb-add [data-way=carrier]")?.disabled === false'); await b.eval('document.querySelector(".sb-add [data-way=carrier]").click()'); await b.until('document.querySelectorAll(".sb-row").length === 3');
  check('a heading, an instruction, a text', await rows(), ['Pierwszy wieczór', 'Zapalamy świecę.', 'Woda']);
  const passage = await b.eval(`window.__writing.all().find((e) => e.kind === 'node' && e.data.project === ${S(made)} && e.data.block === 'passage').data`);
  check('… which points and copies nothing', [passage.from.in, passage.from.entry, /^v[0-9a-f]{16}$/.test(passage.from.rev), S(passage).includes('idzie')], ['wording', id(21), true, false]);
  const grip = (n) => b.eval(`(() => { const g = document.querySelectorAll('.sb-grip')[${n}]; g.scrollIntoView({ block: 'center' }); const r = g.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height]; })()`);
  const [gx, gy, gw, gh] = await grip(2), [, ty] = await grip(0), [, gy2] = await grip(2); await b.mouse('mouseMoved', gx, gy2); await b.mouse('mousePressed', gx, gy2); await b.mouse('mouseMoved', gx, ty - 12, { button: 'left', buttons: 1 }); await b.sleep(80); await shot('drag'); await b.mouse('mouseReleased', gx, ty - 12); await b.sleep(300); void gy;
  check('dragged to the front with the mouse; the grip is big enough', [await rows(), gw >= 24 && gh >= 40], [['Woda', 'Pierwszy wieczór', 'Zapalamy świecę.'], true]);
  await b.eval(`(() => { const g = document.querySelectorAll('.sb-grip')[0]; g.focus(); g.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })); })()`); await b.sleep(300);
  check('one down with the keys, and it is said', [await rows(), (await text('.arr [role=status]')).includes('Woda')], [['Pierwszy wieczór', 'Woda', 'Zapalamy świecę.'], true]);
  await b.size(390, 1200, true); await b.sleep(200); check('putting together on 390 px: nothing wider', await wide(), 0); await shot('arrange-390'); await b.size(1280, 1000);
  await press('JSON tego układu'); await b.sleep(200); check('its JSON stands there', await b.eval('document.querySelector("[data-arrange] details, .wk-json, .json-panel") !== null'), true); await shot('json');

  /* -- 3 -- */
  await open('lang=pl', `library/wersje/${id(21)}`); await b.until('document.querySelector("[data-ver=arrangements]") !== null');
  check('the page of a text: in which arrangements it stands', await b.eval('[...document.querySelectorAll("[data-ver=arrangements] li")].map((e) => [e.querySelector("a").textContent, e.dataset.same])'), [['Droga', 'true'], ['Wieczór nad rzeką, 1', 'true']]);
  check('… and not a second time under what is made of it', await b.eval('[...document.querySelectorAll("[data-ver=made] li")].filter((e) => e.textContent.includes("Wieczór")).length'), 0);
  await press('Wstaw do układu'); await b.until('document.querySelector("[data-add-to]") !== null'); await put('[data-add-to] select', id(50)); await b.sleep(80); await press('Wstaw', '[data-add-to]'); await b.until('document.querySelector("[data-add-to] [role=status]") !== null');
  const added = await b.eval('document.querySelector("[data-add-to] [role=status] a").getAttribute("href").split("/").pop()'), node = await stored('writing', added);
  check('put in from there: at the end, the exact version', [node.project, node.order, node.from.entry, node.from.rev === passage.from.rev], [id(50), 7, id(21), true]); await shot('text-page');
  await open('lang=pl', `library/${id(1)}/${id(11)}/tekst`); await b.until('document.querySelector("[data-block]") !== null');
  await b.eval(`(() => { const n = document.createTreeWalker(document.querySelector('[data-block="1"]'), NodeFilter.SHOW_TEXT); let t; const r = document.createRange(); while ((t = n.nextNode())) { const i = t.data.indexOf('kupiec'), j = t.data.indexOf('wodę'); if (i >= 0) r.setStart(t, i); if (j >= 0) { r.setEnd(t, j + 4); break; } } const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.querySelector('[data-block]').dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); })()`); await b.sleep(150);
  await press('Wstaw do układu', '.src-pick'); await b.until('document.querySelector("[data-add-to]") !== null');
  check('in the bar of marked words the box stands under all buttons, and only one button is called "close"', await b.eval('(() => { const bar = document.querySelector(".src-pick"), box = bar.querySelector(".arr-add").getBoundingClientRect(); return [[...bar.querySelectorAll("button, a")].filter((e) => e.closest(".arr-add") === null).every((e) => e.getBoundingClientRect().bottom <= box.top), [...bar.querySelectorAll("button")].filter((e) => e.innerText.trim() === "Zamknij").length]; })()'), [true, 1]); await put('[data-add-to] select', id(50)); await b.sleep(80); await press('Wstaw', '[data-add-to]'); await b.until('document.querySelector("[data-add-to] [role=status]") !== null'); await shot('reader');
  const fromBook = await stored('writing', await b.eval('document.querySelector("[data-add-to] [role=status] a").getAttribute("href").split("/").pop()'));
  check('marked while reading: the place in the book, no words', [fromBook.from.in, fromBook.from.work, fromBook.from.locator, fromBook.from.words, S(fromBook).includes('kupiec')], ['source', id(11), 'nr 2', [2, 5], false]);
  await b.eval(`location.hash = ${S(`#/workspace/${form(50)}`)}`); await b.until('document.querySelectorAll(".arr-body > *").length === 8 && document.body.innerText.includes("kupiec patrzył na wodę")', 6000);
  check('… and it is read there', (await flat('.arr-body')).includes('kupiec patrzył na wodę'));

  /* -- 4 -- */
  const correct = () => b.eval(`(async () => { const e = window.__books.own(${S(id(21))}); await window.__books.save({ id: e.id, kind: e.kind, key: e.key, data: { ...e.data, text: e.data.text.replace('powoli', 'cicho') } }); })()`);
  await open('lang=pl&read=1', form(50)); await correct(); await b.until('document.querySelector("[data-ver=changed] .ver-compare") !== null', 6000);
  check('corrected: whoever only reads sees the difference and nothing to press', [await b.eval('[...document.querySelectorAll("[data-ver=changed] mark")].map((e) => e.textContent)'), await b.eval('document.querySelectorAll("[data-ver=changed] button").length'), await b.eval('[...document.querySelectorAll("a")].some((e) => e.textContent === "Układaj")')], [['powoli', 'cicho'], 0, false]);
  for (const [label, says] of [['Weź nowe brzmienie', 'cicho'], ['Zostaw stare brzmienie', 'powoli']]) {
    await open('lang=pl', form(50)); await correct(); await b.until('document.querySelector("[data-ver=changed] .ver-compare") !== null', 6000); await shot('changed'); await press(label, `[data-place="${id(53)}"]`); await b.until(`document.querySelector('[data-place="${id(53)}"]').dataset.said === 'same'`, 6000);
    check(`answer: ${label}`, [(await flat(`[data-place="${id(53)}"]`)).includes(`idzie ${says}`), (await stored('books', 21)).text.includes('cicho'), (await stored('writing', 53)).from.entry === id(21), (await stored('writing', 53)).number], [true, true, says === 'cicho', '1']);
  }

  /* -- 5 -- */
  await open('lang=pl', form(70)); const before = await everything(), bookWords = await b.eval('document.body.innerText'); await press('Czytaj jako jeden tekst (nowy widok)'); await b.until('document.querySelector(".arr-body [data-said=same]") !== null');
  check('a songbook read as an arrangement', [(await flat('.arr-body')).includes('cicho i powoli'), bookWords.includes('Łódka')], [true, true]); await shot('songbook');
  await press('Łódka', '.arr-body'); await b.until('document.querySelector("[data-arrangement-place]") !== null && document.querySelector("[data-ver=others]") !== null && document.querySelector("[data-song-music]") !== null', 8000);
  check('its page: the other version, in which songbook it stands, the recording and the sheet music', [(await text('[data-ver=others]')).includes('śpiewnik leśny'), await b.eval('[...document.querySelectorAll("[data-ver=arrangements] li")].map((e) => [e.querySelector("a").textContent, e.dataset.same])'), (await text('[data-song-music]')).includes('chór nad jeziorem'), (await text('[data-song-music]')).includes('na cztery głosy')], [true, [['Wieczór nad rzeką, 2', 'true'], ['Śpiewnik obozowy, 1', 'false']], true, true]);
  await press('Porównaj', '[data-ver=others]'); await b.sleep(300); check('side by side: only the other words are marked', (await b.eval('[...document.querySelectorAll(".ver-compare mark")].map((e) => e.textContent)')).join(' '), 'cicho powoli lekko wesoło'); await shot('two-versions');
  await b.size(390, 1400, true); await b.sleep(200); check('… on 390 px', await wide(), 0); await shot('two-versions-390'); await b.size(1280, 1000);
  check('reading changed nothing of what is stored', (await everything()) === before);
  await open('lang=pl', form(80, 'uklad')); check('the other songbook sings its own words', (await flat('.arr-body')).includes('lekko i wesoło'));

  /* -- 6 -- */
  await b.size(390, 900, true); await open('lang=de', form(60)); await b.until('document.querySelector(".arr-body .arr-words") !== null');
  check('by date: opens at today', [await flat('.arr-body'), await b.eval('document.querySelector(".arr-day").innerText.toLowerCase().includes("heute")')], ['Na każdy dzień. Słowo na dzisiaj.', true]); await shot('today');
  await b.eval('document.querySelector(".brv-days a").click()'); await b.until('document.querySelector("[data-said=same]") !== null', 5000); check('… the next day that has something', [(await flat('.arr-body')).includes('Woda idzie'), (await flat('.arr-body')).includes('Słowo na dzisiaj'), await wide()], [true, false, 0]);
  await open('lang=pl&link=1', form(50)); await b.sleep(200);
  check('what may not be shown is said, with its link, and its words are not in the page', [await b.eval(`document.querySelector('[data-place="${id(53)}"] a[target]').getAttribute('href')`), await b.eval('document.body.textContent.includes("Woda idzie")')], ['https://example.org/woda', false]); await shot('closed');

  /* -- 7 -- */
  const PAPER = `(() => { window.__paper = []; const make = URL.createObjectURL.bind(URL); URL.createObjectURL = (x) => { if (x instanceof Blob && x.type === 'text/html') { void x.text().then((s) => window.__paper.push(s)); return '#'; } return make(x); }; const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.target !== '_blank') click.call(this); }; })()`;
  const stays = () => b.eval('Object.fromEntries([...document.querySelectorAll("[data-stays]")].map((e) => [e.dataset.stays, e.innerText.replace(/^[^:]*: /, "")]))'), OUT = 'Pokaż, udostępnij, drukuj';
  const paper = async () => { await b.eval('window.__paper.length = 0; document.querySelector("[data-arrangement-print]").click()'); await b.until('window.__paper.length === 1', 4000); return b.eval('(() => { const d = new DOMParser().parseFromString(window.__paper[0] ?? "", "text/html"); d.querySelectorAll("style, script").forEach((e) => e.remove()); return d.body.innerText.replace(/\\s+/g, " "); })()'); };
  const on = (shelf, data) => b.eval(`(async () => { await window.__${shelf}.save(${S(data)}); })()`), record = (of, more = {}) => on('books', { kind: 'rights', data: { of: id(of), state: 'protected', ...more } });
  await open('lang=pl', form(50)); const untouched = await everything(); await b.eval(PAPER); await press(OUT); await b.until('document.querySelector("[data-stays=link]") !== null', 6000);
  check('shown, shared, printed: what stays here is named before anything goes, with the reason', await stays(), { print: 'Łódka (wydanie na to nie pozwala); Zamknięty tekst (słów tu nie ma albo ich brzmienie nie jest ustalone)', screen: 'Zamknięty tekst (słów tu nie ma albo ich brzmienie nie jest ustalone)', link: 'Woda (udostępnić można tylko teksty Liturgii i własne teksty); Zamknięty tekst (słów tu nie ma albo ich brzmienie nie jest ustalone)' });
  check('the buttons are those of a songbook', await b.eval('[...document.querySelectorAll("[data-arrangement-out] [data-act], [data-arrangement-out] [data-arrangement-print]")].map((e) => e.dataset.act ?? "print")'), ['screen', 'share', 'device', 'print']);
  const first = await paper(); check('on paper: heading, instruction, number, words, own words in their order; nothing of the others', [['Na początek', 'Wszyscy wstają.', '1', 'Woda idzie powoli', 'Teraz chwila ciszy.'].reduce((at, w) => (at < 0 ? at : first.indexOf(w, at)), 0) >= 0, /Płynie|Zamknięty/.test(first)], [true, false]);
  check('… and nothing is changed by it', (await everything()) === untouched);
  await b.eval('document.querySelector("[data-act=share]").click()'); await b.until('document.querySelector("[role=dialog], dialog") !== null', 4000); await b.sleep(400); check('the window for a link opens for what may go', await b.eval('document.querySelector("[role=dialog], dialog").innerText.length > 40')); await shot('share');
  await on('lit', { id: id(300), kind: 'lit_edition', data: { ...(await stored('lit', 300)), permitted_usage: ['private', 'print'] } }); await b.sleep(500);
  check('an edition that allows print', [(await stays()).print.includes('Łódka'), (await paper()).includes('Płynie łódka po jeziorze')], [false, true]);
  await record(21); await b.until('document.querySelector("[data-stays=print]")?.innerText.includes("Woda (prawa na to nie pozwalają)")', 6000);
  check('a record of rights that says no: off paper and off the screen', [(await stays()).screen.startsWith('Woda (prawa'), /Woda idzie/.test(await paper())], [true, false]); await shot('out');
  /* a passage of a book whose part is protected, the book itself not */
  await on('writing', { kind: 'node', data: { project: id(50), order: 9, block: 'passage', title: 'Z książki', from: { ...fromBook.from } } }); await b.until('document.body.innerText.includes("kupiec patrzył na wodę")', 6000); await b.sleep(300);
  check('a passage of a book, with its source under it', /kupiec patrzył na wodę.*Kupiec i rzeka/.test(await paper()));
  await record(101, { item: id(201) }); await b.until('document.querySelector("[data-stays=print]")?.innerText.includes("Z książki")', 6000); check('… its part is protected: it stays here', [(await stays()).print.includes('Z książki (prawa'), (await paper()).includes('kupiec')], [true, false]);
  await b.eval(`location.hash = ${S(`#/workspace/${form(50, 'ekran')}`)}`); await b.until('document.querySelector(".arr") === null && document.body.innerText.includes("Na początek")', 6000);
  check('on the screen: what may be shown, and nothing else', await b.eval('[document.querySelector("#err") === null, /kupiec patrzył|Woda idzie/.test(document.body.textContent)]'), [true, false]); await shot('screen');
  await open('lang=pl', form(50)); await correct(); await press(OUT); await b.until('document.querySelector("[data-stays=print]")?.innerText.includes("Woda (słów")', 6000); check('corrected and not yet answered: it does not go', (await stays()).print.includes('Woda (słów tu nie ma'));
  await b.size(390, 1200, true); await open('lang=de', form(60)); await press('Zeigen, teilen, drucken'); await b.until('document.querySelector("[data-arrangement-print]") !== null', 6000); await b.eval(PAPER);
  const today = await paper(); check('by date: the day that is open', [today.includes('Słowo na dzisiaj.'), today.includes('Woda idzie'), await wide()], [true, false, 0]); await shot('out-390');
  await b.size(1280, 1000); await open('lang=pl', form(70, 'uklad')); check('a songbook keeps its own page for it', await b.eval(`document.body.innerText.includes(${S(OUT)})`), false);

  /* -- 8 -- */
  await b.size(1280, 1000); await open('lang=pl&off=1', `scriptorium/${id(2)}/projekty`); check('without the switch: no list of arrangements', await b.eval('document.querySelector("[data-arrangements]")'), null);
  await open('lang=pl&off=1', form(70)); check('… the songbook has no link there', await b.eval('document.body.innerText.includes("nowy widok")'), false);
  await open('lang=pl&off=1', form(70, 'uklad')); check('… and the address opens nothing new', await b.eval('document.querySelector(".arr")'), null);
  await open('lang=pl&off=1', `library/${id(1)}/${id(11)}/tekst`); check('… and the reader offers nothing', await b.eval('document.body.innerText.includes("Wstaw do układu")'), false);
  check('nothing went wrong in the browser', b.problems, []);
} catch (e) { failed += 1; console.error(`FAIL ${e.stack ?? e}`); if (SHOTS !== null) await b.shot(join(SHOTS, 'arr-failed.png')); } finally { await b.close(); await rm(work, { recursive: true, force: true }).catch(() => undefined); }
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
