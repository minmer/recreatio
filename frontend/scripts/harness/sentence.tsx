/* i18n-ignore-file — a test harness. */
/**
 * 2026-12-26 — THE HARNESS PAGE of `app-sentence-check.mjs`: the public room, the shelf and the author's sermon page over made-up sermons in
 * memory. No service, no real data.
 *
 * Query: view=room|shelf|page · start=zdanie (the module's setting) · mine=1 (signed in, with a private circle that holds more) · big=1 (an archive of
 * 3.4 million characters) · lang · dark=1. `window.__s`: asked (every request), kept (what lies in the browser's storage), mine/wide (data).
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import { MemoryStore } from '../../src/app/cogita/memoryBase';
import { setAppLang } from '../../src/app/core/i18n';
import { openLibraries, type OpenLibrary } from '../../src/app/library/library';
import * as Stores from '../../src/app/library/libraryStore';
import { ShelfPage } from '../../src/app/library/shelf/Shelf';
import { useShelf } from '../../src/app/library/shelf/useShelf';
import { visitorData } from '../../src/app/library/visitorSees';
import { SermonView } from '../../src/app/scriptorium/sermons/page/SermonView';
import { RoomCard } from '../../src/app/scriptorium/sermons/RoomCard';
import { useSermonDesk } from '../../src/app/scriptorium/sermons/useSermonDesk';
import { UiHosts } from '../../src/app/ui/dialogs';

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
const uuid = (n: number) => `9b1c0c1d-2b4f-4c5a-8d6e-${String(n).padStart(12, '0')}`;
const [WIDE, MINE] = [uuid(1), uuid(2)];
G.__names = { [WIDE]: 'Harbour sermons for everyone', [MINE]: 'Only me' };
const signed = q.get('mine') === '1' || q.get('view') === 'shelf' || q.get('view') === 'page';
const ring = { person: { id: uuid(99), kind: 'person', name: 'A' }, roles: [], keys: new Map() } as never;
G.__ring = signed ? ring : null;
const row = (libraryId: string, areaId: string, areaPublic: boolean) => ({ libraryId, areaId, epoch: 1, nameSealed: '', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', entries: 2, published: 0, writes: true, kind: 'writing', areaPublic, areaRuleAt: '2026-01-01T00:00:00Z' });
const rows = [row(WIDE, uuid(3), true), row(MINE, uuid(4), false)];
const asked: string[] = [];
window.fetch = async (input: RequestInfo | URL) => {
  const url = String(input instanceof Request ? input.url : input);
  asked.push(url);
  const ok = /\/workspace\/libraries/.test(url);
  return new Response(JSON.stringify(ok ? { libraries: rows } : { error: 'not here' }), { status: ok ? 200 : 404, headers: { 'Content-Type': 'application/json' } });
};

/** Made-up sound: silence of so many seconds. */
function silence(seconds: number): Blob {
  const n = seconds * 4000; const b = new Uint8Array(44 + n).fill(128); const v = new DataView(b.buffer);
  const put = (at: number, s: string) => [...s].forEach((c, i) => { b[at + i] = c.charCodeAt(0); });
  put(0, 'RIFF'); v.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 4000, true); v.setUint32(28, 4000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); put(36, 'data'); v.setUint32(40, n, true);
  return new Blob([b], { type: 'audio/wav' });
}
class Shelf extends MemoryStore {
  override ready() { return Promise.resolve(); }
  override openFile(): Promise<string | null> { return Promise.resolve(URL.createObjectURL(silence(200))); }
  override fileBlob(): Promise<Blob | null> { return Promise.resolve(silence(200)); }
}
const wide = new Shelf(WIDE, uuid(3));
const mine = new Shelf(MINE, uuid(4));
(Stores as never as { __put(s: unknown): void }).__put(wide);
(Stores as never as { __put(s: unknown): void }).__put(mine);
G.__page = wide;

const HARBOUR = '[00:01] The lamp was lit at dawn.\n\n[00:40] We need no fences here, said the keeper to the fishermen. Whoever loves keeps the door open,\n\n[01:00] and still knows where it is. Not out of fear does he close it, but because the night is cold.\n\n[01:40] Good night, dear harbour.';
const BOAT = '[00:01] Leave the little boat behind and walk along the shore, because the water remembers your name.\n\n[01:30] Bread and salt for everybody.';
async function fill(): Promise<void> {
  const file = (n: number, more = {}) => ({ file: uuid(n), type: 'audio', name: `made-up-${n}.wav`, mime: 'audio/wav', library: WIDE, ...more });
  const made: { id?: string; kind: string; key?: string; data: Record<string, unknown> }[] = [
    { id: uuid(10), kind: 'text', data: { title: 'A quiet harbour', kinds: ['sunday'], status: 'final', date: '2020-05-10', body: '## Morning\n\nThe prepared words were *shorter* than the ones that were said that morning.' } },
    { id: uuid(11), kind: 'delivery', data: { texts: [uuid(10)], date: '2020-05-10', occasion: 'Fifth Sunday', transcript: HARBOUR,
      recordings: [{ id: 'r1', silenced: 'yes', file: file(90, q.get('view') === 'page' ? {} : { sha256: 'ab'.repeat(32), seconds: 200, bytes: 800044 }) }],
      gaps: [{ id: 'g1', at: '1:20', length: '0:08', kind: 'muted', reason: 'the name of a person' }],
      corrections: [{ id: 'c1', at: '0:40', quote: 'We need no fences here', was: 'As if no rule mattered.', right: 'It is about the fear of one another.', kind: 'context' }] } },
    { id: uuid(12), kind: 'text', data: { title: 'The boat', kinds: ['weekday'], status: 'final', date: '2021-03-02' } },
    { id: uuid(13), kind: 'delivery', data: { texts: [uuid(12)], date: '2021-03-02', transcript: BOAT, recordings: [{ id: 'r1', file: file(91) }] } },
    { id: uuid(14), kind: 'text', data: { title: 'A morning on the pier', kinds: ['sunday'], status: 'final', date: '2022-06-05' } },
    { id: uuid(15), kind: 'delivery', data: { texts: [uuid(14)], date: '2022-06-05', recordings: [{ id: 'r1', file: file(92) }] } },
    { id: uuid(16), kind: 'text', data: { title: 'On lighthouses', kinds: ['article'], status: 'final', date: '2023-01-06', body: 'A lighthouse shines for every ship, also for the one that never thanks it.' } }
  ];
  if (q.get('big') === '1') {
    let seed = 11;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const syl = ['ka', 'lo', 'mi', 'sta', 'po', 'wa', 'dze', 'ru', 'cho', 'be', 'ści', 'ła', 'na', 'je', 'za', 'do', 'or', 'en'];
    const words = Array.from({ length: 50000 }, () => Array.from({ length: 1 + Math.floor(rnd() * 4) }, () => syl[Math.floor(rnd() * syl.length)]).join(''));
    const say = (n: number) => Array.from({ length: n }, () => words[Math.floor(rnd() ** 4 * words.length)]).join(' ');
    for (let i = 0; i < 237; i += 1) {
      made.push({ id: uuid(1000 + i), kind: 'text', data: { title: `Made up ${i}`, kinds: ['sunday'], status: 'final', date: `20${10 + (i % 12)}-02-03`, ...(i % 2 === 0 ? { body: say(500) } : {}) } });
      made.push({ id: uuid(2000 + i), kind: 'delivery', data: { texts: [uuid(1000 + i)], date: `20${10 + (i % 12)}-02-03`, transcript: Array.from({ length: 16 }, (_, k) => `[${k}:00] ${say(135)}`).join('\n\n') } });
    }
  }
  await wide.saveAll(made);
  G.__chars = wide.all().reduce((n, e) => n + String(e.data.transcript ?? '').length, 0);
  await mine.saveAll([
    { id: uuid(20), kind: 'text', data: { title: 'Not for everyone', kinds: ['sunday'], status: 'final', date: '2019-01-01' } },
    { id: uuid(21), kind: 'delivery', data: { texts: [uuid(20)], date: '2019-01-01', transcript: '[0:10] Only the owl knows this secret about the northern pier.' } }
  ]);
  if (q.get('view') !== 'page') (wide as never as { dressAs(f: unknown): void }).dressAs?.(visitorData);
}
G.__s = {
  asked, get kept() { return JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]); },
  get wide() { return wide.all().map((e) => [e.id, e.kind, e.data]); }
};
const me = { ring, person: { id: uuid(99), name: 'A' }, name: 'A' } as never;

function OnShelf({ libs }: { libs: readonly OpenLibrary[] }) {
  const shelf = useShelf(me, libs);
  const trail = location.hash.split('polka/')[1]?.split('?')[0]?.split('/') ?? ['zdanie'];
  return <ShelfPage shelf={shelf} trail={trail} />;
}
function Author({ library }: { library: OpenLibrary }) {
  const desk = useSermonDesk(me, wide as never, library);
  return <SermonView desk={desk} me={me} who={{} as never} textId={uuid(10)} view={'transkrypt' as never} point={null} delivery={uuid(11)} />;
}
function App() {
  const [libs, setLibs] = useState<readonly OpenLibrary[] | null>(null);
  const [, tick] = useState(0);
  useEffect(() => { void fill().then(() => (signed ? openLibraries(ring, rows as never) : [])).then(setLibs); }, []);
  useEffect(() => wide.subscribe(() => tick((n) => n + 1)), []);
  if (libs === null) return null;
  const view = q.get('view') ?? 'room';
  return (
    <main className="wk-main" id="ready">
      {view === 'room' && <RoomCard library={WIDE} title="Harbour" view={q.get('start') ?? ''} preset={{ kind: q.get('kind') ?? '', audience: '', topic: '', series: '' }} size={{ width: 'full', height: 'tall' } as never} whole prefix="h-" />}
      {view === 'shelf' && <OnShelf libs={libs} />}
      {view === 'page' && <Author library={libs.find((l) => l.libraryId === WIDE)!} />}
      <UiHosts />
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<Catch><App /></Catch>);
