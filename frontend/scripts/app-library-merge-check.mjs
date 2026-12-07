/**
 * 2026-12-08 — DOPPELTE EINTRÄGE DER BIBLIOTHEK, nachgemessen (ohne Netz): was vorgeschlagen wird (ISBN zehn- gegen
 * dreizehnstellig, DOI, Titel mit Widerspruch oder ohne, Personen, „nicht dasselbe"), wie eine Kennung überall ersetzt wird
 * (Felder, Listen, Zapis; die Buchhaltung `_merged`/`_notSame` nicht), was der Bleibende übernimmt.
 */
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { useLocale } from './i18n-node.mjs';

await useLocale('pl');
const workspace = await mkdtemp(join(tmpdir(), 'app-libmerge-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `export * from '${app}library/libraryDuplicates';\n`);
await build({ entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic', loader: { '.css': 'empty' } });
const M = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let passed = 0;
let failed = 0;
const check = (name, fn) => { try { fn(); passed += 1; console.log(`ok   ${name}`); } catch (e) { failed += 1; console.log(`FAIL ${name}: ${e.message}`); } };

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const work = (id, data) => ({ id, kind: 'work', data });

try {
  check('ISBN: ten and thirteen digits are the same book; a different volume is not', () => {
    const pairs = M.duplicatePairs([work(A, { title: 'Jezus z Nazaretu', isbn: '0-306-40615-2' }), work(B, { title: 'Jesus von Nazareth', isbn: '978-0-306-40615-7' })]);
    assert.equal(pairs.length, 1);
    assert.equal(pairs[0].why, 'isbn');
    assert.equal(pairs[0].sure, true);
    assert.equal(M.duplicatePairs([work(A, { isbn: '978-0-306-40615-7', volume: '1' }), work(B, { isbn: '978-0-306-40615-7', volume: '2' })]).length, 0);
  });
  check('title: same title and nothing contradicting → probable; another year or other authors → not', () => {
    const p = M.duplicatePairs([work(A, { title: 'Wyznania', year: '1987' }), work(B, { title: 'wyznania!', authors: [C] })]);
    assert.equal(p.length, 1);
    assert.equal(p[0].sure, false);
    assert.equal(M.duplicatePairs([work(A, { title: 'Wyznania', year: '1987' }), work(B, { title: 'Wyznania', year: '2001' })]).length, 0);
    assert.equal(M.duplicatePairs([work(A, { title: 'Wyznania', authors: [A] }), work(B, { title: 'Wyznania', authors: [C] })]).length, 0);
  });
  check('DOI with or without https://doi.org/; persons by name; "not the same" is never suggested again', () => {
    assert.equal(M.duplicatePairs([work(A, { doi: '10.1000/xyz' }), work(B, { doi: 'https://doi.org/10.1000/XYZ' })])[0].why, 'doi');
    assert.equal(M.duplicatePairs([{ id: A, kind: 'person', data: { name: 'Józef Ratzinger' } }, { id: B, kind: 'person', data: { givenNames: 'Jozef', surname: 'Ratzinger' } }]).length, 1);
    assert.equal(M.duplicatePairs([work(A, { isbn: '978-0-306-40615-7', _notSame: [B] }), work(B, { isbn: '978-0-306-40615-7' })]).length, 0);
  });
  check('swapId: fields, lists, markup — not the bookkeeping; unchanged stays the same object', () => {
    const data = { work: A, authors: [A, C], body: `Zob. [@${A.toUpperCase()}, s. 3].`, _merged: [A], items: [{ ref: A }] };
    const out = M.swapId(data, A, B);
    assert.equal(out.work, B);
    assert.deepEqual(out.authors, [B, C]);
    assert.equal(out.body, `Zob. [@${B}, s. 3].`);
    assert.deepEqual(out._merged, [A]);
    assert.equal(out.items[0].ref, B);
    const same = { title: 'x', list: [C] };
    assert.equal(M.swapId(same, A, B), same);
  });
  check('mergeEntryData: empty fields filled, lists united, two ISBN joined, nothing said overwritten', () => {
    const out = M.mergeEntryData('work', { title: 'Wyznania', authors: [A], isbn: '978-0-306-40615-7', year: '' }, { title: 'Confessiones', authors: [C], isbn: '978-0-19-283372-3', year: '1987', _aliases: ['x'] });
    assert.equal(out.title, 'Wyznania');
    assert.deepEqual(out.authors, [A, C]);
    assert.equal(out.isbn, '978-0-306-40615-7, 978-0-19-283372-3');
    assert.equal(out.year, '1987');
    assert.equal(out._aliases, undefined);
  });
} finally {
  await rm(workspace, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
