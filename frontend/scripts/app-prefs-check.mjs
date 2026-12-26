/**
 * 2026-12-26 — WHAT AN ACCOUNT REMEMBERS, ON TWO DEVICES (core/prefs.ts, phone/lines.ts, phone/numberGroups.ts), without a service.
 *
 *   1. A tab that was open for hours does not overwrite what the phone chose meanwhile — also in the very same change.
 *   2. Two devices choose a number for two different conversations: both stay. Old rules (one text) still count.
 *   3. A choice that did not arrive (no network) goes out later. A state too big for the service loses old „recent" lists, no choice.
 *   4. A rule for „slot 1" still counts when the SIM names its number later.
 *   5. The groups of a number: forms by their group, memberships over the connected person, contact groups; each name once.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-prefs-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const common = {
  bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', logLevel: 'error', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  loader: { '.css': 'empty', '.svg': 'text', '.png': 'empty', '.woff2': 'empty' }
};

/* The pure parts first: they expect no window at all. */
await writeFile(join(workspace, 'entry.ts'), `
export { joinRules, findLine, chooseLine, rulesSettled } from '${app}phone/lines';
export { groupTable } from '${app}phone/numberGroups';
`);
const out = join(workspace, 'bundle.mjs');
await build({ ...common, entryPoints: [join(workspace, 'entry.ts')], outfile: out });
const m = await import(pathToFileURL(out).href);

/* The service: one envelope per account. `down`: no answer. */
const service = globalThis.__service = { sealed: null, down: false, posts: 0, keepalive: [] };
const stubs = {
  './copies': 'export const callFrom = async (from, path) => { if (from === "kept") throw new Error("not kept"); return globalThis.__get(); }; export const wasCopy = () => false;',
  './crypto': 'export const aad = () => ""; export const Field = {}; export const fromBase64Url = (x) => x; export const toBase64Url = (x) => x; export const openText = async (k, a, x) => x; export const sealText = async (k, a, x) => x;',
  './reach': 'export const reachable = () => true; export const onReach = () => () => undefined;',
  './ringOf': 'export const keysFor = async () => ({ ring: { keyOf: () => new Uint8Array(32) }, graph: { personRoleId: "p" } });',
  './session': 'const who = { accountId: "a" }; export const whoNow = () => who; export const whoIsThere = async () => who; export const call = async (path, o) => globalThis.__post(o);'
};
globalThis.__get = async () => { if (service.down) throw new Error('down'); return { stateSealed: service.sealed }; };
globalThis.__post = async (o) => {
  if (service.down) throw new Error('down');
  const { stateSealed } = JSON.parse(o.body);
  if (new TextEncoder().encode(stateSealed).length > 64 * 1024) throw new Error('too big');
  service.sealed = stateSealed;
  service.posts++;
  service.keepalive.push(o.keepalive === true);
};
globalThis.window = globalThis;
const heard = [];
globalThis.document = { visibilityState: 'visible', addEventListener: (_, f) => heard.push(f) };
globalThis.addEventListener ??= () => undefined;

const prefsOut = join(workspace, 'prefs.mjs');
await build({
  ...common, entryPoints: [`${app}core/prefs.ts`], outfile: prefsOut,
  plugins: [{ name: 'stubs', setup(b) {
    b.onResolve({ filter: /^\.\// }, (a) => (stubs[a.path] === undefined ? undefined : { path: a.path, namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: stubs[a.path], loader: 'js' }));
  } }]
});
let n = 0;
const device = async () => { const one = await import(`${pathToFileURL(prefsOut).href}?${n++}`); await one.remembered('x', ''); return one; };
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
/* Everything goes out a second after the last change. */
const settle = () => wait(1150);
const values = () => JSON.parse(service.sealed).values;
const realNow = Date.now;
const later = (ms) => { const before = Date.now; Date.now = () => before() + ms; };
const ok = (what) => console.log(`  ok  ${what}`);

/* 1 */
service.sealed = JSON.stringify({ v: 1, recent: {}, values: { 'sms.line:+48600100200': '+48111', 'calendar.view': 'week' } });
const browser = await device();
const phone = await device();
phone.setValue('sms.line:+48600100200', '+48222');
phone.setValue('calendar.view', 'month');
await settle();
assert.equal(values()['sms.line:+48600100200'], '+48222');
later(3 * 3_600_000);
browser.touch('areas', 'one');
await settle();
assert.equal(values()['sms.line:+48600100200'], '+48222', 'the number chosen on the phone stays, though the tab is hours old');
assert.equal(values()['calendar.view'], 'month');
assert.deepEqual(JSON.parse(service.sealed).recent.areas, ['one']);
assert.equal(await browser.remembered('sms.line:+48600100200', ''), '+48222', 'and the tab shows it');
assert.equal(await browser.remembered('calendar.view', ''), 'week', 'a view does not jump under the hands');
ok('an old tab takes nothing away');

/* 2 */
browser.setValue('sms.line:+48600100201', '+48111');
phone.setValue('sms.line:+48600100202', '+48222');
/* In the very same second the second envelope wins whole — the first device sees that and sends again. */
await wait(5500);
assert.equal(values()['sms.line:+48600100201'], '+48111');
assert.equal(values()['sms.line:+48600100202'], '+48222');
later(120_000);
for (const f of heard) f();
await wait(50);
assert.equal(await phone.remembered('sms.line:+48600100201', ''), '+48111', 'coming back shows what the other device chose');
assert.equal(await browser.remembered('sms.line:+48600100202', ''), '+48222');
ok('two devices, two conversations');

/* 3 */
service.down = true;
phone.setValue('sms.line:+48600100203', '+48333');
await settle();
assert.equal(values()['sms.line:+48600100203'], undefined);
service.down = false;
for (const f of heard) f();
await settle();
assert.equal(values()['sms.line:+48600100203'], '+48333', 'sent when the service is there again');
for (let s = 0; s < 60; s++) for (let i = 0; i < 40; i++) phone.touch(`scope${s}`, `${s}-${i}-0123456789012345678901234567890123456789`);
phone.setValue('sms.line:+48600100204', '+48444');
await settle();
assert.equal(values()['sms.line:+48600100204'], '+48444', 'a state too big for the service still keeps the choice');
assert.equal(values()['sms.line:+48600100203'], '+48333');
assert.ok(service.keepalive.includes(true));
ok('what did not arrive goes out later; too big loses no choice');
Date.now = realNow;

/* 4, 5 */
assert.deepEqual(m.joinRules({ a: '1', b: '2' }, { b: '3', a: '' }), { b: '3' }, 'the single choice before the old text; empty means none');
const sims = [{ subId: 1, slot: 0, name: 'A', number: '+48600000001' }, { subId: 2, slot: 1, name: 'B', number: '+48600000002' }];
assert.equal(m.findLine(sims, 'sim:1').subId, 2, 'chosen before the SIM named its number');
assert.equal(m.findLine(sims, '+48600000001').subId, 1);
assert.equal(m.findLine(sims, '+48600000009'), null);
assert.equal(m.rulesSettled(null, true, {}, new Map()), false);
assert.equal(m.rulesSettled({}, true, { Choir: '1' }, new Map()), false, 'a rule for a group waits for the contacts');
assert.equal(m.rulesSettled({}, true, {}, new Map()), true);
ok('a rule finds its SIM');

const table = m.groupTable({
  contacts: [{ id: 'c1', phones: [{ number: '600 100 200' }], groups: ['Choir', 'Parents'] }],
  entries: [
    { ref: { kind: 'seat', id: 's1' }, phones: [{ key: '+48600100200', label: null }], formId: 'sub', form: 'Extra' },
    { ref: null, phones: [{ key: '+48600100201', label: null }], formId: 'alone', form: 'Trip' }
  ],
  modules: [{ moduleId: 'main', name: 'Confirmation 2027', extendsId: null, groupId: 'g' }, { moduleId: 'sub', name: 'Extra', extendsId: 'main', groupId: null }, { moduleId: 'alone', name: 'Trip', extendsId: null, groupId: null }],
  folders: [{ groupId: 'g', name: 'Confirmation' }],
  people: [{ refs: [{ kind: 'contact', id: 'c1' }, { kind: 'person', id: 'p1' }], from: [{ kind: 'contact' }, { kind: 'member', group: 'Leaders', areaId: 'a1' }, { kind: 'member', group: 'choir', areaId: 'a2' }] }]
});
assert.deepEqual(table['+48600100200'].map((g) => g.name), ['Confirmation', 'Leaders', 'choir', 'Parents']);
assert.match(table['+48600100200'][0].href, /folder/);
assert.deepEqual(table['+48600100201'].map((g) => g.name), ['Trip']);
ok('the groups of a number');

await rm(workspace, { recursive: true, force: true });
console.log('app-prefs-check: all good');
process.exit(0);
