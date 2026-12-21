/**
 * 2026-12-21 — THE THUMB BAR of the workbench: one row of the handgrips every lab shares — undo and redo, the mode (move or
 * connect; place while a tile of the box is held), run/pause (a kit with time), fit, the click on/off and „Check". On a wide screen
 * above the object. On a phone (`compact`) it stands under the object, under the thumb, and holds only what fits one row of 44 px
 * targets — undo, redo, one mode chip, run/pause, fit; „Check" stands in the sheet's peek (always in sight), the rest (the task
 * from the start, the clock and its pace, the click) in the tab „Steps" (`ThumbExtras`).
 */

import { useEffect, useState } from 'react';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { toNum } from '../expr';
import type { Program } from '../liveRun';
import { feelMuted, onFeel, setFeelMuted } from './feel';
import { PACES } from './SceneTools';
import { numberText } from './visual';
import { useFresh, type Listeners, type SceneTool } from './tools';

export type BenchMode = 'move' | 'connect';

export interface ThumbBarProps {
  readonly program: Program;
  readonly listeners: Listeners;
  readonly locked: boolean;
  readonly mode: BenchMode;
  readonly onMode: (mode: BenchMode) => void;
  /** Can anything be connected in this scene? */
  readonly connects: boolean;
  /** The tile of the box in hand (its name) — the mode is „place" until it is laid down or let go. */
  readonly holding: string | null;
  readonly onLetGo: () => void;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onReset: () => void;
  readonly onTool: (tool: SceneTool) => void;
  readonly onFit: () => void;
  readonly check: (() => void) | null;
  /** A phone: one row, the rest in `ThumbExtras`. */
  readonly compact?: boolean;
}

/** What the one row of a phone has no room for: the task from the start, the clock and its pace, the click (in the tab „Steps"). */
export function ThumbExtras({ program, listeners, locked, onReset, onTool }: Pick<ThumbBarProps, 'program' | 'listeners' | 'locked' | 'onReset' | 'onTool'>) {
  const t = useT();
  useFresh(listeners);
  const [quiet, setQuiet] = useState(feelMuted);
  useEffect(() => onFeel(() => setQuiet(feelMuted())), []);
  const timed = program.world?.scene?.moves === true && program.sim !== null;
  return (
    <div className="sc-thumb is-extras" role="toolbar" aria-label={t('scene.thumb.label')}>
      {!locked && <button type="button" className="sc-thumb-chip" onClick={onReset} data-thumb="reset"><Icon name="refresh" />{t('scene.thumb.reset')}</button>}
      {timed && (
        <span className="sc-thumb-group">
          <button type="button" className="sc-thumb-btn" onClick={() => onTool({ type: 'begin' })} data-tool="begin" aria-label={t('scene.run.begin')} title={t('scene.run.begin')}><Icon name="prev" /></button>
          <Pace program={program} onTool={onTool} />
        </span>
      )}
      <button type="button" className={`sc-thumb-btn${quiet ? '' : ' is-on'}`} aria-pressed={!quiet} onClick={() => setFeelMuted(!quiet)}
        aria-label={t('scene.thumb.feel')} title={t('scene.thumb.feel')} data-thumb="feel"><Icon name={quiet ? 'minus' : 'bell'} /></button>
    </div>
  );
}

function Pace({ program, onTool }: Pick<ThumbBarProps, 'program' | 'onTool'>) {
  const t = useT();
  return (
    <>
      <select className="sc-thumb-pace" value={String(PACES.find((p) => Math.abs(program.pace - p) < 1e-9) ?? 1)} aria-label={t('scene.run.pace')}
        onChange={(e) => onTool({ type: 'pace', pace: Number(e.target.value) })}>
        {PACES.map((p, i) => <option key={p} value={String(p)}>{t(`scene.run.pace${i + 1}`)}</option>)}
      </select>
      <output className="sc-thumb-clock">{numberText(toNum(program.env.t), toNum(program.env.t) < 10 ? 2 : 1, 's')}</output>
    </>
  );
}

export function ThumbBar({ program, listeners, locked, mode, onMode, connects, holding, onLetGo, onUndo, onRedo, onReset, onTool, onFit, check, compact = false }: ThumbBarProps) {
  const t = useT();
  useFresh(listeners);
  const [quiet, setQuiet] = useState(feelMuted);
  useEffect(() => onFeel(() => setQuiet(feelMuted())), []);
  const scene = program.world?.scene ?? null;
  const timed = scene !== null && program.sim !== null && scene.moves;
  const going = program.status === 'running' || program.sleeping;
  return (
    <div className="sc-thumb" role="toolbar" aria-label={t('scene.thumb.label')}>
      {!locked && (
        <span className="sc-thumb-group">
          <button type="button" className="sc-thumb-btn" onClick={onUndo} aria-label={t('scene.thumb.undo')} title={t('scene.thumb.undo')} data-thumb="undo"><Icon name="undo" /></button>
          <button type="button" className="sc-thumb-btn" onClick={onRedo} aria-label={t('scene.thumb.redo')} title={t('scene.thumb.redo')} data-thumb="redo"><Icon name="redo" /></button>
          {!compact && <button type="button" className="sc-thumb-btn" onClick={onReset} aria-label={t('scene.thumb.reset')} title={t('scene.thumb.reset')} data-thumb="reset"><Icon name="refresh" /></button>}
        </span>
      )}
      {!locked && (holding !== null ? (
        <span className="sc-thumb-group">
          <button type="button" className="sc-thumb-chip is-on" onClick={onLetGo} data-thumb="place" aria-label={t('scene.thumb.letGo', { name: holding })}>
            {t('scene.thumb.place', { name: holding })}<span aria-hidden="true"> ×</span>
          </button>
        </span>
      ) : connects && compact ? (
        <span className="sc-thumb-group">
          <button type="button" aria-pressed={mode === 'connect'} className={`sc-thumb-chip${mode === 'connect' ? ' is-on' : ''}`}
            onClick={() => onMode(mode === 'connect' ? 'move' : 'connect')} data-thumb="connect" title={t('scene.thumb.mode')}>
            <Icon name="link" />{t('scene.thumb.connect')}
          </button>
        </span>
      ) : connects && (
        <span className="sc-thumb-group" role="radiogroup" aria-label={t('scene.thumb.mode')}>
          {(['move', 'connect'] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} className={`sc-thumb-chip${mode === m ? ' is-on' : ''}`} onClick={() => onMode(m)} data-thumb={m}>
              {t(`scene.thumb.${m}`)}
            </button>
          ))}
        </span>
      ))}
      {timed && (
        <span className="sc-thumb-group">
          <button type="button" className="sc-thumb-btn is-wide" onClick={() => onTool({ type: 'run' })} data-tool="run" aria-label={t(going ? 'scene.run.pause' : 'scene.run.start')}>
            <Icon name={going ? 'pause' : 'play'} /><span className="sc-thumb-words">{t(going ? 'scene.run.pause' : 'scene.run.start')}</span>
          </button>
          {!compact && <>
          <button type="button" className="sc-thumb-btn" onClick={() => onTool({ type: 'begin' })} data-tool="begin" aria-label={t('scene.run.begin')} title={t('scene.run.begin')}><Icon name="prev" /></button>
          <Pace program={program} onTool={onTool} />
          </>}
        </span>
      )}
      <span className="sc-thumb-group is-end">
        <button type="button" className="sc-thumb-btn" onClick={onFit} aria-label={t('scene.thumb.fit')} title={t('scene.thumb.fit')} data-thumb="fit"><Icon name="fit" /></button>
        {!compact && <button type="button" className={`sc-thumb-btn${quiet ? '' : ' is-on'}`} aria-pressed={!quiet} onClick={() => setFeelMuted(!quiet)}
          aria-label={t('scene.thumb.feel')} title={t('scene.thumb.feel')} data-thumb="feel"><Icon name={quiet ? 'minus' : 'bell'} /></button>}
        {check !== null && !locked && !compact && (
          <button type="button" className="wk-btn sc-thumb-check" onClick={check} data-thumb="check"><Icon name="check" />{t('scene.thumb.check')}</button>
        )}
      </span>
    </div>
  );
}
