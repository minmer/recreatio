/**
 * THE FIVE PARTS OF COGITA (documentation/orbis/ORBIS-ORDER.md, sections 1 and 2) — the added addresses, the old ones,
 * and the switch that hides Orbis. Without a browser.
 *
 *   A  every address `cogita/<part>/…` (and `cogita/lexicon/earlier/…`) is read as exactly the place of the old one:
 *      with tails, queries, encoded segments
 *   P  `partPath` builds that form and reads back; `viewPath` builds what it always built
 *   C  `cogita` alone or an unknown part is the start; `cogita/lexicon/earlier` is put back into `learn` in the bar
 *   O  Orbis is off unless this device says otherwise; menu, Ctrl K and the frame ask the switch
 *   M  the menu: the parts under their name, the earlier worlds under the Lexicon; the way above; names in three languages
 *
 *   node scripts/app-orbis-nav-check.mjs
 */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { useLocale } from './i18n-node.mjs';
import { build } from 'esbuild';
await useLocale('en');

const FE = join(dirname(fileURLToPath(import.meta.url)), '..');
const app = join(FE, 'src/app/').split(sep).join('/');
const dir = await mkdtemp(join(tmpdir(), 'orbis-nav-'));

await writeFile(join(dir, 'entry.ts'), `
export * from '${app}routes';
export { orbisOn, setOrbisOn } from '${app}orbis/flag';
export { trailOf } from '${app}shell/crumbTrail';
export { StudiumItems } from '${app}shell/StudiumItems';
export { learnShellAllows } from '${app}cogita/classes/classModel';
export { cameraSlot } from '${app}cogita/worlds/cameraKept';
export { tFor, SECTIONS } from '${app}core/i18n';
export { createElement as h } from 'react';
export { renderToStaticMarkup } from 'react-dom/server';
`);
const out = join(dir, 'bundle.mjs');
await build({
  bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', logLevel: 'error', nodePaths: [join(FE, 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  loader: { '.css': 'empty', '.svg': 'text', '.png': 'empty', '.woff2': 'empty' },
  entryPoints: [join(dir, 'entry.ts')], outfile: out
});

/* The device's storage, as far as the switch needs it. */
const kept = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) }
});

let failed = 0;
const ok = async (name, run) => {
  try { await run(); console.log(`ok   ${name}`); } catch (error) { failed += 1; console.error(`FAIL ${name}\n     ${error.message}`); }
};

try {
  const m = await import(pathToFileURL(out).href);
  const at = (hash) => m.spotOf(m.parsePath(hash));

  const PARTS = [
    ['library', 'bibliotheca'], ['knowledge', 'lexicon'], ['learn', 'lexicon/earlier'],
    ['orbis', 'orbis'], ['scriptorium', 'scriptorium'], ['cantorium', 'cantorium']
  ];
  const TAILS = [
    '', '/', '/0f3a', '/0f3a/entry/tekst/XXII%20136', '/polka/szukaj/%C5%BCaba%20i%2Fsowa', '/L/nowy/quote?z=parish%2Fx&t=383',
    '?dostep=abc', '/L/swiat/a/wieza/b?z=%23', '/earlier', '#anchor'
  ];

  await ok('A every added address is the place of the old one', () => {
    for (const [view, part] of PARTS) {
      for (const tail of TAILS) {
        /* `lexicon/earlier` is the earlier worlds, never an entry of the Lexicon. */
        if (view === 'knowledge' && tail === '/earlier') continue;
        const old = at(`#/workspace/${view}${tail}`);
        const added = at(`#/workspace/cogita/${part}${tail}`);
        assert.deepEqual(added, old, `${part}${tail}`);
        assert.equal(added.kind, 'view');
        assert.equal(added.view, view);
      }
    }
    assert.deepEqual(at('#/workspace/cogita/lexicon/earlier/L/swiat'), { kind: 'view', view: 'learn', trail: ['L', 'swiat'] });
    assert.deepEqual(at('#/workspace/cogita/lexicon/earlierx'), { kind: 'view', view: 'knowledge', trail: ['earlierx'] });
  });

  await ok('P partPath builds the added form and reads back; viewPath is unchanged', () => {
    const trail = ['L', 'a b/c', 'żółć', ''];
    for (const [view, part] of PARTS) {
      assert.equal(m.partPath(view), `#/workspace/cogita/${part}`);
      assert.deepEqual(at(m.partPath(view, ...trail)), at(m.viewPath(view, ...trail)), view);
      assert.equal(m.viewPath(view), `#/workspace/${view}`);
      assert.equal(m.viewPath(view, 'L', 'x y'), `#/workspace/${view}/L/x%20y`);
      assert.ok(m.isPart(view));
    }
    assert.equal(m.partPath('calendar', 'x'), m.viewPath('calendar', 'x'), 'no part: its own address');
    assert.equal(m.isPart('klasa'), false);
  });

  await ok('P every old address opens what it opened', () => {
    for (const view of Object.keys(m.VIEWS)) assert.deepEqual(at(`#/workspace/${view}/a/b?c=1`), { kind: 'view', view, trail: ['a', 'b'] }, view);
    assert.deepEqual(at('#/workspace'), { kind: 'tiles' });
    assert.deepEqual(at('#/workspace/kalender'), { kind: 'stray', word: 'kalender' });
    assert.deepEqual(at('#/workspace/constructor'), { kind: 'stray', word: 'constructor' });
    assert.equal(m.parsePath('#/cogita').page, 'cogita', 'a public page may still be called cogita');
    assert.equal(m.parsePath('#/cogita/bibliotheca').page, 'cogita/bibliotheca');
  });

  await ok('C `cogita` alone or an unknown part is the start of the workspace', () => {
    for (const tail of ['', '/', '/nothing', '/constructor/x', '/library', '/earlier']) assert.deepEqual(at(`#/workspace/cogita${tail}`), { kind: 'tiles' }, tail);
  });

  await ok('C the earlier worlds are put back into the form the map reads; nothing else changes', () => {
    const world = '#/workspace/cogita/lexicon/earlier/ABC/swiat?x=1';
    assert.equal(m.canonicalHash(world), '#/workspace/learn/ABC/swiat?x=1');
    assert.equal(m.canonicalHash('#/workspace/cogita/lexicon/earlier'), '#/workspace/learn');
    assert.equal(m.canonicalHash('#/workspace/cogita/lexicon/earlier?a=1'), '#/workspace/learn?a=1');
    assert.equal(m.cameraSlot(m.canonicalHash(world))?.key, 'recreatio:cogita:camera:abc');
    for (const same of ['#/workspace/learn/L', '#/workspace/cogita/lexicon/L', '#/workspace/cogita/lexicon/earlierx', '#/workspace/cogita/orbis', '#/cogita/lexicon/earlier', '']) {
      assert.equal(m.canonicalHash(same), null, same);
    }
  });

  await ok('the learning-only shell allows what it allowed, under both addresses', () => {
    for (const hash of ['#/workspace/learn/L/nauka', '#/workspace/cogita/lexicon/earlier/L/nauka']) {
      const spot = at(hash);
      assert.equal(m.learnShellAllows(spot.view, spot.trail), true, hash);
    }
    for (const [, part] of PARTS.filter(([view]) => view !== 'learn')) {
      const spot = at(`#/workspace/cogita/${part}`);
      assert.equal(m.learnShellAllows(spot.view, spot.trail), false, part);
    }
  });

  await ok('O Orbis is off unless this device says on', () => {
    assert.equal(m.orbisOn(), false);
    m.setOrbisOn(true);
    assert.equal(kept.get('recreatio.orbis'), 'on');
    assert.equal(m.orbisOn(), true);
    m.setOrbisOn(false);
    assert.equal(kept.has('recreatio.orbis'), false);
    assert.equal(m.orbisOn(), false);
  });

  await ok('O menu, Ctrl K, the frame ask the switch; only the operator sees it', async () => {
    const source = (file) => readFile(join(FE, 'src/app', file), 'utf8');
    assert.match(await source('shell/WorkspaceFrame.tsx'), /const orbis = orbisShown \? \[entry\('orbis'/);
    assert.match(await source('shell/SearchPalette.tsx'), /v !== 'orbis' \|\| orbis/);
    assert.match(await source('shell/WorkspaceShell.tsx'), /!orbis && spot\.kind === 'view' && spot\.view === 'orbis' \? \{ kind: 'tiles' \}/);
    assert.match(await source('account/StoragePage.tsx'), /reports\.isOperator !== true\) return null/);
  });

  await ok('M the parts stand under Cogita, the earlier worlds under the Lexicon', () => {
    const entries = ['library', 'knowledge', 'learn', 'orbis', 'scriptorium', 'cantorium'].map((place) => ({ place }));
    const html = m.renderToStaticMarkup(m.h(m.StudiumItems, { entries, renderItems: (list) => list.map((one) => m.h('li', { key: one.place }, `[${one.place}]`)) }));
    assert.match(html, />Cogita</);
    assert.deepEqual(html.match(/\[\w+\]/g), ['[library]', '[knowledge]', '[learn]', '[orbis]', '[scriptorium]', '[cantorium]']);
    assert.match(html, /<ul class="wk-nav wk-nav-children"><li>\[learn\]<\/li><\/ul>/);
    assert.equal(m.renderToStaticMarkup(m.h(m.StudiumItems, { entries: [], renderItems: () => null })), '');
  });

  await ok('M the way above: Cogita over a part, the added address under it', () => {
    const t = m.tFor('en');
    const way = m.trailOf(at('#/workspace/learn/L'), [{ label: 'Base', href: null }], t);
    assert.deepEqual(way.map((c) => [c.label, c.href]), [['Cogita', null], ['Earlier worlds', '#/workspace/cogita/lexicon/earlier'], ['Base', null]]);
    assert.equal(m.trailOf(at('#/workspace/library'), [], t).length, 1, 'at the start of a part no way is shown');
    assert.equal(m.trailOf(at('#/workspace/calendar'), [{ label: 'x', href: null }], t)[0].href, '#/workspace/calendar');
  });

  await ok('M the names are the same in three languages; pupils keep their word', async () => {
    const names = { library: 'Bibliotheca', knowledge: 'Lexicon', orbis: 'Orbis', scriptorium: 'Scriptorium', cantorium: 'Cantorium' };
    const learning = { en: 'Learning', de: 'Lernen', pl: 'Nauka' };
    for (const lang of ['en', 'de', 'pl']) {
      const read = async (file) => JSON.parse(await readFile(join(FE, 'src/locales', lang, `${file}.json`), 'utf8'));
      const [appTexts, i18n] = [await read('app'), await read('i18n')];
      for (const [id, name] of Object.entries(names)) {
        assert.equal(appTexts.view[id], name, `${lang} app.view.${id}`);
        assert.equal(i18n.section[id], name, `${lang} i18n.section.${id}`);
      }
      assert.equal(appTexts.view.learn, learning[lang]);
      assert.ok(appTexts.view.learnEarlier);
    }
    assert.ok(m.SECTIONS.includes('orbis'));
  });
} finally {
  await rm(dir, { recursive: true, force: true });
}

if (failed > 0) { console.error(`${failed} failed`); process.exit(1); }
console.log('All checks of the five parts passed.');
