/**
 * THE HARNESS PAGE of `app-fetch-view-check.mjs`: a passage in its versions. An invented edition with a text, an invented psalm of a breviary, a sermon
 * with its readings; the templates of `fixtures/fetch-sources.json` and made-up websites that answer them. Every question to anybody is noted.
 *
 * Query: go=ladder|visitor|sermon|card|quote|admin · place= · app=1 (the app on a phone) · me=1 (the operator) · signed=1 · bad=1 (websites that attack)
 *        · away=1 (websites do not answer) · slow=1 · lang · dark=1 · none=1 (a service from before)
 */
import { createRoot } from 'react-dom/client';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/styles/library.css';
import { MemoryStore } from '../../src/app/cogita/memoryBase';
import { setAppLang } from '../../src/app/core/i18n';
import { holdPage, startTheme } from '../../src/app/core/theme';
import { Ladder } from '../../src/app/library/fetch/Ladder';
import { PlaceOpen } from '../../src/app/library/fetch/PlaceOpen';
import { SourcesAdmin } from '../../src/app/library/fetch/SourcesAdmin';
import { readTemplate } from '../../src/app/library/fetch/template';
import { QuoteFigure } from '../../src/app/library/LibraryText';
import { PassagePage } from '../../src/app/library/passage/PassagePage';
import { passagePath } from '../../src/app/library/passage/address';
import { markOf } from '../../src/app/library/versions/revision';
import { ReferenceCard } from '../../src/app/refs/ReferenceCard';
import { TextArticle } from '../../src/app/scriptorium/TextArticle';
import { UiHosts } from '../../src/app/ui/dialogs';
import vectors from '../fixtures/fetch-sources.json';
import { COUNT, world } from '../fixtures/fetch-pages.mjs';

const q = new URLSearchParams(location.search), G = globalThis as never as Record<string, unknown>;
if (q.get('lang') !== null) setAppLang(q.get('lang') as never, false);
startTheme();
holdPage({ mode: q.get('dark') === '1' ? 'dark' : 'light' });
G.__signed = q.get('signed') === '1';

/* -- the libraries ----------------------------------------------------------------------------------------------------- */
const U = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
class Shelf extends MemoryStore { override ownsHeavy(one: string) { return this.own(one)?.kind === 'sourcepart'; } override async heavy(one: string) { return this.own(one) ?? null; } override heavyMany(ids: readonly string[]) { return Promise.resolve(ids.map((id) => this.own(id) ?? null)) as never; } }
const store = new Shelf(U(900), U(910));
const lines = ['Rzeka płynie spokojnie, *', 'a brzeg jej słucha.', 'Latarnia świeci w nocy, *', 'nikt nie zabłądzi.'], psalm = lines.map((l) => l.replace(' *', '')).join(' ');
let at = 0;
const units = lines.map((l, i) => { const w = l.replace(' *', ''), from = psalm.indexOf(w, at); at = from + w.length; return { id: `u${i}`, at: from, to: at, end: i % 2 === 0 ? 'mediant' : 'verse', verse: Math.floor(i / 2) + 1 }; });
const start = [
  { id: U(1), kind: 'work', data: { workType: 'bible', title: 'Przekład nadrzeczny', siglum: 'PN' } },
  { id: U(100), kind: 'sourcetext', data: { work: U(1), scheme: 'bible', edition: {}, parts: [{ id: U(101), key: 'ps23', label: 'Psalm 23', order: 0, blocks: 6, words: 60, first: 'Ps 23,1', last: 'Ps 23,6' }] } },
  { id: U(101), kind: 'sourcepart', data: { text: U(100), key: 'ps23', label: 'Psalm 23', order: 0, blocks: [1, 2, 3, 4, 5, 6].map((n) => ({ type: 'verse', loc: `Ps 23,${n}`, text: `Wiersz ${n} wymyślonego psalmu o promie.` })) } },
  { id: U(2), kind: 'work', data: { workType: 'bible', title: 'Przekład bez tekstu', siglum: 'PB' } },
  { id: U(3), kind: 'quote', data: { work: U(2), locator: 'Łk 10,30-37', text: 'Krótki cytat, który widzą wszyscy.' } },
  { id: U(4), kind: 'text', data: { title: 'O rzece', textType: 'homilia', readings: 'Iz 40,1-3; Ps 23; Łk 10,30-37', body: 'Kto stoi na brzegu, widzi jeden brzeg.' } },
  { id: U(5), kind: 'lit_work', data: { id: 'work.made-up.7', entity_type: 'canonical_work', title: 'Psalm 23', work_type: 'psalm', numbering_systems: { hebrew: 23, vulgate: 22 } } },
  { id: U(6), kind: 'lit_edition', data: { id: 'edition.x', entity_type: 'text_edition', title: 'Modlitewnik nadrzeczny', language: 'pl' } },
  { id: U(7), kind: 'lit_text', data: { id: 'text.made-up.7', entity_type: 'text_resource', resource_type: 'psalm', title: 'Psalm 23', language: 'pl', text: psalm, status: 'approved', revision: 1, complete: true, work_id: 'work.made-up.7', edition_id: 'edition.x', layout: { on: markOf(psalm).rev, units }, _refs: [U(5), U(6)] } },
  { id: U(8), kind: 'work', data: { workType: 'book', title: 'Prom nad rzeką', authors: [U(9)] } },
  { id: U(9), kind: 'person', data: { givenNames: 'Bożena', surname: 'Wilk' } }
];
store.adopt(start.map((e) => ({ libraryId: U(900), version: 1, epoch: 1, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', publishedAt: null, publishedAs: null, ...e })) as never);
G.__stores = new Map([[U(900), store]]);
G.__store = store;

/* -- the service and the websites ------------------------------------------------------------------------------------------ */
const asked: string[] = [], service: string[] = [], sent: unknown[] = [];
G.__asked = asked; G.__service = service; G.__sent = sent;
const good = vectors.good as Record<string, unknown>[];
const T = Object.fromEntries(good.map((g) => [g.key as string, readTemplate(g).template!]));
Object.assign(COUNT, { Isa: { 40: 31 } });
const options = q.get('bad') === '1'
  ? { inside: (v: number) => `Wiersz ${v}<script>window.__hit=1</script><img src="https://evil.example/x.png" onerror="window.__hit=2"><iframe src="https://evil.example"></iframe><b style="position:fixed;inset:0" onclick="window.__hit=3"> &lt;img src=x onerror=window.__hit=4&gt; [link](javascript:window.__hit=5) \u202e **koniec**</b>` } : {};
const reply = world(T, asked, options);
const answer = async (url: string) => {
  if (q.get('slow') === '1') await new Promise((r) => { setTimeout(r, 1500); });
  if (q.get('away') === '1') throw new TypeError('Failed to fetch');
  return reply(url);
};
G.__app = async (url: string) => { try { return await answer(url); } catch { return 'net'; } };
let rows = (q.get('go') === 'admin' && q.get('filled') !== '1' ? [] : good).map((body, i) => ({ body: body as Record<string, unknown>, version: 1, position: i + 1, says: null as unknown, checked: { ok: true, at: '2026-12-31T10:00:00Z' } as { ok: boolean; at: string } | undefined }));
const me = q.get('me') === '1';
const forOthers = (r: (typeof rows)[number]) => { const b = { ...r.body }; delete b.expects; if (b.use === 'allowed' && r.checked?.ok === true) return { ...b, checked: r.checked }; delete b.read; delete b.allowed; return { ...b, use: 'link' }; };
window.fetch = async (url, init) => {
  const u = new URL(String(url), 'https://recreatio.pl'), json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  if (u.hostname.endsWith('.example.org') || u.hostname.endsWith('.example.com')) {
    sent.push({ url: String(url), credentials: init?.credentials, referrerPolicy: init?.referrerPolicy, cache: init?.cache, headers: init?.headers ?? null });
    const r = await answer(String(url));
    return new Response(r.bytes as never, { status: r.status, headers: { 'Content-Type': r.type } });
  }
  service.push(`${init?.method ?? 'GET'} ${u.pathname}`);
  if (u.pathname.endsWith('/library/fetch-sources')) return json(q.get('none') === '1' ? { served: false, operator: false, sources: [] } : { served: true, operator: me, sources: rows.map((r) => (me ? { ...r, body: { ...r.body, ...(r.checked === undefined ? {} : { checked: r.checked }) } } : { body: forOthers(r) })) });
  const key = /fetch-sources\/([^/?]+)(\/check)?/.exec(u.pathname);
  if (key !== null) {
    const had = rows.find((r) => r.body.key === key[1]);
    if (init?.method === 'DELETE') { rows = rows.filter((r) => r !== had); return json({ removed: true }); }
    const said = JSON.parse(String(init?.body)) as { body?: Record<string, unknown>; ok?: boolean; rows?: unknown; expects?: unknown; version: number; open?: boolean };
    if ((had?.version ?? 0) !== said.version) return json({ error: 'changed', verdict: 'changed' }, 409);
    if (key[2] !== undefined) { had!.checked = { ok: said.ok!, at: '2026-12-31T12:00:00Z' }; had!.says = said.rows; had!.version += 1; if (said.expects != null) had!.body = { ...had!.body, expects: said.expects }; return json({ version: had!.version }); }
    if (said.body!.use === 'allowed' && had?.body.use !== 'allowed' && said.open !== true) return json({ error: 'only the switch', verdict: 'open' }, 409);
    if (had === undefined) rows.push({ body: said.body!, version: 1, position: rows.length + 1, says: null, checked: undefined }); else Object.assign(had, { body: said.body!, version: had.version + 1, checked: undefined, says: null });
    return json({ version: 1 });
  }
  if (u.pathname.endsWith('/library/where')) return json({ found: (u.searchParams.get('ids') ?? '').split(',').flatMap((id) => (store.own(id) === undefined ? [] : [{ entryId: id, libraryId: U(900) }])) });
  return json({ libraries: [] });
};
G.__vectors = vectors;

const go = q.get('go') ?? 'ladder', place = q.get('place') ?? 'Ps 23';
function page() {
  switch (go) {
    case 'visitor': case 'novel': {
      const href = passagePath({ id: go === 'novel' ? U(8) : U(1), place: go === 'novel' ? 't. 1, rozdz. 4' : place, first: [], last: [] }), tail = href.slice(2).split('?')[0]!.split('/').map(decodeURIComponent);
      return <PassagePage address={{ route: 'passage', slug: tail[1]!, tail: tail.slice(2) } as never} />;
    }
    case 'sermon': return <TextArticle entry={store.own(U(4))! as never} look={store as never} />;
    case 'card': return <ReferenceCard reference={{ ok: true, ref: 'b:x', part: 'bibliotheca', library: U(900), id: U(3), title: 'O pomocy', definition: '', origin: 'Przekład bez tekstu, Łk 10,30-37', text: 'Krótki cytat, który widzą wszyscy.', sources: [], href: '#', passage: { place: 'Łk 10,30-37', psalms: '', quoted: 'Przekład bez tekstu' } }} />;
    case 'quote': return <QuoteFigure entry={store.own(U(3))!} look={store} />;
    case 'admin': return <SourcesAdmin />;
    case 'open': return <p><PlaceOpen text={place} /></p>;
    default: return <Ladder place={place} />;
  }
}
createRoot(document.getElementById('root')!).render(<><div className="wk-root"><main className="wk-main" style={{ padding: 12 }}>{page()}</main></div><UiHosts /></>);
