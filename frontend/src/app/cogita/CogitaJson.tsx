/**
 * COGITA — JSON UND DIE EIGENE KI (COGITA.md §14, [P13]): der ganze Kurs
 * hinaus und herein (mit Beschreibung), und ein Auftrag zum Kopieren — die App
 * ruft keine KI; was aus dem eigenen Chat zurückkommt, wird hier geprüft und
 * erst nach dem Blick darauf gespeichert.
 */

import { useEffect, useState } from 'react';

import { JsonPanel } from '../ui/JsonPanel';
import { WorkspaceError } from '../core/session';
import { useT } from '../core/i18n';
import { aiPrompt, applyImport, courseDescription, exportCourse, exportFlow, nameIn, withRemovals, type ImportPlan } from './json';
import { scriptoriaOf, worksFollowing, type LinkedScriptorium } from '../scriptorium/work/linkedWorks';
import { feedbackExport, feedbackOf } from './feedback';
import { useImportReview } from './ImportReviewPanel';
import { packageFile } from './media/mediaPackage';
import { mediaNeeds, withUploaded, type MediaNeed } from './layers/layersImport';
import type { LayerMedia } from './layers/layerChecks';
import { useCtx } from './ui';

function downloadJson(fileName: string, doc: unknown): void {
  const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(a.href);
}

/**
 * 2026-12-03 — DIE RÜCKMELDUNGEN HINAUS, auch für eine private Welt (ohne Dostęp dla AI): als Datei oder in die Zwischenablage,
 * für den eigenen Chat. Zurück kommen sie im Kurs-JSON (`"feedback": [{id, state: "done", note}]`, `feedbackImport.ts`).
 */
function FeedbackExport({ file }: { readonly file: string }) {
  const t = useT();
  const { lib, name } = useCtx();
  const [withDone, setWithDone] = useState(false);
  const [copied, setCopied] = useState(false);
  const all = feedbackOf(lib);
  const open = all.filter((f) => f.state === 'open').length;
  const count = withDone ? all.length : open;
  const doc = () => feedbackExport(lib, name, nameIn(lib), withDone);
  return (
    <section className="cg-card">
      <h3>{t('cogitaData.json.feedbackTitle')}</h3>
      <p>{all.length === 0 ? t('cogitaData.json.feedbackNone') : t('cogitaData.json.feedbackCounts', { open, done: all.length - open })}</p>
      <label className="cg-row">
        <input type="checkbox" checked={withDone} onChange={(e) => setWithDone(e.target.checked)} />
        {t('cogitaData.json.feedbackWithDone')}
      </label>
      <div className="cg-row">
        <button type="button" className="wk-btn" disabled={count === 0} onClick={() => downloadJson(t('cogitaData.json.feedbackFile', { name: file }), doc())}>{t('common.download')}</button>
        <button type="button" className="wk-link-btn" disabled={count === 0} onClick={() => {
          void navigator.clipboard?.writeText(JSON.stringify(doc(), null, 2)).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2500); });
        }}>{copied ? t('cogitaData.json.copied') : t('cogitaData.json.feedbackCopy')}</button>
      </div>
    </section>
  );
}

/**
 * 2026-12-11 (Schichten, P5) — WAS DER IMPORT AN DATEIEN BRAUCHT: jedes Medium, das danach keine Datei hätte, mit seinem Pfad im Paket;
 * die Dateien lassen sich hier wählen (mehrere auf einmal, nach dem Dateinamen zugeordnet) — oder das ganze ZIP-Paket oben laden.
 */
function MediaFiles({ needs, onAdd }: { readonly needs: readonly MediaNeed<File>[]; readonly onAdd: (files: ReadonlyMap<string, File>) => void }) {
  const t = useT();
  if (needs.length === 0) return null;
  const ready = needs.filter((n) => n.file !== null).length;
  const open = needs.filter((n) => n.file === null);
  return (
    <div className="wk-json-media" data-media-needs={needs.length} data-media-ready={ready}>
      <p className="wk-json-h">{t('cogitaData.json.mediaTitle')}</p>
      <p className="cg-muted">{t('cogitaData.json.mediaReady', { ready, count: needs.length })}</p>
      {open.length > 0 && (
        <ul>
          {open.map((n) => <li key={n.id}>{n.path === '' ? t('cogitaData.json.mediaNoPath', { name: n.name }) : t('cogitaData.json.mediaMissing', { name: n.name, path: n.path })}</li>)}
        </ul>
      )}
      {open.some((n) => n.path !== '') && (
        <label className="wk-link-btn">
          {t('cogitaData.json.mediaPick')}
          <input type="file" multiple accept="audio/*,video/*" hidden onChange={(e) => {
            const picked = [...(e.target.files ?? [])];
            e.target.value = '';
            if (picked.length > 0) onAdd(new Map(picked.map((f) => [`media/${f.name}`, f] as const)));
          }} />
        </label>
      )}
    </div>
  );
}

export function CogitaJson() {
  const t = useT();
  const { lib, name, writes, me } = useCtx();
  const [what, setWhat] = useState<'entities' | 'statements' | 'questions' | 'flow' | 'schema'>('statements');
  const [source, setSource] = useState('');
  const [copied, setCopied] = useState(false);
  const [flow, setFlow] = useState(lib.docs('flow')[0]?.id ?? '');
  const file = name.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  /* 2026-10-25 — jede Änderung an Bestehendem einzeln annehmen (und vorher korrigieren), Neues abwählen. */
  /*
   * 2026-12-11 (Schichten, P5) — DIE DATEIEN DER MEDIEN: aus einem ZIP-Paket (course.json + media/) oder hier gewählt, nach dem Pfad
   * "package" (genau oder nach dem Dateinamen). Gewählte gelten der Prüfung als da; hochgeladen wird erst beim Speichern, nach der Durchsicht.
   */
  const [files, setFiles] = useState<ReadonlyMap<string, File>>(new Map());
  const chosen: LayerMedia = { get: (key) => (packageFile(files, key) === undefined ? undefined : 'ok') };
  const review = useImportReview(lib, chosen);
  const needsOf = (doc: unknown): MediaNeed<File>[] => {
    const plan = review.plan(doc);
    return 'error' in plan ? [] : mediaNeeds(plan.docs, (path) => packageFile(files, path));
  };
  const [packing, setPacking] = useState<string | null>(null);
  const [packFailed, setPackFailed] = useState<string | null>(null);
  /*
   * 2026-12-08 — DIE WERKE DIESER BAZA (scriptorium/work/linkedWorks.ts): löscht ein Import Einträge, auf die ein Werk zeigt,
   * ändert derselbe Zapis das Werk mit (eine Transaktion) — die Vorschau sagt es, sobald die Skryptoria geladen sind.
   */
  const [works, setWorks] = useState<readonly LinkedScriptorium[] | null>(null);
  useEffect(() => {
    if (!writes) return undefined;
    let alive = true;
    void scriptoriaOf(lib, me?.ring ?? null).then((found) => { if (alive) setWorks(found); });
    return () => { alive = false; };
  }, [lib, me, writes]);
  const goneOf = (plan: ImportPlan): string[] => (withRemovals(lib, plan).plan.removals ?? []).filter((r) => r.target === 'entity').map((r) => r.id);

  return (
    <div className="cg">
      <JsonPanel
        summary={t('cogitaData.json.courseSummary')}
        lead={t('cogitaData.json.courseLead')}
        fileName={t('cogitaData.json.courseFile', { name: file })}
        exportDoc={() => exportCourse(lib, name)}
        description={() => courseDescription(lib)}
        /* 2026-11-03 — derselbe Plan wie in der Durchsicht und beim Speichern (dieselben Kennungen für das Neue). */
        preview={(doc) => {
          const shown = review.preview(doc);
          if ('error' in shown || works === null) return shown;
          let plan: ImportPlan;
          try { plan = review.decide(doc); } catch { return shown; }
          const follow = worksFollowing(works, goneOf(plan));
          if (follow.lines.length === 0 && follow.blocked.length === 0) return shown;
          return { lines: [...shown.lines, ...follow.lines], warnings: [...follow.blocked.map((b) => t('workLinked.blocked', { text: b })), ...shown.warnings] };
        }}
        options={(doc) => <>{writes && <MediaFiles needs={needsOf(doc)} onAdd={(more) => setFiles(new Map([...files, ...more]))} />}{review.options(doc)}</>}
        load={{
          accept: '.zip,application/zip',
          read: async (picked) => {
            const { readPackage, packageErrorText } = await import('./media/mediaPackage');
            try {
              const pkg = await readPackage(picked);
              setFiles(pkg.files);
              return JSON.stringify(pkg.course, null, 2);
            } catch (e) {
              throw new WorkspaceError(packageErrorText(e));
            }
          }
        }}
        importLabel={t('cogitaData.json.saveAccepted')}
        onImport={async (doc, stage) => {
          if (!writes) throw new WorkspaceError(t('cogitaData.json.readOnly'));
          const decided = review.decide(doc);
          /* Erst nach der Durchsicht hochladen: was blockiert, lädt nichts hoch. Hochgeladen wird nur, was der Plan speichert. */
          const todo = mediaNeeds(decided.docs, (path) => packageFile(files, path)).filter((n): n is MediaNeed<File> & { file: File } => n.file !== null);
          const uploaded = new Map<string, Awaited<ReturnType<typeof import('./media/mediaStore')['uploadMedia']>>>();
          if (todo.length > 0) {
            const { uploadMedia } = await import('./media/mediaStore');
            for (const [i, need] of todo.entries()) {
              uploaded.set(need.id, await uploadMedia(lib, need.file, (done, total) => stage(t('cogitaMedia.upload.progressMany', { name: need.file.name, index: i + 1, count: todo.length, percent: total === 0 ? 100 : Math.round((done / total) * 100) }))));
            }
          }
          const plan = withUploaded(decided, uploaded);
          const gone = goneOf(plan);
          if (gone.length === 0) return applyImport(lib, plan, stage);
          stage(t('workLinked.lookingForWorks'));
          const follow = worksFollowing(works ?? await scriptoriaOf(lib, me?.ring ?? null), gone);
          if (follow.blocked.length > 0) throw new WorkspaceError(t('workLinked.nothingSaved', { reasons: follow.blocked.slice(0, 8).join(' · '), count: follow.blocked.length }));
          return applyImport(lib, plan, stage, follow.parts);
        }}
      />

      {/* 2026-12-11 (Schichten, P5) — der Kurs mit seinen Medien als EIN Paket: course.json + media/<Pfad> (`packCourse`, P1). */}
      {lib.docs('media').some((d) => lib.isOwn(d.id)) && (
        <section className="cg-card">
          <h3>{t('cogitaData.json.packageTitle')}</h3>
          <p className="cg-muted">{t('cogitaData.json.packageLead')}</p>
          <div className="cg-row">
            <button type="button" className="wk-btn" disabled={packing !== null} onClick={() => {
              setPackFailed(null);
              setPacking(t('cogitaData.json.packagePacking', { percent: 0 }));
              void (async () => {
                const { packCourse } = await import('./media/mediaPackage');
                const zip = await packCourse(lib, exportCourse(lib, name, { keepFiles: true }), (done, total) => setPacking(t('cogitaData.json.packagePacking', { percent: total === 0 ? 100 : Math.round((done / total) * 100) })));
                const a = document.createElement('a');
                a.href = URL.createObjectURL(zip);
                a.download = t('cogitaData.json.packageFile', { name: file });
                a.click();
                window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
              })().catch((e: unknown) => setPackFailed(e instanceof Error ? e.message : String(e))).finally(() => setPacking(null));
            }}>{packing ?? t('cogitaData.json.packageDownload')}</button>
          </div>
          {packFailed !== null && <p className="wk-error">{packFailed}</p>}
        </section>
      )}

      {lib.docs('flow').length > 0 && (
        <section className="cg-card">
          <h3>{t('cogitaData.json.oneFlow')}</h3>
          <div className="cg-row">
            <select value={flow} onChange={(e) => setFlow(e.target.value)}>{lib.docs('flow').map((e) => <option key={e.id} value={e.id}>{String(e.data.name ?? t('cogitaData.docKind.flow'))}</option>)}</select>
            <button type="button" className="wk-link-btn" onClick={() => {
              const doc = exportFlow(lib, flow);
              if (doc !== null) downloadJson(t('cogitaData.json.flowFile', { name: file }), doc);
            }}>{t('common.download')}</button>
          </div>
        </section>
      )}

      {writes && <FeedbackExport file={file} />}

      {writes && (
        <section className="cg-card">
          <h3>{t('cogitaData.json.aiTitle')}</h3>
          <p className="wk-hint">{t('cogitaData.json.aiHint')}</p>
          <div className="cg-row">
            <select value={what} onChange={(e) => setWhat(e.target.value as typeof what)}>
              <option value="statements">{t('cogitaData.json.what.statements')}</option>
              <option value="entities">{t('cogitaData.json.what.entities')}</option>
              <option value="questions">{t('cogitaData.json.what.questions')}</option>
              <option value="flow">{t('cogitaData.json.what.flow')}</option>
              <option value="schema">{t('cogitaData.json.what.schema')}</option>
            </select>
          </div>
          <textarea rows={6} value={source} onChange={(e) => setSource(e.target.value)} placeholder={t('cogitaData.json.sourcePlaceholder')} />
          <button type="button" className="wk-btn" disabled={source.trim() === ''} onClick={() => {
            void navigator.clipboard?.writeText(aiPrompt(lib, what, source)).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2500); });
          }}>{copied ? t('cogitaData.json.copied') : t('cogitaData.json.copyPrompt')}</button>
        </section>
      )}
    </div>
  );
}
