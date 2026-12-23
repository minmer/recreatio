/**
 * 2026-12-23 (WORKSHEET F6, W10) — THE FRAME OF WHAT RISES FROM THE TASK LINE (`Workbench`'s `rise`): a title, Close, a body that
 * scrolls by itself — the object stays visible above it. A worksheet's bench (`SheetRise.tsx`) and the bench a lab question opens as
 * (`LabQuestionBench.tsx`) use the same frame.
 *
 *   head   beside the title (the dots of the questions): the panel is at most half the bench, a row of its own is too much
 *   foot   the one thing to do next (Start, Save, Read, Next): below the body, never scrolled away — on a phone on its side the
 *          panel is a few lines high
 */

import type { ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';

export function RiseFrame({ title, onClose, what, head, foot, children }: {
  readonly title: string; readonly onClose: () => void; readonly what: string;
  readonly head?: ReactNode; readonly foot?: ReactNode; readonly children: ReactNode;
}) {
  const t = useT();
  return (
    <section className="wsb-rise" aria-label={title} data-wsb-rise={what}>
      <div className="wsb-rise-head">
        <span className="wsb-rise-title">{title}</span>
        {head}
        <button type="button" className="bn-icon" onClick={onClose} aria-label={t('cogitaWorksheet.bench.close')} title={t('cogitaWorksheet.bench.close')} data-wsb-rise-close=""><Icon name="down" /></button>
      </div>
      <div className="wsb-rise-body">{children}</div>
      {foot != null && foot !== false && <div className="wsb-rise-foot">{foot}</div>}
    </section>
  );
}
