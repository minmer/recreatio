/** Made-up schemes for `app-scheme-drawing-check` and `app-scheme-pictures`: every form, filled as it might be; the sketches of the guide among them. */
import type { Scheme, SchemeItem, SchemeLink } from '../../src/app/pages/motion/scene/scheme/scheme';
import { readSchemeText } from '../../src/app/pages/motion/scene/scheme/schemeText';

const text = (info: string, body: string, more: Partial<Scheme> = {}): Scheme => { const r = readSchemeText(info, body); if (r.bad.length > 0) throw new Error(`${info}: ${JSON.stringify(r.bad)}`); return { ...r.scheme, id: info, key: `b:${info}`, ...more }; };
const child = (id: string, form: string, items: readonly (readonly [string, string, string, string?])[], links: readonly SchemeLink[] = [], more: Partial<Scheme> = {}): Scheme => ({ id, name: '', form, columns: [], rows: [], items: items.map(([i, place, words, key]) => ({ id: i, place, text: words, ...(key === undefined ? {} : { key }) })), links, ...more });
const board = (id: string, place: string, name: string, c: Scheme): SchemeItem => ({ id, place, text: name, key: `b:${c.id}`, opens: c.id, child: c });
const link = (id: string, from: string, to: string, kind: string, label?: string): SchemeLink => ({ id, from, to, kind, ...(label === undefined ? {} : { label }) });

export const PLAIN: readonly Scheme[] = [
  text('words Na początku było Słowo', 'line #a: En arche\n  also: Na początku\n  under: Rdz 1\n  under: przed światem\nline #b: en\n  also: było\n  under: był\n  under: jest\n  under: będzie\nline #c: ho logos\n  also: Słowo\n  under: pro·log: przed·mowa\n  under: bio·logia: nauka o życiu'),
  text('callout Prawo ruchu', 'line #f: siła\nline #x: równa się\nline #m: masa\nline #y: razy\nline #a: przyspieszenie\n  note: jak szybko zmienia się prędkość', { items: [{ id: 'f', place: 'line', text: 'Siła' }, { id: 'e', place: 'line', text: 'to' }, { id: 'm', place: 'line', text: 'masa' }, { id: 'r', place: 'line', text: 'razy' }, { id: 'a', place: 'line', text: 'przyspieszenie' }, { id: 'n1', place: 'note/f', text: 'co pcha lub ciągnie' }, { id: 'n2', place: 'note/m', text: 'ile jest materii' }, { id: 'n3', place: 'note/a', text: 'jak szybko zmienia się prędkość' }] }),
  text('phrases Why we do not lose heart', 'clause: We do not lose heart\n  clause: our outer self is wasting away\n  clause: our inner self is being renewed day by day\n    clause: this light affliction is working for us\n    note: light and momentary', { items: [{ id: 'a', place: 'clause', text: 'We do not lose heart', level: 0, joint: 'therefore' }, { id: 'b', place: 'clause', text: 'our outer self is wasting away', level: 1, joint: 'although' }, { id: 'c', place: 'clause', text: 'our inner self is renewed day by day', level: 1, joint: 'yet' }, { id: 'd', place: 'clause', text: 'this light affliction prepares a weight of glory', level: 2, joint: 'for' }, { id: 'n', place: 'note/d', text: 'light against weight' }] }),
  text('mirror Kto straci, ten zyska', 'step: Kto chce iść za Mną\nstep: niech się zaprze siebie\nstep: kto straci życie, znajdzie je\nstep: cóż pomoże zyskać świat\nstep: wtedy odda każdemu'),
  text('root Philosophy', 'word #a: philo\n  means: love, friendship\nword #b: sophia\n  means: wisdom'),
  text('chain Jak rodzi się nawyk', 'short: Nikt nie wybiera nawyku, każdy wybiera pierwszy krok.\n- raz, z ciekawości\n- drugi raz jest łatwiej\n- już nie pytam\n- brakuje, gdy tego nie ma'),
  text('chain Six steps of a recipe', '- weigh the flour\n- warm the milk\n- wait for the yeast\n- knead\n- let it rest an hour\n- bake'),
  text('stairs Coraz głębiej', '- słyszę\n- rozumiem\n- pamiętam\n- robię'),
  text('stairs Up the stairs', 'up\n- I must\n- I should\n- I may\n- I want to'),
  text('time Der Bau der Brücke', 'point @1885: Erste Skizze\npoint @1889: Baubeginn\npoint @1892: Einsturz eines Pfeilers\npoint @1901: Eröffnung\npoint @1945: Zerstörung\ntoday @2026: heute'),
  text('cycle Wasser im Kreis', 'station #a: Meer\nstation #b: Wolke\nstation #c: Regen\nstation #d: Fluss\n  out: ein Teil versickert'),
  text('turn The lost key', 'before: locked out in the rain\npoint: the neighbour opens\nafter: tea in a strange kitchen\nafter: a friendship'),
  text('derive Miłość krok dalej', '- Kocham cię\n- Chcę twojego dobra\n- Chcę twojego dobra także wtedy, gdy kosztuje'),
  text('converge Why the bridge fell', 'cause: thin steel\ncause: a cold night\ncause: too much traffic\nresult: it broke'),
  text('spread Jedno słowo', 'source: Przebaczam\nresult: ona śpi spokojnie\nresult: on wraca do domu\nresult: dzieci się śmieją'),
  text('knot The night of the storm', 'cause: a warm sea\ncause: no wind for days\nevent: the storm\nresult: the harbour is empty\nresult: people help each other\nresult: a new dam'),
  text('ways He has hurt me', 'situation: He has hurt me\nway #a: I pay him back\n  now: it feels good\n  later: we are two enemies\nway #b: I say nothing\n  now: peace\n  later: it eats me up\nway #c: I talk to him\n  now: hard\n  later: open again'),
  text('tree Instruments', 'root: Instruments\nbranch #a: strings\n  twig: violin\n  twig: cello\nbranch #b: wind\n  twig: flute\n  twig: horn\nbranch #c: percussion\n  twig: drum'),
  text('table Nawyk a decyzja', '| | Nawyk | Decyzja |\n| Kto działa? | samo się dzieje | ja |\n| Ile kosztuje? | nic, na początku | od razu |\n| Dokąd prowadzi? | do powtórki | do wolności |'),
  text('table Three ways to travel', '| | Train | Car | Bicycle |\n| How fast? | two hours | ninety minutes | a whole day |\n| What do I see? | fields | the road | everything |\n| Who comes along? | strangers | my family | the wind |'),
  text('lanes Góra i Ogród', 'head #a: Góra Przemienienia\n  step: Mojżesz i Eliasz\n  step: jako Bóg\nhead #b: Ogród Oliwny\n  step: anioł pociesza\n  step: jako człowiek'),
  text('balance Moving to the city', 'matter: Moving to the city\ngood: work close by\ngood: friends from school\ngood: theatre\nprice: noise\nprice: a small flat without a garden'),
  text('match Siewca', 'picture #a: siewca\n  meaning: ten, kto mówi\npicture #b: ziarno\n  meaning: słowo\npicture #c: droga\n  meaning: serce, po którym każdy chodzi\npicture #d: ptaki'),
  text('row Three virtues', '- faith\n- hope\n- love'),
  text('overlap Teacher and gardener', 'left: speaks\nleft: marks tests\ncommon: waits\ncommon: cannot make anything grow\nright: digs\nright: waters'),
  { ...text('poles Góra i Ogród', 'left #a: Góra Przemienienia\nmiddle: Piotr\nmiddle: Jakub\nmiddle: Jan\nright #b: Góra Oliwna\nunderLeft: jako Bóg\nunderRight: jako człowiek'), id: 'poles-mountains', name: 'Ci sami trzej' },
  text('poles Mercy and justice', 'short: Neither is true without the other.\nleft: Mercy\nmiddle: one heart\nright: Justice\nunderLeft: he is forgiven\nunderLeft: he may come back\nunderRight: what was taken is given back'),
  text('instead Freedom', 'usual: I can do what I like\ntrue: I can do what is good\nwhy: a habit also does what it likes\nwhy: only who is free can promise'),
  text('persons The garden', 'person #a: Jesus\nperson #b: Father\nbetween: two wills, one yes\n#a does #b: prays\n#b does #a: is silent'),
  text('persons A letter', 'person #a: grandmother\nperson #b: postman\nperson #c: grandson\n#a does #b: gives\n#b does #c: brings'),
  text('scale How free am I?', 'left: forced\nright: free\npoint @0.25: out of habit\npoint @0.55: because it was promised\npoint @0.8: out of love'),
  text('field Friends', 'across: seldom\nacross: often\nup: shallow\nup: deep\npoint @0.2,0.85: the friend from school\npoint @0.85,0.3: colleagues\npoint @0.8,0.8: my wife'),
  text('whole The Mass', 'whole: The Mass\npart: gathering\npart: listening\npart: offering\npart: communion\npart: sending'),
  text('layers Was man sieht', '- ein Stück Brot\n- eine Geste\n- eine Hingabe'),
  text('centre Patience', 'centre: Patience\naround: waits\naround: bears\naround: does not count\naround: hopes\naround: listens'),
  text('argument Reading aloud helps', 'claim: Reading aloud helps to remember\nground #g: two senses at once\n  source: a study with 95 students\nground: one cannot skip a line\nobjection #o: it takes too long\n  reply: but only once\ngranted: not for every text'),
  text('question Why does he wait?', 'question: Why does he wait so long?\nusual: he has no time\nmissing: he stays two days on purpose\nanswer: he wants to be trusted\nfollows: waiting is not absence'),
  text('net A small village', 'thing #a: well\nthing #b: women\nthing #c: news\nthing #d: market\nthing #e: quarrel\n#a leads-to #b\n#b does #c: carry\n#c leads-to #d\n#c leads-to #e\n#d because #a'),
  text('outline Plan of a day', 'point #a: morning\n  under: silence\n  under: coffee\npoint #b: noon\n  under: work\npoint: evening')
];

const debts = child('slips', 'chain', [['a', 'step', 'once, out of curiosity', 'c:once'], ['b', 'step', 'never really decided', 'c:never']]);
const yes = child('yes', 'chain', [['a', 'step', 'I know what it costs', 'c:cost'], ['b', 'step', 'I say it aloud', 'c:decided']]);
export const PARENT: Scheme = {
  id: 'free', key: 'b:free', name: 'A free yes', short: 'What just happened to me is not yet mine; what I decided is.', form: 'table', columns: [{ id: 'h', name: 'It happens' }, { id: 'd', name: 'I decide' }], rows: [{ id: 'how', name: 'How does it begin?' }, { id: 'where', name: 'Where does it lead?' }, { id: 'who', name: 'Who acts?' }],
  items: [board('x', 'how/h', 'How one slips into it', debts), board('y', 'how/d', 'How one says yes', yes), { id: 'p', place: 'where/h', text: 'debts', key: 'c:debts' }, { id: 'q', place: 'where/d', text: 'this one person', key: 'c:person' }, { id: 'r', place: 'who/h', text: 'nobody', key: 'c:nobody' }, { id: 's', place: 'who/d', text: 'I', key: 'c:i' }],
  links: [link('l1', 'x/b', 'y/b', 'opposite')]
};
export const OPENED: Scheme = {
  id: 'slips', key: 'b:slips', name: 'How one slips into it', short: 'Nobody chooses a habit; everybody chooses a first step.', form: 'stairs', columns: [], rows: [],
  items: [{ id: 'a', place: 'step', text: 'just once, out of curiosity', key: 'c:once' }, { id: 'b', place: 'step', text: 'the second time is easier' }, { id: 'c', place: 'step', text: 'I no longer ask myself', key: 'c:ask' }, { id: 'd', place: 'step', text: 'it was never decided', key: 'c:never' }, board('e', 'step', 'What it costs', child('cost', 'row', [['a', 'thing', 'money', 'c:money'], ['b', 'thing', 'sleep'], ['c', 'thing', 'trust']]))],
  links: []
};
const list3 = (id: string, a: string, b: string, c: string) => child(id, 'chain', [['a', 'step', a, `c:${id}a`], ['b', 'step', b, `c:${id}b`], ['c', 'step', c, `c:${id}c`]]);
export const NESTED: readonly Scheme[] = [
  PARENT, OPENED,
  { id: 'day', key: 'b:day', name: 'Three ways through a day', short: 'The same day, three answers.', form: 'row', columns: [], rows: [], items: [board('a', 'thing', 'Hurry', list3('hurry', 'the alarm rings', 'I run', 'I missed it all')), board('b', 'thing', 'Boredom', list3('bored', 'the alarm rings again and again', 'I scroll', 'where was the day')), board('c', 'thing', 'Attention', list3('attent', 'the alarm rings', 'I look out of the window', 'one thing at a time'))], links: [link('l1', 'a/c', 'c/c', 'opposite')] },
  { id: 'retreat', key: 'b:retreat', name: 'Freiheit', short: 'Frei ist, wer sich binden kann.', form: 'poles', columns: [], rows: [], items: [board('l', 'left', 'Freiheit von', child('von', 'outline', [['a', 'point', 'Zwang'], ['b', 'point', 'Angst'], ['c', 'point', 'Gewohnheit']])), { id: 'm', place: 'middle', text: 'ein Versprechen' }, board('r', 'right', 'Freiheit für', child('fuer', 'outline', [['a', 'point', 'einen Menschen'], ['b', 'point', 'eine Aufgabe']]))], links: [link('l1', 'l/a', 'r/a', 'turns')] },
  { id: 'ways2', key: 'b:ways2', name: 'Co zrobić z gniewem?', form: 'ways', columns: [], rows: [], items: [{ id: 's', place: 'situation', text: 'Jestem wściekły' }, board('a', 'way', 'Wybuchnąć', child('w1', 'balance', [['a', 'good', 'ulga'], ['b', 'price', 'wstyd']])), board('b', 'way', 'Poczekać', child('w2', 'balance', [['a', 'good', 'jasna głowa'], ['b', 'price', 'jedna noc']]))], links: [] },
  { id: 'centre2', key: 'b:centre2', name: 'A day of silence', short: 'Four talks around one question.', form: 'centre', columns: [], rows: [], items: [{ id: 'c', place: 'centre', text: 'What do I really want?' }, board('a', 'around', 'Desire', child('t1', 'instead', [['a', 'usual', 'I want everything'], ['b', 'true', 'I want one thing']])), board('b', 'around', 'Fear', child('t2', 'chain', [['a', 'step', 'I imagine'], ['b', 'step', 'I avoid']])), board('d', 'around', 'Trust', child('t3', 'persons', [['a', 'person', 'I'], ['b', 'person', 'You']], [link('k', 'a', 'b', 'does', 'speak to')])), board('e', 'around', 'Choice', child('t4', 'outline', [['a', 'point', 'today'], ['b', 'point', 'tomorrow']]))], links: [] }
];

/** A child that is its name and its thought (as in a net), or a quiet word beside the board. */
const thought = (id: string, place: string, name: string, short: string, more: Partial<SchemeItem> = {}): SchemeItem => ({ id, place, text: name, key: `b:${id}`, opens: id, child: { id, key: `b:${id}`, name, short, form: 'outline', columns: [], rows: [], items: [], links: [] }, ...more });
const aside = (id: string, name: string): SchemeItem => ({ id, place: 'aside', text: name, key: `b:${id}`, opens: id });
const block = (id: string, name: string, c: Scheme): SchemeItem => ({ id, place: '', text: name, key: `b:${id}`, flat: true, child: c });
const net = (id: string, name: string, items: readonly SchemeItem[], links: readonly SchemeLink[], more: Partial<Scheme> = {}): Scheme => ({ id, key: `b:${id}`, name, form: 'net', columns: [], rows: [], items, links, ...more });
const thing = (id: string, words: string, more: Partial<SchemeItem> = {}): SchemeItem => ({ id, place: 'thing', text: words, ...more });

/** Main boards, words beside a board, blocks on it, what weighs most (order "Calm boards"). */
export const CALM: readonly Scheme[] = [
  net('village', 'The village and its well', [thought('rain', 'thing', 'Rain', 'It falls where it likes.'), thought('well', 'thing', 'The well', 'It gives only what it was given.', { weight: 'main' }), thing('people', 'the people of the village', { key: 'c:people' }), thought('garden', 'thing', 'The garden', 'Nobody planted the first tree.'), thing('drought', 'a dry summer')],
    [link('l1', 'rain', 'well', 'leads-to', 'fills'), link('l2', 'well', 'people', 'does', 'gathers'), link('l3', 'people', 'garden', 'does', 'water'), link('l4', 'drought', 'well', 'prevents', 'empties')], { short: 'What is given wants to be passed on.' }),
  { id: 'well', key: 'b:well', name: 'The well', short: 'It gives only what it was given.', form: 'chain', columns: [], rows: [], items: [{ id: 'a', place: 'step', text: 'the rain sinks in' }, { id: 'b', place: 'step', text: 'the stone keeps it cool' }, { id: 'c', place: 'step', text: 'the people of the village', key: 'c:people' }, { id: 'd', place: 'step', text: 'an empty bucket comes back' }], links: [] },
  { id: 'garden', key: 'b:garden', name: 'The garden', short: 'Nobody planted the first tree.', form: 'match', signs: false, columns: [], rows: [], items: [{ id: 'a', place: 'picture', text: 'an apple' }, { id: 'a2', place: 'meaning/a', text: 'what I may take' }, { id: 'b', place: 'picture', text: 'a seed' }, { id: 'b2', place: 'meaning/b', text: 'what I leave behind' }], links: [] },
  net('repair', 'A clock is repaired', [thing('hand', 'a hand that trembles'), thought('clock', 'thing', 'The old clock', 'It stood still for eleven years.'), thing('hour', 'the first full hour'), thing('oil', 'one drop of oil'), thing('dust', 'dust of eleven years'), thing('child', 'a child that listens'), aside('stories', 'Examples')],
    [link('l1', 'hand', 'clock', 'does', 'opens'), link('l2', 'clock', 'hour', 'leads-to', 'strikes'), link('l3', 'oil', 'clock', 'by-means-of'), link('l4', 'dust', 'clock', 'prevents'), link('l5', 'hour', 'child', 'does', 'wakes')]),
  net('seven', 'How a bridge is built', [thing('river', 'the river'), thing('plan', 'a plan', { weight: 'main' }), thing('piers', 'piers in the water'), thing('road', 'the road'), thing('town', 'two towns'), thing('storm', 'the storm of that year'), thing('money', 'money'), thing('birds', 'birds under the arches')],
    [link('l1', 'river', 'plan', 'asks'), link('l2', 'plan', 'piers', 'then'), link('l3', 'piers', 'road', 'does', 'carry'), link('l4', 'road', 'town', 'does', 'joins'), link('l5', 'storm', 'piers', 'objects', 'tests'), link('l6', 'money', 'plan', 'because')]),
  net('islands', 'Two pairs and one alone', [thing('a', 'salt'), thing('b', 'the soup'), thing('c', 'a letter'), thing('d', 'an answer'), thing('e', 'silence')], [link('l1', 'a', 'b', 'does', 'seasons'), link('l2', 'c', 'd', 'leads-to')]),
  { ...text('ways He broke the window', 'situation: He broke the window\nway #a: Say it at once\n  now: a red face\n  later: he is trusted\nway #b: Say nothing\n  now: quiet\n  later: a second lie'), id: 'window', key: 'b:window' },
  { id: 'window2', key: 'b:window2', name: 'He broke the window', form: 'ways', columns: [], rows: [], items: [...text('ways x', 'situation: What does he do now?\nway #a: He says it\n  now: a red face\n  later: he is trusted\nway #b: He says nothing\n  now: quiet\n  later: a second lie').items, block('how', 'How to say it', child('how', 'row', [['a', 'thing', 'soon'], ['b', 'thing', 'to the right person'], ['c', 'thing', 'without a "but"']])), aside('others', 'Examples')], links: [] },
  { id: 'three', key: 'b:three', name: 'Three small blocks', short: 'Unlike things do not stand in one list.', form: 'row', columns: [], rows: [], items: [block('p', 'Who asks', child('p', 'chain', [['a', 'step', 'a guest'], ['b', 'step', 'a friend']])), block('q', 'What is offered', child('q', 'outline', [['a', 'point', 'bread'], ['b', 'point', 'a chair']])), block('r', 'What it costs', child('r', 'balance', [['a', 'good', 'an evening together'], ['b', 'price', 'an early morning']]))], links: [] },
  { ...text('match What stands for what', 'picture #a: seed\n  meaning: a word\npicture #b: soil\n  meaning: whoever hears it\npicture #c: rain\n  meaning: time'), id: 'quiet', signs: false },
  { id: 'sum', key: 'b:sum', name: 'What a loaf costs', form: 'table', columns: [{ id: 'a', name: '' }, { id: 'b', name: '', sign: '+' }, { id: 'c', name: '', sign: '=' }], rows: [{ id: 'r', name: 'In words' }, { id: 's', name: 'One case' }], items: [['r/a', 'flour'], ['r/b', 'work'], ['r/c', 'a loaf'], ['s/a', 'one coin'], ['s/b', 'two coins'], ['s/c', 'three coins']].map(([place, words], i) => ({ id: `i${i}`, place: place!, text: words! })), links: [] },
  { ...text('argument Reading aloud helps to remember', 'claim: Reading aloud helps\nground: two senses at once\nobjection #o: it takes too long\n  reply: but only once\ngranted: not for every text'), id: 'weighed', items: text('argument x', 'claim: Reading aloud helps\nground: two senses at once\nobjection #o: it takes too long\n  reply: but only once\ngranted: not for every text').items.map((x) => (x.place === 'claim' ? { ...x, weight: 'main' as const } : x)) }
];
/** Which board the way back leads to. */
export const ABOVE: Readonly<Record<string, string>> = { slips: 'free', well: 'village', garden: 'village' };
export const ALL: readonly Scheme[] = [...PLAIN, ...NESTED, ...CALM];
/** Every form again with children in it: its first two things open into something. */
export const WITH_CHILDREN: readonly Scheme[] = PLAIN.map((s): Scheme => {
  const at = s.items.filter((x) => !x.place.startsWith('note') && !x.place.startsWith('means')).slice(0, 2).map((x) => x.id);
  return { ...s, id: `${s.id} +`, items: s.items.map((x) => (at.indexOf(x.id) < 0 ? x : { ...x, opens: `k${x.id}`, child: at.indexOf(x.id) === 0 ? child(`k${x.id}`, 'chain', [['a', 'step', 'one thing'], ['b', 'step', 'and the next']]) : child(`k${x.id}`, 'outline', [['a', 'point', 'this'], ['b', 'point', 'or that']]) })) };
});
