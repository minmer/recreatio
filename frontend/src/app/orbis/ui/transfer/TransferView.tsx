/**
 * TAKE INTO ORBIS — `#/workspace/cogita/orbis/transfer/<earlier world>`. Opening the page is the trial run: the earlier world is read, beside
 * the tab and read only, and the page says in counts what would come along, what stays and what a person should look at. Only the one button
 * at the end makes anything, and it makes a new world in the chosen area, all or nothing. The logic is `orbis/transfer/*`.
 */

import { useEffect, useState } from 'react';

import { AreaPick } from '../../../areas/AreaPick';
import { loadAreas, type AreaRow } from '../../../areas/area';
import { ensurePrivateArea } from '../../../calendar/agenda';
import { openAside } from '../../../cogita/worlds';
import type { CogitaLibrary } from '../../../cogita/store';
import { useT } from '../../../core/i18n';
import { useMe, useWho, type Me } from '../../../core/me';
import { holdDocument, IMPORT_ADDRESS } from '../../../importPage/held';
import { libraryKindOf, loadLibraries, openLibraries, type OpenLibrary } from '../../../library/library';
import { viewPath, partPath } from '../../../routes';
import { Loading } from '../../../ui/Loading';
import { PageHeader } from '../../../ui/PageHeader';
import { WorkButton } from '../../../ui/WorkButton';
import { useOrbisOn } from '../../flag';
import { findingLine } from '../../import/findings';
import { WORLD_FORMAT } from '../../import/formats';
import { missingText, orbisFeatures, type Features } from '../../store/features';
import type { Layer } from '../../store/layer';
import { openArea } from '../../store/openness';
import { attemptOf, candidatesFor, connect, transfer, transfersOf, trial, type Candidate, type Trial } from '../../transfer/keep';
import { draftCalmly, type Draft, type WantedPicture } from '../../transfer/map';
import { readEarlier, type Earlier } from '../../transfer/read';
import { promptFor, reportText } from '../../transfer/report';
import { fileNameOf, TakeDocument } from '../author/exporting';
import '../author/author.css';
import { Existing, titleOf } from './Existing';
import { Blocks, Goes, Rest } from './ReportParts';

export interface TransferViewProps {
  /** The earlier world. */
  readonly libraryId: string;
  /** Opens an address of the app. */
  readonly go: (path: string) => void;
}

export default function TransferView(props: TransferViewProps) {
  const t = useT();
  const on = useOrbisOn();
  const who = useWho();
  const me = useMe(who);
  const [features, setFeatures] = useState<Features | null>(null);
  useEffect(() => {
    let alive = true;
    void orbisFeatures().then((f) => { if (alive) setFeatures(f); });
    return () => { alive = false; };
  }, []);
  const said = !on ? t('orbisTransfer.off') : features !== null && !features.orbis ? missingText(features.why, t) : me === null && who !== undefined ? t('orbisTransfer.locked') : null;
  if (said !== null) return <div className="wk-narrow ui-page" data-orbis="transfer"><p className="wk-note" role="status">{said}</p></div>;
  if (features === null || me === undefined || me === null) return <div className="wk-narrow ui-page" data-orbis="transfer"><Loading label={t('orbisTransfer.reading')} /></div>;
  return <Opened key={props.libraryId} me={me} {...props} />;
}

/** A big world takes seconds: how far it is. */
function Reading({ share }: { readonly share: number }) {
  const t = useT();
  return <><Loading label={t('orbisTransfer.reading')} /><progress className="wk-progress" max={1} value={share} aria-label={t('orbisTransfer.reading')} data-tr-share="" /></>;
}

interface Read { readonly row: OpenLibrary; readonly lib: CogitaLibrary; readonly world: Earlier; readonly missing: number; readonly areas: readonly AreaRow[] }

function Opened({ me, libraryId, go }: TransferViewProps & { readonly me: Me }) {
  const t = useT();
  const [read, setRead] = useState<Read | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [share, setShare] = useState(0);
  useEffect(() => {
    let alive = true;
    setFailed(null);
    void (async () => {
      const [rows, mine] = await Promise.all([loadLibraries().then((r) => openLibraries(me.ring, r.libraries)), loadAreas()]);
      const row = rows.find((r) => r.libraryId.toLowerCase() === libraryId.toLowerCase() && libraryKindOf(r) === 'knowledge');
      const opened = row === undefined ? null : await openAside(me, row.libraryId);
      if (!alive) return;
      if (row === undefined || opened === null) { setFailed(t('orbisTransfer.notFound')); return; }
      if (!row.writes) { setFailed(t('orbisTransfer.noWrite')); return; }
      const world = await readEarlier(opened.lib, row.name, (x) => { if (!alive) throw new Error('left'); setShare(x / 2); });
      if (alive) setRead({ row, lib: opened.lib, world, missing: opened.missing, areas: mine.areas });
    })().catch(() => { if (alive) setFailed(t('orbisTransfer.readFailed')); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- another language does not read the world again
  }, [me, libraryId, tries]);

  if (failed !== null) {
    return (
      <div className="wk-narrow ui-page" data-orbis="transfer">
        <p className="wk-error" role="alert">{failed}</p>
        <div className="wk-actions"><button type="button" className="wk-btn" onClick={() => setTries((n) => n + 1)}>{t('orbisTransfer.again')}</button></div>
      </div>
    );
  }
  if (read === null) return <div className="wk-narrow ui-page" data-orbis="transfer"><Reading share={share} /></div>;
  return <Transfer me={me} read={read} go={go} />;
}

/** A draft and what the import says to it, together. */
interface Stand { readonly draft: Draft; readonly complete: boolean; readonly tried: Trial }
type Done = { readonly layer: Layer; readonly missing: readonly WantedPicture[] };

function Transfer({ me, read, go }: { readonly me: Me; readonly read: Read; readonly go: (path: string) => void }) {
  const t = useT();
  const { row, lib, world, areas } = read;
  const [onlyComplete, setOnlyComplete] = useState(false);
  const [stand, setStand] = useState<Stand | null>(null);
  const [share, setShare] = useState(0.5);
  const [failed, setFailed] = useState<string | null>(null);
  const [made, setMade] = useState<readonly Layer[] | null>(null);
  const [another, setAnother] = useState(false);
  const [gone, setGone] = useState<'taken' | 'separated' | null>(null);
  const [attempt, setAttempt] = useState<'running' | 'left' | 'none'>('none');
  const [tick, setTick] = useState(0);
  const [done, setDone] = useState<Done | null>(null);

  /* In short pieces; what stood there stays until the new one is ready. The words of the report are those of the language now. */
  useEffect(() => {
    let alive = true;
    setFailed(null);
    void (async () => {
      const made = await draftCalmly(world, { onlyComplete }, (x) => { if (!alive) throw new Error('left'); setShare(0.5 + x * 0.35); });
      if (alive) setShare(0.85);
      const tried = await trial(made);
      if (alive) setStand({ draft: made, complete: onlyComplete, tried });
    })().catch((e: unknown) => { if (alive) setFailed(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
  }, [world, onlyComplete, t.lang]);
  useEffect(() => {
    let alive = true;
    void transfersOf(me.ring, row.libraryId).then((list) => { if (alive) setMade(list); }, () => { if (alive) setMade([]); });
    void attemptOf(row.libraryId).then((a) => { if (alive) setAttempt(a); }, () => undefined);
    return () => { alive = false; };
  }, [me.ring, row.libraryId, tick]);

  const head = <PageHeader title={t('orbisTransfer.title', { name: row.name })} meta={<a className="wk-link" href={viewPath('learn', row.libraryId)}>{t('orbisTransfer.back')}</a>} />;

  if (done !== null) {
    return (
      <div className="wk-narrow ui-page aut" data-orbis="transfer" data-tr="done">
        {head}
        <p className="wk-done" role="status">{t('orbisTransfer.done', { name: titleOf(done.layer, t.lang) })}</p>
        <p>{t('orbisTransfer.progress')}</p>
        {done.missing.length > 0 && <div className="aut-warning"><p>{t('orbisTransfer.missingPictures', { count: done.missing.length })}</p><ul className="aut-list">{done.missing.map((p) => <li key={`${p.tower}/${p.slide}`}>{p.tower} / {p.slide}</li>)}</ul></div>}
        <div className="wk-actions"><button type="button" className="wk-btn aut-main" onClick={() => go(partPath('orbis', done.layer.library))} data-tr-open="">{t('orbisTransfer.open')}</button></div>
      </div>
    );
  }
  if (failed !== null) return <div className="wk-narrow ui-page aut" data-orbis="transfer">{head}<p className="wk-error" role="alert">{t('orbisTransfer.readFailed')} {failed}</p></div>;
  if (made === null || stand === null) return <div className="wk-narrow ui-page aut" data-orbis="transfer">{head}<Reading share={share} /></div>;
  const { draft, tried } = stand, working = stand.complete !== onlyComplete;

  const before = made.length > 0 && !another;
  return (
    <div className="wk-narrow ui-page aut" data-orbis="transfer" data-tr={before ? 'existing' : 'trial'}>
      {head}
      {gone !== null && <p className="wk-done" role="status">{t(gone === 'taken' ? 'orbisTransfer.undo.done' : 'orbisTransfer.separate.done')}</p>}
      {made.length > 0 && (
        <section className="aut" aria-labelledby="tr-existing">
          <h2 className="wk-h2" id="tr-existing">{t('orbisTransfer.existing.title')}</h2>
          {made.map((one) => <Existing key={one.library} me={me} layer={one} draftFor={async (complete) => (stand.complete === complete ? draft : draftCalmly(world, { onlyComplete: complete }))} go={go} onGone={(how) => { setGone(how); setTick((n) => n + 1); }} />)}
        </section>
      )}
      {before
        ? <><button type="button" className="wk-link-btn aut-tap aut-back" onClick={() => { setAnother(true); setGone(null); }} data-tr-another="">{t('orbisTransfer.existing.another')}</button><More draft={draft} me={me} onConnected={() => setTick((n) => n + 1)} /></>
        : (
          <>
            <p className="wk-lede">{t('orbisTransfer.trialRun')}</p>
            {attempt !== 'none' && <p className="wk-note" data-tr-attempt={attempt}>{t(attempt === 'left' ? 'orbisTransfer.interrupted' : 'orbisTransfer.fault.running')}</p>}
            {read.missing > 0 && <p className="aut-warning">{t('orbisTransfer.missingSources')}</p>}
            <Goes report={draft.report} />
            <Refused draft={draft} tried={tried} complete={onlyComplete} offer={onlyComplete || stand.complete || draft.report.blocks.length > 0} onComplete={setOnlyComplete} />
            <Rest draft={draft} />
            <p>{t('orbisTransfer.progress')}</p>
            {working && <Reading share={share} />}
            {!working && tried.errors.length === 0 && <Make me={me} row={row} areas={areas} draft={draft} lib={lib} onDone={(x) => { setDone(x); setGone(null); }} />}
            <More draft={draft} me={me} onConnected={() => { setAnother(false); setTick((n) => n + 1); }} />
          </>
        )}
    </div>
  );
}

/** What the import would refuse, and the two ways out: take along only what is complete, or correct the draft by hand. */
function Refused({ draft, tried, complete, offer, onComplete }: { readonly draft: Draft; readonly tried: Trial; readonly complete: boolean; readonly offer: boolean; readonly onComplete: (on: boolean) => void }) {
  const t = useT();
  const { errors, warnings } = tried;
  if (errors.length === 0 && warnings.length === 0 && !offer) return null;
  /* A tower without slides or questions is already said by name. */
  const named = new Set(['noOwnQuestion', 'noGroup', 'noGroups', 'entranceEmpty', 'noQuestions']);
  const other = draft.report.blocks.length === 0 ? errors : errors.filter((e) => !named.has(e.code));
  const lines = (list: Trial['errors'] | Trial['warnings']) => <ul className="aut-list">{list.slice(0, 200).map((e, i) => <li key={i}>{findingLine(e, draft.documents.length, t)}</li>)}</ul>;
  return (
    <section className="wk-box aut-box" data-tr-part="blocks" data-tr-errors={errors.length}>
      {errors.length > 0 && <h2 className="wk-h2">{t('orbisTransfer.part.blocks')}</h2>}
      {errors.length > 0 && <p className="aut-warning" role="status">{t('orbisTransfer.refused')}</p>}
      <Blocks report={draft.report} />
      {other.length > 0 && <details><summary>{t('orbisTransfer.otherErrors', { count: other.length })}</summary>{lines(other)}</details>}
      {offer && <label className="wk-check aut-tap aut-back"><input type="checkbox" checked={complete} onChange={(e) => onComplete(e.target.checked)} data-tr-complete="" /> {t('orbisTransfer.onlyComplete')}</label>}
      {errors.length > 0 && <p className="wk-note">{t('orbisTransfer.orCorrect')}</p>}
      {warnings.length > 0 && <details><summary>{t('orbisTransfer.warnings', { count: warnings.length })}</summary>{lines(warnings)}</details>}
    </section>
  );
}

/** The one step that makes something. */
function Make({ me, row, areas, draft, lib, onDone }: { readonly me: Me; readonly row: OpenLibrary; readonly areas: readonly AreaRow[]; readonly draft: Draft; readonly lib: CogitaLibrary; readonly onDone: (done: Done) => void }) {
  const t = useT();
  const writable = areas.filter((a) => (a.myLevel === 'write' || a.myLevel === 'admin') && a.heldEpochs > 0);
  const personal = areas.find((a) => a.personal === true);
  const [areaId, setAreaId] = useState(writable.some((a) => a.areaId === row.areaId) ? row.areaId : personal?.areaId ?? '');
  const [failed, setFailed] = useState<string | null>(null);
  const run = async (report: (done: number, total: number) => void) => {
    setFailed(null);
    const area = areaId === '' ? await ensurePrivateArea(me.ring, me.person, areas) : areaId;
    const got = await transfer(me.ring, {
      draft, areaId: area, name: draft.title,
      bytesOf: async (p) => { const blob = await lib.store.fileBlob(p.ref); return blob === null ? null : new Uint8Array(await blob.arrayBuffer()); }
    }, report);
    if (!got.ok) throw new Error(`${t(got.untouched ? 'orbisTransfer.nothingChanged' : got.empty === true ? 'orbisTransfer.emptyLeft' : 'orbisTransfer.unsure')} ${got.message}`);
    onDone({ layer: got.layer, missing: got.missing });
  };
  return (
    <section className="wk-box aut-box" data-tr-part="make">
      <label className="wk-field">
        <span>{t('orbisTransfer.area')}</span>
        <AreaPick label={t('orbisTransfer.area')} value={areaId} onChange={setAreaId} areas={areas} only={writable} extras={personal === undefined ? [{ value: '', label: t('orbisTransfer.onlyMe') }] : []} />
      </label>
      {openArea(areas.find((a) => a.areaId === areaId)) && <p className="aut-warning">{t('orbisTransfer.publicArea')}</p>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      <WorkButton label={t('orbisTransfer.go')} busyLabel={t('orbisTransfer.going')} className="aut-main" run={run} onError={(e) => setFailed(e instanceof Error ? e.message : String(e))} attrs={{ 'data-tr-go': '' }} />
    </section>
  );
}

/** Rare things: the draft and the report to take along, the task for one's own AI chat, and a draft that came in by hand. */
function More({ draft, me, onConnected }: { readonly draft: Draft; readonly me: Me; readonly onConnected: () => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [by, setBy] = useState<readonly Candidate[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    void candidatesFor(me.ring, draft).then((list) => { if (alive) setBy(list); }, () => undefined);
    return () => { alive = false; };
  }, [open, me.ring, draft]);
  const toImport = () => {
    holdDocument({ id: 'orbis-world', format: WORLD_FORMAT, value: draft.documents, text: JSON.stringify(draft.documents, null, 2) });
    window.location.hash = IMPORT_ADDRESS;
  };
  return (
    <details className="aut-more" onToggle={(e) => setOpen(e.currentTarget.open)} data-tr-more="">
      <summary>{t('orbisTransfer.take')}</summary>
      {open && (
        <div className="aut">
          <TakeDocument key={`${t.lang}:${draft.documents.length}:${Object.keys(draft.mapping.towers).length}`} label={t('orbisTransfer.drafts')} fileName={fileNameOf(draft.handle, 'orbis')} make={() => Promise.resolve(draft.documents)} />
          <button type="button" className="wk-link-btn aut-tap aut-back" onClick={toImport} data-tr-import="">{t('orbisTransfer.toImport')}</button>
          <CopyText label={t('orbisTransfer.copyReport')} text={() => reportText(draft, t)} name="report" />
          <CopyText label={t('orbisTransfer.copyPrompt')} text={() => promptFor(draft, t)} says={t('orbisTransfer.promptSays')} name="prompt" />
          {by.map(({ layer: one, same, of }) => (
            <section key={one.library} className="aut-box wk-box" data-tr-candidate={one.library}>
              <p>{t('orbisTransfer.corrected', { name: titleOf(one, t.lang) })} {t('orbisTransfer.alike', { count: of, same })}</p>
              <p className="wk-note">{t('orbisTransfer.connectSays')}</p>
              <WorkButton label={t('orbisTransfer.connect')} busyLabel={t('orbisTransfer.connecting')} className="aut-main" onError={(e) => setFailed(e instanceof Error ? e.message : String(e))}
                run={async () => { setFailed(null); const got = await connect(me.ring, one.library, draft); if (!got.ok) throw new Error(got.message); onConnected(); }} />
            </section>
          ))}
          {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
        </div>
      )}
    </details>
  );
}

function CopyText({ label, says, text, name }: { readonly label: string; readonly says?: string; readonly text: () => string; readonly name: string }) {
  const t = useT();
  const [below, setBelow] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const copy = async () => {
    const made = text();
    try { await navigator.clipboard.writeText(made); setBelow(null); setSaid(t('orbisTransfer.copied')); } catch { setBelow(made); setSaid(t('orbisTransfer.copyBelow')); }
  };
  return (
    <div className="aut-take">
      {says !== undefined && <p className="wk-note">{says}</p>}
      <button type="button" className="wk-link-btn aut-tap aut-back" onClick={() => void copy()} data-tr-copy={name}>{label}</button>
      {said !== null && <p className="wk-note" role="status">{said}</p>}
      {below !== null && <textarea className="wk-json-text" readOnly rows={10} value={below} aria-label={label} spellCheck={false} />}
    </div>
  );
}
