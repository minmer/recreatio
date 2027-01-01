/**
 * 2026-12-26 — A QUESTION WHILE THE WORLD LOADS (`src/app/cogita/early/`).
 *
 * Without a browser (pure):
 *   1. which questions: known (right the last time) and due, the longest overdue first; never one just answered, never a new one, never one
 *      last answered wrong; one per group of variants; only complete in themselves (no picture, drawing, map, code); the world's own `take`
 *   2. the pack and the waiting answers as text: read back, damaged text is nothing
 *   3. without a pack: the questions behind the answers of the service that are due
 *   4. the answer goes into the learner like any other: with its own time, once, for the cards that ask the same; a question the world no
 *      longer has is let go
 * In a browser (the real loading path on a synthetic world, `harness/loading.tsx?early=`):
 *   5. the question stands with the loading layer, the same one (with what is typed) when the map takes the page; next question while it
 *      loads; loaded: „Open now", and the map waits; a right answer opens it by itself, a wrong one only on request
 *   6. a fast load, no question, „No questions now", a failed load: the usual way
 *
 *   node scripts/app-early-question-check.mjs    (NO_BROWSER=1: the browser part is skipped; SHOTS=<dir>: screenshots; ONLY=1|2|3: one of its three
 *                                                 browsers, on a busy computer)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findBrowser, launch } from './harness/cdp.mjs';
import { buildLoading } from './harness/build.mjs';

let failed = 0;
let passed = 0;
const check = (name, got, want = true) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

const workspace = await mkdtemp(join(tmpdir(), 'app-early-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}cogita/early/earlyPack';
export { askedAgain, dueQuestions, packFromService } from '${app}cogita/early/earlyFind';
export * from '${app}cogita/early/earlyStage';
export { recordEarly } from '${app}cogita/early/earlyKeep';
export { Learner } from '${app}cogita/learn';
export { dueAt } from '${app}cogita/knowness';
export { sealEntry } from '${app}library/library';
`);
/* This device's store in memory; one key opens the made-up area; the service answers from `rows` and notes what it was asked. */
await writeFile(join(workspace, 'idb.ts'), `
export const COPY_STORES = ['copies', 'copyIndex', 'files'] as const;
export type StoreName = string;
const disk = (globalThis as any).__disk as Map<string, unknown>;
export const idbGet = async (s: string, k: string) => disk.get(s + '|' + k) ?? null;
export const idbPut = async (s: string, k: string, v: unknown) => { disk.set(s + '|' + k, v); return true; };
export const idbUpdate = async (s: string, k: string, change: (had: unknown) => unknown) => { const v = change(disk.get(s + '|' + k) ?? null); if (v === undefined) disk.delete(s + '|' + k); else disk.set(s + '|' + k, v); return true; };
export const idbDelete = async (s: string, k: string) => { disk.delete(s + '|' + k); };
export const idbKeys = async (s: string, p = '') => [...disk.keys()].filter((k) => k.startsWith(s + '|' + p)).map((k) => k.slice(s.length + 1));
export const idbClear = async () => undefined;
export const idbForget = async () => undefined;
`);
await writeFile(join(workspace, 'chat.ts'), `
export * from '${app}chat/chat.ts';
export const areaKeysFor = async () => new Map([[1, (globalThis as any).__areaKey]]);
`);
globalThis.__disk = new Map();
globalThis.__areaKey = crypto.getRandomValues(new Uint8Array(32));
await build({ entryPoints: { e: join(workspace, 'entry.ts') }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty' }, jsx: 'automatic',
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: 'https://api.test' }) }, external: ['node:*'], nodePaths: [join(process.cwd(), 'node_modules')],
  plugins: [{ name: 'stubs', setup(b) {
    b.onResolve({ filter: /[\\/]idb$/ }, () => ({ path: join(workspace, 'idb.ts') }));
    b.onResolve({ filter: /chat[\\/]chat$/ }, (a) => (/earlyFind/.test(a.importer) ? { path: join(workspace, 'chat.ts') } : undefined));
  } }] });
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'e.js')).href);
await rm(workspace, { recursive: true, force: true });

const DAY = 86_400_000;
const now = Date.now();
const card = (key, more = {}) => ({ question: key, direction: '', key, prompt: [{ text: `What is ${key}?` }], answer: { form: 'one', options: ['a', 'b'], correct: 0 }, explain: [], fingerprint: `f-${key}`, varies: false, requires: [], ...more });
const right = (days) => ({ at: now - days * DAY, correctness: 1 });
const wrong = (days) => ({ at: now - days * DAY, correctness: 0 });

/* 1 — which questions */
{
  const marks = { old: [right(50), right(40)], older: [right(90), right(80)], fresh: [right(0.01)], wrong: [right(50), wrong(40)], g1: [right(60)], g2: [right(60)], pic: [right(99)], notWon: [right(99)] };
  const cards = [card('old'), card('older'), card('fresh'), card('wrong'), card('new'), card('g1', { group: 'group:x' }), card('g2', { group: 'group:x' }),
    card('pic', { prompt: [{ text: 'x', media: { id: 'm' } }] }), card('notWon')];
  const items = M.pickEarly(cards, (c) => marks[c.key] ?? [], (m) => M.dueAt(m), now, (c) => c.key !== 'notWon');
  const keys = items.map((x) => x.card.key);
  check('1 the longest overdue first', keys.indexOf('older') < keys.indexOf('old') && keys.includes('old'));
  check('1 … never a new one, one just answered, one last answered wrong, one with a picture, one of a tower not won', ['new', 'fresh', 'wrong', 'pic', 'notWon'].filter((k) => keys.includes(k)), []);
  check('1 … one of a group of variants', keys.filter((k) => k.startsWith('g')).length, 1);
  check('1 nothing due: the one due soonest that rested, then what was seen today (2026-12-27: a question there is, is asked)', M.inOrder([{ card: card('a'), due: now + 9 * DAY, last: now - 2 * DAY }, { card: card('b'), due: now + 2 * DAY, last: now - 2 * DAY }, { card: card('c'), due: now + DAY, last: now - 3_600_000 }, { card: card('d'), due: now + DAY, last: now - 60_000 }], now).map((x) => x.card.key), ['b', 'a', 'c']);
  check('1 … and none asked before', M.inOrder(items, now, new Set(['older']))[0].card.key !== 'older');
  check('1 not askable: code, a drawing, a map, a bound question, a table in the text', [card('x', { answer: { form: 'code' } }), card('x', { drawing: '{}' }), card('x', { map: {} }), card('x', { scope: 'class' }), card('x', { explanation: '```chart\n1\n```' })].map(M.askable), [false, false, false, false, false]);
  check('1 at most twenty', M.pickEarly(Array.from({ length: 40 }, (_, i) => card(`n${i}`)), () => [right(50)], (m) => M.dueAt(m), now).length, 20);

  /* 2026-12-27 — the question before the map is built */
  {
    const kept = new Map(), hadStore = globalThis.localStorage, hadWindow = globalThis.window;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) } });
    globalThis.window ??= globalThis;
    check('1b a map never measured here: many questions first the question, few not', [M.mapBegins('m:world', 5000), M.mapBegins('n:world', 100)], [true, false]);
    kept.set('cg-map-ms:m:world', '900'); kept.set('cg-map-ms:n:world', '9000');
    check('1b … measured: a quick one never waits, a slow one always', [M.mapBegins('m:world', 5000), M.mapBegins('n:world', 100)], [false, true]);
    M.setStage('n:world', { state: 'ready' });
    check('1b … and what it took is kept when it stands; leaving it before that keeps nothing', [Number(kept.get('cg-map-ms:n:world')) < 1000, (M.earlyReady('m:world'), kept.get('cg-map-ms:m:world'))], [true, '900']);
    const went = [];
    M.whenAsked('q:world', 5000, () => went.push('none'));
    M.setStage('r:world', { first: true });
    M.whenAsked('r:world', 5000, () => went.push('asked'));
    const before = [...went];
    M.setStage('r:world', { held: true, first: false });
    M.setStage('s:world', { first: true });
    M.whenAsked('s:world', 40, () => went.push('late'));
    await new Promise((go) => setTimeout(go, 120));
    check('1b the build waits for the question — not without one, and not longer than told', [before, went, M.stageOf('s:world').first], [['none'], ['none', 'asked', 'late'], false]);
    if (hadWindow === undefined) delete globalThis.window;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: hadStore });
  }

  /* 2 — as text */
  const back = M.readPack(JSON.stringify({ v: 1, lang: 'de', items: [...items, { due: 1, last: 1, card: { key: 'broken' } }] }));
  check('2 the pack is read back, a broken question left out', [back.lang, back.items.map((x) => x.card.key)], ['de', keys]);
  check('2 damaged or missing text is nothing', [M.readPack('{'), M.readPack(null), M.readPack('{"v":2,"items":[]}'), M.readAnswers('nope'), M.readAnswers(null)], [null, null, null, [], []]);
}

/* 3 — without a pack */
{
  const id = (n) => `00000000-0000-4000-8000-00000000000${n}`;
  const a = (n, q, days, correctness = 1) => ({ id: `a${n}`, key: q, question: q, at: now - days * DAY, correctness, fingerprint: 'f' });
  const got = M.dueQuestions([a(1, id(1), 40), a(2, id(2), 80), a(3, id(3), 0.01), a(4, id(4), 40, 0), a(5, 'template:entry', 90), a(2, id(2), 80)], now);
  check('3 the due questions of the answers, the longest overdue first; no template’s card', got.ids, [id(2), id(1)]);
  check('3 … an answer read twice counts once', got.marks.get(id(2)).length, 1);

  const row = async (n, data) => ({ entryId: id(n), kind: 'entity', epoch: 1, sealed: await M.sealEntry(globalThis.__areaKey, { v: 1, id: id(n), kind: 'entity', data: { _kinds: ['question'], ...data } }), version: 1, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', deletedAt: null, publishedAt: null, publishedAs: null });
  const rows = [await row(1, { form: 'text', prompt: 'Capital of Poland?', answers: ['Warsaw'] }), await row(2, { form: 'truefalse', prompt: 'Water is wet.', value: true }), await row(3, { form: 'text', prompt: 'x', answers: ['y'] })];
  const asked = [];
  const realFetch = globalThis.fetch; // put back below: the browser part talks to the browser with it
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    asked.push(url.pathname + (url.searchParams.get('ids') === null ? '' : ` ${url.searchParams.get('ids').split(',').length}`));
    const ids = url.searchParams.get('ids')?.split(',');
    return new Response(JSON.stringify({ now: new Date().toISOString(), entries: rows.filter((r) => ids === undefined || ids.includes(r.entryId)) }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const answers = [a(1, id(1), 40), a(2, id(2), 80), a(3, id(3), 0.01)].map((x) => ({ ...x, direction: '', fingerprint: '' }));
  globalThis.__disk.set('progress|local:lib:l:me', { answers });
  const pack = await M.packFromService({}, { libraryId: 'lib', areaId: 'area' }, { kind: 'local', id: 'me' }, () => true);
  check('3 a new device: only the due questions are fetched, and stand ready to be asked', [asked, pack?.items.map((x) => [x.card.key, x.card.prompt[0].text, x.card.answer.form])],
    [['/workspace/library/lib/entries 2'], [[id(2), 'Water is wet.', 'truefalse'], [id(1), 'Capital of Poland?', 'text']]]);
  check('3 … nothing of it is kept as the world', [...globalThis.__disk.keys()].filter((k) => k.startsWith('library|')), []);
  /* 2026-12-26 — the rule of all reviews holds here, too: nothing paused, and only of towers already won. */
  globalThis.__disk.set('progress|local:lib:l:me', { answers, suspended: [id(2)] });
  const again = async () => (await M.packFromService({}, { libraryId: 'lib', areaId: 'area' }, { kind: 'local', id: 'me' }, () => true))?.items.map((x) => x.card.key) ?? null;
  check('3 … a paused question is not asked', await again(), [id(1)]);
  const [won, fallen, open] = [id(7), id(8), id(9)];
  const ask = M.askedAgain({ [`~gave.w1.${won}`]: 5, [`~gave.f.${won}`]: 3, [`~gave.w1.${fallen}`]: 5, [`~gave.f.${fallen}`]: 6 }, new Set(['s']), []);
  check('3 … of a won tower; not of one that fell, of one still open, of none, nor a paused one',
    [{ key: 'a', about: [won] }, { key: 'b', about: [fallen] }, { key: 'c', about: [open] }, { key: 'd' }, { key: 's', about: [won] }, { key: 'e', about: [open, won] }].map(ask), [true, false, false, false, false, true]);
  check('3 … towers begun, none won: nothing; no towers at all: everything', [M.askedAgain({}, new Set(), [{ via: `battle:${open}:x` }])({ key: 'a', about: [open] }), M.askedAgain({}, new Set(), [{ via: 'repeat:x' }, {}])({ key: 'a' })], [false, true]);
  globalThis.__disk.set('progress|local:lib:l:me', { answers });
  asked.length = 0;
  check('3 … and nothing is fetched once nobody waits', [await M.packFromService({}, { libraryId: 'lib', areaId: 'area' }, { kind: 'local', id: 'me' }, () => false), asked], [null, []]);
  globalThis.fetch = realFetch;
}

/* 4 — into the learner */
{
  const learner = new M.Learner('lib', { kind: 'local', id: 'x' }, null);
  const cards = [card('k', { facts: ['e#1'] }), card('same', { facts: ['e#1'] })];
  const answer = (key, more = {}) => ({ id: `s-${key}`, card: card(key), given: 0, correctness: 1, ms: 900, at: now - 60_000, ...more });
  check('4 recorded; a question that is gone is let go', M.recordEarly([answer('k'), answer('gone')], learner, cards), 1);
  const all = [...learner.progress.answers.values()];
  const main = all.find((x) => x.key === 'k');
  check('4 … with its own time, as a review', [main.at, main.via.startsWith('repeat:early-'), main.correctness, main.given], [now - 60_000, true, 1, '"a"']);
  check('4 … never twice', [M.recordEarly([answer('k')], learner, cards), learner.progress.answers.size], [0, all.length]);
}

/* -- The browser part ---------------------------------------------------------------------------------------------------------- */
if (findBrowser() === null || process.env.NO_BROWSER === '1') {
  if (process.env.NO_BROWSER === '1') console.log('SKIP browser part (NO_BROWSER=1)');
  else { failed += 1; console.error('FAIL no browser found (set NO_BROWSER=1 to skip the browser part)'); }
} else {
  const dir = await mkdtemp(join(tmpdir(), 'app-early-page-'));
  const page = await buildLoading(dir);
  const SHOTS = process.env.SHOTS ?? null;
  if (SHOTS !== null) mkdirSync(SHOTS, { recursive: true });
  let nth = 0;
  const part = async (width, height, run) => {
    nth += 1;
    if (process.env.ONLY !== undefined && process.env.ONLY !== String(nth)) return;
    const api = await launch({ page, width, height });
    const h = {
      api,
      shot: async (name) => { if (SHOTS !== null) await api.shot(join(SHOTS, `${name}.png`)); },
      q: () => api.eval('document.querySelector("[data-early-question]")?.dataset.earlyQuestion ?? null'),
      gate: () => api.eval('document.querySelector("[data-world-gate]")?.dataset.worldGate ?? null'),
      open: () => api.until(`document.querySelector('[data-world-gate="open"]') !== null`, 30000),
      asked: () => api.until('document.querySelector("[data-early-question]") !== null', 15000),
      ready: () => api.until(`document.querySelector('[data-early-ready="1"]') !== null`, 30000),
      press: (sel) => api.eval(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (b === null) return false; b.click(); return true; })()`),
      choose: (text) => api.eval(`(() => { const b = [...document.querySelectorAll('[data-early-question] button, [data-early-question] label, [data-early-question] [role=radio]')].find((x) => x.textContent.trim().replace(/^[A-E]\\s*/, '') === ${JSON.stringify(text)}); if (!b) return [...document.querySelectorAll('[data-early-question] button')].map((x) => x.textContent); b.click(); return true; })()`),
      send: () => api.eval(`(() => { const b = [...document.querySelectorAll('[data-early-question] button')].find((x) => x.textContent.trim().startsWith('Sprawdź')); if (b) b.click(); return b !== undefined; })()`),
      next: () => api.eval(`(() => { const b = [...document.querySelectorAll('[data-early-question] button')].find((x) => /^(Następne pytanie|Otwórz)$/.test(x.textContent.trim())); if (b) b.click(); return b?.textContent.trim() ?? null; })()`)
    };
    try { await run(h); } finally { await api.close(); }
  };

  await Promise.all([
    part(1280, 860, async (h) => {
      const { api } = h;
      await api.open('w=gospels&gfx=simple&store=6000&cards=900&code=300&learner=900&hold=1&early=3', 200);
      check('5 the question stands while the entries still open', await api.until('document.querySelector("[data-early-question]") !== null', 15000) && await api.eval('document.querySelector("[data-harness=store]") !== null'));
      await api.sleep(100);
      check('5 … in the place of the page (the loading layer rests under it), with what loads now', await api.eval('[document.querySelector("[data-harness=store]").getClientRects().length, document.querySelector("[data-early-line]").textContent.length > 3]'), [0, true]);
      await h.shot('1-page');
      await h.choose('2'); await h.send();
      check('5 answered right while it loads: the verdict stays, the next question on request', [await api.until('document.querySelector("[data-early-done=right]") !== null', 5000), await h.next()], [true, 'Następne pytanie']);
      await api.sleep(150);
      check('5 the next question', await h.q(), 'early-2');
      await api.eval(`(() => { const i = document.querySelector('[data-early-question] input'); i.focus(); window.__input = i; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, 'map'); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      /* A slow device, made on purpose: the layer of the map stays invisible for 2.5 s (otherwise about 0.4 s). The cursor was lost for good then. */
      await api.eval(`(() => { new MutationObserver((_, o) => { const s = document.querySelector('[data-early-slot]'); if (s === null) return; o.disconnect(); const css = document.createElement('style'); css.textContent = '[data-early-slot], [data-early-slot] * { visibility: hidden !important }'; document.head.append(css); setTimeout(() => css.remove(), 2500); }).observe(document.documentElement, { subtree: true, childList: true }); })()`);
      check('5 the map takes the page: the same field moves into its layer, with what was typed and the cursor', await api.until('document.querySelector("[data-early-slot] [data-early-question]") !== null', 20000)
        && await api.sleep(4000) === undefined && await api.eval('[document.querySelector("[data-early-question] input") === window.__input, window.__input.value, document.activeElement === window.__input || document.activeElement.outerHTML.slice(0, 200)]'), [true, 'map', true]);
      await h.shot('2-over-the-map');
      check('5 not loaded yet: no way in', await api.eval('[document.querySelector("[data-early-ready]").dataset.earlyReady, document.querySelector("[data-early-go]") === null]'), ['0', true]);
      await api.eval('window.__release()');
      check('5 loaded, not answered: „Open now", the map waits', [await h.ready(), await api.eval('document.querySelector("[data-early-go]") !== null'), await h.gate()], [true, true, 'closed']);
      await h.shot('3-ready');
      await api.eval(`(() => { const i = window.__input; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, 'mapa'); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      await api.eval(`(() => { const at = window.__at = {}; new MutationObserver(() => { const now = performance.now(); if (document.querySelector('[data-early-done="right"]') !== null) at.right ??= now; if (document.querySelector('[data-world-gate="open"]') !== null) at.open ??= now; }).observe(document.documentElement, { subtree: true, childList: true, attributes: true }); })()`);
      await h.send();
      check('5 answered right: the map opens by itself, without the question', [await h.open(), await h.q()], [true, null]);
      check('5 … after the verdict was seen', await api.eval('window.__at.open - window.__at.right >= 1000'));
      check('5 both answers were handed over', await api.eval('window.__lh.said.map((a) => [a.card.key, a.correctness])'), [['early-1', 1], ['early-2', 1]]);
    }),
    part(390, 800, async (h) => {
      const { api } = h;
      await api.open('w=gospels&gfx=simple&store=700&cards=200&code=100&learner=200&early=3', 200);
      check('5 (phone) loaded, still the first question', [await h.ready(), await h.q()], [true, 'early-1']);
      await h.shot('4-phone');
      check('5 (phone) nothing is wider than the screen', await api.eval('document.documentElement.scrollWidth <= window.innerWidth'));
      await h.choose('3'); await h.send(); await api.sleep(1700);
      check('5 answered wrong: the right answer stays until one goes on', [await h.gate(), await api.eval('document.querySelector("[data-early-question]")?.dataset.earlyDone')], ['closed', 'wrong']);
      await h.shot('5-phone-wrong');
      check('5 … „Open" opens the map', [await h.next(), await h.open(), await h.q()], ['Otwórz', true, null]);

      await api.open('w=gospels&gfx=simple&store=700&cards=200&code=100&learner=200&early=3', 200);
      await h.ready(); await h.press('[data-early-go]');
      check('5 „Open now" without an answer opens the map; nothing is recorded', [await h.open(), await api.eval('window.__lh.said.length')], [true, 0]);

      await api.open('w=gospels&gfx=simple&store=700&cards=200&code=100&learner=200&early=3&calm=1', 200);
      check('5 the entrance of the world is ready as well', await h.ready());
      await h.press('[data-early-go]'); await api.sleep(100);
      check('5 … and stands there at once', await api.eval('(document.querySelector("[data-world-start-go]")?.getClientRects().length ?? 0) > 0'));
    }),
    part(1280, 860, async (h) => {
      const { api } = h;
      const seen = async () => api.eval('window.__seen === true');
      const watch = 'new MutationObserver(() => { if (document.querySelector("[data-early-question]") !== null) window.__seen = true; }).observe(document.documentElement, { subtree: true, childList: true })';
      await api.open('w=gospels&gfx=simple&store=0&cards=0&code=0&learner=0&early=3&calm=1', 0); await api.eval(watch);
      await api.until('document.querySelector("[data-world-start-go]") !== null', 8000); await api.sleep(500);
      check('6 a fast load asks nothing', await seen(), false);
      /* 2026-12-27 (the owner: "the whole loading process should be done during answering") — the button of a big world: the question stands before anything of the map is built. */
      await api.open('w=600&gfx=simple&store=0&cards=0&code=0&learner=0&early=9&calm=1', 0);
      await api.until('document.querySelector("[data-world-start-go]") !== null', 12000); await api.sleep(700);
      await api.eval(`(() => { const at = window.__at = { long: [] }; new PerformanceObserver((l) => { for (const e of l.getEntries()) at.long.push(Math.round(e.duration)); }).observe({ type: 'longtask' });
        new MutationObserver(() => { const n = performance.now(); if (document.querySelector('[data-early-question]') !== null) at.q ??= n; if (document.querySelector('[data-rg-map]') !== null) at.map ??= n; }).observe(document.documentElement, { subtree: true, childList: true }); at.go = performance.now(); return 1; })()`);
      await h.press('[data-world-start-go]'); await h.asked(); await h.ready();
      const at = await api.eval('window.__at');
      console.log(`info the question ${Math.round(at.q - at.go)} ms after the tap, the map ${Math.round(at.map - at.go)} ms; long tasks ${at.long.join(', ')} ms`);
      check('6 a big world: the question comes at once, before the map is built; the map waits for it', [at.q - at.go < 1500, at.q < at.map, await h.gate()], [true, true, 'closed']);
      await api.open('w=gospels&gfx=simple&store=6000&cards=200&code=100&learner=200&early=1', 200); await h.asked();
      await h.choose('2'); await h.send(); await api.sleep(150); await h.next(); await api.sleep(100);
      check('6 no question left while it still loads: the usual loading layer, then the map', [await h.q(), await h.open()], [null, true]);
      await api.open('w=gospels&gfx=simple&store=6000&cards=200&code=100&learner=200&early=3', 200); await h.asked();
      check('6 „No questions now": the loading layer for the rest of this load', [await h.press('[data-early-leave]'), await api.sleep(150), await h.q(), await api.eval('document.querySelector("[data-world-loading]").getClientRects().length > 0'), await h.open(), await h.q()], [true, null, null, true, true, null]);
      await api.open('w=gospels&gfx=simple&store=900&cards=200&code=100&learner=200&early=3&fail=store', 700);
      check('6 the load fails: the question gives way to „Try again"', await api.until('document.querySelector("[data-early-question]") === null && (document.querySelector("[data-world-load-retry]")?.getClientRects().length ?? 0) > 0', 6000));
    })
  ]);
  await rm(dir, { recursive: true, force: true }).catch(() => undefined);
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
