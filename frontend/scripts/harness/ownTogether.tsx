/* i18n-ignore-file — a test harness. */
/**
 * 2026-12-26 — THE HARNESS PAGE of `app-own-together-check.mjs`: a lesson of a class as it really runs — the big screen, the desk and pupils
 * without an account, each in a frame of its own, over ONE service that lives in the page around them (`ownTogether.mjs`). Real: the follow
 * session with its sealed events and its keys, the way into it (`FollowGate`), the pupils' learners (kept in this browser, one for each
 * pupil), every player. Made here: the service (a list of events), the seat of a pupil, the base (`lessonWorld.ownWorld`, imported into
 * memory with the same ids in every frame, so a reload finds the same story). Nothing goes over the network, nobody is real.
 *
 * Query: `view=desk|screen|pupil` · `p=<number>` (which pupil) · `lang` · `dark=1`. `window.__own`: what a check asks.
 */
import { createRoot } from 'react-dom/client';
import { useEffect, useMemo, useState } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import '../../src/app/ui/stage/stage.css';
import { newId } from '../../src/app/core/ids';
import { fromBase64Url } from '../../src/app/core/crypto';
import { setAppLang } from '../../src/app/core/i18n';
import { useBigScreen } from '../../src/app/cogita/follow/bigScreen';
import { FollowGate, FollowScreen } from '../../src/app/cogita/follow/FollowScreen';
import { LessonDesk } from '../../src/app/cogita/lesson/desk/LessonDesk';
import { beforeFirstStep, classLessonConfig } from '../../src/app/cogita/lesson/startClassLesson';
import { postEvents, sealForSession, sessionKeyOf, type SessionRow } from '../../src/app/cogita/live';
import { memoryBase } from '../../src/app/cogita/memoryBase';
import { plains, useEvents } from '../../src/app/cogita/sessionEvents';
import { CogitaContext } from '../../src/app/cogita/ui';
import { UiHosts } from '../../src/app/ui/dialogs';

const win = window as unknown as Record<string, any>;
const q = new URLSearchParams(location.search);
if (q.get('lang') !== null) setAppLang(q.get('lang') as never, false);
document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';
const view = q.get('view') ?? 'pupil';
const number = Number(q.get('p') ?? '1');
const me = window.name;

/* The service, in the page around: this frame speaks with it as with the real one. */
const service = (window.parent as unknown as Record<string, any>).__service as { ask: (frame: string, url: string, init?: RequestInit) => { status: number; body: unknown } | null; id: string; area: string; library: string; intake: { spki: string; pkcs8: string } };
win.WebSocket = undefined;
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const said = service.ask(me, String(input instanceof Request ? input.url : input), init);
  if (said === null) throw new TypeError('Failed to fetch');
  return new Response(JSON.stringify(said.body), { status: said.status, headers: { 'Content-Type': 'application/json' } });
};

/** The same ids in every frame and after every reload: while the base is imported, chance is a row of numbers that always begins alike. */
async function sameIds<T>(what: () => Promise<T>): Promise<T> {
  const real = crypto.getRandomValues.bind(crypto);
  const clock = Date.now;
  const RealDate = Date;
  let n = 7;
  crypto.getRandomValues = ((a: Uint8Array) => { for (let i = 0; i < a.length; i += 1) { n = (Math.imul(n, 1103515245) + 12345) >>> 0; a[i] = (n >>> 16) & 255; } return a; }) as never;
  const still = clock() - (clock() % 864e5);
  class Still extends RealDate { constructor(...a: unknown[]) { if (a.length === 0) super(still); else super(...a as [number]); } static override now() { return still; } }
  (globalThis as unknown as Record<string, unknown>).Date = Still;
  try { return await what(); } finally { crypto.getRandomValues = real as never; (globalThis as unknown as Record<string, unknown>).Date = RealDate; }
}

const ROOM = { room: true } as const;

void (async () => {
  const made = await sameIds(() => memoryBase(win.__world as never, { libraryId: service.library, areaId: service.area }));
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  for (const m of lib.docs('media')) (m.data as Record<string, unknown>).file = { file: `file-${m.id}`, type: 'image' };
  const areaKey = new Uint8Array(32).fill(5);
  const key = await sessionKeyOf(areaKey, service.id, 1);
  const keys = new Map([[1, key]]);
  const ctx = { lib, name: 'Test', writes: false, keyOf: async () => undefined, keyIn: async () => undefined, sources: [], me: null, who: null, href: () => '#' } as never;
  /* What the stubs answer (`stubSeatBase.ts`): the base as this pupil may read it, the seat, the keys of the class. */
  win.__seat = {
    base: { lib, ctx }, areaKey,
    who: { kind: 'seat', id: `seat-${number}`, name: ['', 'Ana', 'Ben', 'Cleo'][number] ?? 'Dan', seat: { token: `token-${number}`, seatId: `0190a000-0000-7000-8000-00000000000${number}`, seatKey: new Uint8Array(32).fill(number) } }
  };
  const seal = async (kind: string, body: unknown) => { const eventId = newId(); return { eventId, kind, epoch: 1, sealed: await sealForSession(key, eventId, body) }; };
  const at = (ref: string) => lib.byImportRef(ref, 'flow')!.id;
  win.__own = {
    ids: { flow: at('m/f'), lab: lib.docs('worksheet')[0]!.id, tower: lib.byImportRef('m/t1', 'entity')!.id, episode: lib.byImportRef('m/ep')?.id ?? lib.docs('episode' as never)[0]!.id },
    warnings: made.warnings,
    learner: () => win.__learner ?? null,
    right: () => [...(win.__learner?.progress.answers.values() ?? [])].map((a: { correctness: number; via?: string }) => [a.correctness, a.via ?? ''])
  };

  function Host({ session }: { session: SessionRow }) {
    const { opened, raw, poke, session: now, pulse, ready } = useEvents(session.sessionId, {}, keys, useMemo(() => fromBase64Url(service.intake.pkcs8), []), ROOM);
    const row = now ?? session;
    useBigScreen(view === 'screen' && ready, session.sessionId, 1);
    useEffect(() => { win.__own.opened = opened; });
    const slots = plains<{ index: number; form: string; count: number }>(raw, 'slot');
    if (view === 'screen') return <div className="cg-live cg-projector"><FollowScreen session={row} opened={opened} slots={slots} sent={new Map()} onVote={null} projector /></div>;
    const send = async (kind: string, body: unknown, plain?: { kind: string; body: unknown }) => {
      await postEvents(session.sessionId, [await seal(kind, body), ...(plain === undefined ? [] : [{ eventId: newId(), kind: plain.kind, epoch: 1, plain: JSON.stringify(plain.body) }])]);
      poke();
    };
    return <LessonDesk session={row} title="The gift of the Magi" opened={opened} slots={slots} send={send} ready={ready} leading onLead={async () => undefined} onBack={() => undefined} screenHref="#/screen" pulse={pulse} />;
  }

  function Page() {
    const [row, setRow] = useState<SessionRow | null>(null);
    useEffect(() => {
      void (async () => {
        if (view === 'desk' && service.ask(me, `/cogita/session/${service.id}/events?after=0`) !== null) {
          const had = service.ask(me, `/cogita/session/${service.id}/events?after=0`)!.body as { events: { kind: string }[] };
          /* The desk begins the lesson, as "Start with the class" does. The big screen may have been faster and have said that it is open. */
          if (!had.events.some((e) => e.kind === 'meta')) {
            await postEvents(service.id, [{ eventId: newId(), kind: 'meta', epoch: 1, plain: JSON.stringify({ follow: true }) }]);
            const prep = { title: 'The gift of the Magi', parts: [{ flow: at('m/f'), episode: win.__own.ids.episode }, { flow: at('m/f2') }] };
            await postEvents(service.id, [await seal('step', beforeFirstStep()), await seal('config', classLessonConfig(prep, { areaId: service.area }, lib.libraryId))]);
          }
        }
        if (view !== 'pupil') setRow((service.ask(me, `/cogita/session/${service.id}`)!.body as { session: SessionRow }).session);
      })();
    }, []);
    if (view === 'pupil') return <main className="wk-main"><h1>The page of the class</h1><p>What lies under the lesson.</p><FollowGate libraryId={lib.libraryId} who={null} aim="class" /></main>;
    return row === null ? <p>…</p> : <Host session={row} />;
  }
  createRoot(document.getElementById('root')!).render(<CogitaContext.Provider value={ctx}><div className="wk-root wk-plain"><Page /></div><UiHosts /></CogitaContext.Provider>);
  win.__ready = true;
})().catch((e: unknown) => { win.__error = String(e instanceof Error ? e.stack : e); console.error(win.__error); });
