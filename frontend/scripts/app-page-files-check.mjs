/**
 * THE KEYS OF THE FILES OF A PAGE WITH LIMITED ACCESS (pages/fileKeys.ts): they come with the page, stand in the address of every picture,
 * are asked for anew before they end, and go when the account leaves. The service is played here; its side is `PageFileAccessChecks`.
 */
import { useLocale } from './i18n-node.mjs';
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replaceAll('\\', '/');
let done = 0, failed = 0;
const check = (name, got, want) => {
  done += 1;
  if (JSON.stringify(got) === JSON.stringify(want)) console.log(`ok   ${name}`);
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

await useLocale('en');
const work = await mkdtemp(join(tmpdir(), 'app-page-files-'));
await writeFile(join(work, 'entry.ts'), `
export * from '${app}pages/fileKeys';
export { forgetHeld } from '${app}core/leaving';
export { imageUrl } from '${app}pages/slides/slideLook';
export { eventImageUrl } from '${app}events/events';
export { rememberOpened } from '${app}pages/openedFiles';
export { loadPage, saveParts } from '${app}pages/page';
export { loadSite } from '${app}pages/site';
export { filesIn, namesAround } from '${app}pages/fileNames';
export { loadPageImages, uploadPageFile, usesOf, deletePageImage } from '${app}pages/pageImages';
export { loadPublicProfile } from '${app}areas/profile';
`);
await build({
  entryPoints: [join(work, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(work, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: 'https://service.example' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;

/* The service: every address that was asked, and what it answers. */
const asked = [];
let answer = () => ({});
globalThis.fetch = async (url, init) => {
  asked.push(String(url));
  const said = answer(String(url), init);
  return new Response(JSON.stringify(said.body ?? said), { status: said.status ?? 200, headers: { 'Content-Type': 'application/json' } });
};
const m = await import(pathToFileURL(join(work, 'entry.mjs')).href);

const HOUR = 3600 * 1000;
const windowNow = Math.floor(Date.now() / (12 * HOUR));
const A = '01a15629-8c30-764d-88ad-8cfee5e4f6d9', B = '01a15629-8c30-764d-88ad-8cfee5e4f6da', C = '01a15629-8c30-764d-88ad-8cfee5e4f6db', E = '01a15629-8c30-764d-88ad-8cfee5e4f6dd';
const key = (name, last = windowNow + 1) => `${last}.${name}`;
const base = m.fileUrl(A).split('/page-image/')[0];

/* -- Addresses -- */
check('a file without a key: the plain address', m.imageUrl(`page-image:${A}`), `${base}/page-image/${A}`);
answer = () => ({ path: 'club', aliasOf: null, title: 'T', lead: null, parts: [], fileKeys: { [A]: key('one') } });
await m.loadPage('club', ['seat'], ['proof']);
check('the page is asked with keys=1 and short=1, seat and link', new URL(asked.at(-1)).search, '?keys=1&short=1&seats=seat&links=proof');
check('its key stands in the address of the picture', m.imageUrl(`page-image:${A}`), `${base}/page-image/${A}?k=${key('one')}`);
check('written in capitals: the same file', m.imageUrl(`page-image:${A.toUpperCase()}`).endsWith(`?k=${key('one')}`), true);
check('a card asks the same place', m.eventImageUrl(A), `${base}/page-image/${A}?k=${key('one')}`);
check('another file stays plain', m.imageUrl(`page-image:${B}`), `${base}/page-image/${B}`);
check('an address from elsewhere is left alone', m.imageUrl('https://example.org/a.png'), 'https://example.org/a.png');
check('the id in an address', [m.fileIdOf(m.fileUrl(A)), m.fileIdOf(`https://example.org/page-image/${A}`), m.fileIdOf(`${base}/page/x`)], [A, null, null]);
answer = () => ({ path: '', aliasOf: null, title: 'T', lead: null, parts: [], fileKeys: null });
await m.loadSite('club.example');
check('a domain of its own asks with both, too', ['keys', 'short'].map((one) => new URL(asked.at(-1)).searchParams.get(one)), ['1', '1']);

/* -- The editor and cards -- */
answer = () => ({ images: [], fileKeys: { [B]: key('list') } });
await m.loadPageImages('club');
check('the list of files brings keys', m.fileUrl(B).endsWith(`?k=${key('list')}`), true);
answer = () => ({ id: C, contentType: 'image/png', size: 3, fileKeys: { [C]: key('new') } });
await m.uploadPageFile('club', new Blob(['abc']), 'a.png', 'image/png');
check('a new file brings its key', m.fileUrl(C).endsWith(`?k=${key('new')}`), true);
answer = () => ({ path: 'club', parts: 0, mark: 'm', fileKeys: { [E]: key('saved') } });
check('a part that is only for a group from now on: the answer to the save brings the keys, and nothing else changes', [await m.saveParts('club', []), m.fileUrl(E).endsWith(`?k=${key('saved')}`)], [{ path: 'club', parts: 0, mark: 'm' }, true]);
answer = () => ({ path: 'club', parts: 0, mark: 'm', fileKeys: null });
check('… a page whose files everybody sees brings none', await m.saveParts('club', []), { path: 'club', parts: 0, mark: 'm' });
answer = () => ({ areaId: 'a', imageId: B, fileKeys: { [B]: key('card') } });
await m.loadPublicProfile('a');
check('the card of a group brings one', m.eventImageUrl(B).endsWith(`?k=${key('card')}`), true);

/* -- Before a key ends -- */
check('a key ends after the last window it names', m.endOfKey(key('x', 10), 9 * 12 * HOUR + HOUR), 11 * 12 * HOUR);
check('a clock that does not agree with it: twelve hours from the moment it came', [m.endOfKey(key('x', 10), 5 * HOUR), m.endOfKey(key('x', 10), 900 * HOUR)], [17 * HOUR, 912 * HOUR]);
check('a short key: an hour is its window; one for another program: five minutes', [m.endOfKey('s10.x', 9 * HOUR + 1), m.endOfKey('s10.x', 900 * HOUR), m.endOfKey('o10.x', 9.5 * HOUR / 12)], [11 * HOUR, 901 * HOUR, 11 * HOUR / 12]);
check('something else ends at once', [m.endOfKey('', 5), m.endOfKey('abc.def', 5)], [0, 0]);
let count = asked.length;
await m.renewFileKeys();
check('fresh keys: nothing is asked', asked.length, count);
answer = (url) => (url.includes('/page/club') ? { fileKeys: { [A]: key('two', windowNow + 3) } } : { fileKeys: { [B]: key('card two', windowNow + 3) } });
await Promise.all([m.renewFileKeys(Date.now() + 23 * HOUR), m.renewFileKeys(Date.now() + 23 * HOUR)]);
check('near the end: each place is asked once', asked.length, count + 2);
const keyIn = (url) => decodeURIComponent(url.split('?k=')[1]);
check('a request that is made now carries the new keys', [m.freshFileUrl(A), m.freshFileUrl(B)].map(keyIn), [key('two', windowNow + 3), key('card two', windowNow + 3)]);
check('what stands on the screen keeps its address while that is good', keyIn(m.fileUrl(A)), key('one'));
await m.renewFileKeys(Date.now() + 23 * HOUR + 5 * 60 * 1000);
check('coming back to the tab a moment later: nothing is asked', asked.length, count + 2);
count = asked.length;
answer = () => ({ fileKeys: { [A]: key('three', windowNow + 3) } });
const later = Date.now() + 25 * HOUR;
await m.renewFileKeys(later, A);
check('a picture that failed: only its page is asked, whatever is left', [asked.length - count, keyIn(m.freshFileUrl(A))], [1, key('three', windowNow + 3)]);
await Promise.all([m.renewFileKeys(later + 1000, A), m.renewFileKeys(later + 50 * 1000, A)]);
check('… and not again within a minute', asked.length - count, 1);
answer = () => ({ status: 403, body: { error: 'no', verdict: 'noaccess' } });
await m.renewFileKeys(later + 61 * 1000, A);
check('refused: nothing breaks, the key stays', [asked.length - count, keyIn(m.freshFileUrl(A))], [2, key('three', windowNow + 3)]);

/* -- A short key: the open page asks again within its hour -- */
const hourNow = Math.floor(Date.now() / HOUR), F = '01a15629-8c30-764d-88ad-8cfee5e4f6de';
answer = () => ({ path: 'short', aliasOf: null, title: 'T', lead: null, parts: [], fileKeys: { [F]: `s${hourNow + 1}.one` } });
await m.loadPage('short', ['seat']);
const toShort = () => asked.filter((one) => one.includes('/page/short')).length;
const began = toShort(), until = (hourNow + 2) * HOUR;
await m.renewFileKeys(until - 45 * 60 * 1000);
check('a short key with 45 minutes left: nothing is asked', toShort() - began, 0);
answer = () => ({ fileKeys: { [F]: `s${hourNow + 2}.two` } });
await m.renewFileKeys(until - 39 * 60 * 1000);
check('… with 39 minutes left: the page is asked for a new one', [toShort() - began, keyIn(m.freshFileUrl(F))], [1, `s${hourNow + 2}.two`]);

/* -- What a sealed page tells -- */
check('files in a content: named, by an address, in a text inside a text, each once', m.filesIn({ a: `page-image:${A}`, b: JSON.stringify({ c: `x/page-image/${B.toUpperCase()}?k=1` }) }, `page-image:${A}`), [A, B]);
const around = (raw, open) => m.namesAround({ path: 'p', ...raw }, { path: 'p', ...open });
check('around the parts: what stands there, and nothing where nothing stands', around({ theme: 'e', menu: { from: 'p', items: 'e' } }, { theme: `page-image:${A}`, menu: { from: 'p', items: [{ image: `page-image:${B}` }] } }),
  { look: [A], logic: [], subject: [], menu: [B] });
check('… what did not open is not told; the menu of another page is not its own', [around({ theme: 'e', menu: { from: 'p', items: 'e' } }, { theme: null, menu: { from: 'p', items: [] } }), around({ menu: { from: 'q', items: [{ image: `page-image:${B}` }] } }, { menu: { from: 'q', items: [{ image: `page-image:${B}` }] } })],
  [{ logic: [], subject: [] }, { look: [], logic: [], subject: [], menu: [] }]);

/* -- A device whose clock is two days ahead, or a year behind -- */
const realNow = Date.now;
for (const [name, off] of [['ahead', 49 * HOUR], ['behind', -9000 * HOUR]]) {
  Date.now = () => realNow() + off;
  answer = () => ({ path: name, aliasOf: null, title: 'T', lead: null, parts: [], fileKeys: { [C]: key(name) } });
  await m.loadPage(name);
  count = asked.length;
  for (const minutes of [1, 20, 120, 8 * 60]) await m.renewFileKeys(Date.now() + minutes * 60 * 1000);
  check(`a clock that is ${name}: coming back to the tab asks nothing`, asked.filter((one, i) => i >= count && one.includes(`/page/${name}`)).length, 0);
}
Date.now = realNow;

/* -- What is shown keeps its address (a page is played here) -- */
globalThis.HTMLMediaElement = class { constructor(src) { this.src = src; this.error = null; } getAttribute() { return this.src; } };
let shown = [];
globalThis.document = { querySelectorAll: () => shown, addEventListener: () => {}, visibilityState: 'visible' };
globalThis.window = { setInterval: () => 0, addEventListener: () => {} };
const D = '01a15629-8c30-764d-88ad-8cfee5e4f6dc';
m.rememberFileKeys({ [D]: key('old', windowNow - 1) });
const film = new globalThis.HTMLMediaElement(m.fileUrl(D));
shown = [film];
Date.now = () => realNow() + 30 * HOUR;
m.rememberFileKeys({ [D]: key('new', windowNow + 3) });
check('a film that runs keeps its address after its key has ended', keyIn(m.fileUrl(D)), key('old', windowNow - 1));
film.error = {};
check('it failed: the new one', keyIn(m.fileUrl(D)), key('new', windowNow + 3));
shown = [];
m.rememberFileKeys({ [D]: key('else', windowNow + 3) });
check('another key of the same time (another reader): the new one', keyIn(m.fileUrl(D)), key('else', windowNow + 3));
Date.now = realNow;
delete globalThis.document;

/* -- Opened files, leaving -- */
globalThis.URL.createObjectURL = () => 'blob:opened';
globalThis.URL.revokeObjectURL = () => {};
m.rememberOpened(A, new Uint8Array([1]), 'a.png', 'image/png');
check('a file opened in this tab wins', m.imageUrl(`page-image:${A}`), 'blob:opened');
let late;
answer = () => ({ fileKeys: { [A]: key('late', windowNow + 5) } });
late = m.renewFileKeys(Date.now() + 90 * HOUR, A);
m.forgetHeld();
await late;
check('leaving: no key stays, and a late answer brings none back', [m.fileUrl(A), m.fileUrl(B), m.fileUrl(C)], [A, B, C].map((id) => `${base}/page-image/${id}`));

/* -- Taking away a file that is shown elsewhere -- */
answer = (url) => (url.endsWith('?anyway=1') ? { deleted: true }
  : { status: 409, body: { error: 'used', verdict: 'used', pages: ['choir'], cards: 1, others: 2 } });
const refused = await m.deletePageImage(A).then(() => null, (e) => e);
check('refused, and it says where', m.usesOf(refused), { pages: ['choir'], cards: 1, others: 2 });
check('another refusal is another refusal', m.usesOf(new Error('x')), null);
check('all the same, when the person says so', await m.deletePageImage(A, true), { deleted: true });

/* -- Every save of a sealed page sends which files stand where (its key is given here, and what goes out is only noted) -- */
await writeFile(join(work, 'sealed.ts'), `export { loadPage, saveParts, savePageLook, savePageLogic, savePageSubject } from '${app}pages/page'; export { saveMenu } from '${app}pages/menu'; export { sealPiece, sealAad } from '${app}pages/pageSeal';`);
await build({
  entryPoints: [join(work, 'sealed.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(work, 'sealed.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: 'https://service.example' }) }, loader: { '.css': 'empty' }, logLevel: 'error',
  plugins: [{ name: 'sealed', setup: (b) => {
    b.onLoad({ filter: /roles[\\/]change\.ts$/ }, () => ({ contents: 'export const changeThing = { page: (p) => p, menu: (p) => p }; export const changeCall = async (_thing, act, _url, init) => { globalThis.sent.push([act, JSON.parse(init.body).names]); return {}; };', loader: 'ts' }));
    b.onLoad({ filter: /pages[\\/]pageSeal\.ts$/ }, async (one) => ({ contents: (await readFile(one.path, 'utf8')).replace('export function openPageKey(', 'export const openPageKey = async () => globalThis.pageKey;\nfunction openPageKeyByRing('), loader: 'ts' }));
  } }]
});
const s = await import(pathToFileURL(join(work, 'sealed.mjs')).href);
globalThis.sent = [];
const k = globalThis.pageKey = { id: D, v: 1, key: crypto.getRandomValues(new Uint8Array(32)) };
const sealedPage = async (menu) => ({
  path: 'shut', aliasOf: null, id: D, title: null, lead: null, seal: { v: 1, w: [] }, parts: [], fileKeys: null, files: null, logic: null, subject: null,
  theme: await s.sealPiece(k, s.sealAad.look(D, 1), `{"ground":"page-image:${A}"}`), menu
});
const envelope = await s.sealPiece(k, s.sealAad.menu(D, 1), JSON.stringify([{ label: 'x', kind: 'none', target: '', children: [], image: `page-image:${B}` }]));
const page = await sealedPage({ from: 'shut', items: envelope });
answer = () => page;
await s.loadPage('shut');
const draft = (id, file) => ({ id, moduleId: null, kind: 'image', layout: {}, config: { url: `page-image:${file}` } });
await s.saveParts('shut', [draft('p1', C), draft('p2', E)]);
check('sealed, the parts saved: which files stand in which part, and what stands around them', globalThis.sent.pop(), ['page-parts', { look: [A], logic: [], subject: [], menu: [B], parts: { p1: [C], p2: [E] } }]);
await s.savePageLook('shut', { mode: 'page', theme: `{"ground":"page-image:${C}"}` });
check('… the look saved: the new one; the parts are told only with the parts', globalThis.sent.pop(), ['page-look', { look: [C], logic: [], subject: [], menu: [B] }]);
await s.savePageLogic('shut', `{"a":"page-image:${A}"}`);
await s.savePageSubject('shut', null);
check('… the map and the subject', globalThis.sent.splice(0), [['page-logic', { look: [C], logic: [A], subject: [], menu: [B] }], ['page-subject', { look: [C], logic: [A], subject: [], menu: [B] }]]);
await s.saveMenu('shut', [{ label: 'y', kind: 'none', target: '', children: [], image: `page-image:${E}` }]);
check('… the menu', globalThis.sent.pop(), ['menu-save', { look: [C], logic: [A], subject: [], menu: [E] }]);
answer = () => ({ path: 'plain', aliasOf: null, title: 'T', lead: null, parts: [], fileKeys: null });
await s.loadPage('plain');
await s.saveParts('plain', [draft('p1', C)]);
check('an open page tells nothing: the service reads it itself', globalThis.sent.pop(), ['page-parts', undefined]);

/* -- In the phone app a document opens in another program: its address is asked for at the tap -- */
await writeFile(join(work, 'phone.ts'), `export * from '${app}pages/fileKeys';`);
await build({
  entryPoints: [join(work, 'phone.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(work, 'phone.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: 'https://service.example' }) }, logLevel: 'error',
  plugins: [{ name: 'phone', setup: (b) => { b.onLoad({ filter: /core[\\/]platform\.ts$/ }, () => ({ contents: 'export const native = true; export const vault = {};', loader: 'ts' })); } }]
});
const heard = {};
globalThis.Element = class {};
globalThis.document = { querySelectorAll: () => [], addEventListener: (name, run) => { heard[name] = run; }, visibilityState: 'visible' };
globalThis.window = { setInterval: () => 0, addEventListener: (name, run) => { heard[name] = run; } };
const phone = await import(pathToFileURL(join(work, 'phone.mjs')).href);
const link = new class extends globalThis.Element {
  href = `${base}/page-image/${A}?k=here`; opened = [];
  closest() { return this; } getAttribute() { return this.href; } setAttribute(_, to) { this.href = to; }
  click() { const e = { type: 'click', target: this, stopped: false, preventDefault() { this.stopped = true; }, stopPropagation() {} }; heard.click(e); if (!e.stopped) this.opened.push(this.href); }
}();
answer = () => ({ key: 'o7.short' });
link.click();
check('the tap waits for the address', link.opened, []);
await new Promise((done) => setTimeout(done, 20));
check('… and then opens once, with the key of a few minutes', [link.opened, asked.at(-1)], [[`${base}/page-image/${A}?k=o7.short`], `${base}/page-image/${A}/outside`]);
answer = () => ({ status: 404, body: {} });
link.opened = []; link.href = `${base}/page-image/${A}`;
link.click();
await new Promise((done) => setTimeout(done, 20));
check('an older service, or nobody signed in: it opens as before', link.opened, [`${base}/page-image/${A}`]);

/* A device that slept with the page in front: nothing became visible, only the window came back. */
for (const [i, name] of ['focus', 'pageshow', 'visibilitychange'].entries()) {
  const later = realNow() + (i + 1) * 30 * HOUR;
  let calls = 0;
  phone.rememberFileKeys({ [B]: key('slept') }, { name: 'slept', ask: async () => { calls += 1; return { [B]: key(`woke${i}`, Math.floor(later / (12 * HOUR)) + 1) }; } }, realNow());
  heard[name]();
  await new Promise((ready) => setTimeout(ready, 5));
  const early = calls;
  Date.now = () => later;
  heard[name]();
  await new Promise((ready) => setTimeout(ready, 5));
  check(`awake again, ${name}: new keys are asked for if the old ones ended, and the next use gets them`, [early, calls, keyIn(phone.fileUrl(B))], [0, 1, key(`woke${i}`, Math.floor(later / (12 * HOUR)) + 1)]);
  Date.now = realNow;
}

await rm(work, { recursive: true, force: true });
console.log(`page files: ${done - failed}/${done} ok`);
process.exit(failed === 0 ? 0 : 1);
