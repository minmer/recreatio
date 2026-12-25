/**
 * 2026-12-25 — ONE PAGE FOR EVERY TEXT, THE HELP PAGE, TIDYING (common goal, Library & Scriptorium package 8), without a browser
 * and without the service, on made-up entries:
 *
 *   views          the page of any text shows the views it has (`viewsOf`); every text opens on that page (`itemHref`)
 *   one function   the delivery a recording belongs to (`deliveryFor`): the folder uses it, and a package says where a recording
 *                  named nowhere would fit, without attaching it
 *   series         what counts as a series is data of the project types (`projectTypeCounts`)
 *   old topics     become nodes of an index by theme, a preview first; names already there are left out; the old entries stay
 *   help page      „Gdzie co jest" shows every row of the one table (`library/belongs.ts`)
 *
 *   node scripts/app-text-page-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-text-page-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { viewsOf } from '${app}scriptorium/sermons/page/pageModel';
export { itemHref } from '${app}scriptorium/sermons/home/HomeBits';
export { deliveryFor, matchFolder } from '${app}scriptorium/sermons/home/folderMatch';
export { preparePackage, packageWarnings } from '${app}scriptorium/sermons/package';
export { projectTypeCounts } from '${app}library/libraryKinds';
export { isSermonProject } from '${app}scriptorium/sermons/sermonModel';
export { topicPlan } from '${app}library/topicIndex';
export { WhereIsWhat } from '${app}library/shelf/WhereIsWhat';
export { BELONGS } from '${app}library/belongs';
export { t } from '${app}core/i18n';
export { renderToStaticMarkup } from 'react-dom/server';
export { createElement } from 'react';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const X = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

/* -- The views of a text ------------------------------------------------------------------------------------------------------- */
{
  const sermon = { id: 'T1', kind: 'text', data: { title: 'Kazanie', plan: [{ id: 'p1', text: 'Wstęp' }], body: 'Treść.' } };
  const said = { id: 'D1', kind: 'delivery', data: { texts: ['T1'], audio: 'a.mp3' } };
  eq(X.viewsOf(sermon, [said]), ['tafla', 'transkrypt', 'artykul', 'plan'], 'a preached sermon with plan and body: all four views');
  const article = { id: 'A1', kind: 'text', data: { title: 'Artykuł', body: 'Tekst artykułu.', kinds: ['article'] } };
  eq(X.viewsOf(article, []), ['artykul'], 'an article: only Artykuł');
  eq(X.viewsOf({ id: 'E', kind: 'text', data: { title: 'Pusty' } }, []), ['plan'], 'an empty text: the one view to start from');
  const item = { id: 'A1', title: 'Artykuł', sermon: null, entry: article };
  eq(X.itemHref('lib', item), '#/workspace/scriptorium/lib/kazania/kazanie/A1', 'an article opens on the one page too');
}

/* -- The one function for a recording's delivery ------------------------------------------------------------------------------------ */
{
  const dels = [
    { id: 'D-A', kind: 'delivery', data: { date: '2026-01-01', occasion: 'Msza 10:00' } },
    { id: 'D-B', kind: 'delivery', data: { date: '2026-01-01', occasion: 'Msza 12:00' } },
    { id: 'D-C', kind: 'delivery', data: { date: '2026-01-06', occasion: 'Objawienie' } }
  ];
  eq(X.deliveryFor('2026-01-01 10.05.mp3', dels).delivery, 'D-A', 'by date and time: the Mass that began before the file');
  eq(X.deliveryFor('2026-01-01 12.10.mp3', dels).delivery, 'D-B', 'the later one');
  eq(X.deliveryFor('2026-01-06.mp3', dels).how, 'date', 'by the date alone when the day has one delivery');
  eq(X.deliveryFor('nagranie.mp3', dels).how, 'none', 'no date in the name: nothing');
  const folder = X.matchFolder([{ name: '2026-01-01 10.05.mp3' }, { name: '2026-01-06.mp3' }], dels);
  eq(folder.files.map((f) => [f.file.name, f.delivery]), [['2026-01-01 10.05.mp3', 'D-A'], ['2026-01-06.mp3', 'D-C']], 'the folder goes through the same function');

  const doc = { format: 'recreatio.scriptorium', entries: [{ id: 'D-X', kind: 'delivery', data: { date: '2026-02-02', occasion: 'Ofiarowanie' } }] };
  const { report } = X.preparePackage(doc, [{ path: 'scriptorium.json', size: 10 }, { path: 'nagrania/2026-02-02.mp3', size: 1000 }]);
  eq(report.unused, ['nagrania/2026-02-02.mp3'], 'a recording the document names nowhere is not attached');
  eq(report.fits, [{ path: 'nagrania/2026-02-02.mp3', date: '2026-02-02', title: 'Ofiarowanie' }], 'but the package says where it fits');
  ok(X.packageWarnings(report).some((w) => w.includes('2026-02-02') && w.includes('Ofiarowanie')), 'in its warning');
}

/* -- Series as data ------------------------------------------------------------------------------------------------------------------ */
{
  eq(['retreat', 'roraty', 'series', 'book', 'musical', 'index'].map(X.projectTypeCounts), ['series', 'series', 'series', 'book', '', ''], 'the type list says what counts as a series');
  ok(X.isSermonProject({ id: 'P', kind: 'project', data: { projectType: 'roraty' } }), 'Roraty is a series');
  ok(!X.isSermonProject({ id: 'P', kind: 'project', data: { projectType: 'book' } }), 'a book is not');
}

/* -- Old topics become index nodes --------------------------------------------------------------------------------------------------- */
{
  const topics = [
    { id: 'tp1', kind: 'topic', data: { name: 'Dlaczego ksiądz całuje ołtarz?', description: 'O pocałunku ołtarza.' } },
    { id: 'tp2', kind: 'topic', data: { name: 'Po co post?' } },
    { id: 'tp3', kind: 'topic', data: { name: 'Czym jest Adwent?' } }
  ];
  const fresh = X.topicPlan(topics, [], 'Moje pytania');
  eq(fresh.index, null, 'without an index by theme a new one is made');
  eq(fresh.inputs[0].data, { projectType: 'index', entrance: 'theme', title: 'Moje pytania' }, 'an index with the Temat entrance');
  eq(fresh.made.length, 3, 'one node per topic');
  const node = fresh.inputs.find((i) => i.kind === 'node' && i.data.title === 'Dlaczego ksiądz całuje ołtarz?');
  eq(node.data.intro, 'O pocałunku ołtarza.', 'its description becomes the intro');
  eq(node.data.project, [fresh.inputs[0].id], 'under the index');
  const writing = [{ id: 'IDX', kind: 'project', data: { projectType: 'index', title: 'Pytania' } }, { id: 'N1', kind: 'node', data: { project: ['IDX'], title: 'Po co post?', order: 1 } }];
  const again = X.topicPlan(topics, writing, 'Moje pytania');
  eq(again.index, 'IDX', 'an index by theme that exists is used');
  eq(again.skipped.map((s) => s.title), ['Po co post?'], 'a name the index has is left out');
  ok(again.inputs.every((i) => i.kind === 'node' && i.data.order > 1), 'the new nodes come after the existing ones');
  eq(X.topicPlan([], writing, 'x').inputs, [], 'nothing to do: nothing saved');
}

/* -- „Gdzie co jest" ---------------------------------------------------------------------------------------------------------------- */
{
  const html = X.renderToStaticMarkup(X.createElement(X.WhereIsWhat));
  eq((html.match(/data-where-home=/g) ?? []).length, X.BELONGS.length, 'every row of the one table');
  ok(X.BELONGS.every((b) => html.includes(X.t(b.what).replace(/&/g, '&amp;').replace(/"/g, '&quot;').slice(0, 20))), 'in words of the locale');
  ok(html.includes('href="#/workspace/scriptorium"') && html.includes('href="#/workspace/library/polka"'), 'with the way to the workshop and the shelf');
}

await rm(workspace, { recursive: true, force: true });
console.log(`app-text-page-check: ${checks} checks passed`);
