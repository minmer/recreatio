/**
 * THE HARNESS PAGE of `app-versions-page-check.mjs`: the page of a text and the reader, over a small made-up library in memory. The texts are
 * invented, but for Latin words of Augustine and one psalm of Wujek (both long free). The address after `#` is the real one of the app.
 * Query: lang · dark=1 · free=1 (own translations allowed) · off=1 (the switch is off) · big=1 (7,000 texts of Liturgia, 250 books)
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/styles/library.css';
import { MemoryStore } from '../../src/app/cogita/memoryBase';
import { setAppLang } from '../../src/app/core/i18n';
import { holdPage, startTheme } from '../../src/app/core/theme';
import { openLibraries, type OpenLibrary } from '../../src/app/library/library';
import * as Stores from '../../src/app/library/libraryStore';
import { QuoteFigure } from '../../src/app/library/LibraryText';
import { SourceReader } from '../../src/app/library/SourceReader';
import { markOf } from '../../src/app/library/versions/revision';
import { setMayTranslate } from '../../src/app/library/versions/rightsSlot';
import { VersionsLink } from '../../src/app/library/versions/VersionsLink';
import VersionPage from '../../src/app/library/versions/VersionPage';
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
const [BOOKS, WRITING, LIT, BASE] = [id(1), id(2), id(3), id(4)], AREA = id(9);
const ID = { confessions: id(11), letters: id(12), catechism: id(13), wujek: id(14), novel: id(15), textwork: id(20), latin: id(21), polish: id(22), quote: id(23), sermon: id(31), psalm: id(41), pointer: id(24), strophes: id(25) };
win.__ids = ID;

const LATIN = 'Fecisti nos ad te et inquietum est cor nostrum, donec requiescat in te.', POLISH = 'Niecierpliwe jest wiosło nasze, dopóki nie dobije w Porcie.';
const block = (loc: string | undefined, text: string) => ({ type: 'paragraph', ...(loc === undefined ? {} : { loc }), text });
const PSALM = [block('Ps 22,1', 'Pan mię rządzi, a niczego mi nie dostanie;'), block('Ps 22,2', 'na miejscu paszej tam mię posadził. Nad wodą posilenia wychował mię,'), block('Ps 22,3', 'duszę moję nawrócił. Prowadził mię szcieżkami sprawiedliwości dla imienia swego.')];
const texts: [string, string, readonly unknown[], string?, string?][] = [
  [ID.confessions, 'numbered', [block('nr 1', `Wielki jesteś, Panie. ${LATIN}`), block('nr 2', 'Da mihi scire et intellegere.')], 'nr 1', 'nr 2'],
  [ID.letters, 'numbered', [block('nr 3', 'Przyjaciel pisze do przyjaciela o drodze i o domu.'), block('nr 4', `Jak mówi Augustyn: ${POLISH} Tak i my idziemy.`)], 'nr 3', 'nr 4'],
  [ID.catechism, 'numbered', [block('nr 30', `Człowiek szuka. ${POLISH.replace('Porcie', 'Porcie7')} Dlatego pyta.`), block('nr 31', 'Droga prowadzi przez świat.')], 'nr 30', 'nr 31'],
  [ID.wujek, 'bible', PSALM, 'Ps 22,1', 'Ps 22,3'],
  [ID.novel, 'outline', [block(undefined, 'Rzeka płynęła cicho pod mostem.'), block(undefined, 'Stary kupiec patrzył na wodę i liczył łodzie, które wracały do portu.')]]
];
const manifest = (work: string, scheme: string, n: number, first?: string, last?: string) => ({ id: id(100 + n), kind: 'sourcetext', data: { work, scheme, edition: {}, parts: [{ id: id(200 + n), key: `part-${n}`, label: 'I', order: 0, blocks: 2, words: 40, ...(first === undefined ? {} : { first, last }) }] } });

class Shelf extends MemoryStore {
  beside: Shelf[] = [];
  override peers() { return this.beside; }
  override ready() { return Promise.resolve(); }
  override ownsHeavy(one: string) { return this.own(one)?.kind === 'sourcepart'; }
  override async heavy(one: string) { return this.own(one) ?? this.beside.map((s) => s.own(one)).find((e) => e !== undefined) ?? null; }
  /* the earlier states, as the service would hand them out */
  past = new Map<string, unknown[]>();
  override async save(input: Stores.SaveInput) { const had = this.own(input.id ?? ''); if (had !== undefined) this.past.set(had.id, [...(this.past.get(had.id) ?? []), had]); return super.save(input); }
  override async versionLeft(one: string, row: { version: number }) { return ((this.past.get(one) ?? []).find((e) => (e as { version: number }).version === row.version) ?? null) as never; }
}
/* pub=1: the library of the books is public, a private one stands beside it · pub=2: the books are private, the kept sentence lies in a public library */
const pub = q.get('pub'), OTHER = '00000000-0000-4000-8000-000000000977';
const shelves = Object.fromEntries([BOOKS, WRITING, LIT, BASE, ...(pub === null ? [] : [OTHER])].map((l) => [l, new Shelf(l, AREA)])) as Record<string, Shelf>;
for (const s of Object.values(shelves)) { s.beside = Object.values(shelves).filter((o) => o !== s); (Stores as never as { __put(s: unknown): void }).__put(s); }
win.__versions = (one: string) => ({ versions: Object.values(shelves).flatMap((s) => (s.past.get(one) ?? []) as { version: number }[]).map((e) => ({ version: e.version })) });

async function fill(): Promise<void> {
  const work = (one: string, title: string, scheme: string, language: string) => ({ id: one, kind: 'work', data: { title, scheme, language, workType: scheme === 'bible' ? 'bible' : 'book' } });
  await shelves[BOOKS]!.saveAll([
    work(ID.confessions, 'Confessiones', 'numbered', 'la'), work(ID.letters, 'Listy z drogi', 'numbered', 'pl'), work(ID.catechism, 'Mały katechizm', 'numbered', 'pl'), work(ID.wujek, 'Biblia Wujka', 'bible', 'pl'), work(ID.novel, 'Kupiec i rzeka', 'outline', 'pl'),
    ...texts.flatMap(([one, scheme, blocks, first, last], n) => [manifest(one, scheme, n, first, last), { id: id(200 + n), kind: 'sourcepart', data: { work: one, blocks } }]),
    { id: ID.textwork, kind: 'textwork', data: { title: 'Niecierpliwe wiosło' } },
    { id: ID.latin, kind: 'wording', data: { of: [ID.textwork], lang: 'la', from: { in: 'source', work: ID.confessions, locator: 'nr 1', words: [4, 16], ...markOf(LATIN) } } },
    { id: ID.polish, kind: 'wording', data: { of: [ID.textwork], lang: 'pl', text: POLISH, translates: ID.latin, places: [{ id: 'p1', work: ID.letters, locator: 'nr 4', role: 'quoted' }, { id: 'p2', work: ID.confessions, locator: '', role: 'quoted', after: 'p1' }] } },
    { id: ID.quote, kind: 'quote', data: { work: ID.catechism, locator: 'nr 30', text: 'Niecierpliwe jest wiosło nasze,\ndopóki nie dobije w Porcie' } },
    { id: ID.pointer, kind: 'wording', data: { title: 'Droga i dom', lang: 'pl', from: { in: 'source', work: ID.letters, locator: 'nr 3', ...markOf('Przyjaciel pisze do przyjaciela o drodze i o domu.') } } }
  ] as never);
  await shelves[WRITING]!.saveAll([{ id: ID.sermon, kind: 'text', data: { title: 'Kazanie o drodze', body: `# Droga\n\nKażdy czegoś szuka.\n\nAugustyn pisze [@${ID.quote}]. A ja mówię tak: niecierpliwe jest wiosło człowieka, póki nie dobije w Porcie, Panie.` } }] as never);
  if (pub === '2') { const b = shelves[BOOKS]!, it = b.own(ID.polish)!; await shelves[OTHER]!.saveAll([{ id: it.id, kind: it.kind, data: { lang: 'pl', text: POLISH } }] as never); await b.remove(ID.polish); }
  const lit = 'Pan mię prowadzi i niczego mi nie braknie; na miejscu pastwiska tam mię posadził. Nad wodą posilenia wychował mię, duszę moję nawrócił.';
  const cut = [lit.indexOf(';') + 1, lit.indexOf('Nad') - 1, lit.indexOf('duszę') - 1, lit.length];
  await shelves[LIT]!.saveAll([{ id: ID.psalm, kind: 'lit_text', data: { id: 'ps-22', entity_type: 'text_resource', title: 'Psalm 23', language: 'pl', resource_type: 'psalm', text: lit, status: 'approved', revision: 1, work_id: 'w', edition_id: 'e',
    layout: { on: markOf(lit).rev, units: [{ id: 'a', at: 0, to: cut[0], end: 'mediant', verse: 1 }, { id: 'b', at: cut[0]! + 1, to: cut[1], end: 'verse', verse: 1 }, { id: 'c', at: cut[1]! + 1, to: cut[2], end: 'mediant', verse: 2 }, { id: 'd', at: cut[2]! + 1, to: cut[3], end: 'verse', verse: 2 }] } } }] as never);
  /* the record of an import names every text it brought; nothing has been made of them by that */
  await shelves[LIT]!.saveAll([{ id: id(61), kind: 'lit_import', data: { title: '2027-01-01T01:20:42.196Z', records: [{ action: 'create', entryId: ID.polish }], note: `[@${ID.polish}]` } }] as never);
  await shelves[BASE]!.saveAll([{ id: id(51), kind: 'entity', data: { name: 'Wieża: wiosło człowieka', text: `Zobacz [@${ID.polish}]` } }] as never);
  if (q.get('big') !== '1') return;
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, many = Array.from({ length: 6000 }, () => Array.from({ length: 3 + Math.floor(rnd() * 7) }, () => 'aeiouklmnprstwz'[Math.floor(rnd() * 15)]).join(''));
  const say = (n: number) => Array.from({ length: n }, () => many[Math.floor(rnd() ** 2 * 6000)]).join(' ');
  await shelves[LIT]!.saveMany(Array.from({ length: 7000 }, (_, i) => ({ id: id(10000 + i), kind: 'lit_text', data: { id: `t${i}`, entity_type: 'text_resource', title: `Tekst ${i}`, language: 'pl', resource_type: 'prayer', text: say(90), status: 'approved', revision: 1, work_id: 'w', edition_id: 'e' } })) as never);
  await shelves[BOOKS]!.saveMany(Array.from({ length: 250 }, (_, i) => [work(id(20000 + i), `Książka ${i}`, 'pages', 'pl'), ...Array.from({ length: 8 }, (_x, k) => ({ id: id(30000 + i * 10 + k), kind: 'quote', data: { work: id(20000 + i), locator: `s. ${k + 1}`, text: say(35) } }))]).flat() as never);
}

function App({ libraries }: { libraries: readonly OpenLibrary[] }) {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const on = () => setHash(location.hash); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  const trail = hash.replace(/^#\/workspace\/library\/?/, '').split('/').map(decodeURIComponent), books = libraries.find((l) => l.libraryId === BOOKS)!;
  if (trail[0] === 'wersje') return <VersionPage libraries={libraries.filter((l) => l.kind === 'books')} trail={trail.slice(1)} />;
  if (trail[2] === 'tekst') return <SourceReader store={shelves[BOOKS]!} library={books} workId={trail[1]!} at={trail.slice(3).join('/')} writable={[books]} />;
  const entry = shelves[BOOKS]!.own(ID.quote)!;
  return <div id="quote"><QuoteFigure entry={entry} look={shelves[BOOKS]!} /><VersionsLink entryId={entry.id} /></div>;
}
void (async () => {
  if (q.get('free') === '1') setMayTranslate(() => ({ yes: true, why: '' }));
  win.__names = { [BOOKS]: 'Biblioteka', [WRITING]: 'Teksty', [LIT]: 'Liturgia', [BASE]: 'Baza', [OTHER]: 'Druga' };
  await fill();
  const libraries = await openLibraries({} as never, [[BOOKS, 'books'], [WRITING, 'writing'], [LIT, 'liturgy'], [BASE, 'knowledge'], ...(pub === null ? [] : [[OTHER, 'books']])].map(([libraryId, kind]) => ({ libraryId, kind, areaId: AREA, epoch: 1, nameSealed: '', createdAt: '', updatedAt: '', writes: true, areaPublic: libraryId === (pub === '1' ? BOOKS : pub === '2' ? OTHER : ''), areaRuleAt: '2026-01-01', entries: 1 })) as never);
  win.__stores = shelves; win.__books = shelves[BOOKS];
  win.__mark = markOf;
  createRoot(document.getElementById('root')!).render(<Catch><UiHosts /><main className="wk-page" id="ready"><App libraries={libraries} /></main></Catch>);
})().catch((e: Error) => { document.body.innerHTML = `<pre id="err">${String(e.stack ?? e)}</pre>`; });
