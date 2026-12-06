/**
 * 2026-12-06 — DIE FERTIGEN VORLAGEN EINES WERKS ALS DATEIEN: schreibt jede Vorlage aus
 * `src/app/scriptorium/work/readyTemplates.ts` polnisch nach `templates/scriptorium/<key>.json` — dieselben, die die
 * App in der Sprache des Werks baut; die KI liest sie über MCP. Nach jeder Änderung der Vorlagen oder ihrer Wörter
 * (`locales/<lang>/workTemplates.json`) neu laufen lassen:
 *
 *   node scripts/work-templates.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'work-templates-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const entry = join(workspace, 'entry.ts');
await writeFile(entry, `export { readyDoc, READY_KEYS } from '${app}scriptorium/work/readyTemplates';\nexport { readTemplate } from '${app}scriptorium/work/workTemplate';\n`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const { readyDoc, READY_KEYS, readTemplate } = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

const out = join(process.cwd(), '..', 'templates', 'scriptorium');
await mkdir(out, { recursive: true });
for (const key of READY_KEYS) {
  const doc = readyDoc(key, 'pl');
  const read = readTemplate(doc);
  if ('error' in read) throw new Error(`${key}: ${read.error}`);
  await writeFile(join(out, `${key}.json`), `${JSON.stringify(doc, null, 2)}\n`);
  console.log(`templates/scriptorium/${key}.json`);
}
await rm(workspace, { recursive: true, force: true });
