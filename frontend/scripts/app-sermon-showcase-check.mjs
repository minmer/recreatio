/**
 * 2026-12-28 — THE GALLERY OF SERMONS (`src/app/scriptorium/sermons/showcase/`; documentation/SCRIPTORIUM.md „The gallery of sermons"), made-up data.
 *
 *   without a browser   which sermon stands large, the groups, how many, the one sentence, whose turn it is when the Lektorium stands on the same page
 *   in a browser        (`harness/showcase.tsx`) a real page: play, the board, a question, a sermon there and back to the same place, a link, 1 / 3 /
 *                       300 sermons, pictures only where they are near, what is only proposed, closed / empty / a recording that is gone, six widths
 *
 *   node scripts/app-sermon-showcase-check.mjs [shots-dir]      (NO_BROWSER=1: only the first part)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findBrowser, launch } from './harness/cdp.mjs';
import { buildShowcase } from './harness/showcasePage.mjs';

const SHOTS = process.argv[2] ?? null;
if (SHOTS !== null) await mkdir(SHOTS, { recursive: true });
let failed = 0;
let passed = 0;
const check = (name, got, want = true) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; return; }
  failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
};
const work = await mkdtemp(join(tmpdir(), 'app-showcase-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(work, 'entry.ts'), `
export * as M from '${app}scriptorium/sermons/showcase/showcaseModel';
export * as S from '${app}scriptorium/sermons/showcase/showcaseSettings';
export * as A from '${app}scriptorium/sermons/roomAddress';
`);
await build({
  entryPoints: [join(work, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(work, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const { M, S, A } = await import(pathToFileURL(join(work, 'entry.mjs')).href);

/* == Without a browser ================================================================================================================ */
const model = (id) => ({ project: { id, kind: 'project', data: { title: id } } });
const LAMPS = model('lamps');
const sermon = (id, date, more = {}) => ({
  id, title: more.title ?? id, date, kinds: more.kinds ?? ['sunday'], litDay: more.litDay ?? '', litTitle: '', occasion: '', readings: '', topics: [], deliveries: more.deliveries ?? [], main: null,
  places: more.model === undefined ? [] : [{ model: more.model, path: [] }], text: { id, key: more.key, kind: 'text', data: more.data ?? {} }
});
{
  const list = [sermon('later', '2027-01-03'), sermon('b', '2026-12-20', { key: 'most', title: 'Droga przez most' }), sermon('a', '2026-12-13')];
  const at = (chosen, source) => M.leadOf(list, [...list, sermon('outside', '2020-01-01')], chosen, '2026-12-28', source)?.id;
  check('large: the newest that has been held', at(''), 'b');
  check('… chosen by id, key, name, title, the id of the original', [at('a'), at('most'), at('@most'), at(' droga PRZEZ most '), at('origin', new Map([['origin', 'a']]))], ['a', 'b', 'b', 'b', 'a']);
  check('… chosen outside the filters', at('outside'), 'outside');
  check('… the chosen one is gone: the newest', at('no-such'), 'b');
  check('… only future ones: the first; none: none', [M.leadOf([list[0]], list, '', '2026-12-28').id, M.leadOf([], [], '', '2026-12-28')], ['later', null]);

  const mixed = [sermon('s', '2026-01-01'), sermon('article', '2026-01-02', { kinds: ['article'] }), sermon('spoken', '2026-01-03', { kinds: ['article'], deliveries: [{ id: 'd', data: {} }] })];
  check('written texts stay out until their kind is asked for', [M.shownIn(mixed, '').map((s) => s.id), M.shownIn(mixed, 'article').length], [['s', 'spoken'], 3]);

  const runs = M.runsOf([sermon('1', '', { model: LAMPS }), sermon('2', '', { model: LAMPS }), sermon('3', ''), sermon('4', ''), sermon('5', '', { model: LAMPS })]);
  check('by date: neighbours of one series are one tile', runs.map((r) => [r.key, r.sermons.length]), [['1', 2], ['3', 1], ['4', 1], ['5', 1]]);
  check('… every sermon once', runs.flatMap((r) => r.sermons.map((s) => s.id)), ['1', '2', '3', '4', '5']);

  const year = M.sectionsOf([sermon('none', '2026-05-01'), sermon('lent2', '2026-03-01', { litDay: 'lent-2-7' }), sermon('adv2', '2025-12-07', { litDay: 'advent-2-7' }), sermon('adv1', '2025-11-30', { litDay: 'advent-1-7' }), sermon('adv1new', '2026-11-29', { litDay: 'advent-1-7' })], 'year', []);
  check('the church year: from Advent, days in order, the newer first, what has no day last', year.map((s) => [s.key, s.sermons.map((x) => x.id)]), [['advent', ['adv1new', 'adv1', 'adv2']], ['lent', ['lent2']], ['', ['none']]]);

  check('how many', ['', '6', '0', '-3', '999', 'x', '7.9'].map(S.countOf), [12, 6, 0, 0, 60, 12, 7]);
  check('the grouping by its word', ['', 'cykle', 'tematy', 'rok', 'nowe', 'series', 'no-such'].map(S.groupOf), ['new', 'series', 'topics', 'year', 'new', 'series', 'new']);
  check('one more than fits is shown at once', [M.firstOf([1, 2, 3, 4], 3).length, M.firstOf([1, 2, 3, 4, 5], 3).length], [4, 3]);
  check('the next portion', [M.moreOf(12, 12), M.moreOf(3, 3), M.moreOf(0, 0)], [24, 15, 12]);

  const says = (data) => M.sentenceOf(sermon('x', '', { data }));
  check('the first sentence only', says({ summary: 'Zmyślone zdanie o lampie, która pali się także w nocy. Drugie zdanie zostaje.' }), 'Zmyślone zdanie o lampie, która pali się także w nocy.');
  check('… an abbreviation ends no sentence', says({ summary: 'Zmyślone zdanie, w którym rybak spotyka nad rzeką św. Jana i idzie dalej. Koniec.' }), 'Zmyślone zdanie, w którym rybak spotyka nad rzeką św. Jana i idzie dalej.');
  check('… the outline without its numbers', says({ konspekt: '1. Ogród zimą\n2. Reszta' }), 'Ogród zimą');
  const long = says({ summary: 'słowo '.repeat(80) });
  check('… a very long one ends after a word', [long.length <= 222, long.endsWith('słowo…')], [true, true]);
  check('… nothing said: nothing', says({}), '');

  const room = { key: 'r', kind: 'room', library: 'L' }; const show = { key: 's', kind: 'showcase', library: 'L' }; const far = { key: 'f', kind: 'showcase', library: 'M' };
  const open = { ...A.HOME, open: 'x' }; const listed = { ...A.HOME, view: 'new' };
  const turn = (w, owner, here) => here.filter((x) => A.hasTurn(x, w, owner, here)).map((x) => x.key);
  check('a link to a sermon: the gallery, once', turn(open, null, [room, show]), ['s']);
  check('a link to a list: the Lektorium, once', turn(listed, null, [room, show]), ['r']);
  check('an own step stays in its module', [turn(open, 'r', [room, show]), turn(listed, 's', [room, show])], [['r'], ['s']]);
  check('one alone answers everything', [turn(listed, null, [show]), turn(open, null, [room]), turn(open, 'gone', [room])], [['s'], ['r'], ['r']]);
  check('the gallery of another Scriptorium takes no turn away', turn(open, null, [room, far]), ['r', 'f']);
}

/* == In a browser ===================================================================================================================== */
const ID = (n) => `9b1c0c1d-2b4f-4c5a-8d6e-${String(n).padStart(12, '0')}`;
if (process.env.NO_BROWSER === '1') console.log('  (NO_BROWSER=1: the browser part is left out)');
else if (findBrowser() === null) { failed += 1; console.error('FAIL no browser found (NO_BROWSER=1 leaves this part out)'); } else {
  await buildShowcase(join(work, 'page'));
  const b = await launch({ page: join(work, 'page/showcase.html'), width: 1280, height: 900 });
  const has = (sel) => b.eval(`document.querySelector(${JSON.stringify(sel)}) !== null`);
  const count = (sel) => b.eval(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
  const words = (sel) => b.eval(`(document.querySelector(${JSON.stringify(sel)})?.innerText ?? '').trim()`);
  const tap = async (sel) => {
    await b.eval(`document.querySelector(${JSON.stringify(sel)})?.scrollIntoView({ block: 'center' })`); await b.sleep(120);
    const at = await b.eval(`(() => { const r = document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect(); return r ? [r.left + Math.min(r.width / 2, 40), r.top + r.height / 2] : null; })()`);
    if (at === null) { failed += 1; console.error(`FAIL nothing to tap: ${sel}`); return; }
    await b.click(at[0], at[1]); await b.sleep(150);
  };
  const go = async (query, ready = '.ss-stage') => { await b.open('blank=1', 20); await b.open(query, 200); check(`${query}: there`, await b.until(`document.querySelector(${JSON.stringify(ready)}) !== null`, 20000)); await b.sleep(400); };
  const shot = async (name) => { if (SHOTS !== null) await b.shot(join(SHOTS, `${name}.png`)); };
  const seconds = () => b.eval(`Number(document.querySelector('.ss-line input')?.value ?? -1)`);
  try {
    /* -- the large one: play, the board, a question -- */
    await go('n=12&pics=all&asks=1');
    await b.until(`document.querySelector('.ss-ask') !== null`);
    check('the newest stands large, with its question and what is not proposed', [await words('.ss-title'), await words('.ss-asks')], ['Światło w oknie, przy którym nikt nie czeka', 'Pytania:\nDla kogo świeci lampa, kiedy dom jest pusty?\nCzy czekanie ma sens?']);
    check('no recording is fetched before it is asked for', await b.eval(`__G.opened.filter((x) => Number(x.slice(-6)) < 5000).length`), 0);
    check('it stands in no other tile', await has(`[data-show-tile="${ID(100)}"]`), false);
    await tap('.ss-play');
    check('play at one press', await b.until(`document.querySelector('[data-show-player="playing"]') !== null`));
    check('… and the position runs', await b.until(`Number(document.querySelector('.ss-line input').value) >= 1`));
    await b.eval(`document.querySelector('.ss-line input').focus()`); await b.key('ArrowRight'); await b.sleep(200);
    check('ten seconds with a key', (await seconds()) >= 10);
    await tap('[data-show-board]');
    check('the board opens in place and follows the recording', await b.until(`document.querySelector('[data-stub-board][data-playing]') !== null && Number(document.querySelector('[data-stub-board]').dataset.at) >= 10`));
    await shot('board');
    await tap('.ss-play');
    check('pause', await b.until(`document.querySelector('[data-show-player="idle"]') !== null`));
    await tap('.ss-play');
    await tap('[data-show-way="lead"]');
    check('the whole sermon opens in place, at the second one was listening to', await b.until(`location.hash.includes('lo=${ID(100)}') && location.hash.includes('lm=')`));
    check('… nothing plays behind it', await b.eval(`[...document.querySelectorAll('.ss-all-of-it audio')].every((a) => a.paused)`));
    check('… the gallery is not seen', await b.eval(`document.querySelector('.ss-all-of-it').hidden`));
    await b.eval('history.back()');
    check('back: the gallery', await b.until(`!document.querySelector('.ss-all-of-it').hidden && !location.hash.includes('lo=')`));
    await tap('[data-show-board]');
    check('the board closes, the questions are back', await b.until(`document.querySelector('[data-stub-board]') === null && document.querySelector('.ss-ask') !== null`));
    await b.sleep(300);
    await tap('.ss-ask');
    check('a question opens', await b.until(`location.hash.includes('lzg=${ID(9200)}')`));
    await b.eval('history.back()'); await b.sleep(300);

    /* -- there and back to the same place -- */
    await go('n=300&pics=all');
    check('300 sermons: only the first portion is drawn', (await count('.ss-tile')) <= 12);
    const early = await b.eval(`__G.opened.length`);
    check('… and only the pictures that are near', early <= 6, true);
    await tap('[data-show-more]'); await b.sleep(300);
    const far = await b.eval(`(() => { const all = [...document.querySelectorAll('[data-show-tile]')]; return all[all.length - 1].dataset.showTile; })()`);
    await b.eval(`document.querySelector('[data-show-tile="${far}"]').scrollIntoView({ block: 'center' })`); await b.sleep(500);
    await b.eval(`document.querySelector('[data-show-tile="${far}"] .ss-title-way').focus({ preventScroll: true })`);
    const before = await b.eval('Math.round(document.scrollingElement.scrollTop)');
    await b.eval(`document.querySelector('[data-show-tile="${far}"] .ss-title-way').click()`);
    check('a sermon of the gallery opens', await b.until(`location.hash.includes('lo=${far}') && document.querySelector('.ss-all-of-it').hidden`));
    await b.until(`document.querySelector('[data-room-home]') !== null || document.querySelector('.ss-in h1, .ss-in h2') !== null`); await b.sleep(500);
    check('… its beginning is seen', await b.eval(`document.querySelector('.ss-in').getBoundingClientRect().top > -40`));
    await shot('sermon');
    await b.eval('history.back()');
    await b.until(`!document.querySelector('.ss-all-of-it').hidden`); await b.sleep(900);
    check('back: the same place', Math.abs((await b.eval('Math.round(document.scrollingElement.scrollTop)')) - before) <= 4);
    check('… and the same link in the hand of the keyboard', await b.eval(`document.activeElement.closest('[data-show-tile]')?.dataset.showTile ?? ''`), far);
    await tap('[data-show-way="all"]');
    check('all of them and the search: the lists of the Lektorium, with a way back', await b.until(`document.querySelector('[data-room-home]') !== null`));
    await shot('all');
    await tap('[data-room-home]');
    check('… which leads back', await b.until(`!document.querySelector('.ss-all-of-it').hidden && !location.hash.includes('lv=')`));

    /* -- a link; beside a Lektorium -- */
    await go(`n=12&pics=some#/?lo=${ID(103)}`, '.ss-in');
    check('a link opens the sermon at once', await b.until(`document.querySelector('.ss-in').innerText.includes('Cisza po burzy')`));
    check('… without drawing the gallery behind it', await has('.ss-all-of-it'), false);
    await go(`n=12&pics=some&room=1#/?lo=${ID(103)}`, '.ss-in');
    await b.sleep(600);
    check('beside a Lektorium: opened once, in the gallery', await b.eval(`[document.querySelector('.ss').innerText.includes('Zmyślone słowa tego kazania') || document.querySelector('.ss-stage') === null, document.querySelector('.wk-card-sermons').innerText.includes('Sprawdź zdanie')]`), [true, true]);

    /* -- what a visitor must not see -- */
    await go('n=3&pics=none&proposed=1');
    check('what is only proposed is not said', await b.eval(`!document.body.innerText.includes('Nieprzyjęte') && document.querySelector('.ss-notes') === null`));

    /* -- states -- */
    await go('n=3&state=closed', '.ss-calm');
    check('a closed collection says so, and offers another try', await has('.ss-calm button'));
    await go('n=0', '.ss-calm');
    check('no sermon yet: one quiet line', (await words('.ss-calm')).length > 10);
    await go('n=1&pics=all');
    check('one sermon: no gallery, no way to „all"', [await has('.ss-gallery'), await has('.ss-all')], [false, false]);
    await go('n=3&pics=all&sound=gone');
    await tap('.ss-play');
    check('a recording that is gone: said, and to be tried again', await b.until(`document.querySelector('[data-show-player="failed"]') !== null && !document.querySelector('.ss-play').disabled`));
    await go('n=12&pics=all&h=1&w=6');
    check('a strip: one line and play', [await has('.ss-stage.is-strip .ss-play'), await has('.ss-gallery'), await b.eval(`document.querySelector('.ss').offsetHeight < 90`)], [true, false, true]);
    await go('n=12&pics=all&h=3&w=6');
    check('a block: the large one, no gallery', [await has('.ss-stage'), await has('.ss-gallery')], [true, false]);
    for (const group of ['cykle', 'tematy', 'rok']) { await go(`n=40&pics=some&group=${group}`); check(`${group}: something of it stands there`, (await count('.ss-tile, .ss-part')) > 2); await shot(group); }

    /* -- the settings -- */
    await go('n=12&pics=some&as=edit&sermon=Droga przez most', '[data-show-edit="topic"]');
    check('the settings: a title is shown as the sermon it means; the numbers stand beside the filters', [await b.eval(`document.querySelector('[data-show-edit="sermon"]').value`), await b.eval(`/\\(\\d+\\)/.test(document.querySelector('[data-show-edit="topic"]').options[1].text)`)], [ID(101), true]);
    const set = (key, value) => b.eval(`(() => { const e = document.querySelector('[data-show-edit="${key}"]'); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await set('group', 'year'); await set('sermon', ''); await b.sleep(200);
    check('… and write the words of the file', await b.eval('[__G.config.group, __G.config.sermon]'), ['rok', '']);
    await shot('settings');

    /* -- widths: nothing is wider than the page, no word is cut; nothing jumps when the pictures come -- */
    for (const [w, h] of [[320, 640], [390, 844], [844, 390], [768, 1024], [1280, 720], [1920, 1080]]) {
      await b.size(w, h, w < 600);
      for (const pics of ['all', 'none']) {
        await go(`n=12&pics=${pics}&asks=1&sermon=${ID(104)}&title=Kazania`);
        check(`${w}×${h} ${pics}: not wider than the page`, await b.eval('document.documentElement.scrollWidth <= document.documentElement.clientWidth'));
        check(`${w}×${h} ${pics}: no word is cut`, await b.eval(`[...document.querySelectorAll('.ss-title, .ss-tile-title, .ss-row-title, .ss-says, .ss-over, .ss-plate')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.innerText)`), []);
        if (pics === 'all') {
          const height = await b.eval(`document.querySelector('.ss').offsetHeight`);
          await b.eval(`document.querySelector('.ss-all').scrollIntoView()`); await b.sleep(700);
          check(`${w}×${h}: nothing jumps when the pictures come`, await b.eval(`document.querySelector('.ss').offsetHeight`), height);
        }
      }
    }
    check('nothing went wrong in the page', [...new Set(b.problems)].filter((p) => !/ERR_FILE_NOT_FOUND|net::/.test(p)), []);
  } finally { await b.close(); }
}
await rm(work, { recursive: true, force: true }).catch(() => undefined);
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
