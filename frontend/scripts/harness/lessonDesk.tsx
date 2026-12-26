/**
 * 2026-12-26 — THE HARNESS PAGE of the lesson led from the desk (`app-lesson-desk-check.mjs`, `app-teacher-notes-check.mjs`): the real desk,
 * the real computer's layout, the real big screen and the real pupil's device, over one stream of events in memory. Nothing is stored,
 * nothing goes over the network, nobody is real.
 *
 * Query: `view=desk|host|screen|play|follow` (the lesson; `follow`: the pupils' device of a class), `view=story|explore|edit` (the same story
 * for a learner, in the look-through, in the author's editor) · `lang=en|de|pl` · `dark=1` · `code=1` (a device that joined by code alone: no key) · `class=1` (the
 * running follow session of a class, with the map) · `state=lobby|running|paused` (`lobby`: how to join is shown) · `joins=<n>`.
 * Inside a frame of a page that has `__bus`, all frames share its stream (the first one begins it). `window.__room` is what a check does and asks.
 */
import { createRoot } from 'react-dom/client';
import { useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import '../../src/app/ui/stage/stage.css';
import { setAppLang } from '../../src/app/core/i18n';
import { EpisodePlayer } from '../../src/app/cogita/episode/EpisodePlayer';
import { episodesOf } from '../../src/app/cogita/episode/episodeLib';
import { Explore } from '../../src/app/cogita/explore/Explore';
import { FlowEditor } from '../../src/app/cogita/FlowEditor';
import { FollowScreen } from '../../src/app/cogita/follow/FollowScreen';
import { memoryBase } from '../../src/app/cogita/memoryBase';
import { LessonDesk } from '../../src/app/cogita/lesson/desk/LessonDesk';
import { LessonHost, LessonPlay, LessonScreen } from '../../src/app/cogita/lesson/LessonHost';
import { readLessonConfig } from '../../src/app/cogita/lesson/lessonTally';
import { beforeFirstStep, classLessonConfig } from '../../src/app/cogita/lesson/startClassLesson';
import { CogitaContext } from '../../src/app/cogita/ui';
import type { Opened } from '../../src/app/cogita/sessionEvents';
import type { SessionRow } from '../../src/app/cogita/live';
import { UiHosts } from '../../src/app/ui/dialogs';
import { JoinHere } from '../../src/app/cogita/SessionLinkPanel';

const win = window as unknown as Record<string, any>;
const q = new URLSearchParams(location.search);
if (q.get('lang') !== null) setAppLang(q.get('lang') as never, false);
document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';

/* -- The stream: one list of events, a state, everybody who listens ----------------------------------------------------------- */
interface Bus { events: { kind: string; seq: number; body: unknown; plain: boolean }[]; state: string; listen: Set<() => void>; seq: number }
const shared = window.parent !== window ? (window.parent as unknown as Record<string, any>).__bus as Bus | undefined : undefined;
const bus: Bus = shared ?? { events: [], state: q.get('state') ?? 'running', listen: new Set(), seq: 0 };
win.__bus ??= bus;
const put = (kind: string, body: unknown, plain = false): number => {
  bus.seq += 1;
  /* As over the wire: what cannot be written as JSON does not arrive. */
  bus.events = [...bus.events, { kind, seq: bus.seq, body: JSON.parse(JSON.stringify(body)) as unknown, plain }];
  for (const l of bus.listen) l();
  return bus.seq;
};
const AREA = 'area-of-the-class';
const openedOf = (withKey: boolean): Opened[] => (withKey ? bus.events.filter((e) => !e.plain) : []).map((e) => ({
  event: { kind: e.kind, seq: e.seq, sessionId: 's', eventId: `e${e.seq}`, epoch: 1, sealed: '', plain: null, createdAt: new Date(e.seq * 1000).toISOString() } as never, body: e.body
}));
const slotsOf = () => bus.events.filter((e) => e.kind === 'slot').map((e) => e.body as { index: number; form: string; count: number });

function useBus(): number {
  const [n, setN] = useState(0);
  useEffect(() => { const l = () => setN((x) => x + 1); bus.listen.add(l); /* What came between the first picture and this line. */ l(); return () => { bus.listen.delete(l); }; }, []);
  return n;
}

void (async () => {
  const made = await memoryBase(win.__world as never);
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  win.__warnings = made.warnings;
  /* The import knows no uploaded file here: each medium gets one, and `stubPictures.ts` answers for it. */
  for (const m of lib.docs('media')) (m.data as Record<string, unknown>).file = { file: `file-${m.id}`, type: 'image' };
  const flow = (ref: string): string => lib.byImportRef(ref.replace(/^@/, ''), 'flow')!.id;
  const episode = lib.byImportRef('m/ep')?.id ?? lib.docs('episode' as never)[0]?.id ?? '';
  const inClass = q.get('class') === '1';
  /* Every frame has imported the world for itself (other ids): the one that leads begins the lesson. */
  if (bus.events.length === 0 && (shared === undefined || q.get('view') === 'desk' || q.get('view') === 'host')) {
    const prep = { title: 'The gift of the Magi', parts: [{ flow: flow('@m/f'), episode }, { flow: flow('@m/f2') }] };
    const config = classLessonConfig(prep, { areaId: AREA }, lib.libraryId);
    const { follow: _f, classArea: _c, library: _l, ...alone } = config;
    if (inClass) put('step', beforeFirstStep());
    put('config', inClass ? config : alone);
    for (let i = 0; i < Number(q.get('joins') ?? '3'); i += 1) put('join', { participant: `p${i}`, name: `Pupil ${i}`, team: null, device: `d${i}` });
  }

  const row = (): SessionRow => ({ sessionId: 's', areaId: AREA, libraryId: lib.libraryId, kind: 'lesson', state: bus.state, host: true, hostRoleId: 'host', joinCode: null, joinable: false, epoch: 1, createdAt: '', updatedAt: '', pagePath: null } as never);
  const send = async (kind: string, body: unknown, plain?: { kind: string; body: unknown }) => { put(kind, body); if (plain !== undefined) put(plain.kind, plain.body, true); };
  /* `setSessionState` asks the service: here the service is this page. */
  win.fetch = async (input: unknown, init?: { body?: string }) => {
    const url = String(input instanceof Request ? input.url : input);
    if (/\/cogita\/session\/s\/state/.test(url)) { try { bus.state = (JSON.parse(init?.body ?? '{}') as { state?: string }).state ?? bus.state; } catch { /* as it was */ } for (const l of bus.listen) l(); return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }); }
    return new Response('{}', { status: 404 });
  };

  const joinHere = (size: number) => <JoinHere code="K7PM2Q" link="https://example.org/#/zajecia?sesja=00000000-0000-0000-0000-000000000000&j=abcdefghijklmnopqrstuvwx&k=abcdefghijklmnopqrstuvwxyzabcdefghijklmnopq&e=1" size={size} />;
  let sentHere: ReadonlyMap<number, unknown> = new Map();
  let view = q.get('view') ?? 'desk';
  let opening = 0;
  const again = () => { for (const l of bus.listen) l(); };
  win.__room = {
    /** A pupil answers the vote that is open now. */
    vote: (participant: string, given: unknown, letter = false) => {
      const open = [...bus.events].reverse().find((e) => e.kind === 'question' || e.kind === 'poll')!.body as { index: number };
      put('answer', { participant, device: 'd', index: open.index, given, ...(letter ? { letter: true } : {}), at: Date.now() });
    },
    show: (next: string) => { view = next; again(); },
    /** The same stream on a device that opens the lesson anew. */
    remount: () => { opening += 1; again(); },
    state: () => bus.state,
    events: () => bus.events,
    stream: () => JSON.stringify(bus.events),
    kinds: () => bus.events.map((e) => e.kind),
    last: (kind: string) => [...bus.events].reverse().find((e) => e.kind === kind)?.body ?? null,
    steps: () => bus.events.filter((e) => e.kind === 'step').map((e) => (e.body as { kind: string; step: string }).kind === 'end' ? 'END' : (e.body as { step: string }).step),
    readable: () => { const c = [...bus.events].reverse().find((e) => e.kind === 'config')!.body; return readLessonConfig(c); }
  };

  /* A learner who remembers nothing. */
  const learnerHere = {
    progress: { positions: new Map(), answers: [], values: {} }, spacing: undefined, marks: () => [], subscribe: () => () => undefined,
    record: () => undefined, keepPosition: async () => undefined, keepValues: async () => undefined
  };
  const editing = q.get('view') === 'edit';
  win.__room.flowData = () => made.writer.byImportRef('m/f', 'flow')!.data;

  function Page(): ReactNode {
    useBus();
    const withKey = q.get('code') !== '1';
    const opened = openedOf(withKey);
    if (view === 'desk') {
      return <LessonDesk key={opening} session={row()} title="The gift of the Magi" opened={opened} slots={slotsOf()} send={send} ready leading onLead={async () => undefined} onBack={() => { win.__left = true; view = 'none'; again(); }}
        screenHref="#/screen" {...(inClass ? {} : { join: joinHere(200) })} onWide={() => { view = 'host'; again(); }} />;
    }
    if (view === 'host') return <LessonHost key={opening} session={row()} opened={opened} send={send} ready leading />;
    if (view === 'screen') return <div className="cg-live cg-projector">{inClass || q.get('class') === '1' ? <FollowScreen session={row()} opened={opened} slots={slotsOf()} sent={new Map()} onVote={null} projector /> : <LessonScreen opened={opened} title="The gift of the Magi" join={joinHere(320)} />}</div>;
    if (view === 'play') {
      return <LessonPlay sessionId="s" opened={opened} slots={slotsOf()} learner={null} sent={sentHere}
        onVote={(index, given, letter) => { sentHere = new Map(sentHere).set(index, given); put('answer', { participant: 'me', device: 'd', index, given, ...(letter === true ? { letter: true } : {}), at: Date.now() }); }} />;
    }
    if (view === 'follow') return <FollowScreen session={row()} opened={opened} slots={slotsOf()} sent={sentHere} onVote={() => undefined} />;
    if (view === 'story') return <EpisodePlayer episode={episodesOf(lib)[0]!} mode="learn" learner={learnerHere as never} onClose={() => undefined} />;
    if (view === 'explore') return <Explore />;
    if (view === 'edit') return <FlowEditor chosenId={flow('@m/f')} onChoose={() => undefined} />;
    return <p>—</p>;
  }
  createRoot(document.getElementById('root')!).render(
    <CogitaContext.Provider value={{ lib: editing ? made.writer : lib, name: 'Test', writes: editing, keyOf: async () => undefined, keyIn: async () => undefined, me: null, who: null, href: () => '#' } as never}>
      <Page /><UiHosts />
    </CogitaContext.Provider>
  );
  win.__ready = true;
})().catch((e: unknown) => { win.__error = String(e instanceof Error ? e.stack : e); });
