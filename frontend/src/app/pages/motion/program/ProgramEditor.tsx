/**
 * 2026-12-22 — A PROGRAM ON ITS OWN (a question or a page without the workbench frame): the same `ProgramView`, with what the frame
 * would otherwise give — run/pause, a step, from the start, undo/redo (the object's own history), the goal lines with ✓/✗ ticking
 * after every change ("2 of 3 works"), the chosen line's moves (↑ ↓ ✕) and **Blocks**: the statements of the kit, inserted after the
 * chosen line. Everything is a tap; nothing has to be typed but numbers.
 *
 * On the bench the frame draws these itself (toolbox, task line, object header); this component never stands there.
 */

import { useEffect, useReducer, useRef, useState } from 'react';

import { useT } from '../../../core/i18n';
import { Icon, type IconName } from '../../../ui/icons';
import type { Address, BenchGroup, BenchView } from '../bench/benchTypes';
import type { ProgramBenchObject } from '../bench/objects/programObject';
import { goalCount } from './programRun';
import { ProgramView } from './ProgramView';
import './program.css';

const ICONS = new Set<string>(['edit', 'clock', 'pause', 'refresh', 'branch', 'minus', 'blocks', 'play', 'plus']);
const iconOf = (name: string): IconName => (ICONS.has(name) ? name : 'blocks') as IconName;

export function ProgramEditor({ object, groups = [], locked = false }: { object: ProgramBenchObject; groups?: readonly BenchGroup[]; locked?: boolean }) {
  const t = useT();
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  useEffect(() => object.subscribe(redraw), [object]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [blocks, setBlocks] = useState(false);
  /* Only one thing unfolds from below at a time (order §5): the goal lines or the blocks. */
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [size, setSize] = useState({ width: 320, height: 400 });
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = stage.current;
    if (el === null || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const state = object.state();
  const report = object.report();
  const play = object.playback();
  const goals = object.goals();
  const results = new Map((report?.goals ?? []).map((g) => [g.id, g]));
  const count = report === null ? null : goalCount(report);
  const exists = chosen !== null && state.lines.some((l) => l.id === chosen);
  const sel: Address[] = exists ? [{ object: object.id, at: { line: chosen! } }] : [];
  const view: BenchView = { groups, members: object.members(), only: null, found: [], zoom: 1, layers: [], ghost: null };
  const act = (run: 'start' | 'pause' | 'step' | 'reset') => object.perform({ run }, {});

  const tool = (name: string, label: string, onClick: () => void, disabled = false, pressed?: boolean) => (
    <button type="button" className="pg-tool" disabled={disabled} aria-pressed={pressed} aria-label={label} title={label} onClick={onClick}>
      <Icon name={name as IconName} /><span className="pg-tool-word">{label}</span>
    </button>
  );

  return (
    <div className="pg-editor" data-pg-editor="">
      <div className="pg-head" role="toolbar" aria-label={object.name}>
        <span className="pg-title">{object.name}</span>
        {play.playing ? tool('pause', t('program.pause'), () => act('pause')) : tool('play', t('program.run.start'), () => act('start'), report === null)}
        {tool('next', t('program.step'), () => act('step'), report === null)}
        {tool('refresh', t('program.reset'), () => act('reset'), report === null)}
        {tool('undo', t('program.undo'), () => { object.undo(); }, locked || !object.canUndo())}
        {tool('redo', t('program.redo'), () => { object.redo(); }, locked || !object.canRedo())}
      </div>
      <div ref={stage} className="pg-stage">
        <ProgramView object={object} view={view} hand={null} selected={sel} locked={locked} size={size}
          onApply={() => undefined} onSelect={(at) => setChosen(at === null ? null : String(at.at.line))} />
      </div>
      {goals.length > 0 && (
        <details className="pg-goals" open={goalsOpen} onToggle={(ev) => { const now = (ev.currentTarget as HTMLDetailsElement).open; setGoalsOpen(now); if (now) setBlocks(false); }} data-pg-goals={count === null ? '' : `${count.ok}/${count.of}`}>
          <summary>
            {count === null || object.pending() ? t('program.goals.measuring') : t('program.goals.count', { ok: count.ok, count: count.of })}
          </summary>
          <ul>
            {goals.map((g) => {
              const r = results.get(g.id);
              const state = object.pending() || r === undefined ? 'wait' : r.holds === true ? 'ok' : r.holds === false ? (r.close === true ? 'close' : 'no') : 'error';
              return (
                <li key={g.id} className={`pg-goal is-${state}`} data-pg-goal={g.id} data-pg-goal-state={state}>
                  <span className="pg-goal-mark" aria-hidden>{state === 'ok' ? '✓' : state === 'no' ? '✗' : state === 'close' ? '≈' : state === 'error' ? '!' : '…'}</span>
                  <span>{g.label || g.when}</span>
                  <span className="pg-sr">{t(`program.goals.${state}`)}</span>
                </li>
              );
            })}
          </ul>
        </details>
      )}
      {blocks && !locked && (
        <div className="pg-tray" role="group" aria-label={t('program.blocks')} data-pg-tray="">
          {object.stock().map((s) => (
            <button key={s.id} type="button" className="pg-block" data-pg-block={s.id}
              onClick={() => { object.perform({ insert: 'block', at: 'a' }, { block: s.id, a: sel }); setChosen(object.focus()); setBlocks(false); }}>
              <Icon name={iconOf(s.icon ?? 'blocks')} /><span>{s.label}</span>
            </button>
          ))}
        </div>
      )}
      <div className="pg-foot">
        {tool('blocks', t('program.blocks'), () => { setBlocks(!blocks); if (!blocks) setGoalsOpen(false); }, locked, blocks)}
        <span className="pg-hint">{exists ? t('program.insertAfter', { n: state.lines.findIndex((l) => l.id === chosen) + 1 }) : t('program.insertEnd')}</span>
        {exists && !locked && (
          <span className="pg-bar" role="toolbar" aria-label={t('program.line.tools')}>
          {tool('up', t('program.line.up'), () => { object.perform({ move: 'a', to: 'up' }, { a: sel, up: 'up' }); }, state.lines[0]?.id === chosen)}
          {tool('down', t('program.line.down'), () => { object.perform({ move: 'a', to: 'down' }, { a: sel, down: 'down' }); }, state.lines[state.lines.length - 1]?.id === chosen)}
          {tool('trash', t('program.line.remove'), () => { object.perform({ remove: 'a' }, { a: sel }); setChosen(null); })}
          {tool('x', t('program.line.unchoose'), () => setChosen(null))}
          </span>
        )}
      </div>
    </div>
  );
}
