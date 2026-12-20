/**
 * 2026-12-21 (A1, A5, A6) — A LAB TASK OF A WORKSHEET ON ONE SCREEN. A task whose question is a lab scene (`benchTask`: one builds
 * or connects, or a goal is watched) runs on the workbench (`pages/motion/scene/SceneBench.tsx`): the scene in the middle, the box
 * of parts beside it, the goal line by line and THE NOTEBOOK on the right — the live value of every finding of the task that
 * `take`s something of the scene, with „Save" (it only marks: what is stored is decided when the answer is checked) — and under the
 * scene THE STEPS of the task as a strip of cards: its texts, slides, questions, conclusion, its methods and materials; the current
 * one is highlighted, a card opens in place (a demo graphic with its own steps too). The worksheet's tabs stay for the overview.
 */

import { lazy, Suspense, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { later } from '../../../ui/later';
import { Loading } from '../../../ui/Loading';
import { toNum, type Expr } from '../../../pages/motion/expr';
import type { BenchLive } from '../../../pages/motion/scene/benchContext';
import { quantityText, sigText } from '../../../pages/motion/scene/numbers';
import { benchMemory, benchTask } from '../../InteractiveAnswer';
import type { InteractiveSpec } from '../../interactive';
import { useCtx } from '../../ui';
import type { ContentItem, Method, Resource } from '../../workspace/workspace';
import type { PlannedItem, WsTaskPlan } from '../../workspace/workspacePlan';
import { verifiedValue, withFindings } from '../../workspace/workspaceState';
import { entityOf, MarkChip, SlidesView, ValueText } from './bits';
import { PictureView, WsMarkup } from './LabBits';
import { MethodCard, methodIcon } from './MethodsTab';
import { ResourceCard } from './ResourcesTab';
import type { ItemLog, RunView } from './taskRunModel';
import type { RunCtx } from './TaskRun';

const Bench = later(() => import('../../../pages/motion/scene/SceneBench').then((m) => m.SceneBench));
const FlowItem = lazy(() => import('./FlowItem'));

/** Does this run stand on a workbench? One of its questions is a lab scene. */
export const labItems = (items: readonly PlannedItem[]): boolean =>
  items.some((c) => c.kind === 'question' && c.card != null && c.card.answer.form === 'interactive' && benchTask(c.card.answer as InteractiveSpec));

/** The first words of a text, without its marks (a card of the strip). */
const shortText = (text: string): string => {
  const line = text.replace(/\$[^$]*\$/g, '…').replace(/[*_#>`[\]|]/g, '').replace(/\([^)]*\)/g, '').split('\n').map((l) => l.trim()).find((l) => l !== '') ?? '';
  return line.length > 42 ? `${line.slice(0, 40).trimEnd()}…` : line;
};

type Step =
  | { readonly key: string; readonly kind: 'item'; readonly item: PlannedItem; readonly state: 'seen' | 'now' | 'later' | 'done'; readonly log?: ItemLog }
  | { readonly key: string; readonly kind: 'method'; readonly method: Method }
  | { readonly key: string; readonly kind: 'use'; readonly resource: Resource };

/** THE STEPS under the scene. */
function StepStrip({ ctx, task, items, view, nameOf }: { ctx: RunCtx; task: WsTaskPlan; items: readonly PlannedItem[]; view: RunView; nameOf: (item: PlannedItem) => string }) {
  const t = useT();
  const { lib } = useCtx();
  const ws = ctx.whole.ws;
  const w = task.task!;
  const steps = useMemo((): Step[] => {
    const shown = new Map(view.entries.map((e) => [e.item.key, e]));
    const own = items.filter((c) => !(c.kind === 'text' && c.role === 'feedback')).map((item): Step => {
      const e = shown.get(item.key);
      const state = e === undefined ? 'later' : e.state === 'current' || e.state === 'held' ? 'now' : e.state === 'answered' ? 'done' : 'seen';
      return { key: item.key, kind: 'item', item, state, ...(e?.log === undefined ? {} : { log: e.log }) };
    });
    const methods = w.methods.map((m) => ws.methods.find((x) => x.id === m)).filter((m) => m !== undefined).map((m): Step => ({ key: `m:${m.id}`, kind: 'method', method: m }));
    const uses = w.uses.map((u) => ws.resources.find((r) => r.id === u.trim())).filter((r) => r !== undefined).map((r): Step => ({ key: `r:${r.id}`, kind: 'use', resource: r }));
    return [...own, ...methods, ...uses];
  }, [items, view, w, ws]);
  /* At first the last text before the open question is open (what to do); a text that comes after an answer opens by itself. */
  const lastText = (): string | null => [...view.entries].reverse().find((e) => e.item.kind === 'text' && e.item.role !== 'feedback')?.item.key ?? null;
  const [open, setOpen] = useState<string | null>(lastText);
  const seenCount = useRef(view.entries.length);
  useEffect(() => {
    if (view.entries.length > seenCount.current) {
      const fresh = view.entries.slice(seenCount.current).find((e) => e.item.kind === 'text' && e.item.role !== 'feedback');
      if (fresh !== undefined) setOpen(fresh.item.key);
    }
    seenCount.current = view.entries.length;
  }, [view.entries]);

  const label = (s: Step): string => {
    if (s.kind === 'method') return s.method.name;
    if (s.kind === 'use') return s.resource.name;
    const c = s.item;
    if (c.kind === 'text') return c.role === 'conclusion' ? t('cogitaWorkspace.run.conclusion') : shortText(c.text) || t('cogitaWorkspace.bench.picture');
    if (c.kind === 'slide') { const e = entityOf(lib, c.slides[0] ?? ''); return e === undefined ? t('cogitaWorkspace.bench.slides', { count: c.slides.length }) : lib.label(e); }
    if (c.kind === 'resource') return ws.resources.find((r) => r.id === c.resource)?.name ?? c.resource;
    if (c.kind === 'flow') return t('cogitaWorkspace.bench.flow');
    return nameOf(c);
  };
  const icon = (s: Step) => {
    if (s.kind === 'method') return methodIcon(s.method);
    if (s.kind === 'use') return 'archive' as const;
    const k = s.item.kind;
    return k === 'question' ? 'form' as const : k === 'slide' ? 'image' as const : k === 'resource' ? 'archive' as const : k === 'flow' ? 'flow' as const : 'file' as const;
  };
  const body = (s: Step): ReactNode => {
    if (s.kind === 'method') return <MethodCard method={s.method} plan={ctx.whole} cards={ctx.cards} learner={ctx.mode === 'learn' ? ctx.learner : null} onOpenTask={ctx.openTask} />;
    if (s.kind === 'use') return <ResourceCard resource={s.resource} avail={undefined} plan={ctx.whole} done={ctx.state.done} open onOpen={ctx.openTask} />;
    const c = s.item as ContentItem;
    if (c.kind === 'text') {
      return (
        <div className={c.role === 'conclusion' ? 'wsp-conclusion' : 'wsp-text'}>
          {c.image !== undefined && <PictureView picture={c.image} />}
          {c.text !== '' && <WsMarkup text={withFindings(c.text, ctx.whole, ctx.state, '…')} ws={ws} />}
        </div>
      );
    }
    if (c.kind === 'slide') return <SlidesView slides={c.slides} />;
    if (c.kind === 'resource') {
      const r = ws.resources.find((x) => x.id === c.resource);
      return r === undefined ? <p className="cg-muted">{t('cogitaWorkspace.missing', { ref: c.resource })}</p> : <ResourceCard resource={r} avail={undefined} plan={ctx.whole} done={ctx.state.done} open onOpen={ctx.openTask} />;
    }
    if (c.kind === 'flow') return <Suspense fallback={<Loading />}><FlowItem flowRef={c.flow} owner={ws.id} cards={ctx.cards} learner={ctx.mode === 'learn' ? ctx.learner : null} /></Suspense>;
    return null;
  };
  const tap = (s: Step) => {
    /* a question: to it (the open one stands above, an answered one shows its mark) */
    if (s.kind === 'item' && s.item.kind === 'question') {
      document.querySelector(`[data-wsp-question="${CSS.escape(s.key)}"], [data-wsp-answered="${CSS.escape(s.key)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    setOpen((was) => (was === s.key ? null : s.key));
  };
  const opened = steps.find((s) => s.key === open && !(s.kind === 'item' && (s.state === 'later' || s.item.kind === 'question')));
  if (steps.length === 0) return null;
  return (
    <nav className="wsp-steps" aria-label={t('cogitaWorkspace.bench.steps')} data-wsp-steps={steps.length}>
      <ol className="wsp-steps-row">
        {steps.map((s) => {
          const later = s.kind === 'item' && s.state === 'later';
          const now = s.kind === 'item' && s.state === 'now';
          const isQ = s.kind === 'item' && s.item.kind === 'question';
          return (
            <li key={s.key}>
              <button type="button" className={`wsp-step is-${s.kind === 'item' ? s.state : s.kind}${open === s.key ? ' is-open' : ''}`} disabled={later}
                aria-current={now ? 'step' : undefined} aria-expanded={isQ || later ? undefined : open === s.key} onClick={() => tap(s)} data-wsp-step={s.key}>
                <Icon name={icon(s)} />
                <span className="wsp-step-name">{label(s)}</span>
                {s.kind === 'item' && s.log !== undefined && s.state === 'done' && <MarkChip mark={s.log.last} />}
              </button>
            </li>
          );
        })}
      </ol>
      {opened !== undefined && (
        <section className="wsp-step-open" data-wsp-step-open={opened.key} aria-label={label(opened)}>
          <header className="wsp-step-open-head">
            <strong>{label(opened)}</strong>
            <button type="button" className="sc-insp-close" aria-label={t('common.close')} onClick={() => setOpen(null)}>×</button>
          </header>
          {body(opened)}
        </section>
      )}
    </nav>
  );
}

/** THE NOTEBOOK beside the scene: what the findings of this task take from it, live; „Save" marks a value. */
function LabNotebook({ ctx, task, live }: { ctx: RunCtx; task: WsTaskPlan; live: BenchLive | null }) {
  const t = useT();
  const [, force] = useReducer((n: number) => n + 1, 0);
  const [saved, setSaved] = useState<Readonly<Record<string, string>>>({});
  const findings = useMemo(() => ctx.whole.ws.findings.filter((f) => f.task === task.id), [ctx.whole.ws, task.id]);
  /* the takes compiled on the running scene (the words that look back follow it from here on) */
  const takes = useMemo(() => {
    const m = new Map<string, Expr | null>();
    if (live !== null) for (const f of findings) if (f.take !== undefined) m.set(f.id, live.program.compile(f.take, `finding.${f.id}.take`, [], true));
    return m;
  }, [live, findings]);
  useEffect(() => {
    if (live === null) return undefined;
    let last = 0;
    let timer = 0;
    const hear = () => {
      const now = performance.now();
      if (now - last >= 250) { last = now; force(); return; }
      if (timer === 0) timer = window.setTimeout(() => { timer = 0; last = performance.now(); force(); }, 250);
    };
    const set = live.listeners.current;
    set.add(hear);
    return () => { set.delete(hear); if (timer !== 0) window.clearTimeout(timer); };
  }, [live]);
  if (findings.length === 0) return <p className="cg-muted wsp-bench-empty">{t('cogitaWorkspace.bench.noFindings')}</p>;
  const valueOf = (id: string, unit: string | undefined): string | null => {
    const e = takes.get(id);
    if (e === undefined || e === null || live === null) return null;
    const v = e.run(live.program.env);
    if (typeof v === 'string') return v.trim() === '' ? null : v;
    const n = toNum(v);
    if (!Number.isFinite(n)) return null;
    return unit === undefined || unit === '' ? sigText(n) : quantityText(n, unit);
  };
  return (
    <div className="wsp-bench-note" data-wsp-bench-note={findings.length}>
      <h4>{t('cogitaWorkspace.bench.notebook')}</h4>
      <ul>
        {findings.map((f) => {
          const now = f.take === undefined ? null : valueOf(f.id, f.unit);
          const kept = verifiedValue(ctx.whole, ctx.state, f.id);
          const mine = saved[f.id];
          return (
            <li key={f.id} className="wsp-bench-finding" data-wsp-bench-finding={f.id}>
              <span className="wsp-bench-finding-name">{f.name}</span>
              {f.take !== undefined ? (
                <>
                  <output className="wsp-bench-live" data-wsp-bench-live="">{now ?? '–'}</output>
                  <button type="button" className="wk-btn wk-btn-line wsp-bench-save" disabled={now === null} onClick={() => now !== null && setSaved((was) => ({ ...was, [f.id]: now }))}
                    data-wsp-bench-save={f.id}>
                    {t(mine === undefined ? 'cogitaWorkspace.bench.save' : 'cogitaWorkspace.bench.saveAgain')}
                  </button>
                  {mine !== undefined && <span className="wsp-bench-saved" role="status" data-wsp-bench-saved="">{t('cogitaWorkspace.bench.saved', { value: mine })}</span>}
                </>
              ) : kept === null ? <span className="cg-muted">{t('cogitaWorkspace.notebook.pending')}</span> : <ValueText value={kept.value} />}
            </li>
          );
        })}
      </ul>
      {findings.some((f) => f.take !== undefined) && <p className="cg-muted wsp-bench-hint">{t('cogitaWorkspace.bench.saveHint')}</p>}
    </div>
  );
}

/** The run of a lab task on the workbench: the question in the middle, the steps under it, goal and notebook beside it. */
export function LabBench({ ctx, task, items, view, nameOf, children }: {
  ctx: RunCtx; task: WsTaskPlan; items: readonly PlannedItem[]; view: RunView; nameOf: (item: PlannedItem) => string; children: ReactNode;
}) {
  const { who, seat } = useCtx();
  const memory = benchMemory(who?.accountId ?? seat ?? '', `${ctx.whole.ws.id}|${task.id}`);
  return (
    <Bench memory={memory} notebook={(live) => <LabNotebook ctx={ctx} task={task} live={live} />} title={task.task?.title ?? ''} scope={ctx.whole.ws.ref ?? ctx.whole.ws.id} fresh={task.task?.fresh === true}
      under={<StepStrip ctx={ctx} task={task} items={items} view={view} nameOf={nameOf} />}>
      {children}
    </Bench>
  );
}
