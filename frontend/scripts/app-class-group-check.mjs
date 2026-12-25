/**
 * 2026-12-25 — Cogita-Auftrag, Paket 5 „EINE KLASSE IST EINE GRUPPE", rein gerechnet (`cogita/classes/classModel.ts` mit dem
 * Bauplan „Klasse" aus `groups/blueprints/class.json`), ohne Browser und ohne Dienst:
 *   1. wer lernt — mit dem Dokument einer Gruppe ihre lernende Rolle, ohne (eine Klasse von vorher) ihr Schlüssel `students`;
 *      wer führt; der Link der lernenden Position; die Eltern einer Klasse lernen nicht in ihr;
 *   2. welche Gruppen eine Baza bekommen können (führe ich, hat Rollen unter Schlüsseln, hat diese Baza noch nicht);
 *   3. der Plan, eine Baza anzuhängen: Schlüssel, Lesen im Bereich der Baza, die Annahme der Lehrkräfte, EIN Code;
 *   4. eine Klasse von vorher bleibt, wie sie ist (dieselbe Klasse, derselbe Code, keine neue Annahme, kein neuer Code).
 *
 *   node scripts/app-class-group-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-class-group-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}cogita/classes/classModel';
export { readBlueprint, planGroup, storedFor, learningRoleIn } from '${app}groups/groupPlan';
`);
const out = join(workspace, 'bundle.mjs');
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  loader: { '.css': 'empty', '.svg': 'text', '.png': 'empty', '.woff2': 'empty' }
});
globalThis.fetch = async () => { throw new Error('no service in this check'); };
const M = await import(pathToFileURL(out).href);

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

/* Made-up ids. */
const CLASS = '11111111-1111-4111-8111-111111111111';
const BASE_AREA = '22222222-2222-4222-8222-222222222222';
const LIB = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ROLES = { teachers: 'r-teach', students: 'r-stud', parents: 'r-par' };
const LINKS = { teachers: 'inv-teach', students: 'inv-stud', parents: 'inv-par' };
const ME = 'p-me';
const key = (kind, k, refId = null, refText = null) => ({ kind, key: k, refId, refText });

/* The group document exactly as `createGroup` stores it for the built-in class blueprint. */
const read = M.readBlueprint(JSON.parse(await readFile(join(process.cwd(), 'src/app/groups/blueprints/class.json'), 'utf8')), 'built-in');
if ('error' in read) throw new Error(read.error);
const bp = read.blueprint;
const stored = M.storedFor(bp, M.planGroup(bp, '3b', 'en'), ROLES, LINKS, {}, new Date('2026-12-25T08:00:00Z'));
/* What `completeGroup` remembers in the class area (one `role` key per position). */
const groupKeys = Object.entries(ROLES).map(([k, id]) => key('role', k, id));

/* -- 1. Wer lernt, wer führt ------------------------------------------------------------------------------------------- */
{
  const fromGroup = M.learningRoleIn(stored);
  check('the class blueprint: students learn, teachers lead, the students got a link when the group was made',
    [fromGroup, M.leadRoleOf(stored), M.groupLearnLink(stored)], [ROLES.students, ROLES.teachers, LINKS.students]);
  check('who learns: the group\'s learning role first, else (an old class without a document) its `students` key, else nobody',
    [M.learnersRole({ studentsRoleId: 'r-old' }, fromGroup), M.learnersRole({ studentsRoleId: 'r-old' }, null), M.learnersRole({ studentsRoleId: 'r-old' }, undefined), M.learnersRole({ studentsRoleId: null }, null)],
    [ROLES.students, 'r-old', 'r-old', null]);
  const holds = (have) => (r) => have.includes(r);
  check('in a blueprint class only who holds the learning role learns (a parent reads the class but does not learn in it)',
    [M.learnsIn(fromGroup, holds([ROLES.students])), M.learnsIn(fromGroup, holds([ROLES.parents])), M.learnsIn(fromGroup, holds([ROLES.teachers]))], [true, false, false]);
  check('an old class (no document, or the document is not readable): whoever reads it learns, as before',
    [M.learnsIn(null, holds([])), M.learnsIn(undefined, holds([]))], [true, true]);
  check('no lead position, no learning link: nothing invented',
    [M.leadRoleOf(null), M.leadRoleOf({ ...stored, blueprint: { positions: [{ key: 'students', rights: 'participant' }] } }), M.groupLearnLink(null), M.groupLearnLink({ ...stored, learns: null }), M.groupLearnLink({ ...stored, links: {} })],
    [null, null, null, null, null]);
}

/* -- 2. Welche Gruppen eine Baza bekommen können -------------------------------------------------------------------------- */
{
  const areas = [
    { areaId: CLASS, keys: groupKeys },
    { areaId: 'with-base', keys: [...groupKeys, key('library', `base-${LIB.toUpperCase()}`, LIB)] },
    { areaId: 'other-base', keys: [...groupKeys, key('library', `base-${OTHER}`, OTHER)] },
    { areaId: 'no-roles', keys: [key('library', `base-${OTHER}`, OTHER)] },
    { areaId: 'unsaved-role', keys: [key('role', 'students', null)] }
  ];
  check('a group gets this base: it has roles under keys and not this base yet (a second base is fine; case does not matter)',
    M.attachCandidates(areas, LIB), [CLASS, 'other-base']);
}

/* -- 3. Der Plan ------------------------------------------------------------------------------------------------------- */
const fresh = {
  areaId: CLASS, libraryId: LIB, baseAreaId: BASE_AREA, opening: 'share', keys: groupKeys,
  learns: ROLES.students, lead: ROLES.teachers, personId: ME, inBaseArea: [],
  intake: null, code: null, groupLink: { invitationId: LINKS.students, active: true }, mayLink: true
};
{
  check('a fresh blueprint class, base in another area: remember the base, students and teachers read the base area, intake for the teachers, the students\' link becomes the code',
    M.attachPlan(fresh), [
      { kind: 'remember' },
      { kind: 'letIn', roleId: ROLES.students }, { kind: 'letIn', roleId: ROLES.teachers },
      { kind: 'intake', forRole: ROLES.teachers },
      { kind: 'aimGroupLink', invitationId: LINKS.students }
    ]);
  check('a public base: nobody needs to be let in',
    M.attachPlan({ ...fresh, opening: 'public' }).map((s) => s.kind), ['remember', 'intake', 'aimGroupLink']);
  check('the base lies in the class area itself: nobody to let in',
    M.attachPlan({ ...fresh, baseAreaId: CLASS.toUpperCase() }).map((s) => s.kind), ['remember', 'intake', 'aimGroupLink']);
  check('only who does not read the base area yet is let in (case does not matter)',
    M.attachPlan({ ...fresh, inBaseArea: [ROLES.students.toUpperCase()] }).filter((s) => s.kind === 'letIn'), [{ kind: 'letIn', roleId: ROLES.teachers }]);
  check('an intake sealed for one person: the teachers get a second envelope beside it (never over it)',
    M.attachPlan({ ...fresh, intake: { sealedFor: ME, holders: [] } }).filter((s) => s.kind.includes('ntake')), [{ kind: 'shareIntake', toRole: ROLES.teachers }]);
  check('an intake the teachers already open (theirs or a second envelope): nothing to do',
    [M.attachPlan({ ...fresh, intake: { sealedFor: ROLES.teachers, holders: [] } }), M.attachPlan({ ...fresh, intake: { sealedFor: ME, holders: [ROLES.teachers] } })]
      .map((p) => p.filter((s) => s.kind.includes('ntake')).length), [0, 0]);
  check('a group without a lead position: the intake for me',
    M.attachPlan({ ...fresh, lead: null }).find((s) => s.kind === 'intake'), { kind: 'intake', forRole: ME });
  check('ONE code: a live class code stays (also for a second base); the group\'s link is not touched then',
    M.attachPlan({ ...fresh, code: { invitationId: 'inv-code', active: true } }).filter((s) => s.kind.includes('ode') || s.kind === 'aimGroupLink'), [{ kind: 'keepCode', invitationId: 'inv-code' }]);
  check('a dead code and a live group link: the group link becomes the code',
    M.attachPlan({ ...fresh, code: { invitationId: 'inv-code', active: false } }).at(-1), { kind: 'aimGroupLink', invitationId: LINKS.students });
  check('no live link at all: a new code — but only who leads the learning role makes one (a second teacher makes none)',
    [M.attachPlan({ ...fresh, groupLink: { invitationId: LINKS.students, active: false } }).at(-1), M.attachPlan({ ...fresh, groupLink: null, mayLink: false }).at(-1)],
    [{ kind: 'newCode' }, { kind: 'intake', forRole: ROLES.teachers }]);
  check('the base is remembered already (a second tap): it is not saved twice',
    M.attachPlan({ ...fresh, keys: [...groupKeys, key('library', `base-${LIB}`, LIB)] }).some((s) => s.kind === 'remember'), false);
}

/* -- 4. Eine Klasse von vorher ----------------------------------------------------------------------------------------- */
{
  const oldKeys = [key('library', `base-${LIB}`, LIB), key('role', 'students', 'r-old', 'Uczniowie'), key('link', 'class-join', 'inv-old')];
  const before = JSON.stringify(oldKeys);
  const [klass] = M.classesIn([{ areaId: 'old', name: '2a', keys: oldKeys }], LIB);
  check('an old class is still a class of its base, with its students and its code',
    [klass.areaId, klass.studentsRoleId, klass.joinInvitationId], ['old', 'r-old', 'inv-old']);
  check('it is not offered for attaching (it has the base)', M.attachCandidates([{ areaId: 'old', keys: oldKeys }], LIB), []);
  check('who learns there: its `students` key; whoever reads it learns', [M.learnersRole(klass, null), M.learnsIn(null, () => false)], ['r-old', true]);
  check('even planned again: no key, no intake, no code is made — its code stays',
    M.attachPlan({ ...fresh, areaId: 'old', keys: oldKeys, learns: 'r-old', lead: null, intake: { sealedFor: ME, holders: [] }, code: { invitationId: 'inv-old', active: true }, groupLink: null, opening: 'public' }),
    [{ kind: 'keepCode', invitationId: 'inv-old' }]);
  check('nothing is converted: its keys are untouched', JSON.stringify(oldKeys), before);
  check('a blueprint class with a base is a class like any other (same reading)',
    M.classesIn([{ areaId: CLASS, name: '3b', keys: [...groupKeys, key('library', `base-${LIB}`, LIB), key('link', 'class-join', LINKS.students)] }], LIB).map((c) => [c.studentsRoleId, c.joinInvitationId]),
    [[ROLES.students, LINKS.students]]);
}

await rm(workspace, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
/* Ein gebündeltes Modul hält die Schleife offen (ein Zeitgeber) — so endet die Prüfung gleich. */
process.exit(failed > 0 ? 1 : 0);
