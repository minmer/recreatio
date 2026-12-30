/**
 * 2026-12-30 — THE LINE ABOUT THE SIGNED RECORD (PEOPLE-AND-GROUPS.md §15.4), without a browser or a service.
 *
 *   1. In order: one quiet line with the day and the hour, in the three languages.
 *   2. What is to be said about the comparison itself (new, damaged, older, clock) stands on top until it is known; a check
 *      that has not run for days is said by itself, without claiming that one failed.
 *   3. A restored backup is said as what it is, and never as "in order"; findings name the thing and the entry.
 *   4. What this browser keeps: a newer seal only when the old one held and nothing was found; what it misses is a warning.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-record-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const entry = join(workspace, 'entry.ts');
await writeFile(entry, `
export { findingSaid, nextSeen, readSeen, sayRecord, whenSaid } from '${app}reports/record';
export { tFor } from '${app}core/i18n';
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

try {
  const m = await import(pathToFileURL(out).href);
  const pl = m.tFor('pl'), de = m.tFor('de'), en = m.tFor('en');
  const now = new Date(2026, 11, 30, 9, 0);
  const at = (day, h, min, month = 11) => new Date(2026, month, day, h, min).toISOString();
  const root = 'a'.repeat(64);
  const last = {
    run: '1', at: at(30, 3, 10), chains: 412, entries: 1893, unchecked: 0, known: 0, found: 0, compared: true, agreesUntil: null,
    endsEarlier: false, missing: 0, newest: null, findings: []
  };
  const answer = {
    running: false, progress: 0, since: at(1, 3, 10), now: now.getTime(), notices: [], unwritable: false, failedAt: null, last,
    seal: { at: 2000, root, chains: 412, entries: 1893 }, acknowledged: [], inside: null
  };
  const seen = { at: new Date(2026, 11, 12, 8, 5).getTime(), root: 'b'.repeat(64), chains: 400, entries: 1800 };
  const whole = (said) => [said.line, ...said.more, ...said.details].join('\n');

  /* 1 */
  const quiet = m.sayRecord(pl, answer, null, now);
  assert.equal(quiet.tone, 'ok');
  assert.match(quiet.line, /^Zapis zmian sprawdzony dziś o 0?3:10, wszystko w porządku\.$/);
  assert.match(m.sayRecord(de, answer, null, now).line, /^Verlauf der Änderungen heute um 0?3:10 geprüft, alles in Ordnung\.$/);
  assert.match(m.sayRecord(en, answer, null, now).line, /^Record of changes checked today at 0?3:10, everything in order\.$/);
  assert.match(m.whenSaid(pl, at(29, 23, 59), now), /^wczoraj o 23:59$/);
  assert.match(m.whenSaid(pl, at(12, 8, 5), now), /^12 grudnia o 0?8:05$/);
  assert.match(m.whenSaid(pl, new Date(2025, 11, 12, 8, 5), now), /2025/);
  ok('in order: one quiet line, with the day and the hour');

  /* 2 */
  for (const [what, says] of [['new', /Przy pierwszym sprawdzeniu na tym serwerze/], ['unreadable', /nie dało się odczytać/], ['older', /o jedno sprawdzenie starszym/], ['clock', /się spieszył/]]) {
    const noticed = m.sayRecord(pl, { ...answer, notices: [{ what, at: at(29, 3, 10) }] }, null, now);
    assert.equal(noticed.tone, 'warn');
    assert.doesNotMatch(whole(noticed), /wszystko w porządku/);
    assert.match(noticed.more.join(' '), says);
    for (const t of [pl, de, en]) {
      const after = m.sayRecord(t, { ...answer, acknowledged: [{ at: at(29, 9, 0), findings: 0, missing: 0, notices: [what] }] }, null, now);
      assert.equal(after.tone, 'ok');
      assert.equal(after.details.length, quiet.details.length + 1);
      assert.ok(![...after.details, ...m.sayRecord(t, { ...answer, notices: [{ what, at: at(29, 3, 10) }] }, null, now).more].some((x) => /reports\.record|[{}]/.test(x)));
    }
  }
  const unwritable = m.sayRecord(pl, { ...answer, unwritable: true }, null, now);
  assert.equal(unwritable.tone, 'warn');
  const old = m.sayRecord(pl, { ...answer, last: { ...last, at: at(20, 3, 10) } }, null, now);
  assert.equal(old.tone, 'warn');
  assert.doesNotMatch(old.line, /w porządku|nie udał/);
  assert.equal(m.sayRecord(pl, { ...answer, last: null, seal: null }, null, now).tone, 'ok');
  ok('what is to be said about the comparison stands on top until it is known; a check that does not run any more is a warning');

  /* 3 */
  const backup = m.sayRecord(pl, { ...answer, last: { ...last, found: 3, endsEarlier: true, missing: 5, agreesUntil: at(12, 3, 10) } }, null, now);
  assert.equal(backup.tone, 'warn');
  assert.match(backup.line, /kończy się wcześniej niż poprzednio: brakuje 5 wpisów/);
  assert.match(whole(backup), /z kopii zapasowej\. Jeśli nikt jej nie przywracał, ktoś usunął wpisy/);
  assert.match(whole(backup), /12 grudnia o 0?3:10, jest nadal kompletne/);
  assert.doesNotMatch(whole(backup), /wszystko w porządku/);
  const names = new Map([['r1', 'Rada']]);
  const say = (one) => m.findingSaid(pl, { seq: 4, was: 6, now: 3, kind: 'page', thing: { id: 'p1', path: 'dekanat', roleKind: null }, what: 'cut', ...one }, names);
  assert.equal(say({}), 'Strona recreatio.pl/dekanat: od wpisu 4 brakuje końca. Wpisów było 6, a jest 3.');
  assert.match(say({ kind: 'role', thing: { id: 'r1', path: null, roleKind: 'group' }, what: 'missing' }), /^Rola „Rada”: brakuje wpisu 4/);
  assert.match(say({ kind: 'role', thing: { id: '12345678-0000', path: null, roleKind: 'group' } }), /^Rola, której nazwy nie widzisz \(12345678\)/);
  assert.match(say({ thing: null, what: 'gone' }), /^Strona, której już nie ma: brakuje całego zapisu/);
  assert.match(say({ kind: 'takedown', thing: null, what: 'changed' }), /^Twoje decyzje o skargach: wpis 4 został później zmieniony/);
  for (const t of [pl, de, en]) {
    for (const what of ['missing', 'changed', 'signature', 'key', 'cut', 'other', 'gone', 'late', 'whole']) {
      for (const kind of ['page', 'menu', 'module', 'role', 'takedown', 'area']) {
        for (const thing of [null, { id: 'x1', path: null, roleKind: null }, { id: 'x1', path: 'a/b', roleKind: null }]) {
          const text = m.findingSaid(t, { what, kind, seq: 4, was: 6, now: 3, thing }, names);
          assert.ok(!text.includes('reports.record') && !/[{}]/.test(text), text);
        }
      }
    }
  }
  ok('a restored backup is said as what it is; every finding names its thing and its entry, in three languages');

  /* 4 */
  assert.equal(m.nextSeen(null, answer), answer.seal);
  assert.equal(m.nextSeen({ ...seen, at: answer.now + 3_600_000 }, answer), answer.seal, 'a seal of a clock that was ahead');
  assert.equal(m.nextSeen(seen, { ...answer, inside: false }), seen);
  assert.equal(m.nextSeen(seen, { ...answer, inside: null }), seen);
  assert.equal(m.nextSeen({ ...seen, at: 1000 }, { ...answer, inside: true }), answer.seal);
  assert.equal(m.nextSeen({ ...seen, at: 3000 }, { ...answer, inside: true }).at, 3000);
  assert.equal(m.nextSeen({ ...seen, at: 1000 }, { ...answer, inside: true, last: { ...last, found: 1 } }).at, 1000);
  const lost = m.sayRecord(pl, { ...answer, inside: false }, seen, now);
  assert.deepEqual([lost.tone, lost.lostHere], ['warn', true]);
  assert.match(lost.line, /^Ta przeglądarka widziała 12 grudnia o 0?8:05 1800 wpisów/);
  assert.doesNotMatch(whole(lost), /wszystko w porządku/);
  assert.match(whole(m.sayRecord(pl, { ...answer, inside: true }, seen, now)), /Wszystko, co ta przeglądarka widziała 12 grudnia/);
  assert.equal(m.readSeen('{"at":1,"root":"x","entries":1}'), null);
  assert.equal(m.readSeen('nothing'), null);
  assert.deepEqual(m.readSeen(JSON.stringify(seen)), seen);
  ok('this browser keeps the old seal until it held, and says what it misses');
  console.log('app-record-check: all good.');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await rm(workspace, { recursive: true, force: true });
}
/* The bundle holds timers of the app, and esbuild its service: end here. */
process.exit();
