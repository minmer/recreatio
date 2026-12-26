/**
 * 2026-12-19 — THE HARNESS PAGE of `app-wm-loading-check.mjs` (and the loading screenshots): the world screen's real loading path on a
 * synthetic world. The store opening (counted, `StoreWorldLoading`), the Nauka's level while the questions are made and the map's
 * program loads (`WorldLoading` with the same facts as `CogitaHome`), then the real `WorldScreen` → `WorldLandscape` (gate, layer,
 * actions, the map behind a review) over a real `CogitaLibrary` on an in-memory store and a real local `Learner` (IndexedDB of this
 * page only). The world itself comes from `wmFixtures` (`worldInputOf` is stubbed to it by the bundler); no network, no real data.
 *
 * Query: w=gospels|chemia|600 · store, cards, code, learner = simulated ms of each step (0: at once) · fail=store|cards|progress|code
 * (the first attempt fails; „Spróbuj ponownie" succeeds) · due=<share of the seeded towers answered long ago> · gfx=simple|full · hold=1 (the gate waits for window.__release()) ·
 * offline=1 (navigator.onLine false) · early=<n> (2026-12-26: n questions of this device to answer meanwhile, `cogita/early`; the answers in `__lh.said`). `window.__lh`: the learner, the timeline of phase changes, the gate, helpers.
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import '../../src/app/cogita/worldmap/play/challenge.css';
import '../../src/app/cogita/worldmap/worldmap.css';
import { CogitaLibrary } from '../../src/app/cogita/store';
import { CogitaContext, type CogitaCtx } from '../../src/app/cogita/ui';
import { Learner } from '../../src/app/cogita/learn';
import { gospelsShaped, chemiaShaped, generatedWorld } from '../../src/app/cogita/worldmap/wmFixtures';
import { readWorld } from '../../src/app/cogita/worldmap/wmGraph';
import { entriesOf, learnerFactsOf, StoreWorldLoading, whoseOf, WorldChunkBoundary, WorldLoading } from '../../src/app/cogita/worldmap/WorldLoading';
import { NO_FACTS, worldScreenLoadId, type LoadFacts } from '../../src/app/cogita/worldmap/worldLoad';
import type { WorldScreen as WorldScreenT } from '../../src/app/cogita/worldmap/WorldScreen';
import { WorldScreen as RealWorldScreen } from '../../src/app/cogita/worldmap/WorldScreen';
import { EarlyQuestion } from '../../src/app/cogita/early/EarlyQuestion';
import type { EarlyItem, EarlyPack } from '../../src/app/cogita/early/earlyPack';
import { rearm } from './pressStart';

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => (q.get(k) === null ? d : Number(q.get(k)));
const FAIL = q.get('fail');
const LIB = 'harn0000-0000-4000-8000-000000000001';
const H = window as never as { __lh: Record<string, unknown> };
const timeline: { at: number; what: string }[] = [];
/* Every look at the world screen: [the gate, the map's box inert, an invitation shown]. */
const gateSamples: [string, boolean | null, boolean][] = [];
const T0 = performance.now();
H.__lh = { timeline, t0: T0, gateSamples };
if (q.get('offline') === '1') Object.defineProperty(navigator, 'onLine', { get: () => false });

/* -- The synthetic world --------------------------------------------------------------------------------------------------- */
function fixture() {
  const w = q.get('w') ?? 'gospels';
  if (w === 'chemia') return chemiaShaped({ hints: true }).world;
  if (w === '600') {
    const raw = generatedWorld({ places: 600, stories: 6, seed: 5 });
    const subs = Array.from({ length: 24 }, (_, i) => `Dział ${i}`);
    const areas = [{ id: 'dz/a', kinds: ['dziedzina'], label: 'Część A', refs: [] }, { id: 'dz/b', kinds: ['dziedzina'], label: 'Część B', refs: [] },
      ...subs.map((label, i) => ({ id: `dz/s${i}`, kinds: ['dziedzina'], label, refs: [{ field: 'nad', to: i < 12 ? 'dz/a' : 'dz/b', structure: 'up' as const }] }))];
    const entries = raw.entries.map((e) => (/^p\d+$/.test(e.id) ? { ...e, refs: [...e.refs, { field: 'dziedzina', to: `dz/s${Math.min(23, Math.floor(Number(e.id.slice(1)) / 25))}`, structure: 'up' as const }] } : e));
    return { ...raw, entries: [...entries, ...areas] } as never;
  }
  return gospelsShaped().world;
}
const INPUT = fixture() as ReturnType<typeof gospelsShaped>['world'];
(globalThis as { __wmInput?: unknown }).__wmInput = INPUT;
const WORLD = readWorld(INPUT);
const CARDS = [...WORLD.cards.keys()].map((key) => ({ question: key, direction: '', key, entity: key, about: WORLD.cards.get(key)?.about ?? [], prompt: [{ text: `Pytanie ${key}` }], answer: { form: 'one', options: ['Dobra odpowiedź', 'Zła odpowiedź'], correct: 0 }, explain: [], fingerprint: key, varies: false, requires: [] })) as never[];
H.__lh.cards = CARDS.length;
H.__lh.places = WORLD.places.size;

/* -- A store in memory: a world view and nothing else (the world comes from the fixture) ------------------------------------- */
const ENTRIES = [
  { id: 'v-world', kind: 'view', data: { name: 'Świat (syntetyczny)', landscape: { style: 'world' } } },
  ...Array.from({ length: INPUT.entries.length + CARDS.length }, (_, i) => ({ id: `e${i}`, kind: 'entity', data: { _kinds: ['x'] } }))
];
const memStore = {
  libraryId: LIB, areaId: 'harn-area', revision: 1, loaded: false, partial: false, opening: null as LoadFacts['store']['opening'],
  map: new Map(ENTRIES.map((e) => [e.id, e] as const)),
  listeners: new Set<() => void>(), openers: new Set<() => void>(), attempts: 0,
  all() { return [...this.map.values()]; },
  get(id: string) { return this.map.get(id); }, own(id: string) { return this.map.get(id); },
  byKey() { return undefined; }, ownByKey() { return undefined; },
  subscribe(f: () => void) { this.listeners.add(f); return () => { this.listeners.delete(f); }; },
  onOpening(f: () => void) { this.openers.add(f); return () => { this.openers.delete(f); }; },
  tell(o: LoadFacts['store']['opening']) { this.opening = o; this.openers.forEach((f) => f()); },
  /* The first opening: the kept copy, the server, then every entry counted — over `store` ms; fail=store: the first attempt fails. */
  async sync() {
    this.attempts += 1;
    const ms = num('store', 1500);
    this.tell({ step: 'copy', done: 0, total: 0 }); await sleep(ms * 0.15);
    this.tell({ step: 'fetch', done: 0, total: 0 }); await sleep(ms * 0.25);
    if (FAIL === 'store' && this.attempts === 1) { this.tell(null); throw new Error('Brak połączenia (harness)'); }
    const total = ENTRIES.length;
    for (let done = 0; done < total; done += Math.max(1, Math.round(total / 12))) { this.tell({ step: 'open', done, total }); await sleep((ms * 0.6) / 12); }
    this.tell({ step: 'open', done: total, total });
    this.loaded = true; this.revision += 1; this.tell(null); this.listeners.forEach((f) => f());
  }
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const lib = new CogitaLibrary(memStore as never, false);

/* -- The learner: a real local one, with answers seeded long ago (so some are due) ---------------------------------------------- */
async function makeLearner(): Promise<Learner> {
  const l = new Learner(LIB, { kind: 'local', id: `harness-${Date.now()}` }, null);
  const DAY = 86_400_000;
  const ids = WORLD.order.slice(0, Math.round(WORLD.order.length * 0.4));
  const share = num('due', 0.5);
  const byKey = new Map(CARDS.map((c) => [(c as { key: string }).key, c] as const));
  /* Straight into the progress (as a load from the service would put it): three right answers per card, long ago for a share. */
  const answers = new Map<string, unknown>();
  ids.forEach((id, n) => {
    const old = n < ids.length * share;
    for (const key of WORLD.places.get(id)!.cards) {
      if (!byKey.has(key)) continue;
      const base = Date.now() - (old ? 40 : 0.02) * DAY;
      for (let j = 0; j < 3; j += 1) { const aid = `seed-${answers.size}`; answers.set(aid, { id: aid, key, question: key, direction: '', fingerprint: key, at: base - (2 - j) * DAY, correctness: 1, via: 'rev:seed' }); }
    }
  });
  l.progress = { ...l.progress, answers: answers as never };
  return l;
}

/* -- The world screen's levels, as CogitaHome / WorldScreen run them ------------------------------------------------------------ */
let worldTry = 0;
const lazyScreen = () => lazy(async () => {
  await sleep(num('code', 400));
  if (FAIL === 'code' && worldTry === 0) throw new Error('chunk (harness)');
  return { default: RealWorldScreen as typeof WorldScreenT };
});

function Nauka() {
  const [cards, setCards] = useState<readonly never[] | null | undefined>(undefined);
  const [cardsTry, setCardsTry] = useState(0);
  const [learner, setLearner] = useState<Learner | null>(null);
  const [loading, setLoading] = useState<{ done: number; total: number | null } | null>({ done: 0, total: null });
  const [failed, setFailed] = useState<string | null>(null);
  const [learnTry, setLearnTry] = useState(0);
  const [Screen, setScreen] = useState(() => lazyScreen());
  /* The second visit: the world screen leaves (another tab of the Nauka) and comes back; the Nauka keeps its questions and learner. */
  const [shown, setShown] = useState(true);
  useEffect(() => { H.__lh.revisit = () => { rearm(); setShown(false); window.setTimeout(() => setShown(true), 300); }; }, []);
  useEffect(() => {
    let alive = true;
    setCards(undefined);
    void sleep(num('cards', 800)).then(() => { if (alive) setCards(FAIL === 'cards' && cardsTry === 0 ? null : CARDS); });
    return () => { alive = false; };
  }, [cardsTry]);
  useEffect(() => {
    let alive = true;
    setFailed(null);
    void (async () => {
      const ms = num('learner', 1200), pages = 8;
      setLoading({ done: 0, total: null });
      await sleep(ms * 0.2);
      for (let i = 0; i <= pages; i += 1) { if (!alive) return; setLoading({ done: i * 25, total: pages * 25 }); await sleep((ms * 0.8) / pages); }
      if (FAIL === 'progress' && learnTry === 0) { setFailed('Brak połączenia (harness)'); setLoading(null); return; }
      const l = await makeLearner();
      if (!alive) return;
      H.__lh.learner = l;
      setLearner(l); setLoading(null);
    })();
    return () => { alive = false; };
  }, [learnTry]);
  const learnerStatus: CogitaCtx['learnerStatus'] = { status: failed !== null ? 'failed' : learner !== null ? 'ready' : 'loading', failed, retry: () => setLearnTry((n) => n + 1) };
  const ctx: CogitaCtx = { lib, name: 'Świat syntetyczny', writes: false, me: null, who: null, keyIn: async () => undefined, keyOf: async () => undefined, href: (...tail) => `#/h/${tail.join('/')}`, learner, learnerLoading: loading, learnerStatus } as never;
  const facts = (code: 'busy' | 'failed'): LoadFacts => ({ ...NO_FACTS, store: { loaded: true, opening: null, failed: null, entries: entriesOf(lib.store) }, cards: cards === undefined ? 'busy' : cards === null ? 'failed' : cards.length, code, learner: learnerFactsOf(learnerStatus, loading, learner), offline: q.get('offline') === '1' });
  const hub = (code: 'busy' | 'failed', retry?: () => void) => <WorldLoading id={worldScreenLoadId(LIB)} facts={facts(code)} whose={whoseOf(learner)} mode="inline" retry={{ world: () => setCardsTry((n) => n + 1), progress: () => setLearnTry((n) => n + 1), ...(retry === undefined ? {} : { map: retry }) }} />;
  return (
    <CogitaContext.Provider value={ctx}>
      <WorldChunkBoundary onRetry={() => { worldTry += 1; setScreen(() => lazyScreen()); }} fallback={(retry) => hub('failed', retry)}>
        <Suspense fallback={hub('busy')}>
          {shown ? <Screen trail={[]} learner={learner} cards={cards ?? null} cardsFailed={cards === null} retryCards={() => setCardsTry((n) => n + 1)} /> : <p data-harness-away="">…</p>}
        </Suspense>
      </WorldChunkBoundary>
    </CogitaContext.Provider>
  );
}

function App() {
  const [, setTick] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    const off = memStore.subscribe(() => setTick((n) => n + 1));
    memStore.sync().then(() => setFailed(null), (e: Error) => setFailed(e.message));
    const retryOff = memStore.onOpening(() => { if (memStore.opening !== null) setFailed(null); });
    return () => { off(); retryOff(); };
  }, []);
  useEffect(() => { document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light'; }, []);
  /* The timeline: every phase change and the gate, with its time since the page started (ms). */
  useEffect(() => {
    const seen = new Map<string, string>();
    const look = () => {
      const now = Math.round(performance.now() - T0);
      for (const el of document.querySelectorAll<HTMLElement>('[data-world-load-phase]')) {
        const id = el.dataset.worldLoadPhase!, st = el.dataset.worldLoadStatus!;
        if (seen.get(id) !== st) { seen.set(id, st); timeline.push({ at: now, what: `${id}:${st}` }); }
        const ln = el.dataset.worldLoadLine ?? '';
        if (seen.get(id + '.line') !== ln) { seen.set(id + '.line', ln); timeline.push({ at: now, what: `${id}=${ln}` }); }
      }
      const host = document.querySelector<HTMLElement>('[data-world-gate]');
      const gate = host?.dataset.worldGate ?? '';
      if (host !== null) { const box = host.querySelector('.cg-wm-inline, .cg-wm-fullview.is-map'); gateSamples.push([gate, box === null ? null : box.hasAttribute('inert'), document.querySelector('[data-world-invite]') !== null]); }
      if (gate !== '' && seen.get('gate') !== gate) { seen.set('gate', gate); timeline.push({ at: now, what: `gate:${gate}` }); }
      const vis = document.querySelector<HTMLElement>('[data-world-loading-visible="1"]') !== null ? '1' : '0';
      if (seen.get('visible') !== vis) { seen.set('visible', vis); timeline.push({ at: now, what: `layer:${vis}` }); }
    };
    const mo = new MutationObserver(look);
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-world-load-status', 'data-world-load-line', 'data-world-gate', 'data-world-loading-visible', 'inert'] });
    look();
    return () => mo.disconnect();
  }, []);
  if (!memStore.loaded) {
    return (
      <div className="cg" data-harness="store">
        <StoreWorldLoading store={memStore as never} failed={failed} />
      </div>
    );
  }
  return <div className="cg" data-harness="nauka"><Nauka /></div>;
}

/* -- early=<n>: a question while it loads (the pack of this device; made up) ---------------------------------------------------- */
const EARLY = num('early', 0);
const long = Date.now() - 40 * 86_400_000;
const earlyCard = (n: number) => ({ question: `early-${n}`, direction: '', key: `early-${n}`, prompt: [{ text: n === 2 ? 'Napisz słowo „mapa".' : `Ile to jest ${n} + ${n}?` }],
  answer: n === 2 ? { form: 'text', accepted: ['mapa'], rule: { algorithm: 'anchors', similar: true, ignorePunctuation: false, threshold: 1, caseSensitive: false } } : { form: 'one', options: [String(n * 2), String(n * 2 + 1), String(n * 2 + 3)], correct: 0 },
  explain: [], fingerprint: `f${n}`, varies: false, requires: [] });
const said: unknown[] = [];
H.__lh.said = said;
const pack: EarlyPack = { v: 1, lang: 'pl', items: Array.from({ length: EARLY }, (_, i) => ({ card: earlyCard(i + 1), due: long + i, last: long - 1 })) as unknown as EarlyItem[] };
const find = async () => pack;
const onSaid = (a: unknown) => { said.push(a); };

createRoot(document.getElementById('root')!).render(createElement(Catch, null, EARLY === 0 ? createElement(App)
  : <EarlyQuestion id={worldScreenLoadId(LIB)} on name="Świat syntetyczny" find={find} onAnswer={onSaid}><App /></EarlyQuestion>));
