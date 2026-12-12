/**
 * 2026-11-15 — DAS WERK VON OBEN NACH UNTEN, nachgemessen (documentation/WORK.md). Ohne Browser und ohne Dienst:
 * die Szenarien, an denen der Besitzer die Arbeit messen wollte, als Daten im Speicher.
 *
 *   1. Buch: 3 Teile, 12 Kapitel, 60 Abschnitte; Anna als Kind (Kap. 1–4) und als Erwachsene (Kap. 5–12); ein Begriff,
 *      in Kap. 2 eingeführt, in Kap. 3 gebraucht, absichtlich in Kap. 1 zu früh; eine Zusammenfassung am Ende von
 *      Teil I; das Register des Begriffs (eingeführt, gebraucht); der Druck als Buch mit Glossar und Register.
 *   2. Katechese in zwei Dimensionen: 12 Themen × 3 Zielgruppen mit gemeinsamem Kern; Lücken und „nicht nötig";
 *      der Weg „youth" für sich geprüft (ein Begriff nur in der Fassung für Erwachsene); eine Regel nur für Kinder;
 *      der Weg „youth" als eigenes Heft.
 *   3. Ein geteilter Teil: ein Buch, eine Linie bis auf Kapitel 7 (Anfänger / Fortgeschrittene), darin 7.3 noch
 *      einmal nach Blickwinkel; beide Wege lesen den Rest unverändert, die Prüfung folgt jedem Weg.
 *   4. Zyklus: 100 Fünf-Minuten-Kazania aus einer Vorlage, Regeln der Serie; jedes zehnte eine Zusammenfassung;
 *      der Kontext von Kazanie 37 aus der Abschrift (wie `get_work_context` ihn liest).
 *   5. Artikel: Definition vor Gebrauch, Zitate der Bibliothek, Bibliografie, ein Zitat ohne Ziel.
 *   7. Der Gang eines Buches über die Liturgie: Kapitel → Unterkapitel → Paragraph → Akapit; was je Stelle eingeführt
 *      und gebraucht wird, zu früh auch im selben Paragraphen und ohne Link, der Wortschatz in Reihenfolge.
 *   8. Durchsicht: angenommen / überarbeiten / streichen, Notizen für die KI, die Antwort der KI über den Import ergänzt.
 *   9. Der Weg von oben nach unten (2026-12-06), mit Importen Ebene für Ebene: ein Kazanie (Thema → Teile → Text,
 *      Kommentar, Überarbeitung), ein Buch (Ganzes → 4 Teile → Kapitel → Abschnitte → Absätze → Text; Stufen, gebeugte
 *      Formen, nicht eingelöste Einführung), ein Werk aus Behelfen (Probelauf der Migration, danach echter Text und Befunde).
 *   6. Was es schon gab: Schulprogramme (Gliederung → Lekcje, auch aus dem Baum), Zapis-Links mit und ohne Rolle,
 *      eine alte Gliederung als Baum und umgewandelt, das JSON des Skryptorium mit Knoten, Regeln, Vorlagen.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-work-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * as M from '${app}scriptorium/work/workModel';
export * as K from '${app}scriptorium/work/workKnowledge';
export * as R from '${app}scriptorium/work/workMarks';
export * as C from '${app}scriptorium/work/workChecks';
export * as X from '${app}scriptorium/work/workContext';
export * as T from '${app}scriptorium/work/workTemplates';
export * as B from '${app}scriptorium/work/workBrief';
export * as L from '${app}scriptorium/work/workLatex';
export * as RU from '${app}scriptorium/work/workRules';
export * as W from '${app}scriptorium/work/workCourse';
export * as MG from '${app}scriptorium/work/workMigrate';
export { shapeProject } from '${app}scriptorium/work/workShapes';
export { inflectedPattern } from '${app}scriptorium/work/workInflect';
export { importLogs } from '${app}scriptorium/scriptoriumJson';
export { CourseView } from '${app}scriptorium/work/CourseView';
export { ReviewPanel } from '${app}scriptorium/work/ReviewBox';
export { renderToStaticMarkup } from 'react-dom/server';
export { createElement } from 'react';
export { parseInline, mapRefTokens } from '${app}library/libraryMarkup';
export { lessonsOf } from '${app}areas/school';
export { textToLatex, planToLatex } from '${app}scriptorium/latex';
export { planScriptoriumImport, scriptoriumDescription } from '${app}scriptorium/scriptoriumJson';
export { WRITING_KINDS } from '${app}library/libraryKinds';
export { baseKind } from '${app}cogita/kinds';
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
const { M, K, R, C, X, T, B, L, RU, W, MG, shapeProject, inflectedPattern, importLogs, CourseView, ReviewPanel, renderToStaticMarkup, createElement, textToLatex, planToLatex, parseInline, mapRefTokens, lessonsOf, planScriptoriumImport, scriptoriumDescription, WRITING_KINDS, baseKind } = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

const I = { shapeProject, inflectedPattern, importLogs };
let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

/* -- Werkzeug ------------------------------------------------------------------------------------- */

let counter = 0;
const uuid = () => { counter += 1; return `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`; };
function world() {
  const entries = [];
  const add = (kind, data, key) => { const e = { id: uuid(), kind, data, ...(key === undefined ? {} : { key }) }; entries.push(e); return e; };
  const look = {
    all: () => entries,
    get: (id) => entries.find((e) => e.id === id),
    byKey: (key) => entries.find((e) => e.key !== undefined && e.key.toLowerCase() === key.replace(/^@/, '').toLowerCase()),
    readable: () => entries
  };
  return { entries, add, look };
}
const ent = (id, label, kind, more = {}) => ({ id, label, kind, kindId: kind, forms: [], forbidden: [], preferred: '', definition: '', usage: '', description: '', requires: [], relations: [], ...more });
/* Mit WORK_TEX_DIR schreibt die Prüfung jedes erzeugte Dokument dorthin (scripts/app-work-tex.mjs übersetzt sie). */
const texOut = [];
const latex = (name, ...args) => { const out = L.workToLatex(...args); texOut.push([name, out]); return out; };
const codes = (findings) => findings.map((f) => f.code);
const words = (n, word = 'słowo') => Array.from({ length: n }, () => word).join(' ');

/* == 1. Buch ===================================================================================== */
{
  const { add, look } = world();
  const project = add('project', { projectType: 'book', title: 'Anna nad rzeką', lang: 'pl', latexClass: 'book',
    levels: [{ name: 'Część', latex: 'part' }, { name: 'Rozdział', latex: 'chapter' }, { name: 'Podrozdział', latex: 'section' }], knowledge: [{ base: 'baza' }] });
  const chapters = [];
  const sections = [];
  let summary;
  for (let p = 1; p <= 3; p += 1) {
    const part = add('node', { project: project.id, title: `Część ${p}`, order: p, role: 'introduction', purpose: 'Całość części.' });
    for (let c = 1; c <= 4; c += 1) {
      const n = (p - 1) * 4 + c;
      const chapter = add('node', { project: project.id, parent: part.id, title: `Rozdział ${n}`, order: c, role: 'new', purpose: `Rozdział ${n}.` });
      chapters[n] = chapter;
      for (let s = 1; s <= 5; s += 1) {
        const isSummary = p === 1 && c === 4 && s === 5;
        const text = add('text', { title: `${n}.${s}`, project: project.id, body: `Akapit rozdziału ${n}.${s}. Anna idzie nad rzekę.` });
        const sec = add('node', { project: project.id, parent: chapter.id, title: isSummary ? 'Podsumowanie części I' : `Sekcja ${n}.${s}`, order: s,
          role: isSummary ? 'summary' : 'example', purpose: 'Krok.', synopsis: 'Myśl.', targetWords: 12, text: text.id });
        sections.push(sec);
        if (isSummary) summary = { sec, text };
        sections[`${n}.${s}`] = { sec, text };
      }
    }
  }
  ok(sections.length === 60, 'Buch: 60 Abschnitte');
  /* Anna wird in 1.1 eingeführt, das Pojęcie „przymierze" in 2.1, gebraucht in 3.2 — absichtlich zu früh in 1.3. */
  const marks = (key, list) => { sections[key].sec.data.marks = list; };
  marks('1.1', [{ entry: 'anna', role: 'intro' }]);
  sections['2.1'].text.data.body = 'Wtedy pierwszy raz pada słowo [[przymierze|@term|intro]]: [[przymierze|@term|def]] to więź, która trwa.';
  sections['3.2'].text.data.body = 'Anna wspomina [[przymierze|@term]].';
  sections['1.3'].text.data.body = 'Zbyt wcześnie: [[przymierze|@term]].';
  /* Podsumowanie części I przypomina tylko to, co było wcześniej. */
  summary.text.data.body = 'Przypomnijmy: [[przymierze|@term|recall]] i [[Annę|@anna|recall]].';
  /* Faza dorosłej Anny użyta w rozdziale 2 — tam obowiązuje dziecko. */
  /* Am Kapitel selbst (ohne Prosa gilt der Plan): die erwachsene Anna in Kapitel 2. */
  chapters[2].data.marks = [{ entry: 'anna-adult', role: 'use' }];
  const knowledge = K.knowledgeOf([
    ent('anna', 'Anna', 'Osoba'),
    ent('anna-child', 'Anna — dzieciństwo', 'Faza', { phaseOf: 'anna', from: chapters[1].id, until: chapters[4].id, description: 'Dziewczynka znad rzeki.' }),
    ent('anna-adult', 'Anna — dorosła', 'Faza', { phaseOf: 'anna', from: chapters[5].id, until: chapters[12].id, description: 'Nauczycielka w mieście.' }),
    ent('term', 'przymierze', 'Termin', { definition: 'Więź, która trwa mimo zmian.', forbidden: ['umowa'] })
  ]);
  const model = M.readWork(project, look);
  eq(model.roots.length, 3, 'Buch: drei Teile oben');
  eq(M.linear(model, M.pathOf(model)).length, 3 + 12 + 60, 'Buch: alles auf dem einen Weg');
  const occ = R.occurrencesOf(model, look, knowledge);
  const [report] = C.checkWork({ model, look, knowledge, occurrences: occ });
  const early = report.findings.filter((f) => f.code === 'usedBeforeIntro' && f.entity === 'term');
  eq(early.map((f) => f.node), [sections['1.3'].sec.id], 'Buch: der Gebrauch in Kap. 1 wird gefunden — nur er');
  ok(early[0].message.includes('przymierze') && early[0].message.includes('2.1'), 'Buch: der Befund nennt Begriff und Ort der Einführung');
  ok(early[0].why !== '' && early[0].fix !== '', 'Buch: warum und was es behebt');
  ok(!report.findings.some((f) => f.code === 'summaryRecallsUnknown'), 'Buch: die Zusammenfassung nimmt nur Früheres auf');
  ok(!report.findings.some((f) => f.code === 'summaryIntroduces'), 'Buch: die Zusammenfassung bringt nichts Neues');
  ok(report.findings.some((f) => f.code === 'phaseInvalid' && f.node === chapters[2].id), 'Buch: die erwachsene Anna in Kap. 2 — Phase gilt nicht');
  ok(!report.findings.some((f) => f.code === 'phaseInvalid' && f.entity === 'anna'), 'Buch: Anna als Kind in Kap. 1–4 — eine Phase gilt');
  /* Eine Zusammenfassung, die Unbekanntes aufnimmt, wird gemeldet. */
  {
    const bad = { ...summary.text, data: { ...summary.text.data, body: 'Przypomnijmy: [[Bóg|@god|recall]].' } };
    const look2 = { ...look, get: (id) => (id === bad.id ? bad : look.get(id)), all: () => look.all().map((e) => (e.id === bad.id ? bad : e)) };
    const sec2 = { ...sections['5.3'].sec, data: { ...sections['5.3'].sec.data, marks: [{ entry: 'god', role: 'intro' }] } };
    const look3 = { ...look2, all: () => look2.all().map((e) => (e.id === sec2.id ? sec2 : e)), get: (id) => (id === sec2.id ? sec2 : look2.get(id)) };
    const m2 = M.readWork(project, look3);
    const [r2] = C.checkWork({ model: m2, look: look3, knowledge: K.knowledgeOf([...knowledge.all(), ent('god', 'Bóg', 'Idea')]) });
    ok(r2.findings.some((f) => f.code === 'summaryRecallsUnknown' && f.entity === 'god'), 'Buch: Zusammenfassung mit Unbekanntem gemeldet');
  }
  /* Das Register des Begriffs: eingeführt und definiert in 2.1, gebraucht in 3.2 (und zu früh in 1.3), aufgenommen in der Zusammenfassung. */
  const reg = report.register.byEntity.get('term');
  eq(reg.roles.intro.map((o) => o.node), [sections['2.1'].sec.id], 'Buch: eingeführt in 2.1');
  eq(reg.roles.def.map((o) => o.node), [sections['2.1'].sec.id], 'Buch: definiert in 2.1');
  ok(reg.roles.use.some((o) => o.node === sections['3.2'].sec.id), 'Buch: gebraucht in 3.2');
  eq(reg.roles.recall.map((o) => o.node), [summary.sec.id], 'Buch: aufgenommen in der Zusammenfassung');
  /* Ein verbotenes Synonym. */
  sections['5.1'].text.data.body = 'To była tylko umowa.';
  sections['5.2'].text.data.body = 'Ale [[przymierze|@term]] trwało.';
  const [report2] = C.checkWork({ model: M.readWork(project, look), look, knowledge });
  ok(report2.findings.some((f) => f.code === 'forbiddenForm' && f.node === sections['5.1'].sec.id), 'Buch: „umowa" statt „przymierze" gefunden');
  /* Der Kontext von 2.3: Anna und das Pojęcie sind eingeführt; die Phase „dzieciństwo" gilt. */
  const ctx = X.contextAt(model, report.register, model.nodes.get(sections['2.3'].sec.id), look, knowledge, [], report.findings);
  ok(ctx.introduced.some((i) => i.entity === 'term' && i.defined), 'Buch: Kontext 2.3 — przymierze eingeführt und definiert');
  ok(ctx.phases.some((p) => p.phase === 'anna-child') && !ctx.phases.some((p) => p.phase === 'anna-adult'), 'Buch: Kontext 2.3 — die Phase des Kindes gilt');
  ok(ctx.previous?.node === sections['2.2'].sec.id && ctx.next?.node === sections['2.4'].sec.id, 'Buch: Kontext 2.3 — davor und danach');
  /* Der Druck. */
  const tex = latex('buch-pl-final', project, look, knowledge, { mode: 'final' });
  ok(tex.includes('\\documentclass[11pt,a4paper,openany]{book}') && tex.includes('[polish]{babel}'), 'Buch: Klasse book, polnisch');
  ok(tex.indexOf('\\part{Część 1}') < tex.indexOf('\\chapter{Rozdział 1}') && tex.indexOf('\\chapter{Rozdział 1}') < tex.indexOf('\\section{Sekcja 1.1}'), 'Buch: part → chapter → section in Reihenfolge');
  ok(tex.includes(`\\label{n:${sections['2.1'].sec.id}}`), 'Buch: feste Etiketten');
  ok(tex.includes('Słowniczek') && tex.includes('\\item[przymierze] Więź, która trwa mimo zmian.') && tex.includes(`\\pageref{n:${sections['2.1'].sec.id}}`), 'Buch: Glossar mit Seite der Einführung');
  ok(tex.includes('Indeks') && /\\item Anna, \\pageref/.test(tex), 'Buch: Register der Personen mit Seiten');
  ok(tex.includes('\\textsc{Podsumowanie}'), 'Buch: Zusammenfassung sichtbar markiert');
  ok(!tex.includes('\\marginpar'), 'Buch: Endfassung ohne Randnotizen');
  const draft = latex('buch-pl-draft', project, look, knowledge, { mode: 'draft' });
  ok(draft.includes('\\marginpar') && draft.includes('\\fbox') && draft.includes('geometry'), 'Buch: Entwurf mit Rahmen und Randnotizen');
  const de = latex('buch-de-final', { ...project, data: { ...project.data, lang: 'de' } }, look, knowledge, { mode: 'final' });
  latex('buch-en-draft', { ...project, data: { ...project.data, lang: 'en' } }, look, knowledge, { mode: 'draft', dimensionTable: true });
  latex('handout-pl-draft', { ...project, data: { ...project.data, latexClass: 'handout' } }, look, knowledge, { mode: 'draft' });
  ok(de.includes('[ngerman]{babel}') && de.includes('Glossar') && de.includes('Register'), 'Buch: Deutsch, wenn das Werk deutsch ist');
  const one = latex('buch-kapitel3', project, look, knowledge, { mode: 'final', node: chapters[3].id });
  ok(one.includes('\\chapter{Rozdział 3}') && !one.includes('Rozdział 4}'), 'Buch: ein Kapitel allein');
  /* Wie weit das Konzept ist. */
  const prog = M.progressOf(model, look);
  eq(prog.map((l) => l.nodes), [3, 12, 60], 'Buch: Knoten je Ebene');
  eq(prog[2].name, 'Podrozdział', 'Buch: Name der Ebene');
}

/* == 2. Katechese: 12 Themen × 3 Zielgruppen ======================================================== */
{
  const { add, look } = world();
  const AUD = [{ key: 'children', name: 'Dzieci' }, { key: 'youth', name: 'Młodzież' }, { key: 'adults', name: 'Dorośli' }];
  const project = add('project', { projectType: 'series', title: 'Katecheza', lang: 'pl', latexClass: 'booklet',
    dimensions: [{ key: 'audience', name: 'Odbiorcy', ordered: 'yes', values: AUD }],
    paths: AUD.map((v) => ({ key: v.key, name: v.name, choose: [{ dimension: 'audience', value: v.key }] })) });
  const topics = [];
  const cell = {};
  for (let i = 1; i <= 12; i += 1) {
    const topic = add('node', { project: project.id, title: `Temat ${i}`, order: i, split: 'audience', role: 'new', purpose: 'Temat.',
      ...(i === 6 ? { skip: [{ value: 'children', note: 'Za trudne dla dzieci.' }] } : {}) });
    topics.push(topic);
    const coreText = add('text', { title: `Rdzeń ${i}`, project: project.id, body: `Wspólny rdzeń tematu ${i}.` });
    cell[`${i}-core`] = add('node', { project: project.id, parent: topic.id, title: `Rdzeń ${i}`, order: 1, text: coreText.id, role: 'new', purpose: 'Rdzeń.' });
    for (const v of AUD) {
      if (i === 5 && v.key === 'youth') continue;
      if (i === 6 && v.key === 'children') continue;
      const text = add('text', { title: `${i} ${v.name}`, project: project.id, body: `Tekst ${i} dla: ${v.name}.` });
      cell[`${i}-${v.key}`] = add('node', { project: project.id, parent: topic.id, title: `${i} — ${v.name}`, order: 2, variant: v.key, text: text.id, role: 'example', status: i < 4 ? 'done' : 'planned' });
    }
  }
  /* Pojęcie „sakrament" wprowadzone tylko w wersji dla dorosłych tematu 3, użyte w wersji dla młodzieży tematu 4. */
  look.get(cell['3-adults'].data.text).data.body = 'Dorośli: [[sakrament|@sakr|intro]] to znak.';
  look.get(cell['4-youth'].data.text).data.body = 'Młodzież: [[sakrament|@sakr]] dzisiaj.';
  look.get(cell['4-adults'].data.text).data.body = 'Dorośli: [[sakrament|@sakr]] dzisiaj.';
  /* Reguła tylko dla dzieci: zdania najwyżej 12 słów; długie zdanie we wspólnym rdzeniu tematu 1. */
  look.get(cell['1-core'].data.text).data.body = `${words(20)}. Krótko.`;
  add('rule', { project: project.id, rule: 'Dla dzieci: zdania najwyżej 12 słów.', why: 'Dzieci gubią wątek.', weight: 'must', dimension: 'audience', value: 'children', check: 'sentenceWords', param: '12' });
  const knowledge = K.knowledgeOf([ent('sakr', 'sakrament', 'Termin', { definition: 'Widzialny znak.' })]);
  const model = M.readWork(project, look);
  const reports = C.checkWork({ model, look, knowledge });
  const by = Object.fromEntries(reports.map((r) => [r.path.key, r]));
  eq(Object.keys(by).sort(), ['adults', 'children', 'youth'], 'Katechese: drei Wege');
  ok(by.youth.findings.some((f) => f.code === 'notIntroducedHere' && f.entity === 'sakr' && f.node === cell['4-youth'].id), 'Katechese: youth gebraucht, nur bei Erwachsenen eingeführt — gemeldet');
  ok(by.youth.findings.find((f) => f.code === 'notIntroducedHere').message.includes('3 — Dorośli'), 'Katechese: der Befund nennt, wo es eingeführt ist');
  ok(!by.adults.findings.some((f) => f.entity === 'sakr' && ['usedBeforeIntro', 'notIntroducedHere', 'neverIntroduced'].includes(f.code)), 'Katechese: für Erwachsene in Ordnung');
  ok(by.children.findings.some((f) => f.code === 'ruleSentence' && f.node === cell['1-core'].id), 'Katechese: Regel für Kinder greift (im Kern, den Kinder lesen)');
  ok(!by.youth.findings.some((f) => f.code === 'ruleSentence') && !by.adults.findings.some((f) => f.code === 'ruleSentence'), 'Katechese: Regel für Kinder nur dort');
  ok(by.youth.findings.some((f) => f.code === 'dimensionGap' && f.node === topics[4].id), 'Katechese: Lücke Temat 5 / youth auf dem Weg youth');
  ok(!by.children.findings.some((f) => f.code === 'dimensionGap' && f.node === topics[5].id), 'Katechese: „nicht nötig" ist keine Lücke');
  /* Die Tabelle. */
  const table = M.dimensionTable(model, { columns: 'audience', level: 0 });
  eq(table.length, 12, 'Katechese: 12 Zeilen');
  ok(table[4].cells.youth.gap && !table[4].cells.children.gap, 'Katechese: Tabelle zeigt die Lücke');
  ok(table[5].cells.children.skipped === 'Za trudne dla dzieci.', 'Katechese: Tabelle zeigt „nicht nötig" mit Notiz');
  eq(table[0].shared.map((n) => n.id), [cell['1-core'].id], 'Katechese: gemeinsamer Kern je Thema');
  eq(table[0].cells.adults.specific.map((n) => n.status), ['done'], 'Katechese: Stand je Zelle');
  /* Der Weg „youth" als eigenes Heft. */
  const tex = latex('katecheza-youth', project, look, knowledge, { mode: 'final', path: 'youth', dimensionTable: true });
  latex('katecheza-children-draft', project, look, knowledge, { mode: 'draft', path: 'children', dimensionTable: true });
  ok(tex.includes('a5paper') && tex.includes('Tekst 1 dla: Młodzież') && !tex.includes('Tekst 1 dla: Dzieci'), 'Katechese: Heft youth nur mit Texten für Jugendliche');
  ok(tex.includes('Wspólny rdzeń tematu 1'), 'Katechese: Heft youth mit dem gemeinsamen Kern');
  ok(tex.includes('Przegląd wersji') && tex.includes('\\textbf{luka}'), 'Katechese: Übersicht der Dimensionen mit Lücke');
  /* Zwei Dimensionen als Tabelle: Zeilen nach einer zweiten Dimension (hier: nur eine — leer). */
  eq(M.dimensionTable(model, { columns: 'audience', rows: 'audience' }), [], 'Katechese: Zeilen und Spalten nicht dieselbe Dimension');
}

/* == 3. Ein geteilter Teil ============================================================================ */
{
  const { add, look } = world();
  const project = add('project', { title: 'Księga', lang: 'en', latexClass: 'book',
    dimensions: [
      { key: 'level', name: 'Level', values: [{ key: 'basic', name: 'Beginners' }, { key: 'advanced', name: 'Advanced' }] },
      { key: 'view', name: 'Viewpoint', values: [{ key: 'biblical', name: 'Biblical' }, { key: 'historical', name: 'Historical' }] }
    ],
    paths: [
      { key: 'b', name: 'Beginners, biblical', choose: [{ dimension: 'level', value: 'basic' }, { dimension: 'view', value: 'biblical' }] },
      { key: 'a', name: 'Advanced, historical', choose: [{ dimension: 'level', value: 'advanced' }, { dimension: 'view', value: 'historical' }] }
    ] });
  const ch = [];
  for (let i = 1; i <= 10; i += 1) ch[i] = add('node', { project: project.id, title: `Chapter ${i}`, order: i, role: 'new', ...(i === 7 ? { split: 'level' } : {}) });
  const s71 = add('node', { project: project.id, parent: ch[7].id, title: '7.1 Shared', order: 1 });
  const s72 = add('node', { project: project.id, parent: ch[7].id, title: '7.2 Shared', order: 2 });
  const s73 = add('node', { project: project.id, parent: ch[7].id, title: '7.3 Split by viewpoint', order: 3, split: 'view' });
  const s73b = add('node', { project: project.id, parent: s73.id, title: '7.3 biblical', order: 1, variant: 'biblical' });
  const s73h = add('node', { project: project.id, parent: s73.id, title: '7.3 historical', order: 2, variant: 'historical' });
  const basic = add('node', { project: project.id, parent: ch[7].id, title: '7.4 For beginners', order: 4, variant: 'basic' });
  const adv = add('node', { project: project.id, parent: ch[7].id, title: '7.4 For advanced', order: 5, variant: 'advanced', marks: [{ entry: 'covenant', role: 'intro' }] });
  ch[8].data.marks = [{ entry: 'covenant', role: 'use' }];
  const model = M.readWork(project, look);
  const titles = (key) => M.linear(model, M.pathOf(model, key)).map((p) => p.node.title);
  const b = titles('b');
  const a = titles('a');
  for (const i of [1, 2, 3, 4, 5, 6, 8, 9, 10]) ok(b.includes(`Chapter ${i}`) && a.includes(`Chapter ${i}`), `Split: Kapitel ${i} auf beiden Wegen`);
  ok(b.includes('7.1 Shared') && a.includes('7.1 Shared') && b.includes('7.3 Split by viewpoint'), 'Split: der gemeinsame Kern auf beiden Wegen');
  ok(b.includes('7.3 biblical') && !b.includes('7.3 historical') && b.includes('7.4 For beginners') && !b.includes('7.4 For advanced'), 'Split: Weg b geht durch basic / biblical');
  ok(a.includes('7.3 historical') && !a.includes('7.3 biblical') && a.includes('7.4 For advanced') && !a.includes('7.4 For beginners'), 'Split: Weg a geht durch advanced / historical');
  eq(M.linear(model, M.pathOf(model, 'a')).find((p) => p.node.id === s73h.id).through, { view: 'historical' }, 'Split: die Werte, für die eine Stelle eigens steht (7.3 liegt im gemeinsamen Kern von Kap. 7)');
  eq(M.linear(model, M.pathOf(model, 'a')).find((p) => p.node.id === adv.id).through, { level: 'advanced' }, 'Split: 7.4 steht eigens für Fortgeschrittene');
  const knowledge = K.knowledgeOf([ent('covenant', 'covenant', 'Term')]);
  const reps = Object.fromEntries(C.checkWork({ model, look, knowledge }).map((r) => [r.path.key, r]));
  ok(reps.b.findings.some((f) => f.code === 'notIntroducedHere' && f.node === ch[8].id), 'Split: Weg b — in Kap. 8 gebraucht, nur für Fortgeschrittene eingeführt');
  ok(!reps.a.findings.some((f) => f.entity === 'covenant' && f.code !== 'introducedNotUsed'), 'Split: Weg a in Ordnung');
  const ctx = X.contextAt(model, reps.b.register, model.nodes.get(s73b.id), look, knowledge, [], []);
  eq(ctx.cells.map((c) => c.node), [s73h.id], 'Split: Nachbarzelle von 7.3 biblical ist 7.3 historical');
  void s71; void s72; void basic; void adv;
  ok(latex('split-en-a', project, look, knowledge, { mode: 'final', path: 'a' }).includes('[english]{babel}'), 'Split: englisches Werk, englischer Satz');
}

/* == 4. Zyklus: 100 Kazania ============================================================================ */
{
  const { add, look, entries } = world();
  const project = add('project', { projectType: 'series', title: 'Kazania na każdy dzień', lang: 'pl', latexClass: 'booklet' });
  const tpl = add('unittemplate', { name: 'Kazanie 5 minut', role: 'new', targetWords: 650, targetMinutes: 5, parts: [
    { id: 'wstep', title: 'Wejście', kind: 'thought', words: 80 }, { id: 'pismo', title: 'Pismo', kind: 'quote', words: 120 },
    { id: 'mysl', title: 'Jedna myśl', kind: 'thought', words: 250 }, { id: 'przyklad', title: 'Przykład', kind: 'example', words: 120 },
    { id: 'zastosowanie', title: 'Zastosowanie', kind: 'application', words: 80 }
  ] });
  const model0 = M.readWork(project, look);
  const made = T.cycleFrom(model0, { template: T.readTemplate(tpl), parent: null, count: 100, title: 'Kazanie {n}', recapEvery: 10, withTexts: true });
  eq(made.filter((m) => m.kind === 'node').length, 100, 'Zyklus: 100 Knoten');
  eq(made.filter((m) => m.kind === 'text').length, 100, 'Zyklus: 100 Texte');
  for (const m of made) entries.push({ id: m.id, kind: m.kind, data: m.data });
  const nodes = made.filter((m) => m.kind === 'node');
  eq(nodes.filter((m) => m.data.role === 'summary').map((m) => m.data.title), ['Kazanie 10', 'Kazanie 20', 'Kazanie 30', 'Kazanie 40', 'Kazanie 50', 'Kazanie 60', 'Kazanie 70', 'Kazanie 80', 'Kazanie 90', 'Kazanie 100'], 'Zyklus: jedes zehnte eine Zusammenfassung');
  eq(look.get(nodes[0].data.text).data.plan.map((p) => p.id), ['tpl-wstep', 'tpl-pismo', 'tpl-mysl', 'tpl-przyklad', 'tpl-zastosowanie'], 'Zyklus: Plan aus der Vorlage');
  /* Jedes Kazanie bringt eine neue Myśl; jede Zusammenfassung nimmt die neun davor auf. */
  const thoughts = [];
  nodes.forEach((n, i) => {
    const text = look.get(n.data.text);
    if (n.data.role === 'summary') {
      text.data.body = `Przypomnienie. ${thoughts.slice(-9).map((t) => `[[myśl|@${t}|recall]]`).join(' ')} ${words(640)}`;
    } else {
      const id = `t${i + 1}`;
      thoughts.push(id);
      text.data.body = `Nowa myśl: [[myśl ${i + 1}|@${id}|intro]]. ${words(645)}`;
    }
  });
  add('rule', { project: project.id, rule: 'Każde kazanie przynosi jedną nową myśl.', why: 'Słuchacz zapamiętuje jedną myśl.', weight: 'must', template: tpl.id, role: 'new', check: 'oneNew' });
  add('rule', { project: project.id, rule: 'Najwyżej 750 słów.', why: 'Pięć minut to pięć minut.', weight: 'must', check: 'maxWords', param: '750' });
  add('rule', { rule: 'Mów do słuchaczy „wy”, nie „oni”.', why: 'Kazanie zwraca się do obecnych.', weight: 'should' });
  const knowledge = K.knowledgeOf(thoughts.map((id) => ent(id, `Myśl ${id}`, 'Idea')));
  const model = M.readWork(project, look);
  const [report] = C.checkWork({ model, look, knowledge });
  ok(!report.findings.some((f) => ['ruleOneNew', 'ruleMaxWords', 'summaryIntroduces', 'summaryRecallsUnknown', 'usedBeforeIntro', 'lengthOff', 'templateMissingParts'].includes(f.code)), `Zyklus: die Serie hält ihre Regeln (${[...new Set(codes(report.findings))].join(', ')})`);
  /* Der Kontext von Kazanie 37 — so, wie get_work_context ihn aus der Abschrift liest. */
  const brief = B.workBrief(project, look, knowledge);
  const path = brief.paths[0];
  const k37 = nodes[36].id;
  const pos = path.order.indexOf(k37);
  const introduced = Object.entries(path.firstIntro).filter(([, node]) => path.order.indexOf(node) < pos).map(([e]) => e);
  eq(introduced.length, 33, 'Zyklus: vor Kazanie 37 sind 33 Myśli eingeführt (36 minus drei Zusammenfassungen)');
  const rules = [...path.rulesEverywhere, ...(path.context[k37]?.rules ?? [])];
  const ruleTexts = rules.map((id) => brief.rules.find((r) => r.id === id).rule);
  ok(ruleTexts.includes('Każde kazanie przynosi jedną nową myśl.') && ruleTexts.includes('Najwyżej 750 słów.') && ruleTexts.includes('Mów do słuchaczy „wy”, nie „oni”.'), 'Zyklus: Regeln der Serie und das eigene Regelbuch gelten an Kazanie 37');
  ok(!(path.context[nodes[39].id]?.rules ?? []).length || !path.rulesEverywhere.includes(brief.rules.find((r) => r.rule.startsWith('Każde')).id), 'Zyklus: die Regel „eine neue Myśl" gilt nicht überall (Zusammenfassungen)');
  eq(path.context[k37]?.deliver, ['t37'], 'Zyklus: Kazanie 37 soll Myśl 37 einführen');
  eq(brief.rules.find((r) => r.rule.startsWith('Mów')).scope, 'rulebook', 'Zyklus: Regel ohne Projekt = eigenes Regelbuch');
  ok(latex('kazania-booklet', project, look, knowledge, { mode: 'final' }).includes('a5paper'), 'Zyklus: Heft mit Kazania auf A5');
  /* Die Vorlage ändert sich: alle Einheiten passen nicht mehr. */
  tpl.data.parts = [...tpl.data.parts, { id: 'modlitwa', title: 'Modlitwa', kind: 'application', words: 30 }];
  const [after] = C.checkWork({ model, look, knowledge });
  eq(after.findings.filter((f) => f.code === 'templateChanged').length, 100, 'Zyklus: geänderte Vorlage an allen 100 gemeldet');
  ok(after.findings.filter((f) => f.code === 'templateMissingParts').length === 100, 'Zyklus: der neue Teil fehlt in allen 100 Plänen');
  const applied = T.applyTemplate(look.get(nodes[0].data.text).data, T.readTemplate(tpl));
  eq(applied.map((p) => p.id), ['tpl-wstep', 'tpl-pismo', 'tpl-mysl', 'tpl-przyklad', 'tpl-zastosowanie', 'tpl-modlitwa'], 'Zyklus: Vorlage anwenden ergänzt nur');
  const json = JSON.stringify(brief);
  ok(json.length < 400000, `Zyklus: die Abschrift bleibt klein (${Math.round(json.length / 1024)} kB)`);
  /* Über eine Dimension: jede Einheit mit Kern und Varianten. */
  const pm = { ...project, data: { ...project.data, dimensions: [{ key: 'audience', name: 'Odbiorcy', values: [{ key: 'kids', name: 'Dzieci' }, { key: 'adults', name: 'Dorośli' }] }] } };
  const split = T.cycleFrom(M.readWork(pm, look), { template: T.readTemplate(tpl), parent: null, count: 3, title: 'Lekcja {n}', splitBy: 'audience', core: true });
  eq(split.filter((m) => m.data.split === 'audience').length, 3, 'Zyklus: geteilt — drei Köpfe');
  eq(split.filter((m) => m.data.variant !== undefined).map((m) => m.data.variant), ['kids', 'adults', 'kids', 'adults', 'kids', 'adults'], 'Zyklus: je Kopf eine Variante je Wert');
}

/* == 5. Artikel ======================================================================================= */
{
  const { add, look } = world();
  const person = add('person', { personType: 'person', givenNames: 'Joseph', surname: 'Ratzinger' });
  add('work', { workType: 'book', title: 'Jezus z Nazaretu', authors: [person.id], year: '2007', place: 'Kraków', publisher: 'WAM' }, 'ratzinger2007');
  const project = add('project', { projectType: 'article', title: 'O łasce', lang: 'pl', latexClass: 'article', citationStyle: 'authorYear' });
  const t1 = add('text', { title: 'Wstęp', project: project.id, body: '[[Łaska|@laska|intro]] — [[łaska|@laska|def]] to dar [@ratzinger2007, s. 23].' });
  const t2 = add('text', { title: 'Rozwinięcie', project: project.id, body: '[[Łaska|@laska]] i [[usprawiedliwienie|@uspr|intro]] [@brak2020].' });
  const t3 = add('text', { title: 'Zakończenie', project: project.id, body: 'Dlatego [[usprawiedliwienie|@uspr]].' });
  add('node', { project: project.id, title: 'Wstęp', order: 1, role: 'introduction', text: t1.id, purpose: 'x' });
  add('node', { project: project.id, title: 'Rozwinięcie', order: 2, role: 'new', text: t2.id, purpose: 'x' });
  add('node', { project: project.id, title: 'Zakończenie', order: 3, role: 'conclusion', text: t3.id, purpose: 'x' });
  add('rule', { project: project.id, rule: 'Każde pojęcie zdefiniowane.', why: 'Artykuł naukowy definiuje, zanim użyje.', weight: 'must', check: 'needsDefinition' });
  const knowledge = K.knowledgeOf([ent('laska', 'łaska', 'Termin', { definition: 'Dar.' }), ent('uspr', 'usprawiedliwienie', 'Termin')]);
  const model = M.readWork(project, look);
  const [report] = C.checkWork({ model, look, knowledge });
  ok(report.findings.some((f) => f.code === 'citationMissing' && f.message.includes('brak2020')), 'Artikel: Zitat ohne Ziel gemeldet');
  ok(!report.findings.some((f) => f.code === 'citationMissing' && f.message.includes('ratzinger2007')), 'Artikel: aufgelöstes Zitat nicht');
  ok(report.findings.some((f) => f.code === 'noDefinition' && f.entity === 'uspr'), 'Artikel: usprawiedliwienie ohne Definition');
  ok(!report.findings.some((f) => f.code === 'noDefinition' && f.entity === 'laska'), 'Artikel: łaska definiert');
  const tex = latex('artikel-pl', project, look, knowledge, { mode: 'final' });
  /* Die alten Drucke eines Textes (Artikel, Plan na ambonę) teilen die Präambel — auch sie werden übersetzt. */
  texOut.push(['tekst-artykul', textToLatex(t1, look)], ['tekst-plan', planToLatex(t1, look)]);
  latex('artikel-de-draft', { ...project, data: { ...project.data, lang: 'de' } }, look, knowledge, { mode: 'draft' });
  ok(tex.includes('{article}') && tex.includes('\\section{Wstęp}'), 'Artikel: Klasse article, Abschnitte');
  ok(tex.includes('(Ratzinger 2007, s. 23)'), 'Artikel: Autor und Jahr im Satz');
  ok(tex.includes('Źródła') && tex.includes('Jezus z Nazaretu'), 'Artikel: Bibliografie aus der Bibliothek');
  /* Ein Zitat gegen den vollen Text. */
  const q = add('quote', { work: look.byKey('ratzinger2007').id, text: 'Prośba o chleb sięga dalej', locator: 's. 183' }, 'q1');
  t3.data.body += '\n\n![@q1]';
  const [r2] = C.checkWork({ model: M.readWork(project, look), look, knowledge, sourcePlain: () => 'Tu stoi: prośba o chleb sięga dalej niż pokarm.' });
  ok(!r2.findings.some((f) => f.code === 'quoteMismatch'), 'Artikel: Zitat stimmt mit dem vollen Text');
  q.data.text = 'Prośba o wino sięga dalej';
  const [r3] = C.checkWork({ model: M.readWork(project, look), look, knowledge, sourcePlain: () => 'Tu stoi: prośba o chleb sięga dalej niż pokarm.' });
  ok(r3.findings.some((f) => f.code === 'quoteMismatch'), 'Artikel: abweichendes Zitat gemeldet');
}

/* == 7. Der Gang eines Buches über die Liturgie: Kapitel → Unterkapitel → Paragraph → Akapit ============= */
{
  const { add, look } = world();
  const project = add('project', { projectType: 'book', title: 'Liturgia Kościoła', lang: 'pl',
    levels: [{ name: 'Rozdział', latex: 'chapter' }, { name: 'Podrozdział', latex: 'section' }, { name: 'Paragraf', latex: 'subsection' }] });
  const CH = ['Mistagogia', 'Historia', 'Jak celebrować Mszę', 'Jak służyć podczas Mszy'];
  const par = {};
  CH.forEach((title, c) => {
    const ch = add('node', { project: project.id, title, order: c + 1, role: 'new', synopsis: `Rozdział ${c + 1}.` });
    for (let s = 1; s <= 2; s += 1) {
      const sub = add('node', { project: project.id, parent: ch.id, title: `${title} — część ${s}`, order: s, role: 'new' });
      for (let p = 1; p <= 2; p += 1) {
        const text = add('text', { title: `§ ${c + 1}.${s}.${p}`, project: project.id, body: 'Pierwszy akapit.\n\nDrugi akapit.\n\nTrzeci akapit.' });
        par[`${c + 1}.${s}.${p}`] = add('node', { project: project.id, parent: sub.id, title: `§ ${c + 1}.${s}.${p}`, order: p, role: 'new', text: text.id });
      }
    }
  });
  const body = (key, text) => { look.get(par[key].data.text).data.body = text; };
  /* „anamneza" wprowadzona w 3.1.1 ¶2 — w ¶1 tego samego paragrafu za wcześnie, w 1.2.1 ¶1 bez linku za wcześnie. */
  body('3.1.1', 'Msza jest [[anamnezą|@anamneza]] — tu za wcześnie.\n\n[[Anamneza|@anamneza|intro]] to [[pamiątka|@anamneza|def]], która uobecnia; anamneza w tym samym akapicie jest w porządku.\n\nDalej o [[ołtarzu|@oltarz|intro]].');
  body('1.2.1', 'Już tu pada słowo anamneza, choć jeszcze nie wiadomo, czym jest.\n\n[[Mistagogia|@mistagogia|intro]] to wprowadzanie w tajemnicę.\n\nMistagogia prowadzi dalej.');
  body('4.1.1', 'Ministrant podchodzi do [[ołtarza|@oltarz]].\n\nPamięta, że Msza to [[anamneza|@anamneza|recall]].\n\n[[Kadzidło|@kadzidlo]] niesie turyferariusz.');
  const knowledge = K.knowledgeOf([
    ent('anamneza', 'anamneza', 'Termin', { forms: ['anamneza', 'anamnezą', 'anamnezy'], definition: 'Pamiątka, która uobecnia.' }),
    ent('mistagogia', 'mistagogia', 'Termin', { forms: ['mistagogia', 'mistagogii'] }),
    ent('oltarz', 'ołtarz', 'Przedmiot'),
    ent('kadzidlo', 'kadzidło', 'Przedmiot')
  ]);
  const model = M.readWork(project, look);
  const [report] = C.checkWork({ model, look, knowledge });
  const course = W.courseOf(model, report.register, look, knowledge);
  eq(course.totals.perLevel.map((l) => [l.name, l.count]), [['Rozdział', 4], ['Podrozdział', 8], ['Paragraf', 16]], 'Gang: Kapitel, Unterkapitel, Paragraphen gezählt');
  eq(course.totals.units, 48, 'Gang: 48 Akapity');
  const r311 = course.byNode.get(par['3.1.1'].id);
  eq(r311.units.map((u) => u.excerpt.slice(0, 12)), ['Msza jest an', 'Anamneza to ', 'Dalej o ołta'], 'Gang: die Akapity eines Paragraphen mit ihrem Anfang');
  ok(r311.units[0].mentions.find((m) => m.entity === 'anamneza').early, 'Gang: ¶1 vor der Einführung in ¶2 desselben Paragraphen — zu früh');
  eq(r311.units[1].mentions.map((m) => [m.entity, m.role, m.early]), [['anamneza', 'intro', false]], 'Gang: ¶2 führt ein (die Definition im selben Akapit zählt dazu, nicht doppelt)');
  ok(r311.units[1].mentions.every((m) => !m.early), 'Gang: im Akapit der Einführung ist nichts zu früh');
  const r121 = course.byNode.get(par['1.2.1'].id);
  const implicit = r121.units[0].mentions.find((m) => m.entity === 'anamneza');
  ok(implicit.implicit && implicit.early && implicit.introAt.number === '3.1.1' && implicit.introAt.para === 1, 'Gang: ohne Link erkannt, zu früh, mit dem Ort der Einführung (3.1.1 ¶2)');
  eq(r121.units[2].mentions.map((m) => [m.entity, m.implicit, m.early]), [['mistagogia', true, false]], 'Gang: „Mistagogia" nach ihrer Einführung ohne Link — in Ordnung');
  /* Zugeklappt sagt ein Kapitel, was der ganze Teil einführt und braucht. */
  const ch3 = course.rows.find((r) => r.node.title === 'Jak celebrować Mszę');
  eq(ch3.below.introduces, ['anamneza', 'oltarz'], 'Gang: Kapitel 3 führt anamneza und ołtarz ein');
  eq(ch3.below.problems, 1, 'Gang: Kapitel 3 hat ein Problem darunter');
  eq(course.rows.find((r) => r.node.title === 'Mistagogia').below.problems, 1, 'Gang: Kapitel 1 hat ein Problem darunter');
  eq(course.problems.map((p) => [p.number, p.para, p.entity]), [['1.2.1', 0, 'anamneza'], ['3.1.1', 0, 'anamneza'], ['4.1.1', 2, 'kadzidlo']], 'Gang: die Probleme in Lesereihenfolge (Kadzidło nie eingeführt)');
  /* Der Wortschatz in der Reihenfolge der Einführung — und was nie eingeführt wird. */
  eq(course.vocabulary.map((v) => [v.label, v.intro.number, v.intro.para]), [['mistagogia', '1.2.1', 1], ['anamneza', '3.1.1', 1], ['ołtarz', '3.1.1', 2]], 'Gang: Wortschatz in der Reihenfolge der Einführung, mit Akapit');
  eq(course.unintroduced.map((v) => v.label), ['kadzidło'], 'Gang: kadzidło nie eingeführt');
  ok(course.vocabulary.find((v) => v.entity === 'anamneza').early === 2 && course.vocabulary.find((v) => v.entity === 'anamneza').defined.number === '3.1.1', 'Gang: anamneza zweimal zu früh, definiert in 3.1.1');
  /* Dieselbe Regel in der Prüfung: zu früh im selben Paragraphen, mit dem Akapit im Befund. */
  const early = report.findings.filter((f) => f.code === 'usedBeforeIntro' && f.entity === 'anamneza');
  eq(early.map((f) => [f.node, f.weight]), [[par['3.1.1'].id, 'must'], [par['1.2.1'].id, 'should']], 'Gang: Prüfung findet beide (mit Link „must", ohne Link „should")');
  ok(early[0].message.includes('3.1.1') && early[0].message.includes('¶2'), 'Gang: der Befund nennt das Akapit der Einführung');
  ok(!report.findings.some((f) => f.code === 'usedBeforeIntro' && f.entity === 'oltarz'), 'Gang: ołtarz in Kapitel 4 nach seiner Einführung — kein Befund');
  /* Die Ansicht selbst, gezeichnet (ohne Browser): Kapitel und Unterkapitel, die Probleme oben, der Wortschatz daneben. */
  {
    const work = { model, knowledge, report: () => report, reports: [report], paths: M.pathsOf(model), occurrences: [], rules: [], templates: new Map() };
    const ctx = { store: look, project, work, path: '', setPath: () => undefined, href: (...x) => '#/' + x.join('/'), readOnly: false };
    const html = renderToStaticMarkup(createElement(CourseView, { ctx }));
    ok(CH.every((title) => html.includes(title)), 'Ansicht: alle Kapitel');
    ok(html.includes('Mistagogia — część 1') && !html.includes('§ 1.1.1'), 'Ansicht: bis zu den Unterkapiteln aufgeklappt, Paragraphen zu');
    ok(html.includes('3 miejsca używają słowa, zanim zostało wprowadzone.'), 'Ansicht: die Zahl der Probleme oben');
    ok(html.includes('Następny problem'), 'Ansicht: zum nächsten Problem');
    ok(html.includes('Wprowadza 2:') && html.includes('course-word is-intro'), 'Ansicht: zugeklappt, was ein Teil einführt');
    ok(html.includes('Używane, nigdy niewprowadzone (1)') && html.includes('kadzidło'), 'Ansicht: nie eingeführt — kadzidło');
    ok(html.includes('Słownictwo po kolei') && html.indexOf('>mistagogia<') < html.indexOf('>anamneza<'), 'Ansicht: der Wortschatz in der Reihenfolge der Einführung');
  }
  /* Ein Plan ohne Treść ist schon gegliedert: seine Punkte sind die Akapity. */
  const planned = add('text', { title: 'Plan', project: project.id, plan: [{ id: 'a', text: 'Wejście' }, { id: 'b', text: 'O [[kadzidle|@kadzidlo|intro]]' }] });
  add('node', { project: project.id, parent: par['4.1.1'].data.parent, title: '§ 4.1.3', order: 3, text: planned.id });
  const m2 = M.readWork(project, look);
  const [r2] = C.checkWork({ model: m2, look, knowledge });
  const c2 = W.courseOf(m2, r2.register, look, knowledge);
  const planRow = c2.rows.find((r) => r.node.title === '§ 4.1.3');
  eq(planRow.units.map((u) => [u.kind, u.excerpt]), [['point', 'Wejście'], ['point', 'O kadzidle']], 'Gang: Punkte des Plans als Akapity');
  ok(c2.vocabulary.some((v) => v.entity === 'kadzidlo' && v.intro.number === '4.1.3'), 'Gang: Einführung im Plan zählt');
  ok(c2.problems.some((p) => p.entity === 'kadzidlo' && p.number === '4.1.1'), 'Gang: kadzidło in 4.1.1 jetzt vor seiner Einführung in 4.1.3');
}

/* == 8. Durchsicht: angenommen, überarbeiten, streichen, Notizen für die KI ============================== */
{
  const { add, look } = world();
  const project = add('project', { title: 'Wewnątrz liturgii', lang: 'pl' });
  const ch = add('node', { project: project.id, title: 'Mistagogia', order: 1, review: 'accepted' });
  const text = add('text', { title: '§1', project: project.id, body: 'Pierwszy.\n\nDrugi.' });
  const par = add('node', { project: project.id, parent: ch.id, title: '§ 1.1', order: 1, text: text.id, review: 'revise',
    thread: [{ id: 'a1', by: 'author', text: 'Więcej o anamnezie.', at: '2026-11-16T10:00:00Z', para: 2 }, { id: 'a2', by: 'author', text: 'Dobrze.', at: '2026-11-16T10:05:00Z', done: 'yes' }] }, 'p11');
  add('node', { project: project.id, parent: ch.id, title: '§ 1.2', order: 2, review: 'remove' });
  const model = M.readWork(project, look);
  const node = model.nodes.get(par.id);
  eq([node.review, node.thread.map((n) => [n.id, n.by, n.para, n.done])], ['revise', [['a1', 'author', 1, false], ['a2', 'author', undefined, true]]], 'Durchsicht: Urteil und Notizen gelesen (Akapit 2 → Index 1)');
  eq(M.openNotes(node).map((n) => n.id), ['a1'], 'Durchsicht: offene Notizen');
  const brief = B.workBrief(project, look);
  eq(brief.review, { nodes: 3, accepted: 1, revise: 1, remove: 1, unreviewed: 0, openNotes: 1 }, 'Durchsicht: in Zahlen für die KI');
  const bn = brief.nodes.find((n) => n.id === par.id);
  ok(bn.review === 'revise' && bn.thread[0].para === 2 && bn.thread[0].text === 'Więcej o anamnezie.', 'Durchsicht: Knoten der Abschrift mit Urteil und Gespräch (Akapit wie gedruckt)');
  /* Die KI antwortet über den Import — das Gespräch wird ergänzt, nicht ersetzt. */
  const plan = planScriptoriumImport({ format: 'recreatio/scriptorium', version: 1, entries: [
    { kind: 'node', key: 'p11', data: { thread: [{ id: 'b1', by: 'ai', text: 'Dopisałem akapit o anamnezie.', reply: 'a1', at: '2026-11-16T12:00:00Z' }] } }
  ] }, look);
  const merged = plan.drafts[0].data.thread;
  eq(merged.map((n) => [n.id, n.by]), [['a1', 'author'], ['a2', 'author'], ['b1', 'ai']], 'Durchsicht: Antwort der KI ergänzt das Gespräch');
  eq(plan.drafts[0].data.review, 'revise', 'Durchsicht: das Urteil bleibt');
  const html = renderToStaticMarkup(createElement(ReviewPanel, { ctx: { store: look, readOnly: false }, node, paras: 2 }));
  ok(html.includes('Do poprawy — AI idzie za Twoimi notatkami.') && html.includes('aria-pressed="true"') && html.includes('Więcej o anamnezie.') && !html.includes('>Dobrze.<'), 'Durchsicht: das Feld zeigt das Urteil und die offenen Notizen (Erledigtes eingeklappt)');
  ok(html.includes('Pokaż 1 załatwioną notatkę') && html.includes('Notatka dla AI') && html.includes('¶ 2'), 'Durchsicht: Erledigtes auf Wunsch, neue Notiz, wählbares Akapit');
}

/* == 9. Der Weg von oben nach unten, mit Importen (2026-12-06): Kazanie, Buch, ein Werk aus Behelfen ================== */

/** Ein Import wie in der App: planen, dann alles speichern und löschen (hier: im Speicher). */
function importInto(w, doc, ctx = {}) {
  const plan = planScriptoriumImport(doc, w.look, ctx);
  assert.ok(!('error' in plan), `Import plant: ${plan.error ?? ''}`);
  for (const d of plan.drafts) {
    const at = w.entries.findIndex((e) => e.id === d.id);
    const entry = { id: d.id, kind: d.kind, ...(d.key === undefined ? {} : { key: d.key }), data: d.data };
    if (at >= 0) w.entries[at] = entry; else w.entries.push(entry);
  }
  for (const id of plan.remove) { const at = w.entries.findIndex((e) => e.id === id); if (at >= 0) w.entries.splice(at, 1); }
  return plan;
}
const doc = (entries) => ({ format: 'recreatio/scriptorium', version: 1, entries });
/* Marken zeigen auf Einträge des Wissens (beim bleibenden Namen) — wie die Linse im Skryptorium. */
const kctx = (knowledge) => ({ entryRef: (tok) => { const e = knowledge.get(tok.replace(/^@/, '')); return e === undefined ? undefined : { id: e.id, kind: 'entity', data: {} }; } });
const accept = (w, id) => { const e = w.look.get(id); e.data = { ...e.data, ...M.acceptPatch(e.data) }; };
const byKey = (w, key) => w.look.byKey(key);

/* -- 9a. Ein Kazanie: Thema → Teile → Text, mit Kommentar und einer Überarbeitung ------------------------------------ */
{
  const w = world();
  const knowledge = K.knowledgeOf([ent('chleb', 'chleb', 'Termin', { definition: 'Pokarm, który daje życie.' }), ent('glod', 'głód', 'Termin')]);
  /* 1. Das Ganze. */
  let plan = importInto(w, doc([{ kind: 'project', key: 'kaz', data: { title: 'Chleb życia', lang: 'pl', ...I.shapeProject('sermon', {}, (k) => k),
    audience: 'Parafianie na niedzielnej Mszy', purpose: 'Słuchacz rozpoznaje swój głód, którego chleb nie nasyci.', synopsis: 'Jezus jest chlebem dla głodu serca.' } }]), kctx(knowledge));
  const project = byKey(w, 'kaz');
  eq(plan.changes.map((c) => [c.kind, c.change]), [['project', 'new']], 'Kazanie: das Ganze — eine neue Stelle im Protokoll');
  eq(M.stageOf('', '', project.data), 'proposed', 'Kazanie: das Ganze wartet auf den Autor');
  accept(w, project.id);
  eq(M.stageOf(M.readReview(project.data), project.data.acceptedSig, project.data), 'accepted', 'Kazanie: das Ganze angenommen');
  eq(project.data.levels.length, 1, 'Kazanie: eine Ebene, keine leeren');
  /* 2. Die Teile — eine Ebene, mit Plan der Begriffe und „wie". */
  importInto(w, doc([
    { kind: 'node', key: 'k1', data: { project: '@kaz', order: 1, title: 'Wejście', role: 'introduction', purpose: 'Każdy zna głód.', targetMinutes: 1,
      marks: [{ entry: 'glod', role: 'intro', how: 'story' }] } },
    { kind: 'node', key: 'k2', data: { project: '@kaz', order: 2, title: 'Chleb, który daje życie', role: 'new', purpose: 'Jezus odpowiada na głód serca.', targetMinutes: 3,
      marks: [{ entry: 'chleb', role: 'intro', how: 'source' }, { entry: 'chleb', role: 'def', how: 'definition' }] } },
    { kind: 'node', key: 'k3', data: { project: '@kaz', order: 3, title: 'Zastosowanie', role: 'conclusion', purpose: 'Gdzie w tym tygodniu będę szukać chleba?', targetMinutes: 1,
      marks: [{ entry: 'chleb', role: 'recall' }] } }
  ]), kctx(knowledge));
  let model = M.readWork(project, w.look);
  eq(M.stageProgress(model, w.look).map((p) => [p.nodes, p.described, p.accepted]), [[3, 3, 0]], 'Kazanie: drei Teile beschrieben, noch keiner angenommen');
  eq(M.workingLevel(M.stageProgress(model, w.look)), 0, 'Kazanie: gearbeitet wird an den Teilen');
  for (const k of ['k1', 'k2', 'k3']) accept(w, byKey(w, k).id);
  model = M.readWork(project, w.look);
  eq(M.workingLevel(M.stageProgress(model, w.look)), 1, 'Kazanie: Plan ganz angenommen — jetzt der Text');
  let [report] = C.checkWork({ model, look: w.look, knowledge });
  ok(!report.findings.some((f) => ['introducedNotUsed', 'plannedNotDelivered', 'lengthOff'].includes(f.code)), `Kazanie: vor dem Text urteilt nur der Plan (${[...new Set(codes(report.findings))].join(', ')})`);
  /* 3. Der Text — mit dem Knoten, gebeugt erkannt. */
  plan = importInto(w, doc([
    { kind: 'node', key: 'k1', data: { text: { body: 'Wszyscy znamy [[głód|@glod|intro]]. Głodu nie da się długo ukryć.' } } },
    { kind: 'node', key: 'k2', data: { text: { body: 'Jezus mówi: „Ja jestem chlebem życia”. Chleb to pokarm, który daje życie.' } } },
    { kind: 'node', key: 'k3', data: { text: { body: 'Gdzie w tym tygodniu będę szukać pokarmu?' } } }
  ]), kctx(knowledge));
  eq(plan.drafts.filter((d) => d.kind === 'text').length, 3, 'Kazanie: drei Texte, je einer an seinem Knoten');
  ok(plan.changes.some((c) => c.kind === 'node' && c.fields.includes('text')), 'Kazanie: das Protokoll nennt das geänderte Feld text');
  model = M.readWork(project, w.look);
  const k2 = model.nodes.get(byKey(w, 'k2').id);
  ok(R.hasProse(k2, w.look), 'Kazanie: der Teil hat Prosa');
  const analysis = R.analyseConcepts(model, w.look, knowledge);
  ok(analysis.occurrences.some((o) => o.node === k2.id && o.entity === 'chleb' && o.role === 'intro' && o.planned && o.how === 'source'), 'Kazanie: die geplante Einführung, im Text gefunden („chlebem")');
  ok(analysis.undelivered.some((u) => u.node === byKey(w, 'k3').id && u.entity === 'chleb' && u.role === 'recall'), 'Kazanie: das Zastosowanie nimmt den Chleb nicht auf — nicht eingelöst');
  [report] = C.checkWork({ model, look: w.look, knowledge });
  ok(report.findings.some((f) => f.code === 'plannedNotDelivered' && f.node === byKey(w, 'k3').id), 'Kazanie: Befund „geplant, nicht eingelöst"');
  /* 4. Ein Kommentar des Autors, die Antwort der KI, eine Überarbeitung — derselbe Text. */
  const k3 = byKey(w, 'k3');
  const textId = k3.data.text;
  k3.data = { ...k3.data, review: 'revise', thread: [{ id: 'a1', by: 'author', text: 'Wróć do obrazu chleba.', at: '2026-12-06T10:00:00Z', para: 1 }] };
  plan = importInto(w, doc([{ kind: 'node', key: 'k3', data: {
    text: { body: 'Gdzie w tym tygodniu będę szukać chleba, który nie przemija?' },
    thread: [{ id: 'b1', by: 'ai', reply: 'a1', text: 'Wróciłem do obrazu chleba.', at: '2026-12-06T11:00:00Z' }] } }]), kctx(knowledge));
  eq(byKey(w, 'k3').data.text, textId, 'Kazanie: die Überarbeitung bleibt derselbe Text (frühere Fassungen vergleichbar)');
  eq(byKey(w, 'k3').data.thread.map((n) => n.id), ['a1', 'b1'], 'Kazanie: die Antwort der KI ergänzt das Gespräch');
  ok(plan.changes.some((c) => c.kind === 'text' && c.change === 'changed' && c.fields.includes('body')), 'Kazanie: das Protokoll nennt die geänderte Treść');
  model = M.readWork(project, w.look);
  /* „chleba" ist nur ÄHNLICH — die App fragt, sie verbindet nicht selbst (Entscheidung des Besitzers, 2026-12-06). */
  let similar = R.analyseConcepts(model, w.look, knowledge).similar;
  ok(similar.some((s) => s.word === 'chleba' && s.entity === 'chleb' && s.places[0].node === k3.id), 'Kazanie: „chleba" — Vorschlag: eine Form von „chleb"?');
  [report] = C.checkWork({ model, look: w.look, knowledge });
  ok(report.findings.some((f) => f.code === 'plannedNotDelivered' && f.node === k3.id), 'Kazanie: bis der Autor entscheidet, zählt „chleba" nicht');
  /* Der Autor sagt „ja": das Werk merkt sich das Wort. Und „pokarmu" ist für ihn ein anderes Wort als „chleb". */
  const proj = byKey(w, 'kaz');
  proj.data = { ...proj.data, wordForms: [{ word: 'chleba', entry: 'chleb', join: 'yes' }] };
  model = M.readWork(proj, w.look);
  similar = R.analyseConcepts(model, w.look, knowledge).similar;
  ok(!similar.some((s) => s.word === 'chleba'), 'Kazanie: entschieden — nicht mehr gefragt');
  [report] = C.checkWork({ model, look: w.look, knowledge });
  ok(!report.findings.some((f) => f.code === 'plannedNotDelivered'), 'Kazanie: nach der Überarbeitung und dem „ja" ist alles eingelöst');
  /* Ein „nein" fragt nie wieder und zählt nicht. */
  proj.data = { ...proj.data, wordForms: [{ word: 'chleba', entry: 'chleb', join: 'no' }] };
  model = M.readWork(proj, w.look);
  ok(!R.analyseConcepts(model, w.look, knowledge).similar.some((s) => s.word === 'chleba'), 'Kazanie: „nein" — nie wieder gefragt');
  [report] = C.checkWork({ model, look: w.look, knowledge });
  ok(report.findings.some((f) => f.code === 'plannedNotDelivered' && f.node === k3.id), 'Kazanie: „nein" — „chleba" zählt nicht');
  proj.data = { ...proj.data, wordForms: [{ word: 'chleba', entry: 'chleb', join: 'yes' }] };
  /* Eine KI kann Wörter nicht selbst verbinden: der Import lässt wordForms stehen, wie der Autor sie gesetzt hat. */
  importInto(w, doc([{ kind: 'project', key: 'kaz', data: { wordForms: [{ word: 'pokarmu', entry: 'chleb', join: 'yes' }] } }]));
  eq(byKey(w, 'kaz').data.wordForms, [{ word: 'chleba', entry: 'chleb', join: 'yes' }], 'Kazanie: ein Import verbindet keine Wörter');
  eq(I.importLogs(plan.changes, '2026-12-06T11:00:00Z').map((l) => [l.kind, l.data.project]), [['importlog', project.id]], 'Kazanie: ein Protokoll für das Werk');
}

/* -- 9b. Ein Buch: Ganzes → 4 Teile → Kapitel → Abschnitte → Absätze → Text, Ebene für Ebene geprüft --------------- */
{
  const w = world();
  const TERMS = ['rytualność', 'święto', 'pamiątka', 'ofiara', 'przymierze', 'pascha', 'anamneza', 'sakrament'];
  const knowledge = K.knowledgeOf(TERMS.map((t) => ent(`t-${t}`, t, 'Termin')));
  importInto(w, doc([{ kind: 'project', key: 'ks', data: { title: 'Wewnątrz liturgii', lang: 'pl', ...I.shapeProject('book', {}, (k) => k), purpose: 'Od rytuału do Mszy.' } }]), kctx(knowledge));
  const project = byKey(w, 'ks');
  accept(w, project.id);
  /* Ebene 1: vier Teile. */
  importInto(w, doc([1, 2, 3, 4].map((i) => ({ kind: 'node', key: `p${i}`, data: { project: '@ks', order: i, title: `Część ${i}`, role: 'new', purpose: `Cel części ${i}.`, synopsis: `Myśl części ${i}.`, why: 'Krok w całości.' } }))), kctx(knowledge));
  let progress = M.stageProgress(M.readWork(project, w.look), w.look);
  eq([progress[0].nodes, progress[0].described, progress[0].accepted, M.workingLevel(progress)], [4, 4, 0, 0], 'Buch: Ebene der Teile — beschrieben, wartet');
  for (let i = 1; i <= 4; i += 1) accept(w, byKey(w, `p${i}`).id);
  /* Ebene 2–4: Kapitel (2 je Teil), Abschnitte (2 je Kapitel), Absätze (2 je Abschnitt, mit Plan der Begriffe). */
  const chapters = [];
  importInto(w, doc([1, 2, 3, 4].flatMap((p) => [1, 2].map((c) => { chapters.push(`c${p}${c}`); return { kind: 'node', key: `c${p}${c}`, data: { project: '@ks', parent: `@p${p}`, order: c, title: `Rozdział ${p}.${c}`, role: 'new', purpose: `Rozdział ${p}.${c}.` } }; }))), kctx(knowledge));
  progress = M.stageProgress(M.readWork(project, w.look), w.look);
  eq([progress[1].nodes, M.workingLevel(progress)], [8, 1], 'Buch: Kapitel — die Arbeit ist eine Ebene tiefer');
  for (const c of chapters) accept(w, byKey(w, c).id);
  const sections = [];
  importInto(w, doc(chapters.flatMap((c) => [1, 2].map((s) => { sections.push(`${c}s${s}`); return { kind: 'node', key: `${c}s${s}`, data: { project: '@ks', parent: `@${c}`, order: s, title: `Podrozdział ${c}.${s}`, role: 'new', purpose: 'Krok.' } }; }))), kctx(knowledge));
  for (const s of sections) accept(w, byKey(w, s).id);
  let n = 0;
  const paras = [];
  importInto(w, doc(sections.flatMap((s) => [1, 2].map((a) => {
    const term = TERMS[Math.floor(n / 4) % TERMS.length];
    const intro = n % 4 === 0;
    n += 1;
    paras.push({ key: `${s}a${a}`, term, intro });
    return { kind: 'node', key: `${s}a${a}`, data: { project: '@ks', parent: `@${s}`, order: a, title: `Akapit ${s}.${a}`, role: intro ? 'define' : 'develop', purpose: 'Akapit.',
      marks: [{ entry: `t-${term}`, role: intro ? 'intro' : 'use', ...(intro ? { how: 'example' } : {}) }] } };
  }))), kctx(knowledge));
  let model = M.readWork(project, w.look);
  progress = M.stageProgress(model, w.look);
  eq(progress.map((p) => p.nodes), [4, 8, 16, 32], 'Buch: 4 Teile, 8 Kapitel, 16 Abschnitte, 32 Absätze');
  eq(M.workingLevel(progress), 3, 'Buch: gearbeitet wird an den Absätzen');
  /* Unter einem nicht angenommenen Knoten planen ist sichtbar; ein geänderter angenommener Knoten will wieder angesehen werden. */
  const c11 = byKey(w, 'c11');
  c11.data = { ...c11.data, purpose: 'Anders als angenommen.' };
  model = M.readWork(project, w.look);
  eq(M.nodeStage(model.nodes.get(c11.id), w.look), 'changed', 'Buch: ein angenommenes Kapitel, danach geändert — „geändert"');
  ok(M.unsettledAbove(model, model.nodes.get(byKey(w, 'c11s1a1').id), w.look)?.id === c11.id, 'Buch: der Absatz darunter sieht, dass darüber etwas offen ist');
  accept(w, c11.id);
  let [report] = C.checkWork({ model: M.readWork(project, w.look), look: w.look, knowledge });
  ok(!report.findings.some((f) => f.code === 'introducedNotUsed'), 'Buch: vor dem Text kein „nie gebraucht"');
  /* Der Text: gebeugte Formen ohne Link; eine geplante Einführung fehlt im Text. */
  const forms = { 'rytualność': 'rytualności', 'święto': 'świętem', 'pamiątka': 'pamiątce', 'ofiara': 'ofiarę', 'przymierze': 'przymierza', 'pascha': 'Paschy', 'anamneza': 'anamnezie', 'sakrament': 'sakramencie' };
  const missing = paras.find((p) => p.intro && p.term === 'ofiara');
  importInto(w, doc(paras.map((p) => ({ kind: 'node', key: p.key, data: { text: { body: p === missing ? 'Ten akapit mówi o czymś innym.' : `Akapit mówi o ${forms[p.term]} i jego znaczeniu.` } } }))), kctx(knowledge));
  model = M.readWork(project, w.look);
  /* Gebeugte Formen sind erst Vorschläge — eine je Wort und Begriff, mit ihren Stellen; gezählt wird noch nichts. */
  const before = R.analyseConcepts(model, w.look, knowledge);
  ok(!before.occurrences.some((o) => o.where === 'implicit'), 'Buch: ohne Entscheidung des Autors zählt keine gebeugte Form');
  eq(before.similar.map((s) => `${s.word}>${s.entity}`).sort(), Object.entries(forms).map(([k, v]) => `${v.toLowerCase()}>t-${k}`).sort(), 'Buch: je gebeugtes Wort ein Vorschlag („rytualności" → rytualność? …)');
  ok(before.similar.find((s) => s.word === 'ofiarę').places.length === paras.filter((p) => p.term === 'ofiara' && p !== missing).length, 'Buch: der Vorschlag nennt alle Stellen');
  /* Der Autor verbindet alle acht. */
  project.data = { ...project.data, wordForms: before.similar.map((s) => ({ word: s.word, entry: s.entity, join: 'yes' })) };
  model = M.readWork(project, w.look);
  const analysis = R.analyseConcepts(model, w.look, knowledge);
  eq(analysis.similar, [], 'Buch: alles entschieden — keine Fragen mehr');
  const ryt = paras.find((p) => p.intro && p.term === 'rytualność');
  ok(analysis.occurrences.some((o) => o.node === byKey(w, ryt.key).id && o.entity === 't-rytualność' && o.role === 'intro' && o.planned), 'Buch: „rytualności" erkannt — die geplante Einführung ist eingelöst');
  const usesOfOfiara = paras.filter((p) => !p.intro && p.term === 'ofiara');
  ok(usesOfOfiara.every((p) => analysis.occurrences.some((o) => o.node === byKey(w, p.key).id && o.entity === 't-ofiara' && o.where === 'implicit')), 'Buch: „ofiarę" ohne Link als Gebrauch erkannt');
  [report] = C.checkWork({ model, look: w.look, knowledge, analysis });
  ok(report.findings.some((f) => f.code === 'plannedNotDelivered' && f.node === byKey(w, missing.key).id && f.entity === 't-ofiara'), 'Buch: geplante Einführung von „ofiara" fehlt im Text — gemeldet');
  ok(report.findings.some((f) => f.code === 'neverIntroduced' && f.entity === 't-ofiara'), 'Buch: deshalb wird „ofiara" danach ohne Einführung gebraucht — gemeldet');
  const course = W.courseOf(model, report.register, w.look, knowledge);
  ok(course.totals.words > 100 && course.vocabulary.length === TERMS.length - 1, 'Buch: der Gang zeigt den Text und den Wortschatz in Reihenfolge');
  /* Die Formen: gebeugt erkannt, aber kein falscher Treffer. */
  const re = I.inflectedPattern(['sakrament'], 'pl');
  ok(re.test('w sakramencie') && re.test('sakramentów') && !re.test('sakra'), 'Formen: sakrament → sakramencie, sakramentów; nicht „sakra"');
  ok(I.inflectedPattern(['Bóg'], 'pl').test('Boga') && I.inflectedPattern(['Haus'], 'de').test('Häuser') && I.inflectedPattern(['story'], 'en').test('stories'), 'Formen: Bóg → Boga, Haus → Häuser, story → stories');
  /* Löschen einer Ebene, nur mit ihren Teilen. */
  const removePlan = planScriptoriumImport(doc([{ kind: 'node', key: 'c42', remove: true }]), w.look);
  ok(removePlan.remove.length === 0 && removePlan.warnings.some((x) => x.includes('Rozdział 4.2')), 'Buch: ein Kapitel mit Teilen darunter wird nicht allein gelöscht');
}

/* -- 9c. Ein Werk aus Behelfen: Probelauf, Migration, danach echter Text und echte Befunde --------------------------- */
{
  const w = world();
  const terms = ['rytualność', 'zwyczaj', 'rytm dobowy'].map((t, i) => ent(`m${i}`, t, 'Termin'));
  const knowledge = K.knowledgeOf(terms);
  const project = w.add('project', { title: 'Wewnątrz liturgii', lang: 'pl', roles: [{ value: 'akapitu', label: 'akapit — może wszystko', brings: 'any' }] }, 'wl');
  const type = w.add('texttype', { name: 'Akapit książki', fields: [
    { key: 'funkcja', label: 'Funkcja akapitu', type: 'line' }, { key: 'wprowadza', label: 'Wprowadza', type: 'list' },
    { key: 'definiuje', label: 'Definiuje', type: 'list' }, { key: 'wymaga', label: 'Wymaga przed tym akapitem', type: 'list' }] });
  const ch = w.add('node', { project: project.id, title: 'O01. Czas i pamięć', order: 1, role: 'new' }, 'wl-o01');
  const specs = [
    { n: '01', title: 'O01.01 · Zwyczaj przy stole', body: 'Zwyczaj to utrwalony sposób działania.', wprowadza: ['zwyczaj'], definiuje: ['zwyczaj'], funkcja: 'definiuje pojęcie' },
    { n: '02', title: 'O01.02 · Rytm dobowy', body: 'Rytm dnia porządkuje rytualności, choć jeszcze ich nie nazwaliśmy.', wymaga: ['rytualności'], funkcja: 'podaje przykład' },
    { n: '03', title: 'O01.03 · Rytualność', body: 'Rytualność jest sposobem działania wspólnoty.', wprowadza: ['rytualność'], funkcja: 'prowadzi dalej' }
  ];
  for (const [i, s] of specs.entries()) {
    w.add('node', { project: project.id, parent: ch.id, order: i + 1, title: s.title, role: 'akapitu', purpose: `Wyjaśnić: ${s.title}.`, synopsis: `Cel: Wyjaśnić: ${s.title}.`, brings: `Wyjaśnić: ${s.title}.`,
      notes: `KARTA AKAPITU\nWPROWADZA (intro): ${(s.wprowadza ?? ['—']).join(', ')}\nDECYZJA: zostawić przykład stołu\nUWAGA: tytuł techniczny` }, `wl-akapit-o01-${s.n}`);
    w.add('text', { title: s.title, project: project.id, textType: type.id, body: s.body, funkcja: s.funkcja, ...(s.wprowadza ? { wprowadza: s.wprowadza } : {}), ...(s.definiuje ? { definiuje: s.definiuje } : {}), ...(s.wymaga ? { wymaga: s.wymaga } : {}) }, `wl-tekst-akapit-o01-${s.n}`);
  }
  /* Derselbe Text noch einmal: das Kapitel als Ganzes. */
  w.add('text', { title: 'O01. Czas i pamięć', project: project.id, body: specs.map((s) => s.body).join('\n\n') }, 'wl-text-o01');
  let model = M.readWork(project, w.look);
  eq(MG.proseWords(model, w.look), 0, 'Behelfe: vorher zählt das Werk keine Prosa (Texte hängen an keinem Knoten)');
  /* „rytualności" aus „Wymaga" ist nur ähnlich: ein Vorschlag ohne Häkchen, keine Marke. */
  const unticked = MG.planMigration(model, w.look, knowledge, 'pl');
  ok(unticked.similar.some((x) => x.word === 'rytualności' && x.entity === 'm0' && x.role === 'use') && !unticked.marks.some((m) => m.label === 'rytualność' && m.role === 'use'), 'Migration: „rytualności" — nur ein Vorschlag, nichts verbunden');
  ok(!unticked.saves.some((x) => x.kind === 'project'), 'Migration: ohne Häkchen merkt sich das Werk kein Wort');
  /* Der Autor setzt das Häkchen. */
  const plan = MG.planMigration(model, w.look, knowledge, 'pl', new Set([MG.joinKey('rytualności', 'm0')]));
  eq(plan.saves.find((x) => x.kind === 'project')?.data.wordForms, [{ word: 'rytualności', entry: 'm0', join: 'yes' }], 'Migration: mit Häkchen merkt sich das Werk das Wort');
  eq(plan.attach.length, 3, 'Migration: drei Absatztexte ihren Knoten zugeordnet');
  eq(plan.duplicates.map((d) => d.textTitle), ['O01. Czas i pamięć'], 'Migration: der Kapiteltext ist das Doppel');
  eq([plan.remove, plan.keptDuplicates], [[w.look.byKey('wl-text-o01').id], []], 'Migration: das Doppel wird mit der Migration gelöscht (nichts zeigt mehr darauf)');
  ok(plan.marks.some((m) => m.label === 'rytualność' && m.role === 'use' && m.from.startsWith('Wymaga')), 'Migration: „rytualności" (angekreuzt, aus „Wymaga") → Gebrauch von „rytualność"');
  ok(plan.marks.some((m) => m.label === 'zwyczaj' && m.role === 'def'), 'Migration: „Definiuje" → Definition');
  eq(plan.roles.map((r) => r.to), ['define', 'example', 'transition'], 'Migration: die Sammelrolle wird zur Funktion jedes Absatzes');
  eq(plan.filler.length, 3, 'Migration: Kernsatz und „bringt" als Kopien des Zwecks entfernt');
  ok(plan.notes.some((x) => x.field === 'decisions' && x.value === 'zostawić przykład stołu'), 'Migration: eine Zeile „DECYZJA" der Notizen wird eine Entscheidung');
  ok(MG.proseWords(model, w.look, plan) > 15, 'Migration: danach zählt die Prosa');
  /* Nichts ändert sich vor dem Bestätigen. */
  ok(w.look.all().filter((e) => e.kind === 'node').every((e) => e.data.text === undefined), 'Migration: der Probelauf ändert nichts');
  /* Zeigt noch etwas anderes auf das Doppel (eine Wygłoszenie), bleibt es — und der Bericht sagt es. */
  const delivery = w.add('delivery', { title: 'Wykład', text: w.look.byKey('wl-text-o01').id });
  const kept = MG.planMigration(model, w.look, knowledge, 'pl');
  eq([kept.remove, kept.keptDuplicates], [[], [w.look.byKey('wl-text-o01').id]], 'Migration: ein Doppel, auf das noch etwas zeigt, bleibt');
  w.entries.splice(w.entries.findIndex((e) => e.id === delivery.id), 1);
  for (const s of plan.saves) { const e = w.look.get(s.id); e.data = s.data; }
  for (const id of plan.remove) w.entries.splice(w.entries.findIndex((e) => e.id === id), 1);
  ok(w.look.byKey('wl-text-o01') === undefined, 'Migration: das Doppel ist gelöscht');
  model = M.readWork(project, w.look);
  const node2 = w.look.byKey('wl-akapit-o01-02');
  ok(!String(node2.data.notes).includes('WPROWADZA') && String(node2.data.notes).includes('UWAGA'), 'Migration: erkannte Zeilen der Notizen sind fort, der Rest bleibt');
  const [report] = C.checkWork({ model, look: w.look, knowledge });
  ok(report.findings.some((f) => f.code === 'usedBeforeIntro' && f.entity === 'm0' && f.node === node2.id), 'Migration: danach der echte Befund — „rytualności" in 01.02 vor der Einführung in 01.03');
  const course = W.courseOf(model, report.register, w.look, knowledge);
  ok(course.totals.words > 15 && course.problems.length > 0, 'Migration: der Gang zeigt den echten Text und die echten Probleme');
}

/* -- 9d. Angenommen heißt geschützt: ein Import ändert die Beschreibung nicht, nimmt nicht an und löscht nicht ------- */
{
  const w = world();
  importInto(w, doc([
    { kind: 'project', key: 'zp', data: { title: 'Ochrona', lang: 'pl', purpose: 'Cel całości.' } },
    { kind: 'node', key: 'z1', data: { project: '@zp', order: 1, title: 'Część przyjęta', role: 'new', purpose: 'Przyjęty cel.', synopsis: 'Przyjęta myśl.' } },
    { kind: 'node', key: 'z2', data: { project: '@zp', order: 2, title: 'Część otwarta', role: 'new', purpose: 'Otwarty cel.' } }
  ]));
  const project = byKey(w, 'zp');
  accept(w, project.id);
  accept(w, byKey(w, 'z1').id);
  const before = JSON.stringify(byKey(w, 'z1').data);
  /* Die KI versucht: Zweck und Titel ändern, eine Notiz anhängen, Text schreiben — und den offenen Teil selbst annehmen. */
  const plan = importInto(w, doc([
    { kind: 'project', key: 'zp', data: { purpose: 'Inny cel całości.' } },
    { kind: 'node', key: 'z1', data: { title: 'Nowy tytuł', purpose: 'Nowy cel.', thread: [{ id: 'ai1', by: 'ai', text: 'Proponuję węższy cel.', at: '2026-12-06T10:00:00Z' }], text: { body: 'Tekst przyjętej części.' } } },
    { kind: 'node', key: 'z2', data: { purpose: 'Poprawiony cel.', review: 'accepted', acceptedSig: 'x' } }
  ]));
  const z1 = byKey(w, 'z1');
  eq([z1.data.title, z1.data.purpose, z1.data.synopsis, z1.data.review], ['Część przyjęta', 'Przyjęty cel.', 'Przyjęta myśl.', 'accepted'], 'Geschützt: die Beschreibung eines angenommenen Teils bleibt');
  ok(z1.data.thread?.some((n) => n.id === 'ai1') && typeof z1.data.text === 'string' && JSON.stringify(z1.data) !== before, 'Geschützt: Notiz und Text darf die KI trotzdem ergänzen');
  eq(M.nodeStage(M.readWork(project, w.look).nodes.get(z1.id), w.look), 'accepted', 'Geschützt: der Teil bleibt angenommen (nicht „geändert")');
  eq(byKey(w, 'zp').data.purpose, 'Cel całości.', 'Geschützt: das angenommene Ganze bleibt');
  ok(plan.warnings.some((x) => x.includes('Część przyjęta') && x.includes('purpose')) && plan.warnings.some((x) => x.includes('Ochrona')), 'Geschützt: die Warnung nennt den Teil und die Felder');
  const z2 = byKey(w, 'z2');
  eq([z2.data.purpose, z2.data.review, z2.data.acceptedSig], ['Poprawiony cel.', undefined, undefined], 'Geschützt: ein offener Teil ändert sich, aber annehmen kann nur der Autor');
  const removePlan = planScriptoriumImport(doc([{ kind: 'node', key: 'z1', remove: true }, { kind: 'node', key: 'z2', remove: true }]), w.look);
  eq(removePlan.remove, [z2.id], 'Geschützt: ein angenommener Teil wird nicht gelöscht, ein offener schon');
  ok(removePlan.warnings.some((x) => x.includes('Część przyjęta')), 'Geschützt: die Weigerung wird gemeldet');
}

/* -- 9e. Von der KI verbessert, nicht geprüft (2026-12-13): der Import setzt die Marke, nur der Autor löscht sie ------ */
{
  const w = world();
  importInto(w, doc([
    { kind: 'project', key: 'ap', data: { title: 'Marka', lang: 'pl', purpose: 'Cel.' } },
    { kind: 'node', key: 'a1', data: { project: '@ap', order: 1, title: 'Pierwsza', purpose: 'Stary cel.', synopsis: 'Stara myśl.' } },
    { kind: 'node', key: 'a2', data: { project: '@ap', order: 2, title: 'Druga', purpose: 'Cel drugiej.' } }
  ]));
  ok(byKey(w, 'a1').data.aiUnchecked === undefined, 'KI-Marke: ein neuer Teil trägt sie nicht (er wartet ohnehin)');
  /* Die KI ändert Zweck von a1, schickt a2 unverändert mit einer Notiz, und versucht, die Marke selbst zu setzen bzw. zu löschen. */
  const plan = importInto(w, doc([
    { kind: 'node', key: 'a1', data: { purpose: 'Nowy cel.', aiUnchecked: '', aiFields: '' } },
    { kind: 'node', key: 'a2', data: { purpose: 'Cel drugiej.', aiUnchecked: 'yes', thread: [{ id: 'ai2', by: 'ai', text: 'Bez zmian.', at: '2026-12-13T10:00:00Z' }] } }
  ]));
  const a1 = byKey(w, 'a1');
  eq([a1.data.aiUnchecked, a1.data.aiFields], ['yes', 'purpose'], 'KI-Marke: die geänderte Beschreibung ist markiert, mit dem Feld');
  eq(byKey(w, 'a2').data.aiUnchecked, undefined, 'KI-Marke: eine Notiz allein ist keine Verbesserung — und die KI setzt die Marke nicht selbst');
  ok(!plan.changes.some((c) => c.fields.includes('aiUnchecked') || c.fields.includes('aiFields')), 'KI-Marke: sie erscheint nicht als geändertes Feld im Protokoll');
  importInto(w, doc([{ kind: 'node', key: 'a1', data: { synopsis: 'Nowa myśl.' } }]));
  eq(byKey(w, 'a1').data.aiFields, 'purpose, synopsis', 'KI-Marke: ein zweiter Import ergänzt die Felder');
  const node = M.readWork(byKey(w, 'ap'), w.look).nodes.get(a1.id);
  eq([node.aiUnchecked, node.aiFields], [true, ['purpose', 'synopsis']], 'KI-Marke: das Modell liest sie');
}

/* == 6. Was es schon gab ============================================================================= */
{
  const { add, look } = world();
  /* Zapis: ein Link mit Rolle, ohne Rolle, umgeschrieben. */
  eq(parseInline('[[Anna|@anna|intro]]')[0], { t: 'ref', key: 'anna', c: [{ t: 'text', v: 'Anna' }], mark: 'intro' }, 'Zapis: Link mit Rolle');
  eq(parseInline('[[Anna|@anna]]')[0], { t: 'ref', key: 'anna', c: [{ t: 'text', v: 'Anna' }] }, 'Zapis: Link ohne Rolle unverändert');
  eq(parseInline('[[Anna|@anna|nie]]').some((i) => i.t === 'ref'), false, 'Zapis: unbekannte Rolle ist kein Link');
  eq(mapRefTokens('[[Anna|@anna|intro]] i [[x|@anna]]', (t) => (t === 'anna' ? 'ID' : t)), '[[Anna|@ID|intro]] i [[x|@ID]]', 'Zapis: Umschreiben behält die Rolle');
  /* Ein altes Schulprogramm mit Gliederung — und nach der Umwandlung in einen Baum. */
  const l1 = add('text', { title: 'Lekcja 1' });
  const l2 = add('text', { title: 'Lekcja 2' });
  const program = add('project', { projectType: 'program', title: 'Religia kl. 4', outline: [{ heading: 'Dział I' }, { text: l1.id }, { text: l2.id }] });
  const before = lessonsOf(program, look).map((l) => [l.heading, l.title, l.number]);
  eq(before, [['Dział I', 'Lekcja 1', 1], ['Dział I', 'Lekcja 2', 2]], 'Schule: Lekcje aus der Gliederung');
  const old = M.readWork(program, look);
  ok(old.fromOutline && old.roots.length === 1 && old.roots[0].children.length === 2, 'Alt: Gliederung als gedachter Baum');
  const converted = M.outlineToNodes(program, look);
  eq(converted.length, 3, 'Alt: drei Knoten aus der Gliederung');
  for (const c of converted) add('node', c.data).id = c.id;
  const lookAfter = { ...look };
  eq(lessonsOf(program, lookAfter).map((l) => [l.heading, l.title, l.number]), before, 'Schule: nach der Umwandlung dieselben Lekcje (aus dem Baum)');
  eq(M.projectOutline(program, look), [{ heading: 'Dział I' }, { text: l1.id }, { text: l2.id }], 'Alt: Gliederung aus dem Baum für alte Leser');
  /* Cogita kennt den Knoten als eingebaute Art (eine Phase zeigt auf ihn). */
  ok(baseKind('node')?.label === '{title}', 'Cogita: Knoten als eingebaute Art');
  ok(WRITING_KINDS.some((k) => k.kind === 'node') && WRITING_KINDS.some((k) => k.kind === 'rule') && WRITING_KINDS.some((k) => k.kind === 'unittemplate'), 'Skryptorium: drei neue Arten');
  ok(scriptoriumDescription().includes('"split"') && scriptoriumDescription().includes('"marks"'), 'JSON: die Beschreibung nennt Knoten mit split und marks');
  /* Ein Werk als JSON: Knoten mit @schlüssel, Marken auf Nauka beim bleibenden Namen. */
  const anna = { id: '11111111-1111-4111-8111-111111111111', kind: 'entity', data: { name: 'Anna', _ref: 'ksiazka/anna' } };
  const doc = { format: 'recreatio/scriptorium', version: 1, entries: [
    { kind: 'project', key: 'ksiazka', data: { title: 'Książka', dimensions: [{ key: 'audience', name: 'Odbiorcy', values: [{ key: 'kids', name: 'Dzieci' }] }] } },
    { kind: 'node', key: 'cz1', data: { project: '@ksiazka', title: 'Część I', order: 1, role: 'introduction' } },
    { kind: 'node', key: 'r1', data: { project: '@ksiazka', parent: '@cz1', title: 'Rozdział 1', order: 1, role: 'new', marks: [{ entry: '@ksiazka/anna', role: 'intro' }] } },
    { kind: 'rule', data: { project: '@ksiazka', rule: 'Krótko.', weight: 'should', check: 'maxWords', param: '500' } },
    { kind: 'unittemplate', key: 'kaz', data: { name: 'Kazanie', parts: [{ id: 'a', title: 'A' }] } }
  ] };
  const plan = planScriptoriumImport(doc, look, { entryRef: (token) => (token.toLowerCase() === 'ksiazka/anna' ? anna : undefined) });
  ok(!('error' in plan), 'JSON: ein Werk lässt sich planen');
  eq(plan.drafts.map((d) => d.kind), ['unittemplate', 'project', 'node', 'node', 'rule'], 'JSON: Reihenfolge des Speicherns');
  const r1 = plan.drafts.find((d) => d.key === 'r1');
  const cz1 = plan.drafts.find((d) => d.key === 'cz1');
  eq(r1.data.parent, cz1.id, 'JSON: parent per @schlüssel');
  eq(r1.data.marks, [{ entry: anna.id, role: 'intro' }], 'JSON: Marke auf Nauka beim bleibenden Namen');
  ok(plan.warnings.length === 0, `JSON: ohne Warnungen (${plan.warnings.join(' | ')})`);
}

if (process.env.WORK_TEX_DIR) for (const [name, text] of texOut) await writeFile(join(process.env.WORK_TEX_DIR, `${name}.tex`), text);
await rm(workspace, { recursive: true, force: true });
console.log(`Das Werk: ${checks} Prüfungen bestanden.`);
