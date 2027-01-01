/**
 * THE SAME PASSAGE IN THE OPEN LIBRARIES (`library/fetch/own.ts`): an edition that counts the psalms the Greek way is asked in its own counting. Invented
 * editions only. Where one number does not say exactly the same place, nothing is shown.
 *
 *   node scripts/app-fetch-own-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-fetch-own-')), app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
let ok = 0, bad = 0;
const is = (name, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) ok += 1; else { bad += 1; console.log(`FAILED  ${name}\n   got  ${a}\n   want ${b}`); } };
try {
  await writeFile(join(workspace, 'entry.ts'), `export * from '${app}library/fetch/own';\nexport { hebrewToGreekPsalm, parsePlace } from '${app}library/locations';\n`);
  await build({ entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')], outfile: join(workspace, 'entry.mjs'),
    banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty' }, logLevel: 'error' });
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

  const id = (n) => `44444444-4444-4444-8444-${String(n).padStart(12, '0')}`;
  /** An edition with one part for each psalm it names, in its own numbers. */
  const bible = (n, psalms, parts) => [{ id: id(n), kind: 'work', data: { workType: 'bible', title: `Edition ${n}`, language: 'pl', ...(psalms ? { psalms } : {}) } },
    { id: id(n + 500), kind: 'sourcetext', data: { work: id(n), scheme: 'bible', edition: psalms ? { psalms } : {}, parts: parts.map(([first, last], i) => ({ id: id(n * 1000 + i), key: `p${i}`, label: first, order: i, blocks: 3, words: 30, first, last })) } }];
  const store = (entries) => ({ all: () => entries, get: (x) => entries.find((e) => e.id === x), readable: () => entries, texts: (w) => entries.filter((e) => e.kind === 'sourcetext' && e.data.work === w), ownTexts: () => [], revision: 0 });
  const entries = [...bible(1, null, [['Ps 22,1', 'Ps 22,32'], ['Ps 23,1', 'Ps 23,6'], ['Ps 116,1', 'Ps 116,19']]), ...bible(2, 'greek', [['Ps 21,1', 'Ps 21,32'], ['Ps 22,1', 'Ps 22,6'], ['Ps 114,1', 'Ps 114,9'], ['Ps 115,1', 'Ps 115,10']])];
  const spans = (place) => m.parsePlace(place, 'bible').spans.map((s) => ({ book: 'Ps', from: { c: s.from[1], v: s.from[2] ?? null }, to: { c: s.to[1], v: s.to[2] ?? null } }));
  /** Edition and the first place of the part that was found. */
  const found = (place) => m.ownTexts([store(entries)], spans(place)).map((x) => `${x.title}: ${x.links.map((l) => l.part.first).join(' + ')}`);

  is('Psalm 23 is Psalm 22 there', found('Ps 23'), ['Edition 1: Ps 23,1', 'Edition 2: Ps 22,1']);
  is('Psalm 22 is Psalm 21 there', found('Ps 22'), ['Edition 1: Ps 22,1', 'Edition 2: Ps 21,1']);
  is('with verses', found('Ps 23,1-4'), ['Edition 1: Ps 23,1', 'Edition 2: Ps 22,1']);
  is('a psalm that is divided there: its first half', found('Ps 116,2-3'), ['Edition 1: Ps 116,1', 'Edition 2: Ps 114,1']);
  is('… its second half', found('Ps 116,12-13'), ['Edition 1: Ps 116,1', 'Edition 2: Ps 115,1']);
  is('… whole, or over the border: no single place, so not that edition', [found('Ps 116'), found('Ps 116,8-12')], [['Edition 1: Ps 116,1'], ['Edition 1: Ps 116,1']]);

  /* every verse there and back; the numbers of verses are more than any psalm has */
  const lost = [];
  for (let c = 1; c <= 150; c += 1) for (let v = 1; v <= 150; v += 1) {
    const g = m.hebrewToGreekPsalm(c, v); if (g === null) continue;
    const back = m.parsePlace(`Ps ${g.c},${g.v}`, 'bible', { psalms: 'greek' }).spans[0];
    if (back === undefined || back.from[1] !== c || back.from[2] !== v) lost.push(`${c},${v} > ${g.c},${g.v}`);
  }
  is('every verse comes back to itself', lost.slice(0, 5), []);
  is('whole psalms: only where one number says the same', Array.from({ length: 150 }, (_, i) => i + 1).filter((c) => m.hebrewToGreekPsalm(c, null) === null), [9, 10, 114, 115, 116, 147]);
} finally { await rm(workspace, { recursive: true, force: true }); }
console.log(`${ok} passed, ${bad} failed.`);
process.exit(bad === 0 ? 0 : 1);
