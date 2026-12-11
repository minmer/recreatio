/**
 * 2026-12-11 — DAS FORMAT DER SCHICHTEN FÜR MCP (P6, documentation/cogita-layers/DESIGN.md §8), ohne Browser und ohne Dienst:
 *   1. die Beschreibung des Kursformats trägt den Teil „Warstwy" mit jedem Schlüssel und das vollständige Beispiel wörtlich;
 *   2. das Beispiel (`LAYERS_EXAMPLE`) geht durch den Import der App (`planImport` → `importProblems` → `applyImport`) ohne Fehler,
 *      wenn seine Medien im Paket stehen — und ohne Paket meldet der Import die fehlenden Medien;
 *   3. nach dem Import: gebundene Fragen nicht unter den Karten, aber in `contextCards`; Odcinki, Arkusze, Zajęcia im Export,
 *      der Besitzer als @name; die Kontrolle der Schichten ohne `must`;
 *   4. die Abschrift für MCP: `cards.scopes` (Zahlen je Kontext, Besitzer mit ihren Fragen, keine Waisen), nichts bei einer Baza
 *      ohne Schichten;
 *   5. die Leitfäden: guide-layers liegt da und erklärt das Überführen der drei Erzählarten.
 *
 *   node scripts/app-layers-format-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-layers-format-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { LAYERS_EXAMPLE, layersDescription } from '${app}cogita/layers/layersFormat';
export { planImport, importProblems, applyImport, exportCourse, courseDescription } from '${app}cogita/json';
export { layerFindings } from '${app}cogita/layers/layerChecks';
export { MemoryStore, memoryBase } from '${app}cogita/memoryBase';
export { CogitaLibrary } from '${app}cogita/store';
export { scopesForAi } from '${app}aiAccess/aiSnapshot';
`);
await build({
  entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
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
const EX = M.LAYERS_EXAMPLE;

/* == 1. Die Beschreibung ============================================================================================================ */
{
  const part = M.layersDescription();
  const whole = M.courseDescription();
  check('the course description carries the part „Warstwy" (P5 calls layersDescription once)', whole.includes(part), true);
  check('the part carries the complete example verbatim', part.includes(JSON.stringify(EX)), true);
  const keys = ['"scope"', '"owner"', '"sigFigs"', '"media"', '"package"', '"duration"', '"episodes"', '"segments"', '"markers"', '"checkpoints"', '"questions"', '"links"',
    '"after"', '"at"', '"from"', '"worksheets"', '"phases"', '"purpose"', '"tasks"', '"steps"', '"final"', '"formula"', '"hints"', '"solution"', '"selfCheck"', '"space"',
    '"classSessions"', '"forClass"', '"items"', '"note"', 'cards.scopes', 'guide-layers', 'start_upload', 'layer.boundNoBase', 'layer.baseChanged', 'layer.unlinked'];
  check('the part names every key, the setup field, the guide and the checks', keys.filter((k) => !part.includes(k)), []);
}

/* == 2./3. Das Beispiel durch den Import ============================================================================================ */
const packaged = new Map(EX.media.map((m) => [m.package, 'ok']));
{
  const store = new M.MemoryStore('warstwy-test', 'warstwy-obszar');
  const writer = new M.CogitaLibrary(store, true);
  const plan = M.planImport(writer, EX);
  check('the example plans without an error', 'error' in plan ? plan.error : null, null);
  if (!('error' in plan)) {
    const without = M.importProblems(writer, plan);
    check('without the package the import reports the three media as missing (blocked)', without.blocked.filter((m) => /media|nagra|plik|Medi/i.test(m)).length >= 3, true);
    const withPackage = M.importProblems(writer, plan, packaged);
    check('with the package (every "package" path present) the example has no blocking problem', withPackage.blocked, []);
    if (withPackage.kept.length > 0) console.log(`     warnings kept: ${withPackage.kept.join(' | ')}`);
    await M.applyImport(writer, plan, () => undefined, [], packaged);
    const lib = new M.CogitaLibrary(store, false);
    const made = await lib.cards();
    const keyOf = (c) => c.key;
    const bound = made.context.map(keyOf);
    check('bound questions are not among the cards (never scheduled outside their owner)', made.cards.some((c) => c.scope !== undefined), false);
    check('bound questions are the context cards: 2 narrative, 4 worksheet, 1 class', ['narrative', 'worksheet', 'class'].map((s) => made.context.filter((c) => c.scope === s).length), [2, 4, 1]);
    check('every group with bound members has a base card carrying them', ['warstwy/sila', 'warstwy/przyspieszenie', 'warstwy/orbita'].map((g) => made.cards.some((c) => c.group === `group:${g}` && (c.bound ?? []).length > 0)), [true, true, true]);
    check('bound keys are all known', bound.length, 7);
    const out = M.exportCourse(lib, 'warstwy');
    check('export: one media list with three items, two episodes, one worksheet, one session', [out.media?.length, out.episodes?.length, out.worksheets?.length, out.classSessions?.length], [3, 2, 1, 1]);
    const rakieta = out.entities.find((e) => e.ref === '@warstwy/q/iss-rakieta');
    check('export: a bound question keeps "scope" and names its owner by @name', [rakieta?.data.scope, rakieta?.data.owner], ['narrative', '@warstwy/ep/iss']);
    check('export: a media item names its package path, never the file', out.media.map((m) => [m.package, 'file' in m]), EX.media.map((m) => [m.package, false]));
    const findings = M.layerFindings(lib, packaged);
    check('the layer checks find nothing that must be fixed in the example', findings.filter((f) => f.weight === 'must').map((f) => f.code), []);
    if (findings.length > 0) console.log(`     layer findings: ${findings.map((f) => `${f.code}(${f.weight})`).join(', ')}`);

    /* == 4. Die Abschrift für MCP ================================================================================================= */
    const scopes = M.scopesForAi(lib);
    check('cards.scopes: counts per scope (4 base incl. the vote, 2 narrative, 4 worksheet, 1 class)', scopes?.counts, { base: 4, narrative: 2, worksheet: 4, class: 1 });
    const owners = Object.fromEntries((scopes?.owners ?? []).map((o) => [o.owner, [o.kind, o.scope, o.questions.length]]));
    check('cards.scopes: each owner by @name with its kind, scope and questions', owners, {
      '@warstwy/ep/iss': ['episode', 'narrative', 2], '@warstwy/ep/iss-film': ['episode', 'narrative', 0],
      '@warstwy/ark/iss': ['worksheet', 'worksheet', 4], '@warstwy/zaj/iss': ['classsession', 'class', 1]
    });
    check('cards.scopes: no orphans', scopes?.orphans ?? [], []);
  }
  const plain = await M.memoryBase({ format: 'recreatio.cogita.course', kinds: EX.kinds, entities: EX.entities.filter((e) => e.data.scope === undefined) });
  check('cards.scopes: nothing for a base without layers (the snapshot stays as it was)', 'error' in plain ? plain.error : M.scopesForAi(plain.lib), null);
}

/* == 5. Die Leitfäden ================================================================================================================ */
{
  const guide = await readFile('../templates/cogita/warstwy-AI.md', 'utf8');
  check('guide-layers explains the model, the layers and the migration of the three story kinds',
    ['## 2. The knowledge model', '## 3. When to use which layer', '## 8. Migrating an existing world', 'Jednostka opowieści', 'Część opowieści', 'Linia (opowieść)', '### 8.3 Turning a concrete story question', '### 8.4 What to leave unchanged', 'layer.boundNoBase'].filter((k) => !guide.includes(k)), []);
  const good = await readFile('../templates/cogita/dobry-swiat-AI.md', 'utf8');
  const map = await readFile('../templates/cogita/weltkarte-AI.md', 'utf8');
  check('guide-good-world and guide-world-map name the layers', [good.includes('## 1.7a Layers') && good.includes('guide-layers'), map.includes('## 5c. Warstwy')], [true, true]);
  const formats = await readFile('scripts/import-formats.mjs', 'utf8');
  check('import-formats registers guide-layers and example-layers', [formats.includes("id: 'guide-layers'"), formats.includes("id: 'example-layers'")], [true, true]);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
