/**
 * 2026-12-26 — THE HARNESS PAGE of the page "Lessons" and of the preparation (`app-lesson-prepare-check.mjs`): the real pages, the real
 * sealing, the real session room — over a service that is this page. It keeps what it is given (`window.__service`), so a check can look
 * at what the service would see. Nothing goes over the network, nobody is real.
 *
 * Query: `dark=1` · `reads=1` (a teacher who may only read the base) · `old=1` (a plan of the old planner and a unit are there). The address
 * after `#` is the one of the app: `lekcje/…`, `sesje/…`, and `karte` (the card of the class).
 */
import { createRoot, type Root } from 'react-dom/client';
import { useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import '../../src/app/ui/stage/stage.css';
import { memoryBase } from '../../src/app/cogita/memoryBase';
import { savePlan } from '../../src/app/cogita/lesson/lessonApi';
import { readLessonConfig } from '../../src/app/cogita/lesson/lessonTally';
import { ClassStart } from '../../src/app/cogita/lesson/prepare/ClassStart';
import { LessonsPage } from '../../src/app/cogita/lesson/prepare/LessonsPage';
import { openEvent, sessionKeyOf, type SessionEvent, type SessionRow } from '../../src/app/cogita/live';
import { SessionsTab } from '../../src/app/cogita/Sessions';
import { CogitaContext } from '../../src/app/cogita/ui';
import { UiHosts } from '../../src/app/ui/dialogs';
import { myEpochKeys } from './stubAreaKeys';

const win = window as unknown as Record<string, any>;
const q = new URLSearchParams(location.search);
document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';
win.__reads = q.get('reads') === '1';

/* -- The service: rows and events, as they are given to it -------------------------------------------------------------------- */
const rows: SessionRow[] = [];
const events = new Map<string, SessionEvent[]>();
/** Every body this page sent, as text. */
const given: string[] = [];
let clock = Date.parse('2026-12-26T08:00:00Z');
const now = (): string => { clock += 1000; return new Date(clock).toISOString(); };
const touch = (id: string, more: Partial<SessionRow> = {}): void => { const at = rows.findIndex((r) => r.sessionId === id); if (at >= 0) rows[at] = { ...rows[at]!, ...more, updatedAt: now() }; };
const answerOf = (path: string, method: string, body: any): unknown => {
  const one = /^\/cogita\/session\/([^/?]+)(?:\/(\w+))?/.exec(path) ?? /^\/workspace\/cogita\/session\/([^/?]+)(?:\/(\w+))?/.exec(path);
  if (path.startsWith('/workspace/cogita/sessions')) {
    if (method !== 'POST') return { sessions: [...rows].reverse() };
    const row = {
      ...body, state: 'lobby', joinCode: body.joinCode === true ? 'ABC234' : null, joinable: body.joinCode === true || body.joinHash !== null, startedAt: null, closedAt: null,
      createdAt: now(), updatedAt: now(), host: true
    } as SessionRow;
    rows.push(row);
    events.set(row.sessionId, []);
    return row;
  }
  if (one === null) return undefined;
  const id = decodeURIComponent(one[1]!), row = rows.find((r) => r.sessionId === id);
  if (row === undefined) return undefined;
  if (method === 'DELETE') { rows.splice(rows.indexOf(row), 1); return { deleted: true }; }
  if (one[2] === 'seats') return { seats: [] };
  if (one[2] === 'state') { touch(id, { state: body.state }); return rows.find((r) => r.sessionId === id); }
  const list = events.get(id)!;
  if (one[2] === 'events') {
    if (method !== 'POST') {
      const after = Number(new URLSearchParams(path.split('?')[1] ?? '').get('after') ?? 0);
      return { session: rows.find((r) => r.sessionId === id), events: list.filter((e) => e.seq > after), last: list.length };
    }
    const made = (body.events as any[]).map((e) => ({ sessionId: id, seq: 0, authorRoleId: null, authorPersonId: null, authorSeatId: null, sealed: null, plain: null, createdAt: now(), ...e }));
    for (const e of made) list.push({ ...e, seq: list.length + 1 });
    touch(id);
    return { events: list.slice(-made.length).map((e) => ({ eventId: e.eventId, seq: e.seq })) };
  }
  return { session: row, seatId: null, keys: [], intake: false };
};
win.fetch = async (input: unknown, init?: { method?: string; body?: unknown }) => {
  const url = String(input instanceof Request ? input.url : input).replace(/^[a-z]+:\/\/[^/]*/i, '');
  if (typeof init?.body === 'string') given.push(init.body);
  const found = answerOf(url, init?.method ?? 'GET', typeof init?.body === 'string' ? JSON.parse(init.body) : undefined);
  return new Response(JSON.stringify(found ?? { error: 'not here' }), { status: found === undefined ? 404 : 200, headers: { 'content-type': 'application/json' } });
};
/* No live channel: the room asks again and again (`useEvents`), and nothing leaves this page. */
win.WebSocket = class { constructor() { throw new Error('no network here'); } };
win.print = () => { win.__printed = (win.__printed ?? 0) + 1; };

void (async () => {
  const made = await memoryBase(win.__world as never);
  if ('error' in made) throw new Error(made.error);
  const lib = made.writer;
  for (const m of lib.docs('media')) (m.data as Record<string, unknown>).file = { file: `file-${m.id}`, type: 'image' };
  const person = { id: 'person-1', kind: 'person' };
  const me = { ring: { has: () => true }, roles: [person], person, names: new Map() } as never;
  const flow = lib.byImportRef('m/f', 'flow')!;
  if (q.get('old') === '1') {
    await savePlan(lib as never, me, { areaId: 'class-5a', title: 'Planned in autumn', parts: [{ flow: flow.id }], plan: { from: null, goal: null, parts: [] } });
    await lib.saveDoc('unit', { name: 'A unit of last year', flow: flow.id });
  }

  const readConfig = async (row: SessionRow) => {
    const key = await sessionKeyOf((await myEpochKeys(null, row.areaId)).get(1)!, row.sessionId, 1);
    const out: { kind: string; body: unknown }[] = [];
    for (const e of events.get(row.sessionId)!) if (e.sealed !== null) out.push({ kind: e.kind, body: await openEvent(e, { session: () => key }) });
    return out;
  };
  let root: Root | null = null;
  let device = 0;
  const mount = () => {
    root?.unmount();
    device += 1;
    root = createRoot(document.getElementById('root')!);
    root.render(
      <CogitaContext.Provider value={{ lib, name: 'The base', writes: q.get('reads') !== '1', keyOf: async () => undefined, keyIn: async () => undefined, me, who: null, href: (...tail: string[]) => `#${tail.join('/')}` } as never}>
        <div className="wk-root"><Page key={device} /></div><UiHosts />
      </CogitaContext.Provider>
    );
  };
  win.__room = {
    flow: flow.id,
    keyOf: (step: string) => `${flow.id}:${step}`,
    episode: lib.docs('episode' as never)[0]!.id,
    rows: () => rows,
    given: () => given.join('\n'),
    /** What the class's own devices would open: every sealed event of a session. */
    opened: async (id: string) => readConfig(rows.find((r) => r.sessionId === id)!),
    config: async (id: string) => { const all = (await readConfig(rows.find((r) => r.sessionId === id)!)).filter((e) => e.kind === 'config'); return { ...(all.at(-1)!.body as object), read: readLessonConfig(all.at(-1)!.body) }; },
    configs: async (id: string) => (await readConfig(rows.find((r) => r.sessionId === id)!)).filter((e) => e.kind === 'config').length,
    /** The same account on another device: what was kept in this browser is not there. */
    otherDevice: async (hash: string) => {
      root?.unmount(); root = null;
      /* A place that filled the screen takes its step out of the history first. */
      await new Promise((r) => setTimeout(r, 300));
      localStorage.clear(); sessionStorage.clear(); location.hash = hash; mount();
    },
    note: (step: string) => (lib.byImportRef('m/f', 'flow')!.data as any).graph.nodes.find((n: any) => n.id === step).config.teacher ?? null
  };

  function Page(): ReactNode {
    const [hash, setHash] = useState(location.hash);
    useEffect(() => { const on = () => setHash(location.hash); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
    const [tab, ...trail] = hash.replace(/^#\/?/, '').split('?')[0]!.split('/');
    const go = (...tail: string[]) => { location.hash = tail.join('/'); };
    if (tab === 'sesje') return <SessionsTab trail={trail} go={(...rest) => go('sesje', ...rest)} />;
    if (tab === 'karte') return <section className="cg-card"><h3>Class 5a</h3><ClassStart klass={{ areaId: 'class-5a', name: 'Class 5a' }} /></section>;
    return <LessonsPage trail={trail} />;
  }
  mount();
  win.__ready = true;
})().catch((e: unknown) => { win.__error = String(e instanceof Error ? e.stack : e); });
