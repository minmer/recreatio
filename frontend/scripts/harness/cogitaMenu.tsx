/* i18n-ignore-file — a test harness. */
/**
 * 2026-12-26 — THE HARNESS PAGE of `app-cogita-menu-check.mjs` (documentation/COGITA-ORDER.md B): the real page of a knowledge base
 * (`CogitaHome`), read from the address as the workspace reads it (`cogitaTrail`), over a real `LibraryStore`-shaped store in memory:
 * a made-up world (`wmFixtures`), or a base of facts, or a world with things from earlier. The service is answered here (`fetch`): the
 * areas (a teacher leads the area of the base), no sessions, nothing else. No network, no real data.
 *
 * Query: who=reader|teacher|author|both · base=world|facts|old|bare · teach=1 (teacher mode is on already) · open=1 (something of the
 * class is open) · only=lesson (its stories and its one flow are told only with a teacher) · lang=pl|en|de · dark=1. The address: `#/workspace/learn/<base>/…`.
 * `window.__menu`: the base's id, `go(part, address)`.
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import { CogitaHome } from '../../src/app/cogita/CogitaHome';
import { cogitaTrail, type CogitaPart } from '../../src/app/cogita/parts';
import { gospelsShaped } from '../../src/app/cogita/worldmap/wmFixtures';
import { setAppLang } from '../../src/app/core/i18n';
import { parsePath, viewPath } from '../../src/app/routes';
import { PageHeader } from '../../src/app/ui/PageHeader';

/** What throws outside a render, in words: the collector keeps only the first characters of an exception, without its message. */
window.addEventListener('error', (e) => console.error('thrown:', String((e.error as Error | null)?.stack ?? e.message).slice(0, 380)));

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

const q = new URLSearchParams(location.search);
const G = globalThis as never as Record<string, any>;
const LIB = '7a3e0c1d-2b4f-4c5a-8d6e-000000000b01';
const AREA = '7a3e0c1d-2b4f-4c5a-8d6e-000000000a01';
const PERSON = '7a3e0c1d-2b4f-4c5a-8d6e-000000000f01';
const LANG = (q.get('lang') ?? 'pl') as 'pl' | 'en' | 'de';
const WHO = q.get('who') ?? 'reader';
const BASE = q.get('base') ?? 'world';
setAppLang(LANG as never, false);
document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';

const writes = WHO === 'author' || WHO === 'both';
const leads = WHO === 'teacher' || WHO === 'both';

/* -- The service: the areas (who leads the base's area), no sessions; everything else is refused, as for something that is not there. */
const area = { areaId: AREA, name: LANG === 'en' ? 'Parish school' : LANG === 'de' ? 'Schule' : 'Szkoła', currentEpoch: 1, heldEpochs: 1, publishedEpochs: 0, parentAreaId: null, publicLevel: 'none', seatLevel: 'none', myLevel: leads ? 'admin' : writes ? 'write' : 'read', mayCertify: leads, personal: false };
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const stamp = new Date().toISOString();
G.__asked = [];
window.fetch = async (input: RequestInfo | URL) => {
  const url = String(input instanceof Request ? input.url : input);
  G.__asked.push(url);
  if (/\/workspace\/areas(\?|$)/.test(url)) return answer({ areas: [area] });
  if (/\/workspace\/cogita\/sessions/.test(url)) return answer({ sessions: q.get('open') === '1' ? [{ sessionId: 's-open', areaId: AREA, libraryId: LIB, kind: 'async', state: 'open', epoch: 1, titleSealed: null, hostRoleId: null, pagePath: null, joinCode: null, joinable: false, host: false, endsAt: null, createdAt: stamp, updatedAt: stamp, startedAt: null, closedAt: null }] : [] });
  if (/\/import-?keys/.test(url)) return answer({ keys: [] });
  if (/\/workspace\/libraries/.test(url)) return answer({ libraries: [] });
  return answer({ error: 'not here' }, 404);
};

/* -- The base in memory --------------------------------------------------------------------------- */
const INPUT = gospelsShaped().world;
G.__wmInput = INPUT;
interface Thing { readonly id: string; readonly kind: string; readonly data: Record<string, unknown> }
const words = { pl: ['Ewangelie', 'Przypowieść o siewcy', 'Droga do Jerozolimy', 'Mapa podróży', 'Co wiem o Galilei'], en: ['The Gospels', 'The sower', 'The road to Jerusalem', 'Map of the journeys', 'What I know of Galilee'], de: ['Die Evangelien', 'Der Sämann', 'Der Weg nach Jerusalem', 'Karte der Reisen', 'Was ich über Galiläa weiß'] }[LANG];
const things: Thing[] = [
  { id: 'k-place', kind: 'kind', data: { name: 'Miejsce', fields: [{ id: 'name', name: 'Nazwa', type: 'text' }] } },
  { id: 'r1', kind: 'revision', data: { name: words[4]!, filter: {} } },
  ...(BASE === 'facts' || BASE === 'bare' ? [] : [{ id: 'v-world', kind: 'view', data: { name: words[0]!, landscape: { style: 'world' } } }]),
  ...(BASE === 'bare' || BASE === 'facts' ? [] : [
    { id: 's1', kind: 'episode', data: { name: words[1]!, kind: 'story', ...(q.get('only') === 'lesson' ? { flow: 'f2' } : {}), towers: [], segments: [{ id: 's1', name: '1' }], markers: [], checkpoints: [], questions: [] } },
    { id: 's2', kind: 'episode', data: { name: words[2]!, kind: 'story', ...(q.get('only') === 'lesson' ? { flow: 'f2' } : {}), towers: [], segments: [{ id: 's1', name: '1' }], markers: [], checkpoints: [], questions: [] } },
    { id: 'l1', kind: 'worksheet', data: { name: words[3]!, tasks: [] } }
  ]),
  ...(BASE === 'bare' || q.get('only') === 'lesson' ? [] : [{ id: 'f1', kind: 'flow', data: { name: words[2]!, steps: [] } }]),
  ...(q.get('only') === 'lesson' ? [{ id: 'f2', kind: 'flow', data: { name: words[1]!, use: 'lesson', steps: [] } }] : []),
  ...(BASE === 'old' ? [
    { id: 'z1', kind: 'classsession', data: { name: words[1]!, segments: [] } },
    { id: 'v-old', kind: 'view', data: { name: words[3]!, mode: 'landscape', landscape: {} } }
  ] : []),
  { id: 'settings', kind: 'settings', data: { motivation: q.get('rewards') === '0' ? 'none' : 'rewards' } },
  ...INPUT.entries.slice(0, BASE === 'bare' ? 3 : undefined).map((e) => ({ id: e.id, kind: 'entity', data: { _kinds: ['k-place'], name: e.label } }))
];
const map = new Map(things.map((e) => [e.id, { ...e, libraryId: LIB, version: 1, epoch: 1, createdAt: stamp, updatedAt: stamp, publishedAt: null, publishedAs: null }] as const));
const store = {
  libraryId: LIB, areaId: AREA, revision: 1, loaded: true, partial: false, opening: null, map,
  all() { return [...map.values()]; }, get(id: string) { return map.get(id); }, own(id: string) { return map.get(id); },
  ofKind(kind: string) { return [...map.values()].filter((e) => e.kind === kind); },
  byKey() { return undefined; }, ownByKey() { return undefined; }, peers() { return []; }, bases() { return []; },
  title(e: { data: Record<string, unknown> }) { return String(e.data.title ?? e.data.name ?? ''); },
  subscribe() { return () => undefined; }, onOpening() { return () => undefined; },
  async sync() { /* in memory */ }, async ready() { /* open */ }, async save() { /* nothing is kept */ }
};

const person = { id: PERSON, kind: 'person', name: 'A', wrapPublicKey: 'AAAA' };
const me = { ring: { has: () => true, wrapPrivate: async () => { throw new Error('harness'); }, sign: async () => { throw new Error('harness'); }, areaKeys: new Map() }, roles: [person], person, names: new Map([[PERSON, 'A']]) };
const who = { accountId: 'harness', loginId: 'harness', masterKeySealed: null };
const library = { libraryId: LIB, areaId: AREA, kind: 'knowledge', epoch: 1, nameSealed: '', name: words[0]!, writes, entries: things.length };

G.__menu = {
  base: LIB,
  go: (part: CogitaPart, address: string) => { const next = cogitaTrail(address === '' ? [] : address.split('/'), part); location.hash = viewPath(next.part, LIB, ...next.tail); }
};

function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const on = () => setHash(location.hash); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  const tail = parsePath(hash).tail;
  const part: CogitaPart = tail[0] === 'knowledge' ? 'knowledge' : 'learn';
  return (
    <main className="wk-main" data-harness={part}>
      <PageHeader title={words[0]!} />
      <Catch key={hash}><CogitaHome me={me as never} who={who as never} library={library as never} store={store as never} trail={tail.slice(2)} part={part} /></Catch>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(createElement(App));
