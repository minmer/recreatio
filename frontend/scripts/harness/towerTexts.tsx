/**
 * 2026-12-25 — THE HARNESS PAGE of `app-tower-address-check.mjs` (Cogita package 2): the real `WorldScreen` → `WorldLandscape` →
 * `MapView` over a real `CogitaLibrary` on an in-memory store, read from the address as the workspace reads it (`parsePath`, the
 * trail after `swiat`), and beside it a made-up Scriptorium of 700 long texts (a few thousand words each) whose `about`, plan points
 * and bodies point at towers, plus one Scriptorium that is readable but not open in this tab. Both stand where `loadedStores()` and
 * the library rows look (the bundler hands `stores`, `openedRows` … of `libraryStore.ts` / `library.ts` to the page; nothing of
 * them is changed). The world comes from `wmFixtures` (`gospelsShaped`, its towers renamed to UUIDs); one tower carries the lasting
 * name `zs/t/krzyz`. No network, no real data.
 *
 * Query: gfx=simple|full · dark=1 · lang=pl|en|de · texts=<count, 700> · words=<per text, 3000>.
 * `window.__tt`: the towers, the chosen one, measuring helpers (in-page clocks, so the numbers do not include the driver's latency).
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import '../../src/app/cogita/worldmap/play/challenge.css';
import '../../src/app/cogita/worldmap/worldmap.css';
import { setAppLang } from '../../src/app/core/i18n';
import { parsePath } from '../../src/app/routes';
import { CogitaLibrary } from '../../src/app/cogita/store';
import { CogitaContext, type CogitaCtx } from '../../src/app/cogita/ui';
import { cogitaPath } from '../../src/app/cogita/parts';
import { Learner } from '../../src/app/cogita/learn';
import { gospelsShaped } from '../../src/app/cogita/worldmap/wmFixtures';
import { readWorld } from '../../src/app/cogita/worldmap/wmGraph';
import { WorldScreen } from '../../src/app/cogita/worldmap/WorldScreen';
import './pressStart';
/* Imported here so both modules run before this page puts its stores where they look. */
import { loadedStores } from '../../src/app/library/libraryStore';
import { openedLibraryRows } from '../../src/app/library/library';

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => (q.get(k) === null ? d : Number(q.get(k)));
const G = globalThis as never as Record<string, any>;
const LIB = '7a3e0c1d-2b4f-4c5a-8d6e-000000000b01';
const WRITING = '7a3e0c1d-2b4f-4c5a-8d6e-000000000c01';
const CLOSED = '7a3e0c1d-2b4f-4c5a-8d6e-000000000c02';
const AREA = '7a3e0c1d-2b4f-4c5a-8d6e-000000000a01';
const NAME = 'zs/t/krzyz';
if (q.get('lang') !== null) setAppLang(q.get('lang') as never, false);

/* -- A made-up world with UUID towers ----------------------------------------------------------------------------------------- */
let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
/** A UUID of its own for each made-up thing: `tag` (hex letters) and the number fill the last group. */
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
const TOWERS = [...WORLD.places.keys()];
/* The tower with the lasting name: one in the middle of the world (most texts point at it), one no text points at. */
const CHOSEN = TOWERS[Math.floor(TOWERS.length / 2)]!;
const LONELY = TOWERS[TOWERS.length - 3]!;
const CARDS = [...WORLD.cards.keys()].map((key) => ({ question: key, direction: '', key, entity: key, about: WORLD.cards.get(key)?.about ?? [], prompt: [{ text: `Pytanie ${key}` }], answer: { form: 'one', options: ['Dobra odpowiedź', 'Zła odpowiedź'], correct: 0 }, explain: [], fingerprint: key, varies: false, requires: [] })) as never[];

/* -- The knowledge base in memory: the world's view and its entries (the chosen tower with its lasting name) ---------------------- */
const labelOf = new Map(INPUT.entries.map((e) => [e.id, e.label] as const));
const KNOW = [
  { id: 'v-world', kind: 'view', data: { name: 'Świat (syntetyczny)', landscape: { style: 'world' } } },
  ...INPUT.entries.map((e) => ({ id: e.id, kind: 'entity', data: { _kinds: [...e.kinds], name: e.label, ...(e.id === CHOSEN ? { _ref: NAME } : {}) } }))
];
const now = new Date().toISOString();
const entryOf = (libraryId: string, e: { id: string; kind: string; data: Record<string, unknown> }) => ({ ...e, libraryId, version: 1, epoch: 1, createdAt: now, updatedAt: now, publishedAt: null, publishedAs: null });

/** A store as `loadedStores()` and the index read it — `LibraryStore`'s reading half, in memory. */
function memStore(libraryId: string, list: readonly { id: string; kind: string; data: Record<string, unknown> }[], loaded: boolean, later?: () => readonly { id: string; kind: string; data: Record<string, unknown> }[]) {
  const map = new Map(list.map((e) => [e.id, entryOf(libraryId, e)] as const));
  const listeners = new Set<() => void>();
  const s = {
    libraryId, areaId: AREA, revision: 1, loaded, partial: false, opening: null, map,
    all() { return [...map.values()]; }, get(id: string) { return map.get(id); }, own(id: string) { return map.get(id); },
    ofKind(kind: string) { return [...map.values()].filter((e) => e.kind === kind); },
    byKey() { return undefined; }, ownByKey() { return undefined; }, peers() { return []; }, bases() { return []; },
    title(e: { data: Record<string, unknown> }) { return String(e.data.title ?? e.data.name ?? ''); },
    subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f); }; },
    onOpening() { return () => undefined; },
    async sync() { /* in memory */ },
    /* the closed one opens on the button (`openStores` → `storeOf(...).ready()`), after a moment as over the network */
    async ready() {
      if (s.loaded) return;
      await new Promise((r) => setTimeout(r, 400));
      for (const e of later?.() ?? []) map.set(e.id, entryOf(libraryId, e));
      s.loaded = true; s.revision += 1; listeners.forEach((f) => f());
    }
  };
  return s;
}

/* -- The made-up Scriptorium: long texts with deliveries ---------------------------------------------------------------------- */
const WORDS = 'i w na z do że to nie się jest od po o tak jak ale co już ten był być który dla przez jego Bóg Pan łaska krzyż serce światło droga życie słowo prawda miłość nadzieja wiara modlitwa pokój ręka chleb woda ziemia niebo dom ojciec syn duch'.split(' ');
const PLACES = ['Kraków, kościół Mariacki', 'Tyniec, opactwo', 'Wadowice, bazylika', 'Kalwaria Zebrzydowska', 'Nowy Sącz, fara', 'Zakopane, Krzeptówki'];
const OCCASIONS = ['Niedziela zwykła', 'Wielki Post', 'Adwent', 'Rekolekcje', 'Ślub', 'Pogrzeb'];
const words = (n: number) => Array.from({ length: n }, () => WORDS[Math.floor(rnd() * WORDS.length)]).join(' ');
const dayOf = (offset: number) => new Date(Date.UTC(2019, 0, 1) + offset * 86_400_000).toISOString().slice(0, 10);
function makeTexts(count: number, tag: string, toChosen: (i: number) => 'about' | 'plan' | 'body' | null) {
  const out: { id: string; kind: string; data: Record<string, unknown> }[] = [];
  const perText = num('words', 3000);
  for (let i = 0; i < count; i += 1) {
    const id = uuid(i, tag);
    const how = toChosen(i);
    const others = [TOWERS[Math.floor(rnd() * TOWERS.length)]!, TOWERS[Math.floor(rnd() * TOWERS.length)]!].filter((x) => x !== CHOSEN && x !== LONELY);
    const paras = Array.from({ length: Math.ceil(perText / 100) }, () => words(100));
    /* some bodies link a tower in the markup of the text, some cite a source */
    if (i % 3 === 0 && others[0] !== undefined) paras[4] += ` [[${labelOf.get(others[0]) ?? 'wieża'}|@${others[0]}]]`;
    if (i % 5 === 0) paras[7] += ' [@ccc, nr 24]';
    if (how === 'body') paras[11] += ` [[krzyż|@${CHOSEN}]]`;
    const plan = [
      { id: 'z1', text: words(8) }, { id: 'z2', text: how === 'plan' ? `${words(5)} [[krzyż|@${CHOSEN}]]` : words(8) },
      { id: 'z3', text: words(8) }, { id: 'z4', text: words(8) }
    ];
    const day = Math.floor(rnd() * 2500);
    out.push({ id, kind: 'text', data: { title: `Kazanie ${tag}${i}: ${words(3)}`, date: dayOf(day), body: paras.join('\n\n'), plan, about: how === 'about' || how === 'plan' ? [CHOSEN, ...others] : others } });
    const deliveries = Math.floor(rnd() * 3);
    for (let d = 0; d < deliveries; d += 1) {
      out.push({ id: uuid(i * 10 + d, `${tag}9`), kind: 'delivery', data: { texts: [id], date: dayOf(day + 3 + d * 200), place: PLACES[Math.floor(rnd() * PLACES.length)], occasion: OCCASIONS[Math.floor(rnd() * OCCASIONS.length)] } });
    }
  }
  return out;
}
/* 17 texts point at the chosen tower: 8 by what they are about, 5 at a point of their plan, 4 in their body */
const N = num('texts', 700);
const pick = (i: number, every: number) => i % every === 0 && i / every < 17;
const TEXTS = makeTexts(N, 'a', (i) => (!pick(i, Math.floor(N / 17)) ? null : (i / Math.floor(N / 17)) < 8 ? 'about' : (i / Math.floor(N / 17)) < 13 ? 'plan' : 'body'));
const LATER = makeTexts(50, 'b', (i) => (i % 17 === 0 ? 'about' : null));

const know = memStore(LIB, KNOW, true);
const writing = memStore(WRITING, TEXTS, true);
const closed = memStore(CLOSED, [], false, () => LATER);
/* Where `loadedStores()` and the library rows look (the bundler hands these maps of `libraryStore.ts` / `library.ts` to the page). */
const stores = G.__harnessStores as Map<string, unknown>;
const rows = G.__harnessRows as { rows: Map<string, unknown>; names: Map<string, string>; kinds: Map<string, string> };
for (const [s, kind, name] of [[know, 'knowledge', 'Ewangelie'], [writing, 'writing', 'Kazania'], [closed, 'writing', 'Kazania 2018']] as const) {
  stores.set(s.libraryId, s);
  rows.rows.set(s.libraryId, { libraryId: s.libraryId, areaId: AREA, kind, epoch: 1, nameSealed: '' });
  rows.names.set(s.libraryId, name);
  rows.kinds.set(s.libraryId, kind);
}
G.__harnessRing = { harness: true };
const lib = new CogitaLibrary(know as never, false);

/* -- The learner: a real local one, a few towers answered -------------------------------------------------------------------- */
async function makeLearner(): Promise<Learner> {
  const l = new Learner(LIB, { kind: 'local', id: `harness-${Date.now()}` }, null);
  const answers = new Map<string, unknown>();
  const DAY = 86_400_000;
  WORLD.order.slice(0, Math.round(WORLD.order.length * 0.3)).forEach((id) => {
    for (const key of WORLD.places.get(id)!.cards) {
      for (let j = 0; j < 3; j += 1) { const aid = `seed-${answers.size}`; answers.set(aid, { id: aid, key, question: key, direction: '', fingerprint: key, at: Date.now() - (3 - j) * DAY, correctness: 1, via: 'rev:seed' }); }
    }
  });
  l.progress = { ...l.progress, answers: answers as never };
  return l;
}

/* -- Measuring in the page (clocks of the page itself) ------------------------------------------------------------------------ */
interface Mark { t0: number | null; seen: number | null; still: number | null }
const watch = (armOn: string, seenIf: () => Element | null, stillIf: (el: Element) => boolean): Mark => {
  const m: Mark = { t0: null, seen: null, still: null };
  const start = (e: Event) => { if (m.t0 === null && (armOn === '*' || (e.target instanceof Element && e.target.closest(armOn) !== null))) m.t0 = e.timeStamp || performance.now(); };
  window.addEventListener('pointerdown', start, { capture: true });
  window.addEventListener('mousedown', start, { capture: true });
  const loop = () => {
    if (m.t0 !== null) {
      const el = seenIf();
      if (el !== null && m.seen === null) m.seen = performance.now();
      if (el !== null && m.still === null && stillIf(el)) m.still = performance.now();
    }
    if (m.still === null) requestAnimationFrame(loop);
    else { window.removeEventListener('pointerdown', start, { capture: true }); window.removeEventListener('mousedown', start, { capture: true }); }
  };
  requestAnimationFrame(loop);
  return m;
};
const calm = (el: Element) => el.getAnimations({ subtree: true }).every((a) => a.playState !== 'running');
G.__tt = {
  lib, towers: TOWERS, chosen: CHOSEN, lonely: LONELY, name: NAME, base: LIB, texts: TEXTS.filter((e) => e.kind === 'text').length,
  chars: TEXTS.reduce((n, e) => n + String(e.data.body ?? '').length, 0),
  map: () => G.__wlMap?.current ?? null,
  /** Tap → the tower's box stands (it is there and nothing in it moves any more). */
  armBox: (id: string) => { G.__ttMark = watch('*', () => document.querySelector(`.rg-box[data-rg-box-tower="${id}"]`), calm); },
  /** „More" → the list of texts is shown (at least one row, or the quiet line). */
  armMore: () => { G.__ttMark = watch('[data-rg-action="more"]', () => document.querySelector('.rg-more [data-texts-here="ready"]'), () => true); },
  mark: () => G.__ttMark as Mark,
  closed: () => closed.loaded,
  open: () => loadedStores().map((s) => s.libraryId),
  readable: () => openedLibraryRows().map((r) => r.libraryId)
};

function Nauka() {
  const [learner, setLearner] = useState<Learner | null>(null);
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { void makeLearner().then(setLearner); }, []);
  useEffect(() => { const on = () => setHash(location.hash); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  /* As the workspace reads it: learn/<base>/swiat/<the world's own trail> */
  const tail = parsePath(hash).tail;
  const trail = tail[0] === 'learn' && tail[2] === 'swiat' ? tail.slice(3) : [];
  const ctx: CogitaCtx = { lib, name: 'Ewangelie (syntetyczne)', writes: false, me: null, who: null, keyIn: async () => undefined, keyOf: async () => undefined, href: (...t: string[]) => cogitaPath(LIB, ...t), learner, learnerLoading: null, learnerStatus: { status: learner === null ? 'loading' : 'ready', failed: null, retry: () => undefined } } as never;
  return (
    <CogitaContext.Provider value={ctx}>
      <WorldScreen trail={trail} learner={learner} cards={CARDS} />
    </CogitaContext.Provider>
  );
}

function App() {
  useEffect(() => { document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light'; }, []);
  return <div className="cg" data-harness="towers"><Nauka /></div>;
}

createRoot(document.getElementById('root')!).render(createElement(Catch, null, createElement(App)));
