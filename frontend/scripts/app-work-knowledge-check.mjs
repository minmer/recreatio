/**
 * 2026-12-06 — DIE BAZA WIEDZY EINES WERKS, EHRLICH (`scriptorium/work/KnowledgeBox.tsx`): ein importiertes Werk mit Vorlage
 * und ohne Baza bekommt ein ruhiges Angebot (anlegen / verbinden) — nie „konnte nicht angelegt werden"; ein wirklich
 * gescheitertes Anlegen zeigt den Grund und „Noch einmal"; eine verbundene Baza mit Rest-Problem sagt es; alles gut: nichts.
 * Das Schema kommt aus der Vorlage des Werks (fertig oder eigen; sonst Buch).
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-work-kb-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { KnowledgeBox, workSchemaOf } from '${app}scriptorium/work/KnowledgeBox';
export { readWork } from '${app}scriptorium/work/workModel';
export { renderToStaticMarkup } from 'react-dom/server';
export { createElement } from 'react';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };

try {
  const ctxOf = (data, lens = null) => {
    const project = { id: 'P', kind: 'project', data: { title: 'Wewnątrz liturgii', lang: 'pl', ...data } };
    const entries = [project];
    const store = { all: () => entries, get: (id) => entries.find((e) => e.id === id), title: (e) => e.data.title };
    const work = { model: m.readWork(project, store) };
    return { project, store, work, lens, readOnly: false, me: {}, library: {}, setProject: () => undefined, href: () => '#' };
  };
  const html = (ctx) => m.renderToStaticMarkup(m.createElement(m.KnowledgeBox, { ctx }));

  /* Das Werk des Besitzers: aus einem Import, workTemplate „book", keine Baza. */
  const imported = ctxOf({ workTemplate: 'book' });
  const offer = html(imported);
  ok(offer.includes('no knowledge base yet') && offer.includes('Create the knowledge base') && !/failed/i.test(offer), 'an imported work without a base: a calm offer, never „could not be created"');
  const lens = { sourceList: () => [{ kind: 'knowledge', name: 'Wiedza: liturgia', store: { libraryId: 'K1' } }] };
  ok(html(ctxOf({ workTemplate: 'book' }, lens)).includes('Wiedza: liturgia'), 'existing knowledge bases of the area can be connected instead');
  const failed = html(ctxOf({ workTemplate: 'book', knowledgeProblem: 'Brak klucza obszaru' }));
  ok(failed.includes('Creating the knowledge base failed: Brak klucza obszaru') && failed.includes('Try again'), 'a real failure shows its reason and „Try again"');
  const partial = html(ctxOf({ knowledge: [{ base: 'K1' }], knowledgeProblem: 'settings conflict' }));
  ok(partial.includes('connected, but not everything was set up: settings conflict') && !partial.includes('Create the knowledge base'), 'a linked base with a leftover problem says so — no second base offered');
  ok(html(ctxOf({ knowledge: [{ base: 'K1' }] })) === '', 'all fine: nothing');
  ok(html({ ...imported, readOnly: true }) === '', 'a reader sees nothing to do');

  /* Das Schema aus der Vorlage. */
  const book = m.workSchemaOf(imported, 'Fallback');
  ok(book.schema !== null && book.schema.format === 'recreatio.cogita.schema' && Array.isArray(book.schema.kinds) && book.schema.kinds.length > 0, 'the schema comes from the work template (book)');
  ok(book.schema.settings?.purpose === 'work', 'the base is marked as the knowledge of a work');
  const none = m.workSchemaOf(ctxOf({}), 'Fallback');
  ok(none.schema !== null, 'a work without a template gets the book kinds');

  console.log(`Knowledge base of a work: ${checks} checks passed.`);
} finally {
  await rm(workspace, { recursive: true, force: true });
}
