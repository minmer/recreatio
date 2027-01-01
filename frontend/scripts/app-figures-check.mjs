/**
 * THE PICTURES OF A SOURCE TEXT, reckoned (src/app/library/figures): how a picture finds its place and keeps it when the text is corrected, which
 * file fits which figure, what an e-book says itself, the run (groups, a break in the middle, the same package again), what a reader is told, and
 * that a public collection takes none. Invented book, invented pictures.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-figures-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}library/figures/figures';
export * from '${app}library/figures/match';
export * from '${app}library/figures/open';
export * from '${app}library/figures/put';
export { texOf } from '${app}library/figures/formula';
export * from '${app}library/figures/mayHold';
export { WorkspaceError } from '${app}core/session';
export { zipStore } from '${app}phone/zipStore';
export { KINDS, isLibraryKind, isWritingKind } from '${app}library/libraryKinds';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" }, outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
let passed = 0;
const ok = (what) => { passed += 1; console.log(`ok  ${what}`); };

/** The first bytes of a PNG of this size. */
const png = (w, h, extra = 0) => { const b = new Uint8Array(33 + extra); const v = new DataView(b.buffer); v.setUint32(0, 0x89504e47); v.setUint32(4, 0x0d0a1a0a); v.setUint32(16, w); v.setUint32(20, h); return b; };
const file = (name, bytes, type = 'image/png') => new File([bytes], name, { type });
const fig = (label, text, alt) => ({ type: 'figure', ...(label ? { label } : {}), ...(text ? { text } : {}), ...(alt ? { alt } : {}) });
const para = (text) => ({ type: 'paragraph', text });

try {
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

  /* -- 1. A picture keeps its place -------------------------------------------------------------- */
  const blocks = [para('Light bends.'), fig('Rys. 6.4', 'A ray in a glass block.'), fig(null, null, 'image'), para('x'), fig(null, null, 'image'), fig('Rys. 6.5', 'A lens. (Image: images/lens.png)')];
  const places = m.placesOf('p1', blocks);
  assert.deepEqual(places.map((p) => [p.index, p.n, p.label ?? '', p.names]), [[1, 1, 'Rys. 6.4', []], [2, 2, '', []], [4, 3, '', []], [5, 4, 'Rys. 6.5', ['images/lens.png']]]);
  const items = places.map((p, i) => m.itemFor(p, { id: `i${i}`, name: `f${i}.png`, file: { file: `F${i}`, type: 'image' } }));
  const parts = new Set(['p1']);
  const at = (bl, its = items, part = 'p1', ps = parts) => { const pl = m.placesOf(part, bl); const r = m.placeFigures(pl, its, part, ps); return { r, seen: pl.map((p) => r.at.get(p.index)?.id ?? '-') }; };
  assert.deepEqual(at(blocks).seen, ['i0', 'i1', 'i2', 'i3']);
  /* One figure more before all of them: every number moves by one. By number the first picture would now stand at the new figure. */
  assert.deepEqual(at([fig('Rys. 10.6', 'A new one.'), ...blocks]).seen, ['-', 'i0', 'i1', 'i2', 'i3']);
  assert.deepEqual(at([fig(null, null, 'image'), ...blocks.slice(1)]).seen, ['-', 'i0', '-', 'i2', 'i3'], 'a bare "image" whose surroundings changed waits for a person, the other one stays');
  const same = [fig('Rys.', 'Same.'), para('a'), fig('Rys.', 'Same.')], sameItems = m.placesOf('p1', same).map((p, i) => m.itemFor(p, { id: `s${i}` }));
  assert.deepEqual([at(same, sameItems).seen, at([para('q'), ...same], sameItems).seen, at([same[0], ...same], sameItems).seen], [['s0', 's1'], ['s0', 's1'], ['-', '-', '-']], 'figures that say the same: by order while there are as many, else not at all');
  const fixedCaption = blocks.map((b, i) => (i === 1 ? fig('Rys. 6.4', 'A ray in a block of glass.') : b));
  assert.deepEqual(at(fixedCaption).seen, ['i0', 'i1', 'i2', 'i3'], 'a corrected caption: found by the label');
  const swapped = at([fig('Rys. 11.1', 'Something else.'), para('x')]);
  assert.deepEqual([swapped.seen, swapped.r.loose.length], [['-'], 4], 'nothing alike: shown nowhere, kept as loose');
  assert.deepEqual(at(blocks, items, 'new', new Set(['new'])).seen, ['i0', '-', '-', 'i3'], 'a part imported anew under another key: by its very words, a bare "image" not');
  assert.deepEqual(at([fig('Rys. 6.4', 'Quite another chapter.')], items, 'new', new Set(['new'])).seen, ['-'], '… and never by the label alone');
  ok('a picture finds its figure by its words, then its label — never by its number alone; without a place it is loose');

  /* -- 2. Files and figures ---------------------------------------------------------------------- */
  assert.deepEqual(['rys-6-4.png', 'Fig. 6.04.jpg', 'rysunek_3.svg', '6.4.png', '7.png', 'image6_4.png', 'page-6-4.png', 'fig6-4a.png', 'cover.jpg'].map(m.keyOfFile),
    ['figure 6.4', 'figure 6.4', 'figure 3', 'figure 6.4', null, null, null, 'figure 6.4a', null]);
  const none = () => false;
  const f = (path, size = 1000) => ({ path, size });
  let r = m.matchPictures(places, [f('OEBPS/images/lens.png'), f('rys-6-4.png'), f('cover.jpg'), f('huge.png', 60 * 1024 * 1024), f('scan.tiff'), f('text.xhtml')], none);
  assert.deepEqual(r.fits.map((x) => [x.place.label, x.path, x.by]), [['Rys. 6.4', 'rys-6-4.png', 'label'], ['Rys. 6.5', 'OEBPS/images/lens.png', 'name']]);
  assert.deepEqual([r.missing.length, r.loose.map((x) => x.path), r.tooBig.map((x) => x.path), r.others.map((x) => x.path)], [2, ['cover.jpg'], ['huge.png'], ['scan.tiff', 'text.xhtml']]);
  r = m.matchPictures(places, [f('a/lens.png'), f('b/lens.png'), f('rys-6-4.png'), f('rys_6_4.jpg')], none);
  assert.deepEqual(r.fits, [], 'two files alike: none is taken');
  r = m.matchPictures(places, [f('b/lens.png'), f('x/images/lens.png'), f('lens.webp')], none);
  assert.deepEqual(r.fits.map((x) => x.path), ['x/images/lens.png'], 'the path decides between two of the same name');
  assert.deepEqual(m.matchPictures(places, [f('lens.webp')], none).fits.map((x) => x.path), ['lens.webp'], 'the same name with another ending');
  const twice = [...m.placesOf('c1', [fig('Rys. 1', 'One.')]), ...m.placesOf('c2', [fig('Rys. 1', 'Two.')])];
  assert.deepEqual(m.matchPictures(twice, [f('rys-1.png')], none).fits, [], 'a label that stands twice names nothing');
  assert.deepEqual(m.matchPictures(twice, [f('rys-1.png')], (p) => p.part === 'c1').fits, [], '… also when one of the two has its picture');
  r = m.matchPictures(places, [f('rys-6-4.png')], (p) => p.label === 'Rys. 6.4');
  assert.deepEqual([r.fits.length, r.there.length, r.loose.length], [0, 1, 0], 'what is there is neither put again nor called useless');
  ok('files: by the name in the figure, then the label; whatever fits twice fits not at all');

  /* -- 3. What an e-book says itself ------------------------------------------------------------- */
  const page = `<html><head><title>x</title></head><body>
    <figure><img src="../images/a.png" alt="ray"/><figcaption><b>Rys. 6.4.</b> A ray in a glass block.</figcaption></figure>
    <p><img src="../images/b%20c.png"/></p><p class="caption">Rys. 6.5 A lens &amp; its focus.</p>
    <p>Words.</p><svg><image xlink:href="../images/d.jpg"/></svg><p>Only words here, and rys. 6.5 later.</p>
    <img src="http://example.org/x.png"/><!-- <img src="no.png"/> --></body></html>`;
  const hints = m.hintsOfPage('OEBPS/text/ch10.xhtml', page);
  assert.deepEqual([...hints].map(([k, v]) => [k, v.caption]), [['OEBPS/images/a.png', 'Rys. 6.4. A ray in a glass block.'], ['OEBPS/images/b c.png', 'Rys. 6.5 A lens & its focus.'], ['OEBPS/images/d.jpg', '']]);
  const above = m.hintsOfPage('p.xhtml', '<p>Rys. 1 One.</p><img src="1.png"/><p>Rys. 2 Two.</p><img src="2.png"/>');
  assert.deepEqual([...above].map(([k, v]) => [k, v.caption]), [['1.png', 'Rys. 1 One.'], ['2.png', 'Rys. 2 Two.']], 'a book with its captions above the pictures');
  r = m.matchPictures(m.placesOf('p', [fig('Rys. 6.4', 'x'), fig('Rys. 6.5', 'y'), fig(null, 'A quite long caption of its own.')]), [f('OEBPS/images/a.png'), f('OEBPS/images/b c.png'), f('q.png')], none, new Map([...hints, ['q.png', { caption: 'A quite long caption of its own.', alt: '' }]]));
  assert.deepEqual(r.fits.map((x) => [x.path, x.by]), [['OEBPS/images/a.png', 'caption'], ['OEBPS/images/b c.png', 'caption'], ['q.png', 'caption']]);
  ok('an e-book: which picture stands at which caption, read out of its pages as text');

  const zipOf = async (list) => new File([await m.zipStore(list.map(([name, data]) => ({ name, blob: new Blob([data]) })))], 'book.epub');
  const pack = await m.openPack([await zipOf([['OEBPS/text/ch10.xhtml', page], ['OEBPS/images/a.png', png(400, 300)]])]);
  assert.equal(pack.hints.size, 3);
  assert.equal((await pack.take('OEBPS/images/a.png')).type, 'image/png');
  await assert.rejects(m.openPack([await zipOf([['META-INF/encryption.xml', '<encryption/>'], ['OEBPS/images/a.png', png(4, 4)]])]), /protect/i);
  await assert.rejects(m.openPack([new File(['no zip'], 'x.zip')]), (e) => e.message !== '' && !/zip: /.test(e.message));
  ok('a protected e-book is refused, a broken ZIP says so in words');

  /* -- 4. Sizes, small images -------------------------------------------------------------------- */
  assert.deepEqual(m.pictureSize(png(640, 480)), { w: 640, h: 480 });
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, 1, 0x2c, 1, 0x90, 3, 0, 0]);
  assert.deepEqual(m.pictureSize(jpg), { w: 400, h: 300 });
  assert.deepEqual(m.pictureSize(new TextEncoder().encode('<svg xmlns="x" viewBox="0 0 120 60"></svg>')), { w: 120, h: 60 });
  assert.equal(m.pictureSize(new TextEncoder().encode('hello')), null);
  assert.deepEqual([[24, 18], [400, 300]].map(([w, h]) => m.maybeFormula(places[1], { w, h })), [true, false]);
  assert.equal(m.maybeFormula(places[0], { w: 24, h: 18 }), false, 'a figure with a label is a figure, however small');
  ok('the size out of the first bytes; a small picture without label and caption may be a formula');

  /* -- 5. What is read, what only editors see ----------------------------------------------------- */
  const said = (x) => m.said(x).text;
  assert.deepEqual(['A lens. (Image: images/lens.png)', '[image not included in EPUB]', 'images/f6-4.png', 'Image: f.png', 'Points above and below the axis.', 'A lens. The image was omitted by the converter.', undefined].map(said),
    ['A lens.', '', '', '', 'Points above and below the axis.', 'A lens.', '']);
  assert.match(m.said('A lens. (Image: images/lens.png)').note, /lens\.png/);
  assert.equal(m.said('Points above.').note, '');
  ok('no file name and no remark of a converter for readers; the words of the book and a real description stay');

  const known = (l) => ['rys. 6.4', 'rysunek 6.4', 'rysunku 6.4'].includes(l.toLowerCase());
  assert.deepEqual(m.mentions('See rys. 6.4, rysunek 6.4a and rys. 99.1; in 6.4 cases.', known).map((x) => [x.t, x.v]),
    [['text', 'See '], ['figure', 'rys. 6.4'], ['text', ', '], ['figure', 'rysunek 6.4a'], ['text', ' and rys. 99.1; in 6.4 cases.']]);
  assert.deepEqual(m.mentions('We configure 10 and brysk 3', () => true).filter((x) => x.t === 'figure'), []);
  ok('"rys. 6.4" in a sentence is a way to the figure when the text has it');

  /* -- 6. The run ---------------------------------------------------------------------------------- */
  const many = Array.from({ length: 25 }, (_, i) => fig(`Rys. ${i + 1}`, `Caption ${i + 1}.`));
  const store = (over = {}) => {
    const s = { libraryId: 'L', entries: [], files: new Set(), saves: 0, n: 0,
      all: () => s.entries, sync: async () => undefined, heavyMany: async () => [],
      upload: async () => { s.n += 1; const id = `F${s.n}`; s.files.add(id); return { file: id, type: 'image' }; },
      save: async (x) => { s.saves += 1; const e = { id: x.id ?? `e${s.saves}`, kind: x.kind, data: x.data }; s.entries = [...s.entries.filter((y) => y.id !== e.id), e]; return e; },
      removeFiles: async (list) => { for (const r of list) s.files.delete(r.file); }, ...over };
    return s;
  };
  const has = (s) => { const tf = m.figuresOfText([{ id: 'p', blocks: many }], m.itemsNow(s, 'T')); return { places: tf.places, has: (p) => tf.has(p), pics: tf.places.filter((p) => tf.has(p)?.file !== undefined).length }; };
  const take = async (path) => file(path, path.endsWith('.svg') ? '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><script>alert(1)</script></svg>' : png(300, 200), path.endsWith('.svg') ? 'image/svg+xml' : 'image/png');
  const listOf = (s, h = has(s)) => m.matchPictures(h.places, many.map((_, i) => f(`rys-${i + 1}.png`)), (p) => h.has(p)?.file !== undefined).fits.map((x) => ({ place: x.place, path: x.path, bytes: 1000 }));
  const s1 = store();
  let result = await m.putPictures({ store: s1, textId: 'T', put: listOf(s1), take, has: has(s1).has });
  assert.deepEqual([result.put, has(s1).pics, s1.saves, s1.entries.length], [25, 25, 3, 1], '25 pictures in one entry, named in three goes');
  assert.deepEqual([m.itemsNow(s1, 'T')[0].w, m.itemsNow(s1, 'T')[0].h], [300, 200]);
  /* The net goes away at the 13th file: twelve stay, nothing lies there that no entry names, and the same package goes on. */
  const s2 = store();
  const up = s2.upload; let calls = 0;
  s2.upload = async (x) => { calls += 1; if (calls === 13) throw new Error('no net'); return up(x); };
  await assert.rejects(m.putPictures({ store: s2, textId: 'T', put: listOf(s2), take, has: has(s2).has }), (e) => e instanceof m.PutStopped && e.put === 12);
  assert.deepEqual([has(s2).pics, s2.files.size, listOf(s2).length], [12, 12, 13]);
  await m.putPictures({ store: s2, textId: 'T', put: listOf(s2), take, has: has(s2).has });
  assert.deepEqual([has(s2).pics, s2.files.size, listOf(s2).length], [25, 25, 0]);
  /* The entry cannot be saved: the files go again. */
  const s3 = store({ save: async () => { throw new Error('refused'); } });
  await assert.rejects(m.putPictures({ store: s3, textId: 'T', put: listOf(s3), take, has: has(s3).has }));
  assert.equal(s3.files.size, 0, 'no file lies there that nobody can find');
  ok('a run that breaks off keeps what is done; the same package goes on; a failed save leaves no lost files');

  /* By hand: change, share, take away. */
  const h1 = has(s1), p0 = h1.places[0], before = h1.has(p0).file.file;
  await m.putPictures({ store: s1, textId: 'T', put: [{ place: p0, path: 'new.svg', bytes: 10 }], take, has: h1.has, over: true });
  assert.equal(s1.files.has(before), false, 'the picture that was exchanged is gone from the library');
  assert.equal(has(s1).has(p0).name, 'new.svg');
  await m.takeAway(s1, 'T', has(s1).has(p0));
  assert.deepEqual([has(s1).pics, s1.files.size], [24, 24]);
  const clean = await m.readyPicture(await take('x.svg'), false);
  assert.ok(!(await clean.file.text()).includes('script'), 'an SVG is cleaned before it is sealed');
  assert.equal(await m.readyPicture(file('x.png', 'not a picture'), false), null);
  /* Somebody else saved in the meantime. */
  const s4 = store(); const save = s4.save; let first = true;
  s4.save = async (x) => { if (first) { first = false; await save({ kind: 'figures', data: m.figuresData('T', [m.itemFor(p0, { id: 'other', name: 'o.png' })]) }); throw new m.WorkspaceError('stale', 'stale'); } return save(x); };
  await m.change(s4, 'T', (items) => [...items, m.itemFor(h1.places[1], { id: 'mine' })]);
  assert.deepEqual(m.itemsNow(s4, 'T').map((x) => x.id).sort(), ['mine', 'other'], 'the picture somebody else put in the meantime stays');
  /* Two devices made the first entry at the same moment: both are read, and what is taken away does not come back. */
  const s6 = store(); s6.entries = ['b', 'a'].map((id) => ({ id, kind: 'figures', data: m.figuresData('T', [m.itemFor(h1.places[id === 'a' ? 0 : 1], { id: `x${id}` })]) }));
  await m.takeAway(s6, 'T', m.itemsNow(s6, 'T').find((x) => x.id === 'xb'));
  assert.deepEqual(m.itemsNow(s6, 'T').map((x) => x.id), ['xa']);
  ok('by hand: put, changed, taken away; the old file goes with its picture; an SVG is cleaned; two at once lose nothing');

  /* Names an import brought without the files. */
  const s5 = store(), h5 = has(s5);
  assert.equal(await m.rememberNames(s5, 'T', [{ place: h5.places[3], name: 'pics/zz.png' }], h5.has), 1);
  const later = has(s5), named = m.withNames(later.places, later.has);
  assert.deepEqual(m.matchPictures(named, [f('zz.png')], (p) => later.has(p)?.file !== undefined).fits.map((x) => [x.place.n, x.by]), [[4, 'name']]);
  await m.putPictures({ store: s5, textId: 'T', put: [{ place: later.places[3], path: 'zz.png', bytes: 1 }], take, has: later.has });
  assert.equal(m.itemsNow(s5, 'T').length, 1, 'the remembered name became the picture');
  const newer = { text: 'T', later: 1, items: [{ id: 'a', part: 'p', n: 1, mark: '', later: 2 }] };
  assert.deepEqual(m.figuresData('T', m.readFigures(newer), newer), newer, 'what a newer app wrote stays');
  ok('names without files are remembered beside the text; unknown fields survive');

  /* -- 7. A book as converters really leave them (invented words, real shapes) ------------------------ */
  const made = (n, name) => ({ type: 'figure', label: `Ilustracja ${n} (red.)`, text: `⟦OBRAZEK EPUB: ${name}⟧`, alt: 'Obrazek z e-booka, nazwa pliku stoi obok' });
  const c1 = [made('6.4', 'p_31.jpg'), para('Rysunek 2.2'), para('A cat on a mat.')];
  const c6 = [
    para('Na rysunku 6.4 the raft floats, see also (rys. 2.2) and rys. 99.9.'), made('16.3', 'p_77.jpg'), made('16.4', 'p_78.jpg'), para('Rysunek 6.4'), para('A raft on a river.'),
    { type: 'page', page: '70' }, made('16.5', 'p_79.jpg'), { type: 'page', page: '71' }, para('Rys. 6.5. Two rafts.'), para('Rysunek 6.4 shows the raft again.'),
    para('We call it by the formula ⟦OBRAZEK EPUB: p_80.jpg⟧ where k counts the oars, and d = ⟦OBRAZEK EPUB: p_80.jpg⟧ t [obrazek EPUB: p_03.jpg].'),
    { type: 'table', columns: ['a'], rows: [['⟦OBRAZEK EPUB: p_74.jpg⟧']] }
  ];
  const chapter1 = m.placesOf('c1', c1), chapter6 = m.placesOf('c6', c6);
  assert.deepEqual([...chapter1, ...chapter6].map((p) => [p.label, p.key?.num ?? null, p.caption, p.names]), [
    ['Rysunek 2.2', '2.2', 'A cat on a mat.', ['p_31.jpg']], ['Ilustracja 16.3 (red.)', null, '', ['p_77.jpg']], ['Rysunek 6.4', '6.4', 'A raft on a river.', ['p_78.jpg']], ['Rys. 6.5', '6.5', 'Two rafts.', ['p_79.jpg']]],
  'the printed number out of the paragraph beside the figure, past a page mark; a converter\'s number names nothing');
  const bothParts = new Set(['c1', 'c6']), all6 = [...chapter1, ...chapter6].map((p, i) => m.itemFor(p, { id: `q${i}`, name: p.names[0], file: { file: `Q${i}`, type: 'image' } }));
  const meant = (label, items1 = all6) => { const x = m.figureMeant(label, chapter6, items1, 'c6', bothParts); return x === null ? null : 'item' in x ? x.item.name : x.place.names[0]; };
  assert.deepEqual(['rysunku 6.4', 'Rysunek 6.4', 'rys. 2.2', 'rys. 16.4', 'rys. 99.9', 'Ilustracja 6.4 (red.)'].map((l) => meant(l)), ['p_78.jpg', 'p_78.jpg', 'p_31.jpg', null, null, null], '"rysunek 6.4" is the printed one, not "Ilustracja 6.4 (red.)" of chapter one');
  assert.equal(m.figureMeant('rys. 6.4', chapter1, all6.filter((x) => x.part === 'c1'), 'c1', bothParts), null, 'without a picture of the printed one nothing else is opened in its place');
  assert.deepEqual(m.mentions(c6[0].text, (l) => meant(l) !== null).filter((x) => x.t === 'figure').map((x) => x.v), ['rysunku 6.4', 'rys. 2.2']);
  assert.deepEqual(m.mentions('Rysunek 6.4', () => true).map((x) => x.t), ['text'], 'the number under the figure is no way to itself');
  assert.deepEqual(['Rysunek 6.4', 'Rys. 3. A lens.', 'Rysunek 6.4 shows it', 'Rys. 4 A lens', 'Fig. 2.1: a ray', 'We see Rys. 3'].map((x) => m.printedIn(x)?.label ?? null), ['Rysunek 6.4', 'Rys. 3', null, 'Rys. 4', 'Fig. 2.1', null]);
  /* The same short number in every chapter: the one of the part one reads; from elsewhere none. */
  const short = ['k1', 'k2'].map((k) => m.placesOf(k, [fig(null, 'Rys. 1. Of ' + k), fig(null, 'Rys. 2. Only here ' + k)]));
  const shortItems = short.flat().filter((p) => p.n === 1 || p.part === 'k1').map((p, i) => m.itemFor(p, { id: `k${i}`, name: `${p.part}-${p.n}`, file: { file: `K${i}`, type: 'image' } }));
  const from = (label, part, places1) => { const x = m.figureMeant(label, places1, shortItems, part, new Set(['k1', 'k2', 'k3'])); return x === null ? null : 'item' in x ? x.item.name : `${x.place.part}-${x.place.n}`; };
  assert.deepEqual([from('rys. 1', 'k2', short[1]), from('rys. 1', 'k3', []), from('rys. 2', 'k3', [])], ['k2-1', null, 'k1-2']);
  /* Moved by one, the picture of 6.4 stays at 6.4. */
  assert.deepEqual(m.placeFigures(m.placesOf('c6', [made('16.1', 'p_70.jpg'), ...c6]), all6, 'c6', bothParts).at.get(3)?.name, 'p_78.jpg');
  ok('traps of real books: the printed number counts, a converter\'s own number never opens another picture, "Rys. 1" means the one of this chapter');

  for (const x of ['⟦OBRAZEK EPUB: p_78.jpg⟧', 'Obrazek z e-booka, nazwa pliku stoi obok', 'Oryginalny plik rysunku: p_01.jpg', 'Oryginalna grafika: p_01.jpg (leży w osobnym archiwum; nieopisana)', 'Rysunek z e-booka: p_22.jpg (leży gdzie indziej)', '[Obraz EPUB: front.jpg; identyfikator redakcyjny front-7]', 'Grafika źródłowa: p_03.jpg. Plik obrazu leży gdzie indziej; dodać później']) assert.equal(m.said(x).text, '', x);
  assert.equal(m.said('Rys. 1. A lens. Grafika źródłowa: p_03.jpg.').text, 'Rys. 1. A lens.');
  const two = m.placesOf('t', [fig(null, 'A caption. Plik EPUB: Images/p_03.jpg. Druga część (plik EPUB: Images/p_04.jpg).')])[0];
  assert.deepEqual(two.names, ['Images/p_03.jpg', 'Images/p_04.jpg']);
  const inText = m.namesInText(c6);
  assert.deepEqual(inText.map((x) => [x.name, x.index, x.count]), [['p_80.jpg', 10, 2], ['p_03.jpg', 10, 1], ['p_74.jpg', 11, 1]]);
  r = m.matchPictures([...chapter6, two], ['p_03.jpg', 'p_04.jpg', 'p_77.jpg', 'p_78.jpg', 'p_80.jpg', 'p_99.jpg'].map((n) => f(`OEBPS/Images/${n}`)), none, new Map(), inText);
  assert.deepEqual([r.fits.map((x) => [x.place.names[0], x.more ?? []]), r.inText.map((x) => [x.name, x.count]), r.missingInText.map((x) => x.name), r.loose.length], [[['p_77.jpg', []], ['p_78.jpg', []], ['Images/p_03.jpg', ['OEBPS/Images/p_04.jpg']]], [['p_80.jpg', 2], ['p_03.jpg', 1]], ['p_74.jpg'], 1]);
  const again = m.matchPictures([], [f('p_80.jpg'), f('p_03.jpg')], none, new Map(), inText, new Set(['p_80.jpg']));
  assert.deepEqual([again.inText.map((x) => x.name), again.loose, again.missingInText.map((x) => x.name)], [['p_03.jpg'], [], ['p_74.jpg']], 'what is there is not called useless');
  /* One file goes up once, whatever number of places show it; one formula heals them all; the text is not touched. */
  const s7 = store(), none7 = () => undefined;
  await m.putPictures({ store: s7, textId: 'T', take, has: none7, put: [...r.fits.map((x) => ({ place: x.place, path: x.path, bytes: 1, more: x.more })), ...r.inText.map((x) => ({ inText: x.name, path: x.path, bytes: 1 }))] });
  assert.deepEqual([s7.files.size, m.namesOfText(s7.entries, 'T').length, m.itemsNow(s7, 'T').find((x) => x.name.endsWith('p_03.jpg')).more.length], [5, 2, 1]);
  await m.putFormula(s7, 'T', 'Images/p_80.jpg', 'd = vt');
  assert.equal(m.namesOfText(s7.entries, 'T').find((x) => x.name === 'p_80.jpg').tex, 'd = vt');
  await m.putFormula(s7, 'T', 'p_77.jpg', 'n');
  assert.equal(m.texOf(chapter6[0], undefined, new Map(m.namesOfText(s7.entries, 'T').map((x) => [x.name, x]))), 'n', 'also at a figure that names the file');
  await m.takeAwayName(s7, 'T', 'p_80.jpg');
  assert.deepEqual(m.namesOfText(s7.entries, 'T').find((x) => x.name === 'p_80.jpg'), { name: 'p_80.jpg', tex: 'd = vt' });
  await m.takeAwayName(s7, 'T', 'p_03.jpg');
  assert.equal(s7.files.size, 4, 'a file that a figure still shows stays');
  await m.putFormula(s7, 'T', 'p_80.jpg', '');
  assert.equal(m.namesOfText(s7.entries, 'T').some((x) => x.name === 'p_80.jpg'), false);
  ok('pictures inside sentences: found, sent once, one formula for all places, taken back without a trace');

  const opf = (title, isbn) => m.bookNamed(`<package><metadata><dc:title id="t">${title}</dc:title><dc:identifier>urn:isbn:${isbn}</dc:identifier></metadata></package>`);
  assert.deepEqual(opf('Optics &amp; light', '978-83-01-23713-1'), { title: 'Optics & light', isbn: '9788301237131' });
  assert.deepEqual([m.anotherBook(opf('Chemistry of soils', '9788301237131'), 'Invented optics', ''), m.anotherBook(opf('Chemistry of soils', '9788301237131'), 'Invented optics', '83-01-23713-9'), m.anotherBook(opf('Optics for all', ''), 'Invented optics', ''), m.anotherBook(undefined, 'x', '')], [true, false, false, false]);
  ok('an e-book of another title is noticed: its file names would fit everywhere');

  /* -- 8. Public, and where the kind is not --------------------------------------------------------- */
  const withFile = { items: [{ file: { file: 'A' } }] };
  assert.throws(() => m.refusePictures(true, 'figures', withFile, undefined), /public/i);
  assert.doesNotThrow(() => { m.refusePictures(false, 'figures', withFile, undefined); m.refusePictures(true, 'figures', { items: [] }, withFile); m.refusePictures(true, 'figures', withFile, withFile); m.refusePictures(true, 'work', withFile, undefined); });
  assert.ok(m.KINDS.some((k) => k.kind === 'figures') && !m.isLibraryKind('figures') && !m.isWritingKind('figures'));
  for (const hidden of [{ items: [{ id: 'a', more: [withFile.items[0].file] }] }, { items: [], names: [{ name: 'f.png', file: withFile.items[0].file }] }])
    assert.throws(() => m.refusePictures(true, 'figures', hidden, undefined), undefined, 'a second file and a picture in a sentence are refused as well');
  ok('a public collection takes no picture; what is there may go; the kind is known but in no list and no export');
  console.log(`\n${passed} checks passed`);
} finally { await rm(workspace, { recursive: true, force: true }); }
process.exit(0);
