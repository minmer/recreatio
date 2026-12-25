/**
 * 2026-12-20 — THE END OF AN EPISODE („Czy chcesz zobaczyć, ile zapamiętałeś z tego odcinka?"):
 *   1. what it asks (`endAsks`): one question per met group, in the order of first meeting — never the one the story showed while there is
 *      another: the episode's own new question, then a new one of the base, then a shown one (a prediction only when there is nothing else,
 *      never another owner's); the groups of the introduced towers the story names nowhere (`introducedGroups`);
 *   2. the slides of a question (`endSlides`): its "explain", for a narrative question also the base questions' slides of its group; a slide
 *      that is a step of the flow brings the step's picture and sound (own audio, or its piece of the one long recording);
 *   3. in a real browser (headless, nothing stored, no network): exactly ONE offer at the end — also where a checkpoint stands there — with its
 *      three ways (all · only wrong or not asked · nothing), „Zobacz slajd" before and after the answer, the help of the base after a mistake,
 *      „Nic nie pytaj", the Powtórka on the finished card = the same choice again; a story with questions: what went right in it is not asked again.
 *   4. 2026-12-25 — the layout of the check in the world's place for a run (`harness/episodeEnd.tsx` `place=run`): one column at 360–1920 px,
 *      light and dark, for a choice, an order, a text and a pairing, before and after the answer; the keyboard (see the part itself).
 *
 *   node scripts/app-story-end-check.mjs        (about 70 s; STORY_SHOTS=<dir> keeps pictures of part 4)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from './harness/cdp.mjs';

const FE = process.cwd().replace(/\\/g, '/');
const workspace = await mkdtemp(join(tmpdir(), 'app-story-end-'));
let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

/* == A small world: two groups asked in a story, one only in the base, one with nothing to ask ========================================= */
const q = (ref, prompt, more = {}) => ({ ref, kind: 'question', data: { form: 'one', prompt, options: ['dobrze', 'źle'], correct: [0], feedback: ['Tak.', 'Nie.'], about: ['@w/t1'], ...more } });
const slide = (ref, tytul, tekst) => ({ ref, kinds: ['@w/k/slajd'], data: { tytul, tekst } });
const node = (id, type, config = {}) => ({ id, type, x: 0, y: 0, config });
const edge = (from, out, to) => ({ id: `${from}-${out}`, from, out, to, in: 'in' });
const media = (ref, mime, duration, more = {}) => ({ ref, name: ref, mime, duration, package: `media/${ref.slice(3)}`, ...more });
const world = {
  format: 'recreatio.cogita.course',
  kinds: [
    { ref: '@w/k/temat', name: 'Temat nauki', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }] },
    { ref: '@w/k/slajd', name: 'Slajd', label: '{tytul}', fields: [{ key: 'tytul', label: 'Tytuł', type: 'line' }, { key: 'tekst', label: 'Tekst', type: 'markup' }] }
  ],
  entities: [
    { ref: '@w/t1', kinds: ['@w/k/temat'], data: { nazwa: 'Skały' } }, { ref: '@w/t2', kinds: ['@w/k/temat'], data: { nazwa: 'Kras' } },
    slide('@w/s-jaskinia', 'Jaskinia', 'Klasa stoi w jaskini.'), slide('@w/s-wapien', 'Wapień', 'Wapień to skała osadowa.'), slide('@w/s-nacieki', 'Nacieki', 'Woda zostawia kalcyt.'),
    q('@w/q-own', 'Jan pyta o skałę', { group: 'wapien', scope: 'narrative', owner: '@w/ep/f', explain: ['@w/s-jaskinia'] }),
    q('@w/q-guess', 'Co zrobi Jan?', { group: 'wapien', scope: 'narrative', owner: '@w/ep/f' }),
    q('@w/q-other', 'Pytanie innego odcinka', { group: 'nacieki', scope: 'narrative', owner: '@w/ep/s', explain: ['@w/s-nacieki'] }),
    q('@w/q-base', 'Z czego jest wapień?', { group: 'wapien', explain: ['@w/s-wapien'], explanation: 'Bo z muszli.' }),
    q('@w/q-drip', 'Jak powstają nacieki?', { group: 'nacieki', explain: ['@w/s-nacieki'], explanation: 'Z wody.' }),
    q('@w/q-vote', 'Głosowanie klasy', { group: 'glos', use: 'lesson' }),
    q('@w/q-p1', 'Anna pyta o wapień', { group: 'wapien', scope: 'narrative', owner: '@w/ep/p' }),
    q('@w/q-p2', 'Anna pyta o wodę', { group: 'nacieki', scope: 'narrative', owner: '@w/ep/p' }),
    q('@w/q-kras', 'Co to jest kras?', { group: 'kras', about: ['@w/t2'] }),
    /* 4. — the layout of the check: one question of each type the check shows (choice, order, text, match), with a slide each. */
    { ref: '@w/t3', kinds: ['@w/k/temat'], data: { nazwa: 'Wrzesień 1939' } },
    slide('@w/s-l', 'Wrzesień 1939', 'Pierwszego września Niemcy napadli na Polskę; siedemnastego weszła Armia Czerwona.'),
    q('@w/q-l-one', 'Kto kierował obroną cywilną Warszawy we wrześniu 1939 roku, gdy miasto było oblężone?',
      { group: 'l-one', about: ['@w/t3'], explain: ['@w/s-l'], options: ['Prezydent miasta Stefan Starzyński', 'Generał Władysław Anders', 'Marszałek Edward Rydz-Śmigły', 'Generał Władysław Sikorski'], correct: [0], feedback: undefined, explanation: 'Starzyński mówił do mieszkańców przez radio.' }),
    { ref: '@w/q-l-order', kind: 'question', data: { form: 'order', prompt: 'Ułóż wydarzenia września 1939 roku w kolejności.', group: 'l-order', about: ['@w/t3'], explain: ['@w/s-l'],
      items: ['Niemcy atakują Polskę (1 września)', 'Wielka Brytania i Francja wypowiadają wojnę Niemcom (3 września)', 'Armia Czerwona wkracza do Polski (17 września)', 'Warszawa kapituluje (28 września)'] } },
    { ref: '@w/q-l-text', kind: 'question', data: { form: 'text', prompt: 'Jak nazywał się prezydent Warszawy w 1939 roku?', group: 'l-text', about: ['@w/t3'], explain: ['@w/s-l'], answers: ['Stefan Starzyński'] } },
    { ref: '@w/q-l-match', kind: 'question', data: { form: 'match', prompt: 'Połącz dzień z wydarzeniem.', group: 'l-match', about: ['@w/t3'], explain: ['@w/s-l'],
      left: ['1 września', '17 września', '28 września'], right: ['Niemcy atakują Polskę', 'Armia Czerwona wkracza do Polski', 'Warszawa kapituluje'] } }
  ],
  flows: [{
    ref: '@w/f', name: 'Przebieg', use: 'episode', start: 'a',
    graph: {
      nodes: [node('a', 'show', { of: '@w/s-nacieki', links: { groups: ['nacieki', 'glos', 'pusta'] } }), node('g', 'question', { of: '@w/q-guess', predict: true }),
        node('b', 'show', { of: '@w/s-jaskinia', image: '@w/m-img', alt: 'Jaskinia', audio: '@w/m-b', links: { groups: ['wapien'] } }), node('c', 'show', { of: '@w/s-wapien', at: '0:40' }), node('z', 'end')],
      edges: [edge('a', 'next', 'g'), edge('g', 'right', 'b'), edge('g', 'wrong', 'b'), edge('b', 'next', 'c'), edge('c', 'next', 'z')]
    }
  }, {
    ref: '@w/f2', name: 'Z pytaniami', use: 'episode', start: 'a',
    graph: {
      nodes: [node('a', 'show', { of: '@w/s-jaskinia' }), node('q1', 'question', { of: '@w/q-p1' }), node('h', 'show', { of: '@w/s-wapien' }), node('q2', 'question', { of: '@w/q-p2' }), node('b', 'show', { of: '@w/s-nacieki' }), node('z', 'end')],
      edges: [edge('a', 'next', 'q1'), edge('q1', 'right', 'q2'), edge('q1', 'wrong', 'h'), edge('h', 'next', 'q2'), edge('q2', 'right', 'b'), edge('q2', 'wrong', 'b'), edge('b', 'next', 'z')]
    }
  }, {
    ref: '@w/f3', name: 'Układ', use: 'episode', start: 'a',
    graph: { nodes: [node('a', 'show', { of: '@w/s-l', links: { groups: ['l-one', 'l-order', 'l-text', 'l-match'] } }), node('z', 'end')], edges: [edge('a', 'next', 'z')] }
  }],
  media: [media('@w/m-img', 'image/png', null), media('@w/m-b', 'audio/mpeg', 20), media('@w/m-long', 'audio/mpeg', 90)],
  episodes: [
    { ref: '@w/ep/f', name: 'Na przebiegu', kind: 'audio', towers: ['@w/t1'], flow: '@w/f', media: '@w/m-long', checkpoints: [{ id: 'k1', after: 'c', name: 'Na końcu' }, { id: 'k2' }] },
    { ref: '@w/ep/s', name: 'Z części', kind: 'story', segments: [{ id: 'x', name: 'X', text: 'Pierwsza część.', slides: ['@w/s-nacieki'], links: { groups: ['nacieki'] } }, { id: 'y', name: 'Y', links: { groups: ['wapien'] } }],
      checkpoints: [{ id: 'e1' }] },
    { ref: '@w/ep/p', name: 'Z pytaniami', kind: 'story', needs: ['@w/t1'], introduces: ['@w/t1', '@w/t2'], towers: ['@w/t1'], flow: '@w/f2' },
    { ref: '@w/ep/l', name: 'Układ', kind: 'story', towers: ['@w/t3'], flow: '@w/f3' }
  ]
};

/* == 1.–2. The rules ================================================================================================================== */
const app = `${FE}/src/app/cogita`;
await writeFile(join(workspace, 'e.ts'), `
export * from '${app}/episode/episodeLib';
export { timelineOf, walkMet, walkTo, freshWalk } from '${app}/episode/episodeModel';
export { memoryBase } from '${app}/memoryBase';
`);
const env = { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) };
await build({ entryPoints: { e: join(workspace, 'e.ts') }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', define: env });
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'e.js')).href);
{
  const filed = structuredClone(world);
  for (const m of filed.media) m.file = { file: `f-${m.ref}`, type: m.mime.split('/')[0], name: 'x', mime: m.mime };
  const made = await M.memoryBase(filed);
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  const id = (ref) => lib.byImportRef(ref.slice(1))?.id;
  const refOf = (x) => `@${String(lib.entry(x).data._ref).replace(/^@/, '')}`;
  const refOfMedia = (x) => `@${String(lib.docs('media').find((d) => d.id === x)?.data._ref).replace(/^@/, '')}`;
  const set = await lib.cards();
  const ep = M.episodesOf(lib).find((e) => e.name === 'Na przebiegu');
  const flow = M.episodeFlowOf(lib, ep);
  const model = M.walkModelOf(lib, ep, flow);
  const walked = ['a', 'g', 'b', 'c'].reduce((s, step) => M.walkTo(model, s, step, []), M.freshWalk());
  const bound = set.context.filter((c) => c.owner === ep.id);
  const met = M.walkMet(model, walked);
  const refs = (asks) => asks.map((a) => [a.group, refOf(a.card.entity)]);
  const guess = new Set([id('@w/q-guess')]);
  check('met groups in the order of first meeting', met, ['nacieki', 'glos', 'pusta', 'wapien']);
  check('one question per met group in that order: the base one where the episode has none, its own where it has; lesson-only and empty groups fall away',
    refs(M.endAsks(lib, set.cards, bound, met, ep.id, null, new Set(), guess)), [['nacieki', '@w/q-drip'], ['wapien', '@w/q-own']]);
  const shownOwn = new Set([id('@w/q-own')]);
  check('its own question was already shown: a new one of the base; when that was shown too, its own again', [refs(M.endAsks(lib, set.cards, bound, ['wapien'], ep.id, null, shownOwn, guess)), refs(M.endAsks(lib, set.cards, bound, ['wapien'], ep.id, null, new Set([...shownOwn, id('@w/q-base')]), guess))], [[['wapien', '@w/q-base']], [['wapien', '@w/q-own']]]);
  check('a prediction is asked only when the group has nothing else', [bound.filter((c) => c.entity !== id('@w/q-own'))].flatMap((only) => [set.cards, set.cards.filter((c) => c.entity !== id('@w/q-base'))].map((cards) => refs(M.endAsks(lib, cards, only, ['wapien'], ep.id, null, new Set(), guess)))), [[['wapien', '@w/q-base']], [['wapien', '@w/q-guess']]]);
  check("another episode's question is never asked, even when handed in", refs(M.endAsks(lib, set.cards, set.context, ['nacieki'], ep.id)), [['nacieki', '@w/q-drip']]);
  const epp = M.episodesOf(lib).find((e) => e.name === 'Z pytaniami');
  check('groups of the introduced towers: only towers of which the story names no group', [M.introducedGroups(set.cards, epp, new Set(['wapien'])), M.introducedGroups(set.cards, epp, new Set()), M.introducedGroups(set.cards, ep, new Set())], [['kras'], ['wapien', 'nacieki', 'glos', 'kras'], []]); /* "glos" has no question to ask here: `endAsks` drops it */
  check('what it needs, what it introduces, whether it asks on the way', [M.episodeFacts(lib, epp, M.episodeFlowOf(lib, epp)), M.episodeFacts(lib, ep, flow)], [{ needs: ['Skały'], introduces: ['Skały', 'Kras'], asksOnWay: true }, { asksOnWay: true }]);

  const places = M.flowSlidePlaces(lib, ep, flow, walked.walked);
  const own = M.endAsks(lib, set.cards, bound, ['wapien'], ep.id, null, new Set(), guess)[0];
  const slides = M.endSlides(lib, own, places);
  check('slides of a narrative question: its own "explain", then the base slides of its group', slides.map((s) => refOf(s.id)), ['@w/s-jaskinia', '@w/s-wapien']);
  check('a slide that is a step: its picture and its own audio from the start', [slides[0].place, slides[0].image?.alt, refOfMedia(slides[0].clip?.media.id) === '@w/m-b', slides[0].clip?.from, slides[0].clip?.to],
    ['step:b', 'Jaskinia', true, 0, null]);
  check('a step without its own audio: its piece of the long recording', [slides[1].place, slides[1].clip?.from, slides[1].clip?.to], ['step:c', 40, 90]);
  const drip = M.endAsks(lib, set.cards, bound, ['nacieki'], ep.id)[0];
  check('slides of a base question: only its own', M.endSlides(lib, drip, places).map((s) => refOf(s.id)), ['@w/s-nacieki']);
  check('a question without any slide: the slide of the place where its group came up', M.endSlides(lib, { group: 'x', card: { ...drip.card, explain: [] } }, places, ['@w/s-nacieki']).map((s) => refOf(s.id)), ['@w/s-nacieki']);
  const seg = M.episodesOf(lib).find((e) => e.name === 'Z części');
  const at = M.segmentSlidePlaces(lib, M.timelineOf(seg)).get(id('@w/s-nacieki'));
  check('segments: the slide brings the text of its part', [at?.place, at?.text], ['seg:x', 'Pierwsza część.']);
}

/* == 3. In the browser ================================================================================================================ */
{
  const langs = ['pl', 'en', 'de'];
  let dicts = '';
  const parts = {};
  for (const lang of langs) {
    parts[lang] = [];
    for (const f of (await readdir(`src/locales/${lang}`)).filter((x) => x.endsWith('.json'))) {
      const name = `${lang}_${f.slice(0, -5).replace(/\W/g, '_')}`;
      dicts += `import ${name} from ${JSON.stringify(`${FE}/src/locales/${lang}/${f}`)};\n`;
      parts[lang].push(`${JSON.stringify(f.slice(0, -5))}: ${name}`);
    }
  }
  await writeFile(join(workspace, 'dicts.ts'), `${dicts}(globalThis as any).__recreatioI18n = { app: 'pl', dicts: { ${langs.map((l) => `${l}: { ${parts[l].join(', ')} }`).join(', ')} }, loading: {}, loader: null, version: 1, listeners: new Set() };\n(globalThis as any).__world = ${JSON.stringify(world)};\n`);
  await writeFile(join(workspace, 'page.ts'), `import './dicts';\nimport '${FE}/scripts/harness/episodeEnd';\n`);
  await build({
    entryPoints: { page: join(workspace, 'page.ts') }, bundle: true, format: 'iife', platform: 'browser', outdir: workspace, logLevel: 'error', jsx: 'automatic', nodePaths: [`${FE}/node_modules`],
    loader: { '.json': 'json', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty' }, define: { ...env, 'process.env.NODE_ENV': '"production"' }
  });
  const page = join(workspace, 'page.html');
  await writeFile(page, '<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="page.css"></head><body><div id="root"></div><script src="page.js"></script></body></html>');
  const api = await launch({ page, width: 900, height: 900 });
  const has = (sel) => api.eval(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
  const text = (sel) => api.eval(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? ''`);
  const press = async (sel) => { const ok = await api.until(`!!document.querySelector(${JSON.stringify(sel)})`, 5000); await api.eval(`document.querySelector(${JSON.stringify(sel)})?.click()`); await api.sleep(120); return ok; };
  const button = async (words) => {
    const find = `[...document.querySelectorAll('button')].find((b) => b.offsetParent !== null && !b.disabled && ${JSON.stringify(words)}.some((w) => b.textContent.trim().startsWith(w)))`;
    const ok = await api.until(`!!(${find})`, 1500);
    await api.eval(`(${find})?.click()`); await api.sleep(150); return ok;
  };
  const answer = async (word) => {
    await api.eval(`[...document.querySelectorAll('[data-context-question] button, [data-context-question] label, .cg-flow button')].find((b) => b.offsetParent !== null && b.textContent.includes(${JSON.stringify(word)}))?.click()`);
    await api.sleep(150);
    await button(['Sprawdź', 'Odpowiedz']);
  };
  try {
    /* A flow with a checkpoint after its last step and one at its end. */
    await api.open(`ep=${encodeURIComponent('Na przebiegu')}`, 800);
    await api.until('window.__ready || window.__error', 8000);
    check('the page stands', await api.eval('window.__error ?? ""'), '');
    let offers = 0;
    for (let i = 0; i < 14 && offers === 0; i += 1) {
      if ((await has('[data-ep-offer]')) > 0) { offers += 1; break; }
      if (!(await button(['Dalej', 'Koniec', 'Zakończ', 'Pomiń']))) await answer('dobrze');
    }
    check('flow: the first sheet at the end is the one end offer (the checkpoints there are part of it)', [await has('[data-ep-offer]'), await has('[data-ep-offer="end"]')], [1, 1]);
    check('flow: its words and its three ways (a prediction in the story is no answer: nothing counts as asked yet)', [(await text('[data-ep-offer] strong')), await text('[data-ep-check="all"]'), await text('[data-ep-check="rest"]'), await text('[data-ep-later]')], ['Czy chcesz zobaczyć, ile zapamiętałeś z tego odcinka?', 'Wszystkie pytania (2)', 'Tylko błędne i niezadane (2)', 'Nic nie pytaj']);
    await press('[data-ep-check="all"]');
    check('flow: two questions, the base one of the first met group first', [await api.eval(`document.querySelector('[data-ep-ask]')?.dataset.epAskTotal`), (await text('[data-ep-ask]')).includes('Jak powstają nacieki?')], ['2', true]);
    check('„Zobacz slajd" before the answer', [await text('[data-ep-show-slide]'), await has('[data-ep-end-slide]')], ['Zobacz slajd', 0]);
    await press('[data-ep-show-slide]');
    check('… opens the slide that explains the question', [await has('[data-ep-end-slide]'), (await text('[data-ep-end-slide]')).includes('Woda zostawia kalcyt.')], [1, true]);
    await answer('źle');
    check('after a mistake: the help of the base, and the button is still there', [await has('[data-base-help]'), (await text('[data-base-help]')).includes('Z wody.'), await has('[data-ep-show-slide]')], [1, true, 1]);
    check('the answer is kept with the episode as its source', await api.eval(`window.__records.filter((r) => String(r.via).startsWith('episode:')).map((r) => [r.entity.replace(/^@/, ''), r.correctness < 1])`), [['w/q-drip', true]]);
    await button(['Następne pytanie']);
    check('the next question is the episode\'s own, its slides closed again', [(await text('[data-ep-ask]')).includes('Jan pyta o skałę'), await has('[data-ep-end-slide]')], [true, 0]);
    await answer('dobrze');
    await press('[data-ep-show-slide]');
    check('„Zobacz slajd" after the answer: own slide and the base slide of the group', await has('[data-ep-end-slide]'), 2);
    await button(['Gotowe']);
    check('then the finished card — no second offer; the Powtórka is a button there', [await has('[data-ep-offer]'), await has('[data-ep-finished]'), await text('[data-ep-revision]')], [0, 1, 'Powtórka']);
    await press('[data-ep-revision]');
    check('the Powtórka is the same choice again: the group answered wrong a moment ago is the one left', [await has('[data-ep-offer="end"]'), await text('[data-ep-check="all"]'), await text('[data-ep-check="rest"]')], [1, 'Wszystkie pytania (2)', 'Tylko błędne i niezadane (1)']);
    await press('[data-ep-check="rest"]');
    check('… and asks only that group, with „Zobacz slajd"', [await api.eval(`document.querySelector('[data-ep-ask]')?.dataset.epAskTotal`), await has('[data-ep-show-slide]')], ['1', 1]);

    /* A story that asks: one group right, one wrong, one it introduces without asking. */
    await api.open(`ep=${encodeURIComponent('Z pytaniami')}`, 800);
    await api.until('window.__ready || window.__error', 8000);
    check('before it starts: what it needs', [await has('[data-ep-needs]'), (await text('[data-ep-needs]')).includes('Skały')], [1, true]);
    for (let i = 0, word = 'dobrze'; i < 14 && (await has('[data-ep-offer]')) === 0; i += 1) {
      if (await button(['Dalej', 'Koniec', 'Zakończ', 'Pomiń'])) continue;
      await answer(word); word = 'źle';
    }
    check('story with questions: all three groups, or only the wrong one and the one not asked', [await has('[data-ep-offer="end"]'), await text('[data-ep-check="all"]'), await text('[data-ep-check="rest"]')], [1, 'Wszystkie pytania (3)', 'Tylko błędne i niezadane (2)']);
    await press('[data-ep-check="rest"]');
    const asked = [];
    for (let i = 0; i < 2; i += 1) { asked.push(await text('[data-ep-ask]')); await answer('dobrze'); await button(['Następne pytanie', 'Gotowe']); }
    check('… the second way asks other questions of exactly those two', [asked[0].includes('Jak powstają nacieki?'), asked[1].includes('Co to jest kras?'), await has('[data-ep-finished]')], [true, true, 1]);
    await press('[data-ep-revision]');
    check('everything right now: the second way has nothing left and cannot be pressed', [await text('[data-ep-check="rest"]'), await api.eval(`document.querySelector('[data-ep-check="rest"]')?.disabled`), await text('[data-ep-offer] p')], ['Tylko błędne i niezadane (0)', true, 'Na wszystko odpowiedziałeś w nim już dobrze.']);

    /* Segments with a checkpoint at the end. */
    await api.open(`ep=${encodeURIComponent('Z części')}`, 800);
    await api.until('window.__ready || window.__error', 8000);
    await press('[data-ep-next]');
    await press('[data-ep-next]');
    check('segments: one end offer, though a checkpoint stands at the end', [await has('[data-ep-offer]'), await has('[data-ep-offer="end"]')], [1, 1]);
    await press('[data-ep-later]');
    check('„Nic nie pytaj": the finished card, no further offer', [await has('[data-ep-offer]'), await has('[data-ep-finished]'), await has('[data-ep-revision]')], [0, 1, 1]);

    /*
      4. 2026-12-25 (owner: "rethink the layouting of this asking after the story") — THE LAYOUT OF THE CHECK, as on the world screen (the
      story in the world's place for a run: its zoom and its wide mode) at five sizes, light and dark, for a choice, an order, a text and a
      pairing, before and after the answer: one column (never an empty second one, the verdict under the answer), nothing wider than the
      card and nothing scrolling inside it (no stray bar), the question starting where the answers start and the answers as wide as the
      card, the count and „Zakończ sprawdzanie" in one row with „Od początku" there, „Zobacz slajd" inside the card, nothing cut at 360 px,
      and the keyboard: the order of the stops and a visible ring on each. STORY_SHOTS=<dir> (STORY_SHOTS_TAG=<name>) keeps pictures.
    */
    const shots = process.env.STORY_SHOTS ?? '';
    const tag = process.env.STORY_SHOTS_TAG ?? 'now';
    const LAYOUT = `(() => {
      const ask = document.querySelector('[data-ep-ask]');
      const face = ask?.querySelector('.cg-face');
      if (!ask || !face) return null;
      const R = (el) => el.getBoundingClientRect();
      const vis = (el) => { const r = R(el), cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none' && !el.closest('.cg-sr'); };
      const fr = R(face), fcs = getComputedStyle(face);
      /* The run is zoomed (--run-zoom): the boxes are seen zoomed, the computed lengths are not. */
      const z = fr.width / parseFloat(fcs.width);
      const inner = { left: fr.left + (parseFloat(fcs.borderLeftWidth) + parseFloat(fcs.paddingLeft)) * z, right: fr.right - (parseFloat(fcs.borderRightWidth) + parseFloat(fcs.paddingRight)) * z };
      const prompt = face.querySelector('.cg-prompt'), answer = face.querySelector('.cg-answer'), verdict = face.querySelector('.cg-verdict');
      const textLeft = (el) => { const rg = document.createRange(); rg.selectNodeContents(el); const rs = [...rg.getClientRects()].filter((r) => r.width > 0); return rs.length === 0 ? null : Math.min(...rs.map((r) => r.left)); };
      const name = (el) => (typeof el.className === 'string' && el.className !== '' ? '.' + el.className.split(' ')[0] : el.tagName.toLowerCase());
      /* What is seen of an element: its box cut by every ancestor up to the card that clips (an ellipsis line is no overflow). */
      const seen = (el) => { let { left, right } = R(el); for (let p = el.parentElement; p !== null && p !== face; p = p.parentElement) { const cs = getComputedStyle(p); if (cs.overflowX !== 'visible') { const pr = R(p); left = Math.max(left, pr.left); right = Math.min(right, pr.right); } } return { left, right }; };
      const over = [...face.querySelectorAll('*')].filter(vis).filter((el) => { const r = seen(el); return r.right > r.left && (r.left < fr.left - 0.5 || r.right > fr.right + 0.5); }).map(name);
      const scrollers = [ask, ...ask.querySelectorAll('*')].filter((el) => { const cs = getComputedStyle(el); return /auto|scroll/.test(cs.overflowY + ' ' + cs.overflowX) && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1); }).map(name);
      const head = ask.firstElementChild, progress = head.firstElementChild, stop = ask.querySelector('[data-ep-stop]'), restart = ask.querySelector('[data-ep-ask-restart]');
      const mid = (el) => { const r = R(el); return (r.top + r.bottom) / 2; };
      const show = ask.querySelector('[data-ep-show-slide]');
      const place = document.querySelector('.cg-wm-runplace');
      const below = [...document.querySelectorAll('.cg-ep > [data-ep-restart]')].filter(vis).length;
      /* Rows that start at the card's edge (nothing centred left over): „Sprawdź"/„Dalej", the order's result, the verdict, the explanation, „Zobacz slajd". */
      const firstOf = (el) => [...el.children].find(vis) ?? el;
      const ROWS = [['.cg-answer-actions', true], ['.cg-order-result', true], ['.cg-answer > .wk-btn', false], ['.cg-order-wrap > .wk-btn', false], ['.cg-verdict', false], ['.cg-explanation', false], ['[data-ep-show-slide]', false]];
      const offStart = ROWS.flatMap(([s, inside]) => [...face.querySelectorAll(s)].filter(vis).filter((el) => Math.abs(R(inside ? firstOf(el) : el).left - inner.left) > 2).map(() => s));
      const vw = document.documentElement.clientWidth;
      const outside = [...ask.querySelectorAll('button, input, .cg-option, .cg-order-item')].filter(vis).filter((el) => { const r = R(el); return r.left < -0.5 || r.right > vw + 0.5; }).map(name);
      return {
        columns: fcs.gridTemplateColumns.split(' ').filter(Boolean).length,
        verdictBelow: verdict === null ? null : R(verdict).top >= R(answer).bottom - 1 && Math.abs(R(verdict).left - inner.left) < 2,
        alignedLeft: Math.abs(textLeft(prompt) - R(answer).left) < 2 && Math.abs(R(answer).left - inner.left) < 2,
        promptAlign: getComputedStyle(prompt).textAlign,
        answersFill: R(answer).width >= inner.right - inner.left - 2,
        offStart: [...new Set(offStart)],
        over: [...new Set(over)], scrollers: [...new Set(scrollers)],
        headRow: Math.abs(mid(progress) - mid(stop)) < 6 && (restart === null ? false : Math.abs(mid(restart) - mid(stop)) < 6),
        showInCard: show !== null && face.contains(show),
        restartBelow: below,
        cut: document.documentElement.scrollWidth > vw || (place !== null && place.scrollWidth > place.clientWidth) || fr.right > vw || outside.length > 0,
        outside
      };
    })()`;
    const layout = () => api.eval(LAYOUT);
    const shotAs = async (name) => { if (shots !== '') { await api.sleep(250); await api.shot(join(shots, `${tag}-${name}.png`)); } };
    const tab = async (shift = false) => {
      for (const type of ['keyDown', 'keyUp']) await api.send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: shift ? 8 : 0 });
      await api.sleep(40);
    };
    const focusNow = () => api.eval(`(() => { const el = document.activeElement; if (!el || el === document.body) return null; const cs = getComputedStyle(el);
      const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none';
      const what = el.matches('[data-ep-ask-restart]') ? 'restart' : el.matches('[data-ep-stop]') ? 'stop' : el.matches('[data-card-stats]') ? 'stats' : el.matches('[data-ep-show-slide]') ? 'slide'
        : el.matches('.cg-option') ? 'option' : el.matches('input') ? 'input' : el.matches('.cg-order-item') ? 'item' : el.closest('.cg-order-arrows') ? 'arrow' : el.matches('.cg-check, .wk-btn') ? 'check' : el.tagName.toLowerCase();
      return { what, ring, visible: el.matches(':focus-visible') }; })()`);
    const answerIt = async (form) => {
      if (form === 'one') await api.eval(`document.querySelector('[data-ep-ask] .cg-option')?.click()`);
      if (form === 'text') { await api.eval(`document.querySelector('[data-ep-ask] .cg-answer input')?.focus()`); await api.send('Input.insertText', { text: 'Starzyński' }); }
      if (form === 'match') { await api.eval(`document.querySelector('[data-match-side="left"] .cg-option')?.click()`); await api.sleep(60); await api.eval(`document.querySelector('[data-match-side="right"] .cg-option')?.click()`); }
      await api.sleep(120);
      if (form !== 'one') await button(['Sprawdź']);
      await api.sleep(200);
    };
    const sizes = [[360, 740, ['light']], [390, 844, ['light', 'dark']], [768, 1024, ['light']], [1280, 800, ['light', 'dark']], [1920, 1080, ['light']]];
    const forms = ['one', 'order', 'text', 'match'];
    const bad = { columns: [], verdict: [], aligned: [], fill: [], start: [], over: [], scroll: [], head: [], show: [], restart: [], cut: [] };
    for (const [w, h, modes] of sizes) {
      for (const mode of modes) {
        await api.size(w, h);
        await api.open(`ep=${encodeURIComponent('Układ')}&place=run${mode === 'dark' ? '&dark=1' : ''}`, 700);
        await api.until('window.__ready || window.__error', 8000);
        for (let i = 0; i < 6 && (await has('[data-ep-offer="end"]')) === 0; i += 1) await button(['Dalej', 'Koniec', 'Zakończ']);
        await press('[data-ep-check="all"]');
        await api.until(`!!document.querySelector('[data-ep-ask] .cg-face')`, 3000);
        await api.sleep(300);
        for (const form of forms) {
          const at = `${w}x${h} ${mode} ${form}`;
          for (const phase of ['before', 'after']) {
            if (phase === 'after') await answerIt(form);
            const l = await layout();
            if (l === null) { bad.columns.push(`${at} ${phase}: no card`); continue; }
            const where = `${at} ${phase}`;
            if (l.columns !== 1) bad.columns.push(where);
            if (phase === 'after' && l.verdictBelow !== true) bad.verdict.push(where);
            if (!l.alignedLeft || !/^(left|start)$/.test(l.promptAlign)) bad.aligned.push(where);
            if (!l.answersFill) bad.fill.push(where);
            if (l.offStart.length > 0) bad.start.push(`${where}: ${l.offStart.join(' ')}`);
            if (l.over.length > 0) bad.over.push(`${where}: ${l.over.join(' ')}`);
            if (l.scrollers.length > 0) bad.scroll.push(`${where}: ${l.scrollers.join(' ')}`);
            if (!l.headRow) bad.head.push(where);
            if (!l.showInCard) bad.show.push(where);
            if (l.restartBelow !== 0) bad.restart.push(where);
            if (l.cut) bad.cut.push(`${where}: ${l.outside.join(' ')}`);
            if (w === 390 || w === 1280 || (w === 360 && form === 'match')) await shotAs(`${mode}-${w}x${h}-${form}-${phase}`);
            if (phase === 'before' && form === 'order' && w === 1280 && mode === 'light') {
              /* The keyboard, before the answer: from the top of the check, every stop in reading order, each with its ring. */
              await api.eval(`(() => { const a = document.querySelector('[data-ep-ask]'); a.setAttribute('tabindex', '-1'); a.focus(); a.removeAttribute('tabindex'); })()`);
              const stops = [];
              for (let i = 0; i < 16; i += 1) { await tab(); const f = await focusNow(); if (f !== null) stops.push(f); if (f?.what === 'slide') break; }
              const order = stops.map((s) => s.what).filter((x, i, a) => i === 0 || a[i - 1] !== x);
              check('keyboard: the header (Od początku, Zakończ), the card\'s sign, the pieces with their arrows, „Sprawdź", then „Zobacz slajd"',
                [order.slice(0, 3), order.slice(-2)], [['restart', 'stop', 'stats'], ['check', 'slide']]);
              check('keyboard: every stop shows its ring', stops.filter((s) => !s.ring || !s.visible).map((s) => s.what), []);
            }
          }
          if (form === 'one' && (w === 360 || w === 390)) {
            /* The slide opened inside the card: still nothing wider than the card or the window. */
            await press('[data-ep-show-slide]');
            const l = await layout();
            if (l.over.length > 0) bad.over.push(`${w}x${h} ${mode} slide open: ${l.over.join(' ')}`);
            if (l.cut || l.scrollers.length > 0) bad.cut.push(`${w}x${h} ${mode} slide open: ${l.outside.join(' ')} ${l.scrollers.join(' ')}`);
            await shotAs(`${mode}-${w}x${h}-one-slide-open`);
          }
          await button(['Następne pytanie', 'Gotowe']);
          await api.sleep(250);
        }
      }
    }
    /* A question ON THE WAY of a story, in the same wide full screen: one column there too (the episode is one reading column). */
    await api.size(1280, 800);
    await api.open(`ep=${encodeURIComponent('Z pytaniami')}&place=run`, 700);
    await api.until('window.__ready || window.__error', 8000);
    await button(['Dalej']);
    await api.until(`!!document.querySelector('.cg-ep .cg-face')`, 3000);
    check('a question on the way of a story, wide full screen: one column, nothing scrolling in the card', await api.eval(`(() => { const f = document.querySelector('.cg-ep .cg-face'); if (!f) return null;
      const cols = getComputedStyle(f).gridTemplateColumns.split(' ').filter(Boolean).length;
      const scrolls = [...f.querySelectorAll('*')].filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1).length;
      return [document.querySelector('.cg-wm-runplace').hasAttribute('data-run-wide'), cols, scrolls]; })()`), [true, 1, 0]);
    await api.size(900, 900);
    check('layout: one column at every size, before and after the answer (no empty second column)', bad.columns, []);
    check('layout: after the answer the verdict stands under the answer, at the same edge', bad.verdict, []);
    check('layout: the question starts where the answers start, left-aligned', bad.aligned, []);
    check('layout: the answers take the card\'s width', bad.fill, []);
    check('layout: every row starts at the card\'s edge (the buttons, the order\'s result, the verdict, the explanation, „Zobacz slajd")', bad.start, []);
    check('layout: nothing wider than the card', bad.over, []);
    check('layout: nothing scrolls inside the check (no stray bar)', bad.scroll, []);
    check('layout: the count, „Od początku" and „Zakończ sprawdzanie" in one header row', bad.head, []);
    check('layout: „Zobacz slajd" inside the card', bad.show, []);
    check('layout: no lone „Od początku" under the check', bad.restart, []);
    check('layout: nothing cut or wider than the window (360 px … 1920 px)', bad.cut, []);
    check('no page errors', api.problems.map((p) => p.match(/description\\?":\\?"([^"]{0,200})/)?.[1] ?? p.slice(-160)), []);
  } finally { await api.close(); }
}
await rm(workspace, { recursive: true, force: true }).catch(() => undefined);
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
