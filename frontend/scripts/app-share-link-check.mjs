/**
 * 2026-12-28 — SHARE BY LINK AND SHEET MUSIC ON THE SCREEN (documentation/LITURGY.md, „Share by link", „Sheet music on the screen"; MUSIC.md, „Sheet music as pages").
 * Pure: which sheet music belongs to what is shown, going on and back through it, the sealed pieces of a page, scans. In a browser: files of sheet music as pictures of
 * pages — a PDF the browser printed against the page it printed, and small files made here by hand — and the screen in several sizes. Everything is invented.
 *
 *   node scripts/app-share-link-check.mjs [shots-dir]
 */
import { useLocale } from './i18n-node.mjs';
import { build } from 'esbuild';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deflateSync } from 'node:zlib';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

await useLocale('pl');
const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = process.argv[2] ?? null;
if (SHOTS !== null) await mkdir(SHOTS, { recursive: true });
let failed = 0, passed = 0;
const check = (name, got, want = true) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; return; }
  failed += 1; console.error('FAIL ' + name + '\n  got  ' + JSON.stringify(got)?.slice(0, 600) + '\n  want ' + JSON.stringify(want)?.slice(0, 600));
};
const work = await mkdtemp(join(tmpdir(), 'app-share-link-'));
const channel = globalThis.BroadcastChannel;
globalThis.BroadcastChannel = undefined;
try {
  const root = resolve(HERE, '../src/app').replaceAll('\\', '/'), entry = join(work, 'entry.ts');
  await writeFile(entry, ['library/liturgy/show/sheets', 'library/liturgy/show/steps', 'library/liturgy/show/sheetBook', 'library/liturgy/show/together', 'library/liturgy/show/SheetView', 'music/sheet/fax', 'music/sheet/sheetKind'].map((f) => "export * from '" + root + '/' + f + "';").join('\n'));
  await build({ entryPoints: [entry], outfile: join(work, 'check.mjs'), bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [resolve(HERE, '../node_modules')], loader: { '.css': 'empty' }, banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
    define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, logLevel: 'error' });
  const m = await import(pathToFileURL(join(work, 'check.mjs')).href);

  /* -- Which sheet music belongs to it ---------------------------------------------------------------- */
  const L = 'lib-a', media = (name, mime) => ({ file: 'm-' + name, name, mime, size: 10 });
  const e = (id, kind, data) => ({ id, kind, data, libraryId: L });
  const all = [
    e('t1', 'lit_text', { id: 'song.harbour', title: 'Harbour song', edition_id: 'ed.a' }), e('t2', 'lit_text', { id: 'song.bell', title: 'Bell song', edition_id: 'ed.a' }),
    e('p1', 'work', { workType: 'piece', title: 'Harbour piece', words: ['t1'] }),
    e('s1', 'work', { workType: 'score', title: 'Harbour for organ', piece: ['p1'], files: [{ id: 'f1', label: 'organ', file: media('organ.pdf', 'application/pdf') }, { id: 'f2', label: '', file: media('organ.musicxml', 'application/xml') }] }),
    e('s2', 'work', { workType: 'score', title: 'Harbour for choir', piece: ['p1'], files: [{ id: 'f1', label: '', file: media('choir.png', 'image/png') }] })
  ];
  const music = [{ part: 0, libraryId: L, text: 'song.harbour' }, { part: 1, libraryId: L, text: 'song.bell' }, { part: 2, libraryId: L, text: 'song.harbour' }];
  const refs = m.sheetsOf(music, all);
  check('all files of the scores of the piece with these words, once', refs.map((r) => [r.entry, r.media.name, r.kind, r.parts]), [['s1', 'organ.pdf', 'pdf', [0, 2]], ['s1', 'organ.musicxml', 'none', [0, 2]], ['s2', 'choir.png', 'image', [0, 2]]]);
  const shown = m.shownOf(refs);
  check('what has no pages is not offered as pages', shown.map((r) => r.media.name), ['organ.pdf', 'choir.png']);
  const step = (n) => ({ lines: [{ segs: [{ text: 'line ' + n }] }] });
  const bare = { v: 1, title: 'x', language: 'en', parts: [{ title: 'a', steps: [step(1), step(2)] }, { title: 'b', steps: [step(3)] }, { title: 'c', steps: [] }] };
  const placed = m.withSheets(bare, shown);
  check('each part knows its sheet music, one without any stays as it was', placed.parts.map((p) => p.sheets ?? null), [[0, 1], null, [0, 1]]);
  const look = { get: (id) => all.find((x) => x.id === id) };
  check('one score shows only its own files', m.sheetsOf(m.sourceOfWork(all[3], L, all, look, () => null).music, all).map((r) => r.entry), ['s1', 's1']);
  const piece = m.sourceOfWork(all[2], L, all, look, () => ({ part: { title: 'w', steps: [step(1)] }, editions: ['ed.a'], language: 'en-GB' }));
  check('a piece: all its scores, with its words and the edition they are from', [m.sheetsOf(piece.music, all).length, piece.doc.parts[0].steps.length, piece.doc.language, piece.from], [3, 1, 'en', [{ libraryId: L, edition: 'ed.a' }]]);
  check('kinds of files', [['application/pdf', 'a'], ['', 'A.PDF'], ['image/jpeg', 'x.jpg'], ['audio/midi', 'x.mid'], ['application/xml', 'x.musicxml']].map(([a, b]) => m.sheetKind(a, b)), ['pdf', 'pdf', 'image', 'none', 'none']);

  /* -- On and back, what the leader sends ------------------------------------------------------------- */
  const pg = (id) => ({ id, w: 100, h: 140, mime: 'image/webp', size: 5 });
  const doc = { ...placed, sheets: [{ title: 'organ', pages: [pg('1'), pg('2')] }, { title: 'choir', pages: [pg('3')] }] };
  const walk = (at, by) => { const out = []; for (let i = 0; i < 20 && at !== null; i += 1) { out.push(at.sheet === null ? at.place.part + '.' + at.place.step : at.place.part + ':' + at.sheet.sheet + '/' + at.sheet.page); at = m.whereAfter(doc, at, by); } return out; };
  check('through the words; what has only sheet music shows it', walk({ place: m.START, sheet: null }, 1), ['0.0', '0.1', '1.0', '2:0/0', '2:0/1']);
  check('through the pages, and where there are none, the words', walk({ place: m.START, sheet: { sheet: 0, page: 0 } }, 1), ['0:0/0', '0:0/1', '1.0', '2:0/0', '2:0/1']);
  check('and back, from the last page', walk({ place: { part: 2, step: 0, line: 0 }, sheet: { sheet: 0, page: 1 } }, -1), ['2:0/1', '2:0/0', '1.0', '0.1', '0.0']);
  const now = { place: { part: 2, step: 0, line: 0 }, mark: true, paused: false, sheet: { sheet: 1, page: 0 } };
  check('the place of the leader there and back', m.nowOf(JSON.parse(JSON.stringify(m.bodyOf(now)))), now);
  check('an older leader without sheet music', m.nowOf({ p: [0, 1, 2], m: 1 }), { place: { part: 0, step: 1, line: 2 }, mark: true, paused: false });
  check('nonsense opens nothing', [m.nowOf(null), m.nowOf({ p: [0, -1, 0] }), m.nowOf({ p: [0, 0, 0], s: [1.5, 0] }).sheet ?? null], [null, null, null]);
  check('the document in pieces is the same one', m.docOf(m.piecesOf(doc)), doc);
  check('… and with one missing it is none', m.docOf(m.piecesOf({ ...doc, title: 'x'.repeat(30000) }).slice(1)), null);

  /* -- The sealed pieces of a page ---------------------------------------------------------------------- */
  const key = crypto.getRandomValues(new Uint8Array(32)), sid = '01a00000-0000-7000-8000-0000000000aa', fid = '01a00000-0000-7000-8000-0000000000bb';
  const pk = await m.pageKey(key, sid, fid), other = await m.pageKey(key, sid, fid.replace('bb', 'bc'));
  const plain = crypto.getRandomValues(new Uint8Array(5000)), a = await m.sealPiece(pk, sid, fid, 0, 2, plain), z = await m.sealPiece(pk, sid, fid, 1, 2, plain);
  const opens = (...args) => m.openPiece(...args).then((x) => Buffer.compare(Buffer.from(x), Buffer.from(plain)) === 0, () => 'refused');
  check('a piece opens with its key', await opens(pk, sid, fid, 0, 2, a));
  check('not another file, not another place, not cut short, not another key', [await opens(other, sid, fid, 0, 2, a), await opens(pk, sid, fid, 1, 2, a), await opens(pk, sid, fid, 0, 2, z), await opens(pk, sid, fid, 0, 1, a), await opens(key, sid, fid, 0, 2, a)], Array(5).fill('refused'));
  check('how many pieces', [0, 1, m.PIECE_BYTES, m.PIECE_BYTES + 1].map(m.pieceCount), [1, 1, 1, 2]);

  /* -- What fits on the screen --------------------------------------------------------------------------- */
  const paper = Array.from({ length: 3 }, () => ({ w: 210, h: 297 }));
  const say = (s) => s.map((x) => x.pages.join('+') + (x.wide ? '@' + x.top.toFixed(2) : ''));
  check('two pages side by side on a wide screen', say(m.stopsOf(paper, 1700, 1000, true)), ['0+1', '2']);
  check('one on a phone', say(m.stopsOf(paper, 380, 700, true)), ['0', '1', '2']);
  const low = m.stopsOf(paper, 820, 340, true).filter((s) => s.pages[0] === 0), tall = (820 * 297) / 210;
  check('slices on a low screen: from the top to the foot, each overlapping the one before', [low[0].top, Math.abs(low.at(-1).top + 340 / tall - 1) < 1e-9, low.every((s, i) => i === 0 || (s.top - low[i - 1].top) * tall <= 340 * 0.87)], [0, true, true]);

  /* -- Scans ------------------------------------------------------------------------------------------------ */
  const FAX = { g4: '////8hMreVvhBhBhBycMgDeRApVRSqi86+dfOvaCDaCDaCDk4ZAG8hM6ikUzqKRTOosc6451x7QQbQQbUnDIA3kszqKRTOopFOOONpqThkAbyaZW+I5OGQBvH//kJlbyt8IMIMIOThkAbyIFKqKVUXnXzr517QQbQQbQQcnDIA3kJnUUimdRSKZ1FjnXHOuPaCDaCDak4ZAG8lmdRSKZ1FIpxxxtNScMgDeTTK3xHJwyAN4//8hMreVvhBhBhBycMgDeRApVRSqi86+dfOvaCDaCDaCDk4ZAG8hM6ikUzqKRTOosc6451x7QQbQQbUnDIA3kszqKRTOopFOOONpqThkAbyaZW+I5OGQBvH//kJlbyt8IMIMIOThkAbyIFKqKVUXnXzr517QQbQQbQQcnDIA3kJnUUimdRSKZ1FjnXHOuPaCDaCDak4ZAG8lmdRSKZ1FIpxxxtNScMgDeTTK3xHJwyAN487FQZ4/wAQAQ',
    g3: 'AAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAEJret6wAABLkSkSkSAAThkAb0AARAqqKqiqoABEC64oLriguuKAAEuWhCZaEJloQkAAThkAb0AAQnqKKeoop6ijYABKRdcUF1xQUbAASotCEy0ITISAAE4ZAG9AAEs9RRT1FFMUAABSxVUXcwAATIiUt0AAThkAb0AATTW/aAAAV5gAV5gAThkAb0AAV5gAV5gAV5gAV5gAV5gAV5gAV5gAV5gAV5gAV5gAV5gAV5gAV5gAV5gAV5gAQmt63rAAAEuRKRKRIABOGQBvQABECqoqqKqgAEQLriguuKC64oAAS5aEJloQmWhCQABOGQBvQABCeoop6iinqKNgAEpF1xQXXFBRsABKi0ITLQhMhIAAThkAb0AASz1FFPUUUxQAAFLFVRdzAABMiJS3QABOGQBvQABNNb9oAABXmABXmABOGQBvQABXmABXmABXmABXmABXmABXmABXmABXmABXmABXmABXmABXmABXmABXmABXmABCa3resAAAS5EpEpEgAE4ZAG9AAEQKqiqoqqAARAuuKC64oLrigABLloQmWhCZaEJAAE4ZAG9AAEJ6iinqKKeoo2AASkXXFBdcUFGwAEqLQhMtCEyEgABOGQBvQABLPUUU9RRTFAAAUsVVF3MAAEyIlLdAAE4ZAG9AAE01v2gAAFeYAFeYAE4ZAG9AAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAFeYAEJret6wAABLkSkSkSAAThkAb0AARAqqKqiqoABEC64oLriguuKAAEuWhCZaEJloQkAAThkAb0AAQnqKKeoop6ijYABKRdcUF1xQUbAASotCEy0ITISAAE4ZAG9AAEs9RRT1FFMUAABSxVUXcwAATIiUt0AAThkAb0AATTW/aAAAV5gAV5gAThkAb0AAV5gAV5gAV5gAdioM4sAAV5gAV5gAV5gAV5gAV5gAV5gAV5g',
    g32d: 'AAGvMAFAAa8wAUABrzABQAGvMAFAAa8wAUABrzABQAGvMAFAAa8wAUABrzABQAGvMAFAAa8wAUABrzABQAGvMAFAAa8wAUABhNb1vWAAAQQYQYQcAAGcMgDegAERApVRSqiwAYgXXFBdcUF1xQABNBBtBBtBBwABnDIA3oABEJnUUimdRSKZ1FgAAZSLriguuKCjYAE0EG0EG1ABnDIA3oABEszqKRTOopFOAAGliqou5gABNNQAAZwyAN6AARNMrfABrzABQAGcMgDegAEMAAGvMAFAAa8wAUABrzABQAGvMAFAAa8wAUABrzABQAGvMAFAAYTW9b1gAAEEGEGEHAABnDIA3oABEQKVUUqosAGIF1xQXXFBdcUAATQQbQQbQQcAAZwyAN6AARCZ1FIpnUUimdRYAAGUi64oLrigo2ABNBBtBBtQAZwyAN6AARLM6ikUzqKRTgABpYqqLuYAATTUAAGcMgDegAETTK3wAa8wAUABnDIA3oABDAABrzABQAGvMAFAAa8wAUABrzABQAGvMAFAAa8wAUABrzABQAGE1vW9YAABBBhBhBwAAZwyAN6AAREClVFKqLABiBdcUF1xQXXFAAE0EG0EG0EHAAGcMgDegAEQmdRSKZ1FIpnUWAABlIuuKC64oKNgATQQbQQbUAGcMgDegAESzOopFM6ikU4AAaWKqi7mAAE01AABnDIA3oABE0yt8AGvMAFAAZwyAN6AAQwAAa8wAUABrzABQAGvMAFAAa8wAUABrzABQAGvMAFAAa8wAUABhNb1vWAAAQQYQYQcAAGcMgDegAERApVRSqiwAYgXXFBdcUF1xQABNBBtBBtBBwABnDIA3oABEJnUUimdRSKZ1FgAAZSLriguuKCjYAE0EG0EG1ABnDIA3oABEszqKRTOopFOAAGliqou5gABNNQAAZwyAN6AARNMrfABrzABQAGcMgDegAEMAAGvMAFAAexUGcWAAQwAAa8wAUABrzABQAGvMAFA' };
  const bytes = (b64) => new Uint8Array(Buffer.from(b64, 'base64'));
  const shape = (k) => ({ k, columns: 200, rows: 160, align: false, black: false });
  for (const [name, k] of [['g4', -1], ['g3', 0], ['g32d', 1]]) check('a scan packed as ' + name + ' gives the same picture', createHash('sha256').update(m.unfax(bytes(FAX[name]), shape(k)) ?? '').digest('hex').slice(0, 16), 'd0aa820c611cf7d7');
  check('rubbish is not a picture', m.unfax(new Uint8Array([255, 1, 2, 3, 77, 0, 0]), shape(0)), null);

  /* -- In the browser: files as pages ------------------------------------------------------------------------ */
  if (findBrowser() === null) throw new Error('no browser found');
  const page = await buildPage(work, 'sheetPdf', join(HERE, 'harness/sheetPdf.tsx'), { lang: 'pl' });
  const staves = Array.from({ length: 6 }, (_, s) => Array.from({ length: 5 }, (_, l) => '<path d="M60 ' + (200 + s * 130 + l * 9) + 'H734" stroke="#000" stroke-width="1.2"/>').join('') + Array.from({ length: 9 }, (_, n) => '<ellipse cx="' + (110 + n * 68) + '" cy="' + (200 + s * 130 + ((n * 5 + s) % 9) * 4.5) + '" rx="6.5" ry="4.8" transform="rotate(-20 ' + (110 + n * 68) + ' ' + (200 + s * 130 + ((n * 5 + s) % 9) * 4.5) + ')"/><path d="M' + (116 + n * 68) + ' ' + (198 + s * 130 + ((n * 5 + s) % 9) * 4.5) + 'v-32" stroke="#000" stroke-width="1.4"/>').join('')).join('');
  const printed = join(work, 'printed.html');
  await writeFile(printed, '<!doctype html><meta charset="utf-8"><style>@page{size:794px 1123px;margin:0}html,body{margin:0;background:#fff}svg{position:absolute;left:0;top:0}h1{position:absolute;left:60px;top:60px;margin:0;font:bold 34px Georgia,serif}p{position:absolute;left:60px;top:120px;margin:0;font:18px Arial,sans-serif}i{position:absolute;left:480px;top:122px;font:italic 17px "Times New Roman",serif}</style><h1>Zażółć przystań</h1><p>Dzwon zawołał w białej mgle, 3/4</p><i>andante, ma non troppo</i><svg width="794" height="1123">' + staves + '</svg>');
  const b = await launch({ page: printed, width: 794, height: 1123 });
  try {
    await b.size(794, 1123); await b.open('', 700);
    const seen = (await b.send('Page.captureScreenshot', { format: 'png' })).result.data, file = (await b.send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 })).result.data;
    await b.send('Page.navigate', { url: pathToFileURL(page).href + '?lang=pl' });
    check('the page opens', await b.until("document.body.id === 'ready'", 20000));
    const pages = (data, kind = 'pdf', type = 'application/pdf') => b.eval('pages(' + JSON.stringify(Buffer.isBuffer(data) ? data.toString('base64') : data) + ', ' + JSON.stringify(kind) + ', ' + JSON.stringify(type) + ')');
    const own = await pages(file);
    check('a PDF printed by the browser is drawn', [own.ok, own.why ?? '', own.pages?.length], [true, '', 1]);
    if (own.ok) {
      const c = await b.eval('compare(' + JSON.stringify('data:image/png;base64,' + seen) + ', ' + JSON.stringify(own.pages[0].url) + ', 794, 1123)');
      check('… and looks like the page that was printed (' + JSON.stringify(c) + ')', c.ink > 8000 && c.missing / c.ink < 0.01 && c.extra / c.ink < 0.01);
      check('… as a picture with a long side of 2300 dots', [Math.max(own.pages[0].w, own.pages[0].h), own.pages[0].type], [2300, 'image/webp']);
    }

    /* Small files, made here. */
    const pdf = (pageMore, content, objects = []) => {
      const parts = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')], at = [];
      const kids = [3, ...objects.flatMap((o, i) => (typeof o === 'string' && o.includes('/Type /Page ') ? [5 + i] : []))];
      let size = parts[0].length;
      const put = (n, ...body) => { const o = Buffer.concat([Buffer.from(n + ' 0 obj\n'), ...body.map((x) => (Buffer.isBuffer(x) ? x : Buffer.from(x, 'latin1'))), Buffer.from('\nendobj\n')]); at[n] = size; size += o.length; parts.push(o); };
      const stream = (dict, data) => ['<< ' + dict + ' /Length ' + data.length + ' >>\nstream\n', data, '\nendstream'];
      const text = Buffer.from(content, 'latin1');
      put(1, '<< /Type /Catalog /Pages 2 0 R >>');
      put(2, '<< /Type /Pages /Count ' + kids.length + ' /Kids [' + kids.map((n) => n + ' 0 R').join(' ') + '] >>');
      put(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 300] /Contents 4 0 R ' + pageMore + ' >>');
      put(4, ...stream('/Filter /FlateDecode', deflateSync(text)));
      objects.forEach((o, i) => put(5 + i, ...(typeof o === 'string' ? [o] : stream(o.dict, o.data))));
      const count = 5 + objects.length;
      parts.push(Buffer.from('xref\n0 ' + count + '\n0000000000 65535 f \n' + Array.from({ length: count - 1 }, (_, i) => String(at[i + 1]).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + count + ' /Root 1 0 R >>\nstartxref\n' + size + '\n%%EOF\n'));
      return Buffer.concat(parts);
    };
    const probe = async (name, data, at, want) => { const r = await pages(data); check(name, r?.ok ? await b.eval('probe(' + JSON.stringify(r.pages[0].url) + ', ' + JSON.stringify(at) + ')') : r?.why ?? r, want); return r; };
    await probe('a black box where it stands', pdf('', '0 g 20 240 40 40 re f'), [[0.2, 0.13], [0.8, 0.13], [0.2, 0.87], [0.8, 0.87]], '1000');
    const turned = await probe('a page turned by 90°', pdf('/Rotate 90', '0 g 20 240 40 40 re f'), [[0.87, 0.2], [0.13, 0.2], [0.87, 0.8], [0.13, 0.8]], '1000');
    check('… lies on its side', turned.ok && turned.pages[0].w > turned.pages[0].h);
    await probe('only the part of the paper that is meant', pdf('/CropBox [0 200 100 300]', '0 g 20 240 40 40 re f'), [[0.4, 0.4], [0.9, 0.9]], '10');
    await probe('a clip, a transformation, a form inside', pdf('/Resources << /XObject << /F 5 0 R >> >>', 'q 0 0 100 300 re W n 0 g 0 100 200 40 re f Q q 1 0 0 1 100 0 cm /F Do Q', [{ dict: '/Type /XObject /Subtype /Form /BBox [0 0 50 50] /Matrix [1 0 0 1 10 10]', data: Buffer.from('0 g 0 0 200 200 re f') }]), [[0.25, 0.6], [0.75, 0.6], [0.65, 0.9], [0.9, 0.9], [0.65, 0.7]], '10100');
    await probe('letters drawn by the file itself (Type 3)', pdf('/Resources << /Font << /T 5 0 R >> >>', 'BT /T 100 Tf 20 180 Td (ab) Tj ET', ['<< /Type /Font /Subtype /Type3 /FontBBox [0 0 1000 1000] /FontMatrix [0.001 0 0 0.001 0 0] /FirstChar 97 /LastChar 98 /Widths [800 800] /Encoding << /Type /Encoding /Differences [97 /box /none] >> /CharProcs << /box 6 0 R /none 7 0 R >> /Resources << >> >>', { dict: '', data: Buffer.from('800 0 0 0 600 600 d1 0 0 600 600 re f') }, { dict: '', data: Buffer.from('800 0 d0 0 0 100 600 re f') }]), [[0.2, 0.3], [0.52, 0.3], [0.7, 0.3], [0.2, 0.15]], '1100');
    await probe('a small picture written into the page', pdf('', 'q 100 0 0 100 50 100 cm BI /W 8 /H 2 /BPC 1 /CS /G /F /AHx ID F00F> EI Q 0 g 0 0 200 20 re f'), [[0.35, 0.42], [0.65, 0.42], [0.35, 0.58], [0.65, 0.58], [0.5, 0.98]], '01101');
    await probe('a scan', pdf('/Resources << /XObject << /S 5 0 R >> >>', 'q 200 0 0 160 0 140 cm /S Do Q', [{ dict: '/Type /XObject /Subtype /Image /Width 200 /Height 160 /BitsPerComponent 1 /ColorSpace /DeviceGray /Filter /CCITTFaxDecode /DecodeParms << /K -1 /Columns 200 /Rows 160 >>', data: Buffer.from(FAX.g4, 'base64') }]), [[24 / 200, 32 / 300], [34 / 200, 40 / 300], [0.12, 0.8]], '100');
    await probe('a stamp upon the page (annotation)', pdf('/Annots [<< /Type /Annot /Subtype /Stamp /Rect [100 100 160 160] /F 4 /AP << /N 5 0 R >> >> << /Type /Annot /Subtype /Link /Rect [0 0 50 50] >>]', '0 g 0 280 10 10 re f', [{ dict: '/Type /XObject /Subtype /Form /BBox [0 0 10 10]', data: Buffer.from('0 g 0 0 10 10 re f') }]), [[0.65, 0.57], [0.1, 0.95]], '10');
    check('every page of several', (await pages(pdf('', '0 g 20 240 40 40 re f', Array(2).fill('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 300] /Contents 4 0 R >>')))).pages?.length, 3);
    /* What cannot be drawn faithfully is said, never drawn wrong. */
    const no = async (name, data, kind, type) => { const r = await pages(data, kind, type); check(name + ' is refused', [r.ok, r.name], [false, 'PdfUnsupported']); };
    await no('a font that is not in the file', pdf('/Resources << /Font << /T << /Type /Font /Subtype /TrueType /BaseFont /ZzUnknownNotes >> >> >>', 'BT /T 40 Tf 20 180 Td (a) Tj ET'));
    await no('a file that is no PDF', Buffer.from('not a file of notes at all'));
    await no('half a file', pdf('', '0 g 20 240 40 40 re f').subarray(0, 120));
    await no('a file with a password', Buffer.from(pdf('', '0 g 0 0 9 9 re f').toString('latin1').replace('/Root 1 0 R', '/Root 1 0 R /Encrypt << /Filter /Standard /V 1 /R 2 /O <00> /U <00> /P -4 >>'), 'latin1'));
    await no('a photograph that is none', Buffer.from('nothing'), 'image', 'image/jpeg');

    /* -- On the screen ----------------------------------------------------------------------------------------- */
    const LOOK = "(() => { const s = document.querySelector('.lit-show'), body = s.querySelector('.lit-show-body').getBoundingClientRect(), wide = s.querySelector('.lit-sheet-stage.is-wide') !== null; const p = [...s.querySelectorAll('.lit-page')].map((x) => { const r = x.getBoundingClientRect(); return { n: Number(x.dataset.sheetPage), l: r.left, r: r.right, t: r.top, b: r.bottom }; }); return { how: s.dataset.show, stop: s.dataset.showStop, pages: p.map((x) => x.n), inside: p.every((x) => x.l >= -1 && x.r <= innerWidth + 1 && (wide || (x.t >= body.top - 1 && x.b <= body.bottom + 1))), apart: p.length < 2 || p[1].l >= p[0].r - 1, large: p.length === 0 ? 0 : Math.max((p.at(-1).r - p[0].l) / innerWidth, (p[0].b - p[0].t) / body.height), over: document.documentElement.scrollWidth > innerWidth }; })()";
    const A4 = [1, 2, 3].map(() => ({ w: 1626, h: 2300 }));
    for (const [w, h, first] of [[320, 568, 1], [390, 844, 1], [844, 390, 1], [768, 1024, 1], [1280, 720, 1], [1920, 1080, 2]]) {
      const name = w + '×' + h;
      await b.size(w, h, w < 900);
      await b.eval('localStorage.clear(); screen(' + JSON.stringify(A4) + ', true)');
      check(name + ': begins with the words', await b.until("document.querySelector('.lit-show')?.dataset.show !== 'sheet' && document.querySelector('.lit-show-row') !== null", 4000));
      await b.key('m');
      check(name + ': „m" changes to the sheet music', await b.until("document.querySelector('[data-show=sheet] .lit-page[data-loaded]') !== null", 5000));
      await b.sleep(80);
      let v = await b.eval(LOOK);
      if (SHOTS !== null) await b.shot(join(SHOTS, 'sheet-' + w + '.png'));
      const seenPages = new Set(v.pages), count = Number(v.stop.split('/')[1]);
      check(name + ': pages inside, apart, as large as the screen allows', [v.inside, v.apart, v.large > 0.85, v.over], [true, true, true, false]);
      if (h < 500) check(name + ': a low screen shows a page over its whole width, in slices', [v.pages, count > 6], [[0], true]);
      if (first === 2) check(name + ': two pages side by side', v.pages, [0, 1]);
      for (let i = 1; i < count; i += 1) { await b.key('ArrowRight'); await b.sleep(40); v = await b.eval(LOOK); v.pages.forEach((x) => seenPages.add(x)); check(name + ': still inside', v.inside); }
      check(name + ': all pages, one after another', [[...seenPages].sort(), v.stop], [[0, 1, 2], count + '/' + count]);
      await b.key('ArrowRight'); await b.sleep(60);
      check(name + ': after the last page the next song', await b.eval("document.querySelector('.lit-show-top').textContent.includes('Dzwon') && document.querySelector('.lit-show').dataset.show !== 'sheet'"));
      await b.key('ArrowLeft'); await b.sleep(60);
      check(name + ': and back', await b.eval("document.querySelector('.lit-show-top').textContent.includes('portu')"));
      await b.eval('sheet(' + JSON.stringify(A4) + ')');
      check(name + ': one page below the other, not wider than the screen', await b.until("document.querySelector('.lit-sheet .lit-page[data-loaded]') !== null", 5000) && await b.eval("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.lit-page')].length === 3"));
      if (SHOTS !== null) await b.shot(join(SHOTS, 'page-' + w + '.png'));
    }
    await b.eval('screen(' + JSON.stringify(A4) + ', false)');
    check('without words it begins with the sheet music', await b.until("document.querySelector('.lit-show')?.dataset.show === 'sheet'", 4000));
    check('no error in the console', b.problems, []);
  } finally { await b.close(); }
} catch (e) { failed += 1; console.error('FAIL ' + (e.stack ?? e)); }
globalThis.BroadcastChannel = channel;
await rm(work, { recursive: true, force: true }).catch(() => undefined);
console.log('app-share-link-check: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed === 0 ? 0 : 1);
