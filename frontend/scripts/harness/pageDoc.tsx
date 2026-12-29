/**
 * 2026-12-29 — THE HARNESS PAGE of `app-page-doc-check.mjs`: a document page read, or in its editor. Invented content; the service is a few
 * answers in `window.fetch`, and everything the page sends is kept in `__sent`.
 *
 * Query: at=read|edit|list|page (`path`: the whole editor of one page) · lang=en|de|pl · dark=1 · look=trail|calm.
 */
import { createRoot } from 'react-dom/client';
import { Component, useRef, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/styles/pages.css';
import { setAppLang } from '../../src/app/core/i18n';
import { holdPage, startTheme } from '../../src/app/core/theme';
import { saveParts } from '../../src/app/pages/page';
import { DocEditor, type DocHandle } from '../../src/app/pages/doc/DocEditor';
import { PageEditor } from '../../src/app/pages/PageEditor';
import { DocHead, DocParts } from '../../src/app/pages/doc/PageDoc';
import { PageNotes } from '../../src/app/pages/doc/PageNotes';
import { newPart, stack } from '../../src/app/pages/doc/docModel';
import { UiHosts } from '../../src/app/ui/dialogs';

const win = window as unknown as Record<string, unknown>;
const q = new URLSearchParams(location.search);
if (q.get('lang') !== null) setAppLang(q.get('lang') as never, false);
startTheme();
holdPage({ mode: q.get('dark') === '1' ? 'dark' : 'light' });

const sent: { url: string; body: unknown }[] = [];
win.__sent = sent;
const at = (days: number, hour: number, minute = 0) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, minute, 0, 0); return d.toISOString(); };
const mass = (id: string, days: number, hour: number, title: string | null, extra = {}) => ({
  itemId: id, kind: 'mass', occurrenceAt: at(days, hour), startsAt: at(days, hour), endsAt: at(days, hour + 1), status: 'planned', title, calendarId: 'mass', calendarTitle: 'Holy Masses',
  areaName: 'Parish', timeZone: 'Europe/Warsaw', intentions: [], ...extra
});
const day = (id: string, days: number, length: number, title: string) => ({ itemId: id, ownerRoleId: 'x', kind: 'appointment', occurrenceAt: at(days, 18), startsAt: at(days, 18), endsAt: at(days + length, 20), allDay: false, status: 'planned', titlePublic: title, visibilityAreaId: 'a', fields: [] });
const days = (id: string, occurrences: unknown[]) => ({ calendarId: id, title: 'Calendar', timeZone: 'Europe/Warsaw', fromUtc: at(0, 0), toUtc: at(90, 0), occurrences });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url.includes('/workspace/parts')) {
    /* As the service does it: a save says on which mark it stands. */
    const body = JSON.parse(String(init?.body)) as { seen?: string; parts: Stored[] };
    sent.push({ url, body });
    if (body.seen !== undefined && body.seen !== `m${mark}`) return json({ error: 'changed', verdict: 'changed' }, 409);
    stored = body.parts.map((p) => ({ ...p, moduleId: p.moduleId ?? p.id }));
    mark += 1;
    if (win.__lose === true) { win.__lose = false; throw new TypeError('Failed to fetch'); }
    return json({ parts: 1, mark: `m${mark}` });
  }
  if (init?.method !== undefined && init.method !== 'GET') { sent.push({ url, body: JSON.parse(String(init.body ?? 'null')) }); return json({ parts: 1 }); }
  if (url.includes('/page/away')) throw new TypeError('Failed to fetch');
  if (url.includes('/page/meadow')) return json({ path: 'meadow', title: 'Meadow', lead: null, updatedAt: null, editable: true, partsMark: `m${mark}`, parts: atService() });
  if (url.includes('/masses')) return json({ fromUtc: at(0, 0), toUtc: at(7, 0), masses: [mass('m1', 1, 7, 'Holy Mass'), mass('m2', 1, 18, 'Sung Mass'), mass('m3', 2, 7, null, { status: 'cancelled', skipped: true, reason: 'a funeral elsewhere' })] });
  if (url.includes('/calendar/open/')) return json(days('open', [day('w', 1, 0, 'Choir every week'), day('w', 8, 0, 'Choir every week'), day('w', 15, 0, 'Choir every week'), day('c1', 3, 0, 'Hike to the clearing'), day('c2', 9, 2, 'A weekend of quiet')]));
  if (url.includes('/calendar/none/')) return json(days('none', []));
  if (url.includes('/calendar/lost/')) return json({ error: 'not found' }, 404);
  if (url.includes('/calendar/away/')) throw new TypeError('Failed to fetch');
  return json({}, 404);
}) as typeof window.fetch;

type Stored = { id: string; kind: string; moduleId: string | null; layout: string; config: string };
let mark = 1;
let stored: Stored[] | null = null;
const atService = (): Stored[] => (stored ??= PARTS.map((p) => ({ ...p, moduleId: p.id, config: JSON.stringify(p.config), layout: JSON.stringify(p.layout) })));
win.__stored = atService;
/** Another window writes the first text anew. */
win.__other = (body: string) => { let done = false; stored = atService().map((p) => (p.kind !== 'text' || done ? p : (done = true, { ...p, config: JSON.stringify({ title: 'Announcements', body }) }))); mark += 1; };

let n = 0;
const id = () => `0000000${(n += 1).toString(16)}-0000-7000-8000-000000000000`.slice(-36);
const PARTS = stack([
  newPart(id(), 'masses', { title: '', calendar: 'mass', days: '7' }),
  newPart(id(), 'text', { title: 'Announcements', body: '## Warm coats\nWe collect them until Saturday. Averylongwordwithoutanyplacewhereitcouldbebrokenbyareader.\n- children first\n- **clean and dry**\n1. bring\n2. hang up' }),
  newPart(id(), 'calendar', { title: '', calendars: 'open' }),
  newPart(id(), 'text', { title: 'Nothing here yet', body: '' }),
  newPart(id(), 'calendar', { title: 'Empty calendar', calendars: 'none' }),
  newPart(id(), 'calendar', { title: 'Gone calendar', calendars: 'lost' }),
  newPart(id(), 'calendar', { title: 'Not reached', calendars: 'away' }),
  newPart(id(), 'contact', { title: '', address: '1 Linden Street', phone: '+48 600 000 000', email: 'office@example.org' }),
  newPart(id(), 'hours', { title: '', body: 'Monday — 9:00-11:00\nThursday — 16:00-18:00' })
]);

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? <pre id="err">{this.state.e}</pre> : this.props.children; }
}

const PAGE = { id: 'p1', path: 'meadow', title: 'Parish of St Clare by the Meadow', lead: 'Come in, somebody is here.', responsible: null };
function Edit() {
  const [parts, setParts] = useState<Parameters<typeof DocEditor>[0]['parts']>(PARTS);
  const [text, setText] = useState({ title: PAGE.title, lead: PAGE.lead });
  const handle = useRef<DocHandle | null>(null);
  win.__parts = parts;
  return <DocEditor path="meadow" pageId="p1" who={null as never} title={text.title} lead={text.lead} parts={parts} responsible={null} handle={handle} send={async (next) => { await saveParts('meadow', next); }} stopped={false} onText={(title, lead) => setText({ title, lead })}
    onParts={setParts} onSavedParts={() => undefined} onOpenModule={() => undefined} onStarted={() => undefined} />;
}
createRoot(document.getElementById('root')!).render(
  <Catch>
    {q.get('at') === 'page' ? <main className="wk-main"><PageEditor path={q.get('path') ?? ''} who={{ accountId: 'x' } as never} onOpenModule={() => undefined} /></main>
      : q.get('at') === 'edit'
      ? <main className="wk-main"><Edit /><UiHosts /></main>
      : q.get('at') === 'list' ? <main className="wk-main"><ul data-doc-editor=""><li>meadow<PageNotes path="meadow" /></li></ul></main>
      : <div className="wk-public"><main className="wk-main"><DocHead page={PAGE} path="meadow" parts={PARTS} /><DocParts parts={PARTS} path="meadow" name={PAGE.title} /></main></div>}
  </Catch>
);
win.__ready = true;
