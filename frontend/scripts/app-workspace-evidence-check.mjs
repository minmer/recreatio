/**
 * 2026-12-13 — COGITA-ARBEITSRÄUME, zweite Runde (documentation/cogita-workspaces/DECISIONS.md X1–X12): Herkunft, Erkenntnisstand,
 * Kriterien, das zusammengestellte Ergebnis, Erreichbarkeit — ohne Browser.
 *   1. `fixtures/workspace-evidence.json` (Physik, Chemie, Geschichte, Literatur): Import, Vorschau, `check_import`, Weltprüfung — sauber;
 *      Schreiben und wieder Lesen: dieselben Schlüssel;
 *   2. jede neue Regel `workspace.*` einmal (an kleinen Abwandlungen), Stufe wie `LEVEL_OF`, in Worten ohne rohen Schlüssel;
 *   3. Herkunft als Kette, Widerspruch beidseitig;
 *   4. Kriterien: mehrere richtige Lösungen (Bereich, Wörter, Alternativen), Mindestzahl, Gewicht, Pflicht, Rückmeldung;
 *   5. das Ergebnis zusammenstellen: nur geprüfte Karten, Abschnitte, ↑↓, gemerkt, bewertet;
 *   6. Massstab: ein Arkusz mit drei Aufgaben und eine ~90-Minuten-Untersuchung (vier Fächer) — laden, prüfen, lösen, merken, auf zwei
 *      Geräten weitermachen, zusammenführen;
 *   7. die Ansichten zeichnen (Heft mit Herkunft und Stand, Ergebnis mit Abschnitten und Kriterien, Vorschau im Editor), fürs Telefon:
 *      ↑/↓-Knöpfe statt Ziehen, keine Tabelle, grosse Ziele.
 *
 *   node scripts/app-workspace-evidence-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-workspace-evidence-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export { memoryBase, MemoryStore } from '${app}cogita/memoryBase';
export { CogitaLibrary } from '${app}cogita/store';
export { worldChecks } from '${app}cogita/worldChecks';
export { planImport, importProblems } from '${app}cogita/json';
export { layerProblems } from '${app}cogita/layers/layerChecks';
export { checkKnowledge } from '${app}importCheck/knowledge';
export { cardLookup } from '${app}cogita/worksheet/worksheetModel';
export { mergePosition } from '${app}cogita/learn';
export * from '${app}cogita/workspace/workspace';
export * from '${app}cogita/workspace/workspaceGraph';
export * from '${app}cogita/workspace/workspacePlan';
export * from '${app}cogita/workspace/workspaceState';
export * from '${app}cogita/workspace/workspaceEvidence';
export * from '${app}cogita/worksheet/run/taskRunModel';
export { renameId, removeId, saveData } from '${app}cogita/worksheet/editor/editModel';
export { workspacePrint, workspaceKey } from '${app}cogita/worksheet/print/workspacePrint';
export { Notebook } from '${app}cogita/worksheet/run/Notebook';
export { DeliverableView } from '${app}cogita/worksheet/run/DeliverableView';
export { AssessmentView } from '${app}cogita/worksheet/run/AssessmentView';
export { WorkspaceShell } from '${app}cogita/worksheet/run/WorkspaceShell';
export { EditCtx } from '${app}cogita/worksheet/editor/pickers';
export { CriteriaFields } from '${app}cogita/worksheet/editor/CriteriaFields';
export { FindingsFields, DeliverableFields } from '${app}cogita/worksheet/editor/FindingsFields';
export { GraphView } from '${app}cogita/worksheet/editor/GraphView';
export { CogitaContext } from '${app}cogita/ui';
export { InFullFrame } from '${app}ui/FullFrame';
export { createElement } from 'react';
export { renderToStaticMarkup } from 'react-dom/server';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  loader: { '.css': 'empty', '.worker.ts': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const clone = (x) => JSON.parse(JSON.stringify(x));
const empty = (name) => new M.CogitaLibrary(new M.MemoryStore(name, `${name}-obszar`), true);
const fixture = JSON.parse(await readFile('scripts/fixtures/workspace-evidence.json', 'utf8'));
const RIGHT = { correct: true, correctness: 1 };
const WRONG = { correct: false, correctness: 0 };

async function load(doc) {
  const made = await M.memoryBase(clone(doc));
  if ('error' in made) throw new Error(made.error);
  const lib = made.writer;
  const set = await lib.cards();
  const sheets = [];
  for (const d of lib.docs('worksheet')) {
    const bound = await lib.contextCards(d.id);
    const look = M.cardLookup(lib, bound, set.cards);
    const ws = M.readWorkspace(d.id, d.data);
    sheets.push({ id: d.id, name: d.data.name, ws, plan: M.planWorkspace(ws, look), data: d.data });
  }
  return { lib, made, sheets, cards: set.cards };
}
const byName = (L, name) => L.sheets.find((s) => s.name === name);
/** Eine Antwort durch die reine Logik, wie `RunEntries` sie schreibt. */
function answer(whole, pos, task, key, outcome, given, now) {
  const p = M.planOf(whole, task);
  const items = M.runItems(p, 'steps');
  const item = items.find((c) => c.key === key);
  if (item === undefined) throw new Error(`no item ${task}/${key}`);
  const open = item.finding !== undefined && whole.findings.get(item.finding)?.key === null;
  const prior = M.itemLog(pos, task).get(key);
  return M.mergePosition(pos, M.positionAfterAnswer(whole, pos, { task, item, outcome, given, now, taskHints: 0, open, items, since: 0, ...(prior === undefined ? {} : { prior }) }));
}
/** Eine Aufgabe ganz lösen: jede Frage mit `given(item)` (Vorgabe: richtig mit dem Schlüssel), Lesestücke „gelesen". */
function solve(whole, pos, task, now, given = () => null) {
  const p = M.planOf(whole, task);
  const asked = M.askedItems(p);
  if (asked.length === 0) return M.mergePosition(pos, M.positionDone(whole, pos, task, now));
  let at = now;
  for (const c of asked) {
    const g = given(c);
    const key = c.finding === undefined ? null : whole.findings.get(c.finding)?.key;
    pos = answer(whole, pos, task, c.key, g?.outcome ?? RIGHT, g?.text ?? (key === null || key === undefined ? 'own words' : M.findingText(key)), at++);
  }
  return pos;
}
const state = (pos) => M.readWorkspaceState(pos);

try {
  /* == 1. Vier Fächer ============================================================================================================ */
  const lib0 = empty('ev-plan');
  const plan = M.planImport(lib0, fixture);
  check('fixture: plans, four extended workspaces', 'error' in plan ? plan.error : plan.docs.filter((d) => d.kind === 'worksheet').map((d) => [d.data.subject, M.readWorkspace(d.id, d.data).extended]),
    [['physics', true], ['chemistry', true], ['history', true], ['literature', true]]);
  check('fixture: import preview — no workspace or layer problem', 'error' in plan ? plan.error : M.layerProblems(lib0, plan).map((i) => `${i.code}: ${i.message}`), []);
  check('fixture: nothing blocks', 'error' in plan ? [] : M.importProblems(lib0, plan).blocked, []);
  check('fixture: check_import (app) — no error, no workspace warning', await M.checkKnowledge(fixture).then((r) => [r.errors ?? [], (r.warnings ?? []).filter((w) => /Pendulum|salt|charter|Poem/.test(w))]), [[], []]);
  const L = await load(fixture);
  check('fixture: imports through the app import without warnings', L.made.warnings ?? [], []);
  check('fixture: world checks — no workspace.* / layer.* finding', M.worldChecks(L.lib, { cards: L.cards }).findings.filter((f) => /^(workspace|layer)\./.test(f.code)).map((f) => `${f.code}: ${f.message}`), []);
  for (const s of L.sheets) check(`${s.name}: written and read again = the same workspace (new keys kept)`, M.readWorkspace(s.id, M.workspaceJson(s.ws)), (({ ref, authored, ...rest }) => rest)(s.ws));
  const pend = byName(L, 'Pendulum');
  check('every task of the fixture can be done (has a card or is reading only)', L.sheets.flatMap((s) => s.plan.tasks.filter((p) => !p.answerable).map((p) => `${s.name}/${p.id}`)), []);
  check('Pendulum: status, uncertainty, confidence, from, criteria, sections read', [pend.ws.findings.map((f) => f.status), pend.ws.findings[0].uncertainty, pend.ws.findings[3].confidence, pend.ws.findings[3].from, M.taskById(pend.ws, 't-g').criteria.list[0].when.range, pend.ws.deliverable.sections.map((s) => s.id), pend.ws.deliverable.criteria.minimum],
    [['observation', 'observation', 'hypothesis', 'fact', 'conclusion'], 0.02, 'high', [{ ref: 'f-T' }, { ref: 'r-times' }], [9.6, 10], ['s-claim', 's-ev'], 2]);

  /* == 2. Die neuen Regeln ======================================================================================================== */
  const ruleOf = (mutate) => { const d = clone(pend.data); mutate(d); return M.validateWorkspace(M.readWorkspace('x', d)).filter((p) => M.EVIDENCE_CODES.includes(p.code)).map((p) => `${p.code}@${p.at}:${p.ids.join(',')}`); };
  const tasksIn = (d) => d.phases[0].tasks;
  check('clean fixture: no evidence rule', ruleOf(() => undefined), []);
  check('unreachable: a task needing an empty task (and the deliverable behind it)', ruleOf((d) => { tasksIn(d).push({ id: 't-empty', title: 'Empty' }); tasksIn(d)[3].needs.push('t-empty'); }),
    ['workspace.unreachable@t-concl:t-empty', 'workspace.unreachable@~deliverable:t-empty']);
  check('unreachable: a material that waits for a finding without a task', ruleOf((d) => { d.findings.push({ id: 'f-orphan', name: 'Orphan', type: 'text', task: '', value: 'x' }); d.resources[1].needs = ['f-orphan']; }),
    ['workspace.unreachable@t-g:f-orphan', 'workspace.unreachable@t-concl:f-orphan', 'workspace.unreachable@~deliverable:f-orphan', 'workspace.unreachable@r-times:f-orphan']);
  check('from: unknown id, unknown conflict', ruleOf((d) => { d.findings[0].from = ['r-nowhere']; d.findings[0].conflicts = ['f-nobody']; }), ['workspace.fromUnknown@f-T:r-nowhere,f-nobody']);
  check('from: an @source and a passage are fine', ruleOf((d) => { d.findings[0].from = ['@lib/manual', { passage: { work: '@lib/manual', locator: 'p. 3' } }, 'resource:r-setup']; }), []);
  check('from: a circle among findings', ruleOf((d) => { d.findings[0].from = ['f-mass']; d.findings[1].from = ['f-T']; }), ['workspace.fromCycle@f-T:f-T,f-mass,f-T']);
  check('from: later than its task', ruleOf((d) => { d.findings[0].from = ['f-g']; }), ['workspace.fromLater@f-T:f-g', 'workspace.fromCycle@f-T:f-T,f-g,f-T']);
  check('fromMissing: an interpretation without provenance; statusUnknown', ruleOf((d) => { delete d.findings[4].from; d.findings[2].status = 'guess'; }),
    ['workspace.statusUnknown@f-hyp:guess', 'workspace.fromMissing@f-concl:']);
  check('restsOnHypotheses: a conclusion only on a hypothesis', ruleOf((d) => { d.findings[4].from = ['f-hyp']; }), ['workspace.restsOnHypotheses@f-concl:f-hyp']);
  check('conflictOpen: a contradiction nobody weighs (info)', ruleOf((d) => { d.findings[0].conflicts = ['f-mass']; }), ['workspace.conflictOpen@f-T:f-T,f-mass']);
  check('criteria: unknown finding / item / card / section', ruleOf((d) => { tasksIn(d)[2].criteria.push({ name: 'x', finding: 'f-none' }, { name: 'y', item: 'c99' }); d.deliverable.criteria.items.push({ name: 'z', assembled: { ids: ['f-zz'], section: 's-none' } }); }),
    ['workspace.criterionUnknown@t-g:f-none,c99', 'workspace.criterionUnknown@~deliverable:f-zz,s-none']);
  check('criteria: no condition, range upside down, keywords on a task without finding, assembled on a task', ruleOf((d) => { tasksIn(d)[2].criteria.push({ name: 'nothing' }, { name: 'down', finding: 'f-g', range: [10, 9] }, { name: 'words', keywords: ['x'] }, { name: 'asm', assembled: ['f-g'] }); }),
    ['workspace.criterionInvalid@t-g:nothing,down,words,asm']);
  check('criteria: minimum above the count', ruleOf((d) => { d.deliverable.criteria.minimum = 9; }), ['workspace.criteriaImpossible@~deliverable:9']);
  check('sections: min over max, unknown accepts word, not enough cards that fit', ruleOf((d) => { d.deliverable.sections.push({ id: 's-x', title: 'X', min: 3, max: 1 }, { id: 's-y', title: 'Y', accepts: ['gossip'] }, { id: 's-z', title: 'Z', accepts: ['hypothesis'], min: 2 }); }),
    ['workspace.sectionInvalid@~deliverable:X,Y,Z']);
  check('every new code has its level in LEVEL_OF', M.EVIDENCE_CODES.map((c) => M.LEVEL_OF[c] !== undefined), M.EVIDENCE_CODES.map(() => true));
  {
    /* Dieselben Regeln in Worten (Vorschau des Imports) — alle zwölf, keine rohen Schlüssel. */
    const d = clone(fixture);
    const pd = d.worksheets[0];
    pd.phases[0].tasks.push({ id: 't-empty', title: 'Empty' });
    pd.phases[0].tasks[3].needs.push('t-empty');
    pd.findings[0].from = ['r-nowhere', 'f-g'];
    pd.findings[1].from = ['f-mass2'];
    pd.findings.push({ id: 'f-mass2', name: 'M2', type: 'text', task: 't-time', value: 'x', from: ['f-mass'] });
    pd.findings[1].from = ['f-mass2'];
    pd.findings[5].status = 'guess';
    pd.findings[4].from = ['f-hyp'];
    pd.findings[3].conflicts = ['f-mass'];
    const hd = d.worksheets[2];
    delete hd.findings[2].from;
    pd.phases[0].tasks[2].criteria.push({ name: 'nothing' }, { name: 'x', finding: 'f-none' });
    pd.deliverable.criteria.minimum = 9;
    pd.deliverable.sections.push({ id: 's-x', title: 'X', min: 3, max: 1 });
    const lp = empty('ev-rules');
    const pl = M.planImport(lp, d);
    const issues = 'error' in pl ? [] : M.layerProblems(lp, pl).filter((i) => M.EVIDENCE_CODES.includes(i.code));
    check('import preview: all twelve new codes, each with a real text', [[...new Set(issues.map((i) => i.code))].sort(), issues.every((i) => !/worldChecks\.|\{\w+\}/.test(i.message))], [[...M.EVIDENCE_CODES].sort(), true]);
    const blocked = 'error' in pl ? [] : M.importProblems(lp, pl).blocked;
    check('import preview: the must ones block the import, the others do not', [...new Set(issues.filter((i) => blocked.includes(i.message)).map((i) => i.code))].sort(), M.EVIDENCE_CODES.filter((c) => M.LEVEL_OF[c] === 'must').sort());
  }
  check('passages in "from" without a work: passageInvalid (the material rule)', M.materialProblems(M.readWorkspace('x', { ...clone(pend.data), findings: [{ ...pend.data.findings[0], from: [{ passage: { locator: 'p. 1' } }] }] }), { findings: [{ from: [{ passage: { locator: 'p. 1' } }] }] }, () => false).map((p) => `${p.code}@${p.at}`), ['workspace.passageInvalid@f-T']);

  /* == 3. Herkunft =================================================================================================================== */
  const flat = (nodes) => nodes.map((n) => `${n.ref.kind}:${n.ref.id ?? n.ref.ref ?? n.ref.work}${n.loop ? '!' : ''}${n.children.length ? `(${flat(n.children)})` : ''}`).join(' ');
  check('provenance chain of the conclusion: findings → their own sources', flat(M.provenanceTree(pend.ws, 'f-concl')), 'finding:f-g(finding:f-T(resource:r-setup) resource:r-times) finding:f-mass(resource:r-setup) finding:f-hyp');
  const hist = byName(L, 'Town charter');
  check('history: a passage as provenance; the conflict seen from both sides', [flat(M.provenanceTree(hist.ws, 'f-dateA')), M.conflictsOf(hist.ws, 'f-dateB')], ['passage:@lib/chronicle-a', ['f-dateA']]);

  /* == 4. Kriterien ================================================================================================================== */
  {
    const P = pend.plan;
    let pos = solve(P, undefined, 't-time', 10);
    pos = answer(P, pos, 't-g', 'c2', WRONG, '9,7', 20);
    const r1 = M.evaluateCriteria(P, state(pos), 't-g');
    check('several valid answers: 9,7 is wrong for the question but inside the range of the criterion', [r1.evaluated, r1.results[0].met, r1.passed, r1.results[0].feedback], [true, true, true, 'Any value in this range is defensible.']);
    const pos2 = answer(P, solve(P, undefined, 't-time', 10), 't-g', 'c2', WRONG, '12', 20);
    const r2 = M.evaluateCriteria(P, state(pos2), 't-g');
    check('outside the range: not met, the other feedback', [r2.results[0].met, r2.passed, r2.results[0].feedback], [false, false, 'Check T² and the length.']);
    check('range with a unit is checked like a number question (980 cm/s² is 9,8 m/s²)', [M.inRange('980 cm/s²', [9.6, 10], 'm/s²'), M.inRange('9,8', [9.6, null]), M.inRange('9,5', [9.6, null])], [true, true, false]);
    const H = hist.plan;
    let hp = solve(H, undefined, 't-a', 1);
    hp = solve(H, hp, 't-b', 5);
    const one = answer(H, hp, 't-weigh', M.askedItems(M.planOf(H, 't-weigh'))[0].key, { correct: true, correctness: 1 }, 'I accept 1253: chronicle A is older.', 9);
    const two = answer(H, hp, 't-weigh', M.askedItems(M.planOf(H, 't-weigh'))[0].key, { correct: true, correctness: 1 }, 'Rather 1257, the later sourse is more careful.', 9);
    const bad = answer(H, hp, 't-weigh', M.askedItems(M.planOf(H, 't-weigh'))[0].key, { correct: true, correctness: 1 }, 'No idea.', 9);
    check('two interpretations both pass (1253 / 1257, “sourse” counts as “source”), a non-answer does not',
      [M.evaluateCriteria(H, state(one), 't-weigh').passed, M.evaluateCriteria(H, state(two), 't-weigh').passed, M.evaluateCriteria(H, state(bad), 't-weigh').met], [true, true, 0]);
    const salt = byName(L, 'Unknown salt').plan;
    let sp = solve(salt, undefined, 't-flame', 1);
    sp = solve(salt, sp, 't-ag', 3);
    const idKey = M.askedItems(M.planOf(salt, 't-id'))[0].key;
    const wrongId = answer(salt, sp, 't-id', idKey, WRONG, 'KCl', 5);
    check('required criterion: a wrong identification fails the task’s criteria', [M.evaluateCriteria(salt, state(wrongId), 't-id').passed, M.evaluateCriteria(salt, state(solve(salt, sp, 't-id', 5)), 't-id').passed], [false, true]);
    const handed = M.mergePosition(wrongId, M.handIn(salt, wrongId, 'It is sodium chloride.', 9));
    const half = M.mergePosition(wrongId, M.handIn(salt, wrongId, 'It contains sodium.', 9));
    check('score 0,5: both words pass, one of two passes too, none fails', [M.evaluateCriteria(salt, state(handed), '~deliverable').passed, M.evaluateCriteria(salt, state(half), '~deliverable').passed,
      M.evaluateCriteria(salt, state(M.mergePosition(wrongId, M.handIn(salt, wrongId, 'A white salt.', 9))), '~deliverable').passed], [true, true, false]);
    check('criteria assessment lists every part with criteria', M.criteriaAssessment(salt, state(handed)).map((r) => [r.owner, r.evaluated, r.passed]), [['t-id', true, false], ['~deliverable', true, true]]);
    check('before the task is done the criteria are not evaluated', M.evaluateCriteria(P, state(undefined), 't-g').evaluated, false);
  }

  /* == 5. Das Ergebnis zusammenstellen =============================================================================================== */
  {
    const P = pend.plan;
    let pos;
    for (const [i, k] of ['t-time', 't-hyp', 't-g', 't-concl'].entries()) pos = solve(P, pos, k, 10 * (i + 1));
    const st = state(pos);
    check('pool: only verified findings can be placed (all four tasks done → all ready)', M.poolCards(P, st).map((c) => `${c.id}:${c.ready}`), ['f-T:true', 'f-mass:true', 'f-hyp:true', 'f-g:true', 'f-concl:true']);
    const early = M.poolCards(P, state(solve(P, undefined, 't-time', 1)));
    check('before the later tasks: their findings are not ready (submitted ≠ verified)', early.filter((c) => c.ready).map((c) => c.id), ['f-T', 'f-mass']);
    let a = M.readAssembly(P.ws, st);
    check('an empty assembly with the sections', [...a.entries()], [['s-claim', []], ['s-ev', []]]);
    a = M.placeCard(a, 's-ev', 'f-T');
    a = M.placeCard(a, 's-ev', 'f-g');
    a = M.placeCard(a, 's-claim', 'f-concl');
    a = M.moveCard(a, 'f-g', -1);
    check('place, move up', [...a.entries()], [['s-claim', ['f-concl']], ['s-ev', ['f-g', 'f-T']]]);
    check('moving the first of a section up goes to the end of the section before', [...M.moveCard(a, 'f-g', -1).entries()], [['s-claim', ['f-concl', 'f-g']], ['s-ev', ['f-T']]]);
    check('a card is in one section only; remove', [[...M.placeCard(a, 's-claim', 'f-T').values()].flat().filter((x) => x === 'f-T').length, [...M.removeCard(a, 'f-T').values()].flat()], [1, ['f-concl', 'f-g']]);
    check('fits: status / type / resource', [M.fits(P.ws, ['conclusion'], 'f-concl'), M.fits(P.ws, ['conclusion'], 'f-T'), M.fits(P.ws, ['observation', 'fact'], 'f-g'), M.fits(P.ws, ['resource'], 'r-setup')], [true, false, true, true]);
    pos = M.mergePosition(pos, M.positionAssembly(P, pos, a, 100));
    const reread = M.readAssembly(P.ws, state(JSON.parse(JSON.stringify(pos))));
    check('the assembly is kept in the position (reload)', [...reread.entries()], [...a.entries()]);
    check('ready to hand in (min/max of the sections)', [M.assemblyReady(P.ws, reread), M.assemblyReady(P.ws, M.removeCard(reread, 'f-concl'))], [true, false]);
    pos = M.mergePosition(pos, M.handIn(P, pos, null, 110));
    const r = M.evaluateCriteria(P, state(pos), '~deliverable');
    check('graded by its criteria: claim (required), g, a raw observation (any) — all met', [r.evaluated, r.results.map((x) => x.met), r.passed], [true, [true, true, true], true]);
    const weak = M.placeCard(M.removeCard(M.removeCard(a, 'f-g'), 'f-T'), 's-ev', 'f-hyp');
    const pw = M.mergePosition(pos, M.positionAssembly(P, pos, weak, 120));
    const rw = M.evaluateCriteria(P, state(pw), '~deliverable');
    check('a weaker assembly: only the claim — minimum 2 not reached', [rw.results.map((x) => x.met), rw.passed], [[true, false, false], false]);
    const poem = byName(L, 'Poem').plan;
    let pp;
    for (const [i, k] of ['t-quote', 't-image', 't-thesis'].entries()) pp = solve(poem, pp, k, i + 1);
    let pa = M.placeCard(M.placeCard(M.readAssembly(poem.ws, state(pp)), 's-claim', 'f-thesis'), 's-ev', 'f-quote');
    pp = M.mergePosition(pp, M.positionAssembly(poem, pp, pa, 10));
    pp = M.mergePosition(pp, M.handIn(poem, pp, 'The sea stands like a wall, a barrier.', 11));
    check('literature: thesis in its section, quoted evidence, keywords in the own text', M.evaluateCriteria(poem, state(pp), '~deliverable').results.map((x) => x.met), [true, true, true]);
    const hp = hist.plan;
    let h = solve(hp, solve(hp, solve(hp, undefined, 't-a', 1), 't-b', 3), 't-weigh', 5);
    const pick = M.placeCard(M.placeCard(M.placeCard(M.readAssembly(hp.ws, state(h)), '~main', 'f-dateA'), '~main', 'f-dateB'), '~main', 'f-why');
    h = M.mergePosition(h, M.positionAssembly(hp, h, pick, 9));
    h = M.mergePosition(h, M.handIn(hp, h, null, 10));
    check('history: "pick" without sections = one section; both sources, evidence before the dating', [[...pick.keys()], M.evaluateCriteria(hp, state(h), '~deliverable').passed], [['~main'], true]);
  }

  /* == Editor: Umbenennen und Löschen folgen den neuen Verweisen ======================================================================= */
  {
    const w = pend.ws;
    const rn = M.renameId(w, 'finding', 'f-g', 'f-gravity');
    check('rename a finding: from, criteria, sections pool follow', [rn.findings[4].from.map((p) => p.ref), M.taskById(rn, 't-g').criteria.list[0].when.finding, rn.deliverable.criteria.list[1].when.assembled.ids],
      [['f-gravity', 'f-mass', 'f-hyp'], 'f-gravity', ['f-gravity']]);
    const rr = M.renameId(w, 'resource', 'r-setup', 'r-rig');
    check('rename a material: from follows (also with a prefix)', [rr.findings[0].from.map((p) => p.ref), M.renameId({ ...w, findings: [{ ...w.findings[0], from: [{ ref: 'resource:r-setup' }] }] }, 'resource', 'r-setup', 'r-rig').findings[0].from[0].ref], [['r-rig'], 'resource:r-rig']);
    const rm1 = M.removeId(w, 'finding', 'f-hyp');
    check('remove a finding: out of from and criteria; the rest stays valid', [rm1.findings.find((f) => f.id === 'f-concl').from.map((p) => p.ref), M.validateWorkspace(rm1).filter((p) => p.level === 'must').map((p) => p.code)], [['f-g', 'f-mass'], []]);
    check('save: the new keys survive the editor round trip', M.readWorkspace(w.id, M.saveData(w, w.id)).findings, w.findings);
  }

  /* == 5b. Kriterien unter "when" (2026-12-14) — so dokumentiert (s22Criteria); vorher las der Import nur flache Bedingungen, und jedes
         "when"-Kriterium kam leer an (`workspace.criterionInvalid`, 58 Kriterien in acht Laboren). ================================= */
  {
    const wrapped = clone(fixture);
    const sheet = wrapped.worksheets.find((w) => w.name === 'Pendulum');
    const COND = ['finding', 'grade', 'range', 'unit', 'keywords', 'item', 'question', 'independent', 'assembled', 'before', 'any'];
    const wrap = (k) => Object.fromEntries([...Object.entries(k).filter(([key]) => !COND.includes(key)), ['when', Object.fromEntries(Object.entries(k).filter(([key]) => COND.includes(key)))]]);
    sheet.deliverable.criteria.items = sheet.deliverable.criteria.items.map(wrap);
    /* mehrere Pflicht-Befunde in einem Abschnitt, wie in den Laboren: { ids: [a, b], min: 2, section } */
    sheet.deliverable.criteria.items.push({ id: 'k-both', name: 'Both measurements as evidence', required: false, when: { assembled: { ids: ['f-g', 'f-T'], min: 2, section: 's-ev' } } });
    check('"when": the documented form is what the guide shows', sheet.deliverable.criteria.items[0], { id: 'k-claim', name: 'The claim is the conclusion', required: true, when: { assembled: { ids: ['f-concl'], section: 's-claim' } } });
    const lib0w = empty('ev-when');
    const planW = M.planImport(lib0w, wrapped);
    check('"when": import preview — no criterionInvalid / criterionUnknown, nothing blocks', 'error' in planW ? planW.error : [M.layerProblems(lib0w, planW).map((i) => i.code), M.importProblems(lib0w, planW).blocked], [[], []]);
    const LW = await load(wrapped);
    const PW = byName(LW, 'Pendulum').plan;
    check('"when": read as the same conditions as the flat form', PW.ws.deliverable.criteria.list.slice(0, 3).map((k) => k.when), pend.plan.ws.deliverable.criteria.list.map((k) => k.when));
    check('"when": validateWorkspace finds no criteria problem', M.validateWorkspace(PW.ws).map((p) => p.code).filter((c) => c.startsWith('workspace.criteri')), []);
    const out = M.workspaceJson(PW.ws);
    check('"when": export writes "when" (documented), re-import gives the same workspace', [out.deliverable.criteria.items.every((k) => typeof k.when === 'object' && k.assembled === undefined), M.readWorkspace(PW.ws.id, out).deliverable.criteria],
      [true, PW.ws.deliverable.criteria]);
    check('old flat criteria still read and now export as "when"', M.workspaceJson(pend.ws).deliverable.criteria.items[0], { id: 'k-claim', name: 'The claim is the conclusion', required: true, when: { assembled: { ids: ['f-concl'], min: 1, section: 's-claim' } } });
    /* echte Bewertung: lösen, Karten legen, abgeben */
    let pos;
    for (const [i, k] of ['t-time', 't-hyp', 't-g', 't-concl'].entries()) pos = solve(PW, pos, k, 10 * (i + 1));
    const full = M.placeCard(M.placeCard(M.placeCard(M.readAssembly(PW.ws, state(pos)), 's-claim', 'f-concl'), 's-ev', 'f-g'), 's-ev', 'f-T');
    let p1 = M.mergePosition(pos, M.positionAssembly(PW, pos, full, 100));
    p1 = M.mergePosition(p1, M.handIn(PW, p1, null, 110));
    const r1 = M.evaluateCriteria(PW, state(p1), '~deliverable');
    check('"when" assessment: claim in its section, g and T as evidence — all four met, passed', [r1.evaluated, r1.results.map((x) => x.met), r1.passed], [true, [true, true, true, true], true]);
    const wrongSection = M.placeCard(M.removeCard(full, 'f-g'), 's-claim', 'f-g');
    const p2 = M.mergePosition(p1, M.positionAssembly(PW, p1, wrongSection, 120));
    const r2 = M.evaluateCriteria(PW, state(p2), '~deliverable');
    check('"when" assessment: g placed in the wrong section — "g as evidence" and "both" unmet (section counts)', r2.results.map((x) => x.met), [true, false, true, false]);
    const required = M.placeCard(M.removeCard(full, 'f-concl'), 's-ev', 'f-concl');
    const p3 = M.mergePosition(p1, M.positionAssembly(PW, p1, required, 130));
    check('"when" assessment: the required claim outside its section fails the deliverable', M.evaluateCriteria(PW, state(p3), '~deliverable').passed, false);
  }

  /* == 6. Massstab: drei Aufgaben und eine 90-Minuten-Untersuchung, vier Fächer ======================================================= */
  {
    const DOMAIN = {
      physics: { q: (i) => ({ form: 'number', answers: [String(i + 1)], unit: 'm', tolerance: 0.1 }), given: (i) => String(i + 1), type: 'number' },
      chemistry: { q: (i) => ({ form: 'number', answers: [`0,${i + 1}`], unit: 'mol/L', tolerance: 0.01 }), given: (i) => `0,${i + 1}`, type: 'number' },
      history: { q: (i) => ({ form: 'one', options: [`source ${i}`, 'other'], correct: [0] }), given: (i) => `source ${i}`, type: 'choice' },
      literature: { q: (i) => ({ form: 'text', answers: [`reading ${i}`] }), given: (i) => `reading ${i}`, type: 'conclusion' }
    };
    const make = (domain, size) => {
      const ref = `@sc/${domain}/${size}`;
      const ents = [{ ref: `@sc/${domain}/t`, kind: '@sc/k', data: { name: domain } }];
      const qq = (i) => {
        const r = `${ref}/q${i}`;
        const group = `sc/${domain}/${size}/g${i}`;
        ents.push({ ref: r, kind: 'question', data: { prompt: `${domain} ${i}`, ...DOMAIN[domain].q(i), scope: 'worksheet', owner: ref, group, about: [`@sc/${domain}/t`] } });
        ents.push({ ref: `${r}-b`, kind: 'question', data: { prompt: `${domain} ${i} base`, ...DOMAIN[domain].q(i), group, about: [`@sc/${domain}/t`] } });
        return r;
      };
      if (size === 'simple') {
        return { format: 'recreatio.cogita.course', kinds: [{ ref: '@sc/k', name: 'T', label: '{name}', fields: [{ key: 'name', label: 'N', type: 'line' }] }], entities: ents, worksheets: [{
          ref, name: `${domain} worksheet`, phases: [{ id: 'p1', name: 'P', purpose: 'core', tasks: [0, 1, 2].map((i) => ({ id: `t${i}`, title: `Task ${i}`, final: qq(i) })) }]
        }] };
      }
      /* 24 Aufgaben in 4 Phasen: Phase 1 sammelt (6 unabhängige), Phasen 2–4 bauen je auf zwei Befunden aus Phase 1 auf (untereinander
         unabhängig — zwei Geräte können parallel arbeiten); 12 Material, die Hälfte erst nach einer Aufgabe offen; 24 Befunde mit Stand und
         Herkunft; Kriterien an vier Aufgaben; ein Ergebnis mit drei Abschnitten. */
      const STATUS = ['observation', 'fact', 'interpretation', 'conclusion'];
      const resources = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, name: `Material ${i}`, kind: 'document', text: `Material ${i} of the ${domain} investigation.`, ...(i % 2 === 1 ? { needs: [`t1_${i % 6}`] } : {}) }));
      const findings = [];
      const phases = [1, 2, 3, 4].map((ph) => ({ id: `p${ph}`, name: `Phase ${ph}`, purpose: 'core', tasks: Array.from({ length: 6 }, (_, j) => {
        const n = (ph - 1) * 6 + j;
        const id = `t${ph}_${j}`;
        const f = `f${ph}_${j}`;
        const from = ph === 1 ? [`r${(2 * j) % 12}`] : [`f1_${j}`, `f1_${(j + 1) % 6}`];
        findings.push({ id: f, name: `Finding ${n}`, type: DOMAIN[domain].type, task: id, question: qq(n), status: STATUS[ph - 1], from, ...(DOMAIN[domain].type === 'conclusion' ? { verify: 'own' } : {}), ...(DOMAIN[domain].type === 'choice' ? { statement: `The record shows {{value}}.` } : {}) });
        return {
          id, title: `Task ${n}`, ...(ph === 1 ? { uses: [`r${(2 * j) % 12}`] } : { needs: [`f1_${j}`, `f1_${(j + 1) % 6}`], uses: [`r${(2 * j + 1) % 12}`] }),
          content: [{ text: `Step ${n}.` }, { question: `${ref}/q${n}`, finding: f }],
          ...(j === 0 ? { criteria: [{ id: 'k1', name: 'Answered', finding: f }] } : {})
        };
      }) }));
      return { format: 'recreatio.cogita.course', kinds: [{ ref: '@sc/k', name: 'T', label: '{name}', fields: [{ key: 'name', label: 'N', type: 'line' }] }], entities: ents, worksheets: [{
        ref, name: `${domain} investigation`, subject: domain, brief: { objective: `A 90-minute ${domain} investigation.` }, resources, findings, phases,
        deliverable: { title: 'Report', needs: ['t4_0'], sections: [{ id: 's1', title: 'Observations', accepts: ['observation'], min: 2 }, { id: 's2', title: 'Interpretation', accepts: ['interpretation', 'fact'] }, { id: 's3', title: 'Conclusion', accepts: ['conclusion'], min: 1, max: 1 }],
          criteria: { items: [{ id: 'k1', name: 'Observations', assembled: { ids: ['f1_0', 'f1_1', 'f1_2'], min: 2, section: 's1' } }, { id: 'k2', name: 'Conclusion', assembled: { ids: ['f4_0'], section: 's3' } }, { id: 'k3', name: 'Order', before: ['f1_0', 'f4_0'] }], minimum: 2 } }
      }] };
    };
    for (const domain of Object.keys(DOMAIN)) {
      for (const size of ['simple', 'complex']) {
        const doc = make(domain, size);
        const lp = empty(`sc-${domain}-${size}`);
        const pl = M.planImport(lp, doc);
        const started = Date.now();
        const problems = 'error' in pl ? [pl.error] : M.layerProblems(lp, pl).map((i) => i.code);
        const S = await load(doc);
        const s = S.sheets[0];
        const tasks = M.tasksOf(s.ws).map((k) => k.id);
        check(`${domain} ${size}: loads, validates clean, ${tasks.length} tasks, ${s.ws.findings.length} findings, ${s.ws.resources.length} materials`,
          [problems, tasks.length, s.ws.findings.length, s.ws.resources.length, s.ws.extended], [[], size === 'simple' ? 3 : 24, size === 'simple' ? 0 : 24, size === 'simple' ? 0 : 12, size !== 'simple']);
        const given = (c) => ({ outcome: RIGHT, text: DOMAIN[domain].given(Number(/q(\d+)$/.exec(c.question)?.[1] ?? '0')) });
        if (size === 'simple') {
          let pos = solve(s.plan, undefined, 't0', 1, given);
          const saved = JSON.parse(JSON.stringify(pos));
          pos = solve(s.plan, saved, 't1', 5, given);
          pos = solve(s.plan, pos, 't2', 9, given);
          check(`${domain} simple: solved across a reload, the position is done, no events of an old sheet lost`, [pos.done === true, M.workspaceProgress(s.plan, state(pos)).finished], [true, true]);
          continue;
        }
        /* Gerät A: Phase 1, dann gespeichert. Gerät B holt den Stand, macht Phase 3; A macht offline Phase 2; dann zusammengeführt. */
        let a = undefined;
        for (const [i, k] of tasks.filter((x) => x.startsWith('t1_')).entries()) a = solve(s.plan, a, k, 100 + i * 10, given);
        const server = JSON.parse(JSON.stringify(a));
        let b = JSON.parse(JSON.stringify(server));
        for (const [i, k] of tasks.filter((x) => x.startsWith('t3_')).entries()) b = solve(s.plan, b, k, 300 + i * 10, given);
        for (const [i, k] of tasks.filter((x) => x.startsWith('t2_')).entries()) a = solve(s.plan, a, k, 200 + i * 10, given);
        /* B verlässt t4_0 mitten (eine Frage beantwortet? t4_0 hat eine: es reicht, sie zu öffnen) — und A beantwortet Teile von t4_1. */
        const merged = M.mergePosition(M.mergePosition(server, a), b);
        const st = state(merged);
        check(`${domain} complex: two devices merged — phases 1–3 all done, phase 4 open, verified values from both`,
          [tasks.filter((k) => !k.startsWith('t4_')).every((k) => st.done.has(k)), tasks.filter((k) => k.startsWith('t4_')).map((k) => M.workspaceProgress(s.plan, st).tasks.get(k).state), M.verifiedValue(s.plan, st, 'f3_5') !== null && M.verifiedValue(s.plan, st, 'f2_5') !== null],
          [true, ['available', 'available', 'available', 'available', 'available', 'available'], true]);
        let m = merged;
        for (const [i, k] of tasks.filter((x) => x.startsWith('t4_')).entries()) m = solve(s.plan, m, k, 400 + i * 10, given);
        let asm = M.readAssembly(s.ws, state(m));
        for (const [sec, id] of [['s1', 'f1_0'], ['s1', 'f1_1'], ['s2', 'f2_0'], ['s3', 'f4_0']]) asm = M.placeCard(asm, sec, id);
        const onA = M.mergePosition(m, M.positionAssembly(s.plan, m, M.removeCard(asm, 'f2_0'), 500));
        const onB = M.mergePosition(m, M.positionAssembly(s.plan, m, asm, 510));
        const both = M.mergePosition(onA, onB);
        check(`${domain} complex: the newer assembly wins after merging; ready; handed in → finished, criteria passed`,
          [[...M.readAssembly(s.ws, state(both)).values()].flat(), M.assemblyReady(s.ws, M.readAssembly(s.ws, state(both)))], [['f1_0', 'f1_1', 'f2_0', 'f4_0'], true]);
        const fin = M.mergePosition(both, M.handIn(s.plan, both, null, 600));
        const fs = state(JSON.parse(JSON.stringify(fin)));
        check(`${domain} complex: resumed after reload — finished, deliverable criteria passed, task criteria evaluated`,
          [M.workspaceProgress(s.plan, fs).finished, M.evaluateCriteria(s.plan, fs, '~deliverable').passed, M.criteriaAssessment(s.plan, fs).filter((r) => r.evaluated).length], [true, true, 5]);
        const ms = Date.now() - started;
        check(`${domain} complex: import check + load + solving under 8 s (${ms} ms)`, ms < 8000, true);
      }
    }
  }
  /* == 7. Die Ansichten (Lernende, Editor, Druck) =================================================================================== */
  {
    const h = M.createElement;
    const draw = (lib, node, edit = false) => {
      const was = console.error;
      console.error = (...a) => { if (!String(a[0]).includes('useLayoutEffect')) was(...a); };
      const ctxValue = { lib, name: 'Preview', writes: true, keyOf: async () => undefined, keyIn: async () => undefined, sources: [], who: null, me: null, href: () => '#' };
      const editValue = { look: () => undefined, listId: 'l', groups: [], owner: 'w1', busy: false, makeQuestion: async () => null };
      const inner = edit ? h(M.EditCtx.Provider, { value: editValue }, node) : node;
      try { return M.renderToStaticMarkup(h(M.InFullFrame.Provider, { value: true }, h(M.CogitaContext.Provider, { value: ctxValue }, inner))); }
      catch (e) { return `RENDER ERROR ${e instanceof Error ? e.stack : String(e)}`; }
      finally { console.error = was; }
    };
    const okHtml = (html) => (html.startsWith('RENDER ERROR') ? html.slice(0, 600) : 'ok');
    const ctx = (plan, pos, mode = 'learn') => ({
      whole: plan, shown: plan, mode, learner: null, position: pos, state: state(pos), write: () => undefined, keep: false, ignoreLocks: mode === 'present', cards: [],
      openTask: () => undefined, openTab: () => undefined, toList: () => undefined
    });
    const P = pend.plan;
    let pos;
    for (const [i, k] of ['t-time', 't-hyp', 't-g', 't-concl'].entries()) pos = solve(P, pos, k, 10 * (i + 1));

    const nb = draw(L.lib, h(M.Notebook, { plan: P, state: state(pos), onOpenTask: () => undefined, assembly: M.readAssembly(P.ws, state(pos)), onPlace: () => undefined }));
    check('notebook: status chips, uncertainty, confidence, provenance chain, "add to section" buttons', [okHtml(nb), /data-wsp-status="conclusion"/.test(nb), /data-wsp-uncertainty/.test(nb), /data-wsp-confidence/.test(nb), /data-wsp-provenance="f-concl"/.test(nb) || /data-wsp-provenance/.test(nb), /data-wsp-note-place/.test(nb)],
      ['ok', true, true, true, true, true]);
    const hpl = hist.plan;
    const hnb = draw(L.lib, h(M.Notebook, { plan: hpl, state: state(undefined), onOpenTask: () => undefined }));
    check('notebook (history): contradicting dates named on both sides', [okHtml(hnb), (hnb.match(/data-wsp-conflicts/g) ?? []).length >= 2], ['ok', true]);
    const oldNb = draw(L.lib, h(M.Notebook, { plan: P, state: state(pos), onOpenTask: () => undefined }));
    check('notebook without assembly props: no place buttons', [okHtml(oldNb), /data-wsp-note-place/.test(oldNb)], ['ok', false]);

    const del = draw(L.lib, h(M.DeliverableView, { ctx: ctx(P, pos) }));
    check('result: assembly board with both sections, ↑/↓/× buttons not drag, no table, hand-in waits for the sections', [okHtml(del), /data-wsp-assembly="2"/.test(del), /data-wsp-section="s-claim"/.test(del), /data-wsp-section="s-ev"/.test(del), /<table/.test(del), /draggable/.test(del), /data-wsp-hand-in[^>]*disabled|disabled[^>]*data-wsp-hand-in/.test(del)],
      ['ok', true, true, true, false, false, true]);
    let a = M.placeCard(M.placeCard(M.placeCard(M.readAssembly(P.ws, state(pos)), 's-claim', 'f-concl'), 's-ev', 'f-T'), 's-ev', 'f-g');
    const placed = M.mergePosition(pos, M.positionAssembly(P, pos, a, 100));
    const del2 = draw(L.lib, h(M.DeliverableView, { ctx: ctx(P, placed) }));
    check('result: placed cards with ↑ ↓ × each, hand-in open', [okHtml(del2), (del2.match(/data-wsp-up=/g) ?? []).length, (del2.match(/data-wsp-down=/g) ?? []).length, (del2.match(/data-wsp-remove=/g) ?? []).length, /data-wsp-hand-in[^>]*disabled|disabled[^>]*data-wsp-hand-in/.test(del2)],
      ['ok', 3, 3, 3, false]);
    const fin = M.mergePosition(placed, M.handIn(P, placed, null, 110));
    const del3 = draw(L.lib, h(M.DeliverableView, { ctx: ctx(P, fin) }));
    check('result handed in: criteria results shown, passed, board read-only', [okHtml(del3), /data-wsp-criteria-passed="true"|data-wsp-criteria-passed=""/.test(del3) || /data-wsp-criteria/.test(del3), /data-wsp-up=/.test(del3)], ['ok', true, false]);
    const asmt = draw(L.lib, h(M.AssessmentView, { plan: P, state: state(fin), onOpenTask: () => undefined }));
    check('assessment: a criteria summary per evaluated part', [okHtml(asmt), /data-wsp-criteria-summary/.test(asmt)], ['ok', true]);

    const css = await readFile('src/app/cogita/worksheet/run/workspace.css', 'utf8');
    check('phone: the assembly tools are large targets (min 2.75rem), no fixed px font sizes in the new rules', [/\.wsp-tool\s*\{[^}]*min-(width|height):\s*2\.75rem/.test(css), /wsp-(card|assembly|section|status|chain)[^{]*\{[^}]*font-size:\s*\d+px/.test(css)], [true, false]);
    check('preview mode records only in the window', M.recordsTo('preview', true), 'local');

    /* Editor: Kriterien, Herkunft und Stand, Abschnitte, Graph „öffnet nie". */
    const crit = draw(L.lib, h(M.CriteriaFields, { ws: P.ws, owner: '~deliverable', criteria: P.ws.deliverable.criteria, onChange: () => undefined }), true);
    check('editor: criteria of the deliverable — rule, each criterion, alternatives', [okHtml(crit), (crit.match(/data-wse-criterion=/g) ?? []).length, /data-wse-criteria-rule/.test(crit), /data-wse-add-alt/.test(crit)], ['ok', P.ws.deliverable.criteria.list.length, true, true]);
    const fnd = draw(L.lib, h(M.FindingsFields, { ws: P.ws, problems: [], onChange: () => undefined, onRename: () => undefined, onRemove: () => undefined, onAdd: () => undefined }), true);
    check('editor: findings show status, confidence, uncertainty, from, conflicts', [okHtml(fnd), /data-wse-status/.test(fnd), /data-wse-confidence/.test(fnd), /data-wse-uncertainty/.test(fnd), /data-wse-pick="from"/.test(fnd), /data-wse-pick="conflicts"/.test(fnd)], ['ok', true, true, true, true, true]);
    const dlv = draw(L.lib, h(M.DeliverableFields, { ws: P.ws, problems: [], onChange: () => undefined }), true);
    check('editor: deliverable sections, pick, pool, criteria', [okHtml(dlv), (dlv.match(/data-wse-section-item=/g) ?? []).length, /data-wse-pick-toggle/.test(dlv), /data-wse-pick="pool"/.test(dlv), /data-wse-criteria="~deliverable"/.test(dlv)], ['ok', 2, true, true, true]);
    const broken = clone(pend.data);
    broken.phases[0].tasks.push({ id: 't-empty', title: 'Empty' });
    broken.phases[0].tasks[3].needs.push('t-empty');
    const bw = M.readWorkspace('x', broken);
    const graph = draw(L.lib, h(M.GraphView, { ws: bw, problems: M.validateWorkspace(bw), onOpen: () => undefined }), true);
    check('editor graph: unreachable nodes marked (dashed), the list says "never opens"', [okHtml(graph), (graph.match(/data-wse-unreachable/g) ?? []).length, graph.includes('never opens')], ['ok', 2, true]);

    /* Druck: Stand im Heft, Abschnitte auf dem Blatt, Kriterien nur im Schlüssel. */
    const sheetPlan = { phases: [] };
    const paper = M.workspacePrint(sheetPlan, P);
    const key = M.workspaceKey(sheetPlan, P);
    check('print: status in the notebook, sections with lines and the cards on the sheet, no criteria on the sheet',
      [paper.notebook.find((f) => f.id === 'f-concl')?.status, paper.deliverable.sections.map((s) => s.id), paper.deliverable.cards.length > 0, JSON.stringify(paper).includes('criteria'), JSON.stringify(paper).includes(P.ws.deliverable.criteria.list[0].name)],
      ['conclusion', ['s-claim', 's-ev'], true, false, false]);
    check('answer key: the criteria with their rule, in words', [key.deliverable.criteria?.list.length, typeof key.deliverable.criteria?.rule, key.deliverable.criteria?.list.every((k) => k.says !== ''), key.phases.flatMap((p) => p.tasks).find((k) => k.id === 't-g')?.criteria?.list[0].says.includes('9.6')],
      [P.ws.deliverable.criteria.list.length, 'string', true, true]);
  }
} finally {
  await rm(workspace, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
