/**
 * THE KEYS OF THE FILES OF A PAGE WITH LIMITED ACCESS (pages/fileKeys.ts): they come with the page, stand in the address of every picture,
 * are asked for anew before they end, and go when the account leaves. The service is played here; its side is `PageFileAccessChecks`.
 */
import { useLocale } from './i18n-node.mjs';
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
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
check('the page is asked with keys=1, seat and link', new URL(asked.at(-1)).search, '?keys=1&seats=seat&links=proof');
check('its key stands in the address of the picture', m.imageUrl(`page-image:${A}`), `${base}/page-image/${A}?k=${key('one')}`);
check('written in capitals: the same file', m.imageUrl(`page-image:${A.toUpperCase()}`).endsWith(`?k=${key('one')}`), true);
check('a card asks the same place', m.eventImageUrl(A), `${base}/page-image/${A}?k=${key('one')}`);
check('another file stays plain', m.imageUrl(`page-image:${B}`), `${base}/page-image/${B}`);
check('an address from elsewhere is left alone', m.imageUrl('https://example.org/a.png'), 'https://example.org/a.png');
check('the id in an address', [m.fileIdOf(m.fileUrl(A)), m.fileIdOf(`https://example.org/page-image/${A}`), m.fileIdOf(`${base}/page/x`)], [A, null, null]);
answer = () => ({ path: '', aliasOf: null, title: 'T', lead: null, parts: [], fileKeys: null });
await m.loadSite('club.example');
check('a domain of its own asks with keys=1, too', new URL(asked.at(-1)).searchParams.get('keys'), '1');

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
globalThis.window = { setInterval: () => 0 };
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

await rm(work, { recursive: true, force: true });
console.log(`page files: ${done - failed}/${done} ok`);
process.exit(failed === 0 ? 0 : 1);
