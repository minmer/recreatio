// usage: node golden.mjs <base|new> <out.json>   (cwd = frontend). base = drawingLayout.base.ts (HEAD copy)
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const { useLocale } = await import(pathToFileURL(join(process.cwd(), 'scripts/i18n-node.mjs')).href);
await useLocale('en');
const which = process.argv[2];
const out = process.argv[3];
const ws = await mkdtemp(join(tmpdir(), 'golden-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(ws, 'entry.ts'), `
export { layoutDrawing } from '${app}pages/motion/${which === 'base' ? 'drawingLayout.base' : 'drawingLayout'}';
export { LIVE_EXAMPLES } from '${app}pages/motion/liveExamples';
`);
await build({ entryPoints: [join(ws, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(ws, 'entry.mjs'), jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error' });
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(ws, 'entry.mjs')).href);
await rm(ws, { recursive: true, force: true });
const extra = JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/drawing-layout-inputs.json'), 'utf8'));
const inputs = [...M.LIVE_EXAMPLES.map((e) => ({ key: `example:${e.key}`, drawing: e.drawing })), ...extra.map((e) => ({ key: e.key, drawing: e.drawing }))];
const result = {};
for (const [i, inp] of inputs.entries()) {
  for (const mode of ['full', 'quick']) {
    const r = M.layoutDrawing(inp.drawing, mode === 'quick' ? { devices: ['phone'], quick: true, maxBoxes: 0 } : {});
    const compact = { ok: r.ok, size: r.size, viewBox: r.viewBox, error: r.error, problems: r.problems.map((p) => `${p.code}|${p.device ?? ''}|${p.at}|${p.a}|${p.b ?? ''}|${(p.paths ?? []).join(',')}|${p.message}`), notes: r.notes, cases: r.cases.map((c) => c.label) };
    result[`${inp.key}#${mode}`] = { hash: createHash('sha256').update(JSON.stringify(r)).digest('hex').slice(0, 16), problems: compact.problems.length, compact: createHash('sha256').update(JSON.stringify(compact)).digest('hex').slice(0, 16) };
  }
}
await writeFile(out, JSON.stringify({ inputs: inputs.length, result }, null, 1));
console.log(which, inputs.length, 'inputs;', Object.values(result).reduce((a, r) => a + r.problems, 0), 'problems total');
