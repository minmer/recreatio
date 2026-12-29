/**
 * 2026-12-26 — THE MENU OF A KNOWLEDGE BASE (documentation/COGITA-ORDER.md §2, A1, A2, B6; `cogita/menu.ts`, `cogita/parts.ts`).
 *
 * Without a browser (pure: `menu.ts`, `parts.ts`, the three `cogitaMenu.json`):
 *   M1 the tables A1 and A2 of the order as data: address and who looks → the page it opens, the side, the lit entry, the line of "Set up"
 *   M2 every word of the addresses (`KNOWLEDGE`, `LEARN`) leads to one entry, or stands below in "no entry"
 *   M3 who sees what: exactly the table of §2 — learner, teacher, author; a base of facts; nobody sees another person's entries
 *   M4 the phone: three entries, never more; what does not stand in the bar stands under "More", nothing twice and nothing lost
 *   M5 every word of the menu exists in English, German and Polish, and no word is left over
 *   M6 "Older" is empty in a base that has nothing old
 *   M7 the lessons: the first entry of teacher mode, and what a page that is not built yet (`BUILT`) would do
 *   M8 the pages: every word that opens a page has its line in `CogitaHome.tsx`
 * In a browser (headless Edge/Chrome, `harness/cdp.mjs`; the harness `harness/cogitaMenu.tsx`: the real page of a base in memory):
 *   B1 a reader, a teacher, an author see the table of §2 at 390 and 1280 px (light and dark: pictures with a shots folder)
 *   B2 nothing scrolls sideways at 320, 390, 768 and 1280 px in the three languages; every entry is 44 px high on the phone
 *   B3 every address of A1 and A2 opens its page, with its entry lit
 *   B4 "More": the rest of the bar, teacher mode, what is rarely needed, "Older"; teacher mode on → its entries come; the keyboard reaches all
 *   B5 which story is for whom (`story/storyMode.ts`): a learner of a base told only with a teacher gets no "Stories" and no "Flows"; a teacher does
 *
 *   node scripts/app-cogita-menu-check.mjs [shots-dir]      (NO_BROWSER=1: only the pure part)
 */
import { build } from 'esbuild';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const FE = join(HERE, '..');
const APP = join(FE, 'src/app/').split(sep).join('/');
const SHOTS = process.argv[2] ?? null;
if (SHOTS !== null) await mkdir(SHOTS, { recursive: true });
const work = await mkdtemp(join(tmpdir(), 'cogita-menu-'));

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

await writeFile(join(work, 'entry.ts'), `export * as MENU from '${APP}cogita/menu.ts'; export * as PARTS from '${APP}cogita/parts.ts';`);
await build({ entryPoints: [join(work, 'entry.ts')], outfile: join(work, 'bundle.mjs'), bundle: true, format: 'esm', platform: 'node', logLevel: 'error' });
const { MENU: M, PARTS } = await import(pathToFileURL(join(work, 'bundle.mjs')).href);

/* -- Who looks ----------------------------------------------------------------------------------- */

const NOTHING = { writes: false, leads: false, teaching: false, world: false, rewards: false, stories: 0, labs: 0, flows: 0, classSessions: 0, landscapes: 0, templates: 0, oldEntries: 0, openForMe: 0, groups: 0, boards: 0 };
const WORLD = { ...NOTHING, world: true, stories: 2, labs: 1, rewards: true };
const FACTS = { ...NOTHING, flows: 1 };
/** Somebody who only reads, a teacher who may not write, an author, an author who teaches — each in a world and in a base of facts. */
const who = (base) => ({
  reader: base,
  teacher: { ...base, leads: true, teaching: true },
  author: { ...base, writes: true },
  both: { ...base, writes: true, leads: true, teaching: true }
});
const W = who(WORLD);
const F = who(FACTS);
const OLD = { ...WORLD, classSessions: 1, landscapes: 1 };

/** Every address of the two tables — opened again in the browser (B3). */
const ADDRESSES = [];

/* ══ M1 — the tables A1 and A2 ══ */
{
  /** What an address opens for somebody: `page · side · lit entry` (and the line of "Set up"). */
  const opens = (part, address, f) => {
    const { part: at, tail } = PARTS.cogitaTrail(address === '' ? [] : address.split('/'), part);
    const place = M.placeOf(at, tail, f);
    const line = place.entry?.id === 'setup' ? M.setUpLineOf(place.trail) : null;
    return [place.trail.join('/'), place.side, place.entry?.id ?? '—', ...(line === null ? [] : [line.key])].join(' · ');
  };
  const table = (part, rows) => { for (const [address, person, f, want] of rows) if (ADDRESSES.push(`${part}/${address}`) > 0) check(`${part}/<base>/${address === '' ? '(nothing)' : address} — ${person}`, opens(part, address, f), want); };
  table('knowledge', [
    ['', 'author', W.author, 'wpisy · write · entries'],
    ['', 'reader', W.reader, 'wpisy · learn · lookUp'],
    ['wpisy', 'author', W.author, 'wpisy · write · entries'],
    ['wpisy/e1', 'author', W.author, 'wpisy/e1 · write · entries'],
    ['wpisy/e1', 'reader', W.reader, 'wpisy/e1 · learn · lookUp'],
    ['wpisy/widok/v1', 'reader', F.reader, 'wpisy/widok/v1 · learn · lookUp'],
    ['dodaj', 'author', W.author, 'dodaj · write · entries'],
    ['dodaj/f1', 'author', W.author, 'dodaj/f1 · write · entries'],
    ['dodaj/nowy/k1', 'author', W.author, 'dodaj/nowy/k1 · write · entries'],
    ['dodaj', 'reader', W.reader, 'wpisy · learn · lookUp'],
    ['schematy', 'author', W.author, 'schematy · write · setup'],
    ['schematy/rodzaje', 'author', W.author, 'schematy/rodzaje · write · setup · kinds'],
    ['schematy/rodzaje/k1', 'author', W.author, 'schematy/rodzaje/k1 · write · setup · kinds'],
    ['schematy/dodawanie/f1', 'author', W.author, 'schematy/dodawanie/f1 · write · setup · forms'],
    ['schematy/wyswietlanie/v1', 'author', W.author, 'schematy/wyswietlanie/v1 · write · setup · views'],
    ['schematy/rodzaje', 'reader', W.reader, 'wpisy · learn · lookUp'],
    ['ustawienia', 'author', W.author, 'ustawienia · write · setup · settings'],
    ['json', 'author', W.author, 'json · write · import'],
    ['do-zrobienia', 'author', W.author, 'do-zrobienia · write · import'],
    ['propozycje', 'author', W.author, 'propozycje · write · suggestions'],
    ['zaproponuj', 'reader', W.reader, 'zaproponuj · learn · suggest'],
    ['zaproponuj', 'author', W.author, 'zaproponuj · write · —'],
    ['wejscia', 'author', W.author, 'wejscia · write · setup · anchors'],
    ['wejscia/a1', 'author', W.author, 'wejscia/a1 · write · setup · anchors'],
    ['stare', 'author with old entries', { ...W.author, oldEntries: 3 }, 'stare · write · oldEntries'],
    ['stare', 'author without old entries', W.author, 'stare · write · —'],
    ['schemat', 'author (old link)', W.author, 'schematy/rodzaje · write · setup · kinds'],
    ['schemat/formularz/f1', 'author (old link)', W.author, 'schematy/dodawanie/f1 · write · setup · forms'],
    ['wpisy/dodaj/f1', 'author (old link)', W.author, 'dodaj/f1 · write · entries'],
    ['wpisy/nowy/k1', 'author (old link)', W.author, 'dodaj/nowy/k1 · write · entries'],
    ['nonsense', 'author', W.author, 'wpisy · write · entries']
  ]);
  table('learn', [
    ['', 'reader, world', W.reader, 'swiat · learn · world'],
    ['', 'author, world', W.author, 'swiat · learn · world'],
    ['', 'reader, facts', F.reader, 'nauka · learn · reviews'],
    ['', 'author, facts', F.author, 'nauka · learn · reviews'],
    ['swiat', 'reader', W.reader, 'swiat · learn · world'],
    ['swiat/v1', 'reader', W.reader, 'swiat/v1 · learn · world'],
    ['swiat/v1/wieza/t1', 'teacher', W.teacher, 'swiat/v1/wieza/t1 · learn · world'],
    ['swiat', 'reader, facts (no entry, the page opens)', F.reader, 'swiat · learn · —'],
    ['odcinki', 'reader', W.reader, 'odcinki · learn · stories'],
    ['odcinki/s1', 'reader', W.reader, 'odcinki/s1 · learn · stories'],
    ['odcinki/s1/powtorka', 'reader', W.reader, 'odcinki/s1/powtorka · learn · stories'],
    ['odcinki/s1/edytuj', 'author', W.author, 'odcinki/s1/edytuj · learn · stories'],
    ['odcinki', 'reader, no stories yet', { ...W.reader, stories: 0 }, 'odcinki · learn · —'],
    ['arkusze', 'reader', W.reader, 'arkusze · learn · labs'],
    ['arkusze/l1', 'reader', W.reader, 'arkusze/l1 · learn · labs'],
    ['arkusze/l1/druk/klucz', 'teacher', W.teacher, 'arkusze/l1/druk/klucz · learn · labs'],
    ['arkusze/nowy', 'author, none yet', { ...W.author, labs: 0 }, 'arkusze/nowy · learn · labs'],
    ['nauka', 'reader', W.reader, 'nauka · learn · reviews'],
    ['nauka/r1', 'reader', W.reader, 'nauka/r1 · learn · reviews'],
    ['powtorki', 'author', W.author, 'powtorki · write · setup · plans'],
    ['powtorki/r1', 'author', W.author, 'powtorki/r1 · write · setup · plans'],
    ['powtorki', 'reader', W.reader, 'swiat · learn · world'],
    ['postepy/ja', 'reader', W.reader, 'postepy/ja · learn · progress'],
    ['postepy/ja', 'author', W.author, 'postepy/ja · learn · progress'],
    ['postepy', 'reader', W.reader, 'postepy · learn · progress'],
    ['postepy', 'teacher', W.teacher, 'postepy · learn · classes'],
    ['postepy/a1', 'author who teaches', W.both, 'postepy/a1 · learn · classes'],
    ['postepy/a1/osoba/p1', 'teacher', W.teacher, 'postepy/a1/osoba/p1 · learn · classes'],
    ['nagrody', 'reader', W.reader, 'nagrody · learn · progress'],
    ['nagrody', 'author', W.author, 'nagrody · learn · progress'],
    ['nagrody/odznaki', 'author', W.author, 'nagrody/odznaki · learn · progress'],
    ['nagrody/zasady', 'author', W.author, 'nagrody/zasady · write · setup · rewards'],
    ['nagrody/zasady/d1', 'author', W.author, 'nagrody/zasady/d1 · write · setup · rewards'],
    ['nagrody/d1', 'author (old link to the rules)', W.author, 'nagrody/d1 · write · setup · rewards'],
    ['nagrody/d1', 'reader', W.reader, 'nagrody/d1 · learn · progress'],
    ['lekcje', 'teacher', W.teacher, 'lekcje · learn · lessons'],
    ['lekcje/s1', 'author who teaches', W.both, 'lekcje/s1 · learn · lessons'],
    ['lekcje/s1/p1', 'teacher', W.teacher, 'lekcje/s1/p1 · learn · lessons'],
    ['lekcje', 'may lead, teacher mode off', { ...W.reader, leads: true }, 'lekcje · learn · —'],
    ['lekcje', 'reader', W.reader, 'swiat · learn · world'],
    ['klasy', 'teacher', W.teacher, 'klasy · learn · classes'],
    ['klasy/c1', 'teacher', W.teacher, 'klasy/c1 · learn · classes'],
    ['klasy/c1/swiat', 'teacher', W.teacher, 'klasy/c1/swiat · learn · classes'],
    ['klasy/c1/plan/p1', 'teacher', W.teacher, 'klasy/c1/plan/p1 · learn · classes'],
    ['klasy/c1/jednostki', 'teacher', W.teacher, 'klasy/c1/jednostki · learn · classes'],
    ['klasy', 'may lead, teacher mode off', { ...W.reader, leads: true }, 'klasy · learn · —'],
    ['klasy', 'reader', W.reader, 'swiat · learn · world'],
    ['sesje', 'teacher', W.teacher, 'sesje · learn · live'],
    ['sesje/s1/ekran', 'teacher', W.teacher, 'sesje/s1/ekran · learn · live'],
    ['sesje/klasa/c1', 'author who teaches', W.both, 'sesje/klasa/c1 · learn · live'],
    ['sesje/s1', 'reader, something is open', { ...W.reader, openForMe: 1 }, 'sesje/s1 · learn · fromClass'],
    ['sesje/s1', 'reader, nothing open (the page opens)', W.reader, 'sesje/s1 · learn · —'],
    ['zawody', 'teacher', W.teacher, 'zawody · learn · live'],
    ['zawody/z1/ekran', 'teacher', W.teacher, 'zawody/z1/ekran · learn · live'],
    ['zawody/z1', 'reader, something is open', { ...W.reader, openForMe: 1 }, 'zawody/z1 · learn · fromClass'],
    ['przebiegi', 'reader, facts', F.reader, 'przebiegi · learn · flows'],
    ['przebiegi/f1', 'author, facts', F.author, 'przebiegi/f1 · learn · flows'],
    ['przebiegi', 'author, world', W.author, 'przebiegi · write · setup · flows'],
    ['przebiegi/f1/graj', 'author, world', W.author, 'przebiegi/f1/graj · write · setup · flows'],
    ['przebiegi/f1/graj', 'reader, world (the page opens)', W.reader, 'przebiegi/f1/graj · learn · —'],
    ['sciezka', 'reader, facts', F.reader, 'sciezka · learn · order'],
    ['sciezka', 'reader, world (no entry)', W.reader, 'sciezka · learn · —'],
    ['mapa', 'reader, facts', F.reader, 'mapa · learn · oldMap'],
    ['mapa', 'reader, world with an old landscape', OLD, 'mapa · learn · oldMap'],
    ['mapa', 'reader, world without one', W.reader, 'mapa · learn · —'],
    ['karty', 'author, facts', F.author, 'karty · write · setup · templates'],
    ['karty/t1', 'author, world', W.author, 'karty/t1 · write · setup · templates'],
    ['grafiki/g1', 'author', W.author, 'grafiki/g1 · write · setup · graphics'],
    ['przeglad', 'author', W.author, 'przeglad · write · import'],
    ['przeglad', 'reader', W.reader, 'swiat · learn · world'],
    ['zajecia', 'reader, some exist', OLD, 'zajecia · learn · classSessions'],
    ['zajecia/z1/sam', 'reader, none (the page opens)', W.reader, 'zajecia/z1/sam · learn · —'],
    ['ustawienia', 'author', W.author, 'ustawienia · write · setup · settings'],
    ['swiaty/g1', 'reader, in a group of worlds', { ...W.reader, groups: 1 }, 'swiaty/g1 · learn · worlds'],
    ['swiaty', 'reader, in no group (the page opens)', W.reader, 'swiaty · learn · —'],
    ['ustawienia', 'reader', W.reader, 'swiat · learn · world'],
    ['nonsense', 'reader', F.reader, 'nauka · learn · reviews']
  ]);
  /* A page of a class, opened by somebody who only reads: first it is asked whether they may lead. */
  check('asked before it opens: only pages nobody but a teacher has', ['klasy', 'lekcje', 'sesje', 'zawody', 'postepy', 'swiat', 'wpisy', 'json'].filter((w) => M.asksLeads([w])), ['klasy', 'lekcje']);
}

/* ══ M2 — every word of the addresses ══ */
{
  /** Words without an entry of their own: `schemat` is read as `schematy` (`cogitaTrail`). */
  const NO_ENTRY = ['schemat'];
  const covers = (e) => [e.slug, ...e.covers.map((c) => (typeof c === 'string' ? c : c[0]))].map((s) => s.split('/')[0]);
  const words = [...PARTS.KNOWLEDGE, ...PARTS.LEARN];
  check('no address without an entry (but the ones named)', words.filter((w) => !M.MENU.some((e) => covers(e).includes(w))), NO_ENTRY);
  check('no entry with a word that is not an address', [...new Set(M.MENU.flatMap(covers))].filter((w) => PARTS.partOfTab(w) === null), []);
  /* For one person in one base never two entries: the same address would light either. */
  const people = [...Object.values(W), ...Object.values(F), { ...OLD, openForMe: 2 }, ...Object.values(who({ ...OLD, oldEntries: 1, templates: 1, openForMe: 1 }))];
  const entriesOf = (f) => ['learn', 'write'].filter((s) => s === 'learn' || f.writes).flatMap((s) => { const m = M.menuOf(s, f); return [...m.bar, ...m.more, ...m.older]; });
  const slugsOf = (f) => entriesOf(f).map((e) => e.slug);
  check('no address stands twice in a menu', people.map(slugsOf).filter((s) => new Set(s).size !== s.length), []);
  check('every entry shown is lit on its own page', people.flatMap((f) => slugsOf(f).filter((s) => M.entryOf(s.split('/'), f)?.slug !== s)), []);
  check('every tab is lit on its own page', people.flatMap((f) => entriesOf(f).flatMap((e) => (M.tabsOf(e, [e.slug], f)?.tabs ?? []).filter((x) => { const at = x.slug.split('/'); return M.entryOf(at, f)?.id !== e.id || M.tabsOf(e, at, f).on !== x.slug; }).map((x) => x.slug))), []);
  check('every line of "Set up" lights "Set up" and is its own page', M.SET_UP.filter((x) => { const at = x.slug.split('/'); return [W.author, F.author].some((f) => (x.when?.(f) ?? true) && (M.entryOf(at, f)?.id !== 'setup' || M.setUpLineOf(at)?.key !== x.key)); }).map((x) => x.key), []);
}

/* ══ M3 — who sees what ══ */
{
  const sees = (side, f) => { const m = M.menuOf(side, f); return [m.bar, m.more, m.older].map((xs) => xs.map((e) => e.id).join(' ')); };
  const table = [
    ['learner, world', 'learn', W.reader, ['world stories labs reviews progress', 'lookUp suggest', '']],
    ['learner, world without stories and laboratories', 'learn', { ...WORLD, stories: 0, labs: 0 }, ['world reviews progress', 'lookUp suggest', '']],
    ['learner, something of the class is open', 'learn', { ...WORLD, openForMe: 1 }, ['world stories labs reviews progress', 'lookUp suggest fromClass', '']],
    ['learner, a world of a group', 'learn', { ...WORLD, groups: 1 }, ['world stories labs reviews progress worlds', 'lookUp suggest', '']],
    ['learner, facts', 'learn', F.reader, ['reviews progress order flows oldMap', 'lookUp suggest', '']],
    ['learner, facts without flows', 'learn', NOTHING, ['reviews progress order oldMap', 'lookUp suggest', '']],
    ['learner has one menu, also on the address of the entries', 'write', W.reader, ['world stories labs reviews progress', 'lookUp suggest', '']],
    ['teacher', 'learn', W.teacher, ['world stories labs reviews progress lessons classes live', 'lookUp suggest', '']],
    ['may lead, teacher mode off: as a learner', 'learn', { ...WORLD, leads: true }, ['world stories labs reviews progress', 'lookUp suggest', '']],
    ['author, side Learn', 'learn', W.author, ['world stories labs reviews progress', '', '']],
    ['author, side Write', 'write', W.author, ['entries import suggestions setup', '', '']],
    ['author who teaches, side Learn', 'learn', W.both, ['world stories labs reviews progress lessons classes live', '', '']],
    ['author who teaches, side Write', 'write', W.both, ['entries import suggestions setup', '', '']],
    ['author, facts', 'learn', F.author, ['reviews labs progress order flows oldMap', '', '']],
    ['learner, a base with boards', 'learn', { ...WORLD, boards: 2 }, ['world stories labs reviews progress boards', 'lookUp suggest', '']],
    ['author, a base with boards', 'write', { ...W.author, boards: 2 }, ['entries import boards suggestions setup', '', '']],
    ['author, a base with boards, side Learn', 'learn', { ...W.author, boards: 2 }, ['world stories labs reviews progress', '', '']]
  ];
  for (const [name, side, f, want] of table) check(`${name}: bar · more · older`, sees(side, f), want);
  /* Never another person's entries — in every mixture of facts. */
  const keys = ['writes', 'leads', 'world', 'rewards'];
  const all = [];
  for (let n = 0; n < 2 ** keys.length; n += 1) for (const count of [0, 1]) {
    const f = { ...NOTHING, ...Object.fromEntries(keys.map((k, i) => [k, (n >> i) % 2 === 1])), stories: count, labs: count, flows: count, classSessions: count, landscapes: count, templates: count, oldEntries: count, openForMe: count, groups: count, boards: count };
    all.push(f); if (f.leads) all.push({ ...f, teaching: true });
  }
  const shown = (f) => ['learn', 'write'].flatMap((s) => { const m = M.menuOf(s, f); return [...m.bar, ...m.more, ...m.older]; });
  check('no author\'s entry for somebody who only reads', all.filter((f) => !f.writes && shown(f).some((e) => e.who === 'author')), []);
  check('no teacher\'s entry without teacher mode', all.filter((f) => !f.teaching && shown(f).some((e) => e.who === 'teacher')), []);
  check('Order of learning, Flows and the old map never in the bar of a world', all.filter((f) => f.world && M.menuOf('learn', f).bar.some((e) => ['order', 'flows', 'oldMap'].includes(e.id))), []);
  check('the first page: the world where there are towers, else the reviews', all.filter((f) => M.menuOf('learn', f).first !== (f.world ? 'swiat' : 'nauka') || M.menuOf('learn', f).bar[0].slug !== (f.world ? 'swiat' : 'nauka')), []);

  /* ══ M4 — the phone ══ */
  const three = (side, f) => M.standing(M.menuOf(side, f), f, 3).shown.map((e) => e.id).join(' ');
  check('the three of the phone: learner, learner of facts, teacher, author', [three('learn', W.reader), three('learn', F.reader), three('learn', W.teacher), three('write', W.author)], ['world stories reviews', 'reviews progress flows', 'world lessons classes', 'entries import setup']);
  check('nothing there: the next one comes in', [three('learn', { ...WORLD, stories: 0 }), three('learn', { ...NOTHING }), three('learn', { ...WORLD, groups: 2 })], ['world reviews progress', 'reviews progress order', 'world stories reviews']);
  check('never more than three, nothing twice, nothing lost — for any width', all.flatMap((f) => ['learn', 'write'].flatMap((s) => {
    const m = M.menuOf(s, f);
    return [1, 2, 3, 5, 20].filter((n) => { const { shown: a, rest: b } = M.standing(m, f, n); return a.length > n || a.length + b.length !== m.bar.length || new Set([...a, ...b]).size !== m.bar.length || a.some((e, i) => i > 0 && m.bar.indexOf(e) < m.bar.indexOf(a[i - 1])); });
  })), []);

  /* ══ M6 — "Older" ══ */
  const nothingOld = (f) => ({ ...f, classSessions: 0, landscapes: 0, oldEntries: 0 });
  check('"Older" is empty where nothing is old', all.filter((f) => ['learn', 'write'].some((s) => M.menuOf(s, nothingOld(f)).older.length > 0)), []);
  check('"Older" holds what a world still has', [sees('learn', OLD)[2], sees('write', { ...OLD, writes: true, oldEntries: 2 })[2]], ['classSessions oldMap', 'oldEntries']);

  /* ══ M7 — the lessons ══ */
  check('Lessons: before Classes, on the phone, and its address opens', [M.BUILT.lessons, sees('learn', W.teacher)[0], three('learn', W.teacher), M.placeOf('learn', ['lekcje', 's1'], W.teacher).entry?.id, M.placeOf('learn', ['lekcje'], W.reader).trail], [true, 'world stories labs reviews progress lessons classes live', 'world lessons classes', 'lessons', ['swiat']]);
  M.BUILT.lessons = false;
  check('a page that is not built has no entry, and its word leads to the first page', [sees('learn', W.teacher)[0], M.placeOf('learn', ['lekcje', 's1'], W.teacher).trail], ['world stories labs reviews progress classes live', ['swiat']]);
  M.BUILT.lessons = true;
}

/* ══ M5 — the words ══ */
{
  const read = async (lang) => JSON.parse(await readFile(join(FE, 'src/locales', lang, 'cogitaMenu.json'), 'utf8'));
  const wanted = {
    menu: [...new Set(M.MENU.map((e) => e.name ?? e.id))].sort(),
    tabs: [...new Set(M.MENU.flatMap((e) => (e.tabs ?? []).map((x) => x.key)))].sort(),
    setup: M.SET_UP.flatMap((x) => [x.key, `${x.key}Says`]).sort()
  };
  for (const lang of ['en', 'de', 'pl']) {
    const words = await read(lang);
    check(`the words of the menu in ${lang}: all there, none left over`, Object.fromEntries(Object.keys(wanted).map((k) => [k, Object.keys(words[k]).sort()])), wanted);
    const flat = [...Object.values(words.menu), ...Object.values(words.tabs)];
    check(`${lang}: short enough for a bar (at most 24 letters), none empty`, flat.filter((x) => x.trim() === '' || x.length > 24), []);
    /* Two entries of one side with one name could not be told apart. */
    check(`${lang}: no two entries of a menu with the same name`, [W.reader, W.both, F.reader, OLD].flatMap((f) => ['learn', 'write'].filter((s) => { const m = M.menuOf(s, f); const names = [...m.bar, ...m.more, ...m.older].map((e) => words.menu[e.name ?? e.id]); return new Set(names).size !== names.length; })), []);
  }
}

/* ══ M8 — the pages ══ */
{
  const home = await readFile(join(FE, 'src/app/cogita/CogitaHome.tsx'), 'utf8');
  const drawn = new Set([...home.matchAll(/tab === '([^']+)'/g)].map((m) => m[1]));
  const words = [...PARTS.KNOWLEDGE, ...PARTS.LEARN].filter((w) => w !== 'schemat');
  check('every word has its page in CogitaHome.tsx', words.filter((w) => !drawn.has(w)), []);
}

/* ══ In a browser ══ */
if (process.env.NO_BROWSER === '1') console.log('SKIP the browser part (NO_BROWSER=1)');
else {
  const { buildPage } = await import('./harness/build.mjs');
  const { launch } = await import('./harness/cdp.mjs');
  const { dirname: dirOf } = await import('node:path');
  const BASE_ID = '7a3e0c1d-2b4f-4c5a-8d6e-000000000b01';
  const out = join(work, 'page');
  await mkdir(out, { recursive: true });
  /* The world comes from the fixture (as in app-learn-here-check); the learner keeps their answers on the device. */
  await writeFile(join(out, 'wmInputStub.ts'), `export { placeKindsOf } from '${APP}cogita/worldmap/wmInput.ts';\nexport const worldInputOf = () => (globalThis as any).__wmInput;\n`);
  const page = await buildPage(out, 'cogitaMenu', join(HERE, 'harness/cogitaMenu.tsx'), {
    body: 'margin:0;padding:12px 16px;font-family:var(--wk-font)',
    pre: `try{localStorage.clear();sessionStorage.clear();if(new URLSearchParams(location.search).get("teach")==="1")localStorage.setItem("recreatio:cogita:teach:${BASE_ID}","lead");}catch(e){}window.__wmGlSoftware=true;`,
    setup: (b) => {
      b.onResolve({ filter: /^\.\/wmInput$/ }, (a) => (/mapCore\.ts$/.test(a.importer) ? { path: join(out, 'wmInputStub.ts') } : undefined));
      b.onLoad({ filter: /[\\/]cogita[\\/]holders\.ts$/ }, async (a) => {
        const src = await readFile(a.path, 'utf8'), head = 'export function holderOfMe(me: Me, roleId?: string | null): Holder {';
        if (!src.includes(head)) throw new Error('harness: holders.ts no longer has ' + head);
        return { contents: src.replace(head, () => `${head}\n  if (me !== null) return { kind: 'local', id: 'harness' };`), loader: 'ts', resolveDir: dirOf(a.path) };
      });
    }
  });
  const b = await launch({ page });
  const open = async (query, address, w, h) => {
    const [part, ...rest] = address.split('/');
    await b.size(w, h, w < 700);
    const { part: at, tail } = PARTS.cogitaTrail(rest, part);
    await b.send('Page.navigate', { url: 'about:blank' });
    await b.send('Page.navigate', { url: `${pathToFileURL(page).href}?${query}#/workspace/${[at, BASE_ID, ...tail].join('/')}` });
    await b.until(`document.querySelector('.cg-parttabs a, .cg-parttabs button') !== null || document.getElementById('err') !== null`, 15000);
    await b.sleep(250);
  };
  /** The bar as it stands: its entries, the lit one, whether anything is wider than the page or its bar. */
  const BAR = `(() => { const nav = document.querySelector('.cg-parttabs'); if (nav === null) return { err: document.getElementById('err')?.textContent?.slice(0, 300) ?? 'no bar' };
    const more = nav.querySelector('.cg-subtabs-more'); const lit = nav.querySelector('a.is-on');
    return { side: nav.dataset.menuSide, bar: [...nav.querySelectorAll('[data-menu]')].map((a) => a.dataset.menu).join(' '), lit: lit?.dataset.menu ?? (more?.classList.contains('is-on') ? 'more: ' + more.textContent.trim() : ''),
      more: more !== null, other: nav.querySelector('[data-menu-other]') !== null, tabs: [...document.querySelectorAll('[data-menu-tab]')].map((a) => (a.classList.contains('is-on') ? '*' : '') + a.dataset.menuTab).join(' '),
      sideways: [document.documentElement.scrollWidth > innerWidth + 1 ? 'page' : '', nav.scrollWidth > nav.clientWidth + 1 ? 'bar' : '', [...document.querySelectorAll('.cg-placetabs')].some((n) => n.scrollWidth > n.clientWidth + 1) ? 'tabs' : ''].join(''),
      low: [...document.querySelectorAll('.cg-parttabs a, .cg-parttabs button, .cg-placetabs a')].filter((x) => x.getBoundingClientRect().height < 43.5).length, page: document.querySelector('[data-cogita-page]')?.dataset.cogitaPage }; })()`;
  const MORE = `(async () => { document.querySelector('.cg-subtabs-more')?.click(); await new Promise((r) => setTimeout(r, 350)); })()`;
  const MORE_NOW = `[...document.querySelectorAll('.ch-pop [role^="menuitem"], .ch-pop .ch-pop-head, .ch-pop hr')].map((x) => x.tagName === 'HR' ? '—' : x.classList.contains('ch-pop-head') ? '[' + x.textContent.trim() + ']' : (x.getAttribute('aria-checked') === 'true' ? '✓' : '') + x.textContent.trim())`;
  const words = JSON.parse(await readFile(join(FE, 'src/locales/pl/cogitaMenu.json'), 'utf8'));
  const orbisWords = JSON.parse(await readFile(join(FE, 'src/locales/pl/orbisTransfer.json'), 'utf8'));
  const PEOPLE = [
    ['reader', 'who=reader', 'learn', 'world stories reviews', 'world stories labs reviews progress'],
    ['teacher', 'who=teacher', 'learn', 'world lessons classes', 'world stories labs reviews progress lessons classes live'],
    ['author', 'who=author', 'knowledge', 'entries import setup', 'entries import suggestions setup'],
    ['author-learn', 'who=author', 'learn', 'world stories reviews', 'world stories labs reviews progress'],
    ['facts', 'who=reader&base=facts', 'learn', 'reviews progress flows', 'reviews progress order flows oldMap']
  ];
  for (const [name, query, part, phone, desk] of PEOPLE) {
    for (const [w, h, want] of [[390, 844, phone], [1280, 800, desk]]) {
      for (const dark of SHOTS === null ? [''] : ['', '&dark=1']) {
        await open(`${query}${dark}`, part, w, h);
        if (name === 'teacher') { await b.eval(`(() => { document.querySelector('.cg-subtabs-more')?.click(); })()`); await b.sleep(400); await b.eval(`(() => { [...document.querySelectorAll('.ch-pop [role^="menuitem"]')].find((x) => x.textContent.trim() === ${JSON.stringify(words.teacherMode)})?.click(); })()`); await b.until(`document.querySelector('[data-menu="classes"]') !== null`, 3000); }
        const got = await b.eval(BAR);
        if (dark === '') check(`B1 ${name} at ${w}: the bar`, [got?.bar ?? got?.err, got?.sideways], [want, '']);
        if (SHOTS !== null) {
          await b.shot(join(SHOTS, `menu-${name}-${w}${dark === '' ? '' : '-dark'}.png`));
          if (w === 390) { await b.eval(MORE); await b.shot(join(SHOTS, `menu-${name}-${w}-more${dark === '' ? '' : '-dark'}.png`)); }
        }
      }
    }
  }

  /* Pictures of a page with a second row, and of "Set up". */
  if (SHOTS !== null) for (const [name, query, address] of [['import', 'who=author', 'knowledge/do-zrobienia'], ['setup', 'who=author', 'learn/ustawienia'], ['setup-page', 'who=author', 'learn/nagrody/zasady'], ['progress', 'who=reader', 'learn/postepy/ja'], ['older', 'who=reader&base=old', 'learn/swiat']]) {
    for (const [w, h] of [[390, 844], [1280, 800]]) for (const dark of ['', '&dark=1']) {
      await open(`${query}${dark}`, address, w, h);
      await b.sleep(500);
      if (name === 'progress') await b.until(`(document.querySelector('[data-cogita-page]')?.innerText.length ?? 0) > 200`, 10000);
      if (name === 'older') await b.eval(MORE);
      await b.shot(join(SHOTS, `menu-${name}-${w}${dark === '' ? '' : '-dark'}.png`));
    }
  }

  /* ══ B2 — nothing sideways, a finger's height ══ */
  for (const lang of ['pl', 'de', 'en']) for (const [name, query, address] of [['reader, a world with things from earlier', 'who=reader&base=old&open=1', 'learn/zajecia'], ['an author who teaches', 'who=both&base=old&teach=1', 'learn/postepy/ja'], ['an author, Import', 'who=both&base=old', 'knowledge/do-zrobienia'], ['a base of facts', 'who=author&base=facts', 'learn/sciezka']]) {
    await open(`${query}&lang=${lang}`, address, 320, 640);
    const seen = [];
    for (const [w, h] of [[320, 640], [390, 844], [768, 1024], [1280, 800]]) {
      await b.size(w, h, w < 1000);
      await b.sleep(200);
      const got = await b.eval(BAR);
      const count = (got?.bar ?? '').split(' ').length;
      /* 390: three — two where the words are long: a base of facts, or an open page under "More" that gives the button its name. 320: what fits. */
      seen.push([w, got?.err ?? '', got?.sideways ?? '?', w < 1000 ? got?.low : 0, w >= 640 || (count <= 3 && (w !== 390 || count === 3 || (count === 2 && (name === 'a base of facts' || got.lit.startsWith('more: ')))))]);
    }
    check(`B2 ${lang}, ${name}: at 320, 390, 768, 1280 nothing scrolls sideways, 44 px on touch, three entries on the phone`, seen, [320, 390, 768, 1280].map((w) => [w, '', '', 0, true]));
  }

  /* ══ B3 — every address of A1 and A2 opens its page ══ */
  {
    const f = { ...NOTHING, rewards: true, flows: 1 };
    const old = { ...f, world: true, stories: 2, labs: 1, classSessions: 1, landscapes: 1 };
    const wrong = [];
    let opened = 0;
    let fresh = 0;
    for (const [name, query, facts] of [
      ['reader', 'who=reader&base=old&open=1', { ...old, openForMe: 1 }], ['teacher', 'who=teacher&base=old&teach=1', { ...old, leads: true, teaching: true }],
      ['author who teaches', 'who=both&base=old&teach=1', { ...old, writes: true, leads: true, teaching: true }], ['author, facts', 'who=author&base=facts', { ...f, writes: true }]
    ]) {
      await open(query, 'learn', 1280, 800);
      await b.until(`(window.__asked ?? []).some((u) => u.includes('/workspace/areas'))`, 3000);
      for (const address of new Set(ADDRESSES)) {
        const [part, ...rest] = address.split('/').filter((x) => x !== '');
        const { part: at, tail } = PARTS.cogitaTrail(rest, part);
        const want = M.placeOf(at, tail, facts);
        /* A session that is open is only asked for on its own pages and when "More" opens. */
        const lit = want.entry === null || want.entry.id === 'fromClass' ? null : want.entry.id;
        await b.eval(`window.__menu.go(${JSON.stringify(part)}, ${JSON.stringify(rest.join('/'))})`);
        const arrived = `document.querySelector('[data-cogita-page]')?.dataset.cogitaPage === ${JSON.stringify(want.trail[0])} || document.getElementById('err') !== null`;
        const look = `(() => { const p = document.querySelector('[data-cogita-page]'); const err = document.getElementById('err')?.textContent ?? null; const under = document.querySelector('.cg-subtabs-more.is-on');
          return { err, lit: document.querySelector('.cg-parttabs a.is-on')?.dataset.menu ?? (under ? 'under More' : null), page: p?.dataset.cogitaPage ?? null, back: document.querySelector('[data-setup-head]')?.dataset.setupHead ?? null, body: document.body.innerText.trim().length - (document.querySelector('.cg-parttabs')?.innerText.length ?? 0) > 12 }; })()`;
        const line = want.entry?.id === 'setup' ? M.setUpLineOf(want.trail)?.key ?? null : null;
        const right = (got) => got.err === null && got.page === want.trail[0] && got.body && (lit === null || got.lit === lit || got.lit === 'under More') && (want.entry !== null || got.lit === null) && got.back === (line === 'settings' ? null : line);
        await b.until(arrived, 4000);
        await b.sleep(60);
        let got = await b.eval(look);
        /* Out of a place that fills the screen (a story, a laboratory, a review) the history goes back by itself: then the address as somebody types it. */
        if (!right(got)) { await open(query, address, 1280, 800); await b.until(`(${arrived}) && document.body.innerText.trim().length > 60`, 6000); await b.sleep(400); got = await b.eval(look); fresh += 1; }
        opened += 1;
        if (!right(got)) wrong.push([name, address, { ...got, err: got.err?.slice(0, 160) ?? null }]);
      }
    }
    check(`B3 ${opened} openings (${fresh} of them typed anew): every address opens its page, with its entry lit, and "‹ Set up" where it belongs`, wrong, []);
  }

  /* ══ B4 — "More" ══ */
  {
    const said = async (query, address) => { await open(query, address, 390, 844); await b.eval(MORE); await b.sleep(300); return b.eval(MORE_NOW); };
    const w = (k) => words.menu[k];
    check('B4 a reader of a world with things from earlier', await said('who=reader&base=old&open=1', 'learn'), [w('labs'), w('progress'), '—', w('lookUp'), w('suggest'), w('fromClass'), '—', `[${words.older}]`, w('classSessions'), w('oldMap')]);
    check('B4 a teacher: teacher mode stands there, off', await said('who=teacher&base=world', 'learn'), [w('labs'), w('progress'), '—', words.teacherMode, w('lookUp'), w('suggest')]);
    check('B4 teacher mode on: ticked, the other entries stay within reach', await said('who=teacher&base=world&teach=1', 'learn'), [w('stories'), w('labs'), w('reviews'), w('progress'), w('live'), '—', `✓${words.teacherMode}`, w('lookUp'), w('suggest')]);
    check('B4 an author on "Write"', await said('who=author&base=world', 'knowledge'), [w('suggestions'), '—', orbisWords.enter, words.toLearn]);
    check('B4 a page under "More" gives it its name', (await (async () => { await open('who=reader&base=world', 'learn/postepy/ja', 390, 844); return b.eval(BAR); })())?.lit, `more: ${w('progress')}`);
    /* The switch works both ways, and the menu does not jump away from the page. */
    await open('who=teacher&base=world', 'learn/nauka', 390, 844);
    const tap = async (word) => { await b.eval(MORE); await b.sleep(300); await b.eval(`(() => { [...document.querySelectorAll('.ch-pop [role^="menuitem"]')].find((x) => x.textContent.trim() === ${JSON.stringify(word)})?.click(); })()`); await b.sleep(300); return b.eval(BAR); };
    const on = await tap(words.teacherMode);
    const off = await tap(words.teacherMode);
    check('B4 teacher mode on and off again', [on?.bar, on?.page, on?.lit, off?.bar, off?.page, off?.lit], ['world lessons classes', 'nauka', `more: ${w('reviews')}`, 'world stories reviews', 'nauka', 'reviews']);
    /* The keyboard: Tab reaches the bar, "More" opens with Enter, the arrows walk, Enter chooses. */
    await open('who=reader&base=world', 'learn', 1280, 800);
    await b.eval(`document.querySelector('.cg-subtabs-more').focus()`);
    await b.eval(`document.activeElement.click()`);
    await b.sleep(300);
    const first = await b.eval(`document.activeElement?.textContent.trim()`);
    await b.key('ArrowDown');
    await b.sleep(100);
    const second = await b.eval(`document.activeElement?.textContent.trim()`);
    await b.eval(`document.activeElement.click()`);
    await b.sleep(400);
    check('B4 the keyboard walks "More" and opens a page', [first, second, (await b.eval(BAR))?.page], [w('lookUp'), w('suggest'), 'zaproponuj']);
  }
  /* ══ B5 — which story is for whom: no entry opens an empty list ══ */
  {
    const at = async (query, address) => { await open(query, address, 1280, 800); await b.sleep(400); return b.eval(BAR); };
    check('B5 all stories only with a teacher: a learner has no entry for them', (await at('who=reader&base=world&only=lesson', 'learn'))?.bar, 'world labs reviews progress');
    check('B5 … in teacher mode they are there', (await at('who=teacher&base=world&only=lesson&teach=1', 'learn'))?.bar, 'world stories labs reviews progress lessons classes live');
    check('B5 … who writes sees them always', (await at('who=author&base=world&only=lesson', 'learn'))?.bar, 'world stories labs reviews progress');
    check('B5 … an address to one opens its page and says so', [(await at('who=reader&base=world&only=lesson', 'learn/odcinki/s1'))?.page, await b.eval(`document.querySelector('[data-story-lesson-only]') !== null`)], ['odcinki', true]);
    check('B5 a flow only with a teacher: no entry for a learner', (await at('who=reader&base=facts&only=lesson', 'learn'))?.bar.includes('flows'), false);
    const flows = `[document.querySelector('[data-flows]')?.dataset.flows, document.querySelectorAll('[data-flows] [data-story-teacher]').length]`;
    await at('who=reader&base=facts&only=lesson', 'learn/przebiegi');
    check('B5 … its list says that there is none', await b.eval(flows), ['0', 0]);
    await at('who=teacher&base=facts&only=lesson&teach=1', 'learn/przebiegi');
    check('B5 … a teacher sees it there, with the sign', await b.eval(flows), ['1', 1]);
  }
  check('nothing thrown in the browser', b.problems.filter((x) => !/404|harness|Failed to load/.test(x)).slice(0, 5), []);
  await b.close();
}

await rm(work, { recursive: true, force: true }).catch(() => undefined);
console.log(failed === 0 ? `\nAll ${passed} checks pass.` : `\n${failed} of ${passed + failed} checks failed.`);
process.exit(failed === 0 ? 0 : 1);
