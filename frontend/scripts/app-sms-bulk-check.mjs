/**
 * 2026-12-26 — SMS TO MANY, NEW CONTACTS, CONNECTED ENTRIES, THE PLACE IN THE LIST: the pure parts, without a phone.
 *
 *   1. Which numbers (forms/smsKinds.ts): kinds by question; the same number under two questions stays reachable.
 *   2. When: how long it takes at least; does something go out at night.
 *   3. The state of a bulk message (phone/outgoingState.ts): nothing is counted twice or lost.
 *   4. New contacts of the phone (phone/phoneBook.ts): new → in, changed → completed, deleted here → stays out; a failure
 *      keeps the old note.
 *   5. Form entries of a number (phone/Connections.tsx), whatever the way it is written.
 *   6. The row the list returns to (phone/listPlace.ts).
 *
 * The sending itself is Android code: BatchPlanTest.java.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-sms-bulk-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export { phoneKinds, chosenPhones, readOff, endOf, atNight, SPREADS } from '${app}forms/smsKinds';
export { tallyOf, tallyText } from '${app}phone/outgoingState';
export { planBook } from '${app}phone/phoneBook';
export { entriesWith } from '${app}phone/Connections';
export { anchorOf } from '${app}phone/listPlace';
`);
const out = join(workspace, 'bundle.mjs');
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', outfile: out, logLevel: 'error',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  loader: { '.css': 'empty', '.svg': 'text', '.png': 'empty', '.woff2': 'empty' }
});
const m = await import(pathToFileURL(out).href);
const ok = (what) => console.log(`  ok  ${what}`);

/* 1 */
const fields = [{ fieldId: 'mum', kind: 'phone', label: 'Mother' }, { fieldId: 'kid', kind: 'phone', label: 'Participant' }, { fieldId: 'born', kind: 'line', label: 'Born' }];
const row = (...pairs) => ({ s: {}, name: 'x', phones: [], states: [], values: new Map(pairs) });
const rows = [row(['mum', '600 100 200'], ['kid', '600 100 200']), row(['mum', '600 100 201']), row(['born', '600100299'], ['gone', '600 100 202']), row()];
assert.deepEqual(m.phoneKinds(rows, fields), [{ id: 'mum', label: 'Mother', count: 2 }, { id: 'kid', label: 'Participant', count: 1 }, { id: '', label: null, count: 1 }]);
const dials = (r, off) => m.chosenPhones(r, new Set(off), fields).map((p) => p.dial.slice(-9));
assert.deepEqual(dials(rows[0], []), ['600100200'], 'once, though under two questions');
assert.deepEqual(dials(rows[0], ['mum']), ['600100200'], 'still there under the other question');
assert.deepEqual(dials(rows[0], ['mum', 'kid']), []);
assert.deepEqual(dials(rows[1], ['mum']), []);
assert.deepEqual(dials(rows[2], ['']), [], 'a number of a question that is gone can be left out');
assert.equal(m.readOff('not json').size, 0);
ok('which numbers: by question, each once, none lost');

/* 2 */
const hour = 3_600_000;
assert.equal(m.endOf(0, 60, 80, 1), hour);
assert.ok(m.endOf(0, 30, 400, 1) > hour, '400 messages do not fit into half an hour');
assert.ok(m.endOf(0, 0, 10, 3) > m.endOf(0, 0, 10, 1), 'long messages take longer');
const at = (h) => new Date(2027, 0, 5, h, 0).getTime();
assert.equal(m.atNight(at(10), at(12)), false);
assert.equal(m.atNight(at(20), at(22)), true);
assert.equal(m.atNight(at(20), at(20)), false);
assert.equal(m.atNight(at(19), at(19) + 14 * hour), true, 'over a whole night');
ok('when: the end is honest, the night is noticed');

/* 3 */
const counts = { waiting: 3, sending: 1, sent: 10, delivered: 20, undelivered: 1, failed: 2, unsure: 1, manual: 1, cancelled: 4 };
const x = m.tallyOf({ total: 43, counts });
assert.equal(x.ahead + x.sent + x.bad + x.unsure + x.manual + x.cancelled, 43, 'everyone is in exactly one group');
assert.match(m.tallyText(x), /30 of 43 sent.*20 delivered.*3 not sent.*1 unclear/);
assert.equal(m.tallyText(m.tallyOf({ total: 2, counts: { sent: 2 } })), '2 of 2 sent');
ok('the state of a bulk message adds up');

/* 4 */
const person = (key, name, number) => ({ lookupKey: key, name, given: null, family: null, org: null, title: null, phones: [{ number, label: null }], emails: [], note: null, birthday: null, groups: [] });
const anna = person('raw:1,raw:2', 'Anna', '600100200');
const jan = person('raw:3', 'Jan', '600100201');
const first = m.planBook([anna, jan], null, () => []);
assert.equal(first.fresh.length, 2);
const again = m.planBook([jan, anna], first.next, () => { throw new Error('not asked'); });
assert.equal(again.some, false, 'nothing new: recreatio is not even asked');
const eva = person('raw:4', 'Eva', '600100202');
const third = m.planBook([anna, jan, eva], first.next, () => []);
assert.deepEqual(third.fresh.map((c) => c.name), ['Eva']);
const moved = m.planBook([person('raw:1,raw:2', 'Anna', '600100299'), person('raw:3', 'Jan', '600100298')], first.next, () => [{ source: { kind: 'phone', key: 'raw:2' } }]);
assert.equal(moved.fresh.length, 0);
assert.deepEqual((await moved.changed()).map((c) => c.name), ['Anna'], 'Jan was deleted in recreatio and stays out');
assert.doesNotMatch(JSON.stringify(first.next), /Anna|600100/, 'no names and no numbers in the note');
ok('new contacts of the phone: new in, changed completed, deleted stays deleted');

/* 5 */
const entry = (id, when, ...phones) => ({ registrationId: id, at: when, phones: phones.map((key) => ({ key, label: null })) });
const all = [entry('a', '2026-01-01', '+48600100200'), entry('b', '2026-05-01', '+48600100200', '+48600100201'), entry('c', '2026-06-01', '+48600100203')];
assert.deepEqual(m.entriesWith(all, '600 100 200').map((e) => e.registrationId), ['b', 'a']);
assert.deepEqual(m.entriesWith(all, '0048 600-100-203').map((e) => e.registrationId), ['c']);
assert.deepEqual(m.entriesWith(all, ''), []);
ok('form entries of a number, newest first');

/* 6 */
const seen = [{ key: 'p', top: 10 }, { key: 'q', top: 80 }, { key: 'r', top: 150 }];
assert.equal(m.anchorOf(seen, 'p', () => true).key, 'q', 'not the opened row: it moves to the top after sending');
assert.equal(m.anchorOf(seen, 'q', (k) => k !== 'p').key, 'r');
assert.equal(m.anchorOf(seen, 'q', (k) => k === 'q').key, 'q');
assert.equal(m.anchorOf(seen, 'q', () => false), null);
ok('the list returns to a row that stayed');

await rm(workspace, { recursive: true, force: true });
console.log('all passed');
process.exit(0); // a module of the app keeps a timer running
