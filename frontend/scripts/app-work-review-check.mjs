/**
 * 2026-12-06 — DIE DURCHSICHT EINES WERKS, als Besitzer durchgegangen (scriptorium/work/ReviewView.tsx, workTurn.ts).
 * Ohne Browser, ohne Dienst, im Speicher:
 *
 *   1. Das Ganze ist angenommen, fünf Teile sind gerade importiert (Protokoll: 5 Knoten + 24 Regeln mit Schlüsseln
 *      wie `wlk-r-1`) → der Autor ist dran, „5 of 5 waiting"; die Zusammenfassung „Part: 5 · 24 rules", kein `wlk-r-`.
 *   2. Mit den Tasten entschieden (die reinen Funktionen, die die Tasten rufen): zwei angenommen, einer zur
 *      Überarbeitung mit Kommentar, einer „nicht zufrieden", einer gestrichen → „5 of 5 decided", die KI ist dran
 *      (2 überarbeiten), die Bitte nennt beide und das Projekt.
 *   3. Die KI antwortet (Import: Beschreibung geändert + Antwort im Gespräch; `review` bleibt) → der Autor ist dran,
 *      nimmt beide an → die KI bereitet die Kapitel vor; dann der Import der Kapitel → der Autor ist für die Kapitel dran.
 *   4. Alles angenommen → Ende der Ebene + Bitte „Section"; die unterste Ebene angenommen ohne Text → die KI schreibt.
 *   Jeder Stand gezeichnet: Satz, Schlange in Reihenfolge des Dokuments (Wartendes offen), Entschiedenes als eine Zeile, kein
 *   Textfeld in den Karten, das „Mehr"-Menü. Am Ende die Klicks/Tasten gegen den alten Weg.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-work-review-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * as M from '${app}scriptorium/work/workModel';
export * as S from '${app}scriptorium/work/workStand';
export * as TU from '${app}scriptorium/work/workTurn';
export * as IC from '${app}scriptorium/work/ImportChanges';
export { importLogs, aiImproved } from '${app}scriptorium/scriptoriumJson';
export { EMPTY_KNOWLEDGE } from '${app}scriptorium/work/workKnowledge';
export { ReviewView, keyAction, nextWaiting } from '${app}scriptorium/work/ReviewView';
export { WorkTabs } from '${app}scriptorium/work/WorkView';
export { GuideBar } from '${app}scriptorium/work/GuideBar';
export { renderToStaticMarkup } from 'react-dom/server';
export { createElement } from 'react';
export { t, tFor } from '${app}core/i18n';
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
const X = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
const { M, S, TU, IC, importLogs, aiImproved, EMPTY_KNOWLEDGE, ReviewView, keyAction, nextWaiting, WorkTabs, GuideBar, renderToStaticMarkup, createElement, tFor } = X;
const t = tFor('en');

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

/* -- Werkzeug ------------------------------------------------------------------------------------- */

const NOW = new Date('2026-12-06T12:00:00Z');
let counter = 0;
const uuid = () => { counter += 1; return `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`; };
const entries = [];
const look = {
  revision: 1,
  all: () => entries,
  get: (id) => entries.find((e) => e.id === id),
  byKey: (key) => entries.find((e) => e.key !== undefined && e.key.toLowerCase() === key.replace(/^@/, '').toLowerCase()),
  readable: () => entries,
  ofKind: (kind) => entries.filter((e) => e.kind === kind),
  title: (e) => (typeof e.data.title === 'string' ? e.data.title : typeof e.data.name === 'string' ? e.data.name : (e.key ?? '')),
  /* Speichern wie der Speicher: der Eintrag bekommt die neuen Daten. */
  save: async (input) => {
    const e = entries.find((x) => x.id === input.id);
    if (e === undefined) entries.push({ id: input.id, kind: input.kind, data: input.data, updatedAt: NOW.toISOString(), ...(input.key === undefined ? {} : { key: input.key }) });
    else e.data = input.data;
    look.revision += 1;
    return e;
  }
};
const add = (kind, data, key) => { const e = { id: uuid(), kind, data, updatedAt: NOW.toISOString(), ...(key === undefined ? {} : { key }) }; entries.push(e); return e; };
const accept = (e) => { e.data = { ...e.data, ...M.acceptPatch(e.data) }; return e; };
/* Ein Import: nur die gesendeten Felder ändern sich; `review`/`acceptedSig` bleiben (scriptoriumJson.ts). */
const importNode = (e, patch, aiNote) => {
  const thread = aiNote === undefined ? e.data.thread : [...(e.data.thread ?? []), { id: `ai${uuid().slice(-4)}`, by: 'ai', text: aiNote, at: NOW.toISOString() }];
  /* Wie der Import: was die KI an der Beschreibung ändert, trägt die Marke „von der KI verbessert, nicht geprüft". */
  const improved = aiImproved(e.data, { ...e.data, ...patch });
  e.data = { ...e.data, ...patch, ...(thread === undefined ? {} : { thread }), ...(improved.length === 0 ? {} : { aiUnchecked: 'yes', aiFields: improved.join(', ') }) };
  look.revision += 1;
};

function ctxOf(project, readOnly = false) {
  const model = M.readWork(project, look);
  const lastImport = entries.filter((e) => e.kind === 'importlog' && e.data.project === project.id).sort((a, b) => String(b.data.at).localeCompare(String(a.data.at)))[0];
  const work = { model, knowledge: EMPTY_KNOWLEDGE, lastImport, report: () => ({ findings: [] }), reports: [], passages: null, paths: M.pathsOf(model), templates: new Map(), workingLevel: 0 };
  return {
    me: { ring: null }, store: look, library: { libraryId: 'lib', areaId: 'area', name: 'Scriptorium', writes: true }, project, work, lens: null, readOnly,
    path: '', setPath: () => undefined, href: (...x) => '#/' + x.join('/'), setProject: (patch) => { project.data = { ...project.data, ...patch }; }
  };
}
const render = (ctx, selected = null) => {
  const stand = S.standOf(ctx.work, ctx.store, '', NOW);
  return renderToStaticMarkup(createElement(ReviewView, { ctx, selected, stand }));
};
const queueOf = (html) => html.slice(html.indexOf('class="rv-queue"'), html.indexOf('class="rv-keys"') > 0 ? html.indexOf('class="rv-keys"') : undefined);
const cardIds = (html) => [...queueOf(html).matchAll(/id="rv-card-([^"]+)"/g)].map((m) => m[1]);
const turn = (project, scope = null) => TU.turnOf(M.readWork(project, look), look, scope, '', t);

/* Klicks und Tasten: neu (Tasten) gegen alt (LevelView: je Stück scrollen + 1 Klick; überarbeiten: Klick + Kommentare öffnen + speichern). */
const tally = { keys: 0, typed: 0, old: 0, scrolls: 0 };
async function press(project, key, note) {
  const ctx = ctxOf(project);
  const items = TU.scopeItems(ctx.work.model, look, null, '');
  const order = items.map((i) => ({ id: i.node.id, waiting: i.status === 'waiting' }));
  const focus = pressFocus ?? order.find((o) => o.waiting)?.id;
  const action = keyAction(key);
  ok(action !== null && 'verdict' in action, `Taste ${key}: eine Entscheidung`);
  tally.keys += 1;
  tally.old += 1; tally.scrolls += 1;
  if (note !== undefined) { tally.keys += 1; tally.typed += note.length; tally.old += 2; }
  const node = ctx.work.model.nodes.get(focus);
  await TU.decide(look, node, action.verdict, note ?? '');
  pressFocus = nextWaiting(order, focus);
  return look.get(focus);
}
let pressFocus = null;

/* == 1. Das Ganze angenommen, fünf Teile importiert ==================================================== */

const project = accept(add('project', {
  title: 'Walking Through the Year', lang: 'en', purpose: 'A book on walking as prayer.', audience: 'Parish readers', synopsis: 'Walking slows us down to see.',
  levels: [{ name: 'Part' }, { name: 'Chapter' }, { name: 'Section' }], knowledge: [{ base: 'kb-1' }]
}, 'walk'));
const parts = [1, 2, 3, 4, 5].map((n) => add('node', {
  project: project.id, title: `Part ${n} title`, order: n, purpose: `Purpose of part ${n}.`, synopsis: `Key thought ${n}.`, why: `Why part ${n} stands here.`, role: 'new',
  targetPages: 20, marks: [], decisions: [{ text: `Decision ${n}`, why: `Because ${n}` }], questions: [{ text: `Question ${n}?` }]
}, `wlk-p-${n}`));
const rules = Array.from({ length: 24 }, (_, i) => add('rule', { project: project.id, rule: `Rule number ${i + 1} says something.` }, `wlk-r-${i + 1}`));
const changes = [
  ...parts.map((p) => ({ id: p.id, kind: 'node', title: p.data.title, change: 'new', fields: [], project: project.id })),
  ...rules.map((r) => ({ id: r.id, kind: 'rule', title: r.key, change: 'new', fields: [], project: project.id }))
];
for (const log of importLogs(changes, NOW.toISOString())) add(log.kind, log.data);
{
  const ctx = ctxOf(project);
  const tu = turn(project);
  eq([tu.owner, tu.kind, tu.count, tu.total, tu.decided], ['author', 'decide', 5, 5, 0], '1: der Autor ist dran, 5 von 5 warten');
  ok(tu.sentence.includes('5 of 5 waiting'), `1: der Satz — ${tu.sentence}`);
  eq(tu.request, '', '1: keine Bitte, wenn der Autor dran ist');
  eq(TU.focusScope(ctx.work.model, look, ''), null, '1: der Bereich zuerst: das Ganze (seine Teile)');
  const groups = IC.changeGroups(ctx.work.lastImport, ctx.work.model, (id) => { const e = look.get(id); return e === undefined ? undefined : look.title(e); });
  const summary = IC.changeSummary(groups, ctx.work.model, t);
  eq(summary, 'Part: 5 · 24 rules', '1: die Zusammenfassung des Imports');
  const html = render(ctx);
  ok(html.includes(tu.sentence) && html.includes('rv-turn is-author'), '1: der Satz oben, der Autor dran');
  ok(html.includes('Part: 5 · 24 rules'), '1: die Zusammenfassung steht im Schirm (eine Zeile)');
  ok(!html.includes('wlk-r-') && !html.includes('wlk-p-'), '1: keine technischen Schlüssel');
  ok(html.includes('0 of 5 decided'), '1: EIN Balken „0 of 5 decided"');
  const ids = cardIds(html);
  eq(ids, ['whole', ...parts.map((p) => p.id)], '1: das Ganze, dann die fünf in Lesereihenfolge');
  ok(queueOf(html).includes('rv-card is-accepted is-closed'), '1: das angenommene Ganze ist eine Zeile');
  ok(!queueOf(html).includes('<textarea'), '1: kein Textfeld in den Karten');
  ok(queueOf(html).includes('Purpose of part 3.') && queueOf(html).includes('Why part 3 stands here.'), '1: der Inhalt ganz, als Text');
  /* 2026-12-13 — Fragen und Entscheidungen stehen nicht in den Karten, sondern in einem eigenen Abschnitt davor. */
  const cards = queueOf(html).slice(queueOf(html).indexOf('rv-card-'));
  ok(!cards.includes('Decision 3') && !cards.includes('Question 3?'), '1: Fragen und Entscheidungen nicht in den Karten');
  const qd = html.slice(html.indexOf('class="rv-qd"'), html.indexOf('class="rv-queue"'));
  ok(html.indexOf('class="rv-qd"') > 0 && qd.includes('Question 3?') && qd.includes('Decision 3 — Because 3') && qd.includes('5 questions wait for your answer'), '1: der Abschnitt „Fragen und Entscheidungen" nennt alle fünf');
  ok(qd.indexOf('Question 1?') < qd.indexOf('Question 5?') && qd.includes('<details class="rv-qd-decisions">') && !qd.includes('<details class="rv-qd-decisions" open'), '1: Fragen in Lesereihenfolge offen, Entscheidungen zugeklappt');
  ok(queueOf(html).includes('20 pages') && queueOf(html).includes('>Role<'), '1: Umfang und Rolle');
  eq((queueOf(html).match(/class="rv-actions"/g) ?? []).length, 5, '1: eine Reihe Entscheidungen je wartender Karte');
  ok(['Accept', 'Revise', 'Not satisfied', 'Remove', 'Comment'].every((w) => queueOf(html).includes(w)), '1: Annehmen · Überarbeiten · Nicht zufrieden · Streichen · Kommentar');
  ok(html.includes(t('workReview.keys')), '1: die Tasten einmal genannt');
  ok(html.includes('level-json') && html.includes(t('workReview.importTitle').replace("'", '&#x27;')), '1: der Import der Antwort der KI ist erreichbar');
  const ro = render(ctxOf(project, true));
  ok(!ro.includes('rv-actions') && !ro.includes('rv-keys'), '1: Lesende: keine Entscheidungen, keine Tasten');
  const tabs = renderToStaticMarkup(createElement(WorkTabs, { ctx, tab: 'poziomy' }));
  ok(tabs.includes('>Review<') && tabs.includes('>Read<') && tabs.includes('>Plan<') && tabs.includes('<details class="work-more"') && tabs.includes('<summary'), '1: drei Reiter und EIN „Mehr"');
  ok(tabs.includes('wk-tab wk-tab-on" href="#/przeglad"'), '1: die alte Adresse poziomy öffnet die Durchsicht');
  const moreOn = renderToStaticMarkup(createElement(WorkTabs, { ctx, tab: 'reguly' }));
  ok(moreOn.includes('More: Rules') || moreOn.includes('More: '), '1: ein Werkzeug offen: „Mehr: …"');
  const bar = renderToStaticMarkup(createElement(GuideBar, { ctx }));
  ok(bar.includes(tu.sentence), '1: die Leiste über anderen Reitern sagt denselben Satz');
}

/* == 2. Entscheiden mit den Tasten ========================================================================== */

await press(project, 'a');
await press(project, 'a');
const revised = await press(project, 'r', 'Make this part about the city, not the country.');
const unhappy = await press(project, 'n');
const removed = await press(project, 'x');
{
  eq(parts.map((p) => p.data.review), ['accepted', 'accepted', 'revise', 'again', 'remove'], '2: die Urteile in Reihenfolge — die Tasten rückten von selbst weiter');
  const note = (look.get(revised.id).data.thread ?? [])[0];
  ok(note !== undefined && note.by === 'author' && note.text.startsWith('Make this part'), '2: der Kommentar ist als Notiz des Autors gespeichert');
  const tu = turn(project);
  eq([tu.owner, tu.kind, tu.count, tu.decided, tu.total], ['ai', 'revise', 2, 5, 5], '2: die KI ist dran, zwei überarbeiten');
  ok(tu.sentence.includes('revise 2 items'), `2: der Satz — ${tu.sentence}`);
  ok(tu.request.includes('Part 3 title') && tu.request.includes('Part 4 title') && tu.request.includes('@wlk-p-3') && tu.request.includes('Walking Through the Year') && tu.request.includes(project.id) && tu.request.includes('@walk'), '2: die Bitte nennt beide Stücke und das Projekt');
  ok(tu.request.includes('get_work_progress') && tu.request.includes('get_work_level') && tu.request.includes('guide-work') && tu.request.includes('ONE recreatio/scriptorium'), '2: die Bitte sagt, wie');
  ok(tu.request.includes('Part 5 title') && tu.request.includes('"remove": true'), '2: was gestrichen werden soll, geht mit');
  const html = render(ctxOf(project));
  ok(html.includes('5 of 5 decided'), '2: „5 of 5 decided"');
  ok(html.includes('rv-turn is-ai') && html.includes(t('workReview.request.copy')), '2: die KI dran, mit „Kopieren"');
  eq((queueOf(html).match(/is-closed/g) ?? []).length, 6, '2: alles Entschiedene (und das Ganze) als eine Zeile');
  eq((queueOf(html).match(/class="rv-actions"/g) ?? []).length, 0, '2: keine offene Karte mehr');
  /* Rücknahme: dasselbe Urteil noch einmal. */
  const undo = TU.decidePatch(look.get(parts[0].id).data, 'accepted');
  eq([undo.review, undo.acceptedSig], ['', ''], '2: dasselbe Urteil noch einmal nimmt es zurück');
  const comment = TU.decidePatch(look.get(parts[0].id).data, 'comment', 'Just a remark.');
  ok(comment.review === undefined && comment.thread.length === 1, '2: Kommentar speichert nur eine Notiz');
}

/* == 3. Die KI antwortet; der Autor nimmt an; die KI plant die Kapitel; die Kapitel kommen ===================== */

importNode(revised, { purpose: 'Walking in the city as a school of attention.' }, 'Rewritten for the city.');
importNode(unhappy, {}, 'I sharpened the key thought — see the note.');
{
  const tu = turn(project);
  eq([tu.owner, tu.kind, tu.count], ['author', 'decide', 2], '3: die KI hat geantwortet → der Autor ist dran (2 warten)');
  const html = render(ctxOf(project));
  const ids = cardIds(html);
  eq(ids, ['whole', ...parts.map((p) => p.id)], '3: die Schlange in der Reihenfolge des Dokuments (nicht wartende zuerst)');
  const cardHtml = (id) => { const h = queueOf(html); const at = h.indexOf(`id="rv-card-${id}"`); const next = h.indexOf('<article', at + 1); return h.slice(at, next < 0 ? undefined : next); };
  ok(cardHtml(revised.id).includes('is-open') && cardHtml(unhappy.id).includes('is-open') && cardHtml(parts[0].id).includes('is-closed'), '3: Wartendes offen, Entschiedenes zu');
  ok(queueOf(html).includes('Rewritten for the city.') && queueOf(html).includes('Walking in the city'), '3: die Antwort der KI steht in der Karte');
  ok(/<details class="rv-field rv-wide rv-history"><summary>Conversation with the AI \(2 notes\)/.test(cardHtml(revised.id)) && !cardHtml(revised.id).includes('rv-history" open'), '3: das Gespräch zugeklappt, mit Zahl');
  ok(cardHtml(revised.id).includes('AI-improved · not checked') && cardHtml(revised.id).includes('>Checked<') && !cardHtml(unhappy.id).includes('rv-ai-mark') && cardHtml(unhappy.id).includes('Mark as AI-improved'), '3: die Marke „von der KI verbessert, nicht geprüft" nur, wo die KI die Beschreibung änderte');
}
pressFocus = null;
await press(project, 'a');
await press(project, 'a');
eq([look.get(revised.id).data.aiUnchecked, look.get(revised.id).data.aiFields], [undefined, undefined], '3: ein Urteil ist eine Prüfung — die Marke fällt weg');
{
  /* Von Hand: markieren, „Geprüft". */
  const node = M.readWork(project, look).nodes.get(parts[0].id);
  await TU.markAi(look, node, true);
  ok(M.readWork(project, look).nodes.get(parts[0].id).aiUnchecked, '3: von Hand als „von der KI verbessert" markiert');
  await TU.markAi(look, node, false);
  eq(look.get(parts[0].id).data.aiUnchecked, undefined, '3: „Geprüft" löscht die Marke');
  /* Eine Frage beantworten: Notiz ins Gespräch, Frage erledigt. */
  const before = look.get(parts[0].id).data;
  const patch = TU.answerPatch(before, 'Question 1?', 'Yes, keep it short.', NOW.toISOString(), 'nq1');
  eq(patch.questions, [{ text: 'Question 1?', done: 'yes' }], '3: die Frage ist beantwortet');
  ok(patch.thread.at(-1).by === 'author' && patch.thread.at(-1).text === 'Yes, keep it short.' && patch.review === undefined, '3: die Antwort steht als Notiz des Autors im Gespräch, ohne Urteil');
  eq(Object.keys(TU.answerPatch(before, 'Question 1?', '')), ['questions'], '3: ohne Antwort nur erledigt');
}
{
  const tu = turn(project);
  eq([tu.owner, tu.kind, tu.count, tu.decided, tu.total], ['ai', 'proposeBelow', 4, 5, 5], '3: alles entschieden → die KI bereitet die Kapitel vor');
  ok(tu.sentence.includes('“Chapter”'), `3: der Satz nennt die nächste Ebene — ${tu.sentence}`);
  ok(tu.request.includes('“Chapter”') && tu.request.includes('Part 1 title') && !tu.request.includes('Part 5 title'), '3: die Bitte: Kapitel unter den angenommenen Teilen');
  const html = render(ctxOf(project));
  ok(html.includes('rv-turn is-ai is-end'), '3: das Ende der Ebene, mit der Bitte');
  ok(!queueOf(html).includes('<textarea'), '3: kein Textfeld');
}
const chapters = [];
for (const p of parts.slice(0, 4)) for (let c = 1; c <= 2; c += 1) chapters.push(add('node', { project: project.id, parent: p.id, title: `Chapter ${p.data.order}.${c}`, order: c, purpose: `Chapter purpose ${p.data.order}.${c}.` }, `wlk-c-${p.data.order}-${c}`));
{
  const model = M.readWork(project, look);
  eq(turn(project).kind, 'deeper', '3: im Ganzen ist alles entschieden — es geht unten weiter');
  const focus = TU.focusScope(model, look, '');
  eq(focus, parts[0].id, '3: der Bereich, in dem der Autor zuerst gebraucht wird: Teil 1');
  const tu = turn(project, focus);
  eq([tu.owner, tu.kind, tu.count, tu.total], ['author', 'decide', 2, 2], '3: der Autor ist für die Kapitel dran');
  const html = render(ctxOf(project));
  ok(html.includes(tu.sentence), '3: ohne Knoten in der Adresse öffnet die Durchsicht dort');
  ok(html.includes('rv-elsewhere') === false, '3: (der Hinweis „anderswo" nur, wenn man woanders steht)');
  const whole = render(ctxOf(project), '~');
  ok(whole.includes('rv-elsewhere') && whole.includes(tu.sentence), '3: im Ganzen: ein Verweis dorthin, wo der Autor gebraucht wird');
  /* Breit: der Baum steht daneben, ein Zeichen je Knoten, eine Legende; der Weg zum Bereich ist aufgeklappt. */
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const wide = render(ctxOf(project));
  delete globalThis.window;
  ok(wide.includes('rv is-tree') && wide.includes(`href="#/przeglad/${chapters[0].id}"`) && !wide.includes(`href="#/przeglad/${chapters[2].id}"`), '3: der Baum: aufgeklappt bis zum Bereich, sonst zu');
  ok((wide.match(/class="rv-tree-row/g) ?? []).length === 7 && wide.includes('rv-legend'), '3: eine Zeile mit einem Zeichen je gezeigtem Knoten, eine Legende');
  ok(html.includes('rv-crumbs') && html.includes('1 Part 1 title</strong>') && html.includes('rv-tree-toggle'), '3: Brotkrumen (Ganzes › Teil 1) und der Baum zum Aufklappen');
}

/* == 4. Alles angenommen; die unterste Ebene ohne Text ======================================================== */

for (const c of chapters) accept(c);
look.revision += 1;
{
  const tu = turn(project, parts[0].id);
  eq([tu.owner, tu.kind], ['ai', 'proposeBelow'], '4: alle Kapitel angenommen → die KI bereitet die Abschnitte vor');
  ok(tu.sentence.includes('now the AI prepares the level “Section”'), `4: der Satz — ${tu.sentence}`);
  ok(tu.request.includes('Chapter 1.1') && tu.request.includes('Chapter 1.2'), '4: die Bitte nennt die Kapitel');
  const html = render(ctxOf(project), parts[0].id);
  ok(html.includes('rv-turn is-ai is-end') && html.includes('2 of 2 decided'), '4: das Ende der Ebene, „2 of 2 decided"');
  /* 2026-12-13 — der gewählte Teil steht selbst oben (mit seiner Beschreibung, angenommen = zu), dann seine Kapitel in Reihenfolge. */
  eq(cardIds(html), [parts[0].id, chapters[0].id, chapters[1].id], '4: oben der gewählte Teil selbst, dann seine Kapitel');
  ok(html.includes(`id="rv-card-${parts[0].id}" class="rv-card is-accepted is-closed`), '4: der angenommene Teil oben als eine Zeile');
}
const sections = [1, 2, 3].map((s) => accept(add('node', { project: project.id, parent: chapters[0].id, title: `Section 1.1.${s}`, order: s, purpose: `Section purpose ${s}.` })));
{
  const tu = turn(project, chapters[0].id);
  eq([tu.owner, tu.kind, tu.count], ['ai', 'write', 3], '4: die unterste Ebene angenommen, ohne Text → die KI schreibt');
  ok(tu.sentence.includes('now the AI writes the text'), `4: der Satz — ${tu.sentence}`);
  ok(tu.request.includes('Section 1.1.1') && tu.request.includes('1.1.1'), '4: die Bitte nennt die Abschnitte');
  /* Ein Text, geschrieben und ungelesen → der Autor liest. */
  const text = add('text', { title: 'Section 1.1.1', body: 'The first steps of the year.' });
  sections[0].data = { ...sections[0].data, text: text.id };
  const after = turn(project, chapters[0].id);
  eq([after.owner, after.kind, after.count], ['author', 'read', 1], '4: Text da, ungelesen → der Autor liest');
  const html = render(ctxOf(project), chapters[0].id);
  ok(html.includes('#/czytanie/'), '4: ein Verweis zum Lesen');
  const leaf = render(ctxOf(project), sections[1].id);
  ok(cardIds(leaf).includes(sections[1].id) && leaf.includes('rv-card-body'), '4: ein Blatt als Bereich zeigt seine eigene Karte');
}

/* == 5. Linear: ein grosses Werk ============================================================================ */
{
  const big = accept(add('project', { title: 'Big', purpose: 'x', levels: [{ name: 'Part' }, { name: 'Chapter' }, { name: 'Section' }] }));
  for (let p = 1; p <= 10; p += 1) {
    const part = accept(add('node', { project: big.id, title: `P${p}`, order: p, purpose: 'x' }));
    for (let c = 1; c <= 20; c += 1) {
      const ch = accept(add('node', { project: big.id, parent: part.id, title: `C${p}.${c}`, order: c, purpose: 'y' }));
      for (let s = 1; s <= 15; s += 1) add('node', { project: big.id, parent: ch.id, title: `S${p}.${c}.${s}`, order: s, purpose: 'z' });
    }
  }
  const model = M.readWork(big, look);
  const started = performance.now();
  const focus = TU.focusScope(model, look, '');
  const tu = TU.turnOf(model, look, focus, '', t);
  const ms = performance.now() - started;
  ok(model.nodes.size === 3210 && tu.owner === 'author' && tu.count === 15, `5: 3 210 Knoten, der Autor bei den ersten Abschnitten (${tu.sentence})`);
  ok(ms < 2000, `5: schnell (${Math.round(ms)} ms)`);
}

await rm(workspace, { recursive: true, force: true });
/* Der Vergleich: neu (Tasten, die Karte rückt von selbst weiter) gegen alt (LevelView). */
console.log(`walk-through (7 decisions incl. 2 after the AI's answer): new ${tally.keys} keystrokes + ${tally.typed} typed characters, no scrolling; old ${tally.old} clicks + ${tally.scrolls} scrolls + the same typing`);
console.log(`app-work-review-check: ${checks} checks passed`);
