/**
 * 2026-12-27 — THE BIG SCREEN (documentation/LITURGY.md, „On the screen"): every shape of a song (2–12 lines, short and long lines, with and without a
 * refrain) on four screens, measured in a browser over invented texts (`harness/liturgyShow.tsx`): no step cut without its „1/2", no letters under the
 * limit, nothing outside the screen, every word shown, and how much of the screen is used. Then the keys, a psalm, a reading, an exchange.
 *
 *   node scripts/app-liturgy-show-check.mjs [shots-dir]
 */
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = process.argv[2] ?? null;
if (SHOTS !== null) await mkdir(SHOTS, { recursive: true });
let failed = 0, passed = 0;
const check = (name, got, want = true) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; return; }
  failed += 1; if (failed <= 40) console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
};
if (findBrowser() === null) { console.error('FAIL no browser found'); process.exit(1); }
const work = await mkdtemp(join(tmpdir(), 'app-liturgy-show-'));
const page = await buildPage(work, 'liturgyShow', join(HERE, 'harness/liturgyShow.tsx'), { lang: 'pl' });
const b = await launch({ page, width: 1280, height: 720 });
/** What is on the screen now: letters, rows, what is cut, what is outside, how much is used. */
const LOOK = `(() => {
  const show = document.querySelector('.lit-show'), body = show.querySelector('.lit-show-body');
  const box = show.getBoundingClientRect();
  const steps = [...show.querySelectorAll('.lit-show-step')].map((s) => {
    const rows = [...s.querySelectorAll('.lit-show-row')], r = s.getBoundingClientRect(), end = rows.at(-1).getBoundingClientRect();
    return { step: Number(s.dataset.showStep), half: s.dataset.showHalf ?? '', rows: rows.length, hang: rows.filter((x) => x.classList.contains('is-hang')).length, words: rows.map((x) => x.textContent.trim()).join(' ').replace(/\\s+/g, ' '),
      left: r.left, right: Math.max(...rows.map((x) => x.getBoundingClientRect().right)), top: r.top, bottom: r.bottom, ends: s.querySelector('.lit-show-end') !== null, last: s.querySelector('.is-last') !== null, label: s.querySelector('.lit-show-label')?.textContent ?? '', bar: s.classList.contains('is-refrain') };
  });
  const size = parseFloat(getComputedStyle(body).fontSize), row = parseFloat(getComputedStyle(body).lineHeight);
  const l = Math.min(...steps.map((s) => s.left)), r = Math.max(...steps.map((s) => s.right)), t = Math.min(...steps.map((s) => s.top)), d = Math.max(...steps.map((s) => s.bottom));
  const strip = body.getBoundingClientRect();
  return { how: show.dataset.show, size, row, steps, inside: l >= box.width * 0.02 && r <= box.width * 0.98 && t >= strip.top - 1 && d <= strip.bottom + 1, over: steps.some((a, i) => steps.some((c, k) => k > i && a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1)),
    width: (r - l) / box.width, height: (d - t) / box.height, foot: show.querySelector('.lit-show-foot').textContent, top: show.querySelector('.lit-show-top').textContent };
})()`;
const SCREENS = [[1280, 720], [1920, 1080], [1024, 768], [390, 844]];
const used = {};
try {
  await b.open('lang=pl', 100);
  check('opens', await b.until('document.body.id === "ready"', 20000));
  for (const [w, h] of SCREENS) {
    await b.size(w, h, w < 700);
    const least = Math.min(w, h) / 14, name = `${w}×${h}`;
    for (const whole of [false, true]) {
      await b.eval(`localStorage.setItem('recreatio.show', '${JSON.stringify({ whole })}')`);
      for (let lines = 2; lines <= 12; lines++) for (const long of [false, true]) for (const refrain of [0, 2, 4]) {
        const at = `${name}, ${lines} ${long ? 'long' : 'short'} lines, refrain ${refrain}, ${whole ? 'whole' : 'one'}`;
        await b.eval(`window.show(${JSON.stringify({ lines, long, refrain, stanzas: 3 })})`);
        const seen = [];
        let guard = 0, last = '';
        for (;;) {
          const v = await b.eval(LOOK);
          seen.push(v);
          check(`${at}: inside the screen`, v.inside);
          check(`${at}: nothing over one another`, v.over, false);
          check(`${at}: letters not under the limit`, v.row >= least * 0.985);
          if (v.how === 'near') break;
          await b.key('ArrowRight');
          const now = await b.eval(`(() => { const s = document.querySelector('.lit-show-body').textContent + document.querySelector('.lit-show-foot').textContent; return s; })()`);
          if (now === last || (guard += 1) > 60) break;
          last = now;
        }
        const pages = seen.filter((v, i) => i === 0 || JSON.stringify(v.steps) !== JSON.stringify(seen[i - 1].steps));
        const key = `${name} ${pages[0].how}`;
        (used[key] ??= []).push(...pages.map((p) => ({ w: p.width, h: p.height, max: Math.max(p.width, p.height), row: p.row / Math.min(w, h) })));
        /* Every step whole — or with its number of the half; and all stanzas there, the refrain after each. */
        const blocks = pages.flatMap((p) => p.steps);
        const order = [];
        for (const s of blocks) if (s.half === '' || s.half.startsWith('1/')) order.push(s.step);
        const steps = refrain > 0 ? 6 : 3;
        check(`${at}: every step, in order`, order, pages[0].how === 'near' ? (refrain > 0 ? [0, 1, 2, 4] : [0, 1, 2]) : Array.from({ length: steps }, (_, i) => i));
        for (const s of blocks) {
          const lineCount = refrain > 0 && s.step % 2 === 1 ? refrain : lines;
          check(`${at}: step ${s.step} is not cut without its half (${s.half})`, s.half !== '' || s.rows - s.hang === lineCount);
          if (s.half !== '') { const [i, n] = s.half.split('/').map(Number); check(`${at}: half ${s.half} — never one row alone`, s.rows > 1); check(`${at}: only the last half has the end`, s.ends, i === n); check(`${at}: the half says so`, s.label.includes(s.half)); }
          else check(`${at}: a step has its end`, s.ends);
          check(`${at}: the number or Ref. at the left`, s.label.startsWith(refrain > 0 && s.step % 2 === 1 ? 'Ref.' : String(refrain > 0 ? s.step / 2 + 1 : s.step + 1)));
          check(`${at}: the refrain has its bar`, s.bar, refrain > 0 && s.step % 2 === 1);
        }
        for (const s of new Set(blocks.map((x) => x.step))) {
          const mine = blocks.filter((x) => x.step === s && x.half !== '');
          if (mine.length > 0) check(`${at}: the halves follow one another`, mine.map((x) => x.half), mine.map((_, i) => `${i + 1}/${mine.length}`));
        }
        if (pages[0].how === 'far') check(`${at}: the last one is recognisable`, blocks.at(-1).last);
        if (SHOTS !== null && [[4, false, 2], [4, true, 4], [8, true, 0], [12, true, 4], [12, false, 0]].some(([l, g, r]) => l === lines && g === long && r === refrain)) {
          await b.eval(`window.show(${JSON.stringify({ lines, long, refrain, stanzas: 3 })})`);
          await b.shot(join(SHOTS, `${w}-${whole ? 'whole' : 'one'}-${lines}${long ? 'long' : 'short'}${refrain}.png`));
        }
      }
    }
  }
  /* Other texts, and a selection of two. */
  await b.size(1920, 1080);
  for (const whole of [false, true]) {
    await b.eval(`localStorage.setItem('recreatio.show', '${JSON.stringify({ whole })}')`);
    for (const kind of ['psalm', 'reading', 'preces']) {
      await b.eval(`window.showText('${kind}')`);
      const words = [];
      let last = '';
      for (let i = 0; i < 60; i++) {
        const v = await b.eval(LOOK);
        check(`${kind}: inside, large enough`, v.inside && v.row >= 1080 / 14 * 0.985 && !v.over);
        const now = v.steps.map((s) => `${s.words}${s.half}`).join('|');
        if (now === last) break;
        last = now; words.push(...v.steps.map((s) => s.words));
        if (SHOTS !== null && i === 0) await b.shot(join(SHOTS, `text-${kind}-${whole ? 'whole' : 'one'}.png`));
        if (v.how === 'near') break;
        await b.key('PageDown');
      }
      if (kind === 'psalm') check('psalm: all its verses', words.length, 12);
      if (kind === 'preces') check('the exchange: one line at a time, with who speaks', whole || words[0].startsWith('K.Strzeż'));
    }
  }
  await b.eval(`localStorage.setItem('recreatio.show', '${JSON.stringify({ whole: false })}')`);
  await b.eval('window.showTwo()');
  await b.key('ArrowRight'); await b.key('ArrowRight');
  check('„next" goes on to the next text', (await b.eval(LOOK)).top.startsWith('2'));
  await b.key('ArrowLeft');
  check('„back" goes to the end of the text before', await b.eval(LOOK).then((v) => [v.top.startsWith('1'), v.steps.at(-1).last]), [true, true]);
  await b.key('+');
  const large = await b.eval(LOOK);
  check('farther: larger letters are asked for', await b.eval('JSON.parse(localStorage.getItem("recreatio.show")).distance'), 5);
  check('… and kept', large.row >= 1080 / 12 * 0.985);
  await b.key('b');
  check('dark for a moment', await b.eval('document.querySelector(".lit-show-body") === null'));
  await b.key('b');
  await b.click(900, 10);
  check('a tap at the top opens the settings of this screen', await b.until('document.querySelector(".lit-show-settings") !== null', 3000));
  if (SHOTS !== null) await b.shot(join(SHOTS, 'settings.png'));
  check('no error in the console', b.problems, []);
} catch (e) { failed += 1; console.error(`FAIL ${e.stack ?? e}`); } finally { await b.close(); }
await rm(work, { recursive: true, force: true }).catch(() => undefined);
const mean = (list) => Math.round((list.reduce((a, x) => a + x, 0) / list.length) * 100);
for (const [key, list] of Object.entries(used)) console.log(`     ${key.padEnd(16)} pictures ${String(list.length).padStart(4)} · width used ${mean(list.map((x) => x.w))} % · height used ${mean(list.map((x) => x.h))} % · the fuller side ${mean(list.map((x) => x.max))} % · row height ${(list.reduce((a, x) => a + x.row, 0) / list.length * 100).toFixed(1)} % of the screen (least ${(100 / 14).toFixed(1)} %)`);
console.log(`app-liturgy-show-check: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
