/* i18n-ignore-file — a test harness. */
/**
 * THE HARNESS PAGE of `app-arrangements-page-check.mjs`: arrangements and songbooks in a Scriptorium, over a small invented world in memory. The address
 * after `#` is the real one of the app. Query: lang · dark=1 · off=1 (the switch is off) · read=1 (this person only reads) · link=1 (one text may not be shown)
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/styles/library.css';
import { MemoryStore } from '../../src/app/cogita/memoryBase';
import { setAppLang } from '../../src/app/core/i18n';
import { holdPage, startTheme } from '../../src/app/core/theme';
import { newForm, passageData, placeInput } from '../../src/app/library/forms/kind';
import { setDecide } from '../../src/app/library/forms/rightsSlot';
import { openLibraries, type OpenLibrary } from '../../src/app/library/library';
import * as Stores from '../../src/app/library/libraryStore';
import { todayIn } from '../../src/app/library/liturgy/calendar';
import { placeText } from '../../src/app/library/liturgy/resources';
import { EntitySchema, KIND } from '../../src/app/library/liturgy/schema';
import { SourceReader } from '../../src/app/library/SourceReader';
import { asWording } from '../../src/app/library/versions/version';
import VersionPage from '../../src/app/library/versions/VersionPage';
import * as Scriptorium from '../../src/app/scriptorium/ScriptoriumView';
import { newSongbook } from '../../src/app/scriptorium/songbook/songbook';
import { UiHosts } from '../../src/app/ui/dialogs';

const win = window as unknown as Record<string, unknown>, q = new URLSearchParams(location.search);
class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}
if (q.get('lang') !== null) setAppLang(q.get('lang') as never, false);
startTheme();
holdPage({ mode: q.get('dark') === '1' ? 'dark' : 'light' });

const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [BOOKS, WRITING, LIT] = [id(1), id(2), id(3)], AREA = id(9), READS = q.get('read') === '1';
class Shelf extends MemoryStore {
  beside: Shelf[] = [];
  override peers() { return this.beside; }
  override ready() { return Promise.resolve(); }
  override ownsHeavy(one: string) { return this.own(one)?.kind === 'sourcepart'; }
  override async heavy(one: string) { return this.own(one) ?? this.beside.map((s) => s.own(one)).find((e) => e !== undefined) ?? null; }
  past = new Map<string, unknown[]>();
  override async save(input: Stores.SaveInput) { const had = this.own(input.id ?? ''); if (had !== undefined) this.past.set(had.id, [...(this.past.get(had.id) ?? []), had]); return super.save(input); }
  override async versionLeft(one: string, row: { version: number }) { return ((this.past.get(one) ?? []).find((e) => (e as { version: number }).version === row.version) ?? null) as never; }
}
const shelves = Object.fromEntries([BOOKS, WRITING, LIT].map((l) => [l, new Shelf(l, AREA)])) as Record<string, Shelf>, [books, writing, lit] = [BOOKS, WRITING, LIT].map((l) => shelves[l]!) as [Shelf, Shelf, Shelf];
for (const s of Object.values(shelves)) { s.beside = Object.values(shelves).filter((o) => o !== s); (Stores as never as { __put(s: unknown): void }).__put(s); }
win.__versions = (one: string) => ({ versions: Object.values(shelves).flatMap((s) => (s.past.get(one) ?? []) as { version: number }[]).map((e) => ({ version: e.version })) });

const song = (key: string, title: string, edition: string, words: string) => ({ entity_type: 'text_resource', id: key, title, resource_type: 'hymn', work_id: 'zz.w.lodka', edition_id: edition, language: 'pl', complete: true, text: `Płynie łódka po jeziorze\n${words}\n\nHej, wiosła, hej!\n\nWraca wieczór, świeci zorza\nnad cichym lasem`,
  layout: [{ text: 'Płynie łódka po jeziorze', label: '1', end: 'line' }, { text: words, end: 'stanza' }, { text: 'Hej, wiosła, hej!', kind: 'response', label: 'Ref.', end: 'stanza' }, { text: 'Wraca wieczór, świeci zorza', label: '2', end: 'line' }, { text: 'nad cichym lasem', end: 'stanza' }] });
async function fill(): Promise<void> {
  const block = (loc: string, text: string) => ({ type: 'paragraph', loc, text });
  await books.saveAll([
    { id: id(20), kind: 'textwork', data: { title: 'Woda' } },
    { id: id(21), kind: 'wording', key: 'rzeka-pl', data: { of: [id(20)], title: 'Woda', lang: 'pl', text: 'Woda idzie powoli przez dolinę i nikogo nie budzi.' } },
    { id: id(22), kind: 'wording', data: { of: [id(20)], title: 'Wasser', lang: 'de', text: 'Das Wasser geht langsam durch das Tal und weckt niemanden.', translates: id(21) } },
    { id: id(11), kind: 'work', data: { title: 'Kupiec i rzeka', scheme: 'numbered', language: 'pl', workType: 'book' } },
    { id: id(101), kind: 'sourcetext', data: { work: id(11), scheme: 'numbered', edition: {}, parts: [{ id: id(201), key: 'part-1', label: 'I', order: 0, blocks: 2, words: 30, first: 'nr 1', last: 'nr 2' }] } },
    { id: id(201), kind: 'sourcepart', data: { work: id(11), blocks: [block('nr 1', 'Rzeka płynęła cicho pod mostem.'), block('nr 2', 'Stary kupiec patrzył na wodę i liczył łodzie.')] } },
    { id: id(31), kind: 'work', data: { workType: 'piece', title: 'Łódka', words: id(302) } }, { id: id(32), kind: 'work', data: { workType: 'recording', title: 'Łódka, chór nad jeziorem', piece: id(31) } }, { id: id(33), kind: 'work', data: { workType: 'score', title: 'Łódka na cztery głosy', piece: id(31) } }
  ] as never);
  const entities = [{ entity_type: 'canonical_work', id: 'zz.w.lodka', title: 'Łódka', work_type: 'hymn' }, { entity_type: 'text_edition', id: 'zz.e1', title: 'Śpiewnik znad jeziora', language: 'pl', license: 'invented', permitted_usage: ['private'] }, { entity_type: 'text_edition', id: 'zz.e2', title: 'Śpiewnik leśny', language: 'pl', license: 'invented', permitted_usage: ['private'] },
    song('zz.lodka.1', 'Łódka', 'zz.e1', 'cicho i powoli'), song('zz.lodka.2', 'Łódka (śpiewnik leśny)', 'zz.e2', 'lekko i wesoło')];
  /* the entries a text names (its work, its edition), as an import writes them */
  await lit.saveAll(entities.map((e, i) => { const data = EntitySchema.parse({ schema_version: '2.0', ...placeText(e as never).raw }); return { id: id(299 + i), kind: KIND[data.entity_type], data: i < 3 ? data : { ...data, _refs: [id(299), id(297 + i)] } }; }) as never);
  const at = (one: string) => { const e = books.own(one) ?? lit.own(one)!; return asWording(e, books)!.carrier!; }, today = todayIn('Europe/Warsaw'), later = `${Number(today.slice(0, 4)) + 1}-03-01`;
  const evening = { ...newForm('Wieczór nad rzeką', false), id: id(50) }, days = { ...newForm('Droga', true), id: id(60) }, first = newSongbook('Śpiewnik jeziorny', [id(302)]), second = newSongbook('Śpiewnik obozowy', [id(303)]);
  const place = (n: number, project: string, order: number, data: Record<string, unknown>) => ({ ...placeInput(project, order, data), id: id(n) });
  await writing.saveAll([
    evening, place(51, id(50), 1, { block: 'heading', title: 'Na początek' }), place(52, id(50), 2, { block: 'rubric', line: 'Wszyscy wstają.' }), place(53, id(50), 3, { ...passageData(at(id(21))), number: '1' }),
    place(54, id(50), 4, { ...passageData(at(id(302))), number: '2' }), place(55, id(50), 5, { block: 'words', line: 'Teraz chwila ciszy.' }), place(56, id(50), 6, { ...passageData({ in: 'quote', entry: id(999), rev: 'v0000000000000001' }), title: 'Zamknięty tekst' }),
    days, place(61, id(60), 1, { block: 'rubric', line: 'Na każdy dzień.' }), place(62, id(60), 2, { block: 'words', line: 'Słowo na dzisiaj.', day: today }), place(63, id(60), 3, { ...passageData(at(id(21))), day: later }),
    ...first.inputs.map((e, i) => ({ ...e, id: id(70 + i), data: i === 0 ? e.data : { ...e.data, project: id(70) } })), ...second.inputs.map((e, i) => ({ ...e, id: id(80 + i), data: i === 0 ? e.data : { ...e.data, project: id(80) } }))
  ] as never);
}

const Home = (Scriptorium as never as { __Home: (p: Record<string, unknown>) => ReactNode }).__Home;
function App({ libraries }: { libraries: readonly OpenLibrary[] }) {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const on = () => setHash(location.hash); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  const [part, library, ...trail] = hash.replace(/^#\/workspace\/?/, '').split('/').filter((x) => x !== '').map(decodeURIComponent), me = { ring: {}, accountId: 'x', areas: [] } as never;
  const mine = libraries.find((l) => l.libraryId === library);
  if (part === 'scriptorium') return <Home me={me} who={{}} library={mine!} areas={[]} trail={trail} onChanged={() => undefined} />;
  if (library === 'wersje') return <VersionPage libraries={libraries.filter((l) => l.kind === 'books')} trail={trail} />;
  if (trail[1] === 'tekst') return <SourceReader store={books} library={mine!} workId={trail[0]!} at={trail.slice(2).join('/')} writable={[mine!]} />;
  return <p id="empty">…</p>;
}
void (async () => {
  win.__names = { [BOOKS]: 'Biblioteka', [WRITING]: 'Teksty', [LIT]: 'Pieśni' };
  await fill();
  if (q.get('link') === '1') setDecide((a) => (a.from.in === 'wording' ? { step: 4, why: 'protected', link: 'https://example.org/woda' } : a.there ? { step: 1, why: 'today' } : { step: 5, why: 'absent' }));
  const libraries = await openLibraries({} as never, [[BOOKS, 'books'], [WRITING, 'writing'], [LIT, 'liturgy']].map(([libraryId, kind]) => ({ libraryId, kind, areaId: AREA, epoch: 1, nameSealed: '', createdAt: '', updatedAt: '', writes: !READS, areaPublic: false, entries: 1 })) as never);
  win.__books = books; win.__writing = writing; win.__lit = lit;
  createRoot(document.getElementById('root')!).render(<Catch><UiHosts /><main className="wk-page" id="ready"><App libraries={libraries} /></main></Catch>);
})().catch((e: Error) => { document.body.innerHTML = `<pre id="err">${String(e.stack ?? e)}</pre>`; });
