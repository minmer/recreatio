/**
 * 2026-12-26 — part 2 of `app-own-together-check.mjs`: the page `together.html` with the service of the lesson in it and a frame for each
 * device (`ownTogether.tsx`), and what a teacher and two pupils do there.
 *
 * `window.__service` keeps what the real service keeps: the events (an `eventId` only once), who was heard when, the state; `down[<frame>]`:
 * this device has no network. It never sees a key: what it holds is what the check reads at the end.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { webcrypto } from 'node:crypto';
import { buildPage } from './build.mjs';
import { launch } from './cdp.mjs';
import { room } from './lessonPage.mjs';
import { ownWorld } from './lessonWorld.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)).split('\\').join('/');
const SIZE = { desk: [390, 844], screen: [1280, 720], p1: [390, 844], p2: [390, 844] };

const SERVICE = `
window.__service = {
  id: '0190a000-0000-7000-8000-0000000000aa', area: '0190a000-0000-7000-8000-0000000000ab', library: '0190a000-0000-7000-8000-0000000000ac',
  intake: window.__intake, state: 'running', events: [], heard: {}, down: {}, again: 0, posts: {},
  row: function () { return { sessionId: this.id, areaId: this.area, libraryId: this.library, kind: 'lesson', state: this.state, epoch: 1, titleSealed: null, hostRoleId: 'host', pagePath: null, joinCode: null, joinable: false, endsAt: null, createdAt: '2026-12-26T08:00:00Z', updatedAt: '', startedAt: null, closedAt: null, host: false }; },
  ask: function (frame, url, init) {
    if (this.down[frame]) return null;
    var who = init && init.headers && init.headers['X-Cogita-Participant'], now = Date.now(), body = init && init.body ? JSON.parse(init.body) : null, self = this;
    if (/\\/intake\\//.test(url)) return { status: 200, body: { publicKey: this.intake.spki } };
    if (/\\/seat\\/[^/]+\\/cogita\\/sessions/.test(url)) return { status: 200, body: { sessions: [{ session: this.row(), keys: [] }] } };
    if (url.indexOf('/cogita/session/' + this.id) < 0) return { status: 404, body: { error: 'not here' } };
    if (/\\/state$/.test(url)) { this.state = body.state; return { status: 200, body: this.row() }; }
    if (/\\/events$/.test(url)) {
      if (this.state !== 'running') return { status: 409, body: { error: 'closed' } };
      return { status: 200, body: { events: body.events.map(function (e) {
        var had = self.events.find(function (x) { return x.eventId === e.eventId; });
        if (had) { self.again += 1; return { eventId: e.eventId, seq: had.seq }; }
        var one = { sessionId: self.id, seq: self.events.length + 1, eventId: e.eventId, kind: e.kind, authorRoleId: null, authorPersonId: null, authorSeatId: null, epoch: e.epoch, sealed: e.sealed || null, plain: e.plain || null, createdAt: new Date(now).toISOString() };
        self.events.push(one); self.posts[one.seq] = frame;
        return { eventId: e.eventId, seq: one.seq };
      }) } };
    }
    if (/\\/events\\?/.test(url)) {
      var after = Number(/after=(\\d+)/.exec(url)[1]);
      this.heard[who || 'host'] = now;
      var hosts = this.heard.host ? now - this.heard.host : null;
      var present = who ? null : Object.keys(this.heard).filter(function (k) { return k !== 'host' && now - self.heard[k] < 30000; }).map(function (k) { return { participant: k, ago: now - self.heard[k] }; });
      return { status: 200, body: { session: this.row(), events: this.events.filter(function (e) { return e.seq > after; }), last: this.events.length, pulse: { now: now, hostAgo: hosts, present: present } } };
    }
    return { status: 200, body: { session: this.row(), seatId: null, keys: [], intake: true } };
  }
};
var q = new URLSearchParams(location.search);
window.__open = function (name) {
  var f = document.createElement('iframe'), size = ${JSON.stringify(SIZE)}[name];
  f.name = name; f.id = 'f-' + name; f.width = size[0]; f.height = size[1]; f.style.order = ['desk', 'screen', 'p1', 'p2'].indexOf(name);
  f.src = 'owntogether.html?view=' + (name[0] === 'p' ? 'pupil&p=' + name.slice(1) : name) + '&' + (q.get('more') || ''); document.body.appendChild(f);
};
(q.get('views') || 'desk,screen,p1,p2').split(',').forEach(window.__open);
`;

export async function buildOwnTogether(outDir, world) {
  mkdirSync(outDir, { recursive: true });
  await buildPage(outDir, 'owntogether', join(HERE, 'ownTogether.tsx'), {
    lang: 'en', pre: `window.__world = ${JSON.stringify(world).replaceAll('</', '<\\/')};`, body: 'margin:0;padding:0',
    /* Only what the pupil's device asks for its own person, its learner and its base is answered here. */
    setup: (b) => {
      b.onResolve({ filter: /\/(holders|pageBase)$|\/pages\/pagePerson$/ }, (a) => (/[\\/]cogita[\\/]follow[\\/](FollowScreen|OwnRun)\.tsx$|[\\/]parts[\\/]viewViews\.tsx$/.test(a.importer) ? { path: `${HERE}/stubSeatBase.ts` } : undefined));
    },
    alias: [[/^\.\.?\/(media\/)?mediaStore$/, `${HERE}/stubPictures.ts`], [/maplibre-gl-worker\.mjs\?url$/, `${HERE}/stubMapWorker.ts`]]
  });
  const pair = await webcrypto.subtle.generateKey({ name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['encrypt', 'decrypt']);
  const text = async (form, key) => Buffer.from(await webcrypto.subtle.exportKey(form, key)).toString('base64url');
  const intake = { spki: await text('spki', pair.publicKey), pkcs8: await text('pkcs8', pair.privateKey) };
  const page = join(outDir, 'together.html');
  writeFileSync(page, `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:16px;display:flex;gap:16px;align-items:flex-start;background:#8a8f98}iframe{border:0;border-radius:12px;background:#fff;flex:none}</style></head><body><script>window.__intake = ${JSON.stringify(intake)};${SERVICE}</script></body></html>`);
  return page;
}

/** The words on the buttons in the language of the run: an English beginning ("Check") → what those texts are now (`lang=de` in `more`). */
function wordsIn(lang) {
  if (lang === 'en') return (word) => [word];
  const at = join(HERE, '../../src/locales');
  const read = (l, file) => JSON.parse(readFileSync(join(at, l, file), 'utf8'));
  const out = [];
  const walk = (a, b) => { for (const k of Object.keys(a)) { if (typeof a[k] === 'object') walk(a[k], b[k]); else if (typeof a[k] === 'string' && a[k].length < 24) out.push([a[k], b[k]]); } };
  for (const file of readdirSync(join(at, 'en')).filter((x) => /^(cogita|common|ui|stage|scene)/.test(x))) walk(read('en', file), read(lang, file));
  return (word) => [...new Set(out.filter(([en]) => en.startsWith(word)).map(([, now]) => now))];
}

/** One device in the page: `room` (taps with a finger at the real place) and what a pupil does. */
function device(b, name, said) {
  const r = room(b, name);
  const words = (list) => `[...${r.doc}.querySelectorAll('button')].filter((e) => { const x = e.getBoundingClientRect(); return x.width > 0 && !e.disabled && e.closest('[hidden], [inert]') === null; }).find((e) => ${JSON.stringify(list)}.some((w) => (e.innerText.trim() || e.getAttribute('aria-label') || '').startsWith(w)))`;
  return {
    ...r, name,
    until: (expr, ms = 10000) => b.until(`(() => { const d = ${r.doc}; if (!d || !d.body) return false; return !!(${expr}); })()`, ms),
    sees: (sel, ms = 10000) => b.until(`(${r.doc}?.querySelector(${JSON.stringify(sel)}) ?? null) !== null`, ms),
    /** A button by its words. */
    async press(...english) {
      /* A question speaks the language of the base, everything around it the one of the reader. */
      const list = [...english, ...english.flatMap(said)];
      const ok = await b.until(`!!(${words(list)})`, 6000);
      if (!ok) throw new Error(`${name}: no button ${list.join(' / ')} — ${(await r.text()).slice(0, 300)}`);
      await b.eval(`(${words(list)}).click()`);
      await b.sleep(150);
    },
    /** The story's "›". */
    async onward() {
      if (!(await b.until(`(${r.doc}.querySelector('[data-own-run] [data-flow-go]')?.disabled ?? true) === false`, 6000))) throw new Error(`${name}: the story does not go on`);
      await b.eval(`${r.doc}.querySelector('[data-own-run] [data-flow-go]').click()`);
      await b.sleep(150);
    },
    attr: (sel, key) => b.eval(`${r.doc}.querySelector(${JSON.stringify(sel)})?.dataset[${JSON.stringify(key)}] ?? null`),
    pupil: () => b.eval(`${r.doc}.querySelector('[data-follow-screen]')?.dataset.followPupil ?? ''`),
    reload: () => b.eval(`${r.win}.location.reload()`),
    /** A picture of this device alone. */
    async shot(file) {
      const c = JSON.parse(await b.eval(`JSON.stringify((() => { const x = document.getElementById('f-${name}').getBoundingClientRect(); return { x: x.left, y: x.top, width: x.width, height: x.height }; })())`));
      const p = await b.send('Page.captureScreenshot', { format: 'png', clip: { ...c, scale: 1 } });
      writeFileSync(file, Buffer.from(p.result.data, 'base64'));
    },
    /** Everything to tap is big enough, no text under 12 px, nothing wider than the phone — in this part of the page. */
    fits: async (root) => JSON.parse(await b.eval(`(() => { const d = ${r.doc}, w = ${r.win}, out = [], box = d.querySelector(${JSON.stringify(root)}); if (box === null) return '["not there"]';
      for (const e of box.querySelectorAll('button, summary, a[href]')) { if (e.closest('.cg-desk-view, [hidden]')) continue; const x = e.getBoundingClientRect(); if (x.width === 0) continue; if (x.width < 43.5 || x.height < 43.5) out.push((e.className || e.tagName) + ' ' + Math.round(x.width) + '×' + Math.round(x.height)); if (e.closest('.cg-zoom-box.is-large') === null && (x.right > w.innerWidth + 1 || x.left < -1)) out.push('wide ' + e.className); }
      for (const e of box.querySelectorAll('*')) { if (e.closest('.cg-desk-view, [hidden]') || e.childElementCount > 0 || e.textContent.trim() === '' || e.getBoundingClientRect().width === 0) continue; if (parseFloat(w.getComputedStyle(e).fontSize) < 12) out.push('small ' + e.className); }
      if (d.documentElement.scrollWidth > w.innerWidth) out.push('page wider');
      return JSON.stringify([...new Set(out)]); })()`))
  };
}

export async function ownTogetherInBrowser(outDir, check, shots = '', more = '') {
  const page = await buildOwnTogether(outDir, ownWorld());
  const said = wordsIn(/lang=(\w+)/.exec(more)?.[1] ?? 'en');
  const b = await launch({ page, width: 2560, height: 900, touch: true });
  /* The arena asks the device for light or dark, as the app does before it has started its own theme. */
  if (more.includes('dark=1')) await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  const file = (name) => join(shots, `teach-${name}${more === '' ? '' : `-${more.replace(/=1$/, '').replace(/^lang=/, '')}`}.png`);
  const [desk, screen, p1, p2] = ['desk', 'screen', 'p1', 'p2'].map((n) => device(b, n, said));
  const pic = async (d, name) => { if (shots !== '') { await b.sleep(250); await d.shot(file(name)); } };
  const all = async (name) => { if (shots !== '') { await b.sleep(250); await b.shot(file(name)); } };
  const service = (expr) => b.eval(`JSON.stringify((() => { const s = window.__service; return ${expr}; })())`).then((x) => JSON.parse(x ?? 'null'));
  const kinds = (kind, from) => service(`s.events.filter((e) => e.kind === ${JSON.stringify(kind)} && s.posts[e.seq] === ${JSON.stringify(from)}).length`);
  const right = (d) => b.eval(`JSON.stringify(${d.win}.__own.right())`).then((x) => JSON.parse(x));
  const front = (d, ms = 10000) => d.until(`d.querySelector('[data-follow-screen]')?.dataset.followPupil === 'front'`, ms);
  const stepOf = (d) => d.attr('[data-own-run]', 'ownStep');
  const atOwn = (d, step, ms = 15000) => d.until(`d.querySelector('[data-own-run]')?.dataset.ownStep === ${JSON.stringify(step)}`, ms);
  const menu = async (word) => { await desk.tap('.cg-desk-more'); await b.sleep(250); await b.eval(`[...${desk.doc}.querySelectorAll('[role="menuitem"], [role="menuitemcheckbox"], .wk-menu button')].find((e) => ${JSON.stringify(said(word))}.some((w) => e.innerText.trim().startsWith(w)))?.click()`); await b.sleep(200); };
  try {
    await b.open(more === '' ? '' : `more=${encodeURIComponent(more)}`, 800);
    check('four devices: the desk begins the lesson', [await desk.loaded(), await desk.arrive('letter', 20000)], [true, true]);
    check('two pupils without an account come in by themselves', [await p1.sees('[data-follow-overlay][data-follow-joined="1"]', 90000), await p2.sees('[data-follow-overlay][data-follow-joined="1"]', 60000)], [true, true]);
    await screen.loaded('[data-follow-screen]');

    /* -- The devices between the questions, and a question. -- */
    check('with a big screen open the pupils look to the front', [await front(p1), await front(p2)], [true, true]);
    check('… everything on it can be tapped and read', await p1.fits('[data-follow-overlay]'), []);
    await pic(p1, 'pupils-front');
    await desk.next('vote');
    check('a question comes by itself', [await p1.sees('[data-lesson-student="question"]'), await p2.sees('[data-lesson-student="question"]'), await p1.pupil()], [true, true, 'lesson']);
    check('… everything on it can be tapped', await p1.fits('[data-follow-overlay]'), []);
    await pic(p1, 'pupils-question');
    await p1.tap('.cg-lesson-student .cg-option'); await p2.tap('.cg-lesson-student .cg-option:nth-child(2)');
    check('… both answers arrive', await desk.counted(2));
    await desk.close();
    check('… closed, the devices are quiet again', [await front(p1), await front(p2)], [true, true]);
    check('… a guess before the story counts for nobody', await right(p1), []);

    /* -- The big screen on the own device. -- */
    await p1.tap('[data-front-show]');
    check('"Show it here": this device shows what the big screen shows, the other one does not', [await p1.sees('[data-zoom]'), await p2.pupil()], [true, 'front']);
    await p1.tap('[data-zoom-in]'); await p1.tap('[data-zoom-in]');
    check('… enlarged, only here', [await p1.attr('[data-zoom]', 'zoom'), await p1.fits('[data-follow-overlay]')], ['2.00', []]);
    await pic(p1, 'pupils-zoom');
    const wide = () => b.eval(`${p1.doc}.querySelector('.cg-zoom-box').scrollLeft`);
    await b.eval(`${p1.doc}.querySelector('.cg-zoom-box').scrollBy(120, 60)`);
    check('… and moved there', (await wide()) > 60);
    await desk.next('comb');
    check('… the next step is whole again', await p1.until(`d.querySelector('[data-zoom]')?.dataset.zoom === '1.00' && d.body.innerText.includes('chain for his watch')`));
    await p1.tap('[data-follow-to-front]');
    check('… and back to the front', await front(p1));

    /* -- An answer without a network. -- */
    await desk.go('tower');
    await p1.sees('[data-lesson-student="question"]');
    await b.eval(`window.__service.down.p1 = true`);
    await p1.tap('.cg-lesson-student .cg-option:nth-child(1)');
    const words = await b.eval(`JSON.stringify([...${p1.doc}.querySelectorAll('.cg-lesson-student .cg-option')].map((e) => e.innerText.trim()))`).then(JSON.parse);
    /* Take back the first one, then the two right ones. */
    await p1.tap('.cg-lesson-student .cg-option:nth-child(1)');
    for (const w of ['The hair', 'The watch']) await p1.tap(`.cg-lesson-student .cg-option:nth-child(${words.findIndex((x) => x.includes(w)) + 1})`);
    await p1.press('Check', 'Answer', 'Send');
    check('without a network the answer is taken, and nothing is asked again', [await p1.sees('[data-lesson-sent="kept"]'), await kinds('answer', 'p1')], [true, 1]);
    await b.sleep(400);
    await pic(p1, 'pupils-no-network');
    await p1.reload();
    await b.sleep(1500);
    await b.eval(`window.__service.down.p1 = false`);
    check('… the page was loaded again meanwhile: the answer arrives by itself, once', [await desk.counted(1) || await desk.until(`d.querySelector('[data-desk-votes="1"]')`, 20000), await kinds('answer', 'p1')], [true, 2]);
    check('… and the question still shows it as given', await p1.sees('[data-lesson-sent=""]', 20000));
    await p2.tap('.cg-lesson-student .cg-option:nth-child(3)'); await p2.press('Check', 'Answer', 'Send');
    await desk.counted(2);
    await desk.close();
    check('shown: the right answer counts for the pupil, the wrong one, too', [await p1.until(`d.defaultView.__own.right().length === 1`), (await right(p1))[0]?.[0], await p2.until(`d.defaultView.__own.right().length === 1`), (await right(p2))[0]?.[0] < 1], [true, 1, true, true]);
    check('… and stands on the quiet device', [await front(p1), await p1.attr('[data-front-last]', 'frontLast')], [true, 'right']);
    await pic(p1, 'pupils-right');
    await p1.reload();
    check('… loaded again it is not counted twice', [await front(p1, 60000), await p1.until(`d.defaultView.__own.learner() !== null`, 20000), await b.sleep(1500) ?? 0, (await right(p1)).length], [true, true, 0, 1]);

    /* -- On their own, together: a story. -- */
    await menu('On their own');
    check('the desk offers this story, the laboratory and the tower', [await desk.sees('[data-own-choose="start"]'), await desk.has('[data-own-choose="here"]'), (await desk.text('[data-desk-extra="own"]')).includes('The purse'), (await desk.text('[data-desk-extra="own"]')).includes('Giving')], [true, true, true, true]);
    check('… everything there can be tapped and read', await desk.fits('.cg-desk'), []);
    await pic(desk, 'together-choose');
    await desk.tap('[data-own-choose="start"]');
    check('one tap: both have the story, each at its beginning', [await atOwn(p1, 'letter'), await atOwn(p2, 'letter')], [true, true]);
    check('… the big screen says what the class does', [await screen.sees('[data-own-screen]'), (await screen.text('[data-own-screen]')).includes('The gift of the Magi')], [true, true]);
    check('… the desk has one button', [await desk.sees('[data-desk-nav="own"] [data-own-back]'), await desk.has('[data-desk-next]')], [true, false]);
    await p1.onward();
    await p1.sees('.cg-option'); await p1.tap('[data-own-run] .cg-option');
    if (await p1.until(`[...d.querySelectorAll('button')].some((e) => e.getBoundingClientRect().width > 0 && ${JSON.stringify([...said('Check'), ...said('Answer')])}.some((w) => e.innerText.trim().startsWith(w)) && !e.disabled)`, 1200)) await p1.press('Check', 'Answer');
    await p1.press('Next');
    check('one goes on alone', [await atOwn(p1, 'comb'), await stepOf(p2)], [true, 'letter']);
    await p1.onward();
    await atOwn(p1, 'shop');
    check('the desk sees where each one is', [await desk.until(`d.querySelector('[data-own-step="shop"]')`, 12000), await desk.until(`d.querySelector('[data-own-step="letter"]')`, 12000)], [true, true]);
    check('… who is furthest back stands first', await b.eval(`[...${desk.doc}.querySelectorAll('[data-own-row] .cg-who-name')].map((e) => e.innerText.trim()).join(' ')`), 'Ben Ana');
    check('… everything there can be tapped and read', await desk.fits('.cg-desk'), []);
    await desk.tap('[data-own-show="shop"]');
    check('… a tap shows what this pupil has before them', (await desk.text('[data-own-look="shop"]')).includes('Madame Sofronie'));
    await pic(desk, 'together-desk'); await pic(p1, 'together-story'); await pic(screen, 'together-screen'); await all('together-all');
    await desk.tap('[data-own-show="shop"]');

    /* -- Back to the front, and on where they were. -- */
    const asked = await kinds('question', 'desk');
    await desk.tap('[data-own-back]');
    check('"Back to the front": everybody at once', [await front(p1), await front(p2), await screen.until(`d.body.innerText.includes('really lose')`)], [true, true, true]);
    check('… the lesson stands where it stood, no vote is opened a second time', [await desk.arrive('tower'), await kinds('question', 'desk')], [true, asked]);
    await p1.reload();
    await b.eval(`document.getElementById('f-p2').remove()`);
    check('one page is loaded again', await front(p1, 60000));
    await menu('On their own');
    await desk.tap('[data-own-choose="again"]');
    check('on their own again: on where they were, after a reload', await atOwn(p1, 'shop', 30000));
    await b.eval(`window.__open('p2')`);
    check('… and the phone that was closed comes back to its place', [await p2.loaded('[data-follow-overlay]'), await atOwn(p2, 'letter', 30000)], [true, true]);
    await p2.onward();
    check('… from there it goes on', await atOwn(p2, 'vote'));
    await desk.tap('[data-own-back]');
    await front(p1); await front(p2);

    /* -- A laboratory and a tower. -- */
    await menu('On their own');
    await b.eval(`[...${desk.doc}.querySelectorAll('[data-own-choose^="lab:"]')][0].click()`);
    check('a laboratory opens on every device', [await p1.sees('[data-own-run="lab"]', 20000), await p2.sees('[data-own-run="lab"]', 20000)], [true, true]);
    check('… the desk names the task', await desk.until(`d.querySelector('[data-desk-own="lab"]')?.innerText.includes('Count the money')`, 15000));
    await pic(p1, 'together-lab');
    await desk.tap('[data-own-back]');
    await front(p1);
    await menu('On their own');
    await b.eval(`[...${desk.doc}.querySelectorAll('[data-own-choose^="arena:"]')][0].click()`);
    check('the questions of a tower open on every device', [await p1.sees('[data-own-run="arena"]', 20000), await p1.until(`d.querySelector('[data-own-run="arena"] .cg-option, [data-own-run="arena"] [data-arena]')`, 30000)], [true, true]);
    await b.sleep(1500);
    await pic(p1, 'together-arena');
    await desk.tap('[data-own-back]');
    check('… and back to the front from there', await front(p1));

    /* -- What was sent, and what lies on the devices. -- */
    check('the service holds nothing readable of a pupil', await service(`s.events.filter((e) => s.posts[e.seq][0] === 'p' && (e.plain !== null || !e.sealed)).length`), 0);
    check('… and of the lesson only that it is one, how many options a vote has, and that the screen is open', await service(`[...new Set(s.events.filter((e) => e.plain !== null).map((e) => e.kind))].sort()`), ['big-screen', 'meta', 'slot']);
    check('… a device sends its place only', await service(`[...new Set(s.events.filter((e) => s.posts[e.seq][0] === 'p').map((e) => e.kind))].sort()`), ['answer', 'join', 'progress']);
    const kept = await b.eval(`Object.entries(localStorage).filter(([k]) => /votes|lesson-run/.test(k)).map(([, v]) => v).join(' ')`);
    check('… what waits on a device is sealed', [/watch|hair|"given"/.test(kept)], [false]);
    /* The big screen is closed: the devices show the lesson themselves. */
    await b.eval(`document.getElementById('f-screen').remove()`);
    await desk.go('comb');
    check('without a big screen the devices show the lesson', await p1.until(`d.querySelector('[data-follow-screen]')?.dataset.followPupil === 'lesson' && d.body.innerText.includes('chain for his watch')`, 15000));
    await pic(p1, 'pupils-same');

    /* -- The world map: one pupil moves it, the other one's stays. The simple map, which every machine draws. -- */
    /* Where the middle of the land stands on this device, measured in the picture itself: which names are written changes with the place. */
    const landAt = (d) => b.eval(`JSON.stringify((() => { const c = ${d.doc}.querySelector('.cg-follow-map canvas.cg-wm-canvas'); if (c === null || c.width === 0) return null;
      const r = c.getBoundingClientRect(), w = 130, h = Math.max(1, Math.round(130 * r.height / r.width)), o = ${d.doc}.createElement('canvas'); o.width = w; o.height = h;
      const g = o.getContext('2d'); g.drawImage(c, 0, 0, w, h); const p = g.getImageData(0, 0, w, h).data; let n = 0, x = 0, y = 0;
      for (let i = 0; i < w * h; i += 1) if (p[i * 4 + 3] > 200 && p[i * 4] > p[i * 4 + 2]) { n += 1; x += i % w; y += Math.floor(i / w); }
      return n < 50 ? null : [Math.round(x / n * r.width / w), Math.round(y / n * r.height / h)]; })())`).then((x) => JSON.parse(x));
    const near = (a, z, px) => a !== null && z !== null && Math.abs(a[0] - z[0]) <= px && Math.abs(a[1] - z[1]) <= px;
    const lead = (d) => d.until(`d.querySelector('[data-world-following="1"]') !== null && [...d.querySelectorAll('.cg-follow-map *')].some((e) => e.childElementCount === 0 && e.textContent.trim() === 'Giving')`, 90000);
    await b.eval(`localStorage.setItem('cg-wm-graphics', 'simple')`);
    await desk.tap('[data-desk-map]');
    check('the map comes to both', [await lead(p1), await lead(p2)], [true, true]);
    await b.sleep(1500);
    const [was1, was2] = [await landAt(p1), await landAt(p2)];
    await p1.tap('[data-follow-moves]');
    check('"Move the map myself": only on this device', [await p1.sees('[data-world-following="loose"]'), await p2.has('[data-world-following="1"]')], [true, true]);
    const [left, top] = JSON.parse(await b.eval(`JSON.stringify((() => { const x = document.getElementById('f-p1').getBoundingClientRect(); return [x.left, x.top]; })())`));
    const finger = (type, ...at) => b.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y], id) => ({ x: left + x, y: top + y, id })) });
    await finger('touchStart', [195, 640]);
    for (let i = 1; i <= 8; i += 1) { await finger('touchMove', [195 + i * 4, 640 - i * 12]); await b.sleep(50); }
    await finger('touchEnd');
    await b.sleep(1200);
    const now1 = await landAt(p1);
    check('… the finger moves it there, the other one\'s stays; nothing of the learner\'s own map opens on it', [now1 !== null && was1 !== null && Math.abs(now1[1] - was1[1]) > 40, near(await landAt(p2), was2, 4), await p1.has('.rg-box')], [true, true, false]);
    await pic(p1, 'pupils-map');
    await p1.tap('[data-follow-moves]');
    let now2 = await landAt(p1);
    for (let i = 0; i < 20 && !near(now2, was1, 12); i += 1) { await b.sleep(500); now2 = await landAt(p1); }
    const backAt = near(now2, was1, 12);
    check('… "Follow the teacher again": back to the class\'s picture', backAt ? true : { was: was1, moved: now1, now: now2, says: await p1.attr('[data-world-following]', 'worldFollowing') }, true);
    if (!backAt) await pic(p1, 'pupils-not-back');
    await desk.go('tower');
    await desk.press('Vote again');
    check('… and a question comes over the map', [await p1.sees('[data-lesson-student="question"]'), await p2.sees('[data-lesson-student="question"]')], [true, true]);
    /* `eval:` is a question of this check to a page that was just being loaded again: it is asked once more, and no device has an error. */
    check('no error on any device', b.problems.filter((x) => !/^eval:|Failed to fetch|has not arrived/.test(x)), []);
  } catch (e) {
    check(`the browser: ${e instanceof Error ? e.message : e}`, b.problems, 'no error');
    if (shots !== '') await b.shot(file('failed'));
  } finally { await b.close(); }
}
