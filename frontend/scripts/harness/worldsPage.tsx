/* i18n-ignore-file — a test harness. */
/**
 * 2026-12-26 — THE HARNESS PAGE of `app-worlds-map-check.mjs` (documentation/COGITA-WORLDS.md, 4b): the real page "Worlds", the real panel of the
 * settings and the real page of a base (`CogitaHome`), over bases in memory. What other worlds say of themselves comes from
 * `window.__worlds` (`stubNear.ts`, `stubBeside.ts`), worked out by the check. No network, no real data.
 *
 * Query: page=group (the page "Worlds" of the first world, with a learner) · set (the panel of the settings, an author) · home (the whole
 * base by its address, `#/workspace/learn/<base>/…`, no learner; every world of the list can be entered) · lang=pl|en|de · dark=1.
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useEffect, useMemo, useReducer, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import { CogitaHome } from '../../src/app/cogita/CogitaHome';
import { memoryBase, MemoryStore } from '../../src/app/cogita/memoryBase';
import { cogitaPath, cogitaTrail, type CogitaPart } from '../../src/app/cogita/parts';
import { CogitaLibrary } from '../../src/app/cogita/store';
import { CogitaProvider, type CogitaCtx } from '../../src/app/cogita/ui';
import { GroupsSetting } from '../../src/app/cogita/worlds/GroupsSetting';
import { WorldsPage } from '../../src/app/cogita/worlds/WorldsPage';
import { setAppLang } from '../../src/app/core/i18n';
import { parsePath } from '../../src/app/routes';
import { PageHeader } from '../../src/app/ui/PageHeader';
import { basesOf, type HarnessWorld } from './stubNear';

window.addEventListener('error', (e) => console.error('thrown:', String((e.error as Error | null)?.stack ?? e.message).slice(0, 380)));

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

const q = new URLSearchParams(location.search);
const PAGE = q.get('page') ?? 'group';
const G = globalThis as never as { __worlds: (HarnessWorld & { doc?: unknown })[]; __stores: Map<string, MemoryStore>; __libs: Map<string, CogitaLibrary> };
setAppLang((q.get('lang') ?? 'pl') as never, false);
document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';
window.fetch = async () => new Response(JSON.stringify({ error: 'not here' }), { status: 404, headers: { 'Content-Type': 'application/json' } });

const person = { id: '7a3e0c1d-2b4f-4c5a-8d6e-000000000f01', kind: 'person', name: 'A', wrapPublicKey: 'AAAA' };
const me = { ring: { has: () => true, wrapPrivate: async () => { throw new Error('harness'); }, sign: async () => { throw new Error('harness'); }, areaKeys: new Map() }, roles: [person], person, names: new Map([[person.id, 'A']]) };
const who = { accountId: 'harness', loginId: 'harness', masterKeySealed: null };
const learner = { holder: { kind: 'role', role: person } };

/** One world's page around its context — as `CogitaHome` gives it. */
function Around({ world, writes, children }: { world: HarnessWorld; writes: boolean; children: ReactNode }) {
  const lib = G.__libs.get(world.libraryId)!;
  const [n, tick] = useReducer((x: number) => x + 1, 0);
  useEffect(() => lib.store.subscribe(tick), [lib]);
  const ctx = useMemo(() => ({ lib, name: world.name, writes, me, who, sources: [], keyIn: async () => undefined, keyOf: async () => undefined, href: (...tail: string[]) => cogitaPath(world.libraryId, ...tail) }) as unknown as CogitaCtx, [lib, world, writes, n]);
  return <CogitaProvider value={ctx}>{children}</CogitaProvider>;
}

function App() {
  const [hash, setHash] = useState(location.hash);
  const [rows, setRows] = useState<readonly never[]>([]);
  useEffect(() => { const on = () => setHash(location.hash); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  useEffect(() => { void basesOf().then((r) => setRows(r as never)); }, []);
  const tail = parsePath(hash).tail;
  const world = G.__worlds.find((w) => w.libraryId === tail[1]) ?? G.__worlds[0]!;
  const part: CogitaPart = tail[0] === 'knowledge' ? 'knowledge' : 'learn';
  const trail = cogitaTrail(tail.slice(2), part).tail;
  return (
    <div className="wk-root wk-app"><main className="wk-main" data-harness={PAGE} data-harness-world={world.libraryId}>
      <PageHeader title={world.name} />
      <Catch key={world.libraryId}>
        {PAGE === 'home' ? <CogitaHome me={me as never} who={who as never} library={{ libraryId: world.libraryId, areaId: world.areaId, kind: 'knowledge', epoch: 1, nameSealed: '', name: world.name, writes: false, entries: 1 } as never} store={G.__stores.get(world.libraryId)! as never} trail={tail.slice(2)} part={part} />
          : PAGE === 'set' ? <Around world={world} writes><div className="cg"><GroupsSetting libraries={rows} /></div></Around>
            : <Around world={world} writes={false}><div className="cg"><WorldsPage trail={trail.slice(1)} learner={learner as never} /></div></Around>}
      </Catch>
    </main></div>
  );
}

void (async () => {
  G.__stores = new Map();
  G.__libs = new Map();
  for (const w of G.__worlds) {
    if (w.hidden === true) continue;
    let store: MemoryStore;
    if (w.doc !== undefined && PAGE === 'home') {
      const made = await memoryBase(w.doc, { libraryId: w.libraryId, areaId: w.areaId });
      if ('error' in made) throw new Error(made.error);
      store = made.lib.store as MemoryStore;
    } else {
      store = new MemoryStore(w.libraryId, w.areaId);
      await store.saveAll([{ id: `${w.libraryId.slice(0, -4)}5e77`, kind: 'settings', data: w.settings as never }]);
    }
    G.__stores.set(w.libraryId, store);
    G.__libs.set(w.libraryId, new CogitaLibrary(store, PAGE === 'set'));
  }
  createRoot(document.getElementById('root')!).render(createElement(App));
  (globalThis as { __ready?: boolean }).__ready = true;
})();
