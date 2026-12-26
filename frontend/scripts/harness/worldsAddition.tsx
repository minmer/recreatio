/* i18n-ignore-file — a test harness. */
/**
 * 2026-12-26 — THE HARNESS PAGE of `app-worlds-addition-check.mjs` (documentation/COGITA-WORLDS.md, 4a): the real page of a base (`CogitaHome`,
 * with a real learner) over two worlds in memory, a home and its addition. The learning service is this page (`window.__rows`: sealed batches,
 * as the real one holds them). Somebody who cannot read the addition does not have it here either: it is made, and thrown away.
 *
 * Query: who=both|home|author · undone=1 (no addition yet) · closed=1 (the home is not open to everybody) · lang=pl|en|de · dark=1. The address says which base: `#/workspace/<learn|knowledge>/<base>/…`.
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import { CogitaHome } from '../../src/app/cogita/CogitaHome';
import { Learner, type Holder } from '../../src/app/cogita/learn';
import { memoryBase, MemoryStore } from '../../src/app/cogita/memoryBase';
import type { CogitaPart } from '../../src/app/cogita/parts';
import { CogitaLibrary } from '../../src/app/cogita/store';
import { saveHome } from '../../src/app/cogita/worlds/home';
import { heightMapOf } from '../../src/app/cogita/worlds/heightMap';
import { loadSources } from '../../src/app/cogita/sources';
import { newWrapPair, toBase64Url } from '../../src/app/core/crypto';
import { setAppLang } from '../../src/app/core/i18n';
import { parsePath } from '../../src/app/routes';
import { PageHeader } from '../../src/app/ui/PageHeader';

window.addEventListener('error', (e) => console.error('thrown:', String((e.error as Error | null)?.stack ?? e.message).slice(0, 380)));

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

interface World { readonly libraryId: string; readonly areaId: string; readonly name: string; open: boolean; readonly doc: unknown; settings: Record<string, unknown>; map: unknown; hidden?: boolean; writes?: boolean; adds?: string; won: number }
interface Row { batchId: string; libraryId: string; areaId: string; holderRoleId: string; kind: string; sealed: string; keyForHolder: string; createdAt: string }
const q = new URLSearchParams(location.search);
const WHO = q.get('who') ?? 'both';
const G = globalThis as never as { __worlds: World[]; __stores: Map<string, MemoryStore>; __rows: Row[]; __ready?: boolean };
setAppLang((q.get('lang') ?? 'pl') as never, false);
document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';

/* -- The service: the learner's own sealed batches, nothing else --------------------------------------------------------------- */

const LATEST = new Set(['position', 'values', 'suspend']);
G.__rows = [];
let last = 0;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const stamp = () => { last = Math.max(last + 1, Date.now()); return new Date(last).toISOString(); };
window.fetch = async (input, init = {}) => {
  const url = new URL(String(input), 'http://harness.test'), path = url.pathname;
  if (path === '/workspace/learn/features') return json({ run: true });
  if (path.startsWith('/workspace/learn/due')) return json({ ok: true });
  if (path !== '/workspace/learn/batches') return json({ error: 'not here' }, 404);
  if ((init.method ?? 'GET') === 'POST') {
    const { batches } = JSON.parse(String(init.body)) as { batches: Row[] };
    for (const b of batches) {
      if (LATEST.has(b.kind)) G.__rows = G.__rows.filter((r) => !(r.libraryId === b.libraryId && r.areaId === b.areaId && r.kind === b.kind));
      G.__rows.push({ ...b, createdAt: stamp() });
    }
    return json({ stored: batches.map((b) => b.batchId) });
  }
  const kinds = url.searchParams.get('kinds')?.split(','), since = url.searchParams.get('since');
  const rows = G.__rows.filter((r) => r.libraryId === url.searchParams.get('libraryId') && (kinds === undefined || kinds.includes(r.kind)) && (since === null || Date.parse(r.createdAt) >= Date.parse(since) - 2000));
  return json({ now: stamp(), forArea: false, more: false, next: null, batches: rows.map(({ keyForHolder, ...r }) => ({ ...r, holderSeatId: null, key: keyForHolder, areaEpoch: null })) });
};

function App({ me }: { me: unknown }) {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const on = () => setHash(location.hash); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  const tail = parsePath(hash).tail;
  const world = G.__worlds.find((w) => w.libraryId === tail[1] && w.hidden !== true);
  if (world === undefined) return <p id="nowhere">–</p>;
  const part: CogitaPart = tail[0] === 'knowledge' ? 'knowledge' : 'learn';
  return (
    <div className="wk-root wk-app"><main className="wk-main" data-harness-world={world.libraryId}>
      <PageHeader title={world.name} />
      <Catch key={world.libraryId}>
        <CogitaHome me={me as never} who={{ accountId: 'harness', loginId: 'harness', masterKeySealed: null } as never} store={G.__stores.get(world.libraryId)! as never} trail={tail.slice(2)} part={part}
          library={{ libraryId: world.libraryId, areaId: world.areaId, kind: 'knowledge', epoch: 1, nameSealed: '', name: world.name, writes: world.writes === true, entries: 1 } as never} />
      </Catch>
    </main></div>
  );
}

void (async () => {
  const pair = await newWrapPair();
  const person = { id: '7a3e0c1d-2b4f-4c5a-8d6e-000000000f01', kind: 'person', name: 'A', wrapPublicKey: toBase64Url(pair.publicKey) };
  const me = { ring: { has: () => true, wrapPrivate: async () => pair.privateKey, sign: async () => { throw new Error('harness'); }, areaKeys: new Map() }, roles: [person], person, names: new Map([[person.id, 'A']]) };
  const holder: Holder = { kind: 'role', roleId: person.id, wrapPublicKey: pair.publicKey, wrapPrivate: async () => pair.privateKey };
  G.__stores = new Map();
  const libs: CogitaLibrary[] = [];
  for (const w of G.__worlds) {
    const made = await memoryBase(w.doc, { libraryId: w.libraryId, areaId: w.areaId });
    if ('error' in made) throw new Error(made.error);
    G.__stores.set(w.libraryId, made.lib.store as MemoryStore);
    if (w.adds !== undefined && q.get('undone') !== '1') { const to = G.__worlds.find((x) => x.libraryId === w.adds)!; await saveHome(made.lib, { libraryId: to.libraryId, name: to.name, handle: 'home' }); }
    w.settings = made.lib.settingsEntry()?.data ?? {};
    w.writes = WHO === 'author';
    if (q.get('closed') === '1') w.open = false;
    libs.push(made.lib);
  }
  for (const [i, w] of G.__worlds.entries()) {
    const lib = libs[i]!;
    lib.setSources((await loadSources(lib, async (ref) => G.__stores.get(ref.id) ?? null)).loaded);
    w.map = await heightMapOf(lib);
    /* What this person learned so far, each world by itself. */
    if (w.won === 0) continue;
    const one = new Learner(w.libraryId, holder, { areaId: w.areaId, intake: null });
    await one.load();
    const first = new Set(lib.entities().filter((e) => !e.kinds.includes('question')).slice(0, w.won).map((e) => e.id));
    for (const c of (await lib.cards('learn')).cards) if ((lib.entity(c.question)?.data.about as string[] | undefined)?.some((id) => first.has(id))) one.record(c, 1, {}, Date.now() - 3_600_000);
    await one.flush();
  }
  /* Who cannot read the addition has neither the base nor a word of it. */
  if (WHO === 'home') for (const w of G.__worlds) if (w.adds !== undefined) { w.hidden = true; G.__stores.delete(w.libraryId); }
  createRoot(document.getElementById('root')!).render(createElement(App, { me }));
  G.__ready = true;
})().catch((e: unknown) => { console.error('harness:', String((e as Error).stack ?? e)); });
