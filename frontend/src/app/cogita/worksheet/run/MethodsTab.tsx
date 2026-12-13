/**
 * 2026-12-13 — DIE METHODEN (documentation/cogita-workspaces/DESIGN.md §2 „Methods"): wie man vorgeht — eine Erklärung, die Türme
 * und Gruppen der Welt, in denen das Wissen dazu steht, Folien, Abläufe zum Üben und Stellen in der Bibliothek. Immer offen.
 */

import { lazy, Suspense } from 'react';
import { useT } from '../../../core/i18n';
import { Loading } from '../../../ui/Loading';
import type { Card } from '../../cardBasics';
import type { Learner } from '../../learn';
import { Markup, useCtx } from '../../ui';
import type { Method } from '../../workspace/workspace';
import type { WorkspacePlan } from '../../workspace/workspacePlan';
import { entityOf, PassageView, SlidesView, taskName } from './bits';
import { Fold, useFolds } from './Fold';

const FlowItem = lazy(() => import('./FlowItem'));

function MethodCard({ method, plan, cards, learner, onOpenTask }: { method: Method; plan: WorkspacePlan; cards: readonly Card[]; learner: Learner | null; onOpenTask: (task: string) => void }) {
  const t = useT();
  const { lib, href } = useCtx();
  const m = method;
  const usedBy = plan.ws.phases.flatMap((p) => p.tasks).filter((k) => k.methods.includes(m.id));
  return (
    <div className="wsp-method" data-wsp-method={m.id}>
      {m.text !== undefined && <Markup text={m.text} />}
      {m.towers.length > 0 && (
        <div className="wsp-method-links" data-wsp-method-towers={m.towers.length}>
          <span className="cg-muted">{t('cogitaWorkspace.methods.towers')}</span>
          {m.towers.map((ref) => {
            const e = entityOf(lib, ref);
            if (e === undefined) return <span key={ref} className="wsp-chip">{ref}</span>;
            return href('wpisy') === '#'
              ? <span key={ref} className="wsp-chip is-tower">{lib.label(e)}</span>
              : <a key={ref} className="wsp-chip is-tower" href={href('wpisy', e.id)} data-wsp-tower={e.id}>{lib.label(e)}</a>;
          })}
        </div>
      )}
      {m.groups.length > 0 && (
        <div className="wsp-method-links" data-wsp-method-groups={m.groups.length}>
          <span className="cg-muted">{t('cogitaWorkspace.methods.groups')}</span>
          {m.groups.map((g) => <span key={g} className="wsp-chip">{g}</span>)}
        </div>
      )}
      {m.slides.length > 0 && (
        <details className="wsp-method-more"><summary>{t('cogitaWorkspace.methods.slides', { count: m.slides.length })}</summary><SlidesView slides={m.slides} /></details>
      )}
      {m.flows.map((f) => <Suspense key={f} fallback={<Loading />}><FlowItem flowRef={f} owner={plan.ws.id} cards={cards} learner={learner} /></Suspense>)}
      {m.sources.length > 0 && (
        <details className="wsp-method-more"><summary>{t('cogitaWorkspace.methods.sources', { count: m.sources.length })}</summary>{m.sources.map((p, i) => <PassageView key={`${p.work}:${i}`} passage={p} />)}</details>
      )}
      {usedBy.length > 0 && (
        <p className="wsp-method-used">
          <span className="cg-muted">{t('cogitaWorkspace.methods.usedBy')}</span>
          {usedBy.map((k) => <button key={k.id} type="button" className="wk-link-btn" onClick={() => onOpenTask(k.id)}>{taskName(t, plan, k.id)}</button>)}
        </p>
      )}
    </div>
  );
}

export function MethodsTab({ plan, cards, learner, onOpenTask }: { plan: WorkspacePlan; cards: readonly Card[]; learner: Learner | null; onOpenTask: (task: string) => void }) {
  const t = useT();
  /* 2026-12-13 (U) — je Methode eine Klappe (das erste Mal die erste offen). */
  const folds = useFolds('metody', plan.ws.methods.map((m) => `method:${m.id}`));
  return (
    <section className="wsp-pane" data-wsp-pane="metody" data-wsp-methods={plan.ws.methods.length}>
      <h3 className="wsp-pane-title">{t('cogitaWorkspace.tabs.metody')}</h3>
      {plan.ws.methods.map((m) => (
        <Fold key={m.id} folds={folds} id={`method:${m.id}`} className="wsp-method-fold" summary={<span className="wsp-fold-name">{m.name}</span>}>
          <MethodCard method={m} plan={plan} cards={cards} learner={learner} onOpenTask={onOpenTask} />
        </Fold>
      ))}
    </section>
  );
}
