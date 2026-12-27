/**
 * 2026-12-27 — THE BREVIARY LOOKS AS PRINTED (documentation/LITURGY.md, „As in the printed breviary"), measured in a browser over invented texts
 * (`harness/liturgy.tsx`): two choirs, the hanging line, the column of the roles, the pauses — on the page, in print and in the offline file.
 *
 *   node scripts/app-liturgy-page-check.mjs [shots-dir]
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
  failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
};
if (findBrowser() === null) { console.error('FAIL no browser found'); process.exit(1); }
const work = await mkdtemp(join(tmpdir(), 'app-liturgy-page-'));
const page = await buildPage(work, 'liturgy', join(HERE, 'harness/liturgy.tsx'), { lang: 'pl' });
const b = await launch({ page, width: 1280, height: 900 });
/** Where the first and the wrapped lines of each spoken line begin, per block of lines. */
const MEASURE = `(() => {
  const web = document.querySelector('.lit-lines') !== null;
  const [LINES, LINE, WORDS, SECOND, ROLE] = web ? ['.lit-lines', '.lit-line', '.lit-words', 'is-second', '.lit-role'] : ['.lines', '.line', '.words', 'second', ':scope > b'];
  return [...document.querySelectorAll(LINES)].map((block) => [...block.querySelectorAll(LINE)].map((line) => {
    const words = line.querySelector(WORDS); const range = document.createRange(); range.selectNodeContents(words);
    const rows = []; for (const r of range.getClientRects()) { if (r.width < 1) continue; const row = rows.find((x) => Math.abs(x.y - r.bottom) < 12); if (row === undefined) rows.push({ y: r.bottom, x: r.left }); else row.x = Math.min(row.x, r.left); }
    rows.sort((a, z) => a.y - z.y);
    const role = line.querySelector(ROLE);
    return { text: words.textContent.trim().replace(/\\s+/g, ' '), second: line.classList.contains(SECOND), role: role?.textContent.trim() ?? '', x: Math.round(rows[0].x), hang: rows.length > 1 ? Math.round(rows[1].x) : null, roleEnd: role ? Math.round(role.getBoundingClientRect().right) : null };
  }));
})()`;
try {
  for (const [view, w, lang, dark] of [['page', 1280, 'pl', false], ['page', 360, 'pl', true], ['page', 360, 'de', false], ['page', 320, 'en', false], ['print', 560, 'pl', false], ['offline', 360, 'pl', false]]) {
    const at = `${view}, ${w} px, ${lang}`;
    await b.size(w, 900, w < 700);
    await b.open(`view=${view}&lang=${lang}${dark ? '&dark=1' : ''}`, 100);
    check(`${at}: opens`, await b.until('document.querySelector("#ready") !== null', 20000));
    await b.sleep(200);
    const blocks = await b.eval(MEASURE);
    const psalm = blocks.find((x) => x[0].text.includes('Morze podnosi'));
    check(`${at}: every second verse, with all its lines`, psalm.map((l) => l.second), [false, false, true, true, false, false, true, true]);
    const first = psalm.filter((l) => !l.second), second = psalm.filter((l) => l.second);
    check(`${at}: one edge for each choir`, [new Set(first.map((l) => l.x)).size, new Set(second.map((l) => l.x)).size], [1, 1]);
    check(`${at}: the second choir stands further in than a wrapped line of the first`, second[0].x - first[0].x >= 24);
    if (w < 700) check(`${at}: a wrapped line hangs a little further in`, second.filter((l) => l.hang !== null).length > 0 && second.every((l) => l.hang === null || (l.hang - l.x >= 10 && l.hang - l.x <= 26)));
    if (view !== 'offline') {
      const dox = blocks.find((x) => x[0].text.startsWith('Chwała'));
      check(`${at}: Glory be goes on in the same alternation`, dox.map((l) => l.second), [false, false, true, true]);
      check(`${at}: … at the same edges`, [dox[0].x, dox[2].x], [first[0].x, second[0].x]);
      const ants = blocks.filter((x) => x[0].text.startsWith('Latarnia')).map((x) => x[0].text.replace(/\u00a0/g, ' '));
      check(`${at}: the antiphon — first with *, then with /; sung only after: with /`, ants, ['Latarnia świeci, / port jeszcze śpi, * a łodzie czekają na wiatr.', 'Latarnia świeci, / port jeszcze śpi, / a łodzie czekają na wiatr.', 'Latarnia świeci, / port jeszcze śpi, / a łodzie czekają na wiatr.']);
    }
    const preces = blocks.find((x) => x[0].text.startsWith('Prośmy'));
    const [C, E, A] = { pl: ['K.', 'K. lub W.', 'W.'], de: ['V.', 'V. oder A.', 'A.'], en: ['V.', 'V. or R.', 'R.'] }[lang];
    check(`${at}: three kinds of speakers`, preces.map((l) => l.role), view === 'offline' ? [C, C, E, C, E] : [C, A, C, E, A, C, E, A]);
    check(`${at}: all texts begin at the same edge, behind the roles`, [new Set(preces.map((l) => l.x)).size, preces.every((l) => l.roleEnd <= l.x)], [1, true]);
    check(`${at}: nothing runs out of the page`, await b.eval('document.documentElement.scrollWidth <= innerWidth'));
    if (SHOTS !== null) { await b.size(w, Math.min(4000, await b.eval('Math.ceil(document.querySelector("#ready").getBoundingClientRect().height + 40)')), w < 700); await b.shot(join(SHOTS, `${view}-${w}-${lang}.png`)); }
  }
  check('no error in the console', b.problems, []);
} catch (e) { failed += 1; console.error(`FAIL ${e.stack ?? e}`); } finally { await b.close(); }
await rm(work, { recursive: true, force: true }).catch(() => undefined);
console.log(`app-liturgy-page-check: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
