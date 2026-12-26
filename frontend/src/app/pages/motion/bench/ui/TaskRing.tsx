/**
 * 2026-12-24 (SCREEN §3, §5) — THE TASK CIRCLE at the top left (56 px): a ring with one segment per task — filled: done, a strong line:
 * can be done now, a thin dotted one: locked — and in its middle how many are done. A tap opens the task panel; while it is open the
 * circle is its × (the same place closes it).
 */

import { useT } from '../../../../core/i18n';
import { Icon } from '../../../../ui/icons';
import { doneCount, type TaskPanelModel } from './taskModel';

/* i18n-ignore-file — the numbers in the middle are numbers. */

const R = 23;
const C = 28;

export function TaskRing({ model, open, onToggle }: { readonly model: TaskPanelModel; readonly open: boolean; readonly onToggle: () => void }) {
  const t = useT();
  const n = model.tasks.length;
  const done = doneCount(model);
  const gap = n > 1 ? Math.min(0.18, 1.2 / n) : 0;
  const seg = (i: number) => {
    const a0 = (i / n) * Math.PI * 2 - Math.PI / 2 + gap / 2;
    const a1 = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2 - gap / 2;
    if (n === 1) return `M ${C} ${C - R} A ${R} ${R} 0 1 1 ${C - 0.01} ${C - R}`;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    return `M ${C + R * Math.cos(a0)} ${C + R * Math.sin(a0)} A ${R} ${R} 0 ${large} 1 ${C + R * Math.cos(a1)} ${C + R * Math.sin(a1)}`;
  };
  const label = open ? t('bench.ring.close') : t('bench.ring.label', { done, count: n });
  return (
    <button type="button" className={`bn-ring${open ? ' is-open' : ''}`} onClick={onToggle} aria-expanded={open} aria-label={label} title={label}
      data-bn-ring={`${done}/${n}`}>
      {open ? <Icon name="x" /> : (
        <>
          <svg className="bn-ring-svg" viewBox="0 0 56 56" aria-hidden="true">
            {n === 0 ? <circle cx={C} cy={C} r={R} className="bn-ring-seg is-locked" /> : model.tasks.map((x, i) => (
              <path key={x.id} d={seg(i)} className={`bn-ring-seg is-${x.repeat === true ? 'done' : x.state}${x.repeat !== true && x.state === 'open' && (x.progress?.ok ?? 0) > 0 ? ' is-started' : ''}`} data-bn-ring-task={x.id} />
            ))}
          </svg>
          <span className="bn-ring-n" aria-hidden="true">{n === 0 ? '' : `${done}/${n}`}</span>
        </>
      )}
    </button>
  );
}
