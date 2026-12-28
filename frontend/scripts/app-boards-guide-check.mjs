/**
 * 2026-12-27 — THE TWO GUIDES CANNOT DRIFT (guide-sermon, guide-boards — `templates/sermons/kazanie-AI.md`, `templates/cogita/tablice-AI.md`,
 * as MCP serves them; run `node scripts/import-formats.mjs` first). Every fenced block goes through the real import check:
 *
 *   ```json boards     boards of a base; the cards and issues they name are made up around them
 *   ```json template   a template as data, then a board in it
 *   ```json delivery   passages and misheard words of a sermon that walks through the boards of guide-boards
 *   ```json entities   a card and an issue
 *   ```json set        the smallest whole file, into an empty base
 *   ```board           a block in a text
 *
 *   node scripts/app-boards-guide-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-boards-guide-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export { checkImport } from '${app}importCheck/registry';
export * as T from '${app}pages/motion/scene/scheme/templates';
export { readSchemeText } from '${app}pages/motion/scene/scheme/schemeText';
export { SPOKEN_KINDS } from '${app}library/libraryKinds';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const { checkImport, T, readSchemeText, SPOKEN_KINDS } = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const read = async (path) => JSON.parse(await readFile(join(process.cwd(), path), 'utf8'));
const listed = (await read('../backend/Api/Library/ImportFormats.json')).formats;
const format = (id) => { const f = listed.find((x) => x.id === id); assert.ok(f !== undefined, `format ${id} exists`); return f.parts.join('\n\n'); };
const blocks = (text, tag) => [...text.matchAll(new RegExp('```json ' + tag + '\\n([\\s\\S]*?)\\n```', 'g'))].map((m) => JSON.parse(m[1]));

const kinds = (await read('../templates/cogita/tablice.json')).kinds;
const CARD = kinds.find((k) => k.boards.as === 'card').ref;
const ISSUE = kinds.find((k) => k.boards.as === 'issue').ref;
const labelKey = (ref) => kinds.find((k) => k.ref === ref).fields[0].key;
/** A course around boards: a card or an issue for every name in them. */
function course(boards) {
  const own = new Set(boards.map((b) => b.ref));
  const cards = new Set(boards.flatMap((b) => (b.items ?? []).map((i) => i.card)).filter((x) => x !== undefined));
  const issues = new Set(boards.flatMap((b) => b.about ?? []));
  const made = (ref, kind) => ({ ref, kind, data: { [labelKey(kind)]: ref.split('/').pop() } });
  return { format: 'recreatio.cogita.course', version: 1, name: 'guide', kinds, entities: [...[...cards].filter((c) => !own.has(c)).map((r) => made(r, CARD)), ...[...issues].map((r) => made(r, ISSUE))], boards };
}
const errors = (out) => out.messages.filter((m) => m.kind === 'error' || m.severity === 'error').map((m) => m.text);

const guides = { sermon: format('guide-sermon'), boards: format('guide-boards') };
for (const [name, text] of Object.entries(guides)) {
  ok(!/<!--/.test(text), `${name}: every placeholder is filled in`);
  ok(!/```json\n/.test(text), `${name}: every JSON example says what it is, so it is checked`);
  const boards = blocks(text, 'boards').flatMap((b) => b.boards);
  ok(boards.length > 0, `${name}: has a board as data`);
  const out = await checkImport('knowledge-base', course(boards));
  ok(out.ok && errors(out).length === 0, `${name}: its boards import — ${JSON.stringify(out.messages.map((m) => m.text)).slice(0, 1500)}`);
}
/* the app keeps the same texts for its button */
const kept = await read('src/app/scriptorium/sermons/guides.json');
ok(kept.sermon.trimEnd() === guides.sermon.trimEnd() || guides.sermon.replace(/\s+/g, '') === kept.sermon.replace(/\s+/g, ''), 'the button in the app copies the same guide-sermon');
ok(guides.boards.replace(/\s+/g, '') === kept.boards.replace(/\s+/g, ''), 'and the same guide-boards');

for (const t of T.BUILT_IN_TEMPLATES) ok(guides.boards.includes(`| \`${t.template}\` |`), `guide-boards lists the form ${t.template}`);
for (const kind of T.RELATION.keys()) ok(guides.boards.includes(`\`${kind}\``), `guide-boards lists the connection ${kind}`);
for (const k of SPOKEN_KINDS) ok(guides.sermon.includes(`\`${k.value}\``), `guide-sermon lists the passage kind ${k.value}`);

for (const raw of blocks(guides.boards, 'template')) {
  const made = T.readTemplate(raw);
  ok(made !== null && !T.isBuiltIn(made.template) && Object.keys(made.relation).length === Object.keys(raw.relation).length, `the template ${raw.template} can be read, with a name of its own and known connections`);
  const boards = [{ ref: '@t/own', ...raw }, { ref: '@t/board', name: 'x', short: 'y', about: [], form: raw.template, items: raw.places.slice(0, 3).map((p, i) => ({ id: `i${i}`, place: p.name, card: `@c/${i}` })) }];
  const out = await checkImport('knowledge-base', course(boards));
  ok(out.ok && !out.messages.some((m) => m.text.includes(raw.template)), `the template ${raw.template} imports with a board in it — ${JSON.stringify(out.messages.map((m) => m.text))}`);
}

const walk = blocks(guides.boards, 'boards').flatMap((b) => b.boards);
for (const delivery of blocks(guides.sermon, 'delivery')) {
  /* the cues say at every time what the passage quotes, and what was misheard */
  const lines = [...delivery.passages.map((p) => [p.from, p.to, p.quote]), ...delivery.questions.map((q) => [q.from, q.to, q.heard])].sort((a, b) => a[0] - b[0]);
  const stamp = (s) => `00:${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(3).padStart(6, '0')}`;
  const cues = `WEBVTT\n\n${lines.map(([a, b, w]) => `${stamp(a)} --> ${stamp(b)}\n${w}`).join('\n\n')}\n`;
  const set = {
    format: 'recreatio/collection-set', version: 1, name: 'guide', circles: [{ id: 'all', name: 'All', suggest: 'public', belongsTo: [] }],
    parts: [{ circle: 'all', part: 'knowledge', document: course(walk) }, { circle: 'all', part: 'scriptorium', document: { format: 'recreatio/scriptorium', version: 1, entries: [
      { kind: 'text', key: 'guide-text', data: { title: 'x', boards: [{ board: '@tab/razem', role: 'main' }], issues: [{ issue: walk.find((b) => b.ref === '@tab/razem').about[0], role: 'main' }] } },
      { kind: 'delivery', key: 'guide-said', data: { texts: ['@guide-text'], date: '2031-01-05', transcript: lines.map(([a, , w]) => `[0:${String(Math.floor(a)).padStart(2, '0')}] ${w}`).join('\n\n'), cues, ...delivery } }] } }]
  };
  const out = await checkImport('collection-set', set);
  assert.deepEqual(out.messages.map((m) => m.text), [], 'the passages of guide-sermon walk through the boards of guide-boards');
  checks += 1;
}
for (const m of guides.boards.matchAll(/```board ([^\n]*)\n([\s\S]*?)\n```/g)) { const r = readSchemeText(m[1], m[2]); ok(r.bad.length === 0 && r.scheme.items.length > 1, `the block „${m[1]}” is read`); }

/* the smallest whole file, into an empty base (with its kinds) */
for (const set of blocks(guides.sermon, 'set')) {
  set.parts.find((p) => p.part === 'knowledge').document.kinds = kinds;
  const out = await checkImport('collection-set', set);
  assert.deepEqual(out.messages.map((m) => m.text), [], 'the smallest set of guide-sermon imports without a word');
  checks += 1;
}
for (const some of blocks(guides.boards, 'entities')) {
  const out = await checkImport('knowledge-base', { ...course([]), ...some });
  assert.deepEqual(errors(out), [], 'the cards and the issue of guide-boards import');
  const known = new Map(kinds.map((k) => [k.ref, new Set(k.fields.map((f) => f.key))]));
  ok(some.entities.every((e) => Object.keys(e.data).every((k) => known.get(e.kind).has(k))), 'with fields of the scheme');
}
for (const k of kinds) for (const f of k.fields) ok(guides.boards.includes(`\`${f.key}\``), `guide-boards explains ${k.ref}.${f.key}`);
for (const o of kinds.find((k) => k.ref === CARD).fields.find((f) => f.key === 'rola').options) ok(guides.boards.includes(`\`${o.value}\``), `and the role ${o.value}`);

const pointer = /guide-sermon.{0,80}guide-boards/s;
ok(pointer.test(format('scriptorium')) && format('knowledge-base').includes('guide-boards'), 'the formats lead to the guides');
const example = await checkImport('example-sermon-boards', JSON.parse(format('example-sermon-boards')));
ok(example.ok && example.messages.length === 0, 'the complete example imports');
ok((await checkImport('scheme-boards', JSON.parse(format('scheme-boards')))).ok, 'the scheme imports');

await rm(workspace, { recursive: true, force: true });
console.log(`guides of sermons and boards: ${checks} checks passed`);
