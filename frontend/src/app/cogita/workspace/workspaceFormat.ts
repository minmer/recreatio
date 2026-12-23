/* i18n-ignore-file */
/**
 * 2026-12-13 — DER ABSCHNITT „Workspaces" der Beschreibung des Kursformats (documentation/cogita-workspaces/DESIGN.md §2, P4): ein Arkusz
 * als Arbeitsraum für ein Problem — Auftrag, Material (später offen), Methoden, Aufgaben mit ausdrücklichen Voraussetzungen, geprüfte
 * Befunde, Ergebnis, Bewertung. Jeder Schlüssel mit seiner Bedeutung (`locales/<lang>/cogitaDataFormat.json` unter `workspaces.*`) und EIN
 * kleines Beispiel (`WORKSPACE_EXAMPLE`, geprüft in `scripts/app-workspace-print-check.mjs`): eine Baza mit einem Turm, einer Folie, drei
 * Gruppen mit je einer Basisfrage und einem Arbeitsraum, dessen Fragen gebunden sind ("scope": "worksheet"). Das Beispiel ist Daten
 * (polnischer Inhalt wie die übrigen Beispiele des Formats), keine Oberfläche; der Leitfaden dazu ist `templates/cogita/warsztaty-AI.md`.
 */

import { t } from '../../core/i18n';

const COURSE_FORMAT = 'recreatio.cogita.course';

const P = '@warsztat';
const T_PH = `${P}/t/ph`;
const S_PH = `${P}/s/skala-ph`;
const WS = `${P}/ark/deszczowka`;
const G_PH = 'warsztat/ph';
const G_ODCZYN = 'warsztat/odczyn';
const G_DESZCZ = 'warsztat/deszcz';

type Data = Record<string, unknown>;
const question = (ref: string, data: Data) => ({ ref: `${P}/q/${ref}`, kind: 'question', data });
const bound = (ref: string, data: Data) => question(ref, { ...data, scope: 'worksheet', owner: WS });

/**
 * Ein kleiner Arbeitsraum mit jedem Schlüssel: Auftrag, gemeinsame Daten, Material (Text, Bild als angegebenes Medium, Tabelle erst nach
 * einer Aufgabe, Werte, eine Stelle der Bibliothek), eine Methode mit Turm, Gruppe, Folie und Quelle, Befunde (Zahl, Wahl, Schluss mit
 * `verify: "own"`, ein gegebener Messwert), zwei unabhängige Aufgaben und eine, die einen Befund braucht (Inhalt der Reihe nach:
 * Erklärung, Material, Frage, Rückmeldung bei richtig/falsch, Schluss), das Ergebnis mit Frage, eigenem Text und Musterlösung.
 */
export const WORKSPACE_EXAMPLE: Readonly<Record<string, unknown>> = {
  format: COURSE_FORMAT,
  version: 1,
  name: 'Deszczówka w ogrodzie — przykład warsztatu',
  kinds: [
    { ref: `${P}/k/temat`, name: 'Temat nauki', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }] },
    { ref: `${P}/k/slajd`, name: 'Slajd', label: '{tytul}', fields: [
      { key: 'tytul', label: 'Tytuł', type: 'line' },
      { key: 'tekst', label: 'Tekst', type: 'markup' },
      { key: 'o_czym', label: 'O czym', type: 'ref', to: [`${P}/k/temat`], multi: true }
    ] }
  ],
  entities: [
    { ref: T_PH, kind: `${P}/k/temat`, data: { nazwa: 'Odczyn i pH' } },
    { ref: S_PH, kind: `${P}/k/slajd`, data: { tytul: 'Skala pH', tekst: 'pH poniżej 7 — odczyn kwasowy, 7 — obojętny, powyżej 7 — zasadowy. Każdy stopień w dół to dziesięć razy więcej jonów $H^+$.', o_czym: [T_PH] } },
    /* Warstwa podstawowa: w każdej grupie pytanie "base" — to samo z innymi danymi. */
    question('ph-baza', {
      form: 'number', calculator: false, prompt: 'Pasek wskaźnika w soku z cytryny przybrał kolor czerwony odpowiadający pH 2,4. Zapisz pH.', answers: ['2,4'], tolerance: 0.1,
      explain: [S_PH], about: [T_PH], group: G_PH
    }),
    question('odczyn-baza', {
      form: 'one', prompt: 'Roztwór ma pH 9. Jaki ma odczyn?', options: ['zasadowy', 'kwasowy', 'obojętny'], correct: [0],
      feedback: ['Tak — powyżej 7.', 'Kwasowy jest poniżej 7.', 'Obojętny ma dokładnie 7.'], explain: [S_PH], about: [T_PH], group: G_ODCZYN
    }),
    question('deszcz-baza', {
      form: 'one', prompt: 'Dlaczego nawet czysty deszcz ma pH nieco poniżej 7?', options: ['Rozpuszcza dwutlenek węgla z powietrza', 'Zawiera sól z morza', 'Jest zimny'], correct: [0],
      feedback: ['Tak — powstaje słaby kwas węglowy.', 'Sól nie zmienia odczynu.', 'Temperatura nie robi z wody kwasu.'], about: [T_PH], group: G_DESZCZ
    }),
    /* Pytania warsztatu: "scope": "worksheet", "owner" = warsztat, każde w grupie z pytaniem "base". */
    bound('ws-ph', { form: 'number', calculator: false, prompt: 'Odczytaj z pomiaru pH próbki A (deszczówka z beczki).', answers: ['4,2'], tolerance: 0.1, about: [T_PH], group: G_PH }),
    bound('ws-odczyn', {
      form: 'one', prompt: 'Jaki odczyn ma próbka A?', options: ['kwasowy', 'obojętny', 'zasadowy'], correct: [0],
      feedback: ['Tak.', 'Obojętny ma pH 7.', 'Zasadowy ma pH powyżej 7.'], about: [T_PH], group: G_ODCZYN
    }),
    bound('ws-przyczyna', {
      form: 'one', prompt: 'Co najlepiej tłumaczy tak niskie pH deszczówki po burzy?', options: ['Tlenki siarki i azotu z powietrza nad miastem', 'Nawóz wapniowy w ogrodzie', 'Woda z wodociągu'], correct: [0],
      feedback: ['Tak — kwaśny deszcz.', 'Wapń podnosi pH, a nie obniża.', 'Woda z wodociągu ma odczyn bliski obojętnego.'], about: [T_PH], group: G_DESZCZ
    }),
    bound('ws-norma', { form: 'truefalse', prompt: 'Czy deszczówka z beczki nadaje się do podlewania storczyków (pH 5,5–6,5)?', value: false, about: [T_PH], group: G_ODCZYN })
  ],
  media: [{ ref: `${P}/m/skala`, name: 'Skala barw wskaźnika uniwersalnego', mime: 'image/webp', package: 'media/skala.webp' }],
  worksheets: [{
    ref: WS, name: 'Deszczówka w ogrodzie', subject: 'chemia',
    brief: {
      role: 'Laborant ogrodu botanicznego', objective: 'Ustal, czy deszczówka z beczki nadaje się do podlewania storczyków.',
      context: 'Po burzy ogrodnik zebrał deszczówkę do beczki. Storczyki źle znoszą wodę o odczynie poza zakresem pH 5,5–6,5.',
      constraints: ['Masz tylko wskaźnik uniwersalny i pehametr.'], success: ['pH odczytane z dokładnością do 0,1', 'opinia poparta pomiarem i przyczyną']
    },
    data: [{ symbol: 'pH_{min}', name: 'najniższe pH dla storczyków', value: 5.5 }],
    resources: [
      { id: 'r-procedura', name: 'Procedura pomiaru', kind: 'document', text: '1. Zanurz pasek wskaźnika na 2 s.\n2. Porównaj barwę ze skalą.\n3. Potwierdź pehametrem.' },
      { id: 'r-skala', name: 'Skala barw', kind: 'image', media: `${P}/m/skala` },
      { id: 'r-pomiary', name: 'Pomiary pehametrem', kind: 'dataset', table: { columns: ['próbka', 'pH'], rows: [['A — beczka', 4.2], ['B — wodociąg', 7.1]] }, needs: ['t-odczyt'] },
      { id: 'r-normy', name: 'Wymagania roślin', kind: 'reference', values: [{ symbol: 'pH', name: 'storczyki', value: '5,5–6,5' }, { symbol: 'pH', name: 'borówki', value: '4,0–5,5' }] },
      { id: 'r-podrecznik', name: 'Podręcznik: kwaśne deszcze', kind: 'passage', passage: { work: '@lib/chemia-podrecznik', locator: 's. 41' } }
    ],
    methods: [{
      id: 'm-ph', name: 'Pomiar pH', text: 'Wskaźnik daje przybliżenie, pehametr — wynik z dokładnością do 0,1.',
      towers: [T_PH], groups: [G_PH], slides: [S_PH], sources: [{ work: '@lib/chemia-podrecznik', locator: 's. 38' }]
    }],
    findings: [
      { id: 'f-ph', name: 'pH próbki A', type: 'number', task: 't-odczyt', question: `${P}/q/ws-ph` },
      { id: 'f-temp', name: 'Temperatura wody', type: 'measurement', unit: '°C', task: 't-odczyt', value: 18, note: 'podał ogrodnik' },
      { id: 'f-odczyn', name: 'Odczyn próbki A', type: 'classification', task: 't-odczyn', question: `${P}/q/ws-odczyn`,
        statement: 'Próbka A ma odczyn {{value}} (pH {{finding:f-ph}}).' },
      { id: 'f-przyczyna', name: 'Przyczyna', type: 'conclusion', task: 't-przyczyna', question: `${P}/q/ws-przyczyna`, verify: 'own',
        statement: 'Najbardziej prawdopodobna przyczyna: {{value}}.' }
    ],
    phases: [{
      id: 'p1', name: 'Badanie', purpose: 'core',
      tasks: [
        {
          id: 't-odczyt', title: 'Zmierz pH', uses: ['r-procedura', 'r-skala'], methods: ['m-ph'], towers: [T_PH], groups: [G_PH],
          content: [{ text: 'Wykonaj pomiar według procedury.' }, { resource: 'r-skala' }, { question: `${P}/q/ws-ph`, label: 'pH próbki A', finding: 'f-ph' }],
          hints: ['Barwa pomarańczowa to pH około 4.'], space: 2
        },
        {
          id: 't-odczyn', title: 'Nazwij odczyn', needs: ['f-ph'], uses: ['r-pomiary'], towers: [T_PH], groups: [G_ODCZYN], complete: 'correct',
          content: [
            { text: 'Twoje pH: {{finding:f-ph}}.' }, { question: `${P}/q/ws-odczyn` },
            { text: 'Dobrze — poniżej 7.', role: 'feedback', when: 'right' }, { text: 'Gdzie na skali leży 7?', role: 'feedback', when: 'wrong' },
            { text: 'Im niższe pH, tym bardziej kwasowy roztwór.', role: 'conclusion' }
          ]
        },
        {
          id: 't-przyczyna', title: 'Znajdź przyczynę', uses: ['r-podrecznik'], methods: ['m-ph'], towers: [T_PH], groups: [G_DESZCZ], weight: 2,
          content: [{ slides: [S_PH] }, { question: `${P}/q/ws-przyczyna` }]
        }
      ]
    }],
    deliverable: {
      title: 'Opinia dla ogrodnika', text: 'Napisz dwa zdania: czy podlewać storczyki deszczówką i dlaczego.', findings: ['f-ph', 'f-odczyn', 'f-przyczyna', 'f-temp'],
      content: [{ question: `${P}/q/ws-norma` }], write: true,
      model: 'Nie: deszczówka ma pH 4,2 (odczyn kwasowy) przez tlenki siarki i azotu z powietrza; storczyki potrzebują pH 5,5–6,5.', space: 6
    }
  }]
};

/* -- Der Text ---------------------------------------------------------------------------------------------------------------------- */

const KEYS = [
  's00Title', 's01Head', 's02Layers', 's03Brief', 's04Resources', 's05Methods', 's06Tasks', 's07Content', 's08Findings', 's09Verified',
  's10Deliverable', 's11Assessment', 's20Provenance', 's21Status', 's22Criteria', 's23Assembly', 's24Teach', 's25Labs', 's12Graph', 's13Ids', 's14Questions', 's15Print', 's16Checks', 's17Setup', 's18Guide', 's19Example'
] as const;

/** Der Abschnitt „Workspaces" (in der Sprache, die beim Lesen gilt — nie beim Laden des Moduls). */
export const workspacesDescription = (): string => [...KEYS.map((key) => t(`cogitaDataFormat.workspaces.${key}`)), JSON.stringify(WORKSPACE_EXAMPLE)].join('\n');
