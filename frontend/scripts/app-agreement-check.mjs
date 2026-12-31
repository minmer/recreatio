/**
 * AGREEING BEFORE WRITING (`src/app/agreement/`):
 *   1. every changing request of the service stands in exactly one of the two lists of `writing.ts`, and no line of them is dead — a new
 *      route is a decision somebody has to make;
 *   2. every changing request that goes past `call()` (a file with its progress) asks at the same place, or is named here with its reason;
 *   3. who is asked and who is not: account, place, link, stranger, an older service, before the migration, no network, work in the
 *      background; "not now"; two requests at once; a new version; another account in the same tab;
 *   4. the days of the versions.
 *
 *   node scripts/app-agreement-check.mjs
 */
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { useLocale } from './i18n-node.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const ok = (what) => console.log(`  ok  ${what}`);
await useLocale('en');

/* A second version that is invented: announced on 10 January, in force on 1 September 2027. */
const VERSIONS = [{ version: 1, from: '2027-01-01' }, { version: 2, from: '2027-09-01', announced: '2027-01-10' }];

const made = await build({
  stdin: { contents: `
    export * as writing from './src/app/agreement/writing';
    export * as terms from './src/app/agreement/terms';
    export { startAgreement } from './src/app/agreement/start';
    export { call, beforeWriting, withoutAsking } from './src/app/core/session';
    export { asLane } from './src/app/core/lanes';
  `, resolveDir: ROOT, loader: 'ts' },
  bundle: true, write: false, format: 'esm', platform: 'neutral', mainFields: ['module', 'main'], jsx: 'automatic', logLevel: 'silent',
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' },
  loader: { '.css': 'empty', '.svg': 'dataurl' },
  plugins: [{ name: 'stand-ins', setup(b) {
    b.onLoad({ filter: /agreement[\\/]terms\.json$/ }, () => ({ contents: JSON.stringify({ versions: VERSIONS }), loader: 'json' }));
    b.onLoad({ filter: /agreement[\\/]AgreeDialog\.tsx$/ }, () => ({ contents: 'export const askToAgree = (again) => globalThis.__dialog(again);', loader: 'js' }));
  } }]
});

/* -- 1. ------------------------------------------------------------------------------------------------------------- */
const files = (dir, want) => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && want.test(f.name)).map((f) => join(f.parentPath, f.name)).filter((f) => !/[\\/](obj|bin|node_modules)[\\/]/.test(f));

const routes = new Set();
for (const file of files(join(ROOT, '../backend/Api'), /\.cs$/)) {
  for (const [, verb, path] of readFileSync(file, 'utf8').matchAll(/\.Map(Post|Put|Patch|Delete)\(\s*\$?"([^"]+)"/g)) {
    routes.add(`${verb.toUpperCase()} ${path.replace(/\{\*[^}]*\}/g, '**').replace(/\{[^}]*\}/g, '*')}`);
  }
}

globalThis.window = globalThis;
const heard = {};
globalThis.addEventListener = (kind, run) => { (heard[kind] ??= []).push(run); };
globalThis.removeEventListener = () => undefined;
globalThis.dispatchEvent = () => true;
globalThis.document = { hidden: false, documentElement: { dataset: {}, lang: 'en', style: {} }, addEventListener() {}, removeEventListener() {}, cookie: '', querySelector: () => null, getElementById: () => null, createElement: () => ({ style: {}, relList: { supports: () => false } }) };
const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
globalThis.localStorage = store();
globalThis.sessionStorage = store();
globalThis.location = { hash: '', hostname: 'recreatio.pl', origin: 'https://recreatio.pl', pathname: '/', protocol: 'https:', search: '', href: 'https://recreatio.pl/' };

const load = async (n) => import(`data:text/javascript;base64,${Buffer.from(`${made.outputFiles[0].text}\n//${n}`).toString('base64')}`);
let app = await load(0);
const { WRITING, QUIET, matches, isWriting } = app.writing;

console.log('1. every changing request is in one list');
const quiet = QUIET.flatMap(([, patterns]) => patterns);
/** Requests as the app writes them: a route with an example in place of each part. */
const example = (route) => { const at = route.indexOf(' '); return [route.slice(0, at), route.slice(at + 1).replace('/**', '/one/two').replaceAll('*', 'x1')]; };
/** What is named wins over `*`: a pattern that is the route itself counts before one that only fits. */
const inList = (list, route) => list.includes(route) || (!WRITING.includes(route) && !quiet.includes(route) && list.some((p) => matches(p, ...example(route))));
const unplaced = (all) => [...all].filter((r) => { const w = inList(WRITING, r), q = inList(quiet, r); return w === q; });
assert.deepEqual(unplaced(routes), [], 'in no list, or in both: decide in agreement/writing.ts');
assert.deepEqual([...WRITING, ...quiet].filter((p) => ![...routes].some((r) => r === p || matches(p, ...example(r)))), [], 'no route answers to these lines');
assert.equal(new Set([...WRITING, ...quiet]).size, WRITING.length + quiet.length, 'a line stands twice');
const wrong = [...routes].filter((r) => isWriting(...example(r)) !== inList(WRITING, r));
assert.deepEqual(wrong, [], 'isWriting says something else than the list');
assert.deepEqual(unplaced(['POST /workspace/a-new-thing']), ['POST /workspace/a-new-thing'], 'the check sees a new route');
assert.ok(isWriting('post', '/workspace/chat/1/messages?x=1') && !isWriting('GET', '/workspace/chat/1/messages') && !isWriting('POST', '/report'));
ok(`${routes.size} routes: ${[...routes].filter((r) => inList(WRITING, r)).length} are writing, ${[...routes].filter((r) => inList(quiet, r)).length} are not`);

console.log('2. requests past call()');
const PAST = {
  'core/session.ts': 'the one place itself',
  'preview/previewFetch.ts': 'answers inside the preview, nothing leaves',
  'aiAccess/AiUpload.tsx': 'a file for an assistant of one\'s own (quiet in writing.ts)',
  'cogita/worldmap/wmTelemetry.ts': 'measurements (quiet)',
  'pages/pageFileSeal.ts': 'a file that pageImages.ts has asked about, or one that stands there and is only sealed'
};
const past = files(join(ROOT, 'src/app'), /\.tsx?$/).filter((f) => {
  const text = readFileSync(f, 'utf8');
  return /\.open\(\s*['"](POST|PUT|PATCH|DELETE)|new XMLHttpRequest/.test(text) || /\bfetch\((?:[^;]|\n){0,400}?method: *['"](POST|PUT|PATCH|DELETE)/.test(text);
});
for (const f of past) {
  const name = relative(join(ROOT, 'src/app'), f).split(sep).join('/');
  assert.ok(PAST[name] !== undefined || /await beforeWriting\(/.test(readFileSync(f, 'utf8')), `${name} sends by itself and does not ask first`);
}
ok(`${past.length} files send by themselves; each asks first or is named with its reason`);

/* A personal link of a blocked account writes nothing: the service keeps the same list for places (Seat.Blocked.cs), and a planned message sent now, and a name
   shown to a group: the person agreed to the terms when they entered it a moment before. */
const rests = [...readFileSync(join(ROOT, '../backend/Api/Forms/Seat.Blocked.cs'), 'utf8').matchAll(/"((?:POST|PUT|PATCH|DELETE) \/seat\/[^"]+)"/g)].map((m) => m[1].replace(/\{[^}]*\}/g, '*'));
assert.deepEqual([...rests].sort(), [...WRITING.filter((w) => w.includes(' /seat/')), 'POST /seat/*/chat/*/scheduled/*/now', 'POST /seat/*/entry/*/shown'].sort(), 'what counts as writing with a personal link: writing.ts and Seat.Blocked.cs differ');
ok(`${rests.length} ways to write with a personal link rest while its account is blocked`);

/* Looking into one's notes or into the chat of a group makes the empty conversation: that is not writing, its first message is. */
const chat = readFileSync(join(ROOT, 'src/app/chat/chat.ts'), 'utf8');
for (const opens of ['startSeatChat', 'startAreaChat', 'startSelfChat']) {
  const body = chat.slice(chat.indexOf(`export async function ${opens}(`)).split('\n}')[0];
  assert.ok(body.includes('withoutAsking(() => createChat('), `${opens} asks for the terms before anybody has written`);
}
ok('opening an empty conversation does not ask');

/* -- 3. ------------------------------------------------------------------------------------------------------------- */
console.log('3. who is asked');
const RealDate = Date;
let shift = 0;
const setDay = (day) => { shift = RealDate.parse(`${day}T10:00:00`) - RealDate.now(); };
globalThis.Date = class extends RealDate { constructor(...a) { if (a.length === 0) super(RealDate.now() + shift); else super(...a); } static now() { return RealDate.now() + shift; } };

const later = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const press = async (kind = 'pointerdown', event = {}) => { await later(3); for (const run of heard[kind] ?? []) run(event); };

/** A fresh page with this service behind it. `holder` null: nobody. */
let pages = 0;
async function visit({ holder = 'account', ids = ['id-1'], agreed = [], day = '2027-03-01', agreement = 'ok', answer = async () => true, keep = false, touched = true } = {}) {
  if (!keep) { localStorage.clear(); sessionStorage.clear(); }
  for (const kind of Object.keys(heard)) delete heard[kind];
  setDay(day);
  document.hidden = false;
  const s = { sent: [], told: [], asked: [], offline: false, agreed: [...agreed], holder, ids, agreement, answer };
  globalThis.__dialog = (again) => { s.asked.push(again); return s.answer(); };
  globalThis.fetch = async (url, init = {}) => {
    const path = new URL(String(url), 'https://recreatio.pl').pathname.replace(/^\/api(?=\/)/, ''), method = init.method ?? 'GET';
    if (s.offline) throw new TypeError('Failed to fetch');
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    if (/\/agreement$/.test(path)) {
      if (s.agreement === 'hangs') { s.looked = (s.looked ?? 0) + 1; await new Promise((r) => { s.comes = r; }); }
      if (s.agreement === 'older') return json({ error: 'Nie ma takiego adresu.' }, 404);
      if (s.agreement === 'unready') return json({ ready: false });
      if (method === 'POST') {
        const body = JSON.parse(init.body);
        s.told.push({ path, ...body });
        if (s.holder !== 'link') s.agreed.push({ version: body.version, lang: body.lang, at: '2027-03-01T10:00:00Z' });
      } else s.looked = (s.looked ?? 0) + 1;
      return json({ ready: true, holder: s.holder, ids: s.holder === null ? [] : s.ids, agreed: s.holder === 'link' ? [] : s.agreed });
    }
    if (s.blocked) return json({ error: 'Nein.', verdict: s.blocked }, 403);
    if (method !== 'GET') s.sent.push(`${method} ${path}`);
    return json({ ok: true });
  };
  s.app = await load(++pages);
  s.app.startAgreement();
  if (touched) await press();
  s.write = (path = '/workspace/chat/c1/messages', method = 'POST') => s.app.call(path, { method, body: '{"text":"hello"}' });
  return s;
}
const refused = (p) => assert.rejects(p, (e) => { assert.equal(e.message, 'Nothing was sent: the terms of use have to be accepted first.'); return true; });

let s = await visit();
await s.app.call('/workspace/chats');
await s.write('/workspace/chat/c1/read');
await s.write('/report');
assert.deepEqual([s.asked.length, s.looked], [0, undefined], 'reading, a mark that something was read and a report ask nothing, not even the service');
await s.write();
assert.deepEqual([s.asked, s.told, s.sent.at(-1)], [[false], [{ path: '/agreement', version: 1, lang: 'en' }], 'POST /workspace/chat/c1/messages']);
await s.write();
await s.write('/workspace/page/a/b', 'PUT');
assert.equal(s.asked.length, 1, 'once');
ok('an account: once, before the first writing, and the request goes on by itself');

s = await visit({ agreed: [{ version: 1, lang: 'de', at: '2027-01-05T10:00:00Z' }] });
await s.write();
assert.deepEqual([s.asked.length, s.sent.length], [0, 1]);
ok('agreed on another device: not asked');

s = await visit({ holder: 'seat' });
await s.write('/seat/tok-1/chat/c1/messages');
assert.deepEqual([s.asked.length, s.told[0].path], [1, '/seat/tok-1/agreement']);
await s.write('/seat/tok-2/chat/c1/messages');
assert.equal(s.looked >= 2, true, 'another place is asked about by itself');
ok('a place without an account: kept with the place');

const verdict = /"(link-of-[a-z-]+)"/.exec(readFileSync(join(ROOT, '../backend/Api/Forms/Seat.Blocked.cs'), 'utf8'))?.[1];
assert.ok(verdict, 'the word the service answers with');
s.blocked = verdict;
await assert.rejects(s.write('/seat/tok-1/chat/c1/messages'), (e) => { assert.match(e.message, /^This link belongs to a blocked account/); return true; });
ok('a personal link of a blocked account: the refusal is said in the language of the app');

s = await visit({ holder: 'link' });
await s.write('/links/chat/c1/messages');
assert.deepEqual([s.asked.length, s.told.length], [1, 1]);
s = await visit({ holder: 'link', keep: true });
await s.write('/links/chat/c1/messages');
assert.deepEqual([s.asked.length, s.told.length, s.sent.length], [0, 0, 1], 'this browser remembers it');
s = await visit({ holder: 'link' });
await s.write('/links/chat/c1/messages');
assert.equal(s.asked.length, 1, 'another browser with the same link is another person');
ok('a link that may write: this browser remembers it, another person with the same link is asked');

for (const [what, how] of [['a stranger who sends a form', { holder: null }], ['an older service', { agreement: 'older' }], ['before the migration', { agreement: 'unready' }], ['before the first version holds', { day: '2026-12-31' }]]) {
  s = await visit(how);
  await s.write('/form/f1/submit');
  assert.deepEqual([s.asked.length, s.sent.length], [0, 1], what);
}
ok('a stranger, an older service, before the migration, before 1 January 2027: nobody is asked, the request goes');

s = await visit({ answer: async () => false });
await refused(s.write());
await refused(s.write());
await refused(s.write('/workspace/page/a', 'PUT'));
assert.deepEqual([s.asked.length, s.sent.length, s.told.length], [1, 0, 0], 'a page that saves by itself does not ask again and again');
await s.write('/workspace/chat/c1/read');
await press('input');
await refused(s.write());
assert.equal(s.asked.length, 1, 'typing on is no new press');
s.answer = async () => true;
await press();
await s.write();
assert.deepEqual([s.asked.length, s.sent.length], [2, 2]);
s = await visit({ answer: async () => false });
await refused(s.write());
s.answer = async () => true;
await press('keydown', { key: 'Enter' });
await press('keydown', { key: ' ' });
await press('click', { isTrusted: false });
await refused(s.write());
assert.equal(s.asked.length, 1, 'a new line, a key and a click made by the program are no press');
s.answer = async () => false;
for (const [n, kind, event] of [[2, 'click', { isTrusted: true }], [3, 'keydown', { key: 'Enter', defaultPrevented: true }], [4, 'submit', { isTrusted: true }]]) {
  await press(kind, event);
  shift += 8000;
  await refused(s.write());
  assert.equal(s.asked.length, n, `with the keyboard (${kind}), also when what is sent took eight seconds to seal`);
}
ok('"not now": nothing is sent, reading goes on, asked again only when somebody presses again');

s = await visit({ answer: async () => false });
await refused(s.write());
s.agreed.push({ version: 1, lang: 'en', at: '' });
await s.write();
assert.deepEqual([s.asked.length, s.sent.length], [1, 1], 'accepted in another tab: goes on without a question');
ok('"not now" in one tab, accepted in another');

s = await visit({ agreement: 'hangs' });
const from = performance.now();
await s.write();
const waited = performance.now() - from;
assert.ok(waited > 3500 && waited < 6000, `waited ${Math.round(waited)} ms`);
await s.write();
assert.ok(performance.now() - from - waited < 500, 'the next one does not wait again');
assert.deepEqual([s.asked.length, s.sent.length, s.looked], [0, 2, 1]);
s.agreement = 'ok';
s.comes();
await later(20);
await s.write();
assert.deepEqual([s.asked.length, s.sent.length], [1, 3], 'the answer came after all');
s = await visit({ answer: async () => { s.agreement = 'hangs'; return true; } });
await s.write();
assert.deepEqual([s.asked.length, s.sent.length], [1, 1], 'keeping the answer hangs: the writing goes on');
ok('the service does not answer: a writing waits four seconds, once');

let let1;
s = await visit({ answer: () => new Promise((r) => { let1 = r; }) });
const three = [s.write(), s.write('/workspace/tasks'), s.write('/workspace/page/a', 'PUT')];
await later(20);
assert.deepEqual([s.asked.length, s.sent.length], [1, 0], 'they wait together');
let1(true);
await Promise.all(three);
assert.deepEqual([s.asked.length, s.sent.length], [1, 3]);
ok('three requests at once: one question, then all three go');

s = await visit({ touched: false });
await s.write();
assert.equal(s.asked.length, 0, 'nobody has touched the page');
await press();
document.hidden = true;
await s.write();
document.hidden = false;
await s.app.asLane('auto', () => s.write());
await s.app.withoutAsking(() => s.write('/workspace/library/l1/entries/save'));
assert.deepEqual([s.asked.length, s.sent.length], [0, 4]);
await s.write();
assert.equal(s.asked.length, 1, 'the person is asked the next time they write');
ok('nobody there, a hidden page, work of the app itself: goes on without a question; the person is asked when they write');

s = await visit({ answer: async () => { s.offline = true; return true; } });
await assert.rejects(s.write(), (e) => !/terms of use/.test(e.message));
s.offline = false;
await s.write();
assert.deepEqual([s.asked.length, s.told.length, s.sent.length], [1, 0, 1], 'not asked a second time');
s = await visit({ keep: true });
await s.write();
await later(10);
assert.deepEqual([s.asked.length, s.told], [0, [{ path: '/agreement', version: 1, lang: 'en' }]], 'the service hears of it later');
s = await visit();
s.offline = true;
await assert.rejects(s.write());
assert.equal(s.asked.length, 0);
ok('no network: the request fails as always, what was agreed counts, the service hears of it later');

s = await visit({ day: '2027-08-31', agreed: [{ version: 1, lang: 'en', at: '' }] });
await s.write();
assert.equal(s.asked.length, 0, 'announced does not count yet');
s = await visit({ day: '2027-09-01', agreed: [{ version: 1, lang: 'en', at: '' }] });
await s.write();
assert.deepEqual([s.asked, s.told[0].version], [[true], 2]);
s = await visit({ day: '2027-09-02', agreed: [{ version: 1, lang: 'en', at: '' }, { version: 2, lang: 'en', at: '' }] });
await s.write();
assert.equal(s.asked.length, 0);
s = await visit({ day: '2027-09-01' });
await s.write();
assert.deepEqual(s.asked, [false], 'somebody new is not told that something has changed');
ok('a new version: asked once again from its day on, and told that the terms are new');

/* -- 4. ------------------------------------------------------------------------------------------------------------- */
console.log('4. the days');
const { holding, coming } = app.terms;
const at = (day) => { const d = new RealDate(`${day}T00:00:30`); return [holding(d)?.version ?? null, coming(d)?.version ?? null]; };
assert.deepEqual(['2026-12-31', '2027-01-01', '2027-01-09', '2027-01-10', '2027-08-31', '2027-09-01'].map(at), [[null, null], [1, null], [1, null], [1, 2], [1, 2], [2, null]]);
ok('a version is announced from its day, and holds from the first minute of its own day');
console.log('app-agreement-check: all right');
process.exit(0);
