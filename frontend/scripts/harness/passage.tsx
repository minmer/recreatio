/**
 * THE HARNESS PAGE of `app-passage-view-check.mjs`: an invented novel as an e-book, an invented protected book of which only a description and a passage
 * are public, a psalm with its verses, a sermon as written and as spoken. A made-up service answers `/library/where` and notes every question.
 *
 * Query: free=1 (somebody wrote down that the novel is free) · said=0 (a public collection that keeps no rights: nobody has said on what right the novel stands there) · go=<name of an address below> · lang=en|de|pl · dark=1 · signed=1 (somebody signed in, with the switch on)
 */
import { createRoot } from 'react-dom/client';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import { MemoryStore } from '../../src/app/cogita/memoryBase';
import { setAppLang } from '../../src/app/core/i18n';
import { holdPage, startTheme } from '../../src/app/core/theme';
import { QuoteFigure } from '../../src/app/library/LibraryText';
import { hintsFor, findInCopy } from '../../src/app/library/passage/hints';
import { copyOf } from '../../src/app/library/passage/chapters';
import { dataOfHints } from '../../src/app/library/passage/entry';
import { passagePath } from '../../src/app/library/passage/address';
import { formsIn } from '../../src/app/library/passage/stream';
import { PassagePage } from '../../src/app/library/passage/PassagePage';
import { UiHosts } from '../../src/app/ui/dialogs';

const q = new URLSearchParams(location.search), G = globalThis as never as Record<string, unknown>;
if (q.get('lang') !== null) setAppLang(q.get('lang') as never, false);
startTheme();
holdPage({ mode: q.get('dark') === '1' ? 'dark' : 'light' });
G.__signed = q.get('signed') === '1';
const asked: string[] = [];
G.__asked = asked;

const U = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const L = { open: U(900), closed: U(901) };
const open = new MemoryStore(L.open, U(910)), closed = new MemoryStore(L.closed, U(911));
const stores = new Map([[L.open, open], ...(G.__signed ? [[L.closed, closed] as const] : [])]);
G.__stores = stores;

/* -- an invented novel ------------------------------------------------------------------------------------------------------------------- */
let seed = 7;
const rnd = (): number => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const WHO = 'Marta|Jakub|stary przewoźnik|dziewczyna z młyna|rybak|kowal|listonosz|siostra Marty|wójt|nauczyciel'.split('|');
const DID = 'patrzył na wodę|zapalił lampę|milczał długo|wrócił na brzeg|szukał liny|słuchał wiatru|zamknął okno|wyjął list|policzył deski|poprawił czapkę|spojrzał na most|usiadł na skrzyni'.split('|');
const WHEN = 'nad ranem|po deszczu|o zmierzchu|gdy ucichły dzwony|przed burzą|w samo południe|kiedy opadła mgła|zanim przyszła zima|tamtego wieczoru|bez słowa'.split('|');
const of = <T,>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
const sentence = (): string => { const s = `${of(WHEN)} ${of(WHO)} ${of(DID)}, a ${of(WHO)} ${of(DID)}`; return `${s[0]!.toUpperCase()}${s.slice(1)}.`; };
const SCENE = 'Noc była cicha i ciepła jak oddech, a prom stał przywiązany do pala. Marta postawiła latarnię na deskach i zapytała, kto pierwszy przepłynie rzekę. Nikt jej nie odpowiedział.';
const novel = Array.from({ length: 8 }, (_, c) => ({ key: `text/part00${c}.html`, label: `text/part00${c}.html`, blocks: [
  { type: 'heading' as const, level: 1, text: `Rozdział ${c + 1}` },
  ...Array.from({ length: 24 }, (_, i) => ({ type: 'paragraph' as const, text: c === 3 && i === 11 ? SCENE : Array.from({ length: 2 + Math.floor(rnd() * 5) }, sentence).join(' ') }))
] }));
function text(store: MemoryStore, work: string, id: number, scheme: string, copy: string | undefined, parts: readonly { key: string; label: string; blocks: readonly object[]; first?: string; last?: string }[]): object[] {
  return [
    ...parts.map((p, i) => ({ id: U(id + 1 + i), kind: 'sourcepart', data: { text: U(id), key: p.key, label: p.label, order: i, blocks: p.blocks } })),
    { id: U(id), kind: 'sourcetext', data: { work, scheme, edition: copy === undefined ? {} : { copy }, parts: parts.map((p, i) => ({ id: U(id + 1 + i), key: p.key, label: p.label, order: i, words: 100, ...(p.first === undefined ? {} : { first: p.first, last: p.last }) })) } }
  ];
}
const book = { workType: 'book', publisher: 'Brzeg', place: 'Zalesie', year: '1998' };
const protectedText = { key: 'c1', label: 'I', blocks: [{ type: 'heading', level: 1, text: 'Rozdział 2' }, { type: 'page', page: '31' }, { type: 'paragraph', text: 'Tego zdania nie wolno nikomu pokazać, bo książka jest chroniona.' }, { type: 'paragraph', text: 'Kowal wrócił przed świtem z kluczem do starej śluzy i nie powiedział ani słowa. Woda opadła dopiero w niedzielę.' }, { type: 'paragraph', text: 'Inne chronione zdanie, które też zostaje w domu.' }] };
const copy2 = copyOf([{ ...protectedText, blocks: protectedText.blocks as never }], 'pages', {}), found = findInCopy(copy2, 'Kowal wrócił przed świtem z kluczem do starej śluzy i nie powiedział ani słowa.')!;
const own = '# Nad wodą\n\nRzeka uczy cierpliwości.\n\nKto stoi na brzegu, widzi tylko jeden brzeg[@prom, rozdz. 4].\n\nA kto płynie, widzi oba.';
const start = [
  { id: U(1), kind: 'work', key: 'prom', data: { ...book, title: 'Prom', authors: [U(50)], _merged: [U(9)] } },
  { id: U(50), kind: 'person', data: { givenNames: 'Bożena', surname: 'Wilk' } },
  ...text(open, U(1), 100, 'outline', 'ebook', novel),
  { id: U(2), kind: 'work', key: 'sluza', data: { ...book, title: 'Śluza', authors: [U(50)] } },
  { id: U(3), kind: 'passage', data: dataOfHints(hintsFor(copy2, found), { work: U(2), locator: 's. 31', scene: 'Kowal wraca nocą i milczy.', editions: [{ name: 'Dolina 2003', first: 40, last: 52, page: 41 }] }) },
  { id: U(4), kind: 'work', data: { workType: 'bible', title: 'Przekład nadrzeczny', siglum: 'PN' } },
  ...text(open, U(4), 200, 'bible', undefined, [{ key: 'ps22', label: 'Psalm 22', first: 'Ps 22,1', last: 'Ps 22,4', blocks: [1, 2, 3, 4].map((n) => ({ type: 'verse', loc: `Ps 22,${n}`, text: `Werset ${n} wymyślonego psalmu o wodzie, dwa razy dłuższy.` })) }]),
  { id: U(5), kind: 'text', data: { title: 'Nad wodą', textType: 'homilia', date: '2024-05-12', status: 'final', body: own } },
  { id: U(6), kind: 'delivery', data: { texts: [U(5)], date: '2024-05-12', place: 'Zalesie', transcript: '[0:00] Rzeka uczy cierpliwości.\n\n[14:32] A kto płynie, widzi oba brzegi.\n\n[16:00] Amen.' } },
  { id: U(7), kind: 'quote', data: { work: U(1), text: 'Noc była cicha i ciepła jak oddech, a prom stał przywiązany do pala.' } },
  { id: U(8), kind: 'quote', data: { work: U(2), locator: 's. 31', text: `Woda szła powoli. ${'Fala za falą wracała do brzegu i odchodziła. '.repeat(40)}Koniec długiego cytatu.` } }
];
open.adopt(start.map((e, i) => ({ libraryId: L.open, version: 1, epoch: 1, createdAt: '2026-01-01T00:00:00Z', updatedAt: `2026-01-01T00:00:${String(i % 60).padStart(2, '0')}Z`, publishedAt: null, publishedAs: null, ...e })) as never);
/* A visitor is never sent the records; that the words came at all says that they may be read. */
open.keepsRights = q.get('said') !== '0';
if (q.get('free') === '1') open.adopt([...open.all(), { libraryId: L.open, version: 1, epoch: 1, createdAt: '', updatedAt: '', publishedAt: null, publishedAs: null, id: U(60), kind: 'rights', data: { of: U(1), state: 'free', reason: 'expired' } }] as never);
/* the parts of a text lie beside the store on the service; here they lie in it */
open.heavyMany = (ids) => { asked.push('part'); return Promise.resolve(ids.map((id) => open.own(id) ?? null)); };
closed.adopt(([{ id: U(300), kind: 'work', data: { ...book, title: 'Prywatna' } }]).map((e) => ({ libraryId: L.closed, version: 1, epoch: 1, createdAt: '', updatedAt: '', publishedAt: null, publishedAs: null, ...e })) as never);

window.fetch = async (url) => {
  const at = new URL(String(url), 'https://recreatio.pl'), json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  asked.push(at.pathname);
  if (q.get('go') === 'offline') throw new TypeError('Failed to fetch');
  if (at.pathname.endsWith('/library/where')) return json({ found: (at.searchParams.get('ids') ?? '').split(',').flatMap((id) => { const s = [...stores.values()].find((x) => x.own(id) !== undefined); return s === undefined ? [] : [{ entryId: id, libraryId: s.libraryId }]; }) });
  return json({ libraries: [] });
};

const words = (s: string) => { const f = formsIn(s); return { first: f.slice(0, 6), last: f.slice(-6) }; };
const WAYS: Record<string, string> = {
  scene: passagePath({ id: U(1), place: 'rozdz. 4', ...words(SCENE), in: L.open }),
  moved: passagePath({ id: U(1), place: 'rozdz. 6', ...words(SCENE) }),
  changed: passagePath({ id: U(1), place: 'rozdz. 4, ak. 12', first: ['noc', 'byla', 'glosna'], last: [] }),
  gone: passagePath({ id: U(1), place: 'rozdz. 40', first: ['noc', 'byla', 'glosna'], last: [] }),
  protected: passagePath({ id: U(3), place: '', first: [], last: [], in: L.open }),
  bare: passagePath({ id: U(2), place: 's. 31', first: [], last: [], in: L.open }),
  merged: passagePath({ id: U(9), place: 'rozdz. 4', ...words(SCENE), in: L.open }),
  psalm: passagePath({ id: U(4), place: 'Ps 22,2a', first: [], last: [] }),
  written: passagePath({ id: U(5), place: 'ak. 3', first: [], last: [] }),
  spoken: passagePath({ id: U(6), place: '14:40', first: [], last: [] }),
  quote: passagePath({ id: U(7), place: '', first: [], last: [] }),
  long: passagePath({ id: U(8), place: '', first: [], last: [] }),
  closed: passagePath({ id: U(300), place: 'rozdz. 1', first: [], last: [], in: L.open }),
  deleted: passagePath({ id: U(301), place: 'rozdz. 1', first: [], last: [], in: L.open }),
  never: passagePath({ id: U(302), place: 'rozdz. 1', first: [], last: [], in: L.open }),
  offline: passagePath({ id: U(1), place: 'rozdz. 4', first: [], last: [] })
};
const go = q.get('go') ?? 'scene', href = WAYS[go] ?? WAYS.scene!;
G.__open = open;
G.__href = href;
const [path, query] = href.slice(2).split('?'), tail = path!.split('/').map(decodeURIComponent);
history.replaceState(null, '', `${location.pathname}${location.search}#/${path}${query === undefined ? '' : `?${query}`}`);
createRoot(document.getElementById('root')!).render(
  <>
    <div className="wk-root wk-public"><main className="wk-main">{go === 'button' ? <QuoteFigure entry={open.own(U(7))!} look={open} /> : <PassagePage address={{ route: 'passage', slug: tail[1]!, tail: tail.slice(2) } as never} />}</main></div>
    <UiHosts />
  </>
);
