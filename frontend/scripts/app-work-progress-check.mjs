/**
 * 2026-12-06 — WO DAS WERK STEHT, DER NÄCHSTE SCHRITT, DIE VORLAGEN (workProgress.ts, workGuide.ts, workTemplate.ts,
 * readyTemplates.ts) — ohne Browser und ohne Dienst, als Daten im Speicher:
 *
 *   1. Ein Buch mit vier Teilen: I bis unten angenommen, II in der Besprechung mit einem Kapitel „nicht zufrieden",
 *      III–IV nicht begonnen — Zustände, Balance (II aktiv, III–IV offen), „zuletzt bearbeitet" = das zuletzt
 *      geänderte Kapitel (Zeiten über `updatedAt` der Einträge), der nächste Schritt.
 *   2. Ein Kazanie mit drei Teilen in einer kleinen Ansicht.
 *   3. Der erste Weg eines Autors: leeres Werk → Vorlage → das Ganze beschreiben → annehmen → die Ebene planen →
 *      annehmen → Text schreiben → lesen → Quellen prüfen → fertig; dazu ein Buch bis „plane die Kapitel von 1".
 *   4. Ein großes Werk (≈ 3000 Knoten): Stand und nächster Schritt in weniger als einer Sekunde.
 *   5. Jede fertige Vorlage in jeder Sprache lesbar, angewandt auf ein leeres Werk, ein zweites Mal ohne Doppeltes;
 *      „als Vorlage speichern" wieder lesbar; Fehler mit Grund.
 *   6. Das Schema des Wissens nimmt `cogita/json.ts` `planImport` an (eine Baza im Speicher), mit „purpose: work" und
 *      den Quellen eines Begriffs als Verweis mit Stelle auf ein Werk der Bibliothek.
 *   7. Das Urteil „nicht zufrieden" als Knopf (ReviewPanel).
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-work-progress-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * as M from '${app}scriptorium/work/workModel';
export * as P from '${app}scriptorium/work/workProgress';
export * as G from '${app}scriptorium/work/workGuide';
export * as WT from '${app}scriptorium/work/workTemplate';
export * as RT from '${app}scriptorium/work/readyTemplates';
export * as CS from '${app}cogita/store';
export * as CJ from '${app}cogita/json';
export { shapeProject } from '${app}scriptorium/work/workShapes';
export { ReviewPanel } from '${app}scriptorium/work/ReviewBox';
export { renderToStaticMarkup } from 'react-dom/server';
export { createElement } from 'react';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const { M, P, G, WT, RT, CS, CJ, shapeProject, ReviewPanel, renderToStaticMarkup, createElement } = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

/* -- Werkzeug: ein Speicher im Speicher, mit Zeiten wie die Einträge des Browsers --------------------------------- */

let counter = 0;
const uuid = () => { counter += 1; return `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`; };
const OLD = '2026-10-01T09:00:00.000Z';
const NOW = new Date('2026-12-06T12:00:00Z');
function world() {
  const entries = [];
  const byId = new Map();
  const add = (kind, data, at = OLD, key) => { const e = { id: data.id ?? uuid(), kind, data, updatedAt: at, ...(key === undefined ? {} : { key }) }; delete e.data.id; entries.push(e); byId.set(e.id, e); return e; };
  const look = { all: () => entries, get: (id) => byId.get(id), byKey: (k) => entries.find((e) => e.key === k), readable: () => entries };
  const set = (e, patch, at) => { e.data = { ...e.data, ...patch }; if (at !== undefined) e.updatedAt = at; };
  const accept = (e, at) => set(e, M.acceptPatch(e.data), at);
  return { entries, add, look, set, accept };
}
const guideOf = (w, project, extra = {}) => {
  const model = M.readWork(project, w.look);
  const progress = P.workProgress(model, w.look, NOW);
  return { model, progress, guide: G.workGuide(model, w.look, progress, { findings: [], passages: null, pathKey: '', ...extra }) };
};
const NO = { claims: 0, withSource: 0, confirmed: 0, unsupported: 0, contradicts: 0, check: 0, open: 0, stale: 0, proposals: 0, detached: 0 };

/* == 1. Ein Buch mit vier Teilen ==================================================================================== */
{
  const w = world();
  const project = w.add('project', { title: 'Wewnątrz liturgii', lang: 'pl', ...shapeProject('book', {}, (k) => k), purpose: 'Od rytuału do Mszy.' });
  w.accept(project);
  const parts = [1, 2, 3, 4].map((i) => w.add('node', { project: project.id, order: i, title: `Część ${i}`, ...(i <= 2 ? { purpose: `Cel części ${i}.`, role: 'new' } : {}) }));
  const ch = {};
  /* Teil I: bis unten angenommen, mit gelesenen Texten. */
  w.accept(parts[0]);
  for (let c = 1; c <= 2; c += 1) {
    const chapter = w.add('node', { project: project.id, parent: parts[0].id, order: c, title: `Rozdział 1.${c}`, purpose: 'Krok.' });
    w.accept(chapter);
    ch[`1.${c}`] = chapter;
    for (let s = 1; s <= 2; s += 1) {
      const body = `Tekst ${c}.${s}. Liturgia jest działaniem.`;
      const text = w.add('text', { title: `1.${c}.${s}`, project: project.id, body });
      const sec = w.add('node', { project: project.id, parent: chapter.id, order: s, title: `Podrozdział 1.${c}.${s}`, purpose: 'Myśl.', text: text.id });
      w.accept(sec);
      w.set(sec, { readAt: OLD, readSig: P.textSig(body) });
    }
  }
  /* Teil II: in der Besprechung; Kapitel 2.1 angenommen (vor zwei Tagen), 2.2 „nicht zufrieden" (zuletzt geändert), 2.3 vorgeschlagen. */
  w.set(parts[1], { review: 'revise' }, '2026-11-20T10:00:00.000Z');
  ch['2.1'] = w.add('node', { project: project.id, parent: parts[1].id, order: 1, title: 'Rozdział 2.1', purpose: 'Krok.' }, '2026-12-04T08:00:00.000Z');
  w.accept(ch['2.1']);
  ch['2.2'] = w.add('node', { project: project.id, parent: parts[1].id, order: 2, title: 'Rozdział 2.2', purpose: 'Krok.', review: 'again' }, '2026-12-05T17:30:00.000Z');
  ch['2.3'] = w.add('node', { project: project.id, parent: parts[1].id, order: 3, title: 'Rozdział 2.3', purpose: 'Krok.' }, '2026-11-02T08:00:00.000Z');

  const { model, progress, guide } = guideOf(w, project);
  const st = (e) => progress.nodes.get(e.id).state;
  eq([st(parts[0]), st(parts[1]), st(parts[2]), st(parts[3])], ['accepted', 'discussion', 'notStarted', 'notStarted'], 'Buch: Zustände der vier Teile');
  eq([st(ch['1.1']), st(ch['2.1']), st(ch['2.2']), st(ch['2.3'])], ['accepted', 'accepted', 'again', 'proposed'], 'Buch: Zustände der Kapitel');
  ok([...progress.nodes.values()].filter((n) => n.state === 'read').length === 4, 'Buch: die vier Texte von Teil I sind gelesen');
  eq(progress.branches.get(parts[0].id), { done: 7, working: 0, open: 0, total: 7 }, 'Buch: Teil I ganz fertig');
  eq(progress.branches.get(parts[1].id), { done: 1, working: 3, open: 0, total: 4 }, 'Buch: Teil II in Arbeit');
  eq([progress.branches.get(parts[2].id), progress.branches.get(parts[3].id)], [{ done: 0, working: 0, open: 1, total: 1 }, { done: 0, working: 0, open: 1, total: 1 }], 'Buch: III–IV offen');
  eq(progress.levels[0].balance, { done: 1, working: 1, open: 2, total: 4 }, 'Buch: Balance der Ebene der Teile');
  eq(progress.levels.map((l) => l.name), ['workUi.shapes.level.part', 'workUi.shapes.level.chapter', 'workUi.shapes.level.section'], 'Buch: Ebenen mit ihren Namen');
  eq(progress.whole.balance.total, model.nodes.size, 'Buch: das Ganze zählt jeden Knoten');
  eq([progress.nodes.get(parts[0].id).active, progress.nodes.get(parts[1].id).active, progress.nodes.get(parts[2].id).active], [false, true, false], 'Buch: II aktiv, I ruht, III ruht');
  ok(progress.nodes.get(ch['2.1'].id).active && !progress.nodes.get(ch['2.3'].id).active, 'Buch: kürzlich angenommen ist aktiv, lange vorgeschlagen ruht');
  eq(progress.recent[0], { node: ch['2.2'].id, at: '2026-12-05T17:30:00.000Z', what: 'node' }, 'Buch: zuletzt bearbeitet — das zuletzt geänderte Kapitel');
  eq(progress.recent[1].node, ch['2.1'].id, 'Buch: davor das angenommene Kapitel');
  eq(progress.whole.lastAt, '2026-12-05T17:30:00.000Z', 'Buch: das Ganze kennt die letzte Arbeit');
  ok(progress.whole.active && progress.whole.stage === 'accepted', 'Buch: das Ganze angenommen und in Arbeit');
  eq(progress.counts.notStarted, 2, 'Buch: zwei nicht begonnen');
  /* Eine Notiz im Gespräch ist auch Arbeit — sie wird zur letzten. */
  w.set(ch['2.3'], { thread: [{ id: 'n1', by: 'ai', text: 'Propozycja nowego tytułu.', at: '2026-12-06T08:00:00.000Z' }] });
  const p2 = guideOf(w, project).progress;
  eq([p2.recent[0].node, p2.recent[0].what, p2.nodes.get(ch['2.3'].id).active, p2.nodes.get(ch['2.3'].id).state], [ch['2.3'].id, 'note', true, 'proposed'], 'Buch: eine Antwort der KI — zuletzt, aktiv, aber nicht in Besprechung');
  w.set(ch['2.3'], { thread: [] });
  /* Der nächste Schritt: III–IV beschreiben (die Ebene der Teile planen); daneben „nicht zufrieden" überarbeiten und Kapitel 2.3 prüfen erst später. */
  eq([guide.next.action, guide.next.node, guide.next.count, guide.next.depth, guide.next.levelName], ['planBelow', null, 2, 0, 'workUi.shapes.level.part'], 'Buch: nächster Schritt — die Teile III–IV planen');
  ok(guide.also.some((s) => s.action === 'reviseAgain' && s.node === ch['2.2'].id && s.number === '2.2' && s.tab === 'poziomy'), 'Buch: daneben — Kapitel 2.2 überarbeiten');
  eq([guide.stand.depth, guide.stand.total, guide.stand.written, guide.stand.units], [0, model.nodes.size, 4, 9], 'Buch: der Stand (Ebene der Teile, alle Knoten, 4 Texte, 9 Einheiten)');
  /* Teile beschrieben → sie warten auf den Autor. */
  w.set(parts[2], { purpose: 'Cel 3.' });
  w.set(parts[3], { purpose: 'Cel 4.' });
  const g2 = guideOf(w, project).guide;
  eq([g2.next.action, g2.next.count, g2.next.node], ['reviewLevel', 2, null], 'Buch: dann — die beiden Teile annehmen oder kommentieren');
}

/* == 2. Ein Kazanie mit drei Teilen ===================================================================================== */
{
  const w = world();
  const project = w.add('project', { title: 'Chleb życia', lang: 'pl', ...shapeProject('sermon', {}, (k) => k), purpose: 'Głód serca.' });
  w.accept(project);
  const bodies = ['Każdy zna głód.', 'Jezus mówi: Ja jestem chlebem życia.'];
  const parts = ['Wejście', 'Główna myśl', 'Zastosowanie'].map((title, i) => {
    const text = i < 2 ? w.add('text', { title, project: project.id, body: bodies[i] }, '2026-12-06T07:00:00.000Z') : undefined;
    const n = w.add('node', { project: project.id, order: i + 1, title, purpose: 'Cel.', role: ['introduction', 'new', 'conclusion'][i], targetMinutes: [1, 3, 1][i], ...(text === undefined ? {} : { text: text.id }) });
    w.accept(n);
    return n;
  });
  w.set(parts[0], { readAt: '2026-12-06T07:30:00.000Z', readSig: P.textSig(bodies[0]) });
  const { progress, guide } = guideOf(w, project);
  eq(parts.map((n) => progress.nodes.get(n.id).state), ['read', 'written', 'accepted'], 'Kazanie: gelesen, geschrieben, angenommen');
  eq(progress.whole.balance, { done: 3, working: 0, open: 0, total: 3 }, 'Kazanie: alles fertig im Plan');
  eq(progress.levels.length, 1, 'Kazanie: eine Ebene');
  eq([progress.nodes.get(parts[1].id).words, progress.nodes.get(parts[1].id).lastWhat], [6, 'text'], 'Kazanie: Wörter und die letzte Arbeit am Text');
  eq([guide.next.action, guide.next.node, guide.next.number, guide.next.tab], ['writeText', parts[2].id, '3', 'struktura'], 'Kazanie: nächster Schritt — den Text von 3 schreiben');
  ok(guide.also.some((s) => s.action === 'readText' && s.node === parts[1].id && s.count === 1), 'Kazanie: daneben — 2 lesen');
  /* Der Text ändert sich nach dem Lesen: nicht mehr gelesen. */
  w.look.get(parts[0].data.text).data.body = 'Każdy zna głód. I pragnienie.';
  eq(guideOf(w, project).progress.nodes.get(parts[0].id).state, 'written', 'Kazanie: geänderter Text gilt als ungelesen');
}

/* == 3. Der erste Weg (aus einer Vorlage), Schritt für Schritt ============================================================ */
{
  const w = world();
  const project = w.add('project', { title: 'Chleb życia', lang: 'pl' });
  let g = guideOf(w, project).guide;
  eq([g.next.action, g.next.tab, g.also.length], ['describeWhole', 'poziomy', 0], 'Erster Weg: leeres Werk — das Ganze beschreiben');
  /* Aus der Vorlage „Kazanie". */
  const doc = RT.readyDoc('sermon', 'pl');
  const applied = WT.applyTemplate(doc, project.id, project.data, M.readWork(project, w.look), w.look);
  w.set(project, applied.project);
  for (const s of applied.saves) w.add(s.kind, { ...s.data, id: s.id });
  const nodes = () => M.readWork(project, w.look).roots;
  eq(nodes().map((n) => n.title), ['Wejście', 'Główna myśl', 'Zastosowanie'], 'Erster Weg: die Vorlage legt die drei Teile an');
  eq(project.data.levels.map((l) => l.name), ['Część'], 'Erster Weg: eine Ebene, auf Polnisch');
  g = guideOf(w, project).guide;
  eq(g.next.action, 'describeWhole', 'Erster Weg: mit Teilen, aber ohne Beschreibung — immer noch das Ganze');
  w.set(project, { purpose: 'Słuchacz rozpoznaje swój głód.', audience: 'Parafianie' });
  eq(guideOf(w, project).guide.next.action, 'reviewWhole', 'Erster Weg: beschrieben — annehmen oder kommentieren');
  w.accept(project);
  g = guideOf(w, project).guide;
  eq([g.next.action, g.next.node, g.next.count, g.next.levelName], ['planBelow', null, 3, 'Część'], 'Erster Weg: angenommen — die Teile planen');
  /* Mit einer Baza wiedzy zuerst der Kernwortschatz. */
  w.set(project, { knowledge: [{ base: 'baza-1' }] });
  eq(guideOf(w, project).guide.next.action, 'nameCore', 'Erster Weg: mit Baza — zuerst den Kernwortschatz benennen');
  w.set(project, { marks: [{ entry: 'chleb', role: 'intro' }] });
  w.accept(project);
  eq(guideOf(w, project).guide.next.action, 'planBelow', 'Erster Weg: Kern benannt — weiter mit den Teilen');
  for (const n of nodes()) w.set(w.look.get(n.id), { purpose: `Cel: ${n.title}.` });
  g = guideOf(w, project).guide;
  eq([g.next.action, g.next.count, g.next.depth, g.stand.depth], ['reviewLevel', 3, 0, 0], 'Erster Weg: beschrieben — die drei Teile annehmen');
  for (const n of nodes()) w.accept(w.look.get(n.id));
  g = guideOf(w, project).guide;
  const first = nodes()[0];
  eq([g.next.action, g.next.node, g.next.count, g.stand.depth], ['writeText', first.id, 3, null], 'Erster Weg: der Plan steht — den Text von 1 schreiben');
  const bodies = new Map();
  for (const n of nodes()) {
    const body = `Tekst części ${n.title}.`;
    bodies.set(n.id, body);
    const text = w.add('text', { title: n.title, project: project.id, body });
    w.set(w.look.get(n.id), { text: text.id });
  }
  g = guideOf(w, project).guide;
  eq([g.next.action, g.next.node, g.next.count, g.next.tab], ['readText', first.id, 3, 'czytanie'], 'Erster Weg: geschrieben — lesen und kommentieren');
  for (const n of nodes()) w.set(w.look.get(n.id), { readAt: NOW.toISOString(), readSig: P.textSig(bodies.get(n.id)) });
  const second = nodes()[1];
  const passages = { nodes: new Map([[second.id, { ...NO, claims: 2, open: 1, proposals: 1 }]]), branches: new Map(), levels: [], total: { ...NO, claims: 2, open: 1, proposals: 1 } };
  g = guideOf(w, project, { passages }).guide;
  eq([g.next.action, g.next.node, g.next.count, g.next.tab, g.next.number], ['checkSources', second.id, 2, 'zrodla', '2'], 'Erster Weg: gelesen — die Quellen von 2 prüfen');
  const must = [{ id: 'f1', code: 'usedBeforeIntro', weight: 'must', path: '', node: nodes()[2].id, message: '', why: '', fix: '' }, { id: 'f2', code: 'x', weight: 'should', path: '', message: '', why: '', fix: '' }];
  g = guideOf(w, project, { passages, findings: must }).guide;
  ok(g.also.some((s) => s.action === 'fixFindings' && s.count === 1 && s.node === nodes()[2].id && s.tab === 'kontrola'), 'Erster Weg: daneben — ein Befund „muss" bei 3');
  g = guideOf(w, project, { passages: { ...passages, nodes: new Map(), total: { ...NO, claims: 2, confirmed: 2 } } }).guide;
  eq([g.next.action, g.also.length, g.stand.accepted, g.stand.written, g.stand.units], ['done', 0, 3, 3, 3], 'Erster Weg: alles geprüft — fertig');
  /* „Nicht zufrieden" am zweiten Teil, eine Antwort der KI am dritten. */
  w.set(w.look.get(second.id), { review: 'again' });
  w.set(w.look.get(nodes()[2].id), { thread: [{ id: 'a1', by: 'ai', text: 'Czy tak?', at: NOW.toISOString() }] });
  g = guideOf(w, project).guide;
  eq([g.next.action, g.next.node, g.next.tab], ['answerNotes', nodes()[2].id, 'czytanie'], 'Erster Weg: eine Antwort der KI wartet');
  ok(g.also.some((s) => s.action === 'reviseAgain' && s.node === second.id), 'Erster Weg: daneben — „nicht zufrieden" überarbeiten');
}

/* -- 3b. Ein Buch: „plane die Kapitel von 1" ------------------------------------------------------------------------------ */
{
  const w = world();
  const project = w.add('project', { title: 'Księga', lang: 'pl', purpose: 'Całość.' });
  const applied = WT.applyTemplate(RT.readyDoc('book', 'pl'), project.id, project.data, M.readWork(project, w.look), w.look);
  w.set(project, applied.project);
  for (const s of applied.saves) w.add(s.kind, { ...s.data, id: s.id });
  w.accept(project);
  eq(guideOf(w, project).guide.next.action, 'planBelow', 'Buch (Vorlage): ohne Teile — die Teile planen');
  const parts = [1, 2, 3, 4].map((i) => w.add('node', { project: project.id, order: i, title: `Część ${i}`, purpose: `Cel ${i}.` }));
  parts.forEach((p) => w.accept(p));
  const g = guideOf(w, project).guide;
  eq([g.next.action, g.next.node, g.next.number, g.next.depth, g.next.levelName], ['planBelow', parts[0].id, '1', 1, 'Rozdział'], 'Buch (Vorlage): die Teile angenommen — die Kapitel von 1 planen');
}

/* == 4. Ein großes Werk ========================================================================================================== */
{
  const w = world();
  const project = w.add('project', { title: 'Wielkie dzieło', lang: 'pl', ...shapeProject('book', {}, (k) => k), purpose: 'Całość.' });
  w.accept(project);
  let n = 0;
  for (let p = 1; p <= 10; p += 1) {
    const part = w.add('node', { project: project.id, order: p, title: `Część ${p}`, purpose: 'Cel.' }, `2026-11-${String(10 + p).padStart(2, '0')}T08:00:00.000Z`);
    w.accept(part); n += 1;
    for (let c = 1; c <= 10; c += 1) {
      const chapter = w.add('node', { project: project.id, parent: part.id, order: c, title: `Rozdział ${p}.${c}`, purpose: 'Krok.' });
      w.accept(chapter); n += 1;
      for (let s = 1; s <= 29; s += 1) {
        const written = p <= 5;
        const text = written ? w.add('text', { title: `${p}.${c}.${s}`, project: project.id, body: `Akapit ${p}.${c}.${s}. Słowo za słowem.` }) : undefined;
        const sec = w.add('node', { project: project.id, parent: chapter.id, order: s, title: `Podrozdział ${p}.${c}.${s}`, purpose: 'Myśl.', ...(text === undefined ? {} : { text: text.id }) });
        w.accept(sec); n += 1;
      }
    }
  }
  /* Drei Ebenen erklärt (Teil, Kapitel, Abschnitt) — die Abschnitte sind die Einheiten. */
  w.set(project, { levels: project.data.levels.slice(0, 3) });
  w.accept(project);
  const t0 = performance.now();
  const model = M.readWork(project, w.look);
  const t1 = performance.now();
  const progress = P.workProgress(model, w.look, NOW);
  const guide = G.workGuide(model, w.look, progress, { findings: [], passages: null, pathKey: '' });
  const t2 = performance.now();
  eq(model.nodes.size, n, `Großes Werk: ${n} Knoten`);
  console.log(`  großes Werk: ${n} Knoten — Modell ${Math.round(t1 - t0)} ms, Stand + nächster Schritt ${Math.round(t2 - t1)} ms`);
  ok(t2 - t1 < 1000, `Großes Werk: Stand und nächster Schritt in ${Math.round(t2 - t1)} ms (< 1 s; Modell ${Math.round(t1 - t0)} ms)`);
  eq([guide.next.action, guide.next.number, guide.next.count], ['writeText', '6.1.1', 1450], 'Großes Werk: nächster Schritt — der erste ungeschriebene Abschnitt');
  ok(guide.also.some((s) => s.action === 'readText' && s.count === 1450 && s.number === '1.1.1'), 'Großes Werk: daneben — 1450 Texte lesen, ab 1.1.1');
  eq(progress.whole.balance, { done: n, working: 0, open: 0, total: n }, 'Großes Werk: alles im Plan fertig');
  eq(progress.recent.length, 12, 'Großes Werk: zwölf zuletzt bearbeitet');
  eq(progress.recent[0].node, model.roots[9].id, 'Großes Werk: der zuletzt geänderte Teil zuerst');
}

/* == 5. Die fertigen Vorlagen ======================================================================================================== */
{
  const ready = WT.readyTemplates();
  eq(ready.map((r) => r.key), ['sermon', 'lesson', 'article', 'book', 'scholarly', 'novel', 'cycle'], 'Vorlagen: sieben fertige');
  ok(ready.every((r) => r.name !== '' && !r.name.includes('.') && r.says !== ''), 'Vorlagen: Name und Beschreibung aus den Wörtern');
  for (const r of ready) {
    for (const lang of ['pl', 'de', 'en']) {
      const doc = r.doc(lang);
      const read = WT.readTemplate(doc);
      ok(!('error' in read), `Vorlagen: ${r.key}/${lang} lesbar${'error' in read ? `: ${read.error}` : ''}`);
      ok(doc.lang === lang && doc.levels.every((l) => !l.name.startsWith('workTemplates')) && JSON.stringify(doc).indexOf('workTemplates.') < 0, `Vorlagen: ${r.key}/${lang} ohne fehlende Wörter`);
      ok(doc.passageKinds.some((k) => k.key === doc.defaultKind), `Vorlagen: ${r.key}/${lang} — die Art für Unmarkiertes ist eine der Arten`);
      ok(WT.readTemplate(JSON.stringify(doc)).name === doc.name, `Vorlagen: ${r.key}/${lang} auch als JSON-Text`);
    }
    /* Die Dateien für MCP sind die polnischen. */
    const file = JSON.parse(await readFile(join(process.cwd(), '..', 'templates', 'scriptorium', `${r.key}.json`), 'utf8'));
    eq(file, JSON.parse(JSON.stringify(r.doc('pl'))), `Vorlagen: templates/scriptorium/${r.key}.json ist aktuell (node scripts/work-templates.mjs)`);
  }
  const de = RT.readyDoc('scholarly', 'de');
  eq([de.name, de.levels[0].name, de.passageKinds.find((k) => k.key === 'own').name], ['Wissenschaftliche Arbeit', 'Kapitel', 'Eigene Deutung'], 'Vorlagen: auf Deutsch');
  const sch = RT.readyDoc('scholarly', 'pl');
  const kind = (key) => sch.passageKinds.find((k) => k.key === key);
  eq([kind('source').source, kind('source').sourcePlace, kind('source').sourceFullText], ['required', 'yes', 'yes'], 'Vorlagen: „Ze źródła" — Quelle mit Stelle und Volltext');
  eq([kind('recall').part, kind('recall').partEarlier], ['required', 'yes'], 'Vorlagen: „Przypomnienie" — ein früherer Teil');
  eq(kind('own').forbid, 'quote,cite', 'Vorlagen: „Własna interpretacja" — ohne Zitat und Beleg');
  eq([kind('quote').source, kind('quote').sourcePlace, kind('quote').sourceFullText], ['required', 'yes', 'yes'], 'Vorlagen: „Cytat" — Quelle, Stelle, Volltext');
  const novel = RT.readyDoc('novel', 'pl');
  ok(novel.passageKinds.every((k) => k.source === 'none') && novel.defaultKind === 'narration', 'Vorlagen: Roman — keine Quellen, Narracja als Standard');
  ok(RT.readyDoc('cycle', 'pl').unitTemplates[0].parts.length === 5 && RT.readyDoc('sermon', 'pl').start.length === 3, 'Vorlagen: Zyklus mit Einheitenvorlage, Kazanie mit drei Teilen');
  ok(RT.readyDoc('book', 'pl').rules.every((x) => x.why !== ''), 'Vorlagen: jede Regel mit Grund');

  /* Anwenden auf ein leeres Werk. */
  const w = world();
  const project = w.add('project', { title: 'Cykl adwentowy', lang: 'pl' });
  const applied = WT.applyTemplate(RT.readyDoc('cycle', 'pl'), project.id, project.data, M.readWork(project, w.look), w.look);
  eq([applied.project.projectType, applied.project.latexClass, applied.project.levels.length, applied.project.defaultKind, applied.project.workTemplate], ['series', 'booklet', 1, 'own', 'cycle'], 'Anwenden: Felder des Projekts');
  eq(applied.project.passageKinds.map((k) => k.key), ['scripture', 'recall', 'application', 'own'], 'Anwenden: Arten der Abschnitte');
  eq(applied.saves.map((s) => s.kind).sort(), ['rule', 'rule', 'rule', 'unittemplate'], 'Anwenden: drei Regeln und eine Einheitenvorlage (keine Teile beim Zyklus)');
  ok(applied.saves.filter((s) => s.kind === 'rule').every((s) => s.data.project === project.id && s.data.why !== ''), 'Anwenden: Regeln am Projekt, mit Grund');
  eq([applied.knowledgeName, applied.knowledgeSchema.format, applied.knowledgeSchema.settings], ['Wiedza dzieła „Cykl adwentowy”', 'recreatio.cogita.schema', { purpose: 'work' }], 'Anwenden: Schema und Name der Baza');
  w.set(project, applied.project);
  for (const s of applied.saves) w.add(s.kind, { ...s.data, id: s.id });
  /* Ein zweites Mal: nichts doppelt; schon erklärte Ebenen bleiben; mit Baza kein neues Wissen. */
  w.set(project, { levels: [{ name: 'Tydzień', latex: 'chapter' }], knowledge: [{ base: 'b1' }] });
  const again = WT.applyTemplate(RT.readyDoc('book', 'pl'), project.id, project.data, M.readWork(project, w.look), w.look);
  eq(again.project.levels.map((l) => l.name), ['Tydzień', 'Rozdział', 'Podrozdział', 'Akapit'], 'Anwenden: vorhandene Ebene bleibt, tiefere kommen dazu');
  eq(again.project.passageKinds.map((k) => k.key), ['scripture', 'recall', 'application', 'own', 'source', 'quote', 'example'], 'Anwenden: nur neue Arten kommen dazu');
  eq([again.project.defaultKind, again.project.projectType, again.knowledgeSchema], ['own', 'series', null], 'Anwenden: Gesetztes bleibt, kein zweites Wissen');
  const twice = WT.applyTemplate(RT.readyDoc('cycle', 'pl'), project.id, project.data, M.readWork(project, w.look), w.look);
  eq(twice.saves.length, 0, 'Anwenden: dieselbe Vorlage noch einmal — nichts doppelt');

  /* Als Vorlage speichern. */
  const k = world();
  const kp = k.add('project', { title: 'Moje kazanie', lang: 'pl', ...shapeProject('sermon', {}, (x) => x), purpose: 'Treść, która nie idzie do szablonu.', passageKinds: RT.readyDoc('sermon', 'pl').passageKinds, defaultKind: 'own',
    roles: [{ value: 'swiadectwo', label: 'Świadectwo', brings: 'any' }] });
  ['Wejście', 'Myśl', 'Zastosowanie'].forEach((title, i) => k.add('node', { project: kp.id, order: i + 1, title, role: 'new', targetMinutes: 2 }));
  k.add('rule', { project: kp.id, rule: 'Bez łaciny.', why: 'Słuchacze jej nie znają.', weight: 'must' });
  const mine = WT.templateOfWork(M.readWork(kp, k.look), k.look, 'Moje kazanie niedzielne');
  const back = WT.readTemplate(mine);
  ok(!('error' in back), 'Als Vorlage: wieder lesbar');
  eq([mine.name, mine.says, mine.levels.length, mine.start.map((s) => s.title), mine.rules.map((r) => r.rule), mine.roles.map((r) => r.value), mine.defaultKind],
    ['Moje kazanie niedzielne', '', 1, ['Wejście', 'Myśl', 'Zastosowanie'], ['Bez łaciny.'], ['swiadectwo'], 'own'], 'Als Vorlage: Gestalt ohne Inhalt');
  ok(!JSON.stringify(mine).includes('Treść, która nie idzie'), 'Als Vorlage: der Zweck des Werks bleibt draussen');

  /* Fehler mit Grund, in der Sprache der App. */
  const err = (doc) => { const r = WT.readTemplate(doc); return 'error' in r ? r.error : ''; };
  ok(err('{nie json').includes('JSON'), 'Fehler: kein JSON');
  ok(err({ format: 'x', name: 'a' }).includes('Nieznany format'), 'Fehler: falsches Format');
  ok(err({ format: 'recreatio/work-template', version: 9, name: 'a' }).includes('wersję 9'), 'Fehler: neuere Version');
  ok(err({ format: 'recreatio/work-template', name: '' }).includes('nazwy'), 'Fehler: ohne Namen');
  ok(err({ format: 'recreatio/work-template', name: 'a', passageKinds: [{ key: 'a' }], defaultKind: 'b' }).includes('„b”'), 'Fehler: Standardart unbekannt');
  ok(err({ format: 'recreatio/work-template', name: 'a', rules: [{ rule: 'x', check: 'nope' }] }).includes('rules[1].check'), 'Fehler: unbekannte Prüfung mit Ort');
  ok(err({ format: 'recreatio/work-template', name: 'a', passageKinds: [{ key: 'a' }, { key: 'a' }] }).includes('dwa razy'), 'Fehler: Schlüssel doppelt');
}

/* == 6. Das Schema des Wissens in Cogita ================================================================================================ */
{
  const fresh = { libraryId: 'D', areaId: 'area-d', revision: 1, loaded: true, all: () => [], get: () => undefined, byKey: () => undefined, save: async (x) => x, subscribe: () => () => undefined };
  for (const key of RT.READY_KEYS) {
    const doc = RT.readyDoc(key, 'pl');
    const applied = WT.applyTemplate(doc, 'p1', { title: 'Dzieło' }, null);
    const plan = CJ.planImport(new CS.CogitaLibrary(fresh, true), applied.knowledgeSchema);
    ok(!('error' in plan), `Wissen ${key}: planImport nimmt das Schema an${'error' in plan ? `: ${plan.error}` : ''}`);
    eq(plan.warnings, [], `Wissen ${key}: ohne Warnung`);
    eq(plan.kinds.length, doc.knowledge.kinds.length, `Wissen ${key}: alle Arten`);
    ok(plan.docs.some((d) => d.kind === 'settings' && d.data.purpose === 'work'), `Wissen ${key}: die Baza ist das Wissen eines Werks`);
  }
  const plan = CJ.planImport(new CS.CogitaLibrary(fresh, true), WT.applyTemplate(RT.readyDoc('scholarly', 'pl'), 'p1', { title: 'Praca' }, null).knowledgeSchema);
  const term = plan.kinds.find((k) => k.def.name === 'Termin').def;
  const src = term.fields.find((f) => f.key === 'zrodla');
  ok(src.type === 'ref' && src.locator === true && src.multi === true && src.to.includes('work'), 'Wissen: die Quellen eines Begriffs — Werke der Bibliothek mit Stelle');
  ok(['definition', 'forms', 'forbidden', 'preferred', 'usage'].every((r) => term.fields.some((f) => f.role === r)) && term.fields.some((f) => f.prerequisite === 'up'), 'Wissen: Rollen der Felder wie in dzielo.json');
  const idea = plan.kinds.find((k) => k.def.name === 'Idea').def;
  ok(idea.fields.find((f) => f.key === 'wymaga').to.includes(term.id || plan.kinds.find((k) => k.def.name === 'Termin').id), 'Wissen: Verweise zwischen den Arten im Dokument aufgelöst');
}

/* == 7. „Nicht zufrieden" als Knopf ================================================================================================== */
{
  const node = { id: 'n1', review: 'again', thread: [], virtual: false };
  const html = renderToStaticMarkup(createElement(ReviewPanel, { ctx: { store: { get: () => undefined }, readOnly: false }, node, paras: 0 }));
  ok(html.includes('review-state is-again is-on') && html.includes('niezadowalające') && html.includes('AI przechodzi to jeszcze raz'), 'Urteil: „nicht zufrieden" als gewählter Knopf mit Hinweis');
}

await rm(workspace, { recursive: true, force: true });
console.log(`app-work-progress-check: ${checks} checks passed`);
