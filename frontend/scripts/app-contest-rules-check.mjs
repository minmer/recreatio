/**
 * 2026-12-07 — DIE REGELN DER ZAWODY (`src/app/cogita/rules.ts`, `contest/contestModel.ts`, `rulesTemplates.ts`), ohne Browser und ohne Dienst:
 *   1. die Kurven: linear, logarithmisch, exponentiell — stetig, monoton, 0 → 0, 1 → 1, logarithmisch früh schnell, exponentiell spät;
 *      das alte „limited" wird als „logarithmic" gelesen;
 *   2. der Schnelligkeitsbonus: am Anfang des Fensters (Frage oder erste Antwort) voll, an seinem Ende und danach 0, dazwischen nach der
 *      Kurve des verbleibenden Anteils;
 *   3. der Abzug für die erste falsche Antwort: nur die allererste Antwort der Runde (oder: die erste falsche), zusätzlich zum Abzug
 *      für eine falsche Antwort;
 *   4. der Zeitwert einer Frage ("time"): gelesen und begrenzt; die Rundenuhr, die Uhr nach der ersten Antwort, die Anzeige der Uhr und
 *      das Bonusfenster wachsen mit ihm — live (Leinwand und Geräte lesen dieselbe Karte) und im Rennen;
 *   5. JSON: "time" auf der Karte, im Export, Warnungen der Vorschau, die Beschreibung des Formats;
 *   6. Vorlagen: das Dokument einer Vorlage (Name, Regeln, Art und Aussehen; `_`-Schlüssel und `preset` fallen weg), gleichnamige eigene.
 *
 *   node scripts/app-contest-rules-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-contest-rules-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { creditOf, DEFAULT_RULES, readRules, grow, growthOf, GROWTHS, scoreRound, timedRules, describeRules, questionRules, questionWeight, NEW_RULES, readFactor, FACTOR_MIN, FACTOR_MAX } from '${app}cogita/rules';
export { readContest, autoDecision, clockOf, scoreLive, scoreRace, rulesFor, roundDeadlineOf, answerWindow } from '${app}cogita/contest/contestModel';
export { templateData, ownNamed, readTemplate } from '${app}cogita/rulesTemplates';
export { memoryBase } from '${app}cogita/memoryBase';
export { planImport, exportCourse, courseDescription } from '${app}cogita/json';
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
const r3 = (x) => Math.round(x * 1000) / 1000;
const rules = (patch = {}) => M.readRules({ ...M.DEFAULT_RULES, ...patch, scoring: { ...M.DEFAULT_RULES.scoring, ...(patch.scoring ?? {}) } });

/* == 1. Kurven ========================================================================================================================= */
{
  const xs = Array.from({ length: 101 }, (_, i) => i / 100);
  for (const g of M.GROWTHS) {
    const ys = xs.map((x) => M.grow(g, x));
    check(`grow ${g}: 0 → 0, 1 → 1, monotone, clamped outside 0…1`, [ys[0], r3(ys[100]), ys.every((y, i) => i === 0 || y >= ys[i - 1]), M.grow(g, -1), r3(M.grow(g, 2)), M.grow(g, Number.NaN)], [0, 1, true, 0, 1, 0]);
  }
  check('grow at ½: linear 0.5, logarithmic fast early (0.74), exponential slow early (0.24)', ['linear', 'logarithmic', 'exponential'].map((g) => r3(M.grow(g, 0.5))), [0.5, 0.74, 0.24]);
  check('logarithmic and exponential are each other\'s inverse', r3(M.grow('exponential', M.grow('logarithmic', 0.3))), 0.3);
  check('growth read: old "limited" → logarithmic; unknown → linear', ['limited', 'logarithmic', 'exponential', 'linear', 'x', undefined].map(M.growthOf), ['logarithmic', 'logarithmic', 'exponential', 'linear', 'linear', 'linear']);
  const old = M.readRules({ speedBonus: { enabled: true, maxPoints: 500, growth: 'limited' }, scoring: { streakGrowth: 'limited', wrongStreakGrowth: 'exponential' } });
  check('rules read: old docs keep working', [old.speedBonus.growth, old.scoring.streakGrowth, old.scoring.wrongStreakGrowth], ['logarithmic', 'logarithmic', 'exponential']);
}

/* == 2. Schnelligkeit ================================================================================================================== */
{
  const speedRules = (growth, startMode) => rules({ speedBonus: { enabled: true, maxPoints: 1000, growth }, bonusTimer: { enabled: true, seconds: 10, startMode },
    scoring: { baseCorrect: 0, firstCorrectBonus: 0, streakBaseBonus: 0, wrongAnswerPenalty: 0, firstWrongPenalty: 0, wrongStreakBasePenalty: 0 } });
  const speedAt = (r, ats, start = 0) => { const p = M.scoreRound(r, ats.map((at, i) => ({ participant: `p${i}`, at, correctness: 1 })), start, () => []); return ats.map((_, i) => p.get(`p${i}`).speed); };
  check('speed, round start, linear: at the start full, at ¼ 750, at the end 0, after it 0', speedAt(speedRules('linear', 'round_start'), [0, 2500, 10_000, 12_000]), [1000, 750, 0, 0]);
  check('speed, logarithmic: stays high (at the middle 740), exponential: falls fast (240)', [speedAt(speedRules('logarithmic', 'round_start'), [5000])[0], speedAt(speedRules('exponential', 'round_start'), [5000])[0]], [740, 240]);
  check('speed, from the first answer: the first gets the full bonus, the window starts there', speedAt(speedRules('linear', 'first_answer'), [4000, 9000, 14_000]), [1000, 500, 0]);
  const every = ['linear', 'logarithmic', 'exponential'].map((g) => speedAt(speedRules(g, 'round_start'), [0, 1000, 3000, 6000, 9000, 10_000]));
  check('speed never rises with a later answer, for every curve', every.map((ys) => ys.every((y, i) => i === 0 || y <= ys[i - 1])), [true, true, true]);
}

/* == 2b. Teils richtig (2026-12-21) ==================================================================================================== */
{
  const r = rules({ speedBonus: { enabled: true, maxPoints: 400, growth: 'linear' }, bonusTimer: { enabled: true, seconds: 10, startMode: 'round_start' },
    scoring: { baseCorrect: 1000, firstCorrectBonus: 500, firstBonusMode: 'first_answer', streakBaseBonus: 100, wrongAnswerPenalty: 300, firstWrongPenalty: 0, wrongStreakBasePenalty: 0 } });
  const one = (correctness, at = 5000, history = [true, true]) => M.scoreRound(r, [{ participant: 'a', at, correctness }], 0, () => history).get('a');
  const p = one(0.5);
  check('partly: half right gives half the points and half the speed bonus, minus half the penalty', [p.base, p.speed, p.wrong, p.total, p.correct, p.share], [500, 100, 150, 450, false, 0.5]);
  check('partly: no streak and no "first" for a partly right answer', [p.streak, p.first], [0, 0]);
  check('partly: all right and all wrong stay as they were', [[one(1).base, one(1).wrong, one(1).share ?? null], [one(0).base, one(0).speed, one(0).wrong, one(0).share ?? null]], [[1000, 0, null], [0, 0, 300, null]]);
  const many = { answer: { form: 'many', options: ['a', 'b', 'c', 'd'], correct: [0, 2] } };
  /* 2026-12-26 — „none of these": the whole credit where none is right, none where something is; an empty answer stays none. */
  const nobody = { answer: { form: 'many', options: ['a', 'b', 'c', 'd'], correct: [] } };
  check('credit "many", none right: „none of these" → 1; one ticked, nothing → 0; „none of these" where two are right → 0',
    [M.creditOf(nobody, [-1], 1), M.creditOf(nobody, [1], 0.75), M.creditOf(nobody, [], 0), M.creditOf(many, [-1], 0.5)], [1, 0, 0, 0]);
  check('credit "many": one of two → ½; both and one wrong → ½; all ticked, none ticked, one right one wrong → 0', [[0], [0, 2, 1], [0, 1, 2, 3], [], [0, 1]].map((g) => M.creditOf(many, g, 0.5)), [0.5, 0.5, 0, 0, 0]);
  check('credit: gaps by their share; one choice and a similar word are not half right', [M.creditOf({ answer: { form: 'gap' } }, ['x', 'y'], 0.5), M.creditOf({ answer: { form: 'one' } }, 0, 0.5), M.creditOf({ answer: { form: 'text' } }, 'x', 0.7)], [0.5, 0, 0]);
}

/* == 3. Erste Antwort falsch =========================================================================================================== */
{
  const fw = (mode) => rules({ speedBonus: { enabled: false, maxPoints: 0, growth: 'linear' }, bonusTimer: { enabled: false, seconds: 10, startMode: 'round_start' },
    scoring: { baseCorrect: 100, firstCorrectBonus: 0, streakBaseBonus: 0, wrongAnswerPenalty: 10, firstWrongPenaltyMode: mode, firstWrongPenalty: 300, wrongStreakBasePenalty: 0 } });
  const round = (r, list) => { const p = M.scoreRound(r, list.map(([who, at, ok]) => ({ participant: who, at, correctness: ok ? 1 : 0 })), 0, () => []); return Object.fromEntries(list.map(([who]) => [who, [p.get(who).firstWrong, p.get(who).total]])); };
  check('first overall answer wrong: −300 on top of −10; later wrong answers only −10',
    round(fw('first_overall_answer'), [['a', 1000, false], ['b', 2000, false], ['c', 3000, true]]), { a: [300, -310], b: [0, -10], c: [0, 100] });
  check('first overall answer right: nobody pays the extra penalty', round(fw('first_overall_answer'), [['a', 1000, true], ['b', 2000, false]]), { a: [0, 100], b: [0, -10] });
  check('mode "first wrong": the first WRONG answer pays it, even when not the first answer', round(fw('first_wrong'), [['a', 1000, true], ['b', 2000, false], ['c', 3000, false]]), { a: [0, 100], b: [300, -310], c: [0, -10] });
  check('"first" is by time, not by the order of arrival', round(fw('first_overall_answer'), [['late', 5000, true], ['early', 1000, false]]), { late: [0, 100], early: [300, -310] });
}

/* == 4. Zeitwert einer Frage =========================================================================================================== */
{
  check('readFactor: numbers and "1,5" read, clamped to 0.2…10, 1 and nonsense → none', [2, '1,5', 0.05, 40, 1, 0, -2, 'x', null, undefined].map(M.readFactor), [2, 1.5, 0.2, 10, undefined, undefined, undefined, undefined, undefined, undefined]);
  const r = rules({ roundTimer: { enabled: true, seconds: 20, onExpire: 'reveal' }, actionTimer: { enabled: true, seconds: 8, onExpire: 'reveal' }, bonusTimer: { enabled: true, seconds: 10, startMode: 'round_start' } });
  const t2 = M.timedRules(r, 2);
  check('timedRules ×2: round, action and bonus clocks double; nothing else changes', [t2.roundTimer.seconds, t2.actionTimer.seconds, t2.bonusTimer.seconds, t2.nextQuestion.seconds, t2.scoring.baseCorrect], [40, 16, 20, r.nextQuestion.seconds, r.scoring.baseCorrect]);
  check('timedRules without a factor (or 1) is the same object', [M.timedRules(r, undefined) === r, M.timedRules(r, 1) === r, M.rulesFor(r, {}) === r], [true, true, true]);
  check('round deadline of a question: ×time; none without a round clock', [M.roundDeadlineOf(r, { time: 0.5 }, 1000), M.roundDeadlineOf(r, {}, 1000), M.roundDeadlineOf(rules({ roundTimer: { enabled: false, seconds: 20, onExpire: 'none' } }), { time: 3 }, 0)], [11_000, 21_000, null]);

  /* Ein Strom: eine Frage mit "time": 2, zwei Personen; die erste Antwort startet die Uhr. */
  let seq = 0;
  const ev = (kind, at, plain = null, body = null) => ({ seq: ++seq, kind, at, plain, body });
  const card = (key, time) => ({ key, prompt: [{ text: key }], answer: { form: 'one', options: ['a', 'b'], correct: 0 }, explain: [], fingerprint: '', ...(time === undefined ? {} : { time }) });
  const live = rules({ firstAnswerAction: 'start_timer', allAnsweredAction: 'none', roundTimer: { enabled: true, seconds: 30, onExpire: 'reveal' }, actionTimer: { enabled: true, seconds: 5, onExpire: 'reveal' },
    speedBonus: { enabled: true, maxPoints: 1000, growth: 'linear' }, bonusTimer: { enabled: true, seconds: 10, startMode: 'round_start' }, scoring: { baseCorrect: 0, firstCorrectBonus: 0, streakBaseBonus: 0 } });
  const config = (mode) => ({ v: 1, title: 'T', mode, rules: live, libraryId: 'L', viewKey: 'V', towers: ['t'], cards: ['k0', 'k1'], order: 'tower', raceSeconds: 120, hostPublic: 'P', hostPrivate: 'Q' });
  const join = (id, at) => ev('join', at, { participant: id, publicKey: 'pk', hasKey: true, rtt: 100 }, { name: id, team: null });
  const answer = (id, index, at, reaction) => ev('answer', at, { participant: id, index }, { participant: id, index, given: 0, reaction, shownAt: at - reaction, rtt: 100 });
  const slow = card('k0', 2);
  const startsAt = 10_000;
  const base = [ev('config', 0, null, config('live')), join('a', 1), join('b', 2),
    ev('question', 3, null, { index: 0, key: 'k0', total: 2, card: slow, startsAt, deadline: M.roundDeadlineOf(live, slow, startsAt) })];
  const s1 = M.readContest([...base, answer('a', 0, startsAt + 4000, 4000)]);
  check('live, time 2: the round deadline doubles (30 s → 60 s)', s1.current.deadline - startsAt, 60_000);
  const d = M.autoDecision(s1, startsAt + 4100, 1000);
  check('live, time 2: the clock after the first answer doubles (5 s → 10 s after the reaction)', [d.kind, d.deadline - startsAt], ['timer', 14_000]);
  const s2 = M.readContest([...base, answer('a', 0, startsAt + 4000, 4000), ev('timer', startsAt + 4200, null, { index: 0, deadline: d.deadline }), answer('b', 0, startsAt + 9000, 9000)]);
  check('live, time 2: the shown clock spans 10 s; the answer window ends with it', [M.clockOf(s2, s2.current, startsAt + 5000)?.span, M.answerWindow(s2.current, s2.timers.get(0))], [10_000, 14_000]);
  const scored = M.scoreLive(s2, s2.current, slow, (c, g) => (c.answer.correct === g ? 1 : 0));
  check('live, time 2: the speed window doubles (10 s → 20 s): 4 s → 800, 9 s → 550', scored.results.map((x) => [x.participant, x.points?.speed]), [['a', 800], ['b', 550]]);
  const plain = card('k0');
  const s3 = M.readContest([ev('config', 0, null, config('live')), join('a', 1), join('b', 2),
    ev('question', 3, null, { index: 0, key: 'k0', total: 2, card: plain, startsAt, deadline: M.roundDeadlineOf(live, plain, startsAt) }), answer('a', 0, startsAt + 4000, 4000)]);
  check('live, without "time": everything as before (30 s, 5 s, speed 600)', [s3.current.deadline - startsAt, M.autoDecision(s3, startsAt + 4100, 1000).deadline - startsAt, M.scoreLive(s3, s3.current, plain, () => 1).results[0].points.speed], [30_000, 9000, 600]);

  /* Das Rennen: das Bonusfenster jeder Frage mit ihrem Zeitwert. */
  const race = M.readContest([ev('config', 0, null, config('race')), join('a', 1),
    answer('a', 0, 5000, 5000), answer('a', 1, 11_000, 5000)]);
  const raced = M.scoreRace(race, [card('k0'), card('k1', 2)], () => 1, 1e12);
  check('race: 5 s into a plain question → 500, into a question with "time": 2 → 750', raced.marks.map((m) => m.points), [500, 750]);
}

/* == 4b. Difficulty and work (2026-12-21) ============================================================================================ */
{
  check('difficulty and time: decimal numbers, 1 (or left out, or a word) = ordinary', [0.75, 1.35, '1,125', 1, 'hard', 40, 0.01, undefined].map((x) => M.readFactor(x) ?? null), [0.75, 1.35, 1.125, null, null, 10, 0.2, null]);
  check('worth: difficulty × time, below 1 less, above 1 more', [{}, { difficulty: 0.75 }, { time: 0.5 }, { difficulty: 1.35 }, { difficulty: 1.25, time: 1.25 }].map((q) => M.questionWeight(q)), [1, 0.75, 0.5, 1.35, 1.5625]);
  const n = M.readRules(M.NEW_RULES);
  const h = M.questionRules(n, { difficulty: 1.5, time: 2 });
  check('"difficulty": 1.5 with "time": 2: points and speed ×3, its clocks ×2; penalty, first and streak as they are',
    [h.scoring.baseCorrect, h.speedBonus.maxPoints, h.roundTimer.seconds, h.bonusTimer.seconds, h.scoring.wrongAnswerPenalty, h.scoring.firstCorrectBonus, h.scoring.streakBaseBonus],
    [3000, 1500, n.roundTimer.seconds * 2, n.bonusTimer.seconds * 2, n.scoring.wrongAnswerPenalty, n.scoring.firstCorrectBonus, n.scoring.streakBaseBonus]);
  const off = M.readRules({ ...M.NEW_RULES, scoring: { ...M.NEW_RULES.scoring, byDifficulty: false, byWork: false } });
  check('both switched off: every question is worth the same, the clocks still follow "time"', [M.questionRules(off, { difficulty: 2.5, time: 3 }).scoring.baseCorrect, M.questionRules(off, { difficulty: 2.5, time: 3 }).roundTimer.seconds], [1000, off.roundTimer.seconds * 3]);
  check('sessions made before: longer questions bring no more than they did', [M.readRules({}).scoring.byWork, M.questionRules(M.readRules({}), { time: 3 }).scoring.baseCorrect], [false, 1000]);
  const WORTH = /worth more or fewer|mehr oder weniger Punkte|więcej albo mniej punktów/;
  check('the rules say it in words', [M.describeRules(n).some((l) => WORTH.test(l)), M.describeRules(off).some((l) => WORTH.test(l))], [true, false]);
}

/* == 5. JSON =========================================================================================================================== */
{
  const doc = {
    format: 'recreatio.cogita.course',
    kinds: [{ ref: '@z/k/temat', name: 'Temat', label: '{name}', fields: [{ key: 'name', label: 'Nazwa', type: 'line' }] }],
    entities: [
      { ref: '@z/temat', kind: '@z/k/temat', data: { name: 'Temat' } },
      { ref: '@z/q/dlugie', kind: 'question', data: { form: 'one', prompt: 'Długie?', options: ['a', 'b'], correct: [0], about: ['@z/temat'], time: 2.5, difficulty: 1.35 } },
      { ref: '@z/q/krotkie', kind: 'question', data: { form: 'truefalse', prompt: 'Krótkie?', value: true, about: ['@z/temat'], time: 0.5 } },
      { ref: '@z/q/zwykle', kind: 'question', data: { form: 'one', prompt: 'Zwykłe?', options: ['a', 'b'], correct: [0], about: ['@z/temat'] } }
    ]
  };
  const made = await M.memoryBase(doc);
  if ('error' in made) throw new Error(made.error);
  const timeWarnings = (ws) => ws.filter((w) => w.includes('"time"'));
  check('a course with valid "time" imports without a time warning', timeWarnings(made.warnings), []);
  const cards = (await made.lib.cards()).cards;
  const byPrompt = (p) => cards.find((c) => c.prompt[0]?.text === p);
  check('cards carry their time value; without the key none', [byPrompt('Długie?')?.time, byPrompt('Krótkie?')?.time, 'time' in (byPrompt('Zwykłe?') ?? {})], [2.5, 0.5, false]);
  check('cards carry their difficulty; without the key none', [byPrompt('Długie?')?.difficulty, 'difficulty' in (byPrompt('Zwykłe?') ?? {})], [1.35, false]);
  const out = M.exportCourse(made.lib, 'z');
  check('export writes "difficulty" as imported', out.entities.filter((e) => e.kinds?.includes('question')).map((e) => e.data.difficulty ?? null).sort(), [1.35, null, null]);
  check('export writes "time" as imported, nothing for a question without it', out.entities.filter((e) => e.kinds?.includes('question')).map((e) => e.data.time ?? null).sort(), [0.5, 2.5, null]);
  const bad = { ...doc, entities: [...doc.entities, { ref: '@z/q/zle', kind: 'question', data: { form: 'one', prompt: 'Złe?', options: ['a', 'b'], correct: [0], time: 'długo', difficulty: 'awful' } },
    { ref: '@z/q/za', kind: 'question', data: { form: 'one', prompt: 'Za długie?', options: ['a', 'b'], correct: [0], time: 40 } }] };
  const plan = M.planImport(made.writer, bad);
  const ws = 'error' in plan ? [plan.error] : plan.warnings;
  check('warnings: "time" not a number; "time" outside 0.2–10 (counts as 10)', [ws.some((w) => w.includes('Złe?') && w.includes('"time"')), ws.some((w) => w.includes('Za długie?') && w.includes('10'))], [true, true]);
  check('warning: a word as "difficulty" names the question, the key and the word', ws.some((w) => w.includes('Złe?') && w.includes('"difficulty"') && w.includes('"awful"')), true);
  const text = M.courseDescription();
  check('format description explains "difficulty"', ['"difficulty": 1.5', '3000'].filter((k) => !text.includes(k)), []);
  check('format description explains "time"', ['"time"', '0,2–10'].filter((k) => !text.includes(k)), []);
}

/* == 6. Vorlagen ======================================================================================================================= */
{
  const r = rules({ scoring: { firstWrongPenalty: 200 } });
  const data = M.templateData({ name: 'Stare', preset: 'sprint_race', mode: 'simultaneous', _ref: '@x/r', extra: 1 }, '  Szybki quiz ', r, { mode: 'race', theme: 'neon', raceMinutes: 7 });
  check('template doc: name trimmed, rules read, contest part, unknown keys kept, preset and _keys dropped',
    [data.name, data.rules.scoring.firstWrongPenalty, data.contest, data.extra, 'preset' in data, '_ref' in data], ['Szybki quiz', 200, { mode: 'race', theme: 'neon', raceMinutes: 7 }, 1, false, false]);
  const list = [M.readTemplate({ id: '1', data: { name: 'Quiz' } }, 'L', '', true), M.readTemplate({ id: '2', data: { name: 'Obcy' } }, 'M', 'Inna', false)];
  check('own template with the same name (any case) is found for overwriting; another base\'s is not', [M.ownNamed(list, ' quiz ')?.id, M.ownNamed(list, 'obcy')], ['1', undefined]);
  check('an old preset doc reads with its rules and no contest part', [M.readTemplate({ id: '3', data: { name: 'X', preset: 'first_strike', rules: { scoring: { streakGrowth: 'limited' } } } }, 'L', '', true).rules.scoring.streakGrowth, M.readTemplate({ id: '3', data: {} }, 'L', '', true).contest], ['logarithmic', null]);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
