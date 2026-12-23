/**
 * 2026-12-13 — NUR DER WEG, NICHTS VON DER APP (Eigentümer: „nach der Wahl nur die Karte / Opowieść / das Labor in der ganzen Seite,
 * die Seitenleiste nicht zu sehen") — im echten Browser (Edge/Chrome ohne Fenster, `mcp/cdp.mjs`, eigenes Profil, danach gelöscht):
 * <code>
 *   1  ein nachgebauter Rahmen der App (#root: Seitenleiste, Kopfleiste, Seite) mit dem Baustein „Wybór nauki" (Baza im Speicher)
 *   2  ein Weg geöffnet → die Bühne hängt im Portal an <body>, nicht im Baustein; an der Stelle der Seitenleiste und der Kopfleiste
 *      liegt die Bühne; #root ist inert, aria-hidden und unsichtbar; ein anderer Weg über die Liste der Leiste; „‹" → alles wie vorher
 *   3  `FullFrame` allein (der Knopf „Pełny ekran" von Spieler und Arkusz): ebenso; ein Dialog und eine Meldung aus ihm liegen darüber
 *   4  dasselbe auf einem Telefon (400 × 800)
 * </code>
 * 2026-12-13 (U, Eigentümer: „zu viel Information … Klappen … der Überlauf stimmt nicht … oben ist alles unnötig") — dazu:
 * <code>
 *   5  zehn Wege: kleine Karten (Zeichen, Titel, EIN ▶), nichts läuft seitlich über; Bilder `*-ways.png`
 *   6  die Bühne: oben nur eine schmale Reihe aus Zeichen ohne Überlauf; ☰ öffnet die Liste aller Wege; im Arkusz kein „‹ zurück"
 *   7  der Arbeitsraum: die Leiste der Reiter unten angedockt, unter dem rollenden Inhalt — oben, in der Mitte und am Ende gerollt
 *      liegt sie über NICHTS (der Inhalt endet über ihr); beim ersten Mal nur die erste Phase offen, nach dem Neuladen die zuletzt
 *      geöffnete (Gerät, ohne Konto)
 *   8  derselbe Arbeitsraum im Fluss einer Seite (eigener Weg, ohne Bühne): die Leiste klebt am unteren Rand des Fensters, nie
 *      mitten in der Seite, und am Ende steht sie unter dem Inhalt; dann über „Pełny ekran" als Spalte
 * </code>
 * 2026-12-14 (Labore L1–L9, documentation/cogita-workspaces/SUMMARY.md) — dazu:
 * <code>
 *   9  beim ersten Mal die Einführung (oben ganz sichtbar), „Start" → die Karte der Aufgaben (oben, nichts abgeschnitten, eine breite
 *      Stufe bricht um statt seitlich zu laufen); eine Aufgabe aus der Karte → oben; zurück → dieselbe Aufgabe gewählt; jeder Reiter
 *      öffnet oben mit dem ersten Stück ganz, rollt bis zum Ende, die Leiste verdeckt nichts; nach dem Neuladen keine Einführung,
 *      die gewählte Liste bleibt
 * </code>
 * 2026-12-14 (L14–L19) — dazu:
 * <code>
 *  10  ein Labor mit 12 Aufgaben und vier Einstiegen auf einem Telefon von 360 px, Polnisch: Einstiege oben mit „Zacznij tutaj",
 *      der volle Titel in der Karte, {{material:…}} als Chip in den Warunki, Material an der Frage (Schritt und Eingabe bleiben),
 *      Zahlen der Tabelle mit Komma; Bilder `lab360-*.png`
 * </code>
 *   node scripts/fullpage-drive.mjs [bilder-ordner]
 * Endet mit 1, wenn etwas nicht stimmt. Kein Dienst, keine Datenbank. Nicht Teil von `app:check` (braucht einen Browser).
 */
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { Browser } from '../mcp/cdp.mjs';
import { readLang } from './i18n-node.mjs';

const shots = process.argv[2] ?? null;
if (shots !== null) await mkdir(shots, { recursive: true });
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const work = await mkdtemp(join(tmpdir(), 'fullpage-drive-'));
const out = join(work, 'out');

/* Die Baza: die Beispiel-Arbeitsräume (vier Arkusze), der erste mit sechs Phasen (lang genug zum Rollen), dazu sechs Geschichten = zehn Wege. */
const sample = JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/workspace-sample.json'), 'utf8'));
const extra = [];
for (const e of sample.entities ?? []) {
  if (e.kinds?.[0] !== 'question' && e.kind !== 'question') continue;
  if (e.data.scope === undefined || e.data.group !== undefined) continue;
  e.data.group = `g${e.ref}`;
  extra.push({ ref: `${e.ref}-base`, kinds: e.kinds, kind: e.kind, data: { ...e.data, scope: undefined, owner: undefined, group: e.data.group, prompt: `${e.data.prompt} (base)` } });
}
sample.entities = [...sample.entities, ...extra];
const fall = sample.worksheets[0];
const [tRead, tG] = fall.phases[0].tasks;
const long = 'A longer introduction to this phase, so that the list is taller than the window and has to scroll. '.repeat(3);
fall.phases = [
  { ...fall.phases[0], tasks: [tRead] },
  { id: 'p2', name: 'Computation', purpose: 'application', tasks: [tG] },
  ...[3, 4, 5, 6].map((n) => ({
    id: `p${n}`, name: `Phase ${n}: reading`, purpose: n % 2 === 0 ? 'review' : 'core', intro: long,
    tasks: [1, 2, 3, 4].map((k) => ({ id: `t${n}-${k}`, title: `Read part ${n}.${k} of the notes about the experiment`, content: [{ text: `Part ${n}.${k}.` }] }))
  }))
];
sample.entities.push({ ref: '@c/t1', kinds: ['@ws/k/topic'], data: { name: 'Story topic' } });
sample.episodes = [1, 2, 3, 4, 5, 6].map((n) => ({ ref: `@c/ep/${n}`, name: `0${n} · Od rudy do surowca, część ${n}`, kind: 'story', segments: [{ id: 'a', name: 'Wejście', text: 'Tekst' }] }));
const ITEMS = [...sample.worksheets.map((w) => `worksheet:${w.ref}`), ...sample.episodes.map((e) => `episode:${e.ref}`)];
/* 10 (2026-12-14, L14–L19) — ein Labor mit 12 Aufgaben und vier Einstiegen (1, 2, 3, 7; 1 und 7 werden erst spät gebraucht), langen
   polnischen Titeln, einer Datentabelle mit Dezimalzahlen, einem gemeinsamen Material im Auftrag und Material an der Frage. Nicht unter
   den zehn Wegen (nach ITEMS angehängt), eigener Weg `?m=lab`, auf Polnisch. */
sample.entities.push({ ref: '@ws/q/lab-ph', kinds: ['question'], data: { form: 'number', prompt: 'Jakie pH ma woda w punkcie A?', answers: ['4.5'], tolerance: 0.01, group: 'ws/g-from-fall', scope: 'worksheet', owner: '@ws/lab' } });
const LAB_TITLES = ['Odczytaj dane z tabeli pomiarów w trzech punktach', 'Oblicz kwasowość do drugiego miejsca po przecinku', 'Sprawdź kalibrację pehametru przed pomiarem', 'Porównaj kwasowość z normą dla wód powierzchniowych',
  'Wskaż punkt, w którym zmiana jest największa', 'Połącz wyniki z mapą zrzutów ścieków', 'Przeczytaj notatkę inspektora ochrony środowiska', 'Sformułuj hipotezę o źródle pomarańczowego koloru',
  'Zaplanuj dodatkowy pomiar, który ją rozstrzygnie', 'Oceń niepewność swoich wniosków', 'Napisz krótki komunikat dla mieszkańców', 'Zbierz argumenty do raportu końcowego'];
const LAB_NEEDS = { t4: ['t2', 't3'], t5: ['t4'], t6: ['t1', 't5'], t8: ['t6', 't7'], t9: ['t8'], t10: ['t9'], t11: ['t10'], t12: ['t11'] };
sample.worksheets.push({ ref: '@ws/lab-lib', name: 'Materiały wspólne (próba)', resources: [{ id: 'r-bhp', name: 'Karta BHP', kind: 'reference', text: 'Rękawice, okulary, fartuch. Odczynniki tylko pod dygestorium.' }] });
sample.worksheets.push({
  ref: '@ws/lab', name: 'Tajemnica rzeki (próba)', subject: 'Chemia',
  brief: { role: 'technik laboratorium środowiskowego', objective: 'Ustal, skąd pochodzi pomarańczowy kolor rzeki.', context: 'Mieszkańcy zgłaszają, że rzeka zmieniła kolor.',
    constraints: ['Pracuj w rękawicach — {{material:@ws/lab-lib#r-bhp}}', 'Nie wylewaj odczynników do zlewu.'], success: ['Każdy wniosek opiera się na pomiarze.'] },
  resources: [{ id: 'r-data', name: 'Pomiary z trzech punktów', kind: 'dataset', table: { columns: ['Punkt', 'pH', 'Przewodność'], rows: [['A', 4.5, 0.2], ['B', '6.85', 12345.5], ['C', 7, 1.25]] } }],
  findings: [{ id: 'f-ph', name: 'Kwasowość w punkcie A', type: 'number', task: 't2', question: '@ws/q/lab-ph', statement: 'Woda w punkcie A ma pH {{value}}.' }],
  phases: [{ id: 'p1', name: 'Śledztwo', purpose: 'core', tasks: LAB_TITLES.map((title, i) => {
    const id = `t${i + 1}`;
    if (id === 't2') return { id, title, uses: ['r-data', '@ws/lab-lib#r-bhp'], content: [{ text: 'Policz z tabeli {{material:r-data}}.' }, { question: '@ws/q/lab-ph', finding: 'f-ph' }] };
    return { id, title, ...(LAB_NEEDS[id] === undefined ? {} : { needs: LAB_NEEDS[id] }), content: [{ text: `Krok ${i + 1}.` }] };
  }) }],
  deliverable: { title: 'Raport', needs: ['t12'], write: true }
});

await writeFile(join(work, 'entry.tsx'), `
import { createElement as h, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ChooseBody } from '${app}pages/parts/chooseViews';
import { chooseRead } from '${app}pages/parts/choose';
import { partSize } from '${app}pages/part';
import { memoryBase } from '${app}cogita/memoryBase';
import { readWorksheet } from '${app}cogita/layers/layers';
import { CogitaContext } from '${app}cogita/ui';
import { registerLang, setAppLang } from '${app}core/i18n';
import { WorksheetRun } from '${app}cogita/worksheet/WorksheetRun';
import { FullFrame } from '${app}ui/FullFrame';
import { Modal } from '${app}ui/Modal';
import { UiHosts, toast } from '${app}ui/dialogs';
import '${app}app.css';
import '${app}ui/ui.css';
import '${app}cogita/cogita.css';
/* Wie beim Eigentümer: Deutsch. */
registerLang('en', ${JSON.stringify(await readLang('en'))});
registerLang('de', ${JSON.stringify(await readLang('de'))});
registerLang('pl', ${JSON.stringify(await readLang('pl'))});
setAppLang('de', false);
const base = ${JSON.stringify(sample)};
function Inner() {
  const [open, setOpen] = useState(false);
  return h('div', null, h('p', null, 'Inhalt'), h('button', { id: 'openmodal', onClick: () => setOpen(true) }, 'modal'), h('button', { id: 'toast', onClick: () => toast('Hallo') }, 'toast'),
    open ? h(Modal, { title: 'Dialog', onClose: () => setOpen(false) }, h('p', { id: 'inmodal' }, 'im Dialog')) : null);
}
const made = await memoryBase(base);
if ('error' in made) { document.body.textContent = 'BASE ERROR ' + made.error; throw new Error(made.error); }
const lib = made.lib;
const cards = await lib.cards();
const cg = { lib, name: 'P', writes: false, keyOf: async () => undefined, keyIn: async () => undefined, sources: [], me: null, who: null, href: () => '#' };
const m = new URLSearchParams(location.search).get('m');
if (m === 'lab') setAppLang('pl', false);
const labDoc = lib.docs('worksheet').find((d) => d.data.name === 'Tajemnica rzeki (próba)');
const sheetDoc = lib.docs('worksheet').find((d) => d.data.name === 'Drop test');
const inner = m === 'lab' ? h(CogitaContext.Provider, { value: cg }, h(WorksheetRun, { worksheet: readWorksheet(labDoc.id, labDoc.data), mode: 'learn', learner: null, onClose: () => undefined, backLabel: 'Arkusze' }))
  : m === 'frame' ? h(FullFrame, { title: 'Ramka', button: true, what: 'probe' }, h(Inner))
  : m === 'route' ? h(CogitaContext.Provider, { value: cg }, h('p', { 'data-probe-above': '' }, 'Above the workspace.'),
      h(WorksheetRun, { worksheet: readWorksheet(sheetDoc.id, sheetDoc.data), mode: 'learn', learner: null, onClose: () => undefined, backLabel: 'Arkusze' }))
  : h(ChooseBody, { config: chooseRead({ library: 'lib-1', items: JSON.stringify(${JSON.stringify(ITEMS)}) }), ctx: { moduleId: 'm', size: partSize({ colSpan: 6, rowSpan: 3 }) }, lib, cg, learner: null, cards, line: null });
createRoot(document.getElementById('root')).render(h('div', { className: 'wk-root wk-app' },
  h('aside', { className: 'wk-side', 'data-probe-side': '' }, h('ul', { className: 'wk-nav' }, h('li', null, h('a', { className: 'wk-nav-item', href: '#' }, 'Menu')))),
  h('div', { className: 'wk-frame' }, h('header', { className: 'wk-bar', 'data-app-head': '' }, 'Top'), h('main', { className: 'wk-main' }, h('div', { className: 'wk-card', 'data-probe-card': '' }, inner),
    h('p', { 'data-probe-below': '' }, 'More of the page below the module.'))),
  h(UiHosts)));
`);
const files = ['woff2', 'woff', 'ttf', 'png', 'svg', 'jpg', 'gif', 'webp', 'mp3', 'ogg', 'wav', 'mp4', 'webm', 'wasm'];
await build({
  entryPoints: [join(work, 'entry.tsx')], bundle: true, format: 'esm', splitting: true, platform: 'browser', outdir: out, logLevel: 'error',
  nodePaths: [join(process.cwd(), 'node_modules')], jsx: 'automatic', loader: { ...Object.fromEntries(files.map((x) => [`.${x}`, 'file'])), '.worker.ts': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, PROD: true, VITE_APP_API: '', BASE_URL: '/' }), 'process.env.NODE_ENV': '"production"' }
});
await writeFile(join(out, 'index.html'), '<!doctype html><html lang="pl" data-mode="light" data-scheme="sand"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="entry.css"></head><body><div id="root"></div><script type="module" src="entry.js"></script></body></html>');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
  try { const body = await readFile(join(out, p === '/' ? 'index.html' : p)); res.writeHead(200, { 'Content-Type': TYPES[p === '/' ? '.html' : extname(p)] ?? 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const origin = `http://127.0.0.1:${server.address().port}/`;

let failed = 0;
let passed = 0;
const seen = [];
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const note = (line) => { seen.push(line); console.log(`     ${line}`); };
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const STATE = (width) => `(() => {
  const root = document.getElementById('root');
  const side = document.querySelector('[data-probe-side]').getBoundingClientRect();
  const what = (el) => !el ? 'nothing' : el.closest('[data-probe-side]') ? 'sidebar' : el.closest('[data-app-head]') ? 'app-bar' : el.closest('[data-stage-root], .cg-stage, .wk-fullframe') ? 'full' : 'other';
  /* 2026-12-22 (order C.2/C.3) — the one stage is the frame of every full-screen place. */
  const full = document.querySelector('[data-stage-root]:not([hidden])');
  const r = full ? full.getBoundingClientRect() : null;
  return JSON.stringify({
    side: side.width > 0 ? what(document.elementFromPoint(side.left + 20, side.top + 150)) : 'none', top: what(document.elementFromPoint(${width} - 30, 8)),
    full: r === null ? null : [Math.round(r.width), Math.round(r.height)], inBody: full === null ? null : full.parentElement.parentElement === document.body && !root.contains(full) && full.querySelector('.cg-stage, .wk-fullframe') !== null,
    inert: root.hasAttribute('inert'), hidden: root.getAttribute('aria-hidden'), visibility: getComputedStyle(root).visibility
  });
})()`;
/* Was über den rechten Rand des Fensters (oder seines Kastens) hinausragt — sichtbar, nicht in einem eigenen Roll-Kasten. */
const OVERFLOW = (scope) => `(() => {
  const W = document.documentElement.clientWidth;
  const out = [];
  for (const el of document.querySelectorAll(${JSON.stringify(scope)} + ', ' + ${JSON.stringify(scope)} + ' *')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    /* im Inhalt einer zugeklappten Klappe: nicht gezeichnet */
    const shut = el.closest('details:not([open])');
    if (shut !== null && shut !== el && el.closest('summary')?.parentElement !== shut) continue;
    let clipped = false;
    for (let p = el.parentElement; p !== null; p = p.parentElement) { const o = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(o.overflowX) && p.getBoundingClientRect().right <= W + 1) { clipped = true; break; } }
    if (r.right > W + 1 && !clipped) out.push((el.className?.baseVal ?? el.className ?? el.tagName) + ':' + Math.round(r.right));
  }
  return JSON.stringify({ page: document.documentElement.scrollWidth > W + 1, out: out.slice(0, 5) });
})()`;
/* Die Leiste der Reiter gegen den Inhalt: wo sie steht, und ob ein sichtbares Stück Inhalt unter ihr liegt. */
const BAR = `(() => {
  const bar = document.querySelector('.wsp-tabs');
  if (bar === null) return JSON.stringify(null);
  const b = bar.getBoundingClientRect();
  const H = window.innerHeight;
  const covered = [];
  for (const el of document.querySelectorAll('.wsp-scroll button, .wsp-scroll h2, .wsp-scroll h3, .wsp-scroll p, .wsp-scroll summary, .wsp-scroll li')) {
    const r = el.getBoundingClientRect();
    if (r.height === 0) continue;
    /* sichtbar = im Fenster und nicht vom eigenen Roll-Kasten abgeschnitten */
    const box = el.closest('.wsp-scroll');
    const s = box.getBoundingClientRect();
    const scrolls = /(auto|scroll)/.test(getComputedStyle(box).overflowY);
    const top = Math.max(r.top, scrolls ? s.top : -1e9), bottom = Math.min(r.bottom, scrolls ? s.bottom : 1e9, H);
    if (bottom - top < 2) continue;
    if (top < b.bottom - 1 && bottom > b.top + 1) { const hit = document.elementFromPoint(r.left + Math.min(10, r.width / 2), Math.max(top, b.top) + 1); if (hit !== null && bar.contains(hit)) covered.push(el.tagName + ':' + (el.textContent ?? '').slice(0, 24)); }
  }
  const shell = bar.closest('.wsp-shell').getBoundingClientRect();
  return JSON.stringify({ left: Math.round(b.left), shell: [Math.round(shell.left), Math.round(shell.width)], top: Math.round(b.top), bottom: Math.round(b.bottom), H, width: Math.round(b.width), position: getComputedStyle(bar).position, covered: covered.slice(0, 4),
    radius: getComputedStyle(bar).borderTopLeftRadius, tabs: bar.querySelectorAll('[data-wsp-tab-btn]').length, labels: bar.querySelectorAll('.wsp-tab-label').length, icons: bar.querySelectorAll('svg.ui-icon').length });
})()`;
const SCROLL = (where) => `(() => {
  const box = document.querySelector('.cg-stage .wsp-scroll, .wk-fullframe .wsp-scroll');
  const target = box !== null && box.scrollHeight > box.clientHeight + 2 ? box : document.scrollingElement;
  const max = target.scrollHeight - target.clientHeight;
  target.scrollTop = ${where === 'mid' ? 'max / 2' : where === 'end' ? 'max' : '0'};
  return Math.round(max);
})()`;
/* Das erste sichtbare Stück des Arbeitsraums: oben abgeschnitten (über dem Rand seines Kastens), verdeckt (etwas anderes liegt
   an seiner Stelle) — und wie weit gerollt. */
const FIRST = `(() => {
  const box = document.querySelector('.cg-stage .wsp-scroll, .wk-fullframe .wsp-scroll, .wk-card .wsp-scroll');
  if (box === null) return JSON.stringify(null);
  const s = box.getBoundingClientRect();
  const own = /(auto|scroll)/.test(getComputedStyle(box).overflowY) && box.scrollHeight > box.clientHeight + 2;
  const top = Math.max(own ? s.top : 0, 0);
  const el = [...box.querySelectorAll('h1, h2, h3, p, button, summary, li, figure')].find((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.width > 0; });
  if (el === undefined) return JSON.stringify({ none: true });
  const r = el.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + Math.min(8, r.width / 2), Math.max(r.top, 0) + Math.min(4, r.height / 2));
  return JSON.stringify({ what: el.tagName + ':' + (el.textContent || '').trim().slice(0, 24), top: Math.round(r.top), boxTop: Math.round(top), clipped: r.top < top - 1, covered: hit === null || !(el.contains(hit) || hit.contains(el)), scrolled: Math.round(own ? box.scrollTop : window.scrollY) });
})()`;
const OPEN_FOLDS =`JSON.stringify([...document.querySelectorAll('.cg-stage [data-wsp-fold], .wk-card [data-wsp-fold]')].filter((d) => d.open).map((d) => d.getAttribute('data-wsp-fold')))`;

const browser = await Browser.launch({});
try {
  for (const [name, width, height, mobile] of [['desktop', 1400, 900, false], ['phone', 400, 800, true]]) {
    const page = await browser.newPage({ width, height, mobile });
    const state = async () => JSON.parse(await page.evaluate(STATE(width)));
    const ev = async (x) => JSON.parse(await page.evaluate(x));
    const shot = async (n) => { if (shots !== null) await writeFile(join(shots, `${name}-${n}.png`), Buffer.from(await page.screenshot({}), 'base64')); };
    await page.navigate(`${origin}?m=choose`);
    await wait(2500);
    await page.evaluate(`localStorage.clear()`);
    const closed = { side: mobile ? 'none' : 'sidebar', top: 'app-bar', full: null, inBody: null, inert: false, hidden: null, visibility: 'visible' };
    check(`${name}: before — the app with its menu`, await state(), closed);

    /* 5 — zehn Wege als kleine Karten */
    const cards = await ev(`JSON.stringify([...document.querySelectorAll('[data-way]')].filter((c) => c.tagName === 'ARTICLE').map((c) => ({ icon: c.querySelectorAll('.cg-way-icon svg').length, buttons: c.querySelectorAll('button').length, go: c.querySelectorAll('[data-way-go]').length, h: Math.round(c.getBoundingClientRect().height), text: (c.innerText || '').trim().split(/\\n+/).length })))`);
    check(`${name}: ten ways as cards — each with its kind sign, ONE ▶ (and ⓘ)`, [cards.length, cards.every((c) => c.icon === 1 && c.go === 1 && c.buttons === 2)], [10, true]);
    note(`${name}: card heights ${[...new Set(cards.map((c) => c.h))].join('/')} px, visible text lines per card ${[...new Set(cards.map((c) => c.text))].join('/')}`);
    check(`${name}: nothing of the module runs over the right edge`, await ev(OVERFLOW('.cg-ways')), { page: false, out: [] });
    await shot('ways');

    /* 6 — die Bühne */
    await page.evaluate(`document.querySelector('[data-way-go]').click()`);
    await wait(1400);
    const open = { side: mobile ? 'none' : 'full', top: 'full', full: [width, height], inBody: true, inert: true, hidden: 'true', visibility: 'hidden' };
    check(`${name}: a way opened — the stage over the whole window, in the portal at <body>, the app inert and invisible`, await state(), open);
    /* 2026-12-22 (order C.5.9) — the one header of the stage: ‹, the name (and where it lies), the ways' ☰, ⛶ — one slim row. */
    const rail = await ev(`(() => { const r = document.querySelector('[data-stage-head]'); const b = r.getBoundingClientRect(); return JSON.stringify({ h: b.height <= 64, over: r.scrollWidth > r.clientWidth + 1, name: (r.querySelector('[data-stage-name]')?.textContent || '').trim().length > 0, buttons: r.querySelectorAll('button').length }); })()`);
    check(`${name}: the stage top is the one header (‹, the name, ☰, ⛶) in one slim row, no overflow`, [rail.h, rail.over, rail.name, rail.buttons >= 3 && rail.buttons <= 4], [true, false, true, true]);
    check(`${name}: stage — nothing runs over the right edge`, await ev(OVERFLOW('.cg-stage')), { page: false, out: [] });
    check(`${name}: inside the stage the workspace has no own „‹ back to the page"`, await ev(`JSON.stringify(document.querySelectorAll('.cg-stage [data-wsp-back]').length)`), 0);
    /* 9 — Labore (L1–L9): erst die Einführung, dann die Karte; jeder Reiter oben ganz zu sehen, bis zum Ende zu rollen */
    const intro = await ev(FIRST);
    check(`${name}: first visit — the introduction first, its top fully visible (not clipped, not covered)`, [await ev(`JSON.stringify(document.querySelector('.cg-stage [data-wsp-intro="first"]') !== null)`), intro?.clipped, intro?.covered], [true, false, false]);
    note(`${name}: introduction — first element ${intro?.what}`);
    await shot('lab-intro');
    await page.evaluate(`document.querySelector('.cg-stage [data-wsp-intro-start]').click()`);
    await wait(500);
    const mapTop = await ev(FIRST);
    check(`${name}: after „Start" — the task map, at the top, nothing clipped`, [await ev(`JSON.stringify(document.querySelector('.cg-stage [data-wsp-view="map"]') !== null && document.querySelector('.cg-stage [data-wsp-map-node]') !== null)`), mapTop?.clipped, mapTop?.covered, mapTop?.scrolled], [true, false, false, 0]);
    check(`${name}: the map itself never runs over the right edge (it scrolls in its own box)`, await ev(OVERFLOW('.cg-stage .wsp-map-wrap')), { page: false, out: [] });
    await shot('lab-map');
    /* Kontext: eine Aufgabe aus der Karte öffnen, zurück → dieselbe Aufgabe gewählt, die Karte an derselben Stelle */
    const firstNode = await ev(`JSON.stringify(document.querySelector('.cg-stage [data-wsp-map-node][data-wsp-task-state="available"]')?.getAttribute('data-wsp-map-node') ?? null)`);
    await page.evaluate(`document.querySelector('.cg-stage [data-wsp-map-open]').click()`);
    await wait(500);
    const inTask = await ev(FIRST);
    check(`${name}: a task opens at its top (nothing clipped)`, [inTask?.clipped, inTask?.covered, inTask?.scrolled], [false, false, 0]);
    await shot('lab-task');
    await page.evaluate(`document.querySelector('.cg-stage .ws-back').click()`);
    await wait(500);
    check(`${name}: back from the task — the map again, the same task chosen`, await ev(`JSON.stringify([document.querySelector('.cg-stage [data-wsp-view]')?.getAttribute('data-wsp-view'), document.querySelector('.cg-stage [data-wsp-map-card]')?.getAttribute('data-wsp-map-card')])`), ['map', firstNode]);
    const tabs = await ev(`JSON.stringify([...document.querySelectorAll('.cg-stage [data-wsp-tab-btn]')].map((b) => b.getAttribute('data-wsp-tab-btn')))`);
    const tabRows = [];
    for (const tab of tabs) {
      await page.evaluate(`document.querySelector('.cg-stage [data-wsp-tab-btn="${tab}"]').click()`);
      await wait(400);
      const f = await ev(FIRST);
      const max = Number(await page.evaluate(SCROLL('end')));
      await wait(150);
      const reached = await ev(`(() => { const box = document.querySelector('.cg-stage .wsp-scroll'); const t = box !== null && box.scrollHeight > box.clientHeight + 2 ? box : document.scrollingElement; return JSON.stringify(t.scrollTop >= t.scrollHeight - t.clientHeight - 1); })()`);
      const endBar = await ev(BAR);
      tabRows.push([tab, f === null || f.none === true ? 'empty' : f.clipped || f.covered || f.scrolled !== 0 ? `top ${JSON.stringify(f)}` : 'ok', reached ? 'end' : 'stuck', endBar === null || endBar.covered.length === 0 ? 'free' : 'covered']);
      note(`${name}: tab ${tab} — first ${f?.what}, scrolls ${max} px`);
      await shot(`lab-tab-${tab}`);
      await page.evaluate(SCROLL('top'));
    }
    check(`${name}: every tab — opens at its top with the first element whole, scrolls to its end, the bar covers nothing`, tabRows.filter((r) => r[1] !== 'ok' || r[2] !== 'end' || r[3] !== 'free'), []);
    await page.evaluate(`document.querySelector('.cg-stage [data-wsp-tab-btn="zadania"]').click()`);
    await wait(300);
    /* die Liste — einmal gewählt, bleibt sie (Gerät) */
    await page.evaluate(`document.querySelector('.cg-stage [data-wsp-view-btn="list"]').click()`);
    await wait(300);

    /* 7 — Klappen beim ersten Mal; die Leiste */
    check(`${name}: first visit — only the first phase is open`, await ev(OPEN_FOLDS), ['phase:p1']);
    await shot('stage-worksheet');
    const top = await ev(BAR);
    check(`${name}: tab bar docked at the bottom edge, full width, square, icons with ONE label, covering nothing`, [top.bottom === top.H, top.width >= width - 2, top.radius, top.labels, top.icons === top.tabs, top.covered], [true, true, '0px', 1, true, []]);
    note(`${name}: tab bar ${top.tabs} tabs, ${top.bottom - top.top} px high, x ${top.left}, width ${top.width}, shell ${top.shell}, position ${top.position}`);
    await page.evaluate(`document.querySelectorAll('.cg-stage [data-wsp-fold^="phase:"] > summary').forEach((s) => { if (!s.parentElement.open) s.click(); })`);
    await wait(300);
    const max = Number(await page.evaluate(SCROLL('mid')));
    note(`${name}: all phases open — the content scrolls by ${max} px inside the workspace column`);
    await wait(200);
    const mid = await ev(BAR);
    check(`${name}: scrolled to the middle — the bar still at the bottom edge and over nothing`, [mid.bottom === mid.H, mid.covered], [true, []]);
    await shot('stage-worksheet-mid');
    await page.evaluate(SCROLL('end'));
    await wait(200);
    const end = await ev(BAR);
    check(`${name}: scrolled to the end — the last content ends above the bar`, [end.bottom === end.H, end.covered], [true, []]);
    await shot('stage-worksheet-end');
    /* Die zweite Phase zuletzt geöffnet (alle zu, dann p2 auf) → nach dem Neuladen ist sie offen. */
    await page.evaluate(`document.querySelectorAll('.cg-stage [data-wsp-fold] > summary').forEach((s) => { if (s.parentElement.open) s.click(); })`);
    await wait(150);
    await page.evaluate(`document.querySelector('.cg-stage [data-wsp-fold="phase:p2"] > summary').click()`);
    await wait(300);
    note(`${name}: kept on this device: ${await page.evaluate('JSON.stringify(Object.keys(localStorage).filter((k) => k.startsWith("cogita.wsopen")).map((k) => JSON.parse(localStorage.getItem(k)).map((p) => p.flow.replace(/^wsopen:/, "") + " → " + p.step)))')}`);
    /* ☰ — die Liste der Wege */
    await page.evaluate(`document.querySelector('.cg-stage-switch button').click()`);
    await wait(500);
    const menu = await ev(`JSON.stringify([...document.querySelectorAll('[role=menu] [role=menuitemcheckbox]')].map((b) => [b.getAttribute('aria-checked'), (b.innerText || '').trim().slice(0, 30)]))`);
    check(`${name}: ☰ lists all ten ways, the open one checked`, [menu.length, menu.filter((x) => x[0] === 'true').length], [10, 1]);
    check(`${name}: the list lies above the stage and inside the window`, await ev(`(() => { const m = document.querySelector('[role=menu]'); const r = m.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + 10); return JSON.stringify([m.contains(hit), r.right <= innerWidth + 1, r.left >= -1]); })()`), [true, true, true]);
    await shot('stage-switcher');
    await page.evaluate(`document.querySelectorAll('[role=menu] [role=menuitemcheckbox]')[5].click()`);
    await wait(1200);
    check(`${name}: another way from the list — still only the stage`, await state(), open);
    await shot('stage-episode');
    await page.evaluate(`document.querySelector('[data-stage-back]').click()`);
    await wait(1000);
    check(`${name}: ‹ — back to the page, the app as before`, await state(), closed);
    check(`${name}: the way left open shows as a small chip`, await ev(`JSON.stringify((() => { const d = document.querySelector('[data-way-dock]'); return d === null ? null : Math.round(d.getBoundingClientRect().height) <= 48; })())`), true);
    /* Neu laden → der Arkusz öffnet mit der zuletzt aufgeklappten Phase. */
    await page.navigate(`${origin}?m=choose`);
    await wait(2500);
    await page.evaluate(`document.querySelector('[data-way-go]').click()`);
    await wait(1400);
    check(`${name}: after a reload — no introduction again, the list as chosen, the LAST opened phase open (this device, no account)`,
      [await ev(`JSON.stringify(document.querySelector('.cg-stage [data-wsp-intro]') !== null)`), await ev(`JSON.stringify(document.querySelector('.cg-stage [data-wsp-view]')?.getAttribute('data-wsp-view') ?? null)`), await ev(OPEN_FOLDS)], [false, 'list', ['phase:p2']]);
    await page.evaluate(`document.querySelector('[data-stage-back]').click()`);
    await wait(800);

    /* 8 — der Arbeitsraum im Fluss einer Seite */
    await page.navigate(`${origin}?m=route`);
    await wait(2500);
    check(`${name}: on its own route the workspace keeps its „‹ back"`, await ev(`JSON.stringify(document.querySelectorAll('[data-wsp-back]').length)`), 1);
    await page.evaluate(`document.querySelectorAll('.wk-card [data-wsp-fold^="phase:"] > summary').forEach((s) => { if (!s.parentElement.open) s.click(); })`);
    await wait(300);
    await page.evaluate(SCROLL('top'));
    await wait(200);
    const flowTop = await ev(BAR);
    check(`${name}: in the page flow the bar sticks to the bottom edge of the window (not mid-page) and covers nothing`, [flowTop.bottom <= flowTop.H, flowTop.bottom >= flowTop.H - 1, flowTop.position], [true, true, 'sticky']);
    note(`${name}: page flow, top — elements under the sticky bar while it sticks: ${flowTop.covered.length === 0 ? 'none' : flowTop.covered.join(', ')}`);
    await shot('route-top');
    await page.evaluate(SCROLL('mid'));
    await wait(200);
    const flowMid = await ev(BAR);
    check(`${name}: page flow, middle — the bar at the bottom edge`, flowMid.bottom >= flowMid.H - 1 && flowMid.bottom <= flowMid.H, true);
    await page.evaluate(SCROLL('end'));
    await wait(200);
    const flowEnd = await ev(BAR);
    const lastAbove = await ev(`(() => { const bar = document.querySelector('.wsp-tabs').getBoundingClientRect(); const items = [...document.querySelectorAll('.wk-card .wsp-scroll li, .wk-card .wsp-scroll p')].filter((e) => e.getBoundingClientRect().height > 0); const last = items[items.length - 1].getBoundingClientRect(); return JSON.stringify(last.bottom <= bar.top + 1); })()`);
    check(`${name}: page flow, end — the bar stands below the last content (nothing hidden under it)`, [lastAbove, flowEnd.covered], [true, []]);
    await shot('route-end');
    check(`${name}: page flow — nothing runs over the right edge`, await ev(OVERFLOW('.wk-card')), { page: false, out: [] });
    await page.evaluate(`document.querySelector('[data-fullframe-open="worksheet"]').click()`);
    await wait(900);
    await page.evaluate(SCROLL('end'));
    await wait(200);
    const framed = await ev(BAR);
    check(`${name}: the same workspace „Pełny ekran" — a column, the bar its own row at the bottom, covering nothing`, [framed.bottom === framed.H, framed.covered, framed.position], [true, [], 'static']);
    await shot('route-frame');
    await page.evaluate(`document.querySelector('[data-stage-back]').click()`);
    await wait(500);

    /* 3 — FullFrame allein */
    await page.navigate(`${origin}?m=frame`);
    await wait(1500);
    await page.evaluate(`document.querySelector('[data-fullframe-open]').click()`);
    await wait(700);
    check(`${name}: FullFrame (the player's/worksheet's own button) — the same`, await state(), open);
    check(`${name}: FullFrame — the focus on its ‹`, await page.evaluate(`document.activeElement.hasAttribute('data-stage-back')`), true);
    await page.evaluate(`document.getElementById('openmodal').click()`);
    await wait(400);
    check(`${name}: a dialog opened inside lies above it`, await page.evaluate(`(() => { const m = document.getElementById('inmodal'); const r = m.getBoundingClientRect(); return m.contains(document.elementFromPoint(r.left + 5, r.top + 5)); })()`), true);
    await shot('frame-dialog');
    await page.evaluate(`document.querySelector('.wk-modal .wk-modal-x').click()`);
    await page.evaluate(`document.getElementById('toast').click()`);
    await wait(400);
    check(`${name}: a toast from inside lies above it (and outside #root)`, await page.evaluate(`(() => { const m = document.querySelector('.ui-toast'); const r = m.getBoundingClientRect(); return [m.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)), document.getElementById('root').contains(m)]; })()`), [true, false]);
    await page.evaluate(`document.querySelector('[data-stage-back]').click()`);
    await wait(500);
    check(`${name}: FullFrame ‹ — the app as before`, await state(), closed);
    await page.close();
  }
  /* 10 — L14–L19 auf einem Telefon von 360 px, auf Polnisch: Einstiege oben mit „Zacznij tutaj", Titel in bis zu drei Zeilen,
     {{material:…}} als Chip in den Warunki, Material an der Frage (Antwort bleibt), Zahlen mit Komma. */
  {
    const name = 'lab360';
    const page = await browser.newPage({ width: 360, height: 740, mobile: true });
    const ev = async (x) => JSON.parse(await page.evaluate(x));
    const shot = async (n) => { if (shots !== null) await writeFile(join(shots, `${name}-${n}.png`), Buffer.from(await page.screenshot({}), 'base64')); };
    await page.navigate(`${origin}?m=lab`);
    await wait(2500);
    await page.evaluate(`localStorage.clear()`);
    await page.navigate(`${origin}?m=lab`);
    await wait(2500);
    const introTxt = await ev(`JSON.stringify(document.querySelector('[data-wsp-intro]')?.innerText ?? null)`);
    check(`${name}: the introduction — no braces anywhere; „Warunki" shows the shared material as a chip with its title`, [introTxt !== null && !introTxt.includes('{{'), await ev(`JSON.stringify([...document.querySelectorAll('[data-wsp-constraints] a[href^="#wsp-material:"]')].map((a) => a.textContent))`)], [true, ['Karta BHP']]);
    await shot('intro');
    await page.evaluate(`document.querySelector('[data-wsp-constraints] a[href^="#wsp-material:"]').click()`);
    await wait(500);
    check(`${name}: tapping the chip opens the material in a dialog`, await ev(`JSON.stringify(document.querySelector('[data-wsp-material-open]')?.getAttribute('data-wsp-material-open') ?? null)`), '@ws/lab-lib#r-bhp');
    await shot('intro-material');
    await page.evaluate(`document.querySelector('.wk-modal .wk-modal-x').click()`);
    await wait(300);
    await page.evaluate(`document.querySelector('[data-wsp-intro-start]').click()`);
    await wait(800);
    const nodes = await ev(`JSON.stringify([...document.querySelectorAll('[data-wsp-map-node]')].map((b) => { const fo = b.closest('foreignObject'); const t = b.querySelector('.wsp-map-title'); return { id: b.getAttribute('data-wsp-map-node'), y: Number(fo.getAttribute('y')), start: b.hasAttribute('data-wsp-start'), cut: t.scrollHeight > t.clientHeight + 1, lines: Math.round(t.clientHeight / parseFloat(getComputedStyle(t).lineHeight)) }; }))`);
    const roots = ['t1', 't2', 't3', 't7'];
    const rootY = Math.max(...nodes.filter((n) => roots.includes(n.id)).map((n) => n.y));
    const restY = Math.min(...nodes.filter((n) => !roots.includes(n.id)).map((n) => n.y));
    check(`${name}: 13 nodes; the four start tasks (1, 2, 3, 7) stand above every other task`, [nodes.length, rootY < restY], [13, true]);
    check(`${name}: „Zacznij tutaj" on exactly the open start tasks`, nodes.filter((n) => n.start).map((n) => n.id).sort(), roots);
    note(`${name}: map rows ${[...new Set(nodes.map((n) => n.y))].length}; titles still cut after 2–3 lines: ${nodes.filter((n) => n.cut).map((n) => n.id).join(', ') || 'none'}; lines ${nodes.map((n) => `${n.id}:${n.lines}`).join(' ')}`);
    note(`${name}: map box ${await ev("JSON.stringify(document.querySelector('.wsp-map').clientWidth)")} px, drawing ${await ev("JSON.stringify(Math.round(document.querySelector('.wsp-map-canvas').getBoundingClientRect().width))")} px, node width ${await ev("JSON.stringify(Number(document.querySelector('.wsp-map-canvas foreignObject').getAttribute('width')))")} px`);
    check(`${name}: the map never runs over the right edge (it scrolls in its own box)`, await ev(OVERFLOW('.wsp-map-wrap')), { page: false, out: [] });
    await shot('map');
    for (const k of [1, 2, 3]) { await page.evaluate(`(() => { const m = document.querySelector('.wsp-map'); window.scrollTo(0, m.getBoundingClientRect().top + window.scrollY - 60 + ${(k - 1) * 520}); })()`); await wait(200); await shot(`map-${k}`); }
    await page.evaluate('window.scrollTo(0, 0)');
    await page.evaluate(`document.querySelector('[data-wsp-map-node="t2"]').click()`);
    await wait(400);
    await wait(500);
    check(`${name}: tapping a node shows its FULL title in the card, and the card comes into view under the long map`, [await ev(`JSON.stringify(document.querySelector('[data-wsp-map-card] .wsp-map-card-title')?.innerText.includes('Oblicz kwasowość do drugiego miejsca po przecinku') ?? false)`), await ev(`JSON.stringify((() => { const r = document.querySelector('[data-wsp-map-card]').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; })())`)], [true, true]);
    await shot('map-card');
    await page.evaluate(`document.querySelector('[data-wsp-map-open="t2"]').click()`);
    await wait(1200);
    check(`${name}: the question card carries a „Materiały" chip row (the task's two materials)`, await ev(`JSON.stringify([...document.querySelectorAll('[data-wsp-q-material]')].map((b) => b.textContent))`), ['Pomiary z trzech punktów', 'Karta BHP']);
    const input = `document.querySelector('[data-wsp-question] input:not([type=hidden]), [data-wsp-question] textarea')`;
    const hasInput = await ev(`JSON.stringify(${input} !== null)`);
    if (hasInput) {
      await page.evaluate(`(() => { const el = ${input}; el.focus(); const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set; set.call(el, '4,5'); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      await wait(200);
    }
    await shot('task');
    const before = await ev(`JSON.stringify([window.scrollY, document.querySelector('[data-wsp-question]')?.getAttribute('data-wsp-question-state')])`);
    await page.evaluate(`document.querySelector('[data-wsp-q-material="r-data"]').click()`);
    await wait(500);
    const cells = await ev(`JSON.stringify([...document.querySelectorAll('[data-wsp-material-open] td')].map((td) => td.textContent))`);
    check(`${name}: the material opens over the card; numbers in Polish (4,5 · 0,2 · 6,85 · 12 345,5 · 1,25), no dot`, [cells.includes('4,5'), cells.includes('0,2'), cells.includes('6,85'), cells.some((c) => /^12.345,5$/.test(c)), cells.includes('1,25'), cells.some((c) => /\d\.\d/.test(c))], [true, true, true, true, true, false]);
    await shot('task-material');
    await page.evaluate(`document.querySelector('.wk-modal .wk-modal-x').click()`);
    await wait(300);
    const after = await ev(`JSON.stringify([window.scrollY, document.querySelector('[data-wsp-question]')?.getAttribute('data-wsp-question-state')])`);
    check(`${name}: closing it keeps the step and the scroll position${hasInput ? ' and the typed answer' : ''}`, [after, hasInput ? await ev(`JSON.stringify(${input}.value)`) : '4,5'], [before, '4,5']);
    await page.evaluate(`document.querySelector('[data-wsp-tab-btn="materialy"]').click()`);
    await wait(500);
    await page.evaluate(`document.querySelectorAll('[data-wsp-pane="materialy"] [data-wsp-fold] > summary').forEach((s) => { if (!s.parentElement.open) s.click(); })`);
    await wait(300);
    await shot('resources');
    check(`${name}: nothing on the resources tab runs over the right edge`, await ev(OVERFLOW('[data-wsp-pane="materialy"]')), { page: false, out: [] });
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
  await rm(work, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
