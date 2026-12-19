/**
 * 2026-12-19 — "DO PRZECZYTANIA" AFTER A RUN, without a screen or a database (`cogita/toReadList.ts`):
 *
 *   1. One answer: fully right → nothing; wrong → "wrong"; right only with hints (at the hint cap) → "hint"; worse with hints → "wrong".
 *   2. Per unit (variant group = one unit): wrong beats hint; copied answers (`lead`) and unknown cards are skipped.
 *   3. Fallback chain: own explain slide → group help slide → tower slide → the question with its answer (deterministic).
 *   4. Each slide once (with all its questions, wrong beats hint), in story order; slides no story shows after them; answers last.
 *   5. Nothing missed (or no answers): empty list.
 *   6. Re-answers ("again"): fully right removes the unit, wrong keeps it; "answer again" prefers another variant of the group.
 *   7. Same input → same list (no randomness).
 *   8. The texts in en / de / pl: same keys, Polish plurals complete.
 *
 *   node scripts/app-reading-list-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { useLocale } from './i18n-node.mjs';

await useLocale('pl');
const workspace = await mkdtemp(join(tmpdir(), 'app-reading-list-'));
const entry = join(workspace, 'entry.ts');
const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
await writeFile(entry, `export { answerWhy, missedUnits, readingList, slidesFor, againKeys } from '${app}cogita/toReadList';\n`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
const M = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
await rm(workspace, { recursive: true, force: true });

let failures = 0;
let passes = 0;
const check = (name, ok, detail = '') => {
  if (ok) { passes += 1; return; }
  failures += 1;
  console.error(`FAIL ${name}${detail === '' ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
};
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* -- 1. One answer -------------------------------------------------------------------------------------------------------- */
check('right', M.answerWhy({ correctness: 1 }) === null);
check('right 0.999', M.answerWhy({ correctness: 0.999 }) === null);
check('wrong 0', M.answerWhy({ correctness: 0 }) === 'wrong');
check('partial is wrong', M.answerWhy({ correctness: 0.8 }) === 'wrong');
check('hint 1 at cap', M.answerWhy({ correctness: 0.75, hints: 1 }) === 'hint');
check('hint 2 at cap', M.answerWhy({ correctness: 0.5, hints: 2 }) === 'hint');
check('wrong with hint', M.answerWhy({ correctness: 0.5, hints: 1 }) === 'wrong');
check('all hints shown', M.answerWhy({ correctness: 0, hints: 4 }) === 'hint');

/* -- The fixture: slides s1, s2 (story A), s3 (story B, unit T), h1 (help, in no story) -------------------------------------- */
const card = (key, extra = {}) => ({ key, explain: [], ...extra });
const CARDS = [
  card('q1', { explain: ['s2', 'topicEntry'] }),
  card('q2', { explain: ['s1'] }),
  card('q3', { explain: ['s1'] }),
  card('q4', { explain: ['s1'] }),
  card('q5', { group: 'group:g' }),
  card('q5b', { group: 'group:g' }),
  card('q6', { about: ['T'] }),
  card('q7', { about: ['X'] }),
  card('q8', { explain: ['notASlide'], about: ['T'] })
];
const SLIDES = new Set(['s1', 's2', 's3', 'h1']);
const STORY = { s1: [0, 0], s2: [0, 1], s3: [1, 0] };
const SRC = {
  isSlide: (id) => SLIDES.has(id),
  groupHelp: (c) => (c.group === 'group:g' ? ['h1', 'notASlide'] : []),
  towerSlide: (topic) => (topic === 'T' ? 's3' : null),
  storyAt: (s) => STORY[s] ?? null
};
const T0 = 1_000_000;
const a = (key, i, correctness, extra = {}) => ({ key, at: T0 + i * 1000, correctness, ...extra });
const RUN = [
  a('q1', 0, 0),                       // wrong → s2 (own explain, first slide in the mistakes)
  a('q2', 1, 0.75, { hints: 1 }),      // hint → s1
  a('q3', 2, 1),                       // right → nothing
  a('q4', 3, 0.2),                     // wrong → s1 again (deduped, becomes "wrong")
  a('q5', 4, 0),                       // wrong, group g → h1 (group help)
  a('q6', 5, 0),                       // wrong, tower T → s3
  a('q7', 6, 0),                       // wrong, nothing → answer
  a('q8', 7, 0.5, { hints: 2 }),       // hint, explain names no slide → tower slide s3 (deduped)
  a('q3', 8, 0, { lead: 'x' }),        // a copied answer: skipped
  a('zz', 9, 0)                        // unknown card: skipped
];

/* -- 2./3./4. The list ------------------------------------------------------------------------------------------------------ */
const L = M.readingList(RUN, CARDS, SRC);
check('missed units', eq(L.missed.map((m) => `${m.unit}:${m.why}`), ['q1:wrong', 'q2:hint', 'q4:wrong', 'group:g:wrong', 'q6:wrong', 'q7:wrong', 'q8:hint']), L.missed);
const shape = L.items.map((x) => (x.kind === 'slide' ? `${x.id}/${x.from}/${x.why}/${x.keys.join('+')}` : `answer:${x.key}/${x.why}`));
check('items in story order, each slide once, answers last', eq(shape, [
  's1/explain/wrong/q2+q4',
  's2/explain/wrong/q1',
  's3/tower/wrong/q6+q8',
  'h1/group/wrong/q5',
  'answer:q7/wrong'
]), shape);
check('fallback explain', eq(M.slidesFor(CARDS[0], SRC), { from: 'explain', slides: ['s2'] }));
check('fallback group', eq(M.slidesFor(CARDS[4], SRC), { from: 'group', slides: ['h1'] }));
check('fallback tower', eq(M.slidesFor(CARDS[6], SRC), { from: 'tower', slides: ['s3'] }));
check('fallback none → answer', M.slidesFor(CARDS[7], SRC) === null);
check('explain without a slide → tower', eq(M.slidesFor(CARDS[8], SRC), { from: 'tower', slides: ['s3'] }));
const hintOnly = M.readingList([a('q2', 0, 0.75, { hints: 1 })], CARDS, SRC);
check('hint only', hintOnly.items.length === 1 && hintOnly.items[0].why === 'hint' && hintOnly.items[0].id === 's1');
const worst = M.readingList([a('q5', 0, 0.75, { hints: 1 }), a('q5b', 1, 0)], CARDS, SRC);
check('group: wrong beats hint, last missed variant', worst.missed.length === 1 && worst.missed[0].why === 'wrong' && worst.missed[0].key === 'q5b' && eq(worst.missed[0].asked, ['q5', 'q5b']), worst.missed);
const late = M.readingList([a('q1', 5, 0), a('q2', 1, 0)], CARDS, SRC);
check('order by time, not by list', eq(late.missed.map((m) => m.key), ['q2', 'q1']));

/* -- 5. Empty -------------------------------------------------------------------------------------------------------------- */
check('all right → empty', M.readingList([a('q1', 0, 1), a('q2', 1, 1), a('q3', 2, 0.9995)], CARDS, SRC).items.length === 0);
check('no answers → empty', M.readingList([], CARDS, SRC).items.length === 0);
check('only copies → empty', M.readingList([a('q1', 0, 0, { lead: 'x' })], CARDS, SRC).items.length === 0);
check('wrong then right in the run still listed', M.readingList([a('q1', 0, 0), a('q1', 1, 1)], CARDS, SRC).items.length === 1);

/* -- 6. Again --------------------------------------------------------------------------------------------------------------- */
const again = [...RUN, a('q1', 20, 1, { again: true }), a('q5b', 21, 1, { again: true }), a('q7', 22, 0, { again: true }), a('q2', 23, 0.75, { hints: 1, again: true })];
const L2 = M.readingList(again, CARDS, SRC);
const shape2 = L2.items.map((x) => (x.kind === 'slide' ? `${x.id}/${x.why}/${x.keys.join('+')}` : `answer:${x.key}`));
check('again updates the list', eq(shape2, ['s1/wrong/q2+q4', 's3/wrong/q6+q8', 'answer:q7']), shape2);
check('again: a hinted re-answer stays hint', L2.missed.find((m) => m.unit === 'q2')?.why === 'hint');
check('again on an unmissed unit changes nothing', M.readingList([...RUN, a('q3', 30, 0, { again: true })], CARDS, SRC).items.length === L.items.length);
const allAgain = [...RUN, ...L.missed.map((m, i) => a(m.key, 40 + i, 1, { again: true }))];
check('everything right again → empty', M.readingList(allAgain, CARDS, SRC).items.length === 0);
const keys = M.againKeys(L.missed, CARDS, () => []);
check('again asks another variant', keys[L.missed.findIndex((m) => m.unit === 'group:g')] === 'q5b', keys);
check('again keeps a single question', keys[0] === 'q1');
const keys2 = M.againKeys([{ unit: 'group:g', key: 'q5', asked: ['q5', 'q5b'], why: 'wrong' }], CARDS, (k) => (k === 'q5' ? [{ at: 5, correctness: 0 }] : [{ at: 9, correctness: 1 }]));
check('both asked: the least known (last wrong) first', eq(keys2, ['q5']), keys2);

/* -- 7. Deterministic ------------------------------------------------------------------------------------------------------- */
check('deterministic', eq(M.readingList(RUN, CARDS, SRC), M.readingList([...RUN], [...CARDS], SRC)));

/* -- 8. Texts --------------------------------------------------------------------------------------------------------------- */
const loc = async (lang) => JSON.parse(await readFile(fileURLToPath(new URL(`../src/locales/${lang}/cogitaToRead.json`, import.meta.url)), 'utf8'));
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flat(v, `${p}${k}.`) : [`${p}${k}`]));
const plural = (keys) => keys.map((k) => k.replace(/\.(one|few|many|other)$/, '')).filter((k, i, all) => all.indexOf(k) === i).sort();
const [en, de, pl] = await Promise.all(['en', 'de', 'pl'].map(loc));
check('de keys = en keys', eq(plural(flat(de)), plural(flat(en))));
check('pl keys = en keys', eq(plural(flat(pl)), plural(flat(en))));
check('pl plurals complete', ['one', 'few', 'many', 'other'].every((f) => pl.questions[f] !== undefined && pl.again[f] !== undefined));
check('pl title', pl.title === 'Do przeczytania');
check('texts non-empty', [en, de, pl].every((d) => flat(d).every((k) => k.split('.').reduce((o, x) => o[x], d).trim() !== '')));

console.log(`${failures === 0 ? 'ok' : 'FAIL'} reading list: ${passes} passed, ${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
