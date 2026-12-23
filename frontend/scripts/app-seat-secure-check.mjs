/**
 * 2026-12-23 — Phase 0 (P0.3, PEOPLE-AND-GROUPS.md §12.2): THE KEYS OF LINK SEATS, measured without browser or service.
 *
 *   1. The run (seats/seatSecure.ts `secureSeats`) against a fake service with fake keys: pass 1 fills only seats with
 *      just an area envelope (one write each), pass 2 compares both envelopes and records per seat. It is resumable
 *      from the service's state: a run that breaks off mid-way is finished by the next, nothing is written twice,
 *      nothing old is changed; unequal and unopenable seats are listed, never fixed; a repeated run records nothing new.
 *   2. The count "N of M secured" (secureCount) — also after step 7 empties an area envelope — and its plural words.
 *   3. officeSeatKey (seats/seat.ts) with real crypto: the intake envelope wins when both exist, the area envelope is
 *      the fallback, neither -> null; seatKeyMiss says "only the area's admin" when the area envelope was withheld.
 *   4. mayManageLink: an old service (no `admin`) leaves the buttons; `admin: false` hides them.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-seat-secure-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { secureSeats, secureCount, knownProblems } from '${app}seats/seatSecure';
export { officeSeatKey, seatKeyMiss, mayManageLink, seatAad } from '${app}seats/seat';
export { sameBytes } from '${app}forms/intake';
export { newWrapPair, wrapKey, seal, toBase64Url } from '${app}core/crypto';
export { tIn } from '${app}core/i18n';
`);

const out = join(workspace, 'bundle.mjs');
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', outfile: out, logLevel: 'error',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  loader: { '.css': 'empty' }
});

const ok = (what) => console.log(`  ok  ${what}`);
/* Ein BroadcastChannel hielte den Lauf offen (core/ zieht ihn mit) — wie in den anderen Prüfungen abschalten. */
const broadcastChannel = globalThis.BroadcastChannel;
globalThis.BroadcastChannel = undefined;

/* -- A fake service: envelopes are "A:<hex>" (area) and "I:<hex>" (intake); "A:broken" opens nothing. ----------- */
const hex = (bytes) => Buffer.from(bytes).toString('hex');
const key = (n) => new Uint8Array(32).fill(n);
const fromHex = (text) => new Uint8Array(Buffer.from(text, 'hex'));

function fakeService(rows, { refuse = new Set(), failAfterWrites = Infinity } = {}) {
  const seats = new Map(rows.map((r) => [r.seatId, { ...r }]));
  const original = new Map(rows.map((r) => [r.seatId, { ...r }]));
  const log = [];
  const calls = { writes: 0, writtenTo: [], records: 0, batches: [] };
  let clock = 0;
  let failAt = failAfterWrites;
  const state = () => {
    const newest = new Map();
    for (const one of log) newest.set(one.refId, one);
    return {
      equal: [...newest.values()].filter((x) => x.equal).map((x) => x.refId),
      unequal: [...newest.values()].filter((x) => !x.equal).map((x) => ({ refId: x.refId, note: x.note ?? null, at: String(x.at) }))
    };
  };
  const deps = {
    rows: async () => [...seats.values()].map((r) => ({ ...r })),
    state: async () => state(),
    openArea: async (row) => (row.seatKeyForArea === null || row.seatKeyForArea === 'A:broken' ? null : fromHex(row.seatKeyForArea.slice(2))),
    openIntake: async (_seatId, envelope) => (envelope.startsWith('I:') ? fromHex(envelope.slice(2)) : null),
    sealIntake: async (_seatId, seatKey) => `I:${hex(seatKey)}`,
    writeIntake: async (seatId, envelope) => {
      if (calls.writes >= failAt) { failAt = Infinity; throw new Error('the network went away'); }
      calls.writes += 1;
      const row = seats.get(seatId);
      if (refuse.has(seatId) || row.seatKeyForIntake !== null || row.seatKeyForArea === null) return false;
      row.seatKeyForIntake = envelope;
      calls.writtenTo.push(seatId);
      return true;
    },
    record: async (results) => {
      calls.records += results.length;
      calls.batches.push(results.length);
      for (const r of results) log.push({ ...r, at: ++clock });
    }
  };
  return { seats, original, log, calls, deps, state };
}

const rows = [
  { seatId: 'a', epoch: 1, seatKeyForArea: `A:${hex(key(1))}`, seatKeyForIntake: null },          // area only — fill, equal
  { seatId: 'b', epoch: 1, seatKeyForArea: `A:${hex(key(2))}`, seatKeyForIntake: null },          // area only — fill, equal
  { seatId: 'c', epoch: 1, seatKeyForArea: `A:${hex(key(3))}`, seatKeyForIntake: `I:${hex(key(3))}` }, // both, equal
  { seatId: 'd', epoch: 1, seatKeyForArea: `A:${hex(key(4))}`, seatKeyForIntake: `I:${hex(key(9))}` }, // both, differ
  { seatId: 'e', epoch: 1, seatKeyForArea: 'A:broken', seatKeyForIntake: null },                  // area does not open
  { seatId: 'f', epoch: 1, seatKeyForArea: null, seatKeyForIntake: `I:${hex(key(6))}` },          // self — never counted
  { seatId: 'g', epoch: 1, seatKeyForArea: `A:${hex(key(7))}`, seatKeyForIntake: null }           // the service refuses it
];

try {
  const m = await import(pathToFileURL(out).href);

  /* 1 — the run, broken off and resumed */
  const svc = fakeService(rows, { refuse: new Set(['g']), failAfterWrites: 1 });
  assert.deepEqual(m.secureCount(await svc.deps.rows(), svc.state()), { total: 6, secured: 0 }, 'before: 0 of 6 (the self seat does not count)');

  await assert.rejects(m.secureSeats(svc.deps, undefined, 2), /network/, 'a broken run throws');
  assert.deepEqual(svc.calls.writtenTo, ['a'], 'the broken run wrote one seat');
  ok('a run that breaks off leaves what it wrote');

  const steps = [];
  const done = await m.secureSeats(svc.deps, (d, c) => steps.push([d, c]), 2);
  assert.deepEqual(svc.calls.writtenTo, ['a', 'b'], 'the second run wrote only the seat still missing — nothing twice');
  assert.equal(svc.seats.get('c').seatKeyForIntake, `I:${hex(key(3))}`, 'an existing intake envelope is never rewritten');
  for (const [id, before] of svc.original) {
    assert.equal(svc.seats.get(id).seatKeyForArea, before.seatKeyForArea, `seat ${id}: the area envelope is unchanged`);
  }
  assert.equal(svc.seats.get('d').seatKeyForIntake, `I:${hex(key(9))}`, 'an unequal seat is not fixed');
  assert.equal(svc.seats.get('e').seatKeyForIntake, null, 'an unopenable seat gets nothing');
  ok('resumed from the service state: each missing seat written once, nothing old changed, nothing fixed');

  assert.deepEqual({ total: done.total, secured: done.secured }, { total: 6, secured: 3 }, 'after: 3 of 6');
  assert.deepEqual(done.problems.map((p) => `${p.seatId}:${p.note}`).sort(), ['d:differ', 'e:area', 'g:write'], 'the problems are listed');
  const st = svc.state();
  assert.deepEqual([...st.equal].sort(), ['a', 'b', 'c'], 'equal recorded for a, b, c');
  assert.deepEqual(st.unequal.map((u) => `${u.refId}:${u.note}`).sort(), ['d:differ', 'e:area', 'g:write'], 'unequal recorded with their reason');
  assert.ok(svc.calls.batches.every((n) => n <= 2), 'records go in batches of at most `batch`');
  assert.ok(steps.length > 0 && steps.every(([d, c], i) => d <= c && (i === 0 || d >= steps[i - 1][0])), 'progress only grows and never passes the count');
  assert.equal(steps.at(-1)[0], steps.at(-1)[1], 'progress ends at the count');
  ok(`3 of 6 secured; unequal (differ, area, write) listed; ${svc.calls.records} comparisons recorded`);

  const recordsBefore = svc.calls.records, writesBefore = svc.calls.writtenTo.length;
  const again = await m.secureSeats(svc.deps);
  assert.equal(svc.calls.writtenTo.length, writesBefore, 'a repeated run writes nothing');
  assert.equal(svc.calls.records, recordsBefore, 'a repeated run records nothing new (same reasons are not repeated)');
  assert.deepEqual({ total: again.total, secured: again.secured }, { total: 6, secured: 3 }, 'still 3 of 6');
  assert.deepEqual(m.knownProblems(await svc.deps.rows(), svc.state()).map((p) => p.seatId).sort(), ['d', 'e', 'g'], 'the list comes back from the service without a run');
  ok('a repeated run changes nothing and the problems still show without a run');

  /* 2 — after step 7 an emptied seat still counts as secured */
  svc.seats.get('a').seatKeyForArea = null;
  assert.deepEqual(m.secureCount(await svc.deps.rows(), svc.state()), { total: 6, secured: 3 }, 'an emptied, compared seat still counts');
  const plural = (lang, secured, count) => m.tIn(lang, 'seats.secure.secured', { secured, count });
  assert.equal(plural('en', 18, 23), '18 of 23 links secured');
  assert.equal(plural('en', 1, 1), '1 of 1 link secured');
  assert.equal(plural('pl', 18, 23), 'Zabezpieczono 18 z 23 linków');
  assert.equal(plural('pl', 0, 1), 'Zabezpieczono 0 z 1 linku');
  assert.equal(plural('de', 2, 3), '2 von 3 Links gesichert');
  ok('the count reads "18 of 23 links secured" (en/de/pl plurals)');

  /* 3 — officeSeatKey with real envelopes */
  const seatId = '0a1b2c3d-0000-4000-8000-000000000001';
  const seatKey = key(42), otherKey = key(43), areaKey = key(5);
  const pair = await m.newWrapPair();
  const label = m.seatAad(seatId);
  const viaArea = m.toBase64Url(await m.seal(areaKey, label, seatKey));
  const viaIntake = m.toBase64Url(await m.wrapKey(pair.publicKey, label, seatKey));
  const viaIntakeOther = m.toBase64Url(await m.wrapKey(pair.publicKey, label, otherKey));

  const both = { seatId, seatKeyForArea: viaArea, seatKeyForIntake: viaIntakeOther };
  assert.ok(m.sameBytes(await m.officeSeatKey(both, areaKey, pair.privateKey), otherKey), 'both: the intake envelope wins');
  assert.ok(m.sameBytes(await m.officeSeatKey(both, areaKey, null), seatKey), 'both, intake not held: the area envelope');
  assert.ok(m.sameBytes(await m.officeSeatKey({ seatId, seatKeyForArea: null, seatKeyForIntake: viaIntake }, null, pair.privateKey), seatKey), 'intake only');
  assert.equal(await m.officeSeatKey({ seatId, seatKeyForArea: null, seatKeyForIntake: viaIntake }, areaKey, null), null, 'intake only, not held: null');
  assert.equal(await m.officeSeatKey({ seatId, seatKeyForArea: viaArea, seatKeyForIntake: null }, key(6), null), null, 'a wrong area key: null, not a throw');
  ok('officeSeatKey: intake first, area as fallback, null when nothing opens');

  assert.equal(m.seatKeyMiss({ seatKeyForArea: null, seatKeyForIntake: null, mayManage: false }), 'onlyAdmin', 'withheld from a non-admin');
  assert.equal(m.seatKeyMiss({ seatKeyForArea: null, seatKeyForIntake: null }), 'noKey', 'an old service: no key');
  assert.equal(m.seatKeyMiss({ seatKeyForArea: viaArea, seatKeyForIntake: null, mayManage: true }), 'noKey', 'admin with a key that does not open');
  assert.equal(m.tIn('en', 'forms.links.onlyAdmin').length > 0, true, 'the words exist');
  ok('seatKeyMiss: "only the area\'s admin" when the area envelope was withheld');

  /* 4 — the buttons */
  assert.equal(m.mayManageLink({}), true, 'an old service: buttons stay');
  assert.equal(m.mayManageLink({ mayManage: true }), true, 'admin: buttons');
  assert.equal(m.mayManageLink({ mayManage: false }), false, 'not admin: no buttons');
  ok('mayManageLink follows the list\'s admin flag');
} finally {
  globalThis.BroadcastChannel = broadcastChannel;
  await rm(workspace, { recursive: true, force: true });
}
console.log('app-seat-secure-check: all passed');
process.exit(0);
