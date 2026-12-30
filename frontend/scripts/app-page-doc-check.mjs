/**
 * A PAGE AS A DOCUMENT (2026-12-29, documentation/recreatio R3; `pages/doc/`).
 *
 *   the model    the mark, the order, "any part is enough", what an old app's save does to it, moving, undo of a removal
 *   ten things   each writes kinds that exist; what is brought together or retired is not offered
 *   the starts   parish, event, group, announcement, empty: nothing is written twice, date and place are never text
 *   what is over over, empty, gone, not reached: four different answers, for the author and for visitors
 *   the change   an older page in place: the same parts, forms and guests, back to exactly what it was; a break in between breaks nothing
 *   the JSON     out and in again, the way back to modules, an addition at its place, the description for assistants
 *   the browser  read at 320, 390 and 1280, light and dark; a text written on a phone, removed and brought back
 *
 *   node scripts/app-page-doc-check.mjs      (NO_BROWSER=1: without the last part)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-page-doc-'));
const app = `${process.cwd().replace(/\\/g, '/')}/src/app`;
let passed = 0;
const problems = [];
const check = async (name, run) => { try { await run(); passed += 1; } catch (e) { problems.push(`${name}: ${String(e.message).split('\n').slice(0, 30).join(' ')}`); } };

await writeFile(join(workspace, 'entry.ts'), [
  ...['docModel', 'docStarts', 'docNotes', 'docHead', 'docWhy', 'docContent', 'docMake', 'docDraft', 'docTurn', 'docWords', 'docMass', 'writeMarks'].map((f) => `export * from '${app}/pages/doc/${f}';`),
  `export { firstFreeCell } from '${app}/pages/layout';`,
  `export { planImport, exportPage, DEFAULT_IMPORT } from '${app}/pages/pageJson';`,
  `export { pageDescription, documentExample } from '${app}/pages/pageJsonText';`,
  `export { createPartsSaver, sameParts, isChanged } from '${app}/pages/partsSaver';`,
  `export { WorkspaceError } from '${app}/core/session';`,
  `export { loadPage, saveParts, savePage, forgetLoadedPageKeys } from '${app}/pages/page';`,
  `export { NO_LOOK } from '${app}/pages/slides/slideLook';`,
  `export { partOf } from '${app}/pages/parts/registry';`,
  `export { readLink } from '${app}/pages/part';`
].join('\n'));
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')], outfile: join(workspace, 'entry.mjs'),
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" }, define: { 'import.meta.env': '{"DEV":false,"VITE_APP_API":""}' }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

let n = 0;
const id = () => `00000000-0000-7000-8000-${String((n += 1)).padStart(12, '0')}`;
const text = (title, body = 'words') => M.newPart(id(), 'text', { title, body });
const names = (parts) => M.docOrder(parts).map((p) => p.config.title || p.kind);

/* -- the model -- */
await check('stacked: full width on every size, one below the other, every part marked', () => {
  const parts = M.stack([text('a'), M.newPart(id(), 'masses', { calendar: 'x' }), text('c')]);
  let row = 0;
  for (const p of parts) for (const [size, cols] of [['desktop', 6], ['tablet', 4], ['mobile', 2]]) { assert.equal(p.layout[size].position.col, 1); assert.equal(p.layout[size].size.colSpan, cols, size); }
  for (const p of parts) { assert.ok(p.layout.desktop.position.row > row); row = p.layout.desktop.position.row; assert.ok(M.isDocPart(p)); }
  assert.deepEqual(names([...parts].reverse()), ['a', 'masses', 'c'], 'the order is the frames, not the list');
  assert.ok(JSON.stringify(parts[1].layout).length < 400);
});
await check('one mark is enough; none is a page of modules', () => {
  const parts = M.stack([text('a'), text('b')]);
  assert.equal(M.isDocPage(M.unmark(parts)), false);
  assert.equal(M.isDocPage([M.unmark(parts)[0], parts[1]]), true);
  assert.equal(M.isDocPage([]), false);
  assert.ok(M.looksStacked(M.unmark(parts)), 'a stack without marks is recognised');
});
await check('an old app moves one part, removes one and adds one without a mark: still a document, in that order', () => {
  const [a, b, c] = M.stack([text('a'), text('b'), text('c')]);
  const strange = text('new');
  const cell = { position: M.firstFreeCell([a, c], { colSpan: 3, rowSpan: 3 }, 6, 'desktop'), size: { colSpan: 3, rowSpan: 3 } };
  const saved = [c, a, { ...strange, layout: { desktop: cell, tablet: { ...cell, size: { colSpan: 2, rowSpan: 3 } }, mobile: { ...cell, size: { colSpan: 2, rowSpan: 3 } } } }];
  void b;
  assert.ok(M.isDocPage(saved));
  assert.deepEqual(new Set(names(saved)), new Set(['a', 'c', 'new']));
  const again = M.stack(M.docOrder(saved));
  assert.ok(again.every(M.isDocPart) && again.every((p) => p.layout.desktop.size.colSpan === 6));
  assert.ok(names(again).indexOf('a') < names(again).indexOf('c'));
});
await check('up, down, between, away; what else a layout says stays', () => {
  const parts = M.stack([text('a'), { ...text('b'), layout: { lang: 'de', doc: 1 } }, text('c')]);
  const b = parts[1].id;
  assert.deepEqual(names(M.moveBy(parts, b, -1)), ['b', 'a', 'c']);
  assert.deepEqual(names(M.moveBy(parts, b, 9)), ['a', 'c', 'b']);
  assert.deepEqual(names(M.insertAt(parts, 1, text('x'))), ['a', 'x', 'b', 'c']);
  assert.deepEqual(names(M.without(parts, b)), ['a', 'c']);
  assert.equal(M.moveBy(parts, b, 1).find((p) => p.id === b).layout.lang, 'de');
  assert.equal(M.DOC_LIMIT, 60);
});
await check('side by side only what is small, and a text with the dates after it', () => {
  const shape = (...kinds) => M.rowsOfDoc(kinds.map((kind) => ({ kind, config: { body: 'x' } }))).map((r) => `${r.shape}${r.parts.length}`).join(' ');
  assert.equal(shape('masses', 'text', 'calendar', 'contact', 'hours'), 'one1 beside2 small2');
  assert.equal(shape('text', 'text', 'form'), 'one1 one1 one1'); assert.equal(shape('text', 'events', 'calendar', 'calendar'), 'beside3 one1');
  assert.equal(M.rowsOfDoc([{ kind: 'text', config: { body: 'x'.repeat(5000) } }, { kind: 'calendar', config: {} }]).length, 2);
});

/* -- ten things -- */
await check('ten things, each with kinds that exist; retired kinds keep their thing but are not offered', () => {
  assert.equal(M.THINGS.length, 10);
  for (const thing of M.THINGS) for (const kind of M.OFFERED[thing]) { assert.ok(M.partOf(kind) !== undefined && M.partOf(kind) !== null, `${kind} does not exist`); assert.equal(M.thingOf(kind), thing); }
  const offered = new Set(M.THINGS.flatMap((t) => M.OFFERED[t]));
  for (const kind of ['notice', 'hero', 'shortinfos', 'links', 'plan', 'costs', 'shape', 'physics']) assert.ok(!offered.has(kind), `${kind} is offered`);
});
await check('in three languages: a name for every thing and every start, a sentence for every note', async () => {
  for (const lang of ['en', 'de', 'pl']) {
    const words = JSON.parse(await readFile(join(process.cwd(), `src/locales/${lang}/pageDocEdit.json`), 'utf8'));
    const all = JSON.stringify(words);
    for (const thing of M.THINGS) assert.ok(typeof words.things?.[thing] === 'string' || typeof words.things?.[thing]?.name === 'string' || typeof words.add?.[thing]?.name === 'string', `${lang}: ${thing}`);
    for (const start of M.STARTS) assert.ok(all.includes(`"${start}"`), `${lang}: ${start}`);
    for (const key of ['past', 'cancelled', 'closed', 'gone', 'lostSome', 'unset', 'blank', 'noMasses', 'noDates', 'noEvents', 'noGroups', 'noSource', 'ownPast']) assert.ok(words.note?.[key], `${lang}: note.${key}`);
  }
});
await check('files become a picture, a gallery and a list by themselves; a place is read from what was pasted', () => {
  const file = (name, image) => ({ ref: `page-image:${name}`, name, image, says: '12 kB' });
  assert.deepEqual(M.partsOfFiles([file('a.jpg', true)], id).map((p) => p.kind), ['image']);
  assert.deepEqual(M.partsOfFiles([file('a.jpg', true), file('b.jpg', true), file('plan_2027.pdf', false)], id).map((p) => p.kind), ['gallery', 'files']);
  assert.equal(M.plainName('plan_2027.pdf'), 'plan 2027');
  assert.deepEqual(M.placeIn('https://www.openstreetmap.org/?mlat=49.5&mlon=20.25#map=15/49.5/20.25'), { lat: 49.5, lon: 20.25 });
  assert.deepEqual(M.placeIn('49.5, 20.25'), { lat: 49.5, lon: 20.25 });
  assert.equal(M.placeIn('Linden Street 1'), null);
});
await check('the buttons of the text field: set, taken away, on several lines, a list that goes on', () => {
  const bold = M.wrap('come warm today', 6, 6, '**'); assert.equal(bold.text, 'come **warm** today');
  assert.equal(M.wrap(bold.text, bold.from, bold.to, '**').text, 'come warm today');
  assert.equal(M.lead('a\nb', 0, 3, '- ').text, '- a\n- b'); assert.equal(M.lead('- a\n- b', 0, 7, '- ').text, 'a\nb');
  assert.equal(M.enter('- a', 3).text, '- a\n- '); assert.equal(M.enter('- a\n- ', 6).text, '- a\n'); assert.equal(M.enter('a', 1), null);
  assert.equal(M.linkIn('', 0, 0, 'example.org/a', 'here').text, '[here](https://example.org/a)');
});
await check('links: an https address stays outside, an address of the app stays inside', () => {
  assert.match(M.linksOf({ body: 'A — https://example.org/x\nB — meadow/news' }).map((l) => `${l.away}:${l.href}`).join(' '), /^true:https:\/\/example\.org\/x false:#?\/?/);
});

await check('a line of links or hours goes through the two fields and comes back as the reader reads it', () => {
  for (const row of ['Zapisy - rok 2027 — a/b', 'News - meadow/news', 'https://example.org/x', 'A — b - c']) assert.deepEqual(M.linksOf({ body: M.pairLine(M.linkPair(row)) }), M.linksOf({ body: row }), row);
  for (const row of ['Monday — 9:00 - 11:00', 'Mon – Fri — 8:00 – 16:00', 'Monday: 9:00 to 11:00', 'closed', 'Friday - 16:00–18:00']) assert.deepEqual(M.hoursOf({ body: M.pairLine(M.hourPair(row)) }), M.hoursOf({ body: row }), row);
});

/* -- the starts -- */
const around = { areaId: 'A', title: 'Meadow', lead: 'By the brook', controller: { address: '1 Linden Street', phone: '1', email: 'a@example.org' }, massCalendars: ['M'], calendars: ['C'], events: 2, groups: 1, forms: ['F'], program: { calendar: 'C', item: 'I' } };
const words = { news: 'News', dates: 'Dates', about: 'About', newsBody: 'Hello' };
const kinds = (start, a = around) => M.partsOf(start, a, words, id).map((p) => p.kind);
await check('a start is made of what exists, and stays short', () => {
  assert.deepEqual(kinds('parish'), ['masses', 'text', 'events', 'calendar', 'events', 'contact', 'hours']);
  assert.deepEqual(kinds('event'), ['event', 'text', 'program', 'form', 'contact']);
  assert.deepEqual(kinds('group'), ['event', 'text', 'calendar', 'events', 'form', 'contact']);
  assert.deepEqual(kinds('announcement'), ['text']); assert.deepEqual(kinds('empty', null), ['text']);
  const bare = { ...around, controller: null, massCalendars: [], calendars: [], events: 0, groups: 0, forms: [], program: null };
  assert.deepEqual(kinds('event', bare), ['event', 'text']); assert.deepEqual(kinds('parish', bare), ['text', 'contact', 'hours']);
  for (const start of M.STARTS) assert.ok(M.isDocPage(M.partsOf(start, around, words, id)));
});
await check('nothing typed twice: no name, date or place in a text; the form is the form itself', () => {
  const parts = M.partsOf('event', around, words, id);
  assert.ok(!JSON.stringify(parts.map((p) => p.config)).includes('By the brook'));
  assert.equal(parts.find((p) => p.kind === 'form').moduleId, 'F');
  assert.deepEqual([parts[0].config.area, parts[2].config.item], ['A', 'I']);
});

/* -- what is over, empty, gone -- */
const seen = (state, more = {}) => ({ state, ...more });
await check('every answer has its note and its press; visitors see news, not holes', () => {
  const p = (kind, config = { areas: 'x' }) => ({ kind, config });
  const note = (kind, s, own, config) => { const x = M.noteOf(p(kind, config), s === null ? undefined : seen(s), own); return x === null ? null : `${x.key}/${x.fix}/${x.hidden}`; };
  assert.equal(note('program', 'past'), 'past/remove/true'); assert.equal(note('form', 'closed'), 'closed/reopen/false'); assert.equal(note('calendar', 'gone'), 'gone/choose/true');
  assert.equal(note('masses', 'empty'), 'noMasses/masses/true'); assert.equal(note('calendar', 'empty'), 'noDates/calendar/true'); assert.equal(note('events', 'empty'), 'noEvents/why/true');
  assert.equal(note('events', 'empty', false, {}), 'noSource/choose/true'); assert.equal(note('text', null, false, { title: 'x', body: '' }), 'blank/write/true');
  assert.equal(note('calendar', 'there'), null); assert.equal(note('calendar', 'unreachable'), null, 'the network is not the fault of the page'); assert.equal(note('calendar', null), null, 'still asked');
  assert.equal(note('event', 'cancelled', true), null);
  const shown = (kind, s) => M.shownToVisitors(p(kind), s === null ? undefined : seen(s));
  for (const s of ['past', 'empty', 'gone', 'unset']) assert.equal(shown('calendar', s), false, s);
  for (const s of ['there', 'cancelled', 'closed', 'unreachable', null]) assert.equal(shown('calendar', s), true, String(s));
  assert.equal(M.typedContent(p('contact', { address: '' })), false);
  /* A form says for what it is: with a name, or on the page of one event. The name goes out only by a press of the author. */
  const form = (config, own, about) => { const n = M.noteOf(p('form', config), seen('there'), own, about); return n === null ? null : `${n.key}/${n.fix}/${n.hidden}`; };
  assert.deepEqual([form({}), form({ title: 'Festival' }), form({}, false, true)], ['nameless/name/false', null, null]);
});
await check('the group a published page is about: whose card stands on it, and only when the page bears its name', () => {
  const [card, list, two] = [M.newPart('1', 'event', { area: 'A' }), M.newPart('2', 'events', { areas: 'B' }), M.newPart('3', 'events', { areas: 'C,D' })];
  assert.deepEqual([M.aboutGroups([list, card]), M.aboutGroups([two]), M.aboutGroups([text('x')])], [['A', 'B'], [], []]);
  assert.deepEqual([M.bearsName(' retreat ', [null, 'Retreat']), M.bearsName('News', ['Retreat', undefined]), M.bearsName('', [''])], [true, false, false]);
});
await check('why a list of events is empty is said with the reason of each group', () => {
  const state = (profile) => ({ profile: { kind: 'event', main: { path: 'a' }, ended: false, category: 'retreat', ...profile } });
  assert.equal(M.whyNot(state({ main: null }), 'event', '', 'coming', new Set()), 'noPage');
  assert.equal(M.whyNot(state({}), 'event', '', 'coming', new Set(['a'])), 'pageClosed');
  assert.equal(M.whyNot(state({ ended: true }), 'event', '', 'coming', new Set()), 'over');
  assert.equal(M.whyNot(state({}), 'event', 'Hike', 'coming', new Set()), 'otherWord');
  assert.equal(M.whyNot(state({}), 'event', 'Retreat', 'coming', new Set()), null);
});
await check('the head: what comes next, never the event of the page itself, at most three', () => {
  const now = new Date(2027, 0, 4, 10, 0); const soon = (d, title, href = null) => ({ title, at: new Date(2027, 0, 4 + d, 18, 0), end: null, allDay: false, place: null, href, areaId: null });
  const [masses, dates, event, form, hours] = [M.newPart('1', 'masses', {}), M.newPart('2', 'calendar', {}), M.newPart('3', 'event', {}), M.newPart('4', 'form', {}), M.newPart('5', 'hours', { body: 'Monday — 9:00-11:00' })];
  const parts = M.stack([event, masses, dates, form, hours]);
  const face = { areaId: 'A', type: 'event', title: 'Retreat', path: 'other', item: { startsAt: soon(9).at.toISOString() }, ended: false, cancelled: false };
  const map = new Map([['1', seen('there', { next: soon(0, 'Mass') })], ['2', seen('there', { next: soon(2, 'Hike') })], ['3', seen('there', { faces: [face], next: soon(9, 'Retreat', 'other') })], ['4', seen('there')]]);
  assert.deepEqual(M.headPosts(parts, 'meadow', map, now).map((p) => p.kind), ['join', 'mass', 'date']);
  assert.equal(M.ownEvent(parts, 'meadow', map), null); assert.equal(M.ownEvent(parts, 'other', map).partId, '3'); assert.equal(M.ownEvent(parts, 'meadow', map, 'Retreat').partId, '3', 'a second page of the same name');
  assert.deepEqual(M.headPosts(M.stack([event]), 'meadow', map, now, 'Retreat'), []);
  const office = M.headPosts(M.stack([hours]), 'meadow', new Map(), now)[0]; assert.deepEqual([office.kind, office.open], ['hours', true]);
  assert.equal(M.headPosts(M.stack([hours]), 'meadow', new Map(), new Date(2027, 0, 5, 10, 0)).length, 0);
  /* The way down to the contact comes last and takes nobody's place; near the top or without content there is none. */
  const contact = (config) => M.newPart('6', 'contact', config); const kinds = (list) => M.headPosts(M.stack(list), 'meadow', map, now).map((p) => p.kind + (p.kind === 'contact' ? `:${p.value}` : ''));
  assert.deepEqual(kinds([event, masses, dates, form, hours, contact({ phone: '12', address: 'x' })]), ['join', 'mass', 'date', 'contact:12']);
  assert.deepEqual([kinds([masses, contact({ phone: '12' })]), kinds([dates, masses, contact({ phone: ' ' })])], [['mass'], ['mass', 'date']]);
});
await check('beside the time of a Mass stands only what is not ordinary', () => {
  assert.deepEqual(['Msza święta', 'Holy Mass', 'Heilige Messe', 'Suma', 'Msza święta z udziałem dzieci', 'Msza wieczorna', 'Messe am Abend'].map((s) => M.ownName(s)), ['', '', '', 'Suma', 'z udziałem dzieci', 'Msza wieczorna', 'am Abend']);
  const at = (place) => ({ name: '', place });
  assert.equal(M.usualPlace([at('Church'), at('Church'), at('Chapel')]), 'Church'); assert.equal(M.usualPlace([at('Church'), at('Chapel')]), null);
});
await check('dates in the words of the language', () => {
  const now = new Date(2027, 0, 4, 10, 0);
  assert.equal(M.farOf(new Date(2027, 0, 5, 7, 0), now, 'en'), 'tomorrow'); assert.equal(M.farOf(new Date(2027, 0, 12, 7, 0), now, 'de'), 'in 8 Tagen');
  assert.match(M.whenWords(new Date(2027, 0, 15, 17, 0), new Date(2027, 0, 17, 15, 0), false, now, 'pl'), /15\s?[–-]\s?17 stycznia/);
});

/* -- an older page changes over -- */
const frame = (row, col, colSpan, rowSpan = 3) => ({ position: { row, col }, size: { colSpan, rowSpan } });
const older = () => [
  { ...text('right'), layout: { desktop: frame(1, 4, 3), tablet: frame(4, 1, 4), slide: { enter: 'fade' }, show: { s1: [1] } } },
  { ...text('left'), layout: { desktop: frame(1, 1, 3), mobile: frame(1, 1, 2), lang: 'de' }, audienceAreaId: 'AB-1' },
  { ...M.newPart('f1', 'form', { form: 'x' }, 'FORM'), layout: { desktop: frame(4, 1, 6) } }];
const store = (parts, mode = 'page', look = M.NO_LOOK) => {
  const at = { parts, mode, look, calls: [], breakAt: null };
  const step = (name, run) => async (...args) => { at.calls.push(name); if (at.breakAt === name) { at.breakAt = null; throw new Error('gone'); } run(...args); };
  at.write = { parts: step('parts', (p) => { at.parts = JSON.parse(JSON.stringify(p)); }), look: step('look', (m, l) => { at.mode = m; at.look = l; }) };
  return at;
};
await check('an older page changes over in place: the same parts with everything that hangs on them, in reading order', async () => {
  const old = older(); const was = JSON.stringify(old); const at = store(old);
  await M.turnPage(at.write, old, at.mode, at.look);
  assert.equal(JSON.stringify(old), was); assert.deepEqual(at.calls, ['parts']);
  assert.ok(M.isDocPage(at.parts)); assert.deepEqual(names(at.parts), ['left', 'right', 'form']);
  for (const o of old) { const p = at.parts.find((x) => x.id === o.id); assert.deepEqual([p.moduleId, p.kind, p.config, p.audienceAreaId, p.layout.slide, p.layout.show, p.layout.lang], [o.moduleId, o.kind, o.config, o.audienceAreaId, o.layout.slide, o.layout.show, o.layout.lang]); }
  assert.deepEqual(M.turned(at.parts, 'page'), at.parts);
  assert.equal(M.formBefore(old), null); assert.equal(M.formBefore(at.parts), 'page');
});
await check('one press back: exactly what it was; what was written stays, what was added stands below, what was removed stays away', async () => {
  for (const [mode, look, form] of [['page', M.NO_LOOK, 'page'], ['page', { ...M.NO_LOOK, whole: true }, 'whole'], ['slides', { ...M.NO_LOOK, theme: 'x' }, 'slides'], ['presentation', M.NO_LOOK, 'presentation']]) {
    const old = older(); const at = store(old, mode, look);
    await M.turnPage(at.write, old, mode, look);
    assert.equal(at.mode, 'page', form); assert.notEqual(at.look.whole, true); assert.equal(M.formBefore(at.parts), form);
    await M.turnPageBack(at.write, at.parts, at.look);
    const byId = (parts) => Object.fromEntries(parts.map((p) => [p.id, p]));
    assert.deepEqual(byId(at.parts), byId(old), form); assert.deepEqual([at.mode, at.look], [mode, look], form);
  }
  const at = store(older()); await M.turnPage(at.write, at.parts, 'page', at.look);
  let parts = M.insertAt(at.parts, 1, text('new')); parts = M.without(parts, parts.find((p) => p.config.title === 'right').id);
  parts = M.withConfig(parts, parts.find((p) => p.config.title === 'left').id, { body: 'later words' });
  const back = M.turnedBack(parts);
  assert.ok(!M.isDocPage(back)); assert.deepEqual(names(back), ['left', 'form', 'new']); assert.equal(back.find((p) => p.config.title === 'left').config.body, 'later words');
  assert.ok(back.every((p) => p.layout.was === undefined && p.layout.doc === undefined)); assert.equal(back.find((p) => p.config.title === 'new').layout.desktop.position.row, 7);
});
await check('a break between the two writes leaves the old page standing, and the same press goes on', async () => {
  const old = older(); const at = store(old, 'slides', M.NO_LOOK); at.breakAt = 'look';
  await assert.rejects(M.turnPage(at.write, at.parts, at.mode, at.look)); assert.equal(at.mode, 'slides'); assert.equal(M.formBefore(at.parts), 'slides');
  await M.turnPage(at.write, at.parts, at.mode, at.look); assert.equal(at.mode, 'page'); assert.equal(M.formBefore(at.parts), 'slides');
  at.breakAt = 'parts'; await assert.rejects(M.turnPageBack(at.write, at.parts, at.look)); assert.equal(at.mode, 'slides');
  await M.turnPageBack(at.write, at.parts, at.look); assert.equal(M.formBefore(at.parts), null); assert.equal(at.mode, 'slides');
});
await check('what cannot change over is said', () => {
  assert.equal(M.turnProblem([], 'page'), 'empty'); assert.equal(M.turnProblem(older(), 'page'), null);
  assert.equal(M.turnProblem([{ ...text('a'), layout: { slide: 'x'.repeat(7990) } }], 'slides'), 'tooBig');
  assert.equal(M.freePath('meadow', 'new', ['meadow/new', 'Meadow/New-2']), 'meadow/new-3');
});

/* -- saved on what was read -- */
await check('every save stands on the answer before it; a lost answer is not somebody else; somebody else stops everything', async () => {
  const wire = (parts) => parts.map((p) => ({ ...p, moduleId: p.moduleId ?? p.id, layout: JSON.stringify(p.layout), config: JSON.stringify(p.config) }));
  const words = (body) => M.stack([M.newPart('0a', 'text', { title: '', body }), M.newPart('0b', 'form', {}, 'F1')]);
  const at = { parts: wire(words('start')), mark: 1 }, seen = []; let lose = false, clashes = 0, old = false;
  const saver = M.createPartsSaver({
    words: () => 'changed', onChanged: () => { clashes += 1; },
    load: async () => ({ parts: at.parts, partsMark: old ? undefined : `m${at.mark}` }),
    save: async (parts, on) => {
      seen.push(on); await new Promise((d) => setTimeout(d, 5));
      if (on !== null && on !== `m${at.mark}`) throw Object.assign(new M.WorkspaceError('409', 'changed'), { status: 409 });
      at.parts = wire(parts); at.mark += 1; if (lose) { lose = false; throw new Error('no answer'); }
      return old ? {} : { mark: `m${at.mark}` };
    }
  });
  const said = () => JSON.parse(at.parts[0].config).body;
  await saver.read(async () => ({ parts: at.parts, partsMark: 'm1' }));
  await Promise.all([saver.send(words('one')), saver.send(words('two'))]);
  assert.deepEqual(seen, ['m1', 'm2'], 'the second waits for the answer of the first'); assert.equal(said(), 'two');
  lose = true; await assert.rejects(saver.send(words('three'))); assert.equal(said(), 'three');
  await saver.send(words('four')); assert.equal(said(), 'four', 'after a lost answer the work goes on'); assert.equal(clashes, 0);
  at.mark += 1; await saver.send(words('five')); assert.equal(clashes, 0, 'the same content under another mark (sealed anew) is nobody else');
  at.parts = wire(words('somebody else')); at.mark += 1;
  await assert.rejects(saver.send(words('six')), (e) => M.isChanged(e)); assert.equal(clashes, 1); assert.equal(said(), 'somebody else');
  const asked = seen.length; await assert.rejects(saver.send(words('seven'))); assert.equal(seen.length, asked, 'stopped: nothing goes out');
  saver.anyway(); await saver.send(words('seven')); assert.equal(seen.at(-1), null); assert.equal(said(), 'seven');
  await saver.send(words('eight')); assert.equal(seen.at(-1), `m${at.mark - 1}`, 'and after that as always');
  at.parts = wire(words('again else')); at.mark += 1; await assert.rejects(saver.send(words('nine')));
  await saver.read(async () => ({ parts: at.parts, partsMark: `m${at.mark}` })); await saver.send(words('ten')); assert.equal(said(), 'ten');
  old = true; await saver.read(async () => ({ parts: at.parts })); await saver.send(words('old service')); await saver.send(words('old again')); assert.deepEqual(seen.slice(-2), [null, null]); assert.equal(said(), 'old again');
});

await check('a page that was sealed never goes out in the open, also after the keys of the tab were forgotten', async () => {
  const real = globalThis.fetch; let seal = { id: 'p', v: 1, w: [] }; const out = [];
  globalThis.fetch = async (url, init) => {
    if (init?.method !== undefined && init.method !== 'GET') out.push(String(init.body));
    return new Response(JSON.stringify({ path: 'meadow', title: null, lead: null, updatedAt: null, parts: [], seal, id: 'p' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    assert.equal((await M.loadPage('meadow')).locked, true);
    M.forgetLoadedPageKeys();
    await assert.rejects(M.saveParts('meadow', [text('secret')])); await assert.rejects(M.savePage('meadow', { title: 'secret', lead: null })); assert.deepEqual(out, []);
    seal = null; await M.saveParts('meadow', [text('open again')]); assert.equal(out.length, 1, 'opened in the meantime: saved');
  } finally { globalThis.fetch = real; }
});

/* -- the JSON -- */
const now = (parts) => ({ path: 'meadow', title: 'Meadow', lead: '', mode: 'page', look: M.NO_LOOK, parts, logic: null, menu: null });
const plan = (doc, was, options = {}) => { const p = M.planImport(JSON.parse(JSON.stringify(doc)), was, { ...M.DEFAULT_IMPORT, ...options }); assert.ok(!('error' in p), p.error); return p; };
await check('a document goes out short and comes back the same', () => {
  const parts = M.stack([text('one'), M.newPart(id(), 'contact', { title: '', address: 'x', phone: '', email: '' }), text('two', 'a\n\nb')]);
  const out = M.exportPage(now(parts));
  assert.equal(out.mode, 'document'); assert.ok(out.modules.every((m) => m.layout === undefined));
  const back = plan(out, now(parts), { replace: true });
  const say = (list) => list.map((p) => [p.id, p.kind, p.config.title || '', p.config.body || '', p.config.address || '']); assert.deepEqual(say(back.parts), say(M.docOrder(parts)));
  assert.ok(M.isDocPage(back.parts)); assert.equal(back.mode, 'page');
});
await check('onto another page, and from modules to a document and back', () => {
  const grid = M.unmark(M.stack([text('old')]));
  assert.equal(M.exportPage(now(grid)).mode, 'page');
  const doc = plan(M.documentExample(), now(grid), { replace: true });
  assert.deepEqual(names(doc.parts), ['Announcements', 'hours', 'contact']); assert.ok(M.isDocPage(doc.parts)); assert.equal(doc.warnings.length, 0, JSON.stringify(doc.warnings));
  const back = plan({ ...M.exportPage(now(doc.parts)), mode: 'page' }, now(doc.parts), { replace: true });
  assert.equal(M.isDocPage(back.parts), false); assert.equal(back.parts.length, 3);
});
await check('an addition without "mode" keeps the document, after the module that stands before it', () => {
  const parts = M.stack([text('a'), text('b'), text('c')]);
  const out = M.exportPage(now(parts));
  const more = plan({ format: out.format, version: 1, modules: [out.modules[1], { kind: 'text', config: { title: 'new', body: ['x'] } }] }, now(parts));
  assert.ok(M.isDocPage(more.parts)); assert.deepEqual(names(more.parts), ['a', 'b', 'new', 'c']);
});
await check('an old document with its frames still makes a page of modules', () => {
  const grid = M.unmark(M.stack([text('old')])); const out = M.exportPage(now(grid));
  assert.ok(out.modules[0].layout !== undefined); const back = plan(out, now(grid), { replace: true });
  assert.equal(M.isDocPage(back.parts), false); assert.deepEqual(back.parts[0].layout.desktop, grid[0].layout.desktop);
});
await check('the description for assistants says the short way first', () => {
  const said = M.pageDescription(); const said1 = typeof said === 'string' ? said : JSON.stringify(said);
  assert.ok(said1.includes('"document"') && said1.includes('nobody arranges'));
});

/* -- the weight -- */
await check('the reader does not bring the editor, and every live part comes only when a page has it', async () => {
  const { metafile } = await build({ entryPoints: [`${app}/pages/doc/PageDoc.tsx`], bundle: true, splitting: true, format: 'esm', platform: 'browser', jsx: 'automatic', write: false, metafile: true, outdir: join(workspace, 'w'), nodePaths: [join(process.cwd(), 'node_modules')], define: { 'import.meta.env': '{"DEV":false}' }, loader: { '.woff2': 'empty', '.woff': 'empty', '.png': 'empty', '.svg': 'empty', '.ttf': 'empty' }, logLevel: 'silent' });
  const files = Object.keys(metafile.inputs); const reached = new Set(); const go = (f) => { if (reached.has(f)) return; reached.add(f); for (const i of metafile.inputs[f]?.imports ?? []) if (i.kind !== 'dynamic-import') go(i.path); };
  go(files.find((f) => f.endsWith('pages/doc/PageDoc.tsx')));
  const never = [...reached].filter((f) => /(DocEditor|DocAdd|DocWrite|DocStart|DocNote|docEdit\.css|PageBuilder|PageEditor|forms\/FormCard|masses\/MassCard|calendar\/shownDates|parts\/registry|motion\/expr|slides\/slides|cogita\/(?!logic|knowness|modeWords))/.test(f));
  assert.deepEqual(never, []);
});

/* -- the browser -- */
if (process.env.NO_BROWSER !== '1' && findBrowser() !== null) {
  const page = await buildPage(join(workspace, 'page'), 'pageDoc', join(process.cwd(), 'scripts/harness/pageDoc.tsx'), { body: 'margin:0', lang: 'en' });
  const b = await launch({ page, width: 1280, height: 900 });
  const open = async (query) => { await b.open(query, 500); assert.ok(await b.until("window.__ready === true && document.querySelector('.pd-week, [data-doc-editor]') !== null", 12000), String(await b.eval("document.getElementById('err')?.textContent ?? document.body.innerText.slice(0, 300)"))); await b.until("document.body.innerText.includes('Hike')", 8000); await b.sleep(300); };
  const contrast = `(() => {
    const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1; const x = canvas.getContext('2d', { willReadFrequently: true });
    const rgb = (s) => { x.clearRect(0, 0, 1, 1); x.fillStyle = s; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; };
    const bad = [];
    for (const e of document.querySelectorAll('.pd *, .pd-head *')) {
      const own = [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim() !== ''); if (!own || e.getClientRects().length === 0 || e.closest('.ui-sr, svg')) continue;
      let up = e, ground = null; while (up !== null && ground === null) { for (const layer of ['::after', '::before', null]) { const s = getComputedStyle(up, layer); if (layer !== null && (s.content === 'none' || s.position !== 'absolute' || parseFloat(s.width) < up.clientWidth * 0.8 || parseFloat(s.height) < up.clientHeight * 0.8)) continue; const g = rgb(s.backgroundColor); if (g[3] === 255) { ground = g; break; } } up = up.parentElement; }
      if (ground === null) ground = [255, 255, 255];
      const ink = rgb(getComputedStyle(e).color); const [p, q] = [lum(ink.slice(0, 3)), lum(ground.slice(0, 3))].sort((m, n) => n - m); const ratio = (p + 0.05) / (q + 0.05);
      const size = parseFloat(getComputedStyle(e).fontSize), big = size >= 24 || (size >= 18.66 && Number(getComputedStyle(e).fontWeight) >= 700);
      if (ratio < (big ? 3 : 4.5)) bad.push(e.textContent.trim().slice(0, 30) + ' ' + ratio.toFixed(2));
    }
    return bad;
  })()`;
  try {
    for (const [w, h, dark, lang] of [[320, 640, 0, 'pl'], [320, 640, 1, 'de'], [390, 844, 0, 'en'], [390, 844, 1, 'pl'], [1280, 900, 0, 'de'], [1280, 900, 1, 'en']]) {
      await check(`read at ${w}, ${dark ? 'dark' : 'light'}, ${lang}`, async () => {
        await b.size(w, h, w < 700); await open(`at=read&lang=${lang}&dark=${dark}`);
        assert.ok(await b.eval('document.documentElement.scrollWidth') <= w, `wider than the screen: ${await b.eval('document.documentElement.scrollWidth')}`);
        assert.deepEqual(await b.eval(contrast), []);
        assert.deepEqual(await b.eval("[...document.querySelectorAll('.pd a, .pd button, .pd-head a, .pd-head button')].filter((e) => e.getClientRects().length > 0 && e.closest('p, li > span, .pd-prose') === null && e.getBoundingClientRect().height < 43.5).map((e) => e.textContent.slice(0, 30) + ' ' + e.getBoundingClientRect().height)"), []);
        assert.equal(await b.eval("document.querySelectorAll('h1').length"), 1);
      });
    }
    await check('what is empty or gone does not stand there; what was not reached says so and can be asked again', async () => {
      await b.size(1280, 900); await open('at=read&lang=en');
      const said = await b.eval("document.querySelector('[data-doc]').innerText");
      for (const hole of ['Nothing here yet', 'Empty calendar', 'Gone calendar']) assert.ok(!said.includes(hole), hole);
      assert.ok(said.includes('Not reached')); assert.ok(await b.eval("[...document.querySelectorAll('[data-doc] button')].length") >= 1);
      assert.ok(said.includes('Sung Mass') && said.includes('a funeral elsewhere')); assert.ok(!(await b.eval("document.querySelector('.pd-week').innerText")).includes('Holy Mass'), 'the ordinary name is written under a time');
      assert.equal(said.split('A weekend of quiet').length, 2, 'three days are one stop'); assert.equal(said.split('Choir every week').length, 2, 'every week is one stop'); assert.match(said, /then \w/);
      const head = await b.eval("document.querySelector('.pd-head').innerText"); assert.ok(head.includes('Hike') && !head.includes('Choir'), head);
      const lists = await b.eval("[...document.querySelectorAll('.pd-prose > *')].map((e) => e.tagName + e.children.length).join(' ')"); assert.match(lists, /UL2/); assert.match(lists, /OL2/);
    });
    await check('Masses and the contact are one press from the head, also with the keyboard', async () => {
      await b.size(390, 844, true); await open('at=read&lang=en');
      const posts = await b.eval("[...document.querySelectorAll('.pd-head .tr-post')].map((e) => e.innerText.split('\\n')[0])"); assert.ok(posts.length >= 2, posts.join(' | ')); assert.equal(posts.at(-1), 'Contact');
      await b.eval("(() => { const all = [...document.querySelectorAll('.pd-head .tr-post')].map((e) => e.closest('button, a') ?? e.querySelector('button, a') ?? e); all.at(-1).focus(); return 1; })()");
      await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      assert.ok(await b.until("document.activeElement?.dataset.kind === 'contact'", 3000), await b.eval("document.activeElement?.outerHTML.slice(0, 200)"));
    });
    await check('on a phone: press the text, write, done; it is saved', async () => {
      await b.size(390, 844, true); await open('at=edit&lang=en');
      const tap = async (selector) => { const p = await b.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (e === null) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + Math.min(r.height / 2, 60)]; })()`); assert.ok(p, `not there: ${selector}`); await b.sleep(60); await b.click(p[0], p[1]); await b.sleep(250); };
      await tap('.pd-item[data-kind="text"] .pd-press');
      assert.ok(await b.until("document.activeElement?.tagName === 'TEXTAREA' || document.querySelector('.pd-write textarea') !== null", 3000), 'no field');
      await b.eval("(() => { const e = document.querySelector('.pd-write textarea.pd-prose'); e.focus(); e.setSelectionRange(e.value.length, e.value.length); return 1; })()");
      await b.send('Input.insertText', { text: '\nThank you' });
      await tap('[data-done]');
      assert.ok(await b.until("window.__sent.length > 0 && document.querySelector('[data-save]')?.dataset.save === 'saved'", 5000), 'not saved');
      const body = JSON.stringify(await b.eval('window.__sent.at(-1).body')); assert.ok(body.includes('Thank you')); assert.ok(/doc/.test(body));
      assert.ok(await b.eval('document.documentElement.scrollWidth') <= 390);
      assert.deepEqual(await b.eval("[...document.querySelectorAll('[data-doc-editor] button, [data-doc-editor] a')].filter((e) => e.closest('[inert]') === null && e.getClientRects().length > 0 && e.getBoundingClientRect().height < 43.5).map((e) => e.className)"), []);
      const before = await b.eval("document.querySelectorAll('.pd-item').length");
      await tap('.pd-item[data-kind="text"] .pd-press'); await tap('[data-remove]');
      assert.equal(await b.eval("document.querySelectorAll('.pd-item').length"), before - 1);
      await tap('[data-undo]'); assert.equal(await b.eval("document.querySelectorAll('.pd-item').length"), before);
      assert.ok(await b.eval("document.body.innerText.includes('Thank you')"), 'undo brought back an older text');
      await tap('[data-plus]'); assert.equal(await b.eval("document.querySelectorAll('.pd-things > li').length"), 10);
    });
    await check('the author is told: empty, gone, no dates — each with a press', async () => {
      await b.size(1280, 900); await open('at=edit&lang=en'); await b.sleep(500);
      const notes = await b.eval("[...document.querySelectorAll('[data-note]')].map((e) => e.dataset.note + ':' + (e.querySelector('button, a') !== null))");
      assert.deepEqual(notes.sort(), ['blank:true', 'gone:true', 'noDates:true']);
    });
    await check('a page that could not be read has no editor: an empty one would save itself over it', async () => {
      await b.open('at=page&path=away&lang=en', 500);
      assert.ok(await b.until("document.querySelector('[data-page-unread] button') !== null", 8000), await b.eval('document.body.innerText'));
      assert.equal(await b.eval("document.querySelector('[data-plus], [data-start]') === null"), true);
      await b.open('at=page&path=new&lang=en', 500); assert.ok(await b.until("document.querySelector('[data-start]') !== null", 8000), 'an address without a page starts one');
      await b.open('at=page&path=meadow&lang=en', 500); assert.ok(await b.until("document.querySelector('[data-page-doc] .pd-item') !== null", 8000), await b.eval('document.body.innerText'));
    });
    await check('two windows on one page: said, nothing goes out, and either version can be taken', async () => {
      await b.size(1280, 900); await b.open('at=page&path=meadow&lang=en', 500); assert.ok(await b.until("document.querySelector('[data-page-doc] .pd-item') !== null", 8000));
      const press = (selector) => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (e === null) return false; e.click(); return true; })()`);
      const write = async (words) => { if (!(await b.eval("document.querySelector('.pd-write textarea.pd-prose') !== null"))) { assert.ok(await press('.pd-item[data-kind="text"] .pd-press')); await b.sleep(200); } await b.eval("(() => { const e = document.querySelector('.pd-write textarea.pd-prose'); e.focus(); e.setSelectionRange(e.value.length, e.value.length); return 1; })()"); await b.send('Input.insertText', { text: ` ${words}` }); await b.sleep(120); };
      const puts = () => b.eval("window.__sent.filter((s) => s.url.includes('/workspace/parts')).length");
      const seen = () => b.eval("window.__sent.filter((s) => s.url.includes('/workspace/parts')).at(-1).body.seen ?? null");
      const there = () => b.eval("JSON.parse(window.__stored().find((p) => p.kind === 'text').config).body");
      const saved = (n) => b.until(`document.querySelector('[data-save]')?.dataset.save === 'saved' && window.__sent.filter((s) => s.url.includes('/workspace/parts')).length >= ${n}`, 6000);
      await write('First.'); await press('[data-done]'); assert.ok(await saved(1), 'not saved'); assert.equal(await seen(), 'm1');
      await write('Second.'); await press('[data-done]'); assert.ok(await saved(2)); assert.equal(await seen(), 'm2');
      await b.eval('window.__lose = true'); await write('Third.'); await press('[data-done]'); assert.ok(await b.until("document.querySelector('[data-save]')?.dataset.save === 'failed'", 5000), 'a lost answer is said');
      await write('Fourth.'); await press('[data-done]'); assert.ok(await saved(4)); assert.ok((await there()).includes('Fourth.')); assert.equal(await b.eval("document.querySelector('[data-page-clash]')"), null, 'one\'s own save is not somebody else');
      await b.eval("window.__other('From the other window.')"); await write('Fifth.'); assert.ok(await b.until("document.querySelector('[data-page-clash]') !== null", 6000), 'not said');
      const n = await puts(); await write('Sixth.'); await b.sleep(2200); assert.equal(await puts(), n, 'it went on saving'); assert.equal(await there(), 'From the other window.');
      assert.ok(await b.eval("document.querySelector('.pd-write textarea.pd-prose').value.includes('Fifth. Sixth.')"), 'what was written is gone');
      await press('[data-clash-mine]'); assert.ok(await saved(n + 1)); assert.equal(await seen(), null); assert.ok((await there()).includes('Sixth.')); assert.equal(await b.eval("document.querySelector('[data-page-clash]')"), null);
      await b.eval("window.__other('Theirs.')"); await write('Seventh.'); assert.ok(await b.until("document.querySelector('[data-page-clash]') !== null", 6000));
      const m = await puts(); await press('[data-clash-theirs]'); assert.ok(await b.until("document.querySelector('[data-page-clash]') === null && document.querySelector('[data-page-doc]')?.innerText.includes('Theirs.')", 6000), 'the other version is not shown');
      await b.sleep(2200); assert.equal(await puts(), m, 'the dropped version went out after all'); assert.equal(await there(), 'Theirs.');
      await write('Eighth.'); await press('[data-done]'); assert.ok(await saved(m + 1)); assert.equal(await there(), 'Theirs. Eighth.');
    });
    await check('the list of pages says what has come to be wrong, not what is only unwritten', async () => {
      await b.open('at=list&lang=en', 500); assert.ok(await b.until("document.querySelector('[data-page-notes=\"2\"]') !== null", 8000), await b.eval("document.body.innerText"));
      assert.deepEqual((await b.eval("[...document.querySelectorAll('[data-note]')].map((e) => e.dataset.note)")).sort(), ['gone', 'noDates']);
    });
    await check('no error in the browser', () => assert.deepEqual(b.problems.filter((p) => !/Failed to load resource/.test(p)).slice(0, 3), []));
  } finally { await b.close(); }
} else console.log('  (without the browser)');
await rm(workspace, { recursive: true, force: true }).catch(() => undefined);

console.log(`Pages as documents: ${passed} checks passed, ${problems.length} failed.`);
for (const p of problems) console.log(`  ✗ ${p}`);
process.exit(problems.length > 0 ? 1 : 0);
