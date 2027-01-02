/**
 * ORBIS — THE LEARNING SCREENS WITH A MADE-UP SESSION. `buildLearn(dir)` bundles them for a headless browser (also used by
 * `app-orbis-screens-check.mjs`); run directly, it saves pictures of the screens.
 *
 *   node scripts/orbis-learn-look.mjs [folder for the pictures]
 *
 * The page: `?screen=<address below the world>&state=<name>&lang=en|de|pl&mode=light|dark`. A tiny router stands in for
 * `ui/OrbisPage.tsx`; `window.__look` tells what the screens asked of the session.
 */
import { mkdirSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { launch } from './harness/cdp.mjs';

const APP = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');

const ENTRY = `
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '__APP__styles/base.css';
import '__APP__ui/ui.css';
import TowerPageView from '__APP__orbis/ui/learn/TowerPageView';
import RunView from '__APP__orbis/ui/learn/RunView';
import TreeView from '__APP__orbis/ui/tree/TreeView';

const q = new URLSearchParams(location.search);
const state = q.get('state') ?? 'fresh';
document.documentElement.dataset.mode = q.get('mode') ?? 'light';
document.documentElement.dataset.motion = q.get('motion') ?? 'full';
const lang = q.get('lang') ?? 'en';
(globalThis as any).__recreatioI18n.app = lang;
document.documentElement.lang = lang;
const look: any = { answers: [], paths: [], goals: [], bridges: [], practised: [], visits: [], offers: 0, offered: 0 };
(window as any).__look = look;

/* -- A made-up world of mechanics -------------------------------------------------------------------- */

const w = (en: string, de: string, pl: string) => ({ en, de, pl });
const L = (x: any) => x[lang] ?? x.en;

const TOWERS: any = {
  'p:1': { region: 'p:r1', title: w('Speed and velocity', 'Geschwindigkeit', 'Prędkość'), needs: [], n: 3 },
  'p:2': { region: 'p:r1', title: w('Acceleration', 'Beschleunigung', 'Przyspieszenie'), needs: ['p:1'], n: 3 },
  'p:3': { region: 'p:r2', title: w('Inertia', 'Trägheit', 'Bezwładność'), needs: ['p:1'], n: 3 },
  'p:4': { region: 'p:r2', title: w('Newton’s second law', 'Das zweite Newtonsche Gesetz', 'Druga zasada dynamiki'), needs: ['p:2', 'p:3'], n: 4 },
  'p:5': { region: 'p:r2', title: w('Momentum', 'Impuls', 'Pęd'), needs: ['p:4'], n: 3 }
};
const REGIONS: any = {
  'p:r0': { title: w('Mechanics', 'Mechanik', 'Mechanika'), parent: null, regions: ['p:r1', 'p:r2'], towers: [] },
  'p:r1': { title: w('Motion', 'Bewegung', 'Ruch'), parent: 'p:r0', regions: [], towers: ['p:1', 'p:2'] },
  'p:r2': { title: w('Forces', 'Kräfte', 'Siły'), parent: 'p:r0', regions: [], towers: ['p:3', 'p:4', 'p:5'] }
};
if (state === 'large') {
  for (let i = 0; i < 48; i += 1) {
    const region = 'p:r' + (3 + (i % 3));
    TOWERS['p:' + (100 + i)] = { region, title: w('Tower ' + (i + 1), 'Turm ' + (i + 1), 'Wieża ' + (i + 1)), needs: i < 3 ? [] : ['p:' + (100 + i - 3)], n: 3 };
    REGIONS[region] ??= { title: w('Area ' + (i % 3 + 1), 'Gebiet ' + (i % 3 + 1), 'Dział ' + (i % 3 + 1)), parent: 'p:r0', regions: [], towers: [] };
    REGIONS[region].towers.push('p:' + (100 + i));
    if (!REGIONS['p:r0'].regions.includes(region)) REGIONS['p:r0'].regions.push(region);
  }
}
const GROUP_WORDS = [
  w('What the quantity says', 'Was die Größe sagt', 'Co mówi ta wielkość'),
  w('Its unit', 'Ihre Einheit', 'Jej jednostka'),
  w('Using it in an example', 'Sie in einem Beispiel anwenden', 'Użycie w przykładzie'),
  w('Where it stops being true', 'Wo es nicht mehr gilt', 'Gdzie przestaje obowiązywać')
];
const groupsOf = (t: string) => Array.from({ length: TOWERS[t].n }, (_, i) => t + '#' + (i + 1));
const towerOf = (g: string) => g.split(/[#?]/)[0];

/* One question per group, forms in turn. */
const ASKS = [
  { form: 'one', prompt: w('A car keeps the same velocity. What is true?', 'Ein Auto behält seine Geschwindigkeit. Was stimmt?', 'Samochód ma stałą prędkość. Co jest prawdą?'),
    options: [w('No net force acts on it', 'Keine resultierende Kraft wirkt', 'Nie działa na niego siła wypadkowa'), w('A constant force pushes it', 'Eine konstante Kraft schiebt es', 'Pcha go stała siła'), w('It has no mass', 'Es hat keine Masse', 'Nie ma masy')],
    correct: [0], feedback: ['', w('A net force would change the velocity.', 'Eine resultierende Kraft würde die Geschwindigkeit ändern.', 'Siła wypadkowa zmieniłaby prędkość.'), ''],
    explanation: w('Velocity changes only when a net force acts.', 'Die Geschwindigkeit ändert sich nur durch eine resultierende Kraft.', 'Prędkość zmienia tylko siła wypadkowa.') },
  { form: 'text', prompt: w('Name the SI unit of force.', 'Wie heißt die SI-Einheit der Kraft?', 'Podaj jednostkę siły w układzie SI.'), answers: ['newton', 'N'],
    explanation: w('One newton is one kilogram metre per second squared.', 'Ein Newton ist ein Kilogrammmeter pro Sekunde zum Quadrat.', 'Jeden niuton to kilogram razy metr na sekundę do kwadratu.') },
  { form: 'truefalse', prompt: w('A heavier body is harder to accelerate.', 'Ein schwererer Körper ist schwerer zu beschleunigen.', 'Cięższe ciało trudniej rozpędzić.'), value: true },
  { form: 'number', prompt: w('2 kg are accelerated at 3 m/s². Which force in newtons?', '2 kg werden mit 3 m/s² beschleunigt. Welche Kraft in Newton?', '2 kg przyspiesza z 3 m/s². Jaka siła w niutonach?'), answers: ['6'], unit: 'N' }
];
const questionId = (t: string, i: number) => t + '?' + (i + 1);
const askOf = (id: string) => ASKS[(Number(id.split('?')[1]) - 1) % ASKS.length];
const contentOf = (id: string) => ({ n: Number(id.split('?')[1]), name: 'q' + id.replace(/\\W/g, ''), direct: [id.replace('?', '#')], covers: [], mistakes: [], ask: askOf(id) });

/* -- What the learner knows -------------------------------------------------------------------------- */

const know = new Map<string, number>();
const set = (t: string, values: number[]) => groupsOf(t).forEach((g, i) => { if (values[i] !== undefined) know.set(g, values[i]); });
const levels = new Map<string, number>();
const DAY = 86400000;
if (state === 'learned') { set('p:4', [1, 0.6, 0, 0]); set('p:1', [1, 1, 1]); levels.set('p:1', 2); }
if (state === 'due') { set('p:4', [1, 0.6, 0.5, 1]); levels.set('p:4', 2); set('p:1', [0.7, 1, 1]); levels.set('p:1', 2); set('p:3', [1, 0.5, 1]); levels.set('p:3', 1); }
if (state === 'fallen') { set('p:4', [0.05, 0.02, 0, 0]); levels.set('p:4', -1); }
if (state === 'expert') { set('p:4', [1, 1, 1, 1]); levels.set('p:4', 3); }
if (state === 'ready' || state === 'missing') { set('p:1', [1, 1, 1]); levels.set('p:1', 1); }
if (state === 'tree' || state === 'treedue' || state === 'large') { set('p:1', [1, 1, 1]); levels.set('p:1', 2); }
if (state === 'treedue') set('p:1', [0.5, 0.5, 1]);

let goals: any[] = state === 'tree' || state === 'treedue' || state === 'reached' ? [{ kind: 'region', id: 'p:r2' }] : state === 'large' ? [{ kind: 'region', id: 'p:r0' }] : [];
if (state === 'reached') for (const t of Object.keys(TOWERS)) { set(t, [1, 1, 1, 1]); levels.set(t, 1); }

const heard = new Set<() => void>();
let revision = 1;
const changed = () => { revision += 1; heard.forEach((h) => h()); };
const later = <T,>(value: T, ms = state === 'loading' ? 1e9 : 5) => new Promise<T>((r) => setTimeout(() => r(value), ms));
let failing = state === 'trouble' ? 1 : 0;
const maybe = <T,>(value: () => T) => { if (failing > 0) { failing -= 1; return Promise.reject(new Error('made up')); } return later(value()); };

const levelNow = (t: string) => levels.get(t) ?? 0;
const settle = (t: string) => {
  const gs = groupsOf(t), secure = gs.filter((g) => (know.get(g) ?? 0) >= 1).length;
  const level = secure >= gs.length ? 3 : secure >= Math.ceil(0.9 * gs.length) ? 2 : secure >= Math.ceil(0.7 * gs.length) ? 1 : 0;
  if (level > levelNow(t)) { levels.set(t, level); return level; }
  return 0;
};

function answer(turn: any, given: any) {
  look.answers.push({ question: turn.question, right: given.right, key: given.key, way: turn.place.way });
  const g = turn.question.replace('?', '#'), before = know.get(g) ?? 0, after = given.right >= 0.9 ? 1 : 0.3 * given.right;
  know.set(g, after);
  const got = turn.place.way === 'path' ? 0 : settle(towerOf(g));
  changed();
  return later({ answer: { id: 'a' + look.answers.length, question: turn.question, at: Date.now(), right: given.right, place: turn.place },
    won: got ? [{ tower: towerOf(g), level: got, by: 'moment' }] : [], groups: [{ id: g, before, after }] }, 30);
}

const off = new Set<string>();
const putOff = (turn: any) => { off.add(turn.question); changed(); };

function runOf(kind: string, at: string | null, ids: string[], towers: string[]) {
  const queue = [...ids];
  const right = new Set<string>();
  let asked = 0;
  return {
    kind, at,
    get left() { return queue.length; },
    get asked() { return asked; },
    next: () => {
      const id = queue.shift();
      if (id === undefined) return later(null);
      asked += 1;
      const groups = kind === 'arena' ? [0, 1, 2].map((i) => ({ id: 'x' + i, tower: towers[(towers.indexOf(towerOf(id)) + i) % towers.length], share: 0.5 })) : [{ id: id.replace('?', '#'), tower: towerOf(id), share: 1 }];
      groups[0] = { id: id.replace('?', '#'), tower: towerOf(id), share: 1 };
      return later({ question: id, content: contentOf(id), seed: id + ':' + asked, place: { way: kind === 'tree-repeat' ? 'repeat' : kind, at: at ?? undefined }, influence: 1, groups });
    },
    answer: (turn: any, given: any) => { if (given.right >= 0.9) right.add(turn.question); return answer(turn, given); },
    skip: putOff,
    standing: () => towers.map((t) => ({ tower: t, right: groupsOf(t).filter((g) => (know.get(g) ?? 0) >= 1).length, of: TOWERS[t].n, level: levelNow(t) }))
  };
}

const dueGroups = (at: string | null) => Object.keys(TOWERS)
  .filter((t) => at === null || t === at || TOWERS[t].region === at)
  .flatMap(groupsOf).filter((g) => { const k = know.get(g); return k !== undefined && k < 1; });

/* The third slide stands in a layer above, whose shelf "lex" is another Lexicon. */
const slide = (n: number, text: any) => ({ n, name: 's' + n, text, layer: n === 3 ? 'up' : 'p' });
const slides = [
  slide(1, w('## Force changes motion\\n\\nA body keeps its velocity **unless** a net force acts on it.', '## Kraft ändert die Bewegung\\n\\nEin Körper behält seine Geschwindigkeit, **außer** eine resultierende Kraft wirkt.', '## Siła zmienia ruch\\n\\nCiało zachowuje prędkość, **dopóki** nie zadziała siła wypadkowa.')),
  slide(2, w('The second law says how much:\\n\\n$$F = m \\\\cdot a$$\\n\\nTwice the force gives twice the [[acceleration|lex:acceleration]].', 'Das zweite Gesetz sagt, wie stark:\\n\\n$$F = m \\\\cdot a$$\\n\\nDoppelte Kraft, doppelte Beschleunigung.', 'Druga zasada mówi, o ile:\\n\\n$$F = m \\\\cdot a$$\\n\\nDwa razy większa siła, dwa razy większe przyspieszenie.')),
  slide(3, w('An example: a [[cart|lex:acceleration]] of 2 kg, pushed with 6 N, gains 3 m/s every second.', 'Ein Beispiel: Ein Wagen von 2 kg, mit 6 N geschoben, wird jede Sekunde 3 m/s schneller.', 'Przykład: wózek o masie 2 kg pchany siłą 6 N przyspiesza o 3 m/s na sekundę.'))
];

function pageOf(t: string) {
  return {
    tower: t, entrance: { n: 1, name: 'e', needs: TOWERS[t].needs, slides: [] },
    missing: TOWERS[t].needs.filter((n: string) => levelNow(n) < 1),
    slides: state === 'noslides' ? [] : slides,
    groups: groupsOf(t).map((g, i) => ({ id: g, n: i + 1, name: 'g' + i, title: GROUP_WORDS[i], state: null })),
    bridges: t === 'p:4' ? [{ id: 'b1', n: 1, name: 'b', to: 'p:5', seen: look.bridges.includes('b1'), slides: [slides[0], slides[2]] }] : [],
    practice: state === 'noslides' ? [] : [questionId(t, 0), questionId(t, 1)]
  };
}

const beneath = (t: string, out = new Set<string>()) => { for (const n of TOWERS[t].needs) { out.add(n); beneath(n, out); } return out; };
function treeOf() {
  const tops = goals.flatMap((g) => g.kind === 'tower' ? [g.id] : Object.keys(TOWERS).filter((t) => g.id === 'p:r0' || TOWERS[t].region === g.id));
  const all = new Set<string>(tops);
  tops.forEach((t) => beneath(t, all));
  const shown = (t: string) => groupsOf(t).filter((g) => (know.get(g) ?? 0) >= 1).length;
  const done = (t: string) => levelNow(t) >= 1 || shown(t) >= Math.ceil(0.7 * TOWERS[t].n);
  const nodes = new Map<string, any>();
  for (const t of all) {
    const needs = TOWERS[t].needs.filter((n: string) => all.has(n));
    nodes.set(t, { tower: t, done: done(t), shown: shown(t), asked: false, goal: tops.includes(t), groups: TOWERS[t].n, entrance: '1', needs,
      above: [...all].filter((o) => TOWERS[o].needs.includes(t)), missing: [...beneath(t)].filter((n) => !done(n)).length,
      state: done(t) ? 'done' : needs.every(done) ? 'now' : t === 'p:5' ? 'later' : 'unchecked' });
  }
  return { nodes, order: [...all].sort().filter((t) => !done(t)),
    goals: goals.map((g) => { const ts = g.kind === 'tower' ? [g.id] : Object.keys(TOWERS).filter((t) => g.id === 'p:r0' || TOWERS[t].region === g.id);
      return { goal: g, towers: ts.length, done: ts.filter(done).length, missing: ts.filter((t) => !done(t)).length }; }) };
}

const session: any = {
  writes: false,
  world: {
    id: 'p', title: w('Physics', 'Physik', 'Fizyka'), language: 'en', top: ['p:r0'],
    layers: [['p', 'made-base'], ['up', 'made-upper']].map(([id, library]) => ({ id, world: { shelves: [{ name: 'lex', part: 'lexicon', library }] } })),
    regions: new Map(state === 'empty' ? [] : Object.entries(REGIONS).map(([id, r]: any) => [id, { id, ...r }])),
    towers: new Map(state === 'empty' ? [] : Object.entries(TOWERS).map(([id, t]: any) => [id, { id, title: t.title, region: t.region, groups: groupsOf(id) }]))
  },
  get trouble() { return state === 'trouble' ? { text: L(w('The world could not be loaded. Check the connection.', 'Die Welt ließ sich nicht laden. Prüfe die Verbindung.', 'Nie udało się wczytać świata. Sprawdź połączenie.')), again: true } : null; },
  get waiting() { return state === 'offline' ? look.answers.length : 0; },
  tower: (t: string) => ({ level: levelNow(t), repeat: groupsOf(t).every((g) => (know.get(g) ?? 0) >= 1) ? Date.now() + 9 * DAY : null, warn: null, fall: null }),
  look: (t: string) => ({ level: levelNow(t), care: 0 }),
  region: () => ({ towers: 3, won: 1, due: 0, warn: 0, fallen: 0 }),
  group: (g: string) => know.get(g) ?? 0,
  page: (t: string) => maybe(() => pageOf(t)),
  question: (id: string) => later(contentOf(id)),
  seenBridge: (id: string) => { if (!look.bridges.includes(id)) { look.bridges.push(id); changed(); } },
  practise: (tower: string, turn: any, given: any) => { look.practised.push(turn.question); return answer(turn, given); },
  startTower: (t: string) => maybe(() => runOf('tower', t, groupsOf(t).map((_, i) => questionId(t, i)), [t])),
  startArena: (r: string) => maybe(() => { const towers = REGIONS[r].towers.length ? REGIONS[r].towers : ['p:1', 'p:2', 'p:3', 'p:4', 'p:5']; return runOf('arena', r, towers.flatMap((t: string) => [questionId(t, 0), questionId(t, 1)]), towers); }),
  startRepeat: (at: string | null) => maybe(() => { const gs = dueGroups(at); return runOf('repeat', at, gs.map((g) => g.replace('#', '?')), [...new Set(gs.map(towerOf))]); }),
  countRepeat: (at: string | null) => maybe(() => dueGroups(at).length),
  get goals() { return goals; },
  setGoals: (next: any[]) => { goals = [...next]; look.goals = goals; changed(); },
  tree: () => maybe(() => treeOf()),
  visit: (t: string) => maybe(() => {
    look.visits.push(t);
    const gs = groupsOf(t);
    let missed = new Set<string>(), explain = false, n = 0;
    return {
      tower: t,
      step: () => {
        const need = Math.ceil(0.7 * gs.length), shown = gs.filter((g) => (know.get(g) ?? 0) >= 1), left = gs.filter((g) => (know.get(g) ?? 0) < 1 && !missed.has(g));
        if (shown.length >= need || levelNow(t) >= 1) return later({ do: 'on', tower: t });
        if (explain || shown.length + left.length < need) return later({ do: 'explain', page: pageOf(t) });
        const id = left[0].replace('#', '?');
        n += 1;
        return later({ do: 'ask', turn: { question: id, content: contentOf(id), seed: id + n, place: { way: 'tree', at: t }, influence: 1, groups: [] } });
      },
      answer: (turn: any, given: any) => { if (given.right < 0.9) missed.add(turn.question.replace('?', '#')); return answer(turn, given); },
      skip: (turn: any) => { putOff(turn); missed.add(turn.question.replace('?', '#')); },
      unknown: () => { explain = true; },
      explained: () => { explain = false; missed = new Set(); look.explained = true; }
    };
  }),
  skip: putOff, get putOff() { return off.size === 0 ? null : { count: off.size, sound: false, until: Date.now() + 3 * 3600000 }; }, askNow: () => { off.clear(); changed(); },
  sight: () => undefined, retry: () => later(undefined),
  practiceTurn: (tower: string, id: string) => later({ question: id, content: contentOf(id), seed: id + ':practice', place: { way: 'path', at: tower }, influence: 0, groups: [] }),
  get timeForTreeRepeat() { return Date.now() - look.offered >= 30 * 60000; },
  treeRepeat: () => { look.offers += 1; look.offered = Date.now(); const gs = state === 'treedue' ? dueGroups('p:1') : []; return later(gs.length ? runOf('tree-repeat', null, gs.map((g) => g.replace('#', '?')), ['p:1']) : null); },
  place: () => null, keepPlace: () => undefined, picture: () => later(''),
  get revision() { return revision; },
  subscribe: (h: () => void) => { heard.add(h); return () => { heard.delete(h); }; },
  close: () => undefined
};

function Page() {
  const [path, setPath] = useState(q.get('screen') ?? 'tower/p:4');
  useEffect(() => { (window as any).__go = setPath; }, []);
  const go = (next: string) => { look.paths.push(next); setPath(next); window.scrollTo(0, 0); };
  const [head, rest, tail] = path.split('/');
  const body = head === 'tower' && tail === 'ask' ? <RunView session={session} run={{ kind: 'tower', at: rest }} go={go} />
    : head === 'tower' ? <TowerPageView session={session} tower={rest} go={go} />
    : head === 'arena' ? <RunView session={session} run={{ kind: 'arena', at: rest }} go={go} />
    : head === 'repeat' ? <RunView session={session} run={{ kind: 'repeat', at: tail ?? null, of: rest as 'tower' | 'region' | undefined }} go={go} />
    : head === 'tree' ? <TreeView session={session} go={go} />
    : <p data-map="">map</p>;
  return <div className="wk-root" data-path={path}><main style={{ padding: '1rem' }} key={path}>{body}</main></div>;
}
createRoot(document.getElementById('root')!).render(<Page />);
`;

export async function buildLearn(outDir) {
  mkdirSync(outDir, { recursive: true });
  const entry = join(outDir, 'learn-src.tsx');
  writeFileSync(entry, ENTRY.replaceAll('__APP__', APP));
  return buildPage(outDir, 'learn', entry, {
    lang: 'en', body: 'margin:0',
    /* An entry of a made-up Lexicon, which says from which one it came. */
    setup: (b) => b.onLoad({ filter: /[\\/]refs[\\/]openReference\.ts$/ }, (a) => {
      const src = readFileSync(a.path, 'utf8'), head = 'export async function openReference(ref: string, options: OpenReferenceOptions): Promise<Reference> {';
      if (!src.includes(head)) throw new Error('orbis-learn-look: openReference no longer starts as expected');
      return {
        contents: src.replace(head, () => `${head}
  const made = options.shelves.find((s) => ref.startsWith(s.name + ':'));
  if (made?.library.startsWith('made-')) return { ok: true, ref, part: 'lexicon', library: made.library, id: 'x', title: 'Acceleration', definition: 'Said by ' + made.library + '.', origin: '', text: '', sources: [], href: '#/entry' };`),
        loader: 'ts', resolveDir: dirname(a.path)
      };
    })
  });
}

/** What a simulated person does, in the page: answers the shown question rightly or wrongly. */
export const ANSWER = (right) => `(() => {
  const q = document.querySelector('[data-orl-question]');
  if (!q) return false;
  const form = q.querySelector('.cg-face')?.dataset.form;
  const click = (re) => { const b = [...q.querySelectorAll('.cg-option')].find((x) => re.test(x.textContent)); b?.click(); return !!b; };
  if (form === 'one') return click(${right} ? /No net force|Keine resultierende|siła wypadkowa$/ : /constant force|konstante|stała siła/);
  if (form === 'truefalse') { const b = q.querySelectorAll('.cg-option'); b[${right} ? 0 : 1].click(); return true; }
  const input = q.querySelector('input');
  if (!input) return false;
  const number = input.inputMode === 'decimal';
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${right} ? (number ? '6' : 'newton') : '41');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  setTimeout(() => input.form.requestSubmit(), 30);
  return true;
})()`;

async function pictures(shots) {
  mkdirSync(shots, { recursive: true });
  const dir = mkdtempSync(join(tmpdir(), 'orbis-learn-'));
  const page = await buildLearn(dir);
  const b = await launch({ page, width: 1100, height: 800 });
  const show = async (name, query, { w = 1100, h = 800, before, screenOnly = false } = {}) => {
    await b.size(w, h, w < 600);
    await b.open(query, 900);
    if (before) await before();
    const full = screenOnly ? h : await b.eval('Math.ceil(document.documentElement.scrollHeight)');
    await b.size(w, Math.min(2400, Math.max(h, full)), w < 600);
    await b.sleep(350);
    await b.shot(join(shots, `${name}.png`));
  };
  const press = async (sel, wait = 500) => { await b.eval(`document.querySelector(${JSON.stringify(sel)})?.click()`); await b.sleep(wait); };
  const say = async (right, wait = 500) => { await b.eval(ANSWER(right)); await b.sleep(wait); };
  await show('01-tower-fresh', 'screen=tower/p:4&state=ready');
  await show('02-tower-due-pl-phone-dark', 'screen=tower/p:4&state=due&lang=pl&mode=dark', { w: 360, h: 740 });
  await show('03-slides-de', 'screen=tower/p:4&state=ready&lang=de', { before: async () => { await press('[data-orl-main]'); await press('[data-orl-next]'); } });
  await show('04-wrong-answer', 'screen=tower/p:4/ask&state=ready', { before: async () => { await say(false); } });
  await show('05-arena', 'screen=arena/p:r2&state=ready', { before: async () => { await b.sleep(1500); await say(true, 1900); await b.sleep(1500); } });
  await show('06-arena-phone-320', 'screen=arena/p:r2&state=ready&mode=dark', { w: 320, h: 640, before: async () => { await b.sleep(2000); } });
  await show('07-tree-desktop', 'screen=tree&state=tree');
  await show('08-tree-phone', 'screen=tree&state=tree&lang=pl', { w: 360, h: 740 });
  await show('09-tree-pick', 'screen=tree&state=fresh');
  await show('10-repeat-intro-de', 'screen=repeat&state=due&lang=de', { w: 360, h: 640 });
  await show('11-repeat-end', 'screen=repeat&state=due', { before: async () => { await press('[data-orl-start]'); for (let i = 0; i < 6; i += 1) await say(true, 1700); } });
  await show('12-tower-fallen-dark', 'screen=tower/p:4&state=fallen&mode=dark');
  await show('13-tree-large', 'screen=tree&state=large', { w: 900 });
  await show('14-loading', 'screen=tower/p:4&state=loading', { w: 360, h: 640 });
  await show('15-trouble', 'screen=tree&state=trouble', { w: 360, h: 640 });
  await show('16-tower-end', 'screen=tower/p:4/ask&state=ready', { before: async () => { for (let i = 0; i < 4; i += 1) { await say(true, 700); await press('[data-card-next]'); } } });
  await show('17-wrong-phone', 'screen=tower/p:4/ask&state=ready', { w: 360, h: 640, screenOnly: true, before: async () => { await say(false, 800); } });
  await show('18-right-explained-phone-pl', 'screen=tower/p:4/ask&state=ready&lang=pl', { w: 360, h: 640, screenOnly: true, before: async () => { await say(true, 700); } });
  await show('20-dont-know-phone', 'screen=tower/p:4/ask&state=ready', { w: 360, h: 640, screenOnly: true, before: async () => { await press('[data-orl-unknown]'); } });
  await show('19-arena-wrong-phone', 'screen=arena/p:r2&state=ready', { w: 360, h: 640, screenOnly: true, before: async () => { await b.sleep(1500); await say(false, 900); } });
  if (b.problems.length) console.log(b.problems.slice(0, 10).join('\n'));
  await b.close();
  console.log(`pictures in ${shots}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url).replace(/\\/g, '/').toLowerCase() === process.argv[1].replace(/\\/g, '/').toLowerCase()) {
  await pictures(process.argv[2] ?? join(tmpdir(), 'orbis-learn-shots'));
}
