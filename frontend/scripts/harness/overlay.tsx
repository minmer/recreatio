/**
 * 2026-12-18 (r8, Part 1) — THE HARNESS PAGE of `app-wm-overlay-check.mjs`: the map (MapView) with a synthetic world model and the same
 * host structure WorldLandscape gives it (host → fullview / inline wrapper → body → main → controls + mapwrap), so the layout CSS of
 * the embedded, the full page and the full screen is the real one. Bundled by esbuild into a temp folder by the check; never shipped.
 * Synthetic worlds only (`wmFixtures.ts`: chemiaShaped or a generated 600-tower world) — no real data, no network.
 *
 * Query: n=86|600 (w=gospels: the Gospels-shaped world, 117 towers; w=hubs / w=station: the round-3 hub world, 4 groups of 14 regions,
 * labs, stories and a path — station: its look), mode=embedded|page|screen, fs=0 (no Fullscreen API: "screen" must fall back to "page"),
 * seed=<share known>, light=day|light|dark (the map's light), at=<region key> (focus at start), bar=0 (no host bar: the host shows one
 * only in some modes, such as a class pick — pictures of the plain map are taken without it).
 * mix=1: the known towers in five kinds from firm to fallen (2026-12-26), with warn=1 two of them warn. own=1: a won tower has the buttons of the learner's map
 * num=1 (2026-12-27): every question asks for a number.
 * (`modes/learnerMode.tsx`: a road on, "conquer fully"), `__h.tapped` says which was pressed; star=1: every second won tower is fully won. `window.__h` is the check's hand: the map's handle, the learner, and `ready()`.
 */
import { createRoot } from 'react-dom/client';
import { createElement, Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useT } from '../../src/app/core/i18n';
import { useWorldModel } from '../../src/app/cogita/worldmap/play/useWorldModel';
import { groupCards } from '../../src/app/cogita/worldmap/play/playModel';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import '../../src/app/cogita/worldmap/play/challenge.css';
import '../../src/app/cogita/worldmap/worldmap.css';
import { MapView, type MapViewHandle } from '../../src/app/cogita/worldmap/regions/MapView';
import { useFullScreen } from '../../src/app/cogita/worldmap/mapCore';
import { rgInputOf } from '../../src/app/cogita/worldmap/regions/rgBuild';
import { islandOf } from '../../src/app/cogita/worldmap/regions/rgIsland';
import { islandAnchors } from '../../src/app/cogita/worldmap/regions/rgView';
import { layersOf, routesInput } from '../../src/app/cogita/worldmap/regions/rgLayers';
import { lineColours } from '../../src/app/cogita/worldmap/wmColors';
import { readMapHints } from '../../src/app/cogita/worldmap/regions/rgHints';
import { storyLines } from '../../src/app/cogita/worldmap/regions/rgLenses';
import { broadWorld, chemiaHubs, chemiaShaped, fakeLearner, generatedWorld, gospelsShaped, type ChemiaWorld } from '../../src/app/cogita/worldmap/wmFixtures';
import { readWorld } from '../../src/app/cogita/worldmap/wmGraph';
import { linesOf } from '../../src/app/cogita/worldmap/wmLines';
import { stateOf } from '../../src/app/cogita/worldmap/wmState';
import { worldTags } from '../../src/app/cogita/worldmap/wmTags';

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

const q = new URLSearchParams(location.search);
const NP = Number(q.get('n') ?? 86);
/* 2026-12-25: ?conq=1 — every tower begun counts as conquered in the map's state, so its unknown cards are due (a repetition round to look at). */
const conq = q.get('conq') === '1';
try { if (q.get('light') !== null) localStorage.setItem('cg-wm-light', q.get('light')!); else localStorage.removeItem('cg-wm-light'); } catch { /* no storage */ }

/** A generated world with an area hierarchy (for 600 towers). */
function generated(n: number): ChemiaWorld {
  /* `?cards=<n>`: every tower n questions (GUARDIANS §10 check 12: a tower with 20 questions). */
  const per = Number(q.get('cards') ?? 0);
  const raw = (q.get('w') === 'broad' ? broadWorld : generatedWorld)({ places: n, stories: 6, seed: 5, ...(per > 0 ? { cards: [per, per] as const } : {}) });
  const subs = ['Gazy', 'Woda', 'Kwasy', 'Sole', 'Tlenki', 'Skały', 'Metale', 'Estry', 'Alkohole', 'Białka', 'Cukry', 'Tłuszcze'];
  const areas = [
    { id: 'dz/a', kinds: ['dziedzina'], label: 'Nieorganiczna', refs: [] },
    { id: 'dz/b', kinds: ['dziedzina'], label: 'Organiczna', refs: [] },
    ...subs.map((name, i) => ({ id: `dz/s${i}`, kinds: ['dziedzina'], label: name, refs: [{ field: 'nad', to: i < 6 ? 'dz/a' : 'dz/b', structure: 'up' as const }] }))
  ];
  const entries = raw.entries.map((e) => {
    if (!/^p\d+$/.test(e.id)) return e;
    const i = Number(e.id.slice(1));
    return { ...e, label: `Temat ${i}`, refs: [...e.refs, { field: 'dziedzina', to: `dz/s${Math.min(11, Math.floor((i / n) * 12))}`, structure: 'up' as const }] };
  });
  return { world: { ...raw, entries: [...entries, ...areas] } as never, areas: areas as never, mapHints: null };
}

type Things = { labs?: unknown; episodes?: unknown };
/* 2026-12-24 (GUARDIANS §7): the episodes as the person asks them (needs, before, welcome) — `?w=hubs` / `station` only. */
function dataOf(chem: ChemiaWorld, things: Things = {}, ins: ReadonlyMap<string, unknown> = new Map()) {
  const input = chem.world;
  const world = readWorld(input);
  const lines = linesOf(world, input.flows);
  const known = Object.fromEntries([...world.cards.keys()].slice(0, Math.round(world.cards.size * 0.45)).map((k, i) => [k, i % 7 === 0 ? 0.6 : 3]));
  const state = stateOf(world, lines, fakeLearner({ knowness: known }), { levels: 3, knownShare: 0.8 });
  const layerInput = { hints: readMapHints(chem.mapHints), isTower: (id: string) => world.places.has(id), needs: (id: string) => world.places.get(id)?.needs ?? [], episodes: [], labs: [], lessons: [], ...things };
  const uni = routesInput(layerInput as never);
  const layers = layersOf(uni.input);
  const island = islandOf(world, lines, rgInputOf(world, () => undefined, layerInput.hints), islandAnchors(layers));
  const names = new Map<string, { id: string; kind: 'lab' | 'story' | 'lesson'; name: string }>();
  for (const s of layers.stories) names.set(s.id, { id: s.id, kind: 'story', name: s.name });
  for (const s of layers.labs) names.set(s.id, { id: s.id, kind: 'lab', name: s.name });
  const data = {
    island, map: island.map, hints: layerInput.hints, stories: storyLines(lines, world), layerInput, layers, episodeIns: ins, names,
    lessonIds: uni.lessonIds, leadBy: new Map(), sourceInput: layerInput, layerInput: uni.input, checkInput: { rawHints: undefined, areaTowers: () => undefined, label: (id: string) => id }, tags: worldTags(world)
  };
  return { world, lines, state, data, labels: new Map([...world.places.values()].map((p) => [p.id, p.label])) };
}

const act = { travel() {}, learn() {}, review() {}, repeat() {}, run() {}, lead() {}, show() {} } as never;

class FakeLearner {
  answers = new Map<string, { key: string; at: number; correctness: number; via?: string; ms?: number }>();
  values: Record<string, number> = {};
  suspended = new Set<string>();
  listeners = new Set<() => void>();
  get progress() { return { answers: this.answers, values: this.values, suspended: this.suspended }; }
  subscribe(l: () => void) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  fire() { this.listeners.forEach((l) => l()); }
  marks() { return []; }
  holder = { kind: 'local' } as never;
  async keepRun() { /* the star of a round without a mistake: nothing to show here */ }
  get spacing() { return undefined as never; }
  record(card: { key: string }, correctness: number, extras: { via?: string; ms?: number } = {}) { const answer = { key: card.key, at: Date.now(), correctness, ...extras }; this.answers = new Map(this.answers).set('a' + this.answers.size, answer); this.fire(); return { answer, snapshot: null } as never; }
  async keepModelValues(c: Readonly<Record<string, number>>) { this.values = { ...this.values, ...c }; this.fire(); }
}
const learner = new FakeLearner();
/* 2026-12-24 (GUARDIANS §10, checks 4/5): `?keep=1` — the learner's answers and values survive a reload (sessionStorage of this tab). */
const KEEP = 'wm-harness-learner';
if (q.get('keep') === '1') {
  try {
    const was = JSON.parse(sessionStorage.getItem(KEEP) ?? 'null') as { answers: [string, never][]; values: Record<string, number> } | null;
    if (was !== null) { learner.answers = new Map(was.answers); learner.values = was.values; }
  } catch { /* nothing kept */ }
  learner.subscribe(() => { sessionStorage.setItem(KEEP, JSON.stringify({ answers: [...learner.answers], values: learner.values })); });
}
const RULES = [{ pct: 75, attempts: 'any' as const }, { pct: 90, attempts: 'one' as const }];
const H = window as never as { __h: Record<string, unknown> };
H.__h = { learner };

/** The same markup WorldLandscape gives the embedded map's top bar (the buttons that open the full page / full screen). */
function FullButtons({ enter, t }: { enter: (m: 'screen' | 'page') => void; t: ReturnType<typeof useT> }) {
  return (
    <div className="cg-wm-fullbtns" role="group" aria-label={t('cogitaWorld.map.fullOn')}>
      <button type="button" className="cg-wm-fullbtn" onClick={() => enter('screen')} title={t('cogitaWorld.map.fullSays')} data-world-full="screen">⛶ <span>{t('cogitaWorld.map.fullOn')}</span></button>
      <button type="button" className="cg-wm-fullbtn" onClick={() => enter('page')} title={t('cogitaWorld.map.pageSays')} data-world-full="page">▣ <span>{t('cogitaWorld.map.pageOn')}</span></button>
    </div>
  );
}

function Host({ d }: { d: ReturnType<typeof dataOf> }) {
  const t = useT();
  const { full, enter, exit } = useFullScreen();
  const mapRef = useRef<MapViewHandle | null>(null);
  /* 2026-12-24 (GUARDIANS §5): `?covers=1` — every question of a tower also asks the first question of each tower it needs (and what
     that one needs): a right answer covers them (`fromWorld.ts` coversIn, the same facts). Without it no question covers another. */
  const factsOf = useMemo(() => {
    if (q.get('covers') !== '1') return null;
    const first = new Map<string, Set<string>>();
    const firstOf = (id: string, seen = new Set<string>()): Set<string> => {
      const had = first.get(id);
      if (had !== undefined) return had;
      const pl = d.world.places.get(id), s = new Set<string>();
      if (pl === undefined || seen.has(id)) return s;
      seen.add(id);
      if (pl.cards[0] !== undefined) s.add(pl.cards[0]);
      for (const n of pl.needs) for (const f of firstOf(n, seen)) s.add(f);
      first.set(id, s);
      return s;
    };
    const out = new Map<string, string[]>();
    for (const pl of d.world.places.values()) for (const k of pl.cards) out.set(k, [...new Set([k, ...pl.needs.flatMap((n) => [...firstOf(n)])])]);
    return out;
  }, [d]);
  const cards = useMemo(() => [...d.world.cards.values()].map((c) => ({ question: c.key, direction: '', key: c.key, prompt: [{ text: 'Pytanie ' + c.key }], answer: q.get('num') === '1' ? { form: 'number', values: [7], tolerance: 0, relative: false, unit: 'm' } : { form: 'one', options: ['Ten dobry', 'Ten zły'], correct: 0 }, explain: [], fingerprint: c.key, varies: false, requires: [], ...(factsOf?.get(c.key) === undefined ? {} : { facts: factsOf.get(c.key) }) })) as never[], [d, factsOf]);
  const byGroup = useMemo(() => groupCards(cards), [cards]);
  useMemo(() => {
    /* seed: the first share of the towers known an hour ago */
    const ids = d.world.order.slice(0, Math.round(d.world.order.length * Number(q.get('seed') ?? 0.35)));
    const at = Date.now() - 3600_000;
    /* 2026-12-19 (evening): ?fade=<share>&ago=<days> — that share of the known towers (every 1/share-th) was answered `ago` days back (losing areas). */
    const fade = Number(q.get('fade') ?? 0), ago = Number(q.get('ago') ?? 6) * 86_400_000;
    let i = 0;
    const m = new Map(learner.answers);
    /* 2026-12-26 (the guardians and the knowledge circle): ?mix=1 — the known towers in five kinds, in turn: every group firm (answered on five
       days) · firm, due and unknown (no longer known) · due · mostly forgotten · fallen (all long ago); the measure began 90 days ago
       (`~rules.measure`), so what is forgotten falls. */
    if (q.get('mix') === '1') {
      const DAY = 86_400_000, now = Date.now(), m = new Map(learner.answers);
      let k = 0;
      const right = (key: string, ago: number) => m.set(`m${k}`, { key, at: now - ago * DAY + (k++), correctness: 1, via: 'rev' });
      const firm = [40, 39, 36, 29, 14, 0.05], due = [40, 39, 36, 29], lost = [40];
      const kinds = [[firm, firm, firm], [firm, due, lost], [due, due, due], [due, lost, lost], [lost, lost, lost]];
      /* warn=1: the first two towers that would only be due warn — answered once 22 hours ago (it falls within a day), twice two months ago (it holds longer). */
      const fades = q.get('warn') === '1' ? [[0.9], [60, 59]] : [];
      ids.forEach((id, n) => { const w = n % kinds.length === 2 ? fades[Math.floor(n / kinds.length)] : undefined; d.world.places.get(id)!.cards.forEach((key, j) => { for (const ago of w ?? kinds[n % kinds.length]![j % 3]!) right(key, ago); }); });
      learner.answers = m;
      learner.values = { ...learner.values, '~rules.measure': now - 90 * DAY };
      return;
    }
    ids.forEach((id, n) => { const old = fade > 0 && n % Math.max(1, Math.round(1 / fade)) === 0; for (const key of d.world.places.get(id)!.cards) m.set('s' + i, { key, at: (old ? at - ago : at) + (i++), correctness: 1, via: 'rev' }); });
    learner.answers = m;
  }, [d]);
  const model = useWorldModel({ world: d.world, lines: d.lines, cards, map: d.data.map, settings: null, lang: 'pl', learner: learner as never, rules: RULES });
  /* 2026-12-25 (the conquered look): ?held=1 — the conquered towers in four kinds, in turn: fresh (every card known), partly due (every
     second card still learning), much due (nothing known), masterly (★, every card known). Without it: as before (no card known). */
  const state = useMemo(() => {
    const lv: Record<string, number> = {}, kn: Record<string, number> = {}, perfect: string[] = [];
    let i = 0;
    if (model.state) for (const [id, tw] of model.state.towers) {
      lv[id] = conq && tw.level > 0 ? 2 : Math.min(2, tw.level);
      if (q.get('star') === '1' && lv[id]! >= 1 && i % 2 === 1) perfect.push(id);
      if (q.get('star') === '1') i += 1;
      if (q.get('held') !== '1' || lv[id]! < 2) continue;
      const kind = i % 4;
      i += 1;
      (d.world.places.get(id)?.cards ?? []).forEach((c, j) => { kn[c] = kind === 2 ? 0 : kind === 1 && j % 2 === 0 ? 0.6 : 3; });
      if (kind === 3) perfect.push(id);
    }
    return stateOf(d.world, d.lines, fakeLearner({ knowness: kn, levels: lv, perfect }), { levels: 2, knownShare: 0.8 });
  }, [model.state, d]);
  const play = { learner: learner as never, cardsByGroup: byGroup as never, onTrain: (tw: readonly string[]) => { (H.__h as { trained?: unknown }).trained = tw; } };
  useEffect(() => {
    Object.assign(H.__h, { model, map: mapRef, enter, exit, mode: () => full, d: { regions: d.data.map.regions.map((r) => ({ key: r.key, towers: r.towers.length, children: r.children.length })), nodes: [...d.data.map.nodes.values()].map((r) => ({ key: r.key, towers: r.towers, children: r.children })), towers: [...d.world.places.keys()], needs: Object.fromEntries([...d.world.places.values()].map((pl) => [pl.id, pl.needs])), cards: Object.fromEntries([...d.world.places.values()].map((pl) => [pl.id, pl.cards])), stories: d.data.layers.stories.map((s) => s.id) } });
  });
  const tap = (what: string) => () => { (H.__h as { tapped?: string }).tapped = what; };
  const buttons = (id: string) => (q.get('own') === '1' && state.places.get(id)?.conquered === true ? [
    { key: 'r:way', label: '→ Temat dalej', onClick: tap(`road:${id}`) },
    ...(state.places.get(id)?.perfect === true ? [] : [{ key: 'full', label: t('cogitaWorld.panel.conquerFully'), line: true, onClick: tap(`full:${id}`) }])
  ] : [{ key: 'learn', label: 'Ucz się', onClick: () => { (H.__h as { tapped?: string }).tapped = id; } }, { key: 'odkryj', label: 'Odkryj', line: true, onClick: () => undefined }]);
  const mapView = createElement(MapView, {
    ref: mapRef, key: 'mv', model, play, data: d.data as never, world: d.world, lines: d.lines, state, t, nameOf: (id: string) => d.labels.get(id) ?? id,
    lineColour: lineColours(d.lines, 'light'), pillarWidth: 1, heightScale: 1, worldName: 'Chemia (syntetyczna)', buttons, canLearn: true, act, goal: null, levels: 2,
    mapCheck: q.get('check') === '1', under: null,
    initial: { legend: false, ...(q.get('at') === null ? {} : { at: q.get('at') }) }, corner: full === null ? createElement(FullButtons, { enter, t }) : null,
    onLayer: (l: unknown) => { (H.__h as { layer?: unknown }).layer = l; }
  } as never);
  /* The host's structure (WorldLandscape.tsx): one wrapper in every mode, so the map is never remounted by a mode change. */
  const body = (
    <div className="cg-wm-body">
      <div className="cg-wm-main">
        <div className="cg-wm-controls" data-world-controls="">
          {q.get('bar') !== '0' && (
            <div className="cg-wm-top">
              <div className="cg-wm-menuhost"><button type="button" className="cg-wm-menubtn" data-world-menu=""><span className="cg-wm-burger"><span /><span /><span /></span><span className="cg-wm-menunow">Wszystko</span></button></div>
            </div>
          )}
        </div>
        <div className="cg-wm-mapwrap">{mapView}</div>
      </div>
    </div>
  );
  return (
    <div className={`cg-ls cg-wm-host${full !== null ? ` is-full is-${full}` : ''}`} data-world-full-mode={full ?? ''}>
      <>
        {full === null ? <div key="map" className="cg-wm-inline">{body}</div> : <div key="map" className="cg-wm-fullview is-map" data-full-view="map">{body}</div>}
        {full !== null && (
          <nav className="cg-wm-fullbar" data-world-fullbar="map">
            <button type="button" className="cg-wm-fulltab is-on" data-world-fulltab="map">Mapa</button>
            <button type="button" className="cg-wm-fulltab is-tool" onClick={() => enter(full === 'screen' ? 'page' : 'screen')} data-world-fulltab="mode">{full === 'screen' ? '▣' : '⛶'}</button>
            <button type="button" className="cg-wm-fulltab is-tool is-exit" onClick={exit} data-world-fulltab="exit">×</button>
          </nav>
        )}
      </>
    </div>
  );
}

function App() {
  const [d] = useState(() => {
    const w = q.get('w');
    if (w === 'hubs' || w === 'station') { const c = chemiaHubs({ look: w === 'station' ? 'station' : null }); /* "Sowa z rysą" needs the towers of her second part (not known with a small seed, e.g. 0.1: a lock, the person asks); the other story needs the world's first two
         towers, known from the start (`seed`): her knowledge is complete — a bubble at once. */
      const known = c.world.entries.filter((e) => /^p\d+$/.test(e.id)).slice(0, 2).map((e) => e.id);
      const ins = new Map(c.episodes.map((e) => [e.id, e.id === 'ep-sowa'
        ? { ...e, needs: e.parts[1]!.towers.slice(0, 2), needRefs: e.parts[1]!.towers.slice(0, 2), before: 'Zanim opowiem: czy wiesz, skąd bierze się węgiel?', welcome: 'Dobrze — teraz mogę opowiadać.' }
        : { ...e, needs: known, needRefs: known }] as const));
      return dataOf({ world: c.world, areas: [] as never, mapHints: c.mapHints } as never, { labs: c.labs, episodes: c.episodes }, ins); }
    /* 2026-12-25 (PATHS.md §5): `?eps=<n>` — a generated world with n stories (episodes) through towers spread over it (the stories' net). */
    const eps = Number(q.get('eps') ?? 0);
    if (eps > 0 && NP !== 86 && w !== 'gospels') { const P = (i: number) => `p${((i % NP) + NP) % NP}`; return dataOf(generated(NP), { episodes: Array.from({ length: eps }, (_, k) => { const b0 = (k * 37) % NP; return { id: `ep${k}`, name: `Opowieść ${k + 1}`, parts: [{ id: 'a', name: 'A', towers: [P(b0), P(b0 + 3), P(b0 + 11), P(b0 + 23), P(b0 + 40)] }], checkpoints: [], towers: [] }; }) }); }
    return dataOf(w === 'gospels' ? gospelsShaped() : NP === 86 ? chemiaShaped({ hints: q.get('hints') !== '0' }) : generated(NP));
  });
  useEffect(() => { document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light'; }, []);
  return createElement(Host, { d });
}

createRoot(document.getElementById('root')!).render(createElement(Catch, null, createElement(App)));
