/**
 * 2026-12-28 — WHAT A STORY LOADS AHEAD WHERE NOBODY KNOWS THE NEXT SLIDE (owner: "if there's a question in the story … all the slides should be
 * loaded, but none of the audio file should be started"). The real player in a headless browser, tones made in the page, no network:
 *   1. a slide whose next slide is sure: its recording is laid ready on the free deck, silent (as before);
 *   2. before and at a question: the recordings of every slide that may follow are opened, no element holds one, nothing sounds;
 *   3. the answer plays its own slide and nothing else; the same at a choice with four ways.
 * The rules without a screen: `app-story-listen-check.mjs` (`sureNext`), `app-story-media-check.mjs` (the engine).
 *
 *   node scripts/app-story-ahead-check.mjs        (about 20 s)
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
if (findBrowser() === null) { console.log('SKIP no Edge or Chrome'); process.exit(process.env.NO_BROWSER === '1' ? 0 : 1); }

const FE = process.cwd().replace(/\\/g, '/');
const SLIDES = ['s1', 's2', 'r', 'w', 'x1', 'x2', 'x3', 'x4'];
const show = (id) => ({ id, type: 'show', config: { of: `@q/${id}`, audio: `@q/m/${id}` } });
const edge = (from, out, to) => ({ id: `${from}-${out}`, from, out, to });
const world = {
  format: 'recreatio.cogita.course', version: 1, name: 'Ahead',
  kinds: [{ ref: '@q/k/slide', name: 'Slide', label: '{title}', fields: [{ key: 'title', label: 'Title', type: 'line' }, { key: 'text', label: 'Text', type: 'markup' }] }],
  entities: [
    ...SLIDES.map((id) => ({ ref: `@q/${id}`, kinds: ['@q/k/slide'], data: { title: `Slide ${id}`, text: `This is ${id}.` } })),
    { ref: '@q/ask', kinds: ['question'], data: { form: 'one', prompt: 'Is two even?', options: ['Yes', 'No'], correct: [0] } }
  ],
  flows: [{ ref: '@q/f', name: 'Droga', graph: {
    nodes: [show('s1'), show('s2'), { id: 'q', type: 'question', config: { of: '@q/ask' } }, show('r'), show('w'),
      { id: 'c', type: 'choice', config: { hold: true, options: ['A', 'B', 'C', 'D'].map((label) => ({ label })) } }, show('x1'), show('x2'), show('x3'), show('x4'), { id: 'end', type: 'end' }],
    edges: [edge('s1', 'next', 's2'), edge('s2', 'next', 'q'), edge('q', 'right', 'r'), edge('q', 'wrong', 'w'), edge('r', 'next', 'c'), edge('w', 'next', 'c'),
      ...[0, 1, 2, 3].map((i) => edge('c', `o${i}`, `x${i + 1}`)), ...[1, 2, 3, 4].map((i) => edge(`x${i}`, 'next', 'end'))]
  } }],
  media: SLIDES.map((id) => ({ ref: `@q/m/${id}`, name: id, mime: 'audio/wav', duration: 12, file: { file: `f-${id}`, type: 'audio', name: `${id}.wav`, mime: 'audio/wav' } }))
};

const work = await mkdtemp(join(tmpdir(), 'story-ahead-'));
/* every element made for the sound, and every play() of one, by the name of its file */
const pre = `(function(){var A=window.Audio;window.__audio=[];window.__played=[];window.Audio=function(s){var a=s===undefined?new A():new A(s);window.__audio.push(a);return a};window.Audio.prototype=A.prototype;
var P=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__played.push(decodeURIComponent(this.src.split('#')[1]||''));return P.call(this)};window.__world=${JSON.stringify(world)};})()`;
await buildPage(work, 'ahead', `${FE}/scripts/harness/placeLink.tsx`, { pre, lang: 'en', alias: [[/^\.\.?\/(media\/)?mediaStore$/, `${FE}/scripts/harness/stubMediaStore.ts`], [/maplibre-gl-worker\.mjs\?url$/, `${FE}/scripts/harness/stubMapWorker.ts`]] });
const b = await launch({ page: join(work, 'ahead.html'), width: 390, height: 844 });
try {
  await b.open('at=story&lang=en', 200);
  await b.until('window.__ready === true || !!window.__error || !!document.getElementById("err")', 20_000);
  const err = await b.eval('window.__error || document.getElementById("err")?.textContent || ""');
  if (err) console.error(err);
  const at = (text) => b.until(`document.querySelector('.wk-page').textContent.includes(${JSON.stringify(text)})`, 8000);
  const tap = async (sel, nth = 0) => {
    await b.until(`document.querySelectorAll(${JSON.stringify(sel)}).length > ${nth}`, 5000);
    const p = await b.eval(`(() => { const e = document.querySelectorAll(${JSON.stringify(sel)})[${nth}]; if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    if (p !== null) await b.click(p[0], p[1]);
    return p !== null;
  };
  const state = async () => { await b.sleep(500); return b.eval(`(() => { const n = (a) => decodeURIComponent(a.src.split('#')[1] || ''); const v = window.__audio.filter((a) => !a.loop);
    return { opened: [...new Set(window.__opened)].sort(), sounds: v.filter((a) => !a.paused).map(n), held: v.map(n).filter(Boolean).sort(), played: [...new Set(window.__played)] }; })()`); };
  const heard = (name) => b.until(`window.__audio.some((a) => !a.paused && a.src.endsWith(${JSON.stringify(`#${name}`)}))`, 6000);

  if (await b.eval('!!document.querySelector("[data-story-blocked]")')) await tap('[data-story-blocked]');
  await at('This is s1');
  await heard('s1');
  let s = await state();
  check('1 a slide whose next one is sure: that one is laid ready and stays silent', [s.sounds, s.held], [['s1'], ['s1', 's2']]);

  await b.key('ArrowRight');
  await at('This is s2');
  await heard('s2');
  s = await state();
  check('2 the slide before a question: both slides that may follow are opened, no element holds one', [s.sounds, s.opened, s.held.filter((x) => x === 'r' || x === 'w')], [['s2'], ['r', 's1', 's2', 'w'], []]);

  await b.key('ArrowRight');
  await at('Is two even?');
  s = await state();
  check('2 at the question: opened, not one laid ready, nothing sounds, nothing was started', [s.opened, s.held.filter((x) => x === 'r' || x === 'w'), s.sounds, s.played], [['r', 's1', 's2', 'w'], [], [], ['s1', 's2']]);

  await b.eval(`[...document.querySelectorAll('.wk-page button')].find((x) => x.textContent.trim().endsWith('No'))?.click()`);
  s = await state();
  check('2 answered, the verdict stands: still nothing sounds', [s.sounds, s.played], [[], ['s1', 's2']]);
  await b.key('ArrowRight');
  await at('This is w');
  await heard('w');
  s = await state();
  check('3 the answer plays its own slide, the other one never', [s.sounds, s.played], [['w'], ['s1', 's2', 'w']]);

  await b.key('ArrowRight');
  await b.until("document.querySelectorAll('[data-flow-option]').length === 4", 6000);
  s = await state();
  check('3 at a choice with four ways: all four opened, none laid ready, nothing sounds', [s.opened.filter((x) => x.startsWith('x')), s.held.filter((x) => x.startsWith('x')), s.sounds], [['x1', 'x2', 'x3', 'x4'], [], []]);
  await tap('[data-flow-option]', 2);
  await at('This is x3');
  await heard('x3');
  s = await state();
  check('3 … the chosen one plays, no other was ever started', [s.sounds, s.played], [['x3'], ['s1', 's2', 'w', 'x3']]);
  check('nothing went wrong in the page', b.problems ?? [], []);
} finally { await b.close(); await rm(work, { recursive: true, force: true }); }

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
