/**
 * 2026-12-22 — THE ONE HEADER OF THE STAGE (WORKBENCH-ORDER.md C.5.9): ‹, the name of the place, below it small where it lies
 * („Laboratorium · Prąd i napięcie"); the place's own slot and the learner's own spot stand beside it (DOM of `stageStore.ts`);
 * on the right the browser's own full screen (C.7). Drawn in the stage's own small React root (the app's language).
 */

import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

import { useT } from '../../core/i18n';
import { Icon } from '../icons';
import { whereOf } from './stageModel';
import { canBrowserFull, stageBack, stageEntries, stageTrail, subscribeStage, toggleBrowserFull } from './stageStore';
import type { PlaceKind } from './placeTypes';

/** The kinds the header can name (a part of a page shown whole has no kind word). */
const KINDS: ReadonlySet<string> = new Set(['map', 'tower', 'path', 'story', 'lesson', 'lab', 'question', 'review', 'contest', 'class', 'worksheet']);

export function StageChrome({ tools }: { readonly tools: HTMLElement }) {
  const t = useT();
  const entries = useSyncExternalStore(subscribeStage, stageEntries, stageEntries);
  const shown = entries.filter((e) => e.ready);
  const top = shown[shown.length - 1] ?? entries[entries.length - 1];
  const [screen, setScreen] = useState(() => typeof document !== 'undefined' && document.fullscreenElement != null);
  useEffect(() => {
    const sync = () => setScreen(document.fullscreenElement != null);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  if (top === undefined) return null;
  const trail = stageTrail();
  const index = trail.findIndex((p) => p.key === top.key);
  const kindWord = (k: PlaceKind): string => (KINDS.has(k) ? t(`stage.kind.${k}`) : '');
  const where = whereOf(trail, index, kindWord, top.spec.insideName ?? null);
  const under = index > 0 ? trail[index - 1] : undefined;
  const out = under === undefined && (top.spec.kind === 'map' || top.spec.inside === null);
  const backSays = under !== undefined ? t('stage.backTo', { name: under.name })
    : out ? (top.spec.leavesBack === true ? t('stage.backPrevious') : t('stage.leaveWorld'))
    : t('stage.backTo', { name: top.spec.insideName ?? t('stage.kind.map') });
  const progress = top.spec.progress ?? null;
  return (
    <>
      {(under !== undefined || top.spec.stays !== true) && <button type="button" className="wk-stage-back" onClick={stageBack} aria-label={backSays} title={backSays} data-stage-back={under?.key ?? (out ? 'out' : 'world')}>
        <Icon name="prev" />
      </button>}
      <div className="wk-stage-names">
        <h2 id="wk-stage-name" className="wk-stage-name" data-stage-name={top.spec.kind}>{top.spec.name}</h2>
        {where !== '' && <p className="wk-stage-where" data-stage-where="">{where}</p>}
      </div>
      {progress !== null && (
        <span className="wk-stage-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}
          aria-label={t('stage.progress', { pct: Math.round(progress * 100) })} data-stage-progress={Math.round(progress * 100)}
          ref={(el) => { el?.style.setProperty('--stage-done', String(Math.max(0, Math.min(1, progress)))); }} />
      )}
      {canBrowserFull() && createPortal(
        <button type="button" className="wk-stage-tool" onClick={toggleBrowserFull} aria-pressed={screen}
          aria-label={screen ? t('stage.window') : t('stage.screen')} title={screen ? t('stage.windowSays') : t('stage.screenSays')} data-stage-screen={screen ? 'screen' : 'page'}>
          <Icon name="fit" />
        </button>,
        tools
      )}
    </>
  );
}
