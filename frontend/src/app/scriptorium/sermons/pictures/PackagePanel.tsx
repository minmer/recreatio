/**
 * THE PACKAGE IMPORT OF A SCRIPTORIUM (2026-12-23) — beside the JSON panel of „Import / eksport": the author chooses (or drops)
 * ONE ZIP with `scriptorium.json` and its files (or the files themselves, several at once). Before anything is stored the panel
 * shows the plan of the document AND of its files: what will be uploaded, what is already stored (a second import of the same
 * package attaches what was missing, nothing twice), what is missing, what nobody names, what is too large (a web address
 * instead). Rules: `../package.ts`.
 *
 * 2026-12-23 — „Importuj" keeps what is finished: first the entries of the document in ONE save, without their files
 * (`runScriptoriumImport`); then file by file — each uploaded (sealed, `store.upload`, long recordings in pieces) and at once
 * attached to its saved entry (`attachStored`). If the run breaks off, what is saved stays; choosing the same package again
 * uploads only the files that are still missing. Before the first upload the files are weighed against the free space of the
 * library; progress in files and bytes (`library/uploadRun.ts`). The run itself: `packageRun.ts`.
 */

import { useMissingGate } from '../../../library/MissingLinks';
import { useMemo, useRef, useState, type DragEvent } from 'react';
import { LIMITS_MB } from '../../../cogita/media/fileLimit';
import { spaceNeed, useLibrarySpace } from '../../../library/uploadRun';

import { useT } from '../../../core/i18n';
import { useKeepPage } from '../../../core/useKeepPage';
import type { LibraryImportPlan } from '../../../library/libraryJson';
import { kindOf } from '../../../library/libraryKinds';
import type { LibraryStore } from '../../../library/libraryStore';
import { Icon } from '../../../ui/icons';
import { MessageList } from '../../../ui/MessageList';
import type { ScriptoriumImportPlan } from '../../scriptoriumJson';
import { runScriptoriumImport } from '../../work/workImport';
import {
  cleanPath, openPackage, packageErrorText, packageIds, packageLines, preparePackage, type FileSlot, type OpenPackage
} from '../package';
import { accentOfFile } from './measure';
import { PackageStopped, runPackage } from './packageRun';

export interface PackagePanelProps {
  readonly store: LibraryStore;
  /** The Scriptorium's planner (`scriptoriumFormat(...).plan`) — the same plan as the JSON panel's. */
  readonly plan: (doc: unknown) => LibraryImportPlan | { error: string };
  readonly writes: boolean;
  /** 2026-12-25 — the Scriptorium lies in a public area: everything shows to everyone at once (a tick before saving). */
  readonly publicArea?: boolean;
}

const mb = (bytes: number): number => Math.max(1, Math.round(bytes / 1048576));
const ACCEPT = '.zip,application/zip,.json,application/json,audio/*,video/*,image/*,.vtt,.pdf';

/** Where a slot is, for people: the entry's title and the field's name. */
function SlotLine({ slot }: { slot: FileSlot }) {
  const field = kindOf(slot.kind)?.fields.find((f) => f.key === slot.field);
  return <><code className="sp-pack-path">{slot.path}</code> <span className="sp-pack-where">{slot.title || '—'} · {field?.label ?? slot.field}</span></>;
}

export function PackagePanel({ store, plan, writes, publicArea = false }: PackagePanelProps) {
  const t = useT();
  const [pack, setPack] = useState<OpenPackage | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [addresses, setAddresses] = useState<ReadonlyMap<string, string>>(new Map());
  const [stage, setStage] = useState<string | null>(null);
  const [done, setDone] = useState<{ lines: readonly string[]; warnings: readonly string[] } | null>(null);
  const [drag, setDrag] = useState(false);
  useKeepPage(pack !== null || stage !== null);
  const input = useRef<HTMLInputElement>(null);
  /* 2026-12-25 — links without a target are listed, and importing waits for a tick (`library/MissingLinks.tsx`). */
  const gate = useMissingGate(publicArea);

  const look = useMemo(() => ({ get: (id: string) => store.own(id), byKey: (key: string) => store.ownByKey(key) }), [store]);
  /* Planned again when the package, an address or the stored entries change — never while importing (the plan of before holds). */
  const last = useRef<{ prepared: ReturnType<typeof preparePackage>; planned: LibraryImportPlan | { error: string } } | null>(null);
  const revision = store.revision;
  const current = useMemo(() => {
    if (pack === null) return null;
    if (stage !== null && last.current !== null) return last.current;
    const prepared = preparePackage(pack.doc, pack.files, { look, texts: pack.texts, addresses, ids: packageIds(store.libraryId, pack.doc) });
    let planned: LibraryImportPlan | { error: string };
    try { planned = plan(prepared.doc); } catch (e) { planned = { error: e instanceof Error ? e.message : String(e) }; }
    return (last.current = { prepared, planned });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `revision`: the stored entries changed
  }, [pack, addresses, look, revision, stage === null]);

  const choose = async (files: readonly File[]) => {
    if (files.length === 0) return;
    setFailed(null);
    setDone(null);
    setAddresses(new Map());
    try { setPack(await openPackage(files)); } catch (e) { setPack(null); setFailed(packageErrorText(e)); }
  };

  const run = async () => {
    if (pack === null || current === null || 'error' in current.planned) return;
    if (!writes) { setFailed(t('sermonPictures.package.readOnly')); return; }
    try { gate.guard(current.planned); } catch (e) { setFailed(e instanceof Error ? e.message : String(e)); return; }
    setFailed(null);
    setDone(null);
    const { report } = current.prepared;
    setStage(t('sermonPictures.package.starting'));
    try {
      const result = await runPackage({
        store, doc: current.prepared.doc, source: pack.doc, report, plan, take: (path) => pack.take(path), say: setStage, accentOf: accentOfFile,
        save: (planned) => runScriptoriumImport(store, planned as ScriptoriumImportPlan, setStage)
      });
      const left = [
        ...report.missing.map((s) => t('sermonPictures.package.stillMissing', { path: s.path, title: s.title || '—' })),
        ...report.tooBig.filter((s) => s.address === '').map((s) => t('sermonPictures.package.notStored', { path: s.path, mb: mb(s.size) }))
      ];
      setDone({ lines: [...result.lines, t('sermonPictures.package.stored', { count: result.attached })], warnings: [...result.warnings, ...left] });
      setPack(null);
    } catch (e) {
      const stopped = e instanceof PackageStopped ? e : null;
      const cause = stopped?.cause ?? e;
      const reason = cause instanceof Error ? cause.message : String(cause);
      /* The entries (and every file attached so far) stay saved: the same package again uploads only what is missing. */
      setFailed(stopped?.saved === true
        ? t('sermonPictures.package.partly', { count: stopped.attached, total: report.upload.length, reason })
        : t('sermonPictures.package.nothingSaved', { reason }));
    } finally {
      setStage(null);
    }
  };

  const onDrop = (e: DragEvent) => {
    if (![...e.dataTransfer.types].includes('Files')) return;
    e.preventDefault();
    setDrag(false);
    void choose([...e.dataTransfer.files]);
  };

  const report = current?.prepared.report ?? null;
  const planned = current?.planned ?? null;
  const total = report === null ? 0 : report.files.reduce((n, f) => n + f.size, 0);
  const needs = report === null ? 0 : report.upload.reduce((n, s) => n + (report.files.find((f) => cleanPath(f.path) === s.path)?.size ?? 0), 0);
  const space = useLibrarySpace(store.libraryId, pack === null ? 0 : revision);
  const need = space === null || report === null || report.upload.length === 0 ? null : spaceNeed(needs, space);
  const working = stage !== null;

  return (
    <details className="wk-fold sp-pack" open={pack !== null || done !== null || undefined}>
      <summary>{t('sermonPictures.package.summary')}</summary>
      <div className="sp-pack-body">
        <p className="sp-pack-lead">{t('sermonPictures.package.lead', LIMITS_MB)}</p>
        <div
          className="sp-pack-drop" data-drop={drag || undefined}
          onDragOver={(e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); setDrag(true); } }}
          onDragLeave={() => setDrag(false)} onDrop={onDrop}
        >
          <Icon name="upload" />
          <span>{t('sermonPictures.package.dropHere')}</span>
          <button type="button" className="wk-btn wk-btn-line" disabled={working} onClick={() => input.current?.click()}>{t('sermonPictures.package.choose')}</button>
          <input ref={input} type="file" multiple hidden accept={ACCEPT} data-package-input="" onChange={(e) => { const list = [...(e.target.files ?? [])]; e.target.value = ''; void choose(list); }} />
        </div>

        {failed !== null && <p className="wk-error" role="alert">{failed}</p>}

        {pack !== null && report !== null && planned !== null && (
          <section className="sp-pack-plan" role="status" aria-label={t('sermonPictures.package.planLabel')}>
            <h4 className="wk-json-h">{t('sermonPictures.package.opened', { name: pack.name })}</h4>
            <ul className="wk-tags sp-pack-facts">
              <li className="wk-tag">{t('sermonPictures.package.files', { count: report.files.length, mb: mb(total) })}</li>
              <li className="wk-tag wk-tag-ok">{t('sermonPictures.package.uploadCount', { count: report.upload.length })}</li>
              {report.kept.length > 0 && <li className="wk-tag">{t('sermonPictures.package.keptCount', { count: report.kept.length })}</li>}
              {report.missing.length > 0 && <li className="wk-tag wk-tag-warn">{t('sermonPictures.package.missingCount', { count: report.missing.length })}</li>}
              {report.unused.length > 0 && <li className="wk-tag wk-tag-warn">{t('sermonPictures.package.unusedCount', { count: report.unused.length })}</li>}
              {report.tooBig.length > 0 && <li className="wk-tag wk-tag-danger">{t('sermonPictures.package.tooBigCount', { count: report.tooBig.length })}</li>}
            </ul>

            {report.missing.length > 0 && (
              <details className="sp-pack-list" open>
                <summary>{t('sermonPictures.package.missingHead', { count: report.missing.length })}</summary>
                <p className="sp-pack-say">{t('sermonPictures.package.missingSay')}</p>
                <ul>{report.missing.map((s, i) => <li key={i}><SlotLine slot={s} /></li>)}</ul>
              </details>
            )}
            {report.unused.length > 0 && (
              <details className="sp-pack-list">
                <summary>{t('sermonPictures.package.unusedHead', { count: report.unused.length })}</summary>
                <p className="sp-pack-say">{t('sermonPictures.package.unusedSay')}</p>
                <ul>{report.unused.map((p) => <li key={p}><code className="sp-pack-path">{p}</code></li>)}</ul>
              </details>
            )}
            {report.tooBig.length > 0 && (
              <div className="sp-pack-list" data-too-big="">
                <p className="wk-json-h">{t('sermonPictures.package.tooBigHead', LIMITS_MB)}</p>
                <p className="sp-pack-say">{t('sermonPictures.package.tooBigSay')}</p>
                <ul>
                  {report.tooBig.map((s) => (
                    <li key={`${s.entry}:${s.at.join('.')}`} className="sp-pack-big">
                      <span><SlotLine slot={s} /> <strong>{t('sermonPictures.package.size', { mb: mb(s.size) })}</strong></span>
                      <label className="wk-field">
                        <span>{t('sermonPictures.package.address')}</span>
                        <input type="url" inputMode="url" placeholder={t('sermonPictures.package.addressPlaceholder')} value={addresses.get(cleanPath(s.path)) ?? ''} disabled={working}
                          onChange={(e) => { const next = new Map(addresses); next.set(cleanPath(s.path), e.target.value); setAddresses(next); }} />
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {'error' in planned ? <p className="wk-error">{planned.error}</p> : (
              <>
                <p className="wk-json-h">{t('sermonPictures.package.changes')}</p>
                <ul className="sp-pack-lines">{[...planned.lines, ...packageLines(report)].map((line, i) => <li key={i}>{line}</li>)}</ul>
                {planned.warnings.length > 0 && <MessageList className="wk-json-warn" lines={planned.warnings} />}
                {gate.options(planned)}
              </>
            )}
            {need !== null && <p className={need.fits ? 'sp-pack-say' : 'wk-warn'} data-space-need={need.fits ? 'fits' : 'short'}>{need.text}</p>}
            {report.loosePdfs.length > 0 && <MessageList className="wk-json-warn" lines={report.loosePdfs.map((path) => t('sermonPictures.package.loosePdf', { path }))} />}

            <div className="wk-actions">
              <button type="button" className="wk-btn" disabled={working || 'error' in planned || !writes || need?.fits === false} onClick={() => void run()}>{stage ?? t('sermonPictures.package.import')}</button>
              <button type="button" className="wk-link-btn" disabled={working} onClick={() => { setPack(null); setFailed(null); }}>{t('sermonPictures.package.cancel')}</button>
            </div>
            {!writes && <p className="sp-pack-say">{t('sermonPictures.package.readOnly')}</p>}
          </section>
        )}

        {done !== null && (
          <div role="status" className="sp-pack-plan">
            <p className="wk-done">{t('sermonPictures.package.imported')}</p>
            <ul className="sp-pack-lines">{done.lines.map((line, i) => <li key={i}>{line}</li>)}</ul>
            {done.warnings.length > 0 && <MessageList className="wk-json-warn" lines={done.warnings} />}
          </div>
        )}
      </div>
    </details>
  );
}
