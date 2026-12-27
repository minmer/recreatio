/**
 * The sealed copy of a library in pieces and the reading of a very large answer (`src/app/library/keptRows.ts`): node scripts/app-kept-rows-check.mjs
 * The device's store is a map in memory; a write can be made to fail or the "page" to die at a chosen moment.
 */
import { build } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const app = join(fileURLToPath(new URL('.', import.meta.url)), '../src/app').replace(/\\/g, '/');
const work = mkdtempSync(join(tmpdir(), 'kept-rows-'));
let passed = 0; const fails = [];
const ok = (yes, what, more) => { if (yes) passed += 1; else { fails.push(what); console.log('FAIL', what, more === undefined ? '' : JSON.stringify(more).slice(0, 400)); } };

const disk = new Map();
let putsLeft = Infinity, dies = false;
globalThis.__idb = {
  get: async (k) => (disk.has(k) ? structuredClone(disk.get(k)) : null),
  put: async (k, v) => { if (putsLeft <= 0) { if (dies) return new Promise(() => undefined); return false; } putsLeft -= 1; disk.set(k, structuredClone(v)); return true; },
  del: async (k) => { disk.delete(k); },
  keys: async (p) => [...disk.keys()].filter((k) => k.startsWith(p))
};
writeFileSync(join(work, 'idb.ts'), `const i = (globalThis as any).__idb;
export const idbGet = (_s: string, k: string) => i.get(k); export const idbPut = (_s: string, k: string, v: unknown) => i.put(k, v);
export const idbDelete = (_s: string, k: string) => i.del(k); export const idbKeys = (_s: string, p = '') => i.keys(p);`);
await build({
  entryPoints: [`${app}/library/keptRows.ts`], outfile: join(work, 'm.mjs'), bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
  plugins: [{ name: 'idb', setup(b) { b.onResolve({ filter: /core\/idb$/ }, () => ({ path: join(work, 'idb.ts') })); } }]
});
const m = await import(pathToFileURL(join(work, 'm.mjs')).href);

const rows = (n, mark = 'a') => Array.from({ length: n }, (_, i) => ({ entryId: `${mark}-${i}`, kind: i % 7 === 0 ? 'card' : 'question', version: i, epoch: 1, sealed: i % 50 === 0 ? null : 'x'.repeat(600 + (i % 40) * 10), deletedAt: null, updatedAt: '2026-12-27T10:00:00Z' }));
const readAll = async (key, scope = null) => {
  const got = [], parts = [];
  const r = await m.readRows(key, (h) => (h.scope ?? null) === scope, async (some, done, total) => { parts.push([done, total]); got.push(...some); });
  return { r, got, parts };
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const pieces = () => [...disk.keys()].filter((k) => k.startsWith('rows|'));

const K = 'entries:L1', first = rows(3000);
ok(await m.keepRows(K, { since: 's1' }, first), 'kept');
let x = await readAll(K);
ok(same(x.got, first) && x.r.since === 's1' && x.r.old === false, 'every row comes back, in order', [x.got.length, x.r]);
ok(x.parts.length > 3 && x.parts[0][0] === 0 && x.parts.every((p) => p[1] === 3000) && x.parts[1][0] > 0, 'in pieces, counted', x.parts);
ok([...disk.entries()].every(([k, v]) => !k.startsWith('rows|') || (typeof v === 'string' && v.length < 900_000)), 'no piece is large');
ok((await readAll(K, 'part-1')).r === 'none' && (await readAll('entries:L2')).r === 'none', 'another part or library: none');

const second = rows(1200, 'b');
await m.keepRows(K, { since: 's2' }, second);
x = await readAll(K);
ok(same(x.got, second) && x.r.since === 's2' && pieces().length === disk.get(K).pieces, 'a newer copy replaces the older and leaves nothing behind', pieces());

putsLeft = 2;
ok(await m.keepRows(K, { since: 's3' }, first) === false, 'no room');
putsLeft = Infinity;
x = await readAll(K);
ok(same(x.got, second) && x.r.since === 's2' && pieces().length === disk.get(K).pieces, 'no room: the copy before stays, no loose pieces');
let left = 2;
ok(await m.keepRows(K, { since: 's3' }, first, () => (left -= 1) >= 0) === false && same((await readAll(K)).got, second) && pieces().length === disk.get(K).pieces, 'signed out meanwhile: nothing more is written');

/* The page dies while it writes (its lock never ends: another key). */
const D = 'entries:dies';
await m.keepRows(D, { since: 'd1' }, second);
const heads = structuredClone(disk.get(D));
putsLeft = 2; dies = true;
void m.keepRows(D, { since: 'd2' }, first);
await new Promise((go) => { setTimeout(go, 50); });
putsLeft = Infinity; dies = false;
ok(same(disk.get(D), heads) && [...disk.keys()].filter((k) => k.startsWith(`rows|${D}|${heads.made}|`)).length === heads.pieces, 'a page that dies while writing leaves the copy before whole');
const D2 = 'entries:dies2';
for (const [k, v] of [...disk]) if (k === D) disk.set(D2, v); else if (k.startsWith(`rows|${D}|`)) disk.set(k.replace(D, D2), v);
ok(same((await readAll(D2)).got, second), 'and the next page reads it');
await m.keepRows(D2, { since: 'd3' }, second);
ok([...disk.keys()].filter((k) => k.startsWith(`rows|${D2}|`)).length === disk.get(D2).pieces, 'and tidies the loose pieces with its next copy');

/* The form before. */
const O = 'entries:old';
disk.set(O, { v: 1, since: 'o1', rows: second, scope: 'p' });
x = await readAll(O, 'p');
ok(same(x.got, second) && x.r.old === true && x.r.since === 'o1' && (await readAll(O)).r === 'none', 'the copy in one record is still read');
await m.keepRows(O, { since: 'o2', scope: 'p' }, second);
x = await readAll(O, 'p');
ok(x.r.old === false && same(x.got, second), 'and becomes pieces');

/* Damage. */
disk.delete(pieces().find((k) => k.startsWith(`rows|${O}|`) && k.endsWith('|1')));
x = await readAll(O, 'p');
ok(x.r === 'none' && x.got.length === 0, 'a missing piece: nothing is taken', x.r);
await m.keepRows(O, { since: 'o3' }, second);
disk.set(pieces().find((k) => k.startsWith(`rows|${O}|`) && k.endsWith('|1')), '[{"entr');
ok((await readAll(O)).r === 'broken', 'half a piece: broken');
for (const bad of [{ v: 1 }, { v: 2, made: 'x' }, 'text', 7, { v: 9, rows: [] }]) { disk.set('entries:bad', bad); ok((await readAll('entries:bad')).r === 'none', 'something else under the key: none', bad); }

await m.dropRows(K);
ok(!disk.has(K) && !pieces().some((k) => k.startsWith(`rows|${K}|`)) && disk.has(D2), 'dropped with its pieces, the others stay');
await m.keepRows('entries:none', { since: 'e' }, []);
x = await readAll('entries:none');
ok(x.r.since === 'e' && x.got.length === 0, 'an empty library has a copy, too');

/* Written and read at the same moment: always one whole copy. */
const R = 'entries:race', sets = [rows(1500, 'r0'), rows(1700, 'r1'), rows(1600, 'r2')];
await m.keepRows(R, { since: '0' }, sets[0]);
const all = await Promise.all([m.keepRows(R, { since: '1' }, sets[1]), readAll(R), m.keepRows(R, { since: '2' }, sets[2]), readAll(R)]);
ok([all[1], all[3]].every((one) => one.r !== 'none' && one.r !== 'broken' && same(one.got, sets[Number(one.r.since)])), 'written and read at the same moment: always one whole copy');

/* The service's answer. */
const tricky = rows(4000, 'q').map((r, i) => (i % 9 === 0 ? { ...r, sealed: `${r.sealed}},{"entryId":"no","x\\` } : r));
const answer = JSON.stringify({ now: 'n1', entries: tricky });
const read = await m.readRowsText(answer);
ok(read.now === 'n1' && same(read.entries, tricky) && answer.length > 800_000, 'a very large answer read in pieces is the same answer', read.entries?.length);
for (const [what, body] of [['small', { now: 'n', entries: rows(3) }], ['empty', { now: 'n', entries: [] }], ['more fields before', { now: 'n', hint: 'h', entries: rows(3000) }]]) ok(same(await m.readRowsText(JSON.stringify(body)), body), `answer: ${what}`);
const after = { now: 'n', entries: rows(3000), later: { a: [1] } };
ok(same(await m.readRowsText(JSON.stringify(after)), after), 'an answer that goes on after the rows is read in one go');
let threw = false; try { await m.readRowsText(answer.slice(0, -40)); } catch { threw = true; }
ok(threw, 'a cut answer is an error, as before');
{ const t0 = performance.now(); JSON.parse(answer); const whole = performance.now() - t0; console.log(`whole ${whole.toFixed(1)} ms for ${(answer.length / 1e6).toFixed(1)} MB`); }

rmSync(work, { recursive: true, force: true });
console.log(`${passed} passed, ${fails.length} failed`);
process.exit(fails.length > 0 ? 1 : 0);
