/* i18n-ignore-file — a test harness. */
/**
 * 2026-12-28 — THE HARNESS PAGE of `app-sermon-showcase-check.mjs`: the module „gallery of sermons" on a real page (`PageParts`, `PageSlides`), over
 * made-up sermons in memory with pictures drawn here. No service, no real data.
 *
 * Query: n (how many sermons) · pics=all|some|none · group=nowe|cykle|tematy|rok · count · w,h (columns, rows) · as=page|slides|edit · sermon (the large one) ·
 * title · room=1 (a Lektorium below it) · state=closed · sound=slow|gone|video|none · lang · dark=1 · asks=1 (the newest one answers
 * two questions of a knowledge base and names a board; a third question is only proposed). `window.__G`: opened (every file that was fetched).
 * `globalThis.__base` (optional): the entries of a knowledge base with boards, and a sermon that names them.
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, Suspense, useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import { MemoryStore } from '../../src/app/cogita/memoryBase';
import { setAppLang } from '../../src/app/core/i18n';
import type { DraftPart } from '../../src/app/pages/page';
/* The real page loads its kinds first (`pages/parts/catalog.ts`); here they are all there. */
import '../../src/app/pages/parts/registry';
import { sermonShowcasePart } from '../../src/app/pages/parts/sermonShowcase';
import { PageParts } from '../../src/app/pages/PageParts';
import { PageSlides } from '../../src/app/pages/slides/PageSlides';
import { NO_LOOK } from '../../src/app/pages/slides/slideLook';
import { visitorData } from '../../src/app/library/visitorSees';
import { UiHosts } from '../../src/app/ui/dialogs';

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}
const q = new URLSearchParams(location.search);
const G = globalThis as never as Record<string, any>;
setAppLang((q.get('lang') ?? 'pl') as never, false);
document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';
const uuid = (n: number) => `9b1c0c1d-2b4f-4c5a-8d6e-${String(n).padStart(12, '0')}`;
const LIB = uuid(1);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
/* the one question to the service this page asks: in which collection an entry lies */
window.fetch = async (to) => {
  const at = new URL(String(to instanceof Request ? to.url : to), 'https://x.example');
  if (!at.pathname.endsWith('/library/where')) return json({ error: 'not here' }, 404);
  const ids = (at.searchParams.get('ids') ?? '').split(',');
  return json({ found: [...((G.__stores ?? new Map()) as Map<string, MemoryStore>)].flatMap(([libraryId, s]) => ids.filter((id) => s.own(id) !== undefined).map((entryId) => ({ entryId, libraryId }))) });
};
const ISSUES = ['Dla kogo świeci lampa, kiedy dom jest pusty?', 'Czy czekanie ma sens?', 'Nieprzyjęte pytanie'];

/* -- Made-up sound and pictures ------------------------------------------------------------------------------------------------------ */
function silence(seconds: number): Blob {
  const n = seconds * 4000; const b = new Uint8Array(44 + n).fill(128); const v = new DataView(b.buffer);
  const put = (at: number, s: string) => [...s].forEach((c, i) => { b[at + i] = c.charCodeAt(0); });
  put(0, 'RIFF'); v.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 4000, true); v.setUint32(28, 4000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); put(36, 'data'); v.setUint32(40, n, true);
  return new Blob([b], { type: 'audio/wav' });
}
const HUES = [18, 205, 150, 38, 265, 340];
const accentAt = (k: number): string => ['#a8472a', '#2b6a8f', '#3f7a4d', '#9a6a12', '#6a4c9c', '#a03a63'][k % 6]!;
/** Hills under an evening sky: another colour and another line for each series. */
function hills(k: number): Promise<string> {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 900;
  const x = c.getContext('2d')!; const h = HUES[k % 6]!;
  const sky = x.createLinearGradient(0, 0, 0, 900); sky.addColorStop(0, `hsl(${h} 40% 78%)`); sky.addColorStop(1, `hsl(${h + 24} 55% 88%)`);
  x.fillStyle = sky; x.fillRect(0, 0, 1200, 900);
  x.fillStyle = `hsl(${h + 30} 80% 94%)`; x.beginPath(); x.arc(320 + (k * 173) % 600, 250, 70, 0, 7); x.fill();
  for (let i = 0; i < 4; i += 1) { x.fillStyle = `hsl(${h} ${32 + i * 4}% ${62 - i * 13}%)`; x.beginPath(); x.moveTo(0, 900); for (let p = 0; p <= 1200; p += 20) x.lineTo(p, 430 + i * 110 + Math.sin(p / (150 - i * 18) + k + i * 2) * (60 - i * 8)); x.lineTo(1200, 900); x.fill(); }
  return new Promise((done) => c.toBlob((b) => done(URL.createObjectURL(b!)), 'image/jpeg', 0.85));
}
const opened: string[] = [];
G.__G = { opened };
class Shelf extends MemoryStore {
  override ready() { return Promise.resolve(); }
  override async openFile(ref: { file: string }): Promise<string | null> {
    opened.push(ref.file);
    const n = Number(ref.file.slice(-6));
    if (n >= 5000) { await new Promise((r) => { setTimeout(r, 30); }); return n === 5999 ? null : hills(n - 5000); }
    if (q.get('sound') === 'gone') return null;
    if (q.get('sound') === 'slow') await new Promise((r) => { setTimeout(r, 1500); });
    return URL.createObjectURL(silence(200));
  }
  override fileBlob(): Promise<Blob | null> { return Promise.resolve(silence(200)); }
}
const store = new Shelf(LIB, uuid(2));
G.__page = q.get('state') === 'closed' ? null : q.get('state') === 'loading' ? undefined : store;

/* -- Made-up sermons ------------------------------------------------------------------------------------------------------------------------ */
const TITLES = ['Światło w oknie, przy którym nikt nie czeka', 'Droga przez most', 'Ziarno pod śniegiem', 'Cisza po burzy', 'Kto otworzy drzwi, kiedy zapuka ktoś, kogo się nie spodziewaliśmy?', 'Chleb dla sąsiada', 'Niedokończona pieśń', 'Latarnik i jego dwie lampy', 'O drzewie, które nie chciało rosnąć samo', 'Studnia', 'Najtrudniejsze słowo', 'Zanim powiesz „tak”'];
const SAYS = ['Zmyślone kazanie o domu, w którym lampa pali się także wtedy, gdy nikt nie przychodzi. Druga myśl zostaje na później.', 'Zmyślone kazanie o tym, że mostu nie widać z brzegu, dopóki ktoś na niego nie wejdzie.', '', 'Zmyślone kazanie o ciszy, która nie jest pusta.'];
const SERIES = ['Droga przez most', 'Rozmowy przy studni — rekolekcje dla dorosłych i młodzieży, które odbyły się w trzy wieczory', 'Lampy', 'Cztery pory ogrodu'];
const DAYS = ['ordinary-3-7', 'lent-2-7', 'advent-1-7', 'easter-4-7', 'ordinary-17-7', '08-15', 'christmas-2-7', 'holy_week-1-4'];
const TOPICS = ['zaufanie', 'modlitwa', 'dom', 'nadzieja', 'przebaczenie', 'praca i odpoczynek', 'dzieci', 'wspólnota'];
const READ = ['Mt 5, 1–12', 'Łk 15, 11–32', 'J 4, 5–42', 'Rdz 18, 1–10', 'Ps 23', 'Mk 4, 26–34'];

async function fill(): Promise<void> {
  const n = Number(q.get('n') ?? 12);
  const pics = q.get('pics') ?? 'all';
  const made: { id?: string; kind: string; key?: string; data: Record<string, unknown> }[] = [];
  const pic = (k: number) => ({ file: { file: uuid(5000 + k), type: 'image', name: 'x.jpg', mime: 'image/jpeg', library: LIB }, alt: 'Wzgórza o zmierzchu', credit: 'zmyślony obraz', focus: { x: 0.5, y: 0.4 }, accent: accentAt(k) });
  const start = Date.UTC(2026, 11, 20);
  /* every fourth to sixth sermon of eight lies in a series; a new series for every eight sermons */
  const inSeries = (i: number): number => (n < 3 ? -1 : i % 8 >= 1 && i % 8 <= 5 && n > 3 ? Math.floor(i / 8) : -1);
  const series = new Map<number, number[]>();
  for (let i = 0; i < n; i += 1) {
    const at = inSeries(i);
    if (at >= 0) series.set(at, [...(series.get(at) ?? []), i]);
    const date = new Date(start - i * 7 * 86400000).toISOString().slice(0, 10);
    const own = at < 0 && (pics === 'all' || (pics === 'some' && i % 3 === 0));
    made.push({ id: uuid(100 + i), kind: 'text', key: `kazanie-${i}`, data: { title: TITLES[i % TITLES.length]! + (i >= TITLES.length ? ` (${i + 1})` : ''), status: 'final', date, kinds: ['sunday'], audience: ['adults'], topics: [TOPICS[i % 8]!, ...(i % 3 === 0 ? [TOPICS[(i + 3) % 8]!] : [])],
      summary: SAYS[i % 4], litDay: i % 7 === 6 ? '' : DAYS[i % 8], readings: i % 5 === 4 ? '' : READ[i % 6], ...(own ? { picture: pic(i % 6) } : {}), konspekt: i % 4 === 2 ? '1. Ogród zimą\n2. To, czego nie widać' : '', body: 'Zmyślone słowa tego kazania.' } });
    const file = { file: uuid(1000 + i), type: 'audio', name: 'x.wav', mime: q.get('sound') === 'video' ? 'video/mp4' : 'audio/wav', library: LIB, seconds: 200, bytes: 800044 };
    made.push({ id: uuid(3000 + i), kind: 'delivery', data: { texts: [uuid(100 + i)], date, transcript: '[00:01] Zmyślone słowa.\n\n[00:40] Drugi akapit zmyślonych słów.', ...(q.get('sound') === 'none' ? {} : { recordings: [{ id: 'r1', file }] }) } });
  }
  for (const [k, list] of series) {
    const nodes = list.slice().reverse();
    made.push({ id: uuid(7000 + k), kind: 'project', data: { title: SERIES[k % 4]! + (k >= 4 ? ` ${k + 1}` : ''), projectType: 'retreat', levels: [{ name: 'Dzień' }], status: 'final', ...(pics === 'all' || (pics === 'some' && k % 2 === 0) ? { picture: pic((k + 1) % 6) } : {}) } });
    nodes.forEach((i, j) => made.push({ id: uuid(8000 + i), kind: 'node', data: { project: uuid(7000 + k), title: `Dzień ${j + 1}`, order: j + 1, seq: [j + 1, nodes.length], text: uuid(100 + i) } }));
  }
  if (q.get('proposed') === '1' && made[0] !== undefined) made[1]!.data.corrections = [{ id: 'c1', at: '0:40', was: 'Nieprzyjęte słowa', right: 'x', kind: 'fact', proposed: 'yes' }];
  if (q.get('asks') === '1' && made[0] !== undefined) {
    const base = new MemoryStore(uuid(4), uuid(3));
    await base.saveAll([{ id: uuid(9100), kind: 'kind', data: { name: 'Zagadnienie', label: '{pytanie}', boards: { as: 'issue' }, fields: [{ key: 'pytanie', label: 'Pytanie', type: 'line' }] } },
      { id: uuid(9101), kind: 'kind', data: { name: 'Myśl', label: '{nazwa}', boards: { as: 'card' }, fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }] } },
      ...['lampa', 'pusty dom', 'ktoś wraca'].map((nazwa, i) => ({ id: uuid(9400 + i), kind: 'entity', data: { _kinds: [uuid(9101)], nazwa } })),
      { id: uuid(9300), kind: 'board', data: { name: 'Dla kogo świeci lampa', short: 'Lampa świeci dla tego, kto wraca', form: 'chain', about: [uuid(9200)], items: [0, 1, 2].map((i) => ({ id: `n${i}`, place: 'step', card: uuid(9400 + i) })) } },
      ...ISSUES.map((pytanie, i) => ({ id: uuid(9200 + i), kind: 'entity', data: { _kinds: [uuid(9100)], pytanie } }))]);
    G.__stores = new Map([[uuid(4), base]]);
    Object.assign(made[0].data, { issues: [{ id: 'i1', issue: uuid(9201), role: 'side' }, { id: 'i2', issue: uuid(9200), role: 'main' }, { id: 'i3', issue: uuid(9202), role: 'main', proposed: 'yes' }], boards: [{ id: 'b1', board: uuid(9300), role: 'main' }] });
  }
  if (G.__base !== undefined) made.push(...G.__base.desk);
  await store.saveAll(made);
  if (G.__base !== undefined) {
    const base = new MemoryStore(G.__base.library, uuid(3));
    base.adopt(G.__base.entries);
    G.__stores = new Map([[G.__base.library, base]]);
  }
  (store as never as { dressAs(f: unknown): void }).dressAs?.(visitorData);
}

const config: Record<string, string> = { scriptorium: LIB, title: q.get('title') ?? '', group: q.get('group') ?? '', count: q.get('count') ?? '', sermon: q.get('sermon') ?? '', series: q.get('series') ?? '' };
const part = (id: number, kind: string, row: number, c: Record<string, string>, w = 6, h = 5): DraftPart => ({ id: uuid(id), moduleId: uuid(id), kind, layout: { desktop: { position: { row, col: 1 }, size: { colSpan: w, rowSpan: h } } }, config: c } as never);
const parts: DraftPart[] = [
  part(40000001, 'sermon-showcase', 1, config, Number(q.get('w') ?? 6), Number(q.get('h') ?? 5)),
  ...(q.get('room') === '1' ? [{ ...part(2, 'sermons', 6, { scriptorium: LIB, title: 'Lektorium' }), moduleId: `aaaaaaaa${uuid(2).slice(8)}` }] : [])
];

/** The settings of the module, as the page editor shows them; `__G.config`: what they wrote. */
function Edit() {
  const [raw, setRaw] = useState<Record<string, string>>(config);
  G.__G.config = raw;
  const Editor = sermonShowcasePart.Editor!;
  return <div className="wk-root" id="ready"><main className="wk-main"><Suspense fallback={null}><Editor raw={raw} onSet={(p: Record<string, string>) => setRaw((was) => ({ ...was, ...p }))} busy={false} /></Suspense></main><UiHosts /></div>;
}

function App() {
  const [there, setThere] = useState(false);
  useEffect(() => { void fill().then(() => setThere(true)); }, []);
  if (!there) return null;
  const as = q.get('as') ?? 'page';
  if (as === 'edit') return <Edit />;
  if (as === 'slides') return <div className="wk-root wk-public" id="ready"><PageSlides parts={parts} look={NO_LOOK} title={null} lead={null} /><UiHosts /></div>;
  return (
    <div className="wk-root wk-public" id="ready">
      <main className="wk-main"><PageParts parts={parts} /></main>
      <UiHosts />
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<Catch><App /></Catch>);
