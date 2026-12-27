/**
 * 2026-12-27 (owner) — A NUMBER QUESTION WITH THE CALCULATOR IN THE ARENA, on the real world screen (`fixtures/world-story-page.tsx`,
 * `calc=1`: one tower with five number questions — "calculator" true / false, "mode" calculator / estimate / mental; in memory, a local
 * learner, no network), upright (390x844) and across (844x390, 740x330: a browser's bars take the rest):
 * <code>
 *   one input, one "Check", the calculator open or not; no "$" in any text
 *   the calculator open stands where the arena stood, the tries stay seen; upright under them, across beside the question; the question
 *   begins at its top, its input and "Check" are in the picture and nothing lies over them
 *   its keys are the keyboard of the field (inputmode="none"); closed: the system's number keys; ↵ checks
 *   the next question: an empty calculator, still open; closing it brings the arena back
 *   "calculator": false or the mode estimate / mental: no button; the mode's word beside the input
 * </code>
 *   node scripts/app-wm-calculator-check.mjs [shots-dir|-] [WxH]      (one size: about 20 s)
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch } from './harness/cdp.mjs';
import { buildPage } from './harness/build.mjs';

const shots = (process.argv[2] ?? '-') === '-' ? null : process.argv[2];
const sizes = (process.argv[3] === undefined ? ['390x844', '844x390', '740x330'] : [process.argv[3]]).map((s) => s.split('x').map(Number));
let passed = 0, failed = 0;
const check = (name, ok, detail = '') => { if (ok) passed += 1; else failed += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === '' ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`); };
const dir = await mkdtemp(join(tmpdir(), 'wm-calc-'));
const pre = `(function(){try{localStorage.clear();sessionStorage.clear();localStorage.setItem("cg-wm-graphics","simple");}catch(e){}Element.prototype.requestFullscreen=function(){return Promise.resolve()};})()`;
const page = await buildPage(dir, 'world-story', join(process.cwd(), 'scripts/fixtures/world-story-page.tsx'), { pre, body: 'margin:0;padding:0' });

/** What the arena shows now. */
const NOW = `(() => {
  const duel = document.querySelector('.rg-duel'); if (!duel) return null;
  const live = (e) => e.closest('.cg-ch-gone') === null, r = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
  const all = (s) => [...document.querySelectorAll(s)].filter(live), card = duel.querySelector('.rg-duel-card');
  const over = (e) => { if (!e) return null; const b = e.getBoundingClientRect(), at = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return at !== null && (at === e || e.contains(at) || at.contains(e)); };
  const texts = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if (n.data.includes('$') && n.parentElement.closest('script, style, annotation') === null) texts.push(n.data.slice(0, 60));
  const field = all('.rg-duel-card input')[0] ?? null, go = all('.rg-duel-card button').filter((x) => x.textContent.trim() === 'Sprawdź');
  const dock = document.querySelector('.calc-dock'), arena = duel.querySelector('.cg-arena'), tries = duel.querySelector('.rg-tries');
  const face = all('.rg-duel .cg-face')[0], keys = [...document.querySelectorAll('.calc-pad .calc-key')].map(r);
  return { ask: all('[data-ch-ask]')[0]?.dataset.chAsk ?? null, inputs: all('input:not([type=hidden])').filter((x) => x.offsetParent !== null).length, checks: [...document.querySelectorAll('button')].filter((x) => live(x) && x.textContent.trim() === 'Sprawdź').length, dollars: texts,
    calc: all('.rg-duel-card [data-calc-open]').length, mode: all('.rg-duel-card [data-card-mode]')[0]?.textContent ?? null, value: field?.value ?? null, inputmode: field?.inputMode ?? null,
    lines: document.querySelectorAll('.calc-line').length, draft: document.querySelector('[data-calc-draft] .calc-tok') !== null, undo: document.querySelector('.calc-tool[aria-label]:not(:disabled):not(.calc-close)') !== null,
    card: r(card), dock: r(dock), arena: arena ? getComputedStyle(arena).visibility : null, tries: r(tries), triesFree: over(tries), field: r(field), fieldFree: over(field), go: r(go[0]), goFree: over(go[0]),
    face: r(face), scroll: card.scrollTop, keys: keys.length, key: keys.length ? [Math.min(...keys.map((k) => k.w)), Math.min(...keys.map((k) => k.h))] : null, lastKey: keys.length ? Math.max(...keys.map((k) => k.b)) : null,
    verdict: all('.rg-duel-card [data-verdict]')[0]?.dataset.verdict ?? null, next: r(all('.rg-duel-card [data-card-next]')[0]), h: innerHeight, wd: innerWidth, side: document.documentElement.scrollWidth - innerWidth }; })()`;

for (const [W, H] of sizes) {
  const across = W > H, tag = `${W}x${H}`;
  const b = await launch({ page, width: W, height: H, touch: true });
  const J = async (x) => { const v = await b.eval(`JSON.stringify(${x})`); return v === undefined ? null : JSON.parse(v); };
  let pics = 0;
  const pic = async (n) => { if (shots !== null) { pics += 1; await b.shot(join(shots, `calc-${tag}-${String(pics).padStart(2, '0')}-${n}.png`)); } };
  const tap = async (sel) => { const p = await J(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.closest('.cg-ch-gone') === null); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`); if (p === null) return false; await b.touch('touchStart', [p]); await b.touch('touchEnd', []); await b.sleep(120); return true; };
  const key = (label) => tap(`.calc-pad [data-calc-key="${label}"]`);
  try {
    await b.open('gfx=simple&motion=off&levels=1&calc=1', 400);
    await b.until(`document.querySelector('[data-world-gate="open"]') !== null`, 60000);
    await b.sleep(800);
    await b.eval(`document.querySelector('.cg-wm-list > summary')?.click()`);
    await b.sleep(250);
    await b.eval(`[...document.querySelectorAll('[data-world-list-place] .cg-ref')].find((x) => x.textContent === 'Voltage')?.click()`);
    await b.until(`!!document.querySelector('.rg-box [data-rg-challenge]')`, 5000);
    await b.sleep(400);
    await pic('box');
    const order = await J(`[...document.querySelectorAll('.rg-box [data-rg-action]')].map((x) => x.dataset.rgAction)`);
    check(`${tag}: the box of a tower: learn first, "only this tower" last`, order.indexOf('getToKnow') >= 0 && order.indexOf('getToKnow') < order.indexOf('challenge'), order);
    await b.eval(`document.querySelector('.rg-box [data-rg-action=challenge]').click()`);
    const seen = [];
    let opened = false;
    for (let i = 0; i < 5; i += 1) {
      if (!await b.until(`(() => { const x = ${NOW}; return x !== null && x.go !== null && x.ask !== ${JSON.stringify(seen.at(-1)?.ask ?? null)}; })()`, 9000)) break;
      await b.sleep(350);
      let s = await J(NOW);
      seen.push({ ask: s.ask, calc: s.calc, mode: s.mode });
      const n = `${tag} question ${i + 1} (${s.mode ?? 'no word'}, ${s.calc === 1 ? 'with' : 'without'} calculator)`;
      const once = (x, what) => check(`${n}: ${what} — one input, one "Check", no "$", both free and in the picture`, x.inputs === 1 && x.checks === 1 && x.dollars.length === 0 && x.fieldFree && x.goFree && x.go.b <= x.h && x.field.y >= 0 && x.side <= 0, { inputs: x.inputs, checks: x.checks, dollars: x.dollars, field: x.field, go: x.go, free: [x.fieldFree, x.goFree], card: x.card, side: x.side });
      if (s.calc === 0) {
        if (!opened) once(s, 'asked');
        check(`${n}: no dock, the arena stands`, s.dock === null && s.arena === 'visible', { dock: s.dock, arena: s.arena });
        check(`${n}: the usual number keys`, s.inputmode === 'decimal', s.inputmode);
        await pic('without');
        await tap('.rg-duel-card input');
        await b.send('Input.insertText', { text: '63' });
        await tap('.rg-duel-card .cg-answer button[type=submit]');
      } else {
        if (opened) check(`${n}: the calculator is still open and empty`, s.dock !== null && s.lines === 0 && !s.draft && s.value === '', { dock: s.dock, lines: s.lines, draft: s.draft, value: s.value });
        else { once(s, 'asked'); check(`${n}: closed: the usual number keys`, s.inputmode === 'decimal' && s.dock === null, s.inputmode); await tap('.rg-duel-card [data-calc-open]'); opened = true; }
        await b.sleep(250);
        s = await J(NOW);
        await pic('open');
        once(s, 'the calculator open');
        check(`${n}: it stands in the arena's place, ${across ? 'beside' : 'above'} the question, the tries seen`, s.arena === 'hidden' && s.tries !== null && s.triesFree && s.tries.b <= s.dock.y + 1 && (across ? s.dock.r <= s.card.x + 1 && s.card.w >= W * 0.4 : s.dock.b <= s.card.y + 1) && s.lastKey <= s.dock.b && s.dock.b <= s.h, { arena: s.arena, tries: s.tries, dock: s.dock, card: s.card, lastKey: s.lastKey });
        check(`${n}: the question begins at its top; its keys are a finger wide`, s.scroll === 0 && s.face.y >= s.card.y && s.key[0] >= 40 && s.key[1] >= (H < 400 ? 32 : 36), { scroll: s.scroll, face: s.face, card: s.card, key: s.key });
        check(`${n}: no system keyboard on the field`, s.inputmode === 'none', s.inputmode);
        for (const k of ['6', '×', '3', '6', '0', '0', '↵']) await key(k);
        await tap('.rg-duel-card input');
        for (const k of ['6', '3', ',', '⌫']) await key(k);
        s = await J(NOW);
        check(`${n}: the keys write the calculation, then — after a tap into the field — the answer`, s.lines === 1 && s.value === '63' && s.inputmode === 'none', { lines: s.lines, value: s.value });
        await pic('written');
        if (seen.filter((x) => x.calc === 1).length === 1) {
          await tap('.calc-dock .calc-close');
          await b.sleep(150);
          s = await J(NOW);
          check(`${n}: closed: the arena is back, the answer stays, the usual number keys`, s.dock === null && s.arena === 'visible' && s.value === '63' && s.inputmode === 'decimal', { dock: s.dock, arena: s.arena, value: s.value, mode: s.inputmode });
          await tap('.rg-duel-card [data-calc-open]');
          s = await J(NOW);
          check(`${n}: opened again for the same question: its calculation is still there`, s.lines === 1 && s.value === '63', { lines: s.lines, value: s.value });
          await tap('.rg-duel-card input');
        }
        await key('↵');
      }
      await b.until(`(() => { const x = ${NOW}; return x !== null && x.verdict !== null; })()`, 3000);
      await b.sleep(300);
      s = await J(NOW);
      check(`${n}: checked (${s.calc === 0 && !opened ? '"Check"' : '↵ or "Check"'}); "Next" in the picture`, s.verdict === 'right' && s.next !== null && s.next.b <= s.h && s.next.y >= 0, { verdict: s.verdict, next: s.next, value: s.value });
      await pic('checked');
      await tap('.rg-duel-card [data-card-next]');
      if (i === 2 && s.dock !== null) opened = true;
    }
    check(`${tag}: five questions of this tower alone, every kind`, seen.length === 5 && new Set(seen.map((x) => `${x.calc}|${x.mode}`)).size === 5, seen);
    const word = (m) => seen.find((x) => x.mode === m)?.calc;
    check(`${tag}: the words: "Oszacuj" and "W pamięci" without, "Z kalkulatorem" with the calculator`, word('Oszacuj') === 0 && word('W pamięci') === 0 && word('Z kalkulatorem') === 1, seen);
    if (b.problems.length > 0) check(`${tag}: no script errors`, false, b.problems.slice(0, 3));
  } finally { await b.close(); }
}
await rm(dir, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
