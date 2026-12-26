/**
 * 2026-12-24 — THE SCREEN OF THE LABORATORY (documentation/cogita-workspaces/SCREEN-ORDER.md §12), on a real worksheet bench in a real
 * browser: the page (scripts/fixtures/bench/sheet.tsx) is the real `WorkspaceShell` laying the real `WorksheetBench` over the synthetic
 * world of `fixtures/bench-tasks.mjs` (a text lab, a circuit lab), in Polish and German, at 360×740, 390×844, 844×390 and 1280×800:
 *   1. nothing unfolded: the object has ≥ 90 % of the height, only the circles lie on it, the message line is the only row
 *   2. two tasks worked in turns (B finished, then A) without opening the panel: both done, both segments of the circle done
 *   3. one action finishes a task that opens another one which already holds: both done
 *   4. the five states (hand, box, tool, pick, tasks) and back; a tool put away with the button, with Esc and by finishing a task
 *   5. connect, disconnect, undo, redo — with another tool in the hand too
 *   6. one tap on a tile takes the tool; every tool two taps away; a value changed three times in a row with three taps
 *   7. list, unfold, tree, unfold, materials, close — same on phone and computer
 *   8. an `alone` task on a bench of its own; afterwards the shared bench exactly as it was
 *   9. a bench stored by the version before opens with everything in it (a stored v2 state laid in before the page opens)
 *  11. 2026-12-26 — the tools the open tasks need, each with its sentence; a task done again: three levels, 24 hours, what lies ready, the
 *      shared bench as it was; it goes on after a reload; from a free workshop too
 *  §6  tasks do not disturb each other ("exactly two groups" while a third group exists); the time of one judgement (`data-wsb-judge-ms`)
 *
 * SHOTS=<dir> writes the pictures (default: documentation/cogita-workspaces/pictures/SCREEN). No browser: FAIL, unless NO_BROWSER=1.
 * VERBOSE=1 prints every passed check with what it measured.
 */
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { Browser, findBrowser } from '../mcp/cdp.mjs';
import { againSheet, benchTasksCourse } from './fixtures/bench-tasks.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FE = join(HERE, '..');
const SHOTS = process.env.SHOTS ?? join(FE, '..', 'documentation/cogita-workspaces/pictures/SCREEN');
mkdirSync(SHOTS, { recursive: true });
const VERBOSE = process.env.VERBOSE === '1';
const fails = [];
let passed = 0;
const ok = (cond, label) => { if (cond) { passed += 1; if (VERBOSE) console.log('  ok  ', label); } else { fails.push(label); console.log('  FAIL', label); } };

const { build } = createRequire(join(FE, 'package.json'))('esbuild');
const lit = (p) => JSON.stringify(p.replace(/\\/g, '/'));

async function buildPage(out) {
  let dsrc = '';
  const parts = {};
  for (const lang of ['pl', 'en', 'de']) {
    parts[lang] = [];
    for (const f of readdirSync(join(FE, 'src/locales', lang)).filter((x) => x.endsWith('.json'))) {
      const id = `${lang}_${f.slice(0, -5).replace(/\W/g, '_')}`;
      dsrc += `import ${id} from ${lit(join(FE, 'src/locales', lang, f))};\n`;
      parts[lang].push(`${JSON.stringify(f.slice(0, -5))}: ${id}`);
    }
  }
  dsrc += `(globalThis as any).__recreatioI18n = { app: 'pl', dicts: { ${['pl', 'en', 'de'].map((l) => `${l}: { ${parts[l].join(', ')} }`).join(', ')} }, loading: {}, loader: null, version: 1, listeners: new Set() };\n`;
  writeFileSync(join(out, 'dicts.ts'), dsrc);
  writeFileSync(join(out, 'entry.ts'), `import './dicts';\nimport ${lit(join(HERE, 'fixtures/bench/sheet.tsx'))};\n`);
  await build({
    entryPoints: { sheet: join(out, 'entry.ts') }, bundle: true, format: 'iife', platform: 'browser', outdir: join(out, 'out'), logLevel: 'error',
    jsx: 'automatic', nodePaths: [join(FE, 'node_modules')], splitting: false,
    loader: { '.json': 'json', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty', '.jpg': 'empty', '.webp': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' }
  });
  /* `?keep=1`: the page keeps localStorage (a bench laid in before); else it starts empty */
  const pre = `(function(){var q=new URLSearchParams(location.search);try{if(q.get('keep')!=='1')localStorage.clear();}catch(e){}
window.__course=${JSON.stringify(screenCourse())};})()`;
  const html = join(out, 'sheet.html');
  writeFileSync(html, `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><link rel="stylesheet" href="out/sheet.css"></head><body><div id="root"></div><script>${pre}</script><script src="out/sheet.js"></script></body></html>`);
  return html;
}

/**
 * THE WORLD OF THE CHECK: the two laboratories of `bench-tasks.mjs` and one small worksheet of its own (`@bt/ws/screen`) whose tasks
 * are made for the steps of §12 — two independent tasks (A, B), one that opens after A and already holds (C), two tasks of groups that
 * must not disturb each other ("exactly two groups" beside a third group of another task), and a task done alone. Neutral sentences.
 */
function screenCourse() {
  const course = benchTasksCourse();
  const verses = [
    { loc: '1', text: 'O piątej piekarz rozpala piec.' },
    { loc: '2', text: 'Potem niesie chleb do sklepu.' },
    { loc: '3', text: 'Kot tylko patrzy z okna.' },
    { loc: '4', text: 'Wieczorem piekarz myje blachy.' }
  ];
  course.worksheets.push({
    ref: '@bt/ws/screen', name: 'Piekarnia (test ekranu)', subject: 'Test',
    brief: { objective: 'Zaznacz, co robi piekarz, a czego nie robi.' },
    resources: [{ id: 'r-note', name: 'Notatka', kind: 'document', text: 'Cztery zdania napisane dla tego sprawdzenia.' }],
    bench: { objects: [{ name: 'text', sort: 'text', label: 'Piekarnia', drawing: { size: [360, 360], alt: 'Cztery zdania o piekarni', elements: [{ type: 'world' }], world: { kits: ['@test/tekst'], texts: [{ id: 'p', loc: '1-4', label: 'Piekarnia', verses }] } } }] },
    targets: {
      fire: { label: 'Piec', places: [{ id: 'f', text: 'p', loc: '1', words: [3, 5] }] },
      bread: { label: 'Chleb', places: [{ id: 'b', text: 'p', loc: '2', words: [2, 3] }] },
      cat: { label: 'Kot', places: [{ id: 'c', text: 'p', loc: '3', words: [1, 3] }] }
    },
    phases: [{ id: 'p1', name: 'Piekarnia', purpose: 'core', tasks: [
      { id: 'a', title: 'Coś w zdaniu 1', lay: ['text'], goal: [{ when: "len(segments(p, '1')) >= 2", label: 'Dwa miejsca w zdaniu 1' }] },
      { id: 'b', title: 'Coś w zdaniu 2', lay: ['text'], goal: [{ when: "len(segments(p, '2')) >= 2", label: 'Dwa miejsca w zdaniu 2' }] },
      { id: 'c', title: 'Znowu zdanie 1', needs: ['a'], lay: ['text'], goal: [{ when: "len(segments(p, '1-2')) >= 1", label: 'Coś w zdaniach 1–2' }] },
      { id: 'two', title: 'Dokładnie dwie grupy', lay: ['text'], goal: [{ when: "found('fire')", label: 'Piec w grupie' }, { when: "found('bread')", label: 'Chleb w grupie' }, { when: 'len(groups()) == 2', label: 'Dokładnie dwie grupy' }] },
      { id: 'third', title: 'Grupa kota', lay: ['text'], goal: [{ when: "found('cat')", label: 'Kot w grupie' }] },
      { id: 'own', title: 'Sam: zdanie 4', alone: true, lay: ['text'], goal: [{ when: "len(segments(p, '4')) >= 1", label: 'Jedno miejsce w zdaniu 4' }] }
    ] }]
  });
  /* one task only: after it everything is done (the sign's last form) */
  const last = course.worksheets.at(-1);
  course.worksheets.push({ ...last, ref: '@bt/ws/one', name: 'Piekarnia (jedno zadanie)', phases: [{ id: 'p1', name: 'Piekarnia', purpose: 'core', tasks: [{ id: 'a1', title: 'Coś w zdaniu 1', lay: ['text'], goal: [{ when: "len(segments(p, '1')) >= 1", label: 'Miejsce w zdaniu 1' }] }] }] });
  /* 2026-12-26 — a task that links (two links: one does not finish it): only then do the tools that link stand in the box */
  course.worksheets.push({ ...last, ref: '@bt/ws/link', name: 'Piekarnia (łączenie)', phases: [{ id: 'p1', name: 'Piekarnia', purpose: 'core', tasks: [{ id: 'l1', title: 'Dwa połączenia', lay: ['text'], goal: [{ when: "count(links('citation')) >= 2", label: 'Dwa połączenia' }] }] }] });
  course.worksheets.push(againSheet());
  return course;
}

const HELPERS = `(() => {
  const R = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
  const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const q = (s) => document.querySelector(s);
  const qa = (s) => [...document.querySelectorAll(s)];
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 40))));
  const wait = async (f, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = f(); if (v) return v; await frame(); } return null; };
  const click = async (s) => { const e = typeof s === 'string' ? q(s) : s; if (!e) throw new Error('nothing at ' + s); e.click(); await frame(); };
  const key = async (k, o = {}) => { window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o })); await frame(); };
  const mode = () => q('.bn')?.dataset.bnMode ?? null;
  const ws = () => q('.wsb')?.dataset ?? {};
  const ring = () => qa('.bn-ring-seg').map((e) => [...e.classList].find((c) => c.startsWith('is-') && c !== 'is-started')?.slice(3));
  const line = () => q('.bn-line [role=status]')?.textContent ?? '';
  /* a word of the text by what it says (the n-th such word) */
  const word = (txt, n = 0) => qa('[data-tx] [data-w]').filter((e) => e.textContent.replace(/[^\\p{L}]/gu, '') === txt)[n] ?? null;
  const tile = (txt) => qa('[data-bn-entry]').find((e) => e.textContent.includes(txt)) ?? null;
  window.__h = { R, vis, q, qa, frame, wait, click, key, mode, ws, ring, line, word, tile };
})()`;

if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') { console.log('SKIP app-screen-check: no browser (NO_BROWSER=1)'); process.exit(0); }
  console.error('FAIL app-screen-check: no Edge/Chrome found (BROWSER_EXE), or NO_BROWSER=1 to skip.');
  process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), 'screen-check-'));
let browser = null;
const SIZES = [[360, 740], [390, 844], [844, 390], [1280, 800]];
try {
  const html = await buildPage(work);
  const url = (params) => `${pathToFileURL(html).href}?${new URLSearchParams(params)}`;
  browser = await Browser.launch();
  const page = await browser.newPage({ width: 390, height: 844, mobile: true });
  let opened = 0;
  const open = async (params, size = [390, 844]) => {
    await page.setViewport({ width: size[0], height: size[1], mobile: size[0] < 900 });
    /* a new address every time: the same address twice would not load the page again */
    await page.navigate(url({ ...params, n: String(++opened) }));
    await page.evaluate(HELPERS);
    await page.evaluate('new Promise((r, no) => { const end = Date.now() + 30000; const go = () => (document.querySelector(".bn .bn-work") ? r() : Date.now() > end ? no(new Error("the bench did not appear: " + document.body.innerText.slice(0, 300))) : setTimeout(go, 40)); go(); })');
    await page.evaluate('__h.frame()');
  };
  const ev = (src) => page.evaluate(`(async () => { const h = __h; ${src} })()`);
  const shot = async (name) => writeFileSync(join(SHOTS, `${name}.png`), await page.screenshot());
  /* everything the step script wants: in fixtures/bench/screen-steps.mjs */
  const { steps } = await import(pathToFileURL(join(HERE, 'fixtures/bench/screen-steps.mjs')).href);
  await steps({ open, ev, shot, ok, SIZES, page, VERBOSE });
} catch (e) {
  fails.push(`CRASH ${e instanceof Error ? e.stack : String(e)}`);
  console.log('  CRASH', e instanceof Error ? e.stack : e);
} finally {
  if (browser !== null) await browser.close().catch(() => {});
  try { rmSync(work, { recursive: true, force: true }); } catch { /* held */ }
}
console.log(fails.length === 0 ? `app-screen-check: ${passed} passed (pictures in ${SHOTS})` : `app-screen-check: ${fails.length} failed, ${passed} passed`);
process.exit(fails.length === 0 ? 0 : 1);
