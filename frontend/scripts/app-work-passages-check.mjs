/**
 * 2026-12-06 — ABSCHNITTE UND IHRE ARTEN, nachgemessen (documentation/WORK.md, `work/workPassages.ts`). Ohne Browser
 * und ohne Dienst, alles im Speicher (wie app-work-check):
 *
 *   Ein Kapitel zitiert die Bibel und ein Dokument der Kirche, beide mit vollem Text in der Bibliothek; ein Absatz mit
 *   drei Aussagen (Bibel „J 3,16", Dokument „n. 12", eigene Deutung mit einem Zitat darin → verboten); Anker genau /
 *   ungefähr / abgelöst nach einer Bearbeitung; ein geplanter Abschnitt, den der Text nicht liefert; Urteile
 *   (bestätigt, nicht gestützt → must, überholt nach geändertem Wortlaut); ein Import „der KI", die ein Urteil setzen
 *   will (übergangen) und einen Vorschlag macht (bleibt, Befund claimProposal), danach überlebt das Urteil des Autors
 *   einen zweiten Import; früherer Teil, vorher eingeführter Eintrag, Quelle ausserhalb der Quellen des Werks; die
 *   Zahlen der Übersicht; der Entwurfsdruck mit den Arten am Rand.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-work-passages-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * as M from '${app}scriptorium/work/workModel';
export * as K from '${app}scriptorium/work/workKnowledge';
export * as C from '${app}scriptorium/work/workChecks';
export * as P from '${app}scriptorium/work/workPassages';
export * as L from '${app}scriptorium/work/workLatex';
export * as S from '${app}library/sourceText';
export { planScriptoriumImport } from '${app}scriptorium/scriptoriumJson';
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
const { M, K, C, P, L, S, planScriptoriumImport } = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

/* -- Werkzeug ------------------------------------------------------------------------------------- */

let counter = 0;
const uuid = () => { counter += 1; return `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`; };
const entries = [];
const texts = new Map();
const add = (kind, data, key) => { const e = { id: uuid(), kind, data, ...(key === undefined ? {} : { key }) }; entries.push(e); return e; };
const look = {
  all: () => entries,
  get: (id) => entries.find((e) => e.id === id),
  byKey: (key) => entries.find((e) => e.key !== undefined && e.key.toLowerCase() === key.replace(/^@/, '').toLowerCase()),
  readable: () => entries,
  texts: (workId) => texts.get(workId) ?? []
};
const ent = (id, label, kind, more = {}) => ({ id, label, kind, kindId: kind, forms: [], forbidden: [], preferred: '', definition: '', usage: '', description: '', requires: [], relations: [], ...more });
/* Ein voller Text in der Bibliothek, wie der Import „Dzieło z tekstem" ihn anlegt: das Verzeichnis (`sourcetext`). */
const fullText = (work, scheme, portion, blocks) => {
  const plan = S.planSourceImport({ format: S.SOURCE_FORMAT, version: S.SOURCE_VERSION, work: `@${work.key}`, scheme, portion, blocks }, { work });
  assert.ok(!('error' in plan), `Quelltext ${work.key}: ${plan.error ?? ''}`);
  const manifest = { id: uuid(), kind: 'sourcetext', libraryId: 'bib', data: S.nextManifest(undefined, work.id, plan, uuid()) };
  texts.set(work.id, [manifest]);
  return manifest;
};
const find = (report, code, passage) => report.findings.filter((f) => f.code === code && (passage === undefined || f.passage === passage));
const statusOf = (analysis, id) => analysis.statuses.find((s) => s.passage.id === id);

/* -- Die Bibliothek: Bibel und Lumen gentium mit vollem Text, der Katechismus ohne ------------------- */

const bt = add('work', { workType: 'bible', title: 'Biblia Tysiąclecia' }, 'bt');
const lg = add('work', { workType: 'book', title: 'Lumen gentium' }, 'lg');
const kkk = add('work', { workType: 'book', title: 'Katechizm Kościoła Katolickiego' }, 'kkk');
add('work', { workType: 'book', title: 'Dei Verbum' }, 'dv');
fullText(bt, 'bible', { key: 'J', label: 'Ewangelia według św. Jana', order: 43 }, [
  { type: 'heading', level: 1, loc: 'J 3', text: 'Rozdział 3' },
  { type: 'paragraph', loc: 'J 3,16', text: 'Tak bowiem Bóg umiłował świat, że Syna swego Jednorodzonego dał.' },
  { type: 'paragraph', loc: 'J 3,17', text: 'Albowiem Bóg nie posłał swego Syna na świat po to, aby świat potępił.' }
]);
fullText(lg, 'numbered', { key: 'r1', label: 'Rozdział I', order: 1 }, [
  { type: 'paragraph', loc: 'nr 1', text: 'Kościół jest w Chrystusie jakby sakramentem.' },
  { type: 'paragraph', loc: 'nr 12', text: 'Święty Lud Boży uczestniczy w proroczym urzędzie Chrystusa.' },
  { type: 'paragraph', loc: 'nr 20', text: 'Misja Boża powierzona przez Chrystusa apostołom.' }
]);

/* -- Das Werk: Arten der Abschnitte, Quellen des Ganzen, drei Knoten -------------------------------- */

const project = add('project', {
  projectType: 'book', title: 'O miłości Boga', lang: 'pl',
  passageKinds: [
    { key: 'zrodlo', name: 'Ze źródła', mark: 'Ź', color: 'blue', draft: 'yes', source: 'required', sourcePlace: 'yes', sourceFullText: 'yes', maxRefs: 2 },
    { key: 'wlasne', name: 'Własna interpretacja', mark: 'W', color: 'amber', source: 'none', forbid: 'quote, cite' },
    { key: 'przyp', name: 'Przypomnienie', mark: 'P', color: 'green', part: 'required', partEarlier: 'yes' },
    { key: 'pojecie', name: 'Na pojęciu', mark: 'T', color: 'violet', entry: 'required', entryEarlier: 'yes' }
  ],
  defaultKind: 'wlasne',
  sources: [{ source: '@bt' }, { source: '@lg' }]
});
const t1 = add('text', { title: 'Wstęp', project: project.id, body: '[[Łaska|@laska|intro]] jest darem Boga.' });
const PARA1 = 'Tak bowiem Bóg umiłował świat, że Syna swego Jednorodzonego dał. Kościół jest w Chrystusie jakby sakramentem. Moim zdaniem znaczy to, że „miłość jest pierwsza” w każdym działaniu Kościoła.';
const PARA2 = 'Jak pokażemy w zakończeniu, łaska zwycięża. Nie ma dwóch miłości.';
const t2 = add('text', { title: 'Rozdział', project: project.id, body: `${PARA1}\n\n${PARA2}` });
const t3 = add('text', { title: 'Zakończenie', project: project.id, body: 'Łaska zwycięża zawsze.' });
const wstep = add('node', { project: project.id, title: 'Wstęp', order: 1, role: 'introduction', purpose: 'x', text: t1.id }, 'wstep');
const c1 = { id: 'c1', kind: 'zrodlo', at: 'Tak bowiem Bóg umiłował świat, że Syna swego Jednorodzonego dał.', refs: [{ to: 'source', target: '@bt', place: 'J 3,16' }] };
const c2 = { id: 'c2', kind: 'zrodlo', at: 'kościół jest w  Chrystusie jakby "sakramentem".', refs: [{ to: 'source', target: '@lg', place: 'n. 12' }] };
const c3 = { id: 'c3', kind: 'wlasne', at: 'Moim zdaniem … działaniu Kościoła.' };
const c4 = { id: 'c4', kind: 'przyp', at: 'Jak pokażemy w zakończeniu, łaska zwycięża.', refs: [{ to: 'part', target: '@zakonczenie' }] };
const c5 = { id: 'c5', kind: 'pojecie', at: 'łaska zwycięża', refs: [{ to: 'entry', target: '@uspr' }] };
const c6 = { id: 'c6', kind: 'pojecie', at: 'Nie ma dwóch miłości.', refs: [{ to: 'entry', target: '@laska' }] };
const c7 = { id: 'c7', kind: 'zrodlo', at: 'Nie ma dwóch miłości.', refs: [{ to: 'source', target: '@lg', place: 'n. 99' }, { to: 'source', target: '@kkk', place: 'n. 221' }, { to: 'source', target: '@lg', place: 'n. 20' }] };
const p1 = { id: 'p1', plan: 'yes', kind: 'zrodlo', says: 'Powie, czego uczy Dei Verbum o Objawieniu.', refs: [{ to: 'source', target: '@dv', place: 'n. 2' }] };
const p2 = { id: 'p2', plan: 'yes', kind: 'zrodlo', says: 'J 3,16 o miłości Boga.', refs: [{ to: 'source', target: '@bt', place: 'J 3,16' }] };
const passages = [c1, c2, c3, c4, c5, c6, c7, p1, p2];
const rozdz = add('node', { project: project.id, title: 'Miłość Boga', order: 2, role: 'new', purpose: 'x', text: t2.id, passages }, 'rozdz');
const zak = add('node', { project: project.id, title: 'Zakończenie', order: 3, role: 'conclusion', purpose: 'x', text: t3.id }, 'zakonczenie');
const knowledge = K.knowledgeOf([ent('laska', 'łaska', 'Termin'), ent('uspr', 'usprawiedliwienie', 'Termin')]);
const now = () => M.readWork(project, look);

/* == 1. Anker ======================================================================================== */
{
  const units = [PARA1, PARA2];
  const a1 = P.anchorPassage(c1.at, units);
  eq([a1.para, a1.from, a1.moved, a1.whole], [0, 0, false, false], 'Anker: genau, am Anfang des ersten Akapit');
  eq(PARA1.slice(a1.from, a1.to), c1.at, 'Anker: die Zeichen sind der Wortlaut');
  const a2 = P.anchorPassage(c2.at, units);
  eq([a2.para, a2.moved, PARA1.slice(a2.from, a2.to)], [0, true, 'Kościół jest w Chrystusie jakby sakramentem.'], 'Anker: ungefähr (Leerraum, Anführungszeichen, Gross/klein) → moved, ins Original abgebildet');
  const a3 = P.anchorPassage(c3.at, units);
  ok(a3 !== null && PARA1.slice(a3.from, a3.to).startsWith('Moim zdaniem') && PARA1.slice(a3.from, a3.to).endsWith('działaniu Kościoła.') && !a3.moved, 'Anker: „Anfang … Ende" in einem Akapit');
  eq(P.anchorPassage('Moim zdaniem … zwycięża.', units), null, 'Anker: Anfang und Ende in zwei Akapity — nicht verankert');
  ok(P.anchorPassage(PARA2, units).whole, 'Anker: der ganze Akapit ist ein Absatz-Abschnitt');
  eq(P.anchorPassage('Tego zdania nie ma.', units), null, 'Anker: nicht gefunden → null');
  const spans = P.passagesAt(now().nodes.get(rozdz.id), look, now().passageKinds, now().defaultKind);
  eq([...spans.keys()].sort(), [0, 1], 'passagesAt: Spannen in beiden Akapity');
  ok(spans.get(0).every((s) => s.to <= PARA1.length) && spans.get(0).some((s) => s.passage.id === 'c1' && s.kind.key === 'zrodlo'), 'passagesAt: Zeichen im lesbaren Text des Akapit, mit Art');
  eq(P.plainUnitsOfBody(t2.data.body), [PARA1, PARA2], 'Akapity eines Textes ohne Knoten (für die Vorschau des Imports)');
}

/* == 2. Analyse und Prüfung =========================================================================== */
{
  const model = now();
  const a = P.analysePassages(model, look, knowledge);
  eq(['c1', 'c2', 'c3', 'c4', 'p1'].map((id) => statusOf(a, id).anchoring), ['ok', 'moved', 'ok', 'ok', 'plan'], 'Analyse: Verankerung je Abschnitt');
  const r1 = statusOf(a, 'c1').refs[0];
  eq([r1.id, r1.workId, r1.locator, r1.fullText, r1.placeFound], [bt.id, bt.id, 'J 3,16', true, true], 'Bibel: aufgelöst, voller Text erreichbar, J 3,16 steht darin');
  const r2 = statusOf(a, 'c2').refs[0];
  eq([r2.fullText, r2.placeFound], [true, true], 'Lumen gentium: n. 12 steht im vollen Text');
  eq([statusOf(a, 'c3').quotes, statusOf(a, 'c1').quotes], [true, false], 'eigene Deutung mit Zitat in Anführungszeichen erkannt');
  eq([statusOf(a, 'p1').delivered, statusOf(a, 'p2').delivered], [false, true], 'Plan: Katechismus nicht geliefert, J 3,16 geliefert (gleiche Art, gleiche Quelle)');
  const src = P.sourceRefsOf(statusOf(a, 'c1'), look);
  eq(src.map((s) => [s.kind, s.workId, s.locator, s.hasFullText, s.place?.status, s.title]), [['work', bt.id, 'J 3,16', true, 'found', 'Biblia Tysiąclecia']], 'sourceRefsOf: Werk, Stelle, Teil des vollen Textes');
  eq(src[0].libraryId, 'bib', 'sourceRefsOf: die Bibliothek aus dem Verzeichnis');

  const [report] = C.checkWork({ model, look, knowledge });
  ok(find(report, 'passageForbidden', 'c3').length === 1 && find(report, 'passageForbidden', 'c3')[0].weight === 'must', 'eigene Deutung mit Zitat → passageForbidden (must)');
  ok(find(report, 'passageNotDelivered', 'p1').length === 1 && find(report, 'passageNotDelivered', 'p2').length === 0, 'Plan nicht geliefert nur für den Katechismus');
  ok(find(report, 'partNotEarlier', 'c4').length === 1, 'Erinnerung an das Ende — kein früherer Teil (partNotEarlier)');
  ok(find(report, 'entryNotIntroduced', 'c5').length === 1 && find(report, 'entryNotIntroduced', 'c6').length === 0, 'usprawiedliwienie nicht eingeführt; łaska im Wstęp eingeführt');
  ok(find(report, 'placeNotFound', 'c7').some((f) => f.message.includes('n. 99')), 'n. 99 steht nicht im Text von Lumen gentium');
  ok(find(report, 'sourceNoFullText', 'c7').length === 1 && find(report, 'sourceNoFullText', 'c1').length === 0, 'Katechismus ohne vollen Text (sourceNoFullText)');
  ok(find(report, 'sourceOutOfScope', 'c7').length === 1 && find(report, 'sourceOutOfScope', 'c1').length === 0, 'Katechismus steht nicht unter den Quellen des Werks');
  ok(find(report, 'passageMaxRefs', 'c7').length === 1, 'drei Verweise, höchstens zwei');
  ok(find(report, 'passageDetached').length === 0 && find(report, 'claimUnsupported').length === 0, 'nichts abgelöst, kein Urteil');
  ok(!report.findings.some((f) => f.passage !== undefined && f.node !== rozdz.id), 'Befunde der Abschnitte nur am Kapitel');
  ok(report.findings.every((f) => f.message !== '' && f.why !== '' && f.fix !== '' && !f.message.includes('work.check')), 'jeder Befund mit Meldung, Grund, Abhilfe (Polnisch)');
  /* Unmarkierter Text ist die Art für Unmarkiertes — keine Befunde dafür. */
  ok(!report.findings.some((f) => f.node === wstep.id && f.passage !== undefined), 'unmarkierter Text: keine Befunde');
  /* Die Sprache des Werks. */
  const de = C.checkWork({ model: M.readWork({ ...project, data: { ...project.data, lang: 'en' } }, look), look, knowledge })[0];
  ok(find(de, 'passageForbidden', 'c3')[0].message.includes('contains'), 'Befund in der Sprache des Werks (en)');
}

/* == 3. Urteile: bestätigt, nicht gestützt, überholt =================================================== */
{
  const p = rozdz.data.passages;
  const mark = (id, verdict, at = '2026-12-01T10:00:00Z') => {
    const one = p.find((x) => x.id === id);
    one.verdict = verdict; one.verdictAt = at; one.verdictNote = verdict === 'unsupported' ? 'n. 12 mówi o urzędzie prorockim, nie o sakramencie' : '';
    one.verdictSig = P.passageSig(M.readWork(project, look).nodes.get(rozdz.id).passages.find((x) => x.id === id));
  };
  mark('c1', 'confirmed');
  mark('c2', 'unsupported');
  let a = P.analysePassages(now(), look, knowledge);
  eq([statusOf(a, 'c1').check, statusOf(a, 'c2').check, statusOf(a, 'c3').check], ['confirmed', 'unsupported', 'open'], 'Urteile: bestätigt, nicht gestützt, offen');
  let [report] = C.checkWork({ model: now(), look, knowledge });
  ok(find(report, 'claimUnsupported', 'c2').length === 1 && find(report, 'claimUnsupported', 'c2')[0].weight === 'must', 'nicht gestützt → must');
  ok(find(report, 'claimUnsupported', 'c1').length === 0 && find(report, 'claimStale').length === 0, 'bestätigt → kein Befund');
  /* Die Übersicht. */
  const o = a.overview;
  eq(o.nodes.get(rozdz.id), { claims: 7, withSource: 3, confirmed: 1, unsupported: 1, contradicts: 0, check: 0, open: 5, stale: 0, proposals: 0, detached: 0 }, 'Übersicht: Zahlen des Kapitels (Plan zählt nicht als Aussage)');
  eq([o.total, o.levels.map((l) => l.depth), o.levels[0].counts], [o.nodes.get(rozdz.id), [0], o.total], 'Übersicht: Ganzes = Ebene 0 = Kapitel');
  eq(o.branches.get(wstep.id), P.NO_COUNTS, 'Übersicht: ein Zweig ohne Abschnitte');
  /* Der Autor ändert die Worte von c1 im Text — der alte Anker steht nicht mehr da: abgelöst. */
  t2.data.body = t2.data.body.replace('Syna swego Jednorodzonego dał', 'dał swego jedynego Syna');
  a = P.analysePassages(now(), look, knowledge);
  eq([statusOf(a, 'c1').anchoring, statusOf(a, 'c1').check], ['detached', 'confirmed'], 'bearbeitet: c1 abgelöst, behält sein Urteil');
  ok(a.overview.total.detached === 1, 'Übersicht zählt den abgelösten');
  [report] = C.checkWork({ model: now(), look, knowledge });
  ok(find(report, 'passageDetached', 'c1').length === 1, 'abgelöst → passageDetached');
  ok(find(report, 'passageNotDelivered', 'p2').length === 1, 'J 3,16 ist jetzt nicht mehr geliefert');
  /* … er verankert ihn neu auf den neuen Worten: das Urteil galt den alten — überholt. */
  p.find((x) => x.id === 'c1').at = 'Tak bowiem Bóg umiłował świat, że dał swego jedynego Syna.';
  a = P.analysePassages(now(), look, knowledge);
  eq([statusOf(a, 'c1').anchoring, statusOf(a, 'c1').check], ['ok', 'stale'], 'neu verankert: Urteil überholt');
  [report] = C.checkWork({ model: now(), look, knowledge });
  ok(find(report, 'claimStale', 'c1').length === 1 && find(report, 'claimStale', 'c1')[0].weight === 'should', 'überholt → claimStale (should)');
  /* Eine Bearbeitung ANDERSWO im Akapit lässt den Anker stehen (er sucht seine Worte). */
  t2.data.body = `Na początek. ${t2.data.body}`;
  a = P.analysePassages(now(), look, knowledge);
  eq([statusOf(a, 'c2').anchoring, statusOf(a, 'c3').anchoring, statusOf(a, 'c2').para], ['moved', 'ok', 0], 'Bearbeitung davor: die Anker folgen');
  mark('c1', 'confirmed');
}

/* == 4. Import „der KI": Vorschlag ja, Urteil nie ====================================================== */
{
  rozdz.data.review = 'accepted';
  const doc = { format: 'recreatio/scriptorium', version: 1, entries: [{
    kind: 'node', key: 'rozdz', data: { passages: [
      { id: 'c2', kind: 'zrodlo', at: 'kościół jest w  Chrystusie jakby "sakramentem".', refs: [{ to: 'source', target: '@lg', place: 'n. 12' }],
        verdict: 'confirmed', verdictSig: 'x', proposal: 'unsupported', proposalNote: 'LG 12 mówi o urzędzie prorockim; sakrament jest w LG 1.' },
      /* ohne Kennung, gleicher Wortlaut wie c3 — wird c3 */
      { kind: 'wlasne', at: 'Moim zdaniem … działaniu Kościoła.', proposal: 'check' },
      /* neu, steht nicht im Text */
      { kind: 'zrodlo', at: 'Zdanie, którego nie ma w tekście.', refs: [{ to: 'source', target: '@bt', place: 'J 3,17' }], verdict: 'confirmed' }
    ] }
  }] };
  const plan = planScriptoriumImport(doc, look);
  ok(!('error' in plan), 'Import: plant');
  const draft = plan.drafts.find((d) => d.id === rozdz.id);
  ok(draft !== undefined, 'Import: angenommener Knoten — Abschnitte dürfen sich ändern wie der Text');
  const got = draft.data.passages;
  const g2 = got.find((x) => x.id === 'c2');
  eq([g2.verdict, g2.verdictNote.startsWith('n. 12'), g2.verdictSig === rozdz.data.passages.find((x) => x.id === 'c2').verdictSig], ['unsupported', true, true], 'Import: das Urteil des Autors bleibt (das der KI übergangen)');
  eq([g2.proposal, typeof g2.proposalAt], ['unsupported', 'string'], 'Import: der Vorschlag der KI bleibt, mit Zeit');
  ok(got.find((x) => x.id === 'c3')?.proposal === 'check', 'Import: ohne Kennung nach gleichem Wortlaut zugeordnet (c3)');
  const fresh = got.find((x) => x.at === 'Zdanie, którego nie ma w tekście.');
  ok(fresh !== undefined && fresh.verdict === undefined && fresh.id !== '', 'Import: ein neuer Abschnitt bekommt eine Kennung, nie ein Urteil');
  eq(['c1', 'c4', 'c5', 'c6', 'c7', 'p1', 'p2'].every((id) => got.some((x) => x.id === id)), true, 'Import: nicht genannte Abschnitte bleiben');
  ok(plan.warnings.some((w) => w.includes('ocen') || w.includes('proposal')), `Import: Warnung „Urteil übergangen" (${plan.warnings.join(' | ')})`);
  ok(plan.warnings.some((w) => w.includes('Zdanie, którego nie ma')), 'Import: Warnung „steht nicht im Text"');
  ok(!plan.warnings.some((w) => w.includes('zaakceptowane')), 'Import: keine Schutzwarnung für passages am angenommenen Knoten');
  eq([draft.data.review, draft.data.readAt], ['accepted', undefined], 'Import: review/readAt nur vom Autor');
  /* Speichern (wie die App) und prüfen: der Vorschlag wartet auf den Autor. */
  rozdz.data = draft.data;
  let a = P.analysePassages(now(), look, knowledge);
  eq([statusOf(a, 'c2').check, statusOf(a, 'c2').proposalWaiting], ['unsupported', true], 'gespeichert: Urteil bleibt, Vorschlag wartet');
  let [report] = C.checkWork({ model: now(), look, knowledge });
  ok(find(report, 'claimProposal', 'c2').length === 1 && find(report, 'claimProposal', 'c2')[0].weight === 'info', 'Vorschlag → claimProposal (info)');
  ok(a.overview.total.proposals === 2, 'Übersicht zählt die wartenden Vorschläge');
  /* Der Autor vergleicht nebeneinander und bestätigt den Vorschlag (sein Urteil, nach dem Vorschlag). */
  const c2now = rozdz.data.passages.find((x) => x.id === 'c2');
  c2now.verdict = 'unsupported'; c2now.verdictAt = '2999-01-01T00:00:00Z'; c2now.verdictNote = 'potwierdzam';
  c2now.verdictSig = P.passageSig(now().nodes.get(rozdz.id).passages.find((x) => x.id === 'c2'));
  a = P.analysePassages(now(), look, knowledge);
  eq(statusOf(a, 'c2').proposalWaiting, false, 'nach dem Urteil wartet nichts mehr');
  /* Die KI importiert noch einmal dasselbe — das Urteil des Autors überlebt, der Vorschlag wartet nicht wieder. */
  const again = planScriptoriumImport(doc, look);
  const d2 = again.drafts.find((d) => d.id === rozdz.id);
  const after = (d2?.data ?? rozdz.data).passages.find((x) => x.id === 'c2');
  eq([after.verdict, after.verdictNote, after.verdictAt], ['unsupported', 'potwierdzam', '2999-01-01T00:00:00Z'], 'zweiter Import: das Urteil des Autors überlebt');
  if (d2 !== undefined) rozdz.data = d2.data;
  a = P.analysePassages(now(), look, knowledge);
  eq(statusOf(a, 'c2').proposalWaiting, false, 'zweiter Import: derselbe Vorschlag wartet nicht wieder');
  /* Löschen per Import: nur ohne Urteil. */
  const del = planScriptoriumImport({ format: 'recreatio/scriptorium', version: 1, entries: [{ kind: 'node', key: 'rozdz', data: { passages: [{ id: 'c2', remove: true }, { id: 'c5', remove: true }] } }] }, look);
  const dd = del.drafts.find((d) => d.id === rozdz.id).data.passages;
  eq([dd.some((x) => x.id === 'c2'), dd.some((x) => x.id === 'c5')], [true, false], 'Import löscht einen Abschnitt ohne Urteil, nie einen mit');
  ok(del.warnings.some((w) => w.includes('ocen')), 'Import: Warnung „hat Ihr Urteil, bleibt"');
  [report] = C.checkWork({ model: now(), look, knowledge });
  ok(find(report, 'passageDetached').some((f) => f.message.includes('Zdanie, którego nie ma')), 'der importierte, nicht verankerte Abschnitt ist abgelöst');
}

/* == 5. Entwurfsdruck: die Arten mit „im Entwurf" am Rand ============================================== */
{
  const draft = L.workToLatex(project, look, knowledge, { mode: 'draft' });
  const final = L.workToLatex(project, look, knowledge, { mode: 'final' });
  ok(draft.includes('\\textbf{Ź} Biblia Tysiąclecia, J 3,16'), 'Entwurf: Bibel am Rand mit Stelle');
  ok(draft.includes('Lumen gentium, n. 12 --- bez oparcia'), `Entwurf: Urteil des Autors am Rand (${draft.split(/\n/).filter((l) => l.includes('marginpar')).join(' / ')})`);
  ok(!draft.includes('\\textbf{W}'), 'Entwurf: eigene Deutung (nicht „im Entwurf") nicht am Rand');
  ok(!final.includes('\\textbf{Ź}') && final.includes('Tak bowiem Bóg umiłował świat'), 'Endfassung: sauber, Text unverändert');
}

await rm(workspace, { recursive: true, force: true });
console.log(`Abschnitte: ${checks} Prüfungen bestanden.`);
