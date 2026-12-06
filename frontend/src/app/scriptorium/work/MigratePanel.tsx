/**
 * EIN WERK AUF DEN EINEN WEG BRINGEN (2026-12-06) — der Probelauf von `planMigration` als Bericht: welche Texte ihrem
 * Knoten zugeordnet werden, welche doppelt stehen, welche Wörter zu Marken werden (und welche sich keinem Eintrag
 * zuordnen lassen), welche Knoten statt einer Sammelrolle ihre Funktion bekommen, welche Kopien verschwinden, welche
 * Zeilen der Notizen ein eigenes Feld bekommen, welche Regeln von selbst geprüft werden — und wie viele Wörter Prosa
 * das Werk danach zählt. Erst „Übernehmen" ändert etwas — und löscht in derselben Transaktion die doppelten Texte, auf die
 * danach nichts mehr zeigt (Entscheidung des Besitzers, 2026-12-06); die Frage davor nennt sie einzeln.
 */

import { useState } from 'react';

import { appLang, useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { ask, toast } from '../../ui/dialogs';
import { joinKey, planMigration, proseWords, type MigrationPlan } from './workMigrate';
import type { WorkCtx } from './WorkView';

const SHOWN = 12;

export function MigratePanel({ ctx }: { ctx: WorkCtx }) {
  const t = useT();
  const [plan, setPlan] = useState<MigrationPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const { store, work } = ctx;
  const title = (id: string) => work.model.nodes.get(id)?.title || t('work.untitled');
  /* 2026-12-06 — ähnliche Wörter werden nur mit dem Häkchen des Autors zu Marken. */
  const [joins, setJoins] = useState<ReadonlySet<string>>(new Set());
  const plan_ = (chosen: ReadonlySet<string>) => planMigration(work.model, store, work.knowledge, work.model.lang !== '' ? work.model.lang : appLang(), chosen);
  const run = () => {
    setDone(false);
    setJoins(new Set());
    setPlan(plan_(new Set()));
  };
  const toggleJoin = (key: string) => {
    const next = new Set(joins);
    if (next.has(key)) next.delete(key); else next.add(key);
    setJoins(next);
    setPlan(plan_(next));
  };
  const apply = async () => {
    if (plan === null || (plan.saves.length === 0 && plan.remove.length === 0)) return;
    const titles = plan.duplicates.filter((d) => plan.remove.includes(d.text)).map((d) => d.textTitle || t('work.untitled'));
    const asked = await ask({
      title: t('workUi.migrate.applyAsk', { count: plan.saves.length }),
      body: plan.remove.length > 0 ? t('workUi.migrate.deleteWith', { count: plan.remove.length }) : undefined,
      list: plan.remove.length > 0 ? titles : undefined,
      confirm: t('workUi.migrate.apply'),
      danger: plan.remove.length > 0,
    });
    if (!asked) return;
    setBusy(true);
    try {
      await store.saveAll(plan.saves, undefined, plan.remove);
      setDone(true);
      setPlan(null);
      toast(plan.remove.length > 0
        ? `${t('workUi.migrate.applied', { count: plan.saves.length })} ${t('workUi.migrate.deleted', { count: plan.remove.length })}`
        : t('workUi.migrate.applied', { count: plan.saves.length }));
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('workUi.tree.saveFailed'), { kind: 'error' });
    } finally { setBusy(false); }
  };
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
          {plan.saves.length === 0 && plan.duplicates.length === 0 && plan.similar.length === 0 ? <p className="wk-note">{t('workUi.migrate.nothing')}</p> : null}
          {section('attach', plan.attach, (a) => t('workUi.migrate.attachLine', { text: a.textTitle, node: a.nodeTitle }))}
          {section('duplicates', plan.duplicates, (d) => t(plan.remove.includes(d.text) ? 'workUi.migrate.duplicateLine' : 'workUi.migrate.duplicateKeptLine', { text: d.textTitle, count: d.parts }))}
          {section('marks', plan.marks, (m) => t('workUi.migrate.markLine', { node: title(m.node), entry: m.label, role: t(`libraryKinds.markRoles.${m.role}`), from: m.from }))}
          {plan.similar.length > 0 && (
            <div className="migrate-part">
              <h4 className="work-h4">{t('workUi.migrate.part.similar', { count: plan.similar.length })}</h4>
              <p className="wk-note">{t('workUi.migrate.similarLead')}</p>
              <ul className="work-plain">
                {plan.similar.map((s, i) => (
                  <li key={i}>
                    <label className="wk-check">
                      <input type="checkbox" disabled={busy || ctx.readOnly} checked={joins.has(joinKey(s.word, s.entity))} onChange={() => toggleJoin(joinKey(s.word, s.entity))} />
                      {' '}{t('workUi.migrate.similarLine', { node: title(s.node), word: s.word, entry: s.label, role: t(`libraryKinds.markRoles.${s.role}`) })}
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {section('unresolved', plan.unresolved, (u) => t('workUi.migrate.unresolvedLine', { node: title(u.node), word: u.word, role: t(`libraryKinds.markRoles.${u.role}`) }))}
          {section('roles', plan.roles, (r) => t('workUi.migrate.roleLine', { node: title(r.node), from: r.from, to: t(`libraryKinds.nodeRoles.${r.to}`) }))}
          {section('filler', plan.filler, (f) => t('workUi.migrate.fillerLine', { node: title(f.node), fields: f.fields.map((k) => t(`libraryKinds.node.fields.${k}.label`)).join(', ') }))}
          {section('notes', plan.notes, (n) => t('workUi.migrate.noteLine', { node: title(n.node), field: t(`libraryKinds.node.fields.${n.field}.label`), value: n.value.slice(0, 80) }))}
          {section('rules', plan.rules, (r) => t('workUi.migrate.ruleLine', { rule: r.text.slice(0, 80), check: t(`libraryKinds.ruleChecks.${r.check}`), param: r.param }))}
          {!ctx.readOnly && (
            <div className="wk-actions">
              <button type="button" className="wk-btn" disabled={busy || (plan.saves.length === 0 && plan.remove.length === 0)} onClick={() => void apply()}>{t('workUi.migrate.applyButton', { count: plan.saves.length })}</button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
