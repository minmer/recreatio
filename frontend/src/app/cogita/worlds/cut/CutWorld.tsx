/**
 * 2026-12-26 — THE PAGE "DIVIDE OR PUT TOGETHER" (documentation/COGITA-WORLDS.md, 4d), in "Set up" beside the groups of worlds
 * (`ustawienia/podzial`; only for whoever writes in this world). One way down the page, each step only after the one before:
 *
 * <code>
 *   choose     what goes (regions, topics) and how the new world is called — or which world comes in here
 *   look       what would happen (`preview.ts`, shown by `CutSays.tsx`): nothing is written
 *   try        both states worked out in memory with the own progress and compared (`tryCut.ts`): nothing is written
 *   do         the same plan, made anew with today's state, tried once more and carried out (`run.ts`); only after a trial without a difference
 *   … waiting  one that was begun and stopped: go on, or give it up as long as nothing has moved
 * </code>
 * What is being carried out goes on when the page is left (`running.ts`). `OFFERED` (`offered.ts`): without the last button.
 */

import { useMemo, useState, type ReactNode } from 'react';

import { LANGS, loadLang, t as tNow, useT, withLang } from '../../../core/i18n';
import type { Me } from '../../../core/me';
import { WorkspaceError } from '../../../core/session';
import { Icon } from '../../../ui/icons';
import { Segment } from '../../../ui/Segment';
import { TexText } from '../../../ui/tex/Tex';
import { WorkButton } from '../../../ui/WorkButton';
import { holderOfMe } from '../../holders';
import { contentLangOf } from '../../lang';
import { BASES_CHANGED } from '../../sources';
import { WORLD_HANDLE, type CogitaLibrary } from '../../store';
import { useAsync, useBusy, useCtx } from '../../ui';
import { handleFrom, openWorld, readableBases } from '../../worlds';
import { cogitaPath } from '../../parts';
import { homeIdOf } from '../home';
import { allNears, basesOf } from '../near';
import { choosablesOf, towersOf, type Choosable } from './choose';
import { CutSays, JoinSays, nameOf, Refused, TrialSays } from './CutSays';
import { heldOf } from './fromLearner';
import { OFFERED } from './offered';
import { readForCut, type CutChoice, type CutPlan, type JoinPlan, type RefusalCode } from './plan';
import { previewCut, previewJoin, type CutPreview, type JoinPreview } from './preview';
import { recordsOf, unfinished, type CutRecord } from './records';
import { carryOut, CutStopped, giveUp, goOn, planCutNow, planJoinNow, PlanRefused, type CutPlanned } from './run';
import { carry, seenRunning, useRunning, type Running } from './running';
import { tryPlan } from './tryCut';
import './cutWorld.css';

type Mode = 'cut' | 'join';
/** The trial made once more, right before anything is done, says something else than the one shown. */
class Differs extends Error { constructor() { super('differs'); } }

export function CutWorld() {
  const t = useT();
  const { lib, me, writes, href } = useCtx();
  const running = useRunning(lib.libraryId);
  const waiting = unfinished(lib);
  const [mode, setMode] = useState<Mode>('cut');
  const body = (): ReactNode => {
    if (me === null || !writes) return <p className="cg-muted">{t('worldCut.notYours')}</p>;
    if (running === null && waiting === null && homeIdOf(lib.store) !== null) return <p className="cg-muted">{t('worldCut.notHere')}</p>;
    if (running !== null) return <Run me={me} now={running} />;
    if (waiting !== null) return <Waiting me={me} record={waiting} />;
    return (
      <>
        <Segment<Mode> now={mode} busy={false} onPick={setMode} options={[{ value: 'cut', label: t('worldCut.mode.cut') }, { value: 'join', label: t('worldCut.mode.join') }]} />
        {mode === 'cut' ? <Divide me={me} /> : <Together me={me} />}
      </>
    );
  };
  return (
    <div className="cg cw" data-cut="">
      <div className="cg-setup-head">
        <a className="wk-link" href={href('ustawienia')}><Icon name="back" />{t('cogitaMenu.menu.setup')}</a>
        <h2 className="wk-h2">{t('worldCut.title')}</h2>
      </div>
      {body()}
    </div>
  );
}

/* -- Words for what went wrong ------------------------------------------------------------------------------------------------------ */

const CODES: ReadonlySet<string> = new Set<RefusalCode>(['partial', 'nothingChosen', 'everythingChosen', 'unknownChoice', 'noName', 'badHandle', 'handleTaken', 'sourceMissing', 'sourcesFull', 'worldsFull', 'groupsFull', 'tooManyMoves',
  'tooManyEntries', 'tooBig', 'notSettled', 'noWrite', 'otherArea', 'sameName', 'nothingToJoin']);
function useSayError(): (e: unknown) => string {
  const t = useT();
  return (e) => {
    if (e instanceof Differs) return t('worldCut.failed.differs');
    if (e instanceof CutStopped) return e.why === 'stale' ? t('worldCut.failed.stale', { count: e.count }) : t('worldCut.failed.other');
    if (e instanceof PlanRefused && CODES.has(e.code)) return t(`worldCut.refused.${e.code}`, { what: '…', count: 0, max: 0 });
    return e instanceof WorkspaceError && e.message !== '' ? e.message : t('worldCut.failed.unknown');
  };
}

/** Tried again with the plan that is about to be done; it fails when anything of the own progress would be another. */
const checkedWith = (me: Me, libs: readonly CogitaLibrary[]) => async (plan: CutPlanned): Promise<void> => {
  const trial = await tryPlan(libs, plan, [await heldOf(libs, holderOfMe(me))]);
  if (trial?.same !== true) throw new Differs();
};
/** The list of bases is another one, and a world this tab opened for a link was opened as it was before. */
const changed = (me: Me): void => { void readableBases(me, true).catch(() => undefined); window.dispatchEvent(new Event(BASES_CHANGED)); };

/* -- Dividing ------------------------------------------------------------------------------------------------------------------------- */

function Divide({ me }: { me: Me }) {
  const t = useT();
  const { lib, name: own } = useCtx();
  const read = useAsync(() => readForCut(lib).then(choosablesOf), [lib, lib.revision]);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [name, setName] = useState('');
  const [link, setLink] = useState<string | null>(null);
  const [seen, setSeen] = useState<{ readonly plan: CutPlan; readonly p: CutPreview } | null>(null);
  const [tried, setTried] = useState<CutPreview | null>(null);
  const say = useSayError();
  const [failed, setFailed] = useState<string | null>(null);
  const towers = useMemo(() => (read == null ? [] : towersOf(read, ticked)), [read, ticked]);
  if (read === undefined) return <p className="cg-muted">{t('worldCut.reading')}</p>;
  if (read === null) return <p className="wk-error">{t('worldCut.failed.unknown')}</p>;
  if (read.towers.length < 2) return <p className="cg-muted">{t('worldCut.small')}</p>;

  const handle = link ?? (name.trim() === '' ? '' : handleFrom(name));
  const again = <A,>(set: (a: A) => void) => (a: A): void => { set(a); setSeen(null); setTried(null); setFailed(null); };
  const tick = again((key: string) => setTicked((had) => { const next = new Set(had); if (!next.delete(key)) next.add(key); return next; }));
  const choice: CutChoice = { name, handle, towers };
  const ready = name.trim() !== '' && WORLD_HANDLE.test(handle) && towers.length > 0 && towers.length < read.towers.length;
  const oops = (e: unknown): void => setFailed(say(e));

  const look = async (): Promise<void> => {
    setSeen(null); setTried(null); setFailed(null);
    const lang = contentLangOf(lib);
    if (LANGS.includes(lang)) await loadLang(lang);
    const plan = await planCutNow({ ring: me.ring, lib }, choice, withLang(lang, () => tNow('worldCut.commonName', { name: own })));
    setSeen({ plan, p: await previewCut(lib, plan, { nears: await allNears(me).catch(() => []), trial: false }) });
  };
  const tryIt = async (): Promise<void> => {
    if (seen === null) return;
    setTried(null); setFailed(null);
    setTried(await previewCut(lib, seen.plan, { held: await heldOf([lib], holderOfMe(me)) }));
  };
  const cut = (): Promise<void> => carry(lib.libraryId, 'cut', async (step) => {
    const plan = await planCutNow({ ring: me.ring, lib }, choice, seen!.plan.common?.name, seen!.plan.newIds);
    if (plan.refused.length === 0) await checkedWith(me, [lib])(plan);
    await carryOut(plan, { ring: me.ring, lib, step });
    changed(me);
    return [plan.here, plan.there];
  });

  return (
    <>
      <section className="cg-card" data-cut-choose="">
        <h3>{t('worldCut.choose.title')}</h3>
        <p className="cg-muted">{t('worldCut.choose.says')}</p>
        <Ticks title={t('worldCut.choose.regions')} list={read.regions} ticked={ticked} onTick={tick} />
        {read.tags.length > 0 && (
          <details className="cw-more" open={read.regions.length < 2 ? true : undefined}>
            <summary>{t('worldCut.choose.tags')}</summary>
            <Ticks title={t('worldCut.choose.tags')} list={read.tags} ticked={ticked} onTick={tick} />
          </details>
        )}
        <p className="cw-sum" role="status" data-cut-count={towers.length}>{towers.length === read.towers.length ? t('worldCut.choose.all') : t('worldCut.choose.sum', { count: towers.length, all: read.towers.length })}</p>
        <label className="wk-field">
          <span>{t('worldCut.choose.name')}</span>
          <input value={name} maxLength={120} onChange={(e) => again(setName)(e.target.value)} data-cut-name="" />
        </label>
        <label className="wk-field">
          <span>{t('worldCut.choose.handle')}</span>
          <input value={handle} maxLength={40} spellCheck={false} autoCapitalize="none" onChange={(e) => again(setLink)(e.target.value.trim().toLowerCase())} data-cut-handle="" />
          <span className="wk-hint">{t('worldCut.choose.handleHint')}</span>
        </label>
        <div className="cg-row">
          <WorkButton label={t('worldCut.look')} className="wk-btn" disabled={!ready} run={look} onError={oops} attrs={{ 'data-cut-look': '' }} />
        </div>
        {failed !== null && seen === null && <p className="wk-error">{failed}</p>}
      </section>
      {seen !== null && (
        <section className="cg-card" data-cut-preview="">
          <h3>{t('worldCut.preview')}</h3>
          {seen.p.refused.length > 0 ? <Refused list={seen.p.refused} nameOfBase={(id) => lib.settings().sources.find((s) => s.id === id)?.name ?? id} /> : <CutSays lib={lib} p={seen.p} />}
        </section>
      )}
      {seen !== null && seen.p.refused.length === 0 && (
        <TryAndDo tried={tried} libs={[lib]} onTry={tryIt} failed={failed} onError={oops}
          offered={OFFERED.cut} title={t('worldCut.do.title')} button={t('worldCut.do.cut')} onDo={() => void cut()}
          says={[
            t('worldCut.do.fresh', { name: seen.plan.there.name }),
            t('worldCut.do.keeps'),
            t('worldCut.do.links'),
            t('worldCut.do.moment'),
            t('worldCut.do.stay', { name: seen.plan.here.name }),
            ...(OFFERED.join ? [t('worldCut.do.back')] : [])
          ]} />
      )}
    </>
  );
}

/** Regions or topics, each with how many towers it has; those inside one open below it. */
function Ticks({ title, list, ticked, onTick }: { title: string; list: readonly Choosable[]; ticked: ReadonlySet<string>; onTick: (key: string) => void }) {
  const t = useT();
  const { lib } = useCtx();
  const row = (c: Choosable, by: boolean): ReactNode => (
    <li key={c.key}>
      <label className="wk-check cw-tick">
        <input type="checkbox" checked={by || ticked.has(c.key)} disabled={by} onChange={() => onTick(c.key)} data-cut-tick={c.key} />
        <span><TexText text={c.name ?? t('worldCut.choose.around', { name: c.central === undefined ? '…' : nameOf([lib], c.central) })} /> <span className="cg-muted">{t('worldCut.facts.towers', { count: c.towers.length })}</span></span>
      </label>
      {c.inside.length > 0 && (
        <details>
          <summary>{t('worldCut.choose.inside')}</summary>
          <ul>{c.inside.map((x) => row(x, by || ticked.has(c.key)))}</ul>
        </details>
      )}
    </li>
  );
  return <ul className="cw-ticks" aria-label={title}>{list.map((c) => row(c, false))}</ul>;
}

/* -- The trial, and the last button -------------------------------------------------------------------------------------------------------- */

function TryAndDo({ tried, libs, onTry, failed, onError, offered, title, button, onDo, says }: {
  tried: CutPreview | JoinPreview | null; libs: readonly CogitaLibrary[]; onTry: () => Promise<void>; failed: string | null; onError: (e: unknown) => void;
  offered: boolean; title: string; button: string; onDo: () => void; says: readonly string[];
}) {
  const t = useT();
  const trial = tried?.trial;
  const differences = trial?.differences.flat() ?? [];
  return (
    <>
      <section className="cg-card" data-cut-try="">
        <h3>{t('worldCut.trial.title')}</h3>
        <p className="cg-muted">{t('worldCut.trial.says')}</p>
        <div className="cg-row"><WorkButton label={t('worldCut.trial.do')} className="wk-btn" run={onTry} onError={onError} attrs={{ 'data-cut-trial-do': '' }} /></div>
        {trial !== undefined && <TrialSays libs={libs} differences={differences} fresh={tried?.findings ?? []} />}
        {failed !== null && <p className="wk-error">{failed}</p>}
      </section>
      {trial !== undefined && differences.length === 0 && (offered ? (
        <section className="cg-card" data-cut-do="">
          <h3>{title}</h3>
          <ul className="cw-does">{says.map((s) => <li key={s}>{s}</li>)}</ul>
          <div className="cg-row"><button type="button" className="wk-btn" onClick={onDo} data-cut-go="">{button}</button></div>
        </section>
      ) : <p className="wk-note" data-cut-off="">{t('worldCut.notOffered')}</p>)}
    </>
  );
}

/* -- Putting two worlds together --------------------------------------------------------------------------------------------------------------- */

function Together({ me }: { me: Me }) {
  const t = useT();
  const { lib, name: own } = useCtx();
  const say = useSayError();
  const [failed, setFailed] = useState<string | null>(null);
  const [pick, setPick] = useState('');
  const [seen, setSeen] = useState<{ readonly other: CogitaLibrary; readonly plan: JoinPlan; readonly p: JoinPreview } | null>(null);
  const [tried, setTried] = useState<JoinPreview | null>(null);
  /* Worlds with towers in the same area where I write; those that were cut out of this one (or this one out of them) first. */
  const list = useAsync(async () => {
    const may = new Set((await basesOf(me, true)).filter((b) => b.writes && b.areaId === lib.areaId && b.libraryId !== lib.libraryId).map((b) => b.libraryId));
    const kin = new Set(recordsOf(lib).flatMap((r) => [r.here?.id, r.there?.id]));
    const near = (await allNears(me)).filter((n) => may.has(n.libraryId) && n.home === undefined && (n.map?.ids.length ?? 0) > 0);
    return near.map((n) => ({ id: n.libraryId, name: n.name, towers: n.map!.ids.length, kin: kin.has(n.libraryId) || n.from.some((f) => f.id === lib.libraryId) }))
      .sort((a, b) => Number(b.kin) - Number(a.kin) || a.name.localeCompare(b.name));
  }, [lib, me]);
  if (list === undefined) return <p className="cg-muted">{t('worldCut.reading')}</p>;
  if (list === null) return <p className="wk-error">{t('worldCut.failed.unknown')}</p>;
  if (list.length === 0) return <p className="cg-muted" data-join-none="">{t('worldCut.join.none')}</p>;
  const chosen = list.find((x) => x.id === pick) ?? list[0]!;
  const oops = (e: unknown): void => setFailed(say(e));

  const look = async (): Promise<void> => {
    setSeen(null); setTried(null); setFailed(null);
    const other = await openWorld(me, chosen.id);
    if (other === null) throw new Error('');
    await other.store.sync();
    const plan = await planJoinNow({ ring: me.ring, lib, other });
    setSeen({ other, plan, p: await previewJoin(lib, other, plan, { nears: await allNears(me).catch(() => []), trial: false }) });
  };
  const tryIt = async (): Promise<void> => {
    if (seen === null) return;
    setTried(null); setFailed(null);
    setTried(await previewJoin(lib, seen.other, seen.plan, { held: await heldOf([lib, seen.other], holderOfMe(me)) }));
  };
  const join = (): Promise<void> => carry(lib.libraryId, 'join', async (step) => {
    const { other, plan: was } = seen!;
    await Promise.all([lib.store.sync(), other.store.sync()]);
    const plan = await planJoinNow({ ring: me.ring, lib, other }, was.newIds);
    if (plan.refused.length === 0) await checkedWith(me, [lib, other])(plan);
    await carryOut(plan, { ring: me.ring, lib, other, step });
    changed(me);
    return [plan.into];
  });

  return (
    <>
      <section className="cg-card" data-join-choose="">
        <h3>{t('worldCut.join.title')}</h3>
        <p className="cg-muted">{t('worldCut.join.says', { name: own })}</p>
        <label className="wk-field">
          <span>{t('worldCut.join.which')}</span>
          <select value={chosen.id} onChange={(e) => { setPick(e.target.value); setSeen(null); setTried(null); setFailed(null); }} data-join-pick="">
            {list.map((x) => <option key={x.id} value={x.id}>{t(x.kin ? 'worldCut.join.kin' : 'worldCut.join.row', { name: x.name, towers: t('worldCut.facts.towers', { count: x.towers }) })}</option>)}
          </select>
        </label>
        <div className="cg-row"><WorkButton label={t('worldCut.look')} className="wk-btn" run={look} onError={oops} attrs={{ 'data-cut-look': '' }} /></div>
        {failed !== null && seen === null && <p className="wk-error">{failed}</p>}
      </section>
      {seen !== null && (
        <section className="cg-card" data-cut-preview="">
          <h3>{t('worldCut.preview')}</h3>
          {seen.p.refused.length > 0 && <Refused list={seen.p.refused} nameOfBase={(id) => list.find((x) => x.id === id)?.name ?? (id === lib.libraryId ? own : id)} />}
          <JoinSays lib={lib} other={seen.other} p={seen.p} />
        </section>
      )}
      {seen !== null && seen.p.refused.length === 0 && (
        <TryAndDo tried={tried} libs={[lib, seen.other]} onTry={tryIt} failed={failed} onError={oops}
          offered={OFFERED.join} title={t('worldCut.do.joinTitle')} button={t('worldCut.do.join')} onDo={() => void join()}
          says={[t('worldCut.do.into', { into: seen.plan.into.name, gone: seen.plan.gone.name }), t('worldCut.do.keeps'), t('worldCut.do.links'), t('worldCut.do.moment'), t('worldCut.do.stayEmpty', { name: seen.plan.gone.name })]} />
      )}
    </>
  );
}

/* -- Being done, stopped, done ------------------------------------------------------------------------------------------------------------- */

const STEPS: readonly Running['step'][] = ['check', 'record', 'seal', 'make', 'send', 'finish'];

function Run({ me, now }: { me: Me; now: Running }) {
  const t = useT();
  const { lib } = useCtx();
  const say = useSayError();
  const at = STEPS.indexOf(now.step);
  if (now.state === 'done') {
    return (
      <section className="cg-card" data-cut-done={now.what}>
        <h3>{t(now.what === 'cut' ? 'worldCut.done.cut' : 'worldCut.done.join')}</h3>
        <p>{t('worldCut.done.says')}</p>
        <ul className="cw-worlds-done">
          {now.worlds.map((w) => <li key={w.id}><a className="wk-btn wk-btn-line" href={cogitaPath(w.id, 'swiat')} data-cut-world-link={w.id}><Icon name="map" />{w.name}</a></li>)}
        </ul>
        <div className="cg-row"><button type="button" className="wk-link-btn" onClick={seenRunning}>{t('worldCut.done.close')}</button></div>
      </section>
    );
  }
  const waiting = now.state === 'failed' ? unfinished(lib) : null;
  return (
    <>
      <section className="cg-card" data-cut-run={now.state}>
        <h3>{t(now.state === 'failed' ? 'worldCut.run.stopped' : now.what === 'cut' ? 'worldCut.run.cut' : 'worldCut.run.join')}</h3>
        <ol className="cw-steps">
          {STEPS.filter((s) => now.what === 'cut' || s !== 'make').map((s) => {
            const i = STEPS.indexOf(s);
            return (
              <li key={s} aria-current={i === at ? 'step' : undefined} className={i < at ? 'is-done' : i === at ? 'is-now' : ''} data-cut-step={s}>
                <span className="cw-step-mark" aria-hidden="true">{i < at && <Icon name="check" />}</span>
                <span>{t(`worldCut.run.${s}`)}{i === at && now.state === 'running' && now.total > 1 && <span className="cg-muted"> {t('uiWork.work.count', { done: now.done, total: now.total })}</span>}</span>
              </li>
            );
          })}
        </ol>
        {now.state === 'running' ? <p className="cg-muted" role="status">{t('worldCut.run.leave')}</p> : (
          <>
            <p className="wk-error" role="alert" data-cut-failed="">{say(now.error)}</p>
            {waiting === null && <div className="cg-row"><button type="button" className="wk-btn" onClick={seenRunning}>{t('worldCut.run.again')}</button></div>}
          </>
        )}
      </section>
      {waiting !== null && <Waiting me={me} record={waiting} />}
    </>
  );
}

/** One that was begun and is not at its end — here, or on another device. */
function Waiting({ me, record }: { me: Me; record: CutRecord }) {
  const t = useT();
  const { lib, name: own } = useCtx();
  const { busy, failed, run } = useBusy();
  const moved = record.state === 'moved';
  const on = (): Promise<void> => carry(lib.libraryId, record.what, async (step) => {
    const other = record.what === 'join' ? await openWorld(me, record.gone!.id) : null;
    if (record.what === 'join' && other === null) throw new Error('');
    const libs = [lib, ...(other === null ? [] : [other])];
    await goOn({ ring: me.ring, lib, step, check: checkedWith(me, libs), ...(other === null ? {} : { other }) }, record);
    changed(me);
    return record.what === 'join' ? [record.into!] : [record.here!, record.there!];
  });
  return (
    <section className="cg-card" data-cut-waiting={record.state}>
      <h3>{t('worldCut.waiting.title')}</h3>
      <p>{record.what === 'cut' ? t('worldCut.waiting.cut', { name: record.there?.name ?? '' }) : t('worldCut.waiting.join', { into: record.into?.name ?? own, gone: record.gone?.name ?? '' })} {t(moved ? 'worldCut.waiting.moved' : 'worldCut.waiting.planned')}</p>
      <div className="cg-row">
        <button type="button" className="wk-btn" disabled={busy} onClick={() => void on()} data-cut-go-on="">{t('worldCut.waiting.on')}</button>
        {!moved && <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => void run(async () => { await giveUp({ ring: me.ring, lib }, record); seenRunning(); changed(me); })} data-cut-give-up="">{t('worldCut.waiting.giveUp')}</button>}
      </div>
      {failed !== null && <p className="wk-error">{failed}</p>}
    </section>
  );
}

