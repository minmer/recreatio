/* i18n-ignore-file — a test harness. */
/**
 * 2026-12-26 — THE HARNESS PAGE of `app-next-way-check.mjs` (documentation/COGITA-ORDER.md D3): a small world, from its first opening to the
 * review, on the real page of a knowledge base (`CogitaHome`: menu, world, stories, laboratories, reviews, progress). The world is the
 * synthetic `fixtures/world-story.json` (four towers, a path to each, a story, a laboratory) with two regions, a sentence of its own, the
 * recommended levels and one review plan, imported into memory by the app's own import. The learner is the real one, only nothing of it
 * leaves this page (no service, no keys): `load` and `flush` do nothing. No network, no real data.
 *
 * Query: lang=en|de|pl · dark=1 · gfx=simple · home=1 (the card alone, as the start page and a class's page show it). The address: `#/workspace/learn/<base>/…`.
 * `window.__way`: `base`, `ids` (lasting name → id), `learner()`, `later(hours)` (the clock of this page goes on), `know(tower…)`, `go(address)`.
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import doc from '../fixtures/world-story.json';
import { CogitaHome } from '../../src/app/cogita/CogitaHome';
import { holderOfMe } from '../../src/app/cogita/holders';
import { Learner } from '../../src/app/cogita/learn';
import { BaseNextStep } from '../../src/app/cogita/learnNext/BaseNextStep';
import { memoryBase } from '../../src/app/cogita/memoryBase';
import { cogitaTrail, type CogitaPart } from '../../src/app/cogita/parts';
import { REVISION_PRESETS } from '../../src/app/cogita/presets';
import { RECOMMENDED_LEVELS } from '../../src/app/cogita/worldmap/wmRuns';
import { WorldOnDevice } from '../../src/app/cogita/WorldOnDevice';
import { setAppLang } from '../../src/app/core/i18n';
import { parsePath, viewPath } from '../../src/app/routes';
import { PageHeader } from '../../src/app/ui/PageHeader';

window.addEventListener('error', (e) => console.error('thrown:', String((e.error as Error | null)?.stack ?? e.message).slice(0, 380)));

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

const q = new URLSearchParams(location.search);
const G = globalThis as never as Record<string, any>;
const LIB = '7a3e0c1d-2b4f-4c5a-8d6e-000000000e01';
const AREA = '7a3e0c1d-2b4f-4c5a-8d6e-000000000a01';
const PERSON = '7a3e0c1d-2b4f-4c5a-8d6e-000000000f01';
const LANG = (q.get('lang') ?? 'en') as 'pl' | 'en' | 'de';
setAppLang(LANG as never, false);
document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';

/* The clock of this page: `later` moves it on. */
const clock = Date.now.bind(Date);
let ahead = 0;
Date.now = () => clock() + ahead;

/* The learner of this page: real in everything it reckons, but nothing is fetched and nothing goes out. */
const P = Learner.prototype as never as Record<string, unknown>;
P.load = async function load(this: Learner) { G.__way.kept = this; };
P.flush = async () => undefined;

const area = { areaId: AREA, name: 'A class', currentEpoch: 1, heldEpochs: 1, publishedEpochs: 0, parentAreaId: null, publicLevel: 'none', seatLevel: 'none', myLevel: 'read', mayCertify: false, personal: false };
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
window.fetch = async (input: RequestInfo | URL) => {
  const url = String(input instanceof Request ? input.url : input);
  if (/\/workspace\/areas(\?|$)/.test(url)) return answer({ areas: [area] });
  if (/\/workspace\/cogita\/sessions/.test(url)) return answer({ sessions: [] });
  if (/\/workspace\/libraries/.test(url)) return answer({ libraries: [] });
  return answer({ error: 'not here' }, 404);
};

const SAYS = { en: 'What makes a lamp shine? Follow the charge around the circuit.', de: 'Was bringt eine Lampe zum Leuchten? Folge der Ladung durch den Stromkreis.', pl: 'Co sprawia, że lampa świeci? Idź za ładunkiem przez obwód.' }[LANG];
/* The path to "Voltage" gets a second slide: a path of one slide and one question has nothing left to do when it is left at its question. */
const second = { ref: '@wst/s/voltage-2', kinds: ['@wst/k/slide'], data: { tytul: 'A push, not a flow', tekst: 'Without a closed way the push stays, but nothing moves.', o_czym: ['@wst/t/voltage'] } };
const longer = (f: (typeof doc.flows)[number]) => f.ref !== '@wst/f/voltage' ? f : {
  ...f, graph: {
    nodes: [...f.graph.nodes.slice(0, 1), { id: 's2', type: 'show', config: { of: second.ref } }, ...f.graph.nodes.slice(1)],
    edges: [{ id: 'e1', from: 's1', out: 'next', to: 's2', in: 'in' }, { id: 'e1b', from: 's2', out: 'next', to: 'q1', in: 'in' }, ...f.graph.edges.slice(1)]
  }
};
/* The first task of the laboratory is a question here: how a bench is worked is checked elsewhere (`app-workspace-lab-check`). */
const wire = { ref: '@wst/q/ws-wire', kinds: ['question'], data: { form: 'one', prompt: 'Where does the missing wire go?', options: ['From the capacitor back to the battery', 'Into the air', 'Around the resistor'], correct: [0], about: ['@wst/t/capacitor'], group: 'wst/capacitor', scope: 'worksheet', owner: '@wst/lab' } };
const asked = { ...doc.worksheets[0], phases: doc.worksheets[0]!.phases.map((p) => ({ ...p, tasks: p.tasks.map((k) => (k.final === '@wst/q/ws-circuit' ? { ...k, final: wire.ref } : k)) })) };
const world = {
  ...doc,
  entities: [...doc.entities, second, wire],
  flows: doc.flows.map(longer),
  worksheets: [asked],
  settings: [{
    ...doc.settings[0], language: 'en', levelsSetup: RECOMMENDED_LEVELS, description: SAYS,
    mapHints: { regions: [
      { name: 'The moving charge', question: 'What moves in a wire?', towers: ['@wst/t/voltage', '@wst/t/current'] },
      { name: 'Holding and storing', towers: ['@wst/t/resistor', '@wst/t/capacitor'] }
    ], at: [{ of: '@wst/ep', tower: '@wst/t/resistor' }, { of: '@wst/lab', tower: '@wst/t/capacitor' }] }
  }]
};
const person = { id: PERSON, kind: 'person', name: 'A', wrapPublicKey: 'AAAA' };
const me = { ring: { has: () => true, wrapPrivate: async () => { throw new Error('harness'); }, sign: async () => { throw new Error('harness'); }, areaKeys: new Map() }, roles: [person], person, names: new Map([[PERSON, 'A']]) };
const who = { accountId: 'harness', loginId: 'harness', masterKeySealed: null };

G.__wayLearner = () => { G.__way.kept ??= new Learner(LIB, holderOfMe(me as never), null); return G.__way.kept; };
G.__way = {
  base: LIB, ids: {}, kept: null, learner: () => G.__way.kept,
  later: (hours: number) => { ahead += hours * 3_600_000; },
  /** Every question of these towers answered rightly (lasting names): for a picture of a later moment without the way there. */
  know: async (...towers: string[]) => {
    const { cards } = await G.__way.lib.cards('learn');
    const about = new Set(towers.map((r) => G.__way.ids[r]));
    for (const c of cards) { const q = G.__way.lib.store.get(c.question); if (q !== undefined && (q.data.about as string[] | undefined)?.some((id) => about.has(id))) G.__way.kept.record(c, 1); }
  },
  go: (address: string) => { const next = cogitaTrail(address === '' ? [] : address.split('/'), 'learn'); location.hash = viewPath(next.part, LIB, ...next.tail); }
};

function App() {
  const [base, setBase] = useState<{ readonly store: unknown; readonly name: string } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const on = () => setHash(location.hash); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  useEffect(() => {
    void (async () => {
      const b = await memoryBase(world, { libraryId: LIB, areaId: AREA });
      if ('error' in b) { setFailed(b.error); return; }
      await b.writer.saveDoc('revision', { ...REVISION_PRESETS[0]!.make(), name: 'Everything, mixed' });
      for (const e of b.lib.store.all()) { const r = e.data._ref; if (typeof r === 'string' && r !== '') G.__way.ids[`@${r}`] = e.id; }
      G.__way.warnings = b.warnings;
      G.__way.lib = b.lib;
      if (location.hash === '') G.__way.go('swiat');
      setBase({ store: b.lib.store, name: 'The electric circuit' });
    })().catch((e: unknown) => setFailed(String((e as Error)?.stack ?? e)));
  }, []);
  if (failed !== null) return <pre id="err">{failed}</pre>;
  if (base === null) return <p data-way-loading="">…</p>;
  if (q.get('home') === '1') return (
    <div className="wk-root wk-plain"><main className="wk-main" data-harness="next-way"><section className="wk-box">
      <BaseNextStep me={me as never} libraryId={LIB} name={base.name} title={base.name} />
    </section></main></div>
  );
  const tail = parsePath(hash).tail;
  const part: CogitaPart = tail[0] === 'knowledge' ? 'knowledge' : 'learn';
  const library = { libraryId: LIB, areaId: AREA, kind: 'knowledge', epoch: 1, nameSealed: '', name: base.name, writes: false, entries: 24 };
  return (
    <div className="wk-root wk-plain"><main className="wk-main" data-harness="next-way">
      <PageHeader title={base.name} actions={<WorldOnDevice who={who as never} me={me as never} base={library as never} />} />
      <CogitaHome me={me as never} who={who as never} library={library as never} store={base.store as never} trail={tail.slice(2)} part={part} />
    </main></div>
  );
}

createRoot(document.getElementById('root')!).render(createElement(Catch, null, createElement(App)));
