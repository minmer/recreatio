/**
 * THE BIN FOR PAGES (pages/pageBin.ts): the menu without what leads to a page in the bin (the same cases as `PageBinChecks` of the service),
 * the order in which pages go and come back, what is sent, and what an answer about the bin says in the language of the app.
 */
import { useLocale } from './i18n-node.mjs';
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replaceAll('\\', '/');
let done = 0, failed = 0;
const check = (name, got, want) => {
  done += 1;
  if (JSON.stringify(got) === JSON.stringify(want)) console.log(`ok   ${name}`);
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

await useLocale('en');
const work = await mkdtemp(join(tmpdir(), 'app-page-bin-'));
await writeFile(join(work, 'entry.ts'), `
export * from '${app}pages/pageBin';
export { openSubpage } from '${app}areas/access';
export { goneOf } from '${app}pages/pageSeal';
export { call } from '${app}core/session';
export { HISTORY_ACTS } from '${app}people/historySection';
`);
await build({
  entryPoints: [join(work, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(work, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: 'https://service.example' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const asked = [];
/* No account here: the leading role is not known, so nothing is signed; the service would refuse it. */
const unknown = { status: 404, body: { error: '-' } };
let answer = (_, init) => (init?.method === 'POST' ? { body: {} } : unknown);
globalThis.fetch = async (url, init) => {
  const path = new URL(String(url)).pathname;
  if (init?.method === 'POST') asked.push([path, JSON.parse(init.body).path]);
  const said = answer(path, init);
  return new Response(JSON.stringify(said.body), { status: said.status ?? 200, headers: { 'Content-Type': 'application/json' } });
};
const m = await import(pathToFileURL(join(work, 'entry.mjs')).href);

/* -- The menu -- */
const entry = (label, kind, target, ...children) => ({ label, kind, target, children });
const menu = [
  entry('One', 'abs', 'p/one'),
  entry('Two', 'abs', 'p/two', entry('Three', 'rel', 'three'), entry('Out', 'url', 'https://example.org')),
  entry('Head', 'none', '', entry('One again', 'rel', 'one')),
  entry('Empty head', 'none', '')
];
const labels = (items) => items.map((one) => (one.children.length === 0 ? one.label : [one.label, labels(one.children)]));
check('nothing in the bin: the very same menu', [m.withoutGone(menu, 'p', []) === menu, m.withoutGone(menu, 'p', null) === menu, m.withoutGone(menu, 'p', undefined) === menu], [true, true, true]);
check('an entry goes, and a heading with nothing left below it', labels(m.withoutGone(menu, 'p', ['p/one'])), [['Two', ['Three', 'Out']], 'Empty head']);
const headed = m.withoutGone(menu, 'p', ['p/two']).find((one) => one.label === 'Two');
check('an entry with others below it stays as a heading', [headed.kind, headed.target, labels(headed.children)], ['none', '', ['Three', 'Out']]);
check('the menu that was given is not changed', menu[1].kind, 'abs');

/* -- The order -- */
check('the page goes last, the deepest first', m.asideOrder('a', ['a/b', 'a/b/c', 'a/b', 'a/z']), ['a/b/c', 'a/b', 'a/z', 'a']);
check('alone', m.asideOrder('a', []), ['a']);
await m.putAside(['a/b', 'a']);
check('one request for each page', asked, [['/workspace/bin', 'a/b'], ['/workspace/bin', 'a']]);
asked.length = 0;
await m.bringBack(['a/b', 'a']);
check('back: the upper one first', asked, [['/workspace/bin/back', 'a'], ['/workspace/bin/back', 'a/b']]);
const card = (path, until) => ({ path, until, title: null, roleId: 'r' });
check('the list: what goes first stands first', m.binOrder([card('b', '2027-02-01'), card('c', '2027-01-01'), card('a', '2027-02-01')]).map((one) => one.path), ['c', 'a', 'b']);

/* -- Refusals -- */
answer = (path, init) => (init?.method === 'POST' && JSON.parse(init.body).path === 'a' ? { status: 409, body: { error: 'po polsku', code: 'in-bin' } } : init?.method === 'POST' ? { body: {} } : unknown);
const half = await m.putAside(['a/b', 'a']).catch((e) => e);
check('stopped on the way: what is done already is said', [half.done, half.message], [['a/b'], 'This page is in the bin. Bring it back first, under Pages → Bin. 1 page is already in the bin.']);
answer = (_, init) => (init?.method === 'POST' ? { status: 409, body: { error: 'po polsku', code: 'address-in-bin', until: '2027-01-29T12:00:00Z' } } : unknown);
check('a taken address: until when, in the language of the app', (await m.openSubpage('a', 'r').catch((e) => e)).message,
  'This address belongs to a page in the bin and is free again on 29 January 2027. The page can be brought back under Pages → Bin.');
check('the history knows it', m.HISTORY_ACTS.includes('address-bin'), true);
const told = async (body) => { answer = () => ({ status: 409, body: { error: 'po polsku', ...body } }); return (await m.call('/x', { method: 'POST', body: '{}' }).catch((e) => e)).message; };
check('a taken address whose thirty days are over: no day is promised', await told({ code: 'address-in-bin', until: null }), 'This address belongs to a page in the bin and is not free yet. The page can be brought back under Pages → Bin.');
check('a module on a page in the bin', [await told({ code: 'module-in-bin', binned: 1, living: 0 }), await told({ code: 'module-in-bin', binned: 2, living: 1 })],
  ['This module stands on 1 page in the bin. It can be deleted once it stands on no page.', 'This module stands on 2 pages in the bin. It can be deleted once it stands on no page. It also stands on 1 other page.']);

/* -- A sealed menu: marks instead of addresses (as `PageBin.Marks` reckons them) -- */
const markOf = (salt, path) => createHash('sha256').update(`${salt}\n${path}`).digest().subarray(0, 12).toString('base64url');
const marks = { salt: 'made-up', all: [markOf('made-up', 'p/three'), markOf('made-up', 'p/unknown'), markOf('other', 'p/one')] };
check('an entry is recognised by its mark, at any depth; a mark without an entry says nothing', await m.goneOf(menu, 'p', marks), ['p/three']);
check('no marks, nothing gone', [await m.goneOf(menu, 'p', null), await m.goneOf(menu, 'p', { salt: 's', all: [] })], [null, null]);

/* -- What the question says, together with the pages that are ticked -- */
const names = (pages, others = 0) => ({ pages, others });
const then = {
  addresses: ['short'], menus: names(['a', 'a/b']), links: names(['a/b'], 2), files: names([], 1), fileGroups: 1, groups: [], people: 3,
  forms: [
    { id: 'only-here', answers: 2, entrance: false, on: names([]) }, { id: 'also-below', answers: 0, entrance: false, on: names(['a/b']) },
    { id: 'also-theirs', answers: 0, entrance: false, on: names([], 1) }, { id: 'to-be-let-in', answers: 0, entrance: true, on: names([]) }
  ],
  portals: [{ id: 'sends', on: names(['a/b']) }]
};
const summed = (gone) => { const o = m.outcome(then, new Set(gone)); return [o.forms.map((one) => one.id), o.portals.length, o.menus.pages, [o.links.pages, o.links.others], o.files.others]; };
check('a form closes only where it stood nowhere else; the one for asking to be let in stays open', summed(['a/x']), [['only-here'], 1, ['a', 'a/b'], [['a/b'], 2], 1]);
check('a page that goes as well is not named, and a form that stood only on both closes', summed(['a/x', 'a/b']), [['only-here', 'also-below'], 0, ['a'], [[], 2], 1]);
check('the thirty days: over or not', [m.isLate('2020-01-01T00:00:00Z'), m.isLate('2999-01-01T00:00:00Z')], [true, false]);

await rm(work, { recursive: true, force: true });
console.log(`${done} checks, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
