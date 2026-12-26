/**
 * 2026-12-24 (SCREEN §5) — THE TASK PANEL (state `tasks`): it covers the bench. Three views — List · Tree · Materials.
 *
 *   List       the brief on top, then every task with its state (done / can be done now / started "1 of 2" / locked); a tap unfolds ONE:
 *              what to do, the goal lines, what comes before and after, the result, and the buttons that apply (Show on the bench,
 *              Check, Answer the question, Start on an empty bench)
 *   Tree       a real layered layout: each task one layer below the deepest it needs, a line from every prerequisite
 *   Materials  the brief, the resources, the methods, the notebook, the deliverable — one opened at a time
 *
 * 2026-12-26 (night order, part 2 point 16) — a done task shows its LEVEL (small steps; in words when unfolded) and can be done again on an
 * empty bench, with what that gives now; every task done: the level of the laboratory on top.
 *
 * The last rows: "Leave the laboratory" and "Full screen". On a bench of one task of its own the first row leads back to the shared one.
 */

import { useSyncExternalStore } from 'react';

import { useT } from '../../../../core/i18n';
import { Icon } from '../../../../ui/icons';
import { LevelMark } from '../../../../ui/LevelMark';
import { canBrowserFull, toggleBrowserFull } from '../../../../ui/stage/stageStore';
import { KitIcon } from './bits';
import { taskLayers, tasksAfter, type PanelTask, type TaskPanelModel } from './taskModel';

export type TaskView = 'list' | 'tree' | 'materials';

export interface TaskPanelProps {
  readonly model: TaskPanelModel;
  readonly view: TaskView;
  readonly unfold: string | null;
  readonly material: string | null;
  readonly onView: (view: TaskView) => void;
  readonly onUnfold: (id: string | null) => void;
  readonly onMaterial: (id: string | null) => void;
}

const subscribeFull = (f: () => void) => { document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); };
const isFull = () => typeof document !== 'undefined' && document.fullscreenElement != null;

export function TaskPanel({ model, view, unfold, material, onView, onUnfold, onMaterial }: TaskPanelProps) {
  const t = useT();
  const full = useSyncExternalStore(subscribeFull, isFull, () => false);
  const views: readonly TaskView[] = model.materials.length > 0 || (model.brief ?? '') !== '' ? ['list', 'tree', 'materials'] : ['list', 'tree'];
  return (
    <section className="bn-tasks" aria-label={t('bench.tasks.title')} data-bn-tasks={view}>
      <div className="bn-tasks-head" role="tablist" aria-label={t('bench.tasks.view')}>
        {views.map((v) => (
          <button key={v} type="button" role="tab" className={`bn-tab${v === view ? ' is-on' : ''}`} aria-selected={v === view} onClick={() => onView(v)} data-bn-task-view={v}>
            {t(`bench.tasks.${v}`)}
          </button>
        ))}
      </div>
      <div className="bn-tasks-body">
        {model.own != null && (
          <button type="button" className="bn-task-row is-own" onClick={model.own.back} data-bn-shared="">
            <Icon name="prev" /><span className="bn-task-title">{t(model.own.workshop === true ? 'bench.again.toWorkshop' : 'bench.tasks.shared')}</span>
            <span className="bn-task-kind">{t(model.own.again === true ? 'bench.again.now' : 'bench.tasks.onOwn', { name: model.own.title })}</span>
          </button>
        )}
        {view === 'list' && <ListView model={model} unfold={unfold} onUnfold={onUnfold} />}
        {view === 'tree' && <TreeView model={model} onPick={(id) => { onView('list'); onUnfold(id); }} />}
        {view === 'materials' && <MaterialsView model={model} material={material} onMaterial={onMaterial} />}
        <div className="bn-task-last">
          {model.leave != null && (
            <button type="button" className="bn-task-row" onClick={model.leave} data-bn-leave="">
              <Icon name="prev" /><span className="bn-task-title">{t('bench.tasks.leave')}</span>
            </button>
          )}
          {canBrowserFull() && (
            <button type="button" className="bn-task-row" onClick={toggleBrowserFull} aria-pressed={full} data-bn-full="">
              <Icon name="fit" /><span className="bn-task-title">{full ? t('bench.tasks.window') : t('bench.tasks.full')}</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

function StateMark({ task }: { readonly task: PanelTask }) {
  const t = useT();
  if (task.state === 'done') {
    return (
      <span className="bn-task-state is-done"><Icon name="check" /><span className="bn-task-state-word">{t('bench.tasks.done')}</span>
        {task.level !== undefined && <LevelMark level={task.level} label={t(`bench.level.l${task.level}`)} />}
      </span>
    );
  }
  if (task.state === 'locked') return <span className="bn-task-state is-locked"><Icon name="lock" /><span className="bn-task-state-word">{t('bench.tasks.locked')}</span></span>;
  const p = task.progress;
  if (p != null && p.ok > 0) return <span className="bn-task-state is-started" data-bn-started={`${p.ok}/${p.all}`}>{t('bench.tasks.started', { ok: p.ok, all: p.all })}</span>;
  return <span className="bn-task-state is-open">{t('bench.tasks.canNow')}</span>;
}

function ListView({ model, unfold, onUnfold }: { readonly model: TaskPanelModel; readonly unfold: string | null; readonly onUnfold: (id: string | null) => void }) {
  const t = useT();
  const byId = new Map(model.tasks.map((x) => [x.id, x] as const));
  return (
    <>
      {(model.brief ?? '') !== '' && <p className="bn-brief" data-bn-brief="">{model.brief}</p>}
      {model.lab !== undefined && <p className="bn-task-lab" data-bn-lab={model.lab}>{t('bench.level.lab')} <LevelMark level={model.lab} label={t(`bench.level.l${model.lab}`)} shown /></p>}
      {model.tasks.length === 0 && <p className="bn-tray-empty">{t('bench.tasks.none')}</p>}
      <ol className="bn-task-rows">
        {model.tasks.map((x, i) => {
          const open = unfold === x.id;
          const before = (x.needs ?? []).map((id) => byId.get(id)).filter((y): y is PanelTask => y !== undefined);
          const after = tasksAfter(model.tasks, x.id).map((id) => byId.get(id)!);
          const a = x.actions ?? {};
          return (
            <li key={x.id} className={`bn-task is-${x.state}${open ? ' is-unfolded' : ''}`} data-bn-task={x.id} data-bn-task-state={x.state}>
              <button type="button" className="bn-task-row" aria-expanded={open} onClick={() => onUnfold(open ? null : x.id)}>
                <span className="bn-task-n">{i + 1}</span>
                <span className="bn-task-title">{x.title}</span>
                <StateMark task={x} />
              </button>
              {open && (
                <div className="bn-task-open" data-bn-task-open={x.id}>
                  {x.text !== '' && x.text !== x.title && <p className="bn-task-text">{x.text}</p>}
                  {x.more}
                  {x.state === 'locked' && x.why !== undefined && x.why !== '' && <p className="bn-task-why">{x.why}</p>}
                  {(x.goals ?? []).length > 0 && (
                    <ul className="bn-goals" aria-label={t('bench.tasks.goals')}>
                      {(x.goals ?? []).map((g) => {
                        const right = g.grey !== true && g.verdict === 'right';
                        const close = g.grey !== true && g.verdict === 'close';
                        const note = right || x.state === 'done' || g.stray === undefined ? undefined : t(`benchVerdict.stray.${g.stray}`);
                        return (
                          <li key={g.id} className={`bn-goal${right ? ' is-right' : close ? ' is-close' : ''}${g.grey === true && note === undefined ? ' is-grey' : ''}`} data-bn-goal={g.id} data-bn-verdict={g.verdict ?? ''}>
                            <span className="bn-goal-mark"><Icon name={right ? 'check' : close || note !== undefined ? 'dots' : 'circle'} /></span>
                            <span>{g.label}{g.bonus === true && <span className="bn-plus">{t('bench.tasks.bonus')}</span>}
                              {note !== undefined && <span className="bn-goal-note" data-bn-goal-note="">{note}</span>}</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {before.length > 0 && <p className="bn-task-near"><span className="bn-task-near-label">{t('bench.tasks.before')}</span> {before.map((y) => y.title).join(' · ')}</p>}
                  {after.length > 0 && <p className="bn-task-near"><span className="bn-task-near-label">{t('bench.tasks.after')}</span> {after.map((y) => y.title).join(' · ')}</p>}
                  {x.state === 'done' && (x.result ?? '') !== '' && <p className="bn-task-near"><span className="bn-task-near-label">{t('bench.tasks.result')}</span> {x.result}</p>}
                  {x.state === 'done' && x.level !== undefined && (
                    <p className="bn-task-level" data-bn-task-level={x.level}>{t('bench.again.reached')} <LevelMark level={x.level} label={t(`bench.level.l${x.level}`)} shown /></p>
                  )}
                  {a.again !== undefined && (x.again ?? '') !== '' && <p className="bn-task-near" data-bn-again-says="">{x.again} {t('bench.again.mistake')}</p>}
                  {(a.again !== undefined || a.show !== undefined || a.check !== undefined || a.answer !== undefined || a.empty !== undefined || a.help !== undefined) && (
                    <div className="bn-task-acts">
                      {a.show !== undefined && <button type="button" className="bn-act is-main" onClick={a.show} data-bn-task-show={x.id}><Icon name="eye" />{t('bench.tasks.show')}</button>}
                      {a.answer !== undefined && <button type="button" className="bn-act is-main" onClick={a.answer} data-bn-task-answer={x.id}><Icon name="compose" />{t('bench.tasks.answer')}</button>}
                      {a.check !== undefined && <button type="button" className="bn-act" onClick={a.check} data-bn-task-check={x.id}><Icon name="check" />{t('bench.tasks.check')}</button>}
                      {a.help !== undefined && <button type="button" className="bn-act" onClick={a.help} data-bn-task-help={x.id}><Icon name="info" />{t('bench.help')}</button>}
                      {a.again !== undefined && <button type="button" className="bn-act" onClick={a.again} data-bn-task-again={x.id}><Icon name="refresh" />{t('bench.again.go')}</button>}
                      {a.empty !== undefined && <button type="button" className="bn-act" onClick={a.empty} data-bn-task-empty={x.id}><Icon name="file" />{t('bench.tasks.empty')}</button>}
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}

/* the tree, drawn in units of the layout: a node 1 wide, 0.5 between, layers 1 apart */
const NODE_W = 168;
const NODE_H = 44;
const GAP_X = 16;
const GAP_Y = 36;

function TreeView({ model, onPick }: { readonly model: TaskPanelModel; readonly onPick: (id: string) => void }) {
  const lay = taskLayers(model.tasks);
  const byId = new Map(model.tasks.map((x) => [x.id, x] as const));
  const counts = new Map<number, number>();
  for (const n of lay.nodes) counts.set(n.layer, Math.max(counts.get(n.layer) ?? 0, n.at + 1));
  const width = lay.widest * (NODE_W + GAP_X) - GAP_X;
  const height = lay.layers * (NODE_H + GAP_Y) - GAP_Y;
  const pos = new Map(lay.nodes.map((n) => {
    const row = counts.get(n.layer) ?? 1;
    const rowW = row * (NODE_W + GAP_X) - GAP_X;
    return [n.id, { x: (width - rowW) / 2 + n.at * (NODE_W + GAP_X), y: n.layer * (NODE_H + GAP_Y) }] as const;
  }));
  return (
    <div className="bn-tree" data-bn-tree={lay.layers}>
      <svg className="bn-tree-svg" viewBox={`0 0 ${Math.max(1, width)} ${Math.max(1, height)}`} width={Math.max(1, width)} height={Math.max(1, height)} role="img" aria-hidden="true">
        {lay.edges.map((e) => {
          const a = pos.get(e.from)!;
          const b = pos.get(e.to)!;
          const x1 = a.x + NODE_W / 2; const y1 = a.y + NODE_H; const x2 = b.x + NODE_W / 2; const y2 = b.y;
          const my = (y1 + y2) / 2;
          return <path key={`${e.from}>${e.to}`} className={`bn-tree-edge${byId.get(e.from)?.state === 'done' ? ' is-done' : ''}`} d={`M ${x1} ${y1} C ${x1} ${my} ${x2} ${my} ${x2} ${y2}`} data-bn-edge={`${e.from}>${e.to}`} />;
        })}
      </svg>
      <div className="bn-tree-nodes" ref={(el) => { el?.style.setProperty('--bn-tree-w', `${Math.max(1, width)}px`); el?.style.setProperty('--bn-tree-h', `${Math.max(1, height)}px`); }}>
        {model.tasks.map((x) => {
          const p = pos.get(x.id)!;
          return (
            <button key={x.id} type="button" className={`bn-tree-node is-${x.state}`} onClick={() => onPick(x.id)} data-bn-tree-node={x.id}
              ref={(el) => { el?.style.setProperty('--bn-x', `${p.x}px`); el?.style.setProperty('--bn-y', `${p.y}px`); }}>
              <span className="bn-tree-glyph"><Icon name={x.state === 'done' ? 'check' : x.state === 'locked' ? 'lock' : 'circle'} /></span>
              <span className="bn-tree-word">{x.title}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function MaterialsView({ model, material, onMaterial }: { readonly model: TaskPanelModel; readonly material: string | null; readonly onMaterial: (id: string | null) => void }) {
  const t = useT();
  const open = material === null ? null : model.materials.find((m) => m.id === material) ?? null;
  if (open !== null) {
    return (
      <div className="bn-material" data-bn-material={open.id}>
        <button type="button" className="bn-task-row" onClick={() => onMaterial(null)} data-bn-material-back="">
          <Icon name="prev" /><span className="bn-task-title">{t('bench.tasks.materialBack')}</span>
        </button>
        <div className="bn-material-body">{open.render()}</div>
      </div>
    );
  }
  return (
    <>
      {(model.brief ?? '') !== '' && <p className="bn-brief">{model.brief}</p>}
      <ul className="bn-task-rows">
        {model.materials.map((m) => (
          <li key={m.id}>
            <button type="button" className="bn-task-row" onClick={() => onMaterial(m.id)} data-bn-material-open={m.id}>
              <KitIcon name={m.icon} /><span className="bn-task-title">{m.label}</span><Icon name="next" />
            </button>
          </li>
        ))}
      </ul>
      {model.materials.length === 0 && <p className="bn-tray-empty">{t('bench.tasks.nothing')}</p>}
    </>
  );
}
