/**
 * EIN WERK AUF DEN EINEN WEG BRINGEN (2026-12-06) — der Probelauf von `planMigration` als Bericht: welche Texte ihrem
 * Knoten zugeordnet werden, welche doppelt stehen, welche Wörter zu Marken werden (und welche sich keinem Eintrag
 * zuordnen lassen), welche Knoten statt einer Sammelrolle ihre Funktion bekommen, welche Kopien verschwinden, welche
 * Zeilen der Notizen ein eigenes Feld bekommen, welche Regeln von selbst geprüft werden — und wie viele Wörter Prosa
 * das Werk danach zählt. Erst „Übernehmen" ändert etwas; doppelte Texte löschen ist ein eigener Schritt.
 */

import { useState } from 'react';

import { appLang, useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { ask, toast } from '../../ui/dialogs';
import { planMigration, proseWords, type MigrationPlan } from './workMigrate';
import type { WorkCtx } from './WorkView';

const SHOWN = 12;

export function MigratePanel({ ctx }: { ctx: WorkCtx }) {
  const t = useT();
  const [plan, setPlan] = useState<MigrationPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const { store, work } = ctx;
  const title = (id: string) => work.model.nodes.get(id)?.title || t('work.untitled');
  const run = () => {
    setDone(false);
    setPlan(planMigration(work.model, store, work.knowledge, work.model.lang !== '' ? work.model.lang : appLang()));
  };
  const apply = async () => {
    if (plan === null || plan.saves.length === 0) return;
    if (!(await ask({ title: t('workUi.migrate.applyAsk', { count: plan.saves.length }), confirm: t('workUi.migrate.apply') }))) return;
    setBusy(true);
    try {
      await store.saveAll(plan.saves);
      setDone(true);
      setPlan(null);
      toast(t('workUi.migrate.applied', { count: plan.saves.length }));
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('workUi.tree.saveFailed'), { kind: 'error' });
    } finally { setBusy(false); }
  };
  const dropDuplicates = async () => {
    if (plan === null || plan.duplicates.length === 0) return;
    if (!(await ask({ title: t('workUi.migrate.deleteAsk', { count: plan.duplicates.length }), list: plan.duplicates.map((d) => d.textTitle), confirm: t('common.delete'), danger: true }))) return;
    setBusy(true);
    try {
      await store.removeMany(plan.duplicates.map((d) => d.text));
      toast(t('workUi.migrate.deleted', { count: plan.duplicates.length }));
      run();
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('workUi.tree.saveFailed'), { kind: 'error' });
    } finally { setBusy(false); }
  };
  /* Ein doppelter Text, an dem noch ein Knoten hängt, wird erst nach dem Übernehmen gelöscht. */
  const linkedDuplicate = plan !== null && plan.duplicates.some((d) => [...work.model.nodes.values()].some((n) => n.text === d.text));
  const list = <X,>(items: readonly X[], line: (x: X) => string) => (
    <ul className="work-plain">
      {items.slice(0, SHOWN).map((x, i) => <li key={i}>{line(x)}</li>)}
      {items.length > SHOWN && <li className="lib-meta">{t('workUi.migrate.more', { count: items.length - SHOWN })}</li>}
    </ul>
  );
  const section = <X,>(key: string, items: readonly X[], line: (x: X) => string) => items.length === 0 ? null : (
    <div className="migrate-part">
      <h4 className="work-h4">{t(`workUi.migrate.part.${key}`, { count: items.length })}</h4>
      {list(items, line)}
    </div>
  );

  return (
    <section className="wk-form migrate-panel">
      <h2 className="wk-h2">{t('workUi.migrate.title')}</h2>
      <p className="wk-note">{t('workUi.migrate.lead')}</p>
      <div className="wk-actions">
        <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={run}>{t('workUi.migrate.dryRun')}</button>
      </div>
      {done && <p className="wk-note">{t('workUi.migrate.doneNote')}</p>}
      {plan !== null && (
        <div className="migrate-report">
          <p className="migrate-words">{t('workUi.migrate.words', { before: proseWords(work.model, store), after: proseWords(work.model, store, plan) })}</p>
          {plan.saves.length === 0 && plan.duplicates.length === 0 ? <p className="wk-note">{t('workUi.migrate.nothing')}</p> : null}
          {section('attach', plan.attach, (a) => t('workUi.migrate.attachLine', { text: a.textTitle, node: a.nodeTitle }))}
          {section('duplicates', plan.duplicates, (d) => t('workUi.migrate.duplicateLine', { text: d.textTitle, count: d.parts }))}
          {section('marks', plan.marks, (m) => t('workUi.migrate.markLine', { node: title(m.node), entry: m.label, role: t(`libraryKinds.markRoles.${m.role}`), from: m.from }))}
          {section('unresolved', plan.unresolved, (u) => t('workUi.migrate.unresolvedLine', { node: title(u.node), word: u.word, role: t(`libraryKinds.markRoles.${u.role}`) }))}
          {section('roles', plan.roles, (r) => t('workUi.migrate.roleLine', { node: title(r.node), from: r.from, to: t(`libraryKinds.nodeRoles.${r.to}`) }))}
          {section('filler', plan.filler, (f) => t('workUi.migrate.fillerLine', { node: title(f.node), fields: f.fields.map((k) => t(`libraryKinds.node.fields.${k}.label`)).join(', ') }))}
          {section('notes', plan.notes, (n) => t('workUi.migrate.noteLine', { node: title(n.node), field: t(`libraryKinds.node.fields.${n.field}.label`), value: n.value.slice(0, 80) }))}
          {section('rules', plan.rules, (r) => t('workUi.migrate.ruleLine', { rule: r.text.slice(0, 80), check: t(`libraryKinds.ruleChecks.${r.check}`), param: r.param }))}
          {linkedDuplicate && <p className="wk-note">{t('workUi.migrate.applyFirst')}</p>}
          {!ctx.readOnly && (
            <div className="wk-actions">
              <button type="button" className="wk-btn" disabled={busy || plan.saves.length === 0} onClick={() => void apply()}>{t('workUi.migrate.applyButton', { count: plan.saves.length })}</button>
              {plan.duplicates.length > 0 && <button type="button" className="wk-btn lib-btn-danger" disabled={busy || linkedDuplicate} onClick={() => void dropDuplicates()}>{t('workUi.migrate.deleteButton', { count: plan.duplicates.length })}</button>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
