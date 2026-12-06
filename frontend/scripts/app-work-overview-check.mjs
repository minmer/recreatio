/**
 * 2026-12-06 — DER GEFÜHRTE WEG UND DIE ÜBERSICHT EINES WERKS, nachgemessen (documentation/WORK.md). Ohne Browser und
 * ohne Dienst:
 *
 *   1. Ein neues Werk aus einer Vorlage (der reine Plan von „Neues Werk"): Projekt mit Name, Sprache, Publikum, Zweck
 *      und Vorlage, die ersten Teile, Regeln, Vorlagen der Einheiten, die Baza wiedzy mit Schema; ein leeres Werk; eine
 *      eigene Vorlage (Eintrag `worktemplate`). Die Übersicht des leeren Werks: die Führung sagt „Beschreibe das Ganze".
 *   2. Ein Kazanie mit drei Teilen: eine kleine Ansicht, ohne Balken, Filter und Ebenen-Tabelle.
 *   3. Ein Buch mit vier Teilen: Teil I angenommen, Teil II in Besprechung mit einem Kapitel „nicht zufrieden", III–IV
 *      nicht begonnen → Zeichen im Baum, Balance, II aktiv, III–IV ruhend, „zuletzt bearbeitet" → das Kapitel.
 *   4. Ein grosses Werk (3 000 Knoten): gezeichnet nur, was aufgeklappt ist, schnell; die Führungsleiste; lose Texte.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-work-overview-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * as M from '${app}scriptorium/work/workModel';
export * as CR from '${app}scriptorium/work/workCreate';
export * as S from '${app}scriptorium/work/workStand';
export * as TP from '${app}scriptorium/work/workTemplate';
export { OverviewView, isSmallWork } from '${app}scriptorium/work/OverviewView';
export { GuideBar, stepText } from '${app}scriptorium/work/GuideBar';
export { renderToStaticMarkup } from 'react-dom/server';
export { createElement } from 'react';
export { t } from '${app}core/i18n';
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
const { M, CR, S, TP, OverviewView, isSmallWork, GuideBar, stepText, renderToStaticMarkup, createElement, t } = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

/* -- Werkzeug ------------------------------------------------------------------------------------- */

const NOW = new Date('2026-12-06T12:00:00Z');
const daysAgo = (n) => new Date(NOW.getTime() - n * 86_400_000).toISOString();
let counter = 0;
const uuid = () => { counter += 1; return `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`; };
function world() {
  const entries = [];
  const add = (kind, data, more = {}) => { const e = { id: more.id ?? uuid(), kind, data, updatedAt: more.at ?? daysAgo(60), ...(more.key === undefined ? {} : { key: more.key }) }; entries.push(e); return e; };
  const look = {
    revision: 1,
    all: () => entries,
    get: (id) => entries.find((e) => e.id === id),
    byKey: (key) => entries.find((e) => e.key !== undefined && e.key.toLowerCase() === key.replace(/^@/, '').toLowerCase()),
    readable: () => entries,
    ofKind: (kind) => entries.filter((e) => e.kind === kind),
    title: (e) => (typeof e.data.title === 'string' ? e.data.title : typeof e.data.name === 'string' ? e.data.name : ''),
    save: async () => undefined
  };
  return { entries, add, look };
}
const accept = (e) => { e.data = { ...e.data, ...M.acceptPatch(e.data) }; return e; };
/* Was `useWork` liefert, so weit die Übersicht es liest. */
function ctxOf(look, project, readOnly = false) {
  const model = M.readWork(project, look);
  const work = { model, report: () => ({ findings: [] }), reports: [], passages: null, paths: M.pathsOf(model), templates: new Map(), workingLevel: M.workingLevel(M.stageProgress(model, look)) };
  return {
    me: { ring: null }, store: look, library: { libraryId: 'lib', areaId: 'area', name: 'Skryptorium', writes: true }, project, work, lens: null, readOnly,
    path: '', setPath: () => undefined, href: (...x) => '#/' + x.join('/'), setProject: () => undefined
  };
}
const render = (ctx) => {
  const stand = S.standOf(ctx.work, ctx.store, '', NOW);
  return { stand, html: renderToStaticMarkup(createElement(OverviewView, { ctx, stand })), bar: renderToStaticMarkup(createElement(GuideBar, { ctx, stand })) };
};
const count = (html, needle) => html.split(needle).length - 1;

/* == 1. Ein neues Werk aus einer Vorlage ============================================================= */
{
  const ready = TP.readyTemplates();
  ok(ready.length > 0, 'Neu: fertige Vorlagen sind da');
  const sermon = ready.find((r) => r.key === 'sermon') ?? ready[0];
  const { add, look, entries } = world();
  /* Eine eigene Vorlage: das Werk als Vorlage gespeichert — sie steht in der Wahl, hinter den fertigen. */
  const ownDoc = TP.templateOfWork(M.readWork(add('project', { title: 'Wzór' }), look), look, 'Moje kazanie');
  const own = add('worktemplate', { name: 'Moje kazanie', says: 'Trzy części.', doc: JSON.stringify(ownDoc) });
  const broken = add('worktemplate', { name: 'Zepsuty', doc: '{ nie json' });
  const choices = CR.templateChoices(entries);
  eq(choices.slice(0, ready.length).map((c) => c.id), ready.map((r) => `ready:${r.key}`), 'Neu: zuerst die fertigen Vorlagen');
  ok(choices.some((c) => c.id === `own:${own.id}` && c.own && CR.templateDoc(c.doc('pl')) !== null), 'Neu: die eigene Vorlage ist lesbar und wählbar');
  ok(CR.templateError(choices.find((c) => c.id === `own:${broken.id}`).doc('pl')) !== null, 'Neu: eine kaputte eigene Vorlage sagt, warum');

  const doc = sermon.doc('pl');
  const plan = CR.planNewWork({ projectId: 'p-new', name: '  Kazania adwentowe ', lang: 'pl', audience: 'Parafianie', purpose: 'Przygotować na święta.', template: doc, templateId: `ready:${sermon.key}`, knowledge: true, knowledgeFallback: 'Wiedza: Kazania adwentowe' });
  eq([plan.project.id, plan.project.kind, plan.project.data.title, plan.project.data.lang, plan.project.data.audience, plan.project.data.purpose, plan.project.data.workTemplate],
    ['p-new', 'project', 'Kazania adwentowe', 'pl', 'Parafianie', 'Przygotować na święta.', `ready:${sermon.key}`], 'Neu: das Projekt mit Name, Sprache, Publikum, Zweck, Vorlage');
  ok(Array.isArray(plan.project.data.levels) && plan.project.data.levels.length > 0, 'Neu: die Ebenen der Vorlage');
  ok(plan.saves.some((s) => s.kind === 'node') && plan.saves.filter((s) => s.kind === 'node').every((s) => s.data.project === 'p-new'), 'Neu: erste Teile, am neuen Projekt');
  ok(plan.knowledge !== null && plan.knowledge.name !== '' && plan.knowledge.schema !== null && Array.isArray(plan.knowledge.schema.kinds) && plan.knowledge.schema.kinds.length > 0, 'Neu: die Baza wiedzy mit den Arten der Vorlage');
  const noBase = CR.planNewWork({ projectId: 'p2', name: 'X', lang: 'de', audience: '', purpose: '', template: doc, templateId: 'ready:x', knowledge: false, knowledgeFallback: '' });
  ok(noBase.knowledge === null && noBase.project.data.audience === undefined && noBase.project.data.lang === 'de', 'Neu: ohne Baza, ohne leere Felder, Sprache gewählt');
  const empty = CR.planNewWork({ projectId: 'p3', name: 'Leer', lang: 'en', audience: '', purpose: '', template: null, templateId: '', knowledge: true, knowledgeFallback: 'Knowledge of Leer' });
  eq([empty.saves.length, empty.knowledge, empty.project.data.workTemplate], [0, { name: 'Knowledge of Leer', schema: null }, undefined], 'Neu: ein leeres Werk — nur das Projekt (und die Baza ohne Schema)');

  /* Gespeichert wie von „Neues Werk" (ohne Publikum und Zweck), dann die Übersicht: die Führung sagt „Beschreibe das Ganze". */
  const fresh = CR.planNewWork({ projectId: 'p-new', name: 'Kazania adwentowe', lang: 'pl', audience: '', purpose: '', template: doc, templateId: `ready:${sermon.key}`, knowledge: true, knowledgeFallback: 'Wiedza' });
  const project = add('project', fresh.project.data, { id: 'p-new', at: NOW.toISOString() });
  for (const s of fresh.saves) add(s.kind, s.data, { id: s.id, key: s.key, at: NOW.toISOString() });
  const ctx = ctxOf(look, project);
  const { stand, html, bar } = render(ctx);
  eq(stand.guide.next.action, 'describeWhole', 'Neu: der nächste Schritt — das Ganze beschreiben');
  /* 2026-12-06 — die Führung sagt, wer dran ist (workTurn.ts): hier die KI, die das Ganze beschreibt — kein Knopf „Plane …" für den Autor. */
  ok(typeof stepText(stand.guide.next, t) === 'string', 'Neu: der Satz des Schritts (für die Liste der Werke) bleibt');
  const say = t('workReview.turn.describeWhole');
  ok(html.includes(say) && html.includes('guide-box'), 'Neu: die Übersicht zeigt, wer dran ist');
  ok(html.includes('href="#/przeglad/~"'), 'Neu: der Knopf führt in die Durchsicht des Ganzen');
  ok(bar.includes(say) && bar.includes('guide-bar'), 'Neu: die Leiste über den anderen Reitern sagt dasselbe in einer Zeile');
  ok(!html.includes(t('workOverview.guide.noBase')), 'Neu: kein falscher Alarm „Baza konnte nicht angelegt werden" (das zeigt KnowledgeBox in der Durchsicht)');
  ok(html.includes(t('workOverview.help.title')), 'Neu: „Wie ein Werk entsteht" ist da');
  /* Ein ganz leeres Werk: kein Baum, nur die Führung. */
  const bare = add('project', { title: 'Pusto' });
  const bareOut = render(ctxOf(look, bare));
  eq(bareOut.stand.guide.next.action, 'describeWhole', 'Leer: das Ganze beschreiben');
  ok(bareOut.html.includes(t('workOverview.empty')) && !bareOut.html.includes('ov-tree'), 'Leer: kein Baum, ein Satz, was zu tun ist');
}

/* == 2. Ein Kazanie mit drei Teilen ================================================================== */
{
  const { add, look } = world();
  const project = accept(add('project', { title: 'Kazanie na I Niedzielę', lang: 'pl', purpose: 'Czuwanie.', levels: [{ name: 'Część' }] }));
  const parts = ['Wstęp', 'Rozwinięcie', 'Zastosowanie'].map((title, i) => add('node', { project: project.id, title, order: i + 1, purpose: `Cel ${i + 1}.` }));
  accept(parts[0]);
  const ctx = ctxOf(look, project);
  ok(isSmallWork(ctx.work.model.nodes), 'Kazanie: ein kleines Werk');
  const { html } = render(ctx);
  ok(html.includes('overview is-small'), 'Kazanie: die kleine Ansicht');
  ok(!html.includes('ov-bar') && !html.includes('ov-filters') && !html.includes('ov-levels'), 'Kazanie: keine Balken, keine Filter, keine Ebenen-Tabelle');
  ok(['Wstęp', 'Rozwinięcie', 'Zastosowanie'].every((x) => html.includes(x)), 'Kazanie: die drei Teile');
  eq(count(html, 'class="ov-node'), 3, 'Kazanie: drei Zeilen');
  ok(html.includes('ov-mark is-accepted') && html.includes('ov-mark is-proposed'), 'Kazanie: angenommen und vorgeschlagen markiert');
  ok(!html.includes('ov-legend"><li><span class="ov-mark is-notStarted'), 'Kazanie: die Legende nennt nur, was vorkommt');
}

/* == 3. Ein Buch: I angenommen, II in Besprechung mit einem Kapitel „nicht zufrieden", III–IV nicht begonnen === */
{
  const { add, look } = world();
  const project = accept(add('project', { title: 'Księga', lang: 'pl', purpose: 'O rzece.', levels: [{ name: 'Część' }, { name: 'Rozdział' }] }));
  const parts = [];
  const chapters = [];
  for (let p = 1; p <= 4; p += 1) {
    const started = p <= 2;
    const part = add('node', { project: project.id, title: `Część ${p}`, order: p, ...(started ? { purpose: `Cel części ${p}.` } : {}) }, { at: daysAgo(p === 2 ? 3 : 40) });
    parts.push(part);
    if (!started) continue;
    for (let c = 1; c <= 3; c += 1) {
      chapters.push(add('node', { project: project.id, parent: part.id, title: `Rozdział ${p}.${c}`, order: c, purpose: `Cel ${p}.${c}.` }, { at: daysAgo(40) }));
    }
  }
  accept(parts[0]);
  for (const ch of chapters.slice(0, 3)) accept(ch);
  parts[1].data = { ...parts[1].data, review: 'revise' };
  const notSatisfied = chapters[4];
  accept(notSatisfied);
  notSatisfied.data = { ...notSatisfied.data, review: 'again' };
  notSatisfied.updatedAt = daysAgo(1);
  const ctx = ctxOf(look, project);
  const { stand, html } = render(ctx);
  const st = (n) => stand.progress.nodes.get(n.id);
  eq([st(parts[0]).state, st(parts[1]).state, st(notSatisfied).state, st(parts[2]).state, st(parts[3]).state], ['accepted', 'discussion', 'again', 'notStarted', 'notStarted'], 'Buch: die Zustände');
  eq([st(parts[1]).active, st(parts[2]).active, st(parts[3]).active], [true, false, false], 'Buch: II aktiv, III–IV ruhend');
  eq(stand.progress.recent[0].node, notSatisfied.id, 'Buch: zuletzt bearbeitet — das Kapitel');
  const b1 = stand.progress.branches.get(parts[0].id);
  ok(b1.done === b1.total && b1.total === 4, 'Buch: Teil I ganz fertig (er und drei Kapitel)');
  const b2 = stand.progress.branches.get(parts[1].id);
  ok(b2.working >= 2 && b2.total === 4, 'Buch: Teil II in Arbeit');
  ok(html.includes('ov-mark is-discussion') && html.includes('ov-mark is-again') && html.includes('ov-mark is-notStarted'), 'Buch: Zeichen im Baum');
  ok(html.includes('ov-bar is-wide') && html.includes('ov-bar-done') && html.includes('ov-bar-working'), 'Buch: die Balance des Ganzen');
  ok(html.includes('ov-levels') && html.includes('Rozdział'), 'Buch: die Balance je Ebene');
  ok(html.includes('ov-filters'), 'Buch: Filter');
  ok(html.includes('Rozdział 2.2') && html.includes(t('workOverview.state.again')), 'Buch: das Kapitel „nicht zufrieden" steht im Baum (aufgeklappt bis zur Ebene der Arbeit)');
  ok(html.includes('class="ov-node is-active"') && html.includes('class="ov-node is-resting"'), 'Buch: aktiv und ruhend unterschieden');
  const recent = html.slice(html.indexOf('ov-recent-list'));
  ok(recent.indexOf('Rozdział 2.2') > -1 && recent.indexOf('Rozdział 2.2') < (recent.indexOf('Część 2') === -1 ? Infinity : recent.indexOf('Część 2')), 'Buch: „zuletzt bearbeitet" beginnt mit dem Kapitel');
  ok(html.includes(`href="#/poziomy/${notSatisfied.id}"`) && html.includes(`href="#/czytanie/${notSatisfied.id}"`), 'Buch: ein Klick zur Ebene und zum Lesen');
  const againBtn = `class="wk-link-btn">${t('workOverview.tree.notSatisfied')}</button>`;
  ok(html.includes(againBtn), 'Buch: „nicht zufrieden" für Schreibende');
  ok(!render(ctxOf(look, project, true)).html.includes(againBtn), 'Buch: nicht für Lesende');
  ok(['reviewLevel', 'reviseAgain', 'answerNotes', 'planBelow'].includes(stand.guide.next.action), `Buch: ein sinnvoller nächster Schritt (${stand.guide.next.action})`);
}

/* == 4. Ein grosses Werk: nur Aufgeklapptes, schnell =============================================== */
{
  const { add, look, entries } = world();
  const project = accept(add('project', { title: 'Wielkie', levels: [{ name: 'Część' }, { name: 'Rozdział' }, { name: 'Akapit' }] }));
  for (let p = 1; p <= 10; p += 1) {
    const part = accept(add('node', { project: project.id, title: `P${p}`, order: p, purpose: 'x' }));
    for (let c = 1; c <= 15; c += 1) {
      const ch = add('node', { project: project.id, parent: part.id, title: `C${p}.${c}`, order: c, purpose: 'y' });
      for (let s = 1; s <= 19; s += 1) add('node', { project: project.id, parent: ch.id, title: `S${p}.${c}.${s}`, order: s });
    }
  }
  const ctx = ctxOf(look, project);
  ok(ctx.work.model.nodes.size === 3010, 'Gross: 3 010 Knoten');
  const started = performance.now();
  const { html } = render(ctx);
  const ms = performance.now() - started;
  const rows = count(html, 'class="ov-node');
  ok(rows < 400, `Gross: nur das Aufgeklappte gezeichnet (${rows} Zeilen)`);
  ok(html.includes('P1') && html.includes('C1.1') && rows === 160, 'Gross: bis zur Ebene der Arbeit (Kapitel) aufgeklappt');
  ok(html.includes(t('workOverview.tree.children', { count: 19 })), 'Gross: die Zahl der Kinder am zugeklappten Knoten');
  ok(ms < 3000, `Gross: schnell (${Math.round(ms)} ms)`);
  /* Lose Texte: ohne Projekt und von keinem Knoten verlinkt. */
  const loose = add('text', { title: 'Luźny' });
  const ofWork = add('text', { title: 'W dziele', project: project.id });
  const linked = add('text', { title: 'Przy węźle' });
  add('node', { project: project.id, title: 'Z tekstem', text: linked.id });
  eq(S.looseTexts(entries).map((e) => e.id), [loose.id], 'Lose Texte: nur der lose');
  void ofWork;
  const summary = S.workSummary(project, look, NOW);
  ok(summary.total > 0 && summary.nodes === 3011 && typeof summary.next.action === 'string', 'Werke: Zusammenfassung mit nächstem Schritt');
}

await rm(workspace, { recursive: true, force: true });
console.log(`app-work-overview-check: ${checks} checks passed`);
