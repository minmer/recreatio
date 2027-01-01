/**
 * THE PAGE OF A PASSAGE, IN A BROWSER, WITHOUT AN ACCOUNT (`library/passage/PassagePage.tsx`): the words of a free book, "Find it in your copy" for an
 * e-book and a printed one, a protected book of which only numbers and a few words are shown, half a verse, a sermon as written and as spoken; closed,
 * deleted and unknown say the same words after the same questions; nothing is wider than the phone, everything to press is large enough for a finger.
 * Then somebody signed in: the window beside a quotation, and a passage kept for others.
 *
 *   node scripts/app-passage-view-check.mjs [folder for pictures]
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPage } from './harness/build.mjs';
import { launch } from './harness/cdp.mjs';

const pictures = process.argv[2];
const folder = await mkdtemp(join(tmpdir(), 'app-passage-view-')), stub = join(process.cwd(), 'scripts/harness/stubPassage.ts');
const page = await buildPage(folder, 'passage', join(process.cwd(), 'scripts/harness/passage.tsx'), { alias: [[/libraryOpen$/, stub], [/core\/ringOf$/, stub], [/core\/trials$/, stub], [/\.\.?\/libraryStore$/, join(process.cwd(), 'scripts/harness/stubPassageStore.ts')], [/^\.\.\/library$/, join(process.cwd(), 'scripts/harness/stubPassageLibrary.ts')]], body: 'margin:0' });
const b = await launch({ page });
let passed = 0;
const ok = (what) => { passed += 1; console.log(`ok   ${what}`); };
const shot = async (name) => { if (pictures !== undefined) { await b.sleep(250); await b.shot(join(pictures, `${name}.png`)); } };
const text = (sel) => b.eval(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? null`);
const go = async (query, until = "document.querySelector('[data-passage][aria-busy=false]') !== null && document.querySelector('[data-passage-share]') !== null") => { await b.open(query, 300); assert.ok(await b.until(until, 15000), `${query}: ${await text('body')}`); await b.sleep(250); };
const type = (sel, value) => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, ${JSON.stringify(value)}); e.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
const press = (sel) => b.eval(`document.querySelector(${JSON.stringify(sel)}).click(); 0`);
const fits = async (where) => {
  assert.equal(await b.eval('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), true, `${where}: wider than the screen`);
  const small = await b.eval("[...document.querySelectorAll('.psg-page button, .psg-page input:not([type=radio]), .psg-page label.psg-kind')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height < 32; }).map((e) => e.outerHTML.slice(0, 80))");
  assert.deepEqual(small, [], `${where}: too small for a finger`);
};

try {
  await b.size(390, 844, true);
  await go('go=scene&lang=pl');
  assert.equal(await b.eval("document.querySelector('[data-passage]').dataset.passageState"), 'here');
  assert.equal(await text('[data-passage-title]'), 'B. Wilk, Prom [e-book], Zalesie 1998, rozdz. 4, ak. 12');
  assert.match(await text('[data-passage-words]'), /Noc była cicha i ciepła jak oddech/);
  assert.equal(await b.eval("document.querySelectorAll('[data-passage-words] p').length"), 1);
  assert.equal(await b.eval("document.querySelectorAll('[data-passage-notice]').length"), 0);
  await fits('scene');
  await shot('scene-390-pl');
  await press('[data-find-kind="print"]'); await b.sleep(100);
  await type('[data-find-from]', '41'); await type('[data-find-to]', '60'); await b.sleep(150);
  const about = Number(await b.eval("document.querySelector('[data-find-page]').dataset.findPage"));
  assert.ok(about >= 49 && about <= 51, `about page ${about}`);
  await type('[data-find-real]', String(about)); await b.sleep(80);
  await b.eval("document.querySelector('[data-find-real]').form.requestSubmit(); 0"); await b.sleep(100);
  assert.match(await text('[data-find-said]'), /Dziękujemy/);
  await b.eval("document.querySelector('[data-find-it]').scrollIntoView({ block: 'end' }); 0");
  await shot('find-print-390-pl');
  await press('[data-find-kind="ebook"]'); await b.sleep(100);
  const search = await text('[data-find-search]');
  assert.ok(search.split(' ').length >= 4 && search.split(' ').length <= 6 && !/[\d,.]/.test(search), search);
  await b.eval("document.querySelector('[data-find-it]').scrollIntoView(); 0");
  await shot('find-ebook-390-pl');
  await go('go=scene&lang=pl');
  assert.equal(await b.eval("document.querySelector('[data-find-kind=ebook]').checked"), true, 'the device remembers which copy it was');
  ok(`a scene of a free novel: its words, the words to search for, page ${about} of a printed copy, and the device remembers`);

  /* where the text changed */
  await go('go=moved&lang=pl'); assert.match(await text('[data-passage-notice]'), /stoi teraz gdzie indziej/);
  await go('go=changed&lang=pl'); assert.match(await text('[data-passage-notice]'), /zostały zmienione/); assert.match(await text('[data-passage-words]'), /Noc była cicha/);
  await go('go=gone&lang=pl'); assert.match(await text('[data-passage-notice]'), /nie ma już ani/); assert.equal(await text('[data-passage-words]'), null);
  await go('go=psalm&lang=pl'); assert.match(await text('[data-passage-notice]'), /cały werset/); assert.match(await text('[data-passage-words]'), /Werset 2/); assert.equal(await text('[data-passage-title]'), 'Ps 22,2a (PN)');
  await go('go=merged&lang=pl'); assert.equal(await text('[data-passage-title]'), 'B. Wilk, Prom [e-book], Zalesie 1998, rozdz. 4, ak. 12');
  ok('an entry joined with another one leads there; moved, changed, gone, half a verse: said in one sentence each');

  /* Nobody has said that everybody may have it: the page still helps to find it. */
  await go('go=scene&lang=pl&said=0');
  assert.equal(await text('[data-passage-words]'), null);
  assert.match(await b.eval('document.body.innerText'), /Samych słów tu nie ma/);
  assert.ok(!(await b.eval('document.body.innerText')).includes('Marta postawiła latarnię'));
  assert.equal(await b.eval("document.querySelector('[data-find-it]') !== null"), true);
  await fits('unsaid');
  await shot('unsaid-390-pl');
  await go('go=quote&lang=pl&said=0');
  assert.match(await b.eval('document.body.innerText'), /Noc była cicha i ciepła jak oddech/);
  await go('go=long&lang=pl');
  const long = await b.eval('document.body.innerText');
  assert.match(long, /Woda szła powoli/); assert.ok(!long.includes('Koniec długiego cytatu')); assert.match(await text('[data-passage-begins]'), /Znajdź go w swoim egzemplarzu/);
  await fits('long');
  ok('a long quotation: a stranger reads its beginning, and how to find the rest');
  ok('a text without a word about its rights: no words of it for a visitor, but the way to find it in their own copy; a quotation always stands');

  /* the protected book */
  await go('go=protected&lang=pl');
  const whole = await b.eval('document.body.innerText'), asked = await b.eval('__asked');
  assert.equal(await text('[data-passage-title]'), 'B. Wilk, Śluza, Zalesie 1998, s. 31');
  assert.ok(!whole.includes('nikomu pokazać') && !whole.includes('Inne chronione') && !whole.includes('nie powiedział ani słowa. Woda'), 'nothing of the book');
  assert.equal(await text('[data-passage-words]'), null);
  assert.match(whole, /Kowal wrócił przed świtem/); assert.match(whole, /Dolina 2003: strona 41/); assert.match(whole, /Kowal wraca nocą i milczy/);
  assert.ok(!asked.some((x) => /part|text/.test(x)), asked.join(' '));
  await fits('protected');
  await shot('protected-390-pl');
  ok('a protected book in a public place: the exact footnote, a few words, never the text');

  /* only the book is known, nobody kept the passage: a reason and a next step, no hint */
  await go('go=bare&lang=pl');
  assert.match(await text('[data-passage-away]'), /nie jest tu dostępny.*własny egzemplarz.*zapytaj osobę/s); assert.equal(await b.eval("document.querySelector('[data-find-it]')"), null);
  await fits('bare'); await shot('bare-390-pl');
  await go('go=protected&lang=pl'); assert.match(await text('[data-passage-away]'), /dostępny\.$/, 'with hints the next step is the box itself');
  await go('go=scene&lang=pl'); assert.equal(await text('[data-passage-away]'), null);
  ok('a book that is not open and a passage nobody kept: a visitor gets the reason and a next step');

  /* my own */
  await go('go=written&lang=pl'); assert.equal(await text('[data-passage-title]'), 'Nad wodą (tekst, 12 maja 2024)'); assert.match(await text('[data-passage-words]'), /A kto płynie, widzi oba\./);
  await go('go=spoken&lang=pl'); assert.equal(await text('[data-passage-title]'), 'Nad wodą (wygłoszono 12 maja 2024, Zalesie), 14:32'); assert.match(await text('[data-passage-words]'), /widzi oba brzegi/);
  await go('go=quote&lang=pl'); assert.match(await text('[data-passage-title]'), /^B\. Wilk, Prom \[e-book\]/);
  ok('a sermon as written, as spoken with its minute, a quotation');

  /* closed, deleted, never there */
  const said = [];
  for (const one of ['closed', 'deleted', 'never']) {
    await go(`go=${one}&lang=pl`, "document.querySelector('[data-passage-told]') !== null");
    said.push([await b.eval("document.querySelector('.wk-main').innerHTML"), await b.eval('__asked.join("|")')]);
  }
  assert.deepEqual(said[1], said[0]); assert.deepEqual(said[2], said[0]);
  assert.match(said[0][0], /nie można tu otworzyć/);
  await shot('closed-390-pl');
  await go('go=offline&lang=pl', "document.querySelector('[data-passage-told] button') !== null");
  ok(`closed, deleted and unknown: the same words, the same questions (${said[0][1].replace(/[0-9a-f-]{36}/g, '…')})`);

  /* the other sizes, languages and the dark */
  for (const [w, h, lang, dark] of [[390, 844, 'de', 1], [1280, 800, 'de', 0], [1280, 800, 'pl', 1], [390, 844, 'en', 0]]) {
    await b.size(w, h, w < 700);
    for (const one of ['scene', 'protected']) { await go(`go=${one}&lang=${lang}&dark=${dark}`); await fits(`${one} ${w} ${lang}`); assert.equal(await b.eval("/\\bpassage\\.[a-z]|libraryCite\\.|undefined|NaN/.test(document.body.innerText)"), false); await shot(`${one}-${w}-${lang}${dark === 1 ? '-dark' : ''}`); }
  }
  ok('390 and 1280, light and dark, three languages');

  /* somebody signed in, with the switch on */
  await b.size(1280, 800, false);
  const visitors = async (query) => { await go(`go=scene&lang=de&signed=1${query}`); await b.sleep(300); return b.eval("document.querySelector('[data-passage-visitors]')?.dataset.passageVisitors ?? null"); };
  assert.deepEqual([await visitors(''), await visitors('&free=1&said=0'), await visitors('&free=1')], ['free', 'guard', null]);
  await visitors('&said=0'); assert.match(await text('[data-passage-visitors]'), /Seite „Rechte“.*„Rechte hüten“/s); await shot('visitors-1280-de');
  await go('go=scene&lang=de&said=0'); assert.equal(await text('[data-passage-visitors]'), null, 'a visitor is not told what the keeper should do');
  ok('whoever keeps the book hears that a visitor does not see the words, and what is missing');
  await go('go=button&lang=pl', "document.querySelector('.lib-quote') !== null");
  assert.equal(await b.eval("document.querySelector('[data-passage-open]')"), null, 'without the switch there is no button');
  await go('go=button&lang=pl&signed=1&fresh=1', "document.querySelector('[data-passage-open]') !== null");
  await press('[data-passage-open]');
  assert.ok(await b.until("document.querySelector('[data-passage-keep]') !== null", 15000), 'a device without a list of its own asks the service where to keep it');
  await go('go=button&lang=pl&signed=1', "document.querySelector('[data-passage-open]') !== null");
  await press('[data-passage-open]');
  assert.ok(await b.until("document.querySelector('[data-passage-window] [data-find-it]') !== null", 15000), 'the window opens');
  assert.equal(await text('[data-passage-footnote]'), 'B. Wilk, Prom [e-book], Zalesie 1998, rozdz. 4, ak. 12');
  assert.match(await text('[data-passage-link]'), /#\/passage\/00000000-0000-4000-8000-000000000001\/rozdz\._4,_ak\._12\/noc-byla-cicha-i-ciepla-jak\.\.\..*\?in=/);
  assert.ok(await b.eval("document.querySelector('[data-passage-qr]') !== null"));
  await shot('window-1280-pl');
  ok('the window beside a quotation: address, code, footnote');
  /* kept for others, opened, corrected by hand, an edition confirmed */
  await b.eval("(() => { const e = document.querySelector('[data-passage-keep] textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, 'Marta czeka z latarnią na promie.'); e.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('[data-passage-keep]').requestSubmit(); return 0; })()");
  assert.ok(await b.until("document.querySelector('[data-passage-saved]') !== null", 5000), await text('[data-passage-keep]'));
  const kept = "__open.all().filter((e) => e.kind === 'passage' && e.data.scene === 'Marta czeka z latarnią na promie.')[0]";
  const data = await b.eval(`${kept}.data`), id = await b.eval(`${kept}.id`);
  assert.deepEqual([data.work, data.locator, data.chapterNumber, data.paragraph, data.hand], ['00000000-0000-4000-8000-000000000001', 'rozdz. 4, ak. 12', 4, 12, undefined]);
  assert.ok(!JSON.stringify(data).includes('latarnię na deskach') && !('page' in data), 'only a handful of words');
  assert.equal(await b.eval("document.querySelector('[data-passage-saved]').getAttribute('href')"), `#/passage/${id}?in=00000000-0000-4000-8000-000000000900`);
  await b.eval("document.querySelector('[data-passage-window]').scrollIntoView({ block: 'end' }); 0"); await shot('window-kept-1280-pl');
  await go('go=protected&lang=pl&signed=1', "document.querySelector('[data-passage-edit]') !== null");
  await press('[data-passage-edit]'); assert.ok(await b.until("document.querySelector('[data-edit-hints]') !== null", 5000));
  await shot('edit-1280-pl');
  await b.eval("(() => { const f = document.querySelector('[data-edit-hints]'), e = [...f.querySelectorAll('.lib-field')].find((x) => x.textContent.startsWith('Akapit')).querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, '7'); e.dispatchEvent(new Event('input', { bubbles: true })); return 0; })()"); await b.sleep(80);
  await b.eval("document.querySelector('[data-edit-hints]').requestSubmit(); 0");
  assert.ok(await b.until("document.querySelector('[data-edit-hints]') === null", 5000));
  const mended = await b.eval("__open.own('00000000-0000-4000-8000-000000000003').data");
  assert.deepEqual([Number(mended.paragraph), mended.hand], [7, ['paragraph']]);
  await press('[data-find-kind="print"]'); await b.sleep(80);
  await type('[data-find-from]', '30'); await type('[data-find-to]', '44'); await b.sleep(100); await type('[data-find-real]', '35'); await type('[data-find-confirm] input', 'Zalesie 1998'); await b.sleep(80);
  await b.eval("document.querySelector('[data-find-confirm]').requestSubmit(); 0"); await b.sleep(200);
  assert.deepEqual((await b.eval("__open.own('00000000-0000-4000-8000-000000000003').data")).editions, [{ name: 'Dolina 2003', first: 40, last: 52, page: 41 }, { name: 'Zalesie 1998', first: 30, last: 44, page: 35 }]);
  assert.match(await text('[data-find-known]'), /Zalesie 1998: strona 35/);
  ok('kept for others: numbers and a few words; corrected by hand; an edition confirmed for everybody');
  assert.deepEqual(b.problems.filter((p) => !p.includes('Failed to fetch')), []);
  console.log(`\n${passed} groups passed`);
} finally {
  await b.close();
  await rm(folder, { recursive: true, force: true }).catch(() => undefined);
}
