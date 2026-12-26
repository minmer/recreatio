/**
 * 2026-12-26 — CONTEXT AT ITS PLACE (documentation/SCRIPTORIUM.md „Context notes"; order „Context at its place"), with made-up data.
 *
 *   without a browser   where a note stands and when it is heard; where a link leads; the plan point; what is copied; the counts of the desk,
 *                       the page and the preview; one sermon's notes accepted in one step; a second import; the visitor's view; the export
 *   in a browser        (`harness/circlesDesk.tsx`, context=1) the transcript, beside the player, after a link, on the plan and the board,
 *                       copying, the desk, before an area is opened; 320 / 360 / 1280 px, three languages, dark, the keyboard
 *
 *   node scripts/app-context-check.mjs [shots-dir]      (NO_BROWSER=1: only the first part;
 *   PART=flow | views: half of the browser part, to run both at the same time)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = process.argv[2] ?? null;
if (SHOTS !== null) await mkdir(SHOTS, { recursive: true });
let failed = 0;
let passed = 0;
const check = (name, got, want = true) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; return; }
  failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
};
const work = await mkdtemp(join(tmpdir(), 'app-context-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(work, 'entry.ts'), `
export * as C from '${app}scriptorium/sermons/context';
export * as M from '${app}scriptorium/sermons/sermonModel';
export * as G from '${app}scriptorium/sermons/page/pageModel';
export * as P from '${app}scriptorium/sermons/page/pageWork';
export * as W from '${app}scriptorium/workshop/workshopModel';
export * as J from '${app}scriptorium/scriptoriumJson';
export * as A from '${app}library/additions';
export * as V from '${app}library/visitorSees';
export { segmentsOf } from '${app}scriptorium/sermons/transcript';
export { standLine } from '${app}library/importStand';
export { MemoryStore } from '${app}cogita/memoryBase';
`);
await build({
  entryPoints: [join(work, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(work, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const { C, M, G, P, W, J, A, V, segmentsOf, standLine, MemoryStore } = await import(pathToFileURL(join(work, 'entry.mjs')).href);

/* == Without a browser ================================================================================================================ */
const TRANSCRIPT = '[0:01] The lamp was lit.\n\n[0:40] We need no fences here, said the keeper.\n\n[1:00] Whoever loves keeps the door open.\n\n[3:00] Good night.';
const NOTE = { id: 'c1', at: '0:48', quote: 'we need no FENCES here', was: 'As if no rule mattered.', right: 'It is about the *fear* of one another.', kind: 'context' };
const FIX = { id: 'c2', at: '3:00', quote: 'Good night', was: 'night', right: 'morning', kind: 'slip' };
{
  const segments = segmentsOf(TRANSCRIPT);
  const [note, fix] = M.correctionsOf({ corrections: [NOTE, FIX] });
  check('a context note is told apart from a correction', [C.isContext(note), C.isContext(fix)], [true, false]);
  check('it is heard from a little before its words and long enough to be read', [30, 44, 60, 90].map((s) => C.notesAt([note], segments, s).length), [0, 1, 1, 0]);
  check('without a time it stands at its words', C.noteAt({ at: null, quote: 'Good night' }, segments), 180);
  check('a link beside the note leads to the beginning of its passage', (({ first, last, from, notes }) => [first, last, from, notes.length])(C.passageAt([note], segments, 65)), [1, 2, 40, 1]);
  check('a link elsewhere stays as it is', (({ first, last, from, notes }) => [first, last, from, notes.length])(C.passageAt([note], segments, 181)), [3, 3, 181, 0]);
  check('nothing played yet: the note of the link is there', [C.notesNow([note], segments, null, C.passageAt([note], segments, 65)).length, C.notesNow([note], segments, null, null).length], [1, 0]);
  check('playing from the beginning of the passage keeps it, long after it goes', [40, 150].map((s) => C.notesNow([note], segments, s, C.passageAt([note], segments, 65)).length), [1, 0]);
  const said = { id: 'd', kind: 'delivery', data: { transcript: TRANSCRIPT, coverage: [{ point: 'p1', state: 'said', at: '0:01' }, { point: 'p2', state: 'said', at: '0:35' }, { point: 'p3', state: 'said', at: '2:00' }] } };
  check('the plan point spoken then carries it', [...C.notesByPoint([G.deliveryAt(said, ['p1', 'p2', 'p3'])], () => [note])].map(([p, l]) => [p, l.length]), [['p2', 1]]);
  check('copied: the words, where from, the link, the note', C.copyWords({ words: 'We need no fences here', title: 'A quiet harbour', date: '10 May 2020', link: 'https://example.org/x?t=48', at: 48, notes: [note], label: 'Context', plain: (x) => x.replaceAll('*', '') }),
    'We need no fences here\n\nA quiet harbour · 10 May 2020 · 0:48\nhttps://example.org/x?t=48\n\nContext: As if no rule mattered.\nIt is about the fear of one another.');
}
{
  const id = (n) => `7c1c0c1d-2b4f-4c5a-8d6e-${String(n).padStart(12, '0')}`;
  const pub = new MemoryStore(id(1), id(3));
  const mine = new MemoryStore(id(2), id(4));
  pub.peers = () => [mine]; mine.peers = () => [pub];
  await pub.saveAll([{ id: id(5), kind: 'text', key: 'quiet', data: { title: 'A quiet harbour', kinds: ['sunday'] } }, { id: id(6), kind: 'delivery', key: 'quiet-said', data: { texts: [id(5)], date: '2020-05-10', transcript: TRANSCRIPT } }]);
  const second = { ...NOTE, id: 'c3', at: '1:00', quote: 'keeps the door open', was: 'As if anyone could come.', right: 'Everyone knows where the door is.' };
  const doc = (items) => ({ format: 'recreatio/scriptorium', version: 1, entries: [{ kind: 'addition', id: id(7), data: { of: '@quiet-said', items: { corrections: items } } }] });
  const bring = async (what, store = mine) => {
    const plan = J.planScriptoriumImport(what, store);
    if ('error' in plan) throw new Error(plan.error);
    await store.saveAll(plan.drafts.map((d) => ({ id: d.id, kind: d.kind, ...(d.key === undefined ? {} : { key: d.key }), data: d.data })));
    return plan;
  };
  const strip = ({ id: _i, ...x }) => x;
  const first = await bring(doc([strip(NOTE), strip(second), strip(FIX)]));
  check('import: no warning', first.warnings, []);
  check('import: the kind stays, each waits for my yes', mine.own(id(7)).data.items.corrections.map((c) => [c.kind, c.proposed]), [['context', 'yes'], ['context', 'yes'], ['slip', 'yes']]);
  const line = standLine([{ id: id(7), kind: 'addition', data: mine.own(id(7)).data }], { get: () => undefined, all: () => [] });
  const lists = () => W.deskLists(mine);
  const page = () => { const things = [pub.own(id(5)), pub.own(id(6))]; return P.pageWork(things[0], [things[1]], pub.libraryId, true, new Map(things.map((e) => [e.id, A.combine(e, A.additionsTo(e.id, [mine]))]))); };
  check('the same numbers in the preview, on the desk and on the page', [[/2 context notes/.test(line ?? ''), /1 correction /.test(line ?? '')], [lists().context.length, lists().corrections.length], page().groups.map((g) => [g.context, g.check])], [[true, true], [2, 1], [[2, 1]]]);
  check('before opening: the sermon with its two notes is named', V.contextLeft(pub.libraryId, pub.all(), [mine]).map((x) => [x.entry.id, x.count, x.libraryId]), [[id(5), 2, mine.libraryId]]);
  const stops = W.contextStops(lists().context, mine);
  check('the desk goes sermon by sermon', stops.map((s) => [s.id, s.notes.map((n) => n.at)]), [[id(5), [48, 60]]]);
  const words = new Map([[W.noteKey(stops[0].notes[0]), { was: 'As if nothing mattered.', right: 'My own words.' }]]);
  const after = W.settleNotes(stops[0].notes, words, () => true, (x) => (mine.own(x) ?? pub.own(x))?.data);
  check('accepted in one step: both entries once', [...after.keys()].sort(), [id(6), id(7)]);
  check('they stand in the delivery, taken, with my words and their kind', after.get(id(6)).corrections.map((c) => [c.kind, c.right, c.proposed ?? '', c.at]), [['context', 'My own words.', '', '0:48'], ['context', 'Everyone knows where the door is.', '', '1:00']]);
  check('the correction stays where it was', after.get(id(7)).items.corrections.map((c) => [c.kind, c.proposed]), [['slip', 'yes']]);
  const only = W.settleNotes(stops[0].notes, new Map(), () => false, (x) => (mine.own(x) ?? pub.own(x))?.data);
  check('„only here": nothing goes to the wider circle', [[...only.keys()], only.get(id(7)).items.corrections.map((c) => c.proposed ?? '')], [[id(7)], ['', '', 'yes']]);
  const out = W.settleNotes(stops[0].notes, new Map(stops[0].notes.map((n) => [W.noteKey(n), { was: '', right: '', refuse: true }])), () => true, (x) => (mine.own(x) ?? pub.own(x))?.data);
  check('left out: they go, nothing else changes', [[...out.keys()], out.get(id(7)).items.corrections.length], [[id(7)], 1]);
  await pub.saveAll([{ id: id(6), kind: 'delivery', key: 'quiet-said', data: after.get(id(6)) }]);
  await mine.saveAll([{ id: id(7), kind: 'addition', data: after.get(id(7)) }]);
  check('nothing is left before opening', V.contextLeft(pub.libraryId, pub.all(), [mine]), []);
  const again = await bring(doc([strip(NOTE), strip(second), strip(FIX)]));
  check('a second import brings none back, not even the one I changed', [again.drafts.length, lists().context.length, lists().corrections.length], [0, 0, 1]);
  const straight = await bring({ format: 'recreatio/scriptorium', version: 1, entries: [{ kind: 'delivery', key: 'quiet-said', data: { corrections: [strip(NOTE), strip(second)] } }] }, pub);
  check('nor does a file that names the delivery itself', [straight.drafts.length, pub.own(id(6)).data.corrections.map((c) => c.right)], [0, ['My own words.', 'Everyone knows where the door is.']]);
  check('the visitor has them, with their kind', V.visitorData('delivery', { ...pub.own(id(6)).data, corrections: [...pub.own(id(6)).data.corrections, { ...NOTE, id: 'x', proposed: 'yes' }] }).corrections.map((c) => c.kind), ['context', 'context']);
  const exported = JSON.stringify(J.exportScriptorium('x', pub.all(), pub));
  check('the export carries the kind', (exported.match(/"kind":"context"/g) ?? []).length, 2);
}

/* == In a browser ===================================================================================================================== */
if (process.env.NO_BROWSER === '1' || findBrowser() === null) {
  if (process.env.NO_BROWSER !== '1') { failed += 1; console.error('FAIL no browser found (NO_BROWSER=1 skips)'); }
} else {
  const page = await buildPage(work, 'desk', join(HERE, 'harness/circlesDesk.tsx'), {
    lang: 'en',
    setup: (b) => {
      b.onLoad({ filter: /[\\/]library[\\/]libraryStore\.ts$/ }, async (a) => ({ contents: `${await readFile(a.path, 'utf8')}\nexport const __put = (s: LibraryStore): void => { stores.set(s.libraryId, s); };\n`, loader: 'ts', resolveDir: dirname(a.path) }));
      b.onLoad({ filter: /[\\/]library[\\/]library\.ts$/ }, async (a) => ({ contents: (await readFile(a.path, 'utf8')).replace("let name = 'Biblioteka';", "let name = (globalThis as any).__names?.[row.libraryId] ?? 'Biblioteka';"), loader: 'ts', resolveDir: dirname(a.path) }));
    }
  });
  const b = await launch({ page, width: 1280, height: 900 });
  try {
    const open = async (query) => { await b.open('blank=1', 10); await b.open(query, 150); const there = await b.until('document.querySelector("#ready, #err") !== null', 20000); if (!there || await b.eval('document.querySelector("#err")?.textContent ?? ""') !== '') throw new Error(`the page did not open (${query}): ${await b.eval('document.querySelector("#err")?.textContent ?? document.body.innerText.slice(0, 200)')} ${b.problems.join(' ')}`); await b.sleep(200); };
    const press = async (sel) => { if (!await b.until(`document.querySelector(${JSON.stringify(sel)}) !== null && !document.querySelector(${JSON.stringify(sel)}).disabled`, 5000)) throw new Error(`nothing to press: ${sel}`); await b.eval(`document.querySelector(${JSON.stringify(sel)}).click()`); await b.sleep(150); };
    const inView = (sel) => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (e === null) return null; const r = e.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight; })()`);
    /** Selects words of the transcript and copies them; what would lie in the clipboard. */
    const copy = (from, to) => b.eval(`(() => {
      const box = document.querySelector('.sm-pg-tr-box'); const w = document.createTreeWalker(box, 4); const at = (s) => { w.currentNode = box; for (let n = w.nextNode(); n; n = w.nextNode()) { const i = n.data.indexOf(s); if (i >= 0 && !n.parentElement.closest('aside')) return [n, i]; } return null; };
      const a = at(${JSON.stringify(from)}); const z = at(${JSON.stringify(to)}); const r = document.createRange(); r.setStart(...a); r.setEnd(z[0], z[1] + ${JSON.stringify(to)}.length);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      const data = new DataTransfer(); const e = new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData: data }); box.dispatchEvent(e); return e.defaultPrevented ? data.getData('text/plain') : null; })()`);

    if (process.env.PART !== 'views') {
    /* the author's page */
    await open('view=page&context=1&at=transkrypt');
    check('transcript: the note is open at its words, headed „Context"', await b.eval('[...document.querySelectorAll(".sm-pg-transcript [data-sermon-context]")].map((e) => [e.querySelector(".sm-context-kind").innerText.startsWith("Context"), e.closest(".sm-pg-seg").innerText.includes(e.dataset.sermonContext === "c1" ? "no fences" : "Leave the boat"), e.closest("details, [hidden]") === null])'), [[true, true, true], [true, true, true]]);
    check('transcript: corrections stay corrections', await b.eval('[...document.querySelectorAll(".sm-pg-transcript [data-sermon-fix]")].map((e) => e.querySelector(".sm-correction-kind").innerText.startsWith("Correction"))'), [true, true]);
    check('nowhere struck through', await b.eval('[...document.querySelectorAll("[data-sermon-context], [data-sermon-context] *")].some((e) => getComputedStyle(e).textDecorationLine.includes("line-through") || e.tagName === "DEL")'), false);
    check('its words are underlined in the text', await b.eval('typeof Highlight === "undefined" || CSS.highlights.get("sm-context")?.size === 2'));
    check('counted apart on the page, as on the desk', await b.eval('[document.querySelector("[data-sermon-open]").dataset.sermonOpen, document.querySelector("[data-sermon-open]").dataset.sermonOpenContext, document.querySelector("[data-sermon-contexts]").dataset.sermonContexts]'), ['2:2', '2', '2']);
    check('beside the player: nothing while nothing is heard', await b.eval('document.querySelector("[data-sermon-context-now]").children.length'), 0);
    await press('[data-sermon-play]');
    await b.until('document.querySelector("audio") !== null', 5000);
    const hear = async (s) => { await b.eval(`(() => { const a = document.querySelector('audio'); a.currentTime = ${s}; })()`); await b.sleep(500); return b.eval('[...document.querySelectorAll("[data-sermon-context-now] [data-sermon-context]")].map((e) => e.dataset.sermonContext)'); };
    check('beside the player: while the words are spoken', [await hear(20), await hear(50), await hear(80), await hear(95)], [[], ['c1'], [], ['c2']]);
    await open('view=page&context=1&at=plan');
    check('plan: the point carries a mark, a tap opens the note', [await b.eval('[...document.querySelectorAll("[data-context-point]")].map((e) => e.dataset.contextPoint)'), await b.eval('document.querySelectorAll(".sm-pg-plan [data-sermon-context]").length'), await press('[data-context-point="p2"]').then(() => b.eval('document.querySelectorAll(".sm-pg-plan [data-sermon-context]").length'))], [['p2'], 0, 2]);
    await open('view=page&context=1&at=tafla');
    check('board: the mark stands under it, not in it', await b.eval('[document.querySelectorAll(".tf-context [data-context-point]").length, document.querySelectorAll(".tf-stage [data-context-point]").length]'), [1, 0]);
    await press('.tf-context [data-context-point="p2"]');
    check('board: a tap opens the note in the panel', await b.eval('document.querySelectorAll("[data-board-panel=p2] [data-sermon-context]").length'), 2);

    /* the visitor */
    for (const [w, h] of [[1280, 900], [320, 700]]) {
      await b.size(w, h, w < 600);
      await open('view=public&context=1&accepted=1&t=65');
      await b.sleep(400);
      check(`after a link, ${w} px: the note is in view without a tap, headed „Context"`, [await inView('[data-sermon-context-now] [data-sermon-context="c1"]'), await b.eval('document.querySelector("[data-sermon-context-now] .sm-context-kind").innerText')], [true, 'Context']);
      check(`after a link, ${w} px: the passage from its beginning`, await b.eval('[...document.querySelectorAll(".sm-pg-seg.is-hit")].map((e) => e.innerText.match(/\\d+:\\d\\d/)[0])'), ['0:40', '1:00']);
      await b.until('(document.querySelector("audio")?.currentTime ?? 0) >= 39', 4000);
      check(`after a link, ${w} px: it is played from there`, await b.eval('Math.floor(document.querySelector("audio").currentTime) >= 40 && document.querySelector("audio").currentTime < 48'));
    }
    await b.size(1280, 900);
    await open('view=public&context=1&accepted=1&at=transkrypt');
    check('the visitor: context is a list of its own, no „corrections"', await b.eval('[document.querySelector("[data-sermon-part=context] h3").textContent, document.querySelectorAll("[data-sermon-part=context] li").length, document.querySelector("[data-sermon-part=corrections]") === null]'), ['Context', 2, true]);
    const copied = await copy('no fences', 'said the keeper');
    check('copied with the note, the title, the date and the link to the second', ['no fences here, said the keeper', 'A quiet harbour', '2020', 'https://example.org/#/page?lo=quiet&lm=48', 'Context: As if no rule mattered.', 'see the next sentence'].map((x) => copied?.includes(x) ?? false), [true, true, true, true, true, true]);
    check('other words are copied as always', await copy('Whoever loves', 'door open'), null);

    /* the desk */
    await open('view=desk&context=1');
    check('desk: a list of its own', await b.eval('[...document.querySelectorAll("[data-desk-list]")].map((e) => [e.dataset.deskList, Number(e.querySelector(".lib-count").textContent)])'), [['decide', 2], ['listen', 1], ['corrections', 2], ['context', 3]]);
    await b.eval('localStorage.clear()');
    await open('view=desk&context=1&list=kontekst');
    check('desk: one question for the whole list, first', await b.eval('[document.querySelectorAll("[data-context-ask]").length, document.querySelector("[data-desk-accept]").disabled, document.querySelector("[data-desk-stops]").dataset.deskStops]'), [1, true, '2']);
    await b.eval('document.querySelector(".sm-move.is-next").click()'); await b.sleep(150);
    check('desk: the next sermon', await b.eval('[document.querySelector("[data-desk-stop]").dataset.deskStop === window.__desk.ids.TEXT, document.querySelectorAll("[data-desk-item]").length]'), [true, 2]);
    await b.eval(`(() => { const e = document.querySelectorAll('[data-desk-item="c1"] textarea')[1]; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, 'My own words.'); e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await press('[data-context-everyone="yes"]');
    check('desk: nothing is saved before the button', await b.eval('JSON.stringify(window.__desk.wide).includes("My own words.")'), false);
    await press('[data-desk-accept]');
    await b.until('document.querySelector("[data-desk-left=\'1\']") !== null', 4000);
    check('desk: all notes of this sermon stand in the wider delivery', await b.eval('window.__desk.wide.find((e) => e[0] === window.__desk.ids.SAID)[2].corrections.map((c) => [c.kind, c.right, c.proposed ?? ""])'), [['context', 'My own words.', ''], ['context', 'It is said to the one who hides in it.', '']]);
    check('desk: the corrections still wait in the addition', await b.eval('window.__desk.mine.find((e) => e[0] === window.__desk.ids.ADD_D)[2].items.corrections.map((c) => [c.kind ?? "", c.proposed])'), [['', 'yes'], ['', 'yes']]);
    check('desk: the answer holds for the next sermon', await b.eval('[document.querySelector("[data-desk-stop]").dataset.deskStop === window.__desk.ids.TEXT2, document.querySelector("[data-desk-accept]").disabled]'), [true, false]);
    await press('[data-desk-accept]');
    check('desk: nothing is left', await b.until('document.querySelector("[data-desk-left=\'0\']") !== null', 4000));

    /* before an area is opened */
    await open('view=open&context=1');
    await b.until('document.querySelector("[data-open-context]") !== null', 5000);
    check('opening: every sermon with notes not accepted, each a way to its place on the desk', await b.eval('[...document.querySelectorAll("[data-open-context] a")].map((a) => [a.querySelector(".lib-row-title").innerText, /warsztat\\/kontekst\\/[0-9a-f-]{36}$/.test(a.getAttribute("href"))])'), [['The second morning', true], ['A quiet harbour', true]]);

    }
    if (process.env.PART === 'flow') throw null;
    /* everywhere */
    const flaws = () => b.eval(`(() => {
      const out = []; const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      if (document.documentElement.scrollWidth > innerWidth) out.push('scrolls sideways ' + document.documentElement.scrollWidth);
      for (const e of document.querySelectorAll('.sm-context, .sm-context-mark, .ws-context button, .ws-context textarea, .ws-context fieldset, [data-open-context] a')) if (seen(e) && e.getBoundingClientRect().right > innerWidth + 1) out.push('out ' + e.innerText.trim().slice(0, 40));
      const lum = (c) => { const [r, g, b] = c.match(/[\\d.]+/g).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      for (const e of document.querySelectorAll('.sm-context > *, .sm-context-mark')) { if (!seen(e)) continue; let box = e; while (box && /rgba\\(.*, 0\\)|transparent/.test(getComputedStyle(box).backgroundColor)) box = box.parentElement; const [a, z] = [lum(getComputedStyle(e).color), lum(getComputedStyle(box ?? document.body).backgroundColor)].sort((x, y) => y - x); if ((a + 0.05) / (z + 0.05) < 4.5) out.push('too faint ' + ((a + 0.05) / (z + 0.05)).toFixed(1) + ' ' + e.className); }
      for (const e of document.querySelectorAll('.ws-context button, .ws-context a, .ws-context textarea, .ws-context input, .sm-context-mark')) if (seen(e) && e.tabIndex < 0) out.push('not by keyboard ' + e.className);
      for (const e of document.querySelectorAll('.ws-context textarea')) if (e.labels.length === 0) out.push('no name');
      return [...new Set(out)].slice(0, 8); })()`);
    const views = [['page', 'view=page&context=1&at=transkrypt'], ['plan', 'view=page&context=1&at=plan'], ['board', 'view=page&context=1&at=tafla&point=p2'], ['public', 'view=public&context=1&accepted=1&t=50'], ['desk', 'view=desk&context=1&list=kontekst'], ['open', 'view=open&context=1']];
    for (const [w, h, touch, lang, dark] of [[320, 700, true, 'de', false], [360, 740, true, 'pl', true], [1280, 900, false, 'en', false], [1280, 900, false, 'pl', true]]) {
      await b.size(w, h, touch);
      for (const [name, query] of views) {
        await open(`${query}&lang=${lang}${dark ? '&dark=1' : ''}`);
        if (name === 'plan') await press('[data-context-point]');
        await b.sleep(150);
        check(`${name}, ${w} px, ${lang}${dark ? ', dark' : ''}`, await flaws(), []);
        if (SHOTS !== null) { const high = await b.eval('Math.ceil(document.querySelector("#ready").getBoundingClientRect().height + 24)'); await b.size(w, Math.min(4000, Math.max(h, high)), touch); await b.sleep(150); await b.shot(join(SHOTS, `${name}-${w}-${lang}.png`)); await b.size(w, h, touch); }
      }
    }
    check('no error in the console', b.problems, []);
  } catch (e) { if (e === null) check('no error in the console', b.problems, []); else failed += 1; if (e !== null) console.error(`FAIL ${e.stack ?? e}`); } finally { await b.close(); }
}
await rm(work, { recursive: true, force: true }).catch(() => undefined);
console.log(`app-context-check: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
