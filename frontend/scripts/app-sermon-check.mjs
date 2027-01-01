/**
 * 2026-12-20 — KAZANIA, von der Aufnahme bis zum Besucher (scriptorium/sermons/), ohne Browser und ohne Dienst, an den vier Fällen
 * aus `sermon-cases.mjs` (erfundene Texte):
 *
 *   Erfassen        Dateien zu Zeilen (Nagranie + Transkript), Datum und Titel aus dem Namen, SRT → Absätze mit Zeit
 *   Liturgischer Tag   vom Datum, mit Namen je Sprache
 *   Importe         ohne Warnungen; alles Neue ist ein Vorschlag; ein zweiter Import verliert nichts Geprüftes
 *   Strukturen      „Tag 3 von 4", Gemeinsames einmal gelesen, Männer ausserhalb der Zählung, Plätze setzen
 *   Veröffentlichen ein Kazanie zuerst, der Rest später an derselben Struktur; nur Erlaubtes und Geprüftes geht hinaus; eine
 *                   private Quelle zeigt ihre Angabe, nie mehr
 *   Lektorium       Filter, Gruppen, die Reihenfolge der Abschnitte (§7)
 *   Arbeitsplatz    die fünf Ansichten zeichnen; die Anweisung für die KI; die Abschrift (get_sermons)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CASES, funeralSource, written } from './sermon-cases.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-sermon-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const S = `${app}scriptorium/sermons/`;
await writeFile(entry, `
export * as LD from '${S}litDay';
export * as LO from '${S}litDayOf';
export * as TR from '${S}transcript';
export * as SM from '${S}sermonModel';
export * as PR from '${S}proposals';
export * as PU from '${S}publish';
export * as RO from '${S}room';
export * as CA from '${S}capture';
export * as ST from '${S}structure';
export * as PT from '${S}prompt';
export * as SB from '${S}sermonBrief';
export { sermonExample } from '${S}formatExample';
export { SermonPage } from '${S}SermonPage';
export { CaptureMode } from '${S}CaptureMode';
export { DescribeMode } from '${S}DescribeMode';
export { OrganizeMode } from '${S}OrganizeMode';
export { PublishMode } from '${S}PublishMode';
export { planScriptoriumImport, scriptoriumDescription } from '${app}scriptorium/scriptoriumJson';
export { planLibraryImport } from '${app}library/libraryJson';
export { entryTitle, isWithheld } from '${app}library/libraryKinds';
export { renderToStaticMarkup } from 'react-dom/server';
export { createElement } from 'react';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const X = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
const { LD, LO, TR, SM, PR, PU, RO, CA, ST, PT, SB } = X;

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

/* -- Ein Speicher im Kopf ------------------------------------------------------------------------------ */
function storeOf(libraryId, outside = null) {
  const list = [];
  const backs = (id) => list.filter((e) => JSON.stringify(e.data).includes(id) && e.id !== id);
  const s = {
    libraryId, revision: 1, loaded: true, areaId: 'area', list,
    all: () => list, own: (id) => list.find((e) => e.id === id), ownByKey: (k) => list.find((e) => e.key === k),
    get: (id) => list.find((e) => e.id === id) ?? outside?.get(id), byKey: (k) => { const key = k.replace(/^@/, ''); return list.find((e) => e.key === key) ?? outside?.byKey(key); },
    ofKind: (k) => list.filter((e) => e.kind === k), backlinks: backs, title: (e) => X.entryTitle(e, s), subscribe: () => () => undefined, openFile: async () => null, texts: () => [],
    put: (inputs, remove = []) => {
      for (const id of remove) { const i = list.findIndex((e) => e.id === id); if (i >= 0) list.splice(i, 1); }
      for (const x of inputs) {
        const was = list.find((e) => e.id === x.id);
        const data = Object.fromEntries(Object.entries(x.data).filter(([, v]) => v !== undefined && v !== ''));
        if (was === undefined) list.push({ id: x.id ?? `n-${list.length}-${libraryId}`, kind: x.kind, ...(x.key === undefined ? {} : { key: x.key }), data, libraryId, updatedAt: '2026-12-01T10:00:00Z' });
        else list[list.indexOf(was)] = { ...was, data };
      }
      s.revision += 1;
      return s;
    }
  };
  return s;
}
const imported = (store, doc, what) => {
  const plan = X.planScriptoriumImport(doc, store);
  ok(!('error' in plan), `${what}: the document plans (${plan.error ?? ''})`);
  eq(plan.warnings, [], `${what}: no warnings`);
  store.put(plan.drafts);
  return plan;
};
const checkAll = (store) => store.put(store.list.filter((e) => PR.uncheckedCount(e.kind, e.data) > 0).map((e) => ({ id: e.id, kind: e.kind, data: { ...e.data, ...PR.checkedPatch(e.kind, e.data) } })));
const dayOf = (date) => LO.litDayOf(date);
const nameOf = () => null;
const publish = (store, target, wish) => {
  const pubs = PU.publicationsIn([target]);
  const plan = PU.planPublish(wish, store, pubs, dayOf, nameOf);
  target.put(plan.drafts.map((d) => ({ ...(d.id === null ? {} : { id: d.id }), kind: 'publication', data: PU.publicationData(d, d.files.map((f) => ({ from: f.file, file: f })), '2026-12-02T10:00:00Z') })), plan.remove);
  return plan;
};
const roomAt = (target, outside = null) => RO.roomOf([...PU.publicationsIn([target]).values()], outside);
const html = (element) => X.renderToStaticMarkup(element);
const page = (room, sermon) => html(X.createElement(X.SermonPage, { sermon, room, openFile: async () => null, ways: { open: () => undefined, filter: () => undefined, delivery: () => undefined }, prefix: 'x-' }));
const partsOf = (markup) => [...markup.matchAll(/data-sermon-part="([^"]+)"/g)].map((m) => m[1]);

try {
  /* == Die Fälle als Dateien ============================================================================ */
  for (const [name, doc] of Object.entries(CASES)) eq(await written(name), doc, `templates/sermons/${name}.json is what sermon-cases.mjs makes (run: node scripts/sermon-cases.mjs)`);

  /* == Erfassen ========================================================================================== */
  const f = (name, type = '') => ({ name, type, lastModified: Date.UTC(2026, 6, 5, 12) });
  const groups = CA.groupFiles([f('2026-08-02 XVIII niedziela.mp3'), f('2026-08-02 XVIII niedziela.srt'), f('REC_0231.m4a'), f('15.08.2026_Wniebowzięcie.m4a'), f('notes.pdf')]);
  eq(groups.map((g) => [g.date, g.sure, g.title, g.media.length, g.text !== null]), [['2026-07-05', false, '', 1, false], ['2026-08-02', true, 'XVIII niedziela', 1, true], ['2026-08-15', true, 'Wniebowzięcie', 1, false]], 'capture: a recording and its transcript are one row; date and title come from the name, else the date of the file (to be checked)');
  const srt = '1\n00:00:00,000 --> 00:00:04,000\nDrodzy bracia\n\n2\n00:00:50,000 --> 00:00:55,000\ni siostry.\n\n3\n00:01:40,500 --> 00:01:44,000\nDrugi akapit.';
  eq(TR.segmentsOf(TR.transcriptFrom(srt)).map((s) => s.at), [0, 100], 'capture: subtitles become paragraphs with times');
  eq(TR.transcriptFrom('Zwykły tekst\n\nbez czasów'), 'Zwykły tekst\n\nbez czasów', 'capture: ordinary text stays as it is');
  const made = CA.captureInputs({ title: 'T', date: '2026-08-02', kinds: ['sunday'], audience: [], occasion: '', place: '', litDay: '', litCycle: '', transcript: '', url: '', video: false, recordings: [{ label: '', file: { file: 'f1', type: 'f' } }] });
  eq(made.inputs.map((i) => i.kind), ['text', 'delivery'], 'capture: recording first — text and delivery in one save, no text to invent');

  /* == Liturgischer Tag ==================================================================================== */
  const sunday = LO.litDayOf('2026-08-02');
  eq([sunday.key, sunday.cycle], ['ordinary-18-7', 'A'], 'liturgy: 2 August 2026 is the 18th Sunday, year A');
  eq([LD.litDayName(sunday.key), LD.litDayName(sunday.key, '', 'en'), LD.litDayName(sunday.key, '', 'de')], ['XVIII Niedziela zwykła', '18th Sunday in Ordinary Time', '18. Sonntag im Jahreskreis'], 'liturgy: its name in three languages');
  eq(LO.litDayOf('2026-12-13').key, 'advent-3-7', 'liturgy: 13 December 2026 is the 3rd Sunday of Advent');
  ok(LD.litOrder('advent-1-7') < LD.litOrder('ordinary-18-7'), 'liturgy: the year begins with Advent');

  /* == 1. Niedziela: nur ein Nagranie ======================================================================== */
  const library = storeOf('LIB');
  const libPlan = X.planLibraryImport(funeralSource, library);
  library.put(libPlan.drafts);
  const mine = storeOf('MINE', library);
  const open = storeOf('OPEN');
  imported(mine, CASES.niedziela, 'Sunday');
  const text = mine.list.find((e) => e.kind === 'text');
  const said = mine.list.find((e) => e.kind === 'delivery');
  let s = SM.sermonOf(text, mine, dayOf);
  eq([s.litDay, s.litCycle, s.kinds, s.topics, s.audience], ['ordinary-18-7', 'A', ['sunday'], ['zaufanie'], ['adults']], 'Sunday: the day comes from the date, three tags');
  eq([text.data.plan, text.data.body], [undefined, undefined], 'Sunday: no plan and no text are needed');
  ok(PR.uncheckedOf('text', text.data).fields.includes('konspekt') && PR.uncheckedOf('delivery', said.data).items.length === 2, 'Sunday: everything an import brings waits for the author');
  ok(PU.missingIn(s, mine).includes('unchecked') && !PU.missingIn(s, mine).includes('readings'), 'Sunday: readings are recognized');
  eq(SM.correctionsOf(said.data).map((c) => TR.placeOf(c, TR.segmentsOf(said.data.transcript))), [1, 2], 'Sunday: each correction finds its paragraph');

  /* Ungeprüft geht nichts hinaus. */
  publish(mine, open, { publish: [text.id] });
  let room = roomAt(open);
  let markup = page(room, room.sermons[0]);
  ok(!markup.includes('pięć tysięcy') && !markup.includes('Pusty koszyk na pikniku\n') && !partsOf(markup).includes('corrections'), 'Sunday: unchecked corrections and Konspekt stay private');
  eq(PU.publishStates(mine, PU.publicationsIn([open]), dayOf, nameOf).get(text.id), 'public', 'Sunday: public and current');
  checkAll(mine);
  eq(PU.publishStates(mine, PU.publicationsIn([open]), dayOf, nameOf).get(text.id), 'changed', 'Sunday: checking the proposals makes it „changed since publishing"');
  publish(mine, open, { publish: [text.id] });
  eq(open.list.length, 1, 'Sunday: publishing again updates the same entry');
  room = roomAt(open);
  markup = page(room, room.sermons[0]);
  eq(partsOf(markup), ['recording', 'transcript', 'konspekt', 'corrections', 'materials'], 'Sunday: the visitor sees player and transcript, Konspekt, corrections, materials — in this order');
  ok(markup.includes('data-sermon-fix') && markup.includes('pięć tysięcy') && markup.includes('6:12') && markup.includes('Mapa Jeziora Galilejskiego'), 'Sunday: corrections stand in the transcript, with their time');

  /* Ein zweiter Import nimmt nichts Geprüftes weg. */
  const again = X.planScriptoriumImport({ format: 'recreatio/scriptorium', version: 1, entries: [{ id: said.id, kind: 'delivery', data: { corrections: [{ at: '9:30', quote: 'w rękach', was: 'x', right: 'y', kind: 'slip' }] } }] }, mine);
  const merged = again.drafts[0].data.corrections;
  eq(merged.map((c) => c.proposed ?? ''), ['', '', 'yes'], 'import: corrections it does not name stay, the new one is a proposal');
  mine.put(again.drafts);
  eq(PU.publishStates(mine, PU.publicationsIn([open]), dayOf, nameOf).get(text.id), 'public', 'import: an unchecked proposal does not change what is public');

  /* == 2. Rekolekcje ========================================================================================== */
  imported(mine, CASES.rekolekcje, 'retreat');
  checkAll(mine);
  const retreat = SM.structuresOf(mine).find((m) => m.project.key === 'rekolekcje-2026');
  /* a key with "/" is saved with "-" (`tidyKey`); an entry of a kind without keys keeps its name of the document only here */
  const by = (key) => mine.list.find((e) => e.key === key || e.key === key.replaceAll('/', '-'));
  const adults3 = SM.sermonOf(by('rekolekcje-2026/d3/adults/kazanie'), mine, dayOf);
  const at3 = SM.positionOf(adults3.places[0], mine);
  eq([at3.index, at3.count, at3.level], [3, 4, 'Dzień'], 'retreat: day 3 of 4 — the extra sermon does not count');
  eq([adults3.kinds, adults3.audience, adults3.topics], [['retreat'], ['adults'], ['powrót']], 'retreat: kind, audience and topic come from the structure');
  eq(SM.sharedAt(adults3.places[0], mine).map((x) => [x.kind, x.title]), [['project', 'Ty mnie znasz'], ['node', 'Przygarnięty']], 'retreat: shared by the whole and by the day');
  const men = SM.sermonOf(by('rekolekcje-2026/mezczyzni/kazanie'), mine, dayOf);
  eq([men.audience, SM.positionOf(men.places[0], mine), SM.sharedAt(men.places[0], mine).length], [['men'], null, 1], 'retreat: the men\'s sermon uses the shared part and has no counterpart and no number');
  ok(!JSON.stringify(adults3.text.data).includes('Cztery dni'), 'retreat: shared words are nowhere copied');

  /* Ein Kazanie der Erwachsenen zuerst. */
  publish(mine, open, { publish: [adults3.id] });
  room = roomAt(open);
  let r3 = room.sermons.find((x) => x.id === adults3.id);
  markup = page(room, r3);
  ok(markup.includes('Dzień 3 z 4') && markup.includes('Cztery dni o Bogu') && markup.includes('Dom, do którego można wrócić') && (markup.match(/data-sermon-shared/g) ?? []).length === 2, 'retreat: one published day is still „day 3 of 4" and shows both shared parts');
  eq(room.structures[0].nodes.size, 2, 'retreat: only the way to the published sermon is public');
  ok(!JSON.stringify(open.list).includes('Ojciec, który biegnie') && !JSON.stringify(open.list).includes('Łk 15,1-7'), 'retreat: what is not published yet is nowhere in the public Scriptorium');
  const textsOf = (m) => [...m.nodes.values()].flatMap((n) => (n.text === null ? [] : [n.text]));
  publish(mine, open, { publish: textsOf(retreat), structures: [retreat.project.id] });
  room = roomAt(open);
  eq([room.sermons.length, room.structures.length, open.list.filter((e) => e.data.of === 'project').length], [14, 1, 1], 'retreat: the rest joins the same structure');
  r3 = room.sermons.find((x) => x.id === adults3.id);
  const around = SM.aroundOf(r3.places[0], room.look, room.has);
  eq([around.previous.variant, around.next.variant, around.sameStep.map((n) => n.variant)], ['adults', 'adults', ['children', 'youth']], 'retreat: previous and next day for the same audience, the same day for the others');
  /* Gemeinsames geändert: überall geändert, ein Schritt bringt es hinaus. */
  const project = by('rekolekcje-2026');
  mine.put([{ id: project.id, kind: 'project', data: { ...project.data, intro: 'Zmienione raz.' } }]);
  const states = PU.publishStates(mine, PU.publicationsIn([open]), dayOf, nameOf);
  eq([states.get(project.id), states.get(adults3.id)], ['changed', 'public'], 'retreat: a changed shared part marks the structure, not every sermon');
  publish(mine, open, { publish: [], structures: [project.id] });
  room = roomAt(open);
  ok(page(room, room.sermons.find((x) => x.id === men.id)).includes('Zmienione raz.') && page(room, room.sermons.find((x) => x.id === adults3.id)).includes('Zmienione raz.'), 'retreat: … and reaches every sermon at once');
  publish(mine, open, { publish: [], withdraw: [men.id] });
  ok(!JSON.stringify(open.list).includes('Ojciec, który biegnie') && !JSON.stringify(open.list).includes('Kazanie dla mężczyzn'), 'retreat: a withdrawn sermon leaves the structure too');

  /* Anlegen und Setzen in der App. */
  const fresh = storeOf('NEW');
  const built = ST.structureInputs({ type: 'retreat', title: 'R', parts: 2, audiences: ['children', 'adults'], level: 'Dzień', dimension: 'Słuchacze' });
  fresh.put(built.inputs);
  fresh.put([{ id: 't1', kind: 'text', data: { title: 'A', kinds: ['retreat'] } }]);
  let model = SM.structuresOf(fresh)[0];
  eq(ST.slotsOf(model).length, 4, 'organize: 2 days × 2 audiences are 4 places');
  fresh.put(ST.placeInputs('t1', ST.slotsOf(model)[1], [model], fresh));
  model = SM.structuresOf(fresh)[0];
  fresh.put(ST.placeInputs('t1', ST.slotsOf(model)[3], [model], fresh));
  model = SM.structuresOf(fresh)[0];
  eq(ST.slotsOf(model).map((x) => x.node.text), [null, null, null, 't1'], 'organize: a sermon stands in one place of a structure; the old one is free again');
  fresh.put([...ST.addAudience(model, 'men', 'Słuchacze'), ...ST.addStep(model, 'Trzeci'), ST.addExtra(model, null, ['men'], 'Dla mężczyzn')]);
  model = SM.structuresOf(fresh)[0];
  eq([model.roots.length, model.roots[0].children.length], [4, 3], 'organize: an audience, a day and an extra sermon more');

  /* == 3. Roraty =============================================================================================== */
  imported(mine, CASES.roraty, 'Roraty');
  checkAll(mine);
  const roraty = SM.structuresOf(mine).find((m) => m.project.key === 'roraty-2026');
  const plan = publish(mine, open, { publish: textsOf(roraty), structures: [roraty.project.id] });
  eq(plan.drafts.length, 21, 'Roraty: 20 days and the structure in one step');
  room = roomAt(open);
  const day7 = room.sermons.find((x) => x.title === 'Mapa z dziurą');
  markup = page(room, day7);
  ok(markup.includes('Dzień 7 z 20') && markup.includes('Babcia Anna') && markup.includes('Cisza') && markup.includes('Śnieg'), 'Roraty: day 7 shows the shared characters, the day before and after');
  eq((JSON.stringify(open.list).match(/Dała mu lampę/g) ?? []).length, 1, 'Roraty: the characters are public once, not twenty times');

  /* == 4. Pogrzeb mit privater Quelle ============================================================================ */
  imported(mine, CASES.pogrzeb, 'funeral');
  checkAll(mine);
  const funeral = by('kazanie-pogrzeb-nadzieja');
  publish(mine, open, { publish: [funeral.id] });
  room = roomAt(open);
  markup = page(room, room.sermons.find((x) => x.id === funeral.id));
  ok(markup.includes('O nadziei (przykład)') && markup.includes('Przykładowy') && markup.includes('s. 23'), 'funeral: author, title and page of a source that is not public');
  ok(!JSON.stringify(open.list).includes('PRYWATNA NOTATKA') && !markup.includes('librarySource.openSource'), 'funeral: the source itself stays private');
  const cited = room.look.get(library.list.find((e) => e.kind === 'work').id);
  ok(X.isWithheld(cited) && X.isWithheld(room.look.get(library.list.find((e) => e.kind === 'person').id)), 'funeral: the visitor has the reference, not the entry');
  ok(!X.isWithheld(roomAt(open, library).look.get(cited.id)), 'funeral: a reader who may read the source gets it');
  const tagged = SM.sermonOf(funeral, mine, dayOf);
  eq([tagged.kinds, PU.missingIn(tagged, mine).includes('day')], [['funeral'], false], 'funeral: tagged; no liturgical day is asked for');

  /* == Das Lektorium ================================================================================================ */
  const none = RO.NO_FILTER;
  const count = (patch) => RO.filterSermons(room.sermons, { ...none, ...patch }).length;
  eq([count({ kind: 'roraty' }), count({ audience: 'adults' }), count({ bible: 'Mt 14' }), count({ day: 'ordinary-18-7', cycle: 'A' }), count({ series: project.id, audience: 'children' }), count({ topic: 'NADZIEJA' }), count({ query: 'pikniku' })], [20, 6, 1, 1, 4, 1, 1], 'room: kind, audience, Scripture, day and year, structure with audience, topic, words');
  for (const view of RO.ROOM_VIEWS) ok(RO.groupSermons(room.sermons, view, room.structures).reduce((n, g) => n + g.sermons.length, 0) >= room.sermons.length, `room: every sermon has its place in the view „${view}"`);
  const series = RO.groupSermons(room.sermons, 'series', room.structures);
  eq(series.at(-1).key, '', 'room: single sermons come after the structures');
  eq(RO.choicesFor(room.sermons, { ...none, kind: 'roraty' }, 'audience').map((c) => [c.value, c.count]), [['children', 20]], 'room: choices count what would be left');

  /* == Der Arbeitsplatz ============================================================================================== */
  { const d = mine.own(said.id); mine.put([{ id: d.id, kind: 'delivery', data: { ...d.data, corrections: d.data.corrections.map((c, i) => (i === 2 ? { ...c, proposed: 'yes' } : c)) } }]); }
  const sermons = SM.sermonsIn(mine, dayOf);
  const desk = {
    me: { ring: null }, store: mine, library: { libraryId: 'MINE', areaId: 'area', name: 'Moje', writes: true }, sermons, stations: [], blocks: [], texts: mine.all().filter((e) => e.kind === 'text'), byId: new Map(sermons.map((x) => [x.id, x])), structures: SM.structuresOf(mine), dayOf,
    topics: ['zaufanie'], places: ['Kościół'], lens: null, nameOf, targets: [{ libraryId: 'OPEN', name: 'Publiczne', areaRuleAt: '2026-01-01' }], target: { libraryId: 'OPEN', name: 'Publiczne', areaRuleAt: '2026-01-01' }, targetStore: open,
    setTarget: () => undefined, publications: PU.publicationsIn([open]), states: PU.publishStates(mine, PU.publicationsIn([open]), dayOf, nameOf), save: async () => true
  };
  const draw = (Mode, props) => html(X.createElement(Mode, { desk, ...props }));
  ok(draw(X.CaptureMode, {}).includes('data-sermon-files'), 'workspace: Record draws');
  const describe = draw(X.DescribeMode, { sermon: desk.byId.get(text.id), readOnly: false });
  ok(describe.includes('data-sermon-describe') && describe.includes('data-sermon-edit="corrections"') && describe.includes('data-sermon-proposal'), 'workspace: Describe draws, the proposal of the second import is marked');
  const organize = draw(X.OrganizeMode, { chosen: retreat.project.id });
  eq((organize.match(/data-sermon-node/g) ?? []).length, 17, 'workspace: Organize draws the retreat: 4 days, 12 places, one extra');
  const publishing = draw(X.PublishMode, { chosen: '' });
  ok(publishing.includes('13/') === false && publishing.includes('publiczne: 12 z 13') && publishing.includes('publiczne: 20 z 20'), 'workspace: Publish says how much of each structure is public');
  ok(draw(X.PublishMode, { chosen: men.id }).includes('data-sermon="'), 'workspace: the preview is the visitor\'s page');
  for (const [what, markupOf] of [['describe', describe], ['organize', organize], ['publish', publishing]]) ok(!/sermons\.[a-z]+\.[a-zA-Z]/.test(markupOf.replace(/data-[a-z-]+="[^"]*"/g, '')), `workspace: no missing words in ${what}`);

  const prompt = PT.sermonPrompt(SM.sermonOf(by('kazanie-pogrzeb-nadzieja'), mine, dayOf), null, { sermons, structures: SM.structuresOf(fresh), topics: ['zaufanie'], look: mine });
  ok(prompt.includes('WOLNE') && prompt.includes('zaufanie') && prompt.includes('"konspekt"') && prompt.includes('"plan"') && !prompt.includes('sermons.prompt'), 'prompt: free places, words in use, the shape of the answer, a plan when there was none');

  /* Das Beispiel der Beschreibung lässt sich importieren; die Anweisung steht im Format. */
  const sample = X.planScriptoriumImport(X.sermonExample(), storeOf('EX'));
  eq([sample.warnings, sample.drafts.length], [[], 7], 'format: the example of the description imports without a warning');
  ok(X.scriptoriumDescription().includes('get_sermons') && X.scriptoriumDescription().includes('"split": "audience"'), 'format: the description explains structures and proposals');
  const refused = X.planScriptoriumImport({ format: 'recreatio/scriptorium', version: 1, entries: [{ kind: 'publication', key: 'x', data: { title: 'X' } }] }, storeOf('EX'));
  ok('error' in refused || refused.drafts.length === 0, 'format: an import cannot publish');

  /* Die Abschrift für MCP. */
  const brief = SB.sermonBrief(mine, dayOf, nameOf);
  const b3 = brief.sermons.find((x) => x.id === adults3.id);
  eq([b3.in[0].position, b3.in[0].variant, b3.audience], ['Dzień 3/4', 'Dorośli', ['adults']], 'brief: a sermon with its place');
  const bRetreat = brief.structures.find((x) => x.id === project.id);
  eq([bRetreat.shared.length, bRetreat.places.length, bRetreat.shared[0].intro], [5, 13, 'Zmienione raz.'], 'brief: shared parts once, every place');
  ok(brief.sermons.find((x) => x.id === text.id).deliveries[0].unchecked.length === 1 && brief.vocabulary.topics.length > 3, 'brief: what waits for the author, the words in use');
  const openBrief = SB.sermonBrief(open, dayOf, nameOf);
  eq([openBrief.sermons.length, openBrief.published.length], [0, 36], 'brief: a public Scriptorium says what is published');
  eq(SB.sermonBrief(library, dayOf, nameOf), null, 'brief: no sermons, nothing to say');

  console.log(`${checks} checks on sermons (capture, proposals, structures, publishing, Lektorium, workspace, MCP brief)`);
} finally {
  await rm(workspace, { recursive: true, force: true });
}
