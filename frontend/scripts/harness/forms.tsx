/* i18n-ignore-file — a test harness. */
/**
 * THE HARNESS PAGE of `app-forms-page-check.mjs`: the breviary as a form beside the present one, over an invented breviary in memory. The address after
 * `#` is the real one of the app. Query: lang · dark=1 · off=1 (the switch is off) · big=1 (7,100 texts, 10,200 uses) · date (the day of the clock)
 *
 * With `site` there is an invented website with the prayer of the hours (template of `fixtures/fetch-sources.json`): site=me (only the operator reads it here) · all (allowed for
 * everybody, also in a browser) · link (only a link); me=1 the operator · app=1 the app on a phone. `__site.psalms` = other psalms there; `__asked`: what it was asked.
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/styles/library.css';
import { MemoryStore } from '../../src/app/cogita/memoryBase';
import { setAppLang } from '../../src/app/core/i18n';
import { holdPage, startTheme } from '../../src/app/core/theme';
import BreviaryPage from '../../src/app/library/forms/BreviaryPage';
import { openLibraries, type OpenLibrary } from '../../src/app/library/library';
import * as Stores from '../../src/app/library/libraryStore';
import { contextOf } from '../../src/app/library/liturgy/calendar';
import { composeOffice } from '../../src/app/library/liturgy/compose';
import { LiturgyHome } from '../../src/app/library/liturgy/LiturgyHome';
import { placeText } from '../../src/app/library/liturgy/resources';
import { roomOfStore } from '../../src/app/library/liturgy/rooms';
import { EntitySchema, KIND } from '../../src/app/library/liturgy/schema';
import { UiHosts } from '../../src/app/ui/dialogs';
import vectors from '../fixtures/fetch-sources.json';
import { inventedBreviary } from '../fixtures/invented-breviary.mjs';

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
const LIT = id(3), AREA = id(9);
class Shelf extends MemoryStore {
  beside: Shelf[] = [];
  override peers() { return this.beside; }
  override ready() { return Promise.resolve(); }
}
const lit = new Shelf(LIT, AREA), all = [lit];
for (const s of all) (Stores as never as { __put(s: unknown): void }).__put(s);

function App({ libraries }: { libraries: readonly OpenLibrary[] }) {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const on = () => setHash(location.hash); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  const trail = hash.replace(/^#\/workspace\/library\/?/, '').split('/').filter((x) => x !== '').map(decodeURIComponent), me = { ring: {}, accountId: 'x' } as never;
  if (trail[0] === undefined) return <p id="empty">…</p>;
  if (trail[0] === 'brewiarz') return <BreviaryPage me={me} libraries={libraries} trail={trail.slice(1)} />;
  return <LiturgyHome me={me} library={libraries.find((l) => l.libraryId === trail[0])!} trail={trail.slice(1)} settings={() => null} />;
}
/* -- an invented website ------------------------------------------------------------------------------------------------- */
const asked: string[] = [], service: string[] = [], site: { psalms: number[] | null } = { psalms: null };
win.__asked = asked; win.__service = service; win.__site = site;
/** Every word of the website has "obc" in it, so that it can be found wherever it should not be. */
function website(): void {
  const latin2 = (s: string) => Uint8Array.from([...s].map((c) => (c === 'ś' ? 0xb6 : c === 'ń' ? 0xf1 : c.charCodeAt(0)))), OURS: Record<string, string> = { lauds: 'lauds', vespers: 'vespers', night: 'compline' };
  const answer = (url: string) => {
    asked.push(url);
    const m = /\/[ivx]+_(\d\d)\/(\d\d)(\d\d)\/(\w+)\.php3$/.exec(url)!, date = `20${m[1]}-${m[3]}-${m[2]}`;
    const entities = roomOfStore(lit as never).room.entities, by = new Map(entities.map((e) => [e.id, e as unknown as Record<string, unknown>])), c = composeOffice(date, OURS[m[4]!] as never, contextOf(entities, '', ''), entities);
    /* the psalms of our own hour, read here in another way than the app does it */
    const said = site.psalms?.map((n) => `Psalm ${n}`) ?? c.slots.filter((s) => s.name.startsWith('psalmody')).map((s) => { const r = by.get(s.canonicalResourceId ?? '')!; return `${r.resource_type === 'canticle' ? 'Pieśń' : 'Psalm'} ${String(r.work_id).replace(/\D/g, '')}`; });
    const html = `<html><head><meta http-equiv="Content-Type" content="text/html; charset=ISO-8859-2"></head><body><b class="day">${m[2]}.${m[3]}.20${m[1]}</b><a name="hymn"></a><div>Obca wydma szumi w obcym wietrze</div><div>i obcy ptak <script>window.__hit = 1</script><img src=x onerror="window.__hit = 2"> milczy</div><a name="psalm"></a>${said.map((x) => `<div>${x}</div><div>Obcy wers</div>`).join('')}<a name="czyt"></a><div>Obce czytanie z obcej ksiegi.</div></body></html>`;
    return { status: 200, type: 'text/html', bytes: latin2(html) };
  };
  win.__app = async (url: string) => answer(url);
  const kind = q.get('site'), me = q.get('me') === '1', base = (vectors.good as Record<string, unknown>[]).find((g) => g.key === 'hours')!;
  const body: Record<string, unknown> = kind === 'all' ? { ...base, use: 'allowed', allowed: { by: 'the operator', on: '2026-12-31' }, checked: { ok: true, at: '2026-12-31T10:00:00Z' }, read: { ...(base.read as object), way: 'browser' } } : { ...base, use: kind };
  if (kind === 'link' || (kind === 'me' && !me)) { delete body.read; body.use = 'link'; }
  const before = window.fetch;
  window.fetch = async (url, init) => {
    const u = new URL(String(url), 'https://recreatio.pl');
    if (u.hostname === 'hours.example.org') { const r = answer(String(url)); return new Response(r.bytes as never, { status: r.status, headers: { 'Content-Type': r.type } }); }
    if (!u.pathname.endsWith('/library/fetch-sources')) return before(url, init);
    service.push(u.pathname);
    return new Response(JSON.stringify({ served: true, operator: me, sources: [{ body, version: 1, position: 1 }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
}
void (async () => {
  win.__names = { [LIT]: 'Zmyślony brewiarz' };
  const entities = inventedBreviary(q.get('big') === '1' ? { texts: 7100, uses: 10200 } : {});
  let n = 0;
  await lit.saveMany(entities.map((e) => { const data = EntitySchema.parse({ schema_version: '2.0', ...placeText(e).raw }); return { id: id(100000 + (n += 1)), kind: KIND[data.entity_type], data }; }) as never);
  win.__count = entities.reduce((c, e) => ({ ...c, [String(e.entity_type)]: ((c as Record<string, number>)[String(e.entity_type)] ?? 0) + 1 }), {});
  if (q.get('site') !== null) website();
  const libraries = await openLibraries({} as never, [[LIT, 'liturgy']].map(([libraryId, kind]) => ({ libraryId, kind, areaId: AREA, epoch: 1, nameSealed: '', createdAt: '', updatedAt: '', writes: true, areaPublic: false, entries: 1 })) as never);
  win.__lit = lit;
  createRoot(document.getElementById('root')!).render(<Catch><UiHosts /><main className="wk-page" id="ready"><App libraries={libraries} /></main></Catch>);
})().catch((e: Error) => { document.body.innerHTML = `<pre id="err">${String(e.stack ?? e)}</pre>`; });
