/**
 * 2026-12-04 — MITGEWUSST („implied knowledge", `src/app/cogita/implied.ts`), ohne Browser und ohne Dienst:
 *   1. die Rechnung: 1, 2, 3 Karten → 0,5 · 0,75 · 0,875; Abfall je Schritt; der stärkste Weg, nie doppelt; Gewicht je Kante;
 *      p unter 1; "needs" nur dorthin; "evidence": false; nie an die eigenen Themen;
 *   2. das Urteil: Schwelle 0,84 / 0,85; falsch oben → die Grundlage fällt von selbst zurück; eigene falsche Antwort schaltet das
 *      Thema aus, eine spätere richtige wieder an; "alwaysAsk"; „mindestens einmal richtig"; Stichprobe ≈ 10 %, fest je Termin;
 *   3. ohne Einstellung genau wie bisher (dieselbe Messung, keine neuen Felder); die Zeit bei 5 000 Karten / 50 000 Kanten;
 *   4. Wiederholung: mitgewusste Karten kommen nicht, ohne Einstellung schon; nach einem Fehler oben EINE Nachprüfung ('check') —
 *      2026-12-26 only from what the question itself names ("needs", "covers"), in a review only something already met; it can be
 *      left out without a trace, and says why in the language of the screen;
 *      eine Stichprobe mit dem Grund 'spot'; der Spieler (`skipReason`);
 *   5. Einstufung von oben nach unten (an/aus, nie eine bestehende Gutschrift), der Turm „gekonnt durch das, was darauf aufbaut",
 *      die Wiederholung von der Karte nimmt Mitgewusstes nicht, die Einstufung zählt es wie Gekonntes;
 *   6. JSON: das Beispiel der Beschreibung importiert ohne Warnung, Export ↔ Import aller Schlüssel, ohne Schlüssel kein neuer
 *      Schlüssel im Export, Warnungen (Bereich, fremde Schlüssel, Kanten ins Leere, Kreis, Schalter, „nicht eingeschaltet"),
 *      die Abschrift für MCP (`exportSetup`), die Beschreibung nennt jeden Schlüssel.
 *
 *   node scripts/app-implied-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-implied-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}cogita/implied';
export { gauge, impliedVerdict } from '${app}cogita/knowing';
export { step, knownessAt } from '${app}cogita/knowness';
export { prerequisiteGraph } from '${app}cogita/prerequisites';
export { start, answer, skip, skippedIn, whyText, whyDetail, readPlan } from '${app}cogita/revision';
export { skipReason, skipStep, questionsLeft } from '${app}cogita/flowAsk';
export { readWorld } from '${app}cogita/worldmap/wmGraph';
export { linesOf } from '${app}cogita/worldmap/wmLines';
export { stateOf } from '${app}cogita/worldmap/wmState';
export { fakeLearner } from '${app}cogita/worldmap/wmFixtures';
export { answer as placementAnswer, readExplore, isKnownSkip, newAdaptive, scopeTowers } from '${app}cogita/worldmap/wmPlacement';
export { homeRepeatPool } from '${app}cogita/worldmap/WorldPanels';
export { memoryBase } from '${app}cogita/memoryBase';
export { planImport, exportCourse, exportSetup, courseDescription, IMPLIED_EXAMPLE } from '${app}cogita/json';
export { readSettings } from '${app}cogita/store';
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
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const r4 = (x) => Math.round(x * 1e4) / 1e4;

/* -- Bausteine ----------------------------------------------------------------------------------------------------------------- */
const MIN = 60_000;
const NOW = Date.UTC(2026, 11, 4, 12);
const card = (key, about, more = {}) => ({ key, question: key, direction: '', prompt: [], answer: { form: 'one', options: ['a', 'b'], correct: [0] }, explain: [], fingerprint: '', varies: false, requires: [], about, ...more });
const dep = (parent, child, weight) => ({ parent, child, kind: 'prerequisite', impact: 0.5, ...(weight === undefined ? {} : { weight }) });
/* Zustände: eben richtig (Kenntnis 3,16 → p = 1), richtig vor 20 Minuten (0,88: „do powtórki"), falsch, teilweise. */
const fresh = () => M.step(null, { at: NOW - MIN, correctness: 1 });
const learning = () => M.step(null, { at: NOW - 20 * MIN, correctness: 1 });
const wrongAfterRight = () => M.step(M.step(null, { at: NOW - 60 * MIN, correctness: 1 }), { at: NOW - 2 * MIN, correctness: 0 });
const rightAgain = () => M.step(wrongAfterRight(), { at: NOW - MIN, correctness: 1 });
const partlyOnly = () => M.step(null, { at: NOW - 20 * MIN, correctness: 0.5 });
const rightThenPartly = () => M.step(M.step(null, { at: NOW - 60 * MIN, correctness: 1 }), { at: NOW - 20 * MIN, correctness: 0.5 });
const SET = { ...M.IMPLIED_DEFAULTS, on: true, spotCheck: 0 };
const run = (cards, states, deps, setup = SET) => M.impliedOf(cards, (k) => states[k] ?? null, M.prerequisiteGraph(deps), setup, NOW);
const val = (res, t) => r4(res.topics.get(t) ?? 0);

/* Kette T1 ← T2 ← T3 ← T4 (T2 verlangt T1 …). */
const CHAIN = [dep('T1', 'T2'), dep('T2', 'T3'), dep('T3', 'T4')];

/* == 1. Die Rechnung ============================================================================================================ */
{
  const one = run([card('a1', ['T2'])], { a1: fresh() }, CHAIN);
  const two = run([card('a1', ['T2']), card('a2', ['T2'])], { a1: fresh(), a2: fresh() }, CHAIN);
  const three = run([card('a1', ['T2']), card('a2', ['T2']), card('a3', ['T2'])], { a1: fresh(), a2: fresh(), a3: fresh() }, CHAIN);
  check('combination: 1, 2, 3 known cards above → 0.5, 0.75, 0.875 (1 − Π(1 − w·p))', [val(one, 'T1'), val(two, 'T1'), val(three, 'T1')], [0.5, 0.75, 0.875]);
  const deep = run([card('a', ['T4'])], { a: fresh() }, CHAIN);
  check('decay per step: from T4 → T3 0.5, T2 0.5·0.5·0.5 = 0.125, T1 0.03125; never to its own topic', [val(deep, 'T3'), val(deep, 'T2'), val(deep, 'T1'), val(deep, 'T4')], [0.5, 0.125, 0.0313, 0]);
  /* Raute: D verlangt B und C, beide verlangen A. */
  const DIAMOND = [dep('A', 'B'), dep('A', 'C'), dep('B', 'D'), dep('C', 'D')];
  const dia = run([card('d', ['D'])], { d: fresh() }, DIAMOND);
  check('strongest path, no double count: A reached via B and via C → 0.125 (not 1 − 0.875²)', val(dia, 'A'), 0.125);
  const diaW = run([card('d', ['D'])], { d: fresh() }, [dep('A', 'B'), dep('A', 'C', 1), dep('B', 'D'), dep('C', 'D')]);
  check('per-link weight: link A→C weight 1 makes the path via C the strongest → 0.5·1·0.5 = 0.25', val(diaW, 'A'), 0.25);
  const linkW = run([card('a', ['T2'])], { a: fresh() }, [dep('T1', 'T2', 0.8), dep('T2', 'T3')]);
  check('per-link weight on the first step: T1→T2 weight 0.8 → 0.8 (default 0.5 elsewhere)', val(linkW, 'T1'), 0.8);
  const partP = run([card('a', ['T2'])], { a: learning() }, CHAIN);
  check('p < 1: a card in the learning band (knowness 0.877) gives 0.5 · 0.877', val(partP, 'T1'), r4(0.5 * M.knownessAt(learning(), NOW)));
  /* "needs": eine Frage über T3 mit needs [T1] — nur T1 (und darunter), nicht T2 (die Voraussetzung von T3). */
  const NEEDS = [dep('T1', 'T2'), dep('T2', 'T3'), dep('T0', 'T1'), dep('T1', 'q')];
  const nd = run([card('q', ['T3'])], { q: fresh() }, NEEDS);
  check('"needs" restricts targets: T1 0.5, T0 below it 0.125, T2 (prerequisite of the topic) 0', [val(nd, 'T1'), val(nd, 'T0'), val(nd, 'T2')], [0.5, 0.125, 0]);
  const noEv = run([card('a', ['T2'], { evidence: false })], { a: fresh() }, CHAIN);
  check('"evidence": false → no evidence at all', [...noEv.topics.keys()], []);
  const partlyAbove = run([card('a', ['T2'])], { a: partlyOnly() }, CHAIN);
  check('only cards whose last answer was correct give evidence (partly correct: none)', [...partlyAbove.topics.keys()], []);
}

/* == 2. Das Urteil (welche Karten als gekonnt gelten) ============================================================================= */
{
  const base = card('b', ['T1']);
  const above = card('a', ['T2']);
  const at = (w) => run([base, above], { b: learning(), a: fresh() }, [dep('T1', 'T2', w)]);
  check('threshold: implied 0.84 < 0.85 → asked; 0.85 → skipped', [M.impliedVerdict({ impliedCards: at(0.84).cards }, 'b'), M.impliedVerdict({ impliedCards: at(0.85).cards }, 'b')], [null, 'skip']);
  const strong = (aState, bState = learning(), more = {}) => run([{ ...base, ...more }, above, card('a2', ['T2']), card('a3', ['T2'])], { b: bState, a: aState, a2: fresh(), a3: fresh() }, [dep('T1', 'T2')]);
  check('three cards above → T1 0.875 ≥ 0.85: the base card is skipped', [val(strong(fresh()), 'T1'), strong(fresh()).cards.get('b')], [0.875, 'skip']);
  const afterError = strong(M.step(fresh(), { at: NOW, correctness: 0 }));
  check('return after an error above: one card above answered wrong → T1 0.75, the base card is asked again (nothing stored)', [val(afterError, 'T1'), afterError.cards.get('b') ?? null], [0.75, null]);
  const sib = card('b2', ['T1']);
  const withSibling = (b2) => run([base, sib, above, card('a2', ['T2']), card('a3', ['T2'])], { b: learning(), b2, a: fresh(), a2: fresh(), a3: fresh() }, [dep('T1', 'T2')]);
  const offNow = withSibling(wrongAfterRight());
  const onAgain = withSibling(rightAgain());
  check('own wrong answer switches the topic off (both its cards asked), a later right answer re-enables it', [offNow.off.has('T1'), offNow.cards.get('b') ?? null, onAgain.off.has('T1'), onAgain.cards.get('b') ?? null], [true, null, false, 'skip']);
  check('"alwaysAsk": never skipped by implication', strong(fresh(), learning(), { alwaysAsk: true }).cards.get('b') ?? null, null);
  check('answered correctly at least once: never answered → asked; only partly → asked; right then partly → skipped',
    [strong(fresh(), null).cards.get('b') ?? null, strong(fresh(), partlyOnly()).cards.get('b') ?? null, strong(fresh(), rightThenPartly()).cards.get('b') ?? null], [null, null, 'skip']);
  /* Stichprobe: 4 000 Grundlagen mit je drei Karten darüber. */
  const N = 4000;
  const cards = [];
  const states = {};
  const deps = [];
  for (let i = 0; i < N; i += 1) {
    cards.push(card(`b${i}`, [`B${i}`]));
    states[`b${i}`] = learning();
    for (let j = 0; j < 3; j += 1) { cards.push(card(`a${i}-${j}`, [`A${i}`])); states[`a${i}-${j}`] = fresh(); }
    deps.push(dep(`B${i}`, `A${i}`));
  }
  const spotSet = { ...SET, spotCheck: 0.1 };
  const g = M.prerequisiteGraph(deps);
  const res1 = M.impliedOf(cards, (k) => states[k] ?? null, g, spotSet, NOW);
  const spots = [...res1.cards.values()].filter((v) => v === 'spot').length;
  check(`spot check share ≈ 10 % of implied-skipped cards (${spots} of ${res1.cards.size})`, spots / res1.cards.size > 0.085 && spots / res1.cards.size < 0.115, true);
  const res2 = M.impliedOf(cards, (k) => states[k] ?? null, g, spotSet, NOW + 3 * MIN);
  check('spot check is stable for one card within a period (another moment, same due date: same verdict for every card)', [...res1.cards].every(([k, v]) => res2.cards.get(k) === v), true);
  const answeredAgain = {};
  for (let i = 0; i < 200; i += 1) answeredAgain[`b${i}`] = M.step(states[`b${i}`], { at: NOW, correctness: 1 });
  const res3 = M.impliedOf(cards.filter((c) => c.key.startsWith('b') && Number(c.key.slice(1)) < 200 || c.key.startsWith('a')), (k) => answeredAgain[k] ?? states[k] ?? null, g, spotSet, NOW);
  const rerolled = [...Array(200).keys()].filter((i) => res1.cards.get(`b${i}`) !== res3.cards.get(`b${i}`)).length;
  check(`a new answer (new due date) is a new period: some of 200 cards change between skip and spot (${rerolled})`, rerolled > 0, true);
}

/* == 3. Ohne Einstellung wie bisher; die Zeit ===================================================================================== */
{
  const cards = [card('b', ['T1']), card('a', ['T2'])];
  const states = { b: learning(), a: fresh() };
  const g0 = M.gauge(cards, (k) => states[k] ?? null, CHAIN, NOW);
  const gNull = M.gauge(cards, (k) => states[k] ?? null, CHAIN, NOW, M.prerequisiteGraph(CHAIN), null);
  const keys = (g) => Object.keys(g).sort();
  check('setting absent: the gauge has exactly the keys it had (no implied*) and the same totals', [keys(g0), keys(gNull), [...g0.totals], g0.implied === undefined], [keys(gNull), ['askable', 'graph', 'now', 'own', 'states', 'testing', 'totals'], [...gNull.totals], true]);
  const settings = M.readSettings({ dependencies: [{ parent: 'x', child: 'y' }] });
  check('readSettings without "implied": no implied key, no weight on links (absent = today\'s behaviour)', ['implied' in settings, 'weight' in settings.dependencies[0]], [false, false]);
  check('impliedFor: absent / on:false / learner switched off → null; on → the setting', [M.impliedFor({}, {}), M.impliedFor({ implied: { ...SET, on: false } }, {}), M.impliedFor({ implied: SET }, { [M.IMPLIED_OFF]: 1 }), M.impliedFor({ implied: SET }, {})?.on], [null, null, null, true]);
  /*
    Die Zeit, alle Karten eben richtig (der teuerste Fall: jede Karte ist Zeugnis). Ein Kurs: 5 000 Themen mit je einer Karte, je
    zehn Voraussetzungen unter den 200 Themen davor (≈ 50 000 Kanten); dieselbe Welt mit eigenem Gewicht an jeder Kante (der
    Weg über den Haufen). Zum Vergleich, nur gemeldet: ein dichtes Netz (1 000 Themen, je ~50 direkte Voraussetzungen).
  */
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const course = (weighted) => {
    const deps = [];
    for (let c = 1; c < 5000; c += 1) {
      const have = new Set();
      for (let j = 0; j < Math.min(10, c); j += 1) {
        const p = Math.max(0, c - 1 - Math.floor(rnd() * Math.min(200, c)));
        if (have.has(p)) continue;
        have.add(p);
        deps.push(dep(`t${p}`, `t${c}`, weighted ? 0.5 : undefined));
      }
    }
    return deps;
  };
  const dense = () => {
    const deps = [];
    const have = new Set();
    while (deps.length < 50000) {
      const c = 1 + Math.floor(rnd() * 999);
      const p = Math.floor(rnd() * c);
      if (have.has(`${p}>${c}`)) continue;
      have.add(`${p}>${c}`);
      deps.push(dep(`t${p}`, `t${c}`));
    }
    return deps;
  };
  const bigCards = [];
  const bigStates = new Map();
  for (let i = 0; i < 5000; i += 1) { const k = `c${i}`; bigCards.push(card(k, [`t${i}`])); bigStates.set(k, fresh()); }
  const time = (deps, setup) => {
    const graph = M.prerequisiteGraph(deps);
    const runs = [];
    for (let i = 0; i < 6; i += 1) { const t0 = performance.now(); M.gauge(bigCards, (k) => bigStates.get(k) ?? null, deps, NOW, graph, setup); runs.push(performance.now() - t0); }
    cold = runs[0];
    return runs.slice(1).sort((a, b) => a - b)[2];
  };
  let cold = 0;
  const plainDeps = course(false);
  const weightedDeps = course(true);
  const off = time(plainDeps, null);
  const on = time(plainDeps, SET);
  const onCold = cold;
  const onW = time(weightedDeps, SET);
  const dDeps = dense();
  const dOff = time(dDeps, null);
  const dOn = time(dDeps, SET);
  console.log(`     gauge 5 000 cards / ${plainDeps.length} edges: off ${off.toFixed(1)} ms, on ${on.toFixed(1)} ms, on with a weight on every link ${onW.toFixed(1)} ms (median of 5 after the first); first call with a new graph ${onCold.toFixed(1)} ms`);
  console.log(`     dense net (1 000 topics, ${dDeps.length} edges, ~50 direct prerequisites each): off ${dOff.toFixed(1)} ms, on ${dOn.toFixed(1)} ms — reported only`);
  /* Allein gemessen ~20–30 ms; läuft die Prüfung neben anderen (check.mjs), wächst alles — dann gilt höchstens die Zeit der Messung ohne es. */
  const budget = Math.max(50, off);
  check('performance: implied adds well under 50 ms (5 000 cards / ~50 000 edges, uniform and per-link weights; on a loaded machine: under the gauge without it)', [on - off < budget, onW - off < budget], [true, true]);
}

/* == 4. Wiederholung und Spieler ================================================================================================= */
{
  const A1 = card('a1', ['T2']);
  const A2 = card('a2', ['T2']);
  const A3 = card('a3', ['T2']);
  const B = card('b', ['T1']);
  const all = [A1, A2, A3, B];
  const marks = { a1: [{ at: NOW - MIN, correctness: 1 }], a2: [{ at: NOW - MIN, correctness: 1 }], a3: [{ at: NOW - MIN, correctness: 1 }], b: [{ at: NOW - 20 * MIN, correctness: 1 }] };
  const deps = [dep('T1', 'T2')];
  /* what a1's question names itself; the others name nothing */
  const names = (c) => (c.key === 'a1' ? M.namedBasics({ needs: ['T1'] }) : []);
  const begin = (plan, implied, more = {}) => M.start({ plan: M.readPlan(plan, { mode: 'temporal' }), all, marks: (k) => marks[k] ?? [], deps, now: NOW, seed: 's', implied, names, ...more });
  const withOff = begin(all, null);
  const withOn = begin(all, SET);
  check('review without the setting: the base card (due, 88 %) is in the stack and asked first', [withOff.active.includes('b'), withOff.current], [true, 'b']);
  check('review with the setting: the implied-known base card is not picked', [withOn.active.includes('b'), withOn.current !== 'b'], [false, true]);
  const s0 = begin([A1], SET);
  const s1 = M.answer(s0, 0, NOW + 1000).session;
  check('wrong answer above in a review: next comes ONE card of what the question itself names, reason "check"', [s0.current, s1.current, s1.why?.reason], ['a1', 'b', 'check']);
  const s2 = M.answer(s1, 1, NOW + 2000).session;
  check('the check is one per wrong answer: after it, no further check', s2.why?.reason !== 'check', true);
  const sNo = M.answer(begin([A1], null), 0, NOW + 1000).session;
  check('without the setting a wrong answer queues no check', sNo.current === 'b', false);
  /* 2026-12-26 (owner): only what the question names itself, never the prerequisites of its topic */
  check('namedBasics: "needs" and "covers", each once, no link into another base, nothing from nothing',
    [M.namedBasics({ needs: ['T1', { value: 'T9' }, '@@other:@x'], covers: ['b', 'T1'], about: ['T2'] }), M.namedBasics({ about: ['T2'] }), M.namedBasics(null)], [['T1', 'T9', 'b'], [], []]);
  const stateOf = (known) => (k) => (known.includes(k) ? learning() : null);
  const pick = (named, known, opts) => M.checkCardFor(A1, named, all, stateOf(known), NOW, opts)?.key ?? null;
  check('checkCardFor: nothing named → nothing; the topic of "needs"; the very question of "covers"; its own topic never', [pick([], ['b']), pick(['T1'], ['b']), pick(['a3'], ['a2', 'a3']), pick(['T2', 'a1'], ['a2'])], [null, 'b', 'a3', null]);
  check('checkCardFor: on a path a question never asked may come; with metOnly (a review) never', [pick(['T1'], []), pick(['T1'], [], { metOnly: true })], ['b', null]);
  const plain = M.answer(begin([A1], SET, { names: () => [] }), 0, NOW + 1000).session;
  const noNames = M.answer(begin([A1], SET, { names: undefined }), 0, NOW + 1000).session;
  check('review: a question that names nothing brings no extra question, although its topic has a prerequisite', [plain.why?.reason === 'check', plain.current === 'b', noNames.why?.reason === 'check'], [false, false, false]);
  const unmet = M.answer(begin([A1], SET, { marks: (k) => (k === 'b' ? [] : marks[k] ?? []) }), 0, NOW + 1000).session;
  check('review: never an extra question about something not met yet', [unmet.why?.reason === 'check', unmet.current === 'b'], [false, false]);
  /* "Continue without this question" */
  const out = M.skip(s1, NOW + 2000);
  check('leaving the extra question out: no answer, no state, no step, not counted as skipped, no second one', [out.current === 'b', out.why?.reason === 'check', out.step, out.states.has('b'), out.states.size, M.skippedIn(out), out.dropped?.size ?? 0], [false, false, s1.step, false, s1.states.size, 0, 0]);
  /* the reason speaks the language of the screen, not of the app (here Polish) */
  const whyLangs = ['en', 'de', 'pl'].map((l) => [M.whyText(s1.why, NOW, l), M.whyDetail(s1.why, NOW, l).slice(0, 12)]);
  check('the reason of an extra question in the language of the screen', whyLangs, [['Extra question — on what the wrong answer builds on', 'The last ans'], ['Zusatzfrage — zu dem, worauf die falsche Antwort aufbaut', 'Die letzte A'], ['Dodatkowe pytanie — o to, na czym buduje zła odpowiedź', 'Ostatnia odp']]);
  /* Eine Stichprobe: eine Grundlage, deren Wurf unter 10 % liegt. */
  const spotState = M.step(null, { at: NOW - 20 * MIN, correctness: 1 });
  let spotKey = '';
  for (let i = 0; i < 400 && spotKey === ''; i += 1) if (M.spotRoll(`s${i}`, spotState.at + spotState.interval) < 0.1) spotKey = `s${i}`;
  const S = card(spotKey, ['T1']);
  const marksS = { ...marks, [spotKey]: [{ at: NOW - 20 * MIN, correctness: 1 }] };
  const sS = M.start({ plan: M.readPlan([S], { mode: 'temporal' }), all: [A1, A2, A3, S], marks: (k) => marksS[k] ?? [], deps, now: NOW, seed: 's', implied: { ...SET, spotCheck: 0.1 } });
  check('a spot-checked card is asked anyway, with the reason "spot"', [sS.current, sS.why?.reason], [spotKey, 'spot']);
  /* Der Spieler: still übersprungen, mit dem Grund. */
  const marksOf = Object.assign((c) => marks[c.key] ?? [], { implied: (c) => (c.key === 'b' ? 'skip' : c.key === 'x' ? 'spot' : null) });
  check('player: skipReason known / implied / spot is asked / nothing', [M.skipReason(A1, marksOf, NOW), M.skipReason(B, marksOf, NOW), M.skipReason(card('x', ['T1']), marksOf, NOW), M.skipReason(card('y', ['T1']), marksOf, NOW)], ['known', 'implied', null, null]);
  const node = { id: 'n1', type: 'question', config: { of: 'b' } };
  check('player: a question step whose card is implied-known is skipped (skipStep)', [M.skipStep(node, (id) => (id === 'b' ? B : null), marksOf, NOW), M.skipStep(node, (id) => (id === 'b' ? B : null), Object.assign((c) => marks[c.key] ?? [], {}), NOW)], [true, false]);
}

/* == 5. Weltkarte und Einstufung ================================================================================================= */
function towers(spec) {
  const ents = [];
  const cards = [];
  for (const [id, needs, n = 3] of spec) {
    ents.push({ id, kinds: ['turm'], label: `Turm ${id}`, refs: needs.map((to) => ({ field: 'wymaga', to, prerequisite: 'up', structure: 'up' })) });
    for (let i = 0; i < n; i += 1) {
      ents.push({ id: `q/${id}/${i}`, kinds: ['question'], label: `Frage ${id} ${i + 1}`, refs: [{ field: 'about', to: id }] });
      cards.push({ key: `q/${id}/${i}`, question: `q/${id}/${i}`, about: [id] });
    }
  }
  return { entries: ents, cards, flows: [] };
}
{
  const WORLD = towers([['A', []], ['B', ['A']], ['C', ['B']], ['X', []]]);
  const open = ({ placed = {}, levels = {}, knowness = {}, implied = new Set() } = {}) => {
    const world = M.readWorld(WORLD);
    const lines = M.linesOf(world, []);
    const learner = { ...M.fakeLearner({ levels, knowness }), placed: (p) => placed[p] ?? 0, impliedSkip: (k) => implied.has(k) };
    return { world, lines, state: M.stateOf(world, lines, learner, { levels: 1, knownShare: 1, openAt: null }) };
  };
  const ctxOf = (w) => ({ world: w.world, state: w.state, scope: new Set(['A', 'B', 'C', 'X']), cardsOf: (p) => w.world.places.get(p)?.cards ?? [], lastAnswered: () => 0, rules: [], random: () => 0.5 });
  const cfg = { streak: 1, errors: 2, recheck: 2 };
  const ask = { place: 'C', card: 'q/C/0', recheck: false };
  const w0 = open();
  const on = M.placementAnswer(ctxOf(w0), M.newAdaptive(), ask, true, { ...cfg, topDown: true });
  const off = M.placementAnswer(ctxOf(w0), M.newAdaptive(), ask, true, { ...cfg, topDown: false });
  check('placement top-down on: passing C credits C and the towers it requires (A, B), bottom first; X untouched', [on.credit, on.below, on.run.credited], ['C', ['A', 'B'], ['C', 'A', 'B']]);
  check('placement top-down off (default): only C', [off.credit, off.below ?? null, off.run.credited], ['C', null, ['C']]);
  const wPlaced = open({ placed: { A: 5 } });
  check('placement top-down never lowers an existing credit: A already credited is not credited again', M.placementAnswer(ctxOf(wPlaced), M.newAdaptive(), ask, true, { ...cfg, topDown: true }).below, ['B']);
  const wConq = open({ levels: { A: 1 } });
  check('placement top-down skips conquered towers', M.placementAnswer(ctxOf(wConq), M.newAdaptive(), ask, true, { ...cfg, topDown: true }).below, ['B']);
  /* Der Turm A: alle Karten mitgewusst (eine davon im Lernen) → „gekonnt durch das, was darauf aufbaut". */
  const wImp = open({ knowness: { 'q/A/0': 0.5 }, implied: new Set(['q/A/0', 'q/A/1', 'q/A/2', 'q/B/0']) });
  const psA = wImp.state.places.get('A');
  const psB = wImp.state.places.get('B');
  check('map: tower A known through what builds on it (implied 3, byImplied), B partly (1), C nothing; conquest unchanged', [psA.implied, psA.byImplied, psB.implied, psB.byImplied ?? null, 'implied' in wImp.state.places.get('C'), psA.conquered], [3, true, 1, null, false, false]);
  check('map: the home repeat pool leaves implied-known cards out', M.homeRepeatPool(wImp.state).filter((k) => k.startsWith('q/A/')), []);
  check('placement counts an implied-known card like a known one (asked as right without asking)', [M.isKnownSkip(wImp.state, 'q/A/1'), M.isKnownSkip(wImp.state, 'q/C/0')], [true, false]);
  const wPlain = open();
  check('map without implied input: no implied keys on any tower', [...wPlain.state.places.values()].some((p) => 'implied' in p), false);
}

/* == 6. JSON ===================================================================================================================== */
{
  const made = await M.memoryBase(M.IMPLIED_EXAMPLE);
  if ('error' in made) throw new Error(made.error);
  const said = made.warnings.filter((w) => w.startsWith('Wiedza wynikająca'));
  check('the documented example imports without an implied warning', said, []);
  const s = made.lib.settings();
  check('import: settings.implied and the link weight arrive', [s.implied, s.dependencies.map((d) => d.weight)], [{ on: true, weight: 0.5, decay: 0.5, threshold: 0.85, spotCheck: 0.1, placement: true }, [0.8]]);
  const out = M.exportCourse(made.lib, 'fizyka');
  const st = out.settings[0];
  const q = (ref) => out.entities.find((e) => e.ref === ref)?.data;
  check('export: settings.implied as imported, link with @names and weight, question flags', [st.implied, st.dependencies, q('@fizyka/q/f-ma').alwaysAsk, q('@fizyka/q/jednostka').evidence, 'evidence' in q('@fizyka/q/v')],
    [M.IMPLIED_EXAMPLE.settings[0].implied, [{ parent: '@fizyka/sily', child: '@fizyka/newton2', kind: 'prerequisite', weight: 0.8 }], true, false, false]);
  const again = await M.memoryBase(out);
  if ('error' in again) throw new Error(again.error);
  const out2 = M.exportCourse(again.lib, 'fizyka');
  check('round trip: export → import → export keeps every implied key', [out2.settings[0].implied, out2.settings[0].dependencies, out2.entities.find((e) => e.ref === '@fizyka/q/f-ma').data.alwaysAsk, out2.entities.find((e) => e.ref === '@fizyka/q/jednostka').data.evidence], [st.implied, st.dependencies, true, false]);
  const cards = (await made.lib.cards()).cards;
  const fma = cards.find((c) => c.question === made.lib.byImportRef('fizyka/q/f-ma').id);
  const unit = cards.find((c) => c.question === made.lib.byImportRef('fizyka/q/jednostka').id);
  check('cards carry "alwaysAsk" / "evidence" from the question', [fma.alwaysAsk, unit.evidence, 'evidence' in fma], [true, false, false]);
  /* Die Rechnung auf der importierten Baza: f-ma (about newton2, needs kinematyka) → nur kinematyka; jednostka (evidence false) → nichts. */
  const id = (r) => made.lib.byImportRef(r).id;
  const st0 = { [fma.key]: fresh(), [unit.key]: fresh() };
  const g = M.gauge(cards, (k) => st0[k] ?? null, made.lib.dependencies(), NOW, made.lib.prerequisites(), made.lib.settings().implied);
  check('on the imported base: f-ma gives 0.5 to "Kinematyka" (its needs) and nothing to "Siły"; "jednostka" gives nothing', [r4(g.implied.get(id('fizyka/kinematyka')) ?? 0), g.implied.get(id('fizyka/sily')) ?? 0], [0.5, 0]);
  /* Ohne Schlüssel: ein Export ohne "implied" und ohne "weight". */
  const plain = { ...M.IMPLIED_EXAMPLE, settings: [{ dependencies: [{ parent: '@fizyka/sily', child: '@fizyka/newton2' }] }], entities: M.IMPLIED_EXAMPLE.entities.map((e) => ({ ...e, data: Object.fromEntries(Object.entries(e.data).filter(([k]) => k !== 'evidence' && k !== 'alwaysAsk')) })) };
  const madePlain = await M.memoryBase(plain);
  const outPlain = JSON.stringify(M.exportCourse(madePlain.lib, 'fizyka'));
  check('absent keys write nothing: no "implied", "weight", "evidence", "alwaysAsk" in the export', ['"implied"', '"weight"', '"evidence"', '"alwaysAsk"'].filter((k) => outPlain.includes(k)), []);
  check('absent keys: no implied warnings for a plain course', madePlain.warnings.filter((w) => w.startsWith('Wiedza wynikająca')), []);
  /* Warnungen. */
  const bad = {
    format: 'recreatio.cogita.course',
    entities: [{ ref: '@fizyka/q/zle', kind: 'question', data: { form: 'one', prompt: 'Źle?', options: ['a', 'b'], correct: [0], about: ['@fizyka/sily'], evidence: 'nie' } }],
    settings: [{
      implied: { on: 'yes', weight: 1.5, decay: -0.2, foo: 1 },
      dependencies: [
        { parent: '@fizyka/sily', child: '@fizyka/newton2', weight: -1 },
        { parent: '@fizyka/nie-ma', child: '@fizyka/sily' },
        { parent: 'xyz-nieznane', child: '@fizyka/sily' },
        { parent: '@fizyka/newton2', child: '@fizyka/kinematyka' },
        { parent: '@fizyka/kinematyka', child: '@fizyka/sily', weight: 'dużo' }
      ]
    }]
  };
  const plan = M.planImport(made.writer, bad);
  const ws = 'error' in plan ? [plan.error] : plan.warnings.filter((w) => w.startsWith('Wiedza wynikająca'));
  const has = (re) => ws.some((w) => re.test(w));
  check('warnings: weight/decay outside 0–1, unknown key, not a boolean', [has(/implied\.weight" = 1\.5/), has(/implied\.decay" = -0\.2/), has(/"foo"/), has(/implied\.on" nie jest true/)], [true, true, true, true]);
  check('warnings: link weight outside 0–1 and not a number; links to nothing (unknown @name, unknown id)', [has(/krawędzi 1 .*= -1/), has(/krawędzi 5 .*nie jest liczbą/), has(/krawędź 2 .*nie ma podstawy/), has(/krawędź 3 .*wskazuje wpis, którego nie ma/)], [true, true, true, true]);
  check('warnings: the link newton2 → kinematyka forms a cycle with the order of learning', has(/„Druga zasada dynamiki” → „Kinematyka”.*cykl/), true);
  check('warnings: a question flag that is not a boolean', has(/"evidence" pytania/), true);
  const planned = 'error' in plan ? null : plan.docs.find((d) => d.kind === 'settings').data;
  check('import stores only known implied keys, clamped; link weights clamped / dropped', [planned?.implied, planned?.dependencies[0].weight, 'weight' in (planned?.dependencies[4] ?? {})], [{ weight: 1, decay: 0 }, 0, false]);
  const notOn = M.planImport(madePlain.writer, { format: 'recreatio.cogita.course', entities: [{ ref: '@fizyka/q/v', kind: 'question', data: { alwaysAsk: true } }] });
  check('warning: per-question flags while "implied" is not switched on', 'error' in notOn ? notOn.error : notOn.warnings.some((w) => /settings\.implied\.on" nie jest true/.test(w)), true);
  /* Die Abschrift für MCP (get_knowledge_setup). */
  const setup = await M.exportSetup(made.lib, 'fizyka');
  check('get_knowledge_setup snapshot: settings.implied in the course, cards.implied with defaults, weighted links, flagged questions',
    [setup.course.settings[0].implied, setup.cards.implied.settings, setup.cards.implied.links, setup.cards.implied.noEvidence, setup.cards.implied.alwaysAsk],
    [M.IMPLIED_EXAMPLE.settings[0].implied, { on: true, weight: 0.5, decay: 0.5, threshold: 0.85, spotCheck: 0.1, placement: true }, [{ parent: '@fizyka/sily', child: '@fizyka/newton2', weight: 0.8 }], ['@fizyka/q/jednostka'], ['@fizyka/q/f-ma']]);
  const setupPlain = await M.exportSetup(madePlain.lib, 'fizyka');
  check('snapshot without implied: no cards.implied', 'implied' in setupPlain.cards, false);
  /* Die Beschreibung (get_import_format "knowledge-base"). */
  const text = M.courseDescription();
  const keysNamed = ['"implied"', '"on"', '"weight"', '"decay"', '"threshold"', '"spotCheck"', '"placement"', '"evidence": false', '"alwaysAsk": true', '"dependencies"', '~implied.off'].filter((k) => !text.includes(k));
  check('format description names every key', keysNamed, []);
  check('format description carries the complete example verbatim', text.includes(JSON.stringify(M.IMPLIED_EXAMPLE)), true);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
