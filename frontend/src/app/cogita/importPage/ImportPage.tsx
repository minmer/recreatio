/**
 * 2026-12-26 — IMPORT ON ONE PAGE (documentation/COGITA-ORDER.md, §3 for the owner, C for builders): from the file to the finished world,
 * from top to bottom.
 *
 * <code>
 *   1 Choose the file         `ChooseStep.tsx`    a JSON, a package (ZIP), pictures, sounds, subtitles; or the pasted text
 *   2 What it does            `WhatItDoes.tsx`    new · changed · deleted · stays; what takes something away waits for a choice
 *   3 What the checks say     `ChecksStep.tsx`    the world as it will be, worked out in memory (`plannedBase.ts`)
 *   4 Take it over            one button that says exactly what it does; nothing is written before it
 *   5 Still to connect        `ConnectList.tsx`     (also at the top of "To do")
 *   – Take a file out         `TakeOut.tsx`
 * </code>
 * Steps 2 to 4 stand there only with a file. What is known and decided about it keeps `ImportReviewPanel.tsx` (`useImportReview`); one
 * document is one object from the reading to the saving, so the new things keep their ids and the choices hold.
 *
 * WHERE THE TIME GOES (a base of 10 000 entries, a file as large): reading and comparing takes seconds and holds the browser. So the page
 * first says that it is reading, then does it, and the checks of the world come after the second step is drawn.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { useKeepPage } from '../../core/useKeepPage';

import { useT } from '../../core/i18n';
import { readJsonText } from '../../core/jsonText';
import { WorkspaceError } from '../../core/session';
import { SAVE_ALL_MAX } from '../../library/libraryStore';
import type { EntryRoom } from '../../library/library';
import { scriptoriaOf, worksFollowing, type LinkedScriptorium } from '../../scriptorium/work/linkedWorks';
import { Loading } from '../../ui/Loading';
import { MessageList } from '../../ui/MessageList';
import { letGo, useHeld } from '../../importPage/held';
import { WORK_READY, WorkButton, type WorkState } from '../../ui/WorkButton';
import { useImportReview, type ReviewState } from '../ImportReviewPanel';
import { applyImport, type ImportPlan } from '../json';
import type { LayerMedia } from '../layers/layerChecks';
import { mediaNeeds, mediaReplaceable, packageText, syncFilesOf, syncProblemText, withAttached, withSyncFiles, withUploaded } from '../layers/layersImport';
import { packageFile, packageText as packageFileText } from '../media/mediaPackage';
import { cogitaPath } from '../parts';
import { useCtx } from '../ui';
import { ChecksStep, seriousOf } from './ChecksStep';
import { ChooseStep, type ChosenFile } from './ChooseStep';
import { roomAfter, type TakeCounts } from './importSteps';
import { MediaFiles, mediaPaths } from './MediaFiles';
import { TakeOut } from './TakeOut';
import { ConnectList } from './ConnectList';
import { useWorldAfter } from './useWorldAfter';
import { WhatItDoes } from './WhatItDoes';
import './importPage.css';

/** Room on the button for a count up to this. */
const MOST_ITEMS = 99999;

interface Taken { readonly lines: readonly string[]; readonly warnings: readonly string[]; readonly followed: readonly string[] }

const NO_FILES: ReadonlyMap<string, File> = new Map();

/** The entries a plan deletes: works in the Scriptorium may point at them. */
const goneOf = (plan: ImportPlan): string[] => (plan.removals ?? []).filter((r) => r.target === 'entity').map((r) => r.id);

export function ImportPage() {
  const t = useT();
  const { lib, writes, me } = useCtx();

  /* -- The file -------------------------------------------------------------------------------------------- */
  const [file, setFile] = useState<ChosenFile | null>(null);
  /** The document of the file: read after the page said that it is reading. */
  const [doc, setDoc] = useState<{ readonly of: ChosenFile; readonly value: unknown; readonly repaired: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useKeepPage(file !== null);
  const [files, setFiles] = useState<ReadonlyMap<string, File>>(NO_FILES);
  /* 2026-12-23 (owner) — chosen files REPLACE stored files of media of the same name (otherwise the old ones stay). */
  const [replace, setReplace] = useState(false);
  const [taken, setTaken] = useState<Taken | null>(null);
  const [vttTexts, setVttTexts] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    let alive = true;
    const vtt = [...files.keys()].filter((k) => /\.vtt$/i.test(k));
    if (vtt.length === 0) { setVttTexts((was) => (was.size === 0 ? was : new Map())); return undefined; }
    void Promise.all(vtt.map(async (k) => [k, (await packageFileText(files, k)) ?? ''] as const)).then((read) => { if (alive) setVttTexts(new Map(read)); });
    return () => { alive = false; };
  }, [files]);

  const start = (next: ChosenFile | null): void => { setFile(next); setDoc(null); setError(null); setTaken(null); setFailed(null); setWork(WORK_READY); };
  const onText = (text: string, name = ''): void => start({ name, text, size: new Blob([text]).size });
  /* A document pasted on the common import page (`app/importPage/`) arrives here filled in. */
  const held = useHeld();
  useEffect(() => {
    if (held === null || !writes || (held.id !== 'knowledge-base' && held.id !== 'knowledge-forms')) return;
    letGo(held);
    onText(held.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for the held document
  }, [held, writes]);
  const onFiles = async (list: readonly File[]): Promise<void> => {
    const main = list.find((f) => /\.(json|zip|txt)$/i.test(f.name) || f.type === 'application/json' || f.type === 'application/zip');
    const beside = list.filter((f) => f !== main && !/\.(json|zip)$/i.test(f.name));
    if (main === undefined) {
      if (file === null) { setError(t('cogitaImport.choose.onlyBeside')); return; }
      setFiles(new Map([...files, ...mediaPaths(beside)]));
      return;
    }
    try {
      if (/\.zip$/i.test(main.name) || main.type === 'application/zip') {
        const { readPackage, packageErrorText } = await import('../media/mediaPackage');
        const pkg = await readPackage(main).catch((e: unknown) => { throw new WorkspaceError(packageErrorText(e)); });
        setFiles(new Map([...pkg.files, ...mediaPaths(beside)]));
        start({ name: main.name, text: JSON.stringify(pkg.course, null, 2), size: main.size });
      } else {
        const text = await main.text();
        setFiles(mediaPaths(beside));
        start({ name: main.name, text, size: main.size });
      }
    } catch (e) {
      start(null);
      setError(e instanceof Error && e.message !== '' ? e.message : t('cogitaImport.choose.unreadable'));
    }
  };
  /* The browser draws "Reading the file…" first; two frames, then the work. */
  useEffect(() => {
    if (file === null) return undefined;
    let timer = 0;
    const frame = requestAnimationFrame(() => { timer = window.setTimeout(() => {
      const read = readJsonText(file.text);
      if (read === null) { setError(t('cogitaImport.choose.empty')); return; }
      if ('error' in read) { setError(t('ui.json.invalid', { error: read.error })); return; }
      setDoc({ of: file, value: read.value, repaired: read.repaired });
    }, 30); });
    return () => { cancelAnimationFrame(frame); window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the language does not change the file
  }, [file]);

  /* -- What is known about it ------------------------------------------------------------------------------ */
  const chosen = useMemo<LayerMedia>(() => ({ get: (key) => (packageFile(files, key) === undefined ? undefined : 'ok') }), [files]);
  const review = useImportReview(lib, chosen);
  /*
   * 2026-12-13 — ONE DOCUMENT STAYS ONE OBJECT: the review keeps its choices at the document (identity) and plans once per document (the same
   * ids). `withSyncFiles` copies, so its copy is kept: once per document and set of subtitles.
   */
  const synced = useMemo(() => (doc === null ? null : withSyncFiles(doc.value, (path) => packageText(vttTexts, path))), [doc, vttTexts]);
  const course = synced?.course;
  /* While it is being saved the page stays as it was (every step of the saving changes the base, and planning costs seconds). */
  const [work, setWork] = useState<WorkState>(WORK_READY);
  const frozen = work.kind === 'running' || work.kind === 'done';
  const last = useRef<ReviewState | { error: string } | null>(null);
  const seen = frozen ? last.current : course === undefined ? null : review.state(course);
  last.current = seen;
  const at = seen === null || 'error' in seen ? null : seen;
  const world = useWorldAfter(lib, me, at, chosen, frozen);

  /* -- Its files ------------------------------------------------------------------------------------------- */
  const fileOf = (path: string, id: string): File | undefined => (path === '' ? undefined : packageFile(files, path)) ?? files.get(id);
  const needs = at === null ? [] : mediaNeeds(at.plan.docs, fileOf, replace);
  const replaceable = at === null ? 0 : mediaReplaceable(at.plan.docs, fileOf);
  const vtts = doc === null ? [] : syncFilesOf(doc.value).map((path) => ({ path, file: packageFile(files, path) ?? null }));
  /* 2026-12-19 — what is accepted, with the media that are stored already and only get their file now. */
  const attached = (decided: ImportPlan, plan: ImportPlan) => withAttached(decided, plan.docs, (id) => lib.entry(id)?.data, fileOf, replace);
  const uploads = at === null || at.decided === null || files.size === 0 ? 0 : attached(at.decided, at.plan).needs.length;

  /* -- The works in the Scriptorium that point at what is deleted (one transaction, `linkedWorks.ts`): looked up when something is ---------- */
  const [works, setWorks] = useState<readonly LinkedScriptorium[] | null>(null);
  const removes = at !== null && (at.plan.removals ?? []).length > 0;
  useEffect(() => {
    if (!writes || !removes || works !== null) return undefined;
    let alive = true;
    void scriptoriaOf(lib, me?.ring ?? null).then((found) => { if (alive) setWorks(found); });
    return () => { alive = false; };
  }, [lib, me, writes, removes, works]);
  const decided = at?.decided ?? null;
  const follow = useMemo(() => {
    const gone = decided === null || works === null || (decided.removals ?? []).length === 0 ? [] : goneOf(decided);
    return gone.length === 0 || works === null ? { lines: [], blocked: [] } : worksFollowing(works, gone);
  }, [decided, works]);
  /* -- 2026-12-29: is there room for it? Asked once per file; a service that does not know the question leaves the count out. --------------- */
  const [entryRoom, setEntryRoom] = useState<EntryRoom | null>(null);
  useEffect(() => {
    if (!writes || doc === null) return undefined;
    let alive = true;
    void lib.store.entryRoom().then((found) => { if (alive) setEntryRoom(found); });
    return () => { alive = false; };
  }, [lib, writes, doc]);
  const room = useMemo(() => (decided === null ? null : roomAfter(decided, entryRoom, SAVE_ALL_MAX)), [decided, entryRoom]);
  const stopped = useMemo(() => {
    if (at === null) return [];
    const n = (x: number | null): string => (x ?? 0).toLocaleString(t.locale);
    const noRoom = room === null || room.over === null ? []
      : [room.over === 'items' ? t('cogitaImport.room.tooManyItems', { items: n(room.items), most: n(room.most) }) : t('cogitaImport.room.tooManyEntries', { after: n(room.after), max: n(room.max) })];
    return [...noRoom, ...at.blocked, ...follow.blocked.map((b) => t('workLinked.blocked', { text: b }))];
  }, [at, follow, room, t]);

  /* -- Take it over ---------------------------------------------------------------------------------------- */
  const [stage, setStage] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const runs = useRef(0);
  const result = useRef<Taken | null>(null);
  const takeOver = async (): Promise<void> => {
    if (course === undefined || at === null) return;
    runs.current += 1;
    const n = runs.current;
    setFailed(null);
    setStage(t('ui.json.importing'));
    setWork({ kind: 'running', run: n });
    const say = (what: string, done?: number, total?: number): void => {
      setStage(what);
      setWork((was) => (done !== undefined && total !== undefined && total > 0 ? { kind: 'running', run: n, done, total } : was.kind === 'running' && was.run === n ? was : { kind: 'running', run: n }));
    };
    try {
      if (!writes) throw new WorkspaceError(t('cogitaData.json.readOnly'));
      const { plan: withFiles, needs: todo } = attached(review.decide(course), at.plan);
      /* Uploaded only now, and only what the plan stores. */
      const uploaded = new Map<string, Awaited<ReturnType<typeof import('../media/mediaStore')['uploadMedia']>>>();
      if (todo.length > 0) {
        const { uploadMedia } = await import('../media/mediaStore');
        for (const [i, need] of todo.entries()) {
          uploaded.set(need.id, await uploadMedia(lib, need.file, (done, total) => say(t('cogitaMedia.upload.progressMany', { name: need.file.name, index: i + 1, count: todo.length, percent: total === 0 ? 100 : Math.round((done / total) * 100) }), i, todo.length)));
        }
      }
      const plan = withUploaded(withFiles, uploaded);
      const gone = goneOf(plan);
      let also: ReturnType<typeof worksFollowing> | null = null;
      if (gone.length > 0) {
        say(t('workLinked.lookingForWorks'));
        also = worksFollowing(works ?? await scriptoriaOf(lib, me?.ring ?? null), gone);
        if (also.blocked.length > 0) throw new WorkspaceError(t('workLinked.nothingSaved', { reasons: also.blocked.slice(0, 8).join(' · '), count: also.blocked.length }));
      }
      const saved = await applyImport(lib, plan, say, also?.parts ?? []);
      result.current = { ...saved, followed: also?.lines ?? [] };
      setWork({ kind: 'done', run: n });
    } catch (e) {
      setFailed(e instanceof Error && e.message !== '' ? e.message : t('ui.json.importFailed'));
      setStage(null);
      setWork({ kind: 'failed', run: n });
    }
  };
  /* After the tick: what was taken over, and the page is ready for the next file. */
  const settle = (): void => {
    const done = result.current;
    result.current = null;
    setStage(null);
    if (done === null) return;
    start(null);
    setFiles(NO_FILES);
    setReplace(false);
    setTaken(done);
  };

  /* A new file: to what it does. A plain scroll, once it is drawn. */
  const does = useRef<HTMLElement>(null);
  const scrolled = useRef<unknown>(null);
  useEffect(() => {
    if (at === null || doc === null || scrolled.current === doc.of) return;
    scrolled.current = doc.of;
    does.current?.scrollIntoView({ block: 'start' });
  }, [at, doc]);

  const reading = file !== null && doc === null && error === null;
  const open = (id: string): void => { window.location.hash = cogitaPath(lib.libraryId, 'wpisy', id).replace(/^#/, ''); };

  return (
    <div className="cg ip" data-import-page={at === null ? 'choose' : 'file'}>
      {writes ? (
        <section className="cg-card ip-step" aria-label={t('cogitaImport.step.choose')}>
          <h3>{t('cogitaImport.step.choose')}</h3>
          <p className="ip-line">{t('cogitaImport.choose.lead')}</p>
          <ChooseStep lib={lib} file={file} busy={frozen || reading} error={error ?? (seen !== null && 'error' in seen ? seen.error : null)} onFiles={(list) => void onFiles(list)} onText={(text) => onText(text, file?.name ?? '')}
            onClear={() => { start(null); setFiles(NO_FILES); setReplace(false); }} />
          {reading && <div data-import-reading=""><Loading label={t('cogitaImport.choose.reading')} lines={2} /></div>}
        </section>
      ) : <p className="cg-muted">{t('cogitaData.json.readOnly')}</p>}

      {taken !== null && (
        <section className="cg-card ip-step ip-taken" role="status" data-import-taken="">
          <h3>{t('cogitaImport.taken.head')}</h3>
          <ul className="ip-list">{taken.lines.map((line, i) => <li key={i}>{line}</li>)}</ul>
          {taken.warnings.length > 0 && (
            <details className="ip-more"><summary>{t('cogitaImport.taken.notes', { count: taken.warnings.length })}</summary><MessageList lines={taken.warnings} className="ip-list" /></details>
          )}
        </section>
      )}

      {at !== null && course !== undefined && (
        <>
          <section ref={does} className="cg-card ip-step ip-does-step" aria-label={t('cogitaImport.step.does')} data-import-does="">
            <h3>{t('cogitaImport.step.does')}</h3>
            {doc !== null && doc.repaired > 0 && <p className="ip-line">{t('ui.json.repaired', { count: doc.repaired })}</p>}
            <WhatItDoes lib={lib} at={at} follows={follow.lines} room={room} onChoose={(ids, on) => { if (!frozen) review.choose(course, ids, on); }} onEdit={(id, text) => { if (!frozen) review.edit(course, id, text); }} onTextsOpened={review.textsOpened} />
            <MediaFiles needs={needs} vtts={vtts} onAdd={(more) => setFiles(new Map([...files, ...more]))} replaceable={replaceable} replace={replace} onReplace={setReplace} />
          </section>

          <section className="cg-card ip-step" aria-label={t('cogitaImport.step.checks')}>
            <h3>{t('cogitaImport.step.checks')}</h3>
            <ChecksStep lib={lib} at={at} world={world} syncProblems={synced?.problems.map(syncProblemText) ?? []} stopped={stopped} onOpen={open} />
          </section>

          <section className="cg-card ip-step" aria-label={t('cogitaImport.step.take')} data-import-take="">
            <h3>{t('cogitaImport.step.take')}</h3>
            <TakeStep at={at} uploads={uploads} stopped={stopped.length + at.invalid.length} serious={seriousOf(at, world)} checking={world?.state === 'running'}
              work={work.kind === 'failed' && failed === null ? WORK_READY : work} stage={stage} failed={failed} onRun={() => void takeOver()} onSettled={settle} />
          </section>
        </>
      )}

      <ConnectList heading={at === null ? t('cogitaImport.connect.head') : t('cogitaImport.step.connect')} {...(taken === null ? {} : { followed: taken.followed })} />
      <TakeOut />
    </div>
  );
}

/** "12 new, 120 changed, 2 deleted, 3 files" — only what there is. */
export function useCountWords(): (counts: TakeCounts, uploads: number) => string {
  const t = useT();
  return (counts, uploads) => [
    counts.added > 0 ? t('cogitaImport.take.added', { count: counts.added }) : '', counts.changed > 0 ? t('cogitaImport.take.changed', { count: counts.changed }) : '',
    counts.deleted > 0 ? t('cogitaImport.take.deleted', { count: counts.deleted }) : '', uploads > 0 ? t('cogitaImport.take.files', { count: uploads }) : ''
  ].filter(Boolean).join(', ');
}

/** One button, and one sentence about what it waits for. */
function TakeStep({ at, uploads, stopped, serious, checking, work, stage, failed, onRun, onSettled }: {
  at: ReviewState; uploads: number; stopped: number; serious: number; checking: boolean;
  work: WorkState; stage: string | null; failed: string | null; onRun: () => void; onSettled: () => void;
}) {
  const t = useT();
  const words = useCountWords()(at.take.counts, uploads);
  const { open } = at.take;
  /* The lasting names of things that are the same come along without being counted (bookkeeping, no content). */
  const quiet = words === '' && at.decided !== null && at.decided.kinds.length + at.decided.entities.length + at.decided.docs.length > 0;
  const nothing = words === '' && !quiet;
  const label = open > 0 ? t('cogitaImport.take.wait', { count: open }) : nothing ? t('cogitaImport.take.nothing') : quiet ? t('cogitaImport.take.names')
    : serious > 0 ? t('cogitaImport.take.although', { count: serious }) : t('cogitaImport.take.go', { what: words });
  /* While it runs the base changes under the numbers: the button keeps the words it was pressed with. */
  const shown = useRef(label);
  if (work.kind !== 'running' && work.kind !== 'done') shown.current = label;
  const next = (): void => { document.querySelector<HTMLElement>('[data-look-choice="open"]')?.scrollIntoView({ block: 'center' }); };
  return (
    <div className="ip-take">
      {open > 0 ? <p className="ip-line">{t('cogitaImport.take.waits', { count: open })} <button type="button" className="wk-link-btn" onClick={next} data-take-next="">{t('cogitaImport.take.next')}</button></p>
        : stopped > 0 ? <p className="ip-line" data-take-stopped="">{t('cogitaImport.take.stopped')}</p>
        : !nothing && !quiet && <p className="ip-line" data-take-words="">{t('cogitaImport.take.writes', { what: words })} {t('cogitaImport.take.together')}</p>}
      <WorkButton label={shown.current} busyLabel={t('ui.json.importing')} counts={MOST_ITEMS} className="wk-btn ip-take-btn" state={work} onRun={onRun} onSettled={onSettled}
        disabled={open > 0 || stopped > 0 || nothing} attrs={{ 'data-import-go': '', 'data-take-open': String(open) }} />
      {stage !== null && work.kind === 'running' && <span className="ui-work-said" data-json-stage="">{stage}</span>}
      {checking && work.kind === 'ready' && open === 0 && stopped === 0 && !nothing && <p className="ip-line" data-take-checking="">{t('cogitaImport.take.checking')}</p>}
      {failed !== null && (
        <div className="wk-error" role="alert" data-json-failed="">
          <p>{failed.split('\n')[0]}</p>
          <MessageList lines={failed.split('\n').slice(1)} />
        </div>
      )}
    </div>
  );
}
