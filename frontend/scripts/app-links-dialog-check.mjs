/**
 * 2026-12-30 — ONE DIALOG FOR LINKS (`links/Share.tsx`, rules in `links/shareRules.ts`), without a browser and without the service:
 *   1. what every choice begins with: days, people, letting in by name — and the end of the school year on days that are easy to get wrong;
 *   2. the limits: a year at most for a link that opens a group, no end only for reading, no "everybody" for a link that lets somebody lead,
 *      nothing the service would refuse;
 *   3. as whom somebody comes in: only what opens exactly these groups with exactly this right, and what the maker leads;
 *   4. the sentence in all three languages, for every choice, right and number;
 *   5. every place that lets somebody in opens the dialog; a link is made only where it is written down here;
 *   6. nobody is offered to give a right they do not have in the group themselves.
 *
 *   node scripts/app-links-dialog-check.mjs
 */
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { useLocale } from './i18n-node.mjs';

const APP = join(process.cwd(), 'src/app');
const app = `${APP.replace(/\\/g, '/')}/`;
const workspace = await mkdtemp(join(tmpdir(), 'app-links-dialog-'));
const ok = (what) => console.log(`  ok  ${what}`);

try {
  await useLocale('en');
  const entry = join(workspace, 'entry.ts'), out = join(workspace, 'bundle.mjs');
  await writeFile(entry, `export * from '${app}links/shareRules';\nexport { schoolYear } from '${app}areas/schoolYear';\nexport { levelsToGive } from '${app}areas/area';\nexport { levelToAdd } from '${app}chat/chat';\n`
    + `export { CommonRoleChoice, NEW_ROLE } from '${app}roles/CommonRoleField';\nexport { createElement } from 'react';\nexport { renderToStaticMarkup } from 'react-dom/server';\n`);
  await build({
    entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', outfile: out, logLevel: 'error',
    nodePaths: [join(process.cwd(), 'node_modules')],
    banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
    define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' },
    loader: { '.css': 'empty', '.svg': 'text', '.png': 'empty', '.woff2': 'empty' }
  });
  const m = await import(pathToFileURL(out).href);
  const winter = new Date('2026-12-30T10:00:00');

  console.log('1. what every choice begins with');
  assert.equal(m.schoolYear(winter).until, '2027-06-25');
  assert.equal(m.daysUntil('2027-06-25', winter), 177);
  const begin = (whom, more = {}) => m.termsFor({ whom, level: 'read', today: winter, ...more });
  assert.deepEqual(begin('one'), { days: 30, uses: 1, byName: false });
  assert.deepEqual(begin('few'), { days: 177, uses: 5, byName: false });
  assert.deepEqual(begin('group'), { days: 177, uses: null, byName: false });
  assert.deepEqual(begin('group', { most: 90 }), { days: 90, uses: null, byName: false }, 'a template names the longest time');
  assert.deepEqual(begin('group', { most: 365 }).days, 177, 'and never makes it longer');
  assert.deepEqual(begin('all', { mayAsk: true }), { days: 365, uses: null, byName: true });
  assert.deepEqual(begin('all'), { days: 365, uses: null, byName: false });
  ok('one: 30 days, once · few: end of the school year, 5 · group: end of the school year, no more than the template · all: by name, else a year');
  for (const [day, until] of [['2026-09-01', '2027-06-25'], ['2027-04-26', '2027-06-25'], ['2027-04-27', '2028-06-30'], ['2027-06-25', '2028-06-30'], ['2027-07-15', '2028-06-30'], ['2027-08-31', '2028-06-30']]) {
    const today = new Date(`${day}T10:00:00`), days = m.schoolYearDays(today);
    assert.ok(days >= 1 && days <= 365, day);
    if (days < 365) assert.equal(m.endDay(days, today), until, day);
    else assert.ok(m.endDay(days, today) <= until, day);
  }
  ok('the end of the school year: this one, near its end the next one, a year at most');

  console.log('2. limits');
  for (const whom of m.FOR_WHOM) for (const level of ['read', 'write', 'admin']) for (const mayAsk of [false, true]) {
    const of = { whom, level, mayAsk, today: winter };
    for (const wild of [m.termsFor(of), { days: 99999, uses: 0, byName: true }, { days: -4, uses: 1e9, byName: true }, { days: Number.NaN, uses: Number.NaN, byName: false }]) {
      const t = m.fitTerms(wild, of);
      assert.ok(Number.isInteger(t.days) && t.days >= 1 && t.days <= 3650);
      assert.ok(t.uses === null || (Number.isInteger(t.uses) && t.uses >= 1 && t.uses <= 1000));
      if (!(whom === 'all' && level === 'read')) assert.ok(t.days <= 365, `${whom} ${level}`);
      if (!mayAsk) assert.equal(t.byName, false);
    }
    assert.deepEqual(m.fitTerms(m.termsFor(of), of), m.termsFor(of), 'what it begins with is within the limits');
  }
  assert.deepEqual(m.whomsFor('admin'), ['one', 'few', 'group']);
  assert.deepEqual(m.whomsFor('write'), ['one', 'few', 'group', 'all']);
  assert.deepEqual(m.termsBody({ days: 30, uses: 1, byName: false }), { once: true, maxUses: 1, expiresDays: 30 });
  assert.deepEqual(m.termsBody({ days: 90, uses: null, byName: false }), { once: false, maxUses: null, expiresDays: 90 });
  assert.deepEqual(m.ownTerms(), { days: 365, uses: null, byName: false });
  ok('a year at most, without an end only reading for everybody; no link for everybody that lets lead; within what the service takes');

  console.log('3. as whom somebody comes in');
  const role = (roleId, leads, ...areas) => ({ roleId, leads, areas: areas.map(([areaId, capability]) => ({ areaId, capability })) });
  const roles = [role('wide', true, ['A', 'read'], ['B', 'read']), role('readers', true, ['A', 'read']), role('writers', true, ['A', 'write']),
    role('not-mine', false, ['A', 'read']), role('leaders', true, ['A', 'admin']), role('mixed', true, ['A', 'read'], ['A', 'write'])];
  const names = (...args) => { const f = m.comersFor(roles, ...args); return [f.list.map((r) => r.roleId), f.own]; };
  assert.deepEqual(names(['a'], 'read'), [['readers', 'wide'], 1]);
  assert.deepEqual(names(['A'], 'write'), [['writers'], 1]);
  assert.deepEqual(names(['A', 'B'], 'read'), [['wide'], 1]);
  assert.deepEqual(names(['B'], 'read'), [['wide'], 0], 'one that opens more is offered, never chosen by itself');
  assert.deepEqual(names(['C'], 'read'), [[], 0]);
  ok('only what the maker leads and what has exactly this right; what opens other groups too is never chosen by itself');

  console.log('4. the sentence, and the list');
  const seen = new Set();
  for (const lang of ['en', 'de', 'pl']) {
    await useLocale(lang);
    const words = JSON.parse(await readFile(join(process.cwd(), `src/locales/${lang}/links.json`), 'utf8'));
    const pick = (key) => key.split('.').slice(1).reduce((o, k) => o?.[k], words);
    const rule = new Intl.PluralRules(lang);
    const t = Object.assign((key, p = {}) => {
      let text = pick(key);
      if (text !== null && typeof text === 'object') text = text[rule.select(p.count)] ?? text.other;
      assert.equal(typeof text, 'string', `${lang}: ${key}`);
      return text.replace(/\{(\w+)\}/g, (_, k) => { assert.ok(p[k] !== undefined, `${lang}: ${key} {${k}}`); return String(p[k]); });
    }, { lang, locale: { en: 'en-GB', de: 'de-DE', pl: 'pl-PL' }[lang] });
    for (const level of ['read', 'write', 'admin']) for (const uses of [1, 2, 5, 22, null]) {
      const says = m.termsWords(t, { days: 30, uses, byName: false }, level, winter);
      assert.ok(says.includes('2027') && says.includes('29'), says);
      assert.ok(!/[{}<>]/.test(says), says);
      assert.ok(uses === null || uses === 1 || says.includes(String(uses)), says);
      assert.ok(!seen.has(says), `twice: ${says}`);
      seen.add(says);
    }
    assert.ok(m.termsWords(t, { days: 3650, uses: null, byName: false }, 'read', winter).includes(t('links.make.untilEnded')));
    assert.equal(m.termsWords(t, { days: 3650, uses: null, byName: true }, 'read', winter), t('links.make.says.byName'));
    const flat = JSON.stringify([words.make, words.share]).replace(/"\w+":/g, "").toLowerCase();
    for (const word of ['epoch', 'token', 'epoka', 'epoche', 'schlüssel', 'klucz', '"role', ' role ', ' rolle ', ' rola ']) assert.ok(!flat.includes(word), `${lang}: "${word}" in the dialog`);
    console.log(`        ${m.termsWords(t, m.termsFor({ whom: 'one', level: 'read', today: winter }), 'read', winter)}`);
  }
  assert.deepEqual([1, 5, null].map((maxUses) => m.rowWhom({ maxUses })), ['one', 'some', 'many']);
  const made = '2026-12-30T10:00:00Z', after = (days) => new Date(Date.parse(made) + days * 86_400_000).toISOString();
  assert.equal(m.rowNoEnd({ createdAt: made, expiresAt: after(3650) }), true);
  assert.equal(m.rowNoEnd({ createdAt: made, expiresAt: after(365) }), false);
  ok('one sentence for every right and number, in three languages, without a technical word');

  console.log('5. every place opens the dialog');
  const source = {};
  const walk = async (dir) => {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, e.name);
      if (e.isDirectory()) await walk(path);
      else if (/\.tsx?$/.test(e.name)) source[relative(APP, path).replace(/\\/g, '/')] = await readFile(path, 'utf8');
    }
  };
  await walk(APP);
  const having = (re) => Object.keys(source).filter((f) => re.test(source[f])).sort();
  assert.deepEqual(having(/<Share(Button|Dialog)\b/), ['areas/AreaKindPanel.tsx', 'areas/AreaPage.tsx', 'cogita/classes/ClassCode.tsx', 'cogita/classes/TeacherConsole.tsx', 'groups/NewGroup.tsx', 'groupspace/LeadStrip.tsx', 'links/AccessLinks.tsx',
    'links/Share.tsx', 'pages/PageEditor.tsx', 'people/GroupRoles.tsx', 'workspace/Starters.tsx', 'workspace/ViewParts.tsx', 'workspace/Workspace.tsx'], 'the places that open the dialog');
  /* Besides the dialog: the first code of a class, one link per person of a community, and a document that says it itself. */
  assert.deepEqual(having(/\bcreateLink\(/), ['areas/areaImport.ts', 'cogita/classes/classes.ts', 'communities/communityImport.ts', 'links/Share.tsx', 'links/linkAccess.ts'], 'where a link is made');
  for (const f of ['cogita/classes/classes.ts', 'communities/communityImport.ts', 'links/Share.tsx']) assert.match(source[f], /termsBody\(/, `${f} takes its terms from shareRules`);
  assert.deepEqual(having(/['"]\/workspace\/invites['"]/).filter((f) => f !== 'links/linkAccess.ts'), [], 'nobody else makes a link at the service');
  for (const f of having(/<TermsFold\b/)) assert.ok(['communities/CommunityRun.tsx', 'links/Share.tsx'].includes(f), f);
  ok('the places as listed; a link is made in five files, three of them with the rules of the dialog, one from a document, one is the maker itself');

  console.log('6. nobody is offered to give more than they have');
  await useLocale('en');
  const words = JSON.parse(await readFile(join(process.cwd(), 'src/locales/en/links.json'), 'utf8')).level;
  assert.deepEqual(['admin', 'write', 'read', null].map(m.levelsToGive), [['read', 'write', 'admin'], ['read', 'write'], ['read'], ['read']]);
  const offered = (myLevel) => {
    const html = m.renderToStaticMarkup(m.createElement(m.CommonRoleChoice, {
      roles: [], failed: null, areas: [{ areaId: 'A', name: 'Choir', myLevel, mayCertify: true }], many: true, picked: new Map([[m.NEW_ROLE, false]]), onPicked: () => undefined,
      draft: { name: 'x', areas: [{ areaId: 'A', capability: 'read' }] }, onDraft: () => undefined, busy: false
    }));
    return ['read', 'write', 'admin'].filter((l) => html.includes(`>${words[l].label}<`));
  };
  assert.deepEqual([offered('read'), offered('write'), offered('admin')], [['read'], ['read', 'write'], ['read', 'write', 'admin']], 'a new role from a link or a form');
  const chat = (capabilities, more = {}) => ({ kind: 'area', postingPolicy: 'members', members: [{ roleId: 'me', capabilities }, { roleId: 'other', capabilities: ['admin'] }], ...more });
  assert.deepEqual([chat(['read', 'certify']), chat(['write', 'certify']), chat(['admin']), chat(['admin'], { postingPolicy: 'writers' }), chat(['admin'], { kind: 'channel' })].map((c) => m.levelToAdd(c, (id) => id === 'me')),
    ['read', 'write', 'write', 'read', 'read'], 'into a conversation');
  assert.match(source['areas/AddRole.tsx'], /levelsToGive\(area\.myLevel\)/);
  assert.match(source['chat/ChatSettings.tsx'], /await addToChat\([^\n]*levelToAdd\(chat, /);
  assert.match(source['chat/AskSetup.tsx'], /levelsToGive\(ownArea\?\.myLevel \?\? null\)\.includes\('write'\) && <InviteePicker/);
  ok('whoever only lets people in is offered reading, in a new role, a role added here, a conversation and among those who answer');

  console.log('app-links-dialog-check: ok');
} finally {
  await rm(workspace, { recursive: true, force: true });
}
/* The app itself keeps something waiting (its conversations): done is done. */
process.exit(0);
