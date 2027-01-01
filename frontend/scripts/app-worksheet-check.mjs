/**
 * 2026-12-11 — COGITA-SCHICHTEN, P3 ARKUSZE (documentation/cogita-layers/DESIGN.md §4.4, D15–D21), ohne Browser und ohne Dienst, am
 * Beispiel „Misja ISS" (Physik, 7 Phasen):
 *   1. Zahl + Einheit: Toleranz absolut und relativ; gleichwertige Einheiten (km und m, MN und kN, km/s und m/s); eine Einheit einer
 *      anderen Grösse ist falsch; gültige Ziffern (`sigFigs`, D17) — zählen, lesen, prüfen;
 *   2. der Arkusz: Phasen mit Zweck, Aufgaben aufgelöst zu ihren gebundenen Fragen (`@name`), nichts fehlt; die gebundenen Karten stehen
 *      nicht in `lib.cards()`;
 *   3. Schritt für Schritt: jede Stufe einzeln geprüft (Formel aus Bausteinen, Zwischenwerte, Endwert), der erste falsche Schritt;
 *   4. Selbstkontrolle: nur das Ergebnis wird gefragt, verglichen wird mit allen Werten;
 *   5. der Druck: das Blatt ohne Lösung und ohne Werte, der Schlüssel getrennt mit Zwischenwerten, Endwerten, Musterlösungen;
 *   6. der Stand beim Lernenden (`worksheet:<id>`).
 *
 *   node scripts/app-worksheet-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-worksheet-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { readWorksheet, worksheetJson } from '${app}cogita/layers/layers';
export * from '${app}cogita/worksheet/worksheetModel';
export { GAP_RULE, checkNumber, significantFigures, readSigFigs } from '${app}cogita/check';
export { readCalculation } from '${app}core/calculation';
export { checkCard } from '${app}cogita/cards';
export { memoryBase } from '${app}cogita/memoryBase';
`);
await build({ entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'e.js')).href);
await rm(workspace, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const ok = (o) => o.correct;

/* == 1. Zahl + Einheit ================================================================================================================ */
{
  const abs = { values: [785], tolerance: 5, relative: false, unit: 'N', quantity: 'Force' };
  check('absolute tolerance: 781 N and 789 N count, 779 N not', ['781', '789 N', '779'].map((g) => ok(M.checkNumber(abs, g))), [true, true, false]);
  const rel = { values: [7.67], tolerance: 0.02, relative: true, unit: 'km/s', quantity: 'Velocity' };
  check('relative tolerance 2 %: 7,6 and 7,8 km/s count, 7,4 not', ['7,6', '7,8 km/s', '7,4'].map((g) => ok(M.checkNumber(rel, g))), [true, true, false]);
  check('equivalent units: 7670 m/s = 7,67 km/s; 27 612 km/h too', ['7670 m/s', '27 612 km/h'].map((g) => ok(M.checkNumber(rel, g))), [true, true]);
  const len = { values: [408000], tolerance: 0, relative: false, unit: 'm', quantity: 'Length' };
  check('prefixes: 408 km = 408000 m = 40 800 000 cm; 408 mm is not', ['408 km', '408000', '40800000 cm', '408 mm'].map((g) => ok(M.checkNumber(len, g))), [true, true, true, false]);
  const force = { values: [7.6], tolerance: 0, relative: false, unit: 'MN', quantity: 'Force' };
  check('MN vs kN vs N: 7600 kN and 7,6e6 N and 7,6·10⁶ N are 7,6 MN', ['7600 kN', '7,6e6 N', '7,6·10⁶ N'].map((g) => ok(M.checkNumber(force, g))), [true, true, true]);
  const wrongKind = M.checkNumber(len, '408 kg');
  check('a unit of another quantity is wrong, with a note', [wrongKind.correct, typeof wrongKind.note === 'string' && wrongKind.note.length > 0], [false, true]);

  check('significant figures counted from what was typed', ['4,03', '4,0', '4', '0,0045', '7600', '7600,0', '7,60e6', '12 000', '-3,20 m/s'].map(M.significantFigures),
    [[3, 3], [2, 2], [1, 1], [2, 2], [2, 4], [5, 5], [3, 3], [2, 5], [3, 3]]);
  check('sigFigs read: [2,4], 3, {min,max}, garbage', [[2, 4], 3, { min: 2, max: 3 }, [4, 2], 'x', null].map(M.readSigFigs), [[2, 4], [3, 3], [2, 3], [2, 4], undefined, undefined]);
  const sig = { values: [4.03], tolerance: 0.02, relative: true, unit: 'm/s²', quantity: 'Acceleration', sigFigs: [2, 3] };
  const tooMany = M.checkNumber(sig, '4,0257');
  check('sigFigs: 4,0 and 4,03 pass; 4,0257 is right in value but wrong with a note (half credit); 4 too few',
    [ok(M.checkNumber(sig, '4,0')), ok(M.checkNumber(sig, '4,03 m/s²')), tooMany.correct, tooMany.correctness, tooMany.note?.includes('2–3'), ok(M.checkNumber(sig, '4'))],
    [true, true, false, 0.5, true, false]);
  /* 2027-01-01 — a typed calculation is worked out */
  const area = { values: [0.3], tolerance: 0, relative: false, unit: 'm²', quantity: 'Area' };
  const worked = M.checkNumber(area, '750/2500');
  check('a calculation counts as its result, and the note says it', [worked.correct, worked.note], [true, '750/2500 = 0,3.']);
  check('a calculation with a unit, another unit, a wrong one', ['750/2500 m²', '(30·100) cm²', '750/2500 kg', '750/2000'].map((g) => ok(M.checkNumber(area, g))), [true, true, false, false]);
  check('a calculation without a quantity; its first number alone does not count', [ok(M.checkNumber({ values: [0.3], tolerance: 0, relative: false }, '750 : 2500')), ok(M.checkNumber({ values: [750], tolerance: 0, relative: false }, '750/2500'))], [true, false]);
  check('calculations read', ['2+3*4', '-2^2', '2*100', '3·(4 + 1,5) m', '√(9+16)', '12 000 / 4', '10³/2', '2(3+4)', '2 x 3', '8-3', '2^-1', '1,5e3/3'].map((g) => M.readCalculation(g)?.value ?? null), [14, -4, 200, 16.5, 5, 3000, 500, 14, 6, 5, 0.5, 500]);
  check('no calculation', ['12', '-5 N', '27 km/h', '7,6·10⁶ N', '1,5·10^3 Pa', '12 N·m', '5/0', '5/', '(3+', '30 %', '', 'x', '3 4/2'].map((g) => M.readCalculation(g)), Array(13).fill(null));
  check('a result written behind "=" counts', ['750/2500 = 0,3 m²', '750/2500 = 0,4'].map((g) => ok(M.checkNumber(area, g))), [true, false]);
  const head = { ...area, inHead: true };
  const undone = M.checkNumber(head, '750/2500');
  check('without a calculator: a calculation does not count and the note says why, a fraction in lowest terms does', [undone.correct, undone.note !== undefined, ok(M.checkNumber(head, '3/10')), ok(M.checkNumber(head, '0,3'))], [false, true, true, true]);
  const gap = (accepted, extra = {}) => ({ key: 'g', answer: { form: 'gap', accepted, rule: M.GAP_RULE }, ...extra });
  check('a gap that asks for a number works it out; a fraction as the answer stays', [M.checkCard(gap(['0,3']), '750/2500').correct, M.checkCard(gap(['0.3']), '750/2500').correct, M.checkCard(gap(['3/4']), '3/4').correct, M.checkCard(gap(['0,3'], { calculator: false }), '750/2500').correct], [true, true, true, false]);
  check('sigFigs never rescue a wrong value', M.checkNumber(sig, '5,00').correctness, 0);
  check('without sigFigs nothing changes', ok(M.checkNumber({ ...sig, sigFigs: undefined }, '4,0257')), true);
}

/* == 2. Misja ISS ===================================================================================================================== */
const OWNER = '@iss/ws';
const wq = (ref, prompt, data) => ({ ref, kind: 'question', data: { prompt, scope: 'worksheet', owner: OWNER, ...data } });
const num = (answer, unit, more = {}) => ({ form: 'number', answers: [answer], unit, ...more });
const doc = {
  format: 'recreatio.cogita.course',
  kinds: [{ ref: '@iss/k/temat', name: 'Temat nauki', label: '{name}', fields: [{ key: 'name', label: 'Nazwa', type: 'line' }] }],
  entities: [
    { ref: '@iss/t-newton', kind: '@iss/k/temat', data: { name: 'II zasada dynamiki' } },
    { ref: '@iss/t-orbit', kind: '@iss/k/temat', data: { name: 'Ruch po orbicie' } },
    /* Basisfassungen der Gruppen (andere Daten: die Winda statt der Rakete) */
    { ref: '@iss/b-units', kind: 'question', data: { form: 'number', prompt: 'Ile metrów ma 2,5 km?', answers: ['2500'], unit: 'm', group: 'units' } },
    { ref: '@iss/b-weight', kind: 'question', data: { form: 'number', prompt: 'Ciężar 50 kg?', answers: ['490,5'], unit: 'N', tolerance: 0.01, relative: true, group: 'weight' } },
    { ref: '@iss/b-newton', kind: 'question', data: { form: 'number', prompt: 'Winda: przyspieszenie?', answers: ['2'], unit: 'm/s²', group: 'newton-2nd-law', about: ['@iss/t-newton'] } },
    { ref: '@iss/b-orbit', kind: 'question', data: { form: 'number', prompt: 'Prędkość orbitalna Księżyca?', answers: ['1,02'], unit: 'km/s', tolerance: 0.03, relative: true, group: 'orbit-speed', about: ['@iss/t-orbit'] } },
    { ref: '@iss/b-period', kind: 'question', data: { form: 'number', prompt: 'Okres satelity GPS?', answers: ['718'], unit: 'min', tolerance: 0.02, relative: true, group: 'period' } },
    { ref: '@iss/b-gh', kind: 'question', data: { form: 'number', prompt: 'g na wysokości 1000 km?', answers: ['7,33'], unit: 'm/s²', tolerance: 0.02, relative: true, group: 'g-height' } },
    { ref: '@iss/b-ek', kind: 'question', data: { form: 'number', prompt: 'Energia kinetyczna samochodu?', answers: ['300'], unit: 'kJ', tolerance: 0.02, relative: true, group: 'kinetic' } },
    /* Fragen des Arkusz (gebunden) */
    wq('@iss/p1-h', 'Wysokość orbity ISS w metrach', num('408000', 'm', { group: 'units' })),
    wq('@iss/p2-w', 'Ciężar astronauty (80 kg) na Ziemi', num('785', 'N', { tolerance: 0.01, relative: true, group: 'weight' })),
    wq('@iss/p3-formula', 'Złóż wzór na przyspieszenie rakiety', { form: 'build', items: ['a', '=', '(F − m·g)', '/', 'm'], extra: ['·', '+'], group: 'newton-2nd-law' }),
    wq('@iss/p3-weight', 'Ciężar rakiety', num('5,39', 'MN', { tolerance: 0.02, relative: true, group: 'weight' })),
    wq('@iss/p3-net', 'Siła wypadkowa', num('2,21', 'MN', { tolerance: 0.03, relative: true, group: 'newton-2nd-law' })),
    wq('@iss/p3-a', 'Przyspieszenie rakiety', num('4,03', 'm/s²', { tolerance: 0.03, relative: true, sigFigs: [2, 3], group: 'newton-2nd-law' })),
    wq('@iss/p4-r', 'Promień orbity', num('6779', 'km', { tolerance: 0.005, relative: true, group: 'orbit-speed' })),
    wq('@iss/p4-v', 'Prędkość ISS', num('7,67', 'km/s', { tolerance: 0.02, relative: true, group: 'orbit-speed' })),
    wq('@iss/p5-t', 'Okres obiegu ISS', num('92,6', 'min', { tolerance: 0.02, relative: true, group: 'period' })),
    wq('@iss/p6-g', 'Przyspieszenie grawitacyjne na wysokości ISS', num('8,67', 'm/s²', { tolerance: 0.02, relative: true, group: 'g-height' })),
    wq('@iss/p7-ek', 'Energia kinetyczna ISS', num('12,4', 'TJ', { tolerance: 0.03, relative: true, group: 'kinetic' }))
  ]
};
/* TJ kennt `quantities.ts` nicht: die Frage nimmt dann die Zahl ohne Einheitenvergleich (gültig, nur ohne Umrechnung). */
const SHEET = {
  name: 'Misja ISS', subject: 'fizyka', story: 'Lecisz z załogą na Międzynarodową Stację Kosmiczną.',
  data: [
    { symbol: 'g', name: 'przyspieszenie ziemskie', value: 9.81, unit: 'm/s²' },
    { symbol: 'R', name: 'promień Ziemi', value: 6371, unit: 'km' },
    { symbol: 'h', name: 'wysokość orbity ISS', value: 408, unit: 'km' },
    { symbol: 'm_r', name: 'masa rakiety', value: 549000, unit: 'kg' },
    { symbol: 'F', name: 'ciąg silników', value: 7.6, unit: 'MN' }
  ],
  phases: [
    { id: 'p1', name: 'Rozgrzewka: jednostki', purpose: 'review', tasks: [{ id: 't1', title: 'Wysokość orbity', final: '@iss/p1-h', space: 2 }] },
    { id: 'p2', name: 'Ciężar', purpose: 'review', tasks: [{ id: 't2', title: 'Astronauta na wadze', final: '@iss/p2-w', hints: ['F = m·g'] }] },
    { id: 'p3', name: 'Start rakiety', purpose: 'core', intro: 'Silniki pracują pełną mocą.', tasks: [{
      id: 't3', title: 'Przyspieszenie przy starcie', text: 'Oblicz przyspieszenie rakiety tuż po starcie.', towers: ['@iss/t-newton'], groups: ['newton-2nd-law'],
      formula: '@iss/p3-formula', steps: [{ label: 'ciężar rakiety', question: '@iss/p3-weight' }, { label: 'siła wypadkowa', question: '@iss/p3-net' }],
      final: '@iss/p3-a', hints: ['Najpierw ciężar.', 'Potem F − Q.'], solution: 'Q = m·g = 5,39 MN; F_w = 7,6 − 5,39 = 2,21 MN; a = F_w/m ≈ 4,03 m/s²', space: 6 }] },
    { id: 'p4', name: 'Na orbicie', purpose: 'core', tasks: [{
      id: 't4', title: 'Prędkość ISS', towers: ['@iss/t-orbit'], groups: ['orbit-speed'], steps: [{ label: 'promień orbity', question: '@iss/p4-r' }], final: '@iss/p4-v',
      solution: 'r = R + h = 6779 km; v = √(GM/r) ≈ 7,67 km/s', selfCheck: true }] },
    { id: 'p5', name: 'Okres obiegu', purpose: 'core', tasks: [{ id: 't5', title: 'Ile trwa okrążenie?', final: '@iss/p5-t', solution: 'T = 2πr/v ≈ 5553 s ≈ 92,6 min' }] },
    { id: 'p6', name: 'Nieważkość?', purpose: 'application', tasks: [{ id: 't6', title: 'g na wysokości ISS', final: '@iss/p6-g', selfCheck: true }] },
    { id: 'p7', name: 'Powrót', purpose: 'application', tasks: [{ id: 't7', title: 'Energia do wytracenia', final: '@iss/p7-ek' }] }
  ]
};

/* Der Arkusz reist im Kurs-JSON mit (Liste "worksheets"); "owner": "@iss/ws" löst der Import zur Kennung des Dokuments auf. */
doc.worksheets = [{ ref: OWNER, ...SHEET }];
const made = await M.memoryBase(doc);
if ('error' in made) throw new Error(made.error);
const lib = made.lib;
const stored = lib.docs('worksheet')[0];
const WSID = stored.id;
const set = await lib.cards();
const bound = await lib.contextCards(WSID);
/* Dazu eine Aufgabe, deren Frage es nicht gibt (der Import hätte sie abgelehnt). */
const full = JSON.parse(JSON.stringify(stored.data));
full.phases[6].tasks.push({ id: 't8', title: 'Pytanie bez pytania', text: 'Opisz słowami.', final: '@iss/nie-ma' });
const sheet = M.readWorksheet(WSID, full);
const look = M.cardLookup(lib, bound, set.cards);
const plan = M.planSheet(sheet, look);
const task = (id) => plan.tasks.find((p) => p.task.id === id);

{
  check('seven phases, purposes in order', plan.phases.map((p) => p.phase.purpose), ['review', 'review', 'core', 'core', 'core', 'application', 'application']);
  check('bound worksheet cards are not in lib.cards(), all in contextCards', [set.cards.some((c) => c.owner === WSID), bound.length], [false, 11]);
  check('tasks numbered through the whole sheet', plan.tasks.map((p) => p.n), [1, 2, 3, 4, 5, 6, 7, 8]);
  check('task 3: formula → two steps → final, all resolved by @name', task('t3').stages.map((s) => [s.kind, s.card !== null]), [['formula', true], ['step', true], ['step', true], ['final', true]]);
  check('a reference to nothing is reported missing; the task is not answerable', [task('t8').missing, M.answerable(task('t8'))], [['@iss/nie-ma'], false]);
  check('one phase only (class session): numbers stay those of the whole sheet', M.planSheet(sheet, look, 'p4').tasks.map((p) => p.n), [4]);
  check('the sheet round-trips through its stored shape', JSON.stringify(M.readWorksheet(WSID, M.worksheetJson(sheet))), JSON.stringify({ ...sheet, ref: undefined, authored: undefined }));
}

/* == 3. Schritt für Schritt ============================================================================================================ */
{
  const stages = M.stagesFor(task('t3'), false);
  const grade = (answers) => stages.map((s, i) => { const o = M.checkCard(s.card, answers[i]); return { correct: o.correct, correctness: o.correctness }; });
  const right = grade([['a', '=', '(F − m·g)', '/', 'm'], '5,39 MN', '2210 kN', '4,03']);
  check('all four stages right, each graded on its own (2210 kN = 2,21 MN)', right.map((r) => r.correct), [true, true, true, true]);
  check('no failing step when all are right', [M.firstFailing(right), M.taskVerdict(right)], [null, 'right']);
  const wrongStep = grade([['a', '=', '(F − m·g)', '/', 'm'], '5,39 MN', '7,6 MN', '13,8']);
  check('the first failing step is the net force (index 2), the rest still graded', [M.firstFailing(wrongStep), wrongStep.map((r) => r.correct), M.taskVerdict(wrongStep)], [2, [true, true, false, false], 'partly']);
  const wrongFormula = grade([['a', '=', 'F', '/', 'm'], '5,39 MN', '2,21 MN', '4,0']);
  check('a wrong formula from building blocks is the first failing stage', [M.firstFailing(wrongFormula), wrongFormula[0].correct], [0, false]);
  const sigFail = M.checkCard(task('t3').stages[3].card, '4,0257');
  check('the final value with too many significant figures: wrong, half credit, a note', [sigFail.correct, sigFail.correctness, typeof sigFail.note], [false, 0.5, 'string']);
  check('equivalent units through the card: 7670 m/s for 7,67 km/s; 408 km for 408000 m', [M.checkCard(task('t4').stages[1].card, '7670 m/s').correct, M.checkCard(task('t1').stages[0].card, '408 km').correct], [true, true]);
}

/* == 4. Selbstkontrolle ================================================================================================================ */
{
  check('self-check offered only where the task says so', plan.tasks.map((p) => M.canSelfCheck(p)), [false, false, false, true, false, true, false, false]);
  const self = M.stagesFor(task('t4'), true);
  check('self-check asks only the result (the final value)', self.map((s) => s.kind), ['final']);
  check('self-check on a task without final asks the last step', M.stagesFor({ ...task('t4'), stages: task('t4').stages.filter((s) => s.kind !== 'final') }, true).map((s) => s.kind), ['step']);
  check('self-check never asks the formula', M.stagesFor(task('t3'), true).map((s) => s.kind), ['final']);
  check('the comparison shows every value of the model (radius and speed)', M.answerKey(M.planSheet(sheet, look, 'p4'))[0].tasks[0].steps.map((s) => s.label), ['promień orbity']);
}

/* == 5. Druck ========================================================================================================================== */
{
  const paper = M.printSheet(plan);
  const keyPhases = M.answerKey(plan);
  const paperText = JSON.stringify(paper);
  check('the sheet has the shared data, seven phases with purpose, answer spaces and units', [paper.data.length, paper.phases.length, paper.phases[2].tasks[0].space, paper.phases[2].tasks[0].steps.map((s) => s.unit), paper.phases[2].tasks[0].final.unit, paper.phases[2].tasks[0].formula],
    [5, 7, 6, ['MN', 'MN'], 'm/s²', true]);
  check('the sheet never carries a solution or an answer value', [paperText.includes('√(GM/r)'), paperText.includes('4,03'), paperText.includes('5,39'), paperText.includes('solution')], [false, false, false, false]);
  const k3 = keyPhases[2].tasks[0];
  check('the key: formula, intermediate values with units, final, model solution', [k3.formula, k3.steps.map((s) => s.answer.split(' (')[0]), k3.final.startsWith('4,03 m/s²'), k3.solution.includes('2,21 MN')],
    ['a = (F − m·g) / m', ['5,39 MN', '2,21 MN'], true, true]);
  check('the key states the tolerance', k3.steps[0].answer.includes('±'), true);
  check('default answer space is 4 lines', paper.phases[1].tasks[0].space, 4);
}

/* == 6. Stand ========================================================================================================================== */
{
  check('the position key', M.WORKSHEET_POSITION('ws-iss'), 'worksheet:ws-iss');
  const p0 = M.sheetProgress(plan, undefined);
  check('fresh: nothing done, the next task is the first', [p0.done.size, p0.next, p0.finished], [0, 't1', false]);
  let pos;
  for (const id of ['t1', 't2', 't3', 't4', 't5', 't6']) pos = M.positionAfter(plan, pos, id, 1000);
  const p6 = M.sheetProgress(plan, pos);
  check('after six tasks: t7 next, not done (t8 is not answerable and does not count)', [p6.next, p6.finished, pos.done ?? false], ['t7', false, false]);
  pos = M.positionAfter(plan, pos, 't7', 2000);
  check('after the last answerable task the sheet is done', [M.sheetProgress(plan, pos).finished, pos.done, pos.flow, pos.visited.length], [true, true, `worksheet:${WSID}`, 7]);
  check('doing a task again keeps the set (only grows)', M.positionAfter(plan, pos, 't3', 3000).visited.length, 7);
  const onePhase = M.planSheet(sheet, look, 'p4');
  check('a phase alone does not finish the sheet', M.positionAfter(plan, undefined, onePhase.tasks[0].task.id, 1).done ?? false, false);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
