/**
 * 2026-12-26 — „NONE OF THESE" ON THE REAL SCREENS (`check.ts` NONE_OF_THESE; the rules without a screen: `app-choice-check`,
 * `app-contest-check`, `app-lesson-check`). Headless Edge/Chrome (`harness/cdp.mjs`), the page `harness/noneRight.tsx`:
 *   K  the card: the button stands under every „several of several" question, in the same group, at least 44 px high; it takes the
 *      ticks away and a tick takes it away; nothing chosen stays no answer; after the check its four states
 *   H  2026-12-28 — crossing out (`crossOut.ts`): held with a finger or the mouse, right-clicked, by the keyboard; never part of the answer
 *   Z  a contest: the button on the device, the field on the screen, how many chose it
 *   L  a lesson: the device keeps the own choice after sending and after the reveal; by the code alone a button too; the screen
 *   E  the editor: „none of these is good" writes an empty list, a tick takes it away
 *
 *   node scripts/app-none-right-check.mjs [shots-dir]      (NO_BROWSER=1: nothing to do)
 */
import { mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { findBrowser, launch } from './harness/cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FE = join(HERE, '..');
const SHOTS = process.argv[2] ?? null;
if (SHOTS !== null) mkdirSync(SHOTS, { recursive: true });
if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') { console.log('SKIP no browser (NO_BROWSER=1)'); process.exit(0); }
  console.error('FAIL no Edge or Chrome found (BROWSER_EXE, or NO_BROWSER=1 to skip)');
  process.exit(1);
}

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

const work = mkdtempSync(join(tmpdir(), 'none-right-'));
const lit = (p) => JSON.stringify(p.replace(/\\/g, '/'));
let dicts = '';
const parts = ['pl', 'en', 'de'].map((lang) => `${lang}: { ${readdirSync(join(FE, 'src/locales', lang)).filter((x) => x.endsWith('.json')).map((f) => {
  const name = f.slice(0, -5);
  dicts += `import ${lang}_${name} from ${lit(join(FE, 'src/locales', lang, f))};\n`;
  return `${JSON.stringify(name)}: ${lang}_${name}`;
}).join(', ')} }`);
writeFileSync(join(work, 'dicts.ts'), `${dicts}(globalThis as any).__recreatioI18n = { app: 'en', dicts: { ${parts.join(', ')} }, loading: {}, loader: null, version: 1, listeners: new Set() };\n`);
writeFileSync(join(work, 'entry.ts'), `import './dicts';\nimport ${lit(join(HERE, 'harness/noneRight.tsx'))};\n`);
await build({
  entryPoints: { page: join(work, 'entry.ts') }, bundle: true, format: 'iife', platform: 'browser', outdir: join(work, 'out'), logLevel: 'error', jsx: 'automatic',
  nodePaths: [join(FE, 'node_modules')], loader: { '.json': 'json', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' }
});
const page = join(work, 'page.html');
writeFileSync(page, '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="out/page.css"></head><body><div id="root"></div><script src="out/page.js"></script></body></html>');

const b = await launch({ page, width: 390, height: 844 });
try {
  await b.size(390, 844, true);
  const shot = async (name) => { if (SHOTS !== null) { await b.sleep(700); await b.shot(join(SHOTS, `${name}.png`)); } };
  const open = async (query, ready) => { await b.open(query, 200); const ok = await b.until(`document.querySelector(${JSON.stringify(ready)}) !== null || document.getElementById('err') !== null`, 20_000); const err = await b.eval("document.getElementById('err')?.textContent ?? ''"); if (!ok || err !== '') check(`${query} opens`, err || 'nothing', ''); };
  const press = (sel) => b.eval(`(() => { const x = document.querySelector(${JSON.stringify(sel)}); if (x === null) return false; x.click(); return true; })()`);
  const given = () => b.eval('JSON.parse(JSON.stringify(window.__given))');

  /* -- K. the card ----------------------------------------------------------------------------------------------------------- */
  const NONE = '[data-choice-none]';
  const option = (words) => b.eval(`(() => { const x = [...document.querySelectorAll('.cg-options .cg-option:not([data-choice-none])')].find((o) => o.querySelector('.cg-option-text').textContent.startsWith(${JSON.stringify(words)})); if (x === undefined) return false; x.click(); return true; })()`);
  const see = () => b.eval(`(() => {
    const none = document.querySelector('${NONE}'), group = none.closest('[role="group"]'), r = none.getBoundingClientRect(), all = [...group.querySelectorAll('.cg-option')];
    return {
      last: all.at(-1) === none, options: all.length, label: (group.getAttribute('aria-label') ?? '') !== '', high: r.height >= 43.5, wide: Math.abs(r.width - group.getBoundingClientRect().width) < 1,
      on: none.getAttribute('aria-pressed'), ticks: all.filter((x) => x !== none && x.getAttribute('aria-pressed') === 'true').length, says: none.querySelector('.cg-option-text').firstChild.textContent,
      state: none.dataset.choiceNone, mark: none.querySelector('.cg-option-mark')?.textContent ?? null, note: none.querySelector('.cg-option-note')?.textContent ?? null, states: all.filter((x) => x !== none).map((x) => x.dataset.choice ?? '').sort(),
      verdict: document.querySelector('[data-verdict]')?.dataset.verdict ?? null, sideways: document.documentElement.scrollWidth > innerWidth
    };
  })()`);
  const checkIt = async () => { await press('.cg-answer > .wk-btn'); await b.until("document.querySelector('[data-verdict]') !== null"); await b.sleep(100); };
  for (const [lang, says] of [['en', 'None of these'], ['de', 'Nichts davon'], ['pl', 'Żadna z tych odpowiedzi']]) {
    await open(`at=card&c=none&lang=${lang}`, NONE);
    const s = await see();
    check(`K ${lang}: the button is the last of the group, over its whole width, ≥ 44 px, named`, [s.says, s.last, s.options, s.label, s.high, s.wide, s.on, s.sideways], [says, true, 5, true, true, true, 'false', false]);
  }
  for (const c of ['some', 'all']) { await open(`at=card&c=${c}&lang=en`, NONE); check(`K it stands there too where ${c} are right`, (await see()).says, 'None of these'); }
  await open('at=card&c=none&lang=en', NONE);
  await shot('card-1-before');
  await option('9'); await option('15');
  check('K two ticks, the button is not chosen', [(await see()).ticks, (await see()).on], [2, 'false']);
  await press(NONE);
  check('K the button takes the ticks away', [(await see()).ticks, (await see()).on], [0, 'true']);
  await shot('card-2-chosen');
  await option('9');
  check('K a tick takes the button away', [(await see()).ticks, (await see()).on], [1, 'false']);
  await press(NONE); await press(NONE);
  check('K pressed twice: nothing is chosen', [(await see()).ticks, (await see()).on], [0, 'false']);
  await press(NONE);
  await checkIt();
  const right = await see();
  check('K none right, the button chosen: right — green with ✓, every option rightly left out', [right.verdict, right.state, right.mark, right.note, right.states, await given()], ['right', 'hit', '✓', null, ['left', 'left', 'left', 'left'], [[-1]]]);
  await shot('card-3-right');
  await open('at=card&c=none&lang=en', NONE);
  await option('15'); await checkIt();
  const ticked = await see();
  check('K none right, one ticked: the tick is wrong, the button says it was the answer', [ticked.verdict === 'right', ticked.state, ticked.mark, ticked.note !== null, ticked.states], [false, 'missed', null, true, ['left', 'left', 'left', 'wrong']]);
  await shot('card-4-ticked');
  await open('at=card&c=some&lang=en', NONE);
  await press(NONE); await checkIt();
  const wrong = await see();
  check('K two right, the button chosen: wrong (never "almost"), the two missed ones shown', [wrong.verdict, wrong.state, wrong.mark, wrong.states], ['wrong', 'wrong', '✗', ['left', 'left', 'missed', 'missed']]);
  await shot('card-5-wrong');
  await open('at=card&c=some&lang=en', NONE);
  await option('7'); await option('11'); await checkIt();
  const fine = await see();
  check('K two right, both ticked: right, the button stays quiet', [fine.verdict, fine.state, fine.mark, fine.note, fine.states], ['right', 'left', null, null, ['hit', 'hit', 'left', 'left']]);
  await shot('card-6-ticked-right');
  await open('at=card&c=none&lang=en', NONE);
  await press('.cg-answer > .wk-btn'); await b.sleep(300);
  check('K nothing chosen and checked: no answer, not „none of these"', [(await given()).at(-1) ?? 'nothing', await b.eval("document.querySelector('.cg-verdict')?.textContent.includes('No answer') ?? null")], [[], true]);
  if (SHOTS !== null) {
    await open('at=card&c=some&lang=de&dark=1', NONE); await press(NONE); await shot('card-dark-chosen'); await checkIt(); await shot('card-dark-wrong');
    await open('at=card&c=none&lang=pl&dark=1', NONE); await option('15'); await checkIt(); await shot('card-dark-missed-pl');
    await b.size(1280, 800);
    await open('at=card&c=some&lang=pl', NONE); await press(NONE); await checkIt(); await shot('desk-wrong-pl');
    await open('at=card&c=none&lang=de&dark=1', NONE); await press(NONE); await checkIt(); await shot('desk-dark-right-de');
    await b.size(390, 844, true);
  }

  /* -- H. crossing out by holding --------------------------------------------------------------------------------------------------- */
  const at = (words) => b.eval(`(() => { const x = [...document.querySelectorAll('.cg-options .cg-option, .ct-choices .ct-choice')].find((o) => o.textContent.replace(/^[☐☑☒]/u, '').startsWith(${JSON.stringify(words)})); x.scrollIntoView({ block: 'center' }); const r = x.getBoundingClientRect(); return [r.x + 40, r.y + r.height / 2]; })()`);
  const state = (words) => b.eval(`(() => { const x = [...document.querySelectorAll('.cg-options .cg-option, .ct-choices .ct-choice')].find((o) => o.textContent.replace(/^[☐☑☒]/u, '').startsWith(${JSON.stringify(words)})); return (x.dataset.choiceOut === '1' ? 'out' : '') + (x.getAttribute('aria-pressed') === 'true' ? 'on' : ''); })()`);
  const finger = async (words, ms, move = 0) => { const [x, y] = await at(words); await b.touch('touchStart', [[x, y]]); if (move !== 0) await b.touch('touchMove', [[x, y + move]]); await b.sleep(ms); await b.touch('touchEnd', []); await b.sleep(80); };
  const button = async (words, ms) => { const [x, y] = await at(words); await b.mouse('mouseMoved', x, y); await b.mouse('mousePressed', x, y); await b.sleep(ms); await b.mouse('mouseReleased', x, y); await b.sleep(80); };
  const rightClick = async (words) => { const [x, y] = await at(words); await b.mouse('mousePressed', x, y, { button: 'right' }); await b.mouse('mouseReleased', x, y, { button: 'right' }); await b.sleep(80); };
  await open('at=card&c=some&lang=en', NONE);
  await finger('9', 650);
  check('H held with a finger: crossed out, and the end of the hold ticks nothing', await state('9'), 'out');
  const look = await b.eval("(() => { const x = document.querySelector('[data-choice-out=\"1\"]'), s = getComputedStyle(x.querySelector('.cg-option-text')); return [s.textDecorationLine, x.firstChild.textContent, x.querySelector('.cg-sr').textContent, x.disabled, x.title !== '']; })()");
  check('H it is struck through, has the ☒ and its words for a screen reader, and stays a button', look, ['line-through', '☒', ' — you marked it as wrong', false, true]);
  await shot('hold-1-crossed');
  await finger('9', 60);
  check('H a tap on it ticks it: no longer crossed out', await state('9'), 'on');
  await finger('9', 650);
  check('H held while ticked: the tick goes', await state('9'), 'out');
  await finger('9', 650);
  check('H held once more: as before', await state('9'), '');
  await finger('9', 650, 40);
  check('H a finger that moves (the page scrolls) crosses nothing out', await state('9'), '');
  await button('9', 650);
  check('H held with the mouse: crossed out', await state('9'), 'out');
  await button('9', 60); await button('9', 60);
  check('H two clicks: ticked and not', await state('9'), '');
  await rightClick('9');
  check('H a right click crosses out', await state('9'), 'out');
  await b.eval("[...document.querySelectorAll('.cg-option')].find((o) => o.textContent.includes('15')).focus()");
  await b.key('Delete');
  check('H Delete on the option with the focus too', await state('15'), 'out');
  await button('7', 60); await button('11', 60); await checkIt();
  check('H the crossings are no part of the answer (only the two ticks), and gone after the check', [(await given()).map((g) => g.length), await b.eval("document.querySelectorAll('.is-out, [data-choice-out]').length"), (await see()).verdict], [[2], 0, 'right']);
  await open('at=contest&c=some&lang=en', '[data-contest-none]');
  await finger('9', 650);
  check('H the device of a contest: the same hold', await state('9'), 'out');
  await finger('9', 60);
  check('H … and the same tap', await state('9'), 'on');

  /* -- Z. a contest ---------------------------------------------------------------------------------------------------------- */
  const CT = '[data-contest-none]';
  await open('at=contest&c=none&lang=en', CT);
  const send = () => b.eval("document.querySelector('[data-contest-send]')?.disabled ?? null");
  check('Z the device: nothing chosen cannot be sent', await send(), true);
  await press('[data-contest-option="0"]'); await press(CT);
  check('Z the button takes the tick away and can be sent', await b.eval(`[document.querySelectorAll('[data-contest-option][aria-pressed="true"]').length, document.querySelector('${CT}').getAttribute('aria-pressed'), document.querySelector('[data-contest-send]').disabled]`), [0, 'true', false]);
  await shot('contest-1-chosen');
  await press('[data-contest-send]'); await b.until("document.querySelector('[data-contest-show=\"reveal\"]') !== null");
  check('Z sent as [-1]; revealed: right, mine, three of five chose it', [await given(), await b.eval(`(() => { const x = document.querySelector('${CT}'); return [x.dataset.contestNone, x.classList.contains('is-mine'), x.querySelector('.ct-count-tag strong').textContent]; })()`)], [[[-1]], ['right', true, '3']]);
  await shot('contest-2-revealed');
  if (SHOTS !== null) {
    for (const theme of ['slate', 'arcade', 'neon']) { await open(`at=contest&c=some&lang=de&theme=${theme}`, CT); await press(CT); await shot(`contest-${theme}-chosen`); await press('[data-contest-send]'); await shot(`contest-${theme}-revealed`); }
    await b.size(1280, 720);
    await open('at=screen&c=none&lang=pl&show=ask', CT); await shot('contest-screen-ask');
    await open('at=screen&c=none&lang=pl', CT); await shot('contest-screen-reveal');
    await b.size(390, 844, true);
  }

  /* -- L. a lesson ------------------------------------------------------------------------------------------------------------ */
  await open('at=lesson&c=none&lang=en', NONE);
  await option('9'); await press(NONE); await press('.cg-answer > .wk-btn'); await b.until("document.querySelector('[data-lesson-sent]') !== null");
  check('L sent: the own choice stays, without right or wrong', [(await see()).on, (await see()).state, await given()], ['true', '', [[-1]]]);
  await shot('lesson-1-sent');
  await b.eval('window.__reveal()'); await b.until("document.querySelector('[data-lesson-revealed]') !== null");
  const shown = await see();
  check('L revealed: „none of these" is right and mine; its bar carries its name', [shown.verdict, shown.state, await b.eval("(() => { const x = document.querySelector('[data-lesson-bar=\"none\"]'); return [x.dataset.lessonCount, x.classList.contains('is-right'), x.textContent.includes('None of these')]; })()")], ['right', 'hit', ['2', true, true]]);
  await shot('lesson-2-revealed');
  await open('at=lesson&c=some&lang=en&n=2', NONE);
  await option('7'); await press('.cg-answer > .wk-btn'); await b.until("document.querySelector('[data-lesson-sent]') !== null");
  await b.eval('window.__reveal()'); await b.until("document.querySelector('[data-lesson-revealed]') !== null");
  check('L revealed: the own tick is shown (it was lost before), the other right one is missed', (await see()).states, ['hit', 'left', 'left', 'missed']);
  await open('at=lesson&c=none&key=0&lang=de', '[data-lesson-none]');
  await press('[data-lesson-none]'); await b.sleep(100);
  check('L by the code alone: a button under the letters', await given(), [[-1]]);
  await shot('lesson-3-code');
  if (SHOTS !== null) await b.size(1280, 720);
  await open('at=class&c=none&lang=en', '[data-lesson-none]');
  check('L the screen: „none of these" stands under the lettered options', await b.eval("(() => { const x = [...document.querySelectorAll('.cg-lesson-letters > li')]; return [x.length, x.at(-1).textContent]; })()"), [5, 'None of these']);
  await shot('class-1-ask');
  await open('at=class&c=none&show=live&lang=en', '[data-lesson-bar="none"]');
  check('L the screen while the votes come in: its bar is the last', await b.eval("[...document.querySelectorAll('[data-lesson-bar]')].at(-1).textContent.includes('None of these')"), true);
  await open('at=class&c=none&show=reveal&lang=en', '[data-lesson-bar="none"]');
  check('L the screen revealed: the right answer is „none of these"', await b.eval("document.querySelector('.cg-lesson-correct').textContent.includes('None of these')"), true);
  await shot('class-2-reveal');
  await b.size(390, 844, true);

  /* -- E. the editor ---------------------------------------------------------------------------------------------------------- */
  const E = '[data-question-none] input';
  const data = () => b.eval("'correct' in window.__data ? window.__data.correct ?? null : null");
  await open('at=editor&c=none&lang=en', E);
  check('E nothing marked yet: no "correct", what is missing is said', [await data(), await b.eval("document.querySelector('.cg-qmissing') !== null")], [null, true]);
  await press(E); await b.sleep(100);
  check('E „none of these is good": an empty list, nothing missing', [await data(), await b.eval("document.querySelector('.cg-qmissing') === null")], [[], true]);
  await shot('editor');
  await press('.cg-qrow input[type="checkbox"]'); await b.sleep(100);
  check('E an option marked: the list names it', [await data(), await b.eval(`document.querySelector('${E}').checked`)], [[0], false]);
  await press('.cg-qrow input[type="checkbox"]'); await b.sleep(100);
  check('E unmarked again: unfinished, not „none right"', await data(), null);
  await press(E); await press('[data-form="one"]'); await b.sleep(100);
  check('E changed to „one of several": the empty list goes', [await data(), await b.eval("document.querySelector('[data-question-none]') === null")], [null, true]);
  check('no errors on the page', b.problems, []);
} finally {
  await b.close();
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
