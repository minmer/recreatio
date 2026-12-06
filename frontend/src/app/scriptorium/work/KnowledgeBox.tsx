/**
 * DIE BAZA WIEDZY EINES WERKS — EHRLICH (2026-12-06). Früher stand bei jedem Werk mit Vorlage und ohne Baza „sie konnte
 * nicht angelegt werden" — auch bei einem importierten Werk, für das nie jemand eine anlegen wollte. Jetzt:
 *
 *   - das Anlegen scheiterte wirklich (`knowledgeProblem` am Projekt): der Grund, und „Noch einmal";
 *   - das Werk hat keine Baza: ein ruhiges Angebot — anlegen (mit den Arten seiner Vorlage) oder eine vorhandene Baza
 *     des Bereichs verbinden;
 *   - alles gut: nichts.
 */

import { useState } from 'react';

import { useT } from '../../core/i18n';
import { str } from '../../library/libraryKinds';
import { createWorkBase } from './NewWork';
import { readyDoc, READY_KEYS, type ReadyKey } from './readyTemplates';
import { applyTemplate } from './workTemplate';
import { ownTemplate } from './workCreate';
import type { WorkCtx } from './WorkView';

/** Das Schema des Wissens aus der Vorlage des Werks (fertig oder eigen; sonst das eines Buches). */
export function workSchemaOf(ctx: Pick<WorkCtx, 'project' | 'store' | 'work'>, fallbackName: string): { schema: Record<string, unknown> | null; name: string } {
  const which = str(ctx.project.data, 'workTemplate');
  const lang = ctx.work.model.lang !== '' ? ctx.work.model.lang : 'pl';
  let doc = null;
  if (which.startsWith('own:')) {
    const entry = ctx.store.get(which.slice(4));
    const read = entry === undefined ? null : ownTemplate(entry);
    doc = read !== null && !('error' in read) ? read : null;
  }
  const key: ReadyKey = (READY_KEYS as readonly string[]).includes(which.replace(/^ready:/u, '')) ? which.replace(/^ready:/u, '') as ReadyKey : 'book';
  doc ??= readyDoc(key, lang);
  const applied = applyTemplate(doc, ctx.project.id, {}, null);
  return { schema: applied.knowledgeSchema, name: applied.knowledgeName.trim() || fallbackName };
}

export function KnowledgeBox({ ctx }: { ctx: WorkCtx }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState('');
  const problem = str(ctx.project.data, 'knowledgeProblem').trim();
  const has = ctx.work.model.bases.length > 0;
  if (ctx.readOnly || (has && problem === '')) return null;
  const others = (ctx.lens?.sourceList() ?? []).filter((s) => s.kind === 'knowledge');
  const title = ctx.store.title(ctx.project);

  const create = async () => {
    setBusy(true);
    try {
      const { schema, name } = workSchemaOf(ctx, t('workOverview.new.knowledgeName', { name: title }));
      const made = await createWorkBase(ctx.me, ctx.library, name, has ? null : schema, async (baseId) => { if (!has) ctx.setProject({ knowledge: [{ base: baseId }] }); });
      ctx.setProject({ knowledgeProblem: made.problems.join('; ') });
    } catch (e) {
      ctx.setProject({ knowledgeProblem: e instanceof Error ? e.message : String(e) });
    } finally { setBusy(false); }
  };
  const link = () => {
    if (pick === '') return;
    ctx.setProject({ knowledge: [{ base: pick }], knowledgeProblem: '' });
  };

  return (
    <section className={`knowledge-box${problem !== '' ? ' is-problem' : ''}`} aria-label={t('workReviewKb.title')}>
      {problem !== '' ? (
        <p>{t(has ? 'workReviewKb.partial' : 'workReviewKb.failed', { reason: problem })}</p>
      ) : (
        <p>{t('workReviewKb.none')}</p>
      )}
      <div className="wk-actions">
        {!has && <button type="button" className="wk-btn" disabled={busy} onClick={() => void create()}>{busy ? t('workReviewKb.creating') : problem !== '' ? t('workReviewKb.retry') : t('workReviewKb.create')}</button>}
        {has && problem !== '' && <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => ctx.setProject({ knowledgeProblem: '' })}>{t('workReviewKb.dismiss')}</button>}
        {!has && others.length > 0 && (
          <span className="knowledge-box-link">
            <select value={pick} aria-label={t('workReviewKb.useExisting')} onChange={(e) => setPick(e.target.value)}>
              <option value="">{t('workReviewKb.useExisting')}</option>
              {others.map((o) => <option key={o.store.libraryId} value={o.store.libraryId}>{o.name}</option>)}
            </select>
            <button type="button" className="wk-btn wk-btn-line" disabled={pick === ''} onClick={link}>{t('workReviewKb.link')}</button>
          </span>
        )}
      </div>
    </section>
  );
}
