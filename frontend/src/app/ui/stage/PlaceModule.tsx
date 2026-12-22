/**
 * 2026-12-22 — A PLACE IN A PAGE (WORKBENCH-ORDER.md C.4, W18): the module shows the place live when it has room, else a calm picture
 * of its real state with one action, Enter. Enter makes it grow out of the page to full screen (a place of the one stage); leaving
 * makes it shrink back to where it was. The state is the same one: the content is drawn once, into its own node, and only that node
 * moves between the module and the stage. The place asks for the size of its CONTAINER, never for the window.
 */

import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { useT } from '../../core/i18n';
import { Icon } from '../icons';
import { useMotion } from '../motion';
import type { PlaceHost, PlaceKind } from './placeTypes';
import { PlaceHostScope, stageDetour, stageEnter, useBoxSize, useStagePlace, useStageTrail } from './usePlace';
import { InFullFrame } from './inStage';

export interface PlaceModuleProps {
  readonly kind: PlaceKind;
  readonly name: string;
  readonly address: string;
  readonly inside: string | null;
  readonly insideName?: string | null;
  /** Below this size of the container the module shows the calm picture with Enter (in CSS px). */
  readonly minWidth?: number;
  readonly minHeight?: number;
  /** The live place (the same node in the module and on the stage). */
  readonly children: (host: PlaceHost) => ReactNode;
  /** A calm picture of its real state for a module without room (else the kind, the name and Enter). */
  readonly still?: (size: { readonly width: number; readonly height: number }) => ReactNode;
  /** Start on the stage (opened by its address). */
  readonly startOpen?: boolean;
  /** For checks. */
  readonly what?: string;
}

export function PlaceModule({ kind, name, address, inside, insideName = null, minWidth = 300, minHeight = 260, children, still, startOpen = false, what }: PlaceModuleProps) {
  const t = useT();
  const motion = useMotion();
  const box = useRef<HTMLDivElement | null>(null);
  const size = useBoxSize(box);
  const [entered, setEntered] = useState(startOpen);
  const [node] = useState<HTMLDivElement | null>(() => {
    if (typeof document === 'undefined') return null;
    const n = document.createElement('div');
    n.className = 'wk-place-live';
    n.dataset.placeLive = kind;
    return n;
  });
  const roomy = size.width >= minWidth && size.height >= minHeight;
  const entry = useStagePlace(entered ? { kind, name, address, inside, insideName, look: 'fill', onLeave: () => setEntered(false) } : null, box.current);
  const stageSize = useBoxSize(entry?.body ?? null);
  const trail = useStageTrail();
  const host = useMemo((): PlaceHost => ({
    size: entered ? stageSize : size, mode: entered ? 'stage' : 'module', motion, trail,
    enter: (a, from) => { if (!entered && a === address) setEntered(true); else stageEnter(a, from); },
    leave: () => { if (entered) setEntered(false); },
    detour: (a) => stageDetour(a)
  }), [entered, stageSize, size, motion, trail, address]);

  /* The one node goes where the place is shown: on the stage, in the module (live), or nowhere (the calm picture stands there). */
  const liveSlot = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (node === null) return;
    const target = entered && entry?.body != null ? entry.body : !entered && roomy ? liveSlot.current : null;
    if (target === null) { if (!entered) node.remove(); return; }
    if (node.parentNode !== target) target.appendChild(node);
  });
  useLayoutEffect(() => () => { node?.remove(); }, [node]);

  const enter = () => setEntered(true);
  return (
    <div ref={box} className="wk-place-module" data-place-module={kind} data-place-mode={entered ? 'stage' : roomy ? 'live' : 'still'} data-place-what={what ?? ''}>
      {!entered && roomy && <div ref={liveSlot} className="wk-place-live-slot" />}
      {!entered && roomy && (
        <button type="button" className="wk-place-corner" onClick={enter} aria-label={t('stage.enterSays', { name })} title={t('stage.enterSays', { name })} data-place-enter="live">
          <Icon name="fit" />
        </button>
      )}
      {!entered && !roomy && (
        <div className="wk-place-still" data-place-still="">
          <p className="wk-place-still-kind">{t(`stage.kind.${kind === 'part' ? 'map' : kind}`)}</p>
          <p className="wk-place-still-name">{name}</p>
          {still !== undefined && <div className="wk-place-still-pic">{still(size)}</div>}
          <button type="button" className="wk-btn" onClick={enter} title={t('stage.enterSays', { name })} data-place-enter="">
            <Icon name="fit" />{t('stage.enter')}
          </button>
        </div>
      )}
      {entered && <div className="wk-place-away" data-place-away="" />}
      {node !== null && createPortal(<InFullFrame.Provider value={entered}><PlaceHostScope host={host}>{children(host)}</PlaceHostScope></InFullFrame.Provider>, node)}
    </div>
  );
}
