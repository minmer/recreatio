/**
 * 2027-01-02 — WORDS OF ANOTHER LANGUAGE NEVER HOLD UP A PART (`core/i18n.tsx`, `core/missingPart.ts`): only the language on the screen
 * can, a refusal for a moment is tried again, and words that are gone after a release are a missing part like any other. Without a screen;
 * the words come from a server made up here.
 *
 *   node scripts/app-words-check.mjs
 */
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

let bad = 0;
const ok = (yes, what, got = '') => { console.log(`${yes ? 'ok  ' : 'FAIL'} ${what}${yes || got === '' ? '' : ` — got: ${got}`}`); if (!yes) bad += 1; };
const at = (path) => fileURLToPath(new URL(`../src/${path}`, import.meta.url));
const made = await build({
  stdin: { contents: `export * from '${at('app/core/i18n.tsx').replace(/\\/g, '/')}'; export * from '${at('app/core/missingPart.ts').replace(/\\/g, '/')}'; import '${at('locales/index.ts').replace(/\\/g, '/')}';`, resolveDir: at('.') },
  bundle: true, write: false, format: 'cjs', platform: 'node', jsx: 'automatic', logLevel: 'error',
  define: { __WORDS_SPLIT__: 'true', 'import.meta.env': JSON.stringify({ BASE_URL: 'https://app.test/' }) }
});
const fresh = () => {
  for (const key of ['__recreatioI18n', '__recreatioParts', '__recreatioWords', '__recreatioMisses', '__recreatioImport']) delete globalThis[key];
  const box = { exports: {} };
  new Function('module', 'exports', 'require', made.outputFiles[0].text)(box, box.exports, createRequire(import.meta.url));
  return box.exports;
};
/* The waiting between two tries, made short; what was asked for is written down. */
const real = globalThis.setTimeout;
const waited = [];
globalThis.setTimeout = (fn, ms, ...a) => { waited.push(ms ?? 0); return real(fn, Math.min(ms ?? 0, 5), ...a); };
/** `answer(lang, part, n)`: a status, 'gone' (no network) or 'never'; n counts the tries for this file. */
const serve = (answer) => {
  const tries = new Map();
  let now = 0;
  const seen = { most: 0, tries };
  globalThis.fetch = async (url) => {
    const [, lang, part] = /words-(\w\w)-(\w+)\.json/.exec(String(url));
    const n = (tries.get(`${lang} ${part}`) ?? 0) + 1;
    tries.set(`${lang} ${part}`, n);
    if (lang !== 'en') { now += 1; seen.most = Math.max(seen.most, now); }
    await new Promise((r) => { real(r, 1); });
    if (lang !== 'en') now -= 1;
    const said = answer(lang, part, n);
    if (said === 'never') return new Promise(() => undefined);
    if (said === 'gone') throw new TypeError('Failed to fetch');
    const [status, headers] = Array.isArray(said) ? said : [said, {}];
    return new Response(status === 200 ? JSON.stringify({ probe: { [part]: `${lang} ${part}` } }) : '', { status, headers });
  };
  return seen;
};
const inTime = (p) => Promise.race([p.then(() => 'opened', (e) => `refused: ${e.message}`), new Promise((r) => { real(() => r('still waiting'), 2500); })]);
const open = (m, part) => inTime(globalThis.__recreatioImport([part], async () => 'module'));

/* -- 1. Another language -- */
for (const [name, said] of [['429', 429], ['404', 404], ['no answer', 'never'], ['no network', 'gone']]) {
  const m = fresh();
  serve((lang, part) => (lang === 'en' && part === 'late' ? said : 200));
  await m.startI18n('pl');
  (globalThis.__recreatioWords ??= []).push('first');
  await m.loadLang('pl'); await m.loadLang('en');
  const got = await open(m, 'late');
  ok(got === 'opened' && m.t('probe.late') === 'pl late', `a part opens when the words of a language that is not on the screen say ${name}`, got);
}
{
  const m = fresh();
  serve(() => 200);
  await m.startI18n('pl'); await m.loadLang('de');
  await open(m, 'late');
  await m.loadLang('de');
  ok(m.tIn('de', 'probe.late') === 'de late', 'and the other language has the words as soon as somebody asks for it');
}
{
  const m = fresh();
  const seen = serve(() => 200);
  await m.startI18n('pl');
  for (let i = 0; i < 60; i += 1) (globalThis.__recreatioWords ??= []).push(`w${i}`);
  await m.loadLang('de');
  ok(seen.most <= 6, 'a whole other language comes a few files at a time, not in one burst', String(seen.most));
}
/* -- 2. The language on the screen -- */
{
  const m = fresh();
  waited.length = 0;
  serve((lang, part, n) => (part === 'late' && n <= 2 ? [429, n === 1 ? { 'Retry-After': '7' } : {}] : 200));
  await m.startI18n('pl');
  const got = await open(m, 'late');
  ok(got === 'opened' && m.t('probe.late') === 'pl late', 'the words on the screen are refused twice and then come: the part opens', got);
  ok(waited.some((ms) => ms >= 7000 && ms < 9000), 'Retry-After is respected', waited.join(' '));
}
for (const said of [502, 503, 504, 'gone']) {
  const m = fresh();
  serve((lang, part, n) => (part === 'late' && n === 1 ? said : 200));
  await m.startI18n('pl');
  const got = await open(m, 'late');
  ok(got === 'opened', `tried again after ${said}`, got);
}
{
  const m = fresh();
  const seen = serve((lang, part) => (part === 'late' ? 404 : 200));
  await m.startI18n('pl');
  const why = await globalThis.__recreatioImport(['late'], async () => 'module').then(() => null, (e) => e);
  ok(why !== null && m.isMissingPart(why), 'words that are gone after a release are a missing part', String(why?.message));
  ok((seen.tries.get('pl late') ?? 0) <= 2, 'and are not asked for again and again', String(seen.tries.get('pl late')));
  const got = await open(m, 'other');
  ok(got === 'opened', 'a part whose words could not come does not hold up the next one', got);
}
/* -- 3. The page is not loaded anew under somebody's hands -- */
{
  const m = fresh();
  const kept = new Map(); const store = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); } };
  const release = m.keepPage?.();
  ok(release !== undefined && !m.mayReloadForPart(1e12, store, true) && kept.size === 0, 'while files are chosen or an import runs, the page is not loaded anew by itself');
  release?.();
  ok(m.mayReloadForPart(1e12, store, true), 'afterwards it may be');
}
console.log(bad === 0 ? 'words: all ok' : `${bad} failed`);
process.exit(bad === 0 ? 0 : 1);
