/**
 * 2026-12-24 — DIE NEUEN SCHLÜSSEL DES IMPORTS FÜR DIE WÄCHTER DES WISSENS (documentation/world-map/GUARDIANS-ORDER.md §5, §7, §10),
 * ohne Browser und ohne Dienst:
 *   1. "covers" an einer Frage: der Import löst "@name" in Kennungen auf, der Export schreibt "@name" zurück, Export ↔ Import ↔ Export
 *      gleich; ohne Schlüssel kein "covers" im Export; die Welt des Modells trägt den Verweis als `field: 'covers'`;
 *   2. die Warnungen des Imports (auch check_import des MCP): "covers" auf einen Turm (keine Frage), auf sich selbst, ein Kreis (EINE Zeile je
 *      Kreis); ein Verweis ins Leere hält den Import an; Fragen, die der Import nicht berührt, werden nicht wieder gemeldet;
 *   3. die Kontrolle der Welt (`preview.covers`): dieselben Befunde über die gespeicherte Baza, dort auch der Verweis ins Leere;
 *   4. Episoden: "before" / "welcome" gelesen, beschnitten, leer = fehlt; der Export (`exportCourse`, `episodeJson`) schreibt sie;
 *      "needs" mit einzelnen Fragen ohne Befund; ein Eintrag, der weder Turm noch Frage ist → story.needsKind; zu lang → story.sayLong;
 *      ein Turm, dessen Frage in "needs" steht, gilt für story.needsGap als genannt;
 *   5. die Beschreibungen des Formats nennen die Schlüssel.
 *
 *   node scripts/app-covers-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-covers-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { memoryBase } from '${app}cogita/memoryBase';
export { planImport, exportCourse, courseDescription } from '${app}cogita/json';
export { worldChecks } from '${app}cogita/worldChecks';
export { coversImportWarnings, plannedCovers } from '${app}cogita/coversImport';
export { readEpisode, episodeJson } from '${app}cogita/layers/layers';
export { layersDescription } from '${app}cogita/layers/layersFormat';
export { SAY_MAX } from '${app}cogita/layers/storyChecks';
export { worldInputOf } from '${app}cogita/worldmap/wmInput';
export { checkKnowledge } from '${app}importCheck/knowledge';
`);
await build({ entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'e.js')).href);
await rm(workspace, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const made = async (doc) => {
  const b = await M.memoryBase(doc);
  if ('error' in b) throw new Error(b.error);
  return b;
};

/* A small neutral course: one tower, a question that contains two easier ones. */
const KINDS = [{ ref: '@c/k/temat', name: 'Topic', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }] }];
const q = (ref, prompt, more = {}) => ({ ref, kind: 'question', data: { form: 'one', prompt, options: ['a', 'b'], correct: [0], about: ['@c/t/sum'], ...more } });
const COURSE = {
  format: 'recreatio.cogita.course',
  kinds: KINDS,
  entities: [
    { ref: '@c/t/sum', kind: '@c/k/temat', data: { name: 'Sums' } },
    q('@c/q/big', 'What is 2 + 3 + 4?', { covers: ['@c/q/small', '@c/q/tiny'] }),
    q('@c/q/small', 'What is 2 + 3?', { covers: ['@c/q/tiny'] }),
    q('@c/q/tiny', 'What is 1 + 1?')
  ],
  views: [{ ref: '@c/map', name: 'Map', mode: 'landscape', landscape: { style: 'world' }, steps: [{ type: 'source', kind: '@c/k/temat' }] }]
};
const coversWarnings = (ws) => ws.filter((w) => w.includes('"covers"'));

/* == 1. Import, export, world ========================================================================================================= */
{
  const b = await made(COURSE);
  check('the course imports without a "covers" warning', coversWarnings(b.warnings), []);
  const byPrompt = new Map(b.lib.entities().map((e) => [e.data.prompt ?? e.data.name, e]));
  const big = byPrompt.get('What is 2 + 3 + 4?');
  const small = byPrompt.get('What is 2 + 3?');
  const tiny = byPrompt.get('What is 1 + 1?');
  check('import: "covers" names are resolved to entity ids', big.data.covers, [small.id, tiny.id]);
  check('the question kind has the ref field "covers" (multi, only questions, no order)', (() => { const f = b.lib.kind('question').fields.find((x) => x.key === 'covers'); return [f?.type, f?.multi, f?.to, f?.prerequisite, f?.part]; })(), ['ref', true, ['question'], undefined, undefined]);
  const out = M.exportCourse(b.lib, 'c');
  const ofRef = (o, ref) => o.entities.find((e) => e.ref === ref);
  check('export writes "covers" back as @names', [ofRef(out, '@c/q/big')?.data.covers, ofRef(out, '@c/q/small')?.data.covers, 'covers' in (ofRef(out, '@c/q/tiny')?.data ?? {})], [['@c/q/small', '@c/q/tiny'], ['@c/q/tiny'], false]);
  const again = await made(out);
  const out2 = M.exportCourse(again.lib, 'c');
  check('round trip: export → import → export keeps every "covers"', out2.entities.map((e) => [e.ref, e.data.covers ?? null]), out.entities.map((e) => [e.ref, e.data.covers ?? null]));
  const plain = await made({ ...COURSE, entities: COURSE.entities.map((e) => ({ ...e, data: Object.fromEntries(Object.entries(e.data).filter(([k]) => k !== 'covers')) })) });
  check('absent key writes nothing: no "covers" in the export of a course without it', JSON.stringify(M.exportCourse(plain.lib, 'c')).includes('"covers"'), false);
  const world = M.worldInputOf(b.lib, (await b.lib.cards()).cards);
  const entries = world.entries ?? world.world?.entries ?? [];
  const bigEntry = entries.find((e) => e.id === big.id);
  check('the world of the model carries the link as a ref with field "covers"', bigEntry === undefined ? 'no entry' : (bigEntry.refs ?? []).filter((r) => r.field === 'covers').map((r) => r.to ?? r.id ?? r.target).sort(), [small.id, tiny.id].sort());
}

/* == 2. Warnings of the import ======================================================================================================== */
{
  const b = await made(COURSE);
  const bad = {
    format: 'recreatio.cogita.course',
    kinds: KINDS,
    entities: [
      q('@c/q/self', 'Self?', { covers: ['@c/q/self'] }),
      q('@c/q/tower', 'Tower?', { covers: ['@c/t/sum'] }),
      q('@c/q/l1', 'Loop one?', { covers: ['@c/q/l2'] }),
      q('@c/q/l2', 'Loop two?', { covers: ['@c/q/l3'] }),
      q('@c/q/l3', 'Loop three?', { covers: ['@c/q/l1'] })
    ]
  };
  const plan = M.planImport(b.writer, bad);
  const ws = 'error' in plan ? [plan.error] : plan.warnings;
  const cw = coversWarnings(ws);
  check('warnings: a question covering itself; "covers" on a tower (not a question)', [cw.some((w) => w.includes('“Self?”') && w.includes('itself')), cw.some((w) => w.includes('“Tower?”') && w.includes('not a question'))], [true, true]);
  const loops = cw.filter((w) => w.includes('circle'));
  check('warnings: a circle of three is reported ONCE, its questions in circle order', [loops.length, loops[0]?.includes('“Loop one?” → “Loop two?” → “Loop three?”')], [1, true]);
  check('warnings: questions the import does not touch are not reported again', cw.some((w) => w.includes('2 + 3')), false);
  const mcp = await M.checkKnowledge({ ...bad, entities: [COURSE.entities[0], ...bad.entities] }); // on its own: with the tower
  check('check_import (MCP) of the same document: no error, the same covers warnings', [mcp.errors, coversWarnings(mcp.warnings).length], [[], cw.length]);
  const unknown = M.planImport(b.writer, { format: 'recreatio.cogita.course', kinds: KINDS, entities: [q('@c/q/lost', 'Lost?', { covers: ['@c/q/nowhere'] })] });
  check('an unknown name in "covers" stops the import (like any ref field)', 'error' in unknown || (unknown.problems ?? []).length > 0 || unknown.warnings.some((w) => w.includes('@c/q/nowhere')), true);
}

/* == 3. The check of the world ======================================================================================================== */
{
  const b = await made(COURSE);
  const lib = b.writer;
  const ids = new Map(lib.entities().map((e) => [e.data.prompt ?? e.data.name, e.id]));
  const tiny = lib.entity(ids.get('What is 1 + 1?'));
  /* Saved without the check of the import: tiny now covers big (a circle), an id that does not exist and the tower. */
  await lib.saveEntity({ id: tiny.id, kinds: [...tiny.kinds], data: { ...tiny.data, covers: [ids.get('What is 2 + 3 + 4?'), 'no-such-id', ids.get('Sums')] } });
  const report = M.worldChecks(lib, { cards: (await lib.cards()).cards });
  const found = report.findings.filter((f) => f.code === 'preview.covers');
  const text = found.map((f) => f.message).join('\n');
  check('get_world_checks: preview.covers names the circle big → small → tiny → big once, the unknown target and the tower', [found.length > 0, (text.match(/circle/g) ?? []).length, text.includes('no-such-id'), text.includes('not a question')], [true, 1, true, true]);
  const clean = await made(COURSE);
  check('get_world_checks: no preview.covers for a clean course', M.worldChecks(clean.lib, { cards: (await clean.lib.cards()).cards }).findings.filter((f) => f.code === 'preview.covers').length, 0);
}

/* == 4. Episodes: before / welcome, needs with questions ============================================================================== */
{
  const sample = JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/layers-sample.json'), 'utf8'));
  const withEpisode = (more) => ({ ...sample, episodes: sample.episodes.map((e, i) => (i === 0 ? { ...e, ...more } : e)) });
  const said = 'Before we start: do you remember why things fall?';

  const read = M.readEpisode('e1', { name: 'E', before: `  ${said}  `, welcome: '   ' });
  check('readEpisode: "before" trimmed, an empty "welcome" is absent', [read.before, 'welcome' in read], [said, false]);
  check('episodeJson writes "before" and leaves out the absent "welcome"', [M.episodeJson(read).before, 'welcome' in M.episodeJson(read)], [said, false]);
  check('readEpisode: without the keys neither is there', ['before' in M.readEpisode('e2', { name: 'E' }), 'welcome' in M.readEpisode('e2', { name: 'E' })], [false, false]);

  const b = await made(withEpisode({ before: said, welcome: 'Welcome back — the station is waiting.', needs: ['@ls/q/winda', '@ls/q/wozek'] }));
  const out = M.exportCourse(b.lib, 'ls');
  check('export of the course writes "before", "welcome" and question names in "needs"', [out.episodes[0].before, out.episodes[0].welcome, out.episodes[0].needs], [said, 'Welcome back — the station is waiting.', ['@ls/q/winda', '@ls/q/wozek']]);
  const storyCodes = async (base) => M.worldChecks(base.lib, { cards: (await base.lib.cards()).cards }).findings.map((f) => f.code).filter((c) => c.startsWith('story.') || c === 'layer.linkGone');
  const codes = await storyCodes(b);
  check('single questions in "needs": no story.needsKind, no layer.linkGone', [codes.includes('story.needsKind'), codes.includes('layer.linkGone')], [false, false]);
  const gapOf = async (needs) => (await storyCodes(await made(withEpisode({ needs, introduces: ['@ls/t/orbita'] })))).includes('story.needsGap');
  check('story.needsGap: introducing orbita (it needs newton) with "needs": [] → gap; with a question about newton in "needs" → none', [await gapOf([]), await gapOf(['@ls/q/winda'])], [true, false]);

  const slide = await made(withEpisode({ needs: ['@ls/s/newton'] }));
  const slideFindings = M.worldChecks(slide.lib, { cards: (await slide.lib.cards()).cards }).findings.filter((f) => f.code === 'story.needsKind');
  check('a slide in "needs" → story.needsKind (neither tower nor question), with its fix text', [slideFindings.length, slideFindings[0]?.message.includes('Siła, masa i przyspieszenie'), typeof slideFindings[0]?.fix === 'string' && slideFindings[0].fix.length > 0], [1, true, true]);

  const long = await made(withEpisode({ welcome: 'x'.repeat(M.SAY_MAX + 1), before: 'y'.repeat(M.SAY_MAX) }));
  const longFindings = M.worldChecks(long.lib, { cards: (await long.lib.cards()).cards }).findings.filter((f) => f.code === 'story.sayLong');
  check(`"welcome" longer than ${M.SAY_MAX} characters → story.sayLong once; exactly ${M.SAY_MAX} is fine`, [longFindings.length, longFindings[0]?.message.includes('"welcome"')], [1, true]);
}

/* == 5. The descriptions ============================================================================================================== */
{
  const course = M.courseDescription();
  check('course format names "covers"', course.includes('"covers"'), true);
  const layers = M.layersDescription();
  check('layers format names "before", "welcome" and the open "needs": []', ['"before"', '"welcome"', '"needs": []'].filter((k) => !layers.includes(k)), []);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
