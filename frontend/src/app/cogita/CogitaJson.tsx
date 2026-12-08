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

export function CogitaJson() {
  const t = useT();
  const { lib, name, writes, me } = useCtx();
  const [what, setWhat] = useState<'entities' | 'statements' | 'questions' | 'flow' | 'schema'>('statements');
  const [source, setSource] = useState('');
  const [copied, setCopied] = useState(false);
  const [flow, setFlow] = useState(lib.docs('flow')[0]?.id ?? '');
  const file = name.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  /* 2026-10-25 — jede Änderung an Bestehendem einzeln annehmen (und vorher korrigieren), Neues abwählen. */
  const review = useImportReview(lib);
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
        options={review.options}
        importLabel={t('cogitaData.json.saveAccepted')}
        onImport={async (doc, stage) => {
          if (!writes) throw new WorkspaceError(t('cogitaData.json.readOnly'));
          const plan = review.decide(doc);
          const gone = goneOf(plan);
          if (gone.length === 0) return applyImport(lib, plan, stage);
          stage(t('workLinked.lookingForWorks'));
          const follow = worksFollowing(works ?? await scriptoriaOf(lib, me?.ring ?? null), gone);
          if (follow.blocked.length > 0) throw new WorkspaceError(t('workLinked.nothingSaved', { reasons: follow.blocked.slice(0, 8).join(' · '), count: follow.blocked.length }));
          return applyImport(lib, plan, stage, follow.parts);
        }}
      />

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
