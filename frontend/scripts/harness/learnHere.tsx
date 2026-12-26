/**
 * 2026-12-25 — THE HARNESS PAGE of `app-learn-here-check.mjs` (Cogita package 4): a made-up question page of the Library's shelf
 * (`#/workspace/library/polka/temat/<scriptorium>/<node>`, a stand-in for `library/shelf/Shelf.tsx`'s question page) with the real
 * `LearnHere`, and the real world screen (`WorldScreen` → `WorldLandscape` → `MapView`) at `#/workspace/learn/<base>/swiat/…`, both
 * read from the address as the workspace reads it. One real `CogitaLibrary` over an in-memory store with a made-up world (`wmFixtures`
 * `gospelsShaped`, its towers renamed to UUIDs), one local learner with made-up answers (some towers conquered, at different ages),
 * one Scriptorium in memory with an index by theme whose questions name towers in `about`. `learnHereOpen.ts` (the base, its questions,
 * the learner) is handed this page's ones by the bundler; nothing goes over the network, nothing is real data.
 *
 * Query: gfx=simple|full · dark=1 · lang=pl|en|de.
 * `window.__lh`: the questions and what each should lead to, the towers' states as this package reads them, the map's model.
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import '../../src/app/cogita/worldmap/play/challenge.css';
import '../../src/app/cogita/worldmap/worldmap.css';
import '../../src/app/styles/sermon-home.css';
import { setAppLang } from '../../src/app/core/i18n';
import { parsePath, viewPath } from '../../src/app/routes';
import { CogitaLibrary } from '../../src/app/cogita/store';
import { CogitaContext, type CogitaCtx } from '../../src/app/cogita/ui';
import { cogitaPath } from '../../src/app/cogita/parts';
import { Learner } from '../../src/app/cogita/learn';
import { gospelsShaped } from '../../src/app/cogita/worldmap/wmFixtures';
import { readWorld } from '../../src/app/cogita/worldmap/wmGraph';
import { guardianTone } from '../../src/app/cogita/worldmap/model';
import { WorldScreen } from '../../src/app/cogita/worldmap/WorldScreen';
import './pressStart';
import { LearnHere } from '../../src/app/cogita/learnHere/LearnHere';
import { nextTowerIn, towerStatesOf } from '../../src/app/cogita/learnHere/towerStates';
import { loadedStores } from '../../src/app/library/libraryStore';
import { openedLibraryRows } from '../../src/app/library/library';

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

const q = new URLSearchParams(location.search);
const G = globalThis as never as Record<string, any>;
const LIB = '7a3e0c1d-2b4f-4c5a-8d6e-000000000b01';
const WRITING = '7a3e0c1d-2b4f-4c5a-8d6e-000000000c01';
const AREA = '7a3e0c1d-2b4f-4c5a-8d6e-000000000a01';
if (q.get('lang') !== null) setAppLang(q.get('lang') as never, false);

/* -- A made-up world with UUID towers ----------------------------------------------------------------------------------------- */
const uuid = (n: number, tag = 'd') => `7a3e0c1d-2b4f-4c5a-8d6e-${tag}${String(n).padStart(12 - tag.length, '0')}`;
const raw = gospelsShaped().world;
const before = readWorld(raw);
const rename = new Map([...before.places.keys()].map((id, i) => [id, uuid(i, 'e')] as const));
const swap = (v: unknown): unknown => {
  if (typeof v === 'string') return rename.get(v) ?? v;
  if (Array.isArray(v)) return v.map(swap);
  if (v instanceof Map) return new Map([...v].map(([k, x]) => [swap(k), swap(x)]));
  if (v instanceof Set) return new Set([...v].map(swap));
  if (v !== null && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x)]));
  return v;
};
const INPUT = swap(raw) as typeof raw;
G.__wmInput = INPUT;
const WORLD = readWorld(INPUT);
const CARDS = [...WORLD.cards.keys()].map((key) => ({ question: key, direction: '', key, entity: key, about: WORLD.cards.get(key)?.about ?? [], prompt: [{ text: `Pytanie ${key}` }], answer: { form: 'one', options: ['Dobra odpowiedź', 'Zła odpowiedź'], correct: 0 }, explain: [], fingerprint: key, varies: false, requires: [] })) as never[];

/* -- The knowledge base in memory --------------------------------------------------------------------------------------------- */
const KNOW = [
  { id: 'v-world', kind: 'view', data: { name: 'Świat (syntetyczny)', landscape: { style: 'world' } } },
  ...INPUT.entries.map((e) => ({ id: e.id, kind: 'entity', data: { _kinds: [...e.kinds], name: e.label } }))
];
const stamp = new Date().toISOString();
const entryOf = (libraryId: string, e: { id: string; kind: string; data: Record<string, unknown> }) => ({ ...e, libraryId, version: 1, epoch: 1, createdAt: stamp, updatedAt: stamp, publishedAt: null, publishedAs: null });
function memStore(libraryId: string, list: readonly { id: string; kind: string; data: Record<string, unknown> }[]) {
  const map = new Map(list.map((e) => [e.id, entryOf(libraryId, e)] as const));
  return {
    libraryId, areaId: AREA, revision: 1, loaded: true, partial: false, opening: null, map,
    all() { return [...map.values()]; }, get(id: string) { return map.get(id); }, own(id: string) { return map.get(id); },
    ofKind(kind: string) { return [...map.values()].filter((e) => e.kind === kind); },
    byKey() { return undefined; }, ownByKey() { return undefined; }, peers() { return []; }, bases() { return []; },
    title(e: { data: Record<string, unknown> }) { return String(e.data.title ?? e.data.name ?? ''); },
    subscribe() { return () => undefined; }, onOpening() { return () => undefined; },
    async sync() { /* in memory */ }, async ready() { /* open */ }
  };
}
const know = memStore(LIB, KNOW);
const lib = new CogitaLibrary(know as never, false);

/* -- The learner: a real local one; the first towers answered, at different ages (so they fade differently) ------------------- */
const DAY = 86_400_000;
const learner = new Learner(LIB, { kind: 'local', id: `harness-${Date.now()}` }, null);
{
  const answers = new Map<string, unknown>();
  /* 2026-12-26 — one moment for all: read per answer, a slow machine made another of the equally faded towers the most faded at each load (B6) */
  const seeded = Date.now();
  WORLD.order.slice(0, Math.round(WORLD.order.length * 0.3)).forEach((id, i) => {
    const older = (i % 5) * DAY * 0.6;
    for (const key of WORLD.places.get(id)!.cards) {
      for (let j = 0; j < 3; j += 1) { const aid = `seed-${answers.size}`; answers.set(aid, { id: aid, key, question: key, direction: '', fingerprint: key, at: seeded - older - (3 - j) * DAY, correctness: 1, via: 'rev:seed' }); }
    }
  });
  learner.progress = { ...learner.progress, answers: answers as never };
}

/* -- Which towers the questions name: chosen by the states as this package reads them (checked against the map's own later) ----- */
const NOW = Date.now();
const ST = towerStatesOf(lib, CARDS, learner, NOW)!;
/* rounded: several towers are equally faded, and the last digits (another NOW at each load) chose another one of them each time */
const tone = (id: string) => Math.round((guardianTone(ST.state(id), NOW) ?? 1) * 1e6) / 1e6;
const conquered = WORLD.order.filter((id) => ST.state(id)?.conquered === true);
const open = WORLD.order.filter((id) => ST.state(id) !== undefined && ST.state(id)!.conquered !== true);
const byTone = [...conquered].sort((a, b) => tone(a) - tone(b));
const FADED = byTone[0] ?? null;
const FRESH = byTone[byTone.length - 1] ?? null;
const NOT_A_TOWER = '7a3e0c1d-2b4f-4c5a-8d6e-f00000000999';
const INDEX = uuid(1, 'c');
const Q = {
  open: { id: uuid(11, 'c'), title: 'Skąd się bierze zło?', about: [conquered[3], open[2], open[5]].filter((x): x is string => x !== undefined) },
  faded: { id: uuid(12, 'c'), title: 'Czy Bóg słyszy każdą modlitwę?', about: [FRESH, FADED].filter((x): x is string => x !== null) },
  none: { id: uuid(13, 'c'), title: 'Pytanie bez wieży', about: [NOT_A_TOWER] }
};
const WRITE = [
  { id: INDEX, kind: 'project', data: { projectType: 'index', entrance: 'theme', title: 'Pytania (syntetyczne)' } },
  ...Object.values(Q).map((x, i) => ({ id: x.id, kind: 'node', data: { project: [INDEX], title: x.title, order: i + 1, intro: 'Krótkie wprowadzenie do pytania, wymyślone do sprawdzenia.', about: x.about } }))
];
const writing = memStore(WRITING, WRITE);
const stores = G.__harnessStores as Map<string, unknown>;
const rows = G.__harnessRows as { rows: Map<string, unknown>; names: Map<string, string>; kinds: Map<string, string> };
for (const [s, kind, name] of [[know, 'knowledge', 'Ewangelie'], [writing, 'writing', 'Kazania']] as const) {
  stores.set(s.libraryId, s);
  rows.rows.set(s.libraryId, { libraryId: s.libraryId, areaId: AREA, kind, epoch: 1, nameSealed: '' });
  rows.names.set(s.libraryId, name);
  rows.kinds.set(s.libraryId, kind);
}

/* What `learnHereOpen.ts` gives on this page (the bundler puts a stand-in there that reads this) */
G.__lhMe = { harness: true };
G.__lhOpen = {
  basesOf: async (ids: readonly string[]) => (ids.some((id) => know.get(id) !== undefined) ? [LIB] : []),
  openBase: async (id: string) => (id === LIB ? lib : null),
  cardsOf: async () => CARDS,
  learnerOf: async () => learner
};
const questionHash = (id: string) => viewPath('library', 'polka', 'temat', WRITING, id);
G.__lh = {
  lib, learner, base: LIB, writing: WRITING, questions: Q, conquered, open, faded: FADED, fresh: FRESH,
  hashOf: questionHash,
  /** The states as this package reads them, per tower: [conquered, tone]. */
  ours: () => { const s = towerStatesOf(lib, CARDS, learner, Date.now())!; return Object.fromEntries(WORLD.order.map((id) => [id, [s.state(id)?.conquered === true, Math.round((guardianTone(s.state(id), Date.now()) ?? 1) * 1000) / 1000]])); },
  /** The same read from the map's own model (`useWorldModel`, handed out by the bundler). */
  map: () => { const m = G.__wlModel; if (m?.state == null) return null; return Object.fromEntries(WORLD.order.map((id) => { const t = m.state.towers.get(id); return [id, [t?.conquered === true, Math.round((guardianTone(t, Date.now()) ?? 1) * 1000) / 1000]]; })); },
  next: (ids: readonly string[]) => nextTowerIn(lib, CARDS, learner, ids, Date.now()),
  /** ms per call (the world and its model built without drawing), median of `n`. */
  time: (n = 5) => { const xs: number[] = []; for (let i = 0; i < n; i += 1) { const t0 = performance.now(); nextTowerIn(lib, CARDS, learner, Q.open.about, Date.now()); xs.push(performance.now() - t0); } xs.sort((a, b) => a - b); return Math.round(xs[Math.floor(n / 2)]!); },
  wlMap: () => G.__wlMap?.current ?? null,
  stores: () => loadedStores().map((s) => s.libraryId),
  readable: () => openedLibraryRows().map((r) => r.libraryId)
};

/* -- The two pages ------------------------------------------------------------------------------------------------------------ */
function QuestionPage({ nodeId }: { nodeId: string }) {
  const one = Object.values(Q).find((x) => x.id === nodeId);
  if (one === undefined) return <p className="wk-empty">—</p>;
  return (
    <div className="sh-home shelf" data-shelf-page="temat">
      <div className="sh-body" data-shelf-question={one.id}>
        <p className="sh-crumbs"><a href={viewPath('library', 'polka', 'temat')}>Temat</a></p>
        <h1 className="wk-h1">{one.title}</h1>
        <p className="sh-intro">Krótkie wprowadzenie do pytania, wymyślone do sprawdzenia.</p>
        <section className="sh-section"><h2 className="sh-sub">Rozdziały</h2><p className="sh-row shelf-empty"><span className="sh-row-title">Rozdział pierwszy</span></p></section>
        <LearnHere about={one.about} />
      </div>
    </div>
  );
}

function Nauka({ hash }: { hash: string }) {
  const tail = parsePath(hash).tail;
  const trail = tail[0] === 'learn' && tail[2] === 'swiat' ? tail.slice(3) : [];
  const ctx: CogitaCtx = { lib, name: 'Ewangelie (syntetyczne)', writes: false, me: null, who: null, keyIn: async () => undefined, keyOf: async () => undefined, href: (...t: string[]) => cogitaPath(LIB, ...t), learner, learnerLoading: null, learnerStatus: { status: 'ready', failed: null, retry: () => undefined } } as never;
  return (
    <CogitaContext.Provider value={ctx}>
      <WorldScreen trail={trail} learner={learner} cards={CARDS} />
    </CogitaContext.Provider>
  );
}

function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light'; }, []);
  useEffect(() => { const on = () => setHash(location.hash); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  const tail = parsePath(hash).tail;
  if (tail[0] === 'library') return <div className="wk-main" data-harness="question"><QuestionPage key={tail[4] ?? ''} nodeId={tail[4] ?? ''} /></div>;
  if (tail[0] === 'learn') return <div className="cg" data-harness="world"><Nauka hash={hash} /></div>;
  return <p data-harness="blank">—</p>;
}

createRoot(document.getElementById('root')!).render(createElement(Catch, null, createElement(App)));
