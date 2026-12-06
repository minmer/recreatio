/**
 * 2026-12-06 — EINE SITZUNG FÜR EINE KLASSE, rein gerechnet (`cogita/classes/classSessionModel.ts`), ohne Browser und ohne Dienst:
 *   1. welche Sitzungen die Seite der Klasse zeigt (Art, Klasse, Baza, offen; eine beendete nur, wenn man dabei war, drei Stunden,
 *      bis man sie wegklickt; laufende zuerst);
 *   2. die Klasse in der Sitzung für die Lehrerin: angemeldet, jetzt da, die jetzige Frage beantwortet, Antworten, wer von aussen kam.
 *
 *   node scripts/app-class-session-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-class-session-'));
await build({
  entryPoints: { model: 'src/app/cogita/classes/classSessionModel.ts' }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error'
});
const M = await import(pathToFileURL(join(workspace, 'model.js')).href);

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

const CLASS = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const LIB = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const NOW = Date.parse('2026-12-06T12:00:00Z');
const at = (min) => new Date(NOW + min * 60_000).toISOString();
const row = (id, over = {}) => ({ sessionId: id, areaId: CLASS, libraryId: LIB, kind: 'live', state: 'lobby', host: false, createdAt: at(-30), updatedAt: at(-1), ...over });
const where = { areaId: CLASS.toUpperCase(), libraryId: LIB };
const ids = (list) => list.map((x) => `${x.row.sessionId}:${x.show}`);
const none = () => false;

/* -- 1. Was die Seite der Klasse zeigt ------------------------------------------------------------------------------- */
{
  const rows = [
    row('lobby'),
    row('run', { state: 'running', createdAt: at(-10) }),
    row('async', { kind: 'async', state: 'running', createdAt: at(-60) }),
    row('lesson', { kind: 'lesson', state: 'running' }),
    row('task', { kind: 'task', state: 'running' }),
    row('other-class', { areaId: OTHER, state: 'running' }),
    row('other-base', { libraryId: OTHER, state: 'running' }),
    row('hosting', { host: true, state: 'running' }),
    row('closed', { state: 'closed' }),
    row('paused', { kind: 'story', state: 'paused' })
  ];
  check('open sessions of the class: running (oldest first), lobby, paused; not lesson/task/other class/other base/hosted/closed',
    ids(M.classSessionsOf(rows, where, NOW, none, none)), ['async:open', 'run:open', 'lobby:open', 'paused:open']);
  check('a dismissed session is not shown', ids(M.classSessionsOf(rows, where, NOW, none, (id) => id === 'run')), ['async:open', 'lobby:open', 'paused:open']);

  const done = [row('fin', { state: 'finished', updatedAt: at(-30) }), row('old', { state: 'finished', updatedAt: at(-4 * 60) }), row('notmine', { state: 'finished', updatedAt: at(-5) })];
  const took = (id) => id !== 'notmine';
  check('a finished session stays (result) only if this device took part and for three hours', ids(M.classSessionsOf(done, where, NOW, took, none)), ['fin:done']);
  check('finished comes after open ones', ids(M.classSessionsOf([...done, row('run', { state: 'running' })], where, NOW, took, none)), ['run:open', 'fin:done']);
  check('the kinds the class page takes part in', M.CLASS_SESSION_KINDS, ['live', 'async', 'story', 'game', 'contest']);

  /* 2026-12-06 — die eine Regel für jede Art: Zawody, Spiel, eine Stunde/Einheit mit Code ja; geführte Stunde, Zadanie, „an einem Gerät" nein. */
  const kinds = [
    row('contest', { kind: 'contest', state: 'lobby', createdAt: at(-20) }),
    row('game', { kind: 'game', state: 'running', createdAt: at(-25) }),
    row('unit', { kind: 'lesson', state: 'running', joinable: true, createdAt: at(-15) }),
    row('follow', { kind: 'lesson', state: 'running', joinable: false }),
    row('task', { kind: 'task', state: 'running' }),
    row('sync', { kind: 'sync', state: 'running' })
  ];
  check('every kind through one rule (classTakes)', kinds.map((r) => `${r.sessionId}:${M.classTakes(r)}`),
    ['contest:true', 'game:true', 'unit:true', 'follow:false', 'task:false', 'sync:false']);
  check('a contest, a game and a lesson with a code are on the class page', ids(M.classSessionsOf(kinds, where, NOW, none, none)), ['game:open', 'unit:open', 'contest:open']);
  check('the watch over all pages: several classes at once', ids(M.classSessionsOf([...kinds, row('elsewhere', { areaId: OTHER, kind: 'contest', state: 'running' })], [where, { areaId: OTHER, libraryId: LIB }], NOW, none, none)),
    ['elsewhere:open', 'game:open', 'unit:open', 'contest:open']);
  check('these open by themselves when they run (all play at once)', M.AUTO_OPEN_KINDS, ['live', 'lesson', 'game', 'contest']);
}

/* -- 2. Die Klasse in der Sitzung ----------------------------------------------------------------------------------- */
{
  const SEAT = 'AAAA0000-0000-4000-8000-000000000001';
  const ACC = 'bbbb0000-0000-4000-8000-000000000002';
  const AWAY = 'cccc0000-0000-4000-8000-000000000003';
  const people = [
    { id: SEAT, name: 'Zosia (bez konta)', kind: 'seat' },
    { id: ACC, name: 'Adam', kind: 'account' },
    { id: AWAY, name: 'Basia', kind: 'account' }
  ];
  const joins = [{ participant: SEAT.toLowerCase(), name: 'Zosia' }, { participant: ACC, name: 'Adam' }, { participant: 'guest-1', name: 'Gość' }];
  const answers = [
    { participant: SEAT.toLowerCase(), index: 0, correctness: 1 },
    { participant: SEAT.toLowerCase(), index: 1 },
    { participant: ACC, index: 0, correctness: 0 },
    { participant: 'guest-1', index: 1, correctness: 1 }
  ];
  const present = [SEAT.toLowerCase(), 'guest-1'];
  const lines = M.rosterOf(people, joins, answers, present, 1);
  check('order: connected, then in the session, then not here; names inside', lines.map((l) => l.name), ['Gość', 'Zosia (bez konta)', 'Adam', 'Basia']);
  check('a seat: joined, present, answered now, 2 answers, 1 right (ids without case)', (({ joined, present: p, answeredNow, answers: n, right }) => ({ joined, p, answeredNow, n, right }))(lines.find((l) => l.name.startsWith('Zosia'))),
    { joined: true, p: true, answeredNow: true, n: 2, right: 1 });
  check('an account: joined, not present, has not answered the current question', (({ joined, present: p, answeredNow, answers: n }) => ({ joined, p, answeredNow, n }))(lines.find((l) => l.name === 'Adam')),
    { joined: true, p: false, answeredNow: false, n: 1 });
  check('not here yet', (({ joined, present: p, answers: n }) => ({ joined, p, n }))(lines.find((l) => l.name === 'Basia')), { joined: false, p: false, n: 0 });
  check('someone from outside the class (code) is listed as other', lines.find((l) => l.name === 'Gość')?.kind, 'other');
  check('counts of the class only (without others)', M.rosterCounts(lines), { total: 3, joined: 2, present: 1, answered: 1 });
  check('without a current question nobody "answered now"', M.rosterCounts(M.rosterOf(people, joins, answers, present, null)).answered, 0);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
