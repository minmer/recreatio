/**
 * A PASSAGE IN ITS VERSIONS, IN A BROWSER (`library/fetch/`): beside each other the text of the library, the psalm of the breviary and the editions on
 * websites; nothing is asked of a website before somebody taps; a website that attacks does nothing; what was shown is gone with the page and lies
 * nowhere; a visitor gets what is allowed for everybody; without the switch nothing is there. Then the page of the operator. No request leaves this
 * computer: the websites are made up (`fixtures/fetch-pages.mjs`).
 *
 *   node scripts/app-fetch-view-check.mjs [folder for pictures]
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPage } from './harness/build.mjs';
import { launch } from './harness/cdp.mjs';

const pictures = process.argv[2], at = (f) => join(process.cwd(), 'scripts/harness', f);
const folder = await mkdtemp(join(tmpdir(), 'app-fetch-view-')), stub = at('stubPassage.ts');
const page = await buildPage(folder, 'fetchPlace', at('fetchPlace.tsx'), { alias: [[/libraryOpen$/, stub], [/core\/ringOf$/, stub], [/core\/trials$/, stub], [/core\/platform$/, at('stubFetch.ts')], [/^\.\/appWire$/, at('stubFetch.ts')], [/\.\.?\/libraryStore$/, at('stubPassageStore.ts')], [/^\.\.\/library$/, at('stubPassageLibrary.ts')]], body: 'margin:0' });
const b = await launch({ page });
let passed = 0;
const ok = (what) => { passed += 1; console.log(`ok   ${what}`); };
const shot = async (name) => { if (pictures !== undefined) { await b.sleep(250); await b.shot(join(pictures, `${name}.png`)); } };
const text = (sel) => b.eval(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? null`);
const many = (sel) => b.eval(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
const press = async (sel) => { assert.equal(await b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e?.click(); return e !== null; })()`), true, `nothing to press: ${sel}`); await b.sleep(60); };
const go = async (query, until = "document.querySelector('[data-fetch-source]') !== null") => { await b.eval("try { localStorage.clear(); } catch { /* the empty page before the first */ } 0"); await b.open(query, 300); assert.ok(await b.until(until, 15000), `${query}: ${await text('body')}`); await b.sleep(150); };
const one = (key) => `[data-fetch-source="${key}"]`, state = (key) => b.eval(`document.querySelector('${one(key)}')?.dataset.fetchState ?? null`);
const shown = async (key) => { assert.ok(await b.until(`['shown', 'failed'].includes(document.querySelector('${one(key)}')?.dataset.fetchState)`, 9000), key); assert.equal(await state(key), 'shown', await text(one(key))); };
const asked = () => b.eval('window.__asked');
const fits = async (where) => assert.equal(await b.eval('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), true, `${where}: wider than the screen`);
/** Everything a browser can keep; the words of a page from a website must lie in none of it. */
const kept = () => b.eval(`(async () => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state, document.cookie, await caches?.keys?.().catch(() => []) ?? [], (await indexedDB.databases?.().catch(() => []) ?? []).map((d) => d.name)]))()`);

try {
  /* -- a psalm with everything beside each other, in the app of somebody signed in ------------------------------------------ */
  await b.size(1280, 900);
  await go('go=ladder&place=Ps 23&app=1&me=1&signed=1&lang=pl');
  assert.equal(await many('[data-fetch-step="1"]'), 2, 'the text of the library and the psalm of the breviary');
  assert.match(await text('.fch-list'), /Wiersz 1 wymyślonego psalmu[\s\S]*Rzeka płynie spokojnie/);
  assert.deepEqual(await b.eval("[...document.querySelectorAll('[data-fetch-source]')].map((e) => e.dataset.fetchSource)"), ['old-bible', 'own-bible', 'listen']);
  assert.deepEqual(await asked(), [], 'nothing is asked before a tap');
  await press(`${one('old-bible')} [data-fetch-show]`); await shown('old-bible');
  assert.equal((await asked()).length, 1);
  await press(`${one('own-bible')} [data-fetch-show]`); await shown('own-bible');
  assert.equal(await many(`${one('old-bible')} .fch-verse`), 6);
  assert.equal(await many(`${one('own-bible')} .fch-verse`), 6);
  assert.match(await text(one('old-bible')), /Ps 22/, 'the other number of the psalm is said');
  assert.equal(await many(`${one('listen')} [data-fetch-show]`), 0);
  assert.equal(await many(`${one('listen')} [data-fetch-link]`), 1);
  await fits('psalm 1280');
  await shot('ps23-1280-pl');
  for (const [dark, lang] of [['1', 'de'], ['0', 'en']]) {
    await b.size(390, 844, true);
    await go(`go=ladder&place=Ps 23&app=1&me=1&signed=1&lang=${lang}&dark=${dark}`);
    await press(`${one('own-bible')} [data-fetch-show]`); await shown('own-bible');
    await fits(`psalm 390 ${lang}`);
    await shot(`ps23-390-${lang}${dark === '1' ? '-dark' : ''}`);
  }
  /* from a tower only the page itself has opened the shelf; a visitor gets no words this way, the page of the passage decides that */
  await go('go=ladder&place=Ps 23&signed=1&tab=page&lang=pl');
  assert.equal(await many('[data-fetch-step="1"]'), 2, 'what the page opened for itself counts');
  await go('go=ladder&place=Ps 23&tab=page&lang=pl');
  assert.equal(await many('[data-fetch-step="1"]'), 0, 'not for a visitor');
  ok('Ps 23: library, breviary, two editions from websites and a link to listen stand beside each other; nothing asked before a tap');

  /* -- a visitor ------------------------------------------------------------------------------------------------------------ */
  await go('go=visitor&place=Ps 23&lang=pl');
  assert.equal(await many(`${one('own-bible')} [data-fetch-show]`), 0, 'what only the operator reads is a link');
  assert.equal(await many(`${one('own-bible')} [data-fetch-link]`), 1);
  await press(`${one('old-bible')} [data-fetch-show]`); await shown('old-bible');
  assert.equal(await many(`${one('old-bible')} .fch-verse`), 6);
  const sent = await b.eval('window.__sent');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].credentials, 'omit'); assert.equal(sent[0].referrerPolicy, 'no-referrer'); assert.equal(sent[0].cache, 'no-store'); assert.equal(sent[0].headers, null);
  await fits('visitor 390');
  await shot('visitor-390-pl');
  ok('a visitor: the free edition whole after a tap, without anything of the visitor; the other one as a link');

  /* -- a tower with a short quotation ---------------------------------------------------------------------------------------- */
  await b.size(1280, 900);
  await go('go=card&signed=1&me=1&app=1&lang=pl', "document.querySelector('[data-place-open]') !== null");
  assert.match(await text('body'), /Krótki cytat, który widzą wszyscy/);
  assert.equal(await many('[data-fetch-ladder]'), 0);
  assert.deepEqual(await b.eval("window.__service.filter((x) => x.includes('fetch-sources'))"), [], 'not even the list is asked for ahead');
  await press('[data-place-open]'); assert.ok(await b.until("document.querySelector('[data-fetch-source]') !== null"));
  await press(`${one('own-bible')} [data-fetch-show]`); await shown('own-bible');
  assert.deepEqual(await b.eval(`[...document.querySelectorAll('${one('own-bible')} .fch-verse > span:first-child')].map((e) => e.innerText)`), ['30', '31', '32', '33', '34', '35', '36', '37']);
  assert.match(await text(one('listen')), /Posłuchaj/);
  await shot('luke-card-1280-pl');
  ok('Łk 10,30-37 beside a short quotation: the whole passage after two taps, and a link to listen');

  /* -- every reading of a sermon; the quotation in the library ---------------------------------------------------------------- */
  await go('go=sermon&signed=1&me=1&app=1&lang=pl', "document.querySelector('[data-place-open]') !== null");
  assert.deepEqual(await b.eval("[...document.querySelectorAll('[data-place-open]')].map((e) => e.dataset.placeOpen)"), ['Iz 40,1-3', 'Ps 23', 'Łk 10,30-37']);
  await press('[data-place-open="Ps 23"]'); assert.ok(await b.until("document.querySelector('[data-fetch-source]') !== null"));
  assert.equal(await many('[data-fetch-step="1"]'), 2);
  await shot('sermon-1280-pl');
  await go('go=quote&signed=1&me=1&lang=pl', "document.querySelector('[data-place-open]') !== null");
  ok('each reading of a sermon opens for itself; a quotation from Scripture in the library as well');

  /* -- without the switch ------------------------------------------------------------------------------------------------------- */
  for (const where of ['sermon', 'card', 'quote', 'open', 'admin']) {
    await go(`go=${where}&lang=pl&me=1`, "document.querySelector('#root').childElementCount > 0"); await b.sleep(400);
    assert.equal(await many('[data-place-open], [data-fetch-ladder], [data-fetch-admin]'), 0, where);
    assert.deepEqual(await b.eval("window.__service.filter((x) => x.includes('fetch-sources'))"), [], where);
  }
  ok('without the switch: nothing to see and nothing asked');

  /* -- what is said about a place ------------------------------------------------------------------------------------------------ */
  await go('go=ladder&place=Ps 22,2a&app=1&me=1&signed=1&lang=pl');
  await press(`${one('own-bible')} [data-fetch-show]`); await shown('own-bible');
  assert.equal(await many(`${one('own-bible')} [data-fetch-whole]`), 1);
  assert.equal(await many(`${one('own-bible')} .fch-verse`), 1);
  await go('go=ladder&place=Łk 1,26-2,5&app=1&me=1&signed=1&lang=pl');
  await press(`${one('own-bible')} [data-fetch-show]`); await shown('own-bible');
  assert.equal(await many(`${one('own-bible')} .fch-verse`), 55 + 5);
  await go('go=ladder&place=Ps 23&me=1&signed=1&lang=pl');
  assert.equal(await b.eval(`document.querySelector('${one('own-bible')} [data-fetch-why]')?.dataset.fetchWhy`), 'app', 'on a computer the site cannot be read: said, and the link');
  await go('go=ladder&place=Ps 23&signed=1&lang=pl&none=1', "document.querySelector('[data-fetch-ladder]') !== null && document.querySelector('.fch [aria-busy=true]') === null");
  assert.equal(await many('[data-fetch-step="1"]'), 2, 'a service from before: the own texts stay');
  ok('half a verse, two chapters, a device that cannot read a site, a service from before');

  /* -- a website that attacks ----------------------------------------------------------------------------------------------------- */
  await go('go=ladder&place=Ps 23&app=1&me=1&signed=1&lang=pl&bad=1');
  for (const key of ['old-bible', 'own-bible']) { await press(`${one(key)} [data-fetch-show]`); assert.ok(await b.until(`['shown', 'failed'].includes(document.querySelector('${one(key)}').dataset.fetchState)`)); }
  await b.sleep(600);
  assert.equal(await b.eval('window.__hit ?? 0'), 0, 'nothing of it ran');
  assert.equal(await b.eval("document.querySelectorAll('[data-fetch-text] script, [data-fetch-text] img, [data-fetch-text] iframe, [data-fetch-text] a, [data-fetch-text] [style], [data-fetch-text] b, [data-fetch-text] strong, [data-fetch-text] [onclick]').length"), 0);
  assert.deepEqual(await b.eval("performance.getEntriesByType('resource').map((e) => e.name).filter((x) => x.includes('evil'))"), []);
  assert.equal(await b.eval("/[\\u202a-\\u202e\\u2066-\\u2069]/.test(document.body.innerText)"), false);
  assert.equal(await state('old-bible'), 'shown');
  assert.match(await text(one('old-bible')), /<img src=x onerror=window\.__hit=4>/, 'written out as letters');
  assert.match(await text(one('old-bible')), /\[link\]\(javascript:window\.__hit=5\)/, 'our own marks mean nothing in it');
  await shot('attack-1280-pl');
  ok('script, onerror, img, iframe, style, a link of ours, a sign of direction: letters or nothing');

  /* -- gone, and nowhere kept ---------------------------------------------------------------------------------------------------------- */
  await go('go=ladder&place=Łk 10,30-37&app=1&me=1&signed=1&lang=pl');
  for (const key of ['old-bible', 'own-bible']) { await press(`${one(key)} [data-fetch-show]`); await shown(key); }
  assert.doesNotMatch(await kept(), /Rzeka|niesie/);
  assert.doesNotMatch(await b.eval('JSON.stringify(window.__store.all()) + JSON.stringify(window.__service)'), /Rzeka numer/);
  await press(`${one('own-bible')} [data-fetch-hide]`);
  assert.equal(await state('own-bible'), 'closed');
  await b.eval("window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })); 0"); await b.sleep(80);
  assert.equal(await state('old-bible'), 'closed');
  assert.doesNotMatch(await b.eval('document.documentElement.outerHTML'), /Rzeka numer/);
  ok('closed or left: the words are gone, and no store of the browser has them');

  /* -- on paper ------------------------------------------------------------------------------------------------------------------------------- */
  for (const key of ['old-bible', 'own-bible']) { await press(`${one(key)} [data-fetch-show]`); await shown(key); }
  await b.send('Emulation.setEmulatedMedia', { media: 'print' }); await b.sleep(150);
  const seen = (key) => b.eval(`(() => { const e = document.querySelector('${one(key)} [data-fetch-text]'); return e !== null && e.getClientRects().length > 0; })()`);
  assert.equal(await seen('old-bible'), true); assert.equal(await seen('own-bible'), false);
  await b.send('Emulation.setEmulatedMedia', { media: '' });
  ok('printed only where the source allows it');

  /* -- the switch of the device; websites that are slow or away ----------------------------------------------------------------------------------- */
  await go('go=ladder&place=Łk 10,30-37&app=1&me=1&signed=1&lang=pl');
  await press('[data-fetch-always]'); await shown('old-bible');
  assert.equal(await b.eval("localStorage.getItem('recreatio:fetch-show') !== null"), true);
  await b.open('go=ladder&place=Ps 23&app=1&me=1&signed=1&lang=pl', 300);
  await shown('old-bible');
  await press(`${one('old-bible')} [data-fetch-hide]`); await b.sleep(400);
  assert.equal(await state('old-bible'), 'closed', 'hidden stays hidden');
  await go('go=ladder&place=Ps 23&app=1&me=1&signed=1&lang=pl&slow=1');
  await press(`${one('old-bible')} [data-fetch-show]`);
  assert.equal(await state('old-bible'), 'coming');
  assert.equal(await many(`${one('old-bible')} [data-fetch-link]`), 1, 'the link stays while it is read');
  assert.equal(await many('[data-fetch-step="1"]'), 2);
  await press(`${one('old-bible')} [data-fetch-hide]`); await b.sleep(1800);
  assert.equal(await state('old-bible'), 'closed', 'an answer after closing is not shown');
  await go('go=ladder&place=Ps 23&app=1&me=1&signed=1&lang=pl&away=1');
  await press(`${one('old-bible')} [data-fetch-show]`); assert.ok(await b.until(`document.querySelector('${one('old-bible')}').dataset.fetchState === 'failed'`));
  assert.equal(await many(`${one('old-bible')} [data-fetch-link]`), 1);
  ok('the switch is remembered on the device; slow, closed meanwhile or away: the link is always there');

  /* -- the operator -------------------------------------------------------------------------------------------------------------------------------------- */
  const field = (sel, value) => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value').set.call(e, ${JSON.stringify(value)}); e.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await go('go=admin&signed=1&app=1&lang=pl', 'window.__service.length > 0'); await b.sleep(400);
  assert.equal(await many('[data-fetch-admin]'), 0, 'only for the operator');
  await go('go=admin&signed=1&me=1&app=1&lang=pl', "document.querySelector('[data-fetch-admin]') !== null");
  await press('[data-fetch-bring] summary');
  await field('[data-fetch-bring] textarea', '{ not json'); await b.sleep(80);
  assert.match(await text('[data-fetch-bring]'), /nie da się odczytać/);
  await b.eval("window.__file = JSON.stringify({ format: 'recreatio/fetch-sources', version: 1, sources: window.__vectors.good }); 0");
  await b.eval("(() => { const e = document.querySelector('[data-fetch-bring] textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, window.__file); e.dispatchEvent(new Event('input', { bubbles: true })); })()"); await b.sleep(150);
  assert.equal(await many('[data-fetch-bring] li'), 5);
  assert.equal(await many('[data-fetch-fault]'), 0);
  assert.equal(await many('[data-fetch-bring] [data-fetch-not-open]'), 1, 'a file that says "everybody": said that it is saved as "only me"');
  assert.match(await text('[data-fetch-bring] li'), /tylko ja/);
  await press('[data-fetch-bring] .wk-btn'); assert.ok(await b.until("document.querySelectorAll('[data-fetch-row]').length === 5"));
  const row = '[data-fetch-row="old-bible"]';
  assert.equal(await b.eval(`document.querySelector('${row} [data-fetch-checked]').dataset.fetchChecked`), 'never');
  assert.deepEqual(await asked(), [], 'bringing asks no website');
  await press(`${row} [data-fetch-check] .wk-btn`); assert.ok(await b.until(`document.querySelector('${row} [data-fetch-write]') !== null`, 20000));
  assert.equal(await b.eval(`document.querySelector('${row} [data-fetch-checked]').dataset.fetchChecked`), 'never', 'the check itself changes nothing');
  await shot('admin-check-1280-pl');
  await press(`${row} [data-fetch-expect]`); assert.ok(await b.until(`document.querySelector('${row} [data-fetch-checked]')?.dataset.fetchChecked === 'true'`));
  const use = () => b.eval(`[...document.querySelectorAll('${row} [name="use-old-bible"]')].findIndex((e) => e.checked)`);
  assert.equal(await use(), 1, '"only me", also after the check was confirmed');
  await press(`${row} > details:last-of-type summary`); await b.sleep(120);
  await field(`${row} > details:last-of-type textarea`, await b.eval(`document.querySelector('${row} > details:last-of-type textarea').value.replace(/"use": "me"/, '"use": "allowed", "allowed": { "by": "x", "on": "2026-12-31" }')`)); await b.sleep(120);
  assert.equal(await many(`${row} [data-fetch-not-open]`), 1, 'the JSON opens nothing for everybody');
  assert.equal(await b.eval(`document.querySelector('${row} > details:last-of-type .wk-btn').disabled`), true);
  await b.eval(`document.querySelectorAll('${row} [name="use-old-bible"]')[2].click()`); await b.sleep(80);
  await field(`${row} .fch-acts input`, 'the library'); await b.sleep(60);
  await press(`${row} form.fch-acts button`); assert.ok(await b.until(`document.querySelector('${row} [data-fetch-checked]')?.dataset.fetchChecked === 'never'`)); await b.sleep(150);
  assert.equal(await use(), 2, 'the switch does, and a new check is needed');
  await b.size(390, 844, true); await b.sleep(150); await fits('operator 390'); await shot('admin-390-pl');
  ok('the operator: brings a file, checks, writes the check down; somebody else sees nothing of it');

  assert.deepEqual(b.problems, []);
  console.log(`\nfetch in the browser: ${passed} groups right`);
} finally { await b.close(); await rm(folder, { recursive: true, force: true }).catch(() => undefined); }
