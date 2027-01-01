/* i18n-ignore-file: the invented texts of a test world. */
/**
 * SOURCES — AN INVENTED WORLD OF TEXTS that carries the eleven examples of the sources (documentation/recreatio): two shelves (one at home, one open to
 * everybody), a prayer book, sermons, an article, two songbooks, a world of Orbis and a laboratory of texts. `sources-load.mjs` loads it through the app's own
 * imports, `sources-walk.mjs` walks it.
 *
 * What is old and free is quoted for a few verses only (Wujek 1599, Augustine). Everything else is made up here: people, books, songs, prayers. Nothing in it
 * is a real edition, and none of it may be quoted as one.
 */
import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { COUNT, wiki, words } from './fixtures/fetch-pages.mjs';

const lib = (entries) => ({ format: 'recreatio/library', version: 3, entries });
const work = (key, data) => ({ kind: 'work', key, data });
const person = (key, data) => ({ kind: 'person', key, data: { personType: 'person', ...data } });
const quote = (key, data) => ({ kind: 'quote', key, data });
const verses = (book, chapter, first, list) => list.map((text, i) => ({ type: 'paragraph', loc: `${book} ${chapter},${first + i}`, text }));

/* -- The Bible, three times ---------------------------------------------------------------------------------------------------------------- */

const WUJEK_PS = [
  'Psalm Dawidowi. Pan rządzi mną, a niczego mi nie dostanie:',
  'na miejscu paszej tam mię posadził. Nad wodą posilenia wychował mię:',
  'duszę moję nawrócił. Prowadził mię szcieżkami sprawiedliwości, dla imienia swego.',
  'Bo choćbych też chodził w pośrzód cienia śmierci, nie będę się bał złego, abowiemeś ty jest ze mną. Laska twoja i kij twój, te mię pocieszyły.',
  'Nagotowałeś przed oblicznością moją stół przeciwko tym, którzy mię trapią. Utłuściłeś olejkiem głowę moję, a kielich mój upajający jako kosztowny jest!',
  'I miłosierdzie twe pójdzie za mną po wszystkie dni żywota mego, i abych mieszkał w domu Pańskim na długość dni.'
];
const WUJEK_LK = [
  'A przyjąwszy Jezus, rzekł: Człowiek niektóry zstępował z Jeruzalem do Jerycha i wpadł między zbójce, którzy też złupili go i rany zadawszy, odeszli, na poły umarłego zostawiwszy.',
  'I przydało się, że niektóry kapłan zstępował tąż drogą, a ujźrzawszy go, minął.',
  'Także i Lewit, będąc podle miejsca i widząc go, minął.',
  'A Samarytan niektóry jadąc, przyszedł wedle niego i ujźrzawszy go, miłosierdziem wzruszony jest.',
  'A przybliżywszy się, zawiązał rany jego, nalawszy oliwy i wina, a włożywszy go na bydlę swoje, prowadził do gospody i miał pieczą o nim.',
  'A nazajutrz wyjął dwa grosza i dał gospodarzowi, i rzekł: Miej staranie o nim, a cokolwiek nad zwyż wydasz, ja, gdy się wrócę, oddam tobie.',
  'Któryż z tych trzech zda się tobie bliźnim być onemu, co wpadł między zbójce?',
  'A on rzekł: Który uczynił miłosierdzie nad nim. I rzekł mu Jezus: Idźże, i ty uczyń także.'
];
/* „Przekład nadrzeczny": invented words of an invented edition that is still protected. */
const RIVER_PS = [
  'Psalm Dawida. Pan prowadzi mnie jak pasterz i mam wszystko, czego trzeba.',
  'Kładzie mnie w wysokiej trawie, wiedzie nad wodę, która stoi cicho.',
  'Oddaje mi oddech. Idzie przede mną prostą drogą, bo takie jest Jego imię.',
  'Choćby droga zeszła w ciemny wąwóz, nie zlęknę się niczego, bo Ty idziesz obok. Twój kij i Twoja laska dodają mi odwagi.',
  'Nakrywasz dla mnie stół, a moi wrogowie patrzą. Skrapiasz mi głowę oliwą, mój kubek się przelewa.',
  'Dobroć i łaska pójdą za mną przez wszystkie moje dni, a w domu Pana będę u siebie na długie lata.'
];
const RIVER_LK = [
  'Jezus odpowiedział: Pewien człowiek schodził z Jerozolimy do Jerycha i napadli go rabusie. Zabrali mu wszystko, pobili go i odeszli, a on leżał półżywy.',
  'Zdarzyło się, że tą samą drogą szedł kapłan. Zobaczył go i przeszedł drugą stroną.',
  'Potem przyszedł w to miejsce lewita. I on spojrzał, i poszedł dalej.',
  'A pewien Samarytanin, który był w podróży, stanął przy nim, zobaczył go i ścisnęło mu się serce.',
  'Podszedł, przemył rany oliwą i winem, opatrzył je, posadził go na swoim zwierzęciu, zawiózł do zajazdu i czuwał przy nim.',
  'Nazajutrz wyjął dwa denary, dał je gospodarzowi i powiedział: Zaopiekuj się nim, a jeśli wydasz więcej, zwrócę ci, kiedy będę wracał.',
  'Jak myślisz, który z tych trzech stał się bliźnim tego, którego napadli rabusie?',
  'Odpowiedział: Ten, który okazał mu miłosierdzie. A Jezus rzekł do niego: Idź i ty rób to samo.'
];
const bible = (key, psalm, luke, psalms) => ({
  format: 'recreatio/source-text', version: 1, work: `@${key}`, scheme: 'bible', edition: { language: 'pl', psalms },
  portions: [
    { portion: { key: 'Ps', label: 'Księga Psalmów', order: 1 }, blocks: [{ type: 'heading', level: 1, text: 'Księga Psalmów' }, { type: 'heading', level: 2, text: `Psalm ${psalms === 'greek' ? 22 : 23}`, loc: `Ps ${psalms === 'greek' ? 22 : 23}` }, ...verses('Ps', psalms === 'greek' ? 22 : 23, 1, psalm)] },
    { portion: { key: 'Lk', label: 'Ewangelia według św. Łukasza', order: 2 }, blocks: [{ type: 'heading', level: 1, text: 'Ewangelia według św. Łukasza' }, { type: 'heading', level: 2, text: 'Rozdział 10', loc: 'Łk 10' }, ...verses('Łk', 10, 30, luke)] }
  ]
});

/* -- Augustine, Latin ------------------------------------------------------------------------------------------------------------------------ */

export const RESTLESS = 'quia fecisti nos ad te et inquietum est cor nostrum, donec requiescat in te';
const confessiones = {
  format: 'recreatio/source-text', version: 1, work: '@confessiones', scheme: 'outline', edition: { language: 'la' },
  portion: { key: 'liber-1', label: 'Liber primus', order: 1 },
  blocks: [
    { type: 'heading', level: 1, text: 'Liber primus', loc: 'ks. I' },
    { type: 'heading', level: 2, text: 'Caput 1', loc: 'ks. I, rozdz. 1' },
    { type: 'paragraph', loc: 'ks. I, rozdz. 1, ak. 1', text: `Magnus es, Domine, et laudabilis valde: magna virtus tua, et sapientiae tuae non est numerus. Et laudare te vult homo, aliqua portio creaturae tuae. Tu excitas, ut laudare te delectet, ${RESTLESS}.` },
    { type: 'paragraph', loc: 'ks. I, rozdz. 1, ak. 2', text: 'Da mihi, Domine, scire et intellegere, utrum sit prius invocare te an laudare te, et scire te prius sit an invocare te.' }
  ]
};

/* -- An invented novel: a merchant, a river, a ferry ----------------------------------------------------------------------------------------- */

const WHO = ['Stary przewoźnik', 'Kupiec Olchowicz', 'Panna Helena', 'Rejent', 'Młynarz', 'Służący Wit', 'Wdowa po organiście', 'Doktor', 'Chłopiec z łodzi', 'Rządca'];
const DID = ['odłożył księgę rachunków i podszedł do okna', 'liczył krople na szybie', 'szukał w kieszeni klucza, którego tam nie było', 'opowiadał o powodzi sprzed lat', 'zdmuchnął świecę i czekał', 'zawiązał szal i wyszedł na pomost', 'milczał dłużej, niż wypadało', 'przeglądał listy przewiązane sznurkiem', 'nasłuchiwał kroków na schodach', 'kreślił palcem po stole drogę do miasta'];
const WHEN = ['Pod wieczór', 'Zanim zgasły latarnie', 'W dzień targowy', 'Kiedy mgła zeszła na wodę', 'Po niedzielnym obiedzie', 'Tuż przed świtem', 'W pierwszy mróz', 'Gdy dzwoniono na nieszpory', 'Następnego ranka', 'Owej jesieni'];
const WHY = ['bo rzeka tego roku nie słuchała nikogo', 'choć nikt o to nie pytał', 'jakby od tego zależał los całego miasteczka', 'a w sieni pachniało mokrym drewnem', 'i było w tym więcej wstydu niż gniewu', 'bo rachunek od dawna się nie zgadzał', 'a na drugim brzegu zapalono jedno światło', 'choć prom miał odejść dopiero jutro', 'i nagle wszystkim zrobiło się zimno', 'bo tak czynił jego ojciec i dziad'];
const paragraph = (c, i) => [0, 1, 2].map((s) => { const n = c * 31 + i * 7 + s * 13; return `${WHEN[(n * 3 + s) % 10]} ${WHO[(n + c) % 10].replace(/^./, (x) => x.toLowerCase())} ${DID[(n * 7 + i) % 10]}, ${WHY[(n * 9 + c + s) % 10]}.`; }).join(' ');
export const SCENE = [
  'Prom stał przy lewym brzegu, a lina drżała, jakby ktoś szarpał ją spod wody. Helena zatrzymała się na ostatniej desce pomostu.',
  '— Pan liczy nawet deszcz — powiedziała cicho. — A tej jednej nocy nie policzy pan nikomu.',
  'Olchowicz zamknął księgę i pierwszy raz od lat nie zapisał sumy. Woda niosła światło latarni aż na drugi brzeg, i tam je zostawiła.'
];
const NOVEL_CHAPTERS = 10, NOVEL_PARAGRAPHS = 22, SCENE_AT = { chapter: 7, paragraph: 12 };
const novel = {
  format: 'recreatio/source-text', version: 1, work: '@kupiec-i-rzeka', scheme: 'outline', edition: { language: 'pl' },
  portions: Array.from({ length: NOVEL_CHAPTERS }, (_, c) => ({
    portion: { key: `rozdz-${c + 1}`, label: `Rozdział ${c + 1}`, order: c + 1 },
    blocks: [
      { type: 'heading', level: 1, text: `Rozdział ${c + 1}`, loc: `rozdz. ${c + 1}` },
      ...Array.from({ length: NOVEL_PARAGRAPHS }, (__, i) => ({
        type: 'paragraph', loc: `rozdz. ${c + 1}, ak. ${i + 1}`,
        text: c + 1 === SCENE_AT.chapter && i + 1 >= SCENE_AT.paragraph && i + 1 < SCENE_AT.paragraph + SCENE.length ? SCENE[i + 1 - SCENE_AT.paragraph] : paragraph(c + 1, i + 1)
      }))
    ]
  }))
};

/* -- An invented book of memories that is still protected: only two short passages go out ------------------------------------------------------ */

export const BRIDGE = [
  'Staliśmy na moście i nikt nie mówił o strachu. Latarnia świeciła krótko, potem ktoś ją zasłonił czapką.',
  'Po latach mówiono, że staliśmy tam bez strachu. To nieprawda: baliśmy się wszyscy, tylko nikt nie chciał być pierwszy.'
];
const memories = {
  format: 'recreatio/source-text', version: 1, work: '@most-i-latarnia', scheme: 'pages', edition: { language: 'pl' },
  portions: [
    { portion: { key: 'rozdz-1', label: 'Most', order: 1 }, blocks: [{ type: 'page', page: '41' }, { type: 'heading', level: 1, text: 'Most' }, { type: 'paragraph', text: BRIDGE[0] }, { type: 'paragraph', text: 'Szymon trzymał linę, Hanka liczyła kroki. Do rana zostało nam pięć godzin i dwa bochenki.' }, { type: 'page', page: '42' }, { type: 'paragraph', text: 'Rzeka była wtedy szeroka jak pole. Kto przeszedł, ten siadał pod murem i czekał na resztę.' }] },
    { portion: { key: 'rozdz-2', label: 'Latarnia', order: 2 }, blocks: [{ type: 'page', page: '187' }, { type: 'heading', level: 1, text: 'Latarnia' }, { type: 'paragraph', text: BRIDGE[1] }, { type: 'paragraph', text: 'Latarnię mam do dziś. Stoi na półce, a szkło jest pęknięte w tym samym miejscu.' }] }
  ]
};

/* -- An invented schoolbook as a converter leaves it: the caption is a paragraph of its own, the figure carries the converter's label ----------- */

const physics = {
  format: 'recreatio/source-text', version: 1, work: '@swiat-w-ruchu', scheme: 'outline', edition: { language: 'pl' },
  portions: [{
    portion: { key: 'rozdz-6', label: 'Rozdział 6. Drgania i fale', order: 6 },
    blocks: [
      { type: 'heading', level: 1, text: 'Rozdział 6. Drgania i fale', loc: 'rozdz. 6' },
      { type: 'paragraph', loc: 'rozdz. 6, ak. 1', text: 'Huśtawka wraca zawsze w to samo miejsce. Czas jednego pełnego wahnięcia nazywamy okresem.' },
      { type: 'figure', label: 'Ilustracja 6.1 (red.)', text: '', alt: 'Huśtawka w trzech położeniach', file: 'obrazy/hustawka.png' },
      { type: 'paragraph', text: 'Rysunek 6.3. Huśtawka: dwa skrajne położenia i położenie równowagi.' },
      { type: 'paragraph', loc: 'rozdz. 6, ak. 2', text: 'Wahadło na długiej nici waha się wolniej niż na krótkiej, co pokazuje {{ref rysunek 6.4}}. Masa ciężarka nie ma tu znaczenia.' },
      { type: 'figure', label: 'Ilustracja 6.2 (red.)', text: '', alt: 'Dwa wahadła: na krótkiej i na długiej nici', file: 'obrazy/wahadla.png' },
      { type: 'paragraph', text: 'Rysunek 6.4. Dwa wahadła o różnej długości nici wychylone o ten sam kąt.' },
      { type: 'paragraph', loc: 'rozdz. 6, ak. 3', text: 'Okres wahadła zależy od długości nici: $T = 2\\pi\\sqrt{\\frac{l}{g}}$. Cztery razy dłuższa nić daje okres dwa razy dłuższy.' }
    ]
  }]
};

const catechism = {
  format: 'recreatio/source-text', version: 1, work: '@maly-katechizm', scheme: 'numbered', edition: { language: 'pl' },
  portion: { key: 'cz-1', label: 'O pragnieniu Boga', order: 1 },
  blocks: [
    { type: 'heading', level: 1, text: 'O pragnieniu Boga' },
    { type: 'paragraph', loc: 'nr 29', text: 'Człowiek może o Bogu zapomnieć, a nawet przed Nim uciekać. Pragnienie jednak w nim zostaje.' },
    { type: 'paragraph', loc: 'nr 30', text: `Bóg nie przestaje wołać człowieka. Tak mówi o tym święty Augustyn: „${RESTLESS}”.` },
    { type: 'paragraph', loc: 'nr 31', text: 'Kto szuka, ten już został zawołany.' }
  ]
};
const letters = {
  format: 'recreatio/source-text', version: 1, work: '@listy-z-latarni', scheme: 'outline', edition: { language: 'pl' },
  portion: { key: 'rozdz-3', label: 'Rozdział 3. O czekaniu', order: 3 },
  blocks: [
    { type: 'heading', level: 1, text: 'Rozdział 3. O czekaniu', loc: 'rozdz. 3' },
    { type: 'paragraph', loc: 'rozdz. 3, ak. 1', text: 'Najtrudniej czekać na kogoś, kto już wyszedł z domu.' },
    { type: 'paragraph', loc: 'rozdz. 3, ak. 2', text: 'Światło nie skraca drogi. Mówi tylko, że ktoś nie śpi.' }
  ]
};

/** Texts of works, in the order in which they are loaded; `at` says on which shelf. */
export const TEXTS = [
  { at: 'open', doc: bible('wujek', WUJEK_PS, WUJEK_LK, 'greek') },
  { at: 'open', doc: confessiones },
  { at: 'open', doc: novel },
  { at: 'open', doc: memories },
  { at: 'home', doc: bible('nadrzeczny', RIVER_PS, RIVER_LK, 'hebrew') },
  { at: 'home', doc: physics, pictures: true },
  { at: 'home', doc: catechism },
  { at: 'home', doc: letters }
];

/* -- The two shelves ------------------------------------------------------------------------------------------------------------------------- */

const openShelf = lib([
  person('wujek-jakub', { givenNames: 'Jakub', surname: 'Wujek', years: '1541–1597' }),
  person('augustyn', { name: 'św. Augustyn', years: '354–430' }),
  person('wilk-jan', { givenNames: 'Jan', surname: 'Wilkosz', years: '1839–1898', description: 'Pisarz wymyślony na potrzeby tego przykładu.' }),
  person('brzeska-anna', { givenNames: 'Anna', surname: 'Brzeska', years: 'ur. 1951', description: 'Autorka wymyślona na potrzeby tego przykładu.' }),
  work('wujek', { workType: 'bible', title: 'Biblia w przekładzie ks. Jakuba Wujka', translators: ['@wujek-jakub'], year: '1599', place: 'Kraków', language: 'pl', scheme: 'bible', siglum: 'Wujek', psalms: 'greek' }),
  work('confessiones', { workType: 'book', title: 'Confessiones', authors: ['@augustyn'], language: 'la', year: '400', scheme: 'outline' }),
  work('kupiec-i-rzeka', { workType: 'book', title: 'Kupiec i rzeka', authors: ['@wilk-jan'], place: 'Warszawa', publisher: 'Nakładem Autora', year: '1889', language: 'pl', genre: 'powieść', scheme: 'outline' }),
  work('most-i-latarnia', { workType: 'book', title: 'Most i latarnia', subtitle: 'Wspomnienia', authors: ['@brzeska-anna'], place: 'Kraków', publisher: 'Wydawnictwo Przystań', year: '2003', language: 'pl', scheme: 'pages', pageCount: 312 }),
  quote('samarytanin-wujek', { text: 'Człowiek niektóry zstępował z Jeruzalem do Jerycha i wpadł między zbójce […] A Samarytan niektóry jadąc, przyszedł wedle niego i ujźrzawszy go, miłosierdziem wzruszony jest.', work: '@wujek', locator: 'Łk 10,30-37', language: 'pl' }),
  quote('most-41', { text: BRIDGE[0], work: '@most-i-latarnia', locator: 's. 41', language: 'pl' }),
  quote('most-187', { text: BRIDGE[1], work: '@most-i-latarnia', locator: 's. 187', language: 'pl' })
]);
const homeShelf = lib([
  person('nadrzeczny-zespol', { personType: 'organization', name: 'Zespół Tłumaczy Nadrzecznych' }),
  person('lipiec-ewa', { givenNames: 'Ewa', surname: 'Lipiec', years: 'ur. 1962' }),
  person('sosna-piotr', { givenNames: 'Piotr', surname: 'Sosna', years: 'ur. 1948' }),
  person('dawny-marcin', { givenNames: 'Marcin', surname: 'Dawny', years: '1790–1861' }),
  person('schola-nad-rzeka', { personType: 'organization', name: 'Schola nad Rzeką' }),
  work('nadrzeczny', { workType: 'bible', title: 'Pismo Święte. Przekład nadrzeczny', translators: ['@nadrzeczny-zespol'], place: 'Kraków', publisher: 'Wydawnictwo Przystań', year: '2011', edition: '2', language: 'pl', scheme: 'bible', siglum: 'PN', psalms: 'hebrew', editionOf: '@wujek' }),
  work('maly-katechizm', { workType: 'document', title: 'Mały katechizm domowy', authors: ['@sosna-piotr'], publisher: 'Wydawnictwo Przystań', place: 'Kraków', year: '1998', language: 'pl', scheme: 'numbered' }),
  work('swiat-w-ruchu', { workType: 'book', title: 'Świat w ruchu', subtitle: 'Fizyka dla każdego', authors: ['@lipiec-ewa'], publisher: 'Wydawnictwo Przystań', place: 'Kraków', year: '2015', language: 'pl', scheme: 'outline' }),
  work('rozmowy-przy-studni', { workType: 'book', title: 'Rozmowy przy studni', authors: ['@sosna-piotr'], publisher: 'Wydawnictwo Przystań', place: 'Kraków', year: '1987', edition: '3', language: 'pl', scheme: 'pages', pageCount: 240 }),
  work('listy-z-latarni', { workType: 'book', title: 'Listy z latarni', authors: ['@lipiec-ewa'], publisher: 'Wydawnictwo Przystań', year: '2020', language: 'pl', scheme: 'outline', url: 'https://przystan.example/listy' }),
  work('nauki-wiejskie', { workType: 'book', title: 'Nauki wiejskie', authors: ['@dawny-marcin'], place: 'Lwów', year: '1834', language: 'pl', scheme: 'pages' }),
  quote('augustyn-niespokojne', { text: RESTLESS, work: '@confessiones', locator: 'ks. I, rozdz. 1, ak. 1', language: 'la', translation: 'bo ku sobie nas uczyniłeś, a serce nasze nie zna ciszy, póki w Tobie nie odpocznie', ownTranslation: 'yes' }),
  quote('studnia-88', { text: 'Kto pyta o wodę, ten pyta też o tego, kto ją nosi.', work: '@rozmowy-przy-studni', locator: 's. 88', language: 'pl' }),
  quote('latarnia-czekanie', { text: 'Światło nie skraca drogi. Mówi tylko, że ktoś nie śpi.', work: '@listy-z-latarni', locator: 'rozdz. 3, ak. 2', language: 'pl' }),
  quote('dawny-po-innym', { text: 'Studnia nie pyta, czyj dzban.', work: '@nauki-wiejskie', locator: 's. 14', language: 'pl', after: '@rozmowy-przy-studni', afterLocator: 's. 91' }),
  work('piesn-przewoznika', { workType: 'piece', title: 'Pieśń przewoźnika', otherTitles: 'Rzeko cicha, rzeko jasna', composers: ['@dawny-marcin'], language: 'pl', genre: 'pieśń', words: '@walk.song.a' }),
  work('piesn-przewoznika-nagranie', { workType: 'recording', title: 'Pieśń przewoźnika', piece: '@piesn-przewoznika', performers: ['@schola-nad-rzeka'], year: '2026', duration: '0:12' })
]);

/* -- The prayer book: the invented hours of the templates, with a whole Vespers, one psalm more and three songs ---------------------------------- */

const units = (rows) => rows.map(([text, verse, end, label]) => ({ text, ...(verse === null ? {} : { verse }), ...(label === undefined ? {} : { label }), end }));
const PSALM_LAYOUT = units([
  ['Pan prowadzi moją łódź i zna drogę,', 1, 'mediant', '1'], ['niczego mi przy Nim nie braknie.', 1, 'verse'],
  ['Na zielonym brzegu daje mi odpocząć,', 2, 'mediant', '2'], ['nad spokojną wodę mnie prowadzi.', 2, 'verse'],
  ['Moją duszę podnosi na nowo,', 3, 'line', '3'], ['wiedzie mnie ścieżką prawdy', 3, 'mediant'], ['przez wzgląd na swoje imię.', 3, 'verse'],
  ['Choćbym szedł doliną bez słońca,', 4, 'line', '4'], ['zła się nie ulęknę, bo jesteś ze mną,', 4, 'mediant'], ['Twoja laska i kij są mi otuchą.', 4, 'verse'],
  ['Stół dla mnie nakrywasz na oczach mych wrogów,', 5, 'mediant', '5'], ['a kielich mój jest pełny po brzegi.', 5, 'verse'],
  ['Dobroć i łaska idą w ślad za mną,', 6, 'mediant', '6'], ['a dom Pana będzie moim domem po długie dni.', 6, 'verse']
]);
const SONG_A = [['Rzeko cicha, rzeko jasna,', 'line', '1'], ['nieś nas dzisiaj w dobrą stronę.', 'stanza'], ['Kto przy wiośle, niech nie zaśnie,', 'line', '2'], ['nim zobaczy światło płonące.', 'stanza'], ['A gdy brzeg się wreszcie zjawi,', 'line', '3'], ['zaśpiewamy: Bogu dzięki!', 'stanza']];
const SONG_B = [['Rzeko cicha, rzeko jasna,', 'line', '1'], ['nieś nas dzisiaj w Bożą stronę.', 'stanza'], ['Kto na straży, niech nie zaśnie,', 'line', '2'], ['nim zobaczy światło płonące.', 'stanza'], ['A gdy brzeg się wreszcie zjawi,', 'line', '3'], ['wszyscy powiedzą: Bogu dzięki!', 'stanza']];
const song = (id, edition, lines, extra = {}) => ({
  entity_type: 'text_resource', id, title: 'Rzeko cicha', resource_type: 'hymn', work_id: 'walk.song', edition_id: edition, language: 'pl-PL', complete: true,
  text: lines.map(([x, end]) => x + (end === 'stanza' ? '\n\n' : '\n')).join('').trim(), layout: lines.map(([text, end, label]) => ({ text, end, ...(label === undefined ? {} : { label }) })), ...extra
});
const HOURS_TEST = JSON.parse(readFileSync(new URL('../../templates/liturgy/hours-test.json', import.meta.url), 'utf8'));
const forVespers = HOURS_TEST.entities
  .filter((e) => /^a\.lauds\.(opening|ps2|reading|responsory|canticle|preces|prayer|blessing)$/.test(e.id))
  .map((e) => ({ ...e, id: e.id.replace('a.lauds.', 'a.vespers.'), title: e.id.replace('a.lauds.', 'a.vespers.'), target_context: { ...e.target_context, hours: ['vespers'] } }));
const free = { language: 'pl-PL', license: 'Teksty wymyślone na potrzeby przykładu', permitted_usage: ['private', 'print', 'share'] };
const liturgy = {
  format: 'recreatio/liturgy', version: 2, name: 'Modlitewnik nad rzeką',
  entities: [
    ...HOURS_TEST.entities, ...forVespers,
    { entity_type: 'canonical_work', id: 'walk.ps23', title: 'Psalm 23', work_type: 'psalm', numbering_systems: { hebrew: 23, vulgate: 22 }, biblical_book_id: 'Ps' },
    { entity_type: 'text_resource', id: 'walk.ps23.text', title: 'Psalm 23: Pan prowadzi moją łódź', resource_type: 'psalm', work_id: 'walk.ps23', edition_id: 'test.ed', language: 'pl-PL', complete: true, expected_verses: 6, reference: 'Ps 23, 1-6', doxology: 'after', doxology_ref: 'test.doxology', text: PSALM_LAYOUT.map((u) => u.text).join(' '), layout: PSALM_LAYOUT },
    { entity_type: 'liturgical_assignment', id: 'a.vespers.ps3', title: 'a.vespers.ps3', slot_name: 'psalmody.3', resource_ref: { id: 'walk.ps23.text' }, source_layer: 'psalter', target_context: { hours: ['vespers'] }, authority_reference: 'Przykład', antiphon_ref: 'test.ant.c' },
    { entity_type: 'text_edition', id: 'walk.ed.blue', title: 'Śpiewnik niebieski', ...free },
    { entity_type: 'text_edition', id: 'walk.ed.green', title: 'Śpiewnik zielony', ...free },
    { entity_type: 'canonical_work', id: 'walk.song', title: 'Rzeko cicha', work_type: 'hymn' },
    song('walk.song.a', 'walk.ed.blue', SONG_A), song('walk.song.b', 'walk.ed.green', SONG_B),
    { ...song('walk.evening', 'walk.ed.blue', [['Dzień się nachylił, dzwon już umilkł,', 'line', '1'], ['zostań z nami, dobry Boże.', 'stanza']]), title: 'Dzień się nachylił', work_id: 'walk.evening.work' },
    { entity_type: 'canonical_work', id: 'walk.evening.work', title: 'Dzień się nachylił', work_type: 'hymn' }
  ]
};

/* -- Own texts: a sermon (written, spoken, recorded), an article with footnotes, two songbooks ---------------------------------------------------- */

const writing = {
  format: 'recreatio/scriptorium', version: 1,
  entries: [
    {
      kind: 'text', key: 'kazanie-pasterz', data: {
        title: 'Pasterz idzie pierwszy', date: '2026-04-26', occasion: 'IV Niedziela Wielkanocna', readings: 'Ps 23; Łk 10,30-37', kinds: ['sunday'], audience: ['adults'], topics: ['zaufanie'], status: 'final',
        summary: 'Kto się boi, nie potrzebuje mapy, tylko kogoś, kto idzie obok.',
        plan: [{ id: 'p1', text: 'Pasterz nie pokazuje drogi palcem, tylko idzie nią pierwszy.', depth: 0, kind: 'thought' }, { id: 'p2', text: `Serce, które szuka [@confessiones, ks. I, rozdz. 1, ak. 1]`, depth: 1, kind: 'quote' }, { id: 'p3', text: 'Przy kim dziś się zatrzymam?', depth: 0, kind: 'question' }],
        body: `## Droga\n\nPasterz nie pokazuje drogi palcem, tylko idzie nią pierwszy. Dlatego psalm mówi o wodzie i o wąwozie jednym tchem [@nadrzeczny, Ps 23,2-4].\n\n## Serce\n\nŚwięty Augustyn napisał: „${RESTLESS}” [@confessiones, ks. I, rozdz. 1, ak. 1].\n\n## Człowiek przy drodze\n\nSamarytanin nie zapytał, kto zawinił. Zatrzymał się [@nadrzeczny, Łk 10,33].`
      }
    },
    {
      kind: 'delivery', key: 'kazanie-pasterz-2026-04-26', data: {
        texts: ['@kazanie-pasterz'], date: '2026-04-26', occasion: 'IV Niedziela Wielkanocna', place: 'Kaplica nad rzeką, Msza o 10.00', readings: 'Ps 23; Łk 10,30-37', lang: 'pl', duration: '0:40',
        summary: 'Krócej o Augustynie, dłużej o człowieku przy drodze.',
        transcript: '[0:00] Kochani, pasterz nie pokazuje drogi palcem.\n\n[0:14] On idzie pierwszy, a my słyszymy jego kroki.\n\n[0:26] I dlatego nikt z nas nie musi znać całej mapy.',
        recordings: [{ id: 'audio', label: 'Audio', package: 'nagrania/pasterz.wav' }]
      }
    },
    {
      kind: 'text', key: 'studnia-i-latarnia', data: {
        title: 'Studnia i latarnia', subtitle: 'O gościnności w trzech książkach', date: '2026-10-12', summary: 'Trzy książki o tym, że gościnność zaczyna się przed drzwiami.', project: '@artykul-studnia',
        body: [
          'Sosna zaczyna od pytania: „Kto pyta o wodę, ten pyta też o tego, kto ją nosi” [@rozmowy-przy-studni, s. 88].',
          'Lipiec odpowiada mu światłem: „Mówi tylko, że ktoś nie śpi” [@listy-z-latarni, rozdz. 3, ak. 2].',
          'A stary kaznodzieja powiedział to najkrócej: „Studnia nie pyta, czyj dzban” [@dawny-po-innym].',
          'Sosna wraca do tego jeszcze raz [@rozmowy-przy-studni, s. 91].',
          'Sam mówiłem o tym w kazaniu [@kazanie-pasterz], a przy ołtarzu ująłem to krócej: nikt z nas nie musi znać całej mapy [@kazanie-pasterz-2026-04-26, 0:26].'
        ].join('\n\n')
      }
    },
    { kind: 'project', key: 'artykul-studnia', data: { projectType: 'article', title: 'Studnia i latarnia', status: 'writing', lang: 'pl' } },
    { kind: 'project', key: 'spiewnik-niebieski', data: { projectType: 'songbook', title: 'Śpiewnik niebieski', status: 'done', lang: 'pl' } },
    { kind: 'node', key: 'niebieski-1', data: { project: '@spiewnik-niebieski', order: 1, number: '27', materials: [{ kind: 'source', ref: '@walk.song.a', locator: '1, 3' }] } },
    { kind: 'node', key: 'niebieski-2', data: { project: '@spiewnik-niebieski', order: 2, number: '28', materials: [{ kind: 'source', ref: '@walk.evening' }] } },
    { kind: 'project', key: 'spiewnik-zielony', data: { projectType: 'songbook', title: 'Śpiewnik zielony', status: 'done', lang: 'pl' } },
    { kind: 'node', key: 'zielony-1', data: { project: '@spiewnik-zielony', order: 1, number: '4', materials: [{ kind: 'source', ref: '@walk.song.b' }] } }
  ]
};

/* -- The laboratory: two short passages of the protected book, side by side, each with its place ------------------------------------------------ */

const laboratory = {
  format: 'recreatio.cogita.course', version: 1, name: 'Pracownia wspomnień',
  kits: [{
    ref: '@pracownia/tekst', name: 'Pracownia tekstu', kind: 'text', unit: 'word', split: true,
    categories: [{ id: 'fear', label: 'Strach', color: 'accent', letter: 'S', line: 'solid' }, { id: 'light', label: 'Światło', color: 'info', letter: 'W', line: 'double' }],
    linkKinds: [{ id: 'memory', label: 'To samo wspomnienie', color: 'info' }],
    ruleLayers: [{ id: 'repeat', rule: 'sameForm', min: 2, show: 'underline', label: 'Powtórzenia' }]
  }],
  entities: [{
    ref: '@pracownia/q/strach', kinds: ['question'],
    data: {
      form: 'interactive', prompt: 'Zaznacz w obu fragmentach słowa o strachu.', time: 2, difficulty: 1,
      drawing: {
        size: [360, 520], alt: 'Dwa krótkie fragmenty książki „Most i latarnia” obok siebie', elements: [{ type: 'world' }],
        world: {
          kits: ['@pracownia/tekst'], layout: 'columns',
          texts: [
            { id: 'a', work: '@most-i-latarnia', loc: 's. 41', label: 'A. Brzeska, Most i latarnia, Kraków 2003, s. 41', verses: [{ loc: 's. 41', text: BRIDGE[0] }] },
            { id: 'b', work: '@most-i-latarnia', loc: 's. 187', label: 'A. Brzeska, Most i latarnia, Kraków 2003, s. 187', verses: [{ loc: 's. 187', text: BRIDGE[1] }] }
          ]
        }
      },
      sceneTask: { kind: 'build', goal: "count(segments(a, 's. 41'), it.cat == 'fear') >= 1 && count(segments(b, 's. 187'), it.cat == 'fear') >= 1", solved: { text: { segments: [{ text: 'a', loc: 's. 41', words: [9, 9], cat: 'fear' }, { text: 'b', loc: 's. 187', words: [8, 8], cat: 'fear' }] } } }
    }
  }],
  /* a sheet of its own: what a public page leads to */
  worksheets: [{
    ref: '@pracownia/wspomnienia', name: 'Dwa wspomnienia jednego mostu', story: 'Ta sama noc, opowiedziana dwa razy.',
    phases: [{ id: 'p1', name: 'Porównaj', purpose: 'core', tasks: [{ id: 't1', title: 'Strach', text: 'Co zmieniło się między stroną 41 a stroną 187?', steps: [], final: '@pracownia/q/strach' }] }]
  }]
};

/**
 * Two files for the import of a set (`recreatio/collection-set`): „open" goes to a public group, „home" to a private one. The second one points at the songs of
 * the prayer book, so it is made when that is there: `idOf` gives the entry of a song.
 */
const setOf = (parts) => ({
  format: 'recreatio/collection-set', version: 1, name: 'Nad rzeką',
  circles: [{ id: 'open', name: 'Otwarta półka', suggest: 'public', belongsTo: [] }, { id: 'home', name: 'Dom nad rzeką', suggest: 'private', belongsTo: ['open'] }],
  parts
});
export const FIRST = setOf([{ circle: 'open', part: 'library', document: openShelf }, { circle: 'home', part: 'liturgy', document: liturgy }]);
export const SONGS = ['walk.song.a', 'walk.song.b', 'walk.evening'];
export const second = (idOf) => JSON.parse(SONGS.reduce((s, id) => s.replaceAll(`"@${id}"`, JSON.stringify(idOf[id])),
  JSON.stringify(setOf([{ circle: 'open', part: 'knowledge', document: laboratory }, { circle: 'home', part: 'library', document: homeShelf }, { circle: 'home', part: 'scriptorium', document: writing }]))));

/* -- The world of Orbis: two towers that lean on the shelves ------------------------------------------------------------------------------------- */

const orbis = (format, more) => ({ format, version: 1, part: 'orbis', collection: 'nad-rzeka', ...more });
/** `shelf`: the library the tower may point into (public, because the world is). */
export const worldOf = (shelf) => [
  orbis('recreatio/orbis-world', {
    world: { title: 'Nad rzeką', language: 'pl', audience: 'Klasa 7, każdy sam.', viewpoint: 'Kto idzie obok.', shelves: [{ name: 'polka', part: 'bibliotheca', library: shelf }] },
    regions: [{ name: 'droga', in: null, title: 'Droga', question: 'Kto idzie obok mnie?' }]
  }),
  orbis('recreatio/orbis-region', {
    region: { name: 'droga' },
    towers: [
      {
        name: 'niespokojne-serce', title: 'Niespokojne serce', minutes: 5,
        slides: [{ name: 'zdanie', text: `Święty Augustyn zaczyna swoją książkę od jednego zdania:\n\n![${RESTLESS}|polka:confessiones, ks. I, rozdz. 1, ak. 1]\n\nSerce szuka, bo jest skądś i dokądś.` }],
        entrances: [{ name: 'start', needs: [] }], groups: [{ name: 'szuka', title: 'Mówi, dlaczego serce szuka' }],
        questions: [{ name: 'dokad', groups: ['szuka'], ask: { form: 'one', prompt: 'Gdzie według Augustyna serce znajduje spokój?', options: ['w Bogu', 'w podróży', 'w książkach'], correct: 0 }, mistakes: [{ answer: 'w podróży', loses: { szuka: 80 } }, { answer: 'w książkach', loses: { szuka: 80 } }] }],
        rests: [{ on: 'polka:confessiones', place: 'ks. I, rozdz. 1, ak. 1', role: 'quotes' }]
      },
      {
        name: 'samarytanin', title: 'Człowiek przy drodze', minutes: 6,
        slides: [{ name: 'droga', text: 'Trzech ludzi widzi to samo. Dwóch przechodzi drugą stroną, jeden się zatrzymuje:\n\n![polka:samarytanin-wujek]' }],
        entrances: [{ name: 'start', needs: [] }], groups: [{ name: 'blizni', title: 'Wie, kto okazał się bliźnim' }],
        questions: [{ name: 'kto', groups: ['blizni'], ask: { form: 'one', prompt: 'Kto okazał się bliźnim?', options: ['Samarytanin', 'kapłan', 'lewita'], correct: 0 }, mistakes: [{ answer: 'kapłan', loses: { blizni: 90 } }, { answer: 'lewita', loses: { blizni: 90 } }] }],
        rests: [{ on: 'polka:wujek', place: 'Łk 10,30-37', role: 'quotes' }]
      },
      {
        name: 'noc-na-promie', title: 'Noc na promie', minutes: 5,
        slides: [{ name: 'scena', text: 'Olchowicz liczy wszystko. W jednej scenie przestaje liczyć. Znajdź ją w swojej książce i przeczytaj.' }],
        entrances: [{ name: 'start', needs: [] }], groups: [{ name: 'scena', title: 'Opowiada scenę na promie' }],
        questions: [{ name: 'ksiega', groups: ['scena'], ask: { form: 'one', prompt: 'Co zrobił Olchowicz z księgą?', options: ['zamknął ją', 'wrzucił do rzeki', 'oddał Helenie'], correct: 0 }, mistakes: [{ answer: 'wrzucił do rzeki', loses: { scena: 80 } }, { answer: 'oddał Helenie', loses: { scena: 80 } }] }],
        rests: [{ on: 'polka:kupiec-i-rzeka', place: 'rozdz. 7, ak. 12 - rozdz. 7, ak. 14', role: 'quotes' }]
      }
    ]
  })
];

/** Whose rights stand how: the table of the page „Rechte" (`recreatio/rights`). */
export const RIGHTS = {
  open: { format: 'recreatio/rights', version: 1, rights: [
    { of: '@wujek', state: 'free', why: 'Tłumacz zmarł w 1597 r.' }, { of: '@confessiones', state: 'free', why: 'Autor zmarł w 430 r.' }, { of: '@kupiec-i-rzeka', state: 'free', why: 'Autor zmarł w 1898 r.' }, { of: '@most-i-latarnia', state: 'protected', why: 'Autorka żyje.' }
  ] },
  home: { format: 'recreatio/rights', version: 1, rights: [
    ...['nadrzeczny', 'maly-katechizm', 'swiat-w-ruchu', 'rozmowy-przy-studni', 'listy-z-latarni'].map((k) => ({ of: `@${k}`, state: 'protected', why: 'Autor żyje.' })),
    { of: '@nauki-wiejskie', state: 'free', why: 'Autor zmarł w 1861 r.' }, { of: '@piesn-przewoznika', state: 'free' }, { of: '@piesn-przewoznika-nagranie', state: 'own' }
  ] }
};

/* -- Files: two short sounds and the pictures of the schoolbook, made here ------------------------------------------------------------------------- */

export function wav(seconds, notes) {
  const rate = 8000, n = Math.round(seconds * rate), out = Buffer.alloc(44 + n * 2);
  out.write('RIFF', 0); out.writeUInt32LE(36 + n * 2, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
  out.writeUInt32LE(rate, 24); out.writeUInt32LE(rate * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i += 1) { const t = i / rate, step = seconds / notes.length, k = Math.min(notes.length - 1, Math.floor(t / step)), at = t - k * step; out.writeInt16LE(Math.round(5000 * Math.exp(-at * 1.5) * Math.sin(2 * Math.PI * notes[k] * t)), 44 + i * 2); }
  return out;
}
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** A drawing of pendulums as PNG: every rod is [x of the top, length, angle in degrees]. */
export function pendulums(rods, width = 900, height = 620) {
  const px = Buffer.alloc((width * 3 + 1) * height, 255);
  for (let y = 0; y < height; y += 1) px[y * (width * 3 + 1)] = 0;
  const dot = (cx, cy, r, [a, b, c]) => { for (let y = Math.floor(cy - r); y <= cy + r; y += 1) for (let x = Math.floor(cx - r); x <= cx + r; x += 1) if (x >= 0 && y >= 0 && x < width && y < height && (x - cx) ** 2 + (y - cy) ** 2 <= r * r) { const i = y * (width * 3 + 1) + 1 + x * 3; px[i] = a; px[i + 1] = b; px[i + 2] = c; } };
  for (let x = 60; x < width - 60; x += 1) dot(x, 60, 5, [90, 90, 96]);
  for (const [x, length, angle] of rods) for (const [turn, ink] of [[0, [205, 205, 212]], [angle, [40, 62, 110]]]) {
    const a = (turn * Math.PI) / 180;
    for (let s = 0; s <= length; s += 1) dot(x + s * Math.sin(a), 60 + s * Math.cos(a), 2.5, ink);
    dot(x + length * Math.sin(a), 60 + length * Math.cos(a), 26, ink);
  }
  const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(px)), chunk('IEND', Buffer.alloc(0))]);
}
/** A ZIP without compression, as an e-book is unpacked and packed again. */
export function zip(files) {
  const parts = [], dir = []; let at = 0;
  for (const [name, data] of files) {
    const n = Buffer.from(name), h = Buffer.alloc(30), d = Buffer.alloc(46), sum = crc(data);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt32LE(sum, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
    d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(20, 4); d.writeUInt16LE(20, 6); d.writeUInt16LE(0x800, 8); d.writeUInt32LE(sum, 16); d.writeUInt32LE(data.length, 20); d.writeUInt32LE(data.length, 24); d.writeUInt16LE(n.length, 28); d.writeUInt32LE(at, 42);
    parts.push(h, n, data); dir.push(d, n); at += 30 + n.length + data.length;
  }
  const names = Buffer.concat(dir), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(names.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, names, end]);
}
export const SOUNDS = [
  { path: 'nagrania/piesn-przewoznika.wav', type: 'audio/wav', data: () => wav(12, [262, 294, 330, 349, 392, 349, 330, 294, 262, 330, 294, 262]) },
  { path: 'nagrania/pasterz.wav', type: 'audio/wav', data: () => wav(40, [196, 220, 247, 220]) }
];
/** The recording of the choir goes up on the page of the recording, as a person does it (`MusicFiles.tsx`). */
export const RECORDING = { of: 'piesn-przewoznika-nagranie', ...SOUNDS[0] };
export const PICTURES = [
  ['obrazy/hustawka.png', () => pendulums([[450, 430, 35], [450, 430, -35]])],
  ['obrazy/wahadla.png', () => pendulums([[290, 200, 28], [560, 420, 28]])]
];

/* -- Websites with passages: the made-up templates of `fixtures/fetch-sources.json` under Polish names, and the answers of the free one --------------- */

const POLISH = [['Old translation, 1599', 'Biblia Wujka, 1599'], ['Old translation', 'Biblia Wujka'], ['Free shelf', 'Wolna półka'], ['Closed house', 'Dom wydawcy'], ['New translation, 5th edition', 'Przekład nadrzeczny, wyd. 2'], ['"Voice"', '"Głos"'], ['Read aloud', 'Biblia do słuchania']];
const INVENTED_SITES = JSON.parse(POLISH.reduce((s, [a, b]) => s.replaceAll(a, b), readFileSync(new URL('./fixtures/fetch-sources.json', import.meta.url), 'utf8'))).good;
/** `same`: the titles of the same editions on the shelves, else the ladder calls them another translation. */
const SAME = { 'old-bible': ['Biblia w przekładzie ks. Jakuba Wujka'], 'own-bible': ['Pismo Święte. Przekład nadrzeczny'] };
export const SITES = { format: 'recreatio/fetch-sources', version: 1, sources: INVENTED_SITES.filter((s) => ['old-bible', 'own-bible', 'listen'].includes(s.key)).map((s) => ({ ...s, ...(SAME[s.key] === undefined ? {} : { same: SAME[s.key] }) })) };
/** What the free website answers, by the name of its page: the two chapters with the words of Wujek, the others with invented ones. */
export const sitePages = () => {
  const out = {}, names = SITES.sources[0].books;
  for (const [book, chapters] of Object.entries(COUNT)) for (const [c, count] of Object.entries(chapters)) {
    if (names[book] === undefined) continue;
    const title = `${names[book]} ${c}`, own = book === 'Ps' && c === '22' ? (v) => WUJEK_PS[v - 1] : book === 'Luke' && c === '10' ? (v) => WUJEK_LK[v - 30] ?? words(10, v) : undefined;
    out[title] = wiki(title, Number(c), count, own === undefined ? {} : { inside: own }).replace('<b>R</b>', `<b>${(own ?? (() => 'R'))(1)[0]}</b>`);
  }
  return out;
};
