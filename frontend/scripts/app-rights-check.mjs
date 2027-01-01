/**
 * RIGHTS (`library/rights/`): the record, the one decision, what older fields say, what the service is told, the proposal from the years, the table.
 * Everything here is invented. The service is asked by itself: `backend/Api.Tests/RightsReachChecks.cs`.
 *
 *   node scripts/app-rights-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = await mkdtemp(join(tmpdir(), 'app-rights-'));
const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
await writeFile(join(dir, 'in.ts'), ['rights', 'decide', 'old', 'known', 'marks', 'propose', 'csv', 'run', 'outside', 'kind'].map((f) => `export * from '${app}library/rights/${f}';`).join('\n'));
await build({ entryPoints: [join(dir, 'in.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(dir, 'out.mjs'), logLevel: 'error', loader: { '.json': 'json' } });
const m = await import(pathToFileURL(join(dir, 'out.mjs')).href);
await rm(dir, { recursive: true, force: true });

let ok = 0, bad = 0;
const is = (name, got, want = true) => {
  const a = JSON.stringify(got), b = JSON.stringify(want);
  if (a === b) ok += 1; else { bad += 1; console.log(`FAILED  ${name}\n   got  ${a}\n   want ${b}`); }
};
const id = (n) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;
let seq = 900;
const entry = (kind, data, one = id(seq += 1), key) => ({ id: one, kind, data, ...(key ? { key } : {}), libraryId: id(1), version: 1, epoch: 1, createdAt: '', updatedAt: '', publishedAt: null, publishedAs: null });
const record = (of, data, item) => entry('rights', { of, ...(item ? { item } : {}), ...data }, m.rightsId(of, item));
const at = new Date(2026, 11, 31, 12);
const uses = (r) => (r === null ? null : m.USES.filter((u) => r.uses.has(u)));

/* -- 1 The record -------------------------------------------------------------------------------------------- */
is('id: the same for the same thing, whatever the case', m.rightsId(id(1)), m.rightsId(id(1).toUpperCase()));
is('id: another for a part', m.rightsId(id(1)) === m.rightsId(id(1), id(2)), false);
is('id: is an id', /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/.test(m.rightsId('x', 'y')));
is('id: 20,000 things, no two alike', new Set(Array.from({ length: 20000 }, (_, i) => m.rightsId(id(i)))).size, 20000);
is('no state, no record', m.readRights({ of: id(1) }), null);
is('free: everything', uses(m.readRights({ state: 'free' })), m.USES);
is('own: not everybody by itself', uses(m.readRights({ state: 'own' })), ['read', 'live', 'print', 'class']);
is('protected: read', uses(m.readRights({ state: 'protected' })), ['read']);
is('protected: neither a class nor everybody, even when ticked', uses(m.readRights({ state: 'protected', uses: ['read', 'class', 'public', 'print'] })), ['read', 'print']);
is('unclear: the same', uses(m.readRights({ state: 'unclear', uses: ['read', 'public'] })), ['read']);
is('a permission allows what was said', uses(m.readRights({ state: 'permission', uses: ['read', 'class'] })), ['read', 'class']);
is('a permission without a word: only read', uses(m.readRights({ state: 'permission' })), ['read']);
is('the last day still counts', m.readRights({ state: 'permission', uses: ['class'], until: '2026-12-31' }, at).state, 'permission');
const ended = m.readRights({ state: 'permission', uses: ['read', 'class'], until: '2026-12-30' }, at);
is('ended: protected, and why', [ended.state, ended.why, uses(ended)], ['protected', 'ended', ['read']]);
const free = m.said('free', ''), prot = m.said('protected', ''), unclear = m.UNCLEAR, own = m.said('own', '');
is('stricter: the state and the uses', [m.stricter(free, own).state, uses(m.stricter(free, own))], ['own', ['read', 'live', 'print', 'class']]);
is('stricter: either way round', [m.stricter(prot, free).state, m.stricter(free, prot).state], ['protected', 'protected']);
is('stricter: unclear over free', m.stricter(free, unclear).state, 'unclear');
is('stricter: the earlier last day', m.stricter({ ...free, until: '2027-05-01' }, { ...free, until: '2027-02-01' }).until, '2027-02-01');
is('wider: free after protected', m.wider(free, prot));
is('wider: not protected after free', m.wider(prot, free), false);
is('wider: a later day', m.wider({ ...free, until: '2028-01-01' }, { ...free, until: '2027-01-01' }));
is('wider: the same is not', m.wider(free, free), false);

/* -- 2 The decision: every reader, every state ------------------------------------------------------------------ */
const step = (thing, reader, more = {}) => m.decide({ thing, reader, ...more }).step;
const perm = (...u) => ({ ...m.said('permission', ''), uses: new Set(u) });
for (const [name, r, want] of [
  /*                              me members class link everybody assistant */
  ['free', free, [1, 1, 1, 1, 1, 1]], ['own', own, [1, 1, 1, 5, 5, 5]], ['protected', prot, [1, 5, 5, 5, 5, 5]], ['unclear', unclear, [1, 5, 5, 5, 5, 5]],
  ['nothing said', null, [1, 5, 5, 5, 5, 5]], ['permission for a class', perm('read', 'class'), [1, 1, 1, 5, 5, 5]], ['permission to read', perm('read'), [1, 1, 5, 5, 5, 5]]
]) is(`who has the whole text: ${name}`, ['me', 'members', 'class', 'link', 'everybody', 'assistant'].map((who) => step(r, who)), want);
is('a quotation always stands', ['members', 'class', 'link', 'everybody', 'assistant'].map((who) => step(prot, who, { quotation: true })), [2, 2, 2, 2, 2]);
is('then what the device can fetch', step(prot, 'class', { template: { template: 't', place: 'p' }, find: { link: 'https://example.org' } }), 3);
is('then the link', m.decide({ thing: prot, reader: 'class', find: { link: 'https://example.org' } }), { step: 4, why: 'protected' });
is('then the description, and why', m.decide({ thing: null, reader: 'everybody' }), { step: 5, why: 'unclear' });
is('allowed, but not there', m.decide({ thing: free, reader: 'class', there: false }), { step: 5, why: 'absent' });
is('the stricter of the thing and its source', step(free, 'everybody', { source: prot }), 5);
is('not said comes from the source', step(null, 'everybody', { source: free }), 1);
is('ended: says so', m.decide({ thing: ended, reader: 'class' }).why, 'ended');
is('print: free', m.mayHave(free, 'me', 'print').may);
is('print: protected not', m.mayHave(prot, 'me', 'print'), { may: false, why: 'protected' });
is('print: nothing known stays as today', [m.mayHave(null, 'me', 'print'), m.mayHave(unclear, 'me', 'print')], [{ may: true, why: 'today' }, { may: true, why: 'today' }]);
is('to a class or to everybody: nothing known is a no, also by me', ['class', 'public'].map((u) => m.mayHave(null, 'me', u).may), [false, false]);
is('a member may not print what only may be read', m.mayHave(perm('read'), 'members', 'print').may, false);
is('the assistant only when somebody said so', [m.mayHave(null, 'assistant').may, m.mayHave(perm('read', 'assistant'), 'assistant').may], [false, true]);
const long = Array.from({ length: m.LONG_QUOTE_WORDS + 1 }, () => 'słowo').join(' ');
is('a long quotation is a question, of a free text never', [m.longQuote(long, prot), m.longQuote(long, null), m.longQuote(long, free), m.longQuote('Short.', prot)], [true, true, false, false]);
is('sorted for a print', m.sortOut([1, 2, 3], (n) => [free, prot, null][n - 1], 'print'), { goes: [1, 3], stays: [{ one: 2, why: 'protected' }] });

/* -- 3 What is known: sources, parts, old fields ----------------------------------------------------------------- */
const [book, chapter, intro, main, text, piece, recording, quote] = [11, 12, 13, 14, 15, 16, 17, 18].map(id);
const world = (...records) => m.knownFrom({ now: at, entries: [
  entry('work', { workType: 'book', title: 'The Invented Book' }, book), entry('work', { workType: 'chapter', container: book }, chapter),
  entry('sourcetext', { work: book, parts: [{ id: intro }, { id: main }] }, text), entry('sourcepart', { text, work: book }, main),
  entry('work', { workType: 'piece' }, piece), entry('work', { workType: 'recording', piece }, recording), entry('quote', { work: book, text: 'Short.' }, quote), ...records
] });
is('nobody said anything', world().of(book), null);
is('a text and a quotation: from the work', [text, quote, main].map((x) => world(record(book, { state: 'free' })).of(x).state), ['free', 'free', 'free']);
is('a chapter without a word of its own: from its book', world(record(book, { state: 'protected' })).of(chapter).state, 'protected');
is('a chapter with a word of its own', world(record(book, { state: 'protected' }), record(chapter, { state: 'free' })).of(chapter).state, 'free');
const novel = world(record(book, { state: 'free' }), record(text, { state: 'protected' }, intro));
is('a free novel with a protected introduction: the parts', [novel.part(text, main).state, novel.part(text, intro).state], ['free', 'protected']);
is('… and the whole: the strictest', novel.whole(text, [intro, main]).state, 'protected');
is('one part nobody knows: the whole is not known', world(record(text, { state: 'free' }, intro)).whole(text, [intro, main]), null);
const made = world(record(piece, { state: 'protected' }), record(recording, { state: 'own', uses: m.USES }));
is('my recording does not make a protected piece free', [made.of(recording).state, uses(made.of(recording))], ['protected', ['read']]);
is('a circle of containers ends', m.knownFrom({ entries: [entry('work', { workType: 'chapter', container: id(31) }, id(30)), entry('work', { workType: 'chapter', container: id(30) }, id(31))] }).of(id(30)), null);
const voices = (agreed) => m.knownFrom({ now: at, ...(agreed ? { agreed: new Set([id(41)]) } : {}), entries: [entry('work', { workType: 'recording' }, recording), record(recording, { state: 'own', uses: m.USES })] });
is('a voice: not to everybody without the singer', [m.reachOf(voices(false).file(recording, id(41), true)), m.reachOf(voices(true).file(recording, id(41), true)), m.reachOf(voices(false).file(recording, id(41)))], [2, 4, 4]);
is('a picture: only by its own record', [world(record(book, { state: 'free' })).picture(book, id(50)), world(record(book, { state: 'free' }, id(50))).picture(book, id(50)).state], [null, 'free']);

const lit = (usage, more = {}, ...records) => m.knownFrom({ now: at, entries: [entry('lit_edition', { id: 'made.edition', license: 'an invented licence', permitted_usage: usage, ...more }, id(60)), entry('lit_text', { id: 'made.text', edition_id: 'made.edition' }, id(61)), ...records] });
is('an edition only for me', [lit(['private']).of(id(61)).state, uses(lit(['private']).of(id(61)))], ['protected', ['read']]);
is('… and for printing and live', uses(lit(['private', 'print', 'live']).of(id(61))), ['read', 'live', 'print']);
is('… shared', [m.reachOf(lit(['private', 'share']).of(id(61))), lit(['share']).of(id(60)).licence], [4, 'an invented licence']);
is('a record cannot open what the edition closes', m.reachOf(lit(['private'], {}, record(id(60), { state: 'free' })).of(id(61))), 0);
is('one text of a shared edition closed', m.reachOf(lit(['share'], {}, record(id(61), { state: 'protected' })).of(id(61))), 0);
is('my own text, an adapted one, a quoted one', ['own', 'adapted', 'quoted', ''].map((origin) => m.oldRights(entry('text', { origin }))?.state ?? null), ['own', 'own', 'unclear', null]);
const held = m.knownFrom({ now: at, entries: [entry('work', { withheld: 'yes' }, book), entry('sourcetext', { work: book, ai: false }, text), record(book, { state: 'free' })] });
is('withheld: not to everybody; not for AI: not for the assistant', [uses(held.of(book)), uses(held.of(text)).includes('assistant')], [['read', 'live', 'print', 'class', 'assistant'], false]);

/* -- 4 What the service is told ------------------------------------------------------------------------------------ */
is('how far', [free, own, perm('read'), prot, unclear, perm('read', 'class')].map(m.reachOf), [4, 2, 1, 0, 0, 2]);
is('nothing said, no mark', m.markOf(null), { reach: null, until: null, assistant: null });
is('the last day goes along', m.markOf(m.readRights({ state: 'permission', uses: ['class'], until: '2027-03-01' }, at)).until, new Date('2027-03-01T23:59:59').toISOString());
const row = (n, said, reach, more = {}) => ({ entryId: id(n), fileId: null, kind: 'sourcepart', said, until: null, assistant: null, reach, ...more });
const want = (o) => (o.entryId === id(70) ? m.markOf(free) : o.entryId === id(71) ? m.markOf(prot) : m.NO_MARK);
is('only what differs is sent', m.marksToSend([row(70, 4, 4, { assistant: true }), row(71, 4, 4), row(72, null, 0), row(73, 2, 2)], want),
  [{ entryId: id(71), reach: 0, until: null, assistant: false }, { entryId: id(73), reach: null, until: null, assistant: null }]);
const full = (k) => k === 'sourcepart';
is('switching on: who loses it', m.shifts([row(70, null, 0), row(71, null, 0), row(72, null, 0)], want, full, false).map((s) => [s.from, s.to]), [[4, 0], [4, 0]]);
is('later: only what changes', m.shifts([row(70, 4, 4), row(71, 4, 4)], want, full, true).map((s) => [s.from, s.to]), [[4, 0]]);
is('a file without a word stays with whoever writes', m.shifts([{ entryId: null, fileId: id(74), kind: '', said: null, until: null, assistant: null, reach: 0 }], want, full, false).map((s) => s.to), [0]);

/* -- 5 The years ----------------------------------------------------------------------------------------------------- */
const years = (s) => { const y = m.readYears(s, 2026); return y === null ? null : 'died' in y ? y.died : 'alive'; };
for (const [line, want2] of [
  ['1798–1855', 1855], ['1798-1855', 1855], ['1798 — 1855', 1855], ['(1798–1855)', 1855], ['ur. 1798, zm. 1855', 1855], ['* 1798 † 1855', null], ['*1798, †1855', 1855], ['24.12.1798 – 26.11.1855', 1855],
  ['† 1855', 1855], ['zm. 1855', 1855], ['gest. 1855', 1855], ['ok. 1230–1274', 1274], ['zm. ok. 1230', 1240], ['zm. po 1850', null], ['1798 – po 1850', null], ['zm. przed 1850', 1850], ['427–347 p.n.e.', 0], ['1950–', 'alive'], ['ur. 1950', 'alive'], ['geb. 1950', 'alive'],
  ['1855', null], ['', null], ['XIX w.', null], ['czynny 1890–1910', null], ['1890–1893', null], ['1850–1990', null], ['1927–2077', null], ['1855–1798', null], ['1700–', null], ['1901–1950 or 1960', null], ['żył w XIX wieku, 1801–1850 w Paryżu', null]
]) is(`years: ${line === '' ? 'empty' : line}`, years(line), want2);
is('seventy full years, from the first of January', [m.isFree(1955, 2025), m.isFree(1955, 2026), m.isFree(1956, 2026), m.freeSince(1955)], [false, true, false, 2026]);

const people = new Map([[id(80), { years: '1801–1855' }], [id(81), { years: '1901–1988' }], [id(82), {}], [id(83), { years: '1840–1900' }], [id(84), { personType: 'organization', years: '1801–1855' }]].map(([k, d]) => [k, entry('person', { surname: `Invented${k.slice(-2)}`, ...d }, k)]));
const look = { get: (x) => people.get(x), byKey: () => undefined };
const prop = (data, died) => { const p = m.propose(entry('work', { workType: 'book', ...data }), look, at, died); return [p.state, p.why, p.sure]; };
is('the author long dead', prop({ authors: [id(80)] }), ['free', 'years', true]);
is('the author long dead, the translator not', prop({ authors: [id(80)], translators: [id(81)] }), ['protected', 'years', true]);
is('… nor known', prop({ authors: [id(80)], translators: [id(82)] }), ['unclear', 'noYears', false]);
is('both long dead', prop({ authors: [id(80)], translators: [id(83)], originalTitle: 'X' }), ['free', 'years', true]);
is('one protected among unknown ones', prop({ authors: [id(81), id(82)] }), ['protected', 'years', true]);
is('a translation without the name of the translator', prop({ authors: [id(80)], originalTitle: 'X' }), ['unclear', 'translator', false]);
is('a Bible without a translator', prop({ workType: 'bible', authors: [id(80)] }), ['unclear', 'translator', false]);
is('nobody named', prop({}), ['unclear', 'nobody', false]);
is('no years', prop({ authors: [id(82)] }), ['unclear', 'noYears', false]);
is('an organisation does not die', prop({ authors: [id(84)] }), ['unclear', 'noYears', false]);
is('a new edition: free words, but look', prop({ authors: [id(80)], year: '2005' }), ['free', 'newEdition', false]);
is('with an editor: look', prop({ authors: [id(80)], editors: [id(81)], year: '1900' }), ['free', 'newEdition', false]);
is('an old edition', prop({ authors: [id(80)], year: '1893' }), ['free', 'years', true]);
is('a recording is never free by the years', prop({ workType: 'recording', composers: [id(80)] }), ['unclear', 'recording', false]);
is('years from a table count', prop({ authors: [id(82)] }, new Map([[id(82), 1900]])), ['free', 'years', true]);

/* -- 6 The table ------------------------------------------------------------------------------------------------------- */
is('cells', m.cells('﻿a;"b;1";c\r\n"x ""y""";;"two\nlines"\n;;\n'), [['a', 'b;1', 'c'], ['x "y"', '', 'two\nlines']]);
is('the comma, the tab', [m.cells('a,b\n1,2')[1], m.cells('a\tb\n1\t2')[1]], [['1', '2'], ['1', '2']]);
const pl = m.readTable('Tytuł;Autor;Rok śmierci;Prawa;Półka\nX;Y;1899;wolne;3');
is('columns in Polish', [pl.found, pl.unknown, pl.lines[0].cells.authorDied], [['title', 'author', 'authorDied', 'state'], ['Półka'], '1899']);
is('columns in German', m.readTable('Titel;Übersetzer;Rechte\nX;Y;frei').found, ['title', 'translator', 'state']);
is('no heading of a source', m.readTable('a;b\n1;2'), null);
is('words for the state', ['wolne', 'Chronione', 'do sprawdzenia', 'tylko opis', 'gemeinfrei', 'geschützt', 'zu prüfen', 'free?', 'maybe'].map(m.stateFrom), ['free', 'protected', 'unclear', 'protected', 'free', 'protected', 'unclear', 'free', null]);
const works = [entry('work', { title: 'Opowieści znad Mglistej', authors: [id(80)] }, id(90), 'mglista'), entry('work', { title: 'Same', authors: [id(80)] }, id(91)), entry('work', { title: 'Same', authors: [id(81)] }, id(92)), entry('work', { title: 'With a number', isbn: '978-0-00-000000-2' }, id(93)), entry('work', { title: 'Alone' }, id(94))];
const meeting = (s) => m.meet(m.readTable(s), works, look);
const short = (r) => [r.met.map((x) => [x.line.row, x.entry.id.slice(-2), x.by]), r.none.map((l) => l.row), r.several.map((x) => [x.line.row, x.entries.length]), r.without.length];
is('lines meet sources', short(meeting(`id;key;isbn;title;author\n;@MGLISTA;;;\n;;9780000000002;;\n;;;same;Adam Invented81\n;;;Same;\n;;;Unknown;\n;;;alone;Whoever`)),
  [[[2, '90', 'key'], [3, '93', 'isbn'], [4, '92', 'title'], [7, '94', 'title']], [6], [[5, 2]], 1]);
is('the title of somebody else is another book', short(meeting('title;author\nopowieści znad mglistej;Somebody Else'))[1], [2]);
is('two lines for one source: the second meets none', short(meeting('key\nmglista\nmglista')), [[[2, '90', 'key']], [], [[3, 1]], 4]);
is('years of death from the table', [...m.diedFrom(meeting('key;author died\nmglista;1899').met)], [[id(80), 1899]]);
is('… that contradict each other: none', [...m.diedFrom(m.meet(m.readTable('title;author;author died\nOpowieści znad Mglistej;;1899\nSame;Invented80;1901'), works, look).met)], []);
const line = (o) => ({ row: 2, cells: o }), yearsFree = m.propose(works[0], look, at);
const from = (o, y = yearsFree) => { const p = m.fromLine(line(o), y); return [p.state, p.why, p.sure, p.by]; };
is('the table agrees', from({ state: 'free', why: 'long dead' }), ['free', 'long dead', true, 'table']);
is('the table says protected, the years free: look', from({ state: 'protected' }), ['protected', 'against', false, 'table']);
is('the table says free, the years protected: the stricter', from({ state: 'free' }, { ...yearsFree, state: 'protected' }), ['protected', 'against', false, 'table']);
is('an unreadable word', from({ state: 'who knows' }), ['unclear', 'unread', false, 'table']);
is('a permission without a name', from({ state: 'permission' }), ['unclear', 'incomplete', false, 'table']);
is('a permission until a day nobody can read', from({ state: 'permission', from: 'X', until: 'spring' }), ['unclear', 'incomplete', false, 'table']);
is('nothing in the column: the years', from({}), ['free', 'years', true, 'years']);
is('the sample reads', m.readTable(m.SAMPLE_CSV).lines.map((l) => m.stateFrom(l.cells.state)), ['free', 'protected', 'unclear']);

/* -- 7 A run and the way back ----------------------------------------------------------------------------------------- */
const placed = (e, library = 'L') => ({ ...e, libraryId: library });
const shelf = [placed(works[0]), placed(works[1]), placed(entry('work', { title: 'Elsewhere' }, id(95)), 'READ'), placed(people.get(id(82))), placed(people.get(id(80)))];
const go = (targets, more = {}) => m.planRun({ targets, entries: shelf, writes: (l) => l !== 'READ', open: () => false, home: 'L', run: id(99), now: at, ...more });
const said1 = { state: 'permission', why: 'letter', by: 'hand', from: 'Somebody Invented', uses: ['read', 'class'] };
const first = go([{ of: id(90), choice: { state: 'free', why: 'years', by: 'list' } }, { of: id(91), choice: said1 }, { of: id(95), choice: said1 }], { died: new Map([[id(82), 1900], [id(80), 1801]]) });
is('a run: records, a receipt, a year that was missing', [first.records, first.people, first.closed, first.parts.get('L').save.map((x) => x.kind)], [2, 1, [id(95)], ['rights', 'rights', 'person', 'rights']]);
is('… the year reads back', years(first.parts.get('L').save[2].data.years), 1900);
is('… the ids are those of the things', first.parts.get('L').save.slice(0, 2).map((x) => x.id), [m.rightsId(id(90)), m.rightsId(id(91))]);
is('… uses only where they differ from the usual ones', first.parts.get('L').save.slice(0, 2).map((x) => x.data.uses ?? null), [null, ['read', 'class']]);
is('in an open library: not who gave the permission', go([{ of: id(91), choice: said1 }], { open: () => true }).parts.get('L').save[0].data.from ?? null, null);
const later = m.after(shelf, first.parts);
is('after it, everything is known', [m.knownFrom({ entries: later, now: at }).of(id(90)).state, m.knownFrom({ entries: later, now: at }).of(id(91)).state], ['free', 'permission']);
is('the same again changes nothing', m.planRun({ targets: [{ of: id(90), choice: { state: 'free', why: 'years', by: 'list' } }], entries: later, writes: () => true, open: () => false, home: 'L', run: id(98), now: at }).parts.size, 0);
const runs = m.runsIn(later);
is('one run to take back', runs.map((r) => [r.id, r.undo.records.length]), [[id(99), 2]]);
const back = m.planUndo(runs[0], later, () => true);
const text2 = (list) => JSON.stringify([...list].map((e) => [e.id, e.data]).sort());
is('taken back: as it was, to the letter', text2(m.after(later, back.parts)), text2(shelf));
is('… and says so', [back.back, back.stays], [3, 0]);
const touched = m.after(later, m.planRun({ targets: [{ of: id(90), choice: { state: 'protected', why: 'letter', by: 'hand' } }], entries: later, writes: () => true, open: () => false, home: 'L', run: id(97), now: at }).parts);
const back2 = m.planUndo(m.runsIn(touched).find((r) => r.id === id(99)), touched, () => true);
is('changed since: it stays, and is said', [back2.back, back2.stays, m.knownFrom({ entries: m.after(touched, back2.parts), now: at }).of(id(90)).state], [2, 1, 'protected']);
const back3 = m.planUndo(m.runsIn(touched).find((r) => r.id === id(97)), touched, () => true);
is('the second run back: what the first said', m.knownFrom({ entries: m.after(touched, back3.parts), now: at }).of(id(90)).state, 'free');
is('a record taken away', m.planRun({ targets: [{ of: id(90), choice: null }], entries: later, writes: () => true, open: () => false, home: 'L', run: id(96), now: at }).parts.get('L').remove, [m.rightsId(id(90))]);

/* -- 8 What is outside already ------------------------------------------------------------------------------------------------ */
const libs = { PUB: 'everybody', GRP: 'others', MINE: null };
const there = [
  placed(entry('work', { title: 'A' }, id(101)), 'PUB'), placed(entry('sourcetext', { work: id(101), parts: [{ id: id(102) }], edition: { note: 'Compare hidden-2020 for this.' } }, id(103)), 'PUB'), placed(entry('sourcetext', { work: id(101), parts: [] }, id(104)), 'GRP'),
  placed(entry('sourcetext', { work: id(101), parts: [] }, id(105)), 'MINE'), placed(entry('work', { title: 'Mine' }, id(106), 'hidden-2020'), 'MINE'), placed(entry('quote', { work: id(106), text: long }, id(107)), 'PUB'), placed(entry('quote', { work: id(106), text: 'Short.' }, id(108)), 'GRP')
];
const world2 = { resolve: (x) => there.find((e) => e.id === x)?.id, homeOf: (x) => { const e = there.find((y) => y.id === x); return e && { libraryId: e.libraryId, name: '', title: e.data.title ?? '' }; }, isPublic: (l) => libs[l] === 'everybody' };
const findings = (...records) => m.outside({ entries: [...there, ...records.map((r) => placed(r, 'MINE'))], openOf: (l) => libs[l], known: m.knownFrom({ entries: [...there, ...records], now: at }), filesOf: () => [], world: world2 }).map((f) => [f.entry.id.slice(-3), f.open, f.why]);
is('outside: texts nobody knows, a name of something private, a long quotation, a reference into the closed', findings(), [['103', 'everybody', 'unclear'], ['103', 'everybody', 'names'], ['104', 'others', 'unclear'], ['107', 'everybody', 'long'], ['107', 'everybody', 'points']]);
is('a library that keeps rights: what the service holds back is not outside', m.outside({ entries: there, openOf: (l) => libs[l], known: m.knownFrom({ entries: there }), filesOf: () => [], world: world2, heldBack: (l, ids) => l === 'PUB' && ids.every((x) => x === id(102)) }).map((f) => [f.entry.id.slice(-3), f.why]), [['103', 'names'], ['104', 'unclear'], ['107', 'long'], ['107', 'points']]);
is('… free: only what names and points', findings(record(id(101), { state: 'free' })).map((f) => f[2]), ['names', 'long', 'points']);
is('… protected: says so', findings(record(id(101), { state: 'protected' })).slice(0, 1), [['103', 'everybody', 'protected']]);
is('where a text stands', [m.whereItStands(id(101), there).texts.length, m.whereItStands(id(106), there).quotes.length], [3, 2]);
const log = placed(entry('importlog', { what: 'an import', words: 'all the words once more' }, id(109)), 'PUB');
is('the note about an import in a public library is on the list, whatever was said about its source', m.outside({ entries: [log], openOf: (l) => libs[l], known: m.knownFrom({ entries: [log] }), filesOf: () => [], world: world2 }).map((f) => f.why), ['log']);

/* -- 9 What goes out at once: a print, a file, the copy for the assistant; and what comes in ------------------------------------------ */
/* The libraries of the tab, the trial and the service are made up; the rest is the app's own. */
const made2 = await mkdtemp(join(tmpdir(), 'app-rights-out-'));
const FAKE = { libraryStore: 'export const loadedStores = () => globalThis.STORES; export const saveTogether = async () => {};', trials: 'export const trialOn = () => globalThis.TRIAL;', service: 'export const rightsServed = async () => globalThis.SERVED; export const loadGuard = async () => globalThis.GUARD ?? { known: false };',
  library: 'export const openedLibraryRow = () => undefined; export const libraryKindOf = () => "books";', consent: 'export const declared = async () => new Set();' };
await writeFile(join(made2, 'in.ts'), `export * from '${app}library/rights/goesOut'; export * from '${app}library/rights/onSave'; export { behind, moved, waiting, wantedIn } from '${app}library/rights/work';
${['forPassages', 'forVersions', 'pictures', 'textLines', 'FindClosed'].map((f) => `export * from '${app}library/rights/${f}';`).join('\n')}
export { refusePictures, picturesIn, withPictures } from '${app}library/figures/mayHold';
export { asWording, passageVersion } from '${app}library/versions/version';
export { mayTranslate, setMayTranslate } from '${app}library/versions/rightsSlot';`);
await build({
  entryPoints: [join(made2, 'in.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(made2, 'out.mjs'), logLevel: 'error', loader: { '.json': 'json', '.css': 'empty' }, nodePaths: [fileURLToPath(new URL('../node_modules', import.meta.url))],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  plugins: [{ name: 'made-up', setup(b) { b.onLoad({ filter: /[\\/](library[\\/]libraryStore|library[\\/]library|voices[\\/]consent|core[\\/]trials|rights[\\/]service)\.ts$/ }, (a) => ({ contents: FAKE[a.path.replace(/^.*[\\/]|\.ts$/g, '')], loader: 'ts' })); } }]
});
globalThis.BroadcastChannel = undefined;
const o = await import(pathToFileURL(join(made2, 'out.mjs')).href);
await rm(made2, { recursive: true, force: true });
const libraryWith = (name, all) => ({ libraryId: name, all: () => all, peers: () => [] });
const song = entry('lit_text', { id: 'invented.song', title: 'An invented song', edition_id: 'invented.book', entity_type: 'text_resource' }, id(120)), hymn = entry('lit_text', { id: 'invented.hymn', title: 'Another one', edition_id: 'invented.old', entity_type: 'text_resource' }, id(121));
const bookOf = entry('lit_edition', { id: 'invented.book', title: 'New', entity_type: 'text_edition' }, id(122)), oldBook = entry('lit_edition', { id: 'invented.old', title: 'Old', entity_type: 'text_edition' }, id(123));
const going = [{ libraryId: 'LIT', text: 'invented.song' }, { libraryId: 'LIT', text: 'invented.hymn' }, { libraryId: 'LIT', text: 'not.there' }];
const inside = (...records) => { globalThis.STORES = [libraryWith('LIT', [song, hymn, bookOf, oldBook]), libraryWith('ELSE', records)]; };
globalThis.TRIAL = true;
inside(); is('print: nobody said anything, as today', o.heldBack(going), []);
inside(record(id(122), { state: 'protected' }), record(id(123), { state: 'free' })); is('print: a protected book stays, a free one goes; the record stands in another library', [o.heldBack(going), o.heldBack(going, 'live')], [['An invented song'], ['An invented song']]);
is('… not without the name of the library it stands in', o.heldBack([{ libraryId: 'ELSE', text: 'invented.song' }]), []);
is('a file of the whole collection: the same, and says what it left', (({ goes, stays }) => [goes.map((e) => e.id), stays])(o.collectionOut([song.data, hymn.data, { id: 'app.own', entity_type: 'text_resource', title: 'of the app' }], 'LIT')), [['invented.hymn', 'app.own'], ['An invented song']]);
inside(record(id(120), { state: 'protected', uses: ['read', 'print'] })); is('print: ticked by hand', o.heldBack(going), []);
globalThis.TRIAL = false; inside(record(id(122), { state: 'protected' }));
is('without the trial nothing is different', [o.heldBack(going), o.collectionOut([song.data], 'LIT')], [[], { goes: [song.data], stays: [] }]);
globalThis.STORES[0].keepsRights = true;
is('… unless the library keeps rights: then for everybody, on paper, live and in a file', [o.heldBack(going), o.heldBack(going, 'live'), o.collectionOut([song.data, hymn.data], 'LIT').stays], [['An invented song'], ['An invented song'], ['An invented song']]);
inside(); globalThis.STORES[0].keepsRights = true;
is('… nobody said anything: as before', [o.heldBack(going), o.heldBack(going, 'live'), o.collectionOut([song.data], 'LIT').stays], [[], [], []]);
inside(record(id(122), { state: 'protected' })); globalThis.STORES[1].keepsRights = true;
is('… and not for a text of a library beside it that does not keep them', o.heldBack(going), []);

const novel9 = entry('work', { title: 'A free novel' }, id(130)), whole9 = entry('sourcetext', { work: id(130), parts: [{ id: id(132) }, { id: id(133) }], ai: false }, id(131));
const asked = (...records) => { globalThis.STORES = []; const b = o.barredForAssistant([novel9, whole9, song, bookOf, ...records]); return [b.text(id(131)), b.part(id(131), id(132)), b.part(id(131), id(133)), b.text(id(120))]; };
is('the assistant: no record, as today (the switch of the text counts elsewhere)', asked(), [false, false, false, false]);
is('… a protected introduction in a free novel', asked(record(id(130), { state: 'free' }), record(id(131), { state: 'protected' }, id(132))), [false, true, false, false]);
is('… a protected book of songs', asked(record(id(122), { state: 'protected' })), [false, false, false, true]);
is('… my own text, not given to the assistant', asked(record(id(130), { state: 'own', uses: ['read', 'print'] }))[0], true);
is('… and given', asked(record(id(130), { state: 'own', uses: ['read', 'assistant'] }))[0], false);

const shot = m.knownFrom({ entries: [novel9, record(id(130), { state: 'free' }), record(id(130), { state: 'free' }, 'pic-free')] });
is('a picture never goes out along with a free text', ['print', 'public', 'class', 'assistant'].map((u) => o.pictureGoes(shot, id(130), 'pic', u)), [false, false, false, false]);
is('… only with its own word', ['print', 'public', 'class', 'assistant'].map((u) => o.pictureGoes(shot, id(130), 'pic-free', u)), [true, true, true, true]);

/* A record that was taken back comes again under its own id. */
const r9 = record(id(130), { state: 'free' }), told = (...problems) => ({ problems });
is('taken back, then said again: the version the service remembers', [...(m.broughtBack(told({ entryId: r9.id.toUpperCase(), version: 2 }), [r9], () => false) ?? [])], [[r9.id, 2]]);
is('… written by somebody meanwhile: refused', m.broughtBack(told({ entryId: r9.id, version: 2 }), [r9], () => true), null);
is('… another entry of the same save is refused too: nothing is repeated', m.broughtBack(told({ entryId: r9.id, version: 2 }, { entryId: id(1), version: 5 }), [r9, { id: id(1), kind: 'person' }], () => false), null);
is('… it lies in another library', m.broughtBack(told({ entryId: r9.id, version: null }), [r9], () => false), null);

/* The marks of a library after its records changed: also of what no entry names any more. */
const part9 = (one, said) => ({ entryId: one, kind: 'sourcepart', said, until: null, assistant: null, reach: said ?? 0 });
const shelf9 = (...records) => [novel9, whole9, ...records].map((e) => ({ ...e, libraryId: 'L' }));
const wants = (things, ...records) => { const all = shelf9(...records); const { held, wanted } = o.wantedIn({ store: { libraryId: 'L', all: () => all, own: () => undefined, filesOf: () => [] }, guard: { things } }, all, m.knownFrom({ entries: all })); return held.map((h) => wanted(h).reach); };
is('marks: a chapter of a free book, and one its table of contents does not know', wants([part9(id(132), null), part9(id(139), 4)], record(id(130), { state: 'free' })), [4, null]);
is('… the record is taken back: neither stays open', wants([part9(id(132), 4), part9(id(139), 4)]), [null, null]);
is('… a file nothing names any more', wants([{ fileId: id(140), kind: 'file', said: 4, until: null, assistant: null, reach: 4 }], record(id(130), { state: 'free' })), [null]);

const page1 = { id: id(133), kind: 'sourcepart', data: { text: id(131), blocks: [] } };
const coming = async (served, ...records) => { globalThis.SERVED = served; globalThis.STORES = []; const s = { all: () => [novel9, whole9, ...records], peers: () => [] }; return (await o.marksOfNew(s, [page1], [page1])).map((x) => x.reach); };
is('a new chapter of a free book comes in free, of a protected one it stays', [await coming(true, record(id(130), { state: 'free' })), await coming(true, record(id(130), { state: 'protected' }))], [[4], [0]]);
is('… nobody said anything: no mark', await coming(true), []);
is('… a service without marks gets none', await coming(false, record(id(130), { state: 'free' })), []);

/* A kind that carries a whole text is known on both sides, or the service would hold back what the page calls open (or worse). */
const cs = await readFile(new URL('../../backend/Api/Library/Library.Rights.cs', import.meta.url), 'utf8');
is('the page says what the others still see of a guarded book, and the service does hand that out', [['work', 'sourcetext', 'quote'].filter((k) => m.FULL_KINDS.has?.(k) ?? [...m.FULL_KINDS].includes(k)), ...await Promise.all([['en', /still see the book, the names and lengths/], ['de', /sehen weiterhin das Buch, die Namen und die Länge/], ['pl', /nadal widzą książkę, nazwy i długość/]].map(async ([l, says]) => says.test(JSON.parse(await readFile(new URL(`../src/locales/${l}/rights.json`, import.meta.url), 'utf8')).guard.on)))], [[], true, true, true]);
is('whole texts: the service and the app name the same kinds', (/FullKinds = \[([^\]]*)\]/.exec(cs)?.[1] ?? '').split(',').map((k) => k.trim().replaceAll('"', '')).sort(), [...m.FULL_KINDS].sort());

/* -- 10 A wording is no way round ------------------------------------------------------------------------------------------------------ */
const [src, srcText, pre, tale, cite, own1, w1, w2, w3, tw, fig] = [200, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210].map(id), REV = 'v0123456789abcdef';
const inBook = (more = {}) => ({ in: 'source', work: src, locator: 's. 3', rev: REV, ...more });
const ground10 = [entry('work', { title: 'An invented book', workType: 'book' }, src), entry('sourcetext', { work: src, parts: [{ id: pre, key: 'preface' }, { id: tale, key: 'tale' }] }, srcText),
  entry('quote', { work: src, locator: 's. 3', text: 'invented words' }, cite), entry('text', { body: 'my words', origin: 'own' }, own1)];
const said10 = (data, records = [], more = []) => m.knownFrom({ now: at, entries: [...ground10, entry('wording', data, w1), ...more, ...records] }).of(w1)?.state ?? null;
const freeSrc = record(src, { state: 'free' }), protSrc = record(src, { state: 'protected' }), claim = record(w1, { state: 'free' });
is('a wording: nobody said anything, no source named: unknown', said10({ text: 'words' }), null);
is('… its own word counts where no source is named', said10({ text: 'words' }, [claim]), 'free');
is('… copied out of a protected book it stays protected, whatever its own record says', said10({ text: 'words', from: inBook() }, [claim, protSrc]), 'protected');
is('… and out of a free one it is free', said10({ text: 'words', from: inBook() }, [freeSrc]), 'free');
is('… nobody said anything about the book: unclear, also with a word of its own', said10({ text: 'words', from: inBook() }, [claim]), 'unclear');
is('… the book is not here: unclear', said10({ text: 'words', from: inBook({ work: id(299) }) }, [claim]), 'unclear');
is('… a source that cannot be read is a source nobody knows', said10({ text: 'words', from: { in: 'source', work: src } }, [claim, freeSrc]), 'unclear');
const preface = record(srcText, { state: 'protected' }, pre);
is('… a free novel with a protected introduction: which chapter was named', [said10({ from: inBook({ part: 'tale' }) }, [freeSrc, preface]), said10({ from: inBook({ part: 'preface' }) }, [freeSrc, preface])], ['free', 'protected']);
is('… and when no chapter was named, the strictest', said10({ from: inBook() }, [freeSrc, preface]), 'protected');
is('… printed in a protected book', said10({ text: 'words', places: [{ work: src, role: 'printed' }] }, [claim, protSrc]), 'protected');
is('… that a protected book quotes my free words says nothing about them', said10({ text: 'words', places: [{ work: src, role: 'quoted' }] }, [claim, protSrc]), 'free');
is('… unless nothing else is known', said10({ text: 'words', places: [{ work: src, role: 'quoted' }] }, [protSrc]), 'protected');
is('… a translation of something protected, called my own', said10({ text: 'słowa', own: 'yes', translates: w2 }, [record(w1, { state: 'own' }), protSrc], [entry('wording', { text: 'words', from: inBook() }, w2)]), 'protected');
is('… through a quotation', said10({ from: { in: 'quote', entry: cite, rev: REV } }, [claim, protSrc]), 'protected');
is('… through two wordings in a row', said10({ from: { in: 'wording', entry: w2, rev: REV } }, [claim, protSrc], [entry('wording', { from: { in: 'wording', entry: w3, rev: REV } }, w2), entry('wording', { from: inBook() }, w3)]), 'protected');
is('… two that name each other end somewhere, and closed', said10({ from: { in: 'wording', entry: w2, rev: REV } }, [claim], [entry('wording', { from: { in: 'wording', entry: w1, rev: REV } }, w2)]), 'unclear');
is('… out of my own text: my own', said10({ from: { in: 'text', entry: own1, field: 'body', rev: REV } }), 'own');
is('… out of words I only keep there', said10({ from: { in: 'text', entry: own1, field: 'body', rev: REV } }, [claim], [entry('text', { body: 'x', origin: 'quoted' }, own1)]), 'unclear');
is('a passage and the page of a text hold no whole text; pictures of a text do', ['passage', 'textwork', 'quote', 'figures', 'wording'].map((k) => m.FULL_KINDS.has(k)), [false, false, false, true, true]);

/* The names of the pictures go as far as the text, each picture only by itself. */
const figs = entry('figures', { text: srcText, items: [{ id: 'f1', part: tale, n: 1, label: 'Rys. 1', file: { file: 'pic-1' }, more: [{ name: 'b.png', file: { file: 'pic-2' } }] }], names: [{ name: 'c.png', file: { file: 'pic-3' } }] }, fig);
const figKnown = (...records) => m.knownFrom({ now: at, entries: [...ground10, figs, ...records] });
is('pictures of a text: the entry as the whole text', [figKnown(freeSrc).of(fig).state, figKnown(freeSrc, preface).of(fig).state, figKnown().of(fig)], ['free', 'protected', null]);
is('… the text is not here', m.knownFrom({ entries: [figs] }).of(fig).state, 'unclear');
is('… a picture of a free text has no word of its own', [figKnown(freeSrc).file(fig, 'pic-1'), figKnown(freeSrc, record(fig, { state: 'free' })).file(fig, 'pic-1'), figKnown(record(fig, { state: 'free' }, 'pic-1')).file(fig, 'pic-1').state], [null, null, 'free']);
is('… every picture is found, also the second of a figure and one inside a sentence', o.picturesOf(srcText, [figs]).map((p) => [p.file, p.name]), [['pic-1', 'Rys. 1'], ['pic-2', 'Rys. 1'], ['pic-3', 'c.png']]);
is('… how many may go to everybody', o.picturesOut(o.picturesOf(srcText, [figs]), figKnown(freeSrc, record(fig, { state: 'free' }, 'pic-1'), record(fig, { state: 'own' }, 'pic-2'))), 1);
is('… sealed anew: every place names the new file', o.picturesIn(o.withPictures(figs.data, new Map([['pic-2', { file: 'new-2' }], ['pic-3', { file: 'new-3' }]]))).map((f) => f.file), ['pic-1', 'new-2', 'new-3']);

const kept10 = { id: w1, kind: 'wording', data: { text: 'words', from: inBook() } }, was10 = entry('wording', { text: 'words' }, w1);
const over10 = async (was, now, ...records) => { globalThis.SERVED = true; const s = { all: () => [...ground10, was, ...records], peers: () => [] }; return (await o.marksOfKept(s, [now], [now])).map((x) => [x.reach, x.assistant, ...(x.again === true ? ['again'] : [])]); };
is('… words of a protected book laid over a free sentence: closed in the same save', [await over10(was10, kept10, claim, protSrc), await over10(was10, kept10, claim)], [[[0, false]], [[0, false]]]);
is('… other words, and its rights as before: its mark is only said again', [await over10(was10, kept10, claim, freeSrc), await over10({ ...was10, data: kept10.data }, kept10, protSrc), await over10(was10, { ...kept10, data: was10.data }, claim)], [[[4, true, 'again']], [[0, false, 'again']], [[4, true, 'again']]]);
is('… nobody said anything about it: nothing is said again', await over10(was10, { ...kept10, data: was10.data }), []);
const chap10 = async (...records) => { const s = { all: () => [novel9, whole9, ...records], peers: () => [] }; return o.marksOfKept(s, [page1], [page1]); };
is('… a chapter that is not open here: as its book, and nothing about the assistant', [await chap10(record(id(130), { state: 'free' })), await chap10()], [[{ entryId: page1.id, reach: 4, until: null, assistant: null, again: true }], []]);

/* What goes further than the members waits for whoever leads the group. */
const there10 = (leads, things, ...records) => { const all = shelf9(...records); globalThis.STORES = []; return [{ store: { libraryId: 'L', all: () => all, own: () => undefined, filesOf: () => [] }, guard: { known: true, keeps: true, leads, things, back: 0, open: false, readers: {} }, agreed: new Set() }, all]; };
const two10 = [part9(id(132), 1), part9(id(133), 4)], free10 = record(id(130), { state: 'free' }), prot10 = record(id(130), { state: 'protected' });
for (const leads of [true, false]) { const [t10, all] = there10(leads, two10, free10); is(`a free chapter the service holds with the members waits (${leads ? 'whoever leads looks' : 'whoever writes looks'}), and is not called late`, [o.waiting(t10, all).map((s) => [s.one.entryId, s.from, s.to]), o.behind(t10, all)], [[[id(132), 1, 4]], 0]); }

{ const [t10, all] = there10(false, two10, prot10); is('… closing waits for nobody', [o.waiting(t10, all).length, o.behind(t10, all) >= 2], [0, true]); }
for (const [leads, to] of [[false, 1], [true, 4]]) { const [t10, all] = there10(leads, [part9(id(132), null)], free10); is(`… ${leads ? 'whoever leads' : 'whoever writes'} is told how far it really goes`, o.moved(t10, all, true, new Set()).map((s) => [s.from, s.to]), [[0, to]]); }

/* -- 10b A long quotation -------------------------------------------------------------------------------------------------------------- */
is('a quotation is long in words, and in letters where there are no blanks', ['word '.repeat(150), 'word '.repeat(151), 'x'.repeat(1500), 'x'.repeat(1501)].map((x) => m.shortened(x) !== null), [false, true, false, true]);
is('… its beginning: whole words, no half formula', [m.shortened('word '.repeat(400)).split(' ').length, m.shortened(`${'word '.repeat(149)}$a + b$ ${'word '.repeat(9)}`).includes('$')], [151, false]);

/* -- 11 Into a public collection ------------------------------------------------------------------------------------------------------- */
const threw = (f) => { try { f(); return false; } catch { return true; } };
const shelf11 = (...records) => { const all = [...ground10, figs, ...records]; return { libraryId: 'PUB', all: () => all, peers: () => [] }; };
const comes = async (guard, ...records) => { globalThis.GUARD = guard; const may = await o.allowedHere(shelf11(...records), fig); return ['pic-1', 'pic-2'].map(may); };
const word1 = record(fig, { state: 'free' }, 'pic-1'), ON = { known: true, keeps: true, things: [], readers: {} };
is('a picture into a public collection: only with its own word, and only where rights are kept', [await comes(ON, word1), await comes({ ...ON, keeps: false }, word1), await comes({ known: false }, word1), await comes(ON, freeSrc)], [[true, false], [false, false], [false, false], [false, false]]);
is('… one that only a class may have', await comes(ON, record(fig, { state: 'permission', uses: ['read', 'class'] }, 'pic-1')), [false, false]);
is('… one without it and all are refused; what stood there may stay', [threw(() => o.refusePictures(true, 'figures', figs.data, undefined, (f) => f !== 'pic-3')), threw(() => o.refusePictures(true, 'figures', figs.data, undefined, () => true)), threw(() => o.refusePictures(true, 'figures', figs.data, figs.data)), threw(() => o.refusePictures(false, 'figures', figs.data, undefined))], [true, false, false, false]);
const wrote = []; const right = o.rightFor({ saveAll: async (...a) => { wrote.push(a); } }, { state: 'licence', why: 'CC BY', licence: 'CC BY', by: 'hand' }, at);
await right.record(fig, ['pic-1', 'pic-1', 'pic-2']);
is('… the answer becomes one record for each picture, and the records stay with the members', [right.reach, wrote[0][0].map((r) => [r.id, r.data.item, r.data.state]), wrote[0][4].reach.map((r) => r.reach)], [4, [[m.rightsId(fig, 'pic-1'), 'pic-1', 'licence'], [m.rightsId(fig, 'pic-2'), 'pic-2', 'licence']], [1, 1]]);
is('… an answer that does not let everybody have them is none', ['protected', 'unclear', 'own', 'permission'].map((state) => o.rightFor({}, { state, why: 'x', by: 'hand' }, at)), [null, null, null, null]);

/* -- 12 A new translation --------------------------------------------------------------------------------------------------------------- */
is('to translate: only what is free or my own', [free, own, m.said('licence', ''), perm(...m.USES), unclear, prot, null].map((r) => step(r, 'me', { use: 'translate' }) === 1), [true, true, false, false, false, false, false]);
is('… and only who writes here', ['members', 'class', 'link', 'everybody', 'assistant'].some((r) => step(free, r, { use: 'translate' }) === 1), false);
const bible = entry('work', { title: 'Biblia', workType: 'bible' }, id(220)), rule = entry('work', { title: 'An old rule', workType: 'book', editionOf: [] }, id(221));
const may12 = (what, books, ...records) => { const all = [...ground10, bible, rule, ...(what.entry ? [what.entry] : []), ...records], g = new Map(all.map((e) => [e.id, e])); const r = o.translatable(what, books, m.knownFrom({ now: at, entries: all }), (x) => g.get(x)); return r.yes ? 'yes' : r.why; };
const passage = (work, text = 'Ausculta, o fili') => o.passageVersion({ in: 'source', work, locator: 'Prol. 1', rev: REV }, text, []);
is('… a free Latin source; a protected translation; nobody knows; an open licence', [may12(passage(rule.id), [rule], record(rule.id, { state: 'free' })), may12(passage(rule.id), [rule], record(rule.id, { state: 'protected' })), may12(passage(rule.id), [rule]), may12(passage(rule.id), [rule], record(rule.id, { state: 'licence' }))], ['yes', 'protected', 'unclear', 'notFor']);
is('… Holy Scripture never, also when the edition is free', may12(passage(bible.id), [bible], record(bible.id, { state: 'free' })), 'scripture');
const psalm = entry('lit_text', { id: 'invented.psalm', resource_type: 'psalm', title: 'Psalm' }, id(222)), byHand = entry('wording', { text: 'words', of: id(222), own: 'yes' }, w1);
is('… nor through a psalm of the Liturgia, nor through a wording of it', [may12({ ...passage(rule.id), entry: psalm, places: [], carrier: null }, [], record(psalm.id, { state: 'free' })), may12({ ...o.asWording(byHand, { get: () => undefined, byKey: () => undefined }) }, [], psalm, record(w1, { state: 'free' }))], ['scripture', 'scripture']);
const q12 = entry('quote', { work: rule.id, locator: '1', text: 'Ausculta' }, id(223));
is('… a quotation: as its book', [may12(o.asWording(q12, { get: () => undefined, byKey: () => undefined }), [], record(rule.id, { state: 'free' })), may12(o.asWording(q12, { get: () => undefined, byKey: () => undefined }), [])], ['yes', 'unclear']);
o.setMayTranslate(null);
is('… without anybody who answers: my own text yes, words I only keep no', [o.mayTranslate({ origin: 'text', entry: entry('text', { origin: 'own' }) }, []).yes, o.mayTranslate({ origin: 'text', entry: entry('text', { origin: 'quoted' }) }, []).yes], [true, false]);

/* -- 13 The page of a passage ------------------------------------------------------------------------------------------------------------ */
const see = (reader, more, ...records) => o.seenOf({ work: ground10[0], opened: true, visitor: reader === 'everybody', ...more }, figKnown(...records), { reader, passed: more?.passed === true });
is('a passage for a visitor: free the words, protected or unknown only what helps to find it', [see('everybody', {}, freeSrc), see('everybody', {}, protSrc), see('everybody', {})], ['text', 'hints', 'hints']);
is('… of the protected introduction of a free novel only the hints', [see('everybody', { chapters: ['tale'] }, freeSrc, preface), see('everybody', { chapters: ['preface'] }, freeSrc, preface), see('everybody', { chapters: ['tale', 'preface'] }, freeSrc, preface)], ['text', 'hints', 'hints']);
is('… for whoever writes there always the words, for a member as the rights say', [see('me', {}, protSrc), see('members', {}, protSrc), see('members', {}, record(src, { state: 'permission', uses: ['read'] })), see('everybody', {}, record(src, { state: 'permission', uses: ['read', 'class'] }))], ['text', 'hints', 'text', 'hints']);
is('… a library that keeps rights let the text come here: then it may be read here', see('everybody', { passed: true }), 'text');
is('… a text that is not open: hints, whatever the rights say', see('everybody', { opened: false }, freeSrc), 'hints');
is('… my own words go where I put them, words I keep of others do not', [entry('text', { origin: 'own' }), entry('delivery', {}), entry('text', { origin: 'quoted' })].map((work) => o.seenOf({ work, opened: true, visitor: true }, figKnown(), { reader: 'everybody', passed: false })), ['text', 'text', 'hints']);
const findable = [entry('passage', { work: src, locator: 's. 10–12', first: 'Noc była cicha' }, id(230)), entry('passage', { work: src, locator: 's. 40' }, id(231)), entry('passage', { work: id(299), locator: 's. 3' }, id(232))];
is('… where a text is closed: the passage somebody made findable for this place, of this book', ['s. 11', 's. 40', 's. 3', ''].map((l) => o.passageAt(ground10[0], findable, l)?.id ?? null), [id(230), id(231), null, null]);

/* -- 14 Two more lines in the report ------------------------------------------------------------------------------------------------------ */
const chapters14 = [{ id: pre, label: 'Introduction' }, { id: tale, label: 'The tale' }], open14 = (records, reads = () => true) => o.rightsLines(ground10[1], chapters14, figKnown(...records), reads, '#x').map((l) => [l.part, l.what]);
is('open and not cleared: one line for the whole text; one for the chapter; none for a free one', [open14([]), open14([protSrc]), open14([freeSrc, preface]), open14([freeSrc])], [[['', '']], [['', '']], [[pre, 'Introduction']], []]);
is('… what the service holds back is not open', [open14([protSrc], () => false), open14([protSrc], (p) => p === tale)], [[], [[tale, 'The tale']]]);
const text14 = [{ type: 'page', page: '3' }, { type: 'paragraph', text: 'Noc była cicha i ciepła, a prom wciąż stał przy drugim brzegu rzeki.' }];
const ground14 = { get: (x) => ground10.find((e) => e.id === x), texts: (w) => (w === src ? [entry('sourcetext', { work: src, scheme: 'pages', parts: [{ id: tale, key: 'tale', label: 'Tale', words: 13, pages: [3, 3] }] }, srcText)] : []), part: async () => entry('sourcepart', { text: srcText, blocks: text14 }, tale) };
const fits = async (words, ground = ground14) => { const r = await o.quoteStands(entry('quote', { work: src, locator: 's. 3', text: words }), ground); return r.now === undefined ? r.state : [r.state, r.now]; };
is('a quotation: the same words, also with other signs', [await fits('Noc była cicha i ciepła'), await fits('noc była cicha – i ciepła')], ['fits', 'fits']);
is('… words left out or put in are no fault', [await fits('Noc była cicha […] prom wciąż stał'), await fits('Noc była cicha … przy drugim brzegu [Wisły] rzeki')], ['fits', 'fits']);
is('… the text says something else: shown', (await fits('Noc była głośna i ciepła, a prom wciąż stał'))[0], 'differs');
is('… these words are nowhere there', await fits('Zupełnie inne zdanie o niczym znajomym'), 'none');
is('… a text that cannot be opened makes no quotation wrong', await fits('Zupełnie inne zdanie', { ...ground14, part: async () => null }), 'unread');

console.log(`${ok} checks passed, ${bad} failed`);
process.exit(bad === 0 ? 0 : 1);
