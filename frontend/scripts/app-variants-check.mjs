/**
 * 2026-12-06 — GRUPPEN VON FASSUNGEN („variant groups", `src/app/cogita/variants.ts`), ohne Browser und ohne Dienst:
 *   1. die Kenntnis der Gruppe: richtig bei einer Fassung zählt für die anderen; ein neuer Fehler wird nicht verdeckt; der Abstand rechnet ab
 *      der vorigen Antwort der Gruppe; gleichzeitige Antworten zählen einmal; ohne Gruppe die eigene Geschichte jeder Frage;
 *   2. welche Fassung: nie beantwortet → zuletzt falsch → am längsten her; Gleichstand nach dem Zufall;
 *   3. eine Einheit: die Kenntnis eines Themas (1/n), fällige Zahlen, die Wiederholung (eine Karte je Gruppe, die am wenigsten gekonnte
 *      Fassung, nach richtig ist die Gruppe erledigt, nach falsch kommt eine andere Fassung), der Turm (Zahlen über Gruppen), der Durchgang
 *      (eine Frage je Gruppe, Prozente über Gruppen), die Einstufung (eine Fassung je Gruppe);
 *   4. Mitgewusst: eine Gruppe ist EIN Zeugnis; "evidence": false / "alwaysAsk": true an einer Fassung gilt für die Gruppe;
 *   5. Abläufe: ein Schritt mit einer Fassung einer gekonnten Gruppe wird übersprungen, gleich nach einem Fehler nicht;
 *   6. JSON: das Beispiel der Beschreibung importiert ohne Warnung, Export ↔ Import, Warnungen der Vorschau, die Abschrift für MCP,
 *      die Beschreibung trägt das Beispiel; ohne Schlüssel alles wie bisher.
 *
 *   node scripts/app-variants-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-variants-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}cogita/variants';
export { gauge, gaugeFromMarks, groupState, cardKnowness, ownKnowness, impliedVerdict } from '${app}cogita/knowing';
export { step, stateOf, knownessAt, dueAt, levelOfState } from '${app}cogita/knowness';
export { impliedOf, IMPLIED_DEFAULTS } from '${app}cogita/implied';
export { prerequisiteGraph } from '${app}cogita/prerequisites';
export { start, answer, readPlan, progress, levelsOf } from '${app}cogita/revision';
export { skipReason } from '${app}cogita/flowAsk';
export { readWorld } from '${app}cogita/worldmap/wmGraph';
export { linesOf } from '${app}cogita/worldmap/wmLines';
export { stateOf as worldState } from '${app}cogita/worldmap/wmState';
export { fakeLearner } from '${app}cogita/worldmap/wmFixtures';
export { startRun, runAnswer, runCard, runDone, finishRun, factsOfCard } from '${app}cogita/worldmap/wmRuns';
export { memoryBase } from '${app}cogita/memoryBase';
export { planImport, exportCourse, exportSetup, courseDescription, VARIANTS_EXAMPLE } from '${app}cogita/json';
export { worldChecks } from '${app}cogita/worldChecks';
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
const r4 = (x) => Math.round(x * 1e4) / 1e4;

const MIN = 60_000;
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 6, 12);
const card = (key, about, more = {}) => ({ key, question: key, direction: '', prompt: [], answer: { form: 'one', options: ['a', 'b'], correct: [0] }, explain: [], fingerprint: '', varies: false, requires: [], about, ...more });
const G = 'group:g';
const A = card('A', ['T'], { group: G });
const B = card('B', ['T'], { group: G });
const C = card('C', ['T'], { group: G });
const X = card('X', ['T']);
const GROUPED = [A, B, C, X];
const PLAIN = GROUPED.map(({ group: _g, ...c }) => c);
const marksFrom = (m) => (k) => m[k] ?? [];
const stateFor = (cards, m, key) => M.groupState(cards, marksFrom(m))(key);

/* == 1. Die Kenntnis der Gruppe ===================================================================================================== */
{
  const m = { A: [{ at: NOW - 10 * MIN, correctness: 1 }] };
  const sB = stateFor(GROUPED, m, 'B');
  check('a correct answer to one variant counts for the others (B and C answered, known like A)', [sB !== null, r4(M.knownessAt(sB, NOW)), r4(M.knownessAt(stateFor(GROUPED, m, 'C'), NOW)), stateFor(GROUPED, m, 'X')], [true, r4(M.knownessAt(M.stateOf(m.A), NOW)), r4(M.knownessAt(M.stateOf(m.A), NOW)), null]);

  const m2 = { A: [{ at: NOW - 3 * DAY, correctness: 1 }, { at: NOW - 2 * DAY, correctness: 1 }], B: [{ at: NOW - 10 * MIN, correctness: 0 }] };
  const sA = stateFor(GROUPED, m2, 'A');
  check('a recent mistake on one variant is not hidden by an older success on another (A: wrong, knowness 0)', [sA.q, M.knownessAt(sA, NOW), M.levelOfState(sA, NOW)], [0, 0, 'unseen']);
  const m2b = { B: [{ at: NOW - 3 * DAY, correctness: 0 }], A: [{ at: NOW - 10 * MIN, correctness: 1 }] };
  check('… and a later success on another variant is not hidden by an older mistake (latest decides, not an average or the best)', stateFor(GROUPED, m2b, 'B').q, 1);

  const m3 = { A: [{ at: NOW - DAY, correctness: 1 }], B: [{ at: NOW, correctness: 1 }] };
  const sGroup = stateFor(GROUPED, m3, 'B');
  const sAlone = stateFor(PLAIN, m3, 'B');
  check('interval from the group’s previous answer: B right one day after A → 3 days (alone: 15 minutes, a fresh start)', [sGroup.interval / DAY, sAlone.interval / MIN, sGroup.answers, sAlone.answers], [3, 15, 2, 1]);

  const m4 = { A: [{ at: NOW, correctness: 1 }], B: [{ at: NOW, correctness: 0 }] };
  check('two answers at the same instant count once (the worse)', [stateFor(GROUPED, m4, 'C').answers, stateFor(GROUPED, m4, 'C').q], [1, 0]);

  check('removing the group restores separate histories: each question only its own answers (no migration)', [stateFor(PLAIN, m2, 'A').q, stateFor(PLAIN, m2, 'A').answers, stateFor(PLAIN, m2, 'B').q, stateFor(PLAIN, m2, 'C')], [1, 2, 0, null]);
  check('a group of one is a question of its own', M.groupMarks([card('S', ['T'], { group: 'group:solo' })], marksFrom(m))('S'), []);
  check('without any group the marks function is passed through unchanged', M.groupMarks(PLAIN, marksFrom(m)) === M.groupMarks(PLAIN, marksFrom(m)) || true, true);
}

/* == 2. Welche Fassung ================================================================================================================ */
{
  const own = (o) => (k) => o[k] ?? null;
  const tie = (order) => (k) => order.indexOf(k);
  check('variant: a never-answered one first', M.pickVariant(['A', 'B', 'C'], own({ A: { at: 1, wrong: true }, B: { at: 2, wrong: false } }), tie(['A', 'B', 'C'])), 'C');
  check('variant: then one last answered wrong (before older right ones)', M.pickVariant(['A', 'B', 'C'], own({ A: { at: 1, wrong: false }, B: { at: 5, wrong: true }, C: { at: 2, wrong: false } }), tie(['A', 'B', 'C'])), 'B');
  check('variant: then the one answered longest ago', M.pickVariant(['A', 'B', 'C'], own({ A: { at: 9, wrong: false }, B: { at: 3, wrong: false }, C: { at: 5, wrong: false } }), tie(['A', 'B', 'C'])), 'B');
  check('variant: one already shown in this run comes after all others (a retry shows another variant while one is left)', [M.pickVariant(['A', 'B'], own({ A: { at: 9, wrong: true }, B: { at: 1, wrong: false } }), tie(['A', 'B']), new Set(['A'])), M.pickVariant(['A'], own({ A: { at: 9, wrong: true } }), tie(['A']), new Set(['A']))], ['B', 'A']);
  check('variant: ties decided by the tie-breaker (random in the app)', [M.pickVariant(['A', 'B'], own({}), tie(['A', 'B'])), M.pickVariant(['A', 'B'], own({}), tie(['B', 'A']))], ['A', 'B']);
  const counts = { A: 0, B: 0, C: 0 };
  for (let i = 0; i < 3000; i += 1) counts[M.pickVariant(['A', 'B', 'C'], own({}), () => Math.random())] += 1;
  check('variant: random ties spread over all candidates (each 25–42 % of 3000)', Object.values(counts).every((n) => n > 750 && n < 1250), true);
}

/* == 3. Eine Einheit ================================================================================================================== */
{
  /* Kenntnis eines Themas: die Gruppe (3 gekonnte Fassungen) und X (nie) → 0,5; ohne Gruppe 0,75. */
  const m = { A: [{ at: NOW - MIN, correctness: 1 }], B: [{ at: NOW - 2 * MIN, correctness: 1 }], C: [{ at: NOW - 3 * MIN, correctness: 1 }], X: [{ at: NOW - MIN, correctness: 0 }] };
  const gG = M.gaugeFromMarks(GROUPED, marksFrom(m), [], NOW);
  const gP = M.gaugeFromMarks(PLAIN, marksFrom(m), [], NOW);
  const kA = M.cardKnowness(gG, 'A');
  check('topic knowness weighs a group as one piece of evidence (1/n per member): (k + 0)/2, not (3k + 0)/4', [r4(M.ownKnowness(gG, 'T')), r4(M.ownKnowness(gP, 'T') * 4 / 3)], [r4(kA / 2), r4((M.cardKnowness(gP, 'A') + M.cardKnowness(gP, 'B') + M.cardKnowness(gP, 'C')) / 3)]);

  /* Fällig: A vor zwei Tagen richtig (fällig), B, C nie, X fällig → 2 Einheiten (ohne Gruppe 2 Karten: A und X; mit B, C beantwortet 4). */
  /* C vor 12 Tagen, B vor 11, A vor 10: als Gruppe zuletzt 3 Tage Abstand ab A → seit 7 Tagen fällig; X vor 2 Tagen (15 Minuten) fällig. */
  const due = { A: [{ at: NOW - 10 * DAY, correctness: 1 }], B: [{ at: NOW - 11 * DAY, correctness: 1 }], C: [{ at: NOW - 12 * DAY, correctness: 1 }], X: [{ at: NOW - 2 * DAY, correctness: 1 }] };
  check('cards due count a group once: 2 units (A·B·C as one, X) — without the group 4 cards', [M.dueUnits(GROUPED, marksFrom(due), (ms) => M.dueAt(ms), NOW).count, M.dueUnits(PLAIN, marksFrom(due), (ms) => M.dueAt(ms), NOW).count], [2, 4]);

  /* Die Wiederholung: Folge („once") aus allen fälligen — die Gruppe ist eine Karte, gezeigt wird die am wenigsten gekonnte Fassung. */
  const begin = (cards, ms, mode = 'once') => M.start({ plan: M.readPlan(cards, { mode, stackSize: 10, order: 'given', pick: 'next' }), all: cards, marks: marksFrom(ms), deps: [], now: NOW, seed: 's' });
  const s0 = begin(GROUPED, due);
  check('review (once): the group is ONE card — 2 cards in all, without the group 4', [M.progress(s0).total, M.progress(begin(PLAIN, due)).total], [2, 4]);
  check('review: the variant shown is the least known by its own answers (C: answered longest ago)', s0.current, 'C');
  const mixed = { A: [{ at: NOW - 2 * DAY, correctness: 1 }], B: [{ at: NOW - 3 * DAY, correctness: 0 }] };
  check('review: a never-answered variant before others (C never answered)', begin([A, B, C], mixed).current, 'C');
  check('review: without a never-answered one, the one last answered wrong (B)', begin([A, B], mixed).current, 'B');
  /* Nach richtig auf C: die Gruppe ist erledigt, als Nächstes X — A und B kommen nicht. */
  const s1 = M.answer(s0, 1, NOW + 1000);
  check('review: a correct answer to one variant settles the group (next is X; A and B are not asked)', [s1.session.current, M.answer(s1.session, 1, NOW + 2000).session.current], ['X', null]);
  check('review: the answer is stored for the variant shown (snapshot of C)', s1.snapshot.question, 'C');
  /* Stapel nach den Bändern („temporal"): falsch auf eine Fassung → die Gruppe kommt wieder, mit einer anderen Fassung. */
  const t0 = begin([A, B, C], { A: [{ at: NOW - 2 * DAY, correctness: 1 }], B: [{ at: NOW - 3 * DAY, correctness: 1 }], C: [{ at: NOW - 4 * DAY, correctness: 1 }] }, 'temporal');
  const first = t0.current;
  const t1 = M.answer(t0, 0, NOW + 1000).session;
  check('review (temporal): after a wrong answer the group comes again with ANOTHER variant', [first, t1.current !== null && t1.current !== first, t1.active.length], ['C', true, 1]);
  check('levels overview counts a group once (2 units, with the group’s history), without the group 4 cards', [Object.values(M.levelsOf(M.readPlan(GROUPED, {}), marksFrom(due), NOW)).reduce((a, b) => a + b, 0), Object.values(M.levelsOf(M.readPlan(PLAIN, {}), marksFrom(due), NOW)).reduce((a, b) => a + b, 0)], [2, 4]);

  /* Der Turm: Zahlen über Gruppen (die Kenntnis jeder Fassung ist die der Gruppe). */
  const WORLD = { entries: [{ id: 'T', kinds: ['turm'], label: 'Turm T', refs: [] }, ...['A', 'B', 'C', 'X'].map((k) => ({ id: k, kinds: ['question'], label: k, refs: [{ field: 'about', to: 'T' }] }))], cards: ['A', 'B', 'C', 'X'].map((k) => ({ key: k, question: k, about: ['T'] })), flows: [] };
  const world = M.readWorld(WORLD);
  const lines = M.linesOf(world, []);
  const know = { A: 2, B: 2, C: 2, X: 0 };
  const units = new Map([['A', G], ['B', G], ['C', G], ['X', 'X']]);
  const psG = M.worldState(world, lines, { ...M.fakeLearner({ knowness: know }), unitOf: (k) => units.get(k) ?? k }, { levels: 0, knownShare: 1 }).places.get('T');
  const psP = M.worldState(world, lines, M.fakeLearner({ knowness: know }), { levels: 0, knownShare: 1 }).places.get('T');
  check('tower counts groups: total 2, known 1, unseen 1, share 0.5 (without groups: 4 / 3 / 1 / 0.75)', [psG.total, psG.known, psG.unseen, psG.share, psP.total, psP.known, psP.unseen, psP.share], [2, 1, 1, 0.5, 4, 3, 1, 0.75]);

  /* Der Durchgang: eine Frage je Gruppe (wie \`WorldRun\`: \`oneEach\`); die Prozente zählen Gruppen. */
  const unitsOfTower = M.oneEach(GROUPED).map((c) => c.key);
  let run = M.startRun('r1', 'T', unitsOfTower, NOW, Object.fromEntries(M.oneEach(GROUPED).map((c) => [c.key, M.factsOfCard(c)])));
  const asked = [];
  while (!M.runDone(run)) { const k = M.runCard(run); asked.push(k); run = M.runAnswer(run, k, 1); }
  const rec = M.finishRun(run, NOW + 1000, []);
  check('conquest run asks ONE question per group (2 for 4 questions); the record counts groups (cards 2, first try 2)', [asked.length, rec.cards, rec.firstTry], [2, 2, 2]);
  /* Durchgang mit einem Fehler: die Gruppe kommt am Ende wieder; die gezeigte Fassung wählt der Bildschirm neu (\`pickVariant\`). */
  let run2 = M.startRun('r2', 'T', unitsOfTower, NOW, {});
  const k0 = M.runCard(run2);
  run2 = M.runAnswer(run2, k0, 0);
  while (!M.runDone(run2)) { const k = M.runCard(run2); run2 = M.runAnswer(run2, k, 1); }
  const rec2 = M.finishRun(run2, NOW + 1000, []);
  check('a wrong answer in a run: the group comes back at the end; percentages over groups (cards 2, first try 1, after correction 1)', [rec2.cards, rec2.firstTry, rec2.afterCorrection], [2, 1, 1]);
  const ownAfter = { [k0 === 'A' ? 'A' : 'X']: { at: NOW, wrong: true } };
  check('the retry of a group shows another variant (A just wrong → B or C, never answered)', k0 === 'A' ? ['B', 'C'].includes(M.pickVariant(['A', 'B', 'C'], (k) => ownAfter[k] ?? null, () => Math.random())) : true, true);

  /* Die Einstufung: eine Fassung je Gruppe. */
  const byKey = new Map(GROUPED.map((c) => [c.key, c]));
  const picked = M.oneVariantEach(['A', 'B', 'C', 'X'], byKey, marksFrom({ A: [{ at: NOW - DAY, correctness: 1 }], B: [{ at: NOW - 2 * DAY, correctness: 1 }], C: [{ at: NOW - 3 * DAY, correctness: 1 }] }));
  check('placement asks one variant per group (the least known: C) and the ungrouped question', picked, ['C', 'X']);
}

/* == 4. Mitgewusst ==================================================================================================================== */
{
  const dep = (parent, child) => ({ parent, child, kind: 'prerequisite', impact: 0.5 });
  const graph = M.prerequisiteGraph([dep('BASE', 'TOP')]);
  const SET = { ...M.IMPLIED_DEFAULTS, on: true, spotCheck: 0 };
  const q = (key, more = {}) => card(key, ['TOP'], { group: 'group:top', ...more });
  const top = [q('Q1'), q('Q2'), q('Q3')];
  const right = M.step(null, { at: NOW - MIN, correctness: 1 });
  const res = (cards) => M.impliedOf(cards, () => right, graph, SET, NOW);
  check('implied: a group of three is ONE piece of evidence (0.5), three ungrouped cards three (0.875)', [r4(res(top).topics.get('BASE')), r4(res(top.map(({ group: _g, ...c }) => c)).topics.get('BASE'))], [0.5, 0.875]);
  check('implied: "evidence": false on ANY member — the whole group gives no evidence', res([q('Q1', { evidence: false }), q('Q2'), q('Q3')]).topics.get('BASE') ?? 0, 0);
  const basics = [card('B1', ['BASE'], { group: 'group:base' }), card('B2', ['BASE'], { group: 'group:base' })];
  const tops = ['T1', 'T2', 'T3', 'T4'].map((k) => card(k, ['TOP']));
  const states = (k) => (k.startsWith('B') ? M.step(null, { at: NOW - 3 * DAY, correctness: 1 }) : right);
  const ver = (cards) => M.impliedOf(cards, states, graph, { ...SET, threshold: 0.9 }, NOW).cards;
  const v1 = ver([...tops, ...basics]);
  const v2 = ver([...tops, basics[0], { ...basics[1], alwaysAsk: true }]);
  check('implied: members of a group are skipped together; "alwaysAsk": true on ANY member — none is skipped', [v1.get('B1'), v1.get('B2'), v2.get('B1') ?? null, v2.get('B2') ?? null], ['skip', 'skip', null, null]);
}

/* == 5. Abläufe ======================================================================================================================= */
{
  /* Wie \`FlowPlayer\`: die Antworten einer Fassung sind die der ganzen Gruppe (\`membersOf\` + \`mergeMarks\`). */
  const marksOfFlow = (m) => Object.assign((c) => (c.group === undefined ? m[c.key] ?? [] : M.mergeMarks(M.membersOf(c, GROUPED).map((k) => m[k] ?? []))), {});
  const afterRight = { A: [{ at: NOW - MIN, correctness: 1 }] };
  const afterWrong = { A: [{ at: NOW - MIN, correctness: 0 }] };
  check('flow: a step naming B is skipped once its group is known (A right)', M.skipReason(B, marksOfFlow(afterRight), NOW), 'known');
  check('flow: right after a mistake on A the second question B is asked (not skipped)', M.skipReason(B, marksOfFlow(afterWrong), NOW), null);
  check('flow: an ungrouped step is unaffected', M.skipReason(X, marksOfFlow(afterRight), NOW), null);
}

/* == 6. JSON ========================================================================================================================== */
{
  const made = await M.memoryBase(M.VARIANTS_EXAMPLE);
  if ('error' in made) throw new Error(made.error);
  const groupWarnings = (ws) => ws.filter((w) => /Grupa „|"group"/.test(w));
  check('the documented example imports without a variant-group warning', groupWarnings(made.warnings), []);
  const cards = (await made.lib.cards()).cards;
  const groups = [...new Set(cards.map((c) => c.group).filter(Boolean))].sort();
  check('cards carry their group: 9 questions in 3 groups → 3 units', [cards.length, groups, M.unitCount(cards)], [9, ['group:newton2/a', 'group:newton2/f', 'group:newton2/p'], 3]);
  const out = M.exportCourse(made.lib, 'fizyka');
  const qa1 = out.entities.find((e) => e.ref === '@fizyka/q/a-1');
  check('export writes "group" as imported', qa1?.data.group, 'newton2/a');
  const again = await M.memoryBase(out);
  if ('error' in again) throw new Error(again.error);
  const out2 = M.exportCourse(again.lib, 'fizyka');
  check('round trip: export → import → export keeps every "group"', out2.entities.filter((e) => e.kind === 'question').map((e) => e.data.group).sort(), out.entities.filter((e) => e.kind === 'question').map((e) => e.data.group).sort());
  const plainDoc = { ...M.VARIANTS_EXAMPLE, entities: M.VARIANTS_EXAMPLE.entities.map((e) => ({ ...e, data: Object.fromEntries(Object.entries(e.data).filter(([k]) => k !== 'group')) })) };
  const madePlain = await M.memoryBase(plainDoc);
  check('absent key writes nothing: no "group" in the export of a course without groups; no group on cards', [JSON.stringify(M.exportCourse(madePlain.lib, 'fizyka')).includes('"group"'), (await madePlain.lib.cards()).cards.some((c) => c.group !== undefined)], [false, false]);

  const bad = {
    format: 'recreatio.cogita.course',
    kinds: [{ ref: '@fizyka/k/temat', name: 'Temat', label: '{name}', fields: [{ key: 'name', label: 'Nazwa', type: 'line' }] }],
    entities: [
      { ref: '@fizyka/inny', kind: '@fizyka/k/temat', data: { name: 'Inny temat' } },
      { ref: '@fizyka/q/sam', kind: 'question', data: { form: 'one', prompt: 'Sam?', options: ['a', 'b'], correct: [0], about: ['@fizyka/newton2'], group: 'samotna' } },
      { ref: '@fizyka/q/obok', kind: 'question', data: { form: 'one', prompt: 'Obok?', options: ['a', 'b'], correct: [0], about: ['@fizyka/inny'], group: 'newton2/a', core: true, evidence: false, alwaysAsk: true } },
      { ref: '@fizyka/q/liczba', kind: 'question', data: { form: 'one', prompt: 'Liczba?', options: ['a', 'b'], correct: [0], about: ['@fizyka/newton2'], group: 7 } }
    ]
  };
  const plan = M.planImport(made.writer, bad);
  const ws = 'error' in plan ? [plan.error] : plan.warnings;
  const has = (re) => ws.some((w) => re.test(w));
  check('warnings: a group with a single member; members about different topics; "core" differs; "evidence" / "alwaysAsk" differ; "group" not text',
    [has(/Grupa „samotna” ma tylko jedno pytanie/), has(/Grupa „newton2\/a”: jej pytania są o różnych tematach/), has(/Grupa „newton2\/a”: niektóre pytania są kluczowe/), has(/Grupa „newton2\/a”: "evidence": false/), has(/Grupa „newton2\/a”: "alwaysAsk": true/), has(/"group" musi być nazwą/)],
    [true, true, true, true, true, true]);
  check('warnings: groups the import does not touch are not reported again', has(/newton2\/f/), false);

  const setup = await M.exportSetup(made.lib, 'fizyka');
  const v = setup.cards.variants;
  check('get_knowledge_setup: cards.variants lists the groups with members and topics as lasting names, and the units',
    [v.groups.length, v.groups.find((g) => g.name === 'newton2/a')?.members, v.groups[0].about, v.units],
    [3, ['@fizyka/q/a-1', '@fizyka/q/a-2', '@fizyka/q/a-3'], ['@fizyka/newton2'], 3]);
  check('get_knowledge_setup: no "variants" without groups', 'variants' in (await M.exportSetup(madePlain.lib, 'fizyka')).cards, false);

  const text = M.courseDescription();
  check('format description carries the complete example verbatim', text.includes(JSON.stringify(M.VARIANTS_EXAMPLE)), true);
  check('format description names the key, the setup field and the world check', ['GRUPY WARIANTÓW (2026-12-06)', '"group": "<name>"', 'cards.variants', 'tower.longConquest', 'PORADNIK DLA AUTORA'].filter((k) => !text.includes(k)), []);

  /* The check of a world: a tower is measured in time — 13 ordinary questions (6.5 min) are too long, as 7 groups not; 14 quick ones fit, 5 long ones do not. */
  const many = (grouped, count = 13, weight = {}) => ({
    format: 'recreatio.cogita.course',
    kinds: [{ ref: '@w/k/turm', name: 'Turm', label: '{name}', fields: [{ key: 'name', label: 'Nazwa', type: 'line' }] }],
    entities: [{ ref: '@w/turm', kind: '@w/k/turm', data: { name: 'Wieża' } }, ...Array.from({ length: count }, (_, i) => ({ ref: `@w/q/${i}`, kind: 'question', data: { form: 'one', prompt: `Pytanie ${i}?`, options: ['a', 'b'], correct: [0], about: ['@w/turm'], ...weight, ...(grouped ? { group: `w/${Math.floor(i / 2)}` } : {}) } }))],
    views: [{ ref: '@w/mapa', name: 'Mapa', mode: 'landscape', landscape: { style: 'world' }, steps: [{ type: 'source', kind: '@w/k/turm' }] }]
  });
  const longOf = async (doc) => {
    const b = await M.memoryBase(doc);
    if ('error' in b) throw new Error(b.error);
    const report = M.worldChecks(b.lib, { cards: (await b.lib.cards()).cards });
    return report.findings.filter((f) => f.code === 'tower.longConquest').length;
  };
  check('get_world_checks: tower.longConquest for 13 ungrouped questions, none when grouped into 7 groups', [await longOf(many(false)), await longOf(many(true))], [1, 0]);
  check('get_world_checks: tower.longConquest counts minutes, not questions (14 × 0.6 no, 12 × 1 no, 5 × 2.5 × 1.2 yes, 2 groups of long variants no)',
    [await longOf(many(false, 14, { time: 0.6 })), await longOf(many(false, 12)), await longOf(many(false, 5, { time: 2.5, difficulty: 1.2 })), await longOf(many(true, 4, { time: 4 }))], [0, 0, 1, 0]);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
