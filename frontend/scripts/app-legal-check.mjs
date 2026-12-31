/**
 * THE LEGAL PAGES AND THE DAY THEY HOLD:
 *   1. every page is exactly what `scripts/legal-pages.mjs` makes of LEGAL-TEXTS.md; no `{DATA}` is left, both languages are there, one
 *      `h1`, no heading level left out, no script, every link between the pages leads somewhere — and the check sees it when not;
 *   2. the versions of the terms (`src/app/agreement/terms.json`): one after the other, each after the first announced at least 14 days before;
 *   3. the words before writing are those of section F in all three languages;
 *   4. the texts and the app call the same things by the same name: the button and the reason of a report, the page about children.
 *
 *   node scripts/app-legal-check.mjs
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dayIn, legalPages, PAGES, PUBLIC, sectionOf, SOURCE, TERMS } from './legal-pages.mjs';

const lf = (s) => s.replace(/\r/g, '');
const source = lf(readFileSync(SOURCE, 'utf8'));
const terms = JSON.parse(readFileSync(TERMS, 'utf8'));
const REPORT_KEY = 'menu.report';
const ok = (what) => console.log(`  ok  ${what}`);

/** What is wrong with these pages (`path → HTML`)? */
function faults(pages, made) {
  const found = [];
  const ids = new Map([...pages].map(([path, html]) => [path, new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]))]));
  for (const [path, html] of pages) {
    const say = (what) => found.push(`${path}: ${what}`);
    if (made.has(path) && made.get(path) !== html) say('is not what the script makes (run "npm run app:legal")');
    if (/\{[A-Z]+\}/.test(html)) say('a placeholder is left');
    if (/<script|\son\w+=|javascript:/i.test(html)) say('a script');
    if (!/<html lang="pl">/.test(html) || !/lang="en"/.test(html) || !ids.get(path).has('english')) say('a language is missing');
    if (!/<title>[^<]+<\/title>/.test(html) || !/<meta name="description" content="[^"]{20,}"/.test(html) || !/name="viewport"/.test(html)) say('the head is not whole');
    const levels = [...html.matchAll(/<h([1-6])[ >]/g)].map((m) => Number(m[1]));
    if (levels.filter((l) => l === 1).length !== 1 || levels[0] !== 1) say('not one h1 at the beginning');
    if (levels.some((l, i) => i > 0 && l > levels[i - 1] + 1)) say('a heading level is left out');
    if (made.has(path) && (/<table>/.test(html) && !/<div class="scroll"[^>]*>\s*<table>/.test(html))) say('a table that cannot be moved sideways');
    for (const [, to] of html.matchAll(/href="([^"]+)"/g)) {
      if (/^(mailto:|tel:|https:\/\/|\/#)/.test(to)) continue;
      const m = /^(?:\/([a-z-]+)\/)?(?:#(.+))?$/.exec(to);
      if (m === null) { if (!existsSync(join(PUBLIC, to))) say(`the link ${to} leads nowhere`); continue; }
      const target = m[1] ?? path;
      if (!pages.has(target)) say(`the link ${to} leads nowhere`);
      else if (m[2] !== undefined && !ids.get(target).has(m[2])) say(`the link ${to} names a place that is not there`);
    }
    for (const other of PAGES) if (other.path !== path && !html.includes(`href="/${other.path}/`)) say(`no link to ${other.path}`);
  }
  return found;
}

console.log('1. the pages');
const made = legalPages();
const read = () => new Map(PAGES.map((p) => [p.path, lf(readFileSync(join(PUBLIC, p.path, 'index.html'), 'utf8'))]));
assert.deepEqual(faults(read(), made), []);
const from = terms.versions.at(-1).from;
for (const path of made.keys()) { assert.ok(made.get(path).includes(dayIn(from, 'pl')), path); assert.ok(made.get(path).includes(dayIn(from, 'en')), path); }
ok(`${PAGES.length} pages, in force from ${dayIn(from, 'en')}`);
const broken = [
  ['a word changed by hand', (p) => p.set('regulamin', p.get('regulamin').replace('<h1>', '<h1>X')), /is not what the script makes/],
  ['a placeholder', (p) => p.set('usun-konto', p.get('usun-konto').replace('</main>', '{DATE}</main>')), /placeholder/],
  ['a link that leads nowhere', (p) => p.set('usun-konto', p.get('usun-konto').replaceAll('/regulamin/', '/regulamn/')), /leads nowhere/],
  ['a script', (p) => p.set('usun-konto', p.get('usun-konto').replace('</main>', '<script>1</script></main>')), /a script/]
];
for (const [what, change, want] of broken) { const pages = read(); change(pages); assert.match(faults(pages, made).join('\n'), want, what); }
assert.throws(() => legalPages(source.replace('### D.2 English', '### D.2x')), /section D\.2 is missing/);
assert.throws(() => legalPages(source.replace('## 3. Czego nie wolno', '#### 3. Czego nie wolno')), /not known|wrong place|markup/);
assert.throws(() => legalPages(source.replace('| Dane | Po co |', '| Dane |')), /table that is not whole/);
assert.ok(legalPages(source.replace('## 7. Reklamacje', '## 7. Skargi\n\nNowe **zdanie** o [czymś](/regulamin/).')).get('regulamin').includes('Nowe <strong>zdanie</strong> o <a href="/regulamin/">czymś</a>.'), 'changed words come through');
ok('a changed page, a placeholder, a wrong link, a script, a missing half and a broken table are seen');
/* What the script refuses, in a paragraph, in a point of a list and in a table; and what looks like it and is all right. */
const put = (words) => legalPages(source.replace('## 7. Reklamacje', () => `## 7. Reklamacje\n\n${words}\n`)).get('regulamin');
const slips = {
  'a gap left open': '@@PL-MEMBERS@@', 'a foreign placeholder': 'Od {OTHER}.', 'the placeholder of the other language': 'Od {DATE}.', 'a tag': 'To jest <b>ważne</b>.', 'an address in angle brackets': '<https://recreatio.pl/>',
  'underscores': 'To jest _ważne_.', 'two underscores': 'To __ważne__ słowo.', 'struck text': '~~stare~~', 'a picture': '![Logo](/logo.svg)', 'a backslash': 'Tak \\* nie.', 'an entity': 'a&nbsp;b',
  'a mistyped mail address': 'Napisz na kontakt@recreatio.p.', 'another mail address': 'Napisz na kontakt@recreati0.pl', 'a mistyped address behind a link': '[napisz](mailto:kontakt@recreati.pl)', 'a gap in a link': '[tu](/@@X@@/)'
};
for (const [what, words] of Object.entries(slips)) {
  for (const shape of [words, `- ${words}`, `| A | B |\n| --- | --- |\n| x | ${words} |`]) assert.throws(() => put(shape), /^Error: legal pages: /, `${what}: ${shape}`);
}
for (const [what, words] of [['1)', '1) pierwszy'], ['1) below a line', 'Słowa:\n1) pierwszy'], ['* as a point', '* punkt'], ['a quotation', '> słowa'], ['a point that goes on without an indent', '- pierwszy punkt\nidzie dalej'], ['a point that goes on with one', '- pierwszy punkt\n  idzie dalej'], ['a line of ===', 'Tytuł\n==='], ['code', '`kod`'], ['an uneven **', 'a **b']]) {
  assert.throws(() => put(words), /^Error: legal pages: /, what);
}
assert.ok(put('Napisz: kontakt@recreatio.pl. Albo [tu](mailto:kontakt@recreatio.pl?subject=Ochrona_dzieci_w_sieci). [Strona](https://example.org/a_b_c). Plik nazwa_pliku_x, §5 & 6.\n\n1. raz\n2. dwa').includes('<ol>'), 'what is right comes through');
ok(`${Object.keys(slips).length + 9} slips of the pen stop the script`);

console.log('2. the versions of the terms');
/** What is wrong with this list of versions? */
export function versionFaults(versions) {
  const day = /^\d{4}-\d{2}-\d{2}$/, found = [];
  if (versions.length === 0) found.push('no version');
  versions.forEach((v, i) => {
    if (v.version !== i + 1) found.push(`version ${v.version} stands in place ${i + 1}`);
    if (!day.test(v.from) || Number.isNaN(Date.parse(v.from))) found.push(`version ${v.version}: the day`);
    if (i === 0) return;
    if (v.from <= versions[i - 1].from) found.push(`version ${v.version} holds before the one before it`);
    if (!day.test(v.announced ?? '') || Date.parse(v.from) - Date.parse(v.announced) < 14 * 86_400_000) found.push(`version ${v.version} is not announced 14 days before`);
  });
  return found;
}
assert.deepEqual(versionFaults(terms.versions), []);
const two = (more) => [{ version: 1, from: '2027-01-01' }, { version: 2, from: '2027-09-01', announced: '2027-08-10', ...more }];
assert.deepEqual(versionFaults(two({})), []);
assert.equal(versionFaults(two({ announced: '2027-08-25' })).length, 1);
assert.equal(versionFaults(two({ announced: undefined })).length, 1);
assert.equal(versionFaults(two({ from: '2026-12-01', announced: '2026-11-01' })).length, 1);
assert.equal(versionFaults(two({ version: 3 })).length > 0, true);
ok('one after the other; a change is announced at least 14 days before');

console.log('3. the words before writing');
const rows = [...source.slice(source.indexOf('\n## F.')).matchAll(/^\| (Polski|Deutsch|English) \| (.+?) \| (.+?) \|$/gm)];
assert.equal(rows.length, 3, 'section F names three languages');
for (const [, name, text, button] of rows) {
  const lang = { Polski: 'pl', Deutsch: 'de', English: 'en' }[name];
  const words = JSON.parse(readFileSync(new URL(`../src/locales/${lang}/legal.json`, import.meta.url), 'utf8'));
  const report = JSON.parse(readFileSync(new URL(`../src/locales/${lang}/chat.json`, import.meta.url), 'utf8'));
  const { title, body, accept } = words.agree;
  const flat = text.replace(/\*\*/g, '').replace(/\[([^\]]+)\]\(\/(\w+)\/\)/g, (_, t, to) => `<${to === 'regulamin' ? 'terms' : 'privacy'}>${t}</${to === 'regulamin' ? 'terms' : 'privacy'}>`);
  assert.equal(`${title} ${body}`, flat, `${lang}: the text of section F`);
  assert.equal(accept, button, `${lang}: the button`);
  assert.ok(body.includes(reportWord(report)), `${lang}: the name of the button "${reportWord(report)}"`);
}
/** The label of the button beside a message (`chat/ChatLog.tsx`). */
function reportWord(chat) { return REPORT_KEY.split('.').reduce((o, k) => o?.[k], chat); }
ok('the same text and button in three languages, and it names the button "Report" as it is called');

console.log('4. the same names');
const ofChildren = made.get('ochrona-dzieci');
const NAMES = { pl: ['Ochrona dzieci', '„', '”'], en: ['Protection of children', '"', '"'], de: ['Schutz von Kindern', '„', '“'] };
for (const [lang, [name, open, close]] of Object.entries(NAMES)) {
  const words = (file) => JSON.parse(readFileSync(new URL(`../src/locales/${lang}/${file}.json`, import.meta.url), 'utf8'));
  const { person, reason } = words('reports');
  assert.equal(words('legal').links.children, name, `${lang}: the link`);
  assert.equal(/<children>(.+?)<\/children>/.exec(person.aboutOperator)?.[1], name, `${lang}: the page as the report window names and links it`);
  if (lang === 'de') continue; /* the pages are in Polish and English */
  assert.match(ofChildren, new RegExp(`<h[12][^>]*>${name}`), `${lang}: the title of the page`);
  const said = ofChildren.replaceAll('&quot;', '"');
  assert.ok(said.includes(`${open}${reason.danger.label}${close}`), `${lang}: the reason "${reason.danger.label}"`);
  assert.ok(said.includes(`<strong>${reportWord(words('chat'))}</strong>`), `${lang}: the button "${reportWord(words('chat'))}"`);
}
ok('the button, the reason "A child may be in danger" and the page about children are called the same in the texts and in the app');
