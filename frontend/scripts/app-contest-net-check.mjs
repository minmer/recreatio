/**
 * 2026-12-21 — A CONTEST ON A BAD LINE (`src/app/cogita/contest/contestNet.ts`, `judge`/`effectiveReaction`/`applyRounds` in `contestModel.ts`), pure:
 *   1. whose time counts: a short delay costs nothing, a long one at most DELAY_COST; without a compared clock the service's time as before;
 *   2. in time or not: given before the reveal, arrived long after it; given after the reveal is late;
 *   3. settleLate: the round is counted again — the first bonus moves, streaks of later rounds follow, nobody else changes; the devices read
 *      the same standing from the event; a second look finds nothing more; a manual and an automatic end;
 *   4. foresee: the next question opens at the moment the reveal named; without contact on and on (at most AHEAD_MAX), never in a pause,
 *      while one is prepared, with a manual "next", or without the question at hand;
 *   5. a pause that waits for every device; no new question meanwhile;
 *   6. the race: an answer given in time and sent after the end counts.
 *
 *   node scripts/app-contest-net-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { useLocale } from './i18n-node.mjs';

await useLocale('en');
const workspace = await mkdtemp(join(tmpdir(), 'app-contest-net-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `export * from '${app}cogita/contest/contestModel';\nexport * from '${app}cogita/contest/contestNet';\nexport { standings } from '${app}cogita/contest/contestStandings';\nexport { NEW_RULES, readRules } from '${app}cogita/rules';\n`);
await build({ entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic', loader: { '.css': 'empty' } });
const M = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let passed = 0, failed = 0;
const check = (name, fn) => { try { fn(); passed += 1; console.log(`ok   ${name}`); } catch (e) { failed += 1; console.log(`FAIL ${name}: ${e.message}`); } };

const card = (key) => ({ key, prompt: [{ text: key }], answer: { form: 'one', options: ['a', 'b'], correct: 1 }, explain: [], fingerprint: '' });
const right = (c, given) => (c.answer.correct === given ? 1 : 0);
const cards = [0, 1, 2, 3, 4].map((i) => card(`k${i}`));
const cardOf = (key, index) => cards[index];
let seq = 0;
const ev = (kind, at, plain = null, body = null) => ({ seq: ++seq, kind, at, plain, body });
const rules = (patch = {}) => M.readRules({ ...M.NEW_RULES, roundTimer: { enabled: true, seconds: 20, onExpire: 'reveal' }, nextQuestion: { mode: 'timer', seconds: 5 }, bonusTimer: { enabled: true, seconds: 20, startMode: 'round_start' }, ...patch });
const start = (r, mode = 'live') => [
  ev('config', 0, null, { v: 1, title: 'T', mode, rules: r, libraryId: 'L', viewKey: 'V', towers: [], cards: cards.map((c) => c.key), order: 'tower', raceSeconds: 60, hostPublic: 'P', hostPrivate: 'Q' }),
  ev('decider', 1, { tab: 'S' }),
  ...['ea', 'eb', 'ec'].map((id) => ev('join', 2, { participant: id, publicKey: 'k', hasKey: true, rtt: 100 }, { name: id.toUpperCase(), team: null })),
  ...(mode === 'live' ? [ev('deck', 3, null, { from: 0, cards })] : [])
];
const ask = (index, startsAt) => ev('question', startsAt - 1500, null, { index, key: `k${index}`, total: 5, startsAt, deadline: startsAt + 20_000, pace: { grace: 1000, lead: 1500 } });
/** An answer of a device whose clock was compared: given `reaction` after `shownAt`, received at `at`. */
const answer = (id, index, shownAt, reaction, at, given = 1, more = {}) => ev('answer', at, { participant: id, index }, { participant: id, index, given, reaction, shownAt, rtt: 200, answeredAt: shownAt + reaction, synced: true, ...more });
/** The main screen reveals: exactly what `useDecider` sends. */
const reveal = (list, at) => {
  const s = M.readContest(list), q = s.current, settled = M.settleLate(s, cardOf, right);
  const { results, scores } = M.scoreLive(M.withSettled(s, settled), q, cards[q.index], right);
  return ev('reveal', at, null, { index: q.index, upto: s.lastSeq, at, then: 'stay', results, scores, tally: M.tallyOf(s.answers.get(q.index)?.values() ?? []), nextAt: at + 5000 + 1500, ...(settled === null ? {} : { rounds: settled.rounds }) });
};
const settle = (list, at, final = false) => { const s = M.readContest(list), x = M.settleLate(s, cardOf, right); return x === null ? null : ev('scores', at, null, { final, scores: x.scores, rounds: x.rounds }); };
const totals = (s) => Object.fromEntries(s.scores.map((x) => [x.participant, x.total]));

try {
  /* 1 */
  const own = (reaction, shownAt = 10_000, more = {}) => ({ reaction, shownAt, rtt: 200, answeredAt: shownAt + reaction, synced: true, ...more });
  check('time: a short delay costs nothing', () => assert.equal(M.effectiveReaction(own(3000), 10_000, 13_190), 3000));
  check('time: a delay of 20 s costs the device exactly DELAY_COST; without a compared clock the whole delay as before', () => {
    assert.equal(M.effectiveReaction(own(3000), 10_000, 33_000), 3000 + M.DELAY_COST);
    assert.equal(M.effectiveReaction(own(3000, 10_000, { synced: false }), 10_000, 33_000), 22_800);
    assert.equal(M.effectiveReaction({ reaction: 3000, shownAt: 10_000, rtt: 200 }, 10_000, 33_000), 22_800);
  });
  check('time: the cost grows with the delay and never jumps', () => {
    let last = 0;
    for (let at = 13_000; at < 40_000; at += 100) { const r = M.effectiveReaction(own(3000), 10_000, at); assert.ok(r >= last && r - last <= 100 || last === 0); last = r; }
    assert.equal(last, 4500);
  });
  check('time: statements that do not fit each other are not believed', () => {
    assert.equal(M.deviceTrusted(own(3000, 10_000, { answeredAt: 11_000 }), 30_000), false);
    assert.equal(M.deviceTrusted(own(3000, 10_000, { answeredAt: 40_000 }), 30_000), false);
    assert.equal(M.deviceTrusted(own(3000), 30_000), true);
  });

  /* 2 */
  check('in time: given before the reveal and received long after it counts; given after the reveal is late', () => {
    assert.deepEqual(M.judge(own(5000), 10_000, 90_000, 20_000, 31_000), { reaction: 6500, late: false });
    assert.equal(M.judge(own(4000, 28_000), 10_000, 90_000, 20_000, 31_000).late, true);
    assert.equal(M.judge(own(21_000), 10_000, 90_000, 20_000, null).late, true);
    assert.equal(M.judge(own(5000, 10_000, { synced: false }), 10_000, 90_000, null, 31_000).late, true);
  });

  /* 3 — A answers first but her answer hangs; B is quicker for the service. */
  seq = 0;
  const game = [...start(rules()), ask(0, 10_000), answer('eb', 0, 10_000, 4000, 14_100), answer('ec', 0, 10_000, 6000, 16_100, 0)];
  game.push(reveal(game, 31_000));
  const before = M.readContest(game);
  check('before the late answer: B is first and has the bonus', () => {
    assert.equal(before.reveals.get(0).results.find((r) => r.participant === 'eb').points.first, 500);
    assert.equal(M.settleLate(before, cardOf, right), null);
  });
  const hung = [...game, answer('ea', 0, 10_000, 1000, 33_000)];
  const fixed = [...hung, settle(hung, 33_300)];
  const after = M.readContest(fixed);
  check('the late answer (given after 1 s, received after 23 s) is first: the bonus goes from B to A, C stays', () => {
    const p = (id) => after.reveals.get(0).results.find((r) => r.participant === id).points;
    assert.deepEqual([p('ea').first, p('eb').first], [500, 0]);
    assert.equal(after.reveals.get(0).results.find((r) => r.participant === 'ea').reaction, 2500);
    assert.equal(totals(after).eb, totals(before).eb - 500);
    assert.equal(totals(after).ec, totals(before).ec);
    assert.equal(totals(after).ea, p('ea').total);
    assert.ok(p('ea').speed > p('eb').speed);
  });
  check('every device reads the same: places, tally, who was corrected; the round reads as if it had been counted once', () => {
    const rows = M.standings(after);
    assert.deepEqual(rows.map((r) => r.participant), ['ea', 'eb', 'ec']);
    assert.equal(rows[0].firstNow, true);
    assert.deepEqual(after.corrections, [{ index: 0, participants: ['ea'], at: 33_300 }]);
    assert.equal(after.reveals.get(0).tally.find((x) => x.given === 1).count, 2);
    assert.deepEqual(Object.fromEntries(after.reveals.get(0).scores.map((x) => [x.participant, x.total])), totals(after));
    assert.equal(M.settleLate(after, cardOf, right), null);
  });
  check('during the next question nothing moves; its reveal carries the correction, streaks included', () => {
    const list = [...game, ask(1, 37_500), answer('ea', 0, 10_000, 1000, 38_000), answer('ea', 1, 37_500, 3000, 40_600), answer('eb', 1, 37_500, 5000, 42_600)];
    const open = M.readContest(list);
    assert.equal(M.settleNow(open), false);
    assert.deepEqual(totals(open), totals(before));
    list.push(reveal(list, 58_600));
    const s = M.readContest(list);
    assert.deepEqual(s.corrections.map((c) => c.index), [0]);
    assert.equal(s.reveals.get(1).results.find((r) => r.participant === 'ea').points.streak > 0, true);
    for (const id of ['ea', 'eb', 'ec']) assert.equal(totals(s)[id], [0, 1].reduce((n, i) => n + (s.reveals.get(i).results.find((r) => r.participant === id)?.points?.total ?? 0), 0), id);
  });
  check('a late answer two rounds back changes the streaks of the rounds after it — sums stay the sums of the rounds', () => {
    const list = [...game, ask(1, 37_500), answer('ea', 1, 37_500, 3000, 40_600), answer('eb', 1, 37_500, 5000, 42_600)];
    list.push(reveal(list, 58_600));
    const was = M.readContest(list).reveals.get(1).results.find((r) => r.participant === 'ea').points.streak;
    list.push(answer('ea', 0, 10_000, 1000, 60_000));
    const event = settle(list, 60_300);
    const s = M.readContest([...list, event]);
    assert.ok(s.reveals.get(1).results.find((r) => r.participant === 'ea').points.streak > was);
    for (const id of ['ea', 'eb', 'ec']) assert.equal(totals(s)[id], [0, 1].reduce((n, i) => n + (s.reveals.get(i).results.find((r) => r.participant === id)?.points?.total ?? 0), 0), id);
    assert.ok(JSON.stringify(event.body).length < 6000);
  });
  check('given after the reveal: noted as late once, no points, nobody else moves', () => {
    const list = [...game, answer('ea', 0, 10_000, 25_000, 36_000)];
    const s = M.readContest([...list, settle(list, 36_200)]);
    assert.deepEqual(totals(s), { ...totals(before), ea: 0 });
    assert.equal(s.reveals.get(0).results.find((r) => r.participant === 'ea').late, true);
    assert.deepEqual(s.corrections, []);
    assert.equal(M.settleLate(s, cardOf, right), null);
  });
  check('after the end: still counted, the game stays finished', () => {
    const list = [...game, ev('scores', 40_000, null, { final: true, scores: before.scores }), answer('ea', 0, 10_000, 1000, 41_000)];
    assert.equal(M.settleNow(M.readContest(list)), true);
    const s = M.readContest([...list, settle(list, 41_200, true)]);
    assert.equal(s.final, true);
    assert.equal(M.standings(s)[0].participant, 'ea');
  });
  check('the end waits only for those out of contact who owe the last answer', () => {
    const s = M.readContest(game);
    assert.deepEqual([M.owing(s, new Set(['ea', 'eb'])), M.owing(s, new Set())], [['ea'], []]);
  });

  /* 4 */
  const at = (list, now, cut) => { const s = M.foresee(M.readContest(list), now, cut); return [s.current.index, s.current.startsAt, M.phaseOf(s, now)]; };
  check('the next question opens at the named moment without a message', () => {
    assert.deepEqual(at(game, 35_900, false), [0, 10_000, 'reveal']);
    assert.deepEqual(at(game, 36_100, false), [1, 37_500, 'countdown']);
    assert.deepEqual(at(game, 37_500, false), [1, 37_500, 'question']);
    assert.deepEqual(at(game, 90_000, false), [1, 37_500, 'question']);
  });
  check('the message that comes later names the same question and the same moment', () => {
    const s = M.foresee(M.readContest([...game, ask(1, 37_500)]), 40_000, false);
    assert.deepEqual([s.current.index, s.current.startsAt, s.current.ahead ?? false], [1, 37_500, false]);
  });
  check('without contact: on by the rules, three questions at most', () => {
    /* 37.5 + 20 + 1 + 0.5 + 5 + 1.5 = 65.5 s */
    assert.deepEqual(at(game, 65_600, true), [2, 65_500, 'question']);
    assert.equal(at(game, 1_000_000, true)[0], 3);
    const open = [...start(rules()), ask(0, 10_000)];
    assert.equal(at(open, 40_000, false)[0], 0);
    assert.equal(at(open, 40_000, true)[0], 1);
  });
  check('never in a pause, while one is prepared, with a manual next, after the last question or without the question', () => {
    const paused = [...game, ev('pause', 32_000, {})];
    assert.equal(at(paused, 60_000, true)[0], 0);
    assert.equal(at([...game, ev('hold', 32_000, { on: true })], 60_000, true)[0], 0);
    assert.equal(at([...game, ev('hold', 32_000, { on: true }), ev('hold', 33_000, { on: false })], 60_000, false)[0], 1);
    /* 10 s of pause move the moment by 10 s. */
    assert.deepEqual(at([...paused, ev('resume', 42_000, {})], 47_600, false), [1, 47_500, 'question']);
    const manual = [...start(rules({ nextQuestion: { mode: 'manual', seconds: 5 } })), ask(0, 10_000)];
    const s = M.readContest([...manual, ev('reveal', 31_000, null, { index: 0, upto: seq, at: 31_000, then: 'stay', results: [], scores: [] })]);
    assert.equal(M.foresee(s, 90_000, true).current.index, 0);
    assert.equal(M.foresee({ ...M.readContest(game), deck: new Map() }, 90_000, true).current.index, 0);
  });
  check('an answer to a question the device opened itself counts, even if the main screen asked later', () => {
    const list = [...game, answer('ea', 1, 37_500, 2000, 39_800, 1, { ahead: true }), ask(1, 60_000), answer('eb', 1, 60_000, 3000, 63_100)];
    const s = M.readContest(list), r = M.scoreLive(s, s.current, cards[1], right).results.find((x) => x.participant === 'ea');
    assert.deepEqual([r.late, r.correct, r.reaction], [false, true, 2000 + M.DELAY_COST]);
  });

  /* 5 */
  check('a pause waits for every device; meanwhile no new question comes; then it is a pause', () => {
    const hold = ev('hold', 33_000, { on: true });
    const list = [...game, hold, ev('ready', 33_200, { participant: 'ea', hold: hold.seq }), ev('ready', 33_300, { participant: 'eb', hold: hold.seq }), ev('ready', 33_300, { participant: 'ec', hold: 1 })];
    const s = M.readContest(list);
    assert.deepEqual(M.holdOf(s, 34_000), { ready: 2, of: 3, missing: ['ec'], long: false });
    assert.equal(M.holdOf(s, 38_000).long, true);
    assert.equal(M.autoDecision(s, 60_000, 800).kind, 'none');
    assert.equal(M.autoDecision(M.readContest(game), 60_000, 800).kind, 'ask');
    const p = M.readContest([...list, ev('pause', 39_000, {})]);
    assert.deepEqual([p.paused, p.hold], [true, null]);
  });
  check('a pause at once works as before; a prepared one does not touch the call before the start', () => {
    const lobby = [...start(rules()), ev('call', 5, { until: 30_000, total: 5 }), ev('ready', 6, { participant: 'ea' })];
    assert.deepEqual([M.startCall(M.readContest(lobby)).ready, M.readContest(lobby).call.total], [1, 5]);
    assert.equal(M.readContest([...game, ev('pause', 32_000, {})]).paused, true);
  });

  /* 6 */
  check('the race: given in time and sent after the end counts, given after the end does not', () => {
    seq = 0;
    const list = [...start(rules(), 'race'), ev('race', 5, null, { from: 0, keys: ['k0', 'k1'], total: 2, cards: cards.slice(0, 2), startsAt: 10_000, endsAt: 70_000 }),
      answer('ea', 0, 60_000, 4000, 95_000), answer('eb', 0, 60_000, 14_000, 95_000), answer('ec', 0, 60_000, 4000, 95_000, 1, { synced: false })];
    assert.deepEqual(M.scoreRace(M.readContest(list), cards.slice(0, 2), right, 70_000).marks.map((m) => m.participant), ['ea']);
  });

  /* 7 */
  check('sending again: the pauses grow to 8 s, a request gets more time after every failure and with its size', () => {
    assert.deepEqual([M.nextTry(0), M.nextTry(1), M.nextTry(20)], [1000, 1600, 8000]);
    assert.deepEqual([M.patience(0), M.patience(1), M.patience(0, 45_000) > 13_000, M.patience(30)], [8000, 12_000, true, 60_000]);
  });
} finally {
  await rm(workspace, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
