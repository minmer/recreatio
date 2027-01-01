/**
 * 2026-11-30 — ALLE PRÜFUNGEN IN EINEM LAUF (`npm run app:check`).
 *
 * Bisher stand in `package.json` eine Kette aus neunzig `&&` — nacheinander, und wer eine neue Prüfung schrieb,
 * musste daran denken, sie anzuhängen (vierzehn fehlten). Hier findet der Lauf sie selbst: jede Datei
 * `scripts/app-*-check.mjs` ist eine Prüfung. Sie laufen nebeneinander (so viele, wie Kerne frei sind), die
 * Typprüfung zuerst und allein, und zuletzt — wieder allein — die Prüfungen, die Zeiten messen: unter Last
 * wären ihre Grenzen nicht ehrlich.
 *
 *   node scripts/check.mjs                 alles: Typen, Prüfungen, die Tests des Partikel-Labors
 *   node scripts/check.mjs wm json         nur Prüfungen, deren Name eines der Worte enthält (ohne Typen und Tests)
 *   node scripts/check.mjs --no-types      ohne Typprüfung
 *
 * Am Ende steht je gescheiterter Prüfung ihr Bericht; der Lauf endet mit 1, wenn eine gescheitert ist.
 */
import { spawn } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const words = args.filter((a) => !a.startsWith('--'));
const everything = words.length === 0;

/* Diese messen Zeit und laufen deshalb allein, nach den anderen. */
const ALONE = new Set(['app-wm-geometry-check.mjs', 'app-way-check.mjs', 'app-wm-map-check.mjs', 'app-wm-spacing-check.mjs', 'app-wm-overlay-check.mjs', 'app-cantorium-check.mjs', 'app-scheme-drawing-check.mjs', 'app-orbis-map3-check.mjs',
  'app-orbis-map-check.mjs', 'app-orbis-size-check.mjs', 'app-orbis-core-check.mjs', 'app-orbis-place-check.mjs', 'app-proposals-check.mjs']);

const names = (await readdir(join(ROOT, 'scripts')))
  .filter((name) => /^app-.*-check\.mjs$/.test(name))
  .filter((name) => everything || words.some((word) => name.includes(word)))
  .sort();

const run = (label, command, commandArgs) => new Promise((done) => {
  const started = Date.now();
  let output = '';
  const child = spawn(command, commandArgs, { cwd: ROOT, env: process.env });
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  child.on('error', (error) => done({ label, code: 1, ms: Date.now() - started, output: String(error) }));
  child.on('close', (code) => done({ label, code: code ?? 1, ms: Date.now() - started, output }));
});

const results = [];
const note = (result) => {
  results.push(result);
  console.log(`${result.code === 0 ? 'ok  ' : 'FAIL'} ${result.label} (${(result.ms / 1000).toFixed(1)} s)`);
};
const node = (script) => run(script, process.execPath, [join('scripts', script)]);

if (everything && !args.includes('--no-types')) {
  note(await run('types', process.execPath, [join('node_modules', 'typescript', 'bin', 'tsc'), '-p', 'tsconfig.json', '--noEmit']));
}

const together = names.filter((name) => !ALONE.has(name));
const width = Math.max(2, Math.min(8, availableParallelism() - 2));
let next = 0;
await Promise.all(Array.from({ length: width }, async () => {
  while (next < together.length) note(await node(together[next++]));
}));
for (const name of names.filter((one) => ALONE.has(one))) note(await node(name));

if (everything) note(await run('vitest: lab/particles', process.execPath, [join('node_modules', 'vitest', 'vitest.mjs'), 'run', 'src/app/lab/particles']));

const failed = results.filter((result) => result.code !== 0);
for (const result of failed) {
  const lines = result.output.trim().split('\n').filter((line) => !/^ok\s/.test(line));
  console.log(`\n── ${result.label} ──\n${lines.slice(-40).join('\n')}`);
}
console.log(`\n${results.length - failed.length} of ${results.length} passed${failed.length > 0 ? `; failed: ${failed.map((result) => result.label).join(', ')}` : ''}`);
process.exit(failed.length > 0 ? 1 : 0);
