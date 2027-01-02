/**
 * 2026-10-28 — DIE FORMATE DER JSON-IMPORTE FÜR DEN MCP-SERVER (`backend/Api/Library/ImportFormats.json`).
 *
 * Ein Assistent, der Recreatio über MCP liest (AiMcp.cs), schreibt oft genau das, was danach importiert werden
 * soll: Einträge einer Bibliothek, ein Werk mit vollem Text, eine Baza wiedzy, eine Seite. Den Import macht der
 * Mensch in der App, mit Vorschau — der Dienst schreibt nichts. Damit der Assistent das Format nicht raten muss,
 * gibt `get_import_format` dieselben Beschreibungen heraus, die neben jedem Import stehen, erzeugt aus der App
 * selbst; dazu die Leitfäden für die KI und die fertigen Schemata (`templates/cogita/`).
 *
 * Nur, was ohne einen bestimmten Ort gilt. Was von einem Formular, einem Werk oder einem Text abhängt (die Liste
 * eines Formulars, der Text eines bestimmten Werks, Plan und Wygłoszenie eines Textes), steht unter `contextual`:
 * dort sagt die App die Beschreibung selbst, mit dem, was sie an der Stelle weiss.
 *
 *   node scripts/import-formats.mjs          schreibt die Datei neu
 *   node scripts/import-formats.mjs --check  sagt nur, ob sie stimmt (Exit 1, wenn nicht)
 */

import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sceneExampleCourse } from './scene-examples.mjs';

export const OUT = '../backend/Api/Library/ImportFormats.json';
const TEMPLATES = '../templates/cogita/';

/*
 * 2026-10-29 — DIE BEISPIELE für Beschreibungen, die in der App von ihrem Ort abhängen: ein Formular mit seinen
 * Fragen (die Liste der Zgłoszenia), ein Buch (seine Cytaty), ein Text (sein Plan). Fest — auch das Datum —, damit
 * die Datei bei jedem Lauf gleich ausfällt. Die App schreibt an der Stelle dieselbe Beschreibung mit dem echten.
 */
const SAMPLE_NOW = new Date('2026-11-02T12:00:00');
const sampleField = (fieldId, label, kind, options = []) => ({ fieldId, label, kind, options, help: null });
const SAMPLE_FORM = {
  formName: 'Zapisy na rekolekcje (przykład)',
  fields: [
    sampleField('f1', 'Imię', 'line'), sampleField('f2', 'Nazwisko', 'line'), sampleField('f3', 'Telefon', 'phone'),
    sampleField('f4', 'Data urodzenia', 'date'), sampleField('f5', 'Grupa', 'choice', ['młodzież', 'dorośli']), sampleField('f6', 'Zgoda na kontakt', 'checkbox')
  ],
  extensions: [{ moduleId: 'x1', name: 'Obecność', audience: 'office', repeat: 'week', fields: [sampleField('g1', 'Obecny', 'checkbox'), sampleField('g2', 'Uwagi', 'text')] }]
};
const SAMPLE_WORK = { id: 'work-1', key: 'ratzinger2007', kinds: ['work'], data: { title: 'Jezus z Nazaretu (przykład)' } };
const SAMPLE_TEXT = { id: 'text-1', kinds: ['text'], data: { title: 'Kazanie na XVII niedzielę (przykład)', body: '(Tu aplikacja wstawia treść tekstu, z którego ma powstać plan.)' } };

/** Die Beschreibungen, wie die App sie neben ihre Importe stellt. */
async function appTexts() {
  const out = await mkdtemp(join(tmpdir(), 'import-formats-'));
  try {
    const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
    const entry = join(out, 'entry.ts');
    await writeFile(entry, [
      `export { LITURGY_JSON } from '${app}library/liturgy/liturgyJson';`,
      `export { libraryDescription } from '${app}library/libraryJson';`,
      `export { workWithTextPrompt } from '${app}library/sourceImport';`,
      `export { sourceTextDescription } from '${app}library/sourceText';`,
      `export { courseDescription, formDescription } from '${app}cogita/json';`,
      `export { scriptoriumDescription } from '${app}scriptorium/scriptoriumJson';`,
      /* 2026-12-23 — the archive chapter (all kinds of texts, blocks, board, strands, omissions, stations, the ZIP package). */
      `export { archiveFormatGuide } from '${app}scriptorium/sermons/archiveFormat';`,
      /* 2026-12-25 — what belongs where, once in the code (`library/belongs.ts`): a format of its own, read by the MCP instructions. */
      `export { belongsTable } from '${app}library/belongs';`,
      /* 2026-12-25 (order „Circles", package 5) — a whole set of circles in one file. */
      `export { collectionSetDescription } from '${app}library/collectionSet';`,
      `export { knowledgeSectionDescription } from '${app}scriptorium/work/combinedImport';`,
      `export { pageDescription } from '${app}pages/pageJsonText';`,
      `export { areaDescription } from '${app}areas/areaJsonText';`,
      `export { describe } from '${app}core/jsonTree';`,
      `export { SCHEME_JSON, PLAN_JSON } from '${app}calendar/schemeJson';`,
      `export { registryDescription } from '${app}registry/postalJson';`,
      /* 2026-10-29 — was in der App von einem Formular, einem Buch, einem Text abhängt: mit einem Beispiel davon. */
      `export { moduleDescription } from '${app}pages/pageJsonText';`,
      `export { entriesDescription } from '${app}forms/entriesJson';`,
      `export { quotesDescription } from '${app}library/libraryQuotes';`,
      `export { rightsDescription } from '${app}library/rights/rightsJson';`,
      `export { planPrompt } from '${app}scriptorium/sermon';`,
      /* 2026-10-29 — JSON für jeden Teil: die Formate, die bis dahin fehlten. */
      `export { CONTACTS_JSON } from '${app}phone/contactsJson';`,
      `export { ROLES_JSON } from '${app}roles/rolesJson';`,
      `export { addressesDescription } from '${app}pages/addressesJson';`,
      `export { workspaceViewDescription } from '${app}workspace/viewJson';`,
      `export { personsDescription } from '${app}account/personsJson';`,
      `export { learnProgressDescription } from '${app}cogita/progressJson';`,
      `export { TASKS_JSON } from '${app}calendar/tasksJson';`,
      `export { BOOKINGS_JSON } from '${app}bookings/bookingsJson';`,
      `export { CHAT_JSON } from '${app}chat/chatJson';`,
      `export { LAMPS_JSON } from '${app}lamps/lampsJson';`,
      `export { CALENDAR_JSON } from '${app}calendar/calendarJson';`,
      `export { MASSES_JSON } from '${app}masses/massesJson';`,
      /* 0137 — Wspólnoty: der Baum der Einheiten mit Positionen, Personen und den fünf Schritten. */
      `export { communityDescription } from '${app}communities/communityJson';`,
      `export { EXAMPLES as COMMUNITY_EXAMPLES } from '${app}communities/communityExamples';`,
      /* 2026-12-11 (Schichten) — das vollständige Beispiel des Teils „Warstwy" als eigenes Format (example-layers). */
      `export { LAYERS_EXAMPLE } from '${app}cogita/layers/layersFormat';`,
      /* 2026-12-13 (Geschichten, P5) — das kurze Beispiel eines Odcinek auf einem Ablauf (example-story). */
      `export { STORY_EXAMPLE } from '${app}cogita/story/storyExample';`,
      /* 2026-12-13 (Arbeitsräume, P4) — das kurze Beispiel eines Arbeitsraums (example-workspace). */
      `export { WORKSPACE_EXAMPLE } from '${app}cogita/workspace/workspaceFormat';`,
      /* 2026-12-27 — the forms, connections and passage kinds inside guide-sermon and guide-boards. */
      `export { filledGuide } from '${app}cogita/boards/guideParts';`,
      /* 2026-12-29 — Orbis: the three documents of a world and what its guide takes from the app. */
      `export { orbisDescription } from '${app}orbis/import/tree';`,
      `export { orbisGuide } from '${app}orbis/import/guide';`
    ].join('\n'));
    await build({
      entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outdir: out, logLevel: 'error', jsx: 'automatic',
      /* 2026-11-22 — Gestalt braucht die Beschreibung nicht: jede .css ist leer, auch eine, die (noch) fehlt. */
      plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
      define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
    });
    globalThis.BroadcastChannel = undefined;
    const m = await import(pathToFileURL(join(out, 'entry.js')).href);
    return {
      liturgy: m.describe(m.LITURGY_JSON),
      library: m.libraryDescription(),
      where: m.belongsTable(),
      collectionSet: m.collectionSetDescription(),
      filledGuide: m.filledGuide,
      orbis: { world: m.orbisDescription('world'), region: m.orbisDescription('region'), tower: m.orbisDescription('tower'), filter: m.orbisDescription('filter'), story: m.orbisDescription('story') },
      orbisGuide: m.orbisGuide,
      workWithText: m.workWithTextPrompt(),
      sourceText: m.sourceTextDescription(),
      knowledge: m.courseDescription(),
      forms: m.formDescription(),
      /* 2026-12-06 (C49) — dazu der Abschnitt `knowledge`: ein Dokument für beide Teile eines Werks (`work/combinedImport.ts`). */
      /* 2026-12-23 — and the archive chapter, unless the app's own description already carries it. */
      scriptorium: `${m.scriptoriumDescription()}${m.scriptoriumDescription().includes(m.archiveFormatGuide()) ? '' : `

${m.archiveFormatGuide()}`}

${m.knowledgeSectionDescription()}`,
      page: m.pageDescription(),
      area: m.areaDescription(),
      scheme: m.describe(m.SCHEME_JSON),
      plan: m.describe(m.PLAN_JSON),
      registry: m.registryDescription(),
      form: m.moduleDescription('form'),
      entries: m.entriesDescription(SAMPLE_FORM, SAMPLE_NOW),
      quotes: m.quotesDescription(SAMPLE_WORK),
      textPlan: m.planPrompt(SAMPLE_TEXT),
      contacts: m.describe(m.CONTACTS_JSON),
      roles: m.describe(m.ROLES_JSON),
      addresses: m.addressesDescription(),
      workspaceView: m.workspaceViewDescription(),
      persons: m.personsDescription(),
      learnProgress: m.learnProgressDescription(),
      tasks: m.describe(m.TASKS_JSON),
      bookings: m.describe(m.BOOKINGS_JSON),
      chat: m.describe(m.CHAT_JSON),
      lamps: m.describe(m.LAMPS_JSON),
      rights: m.rightsDescription(),
      calendar: m.describe(m.CALENDAR_JSON),
      masses: m.describe(m.MASSES_JSON),
      community: m.communityDescription(),
      layersExample: `${JSON.stringify(m.LAYERS_EXAMPLE, null, 2)}\n`,
      storyExample: `${JSON.stringify(m.STORY_EXAMPLE, null, 2)}\n`,
      workspaceExample: `${JSON.stringify(m.WORKSPACE_EXAMPLE, null, 2)}\n`,
      communityExamples: m.COMMUNITY_EXAMPLES.map((e) => ({ key: e.key, label: e.label, text: `${JSON.stringify(e.doc(), null, 2)}\n` }))
    };
  } finally {
    await rm(out, { recursive: true, force: true });
  }
}

/**
 * IN TEILEN — die Seite allein sind über 250 000 Zeichen, und ein Werkzeug soll nicht mehr als ein paar tausend
 * Wörter auf einmal liefern. Geteilt wird an Überschriften (`#`…), ein zu grosser Abschnitt an Leerzeilen; das
 * Inhaltsverzeichnis (Überschriften bis `####`, die Arten der Module eingeschlossen) sagt, in welchem Teil was steht.
 */
export const PART_LIMIT = 24000;

const NL = '\n';

export function partsOf(text) {
  const lines = text.split('\r\n').join(NL).split(NL);
  const sections = [];
  let current = [];
  for (const line of lines) {
    if (/^#{1,4} /.test(line) && current.length > 0) { sections.push(current.join(NL)); current = []; }
    current.push(line);
  }
  if (current.length > 0) sections.push(current.join(NL));
  /*
   * Ein Abschnitt, der allein zu gross ist, an Leerzeilen — und ein Block ohne Leerzeile (die Animacja: über
   * 100 000 Zeichen Schlüssel) an Zeilen; jedes Stück danach sagt, wessen Fortsetzung es ist.
   */
  const byLines = (block, heading) => {
    const out = [];
    let chunk = '';
    for (const line of block.split(NL)) {
      const next = chunk === '' ? line : chunk + NL + line;
      if (next.length > PART_LIMIT && chunk !== '') { out.push(chunk); chunk = (heading === '' ? '' : `(ciąg dalszy: ${heading})${NL}`) + line; } else chunk = next;
    }
    if (chunk !== '') out.push(chunk);
    return out;
  };
  const pieces = [];
  for (const section of sections) {
    if (section.length <= PART_LIMIT) { pieces.push(section); continue; }
    const first = section.split(NL, 1)[0];
    const heading = /^#{1,4} /.test(first) ? first.replace(/^#+ /, '') : '';
    let chunk = '';
    for (const block of section.split(NL + NL).flatMap((one) => (one.length > PART_LIMIT ? byLines(one, heading) : [one]))) {
      const next = chunk === '' ? block : chunk + NL + NL + block;
      if (next.length > PART_LIMIT && chunk !== '') { pieces.push(chunk); chunk = block; } else chunk = next;
    }
    if (chunk !== '') pieces.push(chunk);
  }
  const parts = [];
  let part = '';
  for (const piece of pieces) {
    const next = part === '' ? piece : part + NL + NL + piece;
    if (next.length > PART_LIMIT && part !== '') { parts.push(part); part = piece; } else part = next;
  }
  if (part !== '') parts.push(part);
  const contents = [];
  parts.forEach((one, i) => {
    for (const line of one.split(NL)) {
      const m = /^(#{1,4}) (.+)$/.exec(line);
      if (m !== null) contents.push({ level: m[1].length, title: m[2].trim(), part: i + 1 });
    }
  });
  return { parts: parts.map((one) => one.trimEnd()), contents: parts.length > 1 ? contents : [] };
}

const IMPORT_NOTE = 'Import robi człowiek w aplikacji: wkleja albo wczytuje JSON, widzi listę zmian (z ostrzeżeniami) i dopiero wtedy zatwierdza. Niczego nie zapisuje się stąd. Zanim przekażesz dokument, sprawdź go narzędziem check_import (ten sam podgląd importu co w aplikacji, w usłudze: zmiany, usunięcia, wszystkie błędy i ostrzeżenia naraz).';

/** Die ganze Liste — in der Reihenfolge, in der sie der Assistent sieht. */
/*
 * 2026-12-06 (C49) — DIE VORLAGE EINES WERKS (`recreatio/work-template`, `scriptorium/work/workTemplate.ts` liest und prüft sie).
 * Die fertigen Vorlagen schreibt die App in `templates/scriptorium/<key>.json` (Polnisch); fehlt der Ordner noch, steht nur das Format da.
 */
const WORK_TEMPLATE_TEXT = [
  '# Szablon dzieła (recreatio/work-template, wersja 1)',
  '',
  'Początkowy kształt dzieła w Skryptorium: poziomy, role, pierwsze części, rodzaje fragmentów, reguły, szablony jednostek, druk i rodzaje wiedzy dzieła. Dzieło utworzone z szablonu dostaje to wszystko naraz — także swoją bazę wiedzy (Cogita, przeznaczenie „wiedza dzieła”, z rodzajami szablonu i tym Skryptorium jako źródłem). Szablon nie niesie treści.',
  '',
  '{ "format": "recreatio/work-template", "version": 1, "name": "…", "says": "co to za dzieło i jak się je buduje", "lang": "pl" | "de" | "en",',
  '  "projectType": "sermon" | "book" | …, "latexClass": "book" | "article" | "booklet" | "handout", "citationStyle": "notes" | "authorYear",',
  '  "levels": [ { "name": "Rozdział", "latex": "chapter" } ],            — nazwy poziomów od góry (latex: part, chapter, section, subsection, subsubsection, paragraph)',
  '  "roles": [ { "value": "thesis", "label": "Teza", "brings": "new" | "nothing" | "any" } ],   — własne role obok wbudowanych',
  '  "start": [ { "title": "Wejście", "role": "introduction", "minutes": 2, "words": 260 } ],    — pierwsze części najwyższego poziomu',
  '  "passageKinds": [ { "key": "source", "name": "Ze źródła", "says": "…", "color": "blue", "mark": "Q", "draft": "yes",',
  '                      "source": "required" | "optional" | "none", "sourcePlace": "yes", "sourceFullText": "yes",',
  '                      "part": "…", "partEarlier": "yes", "entry": "…", "entryEarlier": "yes", "maxRefs": 3, "forbid": "quote, cite" } ],',
  '  "defaultKind": "own",                                                 — rodzaj tekstu nieoznaczonego (klucz z passageKinds)',
  '  "rules": [ { "rule": "…", "why": "…", "weight": "must" | "should", "check": "…", "param": "…", "good": "…", "bad": "…" } ],',
  '  "unitTemplates": [ { "name": "Kazanie pięciominutowe", "parts": [ { "id": "wejscie", "title": "Wejście", "kind": "thought", "words": 120 } ], "targetWords": 650 } ],',
  '  "knowledge": { "name": "Wiedza dzieła", "kinds": [ … rodzaje w kształcie recreatio.cogita.schema (name, fields) … ], "purpose": "work" } }',
  '',
  '## Rodzaje fragmentów',
  'Rodzaje fragmentów są DANYMI dzieła: aplikacja nie zna z góry „źródła”, „przypomnienia” ani „własnej interpretacji”. Każdy rodzaj mówi, jakich odwołań wymaga (źródło z miejscem i z pełnym tekstem w Bibliotece, wcześniejsza część dzieła, wpis wiedzy wprowadzony wcześniej), ile odwołań wolno i czego nie wolno (cudzysłowu, cytowania [@…]). Kontrola dzieła sprawdza fragmenty według tych reguł.',
  '',
  '## Gdzie',
  'Skryptorium → nowe dzieło → szablon (gotowy w języku dzieła albo własny); własny szablon to wpis Skryptorium rodzaju „Szablon dzieła” (worktemplate), którego pole „doc” jest tym dokumentem; „Zapisz jako szablon” robi go z istniejącego dzieła (bez treści). Gotowe szablony: „example-work-<klucz>”.',
  ''
].join('\n');

/*
 * 2026-12-18 — THE FIVE KITS IN THE GUIDE come from the fixtures (scripts/fixtures/scenes/<kit>.json), never copied by hand:
 * the guide (grafiki-AI.md) writes `<!--scene:circuit/bridge-->` (a scene) or `<!--scene-question:circuit/0-->` (a question
 * with its task); here the placeholder becomes a fenced JSON block, printed compactly. `app-scene-guide-check.mjs` runs every
 * such block through the drawing and task checks.
 */
const SCENES = 'scripts/fixtures/scenes/';
function compactJson(v, indent = '') {
  const flat = JSON.stringify(v);
  if (flat === undefined || typeof v !== 'object' || v === null || flat.length + indent.length <= 118) return flat;
  const next = `${indent} `;
  if (Array.isArray(v)) return `[\n${v.map((x) => next + compactJson(x, next)).join(',\n')}\n${indent}]`;
  return `{\n${Object.entries(v).map(([k, x]) => `${next}${JSON.stringify(k)}: ${compactJson(x, next)}`).join(',\n')}\n${indent}}`;
}
async function expandScenes(text) {
  const kits = new Map();
  const kit = async (name) => {
    if (!kits.has(name)) kits.set(name, JSON.parse(await readFile(`${SCENES}${name}.json`, 'utf8')));
    return kits.get(name);
  };
  let out = text;
  for (const m of [...text.matchAll(/<!--(scene|scene-question):([a-z]+)\/([A-Za-z0-9_]+)-->/g)]) {
    const doc = await kit(m[2]);
    const value = m[1] === 'scene' ? doc.scenes?.[m[3]] : doc.questions?.[Number(m[3])];
    if (value === undefined) throw new Error(`a guide: ${m[0]} names nothing in ${m[2]}.json`);
    out = out.replace(m[0], `\`\`\`json ${m[1] === 'scene' ? 'scene' : 'question'}\n${compactJson(value)}\n\`\`\``);
  }
  return out;
}

export async function formats() {
  const t = await appTexts();
  const file = async (name) => (await readFile(`${TEMPLATES}${name}`, 'utf8')).replace(/\r\n/g, '\n');
  const schemeOf = async (name) => {
    const text = await file(name);
    const doc = JSON.parse(text);
    return { name: doc.name ?? name, text };
  };
  /* 2026-12-08 — der eine Leitfaden zum vollen Text (Struktur, Stellen, Seiten, EPUB/PDF, Prüfliste): an beide Formate des Textes angehängt und als eigenes Format. */
  const sourceGuide = (await readFile('../templates/library/tekst-zrodla-AI.md', 'utf8')).replace(/\r\n/g, '\n').trimEnd();
  const liturgyExample = await readFile('../templates/liturgy/complete-example.json', 'utf8');
  const collectionSetExample = (await readFile('../templates/library/collection-set-example.json', 'utf8')).replace(/\r\n/g, '\n');
  const liturgyWhere = 'Biblioteka → zbiór rodzaju Liturgia → zakładka „Import / eksport” → „JSON liturgii — eksport i import” (#/workspace/library/<id>/import); także przy każdym wpisie („Ten wpis jako JSON”). Bieżące dane zbioru dokładnie: get_liturgy_library.';
  const guides = await sermonGuides(t.filledGuide);
  const list = [
    { id: 'liturgy', group: 'Biblioteka — Liturgia', title: 'Liturgia — cały zbiór (dzieła, wydania, teksty, fragmenty, szablony, obchody, przypisania, reguły, profile)', what: 'Wszystkie dziewięć rodzajów wpisów Liturgii. Znane "id" zmienia w miejscu tylko podane pola (null czyści), nowe "id" dodaje, {"id", "remove": true} usuwa; wszystko sprawdzane razem i zapisywane naraz; nic poza tym nie jest usuwane.', where: liturgyWhere, text: t.liturgy },
    { id: 'example-liturgy', group: 'Biblioteka — Liturgia', title: 'Przykład całej biblioteki liturgicznej', what: 'Spójny, importowalny zbiór w formacie "liturgy": każdy rodzaj wpisu, wszystkie godziny i Msza, wspólny tekst z podziałem, antyfona, wydanie i profil. Teksty zmyślone.', where: liturgyWhere, text: liturgyExample },
    { id: 'library', group: 'Biblioteka', title: 'Biblioteka — wpisy (źródła, cytaty, osoby, muzyka)', what: 'Dzieła, cytaty, osoby, utwory i ich odwołania; nowe wpisy i zmiany istniejących.', where: 'Biblioteka → biblioteka → zakładka „Import / eksport” → „JSON biblioteki — eksport i import” (#/workspace/library/<id>/json); także pod każdą zakładką listy i przy każdym wpisie („Import / eksport JSON”).', text: t.library },
    { id: 'work-with-text', group: 'Biblioteka', title: 'Dzieło z pełnym tekstem', what: 'Nowe dzieło (książka, artykuł, rozdział) z autorami i CAŁYM tekstem podzielonym na części, z granicami stron. To polecenie aplikacja daje do skopiowania dla AI.', where: 'Biblioteka → biblioteka → zakładka „Źródła” → „Dzieło z tekstem (JSON)” → „Dzieło z pełnym tekstem — import JSON”.', text: `${t.workWithText}\n\n${sourceGuide}` },
    { id: 'source-text', group: 'Biblioteka', title: 'Tekst źródła — do istniejącego dzieła', what: 'Pełny tekst (albo kolejne części) dzieła, które już jest w Bibliotece: części, bloki, miejsca, strony, przypisy.', where: 'Biblioteka → biblioteka → „Źródła” → dzieło → ramka „Tekst źródła” → „Dodaj tekst (JSON)” albo „Dodaj lub zmień części (JSON)”. Aplikacja dopisuje tam klucz dzieła i jego sposób liczenia miejsc.', text: `${t.sourceText}\n\n${sourceGuide}` },
    { id: 'knowledge-base', group: 'Cogita', title: 'Baza wiedzy (Cogita) — rodzaje, wpisy, pytania, powtórki', what: 'Cała baza wiedzy albo jej część: rodzaje wpisów (schemat), wpisy, pytania, szablony kart, powtórki, ścieżki, widoki, ustawienia. Ten sam dokument może też zmieniać wpisy po identyfikatorze (tylko wymienione pola) i usuwać je ("remove": true) — podgląd wymienia każde usunięcie, wszystko w jednym zapisie.', where: 'Baza wiedzy → „Tworzenie” → „Import” (#/workspace/knowledge/<id>/json); sam schemat także w „Schematy → Rodzaje wpisów → Schemat jako JSON”.', text: t.knowledge },
    { id: 'knowledge-forms', group: 'Cogita', title: 'Formularze dodawania (Cogita)', what: 'Sposoby dodawania wpisów do bazy wiedzy: pola, wiersze, wartości wybierane raz dla wielu wierszy.', where: 'Baza wiedzy → „Tworzenie” → „Ustawienia” → „Sposoby dodawania” → „Formularz” → „Z JSON (wklej)…”, albo formularz → „Formularz jako JSON”.', text: t.forms },
    { id: 'scriptorium', group: 'Skryptorium', title: 'Skryptorium — własne teksty, wygłoszenia, projekty', what: 'Teksty (np. kazania z planem), ich wygłoszenia, projekty i rodzaje tekstów.', where: 'Skryptorium → skryptorium → zakładka „Import / eksport” → „JSON skryptorium — eksport i import” (#/workspace/scriptorium/<id>/json); także przy każdym wpisie.', text: t.scriptorium },
    { id: 'collection-set', group: 'Biblioteka', title: 'Zestaw zbiorów — kręgi publiczne i prywatne w jednym pliku', what: 'Kilka kręgów (np. wszyscy ← uczestnicy ← animatorzy), każdy z częściami Biblioteki, Skryptorium, Liturgii albo bazy wiedzy w ich własnych formatach; węższe kręgi uzupełniają rzeczy szerszych wpisami "addition". Plik nie nazywa obszarów: osoba przypisuje kręgi w aplikacji.', where: 'Biblioteka albo Skryptorium → zbiór → Ustawienia → „Importuj zestaw zbiorów” (JSON albo ZIP).', text: t.collectionSet },
    /* 2026-12-27 (order „Boards, and a sermon that walks through them”) */
    { id: 'example-sermon-boards', group: 'Skryptorium', title: 'Przykład: dwa kazania i ich tablice', what: 'Zmyślony, kompletny dokument w formacie „collection-set”: myśli, zagadnienia i tablice bazy wiedzy, dwa kazania z dokładnym czasem, fragmentami, miejscem do posłuchania i przesłyszanym słowem.', where: 'Jak „collection-set”; plik templates/sermons/przyklad-tablice.json.', text: (await readFile('../templates/sermons/przyklad-tablice.json', 'utf8')).replace(/\r\n/g, '\n'), whole: true },
    { id: 'example-collection-set', group: 'Biblioteka', title: 'Przykład zestawu z czterema kręgami', what: 'Zmyślona grupa: publiczne spotkanie z otwartym miejscem, ulotka dla uczestników, plan animatorów, uwaga kapłanów — jeden oryginał i trzy uzupełnienia.', where: 'Jak "collection-set".', text: collectionSetExample },
    { id: 'page', group: 'Strony', title: 'Strona (JSON strony)', what: 'Strona publiczna albo z dostępem: moduły w siatce, slajdy albo prezentacja, menu, wygląd, logika.', where: 'Strony → strona → „Edytuj” → „JSON strony — eksport i import” (#/workspace/pages/<ścieżka>).', text: t.page },
    { id: 'community', group: 'Obszary', title: 'Wspólnota — drzewo jednostek z pozycjami, osobami i ustawieniami (grupa, szkoła z klasami, Domowy Kościół, oaza, turnus, chór, grupa nauki)', what: 'Cała wspólnota naraz: jednostki (obszary pod obszarami), plany budowy podobnych jednostek, pozycje z prawami (prowadzenie, towarzyszenie, współpraca, członkostwo, uczestnictwo), osoby z miejscami (każda dostaje jeden osobisty link z wszystkimi swoimi rolami), ustawienia pięciu kroków (życie, podział, kto co robi, dołączanie, narzędzia i widoczność, strona publiczna). Ten sam dokument zmienia później to samo po kluczach: przeniesienia, nowe osoby, nowa obsada, „remove”.', where: 'Wspólnoty (#/workspace/wspolnoty) → „Nowa wspólnota z JSON”; istniejąca — wspólnota → zakładka „JSON” (#/workspace/wspolnoty/<id>/json). Przewodnik: „guide-community”, przykłady: „example-community-…”.', text: t.community },
    { id: 'area', group: 'Obszary', title: 'Obszar z rodzajem (wydarzenie, grupa, parafia, kurs, szkoła, klasa)', what: 'Wizytówka i narzędzia obszaru danego rodzaju, razem ze stronami.', where: 'Obszary → obszar → zakładka jego rodzaju („Wydarzenie”, „Grupa”, „Parafia / organizacja”, „Kurs”, „Szkoła”, „Klasa”) → „Import i eksport (JSON dla AI)” (#/workspace/areas/<id>/profil).', text: t.area },
    { id: 'calendar', group: 'Kalendarz', title: 'Terminy jednego kalendarza (pojedyncze, powtarzane, program, wartości schematu, dni serii)', what: 'Terminy kalendarza w wybranym okresie: tytuł, czas, powtarzanie (np. tygodniowy plan lekcji), miejsce, notatki, program (punkty), schemat i jego wartości, dni serii (odwołane, przesunięte, wartości dnia). Z "id" zmienia w miejscu, bez "id" dodaje; usuwa tylko z "remove": true. Intencje mszy — w formacie „masses”.', where: 'Kalendarz → „Kalendarze” → „Ustawienia” kalendarza → „Terminy jako JSON” → „JSON terminów — eksport i import” (czytający: „Kalendarze” → „Eksport JSON”).', text: t.calendar },
    { id: 'calendar-scheme', group: 'Kalendarz', title: 'Schemat terminów kalendarza', what: 'Pola, które mają terminy danego rodzaju (np. msza: intencja, celebrans), z regułami.', where: 'Kalendarz → „Kalendarze” → „Ustawienia” kalendarza → „Schematy terminów” → schemat → „JSON schematu — eksport i import”.', text: t.scheme },
    { id: 'calendar-plan', group: 'Kalendarz', title: 'Plan kalendarza', what: 'Plan, który rozkłada terminy (np. tygodniowy porządek mszy) z przepływem reguł.', where: 'Kalendarz → „Kalendarze” → „Ustawienia” kalendarza → „Plany” → plan → „JSON planu — eksport i import”.', text: t.plan },
    { id: 'tasks', group: 'Kalendarz', title: 'Zadania (okno czasu, odstęp po wykonaniu, okres; przypomnienia)', what: 'Zadania „Tylko ja” i grup: rodzaj, czas, powtarzanie, przypomnienia, notatka. Z "id" zmienia w miejscu, bez "id" dodaje, "remove": true archiwizuje; wykonań nie rusza.', where: 'Kalendarz → zakładka „Zadania” → „⋯” (Więcej: Zadania) → „Import i eksport (JSON)” (#/workspace/tasks).', text: t.tasks },
    { id: 'masses', group: 'Parafia', title: 'Msze, nabożeństwa i intencje (księga intencji)', what: 'Msze (pojedyncze i serie) z odprawiającymi i ich intencje na każdy dzień — np. przepisana księga intencji na miesiąc. Podgląd mówi, która msza dostaje którą intencję, i ostrzega o konfliktach; niczego nie usuwa (wycofanie to "status": "cancelled").', where: 'Msze i nabożeństwa → „Więcej” → „Import i eksport (JSON)” (#/workspace/masses).', text: t.masses },
    { id: 'bookings', group: 'Parafia', title: 'Rezerwacje — zasoby, ich zasady i terminy do wzięcia', what: 'Zasoby (osoba, pomieszczenie, dom, miejsce) z zasadami i terminami w ich kalendarzu. Rezerwacje ludzi są w eksporcie tylko do wglądu i nigdy nie są importowane; podgląd ostrzega o kolizjach z nimi.', where: 'Rezerwacje → „Więcej” → „Import i eksport (JSON)” (#/workspace/bookings); przy zasobie — tylko ten zasób.', text: t.bookings },
    { id: 'registry', group: 'Parafia', title: 'Kartoteka (adresy, domy, kolęda)', what: 'Adresy i miejsca kartoteki obszaru (dane domów są zapieczętowane w przeglądarce).', where: 'Kartoteka i kolęda → „Kartoteka obszaru” → zakładka „Import i JSON” → „Kartoteka jako JSON”.', text: t.registry },
    /* 2026-10-29 — was in der App an einem bestimmten Formular, Buch oder Text hängt: hier mit einem Beispiel davon. */
    { id: 'form', group: 'Formularze', title: 'Formularz (moduł „form”) — pytania, potrzeby, rozszerzenia, role', what: 'Jeden formularz: pytania i ich rodzaje, zgody, potrzeby, logika, rozszerzenia (np. obecność), grupy, role osób. Ten sam format stoi w „page” jako moduł; tu osobno.', where: 'Moduły → formularz → „JSON modułu — eksport i import”; na stronie: Strony → strona → moduł → „JSON tego modułu”; nowe formularze także w „page” i „area”.', text: t.form },
    { id: 'form-entries', group: 'Formularze', title: 'Lista osób formularza (zgłoszenia) — na przykładzie', what: 'Osoby zapisane w formularzu i wpisy koordynatora w rozszerzeniach (np. obecność co tydzień). Klucze odpowiedzi to pytania TEGO formularza — w aplikacji opis podaje je dla wybranego formularza; tu przykład z sześcioma pytaniami.', where: 'Formularze → formularz → zakładka „Zgłoszenia” → „JSON listy — eksport i import” (#/workspace/forms/<id>).', text: t.entries },
    { id: 'quotes', group: 'Biblioteka', title: 'Cytaty jednej książki — na przykładzie', what: 'Cytaty z książki (np. przepisane ze zdjęć stron): tekst, strona, co sprawdzić. W aplikacji opis podaje tytuł i klucz wybranej książki; tu przykład.', where: 'Biblioteka → książka (dzieło) → „Cytaty z tej książki” → „Import cytatów z JSON…”.', text: t.quotes },
    { id: 'rights', group: 'Biblioteka', title: 'Prawa źródeł biblioteki', what: 'Co wiadomo o prawach do źródeł: wolne, własne, licencja, zgoda, do sprawdzenia, chronione, z powodem. Import jest tylko propozycją na liście; człowiek ją potwierdza.', where: 'Biblioteka → otwarta biblioteka → „Prawa” → „Dodaj tabelę (csv) lub JSON” (na razie tylko, gdy włączona jest próba „Źródła”).', text: t.rights },
    { id: 'contacts', group: 'Kontakty i konto', title: 'Kontakty (książka adresowa)', what: 'Kontakty: podpis, imię i nazwisko, firma, numery, adresy e-mail, grupy, data urodzenia, notatka. Z "id" zmienia w miejscu, bez "id" uzupełnia pasujący kontakt albo dodaje; nic nie usuwa.', where: 'Kontakty → „Więcej” → „Import i eksport (JSON)” (#/workspace/contacts); vCard zostaje dla telefonów i Google.', text: t.contacts },
    { id: 'roles', group: 'Kontakty i konto', title: 'Role konta (osoby, role, grupy, kto kogo trzyma)', what: 'Struktura ról konta: nowe role i grupy pod wskazanymi posiadaczami, zmiany nazw i rodzaju, nowe przynależności, które konto może nadać. Nigdy nie usuwa, nie tworzy osób ani kont.', where: 'Role → „Więcej” → „Import i eksport (JSON)” (#/workspace/roles).', text: t.roles },
    { id: 'chat', group: 'Rozmowy', title: 'Rozmowa (wiadomości, wątki)', what: 'Eksport rozmowy: wiadomości z autorami, wątki, odpowiedzi, załączniki (tylko nazwy). Import nigdy nie pisze w czyimś imieniu ani wstecz: nowe wątki, nowe wiadomości od importującego (oznaczone „Z importu”), przeniesienia do wątków, przypięcia.', where: 'Rozmowy → rozmowa → „⋮” (Więcej opcji rozmowy) → „Rozmowa jako JSON” (#/workspace/chat/<id>).', text: t.chat },
    { id: 'lamps', group: 'Lampy', title: 'Lampy BLE — urządzenia, sygnały, timery', what: 'Urządzenia Bluetooth LE z sygnałami, timery i tempo przycisków — kopia, przeniesienie na inne konto, timery przygotowane przez AI. Usuwa tylko z "remove": true.', where: 'Lampy → „⋯” (Więcej: lampy) → „Import i eksport (JSON)” (#/workspace/lamps).', text: t.lamps },
    { id: 'persons', group: 'Kontakty i konto', title: 'Moje dane (osoby konta)', what: 'Dane własnych osób konta: imię, nazwisko, telefon, data urodzenia, adres, e-mail, pseudonim. Zmienia tylko osoby tego konta, po "id"; pustą wartością nic nie usuwa (usunięcie cofa też udostępnienia).', where: 'Konto → „Moje dane” → „Moje dane jako JSON” (#/workspace/account).', text: t.persons },
    { id: 'workspace-view', group: 'Kontakty i konto', title: 'Powiadomienia: „Czeka na Ciebie” (kolejność i włączone rodzaje)', what: 'Które rodzaje spraw stoją w „Czeka na Ciebie” i w jakiej kolejności. Układ Teraz i obszarów jest stały — tego format nie zmienia.', where: 'Konto → „Powiadomienia” (#/workspace/account/widok) → „Powiadomienia jako JSON”.', text: t.workspaceView },
    { id: 'addresses', group: 'Strony', title: 'Adresy i domeny (aliasy, własne domeny)', what: 'Aliasy pod adresami, które konto prowadzi, i własne domeny przypięte do stron. DNS, hosting i lista źródeł usługi są poza aplikacją — podgląd mówi, co jeszcze zrobić.', where: 'Ustawienia → „Adresy i domeny” → „Import i eksport (JSON)” (#/workspace/addresses).', text: t.addresses },
    { id: 'learn-progress', group: 'Cogita', title: 'Moje postępy w bazie wiedzy (odpowiedzi)', what: 'Własne odpowiedzi w jednej bazie wiedzy — do zachowania, przeniesienia albo analizy. Import tylko do własnych postępów, jako nowa zapieczętowana paczka; istniejące odpowiedzi są pomijane.', where: 'Baza wiedzy → „Nauka” → „Moje postępy” → „Moje postępy jako JSON” (#/workspace/learn/<baza>/postepy/ja).', text: t.learnProgress },
    { id: 'text-plan', group: 'Skryptorium', title: 'Plan tekstu z jego treści — na przykładzie', what: 'Plan kazania albo innego tekstu Skryptorium: główne myśli po kolei, pod nimi cytaty, przykłady, pytania. W aplikacji polecenie zawiera treść tego tekstu; tu z miejscem na nią.', where: 'Skryptorium → tekst → „Plan z treści — przez AI we własnym czacie”.', text: t.textPlan },
    /* 2026-11-22 — WAS EINE GUTE WELT IST (Eigentümer, Teil 1 seines Dokuments, englisch): zuerst lesen, vor jedem Bauen oder Verbessern einer Welt. */
    { id: 'guide-good-world', group: 'Przewodniki dla AI', title: 'Przewodnik: dobry świat wiedzy — przeczytaj najpierw (po angielsku)', what: 'Co to jest dobry świat wiedzy i jak go budować — czytaj przed każdą budową. Najpierw zapytaj właściciela (dla kogo, w jakiej sytuacji, po co, co ma być umiane dokładnie) i zapisz odpowiedzi w settings.audience; potem pilot kilku wież. Cztery struktury: WIEŻE (jeden mały kawałek wiedzy, mierzony czasem: ok. 4–6 minut z "time" i "difficulty" pytań, nie ich liczbą; zdobywana na arenie albo sama z siebie), ŚCIEŻKI ("use": "self": spokojne wyjaśnienie do jednej wieży, wybory w środku, pomoc po każdym błędzie), LABORATORIA (problem przez kilka wież, na jednym stole) i OPOWIEŚCI (przez wiele wież; lekcja to opowieść grana z nauczycielem, "use": "lesson"). Jedna miara: znajomość grup pytań; strażnicy wiedzy, koło wiedzy, arena, stopnie, powtórki. §1.0b mówi, co już nie obowiązuje, §1.15 — co aplikacja jeszcze czyta, ale czego się nie buduje. Proces (check_import, get_world_checks, get_feedback), lista kontrolna i stan obecnych światów. Pierwszeństwo: polecenia właściciela, potem ten przewodnik; dokładną składnię dają przewodniki formatów.', where: 'Plik templates/cogita/dobry-swiat-AI.md; dotyczy importów „knowledge-base” i „page”.', text: await file('dobry-swiat-AI.md') },
    { id: 'guide-where', group: 'Przewodniki dla AI', title: 'Co gdzie należy — Recreatio, Skryptorium, półka, Biblioteka, Liturgia, Cogita', what: 'Jedna tabela z kodu aplikacji (library/belongs.ts): gdzie stoi każda rzecz i jak — notatki o ludziach, szkice i nowe wersje, gotowe teksty, wydania dla innych, śpiewniki jako wybór, modlitwy i ich wersje w Liturgii, muzyka, wiedza. Przeczytaj przed każdym importem.', where: 'Tabela stoi też na końcu formatów „library” i „scriptorium”.', text: t.where },
    /* 2026-12-11 — DIE SCHICHTEN (Basis, Erzählung, Klasse, Arbeitsblätter; englisch): was sie sind, das Wissensmodell, wann welche, wie man eine Welt überführt. */
    { id: 'guide-layers', group: 'Przewodniki dla AI', title: 'Przewodnik: warstwy — podstawa, opowieści (odcinki, lekcje), laboratoria; przenoszenie istniejącego świata (po angielsku)', what: 'Jeden rdzeń świata (wieże i grupy pytań), kilka dróg przez niego: warstwa podstawowa (dotychczasowy świat — zawsze pomaga po błędzie), odcinki (słuchowiska, filmy, opowieści ze slajdów przez wiele wież, z punktami kontrolnymi „Sprawdź, co zostało” / „Słuchaj dalej” i „Posłuchaj jeszcze raz”), arkusze (druk A4 i ta sama wersja w aplikacji: dane wspólne, fazy, zadania z krokami pośrednimi, tolerancja, cyfry znaczące, wzór z klocków, samosprawdzenie); lekcja to opowieść grana z nauczycielem ("use": "lesson"), a dawne zajęcia ("classSessions") są tylko nadal czytane. Model wiedzy: stan liczony dla grupy; "scope" (base, narrative, worksheet, class) i "owner"; pytania związane liczą się dla grupy, ale nigdy nie padają poza swoim kontekstem; grupa pytania odcinka musi mieć pytanie "base", a pytanie laboratorium (arkusza) może stać bez grupy — liczy się wtedy tylko tam. Kiedy która warstwa; media w paczce ZIP (start_upload, check_import); PRZENOSZENIE istniejącego świata: jak „Jednostka opowieści”, „Część opowieści” i „Linia (opowieść)” odpowiadają warstwie podstawowej i narracyjnej, jak konkretne pytanie opowieści zamienić w wariant związany grupy z bazy, czego nie zmieniać, jak sprawdzić; kody layer.* z poprawkami i lista kontrolna.', where: 'Plik templates/cogita/warstwy-AI.md; import jako „knowledge-base” (listy "media", "episodes", "worksheets" i "scope"/"owner" pytań — format „knowledge-base”, część „Warstwy”); kompletny przykład: „example-layers”.', text: await file('warstwy-AI.md') },
    { id: 'example-layers', group: 'Przykłady', title: 'Przykład kursu: Misja ISS — warstwy (odcinek, film ze znacznikami, laboratorium do druku, lekcja jako opowieść z nauczycielem, media)', what: 'Kompletny course.json paczki ZIP (z plikami media/iss-1.mp3, media/iss-2.mp3, media/iss-film.mp4) z części „Warstwy” formatu „knowledge-base”: dwie wieże ze slajdami, trzy grupy z pytaniem "base" w każdej, odcinek z segmentami, punktami kontrolnymi i pytaniami opowieści ("scope": "narrative"), film z jednym plikiem i znacznikami, arkusz (dane wspólne, fazy, krok pośredni, wynik z jednostką, tolerancją i cyframi znaczącymi, wzór z klocków, samosprawdzenie) i lekcja: odcinek na przebiegu z "use": "lesson" — głosowanie przed wyjaśnieniem, wyjaśnienie zależne od błędu klasy, pytanie wieży dla każdego. Przewodnik: „guide-layers”.', where: 'Import: baza wiedzy → „Tworzenie” → „Import” — jako paczka ZIP z plikami mediów (bez nich import prosi o pliki).', text: t.layersExample, whole: true },
    { id: 'guide-source-text', group: 'Przewodniki dla AI', title: 'Przewodnik: pełny tekst źródła (struktura, miejsca, strony, EPUB, PDF, przypisy, etykiety, lista kontrolna)', what: 'Jak przenieść pełny tekst dzieła do Biblioteki tak, żeby zachować jego strukturę i dało się wskazać każdą najmniejszą sensowną jednostkę: części, nagłówki, miejsca (loc) w każdym układzie, numeracja oryginalna i redakcyjna, strony i serie stron, EPUB i PDF/skan, przypisy, etykiety rysunków i twierdzeń, rodzaje źródeł, aktualizacja bez łamania odwołań, gramatyka miejsc i gałęzie wydania, wzory (JSON a LaTeX, KaTeX, EPUB, obrazki), obowiązkowy tok pracy z 17 kroków, ograniczenia obecnej wersji i 10 sprawdzonych przykładów. Ten sam tekst stoi na końcu „work-with-text” i „source-text”.', where: 'Plik templates/library/tekst-zrodla-AI.md (przykłady: templates/library/examples/); importy jako „work-with-text” i „source-text”.', text: sourceGuide },
    { id: 'guide-book', group: 'Przewodniki dla AI', title: 'Przewodnik: książka → Biblioteka i baza wiedzy', what: 'Jak z książki albo artykułu zrobić dzieło z pełnym tekstem, a potem bazę wiedzy z pytaniami (z gotowym schematem). Z dodatkami wygenerowanymi z aplikacji.', where: 'Plik templates/cogita/ksiazka-AI.md; importy jak w „work-with-text” i „knowledge-base”.', text: await file('ksiazka-AI.md') },
    { id: 'guide-argument', group: 'Przewodniki dla AI', title: 'Przewodnik: rekonstrukcja wywodu dzieła (Wywód)', what: 'Jak odtworzyć tok argumentacji dzieła krok po kroku, z odwołaniami do miejsc w tekście.', where: 'Plik templates/cogita/wywod-AI.md; import jako „knowledge-base” do bazy ze schematem „scheme-wywod”.', text: await file('wywod-AI.md') },
    /* 2026-11-01 — wie man ein Schema baut: was die App selbst rechnet (Bänder, Stapel, Prüfung) und was ein Schema erklärt (Reihenfolge, tests, asks, Bänder in Bedingungen). */
    { id: 'guide-schemes', group: 'Przewodniki dla AI', title: 'Przewodnik: jak budować schemat wiedzy', what: 'Dla baz faktów i starszych światów — nowy świat do nauki bierze sześć rodzajów z „guide-good-world”. Co aplikacja liczy sama (pamięć karty, trzy pasma, stos powtórki, sprawdzanie odpowiedzi), a co opisuje schemat: kolejność nauki, "tests" (dla jakich wpisów karta jest dowodem), "asks" (karty o tym samym fakcie dzielą odpowiedzi), warunki pasmami w widokach i powtórkach — i jak zbudować bazę pod krajobraz wiedzy (jak liczy wysokości, tylko bezpośrednie wymagania, bez kół, temat = jeden krok, oś dziedzin z hierarchią, cel i zamek „najpierw powtórz” z warunkiem "rel": "chain", moduł strony, ostrzeżenia importu) oraz pole „W innych światach” ("external": true, odwołania "@@baza:@…" do innej bazy — oferta; wymaganie w innym świecie to pole z "prerequisite": "up").', where: 'Plik templates/cogita/schematy-AI.md; import jako schemat: baza wiedzy → „Tworzenie” → „Ustawienia” → „Rodzaje wpisów” → „Schemat jako JSON”.', text: await file('schematy-AI.md') },
    /* 2026-11-01 — Teile einer Frage als Fakten: Paare, Sätze, Lücken, "fact", "share", "#strona". */
    { id: 'guide-visuals', group: 'Przewodniki dla AI', title: 'Przewodnik: grafiki, rysunki i kolory (tabela, wykres, wykres funkcji, schemat, drzewo, oś czasu, mapa OpenStreetMap, rysunek z kształtów "drawing" z propozycjami, kolor tekstu)', what: '2026-12-14 — ```chart do odczytu z przyrządów (§2): data: off, pointer: off|crosshair (tylko położenie kursora), stałe osie x:/y: ze step, linia do 400 wierszy bez kropek (markers), hline/vline — linie odniesienia, słupki niepewności (±kolumna albo „3,1 ± 0,2”), band — pas między seriami. 2026-12-06 — mapa ```map i klucz "map" pytania (OpenStreetMap przez OpenFreeMap): widok na początku, dostępny obszar, zakres przybliżenia, wybrane warstwy (bez nazw domyślnie), pinezki, punkty, koła, obszary, linie; pytanie "point" na takiej mapie i „Co to za miejsce?” (§6b). 2026-11-22 — rysunki z kształtów ("drawing" w kroku "show", w pytaniu "interactive" i w module „Animacja”: ramka z osiami, strzałki, wielokąty, symbole, opis słowami "alt") i 12 sprawdzonych propozycji z „kiedy użyć” (siły na równi, wektory prędkości, v(t), ogrzewanie i topnienie, obwód, soczewka i lustro, cień, dźwignia i bloczek, oś liczbowa z niepewnością, tabela ze słupkami z pomiarów, oś czasu, drzewo) — propozycje, nie szablony. Jak w każdym tekście z zapisem (wpisy bazy wiedzy, wyjaśnienia i podpowiedzi pytań, slajdy, kroki przebiegu, teksty Biblioteki i Skryptorium) pokazać strukturę: tabela z "|", płoty ```chart (bar, hbar, line, stacked, share, scatter — dane jako tabela), ```plot (funkcje y = …, zakres, punkty), ```diagram (A -> B: opis, kierunek), ```tree (wcięcia), ```timeline (data: wydarzenie); limity, jedna oś, kiedy grafika pomaga, typowe błędy; kolor tekstu [słowa]{.red} (stała paleta red, orange, yellow, green, teal, blue, purple, pink, gray, mark — zakreślacz; czytelna w jasnym i ciemnym wyglądzie; nieznany kolor — bez koloru i ostrzeżenie importu).', where: 'Plik templates/cogita/grafiki-AI.md; grafika to tekst w polu z zapisem — import jak „knowledge-base”, „page”, „scriptorium”.', text: await expandScenes(await file('grafiki-AI.md')) },
    /* 2026-12-20 — every behaviour of a scene is a kit: how to write one, scenes that run, lab tasks; its five examples come from the fixtures. */
    { id: 'guide-kits', group: 'Przewodniki dla AI', title: 'Przewodnik: zestawy i laboratorium — jak napisać zestaw, scenę, która liczy, i zadanie (po angielsku)', what: 'Jeden silnik bez wiedzy o przedmiocie, a każde zachowanie w zestawie (kit) zapisanym w JSON: co płynie między częściami ("domains"), równania, zmiany w czasie ("state", "rate"), stany z granicami i uszkodzeniem, krzywe z kart katalogowych, czynności (przelej, wymień), reguły; zestawy aplikacji (electronics, heat, solutions, concepts, board, network); własny zestaw krok po kroku; słowa wyrażeń, także te, które patrzą wstecz (period, high, happened); scena: pudełko z częściami, miejsca, pola do wpisania, dobrze/źle/jeszcze nie przy każdym elemencie, wykresy w czasie, kroki nauczyciela ("do", "pace", "run"); zadanie "build" z "goal", "run", "solved"; ustalenie z wartością zmierzoną ("take"); sprawdzanie check_drawing z "run"; pięć całych przykładów (migacz, prąd przemienny, zlewki, data Bożego Narodzenia, tabela darów); co w zestawach nie jest sprawdzone; zestawy stołu roboczego (narzędzia, skrzynka narzędzi, zaznaczenia, sprawdzenia z próbkami, program, cała metoda „lab” z miejscami na materiał, zestawy klawiszy kalkulatora; oryginały brane do świata przez "take"; próby w oknie importu), jak pisać dobre ograniczenia (dobrze, prawie dobrze, źle) i jedna metoda użyta dla dwóch tekstów.', where: 'Plik templates/cogita/zestawy-AI.md; import jako „knowledge-base” (lista "kits", "graphics", pytania "interactive", "worksheets") albo „page” (lista "kits"); przykład do zaimportowania: „example-scenes”.', text: await expandScenes(await file('zestawy-AI.md')) },
    /* 2026-12-27 — a sermon with its recording becomes thoughts, boards and passages; both filled in from the app (`cogita/boards/guideParts.ts`). */
    { id: 'guide-sermon', group: 'Przewodniki dla AI', title: 'Przewodnik: kazanie z nagraniem — myśli, tablice, zagadnienia, fragmenty z czasem (po angielsku)', what: 'Od nagrania i pliku VTT do jednego pliku JSON: najpierw cała mapa (get_boards), potem fragmenty z dokładnym czasem (get_cues), każdy przy swojej myśli i przy swoim pytaniu; co AI rozstrzyga sama, a o co pyta autora; miejsca do posłuchania; co jest propozycją. Przeczytaj go przed każdym kazaniem z nagraniem albo VTT, potem guide-boards.', where: 'Plik templates/sermons/kazanie-AI.md; import jako „collection-set” albo „scriptorium”.', text: guides.sermon },
    { id: 'guide-boards', group: 'Przewodniki dla AI', title: 'Przewodnik: jak z myśli powstaje tablica (po angielsku)', what: 'Najpierw jak rzeczy są połączone, potem który szablon to mówi, na końcu rysunek: rodziny relacji, wszystkie szablony z miejscami (z aplikacji), linie i znaki, pismo i kolor, ruch, dziecko w rodzicu ("inside"), dokładne klucze i pełny przykład; także blok ```board w dowolnym tekście.', where: 'Plik templates/cogita/tablice-AI.md; import jako „knowledge-base” (lista „boards”) albo część „knowledge” w „collection-set”.', text: guides.boards },
    { id: 'guide-parts', group: 'Przewodniki dla AI', title: 'Przewodnik: pytania z części (wspólne fakty)', what: 'Jak pisać pytania, których części (pary, zdania, luki, nazwane fakty) liczą się osobno i dzielą odpowiedzi między pytaniami i kartami szablonów: "show", "share", "fact", "#strona"; „Kilka z kilku”, w którym dobre są wszystkie, kilka albo żadne ("correct": []). Warianty jednego kroku łączy nie to, lecz "group".', where: 'Plik templates/cogita/czesci-AI.md; import jako „knowledge-base” (pytania w "entities").', text: await file('czesci-AI.md') },
    /* 2026-11-03 — Übungen, die bei jedem Zeigen neu entstehen: Parameter, gezogene Einträge, Bedingungen, der Knoten "generate". */
    { id: 'guide-generators', group: 'Przewodniki dla AI', title: 'Przewodnik: ćwiczenia generowane (nowe przy każdym pokazaniu)', what: 'Jak opisać ćwiczenie raz, żeby przy każdym pokazaniu powstawała nowa wersja: "params" (liczby z zakresów, wartości z listy, wylosowane wpisy "entry"/"entries"), "let", "require", wartości w tekstach i wzorach, węzeł "generate" w szablonie ("texts", "only", wejścia karty "hints" i "solution"); co zaczyna historię karty od nowa; cztery wzory (fizyka z jednostkami, chemia z listy jonów, matematyka od końca, logika na datach), dystraktory, jednostki, normalizacja tekstu, sprawdzanie podglądem, typowe błędy. Ćwiczenia, które są wariantami jednego kroku wieży, łączy "group".', where: 'Plik templates/cogita/generatory-AI.md; import jako „knowledge-base” (pytania w "entities", szablony w "templates"); wszystkie wzory razem: „example-generators”.', text: await file('generatory-AI.md') },
    /* 2026-11-03 (H) — eine Erzählung, die in Cogita zählt: Seite + Ablauf, echte Fragen, Tore, Gabel, Ścieżka, Einheit. */
    { id: 'guide-stories', group: 'Przewodniki dla AI', title: 'Przewodnik: ścieżki i opowieści, które liczą się w Cogicie', what: 'Jak zapisać ścieżkę do wieży i opowieść przez wiele wież. Ścieżka: jedna jednostka (z polem „Wymaga” — tematy, które trzeba znać przed opowieścią) i jeden przebieg z "unit" (z własnym grafem albo jako strona-prezentacja: "look": "scenes", "presentation"); pytania jako prawdziwe pytania bazy ("question") albo z "about" — zawsze o tematach, nigdy o jednostce; moduły strony z celem; kolejność nauki jako ścieżka (moduł "path", "about" sceny); rozwidlenie, które się schodzi; bramki czytające znajomość; koniec bez powtórki i bez bloku pytań (wieżę zdobywa się na arenie); lekcja jako opowieść z nauczycielem i cztery rodzaje opowieści według "use" (§8h–8i): sama, sama i z klasą, dwie wersje, tylko z nauczycielem; ekran zamknięcia (czego brakuje); inne światy (linki i zagłębienia do innej bazy wiedzy: "@@historia:@…", zawsze oferta); kolejność importu, odpis dla AI i typowe błędy. 2026-12-13 — część 12: opowieść-odcinek na przebiegu (słuchowisko, audiobook, interaktywna historia ze slajdami) i JAK JĄ DOBRZE NAPISAĆ: etapy pokazywane właścicielowi (jedno zdanie → trzy zdania → trzy akapity → cała opowieść → interakcje), cięcie tego, co nie niesie historii, początek w konkretnym miejscu w środku akcji, sympatyczna osoba, która ma coś do stracenia, i termin, coś idzie źle i bohaterowie to pogarszają, sprytny przeciwnik, powód w fabule dla każdego momentu wiedzy i wiarygodne źródło każdego rekwizytu, sprawdzona nauka, interakcje w roli postaci (krótkie dialogi, zła odpowiedź = pech postaci i pomoc innej, druga próba, rozwiązanie po powtórnej porażce, ślepe uliczki wracające do wyboru, krótkie gałęzie, które się schodzą), rytm klasycznego słuchowiska kryminalnego i pisanie dla ucha; potem zapis: najpierw JSON (media jako deklaracje, pliki nieobowiązkowo później), "use": "episode", "flow" odcinka, "after" punktów kontrolnych, klucze kroków (audio, music, video, image + alt, sync, syncFile, at), kontrole story.* i lista kontrolna.', where: 'Plik templates/cogita/opowiesci-AI.md; importy jako „knowledge-base” (część „Warstwy” → „Odcinki na przebiegach i media na slajdach”) i „page”; przykłady: „example-story” (krótki zapis odcinka na przebiegu), „example-story-unit” i „example-story-page” (opowieść-jednostka ze stroną).', text: await file('opowiesci-AI.md') },
    /* 2026-12-13 (Geschichten, P5; S14) — das kurze, allgemeine Beispiel der Schreibweise eines Odcinek auf einem Ablauf (`story/storyExample.ts`, P6). */
    { id: 'example-story', group: 'Przykłady', title: 'Przykład zapisu: „Herbata w schronisku” — odcinek na przebiegu (slajdy z mediami, rozmowa, pytanie w imieniu postaci, karaoke, punkt kontrolny)', what: 'Krótki, ogólny course.json do zaimportowania tak, jak jest — część „Warstwy” → „Odcinki na przebiegach i media na slajdach” formatu „knowledge-base” na kilku krokach: przebieg odcinka ("use": "episode"), odcinek z "flow" i punktem kontrolnym "after", klucze kroków (audio, music i "music": null, image + alt, sync), rozmowa, w której tekst sam mówi, kto mówi („Ania: …”), pytanie opowieści ("scope": "narrative", "owner" = odcinek) w grupie z pytaniem "base", reakcja po dobrej i pomoc po złej odpowiedzi. Pozycje media to deklaracje: pliki właściciel dołącza później (w imporcie JSON albo ZIP-em) — bez nich opowieść działa w trybie czytania. Jak napisać dobrą opowieść: „guide-stories”, część 12.', where: 'Import: baza wiedzy → „Tworzenie” → „Import” — sam JSON; pliki mediów nieobowiązkowo w tym samym imporcie albo później.', text: t.storyExample, whole: true },
    /* 2026-12-13 (Arbeitsräume, documentation/cogita-workspaces P4) — wie man einen guten Arbeitsraum für ein Problem baut, und sein kurzes Beispiel. */
    { id: 'guide-workspaces', group: 'Przewodniki dla AI', title: 'Przewodnik: warsztaty — problemy, działania, dowody i wyniki (laboratorium, misja inżynierska, śledztwo historyczne, analiza literacka; po angielsku)', what: 'Jak zaprojektować dobry warsztat rozwiązywania problemu w dowolnej dziedzinie: trzy warstwy i ich zadania (światy porządkują wiedzę, odcinki — zdarzenia, warsztaty — problemy, działania, dowody i wyniki), kiedy warsztat, a kiedy nie, najpierw pytania do właściciela; zlecenie (rola, cel, sytuacja, ograniczenia, kryteria sukcesu), materiały dostępne od początku i otwierane przez ustalenia, metody powiązane z wieżami i źródłami Biblioteki, niezależne zadania z wyraźnymi warunkami ("needs", "uses" — graf bez cykli, co najmniej dwa niezależne początki), ustalenia zgłoszone a sprawdzone (dalej idzie tylko wartość sprawdzona, {{finding:…}}, "verify": "own"), wynik (ustalenia, pytanie końcowe, własny tekst, wzorcowa odpowiedź), ocena z istniejących pytań; krótkie wzory z fizyki, chemii, historii i literatury (nie całe kursy), druk i klucz odpowiedzi, tok pracy, kontrole workspace.* i lista kontrolna; arkusz na jednym stole roboczym (2026-12-23): przedmioty stołu, zadania na nim ("lay", "goal", "check", "write", "pass", "help"), pomoc zawsze i w czterech krokach, tylko potrzebne narzędzia, bramka z istniejących pytań, "requires" jako zalecenie, pytania laboratorium bez grupy albo w grupie, pytanie laboratoryjne wszędzie jako stół.', where: 'Plik templates/cogita/warsztaty-AI.md; import jako „knowledge-base” (lista "worksheets" — także "workspaces" — część „Warstwy” → „Warsztaty”); przykład: „example-workspace”.', text: await file('warsztaty-AI.md') },
    { id: 'example-workspace', group: 'Przykłady', title: 'Przykład zapisu: „Deszczówka w ogrodzie” — warsztat (zlecenie, materiały, metoda, ustalenia, zadania z warunkami, wynik)', what: 'Krótki course.json do zaimportowania tak, jak jest — część „Warstwy” → „Warsztaty” formatu „knowledge-base”: wieża, slajd, trzy grupy z pytaniem "base" i warsztat z każdym kluczem: zlecenie, dane wspólne, pięć materiałów (procedura, obraz zadeklarowany bez pliku, zbiór danych otwierany po pierwszym zadaniu, wartości wzorcowe, fragment z Biblioteki), metoda z wieżą, grupą, slajdem i źródłem, cztery ustalenia (liczba, dany pomiar, klasyfikacja, wniosek z "verify": "own"), dwa niezależne zadania i jedno wymagające ustalenia (treść po kolei: objaśnienie, {{finding:…}}, pytanie, informacja zwrotna przy dobrej i złej odpowiedzi, wniosek, "complete": "correct"), wynik z pytaniem, własnym tekstem i wzorcową odpowiedzią. Jak zaprojektować dobry warsztat: „guide-workspaces”.', where: 'Import: baza wiedzy → „Tworzenie” → „Import” — sam JSON; plik obrazu nieobowiązkowo w tym samym imporcie albo później.', text: t.workspaceExample, whole: true },
    /* 2026-11-09 — die Weltkarte: wie eine Baza wiedzy aussehen muss, damit Orte, Linien, Umsteigeorte und Fahrkarten lesbar sind. */
    { id: 'guide-world-map', group: 'Przewodniki dla AI', title: 'Przewodnik: mapa świata (miejsca, linie opowieści, węzły, bilety, poziomy)', what: 'Jak przygotować bazę wiedzy pod mapę świata (widok "landscape" z "style": "world"): jeden temat = jedna wieża na ok. 4–6 minut, region = krótki tytuł i pytanie jako podtytuł, bloki z częściami tylko przez pole z "part": "up" (nigdy z "prerequisite"), tylko bezpośrednie wymagania, ścieżka = linia (skąd przystanki, początek, zagłębienia jako pętle), opowieści i laboratoria jako miejsca na mapie, rozwidlenia jako węzły przesiadkowe, bilety tylko z „Wymaga”, warunku opcji i kroku "condition", karty bez slajdu, bez położeń w imporcie, poziomy zdobywania ("levelsSetup") i lista kontrolna jak lista dla autorów; postać mapy świata w get_knowledge_setup ([x, y]). §12: model świata — jedna miara (znajomość grup pytań), strażnicy wiedzy, koło wiedzy, arena, stopnie w Księdze podróży i ich ustawienia (settings.ranks, helpers, figures), "time" pytania, laboratorium odbudowywane etapami, sprawdzenia autora.', where: 'Plik templates/cogita/weltkarte-AI.md; importy jako „knowledge-base” (widok, schemat z "part", przebiegi, "settings.levelsSetup").', text: await file('weltkarte-AI.md') },
    /* 2026-11-15 — ein Werk im Skryptorium vom Ganzen bis zur Einheit: Regeln lesen → Kontext des Knotens → schreiben → selbst prüfen. */
    { id: 'guide-work', group: 'Przewodniki dla AI', title: 'Przewodnik: dzieło od całości do jednostki (Skryptorium + wiedza dzieła)', what: 'Jak pomagać pisać książkę, pracę naukową, cykl kazań albo lekcje: węzły struktury (cel, rola, myśl przewodnia, długość), wymiary i ścieżki (wydania dla różnych odbiorców), reguły z uzasadnieniem i zakresem, szablony jednostek, oznaczenia pojęć ([[słowo|@id|intro]] i "marks" węzła — wprowadza, definiuje, przykład, używa, przypomina), wiedza dzieła w bazie wiedzy (osoby, miejsca, terminy ze słowniczkiem, fazy ważne od–do węzła). Praca: get_work_briefing → get_work_context → dokument „scriptorium” → import przez użytkownika → get_work_checks; kolejność importów i mały kompletny przykład.', where: 'Plik templates/cogita/dzielo-AI.md; importy jako „scriptorium” i „knowledge-base”, schemat wiedzy: „scheme-dzielo”.', text: await file('dzielo-AI.md') }
  ];
  /* 2026-12-29 — Orbis: a world, a region with its towers, one tower; and the guide, filled in from the app (`orbis/import/guide.ts`). */
  const orbisWhere = 'Cogita → Orbis → otwarty świat → import; kilka dokumentów na liście to jeden import.';
  list.push(
    { id: 'orbis-world', group: 'Orbis', title: 'Orbis — świat i jego regiony', what: 'Dane świata (tytuł, język, odbiorcy, punkt widzenia, półki) i regiony z pytaniami. Wieże stoją w „orbis-region” albo „orbis-tower”. Najpierw przeczytaj „guide-orbis”. To nie jest wcześniejszy świat wiedzy („knowledge-base”).', where: orbisWhere, text: t.orbis.world },
    { id: 'orbis-region', group: 'Orbis', title: 'Orbis — region z wieżami (zwykły sposób importu)', what: 'Jeden region i dowolnie wiele jego wież: slajdy, wejścia, grupy pytań, pytania z pokryciami i tabelą błędów, mosty. Czego dokument nie wymienia, zostaje; usuwa tylko "remove". Także dodatki do świata, na którym leży ten świat („handle:nazwa”).', where: orbisWhere, text: t.orbis.region },
    { id: 'orbis-tower', group: 'Orbis', title: 'Orbis — jedna wieża', what: 'Pojedyncza wieża w całości albo tylko to, co się w niej zmienia.', where: orbisWhere, text: t.orbis.tower },
    { id: 'orbis-filter', group: 'Orbis', title: 'Orbis — filtry: co należy do klasy lub tematu', what: 'Filtr mówi, które regiony, wieże, grupy i pytania należą do klasy (program, przedmiot, klasa) albo do dodatku, np. regionu Polski. Tylko włącza; niczego nie ukrywa jako ochrona. Listy dodają, usuwa tylko "remove". Najpierw przeczytaj rozdział 7 w „guide-orbis”. Wybieranie filtrów w aplikacji jest jeszcze wypróbowywane.', where: orbisWhere, text: t.orbis.filter },
    { id: 'orbis-story', group: 'Orbis', title: 'Orbis — opowieści: slajdy, rozmowa, pytania i wybory', what: 'Opowieść stoi obok wież i należy do regionów, wież albo grup. Kroki: slajd, wypowiedź, pytanie wieży, wybór bez oceny, warunek, wartości, koniec; drogi się rozchodzą i łączą. Jeden plik dźwiękowy na krok, podświetlanie słów z czasami (także z pliku WebVTT), muzyka, obraz, film. Dźwięki i obrazy przychodzą w ZIP razem z dokumentami świata; bez nich opowieść się czyta. Najpierw przeczytaj rozdział o opowieściach w „guide-orbis”. Opowieść bazy wiedzy (course.json) import Orbis przejmuje sam, gdy jej wieże są w świecie.', where: 'Cogita → Orbis → otwarty świat → import: JSON albo ZIP (world.json, regions/…, filters.json, stories.json, media/…).', text: t.orbis.story },
    {
      id: 'guide-orbis', group: 'Przewodniki dla AI', title: 'Przewodnik: jak pisać świat Orbis (po angielsku)',
      what: 'Czym są świat, region, wieża, grupa, wejście i most; jak liczy się pytanie („groups”, „covers”, tabela błędów); jak buduje się dobre pytania łączące; mały kompletny świat; jak działają warstwy; jak pisze się filtry dla klas i tematów; jak pisze się opowieści i pakuje świat w ZIP; wszystkie błędy i ostrzeżenia importu. Przeczytaj przed „orbis-world”, „orbis-region”, „orbis-tower”, „orbis-filter” i „orbis-story”.',
      where: 'Plik templates/cogita/orbis-AI.md; przykłady i lista błędów pochodzą z aplikacji.', text: t.orbisGuide(await file('orbis-AI.md'))
    }
  );
  /* 0137 — wie ein Assistent eine ganze Wspólnota vorbereitet und später ändert, und je ein Beispiel. */
  list.push({
    id: 'guide-community', group: 'Przewodniki dla AI', title: 'Przewodnik: wspólnota (struktura → pozycje → osoby → treści)',
    what: 'Model (jednostka = obszar, pozycja = rola, osoba ≠ konto, link osobisty, para), macierz uprawnień (lead/accompany/cooperate/member/participant → read/write/admin, subunitsSee, grono) z tym, co sprawdza usługa, kalendarze, rozmowy i kanały (co tworzy dane ustawienie), strony i adresy (pagesBy — kto prowadzi adres; publikacja nie jest zatwierdzana technicznie), terminy publiczne bezpiecznie, co robi import (kolejność, powtórzenie, remove, przeniesienia), praca asystenta bez dostępu do instancji (pytania, walidacja, kroki w aplikacji, sprawdzenie po imporcie, drugi etap), wzorzec Domowy Kościół ze stanem wymagań, czego nie obiecywać.',
    where: 'Plik templates/communities/wspolnoty-AI.md; import jako „community”.',
    text: (await readFile('../templates/communities/wspolnoty-AI.md', 'utf8')).replace(/\r\n/g, '\n')
  });
  for (const e of t.communityExamples) {
    list.push({
      id: `example-community-${e.key}`, group: 'Przykłady', title: `Przykład wspólnoty: ${e.label}`,
      what: 'Kompletny dokument „community” do zaimportowania i zmiany — jedna z przykładowych konfiguracji (nie typ).',
      where: 'Wspólnoty → „Nowa wspólnota z JSON” (także „Wstaw przykład” przy imporcie).', text: e.text, whole: true
    });
  }
  /* 2026-12-20 — the kits that come with the app, each whole: to read, to copy, to change under a name of one's own. */
  const KIT_WHAT = {
    electronics: 'Bateria, źródło prądu przemiennego, opornik, kondensatory, cewka, dioda LED, żarówka, tranzystor NPN, wyłącznik, mierniki, gniazda; krzywa diody i wartości tranzystora z kart katalogowych, uszkodzenia przy przeciążeniu, pudełko z szeregiem E12.',
    heat: 'Ciała, które się ogrzewają i stygną, stała temperatura, styk; razem z „electronics” opornik, żarówka i tranzystor dostają ciepłą stronę.',
    solutions: 'Zlewki z kwasem, zasadą, kwasem octowym i solą (w mmol), pH, zobojętnianie z ogrzewaniem, trzy wskaźniki; czynności: przelej, trzy krople, opróżnij.',
    concepts: 'Pojęcia, karty, miejsca na karty, wydarzenia z polem na datę i połączenie „potem” z regułą: ile lat, miesięcy i dni później.',
    board: 'Tabela z nagłówkami, polami i kartami ze słowami, liczniki w kolumnach.',
    network: 'Same zachowania (źródło, opornik, żarówka, wyłącznik, mierniki) dla rodzajów rysowanych samemu — to, co dawniej mówiło "net".',
    /* 2026-12-23 — the board of a sermon („Tafla”): generated from the plan, never stored; the kit holds its kinds and look. */
    sermon: 'Tafla kazania: zdanie główne, grupy, karty punktów planu (myśl, cytat, przykład, pytanie, zastosowanie), niewypowiedziane i notatki, wyspa klocka, obraz serii; połączenia returns, leads, contrasts, answers, illustrates. Scenę tablicy aplikacja generuje z planu tekstu ("board" mówi tylko, co dodał autor).'
  };
  for (const [name, says] of Object.entries(KIT_WHAT)) {
    const text = (await readFile(`src/app/pages/motion/scene/kits/${name}.json`, 'utf8')).replace(/\r\n/g, '\n');
    const kit = JSON.parse(text);
    list.push({
      id: `kit-${name}`, group: 'Zestawy scen', title: `Zestaw scen „${name}” — ${typeof kit.name === 'string' ? kit.name : kit.name.pl}`, what: says,
      where: `Dołączony do aplikacji: "world": {"kits": ["${name}"]}. Skopiowany i zmieniony: lista "kits" kursu albo strony pod własną nazwą ("ref": "@…"). Opis kluczy: „guide-kits”.`, text, whole: true
    });
  }
  /* 2026-12-20 — the five scenes of that guide as one course. */
  list.push({
    id: 'example-scenes', group: 'Przykłady', title: 'Przykład kursu: sceny i laboratorium (migacz w sześciu krokach, prąd przemienny, zlewki, data Bożego Narodzenia, dary Ducha Świętego)',
    what: 'Kompletny course.json do przewodnika „guide-kits”: dziewięć pytań "interactive" ze scenami, które liczą (zestawy electronics, solutions, concepts, board), cztery sceny jako grafiki, warsztat „Laboratorium: migacz” z sześcioma zadaniami i ustaleniami, które biorą zmierzone wartości ("take"), oraz przebieg z dwoma pokazami krok po kroku.',
    where: 'Import: baza wiedzy → „Tworzenie” → „Import”; sprawdzenie: check_import z "run".', text: `${compactJson(await sceneExampleCourse())}\n`, whole: true
  });
  /* 2026-11-03 — dazu: die vier Muster der Generatoren als ein Kurs, und die Welt des Wissens (Krajobraz + Generatoren). */
  const EXAMPLE_WHAT = {
    'scheme-lexicon': 'Rodzaje wpisów Leksykonu: termin, osoba, miejsce, wydarzenie, myśl (ze źródłami „potwierdza”, „przeczy”, „wyjaśnia”) i dopisek, którym wyższa warstwa uzupełnia wpis niższej. Nazwy i definicje w kilku językach naraz: {"en": …, "de": …, "pl": …}. Światy Orbis wskazują te wpisy przez półkę, np. „lex:inertia”. Są też wersje po niemiecku i po polsku (lexicon.de.json, lexicon.pl.json).',
    'scheme-boards': 'Dwa rodzaje wpisów dla tablic: „Myśl” (jedna myśl, przykład, obraz, zarzut … z rolą, w tym „luka”) i „Zagadnienie” (pytanie, z którym ktoś przychodzi, z innymi słowami do wyszukania i wieżami, które tego uczą). Same tablice są listą „boards” (guide-boards). Można dodać do każdej bazy: nie zmienia mapy świata, powtórek ani nauki.',
    'scheme-dzielo': 'Gotowe rodzaje wiedzy dzieła (Skryptorium → projekt → „Wiedza dzieła”): Osoba, Miejsce, Termin (definicja, użycie, forma zalecana, zakazane synonimy i formy, formy w tekście, wymaga, część, przeciwieństwo), Idea, Motyw, Przedmiot, Wydarzenie, Faza (czego, od/do węzła dzieła, czas opowieści, opis) i Notatka do tematu. Bez szablonów kart — ta baza służy strukturze dzieła, nie nauce (Ustawienia → „Do czego służy”: Wiedza dzieła).',
    'example-atom': 'Mała, kompletna baza wiedzy (rodzaje, wpisy, pytania, powtórka) — wzór dokumentu w formacie „knowledge-base”.',
    'example-generators': 'Cztery wzory ćwiczeń generowanych z przewodnika „guide-generators” jako jeden kurs: prędkość z jednostkami, wzór i nazwa soli z listy jonów, równanie i logarytm liczone od końca, które wydarzenie było wcześniej i kolejność czterech — do zaimportowania i przećwiczenia.',
    'example-world': 'Starszy wzór — nadal czytany; nowy świat budujesz według „guide-good-world” (sześć rodzajów, mapa "style": "world", bez szablonów i powtórek). Świat wiedzy pod krajobraz z sześciokątów: ok. 20 tematów z matematyki i fizyki i jeden z historii nauki, dziedziny z hierarchią, bezpośrednie wymagania, dwa generatory (pytanie z "params", szablon z węzłem "generate" i rozwiązaniem z wartościami), widok w trybie "landscape" i nagrody; strona do niego — „example-world-page”.',
    'example-adaptive': 'Przebieg adaptacyjny (2026-11-20, opis w „knowledge-base” → PRZEBIEGI ADAPTACYJNE i w „guide-stories” §8g): pytanie-sonda ze znacznikami błędów ("tags"), pomoc zależna od błędu ("onWrong.byTag"), łatwiejsze pytanie sprawdzające z tej samej grupy ("check") i dalej ("then": "continue") — nigdy to samo pytanie drugi raz; slajd z podstawami pomijany po dobrej odpowiedzi ("onRight.skip"), drugie pytanie z wyjściami "wrong:<tag>" i "partial" do własnych slajdów pomocy z "remedial": true. Ścieżka do jednej wieży ("use": "self"): zaczyna od rzeczy, kończy się, gdy wszystko jest wyjaśnione.',
    'example-lesson': 'Jedna opowieść, sam albo z nauczycielem (opis w „knowledge-base” → PRZEWIDYWANIA I TRYBY i w „guide-stories” §8h–8i): odcinek z przebiegiem ("episodes" → "flow") przez jedną wieżę. Samodzielnie najpierw wyjaśnienie ("use": "self"), z nauczycielem najpierw sytuacja bez odpowiedzi i pytanie klasy ("predict": true, "use": "lesson", bez "about" — klasa głosuje, nic się nie liczy) z wyjaśnieniem zależnym od błędu ("wrong:<tag>"); po jednym kroku dla każdej z obu form, pytanie sprawdzające zrozumienie i — tylko z nauczycielem, warunkiem {"type": "mode", "is": "lesson"} — pytanie na wyjście. Bez minut: tempo wybiera nauczyciel.',
    'example-unit': 'Starszy wzór, nadal czytany, już się go nie buduje (lekcja to dziś opowieść grana z nauczycielem — guide-good-world 1.7, wzór „example-lesson”). Jednostka lekcji (opis w „knowledge-base” → JEDNOSTKI LEKCJI): dwie lekcje jako jedna lista etapów ("units") — etap wspólny z ankietą przed/po, opowieść prowadzona przez nauczyciela, praca samodzielna na telefonach z pytaniem otwartym i bonusem, bilet na wyjście ("type": "close") w każdej lekcji; to, czego klasa nie skończy, staje się zadaniem domowym, „Wznów” zaczyna od powtórki.',
    /* 2026-12-13 — bis dahin „example-story"; der Name gehört jetzt dem kurzen Beispiel eines Odcinek auf einem Ablauf (documentation/cogita-stories, P5-2). */
    'example-story-unit':'Starszy wzór — nadal czytany; w nowym świecie ścieżka prowadzi do jednej wieży („example-adaptive”), a opowieść przez kilka wież jest odcinkiem („example-story”, „example-lesson”). Tu widać, jak przebieg jest stroną-prezentacją (przewodnik „guide-stories”, części 1–11): jednostka, która wymaga tematu „Stany skupienia wody” (do tego czasu przebieg jest zamknięty), początek, rozwidlenie na trzy drogi i krok, który je łączy, trzy pytania (po jednym na drogę, "about" — tylko tematy), przebieg {"look": "scenes", "presentation", "unit"} bez przeglądu na końcu, starszy krajobraz jednostek i widok z warunkiem „przebieg ukończony”; strona do niej — „example-story-page”. Najpierw utwórz stronę (adres), wpisz go w "presentation", potem importuj.'
  };
  for (const [id, name] of [['scheme-lexicon', 'lexicon.json'], ['scheme-fakty', 'fakty.json'], ['scheme-zbior', 'zbior.json'], ['scheme-boards', 'tablice.json'], ['scheme-wywod', 'wywod.json'], ['scheme-podstawy', 'podstawy.json'], ['scheme-dzielo', 'dzielo.json'], ['scheme-pytania', 'pytania.json'], ['example-atom', 'przyklad-atom.json'], ['example-generators', 'przyklad-generatory.json'], ['example-world', 'przyklad-swiat.json'], ['example-story-unit', 'przyklad-opowiesc.json'], ['example-adaptive', 'przyklad-adaptacyjny.json'], ['example-lesson', 'przyklad-lekcja.json'], ['example-unit', 'przyklad-jednostka.json']]) {
    const s = await schemeOf(name);
    list.push({
      id, group: id.startsWith('example') ? 'Przykłady' : 'Gotowe schematy baz wiedzy',
      title: `${id.startsWith('example') ? 'Przykład kursu' : 'Schemat'}: ${s.name}`,
      what: EXAMPLE_WHAT[id] ?? 'Gotowy schemat (rodzaje wpisów, szablony kart, sposoby dodawania, widoki) do zaimportowania w bazie wiedzy, zanim doda się wpisy.',
      where: `Plik templates/cogita/${name}; import: baza wiedzy → „Tworzenie” → „Import”.`,
      text: s.text,
      /* Ein Dokument zum Importieren bleibt ganz — in Teilen liesse es sich nicht einfügen. */
      whole: true
    });
  }
  /* 2026-11-03 — die Seite zur Welt des Wissens: der Baustein „Widok" als Krajobraz und „Punkty i seria". */
  list.push({
    id: 'example-world-page', group: 'Przykłady', title: 'Przykład strony: Świat wiedzy (krajobraz i punkty)',
    what: 'Strona do kursu „example-world”: moduł „Widok” w trybie "krajobraz" (krajobraz wiedzy odwiedzającego, z nagrodami kursu w trakcie nauki), „Punkty i seria” i krótki tekst. Po zaimportowaniu kursu wstaw w "library" identyfikator bazy wiedzy, w "view" — identyfikator widoku „Krajobraz wiedzy”, a w "rewards" — identyfikator nagród „Punkty świata wiedzy” (albo wybierz je w edytorze strony); "answers" puste — odpowiedzi idą tam, gdzie każe baza wiedzy.',
    where: 'Plik templates/cogita/przyklad-swiat-strona.json; import w Strony → strona → „Edytuj” → „JSON strony — eksport i import” (format „page”).',
    text: await file('przyklad-swiat-strona.json'),
    whole: true
  });
  /* 2026-11-03 (H) — die Seite zur Erzählung: Szenen, Knöpfe, echte Fragen, Tore, die Ścieżka. */
  list.push({
    id: 'example-story-page', group: 'Przykłady', title: 'Przykład strony: opowieść „Skąd się bierze deszcz” (prezentacja ze ścieżką)',
    what: 'Prezentacja do kursu „example-story-unit”: sceny start, wstęp, rozwidlenie z trzema przyciskami, trzy drogi z prawdziwymi pytaniami bazy ("question": "@opowiesc/q/…"), trzy sceny pomocy (zła odpowiedź prowadzi do własnego wyjaśnienia, nie do tego samego pytania), miejsce spotkania i koniec; bramki czytające znajomość (wstęp pomijany, gdy temat poznany; powrót do rozwidlenia, dopóki wszystkie trzy drogi nie są poznane), "about" scen wstępu i spotkania oraz moduł "path" ze ścieżką opowieści. Wstaw id bazy w "story.base" i "library" modułu "path", a id przebiegu w jego "flow".',
    where: 'Plik templates/cogita/przyklad-opowiesc-strona.json; import w Strony → strona → „Edytuj” → „JSON strony — eksport i import” (format „page”).',
    text: await file('przyklad-opowiesc-strona.json'),
    whole: true
  });
  /* 2026-11-28 — der Raum einer Szene: Ebenen in der Tiefe, eine Kamera, Tore (`presentation/space.ts`). */
  list.push({
    id: 'guide-space', group: 'Przewodniki dla AI', title: 'Przewodnik: przestrzeń w prezentacji (jedna kamera, płaszczyzny w głębi, brama)',
    what: 'Jak zbudować prezentację, w której widz jedzie przez przestrzeń: "space" sceny z płaszczyznami "back" / "subject" / "near" w odległości "depth", jedna kamera sterowana przewijaniem (k = depth / (depth − kamera), wszystko wokół punktu zbiegu "focus"), spoczynek sceny i droga "travel", przejście "change": "travel" — przez bramę ("gate": otwór w % obrazu, następna scena za nim) albo przenikanie w ruchu, teksty jako warstwa interfejsu (nigdy dwa naraz), telefon ("crop", "tall"), mniej ruchu, przygotowanie obrazów (czyste płyty, PNG pierwszego planu wychodzące poza ekran, brama), kontrole importu i podglądu, ograniczenia, minimalny przykład; pełny przykład: „example-space-page”.',
    where: 'Plik templates/cogita/przestrzen-AI.md; import jako „page”; podgląd: MCP recreatio-preview → preview_motion (klatki pośrednie i „Spatial planes per frame”).',
    text: await file('przestrzen-AI.md')
  });
  list.push({
    id: 'example-space-page', group: 'Przykłady', title: 'Przykład strony: droga do kościoła (przestrzeń, przenikanie w ruchu, brama do nawy)',
    what: 'Prezentacja z trzema przestrzeniami i spokojną sceną końcową: krajobraz (czysta płyta "clean", wycięty kościół "subject", gałęzie "near"), "travel" bez bramy do fasady (przenikanie w ruchu), fasada z bramą "gate" w kształcie łuku, "travel" przez portal do nawy (ołtarz, filary), "dissolve" do zapisów; "tall" dla telefonu; obrazy jako "page-image:@klucz" z opisami w "images".',
    where: 'Plik templates/cogita/przyklad-przestrzen-strona.json; import w Strony → strona → „Edytuj” → „JSON strony — eksport i import” (format „page”).',
    text: await file('przyklad-przestrzen-strona.json'),
    whole: true
  });
  /* 2026-12-06 (C49) — die Vorlage eines Werks und die fertigen Vorlagen (templates/scriptorium/*.json — der Ordner darf fehlen). */
  list.push({
    id: 'work-template', group: 'Skryptorium', title: 'Szablon dzieła — poziomy, role, rodzaje fragmentów, reguły, szablony jednostek, rodzaje wiedzy',
    what: 'Początkowy kształt dzieła (kazanie, lekcja, artykuł, książka, praca naukowa, powieść, cykl albo własny): poziomy, role, pierwsze części, rodzaje fragmentów z wymaganiami (źródło z miejscem, pełny tekst, wcześniejsza część, wpis wiedzy), rodzaj domyślny, reguły z uzasadnieniem, szablony jednostek, druk i rodzaje bazy wiedzy dzieła. Bez treści.',
    where: 'Skryptorium → nowe dzieło → szablon; własny szablon: wpis „Szablon dzieła” (worktemplate) z tym dokumentem w polu „doc”.',
    text: WORK_TEMPLATE_TEXT
  });
  let readyFiles = [];
  try { readyFiles = (await readdir('../templates/scriptorium')).filter((n) => n.endsWith('.json')).sort(); } catch { readyFiles = []; }
  for (const name of readyFiles) {
    const text = (await readFile(`../templates/scriptorium/${name}`, 'utf8')).replace(/\r\n/g, '\n');
    let doc;
    try { doc = JSON.parse(text); } catch { continue; }
    if (doc?.format !== 'recreatio/work-template') continue;
    const key = name.replace(/\.json$/, '');
    list.push({
      id: `example-work-${key}`, group: 'Skryptorium', title: `Gotowy szablon dzieła: ${doc.name ?? key}`,
      what: `${doc.says ?? ''} Gotowy szablon w formacie „work-template” (po polsku; aplikacja daje go w języku dzieła).`.trim(),
      where: `Plik templates/scriptorium/${name}; w aplikacji: Skryptorium → nowe dzieło → szablon „${doc.name ?? key}”.`,
      text, whole: true
    });
  }
  /* 2026-12-20 — die vier Fälle der Kazania (templates/sermons, aus scripts/sermon-cases.mjs) als ganze Beispiele des Formats „scriptorium". */
  for (const [key, says] of [['niedziela', 'kazanie tylko z nagrania: transkrypcja, konspekt, sprostowania z czasem, tagi, materiał'], ['rekolekcje', 'rekolekcje 4 dni × 3 grupy i jedno kazanie tylko dla mężczyzn; części wspólne raz przy całości i przy dniu'], ['roraty', 'Roraty: 20 dni jednej historii, postacie i symbole raz'], ['pogrzeb', 'kazanie ogólne z cytatem ze źródła w Bibliotece'], ['tafla-2026-06-07', 'Tafla: plan 17 punktów, grupy, powiązania, uwagi „Do poprawki”, dwa wygłoszenia z pokryciem (2026-12-23)'], ['droga', 'miejsca posługi (station) i tekst bez miejsca, któremu miejsce wynika ze stacji (2026-12-23)'], ['rodzaje-tekstow', 'zestaw startowy rodzajów tekstów: artykuł, nabożeństwo, rozważanie dnia, katecheza, wywiad, karta (2026-12-23)']]) {
    list.push({
      id: `example-sermon-${key}`, group: 'Skryptorium', title: `Przykład kazań: ${key}`, what: `Gotowy dokument w formacie „scriptorium” — ${says} (treść wymyślona).`,
      where: `Plik templates/sermons/${key}.json; w aplikacji: Skryptorium → „Import / eksport”.`, text: (await readFile(`../templates/sermons/${key}.json`, 'utf8')).replace(/\r\n/g, '\n'), whole: true
    });
  }
  const contextual = [
    { title: 'Tekst konkretnego dzieła', where: 'Biblioteka → dzieło → „Tekst źródła” → „Dodaj tekst (JSON)”.', why: 'Polecenie zawiera klucz i sposób liczenia miejsc tego dzieła; ogólny format to „source-text”.' },
    { title: 'Wygłoszenie z nagrania albo zapisu (Skryptorium)', where: 'Skryptorium → wygłoszenie → „Z nagrania albo zapisu — przez AI we własnym czacie”.', why: 'Polecenie zawiera plan wygłoszonego tekstu z identyfikatorami jego punktów; zwracany dokument ma format „scriptorium”.' },
    { title: 'Moduł strony innego rodzaju niż formularz', where: 'Strony → strona → moduł → „JSON tego modułu”; Moduły → „JSON modułu”.', why: 'Format każdego rodzaju modułu jest częścią „page” (spis treści jej pierwszej części wskazuje, gdzie który).' }
  ];
  const formats = list.map(({ text, whole, ...rest }) => ({ ...rest, size: text.length, ...(whole === true ? { parts: [text.trimEnd()], contents: [] } : partsOf(text)) }));
  return { about: `Formaty JSON importów Recreatio, wygenerowane z aplikacji (frontend/scripts/import-formats.mjs). ${IMPORT_NOTE}`, formats, contextual };
}

/** 2026-12-27 — both guides filled in; the app keeps them too (its button copies them): `GUIDES`. */
const GUIDES = 'src/app/scriptorium/sermons/guides.json';
let sermonGuidesMade = null;
async function sermonGuides(fill) {
  const read = async (name) => fill((await readFile(`../templates/${name}`, 'utf8')).replace(/\r\n/g, '\n'));
  sermonGuidesMade = { sermon: await read('sermons/kazanie-AI.md'), boards: await read('cogita/tablice-AI.md'), kinds: JSON.parse(await readFile('../templates/cogita/tablice.json', 'utf8')).kinds };
  return sermonGuidesMade;
}

export const render = (doc) => `${JSON.stringify(doc, null, 1)}\n`;

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const next = render(await formats());
  const guidesNext = `${JSON.stringify(sermonGuidesMade, null, 1)}\n`;
  let guidesHad = '';
  try { guidesHad = (await readFile(GUIDES, 'utf8')).replace(/\r\n/g, '\n'); } catch { /* not written yet */ }
  if (!process.argv.includes('--check') && guidesHad !== guidesNext) await writeFile(GUIDES, guidesNext);
  let had = '';
  try { had = (await readFile(OUT, 'utf8')).replace(/\r\n/g, '\n'); } catch { had = ''; }
  if (process.argv.includes('--check')) {
    const same = next === had && guidesNext === guidesHad;
    console.log(same ? 'Formaty importu dla MCP stimmen.' : 'ImportFormats.json weicht von der App ab — node scripts/import-formats.mjs');
    process.exit(same ? 0 : 1);
  }
  await writeFile(OUT, next);
  const sizes = JSON.parse(next).formats.map((f) => `${f.id} ${Math.round(f.size / 1024)}k/${f.parts.length}`).join(', ');
  console.log(`${next === had ? 'War schon aktuell' : 'Neu geschrieben'}: ${OUT} — ${sizes}`);
}
