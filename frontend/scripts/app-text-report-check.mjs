/**
 * "WHAT IS NOT RIGHT IN MY TEXTS", reckoned (src/app/library/textCheck, figures/formula, figures/importPictures): every kind of line on an invented
 * physics book, what is remembered of a part and when it is read again, stopping, lines of others, printed numbers, pictures inside sentences, and
 * a ZIP that holds a text and its pictures. At the end the speed with 40 parts and 300 pictures, and with 250 books that were read before.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-text-report-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}library/textCheck/findings';
export * from '${app}library/textCheck/scan';
export * from '${app}library/figures/formula';
export * from '${app}library/figures/context';
export * from '${app}library/figures/importPictures';
export { figuresData, itemsOfText, placesOf } from '${app}library/figures/figures';
export { itemFor, itemsNow, partsOf, figuresOfText, putFormula } from '${app}library/figures/put';
export { planTextChanges, partRev } from '${app}library/textEdit';
export { previewPortions } from '${app}library/sourceImport';
export { readManifest, readPart, planSourceImport } from '${app}library/sourceText';
export { checkTex } from '${app}ui/tex/katexCore';
export { OTHERS } from '${app}library/textCheck/others';
export { readDocuments } from '${app}importPage/documents';
export { zipStore } from '${app}phone/zipStore';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" }, outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty' }, logLevel: 'error'
});
let passed = 0;
const ok = (what) => { passed += 1; console.log(`ok  ${what}`); };
const png = (w, h) => { const b = new Uint8Array(33); const v = new DataView(b.buffer); v.setUint32(0, 0x89504e47); v.setUint32(4, 0x0d0a1a0a); v.setUint32(16, w); v.setUint32(20, h); return b; };
const fig = (label, text, alt) => ({ type: 'figure', ...(label ? { label } : {}), ...(text ? { text } : {}), ...(alt ? { alt } : {}) });
const para = (text) => ({ type: 'paragraph', text });

try {
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  const work = { id: '11111111-1111-4111-8111-111111111111', key: 'optics', kind: 'work', data: { title: 'Invented optics', type: 'book' } };
  const TEXT = '22222222-2222-4222-8222-222222222222';
  const id = (n) => `33333333-3333-4333-8333-${String(n).padStart(12, '0')}`;

  /** A library in memory with its heavy parts beside it, as the real one has them. */
  const shelf = () => {
    const entries = new Map(), heavy = new Map(), kept = new Map(), files = new Set();
    let opened = 0;
    const put = (e) => { const map = e.kind === 'sourcepart' ? heavy : entries; const now = { ...e, version: (map.get(e.id)?.version ?? 0) + 1 }; map.set(e.id, now); return now; };
    return {
      libraryId: 'L', put, entries, heavy, files, kept, get opened() { return opened; }, revision: 0,
      all: () => [...entries.values()], heavyVersion: (x) => heavy.get(x)?.version, heavyIsOpen: () => false, closeHeavy: () => undefined,
      heavyMany: async (ids) => { opened += ids.length; return ids.map((x) => heavy.get(x) ?? null); },
      peekKept: async (kinds, slot) => (kept.has(slot) ? [kept.get(slot)] : null), keepMade: async (slot, kind, data) => { kept.set(slot, { id: slot, kind, data: JSON.parse(JSON.stringify(data)) }); return true; },
      ownTexts: (w) => [...entries.values()].filter((e) => e.kind === 'sourcetext' && e.data.work === w),
      save: async (input) => put({ id: input.id ?? id(900 + entries.size), kind: input.kind, data: input.data }), sync: async () => undefined,
      upload: async (f) => { const file = `F${files.size}`; files.add(file); return { file, type: 'image', name: f.name }; }, removeFiles: async (refs) => refs.forEach((r) => files.delete(r.file))
    };
  };
  /** Puts a document in through the real plan. */
  const bring = (store, doc) => {
    const before = store.ownTexts(work.id)[0];
    let n = store.heavy.size;
    const plan = m.planTextChanges(doc, { here: { work, manifest: before === undefined ? undefined : m.readManifest(before.data), part: (k) => { const p = before && m.readManifest(before.data).parts.find((x) => x.key === k); return p ? { id: p.id, ...m.readPart(store.heavy.get(p.id).data) } : undefined; } }, tex: m.checkTex, newId: () => id(++n) });
    assert.ok(!('error' in plan), plan.error);
    for (const w of plan.writes) store.put({ id: w.id, kind: 'sourcepart', data: w.data ?? { text: TEXT, key: w.key, label: w.plan.label, order: w.plan.order, blocks: w.plan.blocks } });
    if (plan.manifest !== null) store.put({ id: TEXT, kind: 'sourcetext', data: plan.manifest });
    return plan;
  };
  const doc = (portions, more = {}) => ({ format: 'recreatio/source-text', version: 1, work: '@optics', scheme: 'pages', portions, ...more });
  const portion = (key, label, order, blocks) => ({ portion: { key, label, order }, blocks });

  /* -- 1. Every kind of line ------------------------------------------------------------------- */
  const store = shelf();
  bring(store, doc([
    portion('one', 'Chapter one', 1, [{ type: 'page', page: '1' }, para('See {{ref Fig. 1.1}} and {{ref Fig. 9.9}}.'), fig('Fig. 1.1', 'A ray.'), para('A bad one: $\\frac{1}{$ here.'), para('It costs $5 today.'), fig(null, null, 'image')]),
    portion('two', 'Chapter two', 2, [{ type: 'page', page: '7' }, para('Good: $n=\\frac{c}{v}$, see {{ref Fig. 1.1}}.')]),
    portion('three', 'Chapter three', 3, [para('light '.repeat(700))])
  ]));
  const row = () => m.textsIn([{ store, publicArea: false }])[0];
  const look = (others) => m.lookThrough(row(), m.checkTex, work, () => false, others);
  let r = await look();
  const brief = (x) => x.lines.map((l) => [l.kind, m.readManifest(store.entries.get(TEXT).data).parts.find((p) => p.id === l.part)?.key ?? '', l.index ?? null]);
  assert.deepEqual(brief(r), [['picture', 'one', 2], ['picture', 'one', 5], ['formula', 'one', 3], ['dollar', 'one', 4], ['ref', 'one', 1], ['pages', 'three', null]], JSON.stringify(r.lines));
  assert.equal(r.lines.find((l) => l.kind === 'ref').what, 'Fig. 9.9');
  ok('pictures, formulas, stray dollars, references without a target and a chapter without pages — each with its place');

  const why = (tex) => { const said = m.checkTex(tex); return said === null || said === undefined ? null : m.texFault(typeof said === 'string' ? said : said.message ?? String(said)); };
  assert.deepEqual(['\\nonsense', '\\frac{1}{', 'x}', '\\left( x', '\\begin{invented}x\\end{invented}', 'x^', 'x^2'].map(why), ['command', 'bracket', 'bracket', 'bracket', 'command', 'end', null]);
  assert.deepEqual(m.OTHERS.map((x) => x.id).filter((x) => x === 'rights' || x === 'quotes'), ['rights', 'quotes']);
  ok('a formula: a plain reason of a few, the words of the typesetter are not the first thing one reads; rights and quotations have lines of their own');

  /* -- 2. Remembered by the state of a part ----------------------------------------------------- */
  let was = store.opened;
  r = await look();
  assert.deepEqual([store.opened - was, r.lines.length], [0, 6]);
  const places = m.placesOf(id(1), m.readPart(store.heavy.get(id(1)).data).blocks);
  store.put({ id: id(700), kind: 'figures', data: m.figuresData(TEXT, [m.itemFor(places[0], { id: 'i1', name: 'ray.png', file: { file: 'A', type: 'image' }, w: 900, h: 600 }), m.itemFor(places[1], { id: 'i2', name: 'x.gif', file: { file: 'B', type: 'image' }, w: 20, h: 18 }), { id: 'i3', part: id(2), n: 1, mark: 'gone', label: 'Fig. 5.5', file: { file: 'C', type: 'image' } }]) });
  r = await look();
  assert.deepEqual([store.opened - was, brief(r).map((x) => x[0])], [0, ['maybeFormula', 'formula', 'dollar', 'ref', 'loose', 'pages']], 'pictures are asked anew without opening a part');
  bring(store, doc([portion('two', 'Chapter two', 2, [para('Now $x$ and $\\nonsense$.')])]));
  r = await look();
  assert.deepEqual([store.opened - was, r.lines.filter((l) => l.kind === 'formula').length], [1, 2], 'only the part that changed is opened');
  const noTex = shelf(); bring(noTex, doc([portion('one', 'One', 1, [para('$\\frac{1}{$')])]));
  const alone = m.textsIn([{ store: noTex, publicArea: false }])[0];
  assert.equal((await m.lookThrough(alone, null, work, () => false)).lines.some((l) => l.kind === 'formula'), false);
  assert.equal((await m.lookThrough(alone, m.checkTex, work, () => false)).lines.some((l) => l.kind === 'formula'), true, 'what was remembered without the typesetter is not taken for "no faults"');
  ok('a part is read once and again only when it changed; pictures and references are asked each time');

  /* -- 3. Stopped, broken, others ---------------------------------------------------------------- */
  assert.equal(await m.lookThrough({ ...row(), store: { ...store, all: store.all, peekKept: async () => null } }, m.checkTex, work, () => true), null);
  r = await look([{ id: 'rights', title: () => 'Rights', lines: () => [{ kind: 'rights', part: '', what: 'no ground' }] }, { id: 'bad', title: () => 'Bad', lines: () => { throw new Error('x'); } }]);
  assert.deepEqual(r.lines.at(-1), { kind: 'rights', part: '', what: 'no ground' });
  const kept = store.kept.get(`textcheck-${TEXT}`); kept.data.rules = 0; was = store.opened;
  await look();
  assert.equal(store.opened - was, 3, 'other rules: read anew');
  const half = shelf(); bring(half, doc([portion('one', 'One', 1, [para('a')]), portion('two', 'Two', 2, [para('b')])])); half.heavy.delete(id(1));
  const missing = await m.lookThrough(m.textsIn([{ store: half, publicArea: false }])[0], m.checkTex, work, () => false);
  assert.deepEqual([missing.unread, missing.lines.length], [1, 0], 'a part that cannot be opened is said, and nothing is claimed about the whole');
  ok('stopping leaves nothing half said; lines of others stand beside, and one that fails takes nothing with it');

  /* -- 4. Printed numbers, pictures inside sentences, a formula instead ------------------------------ */
  const real = shelf();
  const made = (n, name) => ({ type: 'figure', label: `Ilustracja ${n} (red.)`, text: `⟦OBRAZEK EPUB: ${name}⟧` });
  bring(real, doc([
    portion('one', 'One', 1, [{ type: 'page', page: '1' }, made('2.7', 'p_01.jpg'), para('Rysunek 1.1'), para('A cat.')]),
    portion('two', 'Two', 2, [{ type: 'page', page: '9' }, para('See {{ref rys. 2.7}} and {{ref rys. 8.8}}; by ⟦OBRAZEK EPUB: p_09.jpg⟧ and ⟦OBRAZEK EPUB: p_09.jpg⟧.'), made('9.1', 'p_02.jpg'), para('Rysunek 2.7'), para('A ball.')])
  ]));
  const realRow = () => m.lookThrough(m.textsIn([{ store: real, publicArea: false }])[0], m.checkTex, work, () => false);
  assert.deepEqual((await realRow()).lines.map((l) => [l.kind, l.what]), [['picture', 'Rysunek 1.1. A cat.'], ['picture', 'Rysunek 2.7. A ball.'], ['picture', 'p_09.jpg'], ['ref', 'rys. 8.8']], 'named by the printed number; a name in sentences once');
  real.put({ id: id(701), kind: 'figures', data: m.figuresData(TEXT, [], undefined, [{ name: 'p_09.jpg', file: { file: 'Z', type: 'image' }, w: 90, h: 40 }]) });
  assert.deepEqual((await realRow()).lines.filter((l) => l.what === 'p_09.jpg').map((l) => l.kind), ['maybeFormula']);
  await m.putFormula(real, TEXT, 'p_09.jpg', 'n_1');
  assert.deepEqual((await realRow()).lines.filter((l) => l.what === 'p_09.jpg'), []);
  assert.deepEqual([m.plainTex('$$E=mc^2$$'), m.plainTex(' n_1 ')], ['E=mc^2', 'n_1']);
  assert.deepEqual([m.formulaIn({ type: 'figure', alt: '$n_1$' }), m.formulaIn({ type: 'figure', alt: 'images/n_1.png' }), m.formulaIn({ type: 'figure', alt: 'a glass' })], ['n_1', '', '']);
  assert.deepEqual(m.readBlockAddress(m.blockAddress('abc-1', 12)), { part: 'abc-1', index: 12 });
  assert.equal(m.readBlockAddress('Fig. 1.1'), null);
  ok('the printed number is the name of a figure and a target; a picture in sentences is one line, and one formula settles it');

  /* -- 5. A ZIP with the text and its pictures ------------------------------------------------------ */
  const packed = doc([portion('one', 'One', 1, [para('See {{ref Fig. 1.1}}.'), { ...fig('Fig. 1.1', 'A ray.'), file: 'images/a.png' }, { type: 'figure', file: 'images/b.png' }, fig('Fig. 2.2', 'Not there.')])]);
  const zip = new File([await m.zipStore([{ name: 'book.json', blob: new Blob([JSON.stringify(packed)]) }, { name: 'images/a.png', blob: new Blob([png(800, 600)]) }, { name: 'images/b.png', blob: new Blob([png(30, 20)]) }, { name: 'images/other.png', blob: new Blob([png(9, 9)]) }])], 'book.zip');
  const text = await m.openTextPack(zip);
  const given = JSON.parse(text);
  assert.equal(m.readDocuments([{ name: 'book.zip', text }])[0].id !== undefined, true);
  assert.deepEqual([m.readDocuments([{ name: 'x.zip', text: '' }])[0].fault, m.readDocuments([{ name: 'x.zip', text: '', why: 'w' }])[0].fault], ['zip', 'zipText'], 'without the switch a ZIP is refused as today');
  assert.ok(m.packFor(m.readDocuments([{ name: 'book.zip', text }])[0].value) !== null, 'the common import page hands on a document that still knows its package');
  assert.ok(m.packFor(given) !== null && m.packFor({ ...given, version: 2 }) === null, 'the package belongs to this very document');
  const clean = m.withPictureNames(given).doc;
  assert.equal(clean.portions[0].blocks[2].alt, 'images/b.png');
  const into = shelf();
  const say = (raw) => m.previewPortions(work, undefined, m.withPictureNames(raw).doc, m.checkTex, { also: (plan) => m.pictureLines(raw, plan, [], false, m.checkTex) });
  const shown = say(given);
  assert.ok(shown.lines.some((l) => /find their place: 2/.test(l)), shown.lines.join('\n'));
  assert.ok(shown.warnings.some((l) => /not in the package: 1 \(Fig. 2.2\)/.test(l)) && shown.warnings.some((l) => /fit no figure.*1 \(images\/other.png\)/.test(l)), shown.warnings.join('\n'));
  assert.ok(m.previewPortions(work, undefined, clean, m.checkTex, { also: (plan) => m.pictureLines(given, plan, [], true) }).warnings.some((w) => /public|open/i.test(w)), 'a public library takes no pictures');
  bring(into, clean);
  assert.equal(JSON.stringify([...into.heavy.values()]).includes('"file"'), false, 'the text itself keeps no file');
  const after = await m.picturesAfter(into, work.id, given, false, () => undefined);
  assert.deepEqual([into.files.size, m.itemsNow(into, TEXT).filter((x) => x.file).length, after.lines.length], [2, 2, 1]);
  assert.equal((await m.picturesAfter(into, work.id, given, false, () => undefined)).lines.length, 1);
  assert.equal(into.files.size, 2, 'the same package again brings nothing twice');
  /* The document alone: the names stay for later. */
  const later = shelf(), bareDoc = JSON.parse(JSON.stringify(packed).replace('"version":1', '"version": 1')); bareDoc.note = 'x';
  bring(later, m.withPictureNames(bareDoc).doc);
  assert.ok(m.previewPortions(work, undefined, m.withPictureNames(bareDoc).doc, m.checkTex, { also: (plan) => m.pictureLines(bareDoc, plan, []) }).warnings.some((w) => /without a picture: 3/.test(w)));
  await m.picturesAfter(later, work.id, bareDoc, false, () => undefined);
  assert.deepEqual(m.itemsNow(later, TEXT).map((x) => [x.name, x.file]), [['images/a.png', undefined]], 'a name that the text itself does not carry is remembered');
  await assert.rejects(() => m.openTextPack(new File([zip.slice(0, 40)], 'cut.zip')));
  const noText = new File([await m.zipStore([{ name: 'a.png', blob: new Blob([png(5, 5)]) }])], 'p.zip');
  await assert.rejects(() => m.openTextPack(noText), /no text/);
  ok('a ZIP with text and pictures: one preview, the text first, then its pictures; without the ZIP the names wait');

  /* -- 6. Speed ---------------------------------------------------------------------------------- */
  const big = shelf();
  const words = 'Light goes from air into glass and bends towards the normal, as $n_1 \\sin a = n_2 \\sin b$ says. ';
  bring(big, doc(Array.from({ length: 40 }, (_, p) => portion(`k${p + 1}`, `Chapter ${p + 1}`, p + 1, [{ type: 'page', page: String(p * 10 + 1) }, ...Array.from({ length: 60 }, (_, i) => (i % 8 === 0 ? fig(`Fig. ${p + 1}.${i / 8 + 1}`, `Drawing ${p}-${i}`) : para(words.repeat(6)))) ]))));
  const bigRow = m.textsIn([{ store: big, publicArea: false }])[0];
  let from = performance.now();
  const first = await m.lookThrough(bigRow, m.checkTex, work, () => false);
  const t1 = performance.now() - from; from = performance.now();
  await m.lookThrough(bigRow, m.checkTex, work, () => false);
  const t2 = performance.now() - from;
  assert.equal(first.lines.length, 320);
  from = performance.now();
  for (let i = 0; i < 250; i += 1) await m.lookThrough(row(), m.checkTex, work, () => false);
  const t3 = performance.now() - from;
  console.log(`speed: 40 parts, 320 figures — first time ${t1.toFixed(0)} ms, again ${t2.toFixed(0)} ms; 250 small books known before ${t3.toFixed(0)} ms`);
  assert.ok(t2 < 400 && t3 < 5000);
  ok('a book of 40 parts and 300 pictures, and 250 books');
  console.log(`\n${passed} checks passed`);
} finally { await rm(workspace, { recursive: true, force: true }); }
/* The bundle keeps a timer of its own open. */
process.exit(0);
