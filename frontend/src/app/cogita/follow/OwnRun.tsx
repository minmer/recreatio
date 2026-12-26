/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F5) — ON THEIR OWN, TOGETHER: the teacher let the class go; this device opens the thing in its
 * own player, with the own learner and at the own place.
 *
 * <code>
 *   story   `EpisodePlayer`      the place: the learner's (`episode:<id>` and the flow)
 *   lab     `WorksheetRun`       the place: the learner's (`worksheet:<id>`)
 *   path    `FlowPlayer`         the place: the learner's (the flow)
 *   arena   `RunArena`           the run: on this device, sealed (`sealedNote.ts`) — a run through a tower has no place of its own
 * </code>
 * Who has a place goes on there, whatever the teacher's step is; the others begin at the teacher's step ("from here") or at the beginning.
 * "Back to the front" takes this away; nothing is asked, nothing is lost — the players keep their places themselves. Where one is goes to the
 * teacher (`pupilWhere.ts`): the step, never an answer. The base is read as this pupil may read it (`usePageBase`), so no way leads out.
 */

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '../../core/i18n';
import { InFullFrame } from '../../ui/FullFrame';
import { Loading } from '../../ui/Loading';
import { TexText } from '../../ui/tex/Tex';
import { readFlow } from '../flow';
import { EPISODE_POSITION, readWorksheet } from '../layers/layers';
import { positionFor, type Learner } from '../learn';
import { usePageBase, type PageBase } from '../pageBase';
import type { CogitaLibrary } from '../store';
import { CogitaContext, useAsync, useCtx } from '../ui';
import { ownThingOf, type FollowRun, type OwnThing } from './followModel';
import type { OnWhere, Where } from './pupilWhere';
import { useSealedNote } from './sealedNote';

const EpisodePlayer = lazy(() => import('../episode/EpisodePlayer').then((m) => ({ default: m.EpisodePlayer })));
const WorksheetRun = lazy(() => import('../worksheet/WorksheetRun').then((m) => ({ default: m.WorksheetRun })));
const PathRun = lazy(() => import('./OwnPath').then((m) => ({ default: m.PathRun })));
const ArenaRun = lazy(() => import('./OwnPath').then((m) => ({ default: m.ArenaRun })));

/** Does this base hold the thing (the part of a class may leave it out)? */
export function holdsThing(lib: CogitaLibrary, what: OwnThing): boolean {
  if (what.what === 'arena') return lib.entity(what.id) !== undefined;
  const kind = what.what === 'story' ? 'episode' : what.what === 'lab' ? 'worksheet' : 'flow';
  return lib.docs(kind).some((d) => d.id === what.id);
}

export interface OwnRunProps {
  readonly run: FollowRun;
  readonly library: string;
  /** The base as this pupil has it in this class; its learner (`null`: still loading). */
  readonly base: PageBase;
  readonly learner: Learner | null;
  readonly learnerFailed: (() => void) | null;
  /** The key of the lesson and a name for what is kept on this device (the run through a tower). */
  readonly sessionKey: Uint8Array;
  readonly keepAs: string;
  readonly onWhere: OnWhere;
}

export function OwnRun({ run, library, base, learner, learnerFailed, sessionKey, keepAs, onWhere }: OwnRunProps) {
  const t = useT();
  const thing = ownThingOf(run);
  /* The class sees only a part of the world, and the teacher chose something outside it: the whole base, if this pupil may read it. */
  const missing = base.lib != null && !holdsThing(base.lib, thing);
  const wide = usePageBase(missing ? library : '');
  const at = missing ? wide : base;
  const lib = at.lib;
  if (learnerFailed !== null) {
    return (
      <div className="cg-own-say" data-own-state="failed">
        <p>{t('cogitaFollow.own.failed')}</p>
        <button type="button" className="wk-btn" onClick={learnerFailed}>{t('cogitaFollow.own.again')}</button>
      </div>
    );
  }
  if (lib === undefined || (lib !== null && learner === null)) return <Loading />;
  if (lib === null || at.ctx === null || !holdsThing(lib, thing)) return <p className="cg-own-say" data-own-state="missing">{t('cogitaFollow.own.missing')}</p>;
  return (
    <CogitaContext.Provider value={at.ctx}>
      <InFullFrame.Provider value>
        <Suspense fallback={<Loading />}><Opened key={`${thing.what}:${thing.id}`} run={run} thing={thing} learner={learner!} sessionKey={sessionKey} keepAs={keepAs} onWhere={onWhere} /></Suspense>
      </InFullFrame.Provider>
    </CogitaContext.Provider>
  );
}

function Opened({ run, thing, learner, sessionKey, keepAs, onWhere }: { run: FollowRun; thing: OwnThing; learner: Learner; sessionKey: Uint8Array; keepAs: string; onWhere: OnWhere }) {
  const t = useT();
  const { lib } = useCtx();
  const [where, setWhere] = useState<Where | null>(null);
  const [shut, setShut] = useState(false);
  /* "Everybody here" again: who closed it has it open again. */
  useEffect(() => { setShut(false); }, [run.at]);
  const tellRef = useRef(onWhere);
  tellRef.current = onWhere;
  const tell = useMemo<OnWhere>(() => (w) => { setWhere(w); tellRef.current(w); }, []);
  const doc = lib.docs(thing.what === 'story' ? 'episode' : 'worksheet').find((d) => d.id === thing.id);
  const episodes = useAsync(async () => (thing.what === 'story' ? (await import('../episode/episodeLib')).episodesOf(lib) : null), [lib, lib.revision, thing.id]);
  const episode = episodes?.find((e) => e.id === thing.id);
  const sheet = useMemo(() => (thing.what === 'lab' && doc !== undefined ? readWorksheet(doc.id, doc.data) : null), [thing, doc]); // eslint-disable-line react-hooks/exhaustive-deps
  const flowDoc = lib.docs('flow').find((d) => d.id === (thing.what === 'path' ? thing.id : run.flow));
  const flow = useMemo(() => (flowDoc === undefined ? null : readFlow(flowDoc.id, flowDoc.data)), [flowDoc]);
  /* "From here": only for who has no place yet, and only when it is not the beginning anyway (decided once, when it opens). */
  const [from] = useState(() => {
    const has = (id: string, ref?: string) => positionFor(learner.progress.positions, { id, ...(ref === undefined ? {} : { ref }) }) !== undefined;
    if (flow === null || run.step === flow.start || !flow.graph.nodes.some((n) => n.id === run.step)) return undefined;
    return has(flow.id, flow.ref) || (thing.what === 'story' && has(EPISODE_POSITION(thing.id))) ? undefined : run.step;
  });
  const note = useSealedNote<unknown>(`${keepAs}:${thing.id}`, sessionKey);
  const name = run.title ?? '';

  if (shut) {
    return (
      <div className="cg-own-say" data-own-state={where?.state === 'done' ? 'done' : 'shut'}>
        {name !== '' && <h2><TexText text={name} /></h2>}
        <p>{where?.state === 'done' ? t('cogitaFollow.own.done') : t('cogitaFollow.own.shut')}</p>
        <button type="button" className={`wk-btn${where?.state === 'done' ? ' wk-btn-line' : ''}`} onClick={() => setShut(false)} data-own-open="">{t('cogitaFollow.own.open')}</button>
      </div>
    );
  }
  const close = () => setShut(true);
  return (
    <div className={`cg-own is-${thing.what}`} data-own-run={thing.what} data-own-id={thing.id} data-own-step={where?.step ?? ''} data-own-done={where?.state === 'done' ? '1' : '0'}>
      {thing.what === 'story' && (episode === undefined ? <Loading />
        : <EpisodePlayer episode={episode} mode="learn" learner={learner} onClose={close} onWhere={tell} {...(from === undefined ? {} : { from })} />)}
      {thing.what === 'lab' && sheet !== null && <WorksheetRun worksheet={sheet} mode="learn" learner={learner} onWhere={tell} />}
      {thing.what === 'path' && flow !== null && <PathRun flow={flow} learner={learner} {...(from === undefined ? {} : { from })} onWhere={tell} onClose={close} />}
      {thing.what === 'arena' && (note.value === undefined ? <Loading /> : <ArenaRun tower={thing.id} learner={learner} kept={note.value} keep={note.put} onWhere={tell} onClose={close} />)}
    </div>
  );
}
