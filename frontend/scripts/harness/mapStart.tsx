/**
 * 2026-12-25 — THE HARNESS PAGE of `app-map-start-check.mjs` (the owner: a world map in a page module starts on a tap; only the page
 * "one module, the whole page" opens it at once). The REAL page renderers (`PageParts` grid, `PageSlides`, `PageWhole`) with the REAL
 * page modules Widok (`view`) and Krajobraz wiedzy (`cogita-landscape`) from the registry, over a real `CogitaLibrary` on an in-memory
 * store; the world comes from `wmFixtures` (the bundler answers `./wmInput` of `mapCore.ts` with it, as in the loading harness). The
 * page's base, learner and rewards are stubbed by the bundler (`usePageBase` → this store, no learner, no rewards) — no network.
 *
 * Two kinds are stood in (`standIn`), because their real views need the service: `cogita-class` renders exactly what `ClassPage.tsx`
 * renders around its map (`MapStartsFull` + `ViewView`), `cogita-choose` what `chooseViews.tsx` renders once a world was chosen
 * (`MapStart` 'open' + `MapFullLeave` + `ViewView`), behind one button.
 *
 * Query: mode=grid|slides|whole · kind=view|landscape|class|choose (whole: the one module; grid/slides: that kind, view = a block and a
 * tall Widok) · dark=1. `window.__ms`: the frames log (`inModule` = a frame with the running map inside a module), `left` (choose).
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import '../../src/app/cogita/worldmap/play/challenge.css';
import '../../src/app/cogita/worldmap/worldmap.css';
import { CogitaLibrary } from '../../src/app/cogita/store';
import type { CogitaCtx } from '../../src/app/cogita/ui';
import { gospelsShaped } from '../../src/app/cogita/worldmap/wmFixtures';
import { readWorld } from '../../src/app/cogita/worldmap/wmGraph';
import { MapIsPage } from '../../src/app/pages/mapStart';
import { MapFullLeave, MapStartsFull } from '../../src/app/cogita/worldmap/mapCore';
import { MapStart } from '../../src/app/pages/mapStart';
import { definePart, partSize, type PartContext } from '../../src/app/pages/part';
import { fullWidth } from '../../src/app/pages/layout';
import type { DraftPart } from '../../src/app/pages/page';
import { PageParts } from '../../src/app/pages/PageParts';
import { PageWhole } from '../../src/app/pages/PageWhole';
import { PageSlides } from '../../src/app/pages/slides/PageSlides';
import { NO_LOOK } from '../../src/app/pages/slides/slideLook';
import { standIn } from '../../src/app/pages/parts/registry';
import { ViewView } from '../../src/app/pages/parts/viewViews';

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

const q = new URLSearchParams(location.search);
const MODE = q.get('mode') ?? 'grid';
const KIND = q.get('kind') ?? 'view';
const LIB = 'harn0000-0000-4000-8000-0000000000aa';
const H = window as never as { __ms: Record<string, unknown> };
H.__ms = {};
document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';

/* -- The synthetic world, the store, the base as a page opens it --------------------------------------------------------------- */
const INPUT = gospelsShaped().world;
(globalThis as { __wmInput?: unknown }).__wmInput = INPUT;
const WORLD = readWorld(INPUT);
const CARDS = [...WORLD.cards.keys()].map((key) => ({ question: key, direction: '', key, entity: key, about: WORLD.cards.get(key)?.about ?? [], prompt: [{ text: `Pytanie ${key}` }], answer: { form: 'one', options: ['Dobra odpowiedź', 'Zła odpowiedź'], correct: 0 }, explain: [], fingerprint: key, varies: false, requires: [] })) as never[];
H.__ms.places = WORLD.places.size;
const ENTRIES = [
  { id: 'v-world', kind: 'view', data: { name: 'Świat Ewangelii', landscape: { style: 'world' } } },
  ...Array.from({ length: 12 }, (_, i) => ({ id: `e${i}`, kind: 'entity', data: { _kinds: ['x'] } }))
];
const memStore = {
  libraryId: LIB, areaId: 'harn-area', revision: 2, loaded: true, partial: false, opening: null,
  map: new Map(ENTRIES.map((e) => [e.id, e] as const)),
  all() { return [...this.map.values()]; },
  get(id: string) { return this.map.get(id); }, own(id: string) { return this.map.get(id); },
  byKey() { return undefined; }, ownByKey() { return undefined; },
  subscribe() { return () => undefined; }, onOpening() { return () => undefined; },
  async sync() { /* loaded already */ }
};
const lib = new CogitaLibrary(memStore as never, false);
/* The questions as the page's cards (the fixture's), at once. */
(lib as unknown as { cards: () => Promise<unknown> }).cards = () => Promise.resolve({ cards: CARDS });
(lib as unknown as { cardsReady: () => unknown }).cardsReady = () => CARDS;
const ctx = { lib, name: 'Świat syntetyczny', writes: false, me: null, who: null, keyIn: async () => undefined, keyOf: async () => undefined, sources: [], href: (...tail: string[]) => `#/h/${tail.join('/')}` } as unknown as CogitaCtx;
(globalThis as { __pageBase?: unknown }).__pageBase = { lib, ctx };

/* -- The two stood-in kinds (their real views need the service) ----------------------------------------------------------------- */
const WHOLE_SIZE = partSize({ colSpan: 6, rowSpan: 5 });
const viewConfig = { title: '', library: LIB, view: 'v-world', mode: 'krajobraz', answers: '', rewards: '', switching: false };
/** What `ClassPage.tsx` renders around the class's map: the header, then `MapStartsFull` + `ViewView` (whole). */
function ClassLike({ ctx: part }: { config: Record<string, string>; ctx: PartContext }) {
  return (
    <section className="pb-class" data-part-class="harness">
      <div className="cl-learn" data-class-learn="">
        <header className="cl-learn-head"><h1 className="wk-h1" data-class-title="">Klasa 3b</h1></header>
        <MapIsPage.Provider value={false}>
          <MapStartsFull.Provider value>
            <ViewView config={viewConfig} ctx={{ moduleId: `class-${part.moduleId}`, size: WHOLE_SIZE, whole: true }} />
          </MapStartsFull.Provider>
        </MapIsPage.Provider>
      </div>
    </section>
  );
}
/** What `chooseViews.tsx` renders once the learner chose a world: `MapStart` 'open' + `MapFullLeave` + `ViewView`, behind one button. */
function ChooseLike({ ctx: part }: { config: Record<string, string>; ctx: PartContext }) {
  const [chosen, setChosen] = useState(false);
  const leave = () => { H.__ms.left = ((H.__ms.left as number | undefined) ?? 0) + 1; setChosen(false); };
  return (
    <>
      <h2 className="wk-card-title">Wybór nauki</h2>
      <button type="button" className="wk-btn" onClick={() => setChosen(true)} data-harness-choose="">▶ Świat Ewangelii</button>
      {chosen && (
        <MapStart.Provider value="open">
          <MapFullLeave.Provider value={leave}>
            <div className="cg-choose-world" data-choose-world="v-world">
              <ViewView config={viewConfig} ctx={{ moduleId: `${part.moduleId}-world`, size: WHOLE_SIZE, whole: true }} />
            </div>
          </MapFullLeave.Provider>
        </MapStart.Provider>
      )}
    </>
  );
}
const stand = (kind: string, View: (p: { config: Record<string, string>; ctx: PartContext }) => ReactNode) => standIn(kind, definePart<Record<string, string>>({
  kind, label: kind, use: kind, box: { colSpan: 6, rowSpan: 5 }, fields: [], read: (raw) => raw as Record<string, string>, hasContent: () => true,
  View: View as never, shows: () => '', example: {}
}));
stand('cogita-class', ClassLike);
stand('cogita-choose', ChooseLike);

/* -- The page ---------------------------------------------------------------------------------------------------------------------- */
const partOfKind = (kind: string, id: string, row: number, rowSpan: number): DraftPart => ({
  id, moduleId: null, layout: fullWidth(row, rowSpan),
  kind: kind === 'view' ? 'view' : kind === 'landscape' ? 'cogita-landscape' : kind === 'class' ? 'cogita-class' : 'cogita-choose',
  config: kind === 'view' ? { title: 'Mapa świata', library: LIB, view: 'v-world', mode: 'krajobraz' }
    : kind === 'landscape' ? { title: 'Krajobraz wiedzy', library: LIB, view: 'v-world', hide: 'spacing' } : {}
});
const parts: DraftPart[] = MODE === 'whole' ? [partOfKind(KIND, 'p1', 1, 5)]
  : KIND === 'view' ? [{ id: 'p0', moduleId: null, kind: 'text', layout: fullWidth(1, 1), config: { title: 'Strona z mapą', body: 'Tekst nad mapą.' } }, partOfKind('view', 'p1', 2, 3), partOfKind('view', 'p2', 5, 5)]
  : [partOfKind(KIND, 'p1', 1, 5)];
H.__ms.parts = parts.map((p) => `${p.id}:${p.kind}`);

/* Every frame: is a running map (its host) inside a module of the page? (`inModule` counts such frames.) */
const frames = { n: 0, inModule: 0, onStage: 0 };
H.__ms.frames = frames;
const look = () => {
  frames.n += 1;
  if (document.querySelector('article .cg-wm-host, .wk-page-whole .cg-wm-host, .wk-deck-card .cg-wm-host') !== null) frames.inModule += 1;
  if (document.querySelector('.wk-stage-layer .cg-wm-host') !== null) frames.onStage += 1;
  requestAnimationFrame(look);
};
requestAnimationFrame(look);

function App() {
  return (
    <div className="wk-page" data-harness={MODE}>
      <header data-app-head="" className="wk-harness-head">REcreatio · harness</header>
      {MODE === 'whole' ? <PageWhole parts={parts} />
        : MODE === 'slides' ? <PageSlides parts={parts} look={NO_LOOK} title="Strona z mapą" lead={null} />
        : <div className="wk-page-grid-wrap"><PageParts parts={parts} /></div>}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(createElement(Catch, null, createElement(App)));
