/**
 * 2026-12-26 — TAKE A FILE OUT (out of `CogitaJson.tsx`, unchanged in what it does): the whole course as JSON (`ui/JsonPanel.tsx`, only its
 * export), the course with its media as one ZIP package, one flow with its content, and the feedback for one's own AI chat.
 */

import { useState } from 'react';

import { useT } from '../../core/i18n';
import { JsonPanel } from '../../ui/JsonPanel';
import { feedbackExport, feedbackOf } from '../feedback';
import { exportCourse, exportFlow, nameIn } from '../json';
import { useCtx } from '../ui';

function downloadJson(fileName: string, doc: unknown): void {
  const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function TakeOut() {
  const t = useT();
  const { lib, name, writes } = useCtx();
  const file = name.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  return (
    <section className="ip-out" data-import-out="" aria-label={t('cogitaImport.out.head')}>
      <h3 className="ip-out-h">{t('cogitaImport.out.head')}</h3>
      <JsonPanel only="export" summary={t('cogitaImport.out.course')} lead={t('cogitaImport.out.courseSays')} fileName={t('cogitaData.json.courseFile', { name: file })} exportDoc={() => exportCourse(lib, name)} />
      {lib.docs('media').some((d) => lib.isOwn(d.id)) && <Package file={file} />}
      {lib.docs('flow').length > 0 && <OneFlow file={file} />}
      {writes && <FeedbackExport file={file} />}
    </section>
  );
}

/** 2026-12-11 (layers, P5) — the course with its media as ONE package: course.json + media/<path> (`packCourse`). */
function Package({ file }: { readonly file: string }) {
  const t = useT();
  const { lib, name } = useCtx();
  const [packing, setPacking] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const pack = async (): Promise<void> => {
    const { packCourse } = await import('../media/mediaPackage');
    const zip = await packCourse(lib, exportCourse(lib, name, { keepFiles: true }), (done, total) => setPacking(t('cogitaData.json.packagePacking', { percent: total === 0 ? 100 : Math.round((done / total) * 100) })));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(zip);
    a.download = t('cogitaData.json.packageFile', { name: file });
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <section className="cg-card">
      <h3>{t('cogitaData.json.packageTitle')}</h3>
      <p className="cg-muted">{t('cogitaImport.out.packageSays')}</p>
      <div className="cg-row">
        <button type="button" className="wk-btn wk-btn-line" disabled={packing !== null} onClick={() => {
          setFailed(null);
          setPacking(t('cogitaData.json.packagePacking', { percent: 0 }));
          void pack().catch((e: unknown) => setFailed(e instanceof Error ? e.message : String(e))).finally(() => setPacking(null));
        }}>{packing ?? t('cogitaData.json.packageDownload')}</button>
      </div>
      {failed !== null && <p className="wk-error">{failed}</p>}
    </section>
  );
}

function OneFlow({ file }: { readonly file: string }) {
  const t = useT();
  const { lib } = useCtx();
  const [flow, setFlow] = useState(lib.docs('flow')[0]?.id ?? '');
  return (
    <section className="cg-card">
      <h3>{t('cogitaData.json.oneFlow')}</h3>
      <div className="cg-row">
        <select className="ip-select" value={flow} aria-label={t('cogitaData.json.oneFlow')} onChange={(e) => setFlow(e.target.value)}>{lib.docs('flow').map((e) => <option key={e.id} value={e.id}>{String(e.data.name ?? t('cogitaData.docKind.flow'))}</option>)}</select>
        <button type="button" className="wk-btn wk-btn-line" onClick={() => {
          const doc = exportFlow(lib, flow);
          if (doc !== null) downloadJson(t('cogitaData.json.flowFile', { name: file }), doc);
        }}>{t('common.download')}</button>
      </div>
    </section>
  );
}

/**
 * 2026-12-03 — THE FEEDBACK OUT, also of a private world (without an AI access): as a file or into the clipboard, for one's own chat. It
 * comes back in the course JSON (`"feedback": [{id, state: "done", note}]`, `feedbackImport.ts`).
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
      <p className="ip-line">{all.length === 0 ? t('cogitaData.json.feedbackNone') : t('cogitaData.json.feedbackCounts', { open, done: all.length - open })}</p>
      {all.length > 0 && (
        <>
          <label className="ip-check">
            <input type="checkbox" checked={withDone} onChange={(e) => setWithDone(e.target.checked)} />
            <span>{t('cogitaData.json.feedbackWithDone')}</span>
          </label>
          <div className="cg-row">
            <button type="button" className="wk-btn wk-btn-line" disabled={count === 0} onClick={() => downloadJson(t('cogitaData.json.feedbackFile', { name: file }), doc())}>{t('common.download')}</button>
            <button type="button" className="wk-btn wk-btn-line" disabled={count === 0} onClick={() => {
              void navigator.clipboard?.writeText(JSON.stringify(doc(), null, 2)).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2500); });
            }}>{copied ? t('common.copied') : t('cogitaData.json.feedbackCopy')}</button>
          </div>
        </>
      )}
    </section>
  );
}
