/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F5) — THE CLASS ON ITS OWN, from the teacher's side; the same on the desk and on the computer.
 *
 * <code>
 *   OwnChoose    what they could do alone: go on with what they began, this story (from here, from its beginning), the laboratories and the
 *                towers of the step, anything else of the base. One tap, and every device opens it at its own place
 *   OwnNow       while they work: what it is, where each one is (`DeskWho.tsx`), one button "Back to the front"
 *   useOwn       both, and the going there and back: `follow-mode { mode: 'path', run }` and `{ mode: 'mirror' }` — the words that exist
 * </code>
 * Nothing of the lesson moves meanwhile: the story stands where it stood, no clock closes a vote, and coming back the step is sent once more.
 */

import { useMemo, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { TexText } from '../../../ui/tex/Tex';
import { episodeScoped, type FlowContent } from '../../FlowPlayer';
import { FOLLOW_MODE, FOLLOW_SHOW, followNow, isOwnRun, ownThingOf, type FollowRun } from '../../follow/followModel';
import { lastOwnRun } from '../../follow/pupilWhere';
import type { Opened, RoomPulse } from '../../sessionEvents';
import { useCtx } from '../../ui';
import { deskStepName } from './stepName';
import type { Send } from '../lessonEvents';
import type { LessonEngine } from '../useLessonEngine';
import { DeskWho } from './DeskWho';
import { behindOwn, ownChoices, ownSteps, type OwnChoice, type OwnTell } from './ownThings';
import './desk.css';

/** What the class does on its own right now; `null`: it looks to the front (or explores the map, as before). */
export function ownRunNow(opened: readonly Opened[]): FollowRun | null {
  const f = followNow(opened);
  return f.config !== null && f.mode === 'path' && isOwnRun(f.run) ? f.run : null;
}

export interface OwnLead {
  readonly run: FollowRun | null;
  readonly go: (run: OwnTell) => void;
  readonly back: () => void;
  readonly show: (flow: string, step: string) => void;
}

/** Going there and coming back. `act` takes the lead first (`LessonDesk`). */
export function useOwn({ opened, engine, send, act = (what) => what() }: { opened: readonly Opened[]; engine: LessonEngine; send: Send; act?: (what: () => void) => void }): OwnLead {
  const { lib } = useCtx();
  const run = ownRunNow(opened);
  const mirror = async (then: () => void) => {
    let sent = false;
    await engine.run(async () => { await send(FOLLOW_MODE, { mode: 'mirror', focus: null, run: null, at: Date.now() }); sent = true; });
    if (sent) then();
  };
  /* The class was on the map when it was let go: there it comes back to, no step is sent. */
  const seqOf = (kind: string): number => opened.reduce((m, o) => (o.event.kind === kind ? Math.max(m, o.event.seq) : m), -1);
  const onMap = seqOf(FOLLOW_SHOW) > seqOf('step');
  return {
    run,
    go: (next) => act(() => void engine.run(() => send(FOLLOW_MODE, { mode: 'path', focus: behindOwn(lib, followNow(opened).map, next), run: next, at: Date.now() }))),
    back: () => act(() => void mirror(() => { if (!onMap) engine.resend(); })),
    show: (flow, step) => act(() => void mirror(() => engine.goTo({ flow, step })))
  };
}

export function OwnNow({ own, opened, pulse, content, parts, title = true }: { own: OwnLead; opened: readonly Opened[]; pulse: RoomPulse | null; content: FlowContent | null; /** The stories of the lesson. */ parts: ReadonlySet<string>; title?: boolean }) {
  const t = useT();
  const { lib } = useCtx();
  const run = own.run;
  const thing = run === null ? null : ownThingOf(run);
  const scoped = useMemo(() => (content === null || run === null ? null : episodeScoped(content, lib, run.flow)), [content, lib, run?.flow]); // eslint-disable-line react-hooks/exhaustive-deps
  const steps = useMemo(() => (run === null || thing === null ? null : ownSteps(lib, thing, run, (flow, step) => { const n = flow.graph.nodes.find((x) => x.id === step); return n === undefined || scoped === null ? '' : deskStepName(n, scoped); })),
    [lib, lib.revision, thing?.what, thing?.id, run?.flow, scoped]); // eslint-disable-line react-hooks/exhaustive-deps
  if (run === null || thing === null || steps === null) return null;
  return (
    <section className="cg-desk-extra cg-own-now" data-desk-own={thing.what} data-desk-own-id={thing.id}>
      {title && <h3 className="cg-desk-h">{t('cogitaFollow.desk.on')} <span className="cg-desk-name"><TexText text={run.title ?? ''} /></span></h3>}
      <DeskWho opened={opened} pulse={pulse} thing={thing} steps={steps} content={scoped} onFront={steps.flow !== null && parts.has(run.flow) ? (step) => own.show(run.flow, step) : null} />
    </section>
  );
}

export function OwnChoose({ own, opened, engine, onDone }: { own: OwnLead; opened: readonly Opened[]; engine: LessonEngine; onDone: () => void }) {
  const t = useT();
  const { lib } = useCtx();
  const at = engine.latestStep !== null && engine.latestStep.kind !== 'end' ? { flow: engine.latestStep.flow, step: engine.latestStep.step } : engine.flow === undefined ? null : { flow: engine.flow.id, step: '' };
  const c = useMemo(() => ownChoices(lib, engine.content?.cards ?? [], at), [lib, lib.revision, engine.content, at?.flow, at?.step]); // eslint-disable-line react-hooks/exhaustive-deps
  const before = lastOwnRun(opened);
  const go = (run: OwnTell) => { onDone(); own.go(run); };
  const button = (x: OwnChoice, words: ReactNode) => <button key={x.key} type="button" className="cg-desk-choose" onClick={() => go(x.run)} data-own-choose={x.key}><span className="cg-desk-name">{words}</span></button>;
  const named = (list: readonly OwnChoice[], head: string) => (list.length === 0 ? null : <div className="cg-own-group"><h4>{head}</h4>{list.map((x) => button(x, <TexText text={x.name} />))}</div>);
  const more = c.stories.length + c.otherLabs.length > 0;
  const none = before === null && c.story.length + c.labs.length + c.arenas.length === 0 && !more;
  return (
    <section className="cg-desk-extra cg-own-choose" data-desk-extra="own">
      <h3 className="cg-desk-h">{t('cogitaFollow.desk.title')}</h3>
      <p>{none ? t('cogitaFollow.desk.nothing') : t('cogitaFollow.desk.says')}</p>
      {before !== null && (
        <button type="button" className="cg-desk-choose is-won" onClick={() => { const { at: _at, ...run } = before; go(run); }} data-own-choose="again"><span className="cg-desk-name"><TexText text={t('cogitaFollow.desk.again', { name: before.title ?? '' })} /></span></button>
      )}
      {c.story.map((x) => button(x, t(`cogitaFollow.desk.${x.how as 'here' | 'start' | 'path' | 'pathStart'}`)))}
      {named(c.labs, t('cogitaFollow.desk.labs'))}
      {named(c.arenas, t('cogitaFollow.desk.arenas'))}
      {more && (
        <details className="cg-own-more"><summary>{t('cogitaFollow.desk.more')}</summary>
          {named(c.stories, t('cogitaFollow.desk.stories'))}
          {named(c.otherLabs, t('cogitaFollow.desk.otherLabs'))}
        </details>
      )}
    </section>
  );
}
