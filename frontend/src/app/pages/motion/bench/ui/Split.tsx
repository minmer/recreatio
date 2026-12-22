/**
 * 2026-12-22 — TWO OBJECTS AND THE DIVIDER (order §8, ledger S1): both are the work surface, never a sidebar. Below each other on an
 * upright screen, beside each other on a wide one. The divider can be pulled (pointer), moved with the arrow keys, and a double tap puts
 * it in the middle. Each side scrolls and zooms by itself.
 */

import { useLayoutEffect, useRef, type ReactNode } from 'react';

import { useT } from '../../../../core/i18n';

export interface SplitProps {
  readonly beside: boolean;
  /** The share of the first object (0.2–0.8). */
  readonly share: number;
  readonly onShare: (share: number) => void;
  readonly first: ReactNode;
  readonly second: ReactNode | null;
}

export function Split({ beside, share, onShare, first, second }: SplitProps) {
  const t = useT();
  const box = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ readonly pointer: number } | null>(null);
  const lastTap = useRef(0);
  useLayoutEffect(() => { box.current?.style.setProperty('--bn-share', String(second === null ? 1 : share)); }, [share, second]);
  const at = (x: number, y: number): number => {
    const r = box.current?.getBoundingClientRect();
    if (r === undefined || r.width === 0 || r.height === 0) return share;
    return beside ? (x - r.left) / r.width : (y - r.top) / r.height;
  };
  return (
    <div ref={box} className={`bn-split${second === null ? ' is-one' : beside ? ' is-beside' : ' is-below'}`} data-bn-split={second === null ? 'one' : beside ? 'beside' : 'below'}>
      <div className="bn-pane is-first">{first}</div>
      {second !== null && (
        <>
          <div className="bn-divider" role="separator" tabIndex={0} aria-orientation={beside ? 'vertical' : 'horizontal'} aria-label={t('bench.split.divider')}
            aria-valuemin={20} aria-valuemax={80} aria-valuenow={Math.round(share * 100)} title={t('bench.split.half')} data-bn-divider=""
            onPointerDown={(e) => {
              const now = Date.now();
              if (now - lastTap.current < 350) { onShare(0.5); lastTap.current = 0; return; }
              lastTap.current = now;
              drag.current = { pointer: e.pointerId };
              e.currentTarget.setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={(e) => { if (drag.current?.pointer === e.pointerId) onShare(at(e.clientX, e.clientY)); }}
            onPointerUp={(e) => { if (drag.current?.pointer === e.pointerId) drag.current = null; }}
            onPointerCancel={() => { drag.current = null; }}
            onDoubleClick={() => onShare(0.5)}
            onKeyDown={(e) => {
              const k = e.key;
              if (k === 'ArrowUp' || k === 'ArrowLeft') { e.preventDefault(); onShare(share - 0.05); }
              else if (k === 'ArrowDown' || k === 'ArrowRight') { e.preventDefault(); onShare(share + 0.05); }
              else if (k === 'Enter' || k === ' ') { e.preventDefault(); onShare(0.5); }
            }}>
            <span className="bn-divider-grip" aria-hidden="true" />
          </div>
          <div className="bn-pane is-second">{second}</div>
        </>
      )}
    </div>
  );
}
