/**
 * 2026-12-22 — THE WORLD ON THE ONE STAGE, DRIVEN (WORKBENCH-ORDER.md C.6, ledger W20): the real world screen (`WorldScreen` →
 * `WorldLandscape`, the harness of `app-wm-loading-check`: a synthetic Gospels-shaped world from `wmFixtures`, an in-memory store, a
 * local learner of this page only — nothing of a real world, no network) is played through and recorded as a row of pictures:
 * <code>
 *   1  the world opens on the stage at once (no question, no grey veil — M5), the map full screen with the one header
 *   2  a tower chosen → „Odkryj" → the way card → its first step: a story of the world runs as a place over the map
 *   3  the story is played (every „Dalej" until it ends or 12 steps) — the header names it and says where it lies
 *   4  coming out (‹): the map again, under the same camera, with what changed played back; ‹ again: out of the world
 * </code>
 * at 390×844, 844×390, 1280×800 and 360×780, in Polish.
 *
 *   node scripts/world-stage-drive.mjs <shots-dir>
 * Ends with 1 when a step does not hold.
 */
import { mkdirSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch } from './harness/cdp.mjs';
import { buildLoading } from './harness/build.mjs';

const shots = process.argv[2] ?? join(tmpdir(), 'world-stage-drive');
mkdirSync(shots, { recursive: true });
let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const dir = await mkdtemp(join(tmpdir(), 'world-stage-drive-'));
const page = await buildLoading(dir);
const SIZES = [[390, 844, true], [844, 390, true], [1280, 800, false], [360, 780, true]];
const api = await launch({ page, width: 390, height: 844 });
const J = async (x) => JSON.parse(await api.eval(`JSON.stringify(${x})`));
const top = () => J(`(() => { const l = [...document.querySelectorAll('[data-stage-layer]')].filter((x) => x.dataset.ready === '1' && x.getAttribute('aria-hidden') !== 'true').pop(); return l ? l.dataset.placeKind : null; })()`);
const head = () => J(`[document.querySelector('[data-stage-name]')?.textContent ?? '', document.querySelector('[data-stage-where]')?.textContent ?? '']`);
const settled = () => api.until(`[...document.querySelectorAll('[data-stage-layer]')].every((l) => l.dataset.ready === '1' && l.dataset.stageMoving === undefined)`, 8000);
try {
  for (const [w, h, mobile] of SIZES) {
    const tag = `${w}x${h}`;
    await api.size(w, h, mobile);
    await api.open('w=gospels&store=0&cards=0&code=0&learner=0&gfx=simple', 400);
    const open = await api.until(`document.querySelector('[data-world-gate="open"]') !== null`, 60000);
    await settled();
    await sleep(600);
    check(`1 ${tag} the world opens on the stage at once: the map is the place, no invitation`, [open, await top(), await J(`document.querySelectorAll('[data-stage-root]').length`), await J(`document.querySelector('[data-world-invite]') !== null`)], [true, 'map', 1, false]);
    await api.shot(join(shots, `C6-1-map-${tag}.png`));
    const mapMark = await J(`(() => { const c = document.querySelector('[data-world-canvas]'); if (c) c.__driveMark = 1; return !!c; })()`);
    /* 2 — a tower, „Odkryj", the way card, the first step (a story of the world). */
    const tower = await J(`(() => { const s = document.querySelector('.cg-wm-list > summary'); s?.click(); return true; })()`);
    await sleep(200);
    const picked = await J(`(() => { const rows = [...document.querySelectorAll('[data-world-list-place] .cg-ref')]; const b = rows[1] ?? rows[0]; b?.click(); return b?.textContent ?? null; })()`);
    await sleep(900);
    const lead = await api.until(`(() => { const b = document.querySelector('[data-world-lead]'); if (!b) return false; b.click(); return true; })()`, 4000);
    await sleep(700);
    let started = false;
    for (let i = 0; i < 6 && !started; i += 1) {
      started = await J(`(() => { const s = document.querySelector('[data-world-sheet-start], .cg-wm-sheet [data-world-step-start]'); if (s) { s.click(); return true; } const g = document.querySelector('[data-world-nav-go], [data-world-next-go], [data-world-go]'); if (g) { g.click(); } return false; })()`);
      await sleep(500);
      if (await J(`!!document.querySelector('[data-world-running]')`)) started = true;
    }
    await settled();
    await sleep(500);
    const run = await J(`document.querySelector('[data-world-running]')?.dataset.worldRunning ?? null`);
    check(`2 ${tag} a tower chosen (${picked}), led there, its first step runs as a place over the map`, [tower && lead, run !== null, (await J(`[...document.querySelectorAll('[data-stage-layer]')].map((l) => l.dataset.placeKind)`)).length >= 2], [true, true, true]);
    const [name, where] = await head();
    check(`3 ${tag} the header names the place and says where it lies`, [name.length > 0, where.length > 0], [true, true]);
    await api.shot(join(shots, `C6-2-run-${tag}.png`));
    /* 3 — play it: „Dalej" (or the first answer) until it ends or 12 steps. */
    let steps = 0;
    for (; steps < 12; steps += 1) {
      const moved = await J(`(() => { const r = document.querySelector('[data-world-running]'); if (!r) return 'gone'; const b = [...r.querySelectorAll('button')].find((x) => !x.disabled && /^(Dalej|Rozpocznij|Zacznij|Start|Dobra odpowiedź|Sprawdź|Zakończ|Gotowe)/.test(x.textContent.trim())); if (!b) return 'none'; b.click(); return 'ok'; })()`);
      if (moved !== 'ok') break;
      await sleep(350);
      if (steps === 2) await api.shot(join(shots, `C6-3-playing-${tag}.png`));
    }
    console.log(`     ${tag}: ${steps} steps played`);
    /* 4 — out: the map with the same canvas; then out of the world. */
    if (await J(`!!document.querySelector('[data-world-running]')`)) { await api.eval(`document.querySelector('[data-stage-back]').click()`); }
    await api.until(`document.querySelector('[data-world-running]') === null`, 6000);
    await settled();
    await sleep(900);
    check(`4 ${tag} coming out: the map again, the same canvas (never drawn anew), playback may run`, [await top(), mapMark && await J(`document.querySelector('[data-world-canvas]')?.__driveMark === 1`)], ['map', true]);
    await api.shot(join(shots, `C6-4-back-${tag}.png`));
    /* 5 — the way goes on: its next steps (a story of the world among them, when the way has one), each played as a place over the map. */
    const kinds = [];
    for (let k = 0; k < 4; k += 1) {
      let go = false;
      for (let i = 0; i < 5 && !go; i += 1) {
        go = await J(`(() => { const s = document.querySelector('[data-world-sheet-start]'); if (s) { s.click(); return false; } const g = document.querySelector('[data-world-next-go]'); if (g) { g.click(); } return !!document.querySelector('[data-world-running]'); })()`);
        await sleep(600);
        if (await J(`!!document.querySelector('[data-world-running]')`)) go = true;
      }
      if (!go) break;
      await settled();
      const kind = await J(`document.querySelector('[data-world-running]')?.dataset.worldRunning ?? ''`);
      kinds.push(kind);
      if (kind === 'story') await api.shot(join(shots, `C6-5-story-${tag}.png`));
      for (let n = 0; n < 30; n += 1) {
        const moved = await J(`(() => { const r = document.querySelector('[data-world-running]'); if (!r) return 'gone'; const b = [...r.querySelectorAll('button')].find((x) => !x.disabled && x.offsetParent !== null && /^(Dalej|Rozpocznij|Zacznij|Start|Dobra odpowiedź|Sprawdź|Zakończ|Gotowe|Wróć do mapy)/.test(x.textContent.trim())); if (!b) return 'none'; b.click(); return 'ok'; })()`);
        if (moved !== 'ok') break;
        await sleep(300);
      }
      if (await J(`!!document.querySelector('[data-world-running]')`)) await api.eval(`document.querySelector('[data-stage-back]').click()`);
      await api.until(`document.querySelector('[data-world-running]') === null`, 6000);
      await settled();
      await sleep(700);
    }
    console.log(`     ${tag}: further way steps played: ${JSON.stringify(kinds)}`);
    check(`5 ${tag} the way goes on, step by step, each a place over the map, back on the map after each`, [kinds.length > 0, await top()], [true, 'map']);
    /* ‹ again and again: first the map's open panels (one per press), then out of the world — never two places at once. */
    const presses = [];
    for (let i = 0; i < 6; i += 1) {
      const before = await J(`document.querySelectorAll('[data-stage-layer]').length`);
      if (before === 0) break;
      await api.eval(`document.querySelector('[data-stage-back]')?.click()`);
      await sleep(700);
      presses.push([before, await J(`document.querySelectorAll('[data-stage-layer]').length`)]);
    }
    console.log(`     ${tag}: ‹ presses [places before, after]: ${JSON.stringify(presses)}`);
    check(`4 ${tag} ‹ from the map: its open panels first, then out of the world — one step per press, out only from the map`,
      [presses.every(([b, a]) => b - a <= 1), presses.length <= 5, await J(`document.querySelector('[data-stage-root]') === null`)], [true, true, true]);
  }
} finally {
  await api.close();
  await rm(dir, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
