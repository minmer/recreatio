/**
 * 2026-12-06 — DIE KONTROLLE EINER GROSSEN WELT (MCP `get_world_checks` auf Bazy mit ~10 000 Einträgen), ohne Browser:
 *   1. eine erfundene Welt in der Grösse von „Science" (233 Türme, ~10 000 Einträge: Fragen, Folien, Pfade, Tags) — wie lange
 *      `worldChecks` in Node braucht und wie viel Speicher (gemessen, mit Grenze);
 *   2. die Abschrift für AI (`snapshotSetup`, aiSnapshot.ts) trägt die Befunde in drei Sprachen (`setup.worldChecks`), in derselben
 *      Reihenfolge und mit denselben Codes wie `worldChecks` selbst; gepackt passt sie weit unter die Grenze des Dienstes;
 *      eine Kontrolle, die scheitert, nimmt der Abschrift nichts (nur `{error}`);
 *   3. die Tags einer Baza in einem Link mit ANDEREN Bazy (eine Welt „Lalka" neben „Science"): nur die eigenen — die Bazy des
 *      Links sind keine Quellen, wenn die Einstellungen sie nicht nennen (wie in der App, `sources.ts`).
 *
 *   node scripts/app-world-checks-scale-check.mjs            (SCALE=0.2 für einen schnellen Lauf)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const workspace = await mkdtemp(join(tmpdir(), 'app-world-scale-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export { memoryBase } from '${app}cogita/memoryBase';
export { worldChecks } from '${app}cogita/worldChecks';
export { snapshotSetup, snapshotDoc, gzip } from '${app}aiAccess/aiSnapshot';
export { tagsForAi } from '${app}cogita/worldmap/wmExport';
export { CogitaLibrary } from '${app}cogita/store';
export { worldTags } from '${app}cogita/worldmap/wmTags';
export { tagList } from '${app}cogita/tags';
export { readWorld } from '${app}cogita/worldmap/wmGraph';
export { worldInputOf } from '${app}cogita/worldmap/wmInput';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok   ${name}`); };
const mb = (n) => Math.round(n / 1024 / 1024);

/* -- Eine grosse Welt ------------------------------------------------------------------------------------------------------ */
/**
 * `towers` Türme in einer Kette (jeder verlangt den vorigen, jeder zehnte zwei), je Turm `slides` Folien und `questions` Fragen
 * (Wahlfragen mit Rückmeldung, jede vierte ohne; jede zehnte mit Fehler-Tags), ein Pfad je Turm (Folien und Fragen im Wechsel),
 * `tags` Tags in zwei Ebenen, eine Weltkarte.
 */
function bigWorld(p, { towers = 233, slides = 10, questions = 30, tags = 40, name = 'Science' } = {}) {
  const T = (i) => `@${p}/t${i}`;
  const entities = [];
  for (let g = 0; g < tags; g += 1) entities.push({ ref: `@${p}/tag${g}`, kinds: [`@${p}/tag`], data: { nazwa: `${name} tag ${g}`, nad: g < 5 ? [] : [`@${p}/tag${g % 5}`] } });
  for (let i = 0; i < towers; i += 1) {
    entities.push({ ref: T(i), kinds: [`@${p}/temat`], data: { nazwa: `${name} temat ${i}`, wymaga: i === 0 ? [] : i % 10 === 0 && i > 1 ? [T(i - 1), T(i - 2)] : [T(i - 1)], tagi: [`@${p}/tag${5 + (i % (tags - 5))}`] } });
    for (let s = 0; s < slides; s += 1) {
      entities.push({ ref: `@${p}/t${i}/s${s}`, kinds: [`@${p}/slajd`], data: { tytul: `Folia ${i}.${s}`, tekst: [{ type: 'paragraph', text: `To jest krótki tekst folii ${s} o temacie ${i}. ${s === 7 ? Array.from({ length: 140 }, (_, k) => `słowo${k}`).join(' ') : ''}` }], wyjasnia: T(i) } });
    }
    for (let q = 0; q < questions; q += 1) {
      entities.push({
        ref: `@${p}/t${i}/q${q}`, kinds: ['question'],
        data: {
          form: 'one', prompt: `Pytanie ${q} o temacie ${i}?`, about: [T(i)],
          options: [`Odpowiedź poprawna ${q}`, 'Druga', 'Trzecia', 'Czwarta'], correct: [q % 4],
          ...(q % 4 === 3 ? {} : { feedback: ['a', 'b', 'c', 'd'] }),
          ...(q % 10 === 5 ? { tags: ['', `blad-${q % 3}`, 'zle-jednostki', ''] } : {}),
          ...(q === 0 ? { core: true } : {})
        }
      });
    }
  }
  const flows = [];
  for (let i = 0; i < towers; i += 1) {
    const order = [];
    for (let s = 0, q = 0; s < slides || q < Math.min(questions, 12);) {
      if (s < slides) order.push(['show', `@${p}/t${i}/s${s++}`]);
      if (s < slides && s % 2 === 1) order.push(['show', `@${p}/t${i}/s${s++}`]);
      for (let k = 0; k < 2 && q < Math.min(questions, 12); k += 1) order.push(['question', `@${p}/t${i}/q${q++}`]);
    }
    const nodes = order.map(([type, of], k) => ({ id: `n${k}`, type, config: { of } }));
    nodes.push({ id: 'koniec', type: 'end', config: {} });
    const edges = [];
    order.forEach(([type], k) => {
      const to = k + 1 < order.length ? `n${k + 1}` : 'koniec';
      if (type === 'question') { edges.push([`n${k}`, 'right', to], [`n${k}`, 'wrong', to]); } else edges.push([`n${k}`, 'next', to]);
    });
    flows.push({ ref: `@${p}/f${i}`, name: `Droga ${i}`, look: 'reading', start: 'n0', graph: { nodes, edges: edges.map(([from, out, to], k) => ({ id: `e${k}`, from, out, to, in: 'in' })) } });
  }
  return {
    format: 'recreatio.cogita.course', version: 1, name,
    kinds: [
      { ref: `@${p}/tag`, name: 'Tag', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }, { key: 'nad', label: 'Nad', type: 'ref', to: [`@${p}/tag`], multi: true, tag: 'up' }] },
      { ref: `@${p}/temat`, name: 'Temat nauki', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }, { key: 'wymaga', label: 'Wymaga', type: 'ref', to: [`@${p}/temat`], multi: true, prerequisite: 'up' }, { key: 'tagi', label: 'Tagi', type: 'ref', to: [`@${p}/tag`], multi: true, tag: 'up' }] },
      { ref: `@${p}/slajd`, name: 'Slajd', label: '{tytul}', fields: [{ key: 'tytul', label: 'Tytuł', type: 'line' }, { key: 'tekst', label: 'Tekst', type: 'blocks' }, { key: 'wyjasnia', label: 'Wyjaśnia', type: 'ref', to: [`@${p}/temat`] }] }
    ],
    entities, flows,
    views: [{ ref: `@${p}/mapa`, name: 'Mapa', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: `@${p}/temat` } }], landscape: { style: 'world' } }]
  };
}

const SCALE = Number(process.env.SCALE ?? '1');
const TOWERS = Math.max(10, Math.round(233 * SCALE));
/** Grenzen der Messung in Node (ein Rechner wie der des Eigentümers: ~1–2 s; mit Rand für langsame Maschinen). */
const LIMIT_MS = 30_000;

try {
  /* -- 1. Die Messung ------------------------------------------------------------------------------------------------------ */
  let t0 = Date.now();
  const made = await m.memoryBase(bigWorld('sci', { towers: TOWERS }), { libraryId: 'scale-science', areaId: 'scale-area' });
  assert.ok(!('error' in made), made.error);
  const lib = made.writer;
  const built = Date.now() - t0;
  t0 = Date.now();
  const { cards } = await lib.cards();
  const cardsMs = Date.now() - t0;
  global.gc?.();
  const heap0 = process.memoryUsage().heapUsed;
  t0 = Date.now();
  const report = m.worldChecks(lib, { cards });
  const checkMs = Date.now() - t0;
  const heap1 = process.memoryUsage().heapUsed;
  const entries = lib.entities().length + lib.docs('flow').length;
  console.log(`     world: ${TOWERS} towers, ${entries} entries+flows, ${cards.length} cards — import ${built} ms, cards ${cardsMs} ms`);
  console.log(`     worldChecks: ${checkMs} ms, ${report.findings.length} findings, heap +${mb(heap1 - heap0)} MB (rss ${mb(process.memoryUsage().rss)} MB)`);
  assert.equal(report.size.towers, TOWERS);
  assert.ok(checkMs < LIMIT_MS, `worldChecks took ${checkMs} ms`);
  ok(`worldChecks on ${entries} entries (${TOWERS} towers) runs in ${checkMs} ms — ${report.findings.length} findings`);

  /* -- 2. Die Abschrift trägt die Befunde ------------------------------------------------------------------------------------ */
  t0 = Date.now();
  const setup = await m.snapshotSetup([{ store: lib.store, kind: 'knowledge', name: 'Science' }], lib.libraryId);
  const setupMs = Date.now() - t0;
  const wc = setup.worldChecks;
  assert.ok(wc !== undefined && wc.error === undefined, `the snapshot carries world checks: ${JSON.stringify(wc?.error)}`);
  assert.deepEqual(wc.langs, ['pl', 'en', 'de']);
  assert.equal(wc.findings.length, report.findings.length);
  const refName = (i) => (i === undefined ? '' : wc.refs[i][1]);
  assert.deepEqual(wc.findings.map((f) => `${f.code}|${f.weight}|${refName(f.entity)}|${refName(f.tower)}|${refName(f.path)}|${f.step ?? ''}`), report.findings.map((f) => `${f.code}|${f.weight}|${f.entity?.name ?? ''}|${f.tower?.name ?? ''}|${f.path?.name ?? ''}|${f.step ?? ''}`));
  assert.ok(wc.refs.every((r) => r.length === 3) && new Set(wc.refs.map((r) => r.join('|'))).size === wc.refs.length, 'every entity, tower and path once in refs');
  assert.ok(['pl', 'en', 'de'].every((l) => wc.texts[l].length === wc.texts.pl.length), 'one list of sentences per language, aligned');
  assert.deepEqual(wc.findings.map((f) => wc.texts.pl[f.message]), report.findings.map((f) => f.message), 'Polish words = those of worldChecks in Polish, for every finding');
  assert.deepEqual(wc.findings.map((f) => wc.texts.pl[f.fix]), report.findings.map((f) => f.fix), 'the fixes too');
  const sample = wc.findings.find((f) => f.code === 'slide.long');
  assert.ok(sample !== undefined && wc.texts.en[sample.message] !== wc.texts.pl[sample.message] && wc.texts.de[sample.message] !== wc.texts.en[sample.message], JSON.stringify(sample));
  assert.ok(wc.texts.pl.length < 2 * wc.findings.length, `repeated sentences are stored once (${wc.texts.pl.length} sentences for ${wc.findings.length} findings)`);
  assert.deepEqual(wc.size, report.size);
  const doc = m.snapshotDoc([{ store: lib.store, kind: 'knowledge', name: 'Science' }], lib.libraryId, '2026-12-06T10:00:00Z', true, setup);
  const json = JSON.stringify(doc);
  const packed = await m.gzip(json);
  const checksJson = JSON.stringify(wc);
  console.log(`     snapshotSetup ${setupMs} ms (world checks in 3 languages ${wc.ms} ms); snapshot ${mb(json.length)} MB JSON (world checks ${mb(checksJson.length)} MB), ${(packed.length / 1024 / 1024).toFixed(1)} MB gzip`);
  assert.ok(packed.length < 30 * 1024 * 1024 && json.length < 200 * 1024 * 1024, 'fits the limits of the service (30 MB packed, 200 MB opened)');
  /* DUMP=<datei>.json: die Abschrift OHNE Befunde (wie vor 2026-12-06) und daneben <datei>-with-checks.json MIT ihnen — um den Dienst daran zu messen. */
  if (process.env.DUMP) {
    const { worldChecks: _drop, ...older } = setup;
    await writeFile(process.env.DUMP, JSON.stringify(m.snapshotDoc([{ store: lib.store, kind: 'knowledge', name: 'Science' }], lib.libraryId, '2026-12-01T10:00:00Z', true, older)));
    await writeFile(process.env.DUMP.replace(/\.json$/, '') + '-with-checks.json', json);
  }
  ok(`the AI snapshot carries the findings in pl/en/de, same order and codes (${wc.findings.length}); ${(packed.length / 1024 / 1024).toFixed(1)} MB packed`);

  /* Eine Kontrolle, die scheitert, nimmt der Abschrift nichts. */
  const failing = await m.snapshotSetup([{ store: lib.store, kind: 'knowledge', name: 'Science' }], lib.libraryId, { worldChecks: () => { throw new Error('kaputt'); } });
  assert.ok(failing.worldChecks?.error === 'kaputt' && failing.course !== undefined && Array.isArray(failing.landscapes) && Array.isArray(failing.tags), JSON.stringify(failing.worldChecks));
  ok('a failing world check leaves the snapshot whole (only {error})');

  /* -- 3. Tags anderer Bazy desselben Links ---------------------------------------------------------------------------------- */
  const other = await m.memoryBase(bigWorld('lalka', { towers: 12, slides: 1, questions: 2, tags: 8, name: 'Lalka' }), { libraryId: 'scale-lalka', areaId: 'scale-area' });
  assert.ok(!('error' in other), other.error);
  const small = await m.memoryBase(bigWorld('mini', { towers: 12, slides: 1, questions: 2, tags: 8, name: 'Mini' }), { libraryId: 'scale-mini', areaId: 'scale-area' });
  const scope = [{ store: small.writer.store, kind: 'knowledge', name: 'Mini' }, { store: other.writer.store, kind: 'knowledge', name: 'Lalka' }];
  const miniSetup = await m.snapshotSetup(scope, 'scale-mini');
  const names = (miniSetup.tags ?? []).map((r) => r.name);
  assert.ok(names.length > 0 && names.every((n) => n.startsWith('Mini')), `only the base's own tags: ${names.join(', ')}`);
  const miniDoc = m.snapshotDoc(scope, 'scale-mini', '2026-12-06T10:00:00Z', true, miniSetup);
  assert.ok(!miniDoc.kinds.some((k) => k.id === other.writer.byImportRef('lalka/tag', 'kind')?.id), 'nor the kinds of the other base');
  assert.ok(miniSetup.worldChecks.texts.pl.every((x) => !x.includes('Lalka')) && miniSetup.worldChecks.refs.every((r) => !r[2].includes('Lalka')), 'nor its findings');
  /* Die Ursache, wie sie war: jeder andere Behälter des Links als Quelle — dann trug die Welt die Tags der anderen. */
  const linkWide = new m.CogitaLibrary(small.writer.store, false);
  linkWide.setSources([{ store: other.writer.store, kind: 'knowledge', name: 'Lalka' }]);
  const wideCards = (await linkWide.cards()).cards;
  const raw = m.tagList(m.worldTags(m.readWorld(m.worldInputOf(linkWide, wideCards, {})))).map((r) => r.name);
  assert.ok(raw.some((n) => n.startsWith('Lalka')), `the cause: the world's tag net over every entry of the library and its sources holds the other base's tags (${raw.length})`);
  const after = m.tagsForAi(linkWide, wideCards).map((r) => r.name);
  assert.ok(after.every((n) => n.startsWith('Mini')), `even then tagsForAi keeps only tags above a tower of this world: ${after.join(', ')}`);
  ok(`a base in a link with another base lists only its own tags (${names.length}), kinds and findings`);

  /*
    Eine genannte Quelle bleibt eine Quelle (wie in der App): ein Turm dieser Welt mit einem Tag der Quelle — dieser Tag steht da,
    gekennzeichnet mit "from"; die übrigen Tags der Quelle (ohne Turm hier) nicht.
  */
  await small.writer.saveSettings({ sources: [{ id: 'scale-lalka', kind: 'knowledge', name: 'Lalka' }] });
  const t0mini = small.writer.entity(small.writer.byImportRef('mini/t0', 'entity').id);
  const lalkaTag = other.writer.byImportRef('lalka/tag7', 'entity').id;
  await small.writer.saveEntity({ id: t0mini.id, kinds: t0mini.kinds, data: { ...t0mini.data, tagi: [lalkaTag] } });
  const withSource = await m.snapshotSetup(scope, 'scale-mini');
  const foreign = (withSource.tags ?? []).filter((r) => r.from !== undefined);
  assert.ok(foreign.length >= 1 && foreign.every((r) => r.from === 'Lalka') && foreign.some((r) => r.name === 'Lalka tag 7') && !foreign.some((r) => r.name === 'Lalka tag 6')
    && (withSource.tags ?? []).filter((r) => r.from === undefined).every((r) => r.name.startsWith('Mini')), JSON.stringify(withSource.tags?.map((r) => [r.name, r.from, r.towersBelow])));
  ok(`a source the settings name stays a source; only its tags above a tower of this world appear, marked "from" (${foreign.map((r) => r.name).join(', ')})`);
} finally {
  await rm(workspace, { recursive: true, force: true });
}
console.log(`\n${passed} passed, 0 failed`);
