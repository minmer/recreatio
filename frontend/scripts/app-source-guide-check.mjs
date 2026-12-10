/**
 * 2026-12-08 — DER LEITFADEN „tekst-zrodla-AI.md" UND SEINE BEISPIELE gegen die echte App, ohne Browser:
 *   1. jedes Beispiel (`templates/library/examples/*.json`) geht durch `planWorkWithText` (wie der Import „Dzieło z tekstem")
 *      ohne Fehler und mit GENAU den erwarteten Warnungen (meist keiner); das Beispiel der Aktualisierung gegen das Werk und das
 *      Verzeichnis, die das erste Beispiel hinterlässt — es ersetzt einen Teil (gleicher Schlüssel) und fügt einen hinzu;
 *   2. dasselbe über die Prüfung des MCP (`checkImport('work-with-text' | 'source-text')`);
 *   3. jeder ```json-Block des Leitfadens ist gültiges JSON, und jedes Beispiel steht wörtlich im Leitfaden;
 *   4. die Schreibweisen der Stellen, die der Leitfaden als gültig nennt, liest `parsePlace` ohne Rest.
 *
 *   node scripts/app-source-guide-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const GUIDE = '../templates/library/tekst-zrodla-AI.md';
const EXAMPLES = '../templates/library/examples/';

const workspace = await mkdtemp(join(tmpdir(), 'app-source-guide-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * as L from '${app}library/locations';
export * as S from '${app}library/sourceText';
export * as I from '${app}library/sourceImport';
export { checkImport } from '${app}importCheck/registry';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const { L, S, I, checkImport } = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let passed = 0;
let failed = 0;
const check = async (name, fn) => {
  try { await fn(); passed += 1; console.log(`ok   ${name}`); } catch (e) { failed += 1; console.log(`FAIL ${name}: ${e.message}`); }
};

const empty = { get: () => undefined, byKey: () => undefined };
const files = (await readdir(EXAMPLES)).filter((f) => f.endsWith('.json')).sort();
const docs = new Map();
for (const f of files) docs.set(f, JSON.parse(await readFile(`${EXAMPLES}${f}`, 'utf8')));

/* Erwartete Warnungen je Beispiel (Teilstrings); fehlt ein Beispiel hier: keine. */
const EXPECTED = {
  /* TODO(series): heute warnt der Import beim Wechsel aus einer Serie mit Zeichen zurück — hier gibt es keinen. */
};

/* Das Werk und das Verzeichnis nach dem ersten Beispiel — für die Aktualisierung (Beispiel 10). */
const first = docs.get('01-ksiazka-z-numerami-stron.json');
const firstPlan = I.planWorkWithText(first, empty);
let manifest;
let workAfter;
if (!('error' in firstPlan)) {
  workAfter = firstPlan.work;
  for (const [i, d] of S.portionDocs(firstPlan.doc).entries()) {
    const p = S.planSourceImport(d, { work: workAfter, ...(manifest === undefined ? {} : { manifest }) });
    manifest = S.readManifest(S.nextManifest(manifest, workAfter.id, p, `part-${i}`));
  }
}
const afterFirst = { get: (id) => (workAfter && id === workAfter.id ? workAfter : undefined), byKey: (k) => (workAfter && k.toLowerCase() === workAfter.key.toLowerCase() ? workAfter : undefined) };

for (const [file, doc] of docs) {
  const update = file.startsWith('10-');
  await check(`1. ${file}: planWorkWithText — no error, expected warnings`, () => {
    const plan = update ? I.planWorkWithText(doc, afterFirst, (id) => (id === workAfter.id ? manifest : undefined)) : I.planWorkWithText(doc, empty);
    assert.ok(!('error' in plan), 'error' in plan ? plan.error : '');
    const want = EXPECTED[file] ?? [];
    assert.equal(plan.warnings.length, want.length, `warnings: ${JSON.stringify(plan.warnings)}`);
    want.forEach((w, i) => assert.ok(plan.warnings[i].includes(w), plan.warnings[i]));
    if (update) {
      assert.equal(plan.workIsNew, false, 'the work is found by its key, not created again');
      assert.ok(plan.lines.some((l) => l.includes('rozdz-2') && /zast/i.test(l)), `rozdz-2 replaced: ${plan.lines.join(' | ')}`);
      assert.ok(plan.lines.some((l) => l.includes('rozdz-3') && !/zast/i.test(l)), 'rozdz-3 added');
      assert.ok(!plan.lines.some((l) => l.includes('rozdz-1')), 'rozdz-1, not named, stays untouched');
    } else {
      assert.equal(plan.workIsNew, true);
    }
  });
  await check(`2. ${file}: check_import (${update ? 'source-text' : 'work-with-text'}) — ok`, async () => {
    const res = await checkImport(update ? 'source-text' : 'work-with-text', doc);
    if (update) {
      /* Die Prüfung des MCP für „source-text" liest heute nur einen Teil je Dokument (portion + blocks), nicht "portions". */
      for (const one of S.portionDocs(doc)) {
        const r = await checkImport('source-text', one);
        assert.ok(r.ok, JSON.stringify(r.messages));
      }
    } else {
      assert.ok(res.ok, JSON.stringify(res.messages));
      assert.equal(res.messages.filter((x) => x.level === 'warning').length, (EXPECTED[file] ?? []).length, JSON.stringify(res.messages));
    }
  });
}

await check('3. every ```json block of the guide parses, every example stands in the guide', async () => {
  const guide = (await readFile(GUIDE, 'utf8')).replace(/\r\n/g, '\n');
  const blocks = [...guide.matchAll(/```json\n([\s\S]*?)\n```/g)].map((m) => m[1]);
  assert.ok(blocks.length >= docs.size, `only ${blocks.length} json blocks`);
  blocks.forEach((b, i) => { try { JSON.parse(b); } catch (e) { throw new Error(`json block ${i + 1}: ${e.message}`); } });
  for (const [file, doc] of docs) assert.ok(blocks.some((b) => JSON.stringify(JSON.parse(b)) === JSON.stringify(doc)), `${file} is not in the guide`);
});

await check('4. the place spellings the guide names are read without rest', () => {
  const ok = {
    pages: ['s. 8', 's. 8–9', 's. xii', 's. 8*', "s. 8'", "s. 8''", 's. (8)', 's. [8]', 's. 8**', 's. A12', 'rozdz. 3', 'rozdz. 3, ak. 5'],
    outline: ['rozdz. 3', 'rozdz. 3, ak. 5', 'rozdz. 3, ak. 5–7', 'ks. 1, rozdz. 1, ak. 1', 'cz. 2, rozdz. 1, ak. 3', 'rozdz. 3, § 2'],
    bible: ['J 21', 'J 21,15', 'J 21,15-17'],
    numbered: ['nr 24', 'kan. 915 § 1'],
    sections: ['§ 43'],
    decimal: ['2.0121'],
    aquinas: ['I, q. 2, a. 3, ad 1']
  };
  for (const [scheme, list] of Object.entries(ok)) for (const x of list) {
    const p = L.parsePlace(x, scheme);
    assert.ok(p.spans.length + p.pages.length > 0 && p.rest === '', `${scheme} ${x}: ${JSON.stringify(p)}`);
  }
  /* Die Serien sind verschieden: dieselbe Zahl in zwei Serien — zwei Seiten. */
  const keys = ['8', '[8]', '8*', "8'", "8''", '(8)', '8**'].map(L.seriesKeyOf);
  assert.equal(new Set(keys).size, keys.length, JSON.stringify(keys));
});

console.log(`\n${passed} ok, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
