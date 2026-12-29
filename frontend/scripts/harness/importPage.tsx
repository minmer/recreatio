/* i18n-ignore-file — a test harness. */
/**
 * 2026-12-26 — THE HARNESS PAGE of `app-import-page-check.mjs` (documentation/COGITA-ORDER.md C): the real page of a knowledge base
 * (`CogitaHome`, the address `…/json`) over a base in memory (`MemoryStore`): a made-up world of any size (`fixtures/import-world.mjs`).
 * The page is used as an owner uses it: a file is put into its file field, the choices are made with clicks. No service, no real data.
 *
 * Query: towers=<n> · extra=1 (a picture without a file, a remark nobody answered, a link into another world: what "Still to connect" shows)
 * · lang=pl|en|de · dark=1 · reads=1 (somebody who may only read) · limit=<n> (so many entries more fit into the base). `window.__import`:
 *   file(name, text)   puts a file into the field           saves / revision   what was written, and the state of the base
 *   asked              every request (method and address)     ready              the base stands
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import { CogitaHome } from '../../src/app/cogita/CogitaHome';
import { applyImport, planImport } from '../../src/app/cogita/json';
import { MemoryStore } from '../../src/app/cogita/memoryBase';
import { CogitaLibrary } from '../../src/app/cogita/store';
import type { CogitaPart } from '../../src/app/cogita/parts';
import { setAppLang } from '../../src/app/core/i18n';
import { parsePath } from '../../src/app/routes';
import { importWorld } from '../fixtures/import-world.mjs';

window.addEventListener('error', (e) => console.error('thrown:', String((e.error as Error | null)?.stack ?? e.message).slice(0, 380)));

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

const q = new URLSearchParams(location.search);
const G = globalThis as never as Record<string, any>;
const LIB = '7a3e0c1d-2b4f-4c5a-8d6e-000000000c01';
const AREA = '7a3e0c1d-2b4f-4c5a-8d6e-000000000a01';
const PERSON = '7a3e0c1d-2b4f-4c5a-8d6e-000000000f01';
const LANG = (q.get('lang') ?? 'en') as 'pl' | 'en' | 'de';
setAppLang(LANG as never, false);
document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';
const writes = q.get('reads') !== '1';

/* -- The service: one area, nothing else ------------------------------------------------------------------------------ */
const area = { areaId: AREA, name: 'School', currentEpoch: 1, heldEpochs: 1, publishedEpochs: 0, parentAreaId: null, publicLevel: 'none', seatLevel: 'none', myLevel: writes ? 'write' : 'read', mayCertify: false, personal: false };
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const asked: string[] = [];
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  asked.push(`${(init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()} ${url}`);
  if (/\/workspace\/areas(\?|$)/.test(url)) return answer({ areas: [area] });
  if (/\/workspace\/cogita\/sessions/.test(url)) return answer({ sessions: [] });
  if (/\/workspace\/libraries/.test(url)) return answer({ libraries: [] });
  return answer({ error: 'not here' }, 404);
};

/* -- The base in memory -------------------------------------------------------------------------------------------------- */
const store = new MemoryStore(LIB, AREA);
const saves: string[] = [];
let filled = 0;
store.entryRoom = async () => ({ entries: store.all().length, max: q.has('limit') ? filled + Number(q.get('limit')) : 200000, maxItems: 20000 });
const saveAll = store.saveAll.bind(store);
store.saveAll = async (inputs, progress, remove = []) => { saves.push(`${inputs.length} saved, ${remove.length} removed`); return saveAll(inputs, progress, remove); };

const MEDIA = [{ ref: '@demo/m/1', name: 'The sea at night', type: 'image', package: 'media/sea.jpg' }];

async function fill(): Promise<void> {
  const writer = new CogitaLibrary(store, true);
  const doc = importWorld(Number(q.get('towers') ?? '24'), q.get('extra') === '1' ? { media: MEDIA } : {});
  const plan = planImport(writer, doc);
  if ('error' in plan) throw new Error(plan.error);
  await applyImport(writer, plan, () => undefined);
  if (q.get('extra') === '1') {
    const first = writer.byImportRef('demo/t/3', 'entity');
    await store.save({ kind: 'feedback', data: { target: { kind: 'entry', entity: first?.id, label: 'Heat 1' }, category: 'wrong', text: 'The second sentence is not right.', at: '2026-12-20T10:00:00.000Z', state: 'open' } });
    const second = writer.byImportRef('demo/t/2', 'entity');
    const entry = store.own(second!.id)!;
    await store.save({ id: entry.id, kind: 'entity', data: { ...entry.data, summary: 'Water moves in waves, see [[the sea|@@far:@far/sea]].' } });
  }
  saves.length = 0;
  filled = store.all().length;
}

const person = { id: PERSON, kind: 'person', name: 'A', wrapPublicKey: 'AAAA' };
const me = { ring: { has: () => true, wrapPrivate: async () => { throw new Error('harness'); }, sign: async () => { throw new Error('harness'); }, areaKeys: new Map() }, roles: [person], person, names: new Map([[PERSON, 'A']]) };
const who = { accountId: 'harness', loginId: 'harness', masterKeySealed: null };
const library = { libraryId: LIB, areaId: AREA, kind: 'knowledge', epoch: 1, nameSealed: '', name: 'A made-up world', writes, entries: 0 };

G.__import = {
  base: LIB, saves, asked, ready: false,
  revision: () => store.revision,
  count: () => store.all().length,
  /** Puts files into the page's file field, as the browser does after somebody picked them. */
  file: (name: string, text: string) => {
    const input = document.querySelector<HTMLInputElement>('.ip-choose input[type=file]')!;
    const list = new DataTransfer();
    list.items.add(new File([text], name, { type: 'application/json' }));
    input.files = list.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  },
  world: (towers: number, extra?: Record<string, unknown>) => importWorld(towers, extra),
  title: (ref: string) => { const lib = new CogitaLibrary(store, true); const e = lib.byImportRef(ref.replace(/^@/, ''), 'entity'); return e === undefined ? null : store.own(e.id)?.data ?? null; }
};

function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const on = () => setHash(location.hash); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  const tail = parsePath(hash).tail;
  const part: CogitaPart = tail[0] === 'learn' ? 'learn' : 'knowledge';
  return (
    <div className="wk-root"><main className="wk-main" data-harness={part}>
      <Catch><CogitaHome me={me as never} who={who as never} library={library as never} store={store as never} trail={tail.slice(2)} part={part} /></Catch>
    </main></div>
  );
}

if (location.hash === '') location.hash = `#/workspace/knowledge/${LIB}/${q.get('at') ?? 'json'}`;
const t0 = performance.now();
void fill().then(() => {
  G.__import.filled = Math.round(performance.now() - t0);
  createRoot(document.getElementById('root')!).render(createElement(App));
  G.__import.ready = true;
}).catch((e: unknown) => { document.getElementById('root')!.textContent = `harness: ${String((e as Error)?.stack ?? e)}`; });
