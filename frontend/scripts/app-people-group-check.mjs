/**
 * 2026-12-26 — THE PEOPLE OF ONE GROUP (people/peopleGroups.ts), measured without browser or service. All made up.
 *
 *   1. The groups: a folder holds its main forms, a loose form stands alone, sub-forms and empty forms bring no group;
 *      a group of members appears, one whose people only come through its form does not stand there twice.
 *   2. Opened last first, the never opened by name; a broken state is an empty one; the oldest fall out.
 *   3. One row per person: the same link, account, note, or full name and number — never the name alone, never the
 *      number alone (brother and sister with the mother's number).
 *   4. The filter: how far, a step both ways, another form both ways, unread, every word also in a sub-form's answers;
 *      hidden and withdrawn only when asked. The address keeps it; ◀ ▶ follow it.
 *   5. The address of a person reads back; nothing else does.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-people-group-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const entry = join(workspace, 'entry.ts');
await writeFile(entry, `export * from '${app}people/peopleGroups';\nexport { refsOfText, refKey } from '${app}people/refs';\nexport { groupPersonPath, personPagePath } from '${app}people/peoplePaths';\n`);
const out = join(workspace, 'bundle.mjs');
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', outfile: out, logLevel: 'error',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  loader: { '.css': 'empty', '.svg': 'text', '.png': 'empty', '.woff2': 'empty' }
});
globalThis.window ??= { location: { origin: 'https://example.org', protocol: 'https:', hostname: 'example.org', host: 'example.org', pathname: '/', hash: '', search: '' }, addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => true };

const ok = (what) => console.log(`  ok  ${what}`);
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const form = (n, name, extra = {}) => ({ moduleId: id(n), areaId: id(900), kind: 'form', name, entries: 2, extendsId: null, groupId: null, ...extra });

try {
  const m = await import(pathToFileURL(out).href);

  const forms = [form(1, 'Sign-up', { groupId: id(50), groupPosition: 1 }), form(2, 'Camp', { groupId: id(50), groupPosition: 0 }), form(3, 'Trip'), form(4, 'Goals', { extendsId: id(1) }), form(5, 'Empty', { entries: 0 }), form(6, 'Closed', { nameLocked: true })];
  const people = [
    { key: `person:${id(70)}`, refs: [{ kind: 'person', id: id(70) }], name: 'Ewa Example', areaId: id(901), from: [{ kind: 'member', group: 'Choir', areaId: id(901) }] },
    { key: `seat:${id(71)}`, refs: [{ kind: 'seat', id: id(71) }], name: 'Jan Example', areaId: id(900), from: [{ kind: 'seat', group: 'Office', areaId: id(900) }] }
  ];
  const groups = m.groupsFrom(forms, [{ groupId: id(50), name: 'Season' }, { groupId: id(51), name: 'Nothing in it' }], people);
  assert.deepEqual(groups.map((g) => [g.key, g.count]), [[`area:${id(901)}`, 1], [`folder:${id(50)}`, 4], [`form:${id(3)}`, 2]]);
  assert.deepEqual(groups[1].forms.map((f) => f.name), ['Camp', 'Sign-up']);
  assert.deepEqual(m.peopleOfArea(people, id(901)).map((p) => p.name), ['Ewa Example']);
  ok('folders hold their main forms, loose forms and member groups stand alone; nothing twice, nothing empty');

  let text = m.withOpened('{}', groups[2].key, new Date('2026-12-01'));
  text = m.withOpened(text, groups[1].key, new Date('2026-12-20'));
  assert.deepEqual(m.byOpened(groups, m.openedOf(text)).map((g) => g.name), ['Season', 'Trip', 'Choir']);
  assert.equal(m.openedOf('not json').size, 0);
  assert.equal(m.openedOf('[1]').size, 0);
  let many = '{}';
  for (let i = 0; i < 70; i += 1) many = m.withOpened(many, `form:${i}`, new Date(2026, 0, 1, 0, i));
  assert.ok(m.openedOf(many).size === 60 && m.openedOf(many).has('form:69') && !m.openedOf(many).has('form:0'));
  ok('opened last first, with the time; a broken state is empty; the oldest fall out');

  const step = (key, status, extra = {}) => ({ key, label: key, status, ...extra });
  const row = (n, name, tel, states = [], s = {}, answers = {}) => ({
    s: { registrationId: id(n), seatId: null, roleId: null, hidden: false, withdrawnAt: null, submittedAt: '2026-10-01T10:00:00Z', ...s },
    name, values: new Map(Object.entries(answers)), states, phones: tel === null ? [] : [{ fieldId: 'f', dial: tel, shown: tel, orphan: false }]
  });
  const sub = { registrations: [{ registrationId: id(300), baseId: id(101) }], opened: new Map([[id(300), new Map([['g', 'Pilgrimage to Kraków']])]]), fields: [] };
  const signUp = { formId: id(1), module: forms[0], extData: new Map([[id(4), sub]]), rows: [
    row(101, 'Anna Nowak („Ania")', '+48600100200', [step('ext:a', 'done'), step('step:date', 'open')], { seatId: id(201) }, { school: 'Łódź 13' }),
    row(102, 'Bartek Nowak', '+48600100200', [step('ext:a', 'done'), step('step:date', 'done')], { seatId: id(202) }),
    row(103, 'Celina Musterfrau', '+48600300400', [step('ext:a', 'overdue'), step('step:date', 'open')]),
    row(104, 'Hidden Person', null, [step('ext:a', 'open')], { hidden: true })
  ] };
  const camp = { formId: id(2), module: forms[1], extData: new Map(), rows: [
    row(111, 'Anna  Nowak', '+48600100200'), row(112, 'Celina Musterfrau', '+48999999999'), row(113, 'B. Nowak', null, [], { seatId: id(202) }), row(114, 'Nowa Osoba', null, [], { roleId: id(400) })
  ] };
  const all = m.peopleOf([signUp, camp], []);
  assert.deepEqual(all.map((p) => [p.name, p.entries.length]).sort(), [['Anna Nowak („Ania")', 2], ['Bartek Nowak', 2], ['Celina Musterfrau', 1], ['Celina Musterfrau', 1], ['Hidden Person', 1], ['Nowa Osoba', 1]].sort());
  const noted = m.peopleOf([signUp, camp], [{ a: `seat:${id(201)}`, b: `person:${id(400)}`, verdict: 'same' }, { a: `seat:${id(201)}`, b: `seat:${id(202)}`, verdict: 'different' }]);
  assert.equal(noted.find((p) => p.name.startsWith('Anna')).entries.length, 3);
  assert.equal(noted.length, 5);
  ok('one row per person: link, account, note, or full name with the number — not the name or the number alone');

  const base = m.peopleOf([signUp], []);
  const by = { unread: (p) => (p.name === 'Bartek Nowak' ? 2 : 0), inForm: (p) => m.entriesOfPerson(p, camp).length > 0 };
  const names = (f, hash) => m.filterGroup(base, hash ? m.readGroupFilter(hash) : { ...m.NO_GROUP_FILTER, ...f }, by).map((p) => p.name.split(' ')[0]);
  assert.deepEqual(names({}), ['Anna', 'Bartek', 'Celina']);
  assert.deepEqual(names({ away: true }), ['Anna', 'Bartek', 'Celina', 'Hidden']);
  assert.deepEqual(names({ state: 'open' }), ['Anna', 'Celina']);
  assert.deepEqual(names({ state: 'overdue' }), ['Celina']);
  assert.deepEqual(names({ state: 'done' }), ['Bartek']);
  assert.deepEqual(names({ state: 'unread' }), ['Bartek']);
  assert.deepEqual(names({ step: 'done:ext:a' }), ['Anna', 'Bartek']);
  assert.deepEqual(names({ step: 'todo:step:date', form: `in:${id(2)}` }), ['Anna']);
  assert.deepEqual(names({ form: `out:${id(2)}` }), ['Celina']);
  assert.deepEqual(names({ q: 'lodz' }), ['Anna']);
  assert.deepEqual(names({ q: 'krakow anna' }), ['Anna']);
  assert.deepEqual(names({ q: '600300' }), ['Celina']);
  const f = { q: 'a b', state: 'open', step: 'todo:step:date', form: `in:${id(2)}`, away: true };
  const path = m.groupPersonPath(`form:${id(1)}`, id(101), f);
  assert.deepEqual(m.readGroupFilter(path), f);
  assert.deepEqual(m.readGroupFilter('#/x?state=nonsense&form=nonsense'), m.NO_GROUP_FILTER);
  ok('how far, a step, another form, unread, words in sub-forms, hidden ones; the address keeps it');

  const shown = m.filterGroup(base, { ...m.NO_GROUP_FILTER, state: 'open' }, by);
  const walk = (n) => { const a = m.around(base, shown, id(n)); return [a.prev?.name ?? null, a.next?.name ?? null, a.at]; };
  assert.deepEqual(walk(101), [null, 'Celina Musterfrau', 1]);
  assert.deepEqual(walk(102), ['Anna Nowak („Ania")', 'Celina Musterfrau', 0]);
  ok('◀ ▶ follow the filtered list, also from someone who left it');

  const refs = [{ kind: 'seat', id: id(201) }, { kind: 'household', id: id(1), place: id(2) }];
  const said = decodeURIComponent(m.personPagePath(refs).split('/').pop());
  assert.deepEqual(m.refsOfText(said), refs);
  assert.deepEqual(m.refsOfText('seat:nothing,evil,'), []);
  ok('the address of a person reads back');
  console.log('app-people-group-check: all passed');
} finally {
  await rm(workspace, { recursive: true, force: true });
}
process.exit(0);
