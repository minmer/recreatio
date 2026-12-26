/**
 * 2026-12-24 (guardians order §2, §4–§7) — THE SCREENS OF A CHALLENGE AND OF A TALK (`worldmap/play/ChallengeRun.tsx`,
 * `QuestionScreen.tsx`, `PersonTalk.tsx`, `challengeBox.ts`, the words in `locales/<lang>/cogitaChallenge.json`).
 *
 * Without a browser:
 *   1. the words of §2 in all three languages, the same keys, and none of "attack / enemy / battle / lost" (nor their German and
 *      Polish kin) in any text of the screens;
 *   2. the host's box before a challenge (all new → "Hier ist noch alles neu. Kennst du es schon? Dann zeig es.", partly, nothing
 *      missing; "Kennenlernen" always), above a tower (the number missing), above a person (his `before` or the general sentence,
 *      "2 Fragen beantworten" + "Kennenlernen"; nothing to ask → the speech bubble, `welcome`, "Zuhören"); the time; a quick answer's
 *      brighter light;
 *   3. the question screen rendered to static markup: 2026-12-25 (owner: "this sign should be removed entirely, and instead of that
 *      there should be a back button to the map") — one back button "‹ Mapa" above the card, no circle, no lights and no strength
 *      here (his dots stand over him in the arena); who asks as data — and no clock, no timer, no progress bar.
 * In a browser (headless Edge/Chrome; `harness/challenge.tsx`: the run inside the map's run page, the synthetic world of
 * `harness/challengeWorld.ts`, a fake learner, a fake host map), at 390x844 with touch and at 1280x800 with a mouse:
 *   4. a region of two sub-regions answered all right: they gather first — 2026-12-25 with the choice (4 guardians, 2 sectors, the
 *      groups Pierwsi 2 · Dalsi 2): taken as offered all at once (one gathering), or chosen in groups with Dalsi first (Dalsi asks
 *      first, then a second gathering for Pierwsi; the choice is kept on the device and offered again as "your last choice") — every
 *      question is recorded with the run's `via`, the end is calm with the time; with `covers` fewer questions than there are groups,
 *      without it exactly as many; 2026-12-25 (owner, ARENA.md): every answer stays on the card with "Dalej" (right ones too) and
 *      nothing on the map moves before that tap; after it the moment carries the spark's start: the middle of the chosen option,
 *      score 1;
 *  4b. 2026-12-25 the choice on the screen ("Alle auf einmal (4)" / "In 2 Gruppen", the groups with names and counts) and the map's
 *      group bar (as MapView has it): the bar's line and segments with their counts and states; a switch while a question is open
 *      waits (the segment says "next", the same question stays), after "Dalej" the chosen group asks; 2026-12-25 (owner: the dot's
 *      animation parallel to the new card) the next question is up at once while the reaction plays behind it, and a switch then
 *      waits the same way; the tries never change;
 *  4c. 2026-12-25 (owner: the card appearing and disappearing, the card growing) — M9: the revealed answer grows the card
 *      (`mo-grow`, --mo-cut; reduced `mo-fade`; off nothing); "Dalej" puts the next question up in the same frame, the keyboard on it,
 *      and a still copy of the old card where it stood (inert, aria-hidden, without the card's hooks) that fades out (`mo-gone`;
 *      reduced `mo-fade-out`) and is gone; off: no copy, the new card's M9 lasts 0 s;
 *   5. always wrong: after each wrong answer the right answer and its explanation with "Dalej"; after "Dalej" the map says his
 *      strength rises (one line, the spark from the chosen wrong option, score 0), he gets a warm light and grows; 2026-12-25 (owner):
 *      the learner's tries = the questions missing at the start (izaak: 2); every wrong answer (a guest's too) takes one; with none
 *      left the run ends calmly ("tries", the learn button first) — before, an always-wrong run never ended by itself; the host's
 *      pick of izaak while a guest asks (2026-12-26, owner: a double click gives this guardian's question): izaak asks at once;
 *   6. win one tower, answer wrongly, the host ends the run in its moment (a retreat): the end page says what is won, at most two
 *      close lines, its first button learns exactly what was missing; the tower that gave way was kept at once (gaveWayWrites);
 *      2026-12-25 (owner) — "‹ Mapa" with a wrong answer on the card: one tap and the map is back (no end page), nothing lost (the
 *      answer recorded and taken on, the tower kept — also when the tap comes right after the verdict, before the card's
 *      after-paint accounting reached the run);
 *   7. without the host's map: 2026-12-26 (owner: "double clicking … a question from this specific guardian … always the same
 *      question of this guardian, even if switching to the 1st, the 2nd, the 3rd and returning") — two picks of the one asking change
 *      nothing at all; a pick of another asks HIS question at once; going round all of them and back, twice, everyone asks the very
 *      same question again (card, text, order of options), nothing recorded; after a right answer he has another one; a pick right
 *      after an answer waits for its accounting too and also asks after "Dalej"; Escape = the back button;
 *   8. a talk asks exactly the given groups; a wrong answer is shown right and asked again later; at the end the speech bubble, the
 *      own or the general sentence and "Zuhören"; a person with nothing to ask has the bubble at once; "‹ Mapa" (and Escape) = later;
 *   9. no countdown (nothing on the screen changes while one thinks), buttons and the back button at least 44 px, Tab reaches it
 *      and its focus ring shows, no forbidden word in any visible text in en / de / pl; motion off stops the back button's press (M1).
 * Screenshots (SHOTS=<dir>, default the scratch folder of the order): the question, a wrong answer, the moment's line, the end page,
 * the talk and its end, at 390x844 and 1280x800.
 *
 *   node scripts/app-wm-challenge-screen-check.mjs        (NO_BROWSER=1: the browser part is skipped)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtempSync, rmSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const FE = process.cwd();
const alias = [];

/* -- 1. The words ---------------------------------------------------------------------------------------------------------------- */
const FORBIDDEN = {
  en: /\b(attack\w*|enem(y|ies)|battle\w*|lost|lose|losing|fight\w*)\b/i,
  de: /angriff|angreif|feind|schlacht|kampf|kämpf|verlor|verlier/i,
  pl: /atak|wr[óo]g|bitw|walk[aię]|walcz|przegr|strac/i
};
const flat = (o, p = '', out = {}) => { for (const [k, v] of Object.entries(o)) { const q = p ? `${p}.${k}` : k; if (typeof v === 'string') out[q] = v; else if (v && typeof v === 'object') flat(v, q, out); } return out; };
const words = Object.fromEntries(['en', 'de', 'pl'].map((l) => [l, flat(JSON.parse(readFileSync(join(FE, 'src/locales', l, 'cogitaChallenge.json'), 'utf8')))]));
const keysOf = (l) => Object.keys(words[l]).map((k) => k.replace(/\.(one|few|many|other)$/, '')).filter((k, i, a) => a.indexOf(k) === i).sort();
check('1 the same keys in en, de and pl', [keysOf('de'), keysOf('pl')], [keysOf('en'), keysOf('en')]);
/* 2026-12-25 (owner: "we aren't fighting with the Guardian — he is getting to our side"): gaveWay says he comes over, no longer
   that he gives the tower up. */
check('1 the words of the order (§2), German', ['guardian', 'challenge', 'getToKnow', 'gaveWay', 'retreat', 'waits'].map((k) => words.de[`word.${k}`]),
  ['Wächter des Wissens', 'Herausfordern', 'Kennenlernen', 'Er kommt auf deine Seite', 'Zurückziehen', 'Er wartet auf dich']);
check('1 the words of the order (§2), Polish', ['guardian', 'challenge', 'getToKnow', 'gaveWay', 'retreat', 'waits'].map((k) => words.pl[`word.${k}`]),
  ['Strażnik wiedzy', 'Podejmij wyzwanie', 'Poznaj', 'Przechodzi na twoją stronę', 'Wycofaj się', 'Strażnik czeka']);
check('1 … and English in the same spirit (present, peaceful)', ['guardian', 'challenge', 'getToKnow', 'gaveWay', 'retreat', 'waits'].every((k) => (words.en[`word.${k}`] ?? '') !== ''), true);
for (const l of ['en', 'de', 'pl']) check(`1 no warlike word in the ${l} texts of the screens`, Object.entries(words[l]).filter(([, v]) => FORBIDDEN[l].test(v)).map(([k]) => k), []);
check('1 the box line of the order, word for word (de)', words.de['box.allNew'], 'Hier ist noch alles neu. Kennst du es schon? Dann zeig es.');
check('1 the close line of the order (de, one)', words.de['end.close.one'].replace('{name}', 'Isaak').replace('{count}', '1'), 'Isaak: Es fehlte nur 1 Frage.');
/* 2026-12-25 (owner): the gathering is the fade into the arena — they step into the arena (they no longer gather round a centre on the map). */
check('1 the gather line (de): they step into the arena', words.de['gather.region'], 'Die Wächter dieser Region treten in die Arena');
check('1 the tries in all three languages (Polish plurals)', [words.de['tries.word'], words.pl['tries.word'], ['one', 'few', 'many', 'other'].every((k) => (words.pl[`tries.label.${k}`] ?? '') !== '')], ['Versuche', 'Próby', true]);

/* -- 2./3. Pure helpers and the static question screen ----------------------------------------------------------------------------- */
{
  const dir = mkdtempSync(join(tmpdir(), 'wm-ch-static-'));
  const app = join(FE, 'src/app/').replace(/\\/g, '/');
  const W = `${app}cogita/worldmap/`;
  const H = join(FE, 'scripts/harness/').replace(/\\/g, '/');
  const { writeFileSync } = await import('node:fs');
  writeFileSync(join(dir, 'entry.tsx'), [
    `export * from '${W}play/challengeBox';`, `export { QuestionScreen, FigureCircle, figureColours } from '${W}play/QuestionScreen';`,
    `export { startChallenge, nextAsk, lifeOf, GROW_MAX, triesLeft, triesSpent } from '${W}model/challenge';`,
    `export * from '${H}challengeWorld';`, `export { tFor } from '${app}core/i18n';`, `export { createElement } from 'react';`, `export { renderToStaticMarkup } from 'react-dom/server';`
  ].join('\n'));
  await build({
    entryPoints: { e: join(dir, 'entry.tsx') }, bundle: true, format: 'esm', platform: 'node', outdir: dir, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic',
    nodePaths: [join(FE, 'node_modules')], banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
    plugins: [{ name: 'alias', setup(b) { for (const [filter, file] of alias) b.onResolve({ filter }, () => ({ path: file })); } }]
  });
  const M = await import(pathToFileURL(join(dir, 'e.js')).href);
  rmSync(dir, { recursive: true, force: true });
  const de = M.tFor('de'), pl = M.tFor('pl');
  const now = Date.now();
  const mw = M.modelWorld();
  const w = M.challengeWorld(mw);
  const fresh = M.stateOf(mw, [], now);
  const region = { kind: 'region', region: 'r:ojcowie' };
  const needNew = M.challengeNeed(w, fresh, region);
  const boxNew = M.challengeBox(de, needNew, 'region');
  check('2 all new: the honest line and the two buttons (Herausfordern, Kennenlernen)', [boxNew.line, boxNew.buttons.map((b) => b.label)], ['Hier ist noch alles neu. Kennst du es schon? Dann zeig es.', ['Herausfordern', 'Kennenlernen']]);
  check('2 … it counts every question of the region', [needNew.missing, needNew.all], [9, 9]);
  const part = M.stateOf(mw, ['g:a1', 'g:a2', 'g:i1'], now);
  const needPart = M.challengeNeed(w, part, region);
  const boxPart = M.challengeBox(de, needPart, 'region');
  check('2 partly known: how much is still open, "Kennenlernen" still beside it', [needPart.missing < needPart.all, /^Noch \d+ von \d+ Fragen sind offen/.test(boxPart.line), boxPart.buttons.map((b) => b.key)], [true, true, ['challenge', 'getToKnow']]);
  /* 2026-12-24: a region with one tower won and the rest untouched is NOT "all new" — the line counts every question of the region. */
  const oneWon = M.stateOf(mw, ['g:a1', 'g:a2'], now);
  const needOne = M.challengeNeed(w, oneWon, region);
  const boxOne = M.challengeBox(de, needOne, 'region');
  check('2 one tower won, the others untouched: "Noch 7 von 9", never "alles neu"', [needOne.missing, needOne.all, boxOne.line.startsWith('Noch 7 von 9 Fragen sind offen')], [7, 9, true]);
  const all = M.stateOf(mw, ['g:a1', 'g:a2', 'g:i1', 'g:i2', 'g:j1', 'g:j2', 'g:j3', 'g:y1', 'g:y2'], now);
  const boxNone = M.challengeBox(de, M.challengeNeed(w, all, region), 'region');
  check('2 nothing missing: says so, only "Kennenlernen" (no challenge to start)', [boxNone.line, boxNone.buttons.map((b) => b.key)], ['Hier fehlt nichts mehr.', ['getToKnow']]);
  const boxTower = M.challengeBox(pl, M.challengeNeed(w, fresh, { kind: 'tower', tower: 'jakub' }), 'tower', 2);
  check('2 a tower with towers beneath: Podejmij wyzwanie, Z fundamentem, Poznaj', boxTower.buttons.map((b) => b.label), ['Podejmij wyzwanie', 'Z fundamentem', 'Poznaj']);
  check('2 the box above a tower: the number missing (de one/other, pl few/many)', [M.missingLine(de, 1), M.missingLine(de, 3), M.missingLine(pl, 3), M.missingLine(pl, 20)],
    ['Noch 1 Frage fehlt.', 'Noch 3 Fragen fehlen.', 'Brakuje jeszcze 3 pytań.', 'Brakuje jeszcze 20 pytań.']);
  const lock = M.personBox(de, { name: 'Rebeka', asks: ['g:i1', 'g:j2'] });
  check('2 a person with a lock: the general sentence, "2 Fragen beantworten" and "Kennenlernen"', [lock.talk, lock.line, lock.buttons.map((b) => b.label)], ['lock', 'Bevor wir reden: Zeig mir, was du schon weißt.', ['2 Fragen beantworten', 'Kennenlernen']]);
  check('2 … his own `before` when the episode has one', M.personBox(de, { name: 'Rebeka', before: 'Erst eine Frage.', asks: ['g:i1'] }).line, 'Erst eine Frage.');
  const bubble = M.personBox(pl, { name: 'Rebeka', asks: [], welcome: '  ' });
  check('2 nothing to ask: the speech bubble, the general welcome, "Posłuchaj"', [bubble.talk, bubble.line, bubble.buttons.map((b) => b.key)], ['bubble', 'Dobrze, teraz możemy porozmawiać. Usiądź i posłuchaj.', ['listen']]);
  check('2 the time, calmly', [M.fmtTime(de, 42_000), M.fmtTime(de, 185_000), M.fmtTime(pl, 0)], ['42 s', '3 min 5 s', '0 s']);
  check('2 a quick answer has a slightly brighter light; a slow one none; nothing else depends on it', [M.brightOf(1000) > M.brightOf(5000), M.brightOf(5000) > 0, M.brightOf(9000), M.brightOf(9000, 2) > 0], [true, true, 0, true]);
  check('3 the back button\'s word in all three languages', ['en', 'de', 'pl'].map((l) => words[l]['ask.back']), ['Map', 'Karte', 'Mapa']);
  /* 2026-12-25 (owner): a guardian not conquered yet is WHITE (a little different per tower); one conquered has the colour of how well
     his tower is known, green (well) … yellow … red (fading); people stay warm. Before: quiet blue-violet for every guardian. */
  const rgbOf = (c) => (c.match(/\d+/g) ?? []).map(Number);
  const whiteA = rgbOf(M.figureColours({ kind: 'guardian', id: 'izaak' }).body), whiteB = M.figureColours({ kind: 'guardian', id: 'jakub' }).body;
  const green = rgbOf(M.figureColours({ kind: 'guardian', id: 'izaak', tone: 1 }).body), red = rgbOf(M.figureColours({ kind: 'guardian', id: 'izaak', tone: 0 }).body), mid = rgbOf(M.figureColours({ kind: 'guardian', id: 'izaak', tone: 0.6 }).body);
  check('3 the guardians: white while not conquered (a little different per tower), green … yellow … red once conquered; people are warm',
    [whiteA.every((v) => v >= 235), M.figureColours({ kind: 'guardian', id: 'izaak' }).body !== whiteB, green[1] > green[0] && green[1] > green[2], red[0] > red[1] && red[0] > red[2], mid[0] > mid[2] && mid[1] > mid[2], /^hsl\(([1-4]\d) /.test(M.figureColours({ kind: 'person', id: 'ep' }).body)],
    [true, true, true, true, true, true]);
  /* 2026-12-25 (owner): the learner's tries — the questions missing at the start; every wrong answer takes one. */
  const csTower = M.startChallenge(w, fresh, { kind: 'tower', tower: 'izaak' }, now, 't1');
  const csRegion = M.startChallenge(w, fresh, region, now, 't2');
  check('2 the tries: one per question missing at the start (izaak 2; the region of 9 groups 9), none spent at the start',
    [csTower.tries, csRegion.tries, M.triesLeft(csTower), M.triesSpent(csTower), M.triesSpent({ ...csTower, wrongs: 2 }), M.triesLeft({ ...csTower, wrongs: 5 }), M.triesSpent({ ...csTower, wrongs: 2, done: true })],
    [2, 9, 2, false, true, 0, false]);
  const card = M.cardsOf()[2];
  /* The card's layout effects warn on a server render: only that warning is kept quiet here. */
  const screen = (lights, extra = {}, onBack = () => undefined) => {
    const err = console.error;
    console.error = (...a) => { if (!String(a[0]).includes('useLayoutEffect does nothing on the server')) err(...a); };
    try {
      return M.renderToStaticMarkup(M.createElement(M.QuestionScreen, {
        figure: { kind: 'guardian', id: 'izaak', lights, ...extra }, back: { word: 'Mapa', label: 'Wróć do mapy' }, onBack, card, ask: 'a1', onAnswered: () => undefined,
        who: { title: 'Izaak pyta', line: '3 pytania czekają' }
      }));
    } finally { console.error = err; }
  };
  const three = screen(3, { taken: 1, grown: 1 });
  /* 2026-12-25 (owner): the circle is gone; in its place the back button. Before: one circle button with a light per missing question. */
  check('3 the back button instead of the circle: the only button above the card, its word and its name, the who line beside it',
    [(three.match(/<button[^>]*data-ch-back=/g) ?? []).length, /<header class="cg-ch-top"><button type="button" class="wk-btn wk-btn-line cg-ch-back"/.test(three), /aria-label="Wróć do mapy"/.test(three), /<span>Mapa<\/span>/.test(three), /data-ch-who-line=""><b class="cg-ch-who-name">Izaak pyta<\/b>/.test(three)],
    [1, true, true, true, true]);
  const head = (three.match(/<header class="cg-ch-top">.*?<\/header>/) ?? [''])[0];
  check('3 no circle any more: no ring, no lights, no strength, no arc on the question screen; one button in its header', [/data-ch-circle|cg-ch-circle|cg-ch-ring|data-ch-light=|data-ch-arc|data-ch-strength/.test(three), (head.match(/<button/g) ?? []).length], [false, 1]);
  check('3 who asks as data: his lives held and taken, his growth', [/data-ch-lights="3"/.test(three), /data-ch-taken="1"/.test(three), /data-ch-grown="1"/.test(three)], [true, true, true]);
  check('3 no countdown: no timer, no progress bar, no clock', [/role="timer"/.test(three), /<progress/.test(three), /data-play-clock|cg-play-clock/.test(three)], [false, false, false]);
}

/* -- 4.–9. In a browser ------------------------------------------------------------------------------------------------------------- */
if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') { console.log('SKIP the browser part: no browser found (NO_BROWSER=1)'); }
  else { console.error('FAIL no Edge/Chrome found. Install one, set BROWSER_EXE, or run with NO_BROWSER=1.'); failed += 1; }
} else {
  const SHOTS = process.env.SHOTS ?? 'C:/Users/AKM.LAPTOP-AKM/AppData/Local/Temp/claude/s/408688534574/scratchpad/shots-screens';
  try { mkdirSync(SHOTS, { recursive: true }); } catch { /* no folder: no pictures */ }
  const work = mkdtempSync(join(tmpdir(), 'wm-ch-page-'));
  const style = '.h-stage{position:fixed;inset:0;overflow:hidden;background:linear-gradient(160deg,#dfe7d6,#c9d8c0)}.h-map{position:absolute;inset:0}.h-moment{position:absolute;left:0;right:0;bottom:24px;z-index:9;display:grid;justify-items:center}.h-away{visibility:hidden}.h-bar{position:absolute;top:0;left:0;right:0;z-index:10;display:grid;justify-items:center}';
  const pre = `(function(){var s=document.createElement('style');s.textContent=${JSON.stringify(style)};document.head.appendChild(s);if(!/[?&]keep=1/.test(location.search)){try{localStorage.clear()}catch(e){}}})()`;
  const pages = {};
  for (const lang of ['de', 'pl', 'en']) pages[lang] = await buildPage(join(work, lang), 'challenge', join(FE, 'scripts/harness/challenge.tsx'), { alias, pre, body: 'margin:0;padding:0', lang });
  const VIEWS = [{ tag: 'phone', w: 390, h: 844, touch: true }, { tag: 'desk', w: 1280, h: 800, touch: false }];
  const api = await launch({ page: pages.de, width: 390, height: 844 });
  const shot = async (name) => { try { await api.shot(join(SHOTS, `${name}.png`)); } catch { /* a picture is a bonus */ } };
  const open = async (lang, query, view) => {
    await api.send('Page.navigate', { url: `${pathToFileURL(pages[lang]).href}?${query}` });
    await api.sleep(300);
    await api.size(view.w, view.h, view.touch);
    return api.until(`!!(window.__h && window.__h.ready) || !!document.getElementById('err')`, 8000);
  };
  const H = (expr) => api.eval(`(() => { const h = window.__h; return ${expr}; })()`);
  const err = () => api.eval(`document.getElementById('err')?.textContent ?? null`);
  /** The question on the screen now: its card, who asks, how many lives (held, taken), his growth, the who line; null while none shows. */
  const now = () => api.eval(`(() => { const s = document.querySelector('[data-ch-screen]:not(.is-away)'); const c = s && s.querySelector('[data-card]'); if (!c) return null; return { card: c.dataset.card, who: s.dataset.chWho, lights: Number(s.dataset.chLights), taken: Number(s.dataset.chTaken ?? 0), grown: Number(s.dataset.chGrown ?? 0), line: s.querySelector('.cg-ch-who-line')?.textContent ?? '', answered: !!c.querySelector('.cg-option[disabled]'), next: !!c.querySelector('[data-card-next]') }; })()`);
  /** The box of the option picked last (client px). */
  const pickedBox = () => api.eval(`JSON.stringify((() => { const e = document.querySelector('[data-h-pick]'); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; })())`).then((s) => JSON.parse(s));
  const inBox = (p, b) => p != null && b != null && p.x >= b.l - 1 && p.x <= b.r + 1 && p.y >= b.t - 1 && p.y <= b.b + 1;
  const tap = async (sel, view) => {
    const r = JSON.parse(await api.eval(`JSON.stringify((() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.offsetParent !== null && getComputedStyle(x).visibility !== 'hidden'); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })())`));
    if (r === null) return false;
    if (view.touch) { await api.touch('touchStart', [[r.x, r.y]]); await api.sleep(40); await api.touch('touchEnd', []); await api.sleep(60); }
    else await api.click(r.x, r.y);
    return true;
  };
  /** Answer the question on the screen (right: the first option of the fixture), wait for what comes after. */
  const answer = async (right, view) => {
    /* The screen must stand: a card still coming in (M9) moves under the pointer, and a reaction may still hide it. Under load a
       tap can come too early otherwise (it then answered nothing, and the next step saw the wrong state). */
    const still = `(() => { const s = document.querySelector('[data-ch-screen]:not(.is-away)'); return !!s && !!s.querySelector('[data-card]') && s.getAnimations({ subtree: true }).every((a) => a.playState !== 'running'); })()`;
    await api.until(still, 3000);
    const q = await now();
    if (q === null) return null;
    const want = await H(`h.right(${JSON.stringify(q.card)})`);
    const sel = await api.eval(`(() => { const o = [...document.querySelectorAll('[data-ch-screen]:not(.is-away) .cg-option')]; const i = o.findIndex((b) => (b.textContent.trim() === ${JSON.stringify(want)}) === ${right}); if (i < 0) return null; o.forEach((b) => b.removeAttribute('data-h-pick')); o[i].setAttribute('data-h-pick', ''); return true; })()`);
    if (sel === null) return null;
    /* answered: its verdict and "Dalej" on the card (or the end) */
    const came = `(() => { if (document.querySelector('[data-ch-end], [data-ch-talk-end], [data-h-closed]')) return true; const c = document.querySelector('[data-ch-screen]:not(.is-away) [data-card]'); return !!c && (c.dataset.card !== ${JSON.stringify(q.card)} || !!c.querySelector('[data-card-next]')); })()`;
    for (let i = 0; i < 2; i += 1) {
      await api.until(still, 2000);
      /* once more only on the same question, its option still open (never an answer to the next one) */
      if (i > 0 && !(await api.eval(`(() => { const c = document.querySelector('[data-ch-screen]:not(.is-away) [data-card]'); return !!c && c.dataset.card === ${JSON.stringify(q.card)} && !!c.querySelector('[data-h-pick]:not([disabled])'); })()`))) break;
      await tap('[data-h-pick]', view);
      if (await api.until(came, 4000)) break;
    }
    /* 2026-12-25 — the revealed answer grows the card (M9, clip-path for 180 ms): "Dalej" is tapped once it is uncovered, as an eye
       would (what is not painted yet is not hit either). */
    await api.until(`!!document.querySelector('[data-ch-end], [data-ch-talk-end], [data-h-closed]') || ${still}`, 2000);
    return q;
  };
  /** 2026-12-25: "Dalej" after an answer (right ones too); waits for the next question or the end. False: no "Dalej" on the card. */
  const dalej = async (view) => {
    if (!(await tap('[data-ch-screen]:not(.is-away) [data-card-next]', view))) return false;
    await api.until(`!!document.querySelector('[data-ch-end]') || !!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]:not(:has(.cg-option[disabled]))')`, 4000);
    return true;
  };
  const sizes = (sel) => api.eval(`JSON.stringify([...document.querySelectorAll(${JSON.stringify(sel)})].filter((e) => e.offsetParent !== null).map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }))`).then((s) => JSON.parse(s));
  const visibleText = () => api.eval(`document.body.innerText`);
  const textOk = async (lang, label) => { const s = await visibleText(); const hit = s.match(FORBIDDEN[lang]); check(`9 ${label}: no warlike word on the screen (${lang})`, hit === null ? null : hit[0], null); };

  for (const view of VIEWS) {
    const tag = view.tag;
    /* 4. a region of two sub-regions, all right — with covers and without */
    for (const covers of [true, false]) {
      await open('de', `target=region&key=r:ojcowie${covers ? '' : '&covers=0&choose=groups:1'}`, view);
      check(`4 ${tag}: the page runs`, await err(), null);
      await api.until(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]')`, 5000);
      check(`4 ${tag}: before the first question the guardians gathered (one quiet line)`, await H(`h.moments.length > 0 ? [h.moments[0].kind, h.moments[0].line] : null`), ['gather', 'Die Wächter dieser Region treten in die Arena']);
      /* 2026-12-25 (owner: "let the user make this decision") — two sub-regions: the start offers all at once or in groups. */
      const offer = await H(`h.moments[0]?.choose ?? null`);
      check(`4 ${tag}: two sub-regions → the start offers the choice: 4 guardians in 2 sectors, the groups Pierwsi 2 · Dalsi 2, nothing kept yet`,
        offer === null ? null : [offer.count, offer.sectors, offer.groups.map((g) => [g.name, g.count]), offer.kept], [4, 2, [['Pierwsi', 2], ['Dalsi', 2]], false]);
      check(`4 ${tag}: ${covers ? 'taken as offered (4 ≤ 12): all at once' : 'chosen: in groups, Dalsi first — Jakub or Józef asks first'}`,
        await H(`(() => { const s = h.states[h.states.length - 1]; return [s.mode, s.active, s.groups]; })()`), covers ? ['all', 0, [2, 2]] : ['groups', 1, [2, 2]]);
      if (!covers) check(`4 ${tag}: the first question is Dalsi's`, await H(`(() => { const q = document.querySelector('[data-ch-screen]:not(.is-away)'); return ['jakub', 'jozef'].includes(q?.dataset.chWho ?? ''); })()`), true);
      if (covers) {
        const first = await now();
        check(`9 ${tag}: the back button at the top left, at least 44 px, its word "Karte"; no circle`, JSON.parse(await api.eval(`JSON.stringify((() => { const e = document.querySelector('[data-ch-back]'); const r = e.getBoundingClientRect(); return [r.left < 40, r.top < 60, r.width >= 44, r.height >= 44, e.textContent.trim(), !document.querySelector('[data-ch-circle], .cg-ch-circle')]; })())`)), [true, true, true, true, 'Karte', true]);
        /* The keyboard reaches it, and its focus ring shows (its own shadow once hid the kit's ring: same weight, later file). */
        let focused = false;
        for (let i = 0; i < 12 && !focused; i += 1) {
          await api.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
          await api.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
          focused = await api.eval(`!!document.activeElement?.matches('[data-ch-back]')`);
        }
        /* the ring's own value, not a moment of the kit's easing (a touch screen's page may not have stepped it yet) */
        const ringNow = await api.eval(`(() => { const e = document.activeElement, was = e.style.transition; e.style.transition = 'none'; const v = getComputedStyle(e).boxShadow; e.style.transition = was; return v + ' · focus-visible ' + e.matches(':focus-visible'); })()`);
        check(`9 ${tag}: Tab reaches "‹ Karte" and its focus ring shows (${ringNow})`, [focused, /0px 0px 0px 3px/.test(ringNow ?? '')], [true, true]);
        await api.eval(`(document.activeElement?.blur(), true)`);
        check(`4 ${tag}: the screen says who asks and how many of his questions wait`, [first !== null && first.lights > 0, /^\d+ Fragen? warte/.test(first?.line ?? '')], [true, true]);
        const t0 = await visibleText();
        await api.sleep(2200);
        check(`9 ${tag}: no countdown — nothing on the screen changes while one thinks`, [await visibleText() === t0, await api.eval(`!document.querySelector('[role=timer], progress, .cg-play-clock')`)], [true, true]);
        const opt = JSON.parse(await api.eval(`JSON.stringify((() => { const e = document.querySelector('[data-ch-screen] .cg-option'); const r = e.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { hit: at === e || e.contains(at), h: Math.round(r.height), inside: r.bottom <= innerHeight && r.right <= innerWidth }; })())`));
        check(`9 ${tag}: the first answer is reachable and ≥ 44 px high`, [opt.hit, opt.h >= 44, opt.inside], [true, true, true]);
        await textOk('de', `${tag} question`);
        await shot(`question-de-${view.w}x${view.h}`);
      }
      let n = 0;
      for (let i = 0; i < 40; i += 1) {
        if (await api.eval(`!!document.querySelector('[data-ch-end]')`)) break;
        const before = n === 0 ? await H(`[h.moments.length, h.states.length]`) : null;
        const q = await answer(true, view);
        if (q === null) { await api.sleep(150); continue; }
        n += 1;
        if (before !== null) {
          /* 2026-12-25 (owner): "I want to see the answer" — the card says right and waits for "Dalej"; nothing on the map moves first. */
          await api.sleep(400);
          check(`4 ${tag}: a right answer stays on the card with "Dalej"; the map waits (no moment, no new state) until it is tapped`,
            [(await now())?.next, await H(`[h.moments.length, h.states.length]`)], [true, before]);
          const box = await pickedBox();
          await dalej(view);
          check(`4 ${tag}: after "Dalej" the map shows the right answer (a moment "right")`, await H(`h.moments.slice(${before[0]}).map((m) => m.kind)[0] ?? null`), 'right');
          const sp = await H(`h.moments[${before[0]}].spark ?? null`);
          check(`4 ${tag}: the spark starts at the chosen option (its middle), in the colour of a right answer (score 1)`, [inBox(sp, box), sp?.score], [true, 1]);
        } else await dalej(view);
      }
      const recs = await H(`h.records.map((r) => [r.group, r.correctness, r.via])`);
      check(`4 ${tag}${covers ? '' : ' (no covers)'}: the run ends by itself once every guardian gave way`, await api.eval(`document.querySelector('[data-ch-end]')?.dataset.chEnd ?? null`), 'done');
      check(`4 ${tag}${covers ? '' : ' (no covers)'}: ${covers ? 'covers: fewer questions than the 9 groups' : 'without covers: all 9 groups asked'}`, covers ? n < 9 && n >= 5 : n, covers ? true : 9);
      check(`4 ${tag}: every answer recorded as an ordinary answer with the run's via, once`, [recs.length, recs.every((r) => r[1] === 1 && /challenge/.test(String(r[2]))), new Set(recs.map((r) => r[2])).size], [n, true, 1]);
      check(`4 ${tag}: ${covers ? 'all at once: one gathering (nobody waits)' : 'in groups: group after group (a second gathering: Pierwsi after Dalsi)'}`,
        await H(`h.moments.filter((m) => m.kind === 'gather').map((m) => m.line)`),
        covers ? ['Die Wächter dieser Region treten in die Arena'] : ['Die Wächter dieser Region treten in die Arena', 'Gruppe 1 von 2: Pierwsi — 2 Wächter fragen jetzt']);
      check(`4 ${tag}: the end is calm: the time, one button back`, [await api.eval(`!!document.querySelector('[data-ch-end=done] [data-ch-time]')`), await api.eval(`document.querySelectorAll('[data-ch-end] button').length`)], [true, 1]);
      if (covers) { await textOk('de', `${tag} end`); await shot(`end-done-de-${view.w}x${view.h}`); }
      if (!covers) {
        /* The choice is kept on this device and offered again (never forced). */
        check(`4 ${tag}: the choice is kept on this device`, await api.eval(`localStorage.getItem('cg-ch-groups')`), 'groups');
        await open('de', 'target=region&key=r:ojcowie&keep=1', view);
        await api.until(`!!(window.__h && window.__h.moments.length > 0)`, 4000);
        const again = await H(`h.moments[0]?.choose ?? null`);
        check(`4 ${tag}: the next challenge offers the kept choice as the default ("your last choice"): in groups`, again === null ? null : [again.mode, again.kept], ['groups', true]);
        await api.eval(`(localStorage.clear(), true)`);
      }
    }

    /* 4b. 2026-12-25 (owner: "there should be the real sign that I see, okay, here I have this batch") — the choice on the screen and
       the map's group bar: in groups, Pierwsi first; the bar shows both groups with their counts; a switch while a question is open
       waits ("next") and the open question stays; after its answer and "Dalej" the chosen group asks; while the answer's reaction plays
       behind the next question (it is up at once) a switch waits the same way. */
    {
      await open('de', 'target=region&key=r:ojcowie&covers=0&hold=1&bar=1', view);
      await api.until(`!!document.querySelector('[data-ch-choice]')`, 5000);
      const panel = JSON.parse(await api.eval(`JSON.stringify((() => { const f = document.querySelector('[data-ch-choice]'); return { title: f.querySelector('.cg-ch-title')?.textContent, modes: [...f.querySelectorAll('[data-ch-mode] .cg-ch-choice-name')].map((e) => e.textContent), on: f.dataset.chChoice }; })())`));
      check(`4b ${tag}: the choice says how many stand and offers "Alle auf einmal (4)" / "In 2 Gruppen" (the default: all at once)`, panel, { title: '4 Wächter stehen in der Arena', modes: ['Alle auf einmal (4)', 'In 2 Gruppen'], on: 'all' });
      await tap('[data-ch-choice] [data-ch-mode=groups]', view);
      await api.until(`!!document.querySelector('[data-ch-choice] [data-ch-group]')`, 2000);
      check(`4b ${tag}: in groups — which group begins, each with its name and count`, await api.eval(`[...document.querySelectorAll('[data-ch-choice] [data-ch-group] .cg-ch-choice-gname')].map((e) => e.textContent)`), ['Gruppe 1 · Pierwsi · 2 Wächter', 'Gruppe 2 · Dalsi · 2 Wächter']);
      await shot(`choice-de-${view.w}x${view.h}`);
      await tap('[data-ch-choice] [data-ch-go]', view);
      await api.until(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]') && !!document.querySelector('[data-ch-groups=groups]')`, 5000);
      const bar = () => api.eval(`JSON.stringify((() => { const b = document.querySelector('[data-ch-groups]'); if (!b) return null; return { kind: b.dataset.chGroups, active: b.dataset.chGroupsActive, now: b.querySelector('.cg-ch-groups-now')?.textContent, seg: [...b.querySelectorAll('[data-ch-group]')].map((e) => [e.dataset.chGroupState, Number(e.dataset.chGroupCount), e.dataset.chGroupNext ?? '']) }; })())`).then((s) => JSON.parse(s));
      check(`4b ${tag}: the group bar: "Gruppe 1 von 2 · Pierwsi · 2 Wächter", two segments (asking 2 · waiting 2)`, await bar(), { kind: 'groups', active: '0', now: 'Gruppe 1 von 2 · Pierwsi · 2 Wächter', seg: [['active', 2, ''], ['waiting', 2, '']] });
      const q0 = await now();
      await tap('[data-ch-groups] [data-ch-group="1"]', view);
      await api.sleep(250);
      const b1 = await bar(), q1 = await now();
      check(`4b ${tag}: a switch while a question is open waits: the segment says "next", the same question stays, the run's group is queued`,
        [b1?.seg[1]?.[2], q1?.card === q0?.card, q1?.who === q0?.who, await H(`(() => { const s = h.states[h.states.length - 1]; return [s.active, s.queued]; })()`)], ['1', true, true, [0, 1]]);
      await shot(`groups-next-de-${view.w}x${view.h}`);
      await answer(true, view);
      await tap('[data-ch-screen]:not(.is-away) [data-card-next]', view);
      /* the moment (right) waits in hold: release it, the chosen group asks */
      await api.until(`!!document.querySelector('.h-moment')`, 3000);
      await H(`(h.release(), true)`);
      await api.until(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]:not(:has(.cg-option[disabled]))') || !!document.querySelector('.h-moment')`, 4000);
      /* a gave-way moment (Abraham or Izaak had one question left?) — release whatever stands until a question shows */
      for (let i = 0; i < 3 && await api.eval(`!!document.querySelector('.h-moment')`); i += 1) { await H(`(h.release(), true)`); await api.sleep(200); }
      await api.until(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]:not(:has(.cg-option[disabled]))')`, 4000);
      const b2 = await bar(), q2 = await now();
      check(`4b ${tag}: after "Dalej" the chosen group asks (Dalsi: Jakub or Józef); the bar moved, nothing marked "next"`, [b2?.active, ['jakub', 'jozef'].includes(q2?.who ?? ''), b2?.seg.map((x) => x[2])], ['1', true, ['', '']]);
      await shot(`groups-switched-de-${view.w}x${view.h}`);
      /* 2026-12-25 (owner: the dot's animation parallel to the new card) — the reaction plays behind the next question, which is up
         at once: a switch meanwhile is one while a question is open — it waits ("next"), the question on the screen stays. */
      await answer(true, view);
      await tap('[data-ch-screen]:not(.is-away) [data-card-next]', view);
      await api.until(`!!document.querySelector('.h-moment')`, 3000);
      const q3a = await now();
      check(`4b ${tag}: after "Dalej" the next question is up at once, while the reaction still plays (behind it)`, [q3a !== null && !q3a.answered, await H(`h.moments[h.moments.length - 1]?.behind === true`)], [true, true]);
      await H(`(h.group(0), true)`);
      await api.sleep(250);
      const b3 = await bar(), q3 = await now();
      check(`4b ${tag}: a switch while the reaction plays behind the question waits too: "next" on Pierwsi, the same question stays`,
        [b3?.seg[0]?.[2], q3?.card === q3a?.card, q3?.who === q3a?.who, await H(`(() => { const s = h.states[h.states.length - 1]; return [s.active, s.queued]; })()`)], ['1', true, true, [1, 0]]);
      for (let i = 0; i < 3 && await api.eval(`!!document.querySelector('.h-moment')`); i += 1) { await H(`(h.release(), true)`); await api.sleep(200); }
      await answer(true, view);
      await tap('[data-ch-screen]:not(.is-away) [data-card-next]', view);
      await api.until(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]:not(:has(.cg-option[disabled]))')`, 4000);
      for (let i = 0; i < 3 && await api.eval(`!!document.querySelector('.h-moment')`); i += 1) { await H(`(h.release(), true)`); await api.sleep(200); }
      const q4 = await now();
      check(`4b ${tag}: … after its answer and "Dalej" Pierwsi asks (Abraham or Izaak)`, [await H(`h.states[h.states.length - 1].active`), ['abraham', 'izaak'].includes(q4?.who ?? '')], [0, true]);
      check(`4b ${tag}: the tries never changed by switching (9 questions)`, await H(`[...new Set(h.states.map((s) => s.tries))]`), [9]);
    }

    /* 4c. 2026-12-25 (owner: "think about short, quick animation, how the card, the question is appearing and disappearing"; "also think
       about the growing of the card. A short animation when the right answer is revealed") — M9: the revealed answer grows the card
       (clip-path, never its height), "Dalej" leaves a still copy of the old card where it stood (inert, unseen by screen readers, no
       hook of the card) that fades out while the next question comes in — in the same frame; the keyboard lands on the new card.
       Reduced: fades only; off: nothing moves, no copy. */
    for (const motion of ['full', 'reduced', 'off']) {
      await open('de', 'target=region&key=r:ojcowie', view);
      await api.eval(`(document.documentElement.dataset.motion = ${JSON.stringify(motion)}, window.__anims = [], document.addEventListener('animationstart', (e) => window.__anims.push(e.animationName)), true)`);
      await api.until(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]')`, 5000);
      await api.sleep(400);
      const h0 = await api.eval(`document.querySelector('[data-ch-screen] .cg-ch-frame')?.getBoundingClientRect().height ?? 0`);
      await api.eval(`(window.__anims.length = 0, true)`);
      const q = await answer(true, view);
      const grow = JSON.parse(await api.eval(`JSON.stringify((() => { const f = document.querySelector('[data-ch-screen] .cg-ch-frame'); return { grew: f.getBoundingClientRect().height - ${h0}, anims: [...new Set(window.__anims)].sort(), cut: parseFloat(f.style.getPropertyValue('--mo-cut')) || 0 }; })())`));
      if (motion === 'full') check(`4c ${tag}: the revealed answer grows the card (mo-grow, the added ${Math.round(grow.grew)} px uncovered: --mo-cut), its size never animated`, [grow.grew > 2, grow.anims.includes('mo-grow'), grow.cut > 0], [true, true, true]);
      if (motion === 'reduced') check(`4c ${tag} reduced: the revealed answer only fades in (mo-fade), no uncovering`, [grow.anims.includes('mo-fade'), grow.anims.includes('mo-grow')], [true, false]);
      if (motion === 'off') check(`4c ${tag} off: the revealed answer stands at once (no animation)`, grow.anims, []);
      const old = JSON.parse(await api.eval(`JSON.stringify((() => { const r = document.querySelector('[data-ch-screen] [data-ch-ask]').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width)]; })())`));
      await api.eval(`(window.__anims.length = 0, true)`);
      /* "Dalej" by the keyboard (it holds the focus): the copy and the new card in the very same frame */
      const swap = JSON.parse(await api.eval(`new Promise((done) => { const b = document.querySelector('[data-ch-screen]:not(.is-away) [data-card-next]'); const had = document.activeElement === b; b.click(); requestAnimationFrame(() => {
        const g = document.querySelector('[data-ch-gone]'), n = document.querySelector('[data-ch-screen]:not(.is-away) [data-card]'), a = document.querySelector('[data-ch-screen] [data-ch-ask]');
        const gr = g?.getBoundingClientRect();
        done(JSON.stringify({ had, gone: g === null ? null : { at: [Math.round(gr.left), Math.round(gr.top), Math.round(gr.width)], hidden: g.getAttribute('aria-hidden'), inert: g.hasAttribute('inert'), hooks: g.querySelectorAll('[data-card], [data-card-next], [data-ch-ask], [data-h-pick], [id], [role], [tabindex]').length }, next: n === null ? null : { card: n.dataset.card, open: !n.querySelector('.cg-option[disabled]'), rises: a?.classList.contains('mo-next') ?? false, ms: a === null ? null : getComputedStyle(a).animationDuration }, focus: !!document.activeElement?.closest('[data-ch-screen] [data-ch-ask]') })); }); })`));
      await api.sleep(600);
      const later = JSON.parse(await api.eval(`JSON.stringify({ gone: document.querySelectorAll('[data-ch-gone]').length, anims: [...new Set(window.__anims)].sort() })`));
      check(`4c ${tag} ${motion}: "Dalej" — the next question is up in the same frame, open, and the keyboard is on it`, [swap.had, swap.next !== null && swap.next.card !== q?.card, swap.next?.open, swap.focus], [true, true, true, true]);
      if (motion === 'off') check(`4c ${tag} off: no copy, nothing moves (the new card's M9 lasts 0 s, nothing leaves, nothing grows)`, [swap.gone, swap.next?.ms, later.anims.filter((x) => x !== 'mo-next')], [null, '0s', []]);
      else {
        check(`4c ${tag} ${motion}: the old card's still copy stands where it stood (±1 px), inert, hidden from screen readers, without the card's hooks`,
          swap.gone === null ? null : [swap.gone.at.every((v, i) => Math.abs(v - old[i]) <= 1), swap.gone.hidden, swap.gone.inert, swap.gone.hooks], [true, 'true', true, 0]);
        check(`4c ${tag} ${motion}: it fades out (${motion === 'full' ? 'mo-gone, rising' : 'mo-fade-out, a fade only'}) while the new one comes in (${motion === 'full' ? 'mo-next' : 'mo-fade'}), and is gone after 600 ms`,
          [later.anims.includes(motion === 'full' ? 'mo-gone' : 'mo-fade-out'), later.anims.includes(motion === 'full' ? 'mo-next' : 'mo-fade'), swap.next?.rises, later.gone], [true, true, true, 0]);
      }
      if (motion === 'full') await shot(`swap-after-de-${view.w}x${view.h}`);
    }

    /* 5. always wrong (one guardian). 2026-12-25 (owner): the tries — izaak misses 2 questions, so two wrong answers end the run
       calmly; between them the guest (Abraham, an easier question) asks: the host's pick of izaak (a double click on him in the
       arena) and izaak asks again at once; the screen shows his strength. */
    await open('pl', 'target=tower&key=izaak', view);
    await api.until(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]')`, 5000);
    let grownMax = 0, warmMax = 0, stuck = false, nexts = 0, wrongs = 0, circle = null, wrongSpark = null;
    const guests = [];
    for (let i = 0; i < 9 && await api.eval(`!document.querySelector('[data-ch-end]')`); i += 1) {
      let q0 = await now();
      if (q0 === null) { stuck = true; break; }
      if (q0.who !== 'izaak') {
        guests.push([q0.who, q0.lights]);
        await H(`(h.pick('izaak'), true)`);
        await api.until(`(() => { const s = document.querySelector('[data-ch-screen]:not(.is-away)'); return !!s && s.dataset.chWho === 'izaak' && !!s.querySelector('[data-card]:not(:has(.cg-option[disabled]))'); })()`, 3000);
        q0 = await now();
        if (q0 === null || q0.who !== 'izaak') { stuck = true; break; }
        circle = [q0.grown, q0.line.endsWith(' · Siła: 1')];
      }
      const states0 = await H(`h.states.length`);
      const q = await answer(false, view);
      if (q === null) { stuck = true; break; }
      wrongs += 1;
      const wbox = await pickedBox();
      const after = await now();
      if (after === null || !after.next) { stuck = true; break; }
      nexts += 1;
      if (i === 0) {
        check(`5 ${tag}: after a wrong answer the right answer, its explanation and "Dalej"`, [await api.eval(`!!document.querySelector('[data-ch-screen] .cg-verdict, [data-ch-screen] [data-option-said]')`), await api.eval(`/Izaak|Rebek|Abraham/.test(document.querySelector('[data-ch-screen] .cg-face-after')?.innerText ?? '')`), await api.eval(`document.querySelector('[data-card-next]')?.textContent`)], [true, true, 'Dalej']);
        check(`5 ${tag}: before "Dalej" nothing changes (the last moment is still the gathering, no new state)`, [await H(`h.moments[h.moments.length - 1].kind`), await H(`h.states.length`)], ['gather', states0]);
        await textOk('pl', `${tag} wrong`);
        await shot(`wrong-pl-${view.w}x${view.h}`);
      }
      await dalej(view);
      if (i === 0) check(`5 ${tag}: after "Dalej" the map says in one line that his strength rises`, await H(`(() => { const m = h.moments[h.moments.length - 1]; return [m.kind, m.tower, /Siła strażnika Izaak rośnie/.test(m.line)]; })()`), ['wrong', 'izaak', true]);
      if (wrongSpark === null) { const sp = await H(`(() => { const m = h.moments[h.moments.length - 1]; return m.kind === 'wrong' && m.tower === 'izaak' ? m.spark ?? false : null; })()`); if (sp !== null) wrongSpark = [inBox(sp, wbox), sp === false ? null : sp.score]; }
      const g = await H(`h.states[h.states.length - 1].guardians.izaak`);
      grownMax = Math.max(grownMax, g.grown);
      warmMax = Math.max(warmMax, g.warm);
    }
    const limit = await H(`Math.max(...h.states.map((s) => Math.max(0, ...Object.values(s.guardians).map((g) => g.grown))))`);
    check(`5 ${tag}: always wrong — never stuck, "Dalej" after each, the end comes calmly after as many wrong answers as there were tries (2)`, [stuck, nexts, wrongs, await api.eval(`document.querySelector('[data-ch-end]')?.dataset.chEnd ?? null`)], [false, 2, 2, 'tries']);
    check(`5 ${tag}: the end by tries: its own title, the time, "learn what was missing" first`, [await api.eval(`document.querySelector('[data-ch-end] .cg-ch-title')?.textContent`), await api.eval(`!!document.querySelector('[data-ch-end] [data-ch-time]')`), await api.eval(`document.querySelector('[data-ch-end] .cg-ch-buttons button')?.dataset.ch`)], [words.pl['end.triesTitle'], true, 'learn']);
    await textOk('pl', `${tag} tries end`);
    await shot(`end-tries-pl-${view.w}x${view.h}`);
    check(`5 ${tag}: he gets a warm light for each wrong answer (2, at most as many as his tower has questions) and grows, no further than his limit`, [warmMax, grownMax === limit, grownMax >= 1 && grownMax <= 4], [2, true, true]);
    check(`5 ${tag}: after a wrong answer an easier question from the foundation: Abraham asks as a guest, with his own lights`, [guests.length >= 1, guests.every(([who, n]) => who === 'abraham' && n > 0)], [true, true]);
    check(`5 ${tag}: izaak picked while the guest asks: izaak asks at once, his growth and "Siła: 1" in the who line`, circle, [1, true]);
    check(`5 ${tag}: a wrong answer's spark starts at the chosen (wrong) option, in the colour of a wrong answer (score 0)`, wrongSpark, [true, 0]);

    /* 6. win one tower, a wrong answer, the host ends the run in its moment (a retreat); then "‹ Karte" with an answer on the card */
    await open('de', 'target=region&key=r:pierwsi', view);
    await api.until(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]')`, 5000);
    for (let i = 0; i < 6 && !(await H(`h.states.some((s) => Object.values(s.guardians).some((g) => g.gaveWay))`)); i += 1) { await answer(true, view); await dalej(view); }
    const wonTower = await H(`(() => { const s = h.states[h.states.length - 1]; return Object.entries(s.guardians).filter(([, g]) => g.gaveWay).map(([k]) => k); })()`);
    check(`6 ${tag}: a guardian gave way and his tower was kept at once`, [wonTower.length >= 1, await H(`h.kept.length >= 1`), await H(`h.moments.some((m) => m.kind === 'gaveWay')`)], [true, true, true]);
    if (await api.eval(`!document.querySelector('[data-ch-end]')`)) {
      await answer(false, view);
      await H(`(h.momentAnswer = 'retreat', true)`);
      await tap('[data-ch-screen]:not(.is-away) [data-card-next]', view);
      await api.until(`!!document.querySelector('[data-ch-end]')`, 4000);
      await H(`(h.momentAnswer = 'continue', true)`);
      check(`6 ${tag}: the host ends the run in its moment (a retreat): the end page without a warning`, [await H(`h.moments[h.moments.length - 1].kind`), await api.eval(`document.querySelector('[data-ch-end]')?.dataset.chEnd`)], ['wrong', 'retreat']);
      check(`6 ${tag}: the end page: what is won, at most two close lines, the time`, [await api.eval(`Number(document.querySelector('[data-ch-won]')?.dataset.chWon ?? -1) >= 1`), await api.eval(`document.querySelectorAll('[data-ch-close]').length <= 2`), await api.eval(`!!document.querySelector('[data-ch-end] [data-ch-time]')`)], [true, true, true]);
      check(`6 ${tag}: the first button learns exactly what was missing`, await api.eval(`document.querySelector('[data-ch-end] .cg-ch-buttons button')?.dataset.ch`), 'learn');
      const bsz = await sizes('[data-ch-end] button');
      check(`9 ${tag}: the end page's buttons are at least 44 px high`, bsz.every(([, h]) => h >= 44), true);
      await textOk('de', `${tag} retreat`);
      await shot(`end-retreat-de-${view.w}x${view.h}`);
      await tap('[data-ch=learn]', view);
      check(`6 ${tag}: "Das Fehlende kennenlernen" gives the host what was missing (towers and their groups, the wrong one among them, nothing won)`,
        await H(`(() => { const l = h.learned[0]; const wrong = h.records.filter((r) => r.correctness < 0.9).map((r) => r.group); const won = Object.entries(h.states[h.states.length - 1].guardians).filter(([, g]) => g.gaveWay).map(([k]) => k); return [h.learned.length, l.towers.length >= 1, l.groups.length >= 1, wrong.every((g) => l.groups.includes(g)), l.towers.every((t) => !won.includes(t))]; })()`),
        [1, true, true, true, true]);
    } else check(`6 ${tag}: the region was not over after one tower`, false, true);
    /* 2026-12-25 (owner) — "‹ Karte" with a wrong answer still on the card: one tap, the map is back, nothing lost. */
    await open('de', 'target=region&key=r:pierwsi', view);
    await api.until(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]')`, 5000);
    for (let i = 0; i < 6 && !(await H(`h.states.some((s) => Object.values(s.guardians).some((g) => g.gaveWay))`)); i += 1) { await answer(true, view); await dalej(view); }
    /* the wrong answer stands on the card (the last "Dalej" may still be playing its reaction: wait for a fresh question first) */
    await api.until(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card] .cg-option:not([disabled])')`, 4000);
    /* before it; then "‹ Karte" right after the verdict shows — the answer reaches the run only after its picture (CardFace
       afterPaint), and leaving waits for it */
    const asked0 = await H(`[h.records.length + 1, h.states[h.states.length - 1].asked, h.kept.length]`);
    const wq = await answer(false, view);
    await tap('[data-ch-back]', view);
    await api.until(`!!document.querySelector('[data-h-closed]')`, 3000);
    check(`6 ${tag}: "‹ Karte" reaches the map in one tap: closed at once, never the end page`, [await H(`h.closed`), await api.eval(`!!document.querySelector('[data-h-closed]')`), await api.eval(`!!document.querySelector('[data-ch-end]')`)], [1, true, false]);
    check(`6 ${tag}: … and loses nothing: the wrong answer was recorded and is taken on (one more asked), the tower that came over stays kept`,
      [wq !== null, await H(`h.records.length`) === asked0[0], await H(`h.states[h.states.length - 1].asked`), await H(`h.kept.length >= 1`)], [true, true, asked0[1] + 1, true]);

    /* 7. without the host's map: the host's pick (2026-12-25, owner: a double click on a guardian; then: "after double-clicking of a
       guardian, the question should be the same, so that there's not the possibility to change the question by double-clicking the
       guardian"; 2026-12-26: he asks at once, everyone keeps his own open question); Escape = the back button. */
    await open('de', 'target=foundation&key=jakub&host=none', view);
    await api.until(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]')`, 5000);
    const face = () => api.eval(`(() => { const s = document.querySelector('[data-ch-screen]:not(.is-away)'); const c = s && s.querySelector('[data-card]'); return c ? { who: s.dataset.chWho, ask: s.querySelector('[data-ch-ask]')?.dataset.chAsk ?? null, card: c.dataset.card, options: [...c.querySelectorAll('.cg-option')].map((b) => b.textContent.trim()), text: c.textContent } : null; })()`);
    const face0 = await face();
    const who0 = face0?.who;
    const others = await H(`Object.entries(h.states[h.states.length - 1].guardians).filter(([, g]) => !g.gaveWay && g.lights > 0).map(([k]) => k)`);
    check(`7 ${tag}: the foundation has several guardians who still ask`, [others.length >= 2, others.includes('jakub')], [true, true]);
    /* two picks of the one asking now: nothing changes (the card, its text, the order of its options, the question's number) */
    await H(`(h.pick(${JSON.stringify(who0)}), true)`);
    await api.sleep(350);
    await H(`(h.pick(${JSON.stringify(who0)}), true)`);
    await api.sleep(450);
    check(`7 ${tag}: two picks of the one asking now change nothing — the same question, text and order of options, nothing recorded`, [JSON.stringify(await face()) === JSON.stringify(face0), face0 !== null && face0.options.length >= 2, await H(`h.records.length`)], [true, true, 0]);
    /* a pick of another: his question at once; round all of them and back, twice: everyone's same question (without its number) */
    const pick = others.find((x) => x !== who0) ?? others[0];
    const asksOf = async (who) => {
      await H(`(h.pick(${JSON.stringify(who)}), true)`);
      await api.until(`document.querySelector('[data-ch-screen]:not(.is-away)')?.dataset.chWho === ${JSON.stringify(who)}`, 2000);
      await api.sleep(260);
      const f = await face();
      return f === null ? null : JSON.stringify([f.who, f.card, f.options, f.text]);
    };
    const firstOf = { [who0]: JSON.stringify([face0.who, face0.card, face0.options, face0.text]) }, changed = [];
    const round = [...others.filter((x) => x !== who0), who0];
    for (let k = 0; k < 3; k += 1) for (const who of round) {
      const f = await asksOf(who);
      if (f === null || JSON.parse(f)[0] !== who) changed.push(`${who} does not ask`);
      else if (firstOf[who] === undefined) firstOf[who] = f;
      else if (firstOf[who] !== f) changed.push(`${who}: another question`);
    }
    check(`7 ${tag}: a pick asks at once; three rounds over all ${round.length} guardians: everyone the same question, text and order of options, nothing recorded`, [changed, new Set(Object.values(firstOf)).size, await H(`h.records.length`)], [[], round.length, 0]);
    const card1 = JSON.parse(await asksOf(pick))[1];
    await answer(false, view);
    await dalej(view);
    check(`7 ${tag}: … an answer still counts: recorded once, for the picked one's question`, [await H(`h.records.length`), await H(`h.states[h.states.length - 1].asked`), card1 !== null], [1, 1, true]);
    const pick2 = others.find((x) => x !== pick && x !== who0) ?? others.find((x) => x !== pick) ?? others[0];
    if ((await now())?.who === pick2) await asksOf(pick);
    await answer(false, view);
    const shownCard = (await now())?.card;
    await H(`(h.pick(${JSON.stringify(pick2)}), true)`);
    await api.sleep(300);
    check(`7 ${tag}: picked while the verdict shows: the answer stays on the card until "Dalej"`, [(await now())?.card, (await now())?.next], [shownCard, true]);
    await dalej(view);
    check(`7 ${tag}: … and after "Dalej" the picked one asks`, (await now())?.who, pick2);
    await api.key('Escape');
    check(`7 ${tag}: Escape = the back button: straight to the map`, [await api.until(`!!document.querySelector('[data-h-closed]')`, 2000), await H(`h.closed`)], [true, 1]);

    /* 8. a talk */
    await open('de', 'mode=talk&asks=g:i1,g:j2', view);
    await api.until(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]')`, 5000);
    check(`8 ${tag}: the talk: the person's screen, "‹ Karte", his name, how many questions wait (no circle)`, JSON.parse(await api.eval(`JSON.stringify([document.querySelector('[data-ch-screen]')?.dataset.chScreen, document.querySelector('[data-ch-back]')?.textContent.trim(), document.querySelector('.cg-ch-who-name')?.textContent, Number(document.querySelector('[data-ch-screen]')?.dataset.chLights), !document.querySelector('[data-ch-circle], .cg-ch-circle')])`)), ['person', 'Karte', 'Rebeka', 2, true]);
    await shot(`talk-de-${view.w}x${view.h}`);
    const firstGroup = (await now()).card.split('/')[0];
    await answer(false, view);
    check(`8 ${tag}: a wrong answer: the right one, "we will come back", "Weiter" — no other consequence`, [await api.eval(`!!document.querySelector('[data-ch-line]')`), await api.eval(`document.querySelector('[data-card-next]')?.textContent`), (await now()).lights], [true, 'Weiter', 2]);
    await tap('[data-card-next]', view);
    for (let i = 0; i < 6 && await api.eval(`!document.querySelector('[data-ch-talk-end]')`); i += 1) {
      const q = await answer(true, view);
      if (q === null) await api.sleep(200);
      await api.until(`!!document.querySelector('[data-ch-talk-end]') || !document.querySelector('.cg-option[disabled]')`, 3000);
    }
    const asked = await H(`h.records.map((r) => r.group)`);
    check(`8 ${tag}: exactly the given questions were asked, the wrong one again later`, [[...new Set(asked)].sort(), asked.filter((g) => g === firstGroup).length, asked[asked.length - 1]], [['g:i1', 'g:j2'], 2, firstGroup]);
    check(`8 ${tag}: at the end the lock is a speech bubble, his friendly sentence, "Zuhören"`, [await api.eval(`!!document.querySelector('[data-ch-talk-end] [data-ch-talk=bubble]')`), await api.eval(`document.querySelector('[data-ch-welcome]')?.textContent`), await api.eval(`document.querySelector('[data-ch=listen]')?.textContent`)], [true, 'Schön, jetzt können wir reden. Setz dich und hör zu.', 'Zuhören']);
    await textOk('de', `${tag} talk end`);
    await shot(`talk-end-de-${view.w}x${view.h}`);
    await tap('[data-ch=listen]', view);
    check(`8 ${tag}: "Zuhören" hands over to the story`, await H(`h.done`), 1);
    /* a right answer to a question that covers another: that one is not asked any more */
    await open('de', 'mode=talk&asks=g:y1,g:j1,g:a1', view);
    await api.until(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]')`, 5000);
    await answer(true, view);
    await api.until(`!!document.querySelector('[data-ch-talk-end]') || !document.querySelector('.cg-option[disabled]')`, 3000);
    check(`8 ${tag}: a right answer that covers another question: that one is no longer asked`, [await H(`h.records.map((r) => r.group).join(',')`), (await now())?.lights, (await now())?.card.split('/')[0]], ['g:y1', 1, 'g:a1']);
    await open('pl', 'mode=talk&asks=&welcome=Witaj%20w%20domu.', view);
    check(`8 ${tag}: a person with nothing to ask: the bubble at once, his own welcome`, [await api.until(`!!document.querySelector('[data-ch-talk-end] [data-ch-talk=bubble]')`, 3000), await api.eval(`document.querySelector('[data-ch-welcome]')?.textContent`)], [true, 'Witaj w domu.']);
    /* 2026-12-25 (owner) — "‹ Karte" in a talk is "Später" (what was answered stays); Escape the same. */
    for (const how of ['tap', 'Escape']) {
      await open('de', 'mode=talk&asks=g:i1,g:j2', view);
      await api.until(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]')`, 5000);
      await answer(true, view);
      if (how === 'tap') await tap('[data-ch-back]', view); else await api.key('Escape');
      check(`8 ${tag}: ${how === 'tap' ? '"‹ Karte"' : 'Escape'} in a talk = "Später": back at once, the answer given stays`, [await api.until(`!!document.querySelector('[data-h-closed]')`, 2000), await H(`[h.closed, h.records.length, h.done]`)], [true, [1, 1, 0]]);
    }
  }

  /* The moment's line over the map (the host's part), and en. */
  {
    const view = VIEWS[0];
    await open('en', 'target=region&key=r:ojcowie&hold=1', view);
    await api.until(`!!document.querySelector('[data-ch-moment=gather]')`, 4000);
    /* 2026-12-25 — two sub-regions: the line stands over the start's choice ("Start" below takes the default). */
    check('4 the gathering line over the map (en; over the start\'s choice)', await api.eval(`document.querySelector('[data-ch-moment] .cg-ch-moment-line, [data-ch-moment] .cg-ch-choice-line')?.textContent`), 'The guardians of this region step into the arena');
    await shot('moment-gather-en-390x844');
    await textOk('en', 'moment');
    await tap('[data-ch-moment] button', view);
    await api.until(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]')`, 4000);
    await answer(true, view);
    /* 2026-12-25: the right answer waits on the card for "Dalej"; only then the map's moment. */
    check('4 hold: before "Dalej" no moment over the map', await api.eval(`!document.querySelector('[data-ch-moment=right]')`), true);
    await tap('[data-card-next]', view);
    await api.until(`!!document.querySelector('[data-ch-moment=right]')`, 3000);
    check('4 after a right answer the map shows only the names', await api.eval(`/^[A-ZÀ-Ž][^:]*$/.test(document.querySelector('[data-ch-moment=right] .cg-ch-moment-line')?.textContent ?? '')`), true);
    await shot('moment-right-en-390x844');
    await textOk('en', 'question');
    /* Animacje off: the back button's press (M1) does not move. Before: the circle's figure. */
    await api.eval(`document.documentElement.dataset.motion = 'off'`);
    await H(`h.release()`);
    await api.until(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]')`, 4000);
    /* The press is its `scale` (M1; the colour changes are not movement). */
    const pressMs = () => api.eval(`(() => { const s = getComputedStyle(document.querySelector('[data-ch-back]')); const p = s.transitionProperty.split(',').map((x) => x.trim()), d = s.transitionDuration.split(',').map((x) => parseFloat(x)); const i = p.indexOf('scale'); return i < 0 ? null : d[i % d.length]; })()`);
    check('9 Animacje off: the back button\'s press (M1, scale) does not move', await pressMs(), 0);
    await api.eval(`document.documentElement.dataset.motion = 'full'`);
    check('9 full motion: its press (M1) gives way softly', ((await pressMs()) ?? 0) > 0, true);
  }
  const problems = api.problems.filter((p) => !/favicon|ERR_FILE_NOT_FOUND|Download the React DevTools/.test(p));
  check('the pages ran without errors', problems.slice(0, 5), []);
  await api.close();
  try { rmSync(work, { recursive: true, force: true }); } catch { /* temp */ }
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
