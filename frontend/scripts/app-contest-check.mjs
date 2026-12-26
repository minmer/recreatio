/**
 * 2026-12-02 — ZAWODY (`src/app/cogita/contest/contestModel.ts`), ohne Browser und ohne Netz:
 *   1. die Fragen: Turm für Turm, gemischt (mit Saat: dieselbe Folge), abwechselnd; je Turm höchstens N; keine doppelt;
 *   2. die Zeit: Vorlauf und Gnadenfrist nach der langsamsten Leitung, in ihren Grenzen; die Reaktionszeit, die zählt —
 *      ein langsames Netz schadet nicht, eine geschönte Zahl gewinnt höchstens die eigene Laufzeit;
 *   3. der Strom gelesen: Beitritt, Entfernen, Frage, Antworten (nur die erste je Person), Aufdecken, Befehle, Freigaben;
 *   4. zählen: „wer zuerst" nach der Reaktionszeit, nicht nach der Ankunft; zu spät zählt nicht; Summen über Runden;
 *   5. was die Regeln verlangen: Uhr nach der ersten Antwort, alle geantwortet, Ablauf erst nach der Gnadenfrist,
 *      weiter nach dem Aufdecken, Befehle des Pults; das Rennen;
 *   6. (2026-12-03) der Stand je Person: Plätze mit Gleichstand, ▲/▼, Serien, wer zuerst, Abzeichen, Auszeichnungen; die Folge
 *      der Antwortfelder überall gleich; das Thema.
 *   7. (2026-12-04) Pause (Uhren stehen, Zeiten ohne Pause), Entfernen und Wiederaufnehmen, Zusammenführen (und Lösen), Summen
 *      je Person; wie viele was antworteten (je Möglichkeit, Paar, Stelle, Lücke); die Statistik aus den Rohzeilen.
 *
 *   node scripts/app-contest-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { useLocale } from './i18n-node.mjs';

await useLocale('pl');
const workspace = await mkdtemp(join(tmpdir(), 'app-contest-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `export * from '${app}cogita/contest/contestModel';\nexport * from '${app}cogita/contest/contestStandings';\nexport * from '${app}cogita/contest/contestShares';\nexport * from '${app}cogita/contest/contestStats';\nexport * from '${app}cogita/contest/contestCuriosities';\nexport { DEFAULT_RULES, PRESETS, readRules } from '${app}cogita/rules';\n`);
await build({ entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic', loader: { '.css': 'empty' } });
const M = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let passed = 0;
let failed = 0;
const check = (name, fn) => { try { fn(); passed += 1; console.log(`ok   ${name}`); } catch (e) { failed += 1; console.log(`FAIL ${name}: ${e.message}`); } };

const card = (key, correct = 1) => ({ key, prompt: [{ text: key }], answer: { form: 'one', options: ['a', 'b', 'c'], correct }, explain: [], fingerprint: '' });
const right = (c, given) => (c.answer.correct === given ? 1 : 0);

let seq = 0;
const ev = (kind, at, plain = null, body = null) => ({ seq: ++seq, kind, at, plain, body });
const rules = (patch = {}) => M.readRules({ ...M.DEFAULT_RULES, ...patch, scoring: { ...M.DEFAULT_RULES.scoring, ...(patch.scoring ?? {}) } });
const config = (r, mode = 'live') => ({ v: 1, title: 'T', mode, rules: r, libraryId: 'L', viewKey: 'V', towers: ['t1'], cards: ['k0', 'k1'], order: 'tower', raceSeconds: 60, hostPublic: 'P', hostPrivate: 'Q' });
const join_ = (id, at, name = id) => ev('join', at, { participant: id, publicKey: 'pk', hasKey: true, rtt: 100 }, { name, team: null });
const answer = (id, index, at, given, reaction, shownAt, rtt = 100) => ev('answer', at, { participant: id, index }, { participant: id, index, given, reaction, shownAt, rtt });

try {
  /* 1 ---------------------------------------------------------------------------------------------------------------- */
  check('cards: tower by tower keeps the order of towers and cards, per tower cut from the front, no card twice', () => {
    const towers = [{ id: 'a', cards: ['1', '2', '3'] }, { id: 'b', cards: ['3', '4', '5'] }];
    assert.deepEqual(M.contestCards(towers, { order: 'tower', perTower: null, seed: 1 }), ['1', '2', '3', '4', '5']);
    assert.deepEqual(M.contestCards(towers, { order: 'tower', perTower: 2, seed: 1 }), ['1', '2', '4', '5']);
  });
  check('cards: random and alternating are seeded (same seed, same order), alternating takes one from each tower in turn', () => {
    const towers = [{ id: 'a', cards: ['a1', 'a2', 'a3'] }, { id: 'b', cards: ['b1', 'b2'] }];
    const r1 = M.contestCards(towers, { order: 'random', perTower: null, seed: 7 });
    assert.deepEqual(r1, M.contestCards(towers, { order: 'random', perTower: null, seed: 7 }));
    assert.deepEqual([...r1].sort(), ['a1', 'a2', 'a3', 'b1', 'b2']);
    const mixed = M.contestCards(towers, { order: 'mixed', perTower: null, seed: 3 });
    assert.equal(mixed.length, 5);
    assert.deepEqual(mixed.map((k) => k[0]).slice(0, 4), ['a', 'b', 'a', 'b']);
    assert.equal(M.contestCards([{ id: 'x', cards: Array.from({ length: 300 }, (_, i) => `c${i}`) }], { order: 'tower', perTower: null, seed: 1 }).length, M.MAX_QUESTIONS);
  });
  check('cards: a total is drawn at random from all towers together, seeded; tower order keeps the order inside the towers', () => {
    const towers = [{ id: 'a', cards: ['a1', 'a2', 'a3', 'a4'] }, { id: 'b', cards: ['b1', 'b2', 'b3', 'b4'] }];
    const all = ['a1', 'a2', 'a3', 'a4', 'b1', 'b2', 'b3', 'b4'];
    for (const seed of [1, 2, 3, 4, 5]) {
      const got = M.contestCards(towers, { order: 'tower', perTower: null, total: 3, seed });
      assert.equal(got.length, 3);
      assert.deepEqual(got, all.filter((k) => got.includes(k)));
      assert.deepEqual(got, M.contestCards(towers, { order: 'tower', perTower: null, total: 3, seed }));
    }
    const picked = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((seed) => M.contestCards(towers, { order: 'random', perTower: null, total: 3, seed }).map((k) => k[0])));
    assert.deepEqual([...picked].sort(), ['a', 'b']);
    assert.equal(M.contestCards(towers, { order: 'mixed', perTower: null, total: 50, seed: 1 }).length, 8);
    assert.equal(M.contestCards(towers, { order: 'random', perTower: 1, total: 6, seed: 1 }).length, 6);
  });

  /* 2 ---------------------------------------------------------------------------------------------------------------- */
  check('time: lead and grace follow the slowest line, inside their bounds', () => {
    assert.equal(M.leadTime([]), 1200);
    assert.equal(M.leadTime([100, 800]), 1800);
    assert.equal(M.leadTime([9000]), 4000);
    assert.equal(M.revealGrace([100]), 800);
    assert.equal(M.revealGrace([1200]), 1700);
    assert.equal(M.revealGrace([20_000]), 4000);
  });
  check('time: a slow network hurts little — the device reaction counts, the allowance for late show + latency is at most 2 s', () => {
    /* Frage um 10 000 sichtbar, das Gerät bekam sie 1,5 s später, tippte nach 2 s, die Antwort brauchte 0,6 s zum Dienst. */
    const a = { reaction: 2000, shownAt: 11_500, rtt: 1200 };
    assert.equal(M.effectiveReaction(a, 10_000, 11_500 + 2000 + 600), 2100);
    assert.equal(M.effectiveReaction({ reaction: 2000, shownAt: 10_300, rtt: 300 }, 10_000, 12_600), 2000);
  });
  check('time: a reaction claimed too small is raised to what the server saw minus at most 2 s; an answer before the question appeared is late', () => {
    const lie = { reaction: 50, shownAt: 10_000, rtt: 200 };
    assert.equal(M.effectiveReaction(lie, 10_000, 15_000), 4800);
    const bigRtt = { reaction: 50, shownAt: 10_000, rtt: 60_000 };
    assert.equal(M.effectiveReaction(bigRtt, 10_000, 15_000), 3000);
    assert.equal(M.effectiveReaction({ reaction: 10, shownAt: 9000, rtt: 100 }, 10_000, 9_500), Number.MAX_SAFE_INTEGER);
    assert.equal(M.inTime(Number.MAX_SAFE_INTEGER, null), true);
    assert.equal(M.inTime(10_200, 10_000), true);
    assert.equal(M.inTime(10_300, 10_000), false);
    assert.equal(M.inTime(99_999, null), true);
  });

  /* 3 ---------------------------------------------------------------------------------------------------------------- */
  const r0 = rules({ firstAnswerAction: 'none', allAnsweredAction: 'reveal', roundTimer: { enabled: true, seconds: 10, onExpire: 'reveal' }, speedBonus: { enabled: false, maxPoints: 0, growth: 'linear' }, bonusTimer: { enabled: false, seconds: 10, startMode: 'round_start' }, scoring: { baseCorrect: 100, firstCorrectBonus: 50, firstBonusMode: 'first_correct', streakBaseBonus: 0 } });
  seq = 0;
  const base = [
    ev('config', 0, null, config(r0)),
    ev('decider', 1, { tab: 'S' }),
    join_('ea', 2, 'Ala'), join_('eb', 3, 'Bob'), join_('ec', 4, 'Cyd'),
    ev('kick', 5, { participant: 'ec' }),
    ev('question', 6, null, { index: 0, total: 2, card: card('k0'), startsAt: 10_000, deadline: 20_000 }),
    /* Bob kommt zuerst an, aber Ala war schneller (schlechtes Netz). */
    answer('eb', 0, 13_200, 1, 3000, 10_000),
    answer('ea', 0, 13_900, 1, 2000, 11_000, 1500),
    answer('ea', 0, 14_000, 2, 100, 11_000)
  ];
  check('stream: joins, a kick, the question, only the first answer per person, answered from the open half', () => {
    const s = M.readContest(base);
    assert.equal(s.config.mode, 'live');
    assert.equal(s.decider.tab, 'S');
    assert.deepEqual(M.activeEntrants(s).map((e) => e.name), ['Ala', 'Bob']);
    assert.equal(s.current.index, 0);
    assert.equal(s.answers.get(0).get('ea').given, 1);
    assert.deepEqual([...s.answered.get(0)].sort(), ['ea', 'eb']);
  });

  /* 4 ---------------------------------------------------------------------------------------------------------------- */
  check('score: first means the quickest reaction, not the first packet; totals carry over rounds', () => {
    const s = M.readContest(base);
    const { results, scores } = M.scoreLive(s, s.current, card('k0'), right);
    const ala = results.find((r) => r.participant === 'ea');
    const bob = results.find((r) => r.participant === 'eb');
    assert.equal(ala.points.first, 50);
    assert.equal(bob.points.first, 0);
    assert.equal(scores[0].name, 'Ala');
    assert.equal(scores[0].total, 150);
    const revealed = M.readContest([...base, ev('reveal', 21_000, null, { index: 0, card: card('k0'), upto: seq, at: 21_000, then: 'stay', results, scores })]);
    const next = M.readContest([...base, ev('reveal', 21_000, null, { index: 0, card: card('k0'), upto: seq, at: 21_000, then: 'stay', results, scores }),
      ev('question', 22_000, null, { index: 1, total: 2, card: card('k1', 2), startsAt: 30_000, deadline: 40_000 }), answer('eb', 1, 31_000, 2, 900, 30_000)]);
    const round2 = M.scoreLive(next, next.current, card('k1', 2), right);
    assert.equal(round2.scores.find((x) => x.participant === 'eb').total, 250);
    assert.equal(round2.scores.find((x) => x.participant === 'ea').total, 150);
    assert.equal(revealed.scores.length, 2);
  });
  check('score: an answer after the round window is late and earns nothing', () => {
    const late = M.readContest([...base.slice(0, 7), answer('eb', 0, 21_500, 1, 11_000, 10_000)]);
    const { results } = M.scoreLive(late, late.current, card('k0'), right);
    assert.equal(results[0].late, true);
    assert.equal(results[0].points, null);
    assert.equal(results[0].correct, false);
  });

  /* 5 ---------------------------------------------------------------------------------------------------------------- */
  check('rules: everyone answered → reveal at once; the round clock only after the grace', () => {
    const s = M.readContest(base);
    assert.deepEqual(M.autoDecision(s, 14_100, 800), { kind: 'reveal', index: 0, then: 'stay', why: 'all' });
    const one = M.readContest(base.slice(0, 8));
    assert.equal(M.autoDecision(one, 14_000, 800).kind, 'none');
    assert.equal(M.autoDecision(one, 20_500, 800).kind, 'none');
    assert.equal(M.autoDecision(one, 20_800, 800).kind, 'reveal');
    assert.equal(M.autoDecision(M.readContest(base.slice(0, 7)), 9_000, 800).kind, 'none');
  });
  check('rules: the first answer starts the clock from its reaction; it runs out after the grace', () => {
    const rt = rules({ firstAnswerAction: 'start_timer', allAnsweredAction: 'none', actionTimer: { enabled: true, seconds: 5, onExpire: 'next' }, roundTimer: { enabled: false, seconds: 60, onExpire: 'none' } });
    seq = 0;
    const list = [ev('config', 0, null, config(rt)), ev('decider', 1, { tab: 'S' }), join_('ea', 2), join_('eb', 3),
      ev('question', 6, null, { index: 0, total: 2, card: card('k0'), startsAt: 10_000, deadline: null }), answer('ea', 0, 12_100, 1, 2000, 10_000)];
    const d = M.autoDecision(M.readContest(list), 12_200, 800);
    assert.deepEqual(d, { kind: 'timer', index: 0, deadline: 17_000 });
    const timed = M.readContest([...list, ev('timer', 12_300, null, { index: 0, deadline: 17_000 })]);
    assert.equal(M.autoDecision(timed, 17_500, 800).kind, 'none');
    assert.deepEqual(M.autoDecision(timed, 17_800, 800), { kind: 'reveal', index: 0, then: 'next', why: 'timer' });
    assert.equal(M.answerWindow(timed.current, timed.timers.get(0)), 7000);
  });
  check('rules: after a "go on" reveal the next question comes by itself; after the last one the end', () => {
    const s = M.readContest([...base, ev('reveal', 15_000, null, { index: 0, card: card('k0'), upto: 9, at: 15_000, then: 'next', results: [], scores: [] })]);
    assert.equal(M.autoDecision(s, 15_000 + M.NEXT_AFTER_REVEAL - 1, 800).kind, 'none');
    assert.deepEqual(M.autoDecision(s, 15_000 + M.NEXT_AFTER_REVEAL, 800), { kind: 'ask', index: 1 });
    const lastQ = M.readContest([...base.slice(0, 6), ev('question', 6, null, { index: 1, total: 2, card: card('k1'), startsAt: 1000, deadline: null }),
      ev('reveal', 2000, null, { index: 1, card: card('k1'), upto: 7, at: 2000, then: 'next', results: [], scores: [] })]);
    assert.deepEqual(M.autoDecision(lastQ, 2000 + M.NEXT_AFTER_REVEAL, 800), { kind: 'final' });
  });
  check('rules: three times — the question, what is left after the first answer, the wait for the next question', () => {
    const rt = rules({ firstAnswerAction: 'start_timer', allAnsweredAction: 'none', roundTimer: { enabled: true, seconds: 30, onExpire: 'next' },
      actionTimer: { enabled: true, seconds: 5, onExpire: 'next' }, nextQuestion: { mode: 'timer', seconds: 9 } });
    seq = 0;
    const list = [ev('config', 0, null, config(rt)), ev('decider', 1, { tab: 'S' }), join_('ea', 2), join_('eb', 3),
      ev('question', 6, null, { index: 0, total: 2, card: card('k0'), startsAt: 10_000, deadline: 40_000 })];
    /* nobody answered: the whole question time (30 s) counts */
    const quiet = M.readContest(list);
    assert.equal(M.autoDecision(quiet, 39_000, 800).kind, 'none');
    assert.deepEqual(M.autoDecision(quiet, 40_800, 800), { kind: 'reveal', index: 0, then: 'next', why: 'timer' });
    /* the first answer leaves 5 s — earlier than the end of the question */
    const first = [...list, answer('ea', 0, 12_100, 1, 2000, 10_000)];
    assert.deepEqual(M.autoDecision(M.readContest(first), 12_200, 800), { kind: 'timer', index: 0, deadline: 17_000 });
    /* after the reveal the next question waits the set 9 s, not the fixed 3.5 s */
    const after = M.readContest([...list, ev('reveal', 20_000, null, { index: 0, card: card('k0'), upto: 9, at: 20_000, then: 'next', results: [], scores: [] })]);
    assert.equal(M.autoDecision(after, 20_000 + 9000 - 1, 800).kind, 'none');
    assert.deepEqual(M.autoDecision(after, 20_000 + 9000, 800), { kind: 'ask', index: 1 });
  });
  check('commands: start, next (reveal first, then on), reveal once, end', () => {
    seq = 0;
    const lobby = M.readContest([ev('config', 0, null, config(r0)), join_('ea', 1)]);
    assert.deepEqual(M.commandDecision(lobby, 'start'), { kind: 'call' });
    /* 2026-12-07 — the call: waits for every device (or CALL_WAIT), a second start begins at once */
    const called = M.readContest([ev('config', 0, null, config(r0)), join_('ea', 1), join_('eb', 2), ev('call', 3, { until: 3 + M.CALL_WAIT })]);
    assert.deepEqual(M.startCall(called), { waiting: true, ready: 0, of: 2, missing: ['ea', 'eb'] });
    assert.deepEqual(M.commandDecision(called, 'start'), { kind: 'ask', index: 0 });
    assert.equal(M.callDecision(called, 10).kind, 'none');
    assert.deepEqual(M.callDecision(called, 3 + M.CALL_WAIT), { kind: 'ask', index: 0 });
    const one = M.readContest([ev('config', 0, null, config(r0)), join_('ea', 1), join_('eb', 2), ev('call', 3, { until: 3 + M.CALL_WAIT }), ev('ready', 4, { participant: 'ea' })]);
    assert.equal(M.callDecision(one, 10).kind, 'none');
    const all = M.readContest([ev('config', 0, null, config(r0)), join_('ea', 1), join_('eb', 2), ev('call', 3, { until: 3 + M.CALL_WAIT }), ev('ready', 4, { participant: 'ea' }), ev('ready', 5, { participant: 'eb' })]);
    assert.deepEqual(M.callDecision(all, 10), { kind: 'ask', index: 0 });
    const s = M.readContest(base);
    assert.equal(M.commandDecision(s, 'start').kind, 'none');
    assert.deepEqual(M.commandDecision(s, 'next'), { kind: 'reveal', index: 0, then: 'stay', why: 'host' });
    const shown = M.readContest([...base, ev('reveal', 15_000, null, { index: 0, card: card('k0'), upto: 9, at: 15_000, then: 'stay', results: [], scores: [] })]);
    assert.deepEqual(M.commandDecision(shown, 'next'), { kind: 'ask', index: 1 });
    assert.equal(M.commandDecision(shown, 'reveal').kind, 'none');
    assert.deepEqual(M.commandDecision(shown, 'end'), { kind: 'final' });
    /* Ein doppelter Klick auf „Dalej": der zweite meint die aufgedeckte Frage 0, nicht die neue Frage 1. */
    assert.deepEqual(M.commandDecision(shown, { cmd: 'next', index: 0, revealed: true }), { kind: 'ask', index: 1 });
    seq = 100;
    const asked = M.readContest([...base, ev('reveal', 15_000, null, { index: 0, card: card('k0'), upto: 9, at: 15_000, then: 'stay', results: [], scores: [] }), ev('question', 16_000, null, { index: 1, key: 'k1', total: 2, card: card('k1'), startsAt: 17_000, deadline: null })]);
    assert.equal(M.commandDecision(asked, { cmd: 'next', index: 0, revealed: true }).kind, 'none');
    assert.equal(asked.current.key, 'k1');
    assert.deepEqual(M.commandDecision(asked, { cmd: 'end', index: 0, revealed: true }), { kind: 'final' });
    assert.equal(M.phaseOf(shown, 16_000), 'reveal');
    assert.equal(M.phaseOf(s, 9_000), 'countdown');
  });
  check('race: every answer scored on its own reaction, streaks per person, totals ranked; phases', () => {
    const rr = rules({ speedBonus: { enabled: false, maxPoints: 0, growth: 'linear' }, bonusTimer: { enabled: false, seconds: 5, startMode: 'first_answer' }, scoring: { baseCorrect: 100, firstCorrectBonus: 0, streakBaseBonus: 0 } });
    seq = 0;
    const deck = [card('k0', 1), card('k1', 2)];
    const list = [ev('config', 0, null, config(rr, 'race')), join_('ea', 1, 'Ala'), join_('eb', 2, 'Bob'),
      ev('race', 3, null, { from: 0, keys: ['k0', 'k1'], total: 2, cards: deck, startsAt: 1000, endsAt: 61_000 }),
      answer('ea', 0, 3000, 1, 1500, 1000), answer('ea', 1, 5000, 0, 1500, 3200), answer('eb', 0, 4000, 1, 2500, 1000), answer('eb', 1, 7000, 2, 2500, 4200)];
    const s = M.readContest(list);
    assert.equal(s.race.cards.length, 2);
    assert.deepEqual(s.race.keys, ['k0', 'k1']);
    assert.equal(M.phaseOf(s, 500), 'countdown');
    assert.equal(M.phaseOf(s, 2000), 'race');
    const { marks, scores } = M.scoreRace(s, deck, right, s.race.endsAt);
    assert.equal(marks.length, 4);
    assert.deepEqual(scores.map((x) => [x.name, x.total, x.correct]), [['Bob', 200, 2], ['Ala', 100, 1]]);
    assert.deepEqual(M.commandDecision(M.readContest(list.slice(0, 3)), 'start'), { kind: 'call' });
    assert.equal(M.autoDecision(s, 70_000, 800).kind, 'none');
  });
  check('config: unreadable or keyless configs are refused; limits are clamped', () => {
    assert.equal(M.readConfig({ v: 1 }), null);
    assert.equal(M.readConfig(null), null);
    const c = M.readConfig({ ...config(r0), raceSeconds: 5, cards: Array.from({ length: 500 }, (_, i) => `k${i}`) });
    assert.equal(c.raceSeconds, 30);
    assert.equal(c.cards.length, M.MAX_QUESTIONS);
  });

  /* 6 ---------------------------------------------------------------------------------------------------------------- */
  const pts = (total, extra = {}) => ({ total, base: total, first: 0, speed: 0, streak: 0, wrong: 0, firstWrong: 0, wrongStreak: 0, correct: total > 0, ...extra });
  const sc = (participant, total, correct, last = null) => ({ participant, name: participant.toUpperCase(), team: null, total, correct, answered: correct, last });
  const res = (participant, correct, reaction, late = false) => ({ participant, correct, reaction, late, points: correct ? pts(100) : pts(0) });
  const q = (index, startsAt) => ev('question', startsAt - 2000, null, { index, key: `k${index}`, total: 4, card: card(`k${index}`), startsAt, deadline: startsAt + 10_000 });
  const reveal = (index, at, results, scores) => ev('reveal', at, null, { index, card: card(`k${index}`), upto: seq, at, then: 'stay', results, scores });
  const people = () => [ev('config', 0, null, config(rules())), join_('a', 1), join_('b', 2), join_('c', 3), join_('d', 4)];

  check('standings: shared places on a tie (1, 2, 2, 4)', () => {
    const p = M.placesOf([sc('a', 300, 3), sc('b', 200, 2), sc('c', 200, 2), sc('d', 100, 1)]);
    assert.deepEqual([...p.values()], [1, 2, 2, 4]);
    assert.equal(M.placesOf([sc('a', 200, 3), sc('b', 200, 2)]).get('b'), 2);
  });

  check('standings: streaks, the fastest right answer, places before and after, a lost streak, new badges', () => {
    seq = 1000;
    const r0 = reveal(0, 20_000, [res('a', true, 1800), res('b', true, 900), res('c', false, 700)], [sc('b', 150, 1), sc('a', 100, 1), sc('c', 0, 0), sc('d', 0, 0)]);
    const r1 = reveal(1, 40_000, [res('a', true, 1500), res('b', false, 800), res('c', true, 1200), res('d', true, 3000)], [sc('a', 200, 2), sc('b', 150, 1), sc('c', 100, 1), sc('d', 100, 1)]);
    const r2 = reveal(2, 60_000, [res('a', true, 2500), res('b', true, 1900), res('d', true, 1000)], [sc('a', 300, 3), sc('d', 260, 2, pts(160)), sc('b', 250, 2), sc('c', 100, 1)]);
    const s = M.readContest([...people(), q(0, 10_000), r0, q(1, 30_000), r1, q(2, 50_000), r2]);
    const rows = M.standings(s);
    const by = new Map(rows.map((r) => [r.participant, r]));
    assert.deepEqual(rows.map((r) => r.participant), ['a', 'd', 'b', 'c']);
    assert.deepEqual(rows.map((r) => r.place), [1, 2, 3, 4]);
    assert.equal(by.get('a').streak, 3); assert.equal(by.get('a').bestStreak, 3);
    assert.ok(by.get('a').badges.includes('streak3') && by.get('a').fresh.includes('streak3'));
    assert.ok(by.get('a').badges.includes('flawless'));
    assert.equal(by.get('b').streak, 1); assert.equal(by.get('b').bestStreak, 1);
    assert.equal(by.get('c').streak, 1, 'a round without an answer does not break a streak (as the points count it)');
    assert.equal(by.get('d').prevPlace, 3, 'tied third before'); assert.equal(by.get('d').place, 2);
    assert.equal(by.get('c').prevPlace, 3); assert.equal(by.get('c').place, 4);
    assert.equal(by.get('b').firsts, 1); assert.equal(by.get('c').firsts, 1); assert.equal(by.get('d').firsts, 1);
    assert.equal(by.get('d').firstNow, true, 'the fastest RIGHT answer of the shown round');
    assert.ok(by.get('b').badges.includes('lightning') && by.get('b').badges.includes('first'));
    assert.equal(by.get('a').fastest, 1500); assert.equal(by.get('a').average, Math.round((1800 + 1500 + 2500) / 3));
    assert.deepEqual(rows.map((r) => r.now), ['right', 'right', 'right', 'none']);
    assert.equal(by.get('d').last.total, 160);
  });

  check('standings: a streak that breaks is reported once, at the round where it broke', () => {
    seq = 2000;
    const r0 = reveal(0, 20_000, [res('a', true, 1000)], [sc('a', 100, 1)]);
    const r1 = reveal(1, 40_000, [res('a', true, 1000)], [sc('a', 200, 2)]);
    const r2 = reveal(2, 60_000, [res('a', false, 1000)], [sc('a', 200, 2)]);
    const rows = M.standings(M.readContest([...people(), q(0, 10_000), r0, q(1, 30_000), r1, q(2, 50_000), r2]));
    assert.equal(rows.find((r) => r.participant === 'a').lost, 2);
    assert.equal(rows.find((r) => r.participant === 'a').streak, 0);
    const later = M.standings(M.readContest([...people(), q(0, 10_000), r0, q(1, 30_000), r1, q(2, 50_000), r2, q(3, 70_000)]));
    assert.equal(later.find((r) => r.participant === 'a').lost, 0);
  });

  check('standings: arrows (place before) only while the newest round is shown revealed — never during the next question, at the end, or for a kicked person', () => {
    seq = 2500;
    const r0 = reveal(0, 20_000, [res('a', true, 1000)], [sc('a', 100, 1), sc('b', 0, 0), sc('c', 0, 0), sc('d', 0, 0)]);
    const r1 = reveal(1, 40_000, [res('d', true, 1000)], [sc('a', 100, 1), sc('d', 100, 1), sc('b', 0, 0), sc('c', 0, 0)]);
    const base = [...people(), q(0, 10_000), r0, q(1, 30_000), r1];
    const shown = new Map(M.standings(M.readContest(base)).map((r) => [r.participant, r]));
    assert.equal(shown.get('d').prevPlace, 2, 'shown round: d was tied second (0 points) …'); assert.equal(shown.get('d').place, 1, '… and now ties a for first');
    const open = M.standings(M.readContest([...base, q(2, 50_000), answer('b', 2, 51_000, 1, 1000, 50_000)]));
    assert.ok(open.every((r) => r.prevPlace === null), 'an open question shows no arrows (its result is not shown yet)');
    const ended = M.standings(M.readContest([...base, ev('scores', 60_000, null, { final: true, scores: [sc('a', 100, 1), sc('d', 100, 1), sc('b', 0, 0), sc('c', 0, 0)] })]));
    assert.ok(ended.every((r) => r.prevPlace === null), 'no arrows at the end');
    /* b kicked after round 0: c keeps its place against the same people — no arrow from a missing row. */
    const kicked = new Map(M.standings(M.readContest([...people(), q(0, 10_000), reveal(0, 20_000, [res('a', true, 1000)], [sc('a', 100, 1), sc('b', 50, 1), sc('c', 0, 0), sc('d', 0, 0)]), ev('kick', 25_000, { participant: 'b' }), q(1, 30_000),
      reveal(1, 40_000, [], [sc('a', 100, 1), sc('c', 0, 0), sc('d', 0, 0)])])).map((r) => [r.participant, r]));
    assert.equal(kicked.get('c').prevPlace, kicked.get('c').place, 'kicked person does not move the others');
  });

  check('standings: climbing 3 places in one round earns "climber"; late answers count for nothing', () => {
    seq = 3000;
    const r0 = reveal(0, 20_000, [res('a', true, 1000), res('b', true, 1000), res('c', true, 1000)], [sc('a', 300, 1), sc('b', 200, 1), sc('c', 100, 1), sc('d', 0, 0)]);
    const r1 = reveal(1, 40_000, [res('d', true, 1000), res('a', true, 9999, true)], [sc('d', 400, 1), sc('a', 300, 1), sc('b', 200, 1), sc('c', 100, 1)]);
    const by = new Map(M.standings(M.readContest([...people(), q(0, 10_000), r0, q(1, 30_000), r1])).map((r) => [r.participant, r]));
    assert.ok(by.get('d').badges.includes('climber'));
    assert.equal(by.get('a').now, 'late');
    assert.equal(by.get('a').answered, 1);
  });

  check('standings, open round on the main screen: who answered, the first by reaction time (not by arrival), kicked people gone', () => {
    seq = 4000;
    const s = M.readContest([...people(), q(0, 10_000),
      answer('a', 0, 11_900, 1, 1800, 10_000), answer('b', 0, 12_000, 1, 1300, 10_000, 900), ev('kick', 13_000, { participant: 'c' })]);
    const rows = M.standings(s);
    const by = new Map(rows.map((r) => [r.participant, r]));
    assert.equal(by.has('c'), false);
    assert.equal(by.get('a').now, 'answered'); assert.equal(by.get('d').now, 'waiting');
    assert.equal(by.get('b').firstNow, true); assert.equal(by.get('a').firstNow, false);
    assert.equal(rows.length, 3);
  });

  check('standings on a device: no joins visible — the list comes from the scores', () => {
    seq = 5000;
    const r0 = reveal(0, 20_000, [res('a', true, 1000), res('b', false, 1000)], [sc('a', 100, 1), sc('b', 0, 0)]);
    const rows = M.standings(M.readContest([ev('config', 0, null, config(rules())), q(0, 10_000), r0]));
    assert.deepEqual(rows.map((r) => [r.participant, r.name, r.place]), [['a', 'A', 1], ['b', 'B', 2]]);
  });

  check('standings in a race: streaks from the marks, no first and no place before', () => {
    seq = 6000;
    const s = M.readContest([ev('config', 0, null, config(rules(), 'race')), join_('a', 1), join_('b', 2),
      ev('mark', 10, null, { participant: 'a', index: 0, correct: true, points: 100, total: 100 }),
      ev('mark', 11, null, { participant: 'a', index: 1, correct: true, points: 100, total: 200 }),
      ev('mark', 12, null, { participant: 'a', index: 2, correct: true, points: 100, total: 300 }),
      ev('mark', 13, null, { participant: 'b', index: 0, correct: false, points: 0, total: 0 }),
      ev('scores', 14, null, { scores: [sc('a', 300, 3), sc('b', 0, 0)] })]);
    const by = new Map(M.standings(s).map((r) => [r.participant, r]));
    assert.equal(by.get('a').streak, 3); assert.ok(by.get('a').badges.includes('streak3'));
    assert.equal(by.get('a').prevPlace, null); assert.equal(by.get('a').firsts, 0); assert.equal(by.get('a').now, null);
  });

  check('awards: fastest (from 2 right), longest streak, most often first, most accurate (from 3 answers)', () => {
    const row = (participant, place, o) => ({ participant, name: participant, team: null, place, prevPlace: null, total: 0, last: null, correct: 0, answered: 0, streak: 0, bestStreak: 0, firsts: 0, fastest: null, average: null, now: null, firstNow: false, lost: 0, badges: [], fresh: [], ...o });
    const list = M.awards([row('a', 1, { correct: 4, answered: 5, bestStreak: 3, firsts: 1, average: 2100 }), row('b', 2, { correct: 2, answered: 2, bestStreak: 2, firsts: 2, average: 1400 }), row('c', 3, { correct: 1, answered: 1, average: 300 })]);
    assert.deepEqual(list.map((a) => [a.id, a.participant, a.value]), [['fastest', 'b', 1400], ['streak', 'a', 3], ['firsts', 'b', 2], ['accurate', 'a', 80]]);
    assert.deepEqual(M.awards([]), []);
  });

  check('answer tiles: the same order on the main screen and every device (from the card key), a permutation, true/false fixed', () => {
    const c = { ...card('kx'), answer: { form: 'one', options: ['a', 'b', 'c', 'd', 'e'], correct: 0 } };
    const o = M.contestOrder(c);
    assert.deepEqual(o, M.contestOrder({ ...c }));
    assert.deepEqual(o.slice().sort(), [0, 1, 2, 3, 4]);
    assert.deepEqual(M.contestOrder({ ...card('kt'), answer: { form: 'truefalse', value: true } }), [0, 1]);
    const many = new Set(Array.from({ length: 12 }, (_, i) => M.contestOrder({ ...c, key: `key${i}` }).join()));
    assert.ok(many.size > 1, 'different cards are mixed differently');
  });

  check('theme: chosen for the whole game, unknown → studio', () => {
    assert.equal(M.readConfig({ ...config(rules()), theme: 'neon' }).theme, 'neon');
    assert.equal(M.readConfig(config(rules())).theme, 'studio');
    assert.equal(M.readTheme('cyber'), 'studio');
    assert.deepEqual([...M.CONTEST_THEMES], ['studio', 'slate', 'arcade', 'neon']);
  });

  /* 7 ---------------------------------------------------------------------------------------------------------------- */
  check('pause: overlaps summed, an open pause runs to now; clocks stand, reactions leave the pause out; nothing happens by itself', () => {
    assert.equal(M.pausedBetween([{ from: 100, to: 200 }, { from: 300, to: null }], 150, 400), 150);
    assert.equal(M.pausedBetween([{ from: 100, to: 200 }], 300, 400), 0);
    seq = 0;
    const r = rules({ firstAnswerAction: 'none', allAnsweredAction: 'reveal', roundTimer: { enabled: true, seconds: 10, onExpire: 'reveal' } });
    const evs = [ev('config', 0, null, config(r)), join_('ea', 1, 'Ala'), join_('eb', 2, 'Bob'),
      ev('question', 3, null, { index: 0, total: 2, card: card('k0'), startsAt: 10_000, deadline: 20_000 }),
      ev('pause', 12_000), ev('resume', 17_000)];
    const s = M.readContest(evs);
    assert.equal(s.paused, false);
    assert.deepEqual(s.pauses, [{ from: 12_000, to: 17_000 }]);
    assert.equal(M.clockOf(s, s.current, 18_000).end, 25_000, 'the round ends 5 s later');
    /* Abgelaufen wäre sie bei 20 000 (+ Gnade); mit der Pause erst bei 25 000. */
    assert.equal(M.autoDecision(s, 21_000, 800).kind, 'none');
    assert.equal(M.autoDecision(s, 25_900, 800).kind, 'reveal');
    const open = M.readContest([...evs.slice(0, 4), ev('pause', 12_000)]);
    assert.equal(open.paused, true);
    assert.equal(M.autoDecision(open, 40_000, 800).kind, 'none', 'paused: no reveal even long after the deadline');
    /* Ala tippte nach 2 s Bildschirmzeit, die Antwort kam nach der Pause an: die Pause zählt nicht. */
    assert.equal(M.effectiveReaction({ reaction: 2000, shownAt: 10_000, rtt: 100 }, 10_000, 17_500, 5000), 2350);
  });
  check('removed and let back in: kick → removed (also for devices), readmit → active again', () => {
    seq = 0;
    const s1 = M.readContest([ev('config', 0, null, config(rules())), join_('ea', 1, 'Ala'), join_('eb', 2, 'Bob'), ev('kick', 3, { participant: 'eb' })]);
    assert.deepEqual(M.activeEntrants(s1).map((e) => e.id), ['ea']);
    assert.ok(s1.removed.has('eb'));
    assert.deepEqual(M.removedEntrants(s1).map((e) => e.id), ['eb']);
    const s2 = M.readContest([ev('config', 0, null, config(rules())), join_('ea', 1, 'Ala'), join_('eb', 2, 'Bob'), ev('kick', 3, { participant: 'eb' }), ev('readmit', 4, { participant: 'eb' })]);
    assert.deepEqual(M.activeEntrants(s2).map((e) => e.id), ['ea', 'eb']);
    assert.equal(s2.removed.size, 0);
  });
  check('merge: a new device plays as the person — first answer per question counts, earlier points come along; separate again', () => {
    seq = 0;
    const r = rules({ firstAnswerAction: 'none', allAnsweredAction: 'none', scoring: { baseCorrect: 100, firstCorrectBonus: 0, streakBaseBonus: 0 }, speedBonus: { enabled: false, maxPoints: 0, growth: 'linear' } });
    const evs = [ev('config', 0, null, config(r)), join_('ea', 1, 'Ala'), join_('eb', 2, 'Bob'),
      ev('question', 3, null, { index: 0, total: 2, card: card('k0'), startsAt: 10_000, deadline: null }),
      answer('ea', 0, 12_000, 1, 2000, 10_000),
      join_('ea2', 5, 'Ala (phone)'),
      answer('ea2', 0, 12_500, 0, 2500, 10_000)];
    const before = M.readContest(evs);
    assert.deepEqual(M.activeEntrants(before).map((e) => e.id), ['ea', 'eb', 'ea2']);
    const { scores } = M.scoreLive(before, before.current, card('k0'), right);
    const withReveal = [...evs, ev('reveal', 13_000, null, { index: 0, card: card('k0'), upto: seq, at: 13_000, then: 'stay', results: [], scores })];
    /* Später: der Gastgeber führt das Telefon mit Ala zusammen. */
    const merged = M.readContest([...withReveal, ev('alias', 14_000, { from: 'ea2', to: 'ea' }),
      ev('question', 15, null, { index: 1, total: 2, card: card('k1'), startsAt: 20_000, deadline: null }),
      answer('ea2', 1, 22_000, 1, 2000, 20_000)]);
    assert.deepEqual(M.activeEntrants(merged).map((e) => e.id), ['ea', 'eb']);
    assert.equal(M.personOf(merged, 'ea2'), 'ea');
    assert.equal(merged.answers.get(0).get('ea').device, 'ea', 'the first answer (from the old device) counts');
    assert.equal(merged.answers.get(1).get('ea').device, 'ea2');
    assert.ok(merged.answered.get(1).has('ea'));
    assert.deepEqual(M.liveDevices(merged).map((e) => e.id).sort(), ['ea', 'ea2', 'eb']);
    const folded = M.foldScores(merged, merged.scores);
    assert.deepEqual(folded.map((x) => [x.participant, x.total]).sort(), [['ea', 100], ['eb', 0]], 'ea had 100, the phone 0 (wrong) — one row');
    const next = M.scoreLive(merged, merged.current, card('k1'), right);
    assert.equal(next.scores.find((x) => x.participant === 'ea').total, 200);
    const apart = M.readContest([...withReveal, ev('alias', 14_000, { from: 'ea2', to: 'ea' }), ev('alias', 14_500, { from: 'ea2', to: 'ea2' })]);
    assert.equal(M.personOf(apart, 'ea2'), 'ea2');
    assert.equal(apart.entrants.get('ea2').mergedInto, null);
    /* Ein Kreis wird nicht befolgt. */
    const loop = M.readContest([ev('config', 0, null, config(rules())), join_('x', 1), join_('y', 2), ev('alias', 3, { from: 'x', to: 'y' }), ev('alias', 4, { from: 'y', to: 'x' })]);
    assert.equal(M.personOf(loop, 'x'), 'x');
  });
  check('shares: tally groups equal answers; per option, per right pair, per position of the order, per gap', () => {
    const tally = M.tallyOf([{ given: [2, 0] }, { given: [0, 2] }, { given: [1] }]);
    assert.deepEqual(tally, [{ given: [0, 2], count: 2 }, { given: [1], count: 1 }]);
    assert.equal(M.answeredIn(tally), 3);
    const many = { ...card('m'), answer: { form: 'many', options: ['a', 'b', 'c'], correct: [0, 2] } };
    assert.deepEqual(M.optionCounts(many, tally), [2, 1, 2]);
    /* 2026-12-26 — „none of these": counted beside the options, right only where none is right; null for every other form. */
    const withNone = M.tallyOf([{ given: [-1] }, { given: [-1] }, { given: [1] }]);
    assert.deepEqual(M.noneShare(many, withNone), { right: false, count: 2 });
    assert.deepEqual(M.optionCounts(many, withNone), [0, 1, 0]);
    assert.deepEqual(M.noneShare({ ...many, answer: { ...many.answer, correct: [] } }, withNone), { right: true, count: 2 });
    assert.equal(M.noneShare(card('n1'), withNone), null);
    const tf = { ...card('t'), answer: { form: 'truefalse', value: false } };
    assert.deepEqual(M.optionCounts(tf, M.tallyOf([{ given: true }, { given: false }, { given: false }])), [1, 2]);
    assert.ok(M.rightOption(tf, 1) && !M.rightOption(tf, 0));
    const match = { ...card('p'), answer: { form: 'match', left: ['A', 'B'], right: ['1', '2'], pairs: [[0, 0], [1, 1]] } };
    assert.deepEqual(M.pairCounts(match, M.tallyOf([{ given: [[0, 0], [1, 1]] }, { given: [[1, 1], [0, 0]] }, { given: [[0, 1], [1, 0]] }])), [2, 2]);
    const order = { ...card('o'), answer: { form: 'order', items: ['x', 'y', 'z'], shown: ['z', 'x', 'y'] } };
    assert.deepEqual(M.orderCounts(order, M.tallyOf([{ given: ['x', 'y', 'z'] }, { given: ['x', 'z', 'y'] }])), [2, 1, 1]);
    assert.deepEqual(M.gapCounts(2, M.tallyOf([{ given: ['a', 'b'] }, { given: ['a', 'x'] }]), (g) => [g[0] === 'a', g[1] === 'b']), [2, 1]);
    assert.equal(M.shareOf(1, 0), 0);
    assert.deepEqual(M.stableMix(card('s'), ['p', 'q', 'r'], 'b'), M.stableMix(card('s'), ['p', 'q', 'r'], 'b'));
  });
  check('statistics from raw rows: present or not, the time that counts (without pauses), late, streaks, firsts, a merged person once', () => {
    seq = 0;
    const r = rules({ firstAnswerAction: 'none', allAnsweredAction: 'none', roundTimer: { enabled: true, seconds: 10, onExpire: 'reveal' }, scoring: { baseCorrect: 100, firstCorrectBonus: 0, streakBaseBonus: 0 }, speedBonus: { enabled: false, maxPoints: 0, growth: 'linear' } });
    const cards = [card('k0', 1), card('k1', 2), card('k2', 0)];
    const evs = [ev('config', 0, null, config(r)), join_('ea', 1, 'Ala'), join_('eb', 2, 'Bob')];
    const reveal = (index) => { const s = M.readContest(evs); const { results, scores } = M.scoreLive(s, s.current, cards[index], right); evs.push(ev('reveal', s.current.startsAt + 11_000, null, { index, card: cards[index], upto: seq, at: s.current.startsAt + 11_000, then: 'stay', results, scores })); };
    evs.push(ev('question', 3, null, { index: 0, total: 3, card: cards[0], startsAt: 10_000, deadline: 20_000 }), answer('ea', 0, 12_100, 1, 2000, 10_000), answer('eb', 0, 13_100, 0, 3000, 10_000));
    reveal(0);
    /* Cyd kommt erst jetzt: Frage 0 war vor ihm. */
    evs.push(join_('ec', 10, 'Cyd'));
    evs.push(ev('question', 11, null, { index: 1, total: 3, card: cards[1], startsAt: 30_000, deadline: 40_000 }), ev('pause', 31_000), ev('resume', 36_000),
      answer('ea', 1, 36_600, 2, 1500, 30_000), answer('ec', 1, 37_500, 2, 2500, 30_000));
    reveal(1);
    evs.push(ev('question', 20, null, { index: 2, total: 3, card: cards[2], startsAt: 50_000, deadline: 60_000 }), answer('ea', 2, 51_000, 0, 900, 50_000), answer('eb', 2, 75_000, 0, 24_000, 50_000));
    reveal(2);
    const s = M.readContest(evs);
    const byKey = new Map(cards.map((c) => [c.key, c]));
    const rows = M.rawRows(s, right, (k, i) => byKey.get(k) ?? cards[i]);
    assert.equal(rows.length, 9, '3 questions × 3 people');
    const row = (p, q) => rows.find((x) => x.person === p && x.question === q);
    assert.equal(row('ec', 0).present, false);
    assert.equal(row('ec', 1).present, true);
    assert.equal(row('ea', 1).paused, 5000);
    assert.equal(row('ea', 1).reaction, 1500, 'the device time; the pause is not counted against Ala');
    assert.equal(row('eb', 2).late, true);
    assert.equal(row('eb', 1).device, null);
    assert.equal(row('ea', 0).points, 100);
    const st = M.sessionStats(s, rows);
    const ala = st.people.find((p) => p.person === 'ea');
    assert.equal(ala.correct, 3);
    assert.equal(ala.bestStreak, 3);
    assert.equal(ala.firsts, 3 - (row('ec', 1).reaction < row('ea', 1).reaction ? 1 : 0));
    assert.equal(st.people[0].person, 'ea');
    assert.equal(st.people.find((p) => p.person === 'ec').missed, 1, 'Cyd: question 2 missed, question 0 not there');
    assert.equal(st.highlights.streak.person, 'ea');
    assert.equal(st.questions.length, 3);
    assert.equal(st.timeline.get('ea').length, 3);
    assert.equal(st.timeline.get('ea')[2].total, 300);
    const csv = M.rawCsv(rows, ['q', 'card', 'form', 'name', 'person', 'device', 'present', 'startsAt', 'deadline', 'shownAt', 'answeredAt', 'dev', 'rtt', 'paused', 'reaction', 'answer', 'json', 'c', 'ok', 'late', 'pts'], () => 'x;y');
    assert.equal(csv.split('\n').length, 10);
    assert.ok(csv.includes('"x;y"'), 'a value with a separator is quoted');

    /* Ein GERÄT sieht weder Beitritte noch Antworten — nur, was alle sehen (Fragen, Aufdecken). Die Statistik am Ende geht trotzdem. */
    const seen = M.readContest(evs.filter((e) => e.kind !== 'join' && e.kind !== 'answer'));
    const dRows = M.rawRows(seen, right, (k, i) => seen.reveals.get(i)?.card, { person: 'ea', given: (i) => [1, 2, 0][i] });
    const d = (p, q) => dRows.find((x) => x.person === p && x.question === q);
    assert.equal(dRows.length, 9, 'the same people from the reveals');
    assert.equal(d('ec', 0).present, false, 'Cyd was not in the standing of question 0');
    assert.equal(d('ec', 1).present, true);
    assert.equal(d('ea', 1).reaction, 1500, 'the time the reveal told everyone');
    assert.equal(d('eb', 2).late, true);
    assert.equal(d('ea', 0).given, 1, 'own answer from the device');
    assert.equal(d('eb', 0).given, undefined, 'never the answers of the others');
    assert.equal(d('ea', 0).points, 100);
    const ds = M.sessionStats(seen, dRows);
    assert.deepEqual(ds.people.map((p) => [p.person, p.points, p.correct, p.bestStreak, p.place]), st.people.map((p) => [p.person, p.points, p.correct, p.bestStreak, p.place]), 'same numbers as the host');
    assert.equal(ds.people.find((p) => p.person === 'ea').name, 'Ala', 'names from the standings');
    assert.equal(ds.people.some((p) => p.removed), false);
    assert.equal(ds.questions[1].open, 11_000 - 5000, 'question 1 was open 11 s, 5 s of it paused');
    assert.equal(ds.questions[1].limit, 10_000);
    assert.equal(ds.questions[0].best.points, 100);
    assert.deepEqual(ds.timeline.get('ea').map((p) => p.gained), [100, 100, 100]);
  });

  /* 8 — 2026-12-06: Zawody für eine Klasse --------------------------------------------------------------------------- */
  check('class: the member of a join — confirmed by the service (author) or named sealed (a seat via the class link); outsiders none', () => {
    seq = 0;
    const s = M.readContest([
      ev('config', 0, null, config(rules())),
      { ...join_('ea', 1, 'Ala'), author: 'AAAA-PERSON' },
      ev('join', 2, { participant: 'eb', publicKey: 'pk', hasKey: false }, { name: 'Dawid', member: 'SEAT-D' }),
      join_('ex', 3, 'Gość')
    ]);
    assert.deepEqual([s.entrants.get('ea').member, s.entrants.get('ea').memberVerified], ['aaaa-person', true]);
    assert.deepEqual([s.entrants.get('eb').member, s.entrants.get('eb').memberVerified], ['seat-d', false]);
    assert.equal(s.entrants.get('ex').member, null);
  });
  check('class: a merge by itself only for a confirmed member (a named one could be anybody)', () => {
    seq = 0;
    const s = M.readContest([
      ev('config', 0, null, config(rules())),
      ev('join', 1, { participant: 'eb', publicKey: 'pk', hasKey: false }, { name: 'Dawid', member: 'seat-d' }),
      ev('join', 2, { participant: 'eb2', publicKey: 'pk', hasKey: false }, { name: 'Dawid', member: 'seat-d' })
    ]);
    assert.deepEqual(M.memberAliases(s), []);
  });
  check('class: the same member on a second device is merged into the first, once; never into a removed one; never against the host', () => {
    seq = 0;
    const evs = [
      ev('config', 0, null, config(rules())),
      { ...join_('ea', 1, 'Ala'), author: 'p-ala' },
      { ...join_('eb', 2, 'Bob'), author: 's-bob' },
      { ...join_('ea2', 3, 'Ala'), author: 'p-ala' },
      join_('ex', 4, 'Gość')
    ];
    assert.deepEqual(M.memberAliases(M.readContest(evs)), [{ from: 'ea2', to: 'ea' }]);
    const merged = M.readContest([...evs, ev('alias', 5, { from: 'ea2', to: 'ea' })]);
    assert.deepEqual(M.memberAliases(merged), [], 'done once');
    assert.equal(M.personOf(merged, 'ea2'), 'ea');
    const separated = M.readContest([...evs, ev('alias', 5, { from: 'ea2', to: 'ea' }), ev('alias', 6, { from: 'ea2', to: 'ea2' })]);
    assert.deepEqual(M.memberAliases(separated), [], 'the host separated it: left alone');
    const kicked = M.readContest([...evs.slice(0, 3), ev('kick', 3, { participant: 'ea' }), { ...join_('ea2', 4, 'Ala'), author: 'p-ala' }]);
    assert.deepEqual(M.memberAliases(kicked), [], 'not into a removed person');
  });
  check('rejoin QR (2026-12-23): the newest offer per person counts, once, for 30 minutes; only a device with a secret is a candidate', () => {
    seq = 0;
    const H1 = 'h'.repeat(43), H2 = 'g'.repeat(43);
    const evs = [
      ev('config', 0, null, config(rules())),
      join_('ea', 1, 'Ala'), join_('eb', 2, 'Bob'),
      ev('rejoin', 10_000, { participant: 'ea', hash: H1 }, { name: 'Ala' }),
      ev('rejoin', 11_000, { participant: 'ea', hash: H2 }, { name: 'Ala' }),
      ev('rejoin', 11_500, { participant: 'eb', hash: 'short' }, { name: 'Bob' }),
      ev('join', 12_000, { participant: 'ea2', publicKey: 'pk', hasKey: true }, { name: 'Ala', rejoin: 'secret' }),
      ev('join', 12_100, { participant: 'ex', publicKey: 'pk', hasKey: true }, { name: 'Gość' })
    ];
    const s = M.readContest(evs);
    assert.equal(M.openRejoin(s, 'ea', 12_000)?.hash, H2, 'the newest offer');
    assert.equal(M.rejoinByHash(s, H1, 12_000), null, 'the older QR no longer works');
    assert.equal(M.openRejoin(s, 'eb', 12_000), null, 'a hash too short is no offer');
    assert.equal(M.openRejoin(s, 'ea', 11_000 + M.REJOIN_FOR + 1), null, 'too old');
    assert.deepEqual(M.rejoinCandidates(s).map((e) => e.id), ['ea2'], 'only the device that brought a secret');
    assert.equal(s.entrants.get('ea2').rejoin, 'secret');
    assert.equal(s.entrants.get('ea2').name, 'Ala');
    assert.equal(M.readContest([ev('rejoin', 10_000, { participant: 'ea', hash: H1 }, null)]).rejoins.get('ea').name, '', 'before its sealed part is opened: no name yet');
    const used = M.readContest([...evs, ev('alias', 13_000, { from: 'ea2', to: 'ea', rejoin: H2 })]);
    assert.equal(M.personOf(used, 'ea2'), 'ea', 'the new device plays for Ala');
    assert.equal(M.openRejoin(used, 'ea', 13_000), null, 'used: once');
    assert.equal(used.rejoins.get('ea').used, true);
    assert.deepEqual(M.rejoinCandidates(used), [], 'merged: no longer a candidate');
    const kicked = M.readContest([...evs, ev('kick', 12_500, { participant: 'ea' })]);
    assert.equal(M.openRejoin(kicked, 'ea', 13_000), null, 'never for a removed person');
    const separated = M.readContest([...evs, ev('alias', 13_000, { from: 'ea2', to: 'ea', rejoin: H2 }), ev('alias', 14_000, { from: 'ea2', to: 'ea2' })]);
    assert.deepEqual(M.rejoinCandidates(separated), [], 'the host separated it: left alone');
  });
  check('class: roster facts under the class person — joins, connected devices, answers right after the reveal, current question', () => {
    seq = 0;
    const evs = [
      ev('config', 0, null, config(rules())),
      { ...join_('ea', 1, 'Ala'), author: 'p-ala' },
      { ...join_('ea2', 2, 'Ala'), author: 'p-ala' },
      join_('ex', 3, 'Gość'),
      ev('alias', 4, { from: 'ea2', to: 'ea' }),
      ev('question', 5, null, { index: 0, total: 2, card: card('k0'), startsAt: 10_000, deadline: 20_000 }),
      answer('ea2', 0, 12_000, 1, 2000, 10_000),
      answer('ex', 0, 12_500, 2, 2500, 10_000)
    ];
    const f = M.contestRosterFacts(M.readContest(evs), ['ea2', 'ex']);
    assert.deepEqual(f.joins, [{ participant: 'p-ala', name: 'Ala' }, { participant: 'ex', name: 'Gość' }]);
    assert.deepEqual(f.present, ['p-ala', 'ex'], 'the second device counts for the person');
    assert.deepEqual(f.answers, [{ participant: 'p-ala', index: 0 }, { participant: 'ex', index: 0 }], 'right or not only after the reveal');
    assert.equal(f.current, 0);
    const results = [{ participant: 'ea', correct: true, reaction: 2000, late: false, points: null }, { participant: 'ex', correct: false, reaction: 2500, late: false, points: null }];
    const r = M.contestRosterFacts(M.readContest([...evs, ev('reveal', 6, null, { index: 0, card: card('k0'), upto: 8, at: 21_000, then: 'stay', results, scores: [] })]), []);
    assert.deepEqual(r.answers, [{ participant: 'p-ala', index: 0, correctness: 1 }, { participant: 'ex', index: 0, correctness: 0 }]);
    assert.equal(r.current, null, 'revealed: no current question');
  });
  /* 2026-12-07 — Kuriositäten: nur, was geschah; nichts, wenn nichts. */
  check('curiosities: quiet game shows nothing; a broken streak and a slow-when-wrong gap show', () => {
    const person = (id, extra = {}) => ({ person: id, name: id.toUpperCase(), team: null, removed: false, place: 1, points: 10, present: 8, answered: 8, correct: 4, wrong: 4, late: 0, missed: 0, accuracy: 0.5, bestStreak: 1, firsts: 0, avgCorrect: 3000, fastest: 2000, avgAll: 3000, devices: 1, ...extra });
    const q = (i) => ({ index: i, cardKey: null, form: 'choice', present: 2, answered: 2, correct: 1, late: 0, share: 0.5, avg: 3000, median: 3000, fastest: null, avgPoints: 5, best: null, open: null, limit: null, slowest: 3000, given: [] });
    const row = (p, i, correct, reaction) => ({ person: p, name: p, question: i, cardKey: null, form: 'choice', startsAt: 0, deadline: null, present: true, device: p, shownAt: null, answeredAt: null, deviceReaction: null, rtt: null, paused: 0, reaction, given: undefined, correctness: correct ? 1 : 0, correct, late: false, points: correct ? 5 : 0 });
    const stats = { people: [person('a'), person('b', { place: 2, points: 5, avgCorrect: 5000 })], questions: [0, 1, 2, 3, 4, 5, 6, 7].map(q), timeline: new Map(), totals: {}, highlights: {} };
    const plain = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [row('a', i, i % 2 === 0, 3000 + (i % 2) * 100), row('b', i, i % 4 < 2, 3100 - (i % 2) * 100)]);
    assert.deepEqual(M.curiosities(stats, plain), []);
    const rich = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [row('a', i, i < 5, i < 5 ? 1500 + i * 700 : 9000), row('b', i, i % 2 === 1, 3000)]);
    rich.push(...[8, 9].map((i) => row('a', i, false, 9500)));
    const ids = M.curiosities(stats, rich).map((c) => c.id);
    assert.ok(ids.includes('slowWhenWrong') && ids.every((id) => ['tooQuick', 'streakGuard', 'samePlace', 'onlyUp', 'fadeOut', 'slowWhenWrong', 'metronome'].includes(id) || M.curiosities(stats, rich).find((c) => c.id === id).group !== 'person'), ids.join());
    assert.ok(ids.includes('slowWhenWrong'), ids.join());
    assert.equal(Object.values(M.CURIOSITIES).flat().length, 32);
  });
  check('awards: everyone with the same result stands under it', () => {
    const st = (id, place, extra) => ({ participant: id, name: id, place, average: 3000, correct: 4, answered: 5, bestStreak: 3, firsts: 1, ...extra });
    const list = M.awards([st('a', 1, {}), st('b', 2, { bestStreak: 2, average: 3040 }), st('c', 3, { correct: 2, firsts: 0, average: 5000 })]);
    const of = (id) => list.find((x) => x.id === id).ties.map((x) => x.participant).join();
    assert.equal(of('fastest'), 'a,b');
    assert.equal(of('streak'), 'a,c');
    assert.equal(of('firsts'), 'a,b');
    assert.equal(of('accurate'), 'a,b');
  });
  check('deck: cards arrive with the call; question and reveal then carry only the moment', () => {
    seq = 0;
    const s = M.readContest([ev('config', 0, null, config(r0)), join_('ea', 1), ev('deck', 2, null, { from: 0, cards: [card('k0'), card('k1')] }), ev('call', 3, { until: 30_000 }),
      ev('question', 4, null, { index: 1, key: 'k1', total: 2, startsAt: 5000, deadline: null }), ev('reveal', 9000, null, { index: 1, upto: 5, at: 9000, then: 'stay', results: [], scores: [] })]);
    assert.equal(s.deck.size, 2);
    assert.equal(s.current.card.key, 'k1');
    assert.equal(s.reveals.get(1).card.key, 'k1');
  });
} finally {
  await rm(workspace, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
