/**
 * 2026-12-21 — DIE VORBEREITETE SITZUNG (`cogita-play`: `pages/parts/play.tsx`, `cogita/play/playModel.ts`, `cogita/contest/temporary.ts`),
 * ohne Browser und ohne Netz:
 *   1. die Einstellungen gelesen: leer, voll, unsinnig; das Beispiel des Formats hat Regeln, die gelten;
 *   2. die Regeln: halb geschriebene ergänzt, die Kurzformen gehen vor, allein ohne „zuerst";
 *   3. was der Besucher ändern darf — und nur das;
 *   4. welche Fragen: gewählte in ihrer Folge (auch als @name), von Fassungen einer Frage höchstens eine, so viele wie gewählt;
 *      4b. aus einem oder mehreren Türmen, einer Region, mit einzelnen Fragen dazu — und wie der Editor sie wählen lässt;
 *   5. teils richtig: der richtige Teil gibt, der falsche kostet;
 *   6. die offene Sitzung in diesem Browser: behalten, nach ihrer Zeit vergessen.
 * Mit Dienst und Browser: `scripts/play-drive.mjs`.
 *
 *   node scripts/app-play-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { useLocale } from './i18n-node.mjs';

await useLocale('en');
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, String(v)), removeItem: (k) => void store.delete(k) };

const workspace = await mkdtemp(join(tmpdir(), 'app-play-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `export * from '${app}cogita/play/playModel';\nexport { playRead, cogitaPlayPart } from '${app}pages/parts/play';\nexport { keepGame, keptGame, secondsLeftOf } from '${app}cogita/contest/temporary';\nexport { DEFAULT_RULES, NEW_RULES, scoreRound } from '${app}cogita/rules';\nexport { towersOf } from '${app}cogita/play/playTowers';\nexport { TowerPick } from '${app}cogita/play/SourcePick';\nexport { memoryBase } from '${app}cogita/memoryBase';\nexport { createElement } from 'react';\nexport { renderToStaticMarkup } from 'react-dom/server';\n`);
const files = ['.woff2', '.woff', '.ttf', '.png', '.svg', '.jpg', '.gif', '.webp', '.mp3', '.ogg', '.wav', '.mp4', '.webm', '.wasm'];
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  nodePaths: [join(process.cwd(), 'node_modules')], define: { 'import.meta.env': JSON.stringify({ DEV: false, PROD: true, BASE_URL: '/' }) },
  loader: { '.css': 'empty', '.worker.ts': 'empty', ...Object.fromEntries(files.map((x) => [x, 'empty'])) },
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" }
});
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let passed = 0;
let failed = 0;
const check = (name, fn) => { try { fn(); passed += 1; console.log(`ok   ${name}`); } catch (e) { failed += 1; console.log(`FAIL ${name}: ${e.message}`); } };
const card = (key, extra = {}) => ({ key, question: key, prompt: [{ text: key }], answer: { form: 'one', options: ['a', 'b'], correct: 0 }, explain: [], fingerprint: '', ...extra });
const keys = (cards) => cards.map((c) => c.key);

/* 1 — lesen */
check('empty: ten shuffled questions, alone or with a group, nothing to change', () => {
  const c = M.playRead({});
  assert.deepEqual([c.count, c.order, c.modes, c.mode, c.minutes, c.change, c.seconds, c.penalty], [10, 'shuffled', 'both', 'live', 10, [], null, null]);
});
check('nonsense is held within limits, unknown words fall back', () => {
  const c = M.playRead({ count: '9999', order: 'x', modes: 'all', mode: 'fast', minutes: '0', seconds: '-3', penalty: 'much', change: 'count, theme ,mode', questions: 'a, @b\nc,,', towers: '@t1,,@t2' });
  assert.deepEqual([c.count, c.order, c.modes, c.mode, c.minutes, c.seconds, c.penalty, c.change, c.questions, c.towers], [200, 'shuffled', 'both', 'live', 1, 0, null, ['count', 'mode'], ['a', '@b', 'c'], ['@t1', '@t2']]);
});
check('the example of the format reads back with its own rules', () => {
  const flat = (v) => (Array.isArray(v) ? v.join(',') : typeof v === 'object' ? JSON.stringify(v) : String(v));
  const c = M.playRead(Object.fromEntries(Object.entries(M.cogitaPlayPart.json.example).map(([k, v]) => [k, flat(v)])));
  const r = M.playRules(c);
  assert.deepEqual([c.count, c.change, r.roundTimer.seconds, r.nextQuestion.mode, r.nextQuestion.seconds, r.scoring.wrongAnswerPenalty], [10, ['count', 'seconds'], 30, 'timer', 10, 500]);
});

/* 2 — Regeln */
const rules = (raw) => M.playRules(M.playRead(raw));
check('without rules: 30 s, the next one by itself, a mistake costs 500', () => {
  const r = rules({});
  assert.deepEqual([r.roundTimer.enabled, r.roundTimer.seconds, r.nextQuestion.mode, r.scoring.baseCorrect, r.scoring.wrongAnswerPenalty], [true, 30, 'timer', 1000, 500]);
});
check('half-written rules keep the rest of the group; unreadable ones count as none', () => {
  const r = rules({ rules: '{"roundTimer":{"seconds":12},"scoring":{"baseCorrect":200}}' });
  assert.deepEqual([r.roundTimer.enabled, r.roundTimer.seconds, r.scoring.baseCorrect, r.scoring.wrongAnswerPenalty], [true, 12, 200, 500]);
  assert.deepEqual(rules({ rules: '{oops' }), rules({}));
  assert.deepEqual(rules({ rules: '[1]' }), rules({}));
});
check('the short forms win over the rules; 0 seconds = no clock, 0 = no penalty', () => {
  const r = rules({ rules: '{"roundTimer":{"enabled":true,"seconds":12}}', seconds: '45', penalty: '0' });
  assert.deepEqual([r.roundTimer.enabled, r.roundTimer.seconds, r.scoring.wrongAnswerPenalty], [true, 45, 0]);
  assert.equal(rules({ seconds: '0' }).roundTimer.enabled, false);
});
check('sessions made before stay as they were: the shared default has no penalty, new ones do', () => {
  assert.deepEqual([M.DEFAULT_RULES.scoring.wrongAnswerPenalty, M.NEW_RULES.scoring.wrongAnswerPenalty], [0, 500]);
});
check('alone: no bonus for being first, a question with time 2 gets twice as long', () => {
  const r = M.aloneRules(rules({}), { time: 2 });
  assert.deepEqual([r.scoring.firstCorrectBonus, r.scoring.firstWrongPenalty, r.bonusTimer.startMode, r.roundTimer.seconds], [0, 0, 'round_start', 60]);
});

check('alone: a harder question is worth more, and so is its speed', () => {
  const r = M.aloneRules(rules({}), { difficulty: 2 });
  assert.deepEqual([r.scoring.baseCorrect, r.speedBonus.maxPoints, r.roundTimer.seconds], [2000, 1000, 30]);
});
check('other seconds per question: the time for the speed bonus changes in the same proportion, unless the owner wrote it', () => {
  assert.equal(rules({ seconds: '12' }).bonusTimer.seconds, 12);
  assert.equal(rules({ seconds: '90' }).bonusTimer.seconds, 90);
  assert.equal(rules({ seconds: '0' }).bonusTimer.seconds, 30);
  assert.equal(rules({ rules: '{"bonusTimer":{"seconds":8}}', seconds: '60' }).bonusTimer.seconds, 8);
  assert.equal(M.aloneRules(rules({ seconds: '12' }), { time: 2 }).bonusTimer.seconds, 24);
});

/* 3 — was der Besucher ändert */
check('only what the owner allows is taken from the visitor', () => {
  const c = M.playRead({ count: '5', seconds: '20', change: 'count' });
  assert.deepEqual(M.allowed(c, 30, { count: 12, seconds: 99, order: 'fixed', mode: 'race' }), { count: 12, seconds: 20, order: 'shuffled', mode: 'live' });
});
check('never more questions than there are, never none, seconds within limits', () => {
  const c = M.playRead({ count: '5', change: 'count,seconds' });
  assert.equal(M.allowed(c, 3, { count: 50, seconds: 20, order: 'fixed', mode: 'live' }).count, 3);
  assert.equal(M.allowed(c, 3, { count: -4, seconds: 20, order: 'fixed', mode: 'live' }).count, 1);
  assert.deepEqual([1, 0, 9000].map((seconds) => M.allowed(c, 3, { count: 2, seconds, order: 'fixed', mode: 'live' }).seconds), [3, 0, 600]);
});
check('the chosen seconds reach the rules, the rest of them stays', () => {
  const c = M.playRead({ seconds: '20', penalty: '100', change: 'seconds' });
  const r = M.rulesForPick(c, { ...M.pickOf(c, 5), seconds: 50 });
  assert.deepEqual([r.roundTimer.seconds, r.scoring.wrongAnswerPenalty], [50, 100]);
  assert.equal(r.bonusTimer.seconds, 50);
});

/* 4 — Fragen */
check('chosen questions: in the chosen order, by id or lasting name, none twice, only what a computer can judge', () => {
  const pool = [card('a'), card('b'), card('c'), card('d', { answer: { form: 'flash', back: ['x'] } })];
  assert.deepEqual(keys(M.chosenCards(pool, ['c', '@first', 'c', 'gone', '@gone', 'd'], (ref) => (ref === 'first' ? 'a' : undefined))), ['c', 'a']);
});
const plain = (cards, part = []) => ({ cards, part: new Map(part) });
const pool = plain([card('1', { group: 'g' }), card('2', { group: 'g' }), card('3'), card('4', { group: 'h' }), card('5', { group: 'h' }), card('6')]);
check('of the variants of one question at most one; as many as wanted', () => {
  assert.deepEqual(keys(M.deckOf(pool, { count: 10, order: 'fixed' })), ['1', '3', '4', '6']);
  assert.deepEqual(keys(M.deckOf(pool, { count: 2, order: 'fixed' })), ['1', '3']);
  assert.equal(M.sizeOf(pool), 4);
});
check('shuffled: every question gets its turn, the pool stays untouched', () => {
  const before = keys(pool.cards);
  const seen = new Map();
  for (let i = 0; i < 6000; i += 1) { const [first] = M.deckOf(pool, { count: 1, order: 'shuffled' }); seen.set(first.key, (seen.get(first.key) ?? 0) + 1); }
  assert.deepEqual(keys(pool.cards), before);
  for (const k of before) assert.ok(Math.abs((seen.get(k) ?? 0) - 1000) < 200, `${k}: ${seen.get(k)}`);
});

check('several towers: each gives the same number, a big one does not crowd out the small ones; variants still once', () => {
  const big = Array.from({ length: 30 }, (_, i) => card(`a${i}`));
  const small = [card('b0'), card('b1', { group: 'v' }), card('c0', { group: 'v' }), card('c1')];
  const p = plain([...big, ...small], [...big.map((c) => [c.key, 'A']), ['b0', 'B'], ['b1', 'B'], ['c0', 'C'], ['c1', 'C']]);
  const per = (deck) => ['a', 'b', 'c'].map((x) => deck.filter((c) => c.key.startsWith(x)).length);
  assert.deepEqual(per(M.deckOf(p, { count: 6, order: 'fixed' })), [3, 1, 2]);
  assert.deepEqual(keys(M.deckOf(p, { count: 3, order: 'fixed' })), ['a0', 'b0', 'c0']);
  for (let i = 0; i < 200; i += 1) { const n = per(M.deckOf(p, { count: 6, order: 'shuffled' })); assert.ok(n[0] >= 2 && n[0] <= 3 && n[1] >= 1 && n[2] >= 1 && n[0] + n[1] + n[2] === 6, n.join()); }
  assert.equal(M.sizeOf(p), 33);
});

/* 4b — Türme */
{
  const q = (ref, about, more = {}) => ({ ref, kind: 'question', data: { form: 'one', prompt: ref, options: ['a', 'b'], correct: [0], ...(about === null ? {} : { about: [about] }), ...more } });
  const tower = (ref, name, region) => ({ ref, kinds: ['@w/k/t'], data: { n: name, r: region } });
  const made = await M.memoryBase({
    format: 'recreatio.cogita.course',
    kinds: [{ ref: '@w/k/r', name: 'Region', label: '{n}', fields: [{ key: 'n', label: 'N', type: 'line' }] }, { ref: '@w/k/t', name: 'Tower', label: '{n}', fields: [{ key: 'n', label: 'N', type: 'line' }, { key: 'r', label: 'R', type: 'ref', of: ['@w/k/r'], part: 'up' }] }],
    entities: [
      { ref: '@w/r1', kinds: ['@w/k/r'], data: { n: 'Stones' } }, { ref: '@w/r2', kinds: ['@w/k/r'], data: { n: 'Water' } },
      tower('@w/t1', 'Lime', '@w/r1'), tower('@w/t2', 'Marble', '@w/r1'), tower('@w/t3', 'River', '@w/r2'), tower('@w/t4', 'Empty', '@w/r2'),
      q('@w/q1', '@w/t1'), q('@w/q2', '@w/t1'), q('@w/q3', '@w/t2'), q('@w/q4', '@w/t3'), q('@w/q5', '@w/t3'), q('@w/q6', null)
    ],
    views: [{ ref: '@w/map', name: 'Map', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: '@w/k/t' } }], landscape: { style: 'world' } }]
  });
  if ('error' in made) throw new Error(made.error);
  const { lib } = made;
  const { cards } = await lib.cards();
  const nameOf = new Map(['q1', 'q2', 'q3', 'q4', 'q5', 'q6'].map((x) => [lib.byImportRef(`w/${x}`, 'entity')?.id, x]));
  const from = async (raw) => { const p = await M.poolOf(lib, M.playRead(raw), ''); return [p.cards.map((c) => nameOf.get(c.question)).sort().join(), new Set(p.part.values()).size]; };
  const got = [await from({ towers: '@w/t1' }), await from({ towers: '@w/t3,@w/t1' }), await from({ towers: '@w/r1' }), await from({ towers: '@w/r1,@w/t2' }), await from({ towers: '@w/t2', questions: '@w/q3,@w/q6' }), await from({ towers: '@w/gone' }), await from({ questions: '@w/q5' }), await from({})];
  check('towers: one, several, a whole region, none twice; with single questions; one that no longer exists gives nothing', () => assert.deepEqual(got,
    [['q1,q2', 1], ['q1,q2,q4,q5', 2], ['q1,q2,q3', 2], ['q1,q2,q3', 2], ['q3,q6', 1], ['', 0], ['q5', 0], ['q1,q2,q3,q4,q5,q6', 0]]));
  check('the editor knows every tower with questions, its region and its lasting name', () => assert.deepEqual(
    M.towersOf(lib, cards).map((x) => [x.ref, x.name, x.region, x.cards.length]).sort((a, b) => a[0].localeCompare(b[0])),
    [['@w/t1', 'Lime', 'Stones', 2], ['@w/t2', 'Marble', 'Stones', 1], ['@w/t3', 'River', 'Water', 2]]));
  const draw = (raw) => M.renderToStaticMarkup(M.createElement(M.TowerPick, { lib, cards, config: M.playRead(raw), busy: false, onSet: () => undefined }));
  check('the editor draws the regions and the questions without a tower, says what is chosen and what is gone', () => {
    const html = draw({ towers: '@w/t1,@w/gone', questions: '@w/q6' });
    assert.deepEqual([...html.matchAll(/data-play-region="([^"]*)"/g)].map((m) => m[1]).sort(), ['Stones', 'Water']);
    assert.ok(html.includes('data-play-from="3"') && html.includes('1 tower + 1 single question') && html.includes('@w/gone no longer exists') && html.includes('data-play-loose="1"'), html.slice(0, 600));
    assert.ok(draw({}).includes('data-play-from="0"'));
  });
}

/* 5 — teils richtig */
check('half right without speed: half of the points minus half of the penalty; all wrong: the whole penalty', () => {
  const r = M.aloneRules(rules({ rules: '{"speedBonus":{"enabled":false}}' }));
  const of = (correctness) => M.scoreRound(r, [{ participant: 'me', at: 1000, correctness }], 0, () => []).get('me').total;
  assert.deepEqual([of(0.5), of(0)], [250, -500]);
});

/* 6 — in diesem Browser */
check('the open game is kept per module and forgotten after its time', () => {
  const now = Date.parse('2026-12-21T10:00:00Z');
  const game = { host: 'h', key: 'k', seed: 's', row: { sessionId: 'x', epoch: 1, endsAt: '2026-12-21T12:00:00Z' } };
  M.keepGame('m', game);
  assert.equal(M.secondsLeftOf(game, now), 7200);
  assert.equal(M.keptGame('m', now)?.row.sessionId, 'x');
  assert.equal(M.keptGame('other', now), null);
  assert.equal(M.keptGame('m', now + 7_200_000), null);
  M.keepGame('m', null);
  assert.equal(M.keptGame('m', now), null);
});

await rm(workspace, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
