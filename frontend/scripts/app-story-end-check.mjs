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
 *
 *   node scripts/app-story-end-check.mjs        (about 30 s)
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
    q('@w/q-kras', 'Co to jest kras?', { group: 'kras', about: ['@w/t2'] })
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
  }],
  media: [media('@w/m-img', 'image/png', null), media('@w/m-b', 'audio/mpeg', 20), media('@w/m-long', 'audio/mpeg', 90)],
  episodes: [
    { ref: '@w/ep/f', name: 'Na przebiegu', kind: 'audio', towers: ['@w/t1'], flow: '@w/f', media: '@w/m-long', checkpoints: [{ id: 'k1', after: 'c', name: 'Na końcu' }, { id: 'k2' }] },
    { ref: '@w/ep/s', name: 'Z części', kind: 'story', segments: [{ id: 'x', name: 'X', text: 'Pierwsza część.', slides: ['@w/s-nacieki'], links: { groups: ['nacieki'] } }, { id: 'y', name: 'Y', links: { groups: ['wapien'] } }],
      checkpoints: [{ id: 'e1' }] },
    { ref: '@w/ep/p', name: 'Z pytaniami', kind: 'story', needs: ['@w/t1'], introduces: ['@w/t1', '@w/t2'], towers: ['@w/t1'], flow: '@w/f2' }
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
    check('no page errors', api.problems.map((p) => p.match(/description\\?":\\?"([^"]{0,200})/)?.[1] ?? p.slice(-160)), []);
  } finally { await api.close(); }
}
await rm(workspace, { recursive: true, force: true }).catch(() => undefined);
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
