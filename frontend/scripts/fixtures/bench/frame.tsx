/* i18n-ignore-file — a test fixture: the page of scripts/app-bench-frame-check.mjs. */
/**
 * 2026-12-22 — THE FRAME OF THE BENCH, ALONE ON A PAGE: the real controller (`useBench`), the real frame (`Workbench`), the real kits
 * (`readBenchKits` over the shipped originals) and the real runner (`toolRun.ts`), with two small fake objects (`demoObjects.tsx`).
 *
 *   ?lang=pl|en|de   the language
 *   ?kit=text|scene|program|foreign|from|world|one    which toolbox (foreign: a kit of another subject; from: categories that come later;
 *                    one: a single usable tool, the circle takes it at once (SCREEN 2026-12-24);
 *                    world: the kits of a world — copies taken of the originals, the world's `bench-text` with a `same` of its own —
 *                    read by `benchKitsOfWorld`, as a laboratory in its world reads them)
 *   ?two=1           a second object shown
 *   ?tasks=0         no task line
 *   ?prepared=1      the text brings a group its author prepared
 *   ?store=1         the bench is kept as a host keeps it: this device's store (`deviceBench`), written a moment after a change
 *                    (`useKeptBenchState`) and read again when another tab changes it (`useStoredBenchState`)
 * kit=program puts the REAL program object (package PROGRAM) on the bench, its runs made here (no worker).
 * The bench stands in a laboratory's scope of the REAL calculator (package CALC): its button at the right of the task line, beside every
 * number the bench asks, its dock fixed at the bottom of the page.
 * 2026-12-23 (WB-FRAME-27) — the objects are the page's state, so that the check can hand in a state later (`__arrive`), change the
 * sign (`__sign`), lay another bench (`__newBench`), add and take objects (`__addLate`, `__dropObject`, `__addMany`); the real
 * questions of the app (`UiHosts`) ask before the bench is emptied.
 */
import { useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { setAppLang } from '../../../src/app/core/i18n';
import { UiHosts } from '../../../src/app/ui/dialogs';
import { readBenchKits } from '../../../src/app/pages/motion/bench/benchKits';
import { benchKitsOfWorld, takeOriginals } from '../../../src/app/pages/motion/bench/worldKits';
import type { BenchObject, BenchStateV2 } from '../../../src/app/pages/motion/bench/benchTypes';
import { makeProgramObject } from '../../../src/app/pages/motion/bench/objects/programObject';
import { original } from '../../../src/app/pages/motion/bench/originals';
import { runProgram } from '../../../src/app/pages/motion/program/programRun';
import { deviceBench, readBenchState, useKeptBenchState, useStoredBenchState } from '../../../src/app/cogita/benchStore';
import { CalcButton, CalcScope } from '../../../src/app/cogita/calc/calcHost';
import { calcHub } from '../../../src/app/cogita/calc/calcHub';
import type { TaskPanelModel } from '../../../src/app/pages/motion/bench/ui/taskModel';
import { Workbench } from '../../../src/app/pages/motion/bench/ui/Workbench';
import { benchGiven, benchWorld, useBench } from '../../../src/app/pages/motion/bench/useBench';
import { judge, stateSign } from '../../../src/app/pages/motion/bench/verdict';
import { readGoalLines } from '../../../src/app/pages/motion/scene/goal';
import { DemoBoard, DemoText } from './demoObjects';

import '../../../src/app/app.css';
import '../../../src/app/ui/ui.css';
import './frame.css';

const q = new URLSearchParams(location.search);
const lang = (q.get('lang') ?? 'pl') as 'pl' | 'en' | 'de';
const kit = q.get('kit') ?? 'text';
const two = q.get('two') === '1';
const withTasks = q.get('tasks') !== '0';
const prepared = q.get('prepared') === '1';
/* `long=1`: the text ten times as long (it scrolls: the box above a word must follow it, MAP-USE-ORDER §3) */
const long = q.get('long') === '1';
setAppLang(lang, false);

const L = (en: string, de: string, pl: string) => ({ en, de, pl });

/** A kit of another subject: three categories with their own words, a deep group, and nothing of the base. */
const FOREIGN = {
  ref: 'fixture-foreign', name: L('Fixture', 'Fixture', 'Fixture'), version: '2026-12-22',
  kits: [
    { kind: 'tools', tools: [
      { id: 'look', label: L('Look closely', 'Genau ansehen', 'Przyjrzyj się'), icon: 'look', on: ['*'], do: [{ say: L('Seen.', 'Gesehen.', 'Obejrzane.') }] },
      { id: 'count', label: L('Count the marks', 'Markierungen zählen', 'Policz zaznaczenia'), icon: 'gauge', when: 'members() > 0', why: L('Mark something first.', 'Markiere zuerst etwas.', 'Najpierw coś zaznacz.'), do: [{ say: L('Counted.', 'Gezählt.', 'Policzone.') }] },
      { id: 'cut', label: L('Cut', 'Schneiden', 'Przetnij'), icon: 'cut', on: ['mark'], when: 'a.words > 1', why: L('One word cannot be cut.', 'Ein Wort lässt sich nicht schneiden.', 'Jednego słowa nie da się przeciąć.'), do: [{ set: { 'a.cut': '1' } }] },
      { id: 'sew', label: L('Sew', 'Nähen', 'Zszyj'), icon: 'sew', on: ['*'], with: ['*'], do: [{ connect: ['a', 'b'], as: 'seam' }] },
      { id: 'stitch', label: L('Stitch', 'Heften', 'Fastryguj'), icon: 'sew', on: ['*'], with: ['*'], do: [{ connect: ['a', 'b'], as: 'stitch' }] },
      { id: 'tag2', label: L('Two marks', 'Zwei Markierungen', 'Dwa zaznaczenia'), icon: 'tag', on: ['word'],
        ask: [{ name: 'who', label: L('Which group?', 'Welche Gruppe?', 'Która grupa?'), choose: 'groups', new: true }],
        do: [{ mark: 'a', in: 'who' }, { write: 'a', text: 'who' }] }
    ] },
    { kind: 'toolbox', categories: [
      { id: 'look', label: L('Look', 'Ansehen', 'Patrz'), icon: 'look', nodes: ['look', 'count'] },
      { id: 'cut', label: L('Cut', 'Schneiden', 'Tnij'), icon: 'cut', nodes: ['cut', 'tag2'] },
      { id: 'sew', label: L('Sew', 'Nähen', 'Szyj'), icon: 'sew', nodes: [
        'sew', { id: 'deep', label: L('More seams', 'Mehr Nähte', 'Więcej szwów'), icon: 'link', nodes: ['stitch'] }
      ] }
    ] }
  ]
};

/** The base kits with a category that comes only from the third task on (`from`). */
const FROM = {
  ref: 'fixture-from', name: L('Fixture', 'Fixture', 'Fixture'), version: '2026-12-22', extend: 'bench-text',
  kits: [{ kind: 'toolbox', extend: 'bench-text', categories: [{ id: 'note', from: 't3' }] }]
};

/** SCREEN 2026-12-24 (§7): a bench with ONE usable tool — the tool circle takes it at once, one tap. */
const ONE = {
  ref: 'fixture-one', name: L('Fixture', 'Fixture', 'Fixture'), version: '2026-12-24',
  kits: [
    { kind: 'tools', tools: [
      { id: 'dot', label: L('Dot', 'Punkt', 'Kropka'), icon: 'tag', on: ['word'], do: [{ say: L('Dotted.', 'Gepunktet.', 'Zaznaczone kropką.') }], keep: true }
    ] },
    { kind: 'toolbox', categories: [{ id: 'dot', label: L('Dot', 'Punkt', 'Kropka'), icon: 'tag', nodes: ['dot'] }] }
  ]
};

const lookup = (name: string) => {
  const n = name.replace(/^@+/, '').toLowerCase();
  if (n === 'fixture-one') return ONE;
  if (n === 'fixture-foreign') return FOREIGN;
  if (n === 'fixture-from') return FROM;
  return original(n);
};

const PARAS = {
  en: ['The river runs past the old mill and the miller counts the sacks of grain before the evening bell rings.', 'Two children carry water up the hill while a dog sleeps in the shade of the wall.', 'At night the wind turns and the boats come back to the harbour one after another.'],
  de: ['Der Fluss fließt an der alten Mühle vorbei, und der Müller zählt die Säcke mit Korn, bevor die Abendglocke läutet.', 'Zwei Kinder tragen Wasser den Hügel hinauf, während ein Hund im Schatten der Mauer schläft.', 'In der Nacht dreht der Wind, und die Boote kehren eines nach dem anderen in den Hafen zurück.'],
  pl: ['Rzeka płynie obok starego młyna, a młynarz liczy worki ze zbożem, zanim zabrzmi wieczorny dzwon.', 'Dwoje dzieci niesie wodę pod górę, a pies śpi w cieniu muru.', 'W nocy wiatr się odwraca i łodzie wracają do portu jedna po drugiej.']
};

const NAMES = { text: L('A short text', 'Ein kurzer Text', 'Krótki tekst'), board: L('A board', 'Ein Brett', 'Plansza'), notes: L('Notes', 'Notizen', 'Notatki') };

/**
 * A WORLD WITH ITS OWN KITS: the originals taken into it (copies with `basedOn`), and in its copy of `bench-text` the tool `same`
 * written anew — other words, only the touched word, a sentence after it. A bench in this world must run the world's tool.
 */
type RawKit = Record<string, unknown>;
const WORLD_SAME = {
  label: L('This word only (the world’s own)', 'Nur dieses Wort (der Welt)', 'Tylko to słowo (własne świata)'),
  say: L('Marked as this world does it.', 'Markiert, wie es diese Welt tut.', 'Zaznaczone tak, jak robi to ten świat.'),
  do: [{ mark: 'a', in: 'who' }]
};
const WORLD_DOCS = takeOriginals([{ take: 'bench-text' }], []).take.map((doc, i) => {
  if (doc.ref !== 'bench-text') return { id: `world-kit-${i}`, data: doc };
  const parts = (doc.kits as RawKit[]).map((part) => (part.kind !== 'tools' ? part
    : { ...part, tools: (part.tools as RawKit[]).map((tool) => (tool.id === 'same' ? { ...tool, ...WORLD_SAME } : tool)) }));
  return { id: `world-kit-${i}`, data: { ...doc, kits: parts } };
});

const KITS = kit === 'world'
  ? benchKitsOfWorld({ docs: WORLD_DOCS, kits: ['bench-text'], lang })
  : readBenchKits({
    kits: kit === 'foreign' ? ['fixture-foreign'] : kit === 'one' ? ['fixture-one'] : kit === 'from' ? ['fixture-from'] : kit === 'scene' ? ['bench-scene'] : kit === 'program' ? ['bench-program', 'program-base'] : ['bench-text'],
    lookup, lang
  });

/** A small program over a table (no scene): set x, wait, set x again. */
const PROGRAM = {
  table: [{ name: 'x', value: 0 }], seconds: 6,
  lines: [
    { id: 'l1', st: 'program-base#set', v: { target: 'x', value: 1 } },
    { id: 'l2', st: 'program-base#wait', v: { s: 2 } },
    { id: 'l3', st: 'program-base#set', v: { target: 'x', value: 2 } }
  ]
};

/** `variant` 1: another bench whose text comes with a mark of its author (its own start, as written). */
function makeObjects(variant = 0): BenchObject[] {
  const text = new DemoText('text', NAMES.text[lang], long ? Array.from({ length: 10 }, () => PARAS[lang]).flat() : PARAS[lang], ['bench-base#give', 'bench-base#noteOn', 'bench-text#split', 'bench-base#remove'],
    [{ id: 'cause', label: L('cause', 'Ursache', 'przyczyna')[lang] }, { id: 'same', label: L('same', 'gleich', 'to samo')[lang] }],
    [{ id: 'people', label: L('People', 'Personen', 'Osoby')[lang] }, { id: 'places', label: L('Places', 'Orte', 'Miejsca')[lang] }]);
  if (variant === 1) { text.segs = [{ id: 's1', group: 'pre', a: 0, b: 0 }]; text.n = 1; }
  const board = new DemoBoard('board', NAMES.board[lang], [{ id: 'r', label: 'R', count: 4 }, { id: 'c', label: 'C', count: 2 }, { id: 'l', label: 'L', count: 1 }],
    ['bench-base#remove', 'demo-board#value.r.value', 'demo-board#move']);
  board.words_ = { value: L('Value from the box', 'Wert aus der Kiste', 'Wartość z pudełka')[lang], valueAsk: L('Value', 'Wert', 'Wartość')[lang], move: L('Move', 'Verschieben', 'Przesuń')[lang], where: L('Where to?', 'Wohin?', 'Dokąd?')[lang] };
  const notes = new DemoText('notes', NAMES.notes[lang], [PARAS[lang][2]!], ['remove'], [], []);
  if (prepared) text.preparedGroups = [{ id: 'cat-people', kind: '', name: L('People', 'Personen', 'Osoby')[lang], color: 'v3', letter: 'O' }];
  if (kit === 'program') {
    const program = makeProgramObject({ id: 'program', name: L('Program', 'Programm', 'Program')[lang], spec: PROGRAM, statements: KITS.statements, lang, delay: 0, run: async (input) => runProgram(input) });
    return [program, text, notes];
  }
  return kit === 'scene' ? [board, text, notes] : [text, board, notes];
}

/** How often the bench gave its state to be kept. */
let saves = 0;
const withStore = q.get('store') === '1';
const STORE = deviceBench('fx');
const lateText = (id: string) => new DemoText(id, `Late ${id}`, [PARAS[lang][1]!], ['bench-base#remove'], [], []);

function Page() {
  const [objects, setObjects] = useState<BenchObject[]>(() => makeObjects(0));
  const kits = KITS;
  /* `__restore(state)`: lay a stored bench on it again (a new sign: the controller loads a state when its sign changes) */
  const [sign, setSign] = useState('frame-demo');
  const [given, setGiven] = useState<BenchStateV2 | null>(null);
  const [current, setCurrent] = useState('t2');
  const [done, setDone] = useState<string[]>(['t1']);
  const [stored, setStored] = useState<BenchStateV2 | null>(null);
  const [said, setSaid] = useState<string[]>([]);
  const order = ['t1', 't2', 't3'];
  const keepState = useKeptBenchState(STORE, 'ws', 'frame', sign);
  const fromStore = useStoredBenchState(STORE, useCallback(() => STORE.readState('ws', 'frame', sign, 'text'), [sign]));
  const bench = useBench({
    objects, shown: two ? [objects[0]!.id, objects[1]!.id] : [objects[0]!.id],
    kits, tasks: { order, open: order.filter((x) => !done.includes(x) && (x !== 't3' || done.includes('t2'))), done }, sign, state: withStore ? fromStore : given,
    onState: (s) => { saves += 1; setStored(s); if (withStore) keepState(s); }, memory: '',
    steps: { say: (s) => setSaid((x) => [...x, s]) }
  });
  const words = {
    t1: L('Find the people', 'Finde die Personen', 'Znajdź osoby'), t2: L('Who acts here?', 'Wer handelt hier?', 'Kto tu działa?'), t3: L('Connect cause and effect', 'Verbinde Ursache und Wirkung', 'Połącz przyczynę i skutek')
  };
  const model: TaskPanelModel = {
    tasks: [
      { id: 't1', title: words.t1[lang], text: words.t1[lang], state: done.includes('t1') ? 'done' : 'open' },
      { id: 't2', title: words.t2[lang], text: L('Mark everyone who does something in the text, each in a group of its own, and give the groups a name.', 'Markiere alle, die im Text etwas tun, jede Person in einer eigenen Gruppe, und gib den Gruppen einen Namen.', 'Zaznacz wszystkich, którzy coś robią w tekście, każdego w osobnej grupie, i nazwij grupy.')[lang], state: done.includes('t2') ? 'done' : 'open', needs: ['t1'],
        goals: [{ id: 'g1', label: L('At least two groups', 'Mindestens zwei Gruppen', 'Co najmniej dwie grupy')[lang], verdict: bench.groups.length >= 2 ? 'right' : null }, { id: 'g2', label: L('Every group has a member', 'Jede Gruppe hat ein Mitglied', 'Każda grupa ma członka')[lang], verdict: null, grey: true }] },
      { id: 't3', title: words.t3[lang], text: words.t3[lang], state: done.includes('t2') ? 'open' : 'locked', why: L('first: Who acts here?', 'zuerst: Wer handelt hier?', 'najpierw: Kto tu działa?')[lang], needs: ['t2'] }
    ],
    brief: L('Read the text and find who acts in it.', 'Lies den Text und finde, wer darin handelt.', 'Przeczytaj tekst i znajdź, kto w nim działa.')[lang],
    /* SCREEN 2026-12-24 (§5): one thing to look up in the panel's third view */
    materials: [{ id: 'notebook', label: L('Notebook', 'Heft', 'Zeszyt')[lang], icon: 'book', render: () => <p data-fx-material="">{L('Nothing written yet.', 'Noch nichts geschrieben.', 'Nic jeszcze nie zapisano.')[lang]}</p> }],
    leave: () => setSaid((x) => [...x, 'leave'])
  };
  /* every open task gets Help and Check in its unfolded row (SCREEN §5) */
  model.tasks.forEach((x) => { if (x.state === 'open') Object.assign(x, { actions: { help: () => setSaid((y) => [...y, 'help']), check: () => setSaid((y) => [...y, 'check:' + x.id]),
    show: () => { bench.openPanel(null); bench.pulseAt({ object: objects[0]!.id, at: { t: objects[0]!.id, a: 0, b: 0 } }); } } }); });
  const w = window as unknown as Record<string, unknown>;
  w.__model = model;
  w.__bench = bench;
  w.__objects = objects;
  w.__stored = stored;
  w.__said = said;
  w.__kits = kits;
  w.__original = original;
  w.__setTask = (id: string, doneIds?: string[]) => { setCurrent(id); if (doneIds) setDone(doneIds); };
  w.__readBenchState = readBenchState;
  w.__restore = (state: BenchStateV2) => { const next = `${sign}+`; setGiven({ ...state, sign: next }); setSign(next); };
  /* WB-FRAME-27: a state handed in later for the same bench; another sign; another bench with new objects; objects added and taken */
  w.__arrive = (state: BenchStateV2) => setGiven(state);
  w.__sign = (next: string, state: BenchStateV2 | null) => { setGiven(state); setSign(next); };
  w.__newBench = (next: string, variant: number) => { setObjects(makeObjects(variant)); setGiven(null); setSign(next); };
  w.__addLate = (id: string) => setObjects((xs) => [...xs, lateText(id)]);
  w.__dropObject = (id: string) => setObjects((xs) => xs.filter((x) => x.id !== id));
  w.__addMany = (n: number) => setObjects((xs) => [...xs, ...Array.from({ length: n }, (_, i) => lateText(`m${i + 1}`))]);
  w.__saves = () => saves;
  w.__calcHub = calcHub;
  w.__verdict = { benchWorld, benchGiven, judge, stateSign, readGoalLines };
  const task = model.tasks.find((x) => x.id === current);
  return (
    <div className="frame-host">
      <CalcScope level="lab" calculator strip="lab:frame-demo">
        <Workbench bench={bench} tasks={withTasks ? model : null} calmAction={{ label: 'Help', run: () => setSaid((x) => [...x, 'help']) }} calc={<CalcButton asks name={task?.title ?? ''} qkey={`frame-demo#${current}`} />} />
      </CalcScope>
      <UiHosts />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Page />);
