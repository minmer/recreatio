/* i18n-ignore-file */
/**
 * 2026-12-11 — DER TEIL „Warstwy" der Beschreibung des Kursformats (`courseDescription` in `json.ts`, D36; MCP `get_import_format`
 * "knowledge-base"): der Kontext einer Frage ("scope", "owner"), Medien, Odcinki (Segmente, Marken, Haltepunkte, Fragen an Zeitpunkten),
 * Arkusze (gemeinsame Daten, Phasen, Aufgaben mit Schritten), das ZIP-Paket, die Prüfungen und die
 * Abschrift für MCP — jeder Schlüssel mit seiner Bedeutung und EIN vollständiges Beispiel (`LAYERS_EXAMPLE`, geprüft in
 * `scripts/app-layers-format-check.mjs`). Die Sätze stehen in `locales/<lang>/cogitaDataFormat.json` unter `layers.*`; das Beispiel
 * ist Daten (polnischer Inhalt wie die übrigen Beispiele des Formats), keine Oberfläche.
 * 2026-12-26 (guide-good-world 1.7, 1.15) — die Beispiele zeigen nur, was gebaut wird: die Stunde ist eine Geschichte mit Lehrkraft
 * ("use": "lesson"), wer spricht, steht im Text. Zajęcia ("classSessions"), "speaker" und die Art „Postać“ werden weiter gelesen;
 * ihren Import und Export prüft `scripts/app-layers-format-check.mjs` an einem alten Dokument.
 */

import { t } from '../../core/i18n';
import { workspacesDescription } from '../workspace/workspaceFormat';

const COURSE_FORMAT = 'recreatio.cogita.course';

/* -- Das Beispiel ---------------------------------------------------------------------------------------------------------------- */

const P = '@warstwy';
const T_NEWTON = `${P}/t/newton2`;
const T_ORBITA = `${P}/t/orbita`;
const S_NEWTON = `${P}/s/newton2`;
const S_ORBITA = `${P}/s/orbita`;
const EP = `${P}/ep/iss`;
const EP_FILM = `${P}/ep/iss-film`;
const WS = `${P}/ark/iss`;
const EP_LEKCJA = `${P}/ep/lekcja`;
const F_LEKCJA = `${P}/f/lekcja`;
const G_SILA = 'warstwy/sila';
const G_PRZYSP = 'warstwy/przyspieszenie';
const G_ORBITA = 'warstwy/orbita';

type Data = Record<string, unknown>;
const question = (ref: string, data: Data) => ({ ref: `${P}/q/${ref}`, kind: 'question', data });

/**
 * Eine kleine, vollständige Welt mit allen drei Schichten: zwei Türme mit je einer Folie, drei Gruppen mit je einer Basisfassung,
 * gebundene Fassungen der Erzählung (Odcinek) und des Arbeitsblatts (Arkusz), eine Stunde (dieselben Türme, mit Lehrkraft: Abstimmung,
 * Erklärung des Fehlers, Turmfrage), drei Medien (zwei Segmente und ein Film mit Marken) — das `course.json` eines ZIP-Pakets mit `media/…`.
 */
export const LAYERS_EXAMPLE: Readonly<Record<string, unknown>> = {
  format: COURSE_FORMAT,
  version: 1,
  name: 'Misja ISS — przykład warstw',
  kinds: [
    { ref: `${P}/k/temat`, name: 'Temat nauki', label: '{nazwa}', fields: [
      { key: 'nazwa', label: 'Nazwa', type: 'line' },
      { key: 'wymaga', label: 'Wymaga', type: 'ref', to: [`${P}/k/temat`], multi: true, prerequisite: 'up' }
    ] },
    { ref: `${P}/k/slajd`, name: 'Slajd', label: '{tytul}', fields: [
      { key: 'tytul', label: 'Tytuł', type: 'line' },
      { key: 'tekst', label: 'Tekst', type: 'markup' },
      { key: 'o_czym', label: 'O czym', type: 'ref', to: [`${P}/k/temat`], multi: true }
    ] }
  ],
  entities: [
    /* Warstwa podstawowa: wieże, slajdy, pytania "base" (bez "scope"). */
    { ref: T_NEWTON, kind: `${P}/k/temat`, data: { nazwa: 'Druga zasada dynamiki' } },
    { ref: T_ORBITA, kind: `${P}/k/temat`, data: { nazwa: 'Ruch po orbicie', wymaga: [T_NEWTON] } },
    { ref: S_NEWTON, kind: `${P}/k/slajd`, data: { tytul: 'Siła, masa i przyspieszenie', tekst: 'Wypadkowa siła nadaje ciału przyspieszenie: $F = m \\cdot a$. Ta sama siła rozpędza lekkie ciało szybciej niż ciężkie.', o_czym: [T_NEWTON] } },
    { ref: S_ORBITA, kind: `${P}/k/slajd`, data: { tytul: 'Dlaczego stacja nie spada', tekst: 'Stacja spada cały czas — ale leci tak szybko w bok, że Ziemia „ucieka” spod niej. Grawitacja nie znika: zakrzywia tor w okrąg.', o_czym: [T_ORBITA] } },
    /* Slajdy pomocy: jeden na typowy błąd, mówi DLACZEGO. */
    { ref: `${P}/s/pomoc-grawitacja`, kind: `${P}/k/slajd`, data: { tytul: 'Grawitacja sięga daleko', tekst: 'Na wysokości stacji grawitacja to wciąż ok. 90 % ziemskiej. Astronauta unosi się nie dlatego, że jej nie ma, lecz dlatego, że spada razem ze stacją — tak samo szybko jak ona.', o_czym: [T_ORBITA] } },
    { ref: `${P}/s/pomoc-orbita`, kind: `${P}/k/slajd`, data: { tytul: 'Spadać i nie spaść', tekst: 'Bez silników stacja leci dalej w bok, bo nic jej nie hamuje. Grawitacja ściąga ją w dół dokładnie tak szybko, jak Ziemia zakrzywia się pod nią — dlatego stale mija Ziemię.', o_czym: [T_ORBITA] } },
    question('winda', {
      form: 'number', calculator: 'basic', prompt: 'Winda o masie 800 kg przyspiesza w górę o 1,5 m/s². Jaka wypadkowa siła na nią działa?', answers: ['1200'], unit: 'N', tolerance: 0.02, relative: true,
      explanation: '$F = m \\cdot a = 800 \\cdot 1{,}5 = 1200$ N.', explain: [S_NEWTON], about: [T_NEWTON], group: G_SILA
    }),
    question('wozek', {
      form: 'one', prompt: 'Na wózek o masie 2 kg działa wypadkowa siła 6 N. Jakie ma przyspieszenie?', options: ['3 m/s²', '12 m/s²', '0,33 m/s²'], correct: [0],
      feedback: ['Tak: $a = F / m = 6 / 2$.', 'To iloczyn siły i masy — przyspieszenie to iloraz.', 'To masa przez siłę — odwrotnie.'], tags: ['', 'mnozy-zamiast-dzielic', 'odwraca-iloraz'],
      explain: [S_NEWTON], about: [T_NEWTON], group: G_PRZYSP
    }),
    question('orbita', {
      form: 'one', prompt: 'Dlaczego satelita na orbicie nie spada na Ziemię?', options: ['Spada, ale leci tak szybko w bok, że stale mija Ziemię', 'Na tej wysokości nie ma grawitacji', 'Silniki stale go podtrzymują'], correct: [0],
      feedback: ['Tak: grawitacja zakrzywia jego tor w okrąg.', 'Grawitacja na wysokości ISS to ok. 90 % ziemskiej.', 'Na orbicie silniki są wyłączone — korekty to rzadkie impulsy.'], tags: ['', 'brak-grawitacji', 'silniki-podtrzymuja'],
      explain: [S_ORBITA], about: [T_ORBITA], group: G_ORBITA
    }),
    /* Warstwa narracyjna: konkretny przypadek z opowieści — ta sama zasada, inne dane; liczy się dla grupy. */
    question('iss-rakieta', {
      form: 'number', calculator: 'basic', prompt: 'Rakieta z załogą na ISS ma masę 300 t i tuż po starcie przyspiesza o 5 m/s². Jaka wypadkowa siła na nią działa?', answers: ['1500'], unit: 'kN', tolerance: 0.02, relative: true,
      explanation: '$F = 300\\,000 \\cdot 5 = 1\\,500\\,000$ N = 1500 kN.', about: [T_NEWTON], group: G_SILA, scope: 'narrative', owner: EP
    }),
    question('iss-silniki', {
      form: 'one', prompt: 'Załoga wyłącza silniki stacji na orbicie. Co dzieje się ze stacją?', options: ['Dalej okrąża Ziemię', 'Zaczyna spadać prosto w dół', 'Zatrzymuje się w miejscu'], correct: [0],
      feedback: ['Tak — nic jej nie hamuje, a grawitacja dalej zakrzywia tor.', 'Leci tak szybko w bok, że stale mija Ziemię.', 'Bez siły hamującej prędkość zostaje.'], tags: ['', 'silniki-podtrzymuja', 'brak-ruchu-bez-sily'],
      about: [T_ORBITA], group: G_ORBITA, scope: 'narrative', owner: EP
    }),
    /* Arkusz: kroki pośrednie, wartość końcowa, wzór z klocków, samosprawdzenie — każde pytanie raz, druk i aplikacja czytają te same. */
    question('ark-sila', {
      form: 'number', calculator: 'basic', prompt: 'Rakieta o masie 300 t przyspiesza o 4 m/s². Jaka wypadkowa siła na nią działa?', answers: ['1200'], unit: 'kN', tolerance: 0.02, relative: true, sigFigs: [2, 4],
      about: [T_NEWTON], group: G_SILA, scope: 'worksheet', owner: WS
    }),
    question('ark-przyspieszenie', {
      form: 'number', calculator: 'basic', prompt: 'Po odrzuceniu zbiorników masa rakiety spada do 200 t, a wypadkowa siła zostaje ta sama (1200 kN). Jakie jest teraz przyspieszenie?', answers: ['6'], unit: 'm/s²', tolerance: 0.05, relative: true, sigFigs: [1, 3],
      about: [T_NEWTON], group: G_PRZYSP, scope: 'worksheet', owner: WS
    }),
    question('ark-wzor', {
      form: 'build', prompt: 'Ułóż wzór na przyspieszenie z siły i masy.', items: ['$a$', '$=$', '$F$', '$/$', '$m$'], extra: ['$\\cdot$'], preview: 'math',
      about: [T_NEWTON], group: G_PRZYSP, scope: 'worksheet', owner: WS
    }),
    question('ark-kapsula', {
      form: 'number', calculator: 'basic', prompt: 'Ta sama siła 1200 kN działałaby na samą kapsułę o masie 12 t. Jakie byłoby przyspieszenie?', answers: ['100'], unit: 'm/s²', tolerance: 0.05, relative: true,
      about: [T_NEWTON], group: G_PRZYSP, scope: 'worksheet', owner: WS
    }),
    /* Lekcja: głosowanie klasy — "use": "lesson", bez "about" i bez grupy; nigdy się nie liczy. Każda zła odpowiedź to typowy błąd. */
    question('lekcja-grawitacja', {
      form: 'one', prompt: 'Astronauta unosi się w stacji kosmicznej. Czy działa na niego grawitacja Ziemi?', options: ['Tak, prawie tak samo jak na Ziemi', 'Nie, w kosmosie jej nie ma', 'Tylko gdy stacja stoi'], correct: [0],
      feedback: ['Tak — unosi się, bo spada razem ze stacją.', 'Grawitacja sięga daleko; na wysokości ISS to ok. 90 %.', 'Stacja nigdy nie stoi — gdyby stała, spadłaby.'], tags: ['', 'brak-grawitacji', 'brak-ruchu-bez-sily'],
      use: 'lesson'
    })
  ],
  media: [
    { ref: `${P}/m/iss-1`, name: 'Misja ISS — część 1: start', mime: 'audio/mpeg', duration: 84, package: 'media/iss-1.mp3' },
    { ref: `${P}/m/iss-2`, name: 'Misja ISS — część 2: orbita', mime: 'audio/mpeg', duration: 95, package: 'media/iss-2.mp3' },
    { ref: `${P}/m/iss-film`, name: 'Misja ISS — film', mime: 'video/mp4', duration: 240, package: 'media/iss-film.mp4' }
  ],
  episodes: [
    {
      ref: EP, name: 'Misja ISS', kind: 'audio', description: 'Słuchowisko: start rakiety i pierwsza doba na orbicie.', towers: [T_NEWTON, T_ORBITA], needs: [], introduces: [T_NEWTON, T_ORBITA],
      segments: [
        { id: 's1', name: 'Start', media: `${P}/m/iss-1`, links: { towers: [T_NEWTON], groups: [G_SILA, G_PRZYSP], slides: [S_NEWTON] } },
        { id: 's2', name: 'Na orbicie', media: `${P}/m/iss-2`, links: { towers: [T_ORBITA], groups: [G_ORBITA], slides: [S_ORBITA] } }
      ],
      checkpoints: [{ id: 'c1', after: 's1', name: 'Po starcie' }, { id: 'c2', after: 's2', name: 'Na orbicie' }],
      questions: [{ question: `${P}/q/iss-rakieta`, after: 's1' }, { question: `${P}/q/iss-silniki`, at: '2:30' }]
    },
    {
      ref: EP_FILM, name: 'Misja ISS — film', kind: 'video', towers: [T_NEWTON, T_ORBITA], needs: [T_NEWTON], introduces: [T_ORBITA], media: `${P}/m/iss-film`,
      segments: [{ id: 'start', name: 'Start', from: '0:00', to: '1:50' }, { id: 'orbita', name: 'Orbita', from: '1:50', to: '4:00' }],
      markers: [
        { id: 'k1', at: '0:40', links: { towers: [T_NEWTON], groups: [G_SILA], slides: [S_NEWTON] } },
        { id: 'k2', at: '2:10', links: { towers: [T_ORBITA], groups: [G_ORBITA], slides: [S_ORBITA] } }
      ],
      checkpoints: [{ id: 'c1', at: '1:50', name: 'Po starcie' }, { id: 'c2', at: '3:50', groups: [G_ORBITA] }]
    },
    { ref: EP_LEKCJA, name: 'Lekcja: Misja ISS', kind: 'story', description: 'Tylko z nauczycielem: głosowanie, wyjaśnienie, pytanie sprawdzające.', towers: [T_ORBITA], needs: [T_NEWTON], introduces: [T_ORBITA], flow: F_LEKCJA }
  ],
  worksheets: [
    {
      ref: WS, name: 'Misja ISS — arkusz', subject: 'fizyka', story: 'Jesteś inżynierem lotu. Zanim rakieta wystartuje do stacji, sprawdź jej liczby.',
      data: [
        { symbol: 'g', name: 'przyspieszenie ziemskie', value: 9.81, unit: 'm/s²' },
        { symbol: 'm', name: 'masa rakiety przy starcie', value: 300, unit: 't' }
      ],
      phases: [
        {
          id: 'p1', name: 'Start', purpose: 'core', intro: 'Druga zasada dynamiki: $F = m \\cdot a$.',
          tasks: [{
            id: 't1', title: 'Siła i przyspieszenie', text: 'Rakieta przyspiesza o 4 m/s², potem odrzuca zbiorniki.', towers: [T_NEWTON], groups: [G_SILA, G_PRZYSP],
            steps: [{ label: 'wypadkowa siła', question: `${P}/q/ark-sila` }], final: `${P}/q/ark-przyspieszenie`, formula: `${P}/q/ark-wzor`,
            hints: ['Najpierw zamień tony na kilogramy.'], solution: '$F = 300\\,000 \\cdot 4 = 1\\,200\\,000$ N; $a = 1\\,200\\,000 / 200\\,000 = 6$ m/s².', space: 6
          }]
        },
        {
          id: 'p2', name: 'Kapsuła', purpose: 'application',
          tasks: [{
            id: 't2', title: 'Sama kapsuła', text: 'Policz na kartce, wpisz tylko wynik i porównaj z rozwiązaniem.', towers: [T_NEWTON], groups: [G_PRZYSP],
            steps: [], final: `${P}/q/ark-kapsula`, solution: '$a = 1\\,200\\,000 / 12\\,000 = 100$ m/s².', selfCheck: true
          }]
        }
      ]
    }
  ],
  /* Lekcja to opowieść grana z nauczycielem: najpierw głosowanie, potem wyjaśnienie dokładnie tego błędu, na końcu pytanie wieży. */
  flows: [{
    ref: F_LEKCJA, name: 'Lekcja: Misja ISS', use: 'lesson', look: 'reading', start: 'glosowanie',
    graph: {
      nodes: [
        { id: 'glosowanie', type: 'question', x: 0, y: 0, config: { of: `${P}/q/lekcja-grawitacja`, predict: true } },
        { id: 'pomoc1', type: 'show', x: 200, y: 60, config: { of: `${P}/s/pomoc-grawitacja`, remedial: true } },
        { id: 'orbita', type: 'show', x: 0, y: 120, config: { of: S_ORBITA } },
        { id: 'sprawdz', type: 'question', x: 0, y: 240, config: { of: `${P}/q/orbita` } },
        { id: 'pomoc2', type: 'show', x: 200, y: 300, config: { of: `${P}/s/pomoc-orbita`, remedial: true } },
        { id: 'koniec', type: 'end', x: 0, y: 360, config: {} }
      ],
      edges: [
        { id: 'e1', from: 'glosowanie', out: 'right', to: 'orbita', in: 'in' },
        { id: 'e2', from: 'glosowanie', out: 'wrong', to: 'pomoc1', in: 'in' },
        { id: 'e3', from: 'pomoc1', out: 'next', to: 'orbita', in: 'in' },
        { id: 'e4', from: 'orbita', out: 'next', to: 'sprawdz', in: 'in' },
        { id: 'e5', from: 'sprawdz', out: 'right', to: 'koniec', in: 'in' },
        { id: 'e6', from: 'sprawdz', out: 'wrong', to: 'pomoc2', in: 'in' },
        { id: 'e7', from: 'pomoc2', out: 'next', to: 'koniec', in: 'in' }
      ]
    }
  }]
};

/* -- Das kleine Beispiel der Geschichten ------------------------------------------------------------------------------------------- */

/*
 * 2026-12-13 (Geschichten, documentation/cogita-stories, P5) — EIN ODCINEK, DER EINEN ABLAUF SPIELT: ein Turm, eine Folie mit Ton, Bild,
 * Musik und Karaoke-Spannen, eine Frage der Erzählung im Namen einer Gestalt (vorgelesen), eine Reaktionsfolie nach „richtig",
 * nach „falsch" eine Hilfe und dann eine ANDERE Frage derselben Gruppe (S19: nie dieselbe Frage zweimal), nach dem zweiten Fehler eine Erklärung,
 * der Haltepunkt nach einem Schritt — das `course.json` eines ZIP-Pakets mit `media/…`.
 * Die Medien sind Angaben (S15: Dateien hängt der Eigentümer später an); ein zweites, kurzes Beispiel ist `example-story` (`story/storyExample.ts`).
 */
const O = '@jaskinia';
const T_WAPIEN = `${O}/t/wapien`;
const EP_STORY = `${O}/ep/jaskinia`;
const G_KWAS = 'jaskinia/rozpuszczanie';
const STORY_TEXT = 'Przewodnik świeci latarką na naciek. Skąd się tu wziął? — pyta Jan.';

export const STORY_FORMAT_EXAMPLE: Readonly<Record<string, unknown>> = {
  format: COURSE_FORMAT,
  version: 1,
  name: 'W jaskini — odcinek na przebiegu',
  kinds: [
    { ref: `${O}/k/temat`, name: 'Temat nauki', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }] },
    { ref: `${O}/k/slajd`, name: 'Slajd', label: '{tytul}', fields: [
      { key: 'tytul', label: 'Tytuł', type: 'line' },
      { key: 'tekst', label: 'Tekst', type: 'markup' },
      { key: 'o_czym', label: 'O czym', type: 'ref', to: [`${O}/k/temat`], multi: true }
    ] }
  ],
  entities: [
    { ref: T_WAPIEN, kind: `${O}/k/temat`, data: { nazwa: 'Wapień i kwas' } },
    { ref: `${O}/s/naciek`, kind: `${O}/k/slajd`, data: { tytul: 'Naciek', tekst: STORY_TEXT, o_czym: [T_WAPIEN] } },
    { ref: `${O}/s/dobrze`, kind: `${O}/k/slajd`, data: { tytul: 'Właśnie tak', tekst: '— Właśnie tak — kiwa głową przewodnik. — Deszcz niesie dwutlenek węgla i powoli rozpuszcza skałę.', o_czym: [T_WAPIEN] } },
    { ref: `${O}/s/pomoc`, kind: `${O}/k/slajd`, data: { tytul: 'Pomyśl o deszczu', tekst: 'Adrian szepcze: — Pomyśl, co deszcz zabiera z powietrza, zanim wsiąknie w skałę.', o_czym: [T_WAPIEN] } },
    { ref: `${O}/s/wyjasnia`, kind: `${O}/k/slajd`, data: { tytul: 'Przewodnik wyjaśnia', tekst: '— Deszcz zabiera z powietrza dwutlenek węgla — mówi przewodnik. — Taka woda to słaby kwas. Przez tysiące lat rozpuściła tę skałę.', o_czym: [T_WAPIEN] } },
    { ref: `${O}/q/deszcz`, kind: 'question', data: {
      form: 'one', prompt: 'Co sprawia, że woda deszczowa rozpuszcza wapień?', options: ['Rozpuszczony w niej dwutlenek węgla', 'Sól z powietrza', 'Niska temperatura'], correct: [0],
      feedback: ['Tak: woda z CO₂ to słaby kwas.', 'W deszczu prawie nie ma soli.', 'Zimno nie rozpuszcza skały.'], about: [T_WAPIEN], group: G_KWAS
    } },
    { ref: `${O}/q/jan-naciek`, kind: 'question', data: {
      form: 'one', prompt: 'Przewodnik: Jan, co wydrążyło tę jaskinię?', options: ['Woda deszczowa z dwutlenkiem węgla', 'Lawa wulkanu', 'Ludzie z kilofami'], correct: [0],
      feedback: ['Tak — przez tysiące lat.', 'W Ojcowie nie było wulkanów.', 'To naturalna jaskinia.'], about: [T_WAPIEN], group: G_KWAS, scope: 'narrative', owner: EP_STORY
    } }
  ],
  media: [
    { ref: `${O}/m/s01`, name: 'Naciek — narracja', mime: 'audio/mpeg', duration: 6, package: 'media/s01.mp3' },
    { ref: `${O}/m/q01`, name: 'Pytanie przewodnika', mime: 'audio/mpeg', duration: 4, package: 'media/q01.mp3' },
    { ref: `${O}/m/tlo`, name: 'Kapanie wody', mime: 'audio/mpeg', duration: 60, package: 'media/tlo.mp3' },
    { ref: `${O}/m/naciek`, name: 'Naciek w świetle latarki', mime: 'image/webp', package: 'media/naciek.webp' }
  ],
  flows: [{
    ref: `${O}/f/jaskinia`, name: 'W jaskini', use: 'episode', look: 'reading', start: 'naciek',
    graph: {
      nodes: [
        { id: 'naciek', type: 'show', x: 0, y: 0, config: {
          of: `${O}/s/naciek`, audio: `${O}/m/s01`, music: `${O}/m/tlo`, image: `${O}/m/naciek`, alt: 'Latarka oświetla biały naciek na ścianie jaskini',
          sync: [{ t: [0, 2.6], text: 'Przewodnik świeci latarką na naciek.' }, { t: [2.6, 5.4], text: 'Skąd się tu wziął? — pyta Jan.' }]
        } },
        { id: 'pytanie', type: 'question', x: 0, y: 120, config: { of: `${O}/q/jan-naciek`, audio: `${O}/m/q01` } },
        { id: 'pomoc', type: 'show', x: 200, y: 180, config: { of: `${O}/s/pomoc` } },
        /* Druga próba: INNE pytanie tej samej grupy (tu pytanie bazy), nigdy to samo drugi raz. */
        { id: 'znowu', type: 'question', x: 200, y: 240, config: { of: `${O}/q/deszcz` } },
        { id: 'wyjasnia', type: 'show', x: 200, y: 300, config: { of: `${O}/s/wyjasnia`, music: null } },
        { id: 'dobrze', type: 'show', x: 0, y: 240, config: { of: `${O}/s/dobrze`, music: null } },
        { id: 'koniec', type: 'end', x: 0, y: 360, config: {} }
      ],
      edges: [
        { id: 'e1', from: 'naciek', out: 'next', to: 'pytanie', in: 'in' },
        { id: 'e2', from: 'pytanie', out: 'right', to: 'dobrze', in: 'in' },
        { id: 'e3', from: 'pytanie', out: 'wrong', to: 'pomoc', in: 'in' },
        { id: 'e4', from: 'pomoc', out: 'next', to: 'znowu', in: 'in' },
        { id: 'e5', from: 'dobrze', out: 'next', to: 'koniec', in: 'in' },
        { id: 'e6', from: 'znowu', out: 'right', to: 'dobrze', in: 'in' },
        { id: 'e7', from: 'znowu', out: 'wrong', to: 'wyjasnia', in: 'in' },
        { id: 'e8', from: 'wyjasnia', out: 'next', to: 'koniec', in: 'in' }
      ]
    }
  }],
  episodes: [{
    ref: EP_STORY, name: 'W jaskini', kind: 'story', description: 'Klasa w Jaskini Łokietka.', towers: [T_WAPIEN], needs: [], introduces: [T_WAPIEN], flow: `${O}/f/jaskinia`, pause: 1,
    checkpoints: [{ id: 'c1', after: 'dobrze', name: 'Po jaskini' }]
  }]
};

/* -- Der Text ---------------------------------------------------------------------------------------------------------------------- */

const KEYS = [
  's00Title', 's01Head', 's02Scope', 's03Credit', 's04Never', 's05Media', 's06Package', 's07Episode', 's07Talk', 's08Segments', 's09Markers',
  's10Checkpoints', 's11Questions', 's12Times', 's13Worksheet', 's14Tasks', 's15Grading', 's16Session', 's17Items', 's18Elsewhere',
  's19Checks', 's20Setup', 's21Export', 's22Migrate', 's23Example'
] as const;

/** 2026-12-13 — der Abschnitt „Episode flows and media on slides" (`cogitaDataFormat.stories.*`), nach dem Beispiel der Schichten. */
const STORY_KEYS = [
  's00Title', 's01Head', 's02Binding', 's03Questions', 's04Links', 's05StepKeys', 's06Speaker', 's07Images', 's08Sync', 's09LongFile',
  's10Play', 's11Package', 's12Checks', 's13Setup', 's14Guide', 's15Example'
] as const;

/** Der Abschnitt der Geschichten allein (die Prüfung liest ihn so). */
export const storiesDescription = (): string => [...STORY_KEYS.map((key) => t(`cogitaDataFormat.stories.${key}`)), JSON.stringify(STORY_FORMAT_EXAMPLE)].join('\n');

/**
 * Der Teil „Warstwy" mit dem Abschnitt der Geschichten und (2026-12-13, documentation/cogita-workspaces P4) dem Abschnitt der Arbeitsräume
 * (in der Sprache, die beim Lesen gilt — nie beim Laden des Moduls).
 */
export const layersDescription = (): string =>
  [...KEYS.map((key) => t(`cogitaDataFormat.layers.${key}`)), JSON.stringify(LAYERS_EXAMPLE), '', storiesDescription(), '', workspacesDescription()].join('\n');
