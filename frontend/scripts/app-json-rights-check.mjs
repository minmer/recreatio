/**
 * RIGHTS AS JSON (`library/rights/rightsJson.ts`) — without a service: the description names every key, the sample comes in without a word, a document out
 * and in again says the same, broken lines are named and left out, and nothing coming in is ever more than a proposal.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-json-rights-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `export * from '${app}library/rights/rightsJson'; export { STATES, USES } from '${app}library/rights/rights';\n`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" }, outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
let n = 0;
const ok = (label) => { n += 1; console.log(`ok   ${label}`); };
const doc = (rights) => ({ format: 'recreatio/rights', version: 1, rights });
try {
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  const words = m.rightsDescription();
  for (const key of ['of', 'title', 'author', 'part', 'state', 'why', 'licence', 'from', 'for', 'until', 'uses', ...m.STATES, ...m.USES]) assert.match(words, new RegExp(`\\b${key}\\b`), key);
  assert.doesNotMatch(words, /rights\.(json|states|uses)\./);
  ok('the description names every key, state and use, in words');

  const sample = m.readRightsDoc(m.RIGHTS_SAMPLE);
  assert.deepEqual([sample.said.length, sample.warnings], [3, []]);
  assert.deepEqual(sample.said.map((s) => s.choice.by), ['table', 'table', 'table']);
  ok('the sample comes in without a word, as a proposal from a table');

  const of = '0190a0a0-0000-7000-8000-000000000001', part = '0190a0a0-0000-7000-8000-000000000002';
  const data = [
    { of, state: 'permission', why: 'they said yes', from: 'An invented house', for: 'one class', until: '2027-06-30', uses: ['read', 'class'], by: 'hand', on: '2026-12-31' },
    { of, item: part, state: 'protected', why: 'the introduction is new', by: 'hand', on: '2026-12-31' }
  ];
  const entries = [...data.map((d, i) => ({ id: `r${i}`, kind: 'rights', data: d })), { id: 'run', kind: 'rights', data: { run: 'run', undo: { records: [], people: [] } } }];
  const out = m.exportRights(entries, { get: (id) => (id === of ? { id: of, kind: 'work', data: { title: 'An invented book', authors: [] } } : undefined), byKey: () => undefined });
  assert.equal(out.rights.length, 2);
  ok('the receipt of a run stays at home');
  const back = m.readRightsDoc(JSON.parse(JSON.stringify(out)));
  assert.deepEqual(back.warnings, []);
  assert.deepEqual(back.said.map((s) => [s.line.cells.id, s.part, s.choice.state, s.choice.until, s.choice.uses]), [[of, undefined, 'permission', '2027-06-30', ['read', 'class']], [of, part, 'protected', undefined, undefined]]);
  ok('out and in again says the same');

  for (const [bad, why] of [[{ state: 'free' }, /which source/], [{ of: 'x', state: 'open' }, /no state/], [{ of: 'x', state: 'permission' }, /from/], [{ of: 'x', state: 'licence' }, /licence/], [{ of: 'x', state: 'permission', from: 'y', until: 'summer' }, /day/], [null, /which source/]]) {
    const got = m.readRightsDoc(doc([bad]));
    assert.equal(got.said.length, 0); assert.match(got.warnings.join(' '), why);
  }
  ok('a line that cannot be read is named and left out');
  assert.match(m.readRightsDoc(doc([{ of: 'x', state: 'free', colour: 1, uses: ['read', 'sell'] }])).warnings.join(' '), /colour.*sell|colour[\s\S]*assistant/);
  for (const broken of [null, 4, [], {}, { format: 'recreatio/library' }, { format: 'recreatio/rights', version: 2, rights: [] }, { format: 'recreatio/rights', version: 1 }]) assert.equal(typeof m.readRightsDoc(broken).error, 'string');
  ok('another document is refused whole');
  console.log(`\n${n} passed, 0 failed`);
} finally {
  await rm(workspace, { recursive: true, force: true });
}
