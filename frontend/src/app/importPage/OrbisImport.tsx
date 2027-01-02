/**
 * THE ONE IMPORT PAGE — ORBIS. The documents are read as ONE import: which world (or a new one), what is new, changed and deleted in
 * plain words, every error with its place, then one button that saves all or nothing, and the way back. The logic is `orbisFlow.ts`.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { AreaPick } from '../areas/AreaPick';
import { loadAreas, type AreaRow } from '../areas/area';
import { ensurePrivateArea } from '../calendar/agenda';
import { fmtNumber, useT } from '../core/i18n';
import { keepsNameLines } from '../core/keepsName';
import { useMe, useWho, type Me } from '../core/me';
import { deleteLibrary } from '../library/library';
import { changeLine } from '../orbis/import/changes';
import { findingWords, infoLine, type Finding } from '../orbis/import/findings';
import type { Plan } from '../orbis/import/plan';
import { NO_LIBRARY } from '../orbis/content/content';
import { missingText, orbisFeatures, type Features } from '../orbis/store/features';
import { createLayer, myLayers, openLayer, type Layer } from '../orbis/store/layer';
import { baseRefused, openArea } from '../orbis/store/openness';
import type { Stack } from '../orbis/store/openStack';
import { handleOf } from '../orbis/ui/OrbisHome';
import { renamedWords, wordsOf } from '../orbis/ui/wordsOf';
import { askBeforeGone } from '../refs/BuildsOnThis';
import { AfterImport } from '../review/AfterImport';
import { partPath } from '../routes';
import { howLong, untilSaved, type Progress } from './saveProgress';
import { Loading } from '../ui/Loading';
import { WORK_READY, WorkButton, type WorkState } from '../ui/WorkButton';
import {
  keepWorld, NEW, openWorld, othersOf, planForNew, planInto, rememberedWorld, rememberWorld, saidBy, saveChange, suggestWorld, summaryOf, undo, type Along, type Said, type WorldChoice
} from './orbisFlow';
import { Problem } from './parts';

export interface OrbisImportProps {
  readonly texts: readonly string[];
  /** What came with them in a ZIP. */
  readonly along?: Along | undefined;
  /** The world the person came from. */
  readonly preset?: string | null;
  /** The world was changed (saved or taken back). */
  readonly onChanged?: () => void;
  /** After a successful import, the names of what it brought or changed — for “mark what was waiting as imported” (REVIEW-LOG.md). */
  readonly onImported?: (names: readonly string[]) => void;
  /** The import was taken back. */
  readonly onUndone?: () => void;
  /** Several imports in a row (the common page): what comes after this one. */
  readonly next?: { readonly label: string; readonly run: () => void };
  /** Opens an address below a world; left out: a link. */
  readonly openWorldPage?: (world: string, ...trail: string[]) => void;
}

export default function OrbisImport(props: OrbisImportProps) {
  const t = useT();
  const who = useWho();
  const me = useMe(who);
  const [features, setFeatures] = useState<Features | null>(null);
  useEffect(() => {
    let alive = true;
    void orbisFeatures().then((f) => { if (alive) setFeatures(f); });
    return () => { alive = false; };
  }, []);
  if (features !== null && !features.orbis) return <p className="wk-note" role="status">{missingText(features.why, t)}</p>;
  if (features === null || me === undefined || me === null) return me === null && who !== undefined ? <p className="wk-note">{t('importPage.orbis.locked')}</p> : <Loading />;
  return <Flow me={me} {...props} />;
}

type Done = { readonly layer: Layer; readonly made: boolean; readonly takenBack: boolean; /** What the import brought or changed, by name. */ readonly names: readonly string[] };

function Flow({ me, texts, along, preset = null, onChanged, onImported, onUndone, next, openWorldPage }: OrbisImportProps & { readonly me: Me }) {
  const t = useT();
  const said = useMemo<Said>(() => saidBy(texts), [texts]);
  const [worlds, setWorlds] = useState<readonly WorldChoice[] | null>(null);
  const [areas, setAreas] = useState<readonly AreaRow[]>([]);
  const [choice, setChoice] = useState<string | null>(null);
  const [areaId, setAreaId] = useState('');
  /* The name of a new world: the file's title is only the suggestion. */
  const suggested = said.world === null ? '' : wordsOf(said.world.titles, t.lang, said.world.language) || said.world.title;
  const [typed, setTyped] = useState<{ readonly said: Said; readonly name: string } | null>(null);
  const newName = typed !== null && typed.said === said ? typed.name : suggested;
  const unnamed = choice === NEW && newName.trim() === '';
  /* What a new layer lies on; `''`: a world of its own. */
  const [underId, setUnderId] = useState('');
  const [plan, setPlan] = useState<Plan | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [work, setWork] = useState<WorkState>(WORK_READY);
  const [saving, setSaving] = useState<Progress | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [again, setAgain] = useState(false);
  const [tick, setTick] = useState(0);
  const runs = useRef(0);
  /* The stack the preview was made from. The save goes onto exactly this one: whoever saved since is noticed, not overwritten. */
  const planned = useRef<Stack | null>(null);
  /* The worlds as last read: after "try again" one that is busy at this moment stays in the list. */
  const had = useRef<readonly WorldChoice[]>([]);
  /* For what the target was suggested; the same documents again keep what was chosen. */
  const asked = useRef<{ readonly said: Said; readonly preset: OrbisImportProps['preset'] } | null>(null);

  useEffect(() => {
    let alive = true;
    setWorlds(null);
    void (async () => {
      const [rows, mine] = await Promise.all([myLayers(me.ring), loadAreas()]);
      const list: WorldChoice[] = [];
      for (const row of rows) {
        const got = await openLayer(me.ring, row.libraryId, { index: true });
        if ('fault' in got) { const known = had.current.find((w) => w.id === row.libraryId); if (known !== undefined) list.push(known); continue; }
        const w = got.layer.world.data;
        list.push({ id: row.libraryId, handle: w.handle, title: wordsOf(w.title, t.lang, w.language) || row.name, writes: got.layer.writes });
      }
      if (!alive) return;
      setAreas(mine.areas);
      had.current = list;
      setWorlds(list);
    })().catch(() => { if (alive) setTrouble(t('importPage.orbis.worldsFailed')); });
    return () => { alive = false; };
  }, [me.ring, t, tick]);

  /* The suggestion, once per set of documents. */
  useEffect(() => {
    if (worlds === null) return;
    const same = asked.current !== null && asked.current.said === said && asked.current.preset === preset;
    asked.current = { said, preset };
    setChoice((was) => (same ? keepWorld(was, worlds) : null) ?? suggestWorld(said, worlds, rememberedWorld(said.handle), preset));
    setUnderId((was) => (same && (was === '' || keepWorld(was, worlds) !== null) ? was : worlds.find((w) => w.handle === said.base)?.id ?? ''));
    setDone(null);
    setAgain(false);
  }, [worlds, said, preset]);

  /* The documents add to a world nobody has here: that one comes first. */
  const missing = choice === NEW && said.base !== null && worlds !== null && !worlds.some((w) => w.handle === said.base);

  /* A new world where everybody reads: its shelves have to be public too (D70). */
  const inOpen = openArea(areas.find((a) => a.areaId === areaId));

  useEffect(() => {
    if (worlds === null || choice === null || choice === '' || done !== null || missing) { setPlan(null); return undefined; }
    let alive = true;
    setPlan(null);
    setTrouble(null);
    void (async () => {
      if (choice === NEW) {
        const under = underId === '' ? null : await openWorld(me.ring, underId);
        if (under !== null && 'fault' in under) { if (alive) setTrouble(under.fault); return; }
        const made = await planForNew(texts, said, inOpen, under?.stack ?? null, along?.media);
        if (alive) setPlan(made);
        return;
      }
      const opened = await openWorld(me.ring, choice);
      if ('fault' in opened) { if (alive) setTrouble(opened.fault); return; }
      const made = await planInto(texts, opened.stack, othersOf(me.ring, worlds.map((w) => w.id), choice), Object.fromEntries(worlds.map((w) => [w.handle, w.title])), along?.media);
      if (alive) { planned.current = opened.stack; setPlan(made); }
    })().catch((e: unknown) => { if (alive) setTrouble(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a finished import is not planned again
  }, [choice, texts, along, said, worlds, me.ring, tick, choice === NEW && inOpen, underId]);

  const writable = areas.filter((a) => (a.myLevel === 'write' || a.myLevel === 'admin') && a.heldEpochs > 0);
  const personal = areas.find((a) => a.personal === true);
  const mine = (worlds ?? []).filter((w) => w.writes);

  const fail = (message: string, untouched: boolean) => {
    setTrouble(`${untouched ? t('importPage.orbis.nothingChanged') : t('importPage.orbis.unsure')} ${message}`);
    setWork({ kind: 'failed', run: runs.current });
  };

  const save = async () => {
    if (plan === null || choice === null || choice === '' || worlds === null || unnamed) return;
    /* Whole towers or regions go with it: what builds on them, in every part, is named once more. */
    const going = (plan.gone?.regions.length ?? 0) + (plan.gone?.towers.length ?? 0);
    if (going > 0 && !(await askBeforeGone(t('importPage.orbis.askGone', { count: going }), plan.gone!))) return;
    runs.current += 1;
    setWork({ kind: 'running', run: runs.current });
    setTrouble(null);
    setAgain(false);
    setSaving({ step: 'start' });
    const made = choice === NEW;
    let id = choice;
    try {
      if (made) {
        const w = said.world!;
        const handle = said.handle ?? handleOf(w.title);
        const title = newName.trim() === suggested.trim() && suggested !== '' ? w.titles : renamedWords(w.titles, t.lang, w.language, newName.trim());
        const area = areaId === '' ? await ensurePrivateArea(me.ring, me.person, areas) : areaId;
        let base: { library: string; state: number } | undefined;
        if (underId !== '') {
          const under = await openWorld(me.ring, underId);
          if ('fault' in under) throw new Error(under.fault);
          const no = baseRefused(areas.find((a) => a.areaId === area), underId, worlds.find((x) => x.id === underId)?.title ?? '');
          if (no !== null) throw new Error(no);
          base = { library: underId, state: under.stack.top.world.data.state };
        }
        id = await createLayer(me.ring, area, { handle, title, language: w.language, audience: w.audience, viewpoint: w.viewpoint, ...(base === undefined ? {} : { base }) });
      }
      const others = othersOf(me.ring, worlds.map((w) => w.id), id);
      const reopen = async () => { const got = await openWorld(me.ring, id); return 'fault' in got ? null : got.stack; };
      /* A world made just now is read and planned here; otherwise what was previewed is saved. */
      const stack = made ? await reopen() : planned.current;
      if (stack === null) throw new Error(t('importPage.orbis.worldsFailed'));
      const titles = Object.fromEntries(worlds.map((x) => [x.handle, x.title]));
      const now = made ? await planInto(texts, stack, others, titles, along?.media) : plan;
      const target = stack;
      if (now.change === null) { if (made) await deleteLibrary(id); setPlan(now); setWork(WORK_READY); return; }
      const result = await saveChange(target, now.change, { reopen, plan: (s) => planInto(texts, s, others, titles, along?.media) }, untilSaved(setSaving));
      if (result.kind === 'saved') {
        rememberWorld(said.handle, id);
        setDone({ layer: result.layer, made, takenBack: false, names: now.changes.filter((c) => c.act !== 'deleted').map((c) => c.name) });
        setWork({ kind: 'done', run: runs.current });
        onChanged?.();
        onImported?.(now.changes.filter((c) => c.act !== 'deleted').map((c) => c.name));
        return;
      }
      if (made) await deleteLibrary(id).catch(() => undefined);
      if (result.kind === 'again') { planned.current = result.stack; setPlan(result.plan); setAgain(true); setWork(WORK_READY); return; }
      fail(result.message, result.untouched);
    } catch (e) {
      if (made && id !== NEW) await deleteLibrary(id).catch(() => undefined);
      fail(e instanceof Error ? e.message : String(e), true);
    }
  };

  const takeBackNow = async () => {
    if (done === null) return;
    /* A world this import made is deleted with it: the same question as for any deleting. */
    if (done.made && !(await askBeforeGone(t('importPage.orbis.askRemoveWorld'), { collections: [done.layer.library] }))) return;
    runs.current += 1;
    setWork({ kind: 'running', run: runs.current });
    setTrouble(null);
    try {
      /* A world this import made goes as a whole: before it there was none. */
      if (done.made) await deleteLibrary(done.layer.library);
      else {
        const got = await undo(done.layer);
        if (!got.ok) { fail(got.message, got.untouched); return; }
        setDone({ ...done, layer: got.layer, takenBack: true });
        setWork(WORK_READY);
        onChanged?.();
        onUndone?.();
        return;
      }
      setDone({ ...done, takenBack: true });
      setWork(WORK_READY);
      onChanged?.();
      onUndone?.();
    } catch (e) { fail(e instanceof Error ? e.message : String(e), true); }
  };

  if (worlds === null) return trouble === null ? <Loading /> : <p className="wk-error" role="alert">{trouble}</p>;

  if (done !== null) {
    return (
      <section className="wk-box imp-box" data-imp-orbis={done.takenBack ? 'undone' : 'saved'}>
        <p className={done.takenBack ? 'wk-note' : 'wk-done'} role="status">{done.takenBack ? t(done.made ? 'importPage.orbis.removedWorld' : 'importPage.orbis.takenBack') : t('importPage.orbis.saved')}</p>
        {trouble !== null && <p className="wk-error" role="alert">{trouble}</p>}
        {/* A shelf the documents name and nothing stands behind yet: the next thing to do. */}
        {!done.takenBack && done.layer.world.data.shelves.some((s) => s.library === NO_LIBRARY) && (
          <p className="wk-note" data-imp-shelf="">{t('importPage.orbis.shelf')} <a className="wk-link-btn imp-tap" href={partPath('orbis', done.layer.library, 'author', 'layers')}>{t('importPage.orbis.shelfGo')}</a></p>
        )}
        {!done.takenBack && next !== undefined && <button type="button" className="wk-btn imp-main" onClick={next.run} data-imp-next="">{next.label}</button>}
        <div className="wk-actions">
          {!(done.takenBack && done.made) && (openWorldPage === undefined
            ? <><a className="wk-btn imp-main" href={partPath('orbis', done.layer.library)}>{t('importPage.orbis.toMap')}</a><a className="wk-link-btn imp-tap" href={partPath('orbis', done.layer.library, 'author')}>{t('importPage.orbis.toAuthor')}</a></>
            : <><button type="button" className="wk-btn imp-main" onClick={() => openWorldPage(done.layer.library)}>{t('importPage.orbis.toMap')}</button><button type="button" className="wk-link-btn imp-tap" onClick={() => openWorldPage(done.layer.library, 'author')}>{t('importPage.orbis.toAuthor')}</button></>)}
          {!done.takenBack && <button type="button" className="wk-link-btn imp-tap" disabled={work.kind === 'running'} onClick={() => void takeBackNow()} data-imp-undo="">{work.kind === 'running' ? t('importPage.orbis.takingBack') : t('importPage.orbis.takeBack')}</button>}
        </div>
        {!done.takenBack && <AfterImport libraryId={done.layer.library} names={done.names} />}
      </section>
    );
  }

  const nameOfLayer = (id: string) => worlds.find((w) => w.id === id)?.title ?? t('importPage.orbis.anotherWorld');
  const nothing = plan !== null && plan.empty;

  return (
    <div className="imp-orbis" data-imp-orbis="preview">
      <label className="wk-field">
        <span>{t('importPage.orbis.into')}</span>
        <select value={choice ?? ''} onChange={(e) => { setChoice(e.target.value); setAgain(false); setTrouble(null); setWork(WORK_READY); }}>
          {(choice === '' || choice === null) && <option value="">{t('importPage.orbis.choose')}</option>}
          {said.world !== null && <option value={NEW}>{t('importPage.orbis.newWorld', { name: said.world.title || said.handle || '' })}</option>}
          {mine.map((w) => <option key={w.id} value={w.id}>{w.title} ({w.handle})</option>)}
        </select>
      </label>
      {choice === '' && mine.length === 0 && said.world === null && <p className="wk-note">{t('importPage.orbis.noWorld')} <a className="wk-link-btn" href={partPath('orbis')}>{t('importPage.orbis.toOrbis')}</a></p>}
      {choice === NEW && said.base !== null && (missing ? <p className="wk-error" role="alert" data-imp-missing="">{t('importPage.orbis.needsBase', { name: said.base })}</p> : (
        <label className="wk-field">
          <span>{t('importPage.orbis.liesOn')}</span>
          <select value={underId} onChange={(e) => setUnderId(e.target.value)}>
            <option value="">{t('importPage.orbis.ownWorld')}</option>
            {worlds.map((w) => <option key={w.id} value={w.id}>{w.title} ({w.handle})</option>)}
          </select>
        </label>
      ))}
      {choice === NEW && !missing && (
        <label className="wk-field">
          <span>{t('importPage.orbis.newName')}</span>
          <input value={newName} maxLength={200} onChange={(e) => setTyped({ said, name: e.target.value })} data-imp-name="" />
        </label>
      )}
      {choice === NEW && !missing && (
        <label className="wk-field">
          <span>{t('importPage.orbis.whoFor')}</span>
          <AreaPick label={t('importPage.orbis.whoFor')} value={areaId || personal?.areaId || ''} onChange={setAreaId} areas={areas} only={writable} extras={personal === undefined ? [{ value: '', label: t('importPage.orbis.onlyMe') }] : []} />
        </label>
      )}
      {again && <p className="wk-error" role="alert" data-imp-stale="">{t('importPage.orbis.stale')}</p>}
      {plan === null && choice !== null && choice !== '' && trouble === null && <><p className="wk-note" role="status">{t('importPage.orbis.reading')}</p><Loading /></>}
      {trouble !== null && (
        <>
          <p className="wk-error" role="alert" data-imp-trouble="">{trouble}</p>
          <button type="button" className="wk-btn wk-btn-line imp-tap" onClick={() => { setTrouble(null); setWork(WORK_READY); setTick((n) => n + 1); }}>{t('importPage.again')}</button>
        </>
      )}
      {(along?.refused.length ?? 0) > 0 && <p className="wk-error" role="alert">{t('importPage.orbis.drawingRefused', { list: along!.refused.join(', ') })}</p>}
      {(along?.cleaned.length ?? 0) > 0 && <p className="wk-note">{t('importPage.orbis.drawingCleaned', { list: along!.cleaned.join(', ') })}</p>}
      {plan !== null && <Preview plan={plan} documents={texts.length} nameOf={nameOfLayer} />}
      {/* Nothing to save is no dead end in a sequence. */}
      {nothing && next !== undefined && <button type="button" className="wk-btn imp-main" onClick={next.run} data-imp-next="">{next.label}</button>}
      {plan !== null && !nothing && plan.errors.length === 0 && (
        <div className="wk-actions" title={t('importPage.orbis.allOrNothing')}>
          {unnamed && <p className="wk-note">{t('importPage.orbis.needsName')}</p>}
          <WorkButton disabled={unnamed} label={t('importPage.orbis.save')} busyLabel={t('importPage.orbis.saving')} state={work.kind === 'running' && saving?.step === 'files' ? { ...work, done: saving.done, total: saving.total } : work} onRun={() => void save()} attrs={{ 'data-imp-save': '' }} />
          {work.kind === 'running' && saving !== null && <Saving at={saving} />}
        </div>
      )}
    </div>
  );
}

/** Where a running save is: the step in words, how many files are stored, how long it may still take, and that nothing is changed before the end. */
export function Saving({ at }: { readonly at: Progress }) {
  const t = useT();
  const left = at.step === 'files' && at.left !== undefined ? howLong(at.left) : null;
  return (
    <div className="imp-saving" data-imp-saving={at.step}>
      <strong role="status">{t(`importPage.orbis.step.${at.step}`)}</strong>
      {at.step === 'files' && at.total > 0 && (
        <span data-imp-count="">{t('importPage.orbis.filesDone', { done: fmtNumber(at.done), total: fmtNumber(at.total), percent: Math.floor((at.done / at.total) * 100) })}{left !== null && <> {t(`importPage.orbis.left.${left.unit}`, { count: left.count })}</>}</span>
      )}
      {at.step !== 'tidy' && <small>{t('importPage.orbis.stayHere')}</small>}
    </div>
  );
}

/** What the plan says, the summary first, the details on demand. */
export function Preview({ plan, documents, nameOf }: { readonly plan: Plan; readonly documents: number; readonly nameOf: (layer: string) => string }) {
  const t = useT();
  const words = (f: Finding) => findingWords(f, documents, t);
  const summary = summaryOf(plan.changes);
  return (
    <div className="imp-preview">
      {plan.errors.length > 0 && (
        <section className="imp-errors" role="alert" aria-label={t('importPage.errors')}>
          <h3 className="wk-h2">{t('importPage.errorsCount', { count: plan.errors.length })}</h3>
          <p>{t('importPage.errorsStop')}</p>
          {plan.errors.slice(0, 30).map((e, i) => <Problem key={i} {...words(e)} />)}
          {plan.errors.length > 30 && <p>{t('importPage.more.count', { count: plan.errors.length - 30 })}</p>}
        </section>
      )}
      {plan.titles !== undefined && keepsNameLines(t, 'world', wordsOf(plan.titles.own, t.lang, plan.titles.language), plan.titles.files.map((f) => wordsOf(f, t.lang, plan.titles!.language)))
        .map((line) => <p key={line} className="wk-note" data-imp-keeps-name="">{line}</p>)}
      {plan.empty && <p className="wk-note" role="status">{t('importPage.orbis.nothing')}</p>}
      {summary.length > 0 && (
        <section aria-label={t('importPage.orbis.what')} data-imp-summary="">
          <h3 className="wk-h2">{t('importPage.orbis.what')}</h3>
          <ul className="imp-summary">
            {summary.map((s) => (
              <li key={s.act} data-act={s.act}>
                <details open={s.act === 'deleted'}>
                  <summary><strong>{t(`orbisImport.act.${s.act}`)}: {s.count}</strong> <small>{s.kinds.map((k) => `${t(`orbisImport.kind.${k.kind}`)} ${k.count}`).join(', ')}</small></summary>
                  <ul>{s.changes.slice(0, 200).map((c, i) => <li key={i}>{changeLine(c, t)}</li>)}</ul>
                  {s.changes.length > 200 && <p>{t('importPage.more.count', { count: s.changes.length - 200 })}</p>}
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
      {plan.above !== null && plan.above.length > 0 && (
        <section className="imp-above" aria-label={t('importPage.orbis.above')}>
          <h3 className="wk-h2">{t('importPage.orbis.above')}</h3>
          <p>{t('importPage.orbis.aboveSays')}</p>
          <ul>
            {[...new Set(plan.above.map((b) => b.layer))].map((layer) => (
              <li key={layer}><a className="wk-link-btn imp-tap" href={partPath('orbis', layer, 'author')}>{t('importPage.orbis.aboveLink', { name: nameOf(layer), count: plan.above!.filter((b) => b.layer === layer).length })}</a></li>
            ))}
          </ul>
        </section>
      )}
      {plan.warnings.length > 0 && (
        <details className="imp-warnings" open={plan.warnings.length <= 4} data-imp-warnings="">
          <summary>{t('importPage.warnings', { count: plan.warnings.length })}</summary>
          <ul>{plan.warnings.slice(0, 100).map((w, i) => { const x = words(w); return <li key={i}><strong>{x.place}</strong>: {x.says} <small>{x.todo}</small></li>; })}</ul>
        </details>
      )}
      {plan.infos.length > 0 && (
        <details className="imp-warnings" data-imp-infos="">
          <summary>{t('importPage.orbis.infos', { count: plan.infos.length })}</summary>
          <ul>{plan.infos.slice(0, 100).map((one, i) => <li key={i}>{infoLine(one, t)}</li>)}</ul>
        </details>
      )}
    </div>
  );
}
