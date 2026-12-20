/**
 * 2026-12-20 — THE FIVE SCENES OF THE KIT GUIDE AS ONE COURSE (`example-scenes`), put together from the fixtures
 * (scripts/fixtures/scenes: blinker, alternating, pouring, christmasdate, gifts) — never copied by hand. One topic, the questions,
 * the scenes as graphics, a laboratory "Migacz" (a worksheet with six tasks and findings that take measured values), two
 * demonstrations as a story. Used by `import-formats.mjs`; `app-scene-guide-check.mjs` imports it and runs every scene.
 */
import { readFile } from 'node:fs/promises';

const load = async (name) => JSON.parse(await readFile(`scripts/fixtures/scenes/${name}.json`, 'utf8'));

export async function sceneExampleCourse() {
  const [blinker, alternating, pouring, christmas, gifts] = await Promise.all(['blinker', 'alternating', 'pouring', 'christmasdate', 'gifts'].map(load));
  const topic = (ref, nazwa) => ({ ref: `@sceny/t/${ref}`, kind: '@sceny/k/temat', data: { nazwa } });
  const slide = (ref, tytul, tekst, about) => ({ ref: `@sceny/s/${ref}`, kind: '@sceny/k/slajd', data: { tytul, tekst, o_czym: [`@sceny/t/${about}`] } });
  const question = (ref, { group: _own, ...q }, about, explain, group) => ({ ref: `@sceny/q/${ref}`, kind: 'question', data: { ...q, ...(group === undefined ? {} : { group: `sceny/${group}` }), about: [`@sceny/t/${about}`], explain: [`@sceny/s/${explain}`] } });
  const EXPLAIN = ['opornik', 'tranzystor', 'kondensator', 'migacz', 'migacz', 'migacz'];
  const ABOUT = ['obwod', 'tranzystor', 'kondensator', 'migacz', 'migacz', 'migacz'];
  /* The last three are evidence for the same thing: the pace of the blinker. */
  const GROUP = [undefined, undefined, undefined, 'tempo', 'tempo', 'tempo'];
  const TASKS = [
    ['Zapal diodę', [], ['Dioda znosi około 20 mA. Bez opornika popłynie o wiele za dużo.']],
    ['Tranzystor jako wyłącznik', ['t1'], ['Tranzystor włącza mały prąd w bazie. I baza potrzebuje opornika.']],
    ['Kondensator robi czas', ['t1'], ['Im większy opornik i kondensator, tym dłużej trwa ładowanie.']],
    ['Dokończ migacz', ['t2', 't3'], ['Każdy kondensator łączy kolektor jednego tranzystora z bazą drugiego.']],
    ['Raz na sekundę', ['t4'], ['Okres rośnie z opornikami bazy i z kondensatorami.', 'Zacznij od 47 µF.']],
    ['Nierówno', ['t5'], ['Każda połówka ma swój opornik i swój kondensator.']]
  ];
  return {
    format: 'recreatio.cogita.course', version: 1, name: 'Sceny i laboratorium — pięć przykładów',
    kinds: [
      { ref: '@sceny/k/temat', name: 'Temat nauki', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }] },
      { ref: '@sceny/k/slajd', name: 'Slajd', label: '{tytul}', fields: [{ key: 'tytul', label: 'Tytuł', type: 'line' }, { key: 'tekst', label: 'Tekst', type: 'markup' }, { key: 'o_czym', label: 'O czym', type: 'ref', to: ['@sceny/k/temat'], multi: true }] }
    ],
    entities: [
      topic('obwod', 'Obwód prądu'), topic('tranzystor', 'Tranzystor'), topic('kondensator', 'Kondensator'), topic('migacz', 'Migacz'),
      topic('ph', 'Kwasy i zasady'), topic('narodzenie', 'Data Bożego Narodzenia'), topic('dary', 'Dary Ducha Świętego'),
      slide('opornik', 'Dioda potrzebuje opornika', 'Dioda LED ma przy 20 mA około 2 V. Resztę napięcia baterii musi wziąć na siebie opornik.', 'obwod'),
      slide('tranzystor', 'Mały prąd włącza duży', 'Prąd bazy otwiera tranzystor: od kolektora do emitera płynie wtedy prąd nawet kilkaset razy większy.', 'tranzystor'),
      slide('kondensator', 'Kondensator robi czas', 'Kondensator ładuje się przez opornik tym wolniej, im większe są oba. Dlatego napięcie rośnie powoli, a nie od razu.', 'kondensator'),
      slide('migacz', 'Dwa tranzystory, które się wyłączają', 'Gdy jeden tranzystor się otwiera, kondensator zamyka drugi. Dopiero gdy się przeładuje, role się odwracają — i tak bez końca.', 'migacz'),
      slide('ph', 'Zobojętnianie', 'Kwas i zasada zobojętniają się w równych ilościach. Wskaźnik pokazuje to barwą, a roztwór się ogrzewa.', 'ph'),
      slide('narodzenie', 'Od poczęcia do narodzin', 'Dawni chrześcijanie łączyli dzień śmierci i dzień poczęcia. Dziewięć miesięcy później wypada dzień narodzin.', 'narodzenie'),
      slide('dary', 'Siedem darów', 'Hebrajski tekst wymienia sześć darów, Septuaginta i Wulgata — siedem.', 'dary'),
      ...blinker.questions.map((q, i) => question(`migacz-${i + 1}`, q, ABOUT[i], EXPLAIN[i], GROUP[i])),
      question('zobojetnienie', pouring.questions[0], 'ph', 'ph'),
      question('data-narodzenia', christmas.questions[0], 'narodzenie', 'narodzenie'),
      question('dary-ducha', gifts.questions[0], 'dary', 'dary')
    ],
    graphics: [
      { ref: '@sceny/g/migacz', name: 'Migacz', drawing: blinker.scenes.whole },
      { ref: '@sceny/g/prad-przemienny', name: 'Prąd przemienny i kondensator', drawing: alternating.scenes.lag },
      { ref: '@sceny/g/zlewki', name: 'Zlewki', drawing: pouring.scenes.mix },
      { ref: '@sceny/g/data', name: 'Skąd data Bożego Narodzenia', drawing: christmas.scenes.derivation }
    ],
    worksheets: [{
      ref: '@sceny/ark/migacz', name: 'Laboratorium: migacz', subject: 'fizyka',
      brief: {
        role: 'Elektronik w pracowni sygnalizacji', objective: 'Zbuduj migacz, który mruga raz na sekundę, i powiedz, od czego zależy jego tempo.',
        context: 'Zepsuł się sygnalizator na przejściu dla pieszych. W pudełku są oporniki, kondensatory, dwie diody i dwa tranzystory.',
        constraints: ['Żadna część nie może się spalić.'], success: ['okres od 0,8 do 1,2 sekundy', 'prąd diody najwyżej 20 mA']
      },
      resources: [{ id: 'r-schemat', name: 'Wzorzec', kind: 'image', graphic: '@sceny/g/migacz', needs: ['t4'] }],
      methods: [{ id: 'm-miganie', name: 'Przerzutnik', text: 'Zmieniaj jedną wartość naraz i za każdym razem zmierz okres.', towers: ['@sceny/t/migacz'], groups: ['sceny/tempo'], slides: ['@sceny/s/migacz'] }],
      findings: [
        { id: 'f-prad', name: 'Prąd diody', type: 'number', unit: 'A', task: 't1', question: '@sceny/q/migacz-1', take: 'led1.i', verify: 'own' },
        { id: 'f-okres', name: 'Okres', type: 'number', unit: 's', task: 't5', question: '@sceny/q/migacz-5', take: 'period(led1.i)', verify: 'own' },
        { id: 'f-swieci', name: 'Lewa dioda świeci przez', type: 'number', unit: 's', task: 't6', question: '@sceny/q/migacz-6', take: 'high(led1.i)', verify: 'own' }
      ],
      phases: [{
        id: 'p1', name: 'Budowa', purpose: 'core',
        tasks: TASKS.map(([title, needs, hints], i) => ({ id: `t${i + 1}`, title, ...(needs.length === 0 ? {} : { needs }), towers: [`@sceny/t/${ABOUT[i]}`], ...(GROUP[i] === undefined ? {} : { groups: [`sceny/${GROUP[i]}`] }), complete: 'correct', hints, ...(i === 0 ? {} : { methods: ['m-miganie'] }), content: [{ question: `@sceny/q/migacz-${i + 1}` }] }))
      }],
      deliverable: { title: 'Opis migacza', text: 'Opisz w trzech zdaniach, od czego zależy tempo migania.', findings: ['f-prad', 'f-okres', 'f-swieci'], write: true, model: 'Tempo wyznaczają oporniki bazy i kondensatory: im są większe, tym dłużej trwa przeładowanie. Każda połówka ma własny opornik i kondensator, dlatego można ustawić czas świecenia każdej diody osobno.' }
    }],
    flows: [{
      ref: '@sceny/przebieg/pokaz', name: 'Pokaz: zlewki i migacz',
      start: 'z1',
      graph: {
        nodes: [
          ...[1, 2, 3, 4, 5].map((at) => ({ id: `z${at}`, type: 'show', config: { title: at === 1 ? 'Dwie zlewki' : 'Zobojętnianie', drawing: { graphic: '@sceny/g/zlewki', set: { at } } } })),
          { id: 'fale', type: 'show', config: { title: 'Kondensator się spóźnia', drawing: '@sceny/g/prad-przemienny' } },
          { id: 'migacz', type: 'show', config: { title: 'Migacz', drawing: '@sceny/g/migacz' } },
          { id: 'koniec', type: 'end' }
        ],
        edges: ['z1', 'z2', 'z3', 'z4', 'z5', 'fale', 'migacz', 'koniec'].slice(0, -1).map((from, i, all) => ({ from, out: 'next', to: all[i + 1] ?? 'koniec' })),
        positions: {}
      }
    }]
  };
}
