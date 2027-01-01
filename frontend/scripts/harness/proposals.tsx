/**
 * THE HARNESS PAGE of `app-proposals-page-check.mjs`: the Library itself at `#/workspace/library/propozycje`, over a small made-up set of collections in
 * memory. One collection is not in memory: it is opened beside the tab, and the stub of the service refuses it (then the page says so).
 * Every question to the service is written down in `window.__asked`, every call of a writing function of a collection in `window.__written`.
 * Query: lang · dark=1 · off=1 (the switch is off) · leads=0 (a member, who leads nothing) · big=1 (7,000 texts of Liturgia, 10,000 quotations)
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/styles/library.css';
import { MemoryStore } from '../../src/app/cogita/memoryBase';
import { setAppLang } from '../../src/app/core/i18n';
import { holdPage, startTheme } from '../../src/app/core/theme';
import * as Stores from '../../src/app/library/libraryStore';
import { LibraryView } from '../../src/app/library/LibraryView';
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
const [MINE, OPEN, HOURS, DESK, FAR] = [id(1), id(2), id(3), id(4), id(5)], [HOME, STREET] = [id(8), id(9)];
const asked: string[] = [], written: string[] = [];
win.__asked = asked; win.__written = written;
const row = (libraryId: string, kind: string, areaId: string, pub: boolean) => ({ libraryId, kind, areaId, epoch: 1, nameSealed: '', createdAt: '', updatedAt: '', writes: true, areaPublic: pub, areaRuleAt: pub ? '2026-01-01T00:00:00Z' : null, entries: 1 });
const area = (areaId: string, name: string, personal: boolean) => ({ areaId, name, personal, myLevel: q.get('leads') === '0' ? 'read' : 'admin', heldEpochs: 1 });
const answers: Readonly<Record<string, unknown>> = {
  '/workspace/libraries': { libraries: [row(MINE, 'books', HOME, false), row(OPEN, 'books', STREET, true), row(HOURS, 'liturgy', HOME, false), row(DESK, 'writing', HOME, false), row(FAR, 'books', HOME, false)] },
  '/workspace/areas': { areas: [area(HOME, 'Tylko ja', true), area(STREET, 'Ulica', false)] }
};
window.fetch = (async (what: RequestInfo | URL, init?: RequestInit) => {
  const path = String(what instanceof Request ? what.url : what).replace(/^https?:\/\/[^/]+/, '').replace(/\?.*/, ''), at = Object.keys(answers).find((a) => path.endsWith(a));
  asked.push(`${init?.method ?? 'GET'} ${path}`);
  return new Response(JSON.stringify(at === undefined ? { verdict: 'missing' } : answers[at]), { status: at === undefined ? 404 : 200, headers: { 'Content-Type': 'application/json' } });
}) as typeof fetch;

const shelves = Object.fromEntries([[MINE, HOME], [OPEN, STREET], [HOURS, HOME], [DESK, HOME]].map(([l, a]) => [l, new MemoryStore(l!, a!)])) as Record<string, MemoryStore>;
const LINE = 'Rzeka niesie łódź do domu, a wiatr śpiewa nad wodą.';
const book = (n: number, title: string, data = {}) => ({ id: id(n), kind: 'work', data: { workType: 'book', title, language: 'pl', copy: 'print', ...data } });
const psalms = (n: number, title: string, first: string, last: string, edition = {}) => [{ id: id(n), kind: 'work', data: { workType: 'bible', title, language: 'pl', copy: 'print', ...edition } }, { id: id(n + 500), kind: 'sourcetext', data: { work: id(n), scheme: 'bible', edition, parts: [{ id: id(n + 700), key: 'ps', label: 'Psalmy', order: 0, blocks: 3, words: 30, first, last }] } }];
async function fill(): Promise<void> {
  await shelves[MINE]!.saveAll([
    { id: id(300), kind: 'person', data: { personType: 'person', name: 'Anna Bezdat' } }, book(11, 'O rzekach', { authors: [id(300)] }), book(12, 'O wiatrach', { language: '' }), book(13, 'test'), book(14, 'Dzieje miasta', { year: '1901' }), book(15, 'Dzieje miasta', { year: '1955' }),
    { id: id(20), kind: 'quote', data: { work: id(11), text: LINE, locator: 's. 4' } }, { id: id(21), kind: 'quote', data: { work: id(12), text: LINE, locator: 's. 9' } }, { id: id(29), kind: 'quote', data: { work: id(31), text: 'Mój pasterz zna drogę.', locator: 'Ps 23,1' } }, ...psalms(30, 'Biblia Pierwsza', 'Ps 1,1', 'Ps 30,5'), ...psalms(31, 'Biblia Grecka', 'Ps 22,1', 'Ps 22,6', { psalms: 'greek' })
  ] as never);
  await shelves[OPEN]!.saveAll([book(40, 'Książka, o której prawach nikt nic nie zapisał'), { id: id(41), kind: 'sourcetext', data: { work: id(40), scheme: 'pages', edition: {}, parts: [{ id: id(42), key: 'a', label: 'I', order: 0, blocks: 1, words: 40 }] } },
    { id: id(43), kind: 'publication', data: { of: 'text', source: id(60), publishedAt: '2026-05-01T10:00:00Z', sig: 's', content: { v: 1, text: { id: id(60), kind: 'text', data: { title: 'Kazanie o rzece', body: LINE } }, deliveries: [], cites: [] }, files: [] } }] as never);
  await shelves[HOURS]!.saveAll([{ id: id(50), kind: 'lit_work', data: { entity_type: 'work', work_type: 'psalm', numbering_systems: { hebrew: 23, greek: 22 } } }, { id: id(51), kind: 'lit_text', data: { entity_type: 'text_resource', id: 'ps', resource_type: 'psalm', title: 'Psalm 23', language: 'pl', text: 'Mój pasterz zna drogę, niczego mi nie zabraknie.', _refs: [id(50)] } }] as never);
  await shelves[DESK]!.saveAll([{ id: id(60), kind: 'text', data: { title: 'Kazanie o rzece', body: LINE } }, { id: id(61), kind: 'text', data: { title: 'Szkic', body: `Zaczynam od podróży. ${LINE} Tak kończy się dzień i nikt nie pyta o powrót.` } }] as never);
  if (q.get('big') === '1') {
    let seed = 7; const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296, many = Array.from({ length: 6000 }, () => Array.from({ length: 3 + Math.floor(rnd() * 7) }, () => 'aeiouklmnprstwz'[Math.floor(rnd() * 15)]).join(''));
    const say = (n: number) => Array.from({ length: n }, () => many[Math.floor(rnd() ** 2 * 6000)]).join(' '), stamp = { version: 1, epoch: 1, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', publishedAt: null, publishedAs: null };
    shelves[HOURS]!.adopt(Array.from({ length: 7000 }, (_, i) => ({ ...stamp, libraryId: HOURS, id: id(10000 + i), kind: 'lit_text', data: { id: `t${i}`, entity_type: 'text_resource', title: `Tekst ${i}`, language: 'pl', resource_type: 'prayer', text: say(90) } })) as never);
    shelves[MINE]!.adopt(Array.from({ length: 250 }, (_, i) => [{ ...stamp, libraryId: MINE, ...book(20000 + i, `Książka ${i}`) }, ...Array.from({ length: 40 }, (_x, k) => ({ ...stamp, libraryId: MINE, id: id(30000 + i * 40 + k), kind: 'quote', data: { work: id(20000 + i), locator: `s. ${k + 1}`, text: say(20) } }))]).flat() as never);
  }
  /* From here on nobody writes: whoever tries is written down and refused. */
  if (q.get('off') !== '1') for (const s of Object.values(shelves)) for (const w of ['save', 'saveMany', 'saveAll', 'prepareSave', 'remove', 'removeMany', 'removeFiles', 'forget', 'moveTo', 'moveHeavyTo', 'mergeInto', 'markDistinct', 'pinCitations', 'withdraw', 'upload', 'copyFilesTo', 'keepMade', 'refreshAiNow', 'setScope', 'sync']) (s as unknown as Record<string, unknown>)[w] = () => { written.push(w); throw new Error(`written: ${w}`); };
}

function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const on = () => setHash(location.hash); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  return <LibraryView who={{ accountId: 'a' } as never} trail={hash.replace(/^#\/workspace\/library\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)} />;
}
void (async () => {
  win.__names = { [MINE]: 'Moja biblioteka', [OPEN]: 'Biblioteka dla wszystkich', [HOURS]: 'Liturgia', [DESK]: 'Teksty', [FAR]: 'Daleka biblioteka' };
  await fill();
  for (const s of Object.values(shelves)) (Stores as never as { __put(s: unknown): void }).__put(s);
  createRoot(document.getElementById('root')!).render(<Catch><UiHosts /><main className="wk-page" id="ready"><App /></main></Catch>);
})().catch((e: Error) => { document.body.innerHTML = `<pre id="err">${String(e.stack ?? e)}</pre>`; });
