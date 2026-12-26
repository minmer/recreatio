/**
 * 2026-12-26 — A CHOSEN LANGUAGE STAYS (documentation/LOCALIZATION.md, "Choosing the language"), without a service.
 *
 *   1. The account and a device: the newest choice of a part wins on both sides, the app's language only fills an empty device.
 *   2. A part with its own language speaks it whole: also texts from helpers (`t()`), dates and numbers. The app's own is back after it.
 *   3. In a knowledge base the person's own choice for Learning goes before the language of the base; the content keeps its own.
 *   4. The snapshot for AI: "just now", minutes, hours and days in three languages; the newest one of an area and what changed since.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const disk = new Map();
globalThis.localStorage = { getItem: (k) => disk.get(k) ?? null, setItem: (k, v) => { disk.set(k, String(v)); }, removeItem: (k) => { disk.delete(k); } };

const dir = await mkdtemp(join(tmpdir(), 'app-language-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(dir, 'entry.ts'), `
export * from '${app}core/i18n';
export { compareMarks, markText, readMarks } from '${app}core/langSync';
export { baseLang, contentLangOf } from '${app}cogita/lang';
export { agoWords, lastMade, madeWords } from '${app}aiAccess/AiMadeAgo';
export { trailOf } from '${app}shell/crumbTrail';
export { createElement as h } from 'react';
export { renderToStaticMarkup } from 'react-dom/server';
`);
const out = join(dir, 'bundle.mjs');
await build({
  bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', logLevel: 'error', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  loader: { '.css': 'empty', '.svg': 'text', '.png': 'empty', '.woff2': 'empty' },
  entryPoints: [join(dir, 'entry.ts')], outfile: out
});
const error = console.error;
console.error = (...a) => { if (!String(a[0]).includes('useLayoutEffect does nothing')) error(...a); };
const m = await import(pathToFileURL(out).href);
const { h } = m;

let passed = 0;
let failed = 0;
function check(name, got, want = true) {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; console.log(`ok   ${name}`); return; }
  failed += 1;
  console.error(`FAIL ${name}\n     got  ${JSON.stringify(got)}\n     want ${JSON.stringify(want)}`);
}

/* 1 — account and device */
const de = (at) => ({ lang: 'de', at });
const pl = (at) => ({ lang: 'pl', at });
check('1 a new device takes everything', m.compareMarks({}, { app: de(5), calendar: pl(7) }), { take: { app: de(5), calendar: pl(7) }, give: {} });
check('1 the newest choice of a part wins, both ways', m.compareMarks({ calendar: de(9), learn: de(3) }, { calendar: pl(7), learn: pl(7) }), { take: { learn: pl(7) }, give: { calendar: de(9) } });
check('1 the app language of a device that chose stays; a newer one is told to the account', [m.compareMarks({ app: de(3) }, { app: pl(9) }), m.compareMarks({ app: de(9) }, { app: pl(3) })],
  [{ take: {}, give: {} }, { take: {}, give: { app: de(9) } }]);
check('1 a choice from before (no time) reaches the account, but does not beat it', [m.compareMarks({ chat: de(0) }, {}), m.compareMarks({ chat: de(0) }, { chat: pl(1) })],
  [{ take: {}, give: { chat: de(1) } }, { take: { chat: pl(1) }, give: {} }]);
check('1 „like the app" is a choice too', m.compareMarks({ chat: { lang: null, at: 9 } }, { chat: pl(1) }).give, { chat: { lang: null, at: 9 } });
check('1 equal on both sides: nothing moves', m.compareMarks({ chat: de(4) }, { chat: de(4) }), { take: {}, give: {} });
check('1 written and read again; what cannot be read counts as absent', m.readMarks({ app: m.markText(de(4)), chat: m.markText({ lang: null, at: 6 }), learn: 'xx@3', forms: 'de', nothing: 'de@1' }), { app: de(4), chat: { lang: null, at: 6 } });
let told = 0;
const off = m.onLangChosen(() => { told += 1; });
m.setSectionLang('calendar', 'de');
check('1 a choice here: kept with its time, and told', [m.sectionLang('calendar'), m.langMarks().calendar.lang, m.langMarks().calendar.at > 0, told], ['de', 'de', true, 1]);
await m.takeLangMarks({ calendar: { lang: null, at: 5 }, learn: pl(6) });
check('1 taken from the account: the time comes with it, nobody is told', [m.sectionLangs(), m.langMarks().calendar, m.langMarks().learn, told], [{ learn: 'pl' }, { lang: null, at: 5 }, pl(6), 1]);
off();
disk.set('recreatio.lang.sections', '{"forms":"de"}'); disk.set('recreatio.lang.at', '{}');
check('1 a choice from before this rule is found', m.langMarks(), { forms: { lang: 'de', at: 0 } });

/* 2 — a part speaks its language whole */
disk.set('recreatio.lang.sections', '{"calendar":"de","learn":"de"}');
const day = new Date(2026, 11, 26);
const Helper = () => h('i', null, [m.t('common.save'), m.fmtDate(day, { weekday: 'long' }), m.fmtNumber(1.5), m.appLang()].join('|'));
const Hook = () => h('b', null, m.useT()('common.save'));
const draw = (props, child) => m.renderToStaticMarkup(h(m.LangScope, { bare: true, ...props }, child));
check('2 helpers follow the part', draw({ section: 'calendar' }, h(Helper)), '<i>Speichern|Samstag|1,5|de</i>');
m.renderToStaticMarkup(h(m.LangScope, { bare: true, section: 'chat' }, h(Hook)));
check('2 a part without a choice speaks the app', draw({ section: 'chat' }, h(Helper)), '<i>Save|Saturday|1.5|en</i>');
check('2 a page with a language, whole', draw({ lang: 'pl', main: true }, h(Helper)), '<i>Zapisz|sobota|1,5|pl</i>');
draw({ section: 'chat' }, h(Hook));
check('2 a module inside keeps its own for what it draws itself', draw({ lang: 'de' }, h(Hook)), '<b>Speichern</b>');
draw({ section: 'calendar' }, h(Hook));
check('2 the way above stays with the app while a German part is open', [m.trailOf({ kind: 'view', view: 'calendar', trail: [] }, [], m.tFor('en'))[0].label, m.appLang()], ['Calendar', 'de']);
check('2 one language for the time of a call goes before the part', [m.withLang('pl', () => m.t('common.save')), m.t('common.save')], ['Zapisz', 'Speichern']);

/* 3 — a knowledge base */
const lib = (language) => ({ settings: () => ({ language }), store: {}, revision: 1, kinds: [], entities: () => [], isOwn: () => true });
draw({ section: 'learn' }, h(Hook));
check('3 the own choice for Learning goes before the base; its content stays', [m.baseLang(lib('pl')), m.contentLangOf(lib('pl'))], ['de', 'pl']);
draw({ section: 'chat' }, h(Hook));
check('3 without a choice the base speaks its own', m.baseLang(lib('pl')), 'pl');

/* 4 — the snapshot for AI */
const now = new Date(2026, 11, 26, 17, 31).getTime();
const ago = (minutes, lang) => m.madeWords(new Date(now - minutes * 60000).toISOString(), now, m.tFor(lang));
check('4 just now, minutes, hours', [ago(0.5, 'en'), ago(1, 'en'), ago(185, 'en')], ['just now (17:30)', '1 minute ago (17:30)', '3 hours ago (14:26)']);
check('4 in German and Polish', [ago(0, 'de'), ago(3, 'de'), ago(3, 'pl'), ago(180, 'pl')], ['gerade eben (17:31)', 'vor 3 Minuten (17:28)', '3 minuty temu (17:28)', '3 godziny temu (14:31)']);
check('4 days, and a clock that runs ahead', [m.agoWords(now - 3 * 864e5, now, 'en'), m.agoWords(now + 5000, now, 'en')], ['3 days ago', null]);
const part = (libraryId, madeAt, fresh) => ({ libraryId, madeAt, fresh });
const list = (...accesses) => ({ accesses });
check('4 the newest of the area, over its working links', m.lastMade(list({ works: true, parts: [part('a', '2026-12-26T10:00:00Z', false), part('b', '2026-12-26T12:00:00Z', true)] },
  { works: true, parts: [part('a', '2026-12-26T09:00:00Z', false)] }, { works: false, parts: [part('c', '2026-12-26T16:00:00Z', false)] })), { at: '2026-12-26T12:00:00Z', changed: 1 });
check('4 no link: nothing to say; a link without a snapshot: none yet', [m.lastMade(list()), m.lastMade(list({ works: true, parts: [part('a', null, false)] }))], [null, { at: null, changed: 1 }]);

await rm(dir, { recursive: true, force: true });
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
