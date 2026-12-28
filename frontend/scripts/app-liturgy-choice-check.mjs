/**
 * 2026-12-27 — TEXTS TO CHOOSE FROM and what goes out TOGETHER (documentation/LITURGY.md), over invented texts: every choice shows where it holds and
 * only there, one tap is remembered by the set of texts offered, print takes the chosen one once, a collection without `alternatives` is untouched on
 * every day of a year; an import never opens an edition; the document that is sent carries nothing of the collection; the short code.
 *
 *   node scripts/app-liturgy-choice-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = await mkdtemp(join(tmpdir(), 'app-liturgy-choice-'));
globalThis.BroadcastChannel = undefined;
let passed = 0;
const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };
try {
  const root = `${resolve('src/app').replaceAll('\\', '/')}/library/liturgy`;
  await writeFile(join(dir, 'entry.tsx'), [
    ...['liturgyJson', 'resources', 'compose', 'defaults', 'export', 'show/steps', 'show/source', 'show/together', 'show/share'].map((f) => `export * from '${root}/${f}';`),
    `export { DEFAULT_CONTEXT } from '${root}/schema';`, `export { resolveLiturgicalDay } from '${root}/calendar';`, `export { CompositionView } from '${root}/LiturgyHome';`,
    `export { quietWait, quietRetry } from '${root}/../../cogita/live';`,
    `export { createElement } from 'react';`, `export { renderToStaticMarkup } from 'react-dom/server';`].join('\n'));
  await build({ entryPoints: [join(dir, 'entry.tsx')], outfile: join(dir, 'check.mjs'), bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [resolve('node_modules')],
    loader: { '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, logLevel: 'error',
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" } });
  const m = await import(pathToFileURL(join(dir, 'check.mjs')).href);

  const text = (id, resource_type, wording, more = {}) => ({ entity_type: 'text_resource', id, title: id, resource_type, edition_id: 'ed', language: 'pl-PL', complete: true, text: wording, ...more });
  const put = (id, slot_name, ref, target_context, more = {}) => ({ entity_type: 'liturgical_assignment', id, title: id, slot_name, resource_ref: { id: ref }, source_layer: 'ordinary', authority_reference: 'made up', target_context, ...more });
  const base = [
    { entity_type: 'text_edition', id: 'ed', title: 'Zmyślone', language: 'pl-PL', license: 'test', permitted_usage: ['private', 'print'] },
    { entity_type: 'canonical_work', id: 'w', title: 'Psalm portu', work_type: 'psalm' },
    text('hymn.a', 'hymn', 'Świeć nam, gwiazdo nad zatoką dzisiaj,\npłyń do brzegu.'), text('hymn.b', 'hymn', 'Dzwon zawołał w białej mgle,\nport już czeka.'),
    text('ant.a', 'antiphon', 'Latarnia świeci.'), text('ant.b', 'antiphon', 'Wiatr ucichł nad wodą.'),
    text('ps', 'psalm', 'Morze podnosi swój głos.', { work_id: 'w', expected_verses: 1, layout: [{ text: 'Morze podnosi swój głos.', verse: 1, label: '1', end: 'verse' }] }),
    text('read.a', 'reading', 'Pierwsza opowieść o latarni.', { reference: 'Księga Portu 1, 1' }), text('read.b', 'reading', 'Druga opowieść o latarni.', { reference: 'Księga Portu 2, 2' })
  ];
  const plain = [put('a.hymn', 'hymn', 'hymn.a', { hours: ['lauds', 'vespers'] }), put('a.ps', 'psalmody.1', 'ps', { hours: ['lauds'] }, { antiphon_ref: 'ant.a' }), put('a.read', 'reading', 'read.a', { hours: ['lauds'] })];
  const offers = { 'a.hymn': [{ id: 'hymn.b', label: 'tekst ludowy' }], 'a.ps': [{ antiphon_ref: 'ant.b' }], 'a.read': [{ id: 'read.b', label: 'cykl dwuletni, rok I', when: { weekday_cycles: ['I'] } }] };
  const doc = (entities) => ({ format: 'recreatio/liturgy', version: 2, entities });
  const planned = (entities, current = [], hand) => m.planLiturgyImport(doc(entities), m.effectiveEntities(current), current, hand);
  const own = (entities) => { const p = planned(entities); assert.deepEqual(p.problems, []); return p.create; };
  const without = m.effectiveEntities(own([...base, ...plain]));
  const mine = own([...base, ...plain.map((a) => ({ ...a, alternatives: offers[a.id] }))]);
  const all = m.effectiveEntities(mine);
  const lauds = (date, choices) => m.composeOffice(date, 'lauds', m.DEFAULT_CONTEXT, all, { choices });
  const slot = (c, name) => c.slots.find((s) => s.name === name);

  const year1 = lauds('2026-12-09'), year2 = lauds('2026-11-18');
  assert.deepEqual([year1.day.weekdayCycle, year2.day.weekdayCycle], ['I', 'II']);
  assert.deepEqual(slot(year1, 'hymn').choice.offered.map((o) => [o.words, o.label]), [['Świeć nam, gwiazdo nad zatoką dzisiaj …', undefined], ['Dzwon zawołał w białej mgle, port …', 'tekst ludowy']]);
  assert.deepEqual(slot(year1, 'psalmody.1').choice.offered.map((o) => o.words), ['Latarnia świeci', 'Wiatr ucichł nad wodą']);
  assert.deepEqual(slot(year1, 'reading').choice.offered.map((o) => o.words), ['Księga Portu 1, 1', 'Księga Portu 2, 2'], 'a reading is named by its reference');
  assert.equal(slot(year2, 'reading').choice, undefined, 'in year II the reading of year I is not offered');
  assert.ok(year1.slots.filter((s) => !['hymn', 'psalmody.1', 'reading'].includes(s.name)).every((s) => s.choice === undefined));
  const html = (c) => m.renderToStaticMarkup(m.createElement(m.CompositionView, { composition: c, libraryId: 'l', details: false, view: 'liturgical', onChoice: () => {} }));
  assert.deepEqual([html(year1), html(year2)].map((h) => (h.match(/data-lit-choice="/g) ?? []).length), [3, 2], 'a switch at each place with a choice, none elsewhere');
  ok('two hymns, two antiphons and a reading with "when": each choice is shown, and only where it holds');

  const key = slot(year1, 'hymn').choice.key, chosen = { [key]: 'hymn.b' };
  assert.equal(slot(year1, 'hymn').resourceId, 'hymn.a', 'without a tap the first text stands');
  for (const [date, hour] of [['2026-12-09', 'lauds'], ['2026-12-10', 'lauds'], ['2027-07-01', 'vespers']]) assert.equal(slot(m.composeOffice(date, hour, m.DEFAULT_CONTEXT, all, { choices: chosen }), 'hymn').resourceId, 'hymn.b', `${date} ${hour}: the same two texts, the same choice`);
  const swapped = m.effectiveEntities(own([...base, put('x', 'hymn', 'hymn.b', { hours: ['lauds'] }, { alternatives: [{ id: 'hymn.a' }] })]));
  assert.equal(slot(m.composeOffice('2026-12-09', 'lauds', m.DEFAULT_CONTEXT, swapped), 'hymn').choice.key, key, 'the set counts, not its order');
  const antKey = slot(year1, 'psalmody.1').choice.key, other = slot(lauds('2026-12-09', { [antKey]: 'ant.b' }), 'psalmody.1');
  assert.deepEqual([other.resourceId, other.parts.map((p) => p.resourceId)], ['ps', ['ant.b', 'ps', 'ant.b']], 'another antiphon, the same psalm');
  ok('a choice is known by the set of texts: the next day, another hour, another order');

  const printed = m.printDocument([lauds('2026-12-09', chosen)], 'A5');
  assert.deepEqual([printed.split('Dzwon zawołał').length - 1, printed.includes('Świeć nam')], [1, false]);
  ok('print holds the chosen text once, and not the other');

  const lines = (c) => JSON.stringify(c.slots.map(({ choice: _c, ...s }) => s));
  for (let day = Date.UTC(2026, 10, 29), n = 0; n < 365; n++, day += 86_400_000) {
    const date = new Date(day).toISOString().slice(0, 10);
    for (const hour of ['lauds', 'vespers']) {
      const a = m.composeOffice(date, hour, m.DEFAULT_CONTEXT, without), b = m.composeOffice(date, hour, m.DEFAULT_CONTEXT, all);
      assert.ok(a.slots.every((s) => s.choice === undefined));
      assert.equal(lines(a), lines(b), `${date} ${hour}: offering another text changes nothing without a tap`);
    }
  }
  const wrong = planned([...base, put('a', 'hymn', 'hymn.a', { hours: ['lauds'] }, { alternatives: [{ label: 'x' }, { id: 'hymn.a' }, { id: 'nowhere' }, { antiphon_ref: 'hymn.b' }] })]);
  assert.ok(['alternative_empty', 'alternative_twice'].every((c) => wrong.problems.some((p) => p.code === c)) && wrong.problems.length >= 4, JSON.stringify(wrong.problems.map((p) => p.code)));
  assert.ok(m.allUsageOf('hymn.b', all).some((e) => e.id === 'a.hymn'), 'used by: a text offered as a choice');
  const back = planned(m.exportLiturgy('x', mine).entities, mine);
  assert.deepEqual([back.create.length, back.update.length, back.problems.length], [0, 0, 0], 'an export comes back unchanged');
  ok('without a tap no hour of a whole year changes; wrong choices are named; where used and export know them');

  /* -- Shown live: only by the owner's hand ------------------------------------------------------------ */
  const open = (hand) => planned([{ id: 'ed', permitted_usage: ['private', 'print', 'live'], live_devices: 400 }], mine, hand);
  assert.deepEqual([open().update.length, open().warnings.length], [0, 1], 'an import does not open an edition that exists, and says so');
  const opened = open({ live: true }).update[0].after;
  assert.deepEqual([opened.permitted_usage.includes('live'), opened.live_devices], [true, 400]);
  const live = mine.map((e) => (e.id === 'ed' ? opened : e));
  const later = planned([{ id: 'ed', permitted_usage: ['private'], live_devices: null }], live).update[0].after;
  assert.deepEqual([later.permitted_usage, later.live_devices], [['private', 'live'], 400], 'nor does it close one');
  const from = [{ libraryId: 'l', edition: 'ed' }, { libraryId: 'w', entry: 'own' }], home = (list) => () => ({ all: () => list.filter((e) => e.entity_type === 'text_edition').map((e) => ({ id: 'E1', kind: 'lit_edition', data: e })) });
  /* 2026-12-28 — two yeses are asked for: the edition's own word and the service's; whoever only reads gives neither. */
  const realFetch = globalThis.fetch, asked = [];
  let atService = [];
  globalThis.fetch = async (url, init) => { asked.push(init?.method ?? 'GET'); return new Response(JSON.stringify({ live: atService }), { status: 200, headers: { 'content-type': 'application/json' } }); };
  const stands = async (list) => { const s = await m.standing(from, [], home(list)); return [s.items.map((i) => [i.open, i.mine]), s.own]; };
  assert.deepEqual(await stands(mine), [[[false, false]], ['own']]);
  assert.deepEqual(await stands(live), [[[false, false]], ['own']], 'the edition alone is not enough');
  atService = [{ entryId: 'e1', devices: 400 }];
  assert.deepEqual(await stands(mine), [[[false, false]], ['own']], 'the service alone is not enough');
  assert.deepEqual(await stands(live), [[[true, false]], ['own']]);
  assert.ok(asked.length > 0 && asked.every((x) => x === 'GET'), 'looking opens nothing');
  globalThis.fetch = realFetch;
  ok('an import never changes who may see an edition live; it is open only when the edition and the service say so');

  /* -- What goes out ------------------------------------------------------------------------------------ */
  const source = m.sourceOfHour(year1, all, 'the-collection');
  const sent = JSON.stringify(source.doc);
  for (const secret of ['hymn.a', 'ant.a', 'a.hymn', 'the-collection', '"ed"', 'made up', 'Dzwon zawołał']) assert.ok(!sent.includes(secret), `the document names „${secret}"`);
  assert.deepEqual(source.from, [{ libraryId: 'the-collection', edition: 'ed' }]);
  const long = { ...source.doc, parts: Array.from({ length: 200 }, () => source.doc.parts[0]) }, pieces = m.piecesOf(long);
  assert.ok(pieces.length > 1);
  assert.deepEqual(m.docOf(pieces), long);
  assert.equal(m.docOf(pieces.slice(1)), null, 'half a text is no text');
  const now = { place: { part: 2, step: 1, line: 0 }, mark: true, paused: false };
  assert.deepEqual(m.nowOf(JSON.parse(JSON.stringify(m.bodyOf(now)))), now);
  assert.equal(m.nowOf({ p: [1, 'x', 2] }), null);
  const secret = crypto.getRandomValues(new Uint8Array(32)), door = await m.makeDoor('s', 'ABCDEF', secret, 70000), through = await m.openDoor('s', 'ABCDEF', door);
  assert.deepEqual([[...through.key], through.epoch], [[...secret], 70000]);
  assert.deepEqual([await m.openDoor('s', 'ABCDEG', door), await m.openDoor('t', 'ABCDEF', door)], [null, null], 'another code or another session does not open it');
  assert.equal(m.plainCode('abcd-ef23 4567'), 'ABCDEF234567');
  assert.deepEqual([m.quietWait(true, 5000, 0), m.quietWait(false, undefined, 0), m.quietWait(false, 10_000, 1), m.quietRetry(1, 0.5), m.quietRetry(9, 0.5)], [60_000, 5000, 13_000, 10_000, 300_000]);
  ok('the document that is sent carries no name of the collection; pieces, place and the short code');
  console.log(`app-liturgy-choice-check: ${passed} passed`);
} finally { await rm(dir, { recursive: true, force: true }); }
