/**
 * THE WALK THROUGH EVERY ADDRESS (documentation/orbis/INVENTORY.md, "Addresses") — the real website in a headless
 * browser against the LOCAL service and its LocalDB test database: that the rebuild lost nothing. Not part of
 * `app:check`. The service is never started here.
 *
 *   node scripts/orbis-walk.mjs <group> [<group>…]   library shelf liturgy lexicon lexicon2 earlier earlier2
 *                                                    scriptorium work sermons cantorium public signedout
 *   node scripts/orbis-walk.mjs menu <wide|phone> <en|de|pl> <light|dark>
 *   node scripts/orbis-walk.mjs report               all results so far: results.json + table.txt
 *
 * Environment: ORBIS_APP (the `frontend` folder whose website is walked; default this one), ORBIS_SCRATCH (required:
 * holds walk-data.json = { account: { login, password }, ids: { … } }, receives results and pictures),
 * ORBIS_SITE_PORT (5197), ORBIS_API (http://localhost:50981). The data are made once in the app itself and belong to
 * the test account; without them an address cannot be walked and is reported "not reachable".
 */

import { existsSync, realpathSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
if (!process.env.ORBIS_SCRATCH) throw new Error('Set ORBIS_SCRATCH (the folder with walk-data.json)');
const SCRATCH = resolve(process.env.ORBIS_SCRATCH);
const APP = resolve(process.env.ORBIS_APP ?? join(HERE, '..'));
const API = process.env.ORBIS_API ?? 'http://localhost:50981';
const PORT = Number(process.env.ORBIS_SITE_PORT ?? 5197);
const SITE = `http://localhost:${PORT}`;
const local = (url) => ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
if (!local(API)) throw new Error(`The service address is not localhost: ${API}`);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const json = async (file) => JSON.parse(await readFile(file, 'utf8'));
const RESULTS = join(SCRATCH, 'results');
const SHOTS = join(SCRATCH, 'shots');

/* -- the addresses --------------------------------------------------------------------------------------------------- */

const PARTS = { library: 'bibliotheca', knowledge: 'lexicon', learn: 'lexicon/earlier', scriptorium: 'scriptorium', cantorium: 'cantorium' };

/* [view, tail, what must stand on the screen (regular expression over its text), note when the data cannot show more] */
function groups(d) {
  const L = d.lib, LL = d.liturgy, K = d.base, S = d.scriptorium, C = d.studio;
  const lib = (tail, want, note) => ['library', tail, want, note];
  const kn = (tail, want, note) => ['knowledge', tail === null ? '' : `${K}${tail}`, want, note];
  const ln = (tail, want, note) => ['learn', `${K}${tail}`, want, note];
  const sc = (tail, want, note) => ['scriptorium', `${S}${tail}`, want, note];
  const ca = (tail, want, note) => ['cantorium', tail, want, note];
  const work = (tab, want = 'A short walk') => sc(`/${d.work}/${tab}`, want);
  const sermons = (tail, want = 'Booklets|Series|Everything') => sc(`/kazania${tail}`, want);

  return {
    library: [
      lib('', 'Walk Sources'),
      lib(L, 'Walk Sources'), lib(`${L}/zrodla`, 'The Walk Book'), lib(`${L}/muzyka`, 'Walking song'), lib(`${L}/cytaty`, 'Every road stays'),
      lib(`${L}/osoby`, 'Ann Walker'), lib(`${L}/mapa`, 'Walk Sources'), lib(`${L}/json`, 'What to export'), lib(`${L}/ustawienia`, 'Walk Sources'),
      lib(`${L}/duplikaty`, 'Walk Sources'), lib(`${L}/stare`, 'Walk Sources'),
      lib(`${L}/${d.book}`, 'The Walk Book'), lib(`${L}/${d.book}/tekst/1`, '(?=.*The Walk Book)(?=.*Every road stays where it was, and)'),
      lib(`${L}/${d.score}/ekran`, 'Walking song score'), lib(`${L}/nowy/work`, 'New'), lib(`${L}/nowy/quote`, 'New'), lib(`${L}/nowy/person`, 'New')
    ],
    shelf: [
      lib('polka', '.'), lib('polka/szukaj/walk', '[Ww]alk'), lib('polka/temat', '.'), lib('polka/zdanie', '[Ss]entence'), lib('polka/gdzie', '.'),
      lib('polka/dzien', '.'), lib('polka/droga', '.'), lib('polka/spiewniki', '.'), lib('polka/dla-kogo', '.')
    ],
    liturgy: [
      lib(LL, 'Walk Liturgy'), lib(`${LL}/resources`, 'Psalm 117'), lib(`${LL}/songs`, '[Ss]ong'), lib(`${LL}/calendar`, 'Walk Liturgy'),
      lib(`${LL}/import`, 'Import'), lib(`${LL}/history`, '[Hh]istor|[Ii]mport'), lib(`${LL}/settings`, 'Walk Liturgy'),
      lib(`${LL}/resource/sample.psalm117.text`, 'Psalm 117 — example text'), lib(`${LL}/calendar/2026-12-29`, 'Walk Liturgy|December'),
      lib(`${LL}/screen/text/sample.psalm117.text`, 'Psalm 117'), lib(`${LL}/screen/hour/2026-12-29`, '.')
    ],
    lexicon: [
      kn(null, 'Walk Base'), kn('', 'Walk Base'), kn('/wpisy', 'entries'), kn('/dodaj', 'A single entry'), kn('/schematy', 'Walk Base'),
      kn('/do-zrobienia', 'Walk Base'), kn('/propozycje', 'proposal'), kn('/wejscia', 'Walk Base'), kn('/zaproponuj', 'Walk Base'),
      kn('/json', 'Choose a file'), kn('/tablice', 'Boards'), kn('/stare', 'Walk Base'), kn('/ustawienia', 'Walk Base'),
      kn(`/wpisy/${d.entry}`, 'Prędkość'), kn(`/dodaj/nowy/${d.kind}`, 'Kinds: Temat')
    ],
    lexicon2: [
      kn('/schematy/rodzaje', 'Temat'), kn('/schematy/dodawanie', 'Ways of adding'), kn('/schematy/wyswietlanie', 'Krajobraz wiedzy'),
      kn(`/tablice/t/${d.board}`, 'Ojcze nasz'), kn(`/tablice/z/${d.issue}`, 'Czym jest modlitwa'), kn(`/tablice/m/${d.card}`, 'To nic nie daje'),
      kn('/schemat', 'Temat'), ln(`/schemat/formularz/${d.addform}`, 'Dodawanie: Temat'), ln(`/wpisy/dodaj/${d.addform}`, 'Dodawanie: Temat'), ln(`/wpisy/nowy/${d.kind}`, 'Kinds: Temat')
    ],
    earlier: [
      ['learn', '', 'Walk Base'], ln('', 'Walk Base'), ln('/nauka', 'Walk Base'), ln('/swiat', 'Walk Base'), ln('/swiaty', 'Walk Base|world'), ln('/lekcje', 'esson|Walk Base'),
      ln('/sciezka', 'Walk Base'), ln('/grafiki', 'raphic'), ln('/karty', 'ard'), ln('/powtorki', 'Review plans'), ln('/przebiegi', 'Kto opowiada'),
      ln('/klasy', 'Walk 7a'), ln('/przeglad', 'Walk Base'), ln('/zawody', 'ontest|Competition'), ln('/odcinki', 'Która kula')
    ],
    earlier2: [
      ln('/arkusze', 'aborator'), ln('/zajecia', 'Walk Base'), ln('/sesje', 'Walk quiz|New session'), ln('/postepy', 'progress|Walk Base'), ln('/mapa', 'Walk Base'), ln('/nagrody', 'Walk Base'),
      ln(`/przebiegi/${d.flow}/graj`, 'Kto opowiada'), ln(`/sesje/${d.session}/ekran`, 'Walk quiz'), ln(`/swiat/${d.view}/wieza/${d.entry}`, 'Prędkość'),
      ['learn', 'bez-sieci', 'offline|network|device'], ['learn', `bez-sieci/${K}:${d.revision}`, '.', 'needs: a review kept on this device for offline use']
    ],
    scriptorium: [
      ['scriptorium', '', 'Walk Writing'], sc('', 'Walk Writing'), sc('/projekty', 'A short walk'), sc('/teksty', 'Sermon on the road'), sc('/wyglaszenia', 'Walk Writing'),
      sc('/rodzaje', 'ype'), sc('/reguly', 'ule'), sc('/szablony', 'emplate'), sc('/wzory', 'emplate'), sc('/json', 'What to export'), sc('/kosz', 'rash'),
      sc('/ustawienia', 'Walk Writing'), sc('/stare', 'Walk Writing'), sc('/warsztat', '.'), sc(`/warsztat/text/${d.text}`, 'Sermon on the road'),
      sc('/nowy/text', 'New|Untitled'), sc('/nowe-dzielo/book', '[Ww]ork'), sc(`/${d.text}`, 'Sermon on the road'), sc(`/${d.text}/dane`, 'Sermon on the road'),
      sc(`/${d.songbook}`, 'Walk songbook'), sc(`/${d.songbook}/dane`, 'Walk songbook'), sc(`/${d.songbook}/ekran`, 'Walk songbook', 'needs: songs in the songbook (an empty one says there is nothing to show)'), sc(`/${d.songbook}/piesn`, 'Walk songbook')
    ],
    work: [
      sc(`/${d.work}`, 'A short walk'), work('przeglad'), work('czytanie'), work('plan'), work('przebieg'), work('pojecia'), work('zrodla'), work('kontrola'),
      work('reguly'), work('szablony'), work('druk'), work('ustawienia'), work('struktura', 'A short walk'), work('tabela'), work('dane'), work('poziomy')
    ],
    sermons: [
      sermons(''), ...['droga', 'kalendarz', 'cykle', 'tematy', 'bloki', 'szukaj', 'zapis', 'pisanie', 'opis', 'porzadek', 'publikacja', 'sprawdz'].map((v) => sermons(`/${v}`, { kalendarz: 'Dziecko pokazuje kolano', tematy: 'Where is what', bloki: 'Where is what', szukaj: 'Type a word', zapis: 'A whole folder of recordings', pisanie: 'Without an outline', opis: 'Without an outline', porzadek: 'Retreats and series', publikacja: 'To give a text to others', sprawdz: 'To check' }[v] ?? 'Booklets|Series|Everything|Walk Writing')),
      sermons(`/kazanie/${d.sermon}/transkrypt/z5%2Ft3`, 'Dziecko pokazuje kolano'),
      sc(`/kazania/watek/${d.work}/walk`, 'A short walk', 'needs: a booklet with strands (another work shows nothing under the tabs)')
    ],
    cantorium: [
      ca('', 'Walk Studio|Walk session'), ca('?wszystkie', 'Walk Studio'), ca(`nowa?nuty=${L}~${d.score}~${d.scoreItem}`, 'Walking song|session'), ca(C, 'Walk session'),
      ca(`${C}/urzadzenia`, '[Dd]evice|[Mm]icrophone'), ca(`${C}/cwiczenie`, '[Pp]racti|[Ss]ing'), ca(`${C}/licencje`, '[Ll]icen'), ca(`${C}/${d.csession}`, 'Walk session'),
      ...['nagrywanie', 'rezyserka', 'edycja', 'miks'].map((m) => ca(`${C}/${d.csession}/${m}`, 'Walk session'))
    ]
  };
}

/* The addresses that are the same before and after (no `cogita/` form). */
/* a well-formed link that leads nowhere: 32 zero bytes (a link with a broken key stops the view, see the report) */
const NO_KEY = 'A'.repeat(43);

function publicRows(d, signedIn) {
  return [
    [`#/workspace/klasa/${d.klass}/${d.base}`, 'Walk 7a|[Cc]lass'],
    ['#/zawody', '[Cc]ode'],
    [`#/zawody?sesja=${d.session}&j=${NO_KEY}&k=${NO_KEY}&e=1`, '.', 'needs: a running contest and its real link'],
    ['#/razem', '[Cc]ode'],
    [`#/razem?sesja=${d.session}&j=${NO_KEY}&k=${NO_KEY}&e=1&screen=1`, '.', 'needs: a presentation being led and its real link'],
    [`#/piesn/${d.lib}/${d.recording}?glosy=a`, signedIn ? 'Walk recording' : 'Walk recording|[Ss]ign', signedIn ? undefined : 'needs: a public collection (a visitor is told it cannot be opened)']
  ];
}

/* -- the browser ----------------------------------------------------------------------------------------------------- */

let server = null, browser = null, page = null, problems = [], outside = [];
const inflight = new Map();
let quietSince = Date.now();

async function startSite() {
  try { if ((await fetch(SITE, { signal: AbortSignal.timeout(2000) })).ok) return; } catch { /* none */ }
  process.env.VITE_APP_API_ORIGIN = API;
  delete process.env.VITE_APP_API;
  const vite = await import(pathToFileURL(join(APP, 'node_modules/vite/dist/node/index.js')).href);
  process.chdir(APP);
  server = await vite.createServer({
    root: APP, configFile: join(APP, 'vite.config.ts'), cacheDir: join(SCRATCH, 'vite-cache'), logLevel: 'silent',
    /* node_modules may be a link into another worktree: its fonts must still be served. */
    server: { port: PORT, strictPort: true, hmr: false, host: 'localhost', fs: { allow: [APP, join(APP, '..'), realpathSync(join(APP, 'node_modules'))] } }
  });
  await server.listen();
  const target = server.config.server.proxy?.['/api']?.target;
  if (target === undefined || !local(target)) { await server.close(); throw new Error(`Refused: the website would talk to ${target}`); }
}

async function start({ width = 1366, height = 860, lang = 'en', theme = 'light', orbis = false } = {}) {
  const health = await fetch(`${API}/health`, { signal: AbortSignal.timeout(5000) });
  if (!health.ok) throw new Error(`The service answers ${health.status}`);
  await startSite();
  await mkdir(SHOTS, { recursive: true });
  await mkdir(RESULTS, { recursive: true });
  const { Browser } = await import(pathToFileURL(join(APP, 'mcp/cdp.mjs')).href);
  /* Every address but this computer goes to a proxy that is not there: nothing can leave. */
  process.env.RECREATIO_PREVIEW_BROWSER_ARGS = '--proxy-server=127.0.0.1:9';
  browser = await Browser.launch();
  const phone = width < 700;
  page = await browser.newPage({ width, height, mobile: phone, dark: theme === 'dark' });
  const on = (method, handler) => page.listeners.set(method, [...(page.listeners.get(method) ?? []), handler]);
  on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'assert') problems.push(`console: ${p.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300)}`); });
  on('Runtime.exceptionThrown', (p) => problems.push(`exception: ${(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text ?? '').slice(0, 1500)}`));
  on('Network.requestWillBeSent', (p) => {
    inflight.set(p.requestId, { url: p.request.url, at: Date.now() });
    if (!/^(data|blob|about):/.test(p.request.url) && !local(p.request.url)) outside.push(p.request.url);
    quietSince = Date.now();
  });
  on('Network.responseReceived', (p) => { if (p.response.status >= 400) problems.push(`http: ${p.response.status} ${p.response.url}`); });
  const done = (p) => { inflight.delete(p.requestId); quietSince = Date.now(); };
  on('Network.loadingFinished', done);
  on('Network.loadingFailed', (p) => { if (!p.canceled) problems.push(`failed: ${p.errorText} ${inflight.get(p.requestId)?.url ?? ''}`); done(p); });
  await page.send('Network.enable');
  const stored = {
    'recreatio.lang': lang,
    'recreatio.look': JSON.stringify({ mode: theme, scheme: 'sand', hue: 210, tint: 1, contrast: 'normal', text: 'md', corners: 'normal' }),
    'recreatio.orbis': orbis ? 'on' : null
  };
  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => { try {
      for (const [k, v] of Object.entries(${JSON.stringify(stored)})) { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); }
      localStorage.setItem('recreatio.lang.at', JSON.stringify({ app: Date.now() }));
    } catch {} })()`
  });
}

async function stop() {
  if (browser !== null) await browser.close();
  if (server !== null) await server.close();
}

const evaluate = (e) => page.evaluate(e, 30000);

/** Nothing asked for a moment (a request older than eight seconds is held open on purpose and not waited for). */
async function settle(quiet = 700, timeout = 20000) {
  const from = Date.now();
  quietSince = Math.max(quietSince, Date.now());
  while (Date.now() - from < timeout) {
    const pending = [...inflight.values()].filter((r) => Date.now() - r.at < 8000 && !/\/hub|negotiate|^wss?:/.test(r.url));
    if (pending.length === 0 && Date.now() - quietSince >= quiet) return;
    await sleep(100);
  }
}

async function waitFor(expression, timeout = 30000) {
  const from = Date.now();
  while (Date.now() - from < timeout) {
    try { if (await evaluate(`!!(${expression})`)) return true; } catch { /* between two documents */ }
    await sleep(150);
  }
  return false;
}

async function pointer(finder) {
  const at = await evaluate(`(() => { const e = ${finder}; if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (at === null) return false;
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await page.send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
  }
  await sleep(150);
  return true;
}

/** As somebody who follows a link: a new document at this address. */
async function fresh(hash) {
  await page.navigate('about:blank');
  inflight.clear();
  await page.navigate(`${SITE}/${hash}`);
}

async function signIn(account) {
  await fresh('#/workspace');
  if (!await waitFor(`document.querySelector('.wk-signin') || document.querySelector('.wk-app')`, 90000)) throw new Error('The website does not come up');
  if (await evaluate(`!!document.querySelector('.wk-app')`)) return;
  for (const [field, text] of [['username', account.login], ['current-password', account.password]]) {
    await pointer(`document.querySelector('input[autocomplete="${field}"]')`);
    await page.send('Input.insertText', { text });
  }
  await pointer(`document.querySelector('.wk-signin-go')`);
  if (!await waitFor(`document.querySelector('.wk-app')`, 90000)) throw new Error('Signing in failed');
  await settle(1500);
}

const KNOWN = /^http: 404 \S*\/api\/(intake\/[0-9a-f-]{36}|workspace\/area\/[0-9a-f-]{36}\/intake)$/;

/* -- one address ------------------------------------------------------------------------------------------------------ */

const LOOK = `(() => {
  const main = document.querySelector('main') ?? document.body;
  const seen = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const all = (sel) => [...document.querySelectorAll(sel)].filter(seen);
  return {
    h1: all('h1').map((e) => e.textContent.trim()).join(' / ').slice(0, 120),
    text: main.innerText.replace(/\\s+/g, ' ').trim(),
    body: (document.body.innerText + ' ' + [...document.querySelectorAll('input:not([type=password]), textarea')].filter(seen).map((e) => e.value).join(' ')).replace(/\\s+/g, ' ').trim(),
    errors: all('.wk-error').map((e) => e.textContent.trim()).join(' | ').slice(0, 300),
    loading: all('.ui-load:not(.is-leaving), [class*="ui-ph-"], [aria-busy="true"]:not(.is-leaving)').map((e) => e.className).join(' | ').slice(0, 200),
    signIn: !!document.querySelector('.wk-signin')
  };
})()`;

async function visit(hash, want, { signedIn = true, home = '' } = {}) {
  problems = []; outside = [];
  const wanted = new RegExp(want);
  let seen = null;
  try {
    await fresh(hash);
    const from = Date.now();
    while (Date.now() - from < 20000) {
      await settle(600, 8000);
      try { seen = await evaluate(LOOK); } catch { seen = null; }
      if (seen !== null && seen.loading === '' && seen.body.length > 0 && wanted.test(seen.body)) break;
      await sleep(400);
    }
    await settle(600, 5000);
    seen = await evaluate(LOOK);
  } catch (e) { return { ok: false, why: [`the walk itself: ${e.message}`], h1: '', text: '' }; }
  /* The one answer that belongs to not being signed in (yet). */
  const why = [...new Set(problems.filter((p) => !/401 .*\/api\/session|Failed to load resource.*401/.test(p)))];
  const known = why.filter((w) => KNOWN.test(w));
  why.splice(0, why.length, ...why.filter((w) => !KNOWN.test(w)));
  why.push(...outside.map((u) => `request to another computer: ${u}`));
  if (seen.errors !== '') why.push(`error on screen: ${seen.errors}`);
  if (seen.loading !== '') why.push(`still loading: ${seen.loading}`);
  if (signedIn && seen.signIn) why.push('the sign-in form');
  if (home !== '' && seen.h1 === home && hash !== '#/workspace') why.push('the start page');
  if (!wanted.test(seen.body)) why.push(`not found on the screen: /${want}/`);
  return { ok: why.length === 0, why, h1: seen.h1, text: seen.text.slice(0, 400), ends: await evaluate('location.hash'), ...(known.length > 0 ? { known } : {}) };
}

async function picture(name) {
  await writeFile(join(SHOTS, `${name.replace(/[^\w.-]+/g, '_').slice(0, 110)}.jpg`), await page.screenshot({ format: 'jpeg', quality: 45 }));
}

/* -- groups ------------------------------------------------------------------------------------------------------------ */

async function walkGroup(name, data) {
  const out = [];
  const file = join(RESULTS, `${name}.json`);
  /* Run again after an interruption: what is already there is kept (--again starts over). */
  if (existsSync(file) && !process.argv.includes('--again')) out.push(...await json(file));
  const have = new Set(out.map((r) => r.hash));
  const rows = [];
  if (name === 'public' || name === 'signedout') {
    for (const [hash, want, note] of publicRows(data.ids, name !== 'signedout')) rows.push({ hash, want, note, form: 'public' });
  } else {
    const list = groups(data.ids)[name];
    if (list === undefined) throw new Error(`Unknown group ${name}`);
    for (const [view, tail, want, note] of list) {
      const t = tail === '' ? '' : tail.startsWith('?') ? tail : `/${tail}`;
      rows.push({ hash: `#/workspace/cogita/${PARTS[view]}${t}`, want, note, form: 'new' });
      rows.push({ hash: `#/workspace/${view}${t}`, want, note, form: 'earlier' });
      /* The form without `#/workspace/` was never a part of the app: a public page of that name, which does not exist. */
      if (tail === '' || tail === data.ids.lib) rows.push({ hash: `#/${view}${t}`, want: '.', form: 'bare' });
    }
  }
  const signedIn = name !== 'signedout';
  let home = '';
  if (signedIn) {
    await signIn(data.account);
    await fresh('#/workspace');
    await waitFor(`document.querySelector('main h1')`);
    await settle(1500);
    home = (await evaluate(LOOK)).h1;
  }
  const started = Date.now();
  let left = 0;
  for (const row of rows) {
    if (have.has(row.hash)) continue;
    if (Date.now() - started > 80000) { left += 1; continue; }
    const r = await visit(row.hash, row.want, { signedIn, home: row.form === 'bare' ? '' : home });
    if (row.form === 'bare') {
      /* Expected there: the register is asked for the page and says there is none. Kept as a note, not as a fault. */
      r.why = r.why.filter((w) => !/^http: 404 .*\/api\/|^console: Failed to load resource.*404/.test(w));
      r.ok = r.why.length === 0;
      r.note = 'bare form: a public page address, not a part';
    }
    if (!r.ok || row.form !== 'earlier') await picture(`${name}-${out.length}-${row.form}`);
    out.push({ hash: row.hash, form: row.form, signedIn, ...r, ...(row.note ? { note: row.note } : {}), picture: `${name}-${out.length}-${row.form}.jpg` });
    await writeFile(file, JSON.stringify(out, null, 1));
    console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${row.hash}${r.ok ? '' : `  -> ${r.why.join(' ;; ').slice(0, 300)}`}`);
  }
  console.log(`${name}: ${out.length} done, ${left} left${left > 0 ? ' (run the group again)' : ''}`);
}

/* -- the menu and Ctrl K ------------------------------------------------------------------------------------------------ */

async function walkMenu(width, lang, theme, data) {
  const words = await json(join(APP, `src/locales/${lang}/app.json`));
  const names = { library: words.view.library, knowledge: words.view.knowledge, learn: words.view.learnEarlier, orbis: words.view.orbis, scriptorium: words.view.scriptorium, cantorium: words.view.cantorium };
  const paths = { ...PARTS, orbis: 'orbis' };
  const phone = width === 'phone';
  await start({ width: phone ? 390 : 1366, height: phone ? 844 : 860, lang, theme, orbis: true });
  await signIn(data.account);
  const out = [];
  const label = `${width} ${lang} ${theme}`;
  const asOld = (hash) => hash.replace('#/workspace/learn', '#/workspace/cogita/lexicon/earlier');
  /* a part with one studio opens it by itself, and inside a part the app writes the address in the earlier form */
  const isPart = (at, href) => { const a = asOld(at).replace(/^#\/workspace\/(?!cogita)/, '#/workspace/cogita/'); return a === href || a.startsWith(`${href}/0`); };
  for (const [view, part] of Object.entries(paths)) {
    await fresh('#/workspace');
    await waitFor(`document.querySelector('.wk-app main h1')`);
    await settle(1200);
    problems = []; outside = [];
    const href = `#/workspace/cogita/${part}`;
    const finder = phone ? `document.querySelector('.wk-phone-more a[href="${href}"]')` : `document.querySelector('[data-nav="${view}"]')`;
    if (phone) {
      await pointer(`document.querySelector('[data-phone-more]')`);
      await sleep(600);
    }
    const found = await waitFor(finder, 8000);
    const written = found ? await evaluate(`${finder}.textContent.trim()`) : '';
    if (phone && view === 'library') await picture(`menu-${label}-open`);
    if (found) await pointer(finder);
    await settle(1200);
    await waitFor(`document.querySelector('main') && !document.querySelector('.ui-load, [class*="ui-ph-"]')`, 15000);
    await settle(500);
    const at = await evaluate('location.hash');
    const text = await evaluate(`(document.querySelector('main')?.innerText ?? '').replace(/\\s+/g, ' ').slice(0, 160)`);
    const why = [...new Set(problems.filter((p) => !/401 .*\/api\/session/.test(p) && !KNOWN.test(p))), ...outside];
    if (!found) why.push('not in the menu');
    else {
      if (written !== names[view]) why.push(`menu says "${written}", not "${names[view]}"`);
      if (!isPart(at, href)) why.push(`ends at ${at}`);
      if (!text.includes(names[view])) why.push(`the screen does not say "${names[view]}": ${text.slice(0, 80)}`);
    }
    if (await evaluate('document.documentElement.scrollWidth > window.innerWidth + 1')) why.push('wider than the screen');
    out.push({ hash: `menu ${label}: ${view}`, form: 'menu', ok: why.length === 0, why, h1: written, text });
    await picture(`menu-${label}-${view}`);

    /* Ctrl K (the same palette at both widths; at phone width it is opened by the magnifier). */
    await fresh('#/workspace');
    await waitFor(`document.querySelector('.wk-app main h1')`);
    await settle(1000);
    problems = [];
    if (phone) await pointer(`[...document.querySelectorAll('.wk-bar-btn.is-phone')].find((e) => e.getClientRects().length)`);
    else for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'k', code: 'KeyK', modifiers: 2, windowsVirtualKeyCode: 75 });
    const opened = await waitFor(`document.activeElement && document.activeElement.tagName === 'INPUT'`, 8000);
    let hit = false;
    if (opened) {
      await page.send('Input.insertText', { text: names[view] });
      hit = await waitFor(`[...document.querySelectorAll('[role=option], [role=listbox] a, .wk-modal a, [role=dialog] a')].some((e) => e.textContent.includes(${JSON.stringify(names[view])}))`, 8000);
      if (hit) {
        await settle(800);
        for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
        await waitFor(`location.hash !== '#/workspace'`, 8000);
      }
    }
    const after = await evaluate('location.hash');
    const bad = [...new Set(problems.filter((p) => !/401 .*\/api\/session/.test(p) && !KNOWN.test(p)))];
    if (!opened) bad.push('the search does not open');
    else if (!hit) bad.push('no hit for the part');
    else if (!isPart(after, href)) bad.push(`Enter leads to ${after}`);
    out.push({ hash: `search ${label}: ${view}`, form: 'search', ok: bad.length === 0, why: bad, h1: names[view], text: '' });
  }
  await writeFile(join(RESULTS, `menu-${width}-${lang}-${theme}.json`), JSON.stringify(out, null, 1));
  for (const r of out) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.hash}${r.ok ? '' : `  -> ${r.why.join(' ;; ').slice(0, 250)}`}`);
}

async function report() {
  const all = [];
  for (const f of (await readdir(RESULTS)).sort()) if (f.endsWith('.json')) all.push(...(await json(join(RESULTS, f))).map((r) => ({ group: f.replace('.json', ''), ...r })));
  const gone = (r) => !r.ok && r.note?.startsWith('needs:') && r.why.every((w) => (w.startsWith('error on screen') || w.startsWith('not found') || w.startsWith('http: 404') || w.startsWith('http: 401')));
  const state = (r) => (gone(r) ? 'not reachable' : r.ok ? (r.note && r.form !== 'bare' ? 'ok (limited data)' : 'ok') : 'FAILS');
  await writeFile(join(SCRATCH, 'results.json'), JSON.stringify(all, null, 1));
  await writeFile(join(SCRATCH, 'table.txt'), all.map((r) => [state(r).padEnd(18), r.signedIn === false ? 'signed out' : '          ', r.hash, r.ok ? (r.note ?? '') : gone(r) ? r.note : r.why.join(' ;; ')].join('  ')).join('\n') + '\n');
  const count = (form) => { const some = all.filter(form); return `${some.filter((r) => r.ok).length} ok, ${some.filter((r) => !r.ok && !gone(r)).length} failing, ${some.filter(gone).length} not reachable`; };
  const known = new Map();
  for (const r of all) for (const k of r.known ?? []) { const what = k.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/, '<area>').replace(/http:\/\/[^/]+/, ''); known.set(what, (known.get(what) ?? 0) + 1); }
  for (const [what, n] of known) console.log(`known, old and caught (not counted): ${what} on ${n} rows`);
  console.log(`addresses: ${count((r) => !['menu', 'search'].includes(r.form))}; menu: ${count((r) => r.form === 'menu')}; search: ${count((r) => r.form === 'search')}`);
}

/* -- command line ------------------------------------------------------------------------------------------------------- */

const [command, ...rest] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (command === 'report') await report();
else {
  const data = await json(join(SCRATCH, 'walk-data.json'));
  try {
    if (command === 'menu') await walkMenu(rest[0], rest[1], rest[2], data);
    else {
      await start();
      for (const name of [command, ...rest]) await walkGroup(name, data);
    }
  } finally { await stop(); }
}
process.exit(0);
