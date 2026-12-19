/**
 * 2026-12-18 (r8, Part 1) — THE HARNESS PAGE of `app-wm-overlay-check.mjs`: the map (MapView) with a synthetic world model and the same
 * host structure WorldLandscape gives it (host → fullview / inline wrapper → body → main → controls + mapwrap), so the layout CSS of
 * the embedded, the full page and the full screen is the real one. Bundled by esbuild into a temp folder by the check; never shipped.
 * Synthetic worlds only (`wmFixtures.ts`: chemiaShaped or a generated 600-tower world) — no real data, no network.
 *
 * Query: n=86|600 (w=gospels: the Gospels-shaped world, 117 towers; w=hubs / w=station: the round-3 hub world, 4 groups of 14 regions,
 * labs, stories and a path — station: its look), mode=embedded|page|screen, fs=0 (no Fullscreen API: "screen" must fall back to "page"),
 * seed=<share known>, light=day|light|dark (the map's light), at=<region key> (focus at start), shield=<tower> (an attack's answers there).
 * `window.__h` is the check's hand: the map's handle, the learner, and `ready()`.
 */
import { createRoot } from 'react-dom/client';
import { createElement, Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useT } from '../../src/app/core/i18n';
import { useWorldModel } from '../../src/app/cogita/worldmap/play/useWorldModel';
import { groupCards } from '../../src/app/cogita/worldmap/play/playModel';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import '../../src/app/cogita/worldmap/play/play.css';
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
import { chemiaHubs, chemiaShaped, fakeLearner, generatedWorld, gospelsShaped, type ChemiaWorld } from '../../src/app/cogita/worldmap/wmFixtures';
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
try { if (q.get('light') !== null) localStorage.setItem('cg-wm-light', q.get('light')!); else localStorage.removeItem('cg-wm-light'); } catch { /* no storage */ }

/** A generated world with an area hierarchy (for 600 towers). */
function generated(n: number): ChemiaWorld {
  const raw = generatedWorld({ places: n, stories: 6, seed: 5 });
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

type Things = { labs?: unknown; episodes?: unknown; paths?: unknown };
function dataOf(chem: ChemiaWorld, things: Things = {}) {
  const input = chem.world;
  const world = readWorld(input);
  const lines = linesOf(world, input.flows);
  const known = Object.fromEntries([...world.cards.keys()].slice(0, Math.round(world.cards.size * 0.45)).map((k, i) => [k, i % 7 === 0 ? 0.6 : 3]));
  const state = stateOf(world, lines, fakeLearner({ knowness: known }), { levels: 3, knownShare: 0.8 });
  const layerInput = { hints: readMapHints(chem.mapHints), isTower: (id: string) => world.places.has(id), needs: (id: string) => world.places.get(id)?.needs ?? [], episodes: [], labs: [], paths: [], lessons: [], ...things };
  const uni = routesInput(layerInput as never);
  const layers = layersOf(uni.input);
  const island = islandOf(world, lines, rgInputOf(world, () => undefined, layerInput.hints), islandAnchors(layers));
  const names = new Map<string, { id: string; kind: 'lab' | 'story' | 'path' | 'lesson'; name: string }>();
  for (const s of layers.stories) names.set(s.id, { id: s.id, kind: 'story', name: s.name });
  for (const s of layers.labs) names.set(s.id, { id: s.id, kind: 'lab', name: s.name });
  const data = {
    island, map: island.map, hints: layerInput.hints, stories: storyLines(lines, world), layerInput, layers, episodeIns: new Map(), names,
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
  get spacing() { return undefined as never; }
  record(card: { key: string }, correctness: number, extras: { via?: string; ms?: number } = {}) { const answer = { key: card.key, at: Date.now(), correctness, ...extras }; this.answers = new Map(this.answers).set('a' + this.answers.size, answer); this.fire(); return { answer, snapshot: null } as never; }
  async keepModelValues(c: Readonly<Record<string, number>>) { this.values = { ...this.values, ...c }; this.fire(); }
}
const learner = new FakeLearner();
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
  const cards = useMemo(() => [...d.world.cards.values()].map((c) => ({ question: c.key, direction: '', key: c.key, prompt: [{ text: 'Pytanie ' + c.key }], answer: { form: 'one', options: ['Ten dobry', 'Ten zły'], correct: 0 }, explain: [], fingerprint: c.key, varies: false, requires: [] })) as never[], [d]);
  const byGroup = useMemo(() => groupCards(cards), [cards]);
  useMemo(() => {
    /* seed: the first share of the towers known an hour ago */
    const ids = d.world.order.slice(0, Math.round(d.world.order.length * Number(q.get('seed') ?? 0.35)));
    const at = Date.now() - 3600_000;
    /* 2026-12-19 (evening): ?fade=<share>&ago=<days> — that share of the known towers (every 1/share-th) was answered `ago` days back (losing areas). */
    const fade = Number(q.get('fade') ?? 0), ago = Number(q.get('ago') ?? 6) * 86_400_000;
    let i = 0;
    const m = new Map(learner.answers);
    ids.forEach((id, n) => { const old = fade > 0 && n % Math.max(1, Math.round(1 / fade)) === 0; for (const key of d.world.places.get(id)!.cards) m.set('s' + i, { key, at: (old ? at - ago : at) + (i++), correctness: 1, via: 'rev' }); });
    learner.answers = m;
  }, [d]);
  const model = useWorldModel({ world: d.world, lines: d.lines, cards, map: d.data.map, settings: null, lang: 'pl', learner: learner as never, rules: RULES });
  const state = useMemo(() => { const lv: Record<string, number> = {}; if (model.state) for (const [id, tw] of model.state.towers) lv[id] = Math.min(2, tw.level); return stateOf(d.world, d.lines, fakeLearner({ knowness: {}, levels: lv }), { levels: 2, knownShare: 0.8 }); }, [model.state, d]);
  const play = { learner: learner as never, cardsByGroup: byGroup as never, onTrain: (tw: readonly string[]) => { (H.__h as { trained?: unknown }).trained = tw; } };
  useEffect(() => {
    Object.assign(H.__h, { map: mapRef, enter, exit, mode: () => full, d: { regions: d.data.map.regions.map((r) => ({ key: r.key, towers: r.towers.length, children: r.children.length })), nodes: [...d.data.map.nodes.values()].map((r) => ({ key: r.key, towers: r.towers, children: r.children })), towers: [...d.world.places.keys()] } });
  });
  const buttons = (id: string) => [{ key: 'learn', label: 'Ucz się', onClick: () => { (H.__h as { tapped?: string }).tapped = id; } }, { key: 'odkryj', label: 'Odkryj', line: true, onClick: () => undefined }];
  const mapView = createElement(MapView, {
    ref: mapRef, key: 'mv', model, play, data: d.data as never, world: d.world, lines: d.lines, state, t, nameOf: (id: string) => d.labels.get(id) ?? id,
    lineColour: lineColours(d.lines, 'light'), pillarWidth: 1, heightScale: 1, worldName: 'Chemia (syntetyczna)', buttons, canLearn: true, act, explore: null, goal: null, levels: 2,
    mapCheck: q.get('check') === '1', under: null,
    initial: { legend: false, ...(q.get('at') === null ? {} : { at: q.get('at') }), ...(q.get('shield') === null ? {} : { shields: [{ tower: q.get('shield'), events: ['right', 'wrong', 'right', 'right'] }] }) }, corner: full === null ? createElement(FullButtons, { enter, t }) : null,
    onLayer: (l: unknown) => { (H.__h as { layer?: unknown }).layer = l; }
  } as never);
  /* The host's structure (WorldLandscape.tsx): one wrapper in every mode, so the map is never remounted by a mode change. */
  const body = (
    <div className="cg-wm-body">
      <div className="cg-wm-main">
        <div className="cg-wm-controls" data-world-controls="">
          <div className="cg-wm-top">
            <div className="cg-wm-menuhost"><button type="button" className="cg-wm-menubtn" data-world-menu=""><span className="cg-wm-burger"><span /><span /><span /></span><span className="cg-wm-menunow">Wszystko</span></button></div>
          </div>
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
    if (w === 'hubs' || w === 'station') { const c = chemiaHubs({ look: w === 'station' ? 'station' : null }); return dataOf({ world: c.world, areas: [] as never, mapHints: c.mapHints } as never, { labs: c.labs, episodes: c.episodes, paths: c.paths }); }
    return dataOf(w === 'gospels' ? gospelsShaped() : NP === 86 ? chemiaShaped({ hints: q.get('hints') !== '0' }) : generated(NP));
  });
  useEffect(() => { document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light'; }, []);
  return createElement(Host, { d });
}

createRoot(document.getElementById('root')!).render(createElement(Catch, null, createElement(App)));
