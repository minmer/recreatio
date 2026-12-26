/**
 * 2026-12-26 (owner) — THE EXTRA QUESTION AFTER A MISTAKE, on the real screens (COGITA.md §6.5; rules without a screen:
 * `app-implied-check`, `app-adaptive-check`). Headless Edge/Chrome (`harness/cdp.mjs`, own profile), the page `harness/extraQuestion.tsx`:
 * a made-up Polish base, the app itself in German.
 *   P  a path: no number over a question, only the bar; a wrong answer to a question with "needs" brings one extra question, labelled,
 *      the bar stands still; "Continue without this question" is a quiet link of at least 44 px, records nothing and goes on; a
 *      question that names nothing brings only its help (slide, check question), which can be left out too; "covers" brings the
 *      covered question, answered like any other
 *   R  a repetition: the extra question says why in the language of the base (not of the app) and can be left out (in a class too);
 *      a question that names nothing, or only something never met, brings none
 *
 *   node scripts/app-extra-question-check.mjs [shots-dir]      (NO_BROWSER=1: nothing to do)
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

const work = mkdtempSync(join(tmpdir(), 'extra-question-'));
const lit = (p) => JSON.stringify(p.replace(/\\/g, '/'));
const LANGS = ['pl', 'en', 'de'];
let dicts = '';
const parts = LANGS.map((lang) => `${lang}: { ${readdirSync(join(FE, 'src/locales', lang)).filter((x) => x.endsWith('.json')).map((f) => {
  const name = f.slice(0, -5);
  dicts += `import ${lang}_${name} from ${lit(join(FE, 'src/locales', lang, f))};\n`;
  return `${JSON.stringify(name)}: ${lang}_${name}`;
}).join(', ')} }`);
writeFileSync(join(work, 'dicts.ts'), `${dicts}(globalThis as any).__recreatioI18n = { app: 'pl', dicts: { ${parts.join(', ')} }, loading: {}, loader: null, version: 1, listeners: new Set() };\n`);
writeFileSync(join(work, 'entry.ts'), `import './dicts';\nimport ${lit(join(HERE, 'harness/extraQuestion.tsx'))};\n`);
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
  const shot = async (name) => { if (SHOTS !== null) { await b.sleep(400); await b.shot(join(SHOTS, `${name}.png`)); } };
  /** What stands over and under the question now. */
  const see = () => b.eval(`(() => {
    const face = document.querySelector('.cg-face'), head = document.querySelector('.cg-askhead'), skip = document.querySelector('[data-card-skip="extra"]');
    const r = skip === null ? null : skip.getBoundingClientRect();
    return {
      text: face === null ? '' : face.textContent, label: document.querySelector('[data-ask-extra-label]')?.textContent ?? null,
      share: head === null ? null : head.querySelector('[data-ask-share]').dataset.askShare, numbers: head === null ? null : /\\d/.test(head.textContent) || document.querySelector('.cg-askhead [data-ask-counter]') !== null,
      skip: skip === null ? null : { says: skip.textContent, high: r.height >= 43.5, inside: r.left >= 0 && r.right <= innerWidth, quiet: skip.classList.contains('wk-link-btn') && !skip.classList.contains('wk-btn'), font: parseFloat(getComputedStyle(skip).fontSize) >= 12 },
      why: document.querySelector('.cg-why')?.textContent ?? null, reason: document.querySelector('.cg-why')?.dataset.why ?? null
    };
  })()`);
  const has = (words) => b.until(`document.querySelector('.cg-face:not(.is-past)')?.textContent.includes(${JSON.stringify(words)}) === true && document.querySelector('.cg-options button:not(:disabled)') !== null`);
  const press = (sel) => b.eval(`(() => { const x = document.querySelector(${JSON.stringify(sel)}); if (x === null) return false; x.click(); return true; })()`);
  const answer = async (right) => { await press(`.cg-options-two .cg-option:nth-child(${right ? 1 : 2})`); await b.until("document.querySelector('.cg-options button:not(:disabled)') === null"); await b.sleep(150); };
  const next = () => press('[data-card-next]');
  const kept = () => b.eval('window.__x()');
  const open = async (query) => { await b.open(query, 300); return b.until("document.querySelector('.cg-face') !== null || document.getElementById('err') !== null", 20_000); };
  const LINK = { says: 'Dalej bez tego pytania', high: true, inside: true, quiet: true, font: true };

  /* -- P. a path ------------------------------------------------------------------------------------------------------------ */
  await open('at=path&lang=de');
  check('P the path opens at its first question', [await has('tych samych'), await b.eval("document.getElementById('err')?.textContent ?? ''")], [true, '']);
  const one = await see();
  check('P over a question: a bar, no number, no label, no link of an extra question', [one.numbers, one.share, one.label, one.skip], [false, '0.00', null, null]);
  await answer(false);
  const bar = (await see()).share;
  await shot('path-1-answered');
  await next();
  check('P wrong, and the question names "needs": one extra question about it', await has('Dwa i dwa'), true);
  const extra = await see();
  check('P it is labelled "dodatkowe pytanie", the bar stands still, the quiet link is there', [extra.label, extra.share, extra.numbers, extra.skip], ['dodatkowe pytanie', bar, false, LINK]);
  await shot('path-2-extra');
  await press('[data-card-skip="extra"]');
  check('P left out: the path goes on with its next question', await has('razy zero'), true);
  check('P … nothing was recorded for it', await kept(), [['needs', 0]]);
  await answer(false);
  const bar2 = (await see()).share;
  await next();
  check('P a question that names nothing: only its help (the slide), no extra question about the topic below', [await b.until("document.querySelector('[data-flow-remedial]') !== null"), await b.eval("document.querySelector('[data-flow-implied-check]') === null")], [true, true]);
  await b.eval("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))");
  check('P … then its check question', await has('Jeden razy siedem'), true);
  const help = await see();
  check('P the check question after the help: labelled, bar still, the same link', [help.label, help.share, help.skip], ['dodatkowe pytanie', bar2, LINK]);
  await shot('path-3-help');
  await press('[data-card-skip="extra"]');
  check('P left out: on to the next question, nothing recorded', [await has('dwadzieścia'), await kept()], [true, [['needs', 0], ['plain', 0]]]);
  const three = await see();
  check('P … which counts again: no label', [three.label, Number(three.share) >= Number(bar2)], [null, true]);
  await answer(false);
  await next();
  check('P "covers" brings the covered question', await has('Trzy razy'), true);
  await answer(true);
  check('P … answered, it counts like any answer', (await kept()).slice(-1), [['easy', 1]]);

  /* -- R. a repetition ------------------------------------------------------------------------------------------------------- */
  const review = async (first, at = 'review') => { await open(`at=${at}&lang=de&first=${first}`); await b.until("document.querySelector('.cg-options button:not(:disabled)') !== null"); await answer(false); const n = (await kept()).length; await next(); await b.sleep(500); return n; };
  const before = await review('needs');
  check('R wrong, and the question names "needs": the extra question', await has('Dwa i dwa'), true);
  const r = await see();
  check('R it says why in the language of the base, not of the app', [r.reason, r.why.includes('Dodatkowe pytanie — o to, na czym buduje zła odpowiedź'), /Prüfung|Zusatzfrage/.test(r.why)], ['check', true, false]);
  check('R … nothing about a new topic, and the quiet link', [/nowy temat/i.test(r.text), r.skip], [false, LINK]);
  await shot('review-extra');
  await press('[data-card-skip="extra"]');
  check('R left out: back to the wrong question or on, nothing recorded', [await b.until("document.querySelector('.cg-why')?.dataset.why !== 'check'"), (await kept()).length], [true, before]);
  await review('plain');
  check('R a question that names nothing brings none', (await see()).reason === 'check', false);
  await review('covers');
  check('R "covers" names something never met: none', [(await see()).reason === 'check', (await see()).text.includes('Trzy razy')], [false, false]);
  await review('needs', 'class');
  check('R in a class run only the extra question can be left out', (await see()).skip, LINK);
  if (SHOTS !== null) { await open('at=path&lang=pl&dark=1'); await has('tych samych'); await answer(false); await next(); await has('Dwa i dwa'); await shot('path-2-extra-dark'); }
  check('no errors on the page', b.problems, []);
} finally {
  await b.close();
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
