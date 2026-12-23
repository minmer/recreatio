/* i18n-ignore-file */
/**
 * 2026-12-13 — DAS BEISPIEL EINER GESCHICHTE (documentation/cogita-stories/SPEC.md §7.4, DECISIONS S14/S15, Paket P6): eine kurze,
 * allgemeine Vorlage der Syntax (`example-story` des MCP, registriert von P5) — keine echte Geschichte, nur jede Form einmal:
 * Figuren als Einträge der eigenen Art (Porträt im Datenschlüssel "image"), Folien mit "speaker", "audio", "image" + "alt", "sync",
 * "syncFile" und "music", ein Dialog aus zwei Fragen mit Reaktionsfolien, eine zweite Probe mit einer ANDEREN, leichteren Frage derselben
 * Gruppe (S19: nie dieselbe Frage zweimal) und Auflösung nach dem zweiten Fehler, eine Sackgasse einer Wahl, die zurückführt (danach ist
 * sie gesperrt, S18), eine Vorhersage ("predict": true), der Ablauf des Odcinek ("use": "episode")
 * und der Odcinek mit Bindung und einem Haltepunkt nach einem Schritt. Die Medien sind nur angemeldet (S15: Dateien kommen
 * wahlweise mit demselben Import oder später). Daten, keine Oberfläche: polnisch wie die übrigen Beispiele des Formats.
 * Geprüft in `scripts/app-story-sample-check.mjs` (zusammen mit `scripts/fixtures/story-sample.json`).
 */

const P = '@przyklad';
const node = (id: string, type: string, y: number, config: Record<string, unknown> = {}) => ({ id, type, x: 0, y, config });
const edge = (from: string, out: string, to: string) => ({ id: `${from}:${out}`, from, out, to, in: 'in' });
const slide = (key: string, tytul: string, tekst: string) => ({ ref: `${P}/s/${key}`, kinds: [`${P}/k/slajd`], data: { tytul, tekst } });

export const STORY_EXAMPLE: Readonly<Record<string, unknown>> = {
  format: 'recreatio.cogita.course',
  version: 1,
  name: 'Przykład opowieści — herbata w schronisku',
  kinds: [
    { ref: `${P}/k/temat`, name: 'Temat nauki', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }] },
    { ref: `${P}/k/slajd`, name: 'Slajd', label: '{tytul}', fields: [
      { key: 'tytul', label: 'Tytuł', type: 'line' }, { key: 'tekst', label: 'Tekst', type: 'markup' },
      { key: 'o_czym', label: 'O czym', type: 'ref', to: [`${P}/k/temat`], multi: true }
    ] },
    { ref: `${P}/k/postac`, name: 'Postać', label: '{imie}', fields: [
      { key: 'imie', label: 'Imię', type: 'line' }, { key: 'opis', label: 'Opis', type: 'markup' }, { key: 'image', label: 'Portret (medium)', type: 'line' }
    ] }
  ],
  entities: [
    /* Wieża i pytanie bazowe: każda grupa pytania z opowieści ma tu swoje pytanie bazowe. */
    { ref: `${P}/t/wrzenie`, kinds: [`${P}/k/temat`], data: { nazwa: 'Wrzenie i ciśnienie' } },
    { ref: `${P}/s/wrzenie`, kinds: [`${P}/k/slajd`], data: { tytul: 'Wrzenie w górach', tekst: 'Im wyżej, tym niższe ciśnienie powietrza i tym niższa temperatura wrzenia: na wysokości 1600 m woda wrze w ok. 94 °C.', o_czym: [`${P}/t/wrzenie`] } },
    { ref: `${P}/q/baza`, kinds: ['question'], data: { form: 'one', prompt: 'Dlaczego w górach woda wrze w niższej temperaturze?', options: ['Bo ciśnienie powietrza jest niższe', 'Bo woda jest czystsza', 'Bo jest zimniej'], correct: [0], feedback: ['Tak.', 'Czystość wody prawie nic tu nie zmienia.', 'Chłód spowalnia ogrzewanie, ale nie obniża temperatury wrzenia.'], explain: [`${P}/s/wrzenie`], about: [`${P}/t/wrzenie`], group: 'przyklad/wrzenie', core: true } },
    /* Postaci opowieści — zwykłe wpisy, przychodzą w tym samym imporcie. */
    { ref: `${P}/p/narrator`, kinds: [`${P}/k/postac`], data: { imie: 'Narrator' } },
    { ref: `${P}/p/ania`, kinds: [`${P}/k/postac`], data: { imie: 'Ania', opis: 'Turystka, pyta o wszystko.', image: `${P}/m/twarz-ania` } },
    { ref: `${P}/p/gospodarz`, kinds: [`${P}/k/postac`], data: { imie: 'Gospodarz schroniska', opis: 'Mówi mało i powoli.' } },
    /* Slajdy opowieści i reakcje. */
    slide('start', 'Schronisko', 'Wieczór w schronisku. Czajnik gwiżdże. Ania marszczy nos nad kubkiem.'),
    slide('ania', 'Ania', 'Ta herbata jest jakaś słaba. Przecież woda się zagotowała!'),
    slide('tak-1', 'Ciśnienie: tak', 'Właśnie. Tu, wysoko, powietrze mniej naciska na wodę.'),
    slide('nie-1', 'Ciśnienie: nie', 'Woda tu ta sama. Zmienia się powietrze nad nią — jest go mniej.'),
    slide('tak-2', 'Temperatura: tak', 'Dziewięćdziesiąt cztery stopnie. Dla czarnej herbaty trochę za mało.'),
    slide('pomoc-2', 'Temperatura: podpowiedź', 'Przy morzu sto stopni. Tu niżej — o kilka stopni. Ania, spróbuj policzyć po kolei.'),
    slide('razem-2', 'Temperatura: rozwiązanie', 'Ania, tu woda wrze w około dziewięćdziesięciu czterech stopniach. Stąd słaba herbata.'),
    slide('wybor', 'Co teraz?', 'Jak zaparzyć mocniejszą herbatę?'),
    slide('dluzej-gotowac', 'Dłużej gotować?', 'Dłużej gotować? Wrząca woda nie zrobi się cieplejsza — ucieknie tylko parą.'),
    slide('tak-3', 'Przewidziane', 'Mocna, ciemna. Tak, jak przewidziałeś.'),
    slide('nie-3', 'Niespodzianka', 'A jednak mocna i ciemna: dłuższe parzenie nadrobiło niższą temperaturę.'),
    slide('koniec', 'Dobranoc', 'Ania dopija herbatę. Za oknem gwiazdy.'),
    /* Pytania z opowieści: "scope": "narrative" + "owner" = odcinek; liczą się dla swojej grupy, nigdzie poza odcinkiem. */
    { ref: `${P}/q/n-1`, kinds: ['question'], data: { form: 'one', prompt: 'Gospodarz: „A wiesz, czemu tu, w górach, woda wrze inaczej?”', options: ['Bo ciśnienie powietrza jest niższe', 'Bo woda z gór jest miękka'], correct: [0], feedback: ['Tak.', 'Twardość wody prawie nie zmienia temperatury wrzenia.'], about: [`${P}/t/wrzenie`], group: 'przyklad/wrzenie', scope: 'narrative', owner: `${P}/ep` } },
    { ref: `${P}/q/n-2`, kinds: ['question'], data: { form: 'number', calculator: false, prompt: 'Gospodarz: „Schronisko stoi na 1600 metrach. Ile mniej więcej stopni ma tu wrzątek?”', answers: ['94'], unit: '°C', tolerance: 1.5, explanation: 'Na każde ok. 300 m wysokości woda wrze o ok. 1 °C niżej: 100 − 1600 / 300 ≈ 94 °C.', about: [`${P}/t/wrzenie`], group: 'przyklad/wrzenie', scope: 'narrative', owner: `${P}/ep` } },
    /* Druga próba: INNE pytanie tej samej grupy, łatwiejsze, krok po kroku, mówi je Ania — nigdy to samo pytanie drugi raz. */
    { ref: `${P}/q/n-2b`, kinds: ['question'], data: { form: 'one', prompt: 'Ania: „Przy morzu sto stopni, a co 300 metrów w górę o stopień mniej. To ile tutaj, na 1600 metrach?”', options: ['Około 94 °C', 'Około 100 °C', 'Około 106 °C'], correct: [0], feedback: ['Tak: 1600 / 300 ≈ 5–6 stopni mniej.', 'Tyle jest przy morzu — tu jest wyżej.', 'W górach wrzątek jest chłodniejszy, nie cieplejszy.'], about: [`${P}/t/wrzenie`], group: 'przyklad/wrzenie', scope: 'narrative', owner: `${P}/ep` } },
    { ref: `${P}/q/n-3`, kinds: ['question'], data: { form: 'one', prompt: 'Ania parzy herbatę pod przykryciem trzy minuty dłużej. Jak myślisz: jaka wyjdzie?', options: ['Mocna', 'Tak samo słaba'], correct: [0], feedback: ['Tak: dłuższe parzenie nadrabia niższą temperaturę.', 'Dłuższe parzenie wyciąga z liści więcej.'], about: [`${P}/t/wrzenie`], group: 'przyklad/wrzenie', scope: 'narrative', owner: `${P}/ep` } }
  ],
  /* Media tylko zgłoszone: pliki (audio, obrazy, VTT) można dołączyć w tym samym imporcie (po "package") albo później. */
  media: [
    { ref: `${P}/m/glos-start`, name: 'Krok 1', mime: 'audio/mpeg', duration: 6, package: 'media/glos-start.mp3' },
    { ref: `${P}/m/glos-ania`, name: 'Krok 2', mime: 'audio/mpeg', duration: 4, package: 'media/glos-ania.mp3' },
    { ref: `${P}/m/wiatr`, name: 'Wiatr (muzyka w tle)', mime: 'audio/mpeg', duration: 90, package: 'media/wiatr.mp3' },
    { ref: `${P}/m/schronisko`, name: 'Schronisko nocą', mime: 'image/webp', package: 'media/schronisko.webp' },
    { ref: `${P}/m/twarz-ania`, name: 'Portret: Ania', mime: 'image/png', package: 'media/twarz-ania.png' }
  ],
  flows: [{
    ref: `${P}/f/herbata`, name: 'Herbata w schronisku', use: 'episode', look: 'dialogue', start: 'start',
    graph: {
      nodes: [
        node('start', 'show', 0, { of: `${P}/s/start`, speaker: `${P}/p/narrator`, audio: `${P}/m/glos-start`, syncFile: 'media/glos-start.vtt', music: `${P}/m/wiatr`, image: `${P}/m/schronisko`, alt: 'Drewniane schronisko nocą, w oknie światło, na stole czajnik i kubek.' }),
        node('ania', 'show', 120, { of: `${P}/s/ania`, speaker: `${P}/p/ania`, audio: `${P}/m/glos-ania`, sync: [{ t: [0, 1.8], text: 'Ta herbata jest jakaś słaba.' }, { t: [1.8, 3.6], text: 'Przecież woda się zagotowała!' }] }),
        /* Dialog: dwa pytania pod rząd, każde z reakcją na dobrą i złą odpowiedź. */
        node('q-1', 'question', 240, { of: `${P}/q/n-1`, speaker: `${P}/p/gospodarz`, music: null }),
        node('tak-1', 'show', 300, { of: `${P}/s/tak-1`, speaker: `${P}/p/gospodarz` }),
        node('nie-1', 'show', 300, { of: `${P}/s/nie-1`, speaker: `${P}/p/gospodarz` }),
        node('q-2', 'question', 400, { of: `${P}/q/n-2`, speaker: `${P}/p/gospodarz` }),
        node('tak-2', 'show', 460, { of: `${P}/s/tak-2`, speaker: `${P}/p/gospodarz` }),
        /* Druga próba: podpowiedź, potem INNE, łatwiejsze pytanie tej samej grupy (mówi je Ania); po drugim błędzie gospodarz rozwiązuje i opowieść idzie dalej. */
        node('pomoc-2', 'show', 460, { of: `${P}/s/pomoc-2`, speaker: `${P}/p/gospodarz` }),
        node('q-2b', 'question', 520, { of: `${P}/q/n-2b`, speaker: `${P}/p/ania` }),
        node('razem-2', 'show', 580, { of: `${P}/s/razem-2`, speaker: `${P}/p/gospodarz` }),
        /* Wybór: ślepa uliczka uczy i wraca do wyboru — po powrocie jest przekreślona („już sprawdzone”; w odcinku domyślnie "once"). */
        node('wybor', 'choice', 700, { of: `${P}/s/wybor`, hold: true, speaker: `${P}/p/ania`, options: [{ label: 'Gotować wodę dłużej' }, { label: 'Parzyć dłużej pod przykryciem' }] }),
        node('dluzej-gotowac', 'show', 760, { of: `${P}/s/dluzej-gotowac`, speaker: `${P}/p/gospodarz` }),
        /* Przewidywanie: pytanie z "predict": true — wybiera wyjście, nigdy się nie liczy. */
        node('przewiduj', 'question', 860, { of: `${P}/q/n-3`, predict: true, speaker: `${P}/p/narrator` }),
        node('tak-3', 'show', 920, { of: `${P}/s/tak-3`, speaker: `${P}/p/narrator` }),
        node('nie-3', 'show', 920, { of: `${P}/s/nie-3`, speaker: `${P}/p/narrator` }),
        node('koniec-slajd', 'show', 1000, { of: `${P}/s/koniec`, speaker: `${P}/p/narrator` }),
        node('koniec', 'end', 1100)
      ],
      edges: [
        edge('start', 'next', 'ania'), edge('ania', 'next', 'q-1'),
        edge('q-1', 'right', 'tak-1'), edge('q-1', 'wrong', 'nie-1'), edge('tak-1', 'next', 'q-2'), edge('nie-1', 'next', 'q-2'),
        edge('q-2', 'right', 'tak-2'), edge('q-2', 'wrong', 'pomoc-2'), edge('pomoc-2', 'next', 'q-2b'),
        edge('q-2b', 'right', 'tak-2'), edge('q-2b', 'wrong', 'razem-2'),
        edge('tak-2', 'next', 'wybor'), edge('razem-2', 'next', 'wybor'),
        edge('wybor', 'o0', 'dluzej-gotowac'), edge('dluzej-gotowac', 'next', 'wybor'), edge('wybor', 'o1', 'przewiduj'),
        edge('przewiduj', 'right', 'tak-3'), edge('przewiduj', 'wrong', 'nie-3'), edge('tak-3', 'next', 'koniec-slajd'), edge('nie-3', 'next', 'koniec-slajd'),
        edge('koniec-slajd', 'next', 'koniec')
      ]
    }
  }],
  episodes: [{
    ref: `${P}/ep`, name: 'Herbata w schronisku', kind: 'story', flow: `${P}/f/herbata`, pause: 1, towers: [`${P}/t/wrzenie`], needs: [], introduces: [`${P}/t/wrzenie`],
    checkpoints: [{ id: 'c1', after: 'przewiduj', name: 'Po rozmowie z gospodarzem' }]
  }]
};
