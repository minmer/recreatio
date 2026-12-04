/**
 * 2026-12-04 — IST DER ZUFALL GERECHT? Wo die richtige Antwort steht, darf nicht davon abhängen, wo der Autor sie schrieb
 * (meist als erste): über viele Zeigen steht sie an jeder Stelle gleich oft. Gemessen wird der ganze Weg einer Wahlfrage —
 * die Karte (`questionCard`, gemischt mit dem Samen des Versuchs), dann das Gerät (`shownOrder`, je Zeigen neu), die Leinwand
 * einer Stunde (`screenOrder`), die Zawody (`contestOrder`, fest je Karte) — dazu die Lücken mit Auswahl, die Ziehung der
 * Fragen der Zawody und die Mischung eines Laufs (`shuffled`). Geprüft mit χ² gegen die Gleichverteilung (p < 0,001 = Fehler).
 *
 *   node scripts/app-shuffle-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { useLocale } from './i18n-node.mjs';

await useLocale('pl');
const workspace = await mkdtemp(join(tmpdir(), 'app-shuffle-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), [
  `export { questionCard } from '${app}cogita/cards';`,
  `export { shownOrder, screenOrder, shuffle, shuffleAway, rngOf } from '${app}cogita/cardBasics';`,
  `export { contestOrder, contestCards } from '${app}cogita/contest/contestModel';`,
  `export { shuffled } from '${app}cogita/worldmap/wmRuns';`
].join('\n'));
await build({ entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic', loader: { '.css': 'empty' } });
const M = await import(pathToFileURL(join(workspace, 'entry.js')).href);

/* Der Zufall des Geräts (`Math.random`) mit festem Samen — gleiche Messung bei jedem Lauf (sonst schlägt p < 0,001 bei 37 Tests ab und zu blind an). */
{ let a = 20261204; Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

let passed = 0;
let failed = 0;
const check = (name, fn) => { try { fn(); passed += 1; console.log(`ok   ${name}`); } catch (e) { failed += 1; console.log(`FAIL ${name}: ${e.message}`); } };

/* χ² mit k−1 Freiheitsgraden; die Grenze für p = 0,001 (Wilson–Hilferty). */
const limit = (df) => { const z = 3.090; return df * (1 - 2 / (9 * df) + z * Math.sqrt(2 / (9 * df))) ** 3; };
function uniform(counts, label) {
  const total = counts.reduce((a, b) => a + b, 0);
  const e = total / counts.length;
  const chi = counts.reduce((s, c) => s + (c - e) ** 2 / e, 0);
  const shares = counts.map((c) => `${(100 * c / total).toFixed(1)}%`).join(' ');
  assert.ok(chi < limit(counts.length - 1), `${label}: ${shares} (χ² ${chi.toFixed(1)} ≥ ${limit(counts.length - 1).toFixed(1)})`);
  return shares;
}
const N = 24000;
const question = (id, n, correct = 0) => ({ id, kinds: ['question'], data: { form: 'one', prompt: `Q ${id}`, options: Array.from({ length: n }, (_, i) => `opt ${i}`), correct } });
const many = (id, n, correct) => ({ id, kinds: ['question'], data: { form: 'many', prompt: `Q ${id}`, options: Array.from({ length: n }, (_, i) => `opt ${i}`), correct } });

try {
  for (const n of [2, 3, 4, 5]) {
    for (const at of [0, n - 1]) {
      check(`device (learning, world, revision): ${n} options, the right one written at ${at + 1} → every place equally often`, () => {
        /* Eine Frage, viele Versuche (der Same wechselt je Versuch), je Zeigen neu gemischt. */
        const counts = Array(n).fill(0);
        for (let i = 0; i < N; i++) {
          const card = M.questionCard(question('one-question', n, at), `try:${i}`);
          const view = M.shownOrder(card.answer.options.length);
          counts[view.indexOf(card.answer.correct)] += 1;
        }
        uniform(counts, 'device');
      });
      check(`device, the same card shown again and again: ${n} options, right at ${at + 1}`, () => {
        const card = M.questionCard(question('fixed', n, at), 'one-seed');
        const counts = Array(n).fill(0);
        for (let i = 0; i < N; i++) counts[M.shownOrder(n).indexOf(card.answer.correct)] += 1;
        uniform(counts, 'device, same card');
      });
      check(`contest (fixed per card): ${n} options, right at ${at + 1}, over many questions`, () => {
        const counts = Array(n).fill(0);
        for (let i = 0; i < N / 4; i++) {
          const card = { ...M.questionCard(question(`q${i}`, n, at), ''), key: `card-${i}` };
          counts[M.contestOrder(card).indexOf(card.answer.correct)] += 1;
        }
        uniform(counts, 'contest');
      });
      check(`lesson screen (fixed per card): ${n} options, right at ${at + 1}, over many questions`, () => {
        const counts = Array(n).fill(0);
        for (let i = 0; i < N / 4; i++) {
          const card = { ...M.questionCard(question(`s${i}`, n, at), ''), key: `screen-${i}` };
          counts[M.screenOrder(card).indexOf(card.answer.correct)] += 1;
        }
        uniform(counts, 'screen');
      });
    }
  }
  check('many right answers: every option lands on every place equally often', () => {
    const counts = Array(4).fill(0);
    for (let i = 0; i < N; i++) {
      const card = M.questionCard(many('m', 4, [0, 1]), `m:${i}`);
      const view = M.shownOrder(4);
      for (const c of card.answer.correct) counts[view.indexOf(c)] += 1;
    }
    uniform(counts, 'many');
  });
  check('Fisher–Yates of the shared helpers: each item on each place equally often (5 items)', () => {
    for (const [label, mix] of [
      ['shuffle', (list, i) => M.shuffle(list, M.rngOf(`s${i}`))],
      ['world run', (list, i) => M.shuffled(list, `run:${i}`)]
    ]) {
      const counts = Array.from({ length: 5 }, () => Array(5).fill(0));
      for (let i = 0; i < N; i++) mix([0, 1, 2, 3, 4], i).forEach((x, at) => { counts[x][at] += 1; });
      for (let x = 0; x < 5; x++) uniform(counts[x], `${label}, item ${x}`);
    }
  });
  check('order and pairs are never shown as stored (shuffleAway keeps that rule)', () => {
    for (let i = 0; i < 2000; i++) assert.notDeepEqual(M.shuffleAway([1, 2, 3], Math.random), [1, 2, 3]);
    assert.deepEqual(M.shuffleAway(['x', 'x'], Math.random), ['x', 'x']);
  });
  check('…and every other order is equally likely (no shift towards the end)', () => {
    const counts = new Map();
    for (let i = 0; i < N; i++) { const k = M.shuffleAway([0, 1, 2], Math.random).join(''); counts.set(k, (counts.get(k) ?? 0) + 1); }
    assert.equal(counts.size, 5);
    uniform([...counts.values()], 'shuffleAway');
  });
  check('contest: a number at random from all towers — every question equally likely', () => {
    const towers = [{ id: 'a', cards: ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'] }, { id: 'b', cards: ['b1', 'b2'] }];
    const counts = new Map();
    for (let seed = 1; seed <= 8000; seed++) for (const k of M.contestCards(towers, { order: 'random', perTower: null, total: 2, seed })) counts.set(k, (counts.get(k) ?? 0) + 1);
    uniform([...counts.values()], 'drawn');
  });
} finally {
  await rm(workspace, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exitCode = 1;
