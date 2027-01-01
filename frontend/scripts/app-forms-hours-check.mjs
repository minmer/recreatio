/**
 * THE BREVIARY AS A FORM (documentation/SOURCES in the app: `library/forms/`) AGAINST THE PRESENT ONE: every drawn line, sign, role, title and choice,
 * for all hours of a whole year, in several calendars, over two invented collections. The form only points at passages of exact versions and
 * divides their words itself; the present breviary is not asked for a single line. Run again with something broken on purpose, it must fail.
 *
 *   node scripts/app-forms-hours-check.mjs [days]
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inventedBreviary } from './fixtures/invented-breviary.mjs';

const DAYS = Number(process.argv[2] ?? 366);
const dir = await mkdtemp(join(tmpdir(), 'app-forms-hours-'));
globalThis.BroadcastChannel = undefined;
let passed = 0;
const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };
try {
  const app = resolve('src/app').replaceAll('\\', '/');
  await writeFile(join(dir, 'entry.tsx'), [
    ...['liturgyJson', 'persistence', 'resources', 'compose', 'defaults', 'calendar'].map((f) => `export * from '${app}/library/liturgy/${f}';`),
    ...['hour', 'draw', 'compare', 'shelf'].map((f) => `export * from '${app}/library/forms/${f}';`),
    `export { CompositionView } from '${app}/library/liturgy/LiturgyHome';`, `export { LinesView } from '${app}/library/liturgy/LiturgyText';`, `export { DEFAULT_CONTEXT } from '${app}/library/liturgy/schema';`,
    `export { wordsOf } from '${app}/library/versions/load';`, `export { revOf } from '${app}/library/versions/revision';`,
    `export { createElement } from 'react';`, `export { renderToStaticMarkup } from 'react-dom/server';`].join('\n'));
  await build({ entryPoints: [join(dir, 'entry.tsx')], outfile: join(dir, 'check.mjs'), bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [resolve('node_modules')],
    loader: { '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, logLevel: 'error',
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" } });
  const m = await import(pathToFileURL(join(dir, 'check.mjs')).href);

  /** A collection as it lies in a library after an import. */
  async function collection(doc) {
    let rows = [];
    const store = { libraryId: '01a00000-0000-7000-8000-000000000001', all: () => rows, own: (id) => rows.find((e) => e.id === id), sync: async () => {},
      saveAll: async (inputs, _p, remove = []) => { rows = rows.filter((e) => !remove.includes(e.id)); for (const e of inputs) { const at = rows.findIndex((r) => r.id === e.id), next = { ...e, version: 1 }; if (at >= 0) rows[at] = next; else rows.push(next); } } };
    const plan = m.planLiturgyImport(doc, m.effectiveEntities([]), []);
    assert.equal(JSON.stringify(plan.problems.slice(0, 5)), '[]', 'the collection plans without problems');
    await m.commitImport(store, doc);
    const entities = m.effectiveEntities(m.entitiesOf(rows)), index = m.indexOf(entities), byId = new Map(rows.map((r) => [r.id, r]));
    return { rows, entities, shelf: m.shelfOf(rows, index), ground: m.groundOfEntries((id) => byId.get(id)) };
  }
  const html = (c) => m.renderToStaticMarkup(m.createElement(m.CompositionView, { composition: c, libraryId: 'l', details: false, view: 'liturgical', onChoice: () => {} }));
  /** The parts the present page draws, as they stand in its HTML. */
  const partsOf = (page) => page.split('<div class="lit-part ').slice(1).map((p) => p.slice(p.indexOf('>') + 1).split(/<\/div><\/div>/)[0].replace(/^<span class="lit-ant-label">.*?<\/span>/, ''));

  const CALENDARS = (entities) => [['Poland', m.DEFAULT_CONTEXT], ...entities.filter((e) => e.entity_type === 'calendar_profile').map((e) => [e.title, m.contextOf(entities, e.id, '')])];
  const from = Date.UTC(2026, 10, 29), dayAt = (n) => new Date(from + n * 86_400_000).toISOString().slice(0, 10);
  const test = await collection(JSON.parse(await readFile(new URL('../../templates/liturgy/hours-test.json', import.meta.url), 'utf8')));
  const made = await collection({ format: 'recreatio/liturgy', version: 2, entities: inventedBreviary() });

  /** Both sides of one day: every hour by itself, the whole day, the other psalms, a text chosen. */
  function pairs({ entities }, date, context) {
    const single = m.OFFICE_HOURS.map((h) => ['one', m.composeOffice(date, h, context, entities, { psalmody: 'current' })]);
    const other = ['terce', 'sext', 'none'].map((h) => ['other psalms', m.composeOffice(date, h, context, entities, { psalmody: 'complementary' })]);
    const choices = Object.fromEntries(single.flatMap(([, c]) => c.slots.flatMap((s) => (s.choice === undefined ? [] : [[s.choice.key, s.choice.offered.at(-1).token]]))));
    return [...single, ...m.composeAllHours(date, context, entities).map((c) => ['day', c]), ...other, ...(Object.keys(choices).length === 0 ? [] : m.OFFICE_HOURS.map((h) => ['chosen', m.composeOffice(date, h, context, entities, { psalmody: 'current', choices })]))];
  }
  const seen = new Map(), mark = (what) => seen.set(what, (seen.get(what) ?? 0) + 1);
  const total = { hours: 0, lines: 0, dom: 0 };
  for (const [name, coll] of [['the test hours', test], ['the invented breviary', made]]) {
    for (const [calendar, context] of CALENDARS(coll.entities)) {
      for (let n = 0; n < DAYS; n += 1) {
        const date = dayAt(n), day = m.resolveLiturgicalDay(date, context, coll.entities);
        const offices = [context, ...(day.optional[0] === undefined ? [] : [{ ...context, optional_observance: day.optional[0].id }])];
        for (const office of offices) for (const [how, c] of pairs(coll, date, office)) {
          const form = m.hourForm(c, coll.shelf), wrong = m.differences(c, form, coll.ground);
          assert.deepEqual(wrong.slice(0, 3), [], `${name}, ${calendar}, ${date} ${c.hour} (${how})`);
          total.hours += 1; mark(how); if (office !== context) mark('optional day');
          for (const [i, s] of c.slots.entries()) {
            mark(`status ${s.status}`);
            if (s.parts.length > 0) assert.equal(form.places[i].parts.length, s.parts.length);
            if (s.variantId !== undefined) mark('other ending'); if (s.antiphon !== undefined) mark(`antiphon ${s.antiphon.repeat}`);
            for (const p of form.places[i].parts) { if (p.from.units?.some((u) => u.includes('#'))) mark('verses by number'); else if (p.from.units !== undefined) mark('verses by name'); if (p.division !== undefined) mark(`division ${p.division}`); if (p.stanza !== undefined) mark('stanza by stanza'); if (p.between !== undefined) mark('answer from another text'); }
            for (const p of s.parts) for (const l of p.lines) { total.lines += 1; if (l.second) mark('second choir'); if (l.refrain) mark('refrain'); if (l.role) mark(`role ${l.role}`); if (l.kind !== 'text') mark(`note ${l.kind}`); for (const g of l.segs) { if (g.mark) mark(`sign ${g.mark}`); if (g.cross) mark('cross'); } }
          }
          /* … and the page itself, not only the rows: what a browser would get */
          if (n % 23 === 0) { const drawn = form.places.filter((p) => m.isShown(p)).flatMap((p) => m.drawPlace(p.parts, coll.ground).map((d) => m.renderToStaticMarkup(m.createElement(m.LinesView, { lines: d.lines })).replace(/<\/div>$/, ''))); assert.deepEqual(drawn, partsOf(html(c)), `${date} ${c.hour}: the page`); total.dom += drawn.length; }
        }
      }
    }
    ok(`${name}: ${CALENDARS(coll.entities).length} calendars, ${DAYS} days, every hour — no difference`);
  }
  const need = ['one', 'day', 'other psalms', 'chosen', 'optional day', 'status ready', 'status unreviewed', 'status missing', 'status omitted', 'other ending', 'antiphon around', 'antiphon before', 'antiphon after', 'antiphon none', 'antiphon strophes', 'verses by number', 'verses by name', 'division a2', 'division inny', 'stanza by stanza', 'answer from another text', 'second choir', 'refrain', 'cross', 'sign *', 'sign †', 'sign /', 'role cantor', 'role all', 'role presider', 'role cantor_or_all', 'note heading', 'note sentence', 'note rubric', 'note part', 'note source'];
  if (DAYS >= 300) for (const what of need) assert.ok((seen.get(what) ?? 0) > 0, `never seen: ${what}`);
  ok(`${total.hours} hours, ${total.lines} lines, ${total.dom} parts of the page itself; every shape was among them (${need.length})`);

  /* -- It really compares: one thing wrong at a time, on the side of the form -- */
  {
    const c = made.entities && m.OFFICE_HOURS.map((h) => m.composeOffice('2026-12-09', h, m.DEFAULT_CONTEXT, made.entities)), forms = c.map((x) => m.hourForm(x, made.shelf));
    const broken = (change) => c.reduce((sum, x, i) => sum + m.differences(x, change(forms[i]), made.ground).length, 0);
    const each = (f) => (form) => ({ ...form, places: form.places.map((p) => ({ ...p, parts: p.parts.map(f) })) });
    assert.equal(broken((f) => f), 0);
    const wrong = {
      'a part left out': (f) => ({ ...f, places: f.places.map((p) => ({ ...p, parts: p.parts.slice(1) })) }), 'the first antiphon as the second': each((p) => (p.kind === 'antiphon' ? { ...p, kind: 'antiphon_repeat' } : p)),
      'another wording': each((p) => ({ ...p, from: { ...p.from, rev: 'v0000000000000000', key: undefined } })), 'no name of the part': each(({ part: _, ...p }) => p), 'a place missing': (f) => ({ ...f, places: f.places.slice(1) }),
      'another title': (f) => ({ ...f, places: f.places.map((p) => ({ ...p, label: `${p.label}x` })) }), 'another status': (f) => ({ ...f, places: f.places.map((p) => ({ ...p, status: p.status === 'ready' ? 'unreviewed' : p.status })) }), 'the hour': (f) => ({ ...f, complete: !f.complete }),
      'two places the other way round': (f) => ({ ...f, places: [f.places[1], f.places[0], ...f.places.slice(2)] })
    };
    for (const [what, change] of Object.entries(wrong)) assert.ok(broken(change) > 0, `${what} must be seen`);
    /* the source text corrected after the form was made: never other words */
    const form = forms[2], part = form.places.flatMap((p) => p.parts).find((p) => p.kind === 'main'), row = made.rows.find((r) => r.id === part.from.entry);
    const corrected = { ...row, data: { ...row.data, text: `${row.data.text} Dopisane.` } }, ground = m.groundOfEntries((id) => (id === row.id ? corrected : made.rows.find((r) => r.id === id)));
    assert.equal(m.drawPlace([part], ground)[0].state, 'changed');
    assert.equal(m.drawPlace([part], m.groundOfEntries(() => undefined))[0].state, 'closed');
    ok(`what is wrong on purpose is found (${Object.keys(wrong).length} ways); a corrected text is never drawn as the old one, one that may not be read says so`);
  }
  console.log(`app-forms-hours-check: ${passed} passed`);
} finally { await rm(dir, { recursive: true, force: true }); }
