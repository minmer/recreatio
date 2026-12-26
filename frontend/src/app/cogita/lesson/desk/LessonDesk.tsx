/**
 * 2026-12-26 (documentation/COGITA-ORDER.md §6, F3) — THE TEACHER'S PHONE IS THE DESK: a whole lesson led with one thumb.
 *
 * <code>
 *   ‹ name ⋮            a place of the stage; ‹ leaves the desk, the lesson goes on (another device can lead)
 *   two live pictures   the big screen and a pupil's device (`DeskPictures.tsx`)
 *   the vote            how many voted, the bars, the right answer; at a choice every way is a button
 *   the notes           what to say; folded: what they may answer, typical mistakes, background, sources (`DeskNotes.tsx`)
 *   all steps           a tap goes there, a small button leaves one out (`DeskSteps.tsx`)
 *   at the thumb        with a vote: close it (the result is shown at once) or vote again; always: Back · Map · Next
 *   on their own        (⋮, F5) what the class could do alone; while it does: where each one is, one button "Back to the front" (`DeskOwn.tsx`)
 * </code>
 *
 * It leads with the same engine as the computer (`../useLessonEngine.tsx`); the player that walks the story is a part of the page, but
 * hidden, silent and without focus. Nothing goes out before the teacher starts (`LessonStart`), and nothing while the lesson is stopped
 * ("Stop here": the session is `paused`; the place is the last step of the stream, so it is found again on every device).
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { ask } from '../../../ui/dialogs';
import { Icon } from '../../../ui/icons';
import { Loading } from '../../../ui/Loading';
import { MenuButton } from '../../../ui/Menu';
import { StageOwn, StagePlace } from '../../../ui/stage/usePlace';
import { InFullFrame } from '../../../ui/FullFrame';
import { TexText } from '../../../ui/tex/Tex';
import { answerText } from '../../CardFace';
import { baseWorldViewOf } from '../../classes/subWorld';
import { episodeScoped, type FlowContent } from '../../FlowPlayer';
import { releaseFollow } from '../../follow/followHost';
import { FOLLOW_MAP, FOLLOW_SHOW, followNow, PUPILS_FRONT_BUILT, PUPILS_SHOWS, type FollowMapState } from '../../follow/followModel';
import { exitsOf } from '../../flow';
import type { GraphNode } from '../../graph';
import { stepKeyOf } from '../../hostSync';
import { setSessionState, type SessionRow } from '../../live';
import type { Opened, RoomPulse } from '../../sessionEvents';
import { useCtx } from '../../ui';
import { questionOf, type Send } from '../lessonEvents';
import { TallyBars } from '../LessonHost';
import { isFlowPart, type LessonConfig } from '../lessonTally';
import { inVoteOrder } from '../letters';
import { notesOfFlow, notesOfLesson, type TeacherNotes } from '../teacherNotes';
import { VoteClock } from '../TogetherFields';
import { useLessonEngine, type LessonEngine } from '../useLessonEngine';
import { DeskNotes } from './DeskNotes';
import { DeskPictures } from './DeskPictures';
import { DeskSteps } from './DeskSteps';
import { OwnChoose, OwnNow, ownRunNow, useOwn } from './DeskOwn';
import { deskStepName, promptOf, textOf } from './stepName';
import { asideOf, deskRows, passSteps, type DeskInput, type DeskRow, type DeskWords } from './deskModel';
import './desk.css';

export { deskStepName };

/** The steps of a lesson and where its class stands — for the desk, and for whoever shows a prepared lesson. */
export function useDeskRows(content: FlowContent | null, config: Pick<LessonConfig, 'parts' | 'skipped'> | null, opened: readonly Opened[], partName: LessonEngine['partName']): { readonly rows: readonly DeskRow[]; readonly aside: string | null; readonly notesAt: (flow: string, step: string) => TeacherNotes | null } {
  const t = useT();
  const { lib } = useCtx();
  const stream = useMemo(() => passSteps(opened), [opened]);
  const partsKey = JSON.stringify(config?.parts ?? null);
  const skippedKey = (config?.skipped ?? []).join('|');
  return useMemo(() => {
    const scoped = new Map<string, FlowContent>();
    const contentAt = (flow: string): FlowContent => {
      let found = scoped.get(flow);
      if (found === undefined) { found = episodeScoped(content!, lib, flow); scoped.set(flow, found); }
      return found;
    };
    const noteMaps = new Map<string, ReadonlyMap<string, TeacherNotes>>();
    const notesAt = (flow: string, step: string): TeacherNotes | null => {
      let found = noteMaps.get(flow);
      if (found === undefined) { const f = content?.flow(flow); found = f === undefined ? new Map<string, TeacherNotes>() : notesOfFlow(f); noteMaps.set(flow, found); }
      return found.get(step) ?? null;
    };
    if (content === null || config === null) return { rows: [], aside: null, notesAt };
    let flowNow = '';
    const inputs: DeskInput[] = config.parts.flatMap((p, index): DeskInput[] => {
      if (!isFlowPart(p)) return [{ kind: 'questions', index, name: partName(p), questions: p.questions.map((k) => promptOf(content, k) || k) }];
      const flow = content.flow(p.flow);
      return flow === undefined ? [] : [{ kind: 'flow', flow, name: flow.name }];
    });
    const ownerOf = new Map<GraphNode, string>();
    for (const i of inputs) if (i.kind === 'flow') for (const n of i.flow.graph.nodes) ownerOf.set(n, i.flow.id);
    const words: DeskWords = {
      step: (n) => { flowNow = ownerOf.get(n) ?? flowNow; return deskStepName(n, contentAt(flowNow)); },
      way: (n, exit) => {
        if (exit === 'wrong') return t('cogitaDesk.desk.wayWrong');
        if (n.type === 'condition') return t(exit === 'yes' ? 'cogitaDesk.desk.wayYes' : 'cogitaDesk.desk.wayNo');
        return exitsOf(n.type, n.config).find((p) => p.id === exit)?.label ?? exit;
      }
    };
    const noted = new Set(inputs.flatMap((i) => (i.kind === 'flow' ? [...notesOfFlow(i.flow).keys()].map((step) => `${i.flow.id}:${step}`) : [])));
    const rows = deskRows(inputs, {
      stream, skipped: new Set(config.skipped ?? []), noted, ...(content.useOf === undefined ? {} : { useOf: content.useOf }),
      inner: (n) => { const f = textOf(n.config.flow); return f === '' ? null : content.flowRef?.(f) ?? f; }
    }, words);
    return { rows, aside: asideOf(rows, stream), notesAt };
  }, [content, partsKey, skippedKey, stream, t.lang]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Before a lesson begins, and where it was stopped: one button (also over the computer's layout). */
export function LessonStart({ state, at, busy, onStart }: { state: SessionRow['state']; at: string; busy: boolean; onStart: () => void }) {
  const t = useT();
  const stopped = state === 'paused';
  return (
    <section className="cg-desk-start" data-desk-start={state}>
      <button type="button" className="wk-btn" disabled={busy} onClick={onStart} data-desk-go-on="">
        {!stopped ? t('cogitaDesk.desk.start') : at === '' ? t('cogitaDesk.desk.goOnPlain') : <span className="cg-desk-name"><TexText text={t('cogitaDesk.desk.goOn', { name: at })} /></span>}
      </button>
      <p className="cg-muted">{stopped ? t('cogitaDesk.desk.stoppedSays') : t('cogitaDesk.desk.startSays')}</p>
    </section>
  );
}

export interface LessonDeskProps {
  readonly session: SessionRow;
  readonly title: string;
  readonly opened: readonly Opened[];
  readonly slots: readonly { readonly index: number; readonly form: string; readonly count: number }[];
  readonly send: Send;
  readonly ready: boolean;
  /** This tab does what happens by itself; every button here takes the lead first. */
  readonly leading: boolean;
  readonly onLead: () => Promise<void>;
  readonly onBack: () => void;
  /** The address of the big screen. */
  readonly screenHref: string;
  /** The QR code and the link to join (a lesson with a code); who of the class is here. */
  readonly join?: ReactNode;
  readonly who?: ReactNode;
  /** The room: who was heard when (a lesson of a class). */
  readonly pulse?: RoomPulse | null;
  /** "Computer layout". */
  readonly onWide?: () => void;
}

export function LessonDesk({ session, title, opened, slots, send, ready, leading, onLead, onBack, screenHref, join, who, pulse, onWide }: LessonDeskProps) {
  const t = useT();
  return (
    <StagePlace spec={{ kind: 'lesson', name: title, address: typeof window === 'undefined' ? '' : window.location.hash, inside: null, look: 'fill', cls: 'cg-desk-place', onLeave: onBack }}>
      <DeskIn {...{ session, title, opened, slots, send, ready, leading, onLead, onBack, screenHref, join, who, pulse, onWide }} label={t('cogitaDesk.desk.open')} />
    </StagePlace>
  );
}

function DeskIn({ session, title, opened, slots, send, ready, leading, onLead, screenHref, join, who, pulse = null, onWide, label }: LessonDeskProps & { readonly label: string }) {
  const t = useT();
  const { lib } = useCtx();
  const running = session.state === 'running';
  const over = session.state === 'finished' || session.state === 'closed';
  /* While the class works on its own nothing goes on by itself: no clock closes a vote nobody sees. */
  const ownNow = ownRunNow(opened) !== null;
  const engine = useLessonEngine({ session, opened, send, ready: ready && running, leading: leading && !ownNow, quiet: true });
  const { config, content, stepNow, latestStep, open, atStep, qTally, pTally, advice, given, together, now, busy } = engine;
  const [extra, setExtra] = useState<'join' | 'who' | 'own' | null>(null);
  const { rows, aside, notesAt } = useDeskRows(content, config, opened, engine.partName);

  /* Where the class stands (before the beginning: where it will begin). */
  const at = latestStep !== null && (latestStep.kind === 'end' || latestStep.step !== '') ? latestStep : stepNow;
  const ended = at !== null && at.kind === 'end';
  const atKey = at === null || at.kind === 'end' ? null : stepKeyOf(at);
  const row = rows.find((r) => r.row === 'step' && r.key === atKey);
  const notes = at === null || at.kind === 'end' ? null : notesAt(at.flow, 'step' in at ? at.step ?? '' : '');
  const whole = useMemo(() => (engine.flow === undefined ? null : notesOfLesson(lib.docs('flow').find((d) => d.id === engine.flow!.id)?.data)), [engine.flow, lib, lib.revision]);

  /* A new step begins at the top: its picture, its notes. */
  const page = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => { if (page.current !== null) page.current.scrollTop = 0; }, [atKey, ended]);
  useEffect(() => { if (over) setExtra(null); }, [over]);

  /* The big screen says when it was opened by the clock of the service: a phone whose clock is wrong would not know that it is there. */
  const clock = Date.now() + (pulse?.offset ?? 0);
  const follow = followNow(opened, false, clock);
  const inClass = config?.follow === true;
  const seqOf = (kind: string): number => opened.reduce((m, o) => (o.event.kind === kind ? Math.max(m, o.event.seq) : m), -1);
  const onMap = inClass && seqOf(FOLLOW_SHOW) > seqOf('step');

  /** Every action takes the lead first, when another device had it. */
  const act = (what: () => void) => { if (!leading) void onLead().catch(() => undefined); what(); };
  /* 2026-12-26 — a lesson with a code waits for its pupils, before it begins and before it goes on: they need the code now, not under "More". */
  const waits = !running && !over;
  const own = useOwn({ opened, engine, send, act });
  const flows = useMemo(() => new Set((config?.parts ?? []).flatMap((p) => (isFlowPart(p) ? [p.flow] : []))), [JSON.stringify(config?.parts ?? null)]); // eslint-disable-line react-hooks/exhaustive-deps
  const showMap = () => {
    if (onMap) { engine.resend(); return; }
    const view = follow.map === null ? baseWorldViewOf(lib) : null;
    void engine.run(async () => {
      if (view !== null) await send(FOLLOW_MAP, { view, cam: null, chosen: null, mode: 'all', slice: [], at: Date.now() } satisfies FollowMapState);
      await send(FOLLOW_SHOW, { kind: 'map', at: Date.now() });
    });
  };
  const end = () => {
    void ask({ title: t('cogitaDesk.desk.endAsk'), body: t('cogitaDesk.desk.endSays'), confirm: t('cogitaDesk.desk.end') })
      .then((yes) => { if (yes) void engine.run(() => setSessionState(session.sessionId, 'finished')); });
  };
  const again = () => {
    void ask({ title: t('cogitaLesson.host.restart'), body: t('cogitaLesson.host.restartSays'), confirm: t('cogitaLesson.host.restartYes') }).then((yes) => { if (yes) act(engine.restart); });
  };

  if (config === null) return <p className="wk-error">{t('cogitaLesson.host.noConfig')}</p>;
  if (!engine.loaded) return <Loading label={t('cogitaLesson.host.loading')} />;

  const voters = new Set(given.map((g) => g.participant)).size;
  const vote = running && atStep && !onMap && !ownNow ? open : null;
  const ways = running && !onMap && !ownNow && stepNow !== null && (stepNow.kind === 'choice' || stepNow.kind === 'chapters') ? stepNow.options : null;
  const counts = vote !== null && vote.kind !== 'question' ? pTally?.counts : undefined;
  const last = stepNow !== null && stepNow.kind === 'end' && engine.partAt + 1 >= config.parts.length;
  const items = [
    running && inClass && !ownNow && { label: t('cogitaFollow.desk.title'), icon: 'user' as const, checked: extra === 'own', onSelect: () => setExtra((x) => (x === 'own' ? null : 'own')) },
    ...(inClass && PUPILS_FRONT_BUILT ? PUPILS_SHOWS.map((show, i) => ({
      label: t(`cogitaDesk.desk.show.${show}`), checked: follow.pupils === show, ...(i === 0 ? { above: t('cogitaDesk.desk.pupils') } : {}), onSelect: () => act(() => engine.save({ pupils: show }))
    })) : []),
    { label: t('cogitaDesk.desk.openScreen'), icon: 'external' as const, above: '', onSelect: () => { window.open(screenHref, '_blank', 'noopener'); } },
    join !== undefined && !waits && { label: t('cogitaDesk.desk.link'), icon: 'link' as const, checked: extra === 'join', onSelect: () => setExtra((x) => (x === 'join' ? null : 'join')) },
    who !== undefined && { label: t('cogitaDesk.desk.who'), icon: 'users' as const, checked: extra === 'who', onSelect: () => setExtra((x) => (x === 'who' ? null : 'who')) },
    onWide !== undefined && { label: t('cogitaDesk.desk.wide'), icon: 'grid' as const, onSelect: onWide },
    running && { label: t('cogitaDesk.desk.stop'), icon: 'pause' as const, above: '', onSelect: () => act(() => { if (inClass) releaseFollow(); engine.pause(); }) },
    running && { label: t('cogitaLesson.host.restart'), icon: 'history' as const, onSelect: again },
    !over && { label: t('cogitaDesk.desk.end'), icon: 'check' as const, onSelect: end }
  ];

  return (
    <div className="cg-desk" data-desk={session.sessionId} data-desk-session={session.state} data-desk-at={atKey ?? (ended ? 'end' : '')} data-desk-here={stepNow === null ? '' : stepKeyOf(stepNow)}
      data-desk-synced={engine.synced ? '1' : '0'} aria-label={label}>
      <StageOwn><MenuButton label={t('cogitaDesk.desk.more')} items={items} className="wk-icon-btn cg-desk-more" /></StageOwn>
      <div ref={page} className="cg-desk-page" data-desk-page="">
        <div className="cg-desk-seen">
          <DeskPictures session={session} opened={opened} slots={slots} title={title} there={now.joined} clock={clock} />
          {over && <p className="cg-desk-over" data-desk-over="">{t('cogitaDesk.desk.notRunning')}</p>}
          {!running && !over && <LessonStart state={session.state} at={row !== undefined && row.row === 'step' ? row.name : ''} busy={busy || !ready} onStart={() => act(engine.goOn)} />}
          {extra === 'own' && running && !ownNow && <OwnChoose own={own} opened={opened} engine={engine} onDone={() => setExtra(null)} />}
          {ownNow && <OwnNow own={own} opened={opened} pulse={pulse} content={content} parts={flows} />}
          {(waits || extra === 'join') && join !== undefined && <section className="cg-desk-extra" data-desk-extra="join">{join}</section>}
          {extra === 'who' && <section className="cg-desk-extra" data-desk-extra="who">{who}</section>}
          {vote !== null && vote.kind === 'question' && vote.card !== undefined && qTally !== null && (
            <section className="cg-desk-vote" data-desk-vote={vote.index} data-desk-round={vote.round} data-desk-closed={vote.closed ? '1' : '0'} data-desk-votes={voters}>
              <p className="cg-desk-count"><strong>{t('cogitaLesson.host.voted', { count: voters, total: Math.max(now.joined, voters) })}</strong></p>
              {!vote.closed && vote.deadline !== undefined && together !== undefined && <VoteClock closesAt={vote.deadline} seconds={Math.max(1, together.seconds)} />}
              {voters > 0 && <TallyBars bars={inVoteOrder(vote.card, questionOf(opened, vote.index)?.order, qTally.bars)} votes={qTally.votes} form={vote.card.answer.form} reveal={vote.closed} tags={qTally.tags} />}
              <p>{t('cogitaLesson.host.correctIs')} <TexText text={answerText(vote.card)} /></p>
              {vote.closed && advice !== null && <p className={`cg-lesson-advice is-${advice}`} data-desk-advice={advice}>{t(`cogitaLesson.advice.${advice}`)}</p>}
            </section>
          )}
          {ways !== null && stepNow !== null && (
            <section className="cg-desk-vote" data-desk-ways={ways.length} data-desk-votes={voters}>
              <p className="cg-desk-count"><strong>{stepNow.kind === 'choice' ? t('cogitaLesson.host.voteWay') : t('cogitaLesson.host.voteOrder')}</strong>{vote !== null && <> · {t('cogitaLesson.host.voted', { count: voters, total: Math.max(now.joined, voters) })}</>}</p>
              <p className="cg-muted">{t('cogitaDesk.desk.whichWay')}</p>
              {ways.map((o, i) => (
                <button key={o.exit} type="button" className={`cg-desk-choose${vote !== null && vote.closed && pTally?.winner === i ? ' is-won' : ''}`} disabled={!o.open} data-desk-choose={o.exit}
                  aria-label={t('cogitaDesk.desk.wayFor', { name: o.label })} onClick={() => act(() => engine.choose(o.exit))}>
                  <span className="cg-desk-name"><TexText text={o.label} /></span>{counts !== undefined && <span className="cg-muted">{t('cogitaDesk.desk.waySays', { count: counts[i] ?? 0 })}</span>}
                </button>
              ))}
            </section>
          )}
          {engine.failed !== null && <p className="wk-error" role="alert">{engine.failed}</p>}
        </div>
        <div className="cg-desk-read">
          {ended ? <p className="cg-desk-over" data-desk-end="">{t('cogitaDesk.desk.over')}</p> : <DeskNotes key={atKey ?? ''} notes={notes} lib={lib} />}
          {whole !== null && <details className="cg-desk-whole" data-desk-whole=""><summary>{t('cogitaDesk.notes.whole')}</summary><DeskNotes notes={whole} lib={lib} quiet /></details>}
          <h3 className="cg-desk-h">{t('cogitaDesk.desk.steps')}</h3>
          <DeskSteps rows={rows} aside={aside} onGo={!running ? null : ownNow ? (s) => own.show(s.flow, s.step) : (s) => act(() => engine.goTo({ flow: s.flow, step: s.step }))} onLeave={over ? null : (key, out) => engine.skip(key, out)} />
        </div>
      </div>
      {running && ownNow && (
        <div className="cg-desk-nav" data-desk-nav="own">
          <button type="button" className="wk-btn" disabled={busy} onClick={own.back} title={t('cogitaFollow.desk.backSays')} data-own-back="">{t('cogitaFollow.desk.back')}</button>
        </div>
      )}
      {running && !ownNow && (
        <div className="cg-desk-nav" data-desk-nav="">
          {vote !== null && !vote.closed && <button type="button" className="wk-btn cg-desk-close" disabled={busy} onClick={() => act(engine.close)} data-desk-close="">{t('cogitaDesk.desk.closeShow')}</button>}
          {vote !== null && vote.closed && vote.kind === 'question' && <button type="button" className="wk-btn wk-btn-line cg-desk-close" disabled={busy} onClick={() => act(engine.again)} data-desk-again="">{t('cogitaDesk.desk.again')}</button>}
          <div className={`cg-desk-keys${inClass ? ' has-map' : ''}`}>
            <button type="button" className="wk-btn wk-btn-line" disabled={engine.backStep === null || !engine.synced} onClick={() => act(engine.back)} data-desk-back="">{t('cogitaDesk.desk.back')}</button>
            {inClass && <button type="button" className="wk-btn wk-btn-line" aria-pressed={onMap} disabled={busy} onClick={() => act(showMap)} data-desk-map="">{t('cogitaDesk.desk.map')}</button>}
            {last ? <button type="button" className="wk-btn" onClick={end} data-desk-finish="">{t('cogitaDesk.desk.end')}</button>
              : <button type="button" className={`wk-btn${vote !== null && !vote.closed ? ' wk-btn-line' : ''}`} disabled={!engine.synced || stepNow === null} onClick={() => act(engine.forward)} data-desk-next="">
                {stepNow !== null && stepNow.kind === 'end' ? t('cogitaLesson.host.nextPart', { name: engine.partName(config.parts[engine.partAt + 1]) }) : t('cogitaDesk.desk.next')}<Icon name="next" />
              </button>}
          </div>
        </div>
      )}
      {/* The player that walks the story: never seen, never heard, never in the way of the focus. */}
      <div className="cg-desk-player" hidden aria-hidden="true"><InFullFrame.Provider value>{engine.player}</InFullFrame.Provider></div>
    </div>
  );
}
