/**
 * DIE VIER FÄLLE DER KAZANIA (2026-12-20) als fertige Importe ins Skryptorium — erfundene Texte, keine echten Predigten:
 *
 *   niedziela.json    nur ein Nagranie mit Transkript (kein Plan, kein Text), zwei Berichtigungen, drei Tags, ein Material
 *   rekolekcje.json   4 Tage × Kinder/Jugend/Erwachsene + eines nur für Männer; das Gemeinsame einmal am Ganzen und am Tag
 *   roraty.json       20 Tage EINER Geschichte, Personen und Symbole einmal
 *   pogrzeb.json      allgemein, mit Tags und einem Zitat aus einer Quelle, die nicht öffentlich ist (@przyklad-nadzieja)
 *
 *   node scripts/sermon-cases.mjs     schreibt templates/sermons/*.json   (geprüft: app-sermon-check.mjs)
 */

import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const doc = (name, entries) => ({ format: 'recreatio/scriptorium', version: 1, name, entries });

const sunday = doc('Przykład: kazanie niedzielne z samego nagrania', [
  { kind: 'text', key: 'kazanie/chleb-na-pustkowiu', data: {
    title: 'Pięć chlebów wystarczy', readings: 'Iz 55,1-3; Rz 8,35.37-39; Mt 14,13-21', kinds: ['sunday'], audience: ['adults'], topics: ['zaufanie'],
    konspekt: '1. Pusty koszyk na pikniku\n2. Uczniowie liczą, Jezus dziękuje\n3. Co mam dzisiaj w rękach',
    materials: [{ kind: 'link', label: 'Mapa Jeziora Galilejskiego', url: 'https://example.org/mapa', note: 'Miejsce, o którym mowa.' }]
  } },
  { kind: 'delivery', key: 'kazanie/chleb-na-pustkowiu/2026-08-02', data: {
    texts: ['@kazanie/chleb-na-pustkowiu'], date: '2026-08-02', occasion: 'Msza o 10.00', place: 'Kościół przykładowy', audio: 'https://example.org/nagrania/2026-08-02.mp3',
    summary: 'Nie trzeba mieć dużo, żeby oddać to Jezusowi.',
    transcript: '[0:00] Drodzy bracia i siostry, wyobraźcie sobie pusty koszyk na pikniku.\n\n[2:10] Było tam trzy tysiące mężczyzn, a uczniowie mieli tylko pięć chlebów i dwie ryby.\n\n[6:12] Działo się to na górze kuszenia, daleko od miasta.\n\n[9:30] Co ja mam dzisiaj w rękach?',
    corrections: [
      { at: '2:10', quote: 'trzy tysiące mężczyzn', was: 'Liczba z innego miejsca w Biblii.', right: 'Było **pięć tysięcy** mężczyzn, nie licząc kobiet i dzieci (Mt 14,21).', kind: 'error' },
      { at: '6:12', quote: 'na górze kuszenia', was: 'Pomylone miejsce.', right: 'Ewangelia mówi o miejscu pustynnym nad Jeziorem Galilejskim.', kind: 'imprecise' }
    ]
  } }
]);

const DAYS = [
  ['Poznany', 'Ps 139,1-6', 'Bóg zna mnie, zanim coś powiem.'], ['Zgubiony', 'Łk 15,1-7', 'Ktoś mnie szuka.'],
  ['Przygarnięty', 'Łk 15,11-32', 'Dom, do którego można wrócić.'], ['Posłany', 'Mt 28,16-20', 'Wracam do swoich.']
];
const WHO = [['children', 'Dzieci'], ['youth', 'Młodzież'], ['adults', 'Dorośli']];
const retreat = doc('Przykład: rekolekcje 4 dni × 3 grupy + kazanie dla mężczyzn', [
  { kind: 'project', key: 'rekolekcje-2026', data: {
    projectType: 'retreat', title: 'Ty mnie znasz', kinds: ['retreat'], topics: ['powrót'], intro: 'Cztery dni o Bogu, który zna i szuka.', konspekt: '1. Znasz mnie\n2. Szukasz mnie\n3. Czekasz na mnie\n4. Posyłasz mnie',
    readings: 'Ps 139', terms: [{ term: 'dom', kind: 'symbol', says: 'Miejsce, w którym ktoś mnie zna po imieniu.' }, { term: 'nawrócenie', kind: 'term', says: 'Powrót, nie kara.' }],
    materials: [{ kind: 'link', label: 'Kartka na cztery dni', url: 'https://example.org/kartka' }],
    levels: [{ name: 'Dzień' }], dimensions: [{ key: 'audience', name: 'Słuchacze', values: WHO.map(([key, name]) => ({ key, name })) }]
  } },
  ...DAYS.flatMap(([title, readings, core], i) => [
    { kind: 'node', key: `rekolekcje-2026/d${i + 1}`, data: { project: '@rekolekcje-2026', order: i + 1, title, readings, konspekt: core, split: 'audience' } },
    ...WHO.flatMap(([who, name], j) => {
      const key = `rekolekcje-2026/d${i + 1}/${who}`;
      return [
        { kind: 'text', key: `${key}/kazanie`, data: { title: `${title} — ${name.toLowerCase()}`, date: `2026-03-${String(8 + i).padStart(2, '0')}`, konspekt: `Dzień ${i + 1} opowiedziany dla grupy: ${name.toLowerCase()}.` } },
        { kind: 'node', key, data: { project: '@rekolekcje-2026', parent: `@rekolekcje-2026/d${i + 1}`, order: j + 1, variant: who, text: `@${key}/kazanie` } }
      ];
    })
  ]),
  { kind: 'text', key: 'rekolekcje-2026/mezczyzni/kazanie', data: { title: 'Ojciec, który biegnie', date: '2026-03-10', konspekt: 'O sile, która wychodzi naprzeciw.' } },
  { kind: 'node', key: 'rekolekcje-2026/mezczyzni', data: { project: '@rekolekcje-2026', order: 9, title: 'Kazanie dla mężczyzn', tags: ['men'], text: '@rekolekcje-2026/mezczyzni/kazanie' } }
]);

/* 20 Tage vom 30. November an, ohne Sonntage. */
const roratyDates = (() => { const out = []; for (let d = new Date(Date.UTC(2026, 10, 30)); out.length < 20; d = new Date(d.getTime() + 86400000)) if (d.getUTCDay() !== 0) out.push(d.toISOString().slice(0, 10)); return out; })();
const THINGS = ['Iskra', 'Puste naczynie', 'Oliwa', 'Cudzy płaszcz', 'Próg', 'Cisza', 'Mapa z dziurą', 'Śnieg', 'Dwoje drzwi', 'List', 'Wiatr', 'Most', 'Pożyczony chleb', 'Echo', 'Zgaszone okno', 'Ślady', 'Wspólny ogień', 'Pasterz bez stada', 'Gwiazda nisko', 'Światło w dłoniach'];
const roraty = doc('Przykład: Roraty, 20 dni jednej historii', [
  { kind: 'project', key: 'roraty-2026', data: {
    projectType: 'roraty', title: 'Lampa Tobiasza', kinds: ['roraty'], topics: ['światło'], intro: 'Chłopiec niesie lampę przez dwadzieścia wiosek i nie może dać jej zgasnąć.',
    konspekt: 'Każdego dnia jedna wioska, jedno spotkanie, jedna kropla oliwy.', levels: [{ name: 'Dzień' }],
    terms: [{ term: 'Tobiasz', kind: 'character', says: 'Ma dziesięć lat i boi się ciemności.' }, { term: 'Babcia Anna', kind: 'character', says: 'Dała mu lampę.' }, { term: 'lampa', kind: 'symbol', says: 'Wiara, którą się niesie dla innych.' }]
  } },
  ...THINGS.flatMap((title, i) => {
    const n = String(i + 1).padStart(2, '0');
    return [
      { kind: 'text', key: `roraty-2026/${n}/kazanie`, data: { title, date: roratyDates[i], audience: ['children'], konspekt: `Dzień ${i + 1}: ${title.toLowerCase()}. Co wczoraj zostało w lampie?` } },
      { kind: 'node', key: `roraty-2026/${n}`, data: { project: '@roraty-2026', order: i + 1, title, text: `@roraty-2026/${n}/kazanie` } }
    ];
  })
]);

const funeral = doc('Przykład: kazanie pogrzebowe, ogólne', [
  { kind: 'text', key: 'kazanie/pogrzeb-nadzieja', data: {
    title: 'Nie bez nadziei', readings: '1 Tes 4,13-18; J 14,1-6', kinds: ['funeral'], audience: ['adults'], topics: ['nadzieja', 'śmierć'],
    body: 'Smutek nie jest brakiem wiary.\n\nKtoś napisał, że nadzieja jest pamięcią o przyszłości [@przyklad-nadzieja, s. 23].',
    konspekt: '1. Wolno płakać\n2. Przygotowane mieszkanie\n3. Do zobaczenia',
    materials: [{ kind: 'source', ref: '@przyklad-nadzieja', locator: 's. 23' }]
  } }
]);

/** Die Quelle des letzten Falls — sie liegt in der Bibliothek, nicht im Skryptorium. */
export const funeralSource = { format: 'recreatio/library', version: 1, entries: [
  { kind: 'person', key: 'przyklad-autor', data: { name: 'Jan Przykładowy', givenNames: 'Jan', surname: 'Przykładowy' } },
  { kind: 'work', key: 'przyklad-nadzieja', data: { workType: 'book', title: 'O nadziei (przykład)', authors: ['@przyklad-autor'], year: '1999', publisher: 'Wydawnictwo Przykładowe', notes: 'PRYWATNA NOTATKA' } }
] };

export const CASES = { niedziela: sunday, rekolekcje: retreat, roraty, pogrzeb: funeral };
const at = (name) => new URL(`../../templates/sermons/${name}.json`, import.meta.url);
export const written = async (name) => JSON.parse(await readFile(at(name), 'utf8'));

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  for (const [name, one] of Object.entries({ ...CASES, 'pogrzeb-zrodlo-biblioteka': funeralSource })) await writeFile(at(name), `${JSON.stringify(one, null, 2)}\n`);
  console.log(`templates/sermons: ${Object.keys(CASES).length + 1} files`);
}
