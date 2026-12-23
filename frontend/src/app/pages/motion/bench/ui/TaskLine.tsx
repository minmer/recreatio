/**
 * 2026-12-22 — THE TASK LINE (order §5 row 3, §9.1; ledger F4, S4): one row under the object — dots for all tasks (filled = done, ring =
 * now), "2 of 3 works" where something is measured, the task in one or two lines (one on a phone on its side), and on the right the
 * calculator (package CALC fills the slot) and Help — or Next as soon as the task is done. A tap on the line opens the task list.
 *
 * 2026-12-23 — ROOM FOR THE TASK (WB-FRAME-29): on a narrow line (a phone held upright, below 30rem) Help is its icon alone — its word
 * stays for screen readers — so the task gets about half as much room again; and the task is cut at a word, never in one ("wszystki…")
 * and never after a comma ("wszystkich,…"): a hidden probe of the same width and the same clamp tries beginnings of whole words
 * (`wordCut`), again whenever the room changes. The whole task stays in the button's name, and the task list shows it whole.
 */

import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { useT } from '../../../../core/i18n';
import { Icon } from '../../../../ui/icons';
import { wordCut } from './taskModel';
import type { TaskLineModel } from './taskModel';

export interface TaskLineProps {
  readonly model: TaskLineModel;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly calc?: ReactNode;
}

/** More than the probe can hold: lines below the clamp, or a line wider than the room. */
const overflows = (probe: HTMLElement) => probe.scrollHeight > probe.clientHeight + 1 || probe.scrollWidth > probe.clientWidth + 1;

/** The task as far as it fits in its room, cut at a word; measured again when the room (or the font) changes. */
function useWordCut(full: string) {
  const text = useRef<HTMLSpanElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const [cut, setCut] = useState<{ readonly full: string; readonly shown: string } | null>(null);
  useLayoutEffect(() => {
    const room = text.current;
    const test = probe.current;
    if (room === null || test === null) return undefined;
    let last = '';
    let gone = false;
    const fit = (again = false) => {
      if (gone) return;
      const width = room.clientWidth;
      const key = `${width}|${getComputedStyle(room).whiteSpace}`;
      if (!again && key === last) return;
      last = key;
      if (width <= 0) return;
      test.style.setProperty('--bn-probe-w', `${width}px`);
      const shown = wordCut(full, (s) => { test.textContent = s; return !overflows(test); });
      test.textContent = '';
      setCut((was) => (was !== null && was.full === full && was.shown === shown ? was : { full, shown }));
    };
    fit(true);
    const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(() => fit()) : null;
    watch?.observe(room);
    void document.fonts?.ready.then(() => fit(true));
    return () => { gone = true; watch?.disconnect(); };
  }, [full]);
  return { text, probe, shown: cut !== null && cut.full === full ? cut.shown : full };
}

export function TaskLine({ model, open, onToggle, calc }: TaskLineProps) {
  const t = useT();
  const now = model.tasks.find((x) => x.id === model.current) ?? null;
  const n = now === null ? 0 : model.tasks.indexOf(now) + 1;
  const works = model.works ?? null;
  const { text, probe, shown } = useWordCut(now?.text ?? t('bench.tasks.none'));
  return (
    <div className="bn-line" data-bn-line={model.current ?? ''}>
      <button type="button" className="bn-line-task" aria-expanded={open} onClick={onToggle}
        aria-label={now === null ? t('bench.tasks.open') : t('bench.tasks.nowOf', { n, count: model.tasks.length, text: now.text })} data-bn-line-open="">
        <span className="bn-dots" aria-hidden="true">
          {model.tasks.map((x) => <span key={x.id} className={`bn-dot is-${x.id === model.current ? 'now' : x.state}`} />)}
        </span>
        {works !== null && works.all > 0 && (
          <span className={`bn-works${works.ok >= works.all ? ' is-all' : ''}`} data-bn-works={`${works.ok}/${works.all}`}>
            {t('bench.tasks.works', { ok: works.ok, count: works.all })}{(works.plus ?? 0) > 0 && <span className="bn-plus">{t('bench.tasks.plus', { n: works.plus ?? 0 })}</span>}
          </span>
        )}
        <span ref={text} className="bn-line-text" data-bn-line-text="">{shown}</span>
        <span ref={probe} className="bn-line-text bn-line-probe" aria-hidden="true" />
      </button>
      {calc !== undefined && calc !== null && <span className="bn-line-calc" data-bn-calc-slot="">{calc}</span>}
      {model.next !== undefined && model.next !== null ? (
        <button type="button" className="bn-line-btn is-next" onClick={model.next} data-bn-next=""><Icon name="next" /><span className="bn-line-word">{t('bench.next')}</span></button>
      ) : model.help !== undefined && model.help !== null ? (
        <button type="button" className="bn-line-btn is-help" onClick={model.help} data-bn-help=""><Icon name="info" /><span className="bn-line-word">{t('bench.help')}</span></button>
      ) : null}
    </div>
  );
}
