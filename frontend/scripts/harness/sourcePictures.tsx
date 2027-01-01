/* i18n-ignore-file — a test harness. */
/**
 * THE HARNESS PAGE of `app-source-pictures-check.mjs`: an invented physics book in memory, with the shapes converters leave (the printed number in a
 * paragraph beside the figure, a converter's own number that is the printed one of another figure, pictures inside sentences). No service.
 *
 * Query: view=read|box|report · at=<address in the text> · mode=write|read (may this person write?) · off=1 (the switch is off) · full=1 (the pictures are
 * there) · big=1 (40 parts, 320 figures) · lang · dark=1. `window.__src`: entries, files, give(selector, kind) — puts a package into a file field.
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import { MemoryStore } from '../../src/app/cogita/memoryBase';
import { setAppLang } from '../../src/app/core/i18n';
import { knowWho } from '../../src/app/core/session';
import { setTrial } from '../../src/app/core/trials';
import * as Stores from '../../src/app/library/libraryStore';
import { SourceBox } from '../../src/app/library/SourceBox';
import { SourceReader } from '../../src/app/library/SourceReader';
import { TextReport } from '../../src/app/library/textCheck/TextReport';
import { writePortions } from '../../src/app/library/sourceImport';
import { UiHosts } from '../../src/app/ui/dialogs';
import { zipStore } from '../../src/app/phone/zipStore';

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
knowWho({ accountId: 'acc-harness' } as never);
setTrial('sources', q.get('off') !== '1');

const id = (n: number) => `7a1c0c1d-2b4f-4c5a-8d6e-${String(n).padStart(12, '0')}`;
const [LIB, AREA, WORK] = [id(1), id(2), id(3)] as [string, string, string];
window.fetch = async () => new Response('{"error":"not here"}', { status: 404, headers: { 'Content-Type': 'application/json' } });

class Shelf extends MemoryStore {
  blobs = new Map<string, Blob>();
  made = new Map<string, any>();
  opened = 0;
  fetched = 0;
  override peers() { return []; }
  override ready() { return Promise.resolve(); }
  override ownsHeavy(x: string) { return this.own(x)?.kind === 'sourcepart'; }
  override heavyVersion(x: string) { return this.own(x)?.version; }
  override async heavyMany(list: readonly string[]) { this.opened += list.length; return list.map((x) => (this.own(x) as any) ?? null); }
  override async heavy(x: string) { return (this.own(x) as any) ?? null; }
  override async peekKept(_k: readonly string[], slot = '') { const d = this.made.get(slot); return d === undefined ? null : [d]; }
  override async keepMade(slot: string, kind: string, data: any) { this.made.set(slot, { id: slot, kind, data: JSON.parse(JSON.stringify(data)) }); return true; }
  override async upload(file: File): Promise<any> { const f = crypto.randomUUID(); await new Promise((go) => setTimeout(go, Number(q.get('slow') ?? 0))); this.blobs.set(f, file); return { file: f, type: 'image', name: file.name, mime: file.type, library: this.libraryId }; }
  override async openFile(ref: any): Promise<string | null> { this.fetched += 1; const b = this.blobs.get(ref.file); return b === undefined ? null : URL.createObjectURL(b); }
  override async fileBlob(ref: any): Promise<any> { return this.blobs.get(ref.file) ?? null; }
  override async removeFiles(refs: readonly { readonly file: string }[]): Promise<void> { for (const r of refs) this.blobs.delete(r.file); }
}
const store = new Shelf(LIB, AREA);
(Stores as never as { __put(s: unknown): void }).__put(store);
const writes = q.get('mode') !== 'read';
const library = { libraryId: LIB, areaId: AREA, epoch: 1, name: 'My books', createdAt: '', updatedAt: '', entries: 3, published: 0, writes, kind: 'books', areaPublic: q.get('public') === '1' } as any;

const fig = (n: string, name: string) => ({ type: 'figure', label: `Ilustracja ${n} (red.)`, text: `⟦OBRAZEK EPUB: ${name}⟧`, alt: 'Obrazek z e-booka, nazwa pliku stoi obok' });
const para = (text: string) => ({ type: 'paragraph', text });
const BOOK = { format: 'recreatio/source-text', version: 1, work: '@fizyka', scheme: 'pages', portions: [
  { portion: { key: 'r1', label: 'Rozdział 1', order: 1 }, blocks: [{ type: 'page', page: '11' }, para('Kot siedzi na macie i nic się nie dzieje.'), fig('6.4', 'p_31.jpg'), para('Rysunek 2.2'), para('Kot na macie. Mata leży równo.')] },
  { portion: { key: 'r6', label: 'Rozdział 6', order: 6 }, blocks: [
    { type: 'heading', text: 'Tratwa na rzece' }, { type: 'page', page: '201' },
    para('Tratwa za mostem zwalnia. Na rysunku 6.4 widać jej drogę, a o kocie mówi rys. 2.2.'),
    para('Droga jest dana wzorem ⟦OBRAZEK EPUB: p_77.jpg⟧ gdzie k to liczba wioseł, a s = ⟦OBRAZEK EPUB: p_77.jpg⟧ dla każdej tratwy.'),
    fig('16.4', 'p_78.jpg'), para('Rysunek 6.4'), para('Droga tratwy między filarami.'), para('Zły wzór: $\\frac{1}{$ i odesłanie {{ref rys. 77.7}}.'),
    fig('16.5', 'p_79.jpg'), para('Rys. 6.5. Dwie tratwy naraz.')] },
  ...(q.get('big') === '1' ? Array.from({ length: 40 }, (_, p) => ({ portion: { key: `b${p}`, label: `Part ${p + 1}`, order: 100 + p }, blocks: Array.from({ length: 64 }, (_x, i) => (i % 8 === 0 ? { type: 'figure', label: `Rys. ${100 + p}.${i / 8 + 1}`, text: `Drawing ${p}-${i}. (Image: big_${p}_${i}.png)` } : para('Light goes from air into glass and bends towards the normal, as $n_1 \\sin a = n_2 \\sin b$ says. '.repeat(5)))) })) : [])
] };

async function picture(words: string, w: number, h: number): Promise<Blob> {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d')!; x.strokeStyle = '#000'; x.fillStyle = '#000'; x.lineWidth = Math.max(1, h / 60);
  if (h > 100) { x.beginPath(); x.moveTo(20, h - 20); x.quadraticCurveTo(w / 2, -h / 3, w - 20, h - 20); x.stroke(); }
  x.font = `italic ${Math.min(28, h - 6)}px serif`; x.fillText(words, 8, Math.min(h - 6, 34));
  return new Promise((go) => c.toBlob((b) => go(b!), 'image/png'));
}
const OPF = (title: string) => new Blob([`<package><metadata><dc:title>${title}</dc:title></metadata></package>`]);
async function pack(kind: string): Promise<File> {
  const files: { name: string; blob: Blob }[] = [];
  const add = async (name: string, words: string, w: number, h: number) => { files.push({ name, blob: await picture(words, w, h) }); };
  if (kind === 'wrong') files.push({ name: 'OEBPS/content.opf', blob: OPF('Gleby i kwiaty') });
  if (kind === 'epub' || kind === 'wrong') { files.push(...(kind === 'epub' ? [{ name: 'OEBPS/content.opf', blob: OPF('Fizyka zmyślona') }] : [])); await add('OEBPS/Images/p_31.jpg', '2.2', 500, 300); await add('OEBPS/Images/p_77.jpg', 'd = vt', 90, 34); await add('OEBPS/Images/p_78.jpg', '6.4', 640, 360); await add('OEBPS/Images/p_99.jpg', '?', 200, 200); }
  if (kind === 'locked') files.push({ name: 'META-INF/encryption.xml', blob: new Blob(['<encryption/>']) });
  if (kind === 'big') for (let p = 0; p < 40; p += 1) for (let i = 0; i < 64; i += 8) await add(`img/big_${p}_${i}.png`, `${p}.${i}`, 320, 200);
  if (kind === 'withText') { files.push({ name: 'book.json', blob: new Blob([JSON.stringify({ format: 'recreatio/source-text', version: 1, work: '@fizyka', scheme: 'pages', portions: [{ portion: { key: 'r11', label: 'Rozdział 11', order: 11 }, blocks: [{ type: 'page', page: '230' }, { type: 'figure', label: 'Rys. 11.1', text: 'Huśtawka.', file: 'images/h.png' }, { type: 'figure', label: 'Rys. 11.2', text: 'Brakuje.' }] }] })]) }); await add('images/h.png', '11.1', 300, 200); }
  return new File([await zipStore(files)], kind === 'withText' ? 'book.zip' : `${kind}.epub`);
}
const put = (sel: string, file: File) => { const e = document.querySelector<HTMLInputElement>(sel)!; const d = new DataTransfer(); d.items.add(file); e.files = d.files; e.dispatchEvent(new Event('change', { bubbles: true })); };
G.__src = {
  ids: { LIB, WORK }, get entries() { return store.all().map((e) => [e.kind, e.data, e.id]); }, get files() { return store.blobs.size; }, get opened() { return store.opened; }, get fetched() { return store.fetched; },
  async give(sel: string, kind: string) { put(sel, await pack(kind)); }, async one(sel: string) { put(sel, new File([await picture('by hand', 300, 200)], 'hand.png', { type: 'image/png' })); },
  text: () => JSON.stringify(store.all().filter((e) => e.kind === 'sourcepart' || e.kind === 'sourcetext').map((e) => e.data)),
  select(sel: string) { const s = getSelection()!; s.removeAllRanges(); const r = document.createRange(); r.selectNodeContents(document.querySelector(sel)!); s.addRange(r); }
};

async function fill(): Promise<void> {
  await store.save({ id: WORK, kind: 'work', key: 'fizyka', data: { title: 'Fizyka zmyślona', type: 'book' } });
  await writePortions({ target: store, workStore: store, work: store.own(WORK) as any, doc: BOOK, stage: () => undefined });
  if (q.get('full') !== '1') return;
  const { openPack } = await import('../../src/app/library/figures/open');
  const { matchPictures } = await import('../../src/app/library/figures/match');
  const { figuresOfText, partsOf, putPictures } = await import('../../src/app/library/figures/put');
  const { readManifest } = await import('../../src/app/library/sourceText');
  const text = store.ownTexts(WORK)[0]!;
  const p = await openPack([await pack('epub')]), tf = figuresOfText(await partsOf(store, readManifest(text.data)), []);
  const m = matchPictures(tf.places, p.files, () => false, p.hints, tf.inText);
  await putPictures({ store, textId: text.id, take: p.take, has: tf.has, put: [...m.fits.map((x) => ({ place: x.place, path: x.path, bytes: 1 })), ...m.inText.map((x) => ({ inText: x.name, path: x.path, bytes: 1 }))] });
}

const partOf = (hash: string) => { const m = /\/tekst\/([^?]*)/.exec(hash); return m === null ? null : decodeURIComponent(m[1]!); };
function App() {
  const [there, setThere] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => { void fill().then(() => setThere(true)).catch((e) => { console.error(String((e as Error).stack)); }); return store.subscribe(() => tick((n) => n + 1)); }, []);
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const on = () => setHash(location.hash); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  if (!there) return null;
  const at = partOf(hash) ?? q.get('at') ?? '';
  const view = partOf(hash) !== null ? 'read' : q.get('view') ?? 'read';
  return (
    <main className="wk-main" id="ready">
      {view === 'read' && <SourceReader store={store} library={library} workId={WORK} at={at} writable={writes ? [library] : []} />}
      {view === 'box' && <SourceBox store={store} library={library} work={store.own(WORK)!} />}
      {view === 'report' && <TextReport ring={{} as never} libraries={[library]} />}
      <UiHosts />
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<Catch><App /></Catch>);
