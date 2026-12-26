/* i18n-ignore-file — a test harness. */
/**
 * 2026-12-26 — THE HARNESS PAGE of `app-worlds-see-check.mjs --pictures` (documentation/COGITA-WORLDS.md, 4c): two real pages of a base
 * (`CogitaHome`) side by side — the electric circuit (`fixtures/world-story.json`) and a made-up Mathematics of 100 towers, of which the
 * learner has 25: Fractions, but not Equations. The resistor, Mia's story and the workshop need something of it; the capacitor needs
 * something of a history nobody has looked at yet. Imported into memory by the app's own import; no service, no keys, no real data.
 *
 * As in the app (`LearnView.tsx`), the same `CogitaHome` goes on from one base to the other when both are open; `fresh=1`: mounted anew.
 * Query: lang · dark=1 · gfx=simple (the flat map; else as the device decides) · needs=mix (default) | away (the learner cannot read the other worlds) | none (nothing is needed outside).
 * `window.__needs`: `ids` (lasting name → id), `math`, `here`, `go(address)`, `learner()`.
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import doc from '../fixtures/world-story.json';
import { madeUpWorld } from '../lib/madeUpWorld.mjs';
import { CogitaHome } from '../../src/app/cogita/CogitaHome';
import { Learner } from '../../src/app/cogita/learn';
import { memoryBase } from '../../src/app/cogita/memoryBase';
import { cogitaTrail, type CogitaPart } from '../../src/app/cogita/parts';
import { notePicture, pictureNow } from '../../src/app/cogita/worlds/beside';
import { heightMapOf } from '../../src/app/cogita/worlds/heightMap';
import { towerIn } from '../../src/app/cogita/worlds/heightRead';
import { crossOf } from '../../src/app/cogita/worlds/outerRefs';
import { stateThere } from '../../src/app/cogita/worlds/picture';
import { RECOMMENDED_LEVELS } from '../../src/app/cogita/worldmap/wmRuns';
import { setGraphicsChoice } from '../../src/app/cogita/worldmap/wmGraphics';
import { setAppLang } from '../../src/app/core/i18n';
import { parsePath, viewPath } from '../../src/app/routes';

window.addEventListener('error', (e) => console.error('thrown:', String((e.error as Error | null)?.stack ?? e.message).slice(0, 380)));

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

const q = new URLSearchParams(location.search);
const G = globalThis as never as Record<string, any>;
const [LIB, MATH, HIST, AREA, PERSON] = ['e01', 'e02', 'e03', 'a01', 'f01'].map((x) => `7a3e0c1d-2b4f-4c5a-8d6e-000000000${x}`) as [string, string, string, string, string];
const NEEDS = q.get('needs') ?? 'mix';
setAppLang((q.get('lang') ?? 'en') as never, false);
setGraphicsChoice(q.get('gfx') === 'simple' ? 'simple' : 'auto');
document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';

const P = Learner.prototype as never as Record<string, unknown>;
P.load = async function load(this: Learner) { G.__needs.kept = this; };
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

const HAS = '@@math:@math/t3', LACKS = '@@math:@math/t30', SOON = '@@hist:@hist/volta';
const more: Record<string, string[]> = NEEDS === 'none' ? {} : { '@wst/t/resistor': [HAS, LACKS], '@wst/t/capacitor': [HAS, SOON] };
const outside = (list: string[]) => (NEEDS === 'none' ? [] : list);
const D = doc as never as Record<string, any>;
const circuit = {
  ...D,
  entities: D.entities.map((e: any) => (more[e.ref] === undefined ? e : { ...e, data: { ...e.data, wymaga: [...e.data.wymaga, ...more[e.ref]!] } })),
  episodes: [{ ...D.episodes[0], needs: outside([LACKS]) }],
  worksheets: [{ ...D.worksheets[0], phases: [{ id: 'p0', name: 'Before', purpose: 'review', tasks: [{ id: 't0', title: 'What you know', text: 'Look again.', towers: ['@wst/t/voltage', ...outside([HAS, LACKS])] }] }, ...D.worksheets[0].phases] }],
  settings: [{
    ...D.settings[0], language: 'en', levelsSetup: RECOMMENDED_LEVELS, handle: 'circuit', worlds: [{ id: MATH, handle: 'math', name: 'Mathematics' }, { id: HIST, handle: 'hist', name: 'History' }],
    mapHints: { at: [{ of: '@wst/ep', tower: '@wst/t/resistor' }, { of: '@wst/lab', tower: '@wst/t/capacitor' }] }
  }]
};
const mathDoc = madeUpWorld({ seed: 7, name: 'Mathematics', handle: 'math', prefix: 'math', towers: 100, questions: 100, regions: 4, stories: 0, labs: 0 }).doc as Record<string, any>;
for (const [ref, name] of [['@math/t3', 'Fractions'], ['@math/t30', 'Equations']]) mathDoc.entities.find((e: any) => e.ref === ref).data.name = name;

const person = { id: PERSON, kind: 'person', name: 'A', wrapPublicKey: 'AAAA' };
const me = { ring: { has: () => true, wrapPrivate: async () => { throw new Error('harness'); }, sign: async () => { throw new Error('harness'); }, areaKeys: new Map() }, roles: [person], person, names: new Map([[PERSON, 'A']]) };
const who = { accountId: 'harness', loginId: 'harness', masterKeySealed: null };

G.__needs = {
  here: LIB, math: MATH, ids: {}, kept: null, learner: () => G.__needs.kept, nears: [],
  go: (address: string, base = LIB) => { const next = cogitaTrail(address.split('/'), 'learn'); location.hash = viewPath(next.part, base, ...next.tail); },
  beside: (lib: { libraryId: string }, learner: Learner) => {
    const there = (text: string) => { const r = crossOf(text); const near = NEEDS === 'away' || lib.libraryId !== LIB ? undefined : G.__needs.nears.find((n: any) => n.handle === r?.handle); return r === null || near === undefined ? null : { near, ref: r.ref }; };
    if (lib.libraryId === LIB && NEEDS !== 'away') notePicture(learner.holder, MATH, G.__needs.picture);
    return {
      ready: false, proofs: { from: [], in: [] }, had: null, asked: () => [], thereOf: there, nearOf: (x: string) => there(x)?.near ?? null,
      outer: (x: string, now: number) => { const at = there(x); return at === null ? 'away' : stateThere(at.near.map, pictureNow(learner.holder, at.near.libraryId), at.ref, now); }
    };
  }
};

function App() {
  const [bases, setBases] = useState<Record<string, { readonly store: unknown; readonly name: string }> | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const on = () => setHash(location.hash); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  useEffect(() => {
    void (async () => {
      const [a, m] = [await memoryBase(circuit, { libraryId: LIB, areaId: AREA }), await memoryBase(mathDoc, { libraryId: MATH, areaId: AREA })];
      if ('error' in a || 'error' in m) { setFailed('error' in a ? a.error : (m as { error: string }).error); return; }
      for (const b of [a, m]) for (const e of b.lib.store.all()) { const r = e.data._ref; if (typeof r === 'string' && r !== '') G.__needs.ids[`@${r.replace(/^@/, '')}`] = e.id; }
      const map = await heightMapOf(m.lib);
      const near = (libraryId: string, name: string, handle: string, own: unknown) => ({ libraryId, areaId: AREA, name, handle, open: true, known: true, worlds: [], groups: [], from: [], movedTo: [], sessions: new Set(), map: own });
      G.__needs.nears = [near(MATH, 'Mathematics', 'math', map), near(HIST, 'History', 'hist', null)];
      const lacks = map === null ? -1 : towerIn(map, '@math/t30');
      const has = map === null ? [] : [towerIn(map, '@math/t3'), ...map.ids.keys()].filter((i, k, all) => i !== lacks && all.indexOf(i) === k).slice(0, 25);
      G.__needs.picture = { v: 1, at: Date.now(), map: [map?.at ?? '', map?.count ?? 0], seen: '', has: has.map((i) => [map!.ids[i], 0]), asked: [], from: [], in: [] };
      if (location.hash === '') G.__needs.go('swiat');
      setBases({ [LIB]: { store: a.lib.store, name: 'The electric circuit' }, [MATH]: { store: m.lib.store, name: 'Mathematics' } });
    })().catch((e: unknown) => setFailed(String((e as Error)?.stack ?? e)));
  }, []);
  if (failed !== null) return <pre id="err">{failed}</pre>;
  if (bases === null) return <p>…</p>;
  const tail = parsePath(hash).tail;
  const id = tail[1] !== undefined && bases[tail[1]] !== undefined ? tail[1] : LIB;
  const part: CogitaPart = tail[0] === 'knowledge' ? 'knowledge' : 'learn';
  const library = { libraryId: id, areaId: AREA, kind: 'knowledge', epoch: 1, nameSealed: '', name: bases[id]!.name, writes: false, entries: 24 };
  return (
    <main className="wk-main" data-harness={id === LIB ? 'here' : 'math'}>
      <CogitaHome key={q.get('fresh') === '1' ? id : 'app'} me={me as never} who={who as never} library={library as never} store={bases[id]!.store as never} trail={tail.slice(2)} part={part} />
    </main>
  );
}

createRoot(document.getElementById('root')!).render(createElement(Catch, null, createElement(App)));
