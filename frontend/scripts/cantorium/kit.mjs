/**
 * 2026-12-25 — THE CANTORIUM'S CHECK KIT, shared by the parts of `app-cantorium-check.mjs` (one file per area in this folder) and the
 * benchmark (`cantorium-bench.mjs`). `bundle(code)` builds app modules with esbuild for Node (the same way every app check does) and
 * imports them; `row()` records a measured value against its limit; the runner prints the table and writes `last-results.json`.
 */
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

export const FRONTEND = fileURLToPath(new URL('../..', import.meta.url));
/** The app's source folder with forward slashes, for import lines: `${APP}cantorium/dsp/fft`. */
export const APP = join(FRONTEND, 'src/app/').replace(/\\/g, '/');
export const FIXTURES = join(FRONTEND, 'scripts/fixtures').replace(/\\/g, '/');

const made = [];

/**
 * Bundle a TypeScript entry (its text, importing app modules by `${APP}…`) for Node and import it. Workers, worklets and DOM-only
 * modules must not be in it. JSON locales load through `i18n-node.mjs` (call `useLocale` before, the runner does).
 */
export async function bundle(code, label = 'entry') {
  const dir = await mkdtemp(join(tmpdir(), `cantorium-${label}-`));
  made.push(dir);
  const entry = join(dir, 'entry.ts');
  await writeFile(entry, code);
  const out = join(dir, 'entry.mjs');
  await build({
    entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', jsx: 'automatic',
    nodePaths: [join(FRONTEND, 'node_modules')], loader: { '.json': 'json', '.wasm': 'file', '.onnx': 'file' },
    define: { 'import.meta.env': JSON.stringify({ DEV: false, BASE_URL: '/', VITE_APP_API: '' }) },
    /* Vite's worker addresses (`?worker&url`) are empty: nothing here opens a microphone. */
    plugins: [{ name: 'worker-url', setup(b) {
      b.onResolve({ filter: /\?worker&url$/ }, (a) => ({ path: a.path, namespace: 'worker-url' }));
      b.onLoad({ filter: /.*/, namespace: 'worker-url' }, () => ({ contents: "export default '';", loader: 'js' }));
    } }]
  });
  return import(pathToFileURL(out).href);
}

/** Remove the bundles made by this run. */
export async function cleanup() {
  for (const dir of made.splice(0)) await rm(dir, { recursive: true, force: true }).catch(() => undefined);
}

/**
 * A measured row: `ok` decides pass/fail; `limit` says what it was measured against (text). Informational rows pass `ok: null`.
 * Returns the row so an area can collect them.
 */
export function row(area, name, value, unit, limit, ok) {
  return { area, name, value: typeof value === 'number' ? Number(value.toPrecision(5)) : value, unit, limit, ok };
}

/** Time a function (ms). */
export async function timed(fn) {
  const t0 = performance.now();
  const value = await fn();
  return { value, ms: performance.now() - t0 };
}
