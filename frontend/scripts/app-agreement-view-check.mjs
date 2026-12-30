/**
 * THE STEP BEFORE WRITING, IN A BROWSER: the words stay in the field while the question is open and after "not now"; accepting sends them
 * without typing again; Enter does not press the button by accident; Escape is "not now"; what is pressed is large enough for a finger and
 * readable in light and dark; nothing is wider than the phone. The line to the legal pages, the sign of a page without a foot.
 *
 *   node scripts/app-agreement-view-check.mjs [folder for pictures]
 */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPage } from './harness/build.mjs';
import { launch } from './harness/cdp.mjs';

const pictures = process.argv[2];
const folder = await mkdtemp(join(tmpdir(), 'app-agreement-'));
const VERSIONS = JSON.stringify({ versions: [{ version: 1, from: '2027-01-01' }, { version: 2, from: '2027-09-01', announced: '2027-08-10' }] });
/* The page lives on the day of its address (`day=`): the versions depend on it. */
const page = await buildPage(folder, 'agreement', join(process.cwd(), 'scripts/harness/agreement.tsx'), {
  lang: 'en',
  pre: `(function(){var d=new URLSearchParams(location.search).get('day')||'2027-03-01',R=Date,s=R.parse(d+'T10:00:00')-R.now();window.Date=class extends R{constructor(...a){a.length?super(...a):super(R.now()+s)}static now(){return R.now()+s}};try{localStorage.clear();sessionStorage.clear()}catch(e){}})()`,
  setup: (b) => b.onLoad({ filter: /agreement[\\/]terms\.json$/ }, () => ({ contents: VERSIONS, loader: 'json' }))
});
const words = async (lang) => JSON.parse(await readFile(join(process.cwd(), `src/locales/${lang}/legal.json`), 'utf8'));
const b = await launch({ page });
let passed = 0;
const ok = (what) => { passed += 1; console.log(`  ok  ${what}`); };
const box = (sel) => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })()`);
const tap = async (sel) => { const at = await box(sel); assert.ok(at, `${sel} is not there`); await b.click(at.x, at.y); };
const shot = async (name) => { if (pictures !== undefined) { await b.sleep(350); await b.shot(join(pictures, `${name}.png`)); } };
const typed = "(() => { const e = document.querySelector('#text'); e.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, 'Good morning'); e.dispatchEvent(new Event('input', { bubbles: true })); return true; })()";
const OPEN = "document.querySelector('[data-agree]') !== null";
/** The contrast of a text against the first ground behind it that is not see-through. */
const contrast = (sel) => b.eval(`(() => {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = (s) => { c.clearRect(0, 0, 1, 1); c.fillStyle = s; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
  const l = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  return Math.min(...[...document.querySelectorAll(${JSON.stringify(sel)})].map((e) => {
    let g = e; while (g && rgb(getComputedStyle(g).backgroundColor)[3] < 255) g = g.parentElement;
    const a = l(rgb(getComputedStyle(e).color)), z = l(g ? rgb(getComputedStyle(g).backgroundColor) : [255, 255, 255]);
    return (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05);
  }));
})()`);

try {
  const en = await words('en');
  for (const [name, w, h, mobile] of [['phone', 390, 844, true], ['computer', 1280, 800, false]]) for (const dark of [0, 1]) {
    await b.size(w, h, mobile);
    await b.open(`dark=${dark}`, 900);
    await b.eval(typed);
    await shot(`places-${name}-${dark ? 'dark' : 'light'}`);
    await tap('#send');
    assert.ok(await b.until(OPEN), `${name}: the question opens`);
    assert.deepEqual(await b.eval('[document.querySelector("#text").value, window.__sent.length]'), ['Good morning', 0], 'the words stand there still, nothing is sent');
    assert.equal(await b.eval('document.activeElement === document.querySelector("[data-agree]")'), true, 'the text has the focus, no button');
    for (const sel of ['[data-agree-yes]', '[data-agree-later]']) { const at = await box(sel); assert.ok(at.h >= (mobile ? 44 : 32), `${sel} is ${at.h} high`); }
    assert.ok(await contrast('[data-agree] p, [data-agree] a, [data-agree] button') >= 4.5, `contrast ${name} ${dark}`);
    assert.ok(await contrast('.wk-legal a, .wk-legal-said, [data-group-about] p') >= 4.5, `contrast of the line ${name} ${dark}: ${await contrast('.wk-legal a, .wk-legal-said, [data-group-about] p')}`);
    assert.ok(await b.eval('document.documentElement.scrollWidth <= innerWidth'), 'nothing is wider than the screen');
    await shot(`question-${name}-${dark ? 'dark' : 'light'}`);
    await tap('[data-agree-yes]');
    assert.ok(await b.until("document.querySelector('#says').textContent === 'sent'"));
    assert.deepEqual(await b.eval('window.__sent'), ['POST /workspace/chat/c1/messages {"text":"Good morning"}'].map((x) => x), 'sent once, without typing again');
    assert.equal(await b.eval(OPEN), false);
    await tap('[data-about-page]');
    assert.ok(await b.until("document.querySelector('.wk-modal .wk-page-footer') !== null"));
    await shot(`about-${name}-${dark ? 'dark' : 'light'}`);
    ok(`${name}, ${dark ? 'dark' : 'light'}: asked, accepted, sent; the page without a foot says who is responsible`);
  }

  await b.size(390, 844, true);
  await b.open('', 900);
  await b.eval(typed);
  await tap('#send');
  await b.until(OPEN);
  await b.key('Escape');
  assert.ok(await b.until(`document.querySelector('#says').textContent === ${JSON.stringify(en.agree.declined)}`), 'the reason stands there');
  assert.deepEqual(await b.eval('[document.querySelector("#text").value, window.__sent.length]'), ['Good morning', 0]);
  await tap('#send');
  assert.ok(await b.until(OPEN), 'pressed again: asked again');
  await tap('[data-agree-later]');
  await b.until(`!(${OPEN})`);
  assert.equal(await b.eval('document.querySelector("#text").value'), 'Good morning');
  await tap('#send');
  await b.until(OPEN);
  await tap('[data-agree-yes]');
  assert.ok(await b.until("document.querySelector('#says').textContent === 'sent'"));
  ok('"not now" and Escape keep the words; pressing again asks again');

  for (const lang of ['pl', 'de']) {
    const w = await words(lang);
    await b.open(`lang=${lang}`, 900);
    await b.eval(typed);
    await tap('#send');
    await b.until(OPEN);
    const text = await b.eval("document.querySelector('.wk-modal').textContent");
    for (const one of [w.agree.title, w.agree.body.replace(/<[^>]+>/g, ''), w.agree.accept, w.agree.later]) assert.ok(text.includes(one), `${lang}: ${one}`);
    await shot(`question-${lang}`);
  }
  ok('Polish and German');

  await b.open('day=2027-08-20&known=1', 900);
  assert.equal(await b.eval("document.querySelector('[data-legal-soon]')?.textContent"), en.coming.replace(/<[^>]+>/g, '').replace('{date}', '1 September 2027'));
  await shot('announced');
  await b.eval(typed); await tap('#send');
  assert.ok(await b.until("document.querySelector('#says').textContent === 'sent'"), 'announced: nobody is asked yet');
  await b.open('day=2027-09-01&known=1', 900);
  assert.equal(await b.eval("document.querySelector('[data-legal-soon]')"), null);
  await b.eval(typed); await tap('#send');
  await b.until(OPEN);
  assert.equal(await b.eval("document.querySelector('[data-agree-again]')?.textContent"), en.agree.again);
  await shot('new-version');
  ok('a new version: announced in one line, then asked once more');

  for (const lang of ['en', 'de', 'pl']) {
    const w = JSON.parse(await readFile(new URL(`../src/locales/${lang}/reports.json`, import.meta.url), 'utf8')).authorAccount;
    for (const [kind, block, title, body] of [['message', w.block, w.askBlock, [w.askBlockBody]], ['person', w.personBlock, w.personAsk, [w.askBlockBody, w.personNote]], ['seat', w.personBlock, w.personAsk, [w.seatNote, w.askBlockBody, w.personNote]]]) {
      await b.open(`case=${kind}&lang=${lang}`, 900);
      assert.equal(await b.eval("document.querySelector('[data-author-action=block]').textContent.trim()"), block, `${lang}, ${kind}`);
      await tap('[data-author-action=block]');
      assert.ok(await b.until("document.querySelector('.wk-modal') !== null"));
      const text = await b.eval("document.querySelector('.wk-modal').textContent");
      assert.ok(text.includes(title) && text.includes(body.join(' ')) && [w.seatNote, w.personNote].every((x) => body.includes(x) === text.includes(x)), `${lang}, ${kind}: ${text}`);
      assert.ok(await b.eval('document.documentElement.scrollWidth <= innerWidth'), 'not wider than a phone');
      await shot(`account-${kind}-${lang}`);
    }
    await b.open(`case=person&blocked=1&lang=${lang}`, 900);
    assert.equal(await b.eval("document.querySelector('[data-report-author] p').textContent"), w.personBlocked);
  }
  ok('the operator is asked before an account is blocked: what ends, what goes on, and what a reported person hears');

  await b.open('', 900);
  const links = await b.eval("[...document.querySelectorAll('.wk-legal a')].map((a) => [a.dataset.legal, a.getAttribute('href'), a.target, Math.round(a.getBoundingClientRect().height)])");
  assert.ok(links.length >= 4 && links.every(([, href, target, high]) => /\/(prywatnosc|regulamin|ochrona-dzieci|usun-konto)\/(#english)?$/.test(href) && target === '_blank' && high >= 44), JSON.stringify(links));
  assert.deepEqual(b.problems, []);
  ok('the links lead to the pages, beside the app, and are large enough for a finger');
} finally {
  await b.close();
  await rm(folder, { recursive: true, force: true }).catch(() => undefined);
}
console.log(`The step before writing in the browser: ${passed} checks passed.`);
process.exit(0);
