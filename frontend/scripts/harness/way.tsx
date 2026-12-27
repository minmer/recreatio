/**
 * 2026-12-25 — THE HARNESS PAGE of `app-wm-ways-check.mjs`: the map (MapView) with a synthetic world (`wmFixtures.ts`, the
 * 86-tower chemistry world) and the guided way as WorldLandscape gives it — the strip (`NextView`, card) under the map, the picked
 * step on the map (`wayPick`), the saved ways (`useWays`: the house's list, the invitation) kept in a fake learner's places. Synthetic
 * data only, no network. Bundled by `buildPage` (harness/build.mjs); never shipped.
 *
 * Query: way=<tower> (a way runs to it at start; `deep`: the tower with the longest way), saved=<tower,…> (saved ways at start),
 * dark=1, light=day|light|dark, keep=1 (the fake learner's places survive a reload in this tab), seed=<share known>.
 * `window.__h`: the map's handle, the learner, `nav()`, `lead(tower)`, `planOf(tower)` (step keys), `ways()` (what is kept), `layer`,
 * `skipFirst(n)` (the running way with its first n steps skipped), `spotOfStep(key)` (where a step's tower stands on the screen).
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
import { MapView, type MapViewHandle, type MapWayPick } from '../../src/app/cogita/worldmap/regions/MapView';
import { NextView, StepSheet } from '../../src/app/cogita/worldmap/WorldWay';
import { stepName } from '../../src/app/cogita/worldmap/WorldPanels';
import { useWays } from '../../src/app/cogita/worldmap/useWays';
import { rgInputOf } from '../../src/app/cogita/worldmap/regions/rgBuild';
import { islandOf } from '../../src/app/cogita/worldmap/regions/rgIsland';
import { islandAnchors } from '../../src/app/cogita/worldmap/regions/rgView';
import { layersOf, routesInput } from '../../src/app/cogita/worldmap/regions/rgLayers';
import { lineColours } from '../../src/app/cogita/worldmap/wmColors';
import { readMapHints } from '../../src/app/cogita/worldmap/regions/rgHints';
import { storyLines } from '../../src/app/cogita/worldmap/regions/rgLenses';
import { chemiaHubs, chemiaShaped, fakeLearner, type ChemiaWorld } from '../../src/app/cogita/worldmap/wmFixtures';
import { readWorld } from '../../src/app/cogita/worldmap/wmGraph';
import { linesOf } from '../../src/app/cogita/worldmap/wmLines';
import { stateOf } from '../../src/app/cogita/worldmap/wmState';
import { worldTags } from '../../src/app/cogita/worldmap/wmTags';
import { routeFocus } from '../../src/app/cogita/worldmap/wmFocus';
import { followPlan, stepKey, withoutSkipped, type NavSession, type Timetable } from '../../src/app/cogita/worldmap/wmNav';
import { plan as planRoute, type PlanStep } from '../../src/app/cogita/worldmap/wmPlan';
import { navOfWay, readWays, stepThing, wayDiffers, wayOfNav, waysFlow, waysValue, wayUpTo, withWay, type SavedWay } from '../../src/app/cogita/worldmap/wmWays';

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

const q = new URLSearchParams(location.search);
try { if (q.get('light') !== null) localStorage.setItem('cg-wm-light', q.get('light')!); else localStorage.removeItem('cg-wm-light'); } catch { /* no storage */ }

function dataOf(chem: ChemiaWorld, things: { labs?: unknown; episodes?: unknown } = {}) {
  const input = chem.world;
  const world = readWorld(input);
  const lines = linesOf(world, input.flows);
  const layerInput = { hints: readMapHints(chem.mapHints), isTower: (id: string) => world.places.has(id), needs: (id: string) => world.places.get(id)?.needs ?? [], episodes: [], labs: [], lessons: [], ...things };
  const uni = routesInput(layerInput as never);
  const layers = layersOf(uni.input);
  const island = islandOf(world, lines, rgInputOf(world, () => undefined, layerInput.hints), islandAnchors(layers));
  const data = {
    island, map: island.map, hints: layerInput.hints, stories: storyLines(lines, world), layerInput, layers, episodeIns: new Map(),
    names: new Map([...layers.stories.map((x) => [x.id, { id: x.id, kind: 'story', name: x.name }] as const), ...layers.labs.map((x) => [x.id, { id: x.id, kind: 'lab', name: x.name }] as const)]),
    lessonIds: uni.lessonIds, leadBy: new Map(), sourceInput: layerInput, layerInput: uni.input, checkInput: { rawHints: undefined, areaTowers: () => undefined, label: (id: string) => id }, tags: worldTags(world)
  };
  return { world, lines, data, labels: new Map([...world.places.values()].map((p) => [p.id, p.label])) };
}

/** A learner as the map needs it, with places kept (`keepPosition`) as the real one keeps them (the younger place counts). */
class FakeLearner {
  answers = new Map<string, { key: string; at: number; correctness: number; via?: string; ms?: number }>();
  values: Record<string, number> = {};
  suspended = new Set<string>();
  positions = new Map<string, { flow: string; step: string; visited: string[]; at: number; ways?: unknown }>();
  listeners = new Set<() => void>();
  get progress() { return { answers: this.answers, values: this.values, suspended: this.suspended, positions: this.positions }; }
  subscribe(l: () => void) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  fire() { this.listeners.forEach((l) => l()); }
  marks() { return []; }
  holder = { kind: 'local' } as never;
  async keepRun() { /* the star of a round without a mistake: nothing to show here */ }
  get spacing() { return undefined as never; }
  record(card: { key: string }, correctness: number, extras: { via?: string; ms?: number } = {}) { const answer = { key: card.key, at: Date.now(), correctness, ...extras }; this.answers = new Map(this.answers).set('a' + this.answers.size, answer); this.fire(); return { answer, snapshot: null } as never; }
  async keepModelValues(c: Readonly<Record<string, number>>) { this.values = { ...this.values, ...c }; this.fire(); }
  async keepPosition(p: { flow: string; step: string; visited: string[]; at: number; ways?: unknown }) {
    const had = this.positions.get(p.flow);
    if (had === undefined || had.at <= p.at) { this.positions = new Map(this.positions).set(p.flow, p); this.fire(); }
  }
}
const learner = new FakeLearner();
const KEEP = 'wm-way-harness';
if (q.get('keep') === '1') {
  try { const was = JSON.parse(sessionStorage.getItem(KEEP) ?? 'null') as [string, never][] | null; if (was !== null) learner.positions = new Map(was); } catch { /* nothing kept */ }
  learner.subscribe(() => { sessionStorage.setItem(KEEP, JSON.stringify([...learner.positions])); });
}
const RULES = [{ pct: 75, attempts: 'any' as const }, { pct: 90, attempts: 'one' as const }];
const VIEW = 'harness';
const H = window as never as { __h: Record<string, unknown> };
H.__h = { learner };

function Host({ d }: { d: ReturnType<typeof dataOf> }) {
  const t = useT();
  const mapRef = useRef<MapViewHandle | null>(null);
  const cards = useMemo(() => [...d.world.cards.values()].map((c) => ({ question: c.key, direction: '', key: c.key, prompt: [{ text: 'Pytanie ' + c.key }], answer: { form: 'one', options: ['Ten dobry', 'Ten zły'], correct: 0 }, explain: [], fingerprint: c.key, varies: false, requires: [] })) as never[], [d]);
  const byGroup = useMemo(() => groupCards(cards), [cards]);
  useMemo(() => {
    const ids = d.world.order.slice(0, Math.round(d.world.order.length * Number(q.get('seed') ?? 0.35)));
    const at = Date.now() - 3600_000;
    let i = 0;
    const m = new Map(learner.answers);
    ids.forEach((id) => { for (const key of d.world.places.get(id)!.cards) m.set('s' + i, { key, at: at + (i++), correctness: 1, via: 'rev' }); });
    learner.answers = m;
  }, [d]);
  const [tick, setTick] = useState(0);
  useEffect(() => learner.subscribe(() => setTick((x) => x + 1)), []);
  const model = useWorldModel({ world: d.world, lines: d.lines, cards, map: d.data.map, settings: null, lang: 'pl', learner: learner as never, rules: RULES });
  const state = useMemo(() => { const lv: Record<string, number> = {}; if (model.state) for (const [id, tw] of model.state.towers) lv[id] = Math.min(2, tw.level); return stateOf(d.world, d.lines, fakeLearner({ knowness: {}, levels: lv }), { levels: 2, knownShare: 0.8 }); }, [model.state, d]);
  const colours = useMemo(() => lineColours(d.lines, q.get('dark') === '1' ? 'dark' : 'light'), [d]);
  const nameOf = (id: string) => (id === '~home' ? t('cogitaWorld.map.start') : d.labels.get(id) ?? d.lines.lines.get(id)?.name ?? id);
  const act = { travel() {}, learn() {}, review() {}, repeat() {}, run() {}, lead() {}, show() {} } as never;
  const panel = { state, t, canLearn: true, colours, nameOf, act };
  /* The deepest way (the tower whose plan has the most steps): the strip has something to scroll. */
  const deep = useMemo(() => {
    let best = '', n = -1;
    for (const id of d.world.order) { if (state.places.get(id)?.conquered === true) continue; const k = planRoute(state, id).steps.length; if (k > n) { n = k; best = id; } }
    return best;
  }, [d, state]);
  const want = q.get('way');
  const [nav, setNav] = useState<NavSession | null>(null);
  useEffect(() => { if (want !== null && nav === null) setNav({ target: want === 'deep' ? deep : want, choices: new Map() }); }, [deep]); // eslint-disable-line react-hooks/exhaustive-deps
  const navPlan = useMemo(() => (nav === null ? null : withoutSkipped(planRoute(state, nav.target, { choices: nav.choices }), nav.skipped)), [nav, state]);
  const ttRef = useRef<{ tt: Timetable | null; nav: NavSession | null }>({ tt: null, nav: null });
  const tt = useMemo((): Timetable | null => {
    if (navPlan === null) { ttRef.current = { tt: null, nav }; return null; }
    const next = followPlan(ttRef.current.tt, navPlan, ttRef.current.nav !== nav, new Set(nav?.skipped ?? []));
    ttRef.current = { tt: next, nav };
    return next;
  }, [navPlan, nav]);
  const wayRoute = useMemo(() => (navPlan === null ? null : [...routeFocus(navPlan, state, d.lines).remaining]), [navPlan, state, d]);
  /* The saved ways, kept as WorldLandscape keeps them (a place `ways:<view>`). */
  const waysKey = waysFlow(VIEW);
  const keptAt = learner.positions.get(waysKey);
  const kept = useMemo(() => readWays(keptAt?.ways), [keptAt, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const keep = (list: readonly SavedWay[]) => { void learner.keepPosition({ flow: waysKey, step: 'ways', visited: [], at: Math.max(Date.now(), (keptAt?.at ?? 0) + 1), ways: waysValue(list) }); };
  const seeded = useRef(false);
  useEffect(() => {
    const s = q.get('saved');
    if (seeded.current || s === null || deep === '') return;
    seeded.current = true;
    let list: SavedWay[] = [];
    s.split(',').filter((x) => x !== '').forEach((id, i) => { list = withWay(list, wayOfNav({ target: id === 'deep' ? deep : id, choices: new Map() }, Date.now() - 60_000 * (i + 2))); });
    keep(list);
  }, [deep]); // eslint-disable-line react-hooks/exhaustive-deps
  const [overview, setOverview] = useState(true);
  const [sheet, setSheet] = useState<PlanStep | null>(null);
  const [wayAsk, setWayAsk] = useState<{ key: string; n: number } | null>(null);
  const takeWay = (way: SavedWay) => {
    waysNow.touch(way.target);
    if (!(nav !== null && nav.target === way.target && !wayDiffers(way, nav))) setNav(navOfWay(way));
    setOverview(true);
  };
  const waysNow = useWays({
    kept, keep, state, lines: d.lines, refreshed: new Set(), ctx: panel, nav,
    open: (way, step) => { takeWay(way); setWayAsk(step === null ? null : { key: stepKey(step), n: Date.now() }); },
    start: (way, step) => { takeWay(way); setSheet(step); }
  });
  useEffect(() => {
    const had = nav === null ? undefined : kept.find((w) => w.target === nav.target);
    if (nav !== null && had !== undefined && wayDiffers(had, nav)) keep(withWay(kept, { ...wayOfNav(nav, Date.now()), saved: had.saved }));
  }, [nav]); // eslint-disable-line react-hooks/exhaustive-deps
  const [wayPicked, setWayPicked] = useState<PlanStep | null>(null);
  const wayPick = useMemo((): MapWayPick | null => {
    if (wayPicked === null || tt === null) return waysNow.preview;
    const th = stepThing(wayPicked, d.lines, (id) => state.places.get(id)?.conquered === true);
    return { key: `step:${stepKey(wayPicked)}`, route: wayUpTo(wayRoute ?? [], tt.upcoming, wayPicked, d.lines), place: th.place !== null && d.world.places.has(th.place) ? th.place : null, section: th.section, name: stepName(wayPicked, panel).chip };
  }, [wayPicked, tt, wayRoute, d, waysNow.preview]); // eslint-disable-line react-hooks/exhaustive-deps
  const under = tt === null ? null : overview ? (
    <div className="cg-wm-waycard" data-world-next-page="">
      <NextView tt={tt} ctx={panel} rules={RULES} just={new Set()} card onPicked={setWayPicked} pick={wayAsk} home={waysNow.home}
        onSkip={(s) => setNav((n) => (n === null ? n : { ...n, skipped: [...(n.skipped ?? []), stepKey(s)] }))} onRestore={() => undefined} order={null} skipped={new Set(nav?.skipped ?? [])}
        onGo={(s) => setSheet(s)} onMap={() => setOverview(false)} onEnd={() => { setNav(null); }} arrived={null}
        more={<details className="cg-wm-allparts" data-world-all-parts=""><summary title={t('cogitaWorld.map.fullPath')} aria-label={t('cogitaWorld.map.fullPath')}>≡</summary><p>…</p></details>} />
    </div>
  ) : null;
  useEffect(() => {
    Object.assign(H.__h, {
      map: mapRef, nav: () => (nav === null ? null : { target: nav.target, skipped: nav.skipped ?? [] }), deep, wayPick, picked: wayPicked === null ? null : stepKey(wayPicked),
      lead: (id: string) => { setNav({ target: id, choices: new Map() }); setOverview(true); },
      skipFirst: (n: number) => setNav((v) => (v === null || tt === null ? v : { ...v, skipped: tt.upcoming.slice(0, n).map(stepKey) })),
      planOf: (id: string) => planRoute(state, id).steps.map(stepKey), routeOf: (id: string) => planRoute(state, id).route, wayRoute, ways: () => kept.map((w) => ({ target: w.target, used: w.used, skipped: w.skipped })),
      tt: tt === null ? null : { upcoming: tt.upcoming.map(stepKey), target: tt.target }, sheet: sheet === null ? null : stepKey(sheet),
      spotOfStep: (key: string) => { const s = tt?.upcoming.find((u) => stepKey(u) === key); if (s === undefined) return null; const th = stepThing(s, d.lines, (id) => state.places.get(id)?.conquered === true); return th.place === null ? null : mapRef.current?.spot('place', th.place) ?? null; },
      names: Object.fromEntries([...d.world.places.keys()].map((id) => [id, nameOf(id)]))
    });
  });
  const mapView = createElement(MapView, {
    ref: mapRef, key: 'mv', model, play: { learner: learner as never, cardsByGroup: byGroup as never, onTrain: () => undefined }, data: d.data as never, world: d.world, lines: d.lines, state, t, nameOf,
    lineColour: colours, pillarWidth: 1, heightScale: 1, worldName: 'Chemia (syntetyczna)', buttons: () => [], canLearn: true, act, goal: null, levels: 2,
    mapCheck: false, under, initial: { legend: false }, wayRoute, wayPick, ways: waysNow.ways, wayStep: tt === null || tt.upcoming[0] === undefined ? null : stepThing(tt.upcoming[0], d.lines, (id) => state.places.get(id)?.conquered === true),
    onLayer: (l: unknown) => { (H.__h as { layer?: unknown }).layer = l; }
  } as never);
  return (
    <div className="cg-ls cg-wm-host">
      <div className="cg-wm-inline">
        <div className="cg-wm-body">
          <div className="cg-wm-main">
            <div className="cg-wm-controls" data-world-controls="" />
            <div className="cg-wm-mapwrap">
              {mapView}
              {sheet !== null && tt !== null && (
                <StepSheet step={sheet} n={1} all={tt.upcoming.length} ctx={panel} rules={RULES} onStart={() => setSheet(null)} onSkip={() => setSheet(null)} onClose={() => setSheet(null)} />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function App() {
  /* `?w=hubs`: a generated world with story lines (ways with story steps, `travel:`); else the chemistry-shaped one (towers only). */
  const [d] = useState(() => dataOf(q.get('w') === 'hubs' ? (() => { const hw = chemiaHubs(); return { world: hw.world, areas: [], mapHints: hw.mapHints }; })() : chemiaShaped({ hints: true }),
    q.get('w') === 'hubs' ? (() => { const hw = chemiaHubs(); return { labs: hw.labs, episodes: hw.episodes }; })() : {}));
  useEffect(() => { document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light'; }, []);
  return createElement(Host, { d });
}

createRoot(document.getElementById('root')!).render(createElement(Catch, null, createElement(App)));
