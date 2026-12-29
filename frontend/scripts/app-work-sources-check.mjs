/**
 * 2026-12-06 — ABSCHNITTE LESEN UND QUELLEN PRÜFEN, nachgemessen ohne Browser und ohne Dienst (documentation/WORK.md):
 *
 *   1. Ein Kapitel mit drei Arten von Abschnitten (aus einer Quelle, Erinnerung an Früheres, eigene Deutung) und einem
 *      geplanten: die Leseansicht zeichnet die Zeichen am Rand in der Farbe der Art (ohne Highlight API: der Balken),
 *      der Filter dämpft die anderen Akapity, der Schalter nimmt die Marken weg.
 *   2. Der Reiter Źródła: die Zahlen (eine Aussage „nicht gestützt", ein Vorschlag der KI), die Einheit nebeneinander
 *      (auch der geplante Abschnitt, der Vorschlag mit Grund und „Przyjmij"), die fehlenden Quellen.
 *   3. Die Quelle an ihrer Stelle: ein Zitat mit Wortlaut und Seite; ein Werk ohne vollen Text (mit dem Weg, ihn
 *      hinzuzufügen); ein Verweis, der nicht aufgeht.
 *   4. Die Arten in den Einstellungen; das Urteil des Autors (verdictSig), Übernehmen / Verwerfen eines Vorschlags,
 *      das Speichern nur von `passages` (unbekannte Felder bleiben), der Anker aus einer langen Auswahl, die Suche des
 *      Wortlauts im gezeichneten Text.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-work-sources-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * as M from '${app}scriptorium/work/workModel';
export * as K from '${app}scriptorium/work/workKnowledge';
export * as C from '${app}scriptorium/work/workChecks';
export * as P from '${app}scriptorium/work/workPassages';
export * as PP from '${app}scriptorium/work/PassagePanel';
export * as H from '${app}scriptorium/work/passageHighlight';
export { ReadView } from '${app}scriptorium/work/ReadView';
export { SourcesView, missingSources, unitOrder, isOpenClaim } from '${app}scriptorium/work/SourcesView';
export { SourcePane, resolveSource } from '${app}scriptorium/work/SourcePane';
export { PassageKindsPanel } from '${app}scriptorium/work/PassageKindsPanel';
export { textSig } from '${app}scriptorium/work/workProgress';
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
const { M, K, C, P, PP, H, ReadView, SourcesView, missingSources, unitOrder, isOpenClaim, SourcePane, resolveSource, PassageKindsPanel, textSig, renderToStaticMarkup, createElement } =
  await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };
const render = (C, props) => renderToStaticMarkup(createElement(C, props));

/* -- Eine Welt im Speicher ------------------------------------------------------------------------- */

let counter = 0;
const uuid = () => { counter += 1; return `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`; };
const entries = [];
const saved = [];
const add = (kind, data, key) => { const e = { id: uuid(), kind, data, libraryId: 'lib-1', ...(key === undefined ? {} : { key }) }; entries.push(e); return e; };
const look = {
  libraryId: 'lib-1',
  revision: 1,
  all: () => entries,
  get: (id) => entries.find((e) => e.id === id),
  byKey: (key) => entries.find((e) => e.key !== undefined && e.key.toLowerCase() === key.replace(/^@/, '').toLowerCase()),
  readable: () => entries,
  title: (e) => e.data.title ?? e.data.text ?? e.kind,
  search: () => [],
  save: async (input) => { saved.push(input); return input; }
};

/* Die Bibliothek: ein Werk mit Zitat (ohne vollen Text), ein Kirchendokument ohne Text. */
const ratzinger = add('work', { workType: 'book', title: 'Jezus z Nazaretu' }, 'ratzinger2007');
const quote = add('quote', { text: 'Modlitwa jest rozmową z Bogiem.', work: ratzinger.id, locator: 's. 168' }, 'ratzinger2007-1');
const kkk = add('work', { workType: 'document', title: 'Katechizm Kościoła Katolickiego' }, 'kkk');

const KINDS = [
  { key: 'source', name: 'Ze źródła', says: 'Co mówi źródło.', color: 'blue', mark: 'Ź', source: 'required', sourcePlace: 'yes', sourceFullText: 'yes', part: 'none', entry: 'optional' },
  { key: 'recall', name: 'Przypomnienie', says: 'Co już było.', color: 'green', mark: 'P', source: 'none', part: 'required', partEarlier: 'yes', entry: 'optional' },
  { key: 'own', name: 'Własna interpretacja', says: 'Moje rozumienie.', color: 'violet', mark: 'W', source: 'none', part: 'optional', entry: 'optional', forbid: 'quote' }
];
const project = add('project', { title: 'Modlitwa', lang: 'pl', projectType: 'book', passageKinds: KINDS, defaultKind: 'own',
  levels: [{ name: 'Rozdział' }] });
const t1 = add('text', { title: 'r1', project: project.id, body: 'Modlitwa zaczyna się od ciszy.\n\nCisza otwiera serce.' });
const n1 = add('node', { project: project.id, title: 'Cisza', order: 1, role: 'new', text: t1.id });
const t2 = add('text', { title: 'r2', project: project.id, body: [
  'Ratzinger pisze, że modlitwa jest rozmową z Bogiem. Dlatego zaczynamy od słuchania.',
  'Jak widzieliśmy wcześniej, cisza otwiera serce.',
  'Moim zdaniem modlitwa uczy wdzięczności.'
].join('\n\n') });
const p1 = { id: 'ps1', kind: 'source', at: 'modlitwa jest rozmową z Bogiem', refs: [{ to: 'source', target: '@ratzinger2007-1' }] };
const p1Sig = P.passageSig({ kind: 'source', at: p1.at, says: '', refs: [{ to: 'source', target: '@ratzinger2007-1', place: '' }] });
Object.assign(p1, { verdict: 'unsupported', verdictNote: 'Na s. 168 jest inaczej.', verdictAt: '2026-12-05T10:00:00Z', verdictSig: p1Sig });
const p2 = { id: 'ps2', kind: 'recall', at: 'Jak widzieliśmy wcześniej, cisza otwiera serce.', refs: [{ to: 'part', target: n1.id }] };
const p3 = { id: 'ps3', kind: 'own', at: 'modlitwa uczy wdzięczności', refs: [],
  proposal: 'confirmed', proposalNote: 'Wynika z całości rozdziału.', proposalAt: '2026-12-06T09:00:00Z', extra: 'zostaje' };
const p4 = { id: 'ps4', kind: 'source', plan: 'yes', says: 'Katechizm o modlitwie jako darze.', refs: [{ to: 'source', target: kkk.id, place: 'nr 2559' }] };
const n2 = add('node', { project: project.id, title: 'Rozmowa', order: 2, role: 'new', text: t2.id, passages: [p1, p2, p3, p4] });

const model = M.readWork(project, look);
const knowledge = K.knowledgeOf([]);
const [report] = C.checkWork({ model, look, knowledge, occurrences: [] });
const analysis = P.analysePassages(model, look, knowledge);
const work = { model, knowledge, report: () => report, reports: [report], paths: M.pathsOf(model), occurrences: [], rules: [], templates: new Map(), passages: analysis };
const ctx = { store: look, project, work, lens: null, path: '', setPath: () => undefined, href: (...x) => '#/' + x.join('/'), readOnly: false, setProject: () => undefined };

/* == 1. Lesen mit den Arten ====================================================================== */
{
  eq(model.passageKinds.map((k) => k.key), ['source', 'recall', 'own'], 'Arten: drei aus dem Projekt');
  const on2 = analysis.statuses.filter((s) => s.node === n2.id);
  eq(on2.filter((s) => s.para !== null).map((s) => [s.passage.id, s.para]).sort(), [['ps1', 0], ['ps2', 1], ['ps3', 2]], 'Lesen: drei Abschnitte in ihren Akapity verankert');
  const html = render(ReadView, { ctx, selected: n2.id });
  ok(html.includes('pk-mark pk-c-blue') && html.includes('pk-mark pk-c-green') && html.includes('pk-mark pk-c-violet'), 'Lesen: die Zeichen der drei Arten am Rand, je in ihrer Farbe');
  ok(html.includes('>Ź<') && html.includes('>P<') && html.includes('>W<'), 'Lesen: das Randzeichen jeder Art');
  ok(html.includes('pk-bar pk-bar-blue') && html.includes('pk-bar pk-bar-violet'), 'Lesen: ohne Highlight API der Balken am Rand');
  ok(!H.highlightSupported(), 'Lesen: in Node gibt es keine Highlight API');
  ok(html.includes('bez oparcia'), 'Lesen: der Zustand „nicht gestützt" am Zeichen');
  ok(html.includes('tylko: Ze źródła') && html.includes('wszystkie fragmenty'), 'Lesen: der Filter nennt die Arten');
  ok(html.includes('1 zaplanowany fragment:'), 'Lesen: der geplante Abschnitt am Kopf des Knotens');
  ok(html.includes('Oznacz jako przeczytane'), 'Lesen: „gelesen" je Einheit');
  ok(html.includes('data-para="0"') && html.includes('read-side'), 'Lesen: Akapity für den Beobachter, die Spalte daneben');
  ok(!html.includes('is-dimmed'), 'Lesen: ohne Filter nichts gedämpft');
  const only = render(ReadView, { ctx, selected: n2.id, filter: 'source' });
  eq((only.match(/read-row is-p is-dimmed/g) ?? []).length, 2, 'Filter „Ze źródła": die zwei anderen Akapity gedämpft');
  ok(only.includes('pk-mark pk-c-blue') && !only.includes('pk-mark pk-c-green'), 'Filter: nur die Zeichen der gewählten Art');
  const own = render(ReadView, { ctx, selected: n1.id, filter: 'own' });
  ok(!own.includes('is-dimmed'), 'Filter „eigene Deutung" = Art für Unmarkiertes: unmarkierte Akapity zählen dazu');
  /* Gelesen: die Fassung des Textes zählt. */
  const readNode = { ...n2, data: { ...n2.data, readAt: '2026-12-06T08:00:00Z', readSig: textSig(t2.data.body) } };
  const look2 = { ...look, get: (id) => (id === n2.id ? readNode : look.get(id)), all: () => entries.map((e) => (e.id === n2.id ? readNode : e)) };
  const model2 = M.readWork(project, look2);
  const html2 = render(ReadView, { ctx: { ...ctx, store: look2, work: { ...work, model: model2 } }, selected: n2.id });
  ok(html2.includes('przeczytane') && html2.includes('Przeczytane — cofnij'), 'Lesen: gelesen in dieser Fassung');
}

/* == 2. Der Reiter Źródła ======================================================================== */
{
  const c = analysis.overview.total;
  eq([c.claims, c.unsupported, c.proposals, c.withSource], [3, 1, 1, 1], 'Źródła: 3 Aussagen, 1 nicht gestützt, 1 Vorschlag, 1 mit Quelle');
  const order = unitOrder(analysis.byNode.get(n2.id));
  eq(order.map((s) => s.passage.id), ['ps1', 'ps2', 'ps3', 'ps4'], 'Źródła: Reihenfolge der Einheit (Text, dann Plan)');
  eq(order.filter(isOpenClaim).map((s) => s.passage.id), ['ps2', 'ps3'], 'Źródła: offen sind die ohne Urteil (der Vorschlag wartet)');
  const overview = render(SourcesView, { ctx, selected: null });
  ok(overview.includes('Źródła dzieła') && overview.includes('3 twierdzenia, 1 ze źródłem, 0 potwierdzonych.'), 'Źródła: Überblick mit den Zahlen');
  ok(overview.includes('Rozdział') && overview.includes('ws-bar'), 'Źródła: je Ebene, mit Balken');
  ok(overview.includes('#/zrodla/' + n2.id), 'Źródła: ein Klick öffnet die Einheit');
  ok(!overview.includes('#/zrodla/' + n1.id), 'Źródła: Einheiten ohne Aussagen nur auf Wunsch');
  const unit = render(SourcesView, { ctx, selected: n2.id });
  ok(unit.includes('id="ws-item-ps1"') && unit.includes('ws-state is-unsupported'), 'Einheit: die nicht gestützte Aussage');
  ok(unit.includes('AI proponuje:') && unit.includes('Wynika z całości rozdziału.') && unit.includes('Przyjmij') && unit.includes('Odrzuć'), 'Einheit: der Vorschlag der KI mit Grund, übernehmen / verwerfen');
  ok(unit.includes('ws-item pk-edge pk-c-blue is-plan') && unit.includes('zaplanowany'), 'Einheit: der geplante Abschnitt als „geplant"');
  ok(unit.includes('Modlitwa jest rozmową z Bogiem.') && unit.includes('Cytat, s. 168'), 'Einheit: daneben das Zitat mit Wortlaut und Seite');
  ok(unit.includes('Następne otwarte twierdzenie'), 'Einheit: „nächste offene Aussage"');
  ok(unit.includes('potwierdzone') && unit.includes('do sprawdzenia'), 'Einheit: die Knöpfe des Urteils');
  const missing = missingSources(analysis);
  eq(missing.noText.map((m) => [m.target, m.needed]).sort(), [[kkk.id, true], [ratzinger.id, true]].sort(), 'Fehlende Quellen: zwei Werke ohne vollen Text, ihre Art verlangt ihn');
  ok(unit.includes('Brakujące źródła') && unit.includes('Dodaj pełny tekst'), 'Fehlende Quellen: mit dem Weg, den Text hinzuzufügen');
}

/* == 3. Die Quelle an ihrer Stelle ================================================================= */
{
  const q = render(SourcePane, { look, target: '@ratzinger2007-1', place: '' });
  ok(q.includes('Modlitwa jest rozmową z Bogiem.') && q.includes('Cytat, s. 168') && q.includes('Jezus z Nazaretu'), 'Quelle: Zitat mit Wortlaut, Seite und Werk');
  eq(resolveSource(look, '@ratzinger2007-1', '').workId, ratzinger.id, 'Quelle: ein Zitat führt zu seinem Werk');
  const w = render(SourcePane, { look, target: kkk.id, place: 'nr 2559' });
  ok(w.includes('Katechizm Kościoła Katolickiego') && w.includes('nr 2559') && w.includes('Pełnego tekstu tego dzieła nie ma w części Bibliotheca'), 'Quelle: ohne vollen Text — Angabe mit Stelle und der Hinweis');
  ok(w.includes('Dodaj pełny tekst') && w.includes(`lib-1/${kkk.id}`), 'Quelle: der Weg, den Text hinzuzufügen (die Seite des Werks)');
  const x = render(SourcePane, { look, target: '@nieznane', place: 's. 3' });
  ok(x.includes('Tego źródła nie ma w części Bibliotheca') && x.includes('Dodaj je w części Bibliotheca') && x.includes('library/lib-1/zrodla'), 'Quelle: ein Verweis, der nicht aufgeht, und wo man ihn hinzufügt');
}

/* == 4. Arten, Urteil, Speichern ===================================================================== */
{
  const html = render(PassageKindsPanel, { ctx });
  eq((html.match(/<fieldset class="ws-kind"/g) ?? []).length, 3, 'Arten: drei bearbeitbar');
  ok(html.includes('Ze źródła') && html.includes('Przypomnienie') && html.includes('Własna interpretacja'), 'Arten: ihre Namen');
  ok(html.includes('pk-sample pk-sample-blue') && html.includes('pk-sample pk-sample-violet'), 'Arten: ein Beispiel jeder Farbe');
  ok(html.includes('Bez cudzysłowów') && html.includes('Bez cytowań [@…]') && html.includes('W wydruku roboczym'), 'Arten: Verbote und Entwurfsdruck als Schalter');
  ok(/<option value="own" selected="">Własna interpretacja<\/option>/.test(html), 'Arten: die Art für Unmarkiertes');

  const s1 = analysis.statuses.find((s) => s.passage.id === 'ps1');
  eq(s1.check, 'unsupported', 'Urteil: gilt, solange der Wortlaut gleich ist');
  const judged = PP.withVerdict(s1.passage, 'confirmed', ' passt ', new Date('2026-12-06T12:00:00Z'));
  eq([judged.verdict, judged.verdictNote, judged.verdictAt, judged.verdictSig], ['confirmed', 'passt', '2026-12-06T12:00:00.000Z', P.passageSig(s1.passage)], 'Urteil: mit Zeit und Gestalt');
  const s3 = analysis.statuses.find((s) => s.passage.id === 'ps3');
  const accepted = PP.acceptProposal(s3.passage, new Date('2026-12-06T12:00:00Z'));
  eq([accepted.verdict, accepted.verdictNote, accepted.proposal], ['confirmed', 'Wynika z całości rozdziału.', ''], 'Vorschlag übernommen: wird das Urteil des Autors');
  eq([PP.rejectProposal(s3.passage).proposal, PP.rejectProposal(s3.passage).verdict], ['', ''], 'Vorschlag verworfen: kein Urteil');
  ok(await PP.savePassage(ctx, n2.id, accepted, (k) => k), 'Speichern: gelingt');
  const last = saved[saved.length - 1];
  eq(Object.keys(last.data).sort(), Object.keys(n2.data).sort(), 'Speichern: nur das Feld passages ändert sich');
  const stored = last.data.passages.find((p) => p.id === 'ps3');
  eq([stored.verdict, stored.extra, stored.proposal], ['confirmed', 'zostaje', undefined], 'Speichern: Urteil da, unbekanntes Feld bleibt, Vorschlag weg');
  eq(last.data.passages.map((p) => p.id), ['ps1', 'ps2', 'ps3', 'ps4'], 'Speichern: die anderen Abschnitte bleiben');
  /* Ein neuer Abschnitt aus einer langen Auswahl: „Anfang … Ende". */
  const long = 'Raz dwa trzy cztery pięć sześć siedem osiem dziewięć dziesięć jedenaście dwanaście trzynaście czternaście piętnaście szesnaście siedemnaście osiemnaście dziewiętnaście dwadzieścia dwadzieścia jeden dwadzieścia dwa.';
  eq(PP.anchorFromSelection(long), 'Raz dwa trzy cztery pięć sześć … dziewiętnaście dwadzieścia dwadzieścia jeden dwadzieścia dwa.', 'Anker: lang als „Anfang … Ende"');
  eq(PP.anchorFromSelection('  krótko\n i  jasno '), 'krótko i jasno', 'Anker: kurz wie ausgewählt');
  /* Der Wortlaut im gezeichneten Text: Fussnotenzeichen und anderer Leerraum stören nicht. */
  eq(H.locateIn('Ratzinger pisze, że modlitwa jest rozmową z Bogiem¹. Dalej', 'Ratzinger pisze, że modlitwa jest rozmową z Bogiem.', 20, 50), [20, 50], 'Hervorheben: der Wortlaut gefunden, ohne Gross/klein');
  eq(H.locateIn('a b a b', 'x a b', 2, 5), [0, 3], 'Hervorheben: die nächste Fundstelle zur erwarteten');
}

await rm(workspace, { recursive: true, force: true });
console.log(`Abschnitte und Quellen: ${checks} Prüfungen bestanden.`);
