/**
 * 2026-12-06 — EINE NEUE SITZUNG UND DIE PUNKTE EINER STUNDE, rein gerechnet:
 *   1. der Entwurf des einen Formulars (`cogita/sessionDraft.ts`): Klasse ↔ Link/Code, wo die Sitzung liegt, was der Dienst bekommt,
 *      Frist, Einstellung je Art, gespeichert und wieder gelesen;
 *   2. die Punkte eines Plans (`cogita/lesson/lessonPlan.ts`): lesen, schreiben, verschieben, ein Plan ohne Ziel mit Punkten;
 *   3. „Weiter" (`stepOf`): welcher Punkt verlassen wird, welche Sitzung dabei endet (nicht im eigenen Tempo), welcher betreten wird;
 *   4. die Seite der Klasse zeigt eine Stunde mit Code, die wartet oder läuft (`classLesson`), nie die geführte oder eine Planung.
 *
 *   node scripts/app-session-draft-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-session-draft-'));
const entries = { draft: 'src/app/cogita/sessionDraft.ts', lp: 'src/app/cogita/lesson/lessonPlan.ts', csm: 'src/app/cogita/classes/classSessionModel.ts' };
await build({
  entryPoints: entries, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' },
  jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const load = (n) => import(pathToFileURL(join(workspace, `${n}.js`)).href);
const [D, LP, CSM] = await Promise.all(Object.keys(entries).map(load));
await rm(workspace, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

const BASE = 'b0000000-0000-4000-8000-000000000000';
const CLASS = 'C1111111-1111-4111-8111-111111111111';

/* -- 1. Der Entwurf ---------------------------------------------------------------------------------------------------- */
{
  const d = D.newDraft({ kind: 'live', areaId: BASE, revision: 'r1', flow: 'f1' });
  check('without a class: in the chosen area, link and code on, now', [D.areaOf(d), d.link, d.code, d.start, D.joinOf(d)], [BASE, true, true, 'now', { joinLink: true, joinCode: true }]);
  const c = D.pickClass(d, CLASS);
  check('a class: the session lies in the class (lower case), link and code off by default (the class is in it by itself)', [D.areaOf(c), c.link, c.code, D.joinOf(c)], [CLASS.toLowerCase(), false, false, { joinLink: false, joinCode: false }]);
  check('back to no class: link and code on again, the chosen area again', [D.areaOf(D.pickClass(c, '')), D.pickClass(c, '').link], [BASE, true]);
  check('own pace, one device, a task: never link or code (even when ticked)', ['async', 'sync', 'task'].map((kind) => D.joinOf({ ...d, kind, link: true, code: true })), Array(3).fill({ joinLink: false, joinCode: false }));
  check('a deadline only where the kind knows one', [D.endsOf({ ...d, kind: 'async', until: '2026-12-24T18:00' }, (x) => `iso:${x}`), D.endsOf({ ...d, kind: 'live', until: '2026-12-24T18:00' }, (x) => `iso:${x}`), D.endsOf({ ...d, kind: 'async' })], ['iso:2026-12-24T18:00', null, null]);
  check('what is missing: a story without a path; no area', [D.draftProblem({ ...d, kind: 'story', flow: '' }), D.draftProblem({ ...d, areaId: '' }), D.draftProblem(d)], ['noFlow', 'noArea', null]);
  const live = D.plainConfig(d, { r: 1 }, 'Quiz', 'lib');
  check('config of a live session: revision and rules, the open half names the revision', [live.config, live.meta], [{ title: 'Quiz', total: 0, rules: { r: 1 }, revisionId: 'r1' }, { revision: 'r1', flow: null, library: 'lib' }]);
  const story = D.plainConfig({ ...d, kind: 'story' }, {}, 'S', 'lib');
  check('config of a story: the path, no revision', [story.config.flowId, story.config.revisionId, story.meta.flow], ['f1', undefined, 'f1']);
  check('a title, or the fallback', [D.titleOf({ ...d, title: '  ' }, 'Live'), D.titleOf({ ...d, title: ' Kartkówka ' }, 'Live')], ['Live', 'Kartkówka']);
  const saved = D.readDraft(JSON.parse(JSON.stringify(D.draftJson({ ...c, title: 'Kartkówka', kind: 'async', until: '2026-12-24T18:00', rules: 'doc:x' }))));
  check('saved and read back (a plan point carries a draft)', saved, { ...c, title: 'Kartkówka', kind: 'async', until: '2026-12-24T18:00', rules: 'doc:x' });
  check('unreadable drafts: no kind, an unknown kind', [D.readDraft({ title: 'x' }), D.readDraft({ kind: 'party' }), D.readDraft(null)], [null, null, null]);
  check('the kinds of the form, and those a class takes part in on its page', [D.FORM_KINDS, D.CLASS_POINT_KINDS], [['live', 'lesson', 'async', 'sync', 'story', 'game'], ['live', 'async', 'story']]);
}

/* -- 2. Punkte eines Plans --------------------------------------------------------------------------------------------- */
const only = { tags: [], places: [], withBase: false, optIn: true, showPlaces: ['t1', 't2'], showSections: [{ flow: 'f1', step: 's1' }], showSigns: [] };
const draft = D.pickClass(D.newDraft({ kind: 'live', areaId: BASE, revision: 'r1' }), CLASS);
const points = [
  LP.explorePoint('e1', { label: 'Ułamki', preset: 'v1', only }, 10),
  LP.sessionPoint('s1', { ...draft, title: 'Kartkówka' }),
  { kind: 'lesson', key: LP.LESSON_POINT }
];
{
  const doc = { v: 1, start: { kind: 'home' }, target: '', items: [], points };
  const back = LP.readPlanDoc(JSON.parse(JSON.stringify(LP.planJson(doc))));
  check('a plan of points needs no target; read back as written', back, doc);
  check('without points and target it is still no plan', LP.readPlanDoc({ items: [] }), null);
  check('a plan without points keeps its old shape (no points field)', Object.keys(LP.planJson({ v: 1, start: { kind: 'home' }, target: 't', items: [] })), ['v', 'start', 'target', 'items']);
  const odd = LP.readPoints([{ kind: 'explore', key: 'a', world: { label: 'X' }, minutes: 999 }, { kind: 'session', key: 'b', draft: { kind: 'nope' } }, { kind: 'lesson', key: 'whatever' }, { kind: 'lesson', key: 'again' }, 7, { kind: 'explore', key: 'a' }]);
  check('reading points: minutes bounded, an unreadable session falls away, one lesson point, no doubles; a world without a set or choice = the whole world',
    odd.map((p) => [p.kind, p.key, p.kind === 'explore' ? [p.minutes, p.world.preset, p.world.only] : null]), [['explore', 'a', [240, null, null]], ['lesson', 'lesson', null]]);
  check('move, add (the lesson point only once), remove', [
    LP.movePoint(points, 's1', -1).map((p) => p.key), LP.movePoint(points, 'e1', -1).map((p) => p.key),
    LP.addPoint(points, { kind: 'lesson', key: LP.LESSON_POINT }).length, LP.removePoint(points, 'e1').map((p) => p.key)
  ], [['s1', 'e1', 'lesson'], ['e1', 's1', 'lesson'], 3, ['s1', 'lesson']]);
}

/* -- 3. „Weiter" ------------------------------------------------------------------------------------------------------- */
{
  const run = (at, made = {}, ended = false) => ({ run: 'r', at, made, since: 0, ended });
  const s0 = LP.stepOf(points, null);
  check('start: nothing to leave, the first point is entered', [s0.leave, s0.finish, s0.enter?.key, s0.to], [null, null, 'e1', 0]);
  const s1 = LP.stepOf(points, run(0));
  check('from exploring to the session: nothing ends (the world stays), the session point is entered', [s1.leave?.key, s1.finish, s1.enter?.key, s1.to], ['e1', null, 's1', 1]);
  const s2 = LP.stepOf(points, run(1, { s1: 'sess-1' }));
  check('from the session to the lesson parts: the session ends, the lesson is entered', [s2.leave?.key, s2.finish, s2.enter?.key], ['s1', 'sess-1', 'lesson']);
  const s3 = LP.stepOf(points, run(2, { s1: 'sess-1', lesson: 'les-1' }));
  check('after the last point: the lesson session ends, nothing is entered (the end)', [s3.finish, s3.enter, s3.to], ['les-1', null, 3]);
  const asyncPoints = [LP.sessionPoint('a', { ...draft, kind: 'async' }), LP.explorePoint('e', { label: 'X', preset: null, only: null })];
  check('a session at own pace does not end when the class moves on (it runs until its deadline)', LP.stepOf(asyncPoints, run(0, { a: 'sess-a' })).finish, null);
  check('an ended run starts from the beginning', LP.stepOf(points, run(3, {}, true)).enter?.key, 'e1');
  check('is a run going on?', [LP.runActive(null, points), LP.runActive(run(-1), points), LP.runActive(run(1), points), LP.runActive(run(3, {}, true), points)], [false, false, true, false]);
  check('a run read back; unreadable is none', [LP.readPlanRun(JSON.parse(JSON.stringify(run(1, { s1: 'x', bad: 7 })))), LP.readPlanRun({ at: 1 })], [run(1, { s1: 'x' }), null]);
}

/* -- 4. Die Seite der Klasse ------------------------------------------------------------------------------------------- */
{
  const NOW = Date.parse('2026-12-06T12:00:00Z');
  const row = (id, over) => ({ sessionId: id, areaId: CLASS, libraryId: 'lib', kind: 'lesson', state: 'running', host: false, createdAt: '2026-12-06T11:00:00Z', updatedAt: '2026-12-06T11:59:00Z', joinable: true, ...over });
  const rows = [row('lesson'), row('lobby', { state: 'lobby' }), row('follow', { joinable: false }), row('plan', { joinable: false, state: 'paused' }), row('unit-paused', { state: 'paused' }), row('done', { state: 'finished' })];
  check('a lesson for the class (joinable, waiting or running) is a card; the led lesson, a saved plan and a unit between lessons are not',
    CSM.classSessionsOf(rows, { areaId: CLASS, libraryId: 'lib' }, NOW, () => false, () => false).map((x) => x.row.sessionId), ['lesson', 'lobby']);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
