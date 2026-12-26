/* i18n-ignore-file — a test harness. */
/**
 * 2026-12-26 — THE HARNESS PAGE of `app-worlds-cut-page-check.mjs` (documentation/COGITA-WORLDS.md, 4d): the page "Divide or put together" over a
 * made-up world in memory. The plan, the preview and the trial are the real ones, with a real learner; the learning service is this page; what
 * would be sent to the service (`run.ts` carryOut) only takes its steps here (`stubCutRun.ts`).
 *
 * Query: page=cut|setting · who=author|reader · stop=1 (it stops on the way) · dark=1 · lang=pl|en|de.
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import { newWrapPair, toBase64Url } from '../../src/app/core/crypto';
import { setAppLang } from '../../src/app/core/i18n';
import { Learner, type Holder } from '../../src/app/cogita/learn';
import { memoryBase, MemoryStore } from '../../src/app/cogita/memoryBase';
import type { CogitaLibrary } from '../../src/app/cogita/store';
import { CogitaProvider } from '../../src/app/cogita/ui';
import { heightMapOf } from '../../src/app/cogita/worlds/heightMap';
import { CutSetting } from '../../src/app/cogita/worlds/cut/CutSetting';
import { CutWorld } from '../../src/app/cogita/worlds/cut/CutWorld';
import { GroupsSetting } from '../../src/app/cogita/worlds/GroupsSetting';

window.addEventListener('error', (e) => console.error('thrown:', String((e.error as Error | null)?.stack ?? e.message).slice(0, 380)));
class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

interface World { readonly libraryId: string; readonly areaId: string; readonly name: string; readonly open: boolean; readonly doc: unknown; settings: Record<string, unknown>; map: unknown; writes?: boolean; won: number }
interface Row { batchId: string; libraryId: string; areaId: string; kind: string; keyForHolder: string; createdAt: string }
const q = new URLSearchParams(location.search);
const G = globalThis as never as { __worlds: World[]; __stores: Map<string, MemoryStore>; __libs: Map<string, CogitaLibrary>; __rows: Row[]; __ready?: boolean };
setAppLang((q.get('lang') ?? 'de') as never, false);
document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';

G.__rows = [];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
let last = 0;
const stamp = () => { last = Math.max(last + 1, Date.now()); return new Date(last).toISOString(); };
window.fetch = async (input, init = {}) => {
  const url = new URL(String(input), 'http://harness.test'), path = url.pathname;
  if (path === '/workspace/learn/features') return json({ run: true });
  if (path !== '/workspace/learn/batches') return json({ error: 'not here' }, 404);
  if ((init.method ?? 'GET') === 'POST') {
    const { batches } = JSON.parse(String(init.body)) as { batches: Row[] };
    for (const b of batches) G.__rows.push({ ...b, createdAt: stamp() });
    return json({ stored: batches.map((b) => b.batchId) });
  }
  const kinds = url.searchParams.get('kinds')?.split(','), since = url.searchParams.get('since');
  const rows = G.__rows.filter((r) => r.libraryId === url.searchParams.get('libraryId') && (kinds === undefined || kinds.includes(r.kind)) && (since === null || Date.parse(r.createdAt) >= Date.parse(since) - 2000));
  return json({ now: stamp(), forArea: false, more: false, next: null, batches: rows.map(({ keyForHolder, ...r }) => ({ ...r, holderSeatId: null, key: keyForHolder, areaEpoch: null })) });
};

void (async () => {
  const pair = await newWrapPair();
  const person = { id: '7a3e0c1d-2b4f-4c5a-8d6e-000000000f01', kind: 'person', name: 'A', wrapPublicKey: toBase64Url(pair.publicKey) };
  const me = { ring: { has: () => true, wrapPrivate: async () => pair.privateKey, sign: async () => { throw new Error('harness'); }, areaKeys: new Map() }, roles: [person], person, names: new Map([[person.id, 'A']]) };
  const holder: Holder = { kind: 'role', roleId: person.id, wrapPublicKey: pair.publicKey, wrapPrivate: async () => pair.privateKey };
  G.__stores = new Map();
  G.__libs = new Map();
  for (const w of G.__worlds) {
    const made = await memoryBase(w.doc, { libraryId: w.libraryId, areaId: w.areaId });
    if ('error' in made) throw new Error(made.error);
    const lib = made.writer;
    G.__stores.set(w.libraryId, lib.store as MemoryStore);
    G.__libs.set(w.libraryId, lib);
    w.settings = lib.settingsEntry()?.data ?? {};
    w.map = await heightMapOf(lib);
    const one = new Learner(w.libraryId, holder, { areaId: w.areaId, intake: null });
    await one.load();
    const first = new Set(lib.entities().filter((e) => !e.kinds.includes('question')).slice(0, w.won).map((e) => e.id));
    for (const c of (await lib.cards('learn')).cards) if ((lib.entity(c.question)?.data.about as string[] | undefined)?.some((id) => first.has(id))) one.record(c, 1, {}, Date.now() - 3_600_000);
    await one.flush();
  }
  const here = G.__worlds[0]!, lib = G.__libs.get(here.libraryId)!;
  const ctx = {
    lib, name: here.name, writes: q.get('who') !== 'reader', me, who: null, keyOf: async () => undefined, keyIn: async () => undefined,
    href: (...tail: string[]) => `#/workspace/knowledge/${here.libraryId}/${tail.join('/')}`
  };
  createRoot(document.getElementById('root')!).render(
    <div className="wk-root wk-app"><main className="wk-main">
      <Catch><CogitaProvider value={ctx as never}>{q.get('page') === 'setting' ? <div className="cg cg-setup"><GroupsSetting libraries={[]} /><CutSetting /></div> : <CutWorld />}</CogitaProvider></Catch>
    </main></div>
  );
  G.__ready = true;
})().catch((e: unknown) => { console.error('harness:', String((e as Error).stack ?? e)); });
