/* i18n-ignore-file — a test harness. */
/**
 * 2026-12-26 — THE HARNESS PAGE of `app-circles-desk-check.mjs`: the desk, the sermon page, the form of an addition and the panel before an
 * area is opened, over two Scriptoria in memory (made up): `wide` with a sermon and its delivery, `mine` belonging to it with an addition
 * to each. No service, no real data.
 *
 * Query: view=desk|page|form|open|import · list=zdecyduj|odsluchaj|sprostowania · at=transkrypt|tafla|plan · here=mine|wide · lang · dark=1 ·
 * public=1 (the wider area is open) · context=1 (context notes in the additions, a second sermon) · accepted=1 (the notes stand in the wider
 * delivery) · view=public (the visitor's page of the sermon; t=<seconds>: a link to a second). `window.__desk`: wide / mine (the stores' data), files (how many lie there),
 * asked (every request), file(selector, name, text) (puts a file into a field).
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import { MemoryStore } from '../../src/app/cogita/memoryBase';
import { setAppLang } from '../../src/app/core/i18n';
import { OpenArea } from '../../src/app/areas/OpenArea';
import { AdditionEditor } from '../../src/app/library/AdditionEditor';
import { CollectionSetImport } from '../../src/app/library/CollectionSetImport';
import { openLibraries, type OpenLibrary } from '../../src/app/library/library';
import * as Stores from '../../src/app/library/libraryStore';
import { UiHosts } from '../../src/app/ui/dialogs';
import { SermonView } from '../../src/app/scriptorium/sermons/page/SermonView';
import { sermonOf } from '../../src/app/scriptorium/sermons/sermonModel';
import { useSermonDesk } from '../../src/app/scriptorium/sermons/useSermonDesk';
import { visitorData } from '../../src/app/library/visitorSees';
import { roomOf } from '../../src/app/scriptorium/sermons/room';
import { SermonPage } from '../../src/app/scriptorium/sermons/SermonPage';
import { Workshop } from '../../src/app/scriptorium/workshop/Workshop';

window.addEventListener('error', (e) => console.error('thrown:', String((e.error as Error | null)?.stack ?? e.message).slice(0, 380)));
class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

const q = new URLSearchParams(location.search);
const G = globalThis as never as Record<string, any>;
setAppLang((q.get('lang') ?? 'en') as never, false);
document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';

const id = (n: number) => `9b1c0c1d-2b4f-4c5a-8d6e-${String(n).padStart(12, '0')}`;
const [WIDE, MINE, AREA_W, AREA_M, TEXT, SAID, ADD_T, ADD_D] = [1, 2, 3, 4, 5, 6, 7, 8].map(id) as [string, string, string, string, string, string, string, string];
G.__names = { [WIDE]: 'Harbour sermons for everyone', [MINE]: 'Only me' };
const isOpen = q.get('public') === '1';
const row = (libraryId: string, areaId: string, areaPublic: boolean) => ({ libraryId, areaId, epoch: 1, nameSealed: '', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', entries: 2, published: 0, writes: true, kind: 'writing', areaPublic, areaRuleAt: '2026-01-01T00:00:00Z' });
const rows = [row(WIDE, AREA_W, isOpen), row(MINE, AREA_M, false)];

const asked: string[] = [];
window.fetch = async (input: RequestInfo | URL) => {
  const url = String(input instanceof Request ? input.url : input);
  asked.push(url);
  const ok = /\/workspace\/libraries/.test(url);
  return new Response(JSON.stringify(ok ? { libraries: rows } : { error: 'not here' }), { status: ok ? 200 : 404, headers: { 'Content-Type': 'application/json' } });
};

/** Made-up sound: silence of so many seconds. */
function silence(seconds: number): string {
  const n = seconds * 4000; const b = new Uint8Array(44 + n).fill(128); const v = new DataView(b.buffer);
  const put = (at: number, s: string) => [...s].forEach((c, i) => { b[at + i] = c.charCodeAt(0); });
  put(0, 'RIFF'); v.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 4000, true); v.setUint32(28, 4000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); put(36, 'data'); v.setUint32(40, n, true);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}
const withNotes = q.get('context') === '1';
const NOTES = [
  { id: 'c1', at: '0:48', quote: 'We need no fences here', was: 'As if no rule mattered.', right: 'It is about the fear of one another: see the *next sentence*.', kind: 'context' },
  { id: 'c2', at: '1:30', quote: 'Leave the boat', was: 'As if the work were worthless.', right: 'It is said to the one who hides in it.', kind: 'context' }
];
const LONG = '[00:01] The lamp was lid at dawn.\n\n[00:40] Then the bell was heard over the harbour. We need no fences here, said the keeper.\n\n[01:00] Whoever loves keeps the door open, and still knows where it is.\n\n[01:25] And a second word: Leave the boat, and walk.\n\n[02:20] Good night.';
const [TEXT2, SAID2, ADD_D2] = [id(31), id(32), id(33)];

/** A Scriptorium in memory that sees the other one. */
class Shelf extends MemoryStore {
  beside: Shelf[] = [];
  override peers() { return this.beside; }
  override ready() { return Promise.resolve(); }
  files = new Set<string>();
  override openFile(): Promise<string | null> { return Promise.resolve(q.get('context') === '1' ? silence(180) : null); }
  override async upload(file: File): Promise<never> { if (G.__refuse !== undefined) throw new Error(G.__refuse); const ref = { file: crypto.randomUUID(), type: 'audio', name: file.name, library: this.libraryId }; this.files.add(ref.file); return ref as never; }
  override async removeFiles(refs: readonly { readonly file: string }[]): Promise<void> { for (const r of refs) this.files.delete(r.file); }
}
const wide = new Shelf(WIDE, AREA_W);
const mine = new Shelf(MINE, AREA_M);
wide.beside = [mine];
mine.beside = [wide];
(Stores as never as { __put(s: unknown): void }).__put(wide);
(Stores as never as { __put(s: unknown): void }).__put(mine);

async function fill(): Promise<void> {
  if (q.get('view') === 'import') { localStorage.setItem('recreatio.collectionSet.Made-up archive', JSON.stringify({ all: AREA_W, me: AREA_M })); return; }
  await wide.saveAll([
    { id: TEXT, kind: 'text', key: 'quiet', data: { title: 'A quiet harbour', kinds: ['sunday'], aiUnchecked: 'yes', aiFields: 'body', body: 'At dawn the lamp was lit.', status: 'final', date: '2020-05-10',
      plan: [{ id: 'p1', text: 'The lamp', depth: 0 }, { id: 'p2', text: 'The bell', depth: 0 }],
      ...(q.get('view') === 'open' ? { questions: [{ id: 'q1', text: 'May this be told?', hold: 'yes' }], materials: [{ id: 'm1', kind: 'text', label: 'A made-up story', proposed: 'yes' }] } : {}) } },
    { id: SAID, kind: 'delivery', key: 'quiet-said', data: { texts: [TEXT], date: '2020-05-10', occasion: 'Morning', place: 'Harbour chapel', recordings: [{ id: 'r1', kind: 'audio', file: { file: id(90), type: 'audio', name: 'quiet.mp3', library: WIDE } }],
      coverage: [{ point: 'p1', state: 'said', at: '0:01' }, { point: 'p2', state: 'said', at: '0:40' }], ...(q.get('accepted') === '1' ? { corrections: NOTES } : {}), transcript: withNotes ? LONG : '[00:01] The lamp was lid at dawn.\n\n[00:40] Then the bell was heard over the harbour.' } }
  ]);
  await mine.saveAll([
    { id: id(20), kind: 'circle', data: { wider: [WIDE] } },
    { id: ADD_T, kind: 'addition', data: { of: TEXT, items: {
      questions: [{ id: 'q1', text: 'Was it really dawn?', at: '0:05' }, { id: 'q2', text: 'Who was there?' }],
      improve: [{ id: 'm1', kind: 'unclear', point: 'p2', text: 'Say what the bell means.' }, { id: 'm2', kind: 'unclear', text: 'A shorter beginning.' }] }, note: 'Told from memory.' } },
    { id: ADD_D, kind: 'addition', data: { of: SAID, items: { corrections: [{ id: 'm1', at: '0:01', quote: 'The lamp was lid', was: 'lid', right: 'lit', proposed: 'yes' }, { id: 'm2', at: '0:40', was: 'heard', right: 'rung', proposed: 'yes' }, ...(withNotes && q.get('accepted') !== '1' ? NOTES.map((n) => ({ ...n, proposed: 'yes' })) : [])] } } }
  ]);
  if (!withNotes) return;
  await wide.saveAll([
    { id: TEXT2, kind: 'text', key: 'second', data: { title: 'The second morning', kinds: ['sunday'], status: 'final', date: '2020-05-17' } },
    { id: SAID2, kind: 'delivery', key: 'second-said', data: { texts: [TEXT2], date: '2020-05-17', transcript: '[00:01] Nobody has to be good.' } }
  ]);
  await mine.saveAll([{ id: ADD_D2, kind: 'addition', data: { of: SAID2, items: { corrections: [{ id: 'c1', at: '0:01', quote: 'Nobody has to be good', was: 'As if goodness did not matter.', right: 'Before one is loved.', kind: 'context', proposed: 'yes' }] } } }]);
}

G.__desk = { get wide() { return wide.all().map((e) => [e.id, e.kind, e.data]); }, get mine() { return mine.all().map((e) => [e.id, e.kind, e.data]); }, asked, get files() { return [wide.files.size, mine.files.size]; },
  file(sel: string, name: string, words: string) { const e = document.querySelector<HTMLInputElement>(sel)!; const d = new DataTransfer(); d.items.add(new File([words], name)); e.files = d.files; e.dispatchEvent(new Event('change', { bubbles: true })); },
  ids: { TEXT, SAID, ADD_T, ADD_D, TEXT2, SAID2, ADD_D2 }, opened: 0 };
const ring = { person: { id: id(99), kind: 'person', name: 'A' }, roles: [], keys: new Map() } as never;
const me = { ring, person: { id: id(99), name: 'A' }, name: 'A' } as never;

function Page({ library, store }: { library: OpenLibrary; store: Shelf }) {
  const desk = useSermonDesk(me, store as never, library);
  return <SermonView desk={desk} me={me} who={{} as never} textId={TEXT} view={(q.get('at') ?? 'transkrypt') as never} point={q.get('point')} delivery={SAID} />;
}

/** The sermon as a visitor has it. */
function Public() {
  const entries = wide.all().map((e) => ({ ...e, data: visitorData(e.kind, e.data) }));
  const look = { get: (x: string) => entries.find((e) => e.id === x), byKey: () => undefined, all: () => entries, backlinks: (x: string) => entries.filter((e) => Array.isArray(e.data.texts) && e.data.texts.includes(x)), revision: 0 } as never;
  const room = { sermons: [], structures: [], look, has: (x: string) => entries.some((e) => e.id === x), fileOf: (r: unknown) => r } as never as ReturnType<typeof roomOf>;
  const sermon = sermonOf(entries.find((e) => e.id === TEXT)!, look);
  return <SermonPage sermon={sermon} room={room} openFile={() => wide.openFile()} prefix="p-" startAt={q.get('t') === null ? null : Number(q.get('t'))} view={q.get('at') as never} ways={{ open: () => undefined, filter: () => undefined, delivery: () => undefined, link: (s) => `https://example.org/#/page?lo=quiet${s === null ? '' : `&lm=${s}`}` }} />;
}

function App() {
  const [libs, setLibs] = useState<readonly OpenLibrary[] | null>(null);
  const [, tick] = useState(0);
  useEffect(() => { void fill().then(() => openLibraries(ring, rows as never)).then(setLibs); }, []);
  useEffect(() => { const offs = [wide, mine].map((s) => s.subscribe(() => tick((n) => n + 1))); return () => offs.forEach((off) => off()); }, []);
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const on = () => setHash(location.hash); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  if (libs === null) return null;
  const store = q.get('here') === 'wide' ? wide : mine;
  const library = libs.find((l) => l.libraryId === store.libraryId)!;
  const view = q.get('view') ?? 'desk';
  return (
    <main className="wk-main" id="ready">
      {view === 'desk' && <Workshop me={me} store={store as never} library={library} trail={hash.includes('warsztat/') ? hash.split('warsztat/')[1]!.split('/') : q.get('list') === null ? [] : [q.get('list')!, '0']} />}
      {view === 'page' && <Page library={library} store={store} />}
      {view === 'public' && <Public />}
      {view === 'form' && <AdditionEditor store={mine as never} library={library} thing={wide.own(TEXT)!} />}
      {view === 'open' && <OpenArea areaId={AREA_W} ring={ring} level={isOpen ? null : 'read'} busy={false} onOpen={() => { G.__desk.opened += 1; }} onCancel={() => undefined} />}
      {view === 'import' && <CollectionSetImport me={me} areas={[{ areaId: AREA_W, name: 'Harbour', myLevel: 'admin', publicLevel: 'none', personal: false }, { areaId: AREA_M, name: 'My own space', myLevel: 'admin', publicLevel: 'none', personal: true }] as never} />}
      <UiHosts />
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<Catch><App /></Catch>);
