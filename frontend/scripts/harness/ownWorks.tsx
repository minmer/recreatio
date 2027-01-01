/**
 * THE HARNESS PAGE of `app-own-page-check.mjs`: my own works on the shelf, the page of a text, quotations that could be connected, and the places where a
 * passage is picked, over a small made-up library in memory. All texts are invented. The address after `#` is the real one of the app; `probe/<which>`
 * shows one editor alone, `probe/shelf` the entrance of the shelf.
 * Query: apart=1 (the Library is of another group than the texts) · lang · dark=1 · off=1 (the switch is off) · guest=1 (only the public place and the books can be opened)
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/styles/library.css';
import '../../src/app/cogita/cogita.css';
import { FieldEditor } from '../../src/app/cogita/EntityEditor';
import { memoryBase, MemoryStore } from '../../src/app/cogita/memoryBase';
import { CogitaContext, type CogitaCtx } from '../../src/app/cogita/ui';
import { setAppLang } from '../../src/app/core/i18n';
import { holdPage, startTheme } from '../../src/app/core/theme';
import { openLibraries, type OpenLibrary } from '../../src/app/library/library';
import * as Stores from '../../src/app/library/libraryStore';
import ConnectPage from '../../src/app/library/own/ConnectPage';
import { ShelfPage, ShelfTop } from '../../src/app/library/shelf/Shelf';
import { useShelf } from '../../src/app/library/shelf/useShelf';
import VersionPage from '../../src/app/library/versions/VersionPage';
import { PlanEditor } from '../../src/app/scriptorium/PlanEditor';
import { MaterialsEditor } from '../../src/app/scriptorium/sermons/SermonEditors';
import { WritingArea } from '../../src/app/scriptorium/WritingTools';
import { UiHosts } from '../../src/app/ui/dialogs';

const win = window as unknown as Record<string, unknown>, q = new URLSearchParams(location.search), guest = q.get('guest') === '1';
class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}
if (q.get('lang') !== null) setAppLang(q.get('lang') as never, false);
startTheme();
holdPage({ mode: q.get('dark') === '1' ? 'dark' : 'light' });

const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [BOOKS, WRITING, LIT, PUBLIC] = [id(1), id(2), id(3), id(4)], AREA = id(9);
/* 11 letters · 12 song · 13 quotation · 31 homily · 32, 33 when it was spoken · 34 block · 35 book of mine · 36 the same homily again · 37 a sketch · 41 prayer · 51 what was published */
const RIVER = 'Rzeka nie pyta nikogo o drogę, a jednak zawsze trafia do morza';
const block = (loc: string, text: string) => ({ type: 'paragraph', loc, text });
const BODY = `Każdy czegoś szuka.\n\nJak pisał pewien przyjaciel: ${RIVER}. Dobrze jest o tym pamiętać, kiedy wieczorem gaśnie światło, a w domu robi się cicho i trzeba zacząć od nowa.\n\nNiech tak będzie.`;

class Shelf extends MemoryStore {
  beside: Shelf[] = [];
  override peers() { return this.beside; }
  override ready() { return Promise.resolve(); }
  override sync() { return Promise.resolve() as never; }
  override ownsHeavy(one: string) { return this.own(one)?.kind === 'sourcepart'; }
  override async heavy(one: string) { return this.own(one) ?? this.beside.map((s) => s.own(one)).find((e) => e !== undefined) ?? null; }
}
const rows = ([[BOOKS, 'books', false], [WRITING, 'writing', false], [LIT, 'liturgy', false], [PUBLIC, 'books', true]] as const).filter(([l]) => !guest || l === BOOKS || l === PUBLIC);
const shelves = Object.fromEntries(rows.map(([l]) => [l, new Shelf(l, AREA)])) as Record<string, Shelf>;
for (const s of Object.values(shelves)) { s.beside = Object.values(shelves).filter((o) => o !== s); (Stores as never as { __put(s: unknown): void }).__put(s); }
win.__versions = () => ({ versions: [] });

async function fill(): Promise<void> {
  await shelves[BOOKS]!.saveAll([
    { id: id(11), kind: 'work', data: { title: 'Listy znad wody', scheme: 'numbered', language: 'pl', workType: 'book' } },
    { id: id(111), kind: 'sourcetext', data: { work: id(11), scheme: 'numbered', edition: {}, parts: [{ id: id(211), key: 'part-1', label: 'I', order: 0, blocks: 2, words: 30, first: 'nr 1', last: 'nr 2' }] } },
    { id: id(211), kind: 'sourcepart', data: { work: id(11), blocks: [block('nr 1', 'Piszę do ciebie z mostu, na którym stoję od rana.'), block('nr 2', `Powiem ci jedno. ${RIVER}. Reszta przyjdzie sama.`)] } },
    { id: id(12), kind: 'work', data: { title: 'Pieśń o moście', workType: 'song', language: 'pl', lyrics: '1. Stoi most nad rzeką,\nczeka cały dzień.\n\n2. Idą ludzie mostem,\nidzie za nimi cień.' } },
    { id: id(13), kind: 'quote', data: { work: id(11), locator: 'nr 2', text: `${RIVER}.` } }
  ] as never);
  await shelves[PUBLIC]!.saveAll([{ id: id(51), kind: 'publication', data: { of: 'text', source: id(31), title: 'Droga rzeki', publishedAt: '2024-05-06T10:00:00Z', content: { v: 1, text: { id: id(31), kind: 'text', data: { title: 'Droga rzeki', body: BODY } }, deliveries: [], cites: [] } } }] as never);
  if (guest) return;
  await shelves[WRITING]!.saveAll([
    { id: id(31), kind: 'text', data: { title: 'Droga rzeki', body: BODY, status: 'final', textKind: 'homily', date: '2024-05-01' } },
    { id: id(32), kind: 'delivery', data: { texts: [id(31)], date: '2024-05-02', place: 'Zalesie', transcript: `Drodzy moi, ${RIVER.toLowerCase()} i my też.`, recordings: [{ id: 'r', file: { file: 'x', name: 'x.mp3', mime: 'audio/mpeg' } }] } },
    { id: id(33), kind: 'delivery', data: { texts: [id(31)], date: '2025-05-02', place: 'Brzeg', transcript: '[0:00] Kamień leży na dnie.\n\n[0:14] Woda idzie dalej sama.' } },
    { id: id(34), kind: 'text', data: { title: 'O chlebie', use: 'block', status: 'final', plan: [{ id: 'a', text: 'Chleb jest z ziarna.' }, { id: 'b', text: 'Ziarno jest z ziemi.' }] } },
    { id: id(35), kind: 'project', data: { title: 'Książka o wodzie', status: 'done', projectType: 'book' } },
    { id: id(36), kind: 'text', data: { title: 'Rzeka i my', body: BODY.replace('Każdy', 'Zawsze każdy'), status: 'draft', date: '2024-05-01' } },
    { id: id(37), kind: 'text', data: { title: 'Szkic o lesie', body: 'Las.', status: 'draft' } }
  ] as never);
  await shelves[LIT]!.saveAll([{ id: id(41), kind: 'lit_text', data: { id: 'm', entity_type: 'text_resource', title: 'Modlitwa nad wodą', language: 'pl', resource_type: 'prayer', text: 'Panie wody i brzegu, prowadź nas przez dzień i przez noc.', status: 'approved', revision: 1 } }] as never);
}

const FIELDS = { source: { key: 'source', label: 'Fragment', type: 'ref', multi: false, uncertain: false, locator: true, to: ['work', 'quote'] }, sure: { key: 'sure', label: 'Fragment', type: 'ref', multi: false, uncertain: true, locator: true, to: ['work', 'quote'] }, note: { key: 'note', label: 'Notatka', type: 'markup', multi: false, uncertain: false }, blocks: { key: 'blocks', label: 'Bloki', type: 'blocks', multi: false, uncertain: false } } as const;
function Probe({ which, ctx }: { which: string; ctx: CogitaCtx }) {
  const [data, setData] = useState<Record<string, unknown>>({ body: 'Pierwsze zdanie. Drugie zdanie.', plan: [{ id: 'p1', text: 'Zacznij od domu.', depth: 0, kind: 'thought', note: '' }], materials: [{ id: 'm1', kind: 'source', label: 'Listy' }] }), store = shelves[WRITING]!;
  win.__data = data;
  const set = (patch: Record<string, unknown>) => setData((d) => ({ ...d, ...patch }));
  if (which === 'text') return <WritingArea store={store} value={data.body as string} readOnly={false} placeholder="" onChange={(body) => set({ body })} />;
  if (which === 'plan') return <PlanEditor store={store} text={store.own(id(37))!} data={data} set={set} readOnly={false} />;
  if (which === 'materials') return <MaterialsEditor desk={{ store } as never} data={data} set={set as never} commit={set as never} readOnly={false} />;
  const field = FIELDS[which.slice(8) as keyof typeof FIELDS];
  return <CogitaContext.Provider value={ctx}><div className="cg"><FieldEditor field={field as never} raw={data[field.key]} writes onChange={(v) => set({ [field.key]: v })} onOpen={() => undefined} /></div></CogitaContext.Provider>;
}
function OnShelf({ libraries, trail }: { libraries: readonly OpenLibrary[]; trail: readonly string[] | null }) {
  const shelf = useShelf({ ring: {} } as never, libraries);
  return trail === null ? <div id="shelf"><ShelfTop shelf={shelf} /></div> : <ShelfPage shelf={shelf} trail={trail} />;
}

function App({ libraries, ctx }: { libraries: readonly OpenLibrary[]; ctx: CogitaCtx }) {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const on = () => setHash(location.hash); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  const trail = hash.replace(/^#\/workspace\/library\/?/, '').split('/').map(decodeURIComponent);
  if (trail[0] === 'wersje') return <VersionPage libraries={libraries.filter((l) => l.kind === 'books')} trail={trail.slice(1)} />;
  if (trail[0] === 'polaczenia') return <ConnectPage only={trail[1] ?? ''} />;
  if (trail[0] === 'polka') return <OnShelf libraries={libraries} trail={trail.slice(1)} />;
  if (trail[1] === 'shelf') return <OnShelf libraries={libraries} trail={null} />;
  return <div id="probe"><Probe key={trail[1]} which={trail[1] ?? 'text'} ctx={ctx} /></div>;
}
void (async () => {
  win.__names = { [BOOKS]: 'Biblioteka', [WRITING]: 'Teksty', [LIT]: 'Liturgia', [PUBLIC]: 'Publiczna' };
  await fill();
  const libraries = await openLibraries({} as never, rows.map(([libraryId, kind, areaPublic]) => ({ libraryId, kind, areaId: q.get('apart') === '1' && libraryId === WRITING ? id(8) : AREA, epoch: 1, nameSealed: '', createdAt: '', updatedAt: '', writes: true, areaPublic, entries: 1 })) as never);
  win.__stores = shelves; win.__books = shelves[BOOKS];
  /* the fields of a thought stand in a base; it takes some seconds to come up, so only where it is needed */
  const made = !location.hash.includes('/thought-') ? null : await memoryBase({ format: 'recreatio.cogita.course', version: 1, name: 'x', settings: { language: 'pl' }, kinds: [{ ref: '@x/k/s', name: 'S', label: '{title}', fields: [{ key: 'title', label: 'T', type: 'line' }] }], entities: [{ ref: '@x/s/a', kinds: ['@x/k/s'], data: { title: 'A' } }] } as never);
  if (made !== null && 'error' in made) throw new Error(made.error);
  const ctx = { lib: made?.lib, name: 'x', writes: true, keyOf: async () => undefined, keyIn: async () => undefined, me: null, who: null, learner: null } as unknown as CogitaCtx;
  createRoot(document.getElementById('root')!).render(<Catch><UiHosts /><main className="wk-page" id="ready"><App libraries={libraries} ctx={ctx} /></main></Catch>);
})().catch((e: Error) => { document.body.innerHTML = `<pre id="err">${String(e.stack ?? e)}</pre>`; });
