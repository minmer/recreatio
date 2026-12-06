/**
 * ÄHNLICHE WÖRTER (2026-12-06) — die App verbindet nichts von selbst. Sieht ein Wort des Textes wie eine Form eines
 * Eintrags aus („anamnezie" → „anamneza"), fragt sie: „Ist das eine Form von …?" Ja → das Werk merkt sich das Wort
 * (`wordForms`, join yes) und es zählt ab jetzt als Gebrauch; nein → nie wieder gefragt (join no). Bis dahin zählt es
 * nicht. Getroffene Entscheidungen stehen eingeklappt darunter und lassen sich zurücknehmen.
 */

import { useState } from 'react';

import { useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { toast } from '../../ui/dialogs';
import { itemsOf } from '../../library/libraryKinds';
import { patchNode } from './workModel';
import { pathKeyOf, type WorkCtx } from './WorkView';

const SHOWN = 20;

export function SimilarWords({ ctx }: { ctx: WorkCtx }) {
  const t = useT();
  const { work, store } = ctx;
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  const similar = work.analysis.similar;
  const decided = work.model.wordForms;
  if (similar.length === 0 && decided.length === 0) return null;
  const report = work.report(pathKeyOf(ctx));
  const label = (id: string) => work.knowledge.get(id)?.label ?? t('work.check.someEntry');
  const place = (node: string) => {
    const pos = report?.register.posOf.get(node);
    const placed = pos === undefined ? undefined : report?.register.placed[pos];
    const name = work.model.nodes.get(node)?.title || t('work.untitled');
    return placed === undefined ? name : [placed.number, name].join(' ');
  };
  const decide = async (word: string, entry: string, join: boolean | null) => {
    const project = store.get(work.model.project.id) ?? work.model.project;
    const rest = itemsOf(project.data, 'wordForms').filter((w) => !(String(w.word ?? '').toLowerCase() === word && String(w.entry ?? '').replace(/^@/u, '') === entry));
    const next = join === null ? rest : [...rest, { word, entry, join: join ? 'yes' : 'no' }];
    setBusy(true);
    try {
      await store.save(patchNode(project, { wordForms: next }));
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('workUi.tree.saveFailed'), { kind: 'error' });
    } finally { setBusy(false); }
  };
  const shown = all ? similar : similar.slice(0, SHOWN);

  return (
    <section className="work-similar">
      {similar.length > 0 && (
        <>
          <h2 className="wk-h2">{t('workUi.similar.title')} <span className="lib-count">{similar.length}</span></h2>
          <p className="wk-note">{t('workUi.similar.lead')}</p>
          <ul className="work-findings">
            {shown.map((s) => (
              <li key={`${s.word}-${s.entity}`} className="work-finding is-info">
                <p className="work-finding-msg">{t('workUi.similar.ask', { word: s.word, entry: label(s.entity) })}</p>
                <p className="lib-meta">{t('workUi.similar.where', { count: s.places.length, places: [...new Set(s.places.map((p) => place(p.node)))].slice(0, 4).join(' · ') })}</p>
                {!ctx.readOnly && (
                  <p className="wk-actions">
                    <button type="button" className="wk-btn" disabled={busy} onClick={() => void decide(s.word, s.entity, true)}>{t('workUi.similar.join')}</button>
                    <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => void decide(s.word, s.entity, false)}>{t('workUi.similar.other')}</button>
                  </p>
                )}
              </li>
            ))}
          </ul>
          {!all && similar.length > SHOWN && <p><button type="button" className="wk-link-btn" onClick={() => setAll(true)}>{t('workUi.similar.more', { count: similar.length - SHOWN })}</button></p>}
        </>
      )}
      {decided.length > 0 && (
        <details className="wk-fold">
          <summary>{t('workUi.similar.decided', { count: decided.length })}</summary>
          <ul className="work-plain">
            {decided.map((w) => (
              <li key={`${w.word}-${w.entry}`}>
                {t(w.join ? 'workUi.similar.joinedLine' : 'workUi.similar.otherLine', { word: w.word, entry: label(w.entry) })}
                {!ctx.readOnly && <>{' '}<button type="button" className="wk-link-btn" disabled={busy} onClick={() => void decide(w.word, w.entry, null)}>{t('workUi.similar.undo')}</button></>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
