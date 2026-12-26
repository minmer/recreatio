/**
 * 2026-12-26 (owner: "every if a task is finished, there should be an animation that is showing, okay, you had done it … the
 * possibility to see what are the tasks to do now … after the last thing, everything is done, and now you can go further") — THE SIGN
 * OF A FINISHED TASK: a ✓ with the small firework (rule W10), its name, then what can be done now — each open task unfolds in the task
 * panel, where its text and its ways stand. After the last one: everything is done, and the one button that goes on.
 *
 * 2026-12-26 (night order, part 2 point 16) — with it the LEVEL of this try (done / without help / without help and without mistakes) and
 * what it means, "Do it again", and — everything done — the level of the laboratory. After a repeat the sign leads back to the bench before.
 */

import { useT } from '../../../core/i18n';
import { BurstDots, burstsWanted } from '../../../ui/Burst';
import { Icon } from '../../../ui/icons';
import { LevelMark } from '../../../ui/LevelMark';
import type { TaskLevel } from '../../workspace/taskLevels';
import { levelWord } from '../run/levelWords';
import { RiseFrame } from './RiseFrame';

export interface DoneTask { readonly id: string; readonly title: string; readonly go: () => void }
export interface DoneNext {
  readonly name: string;
  /** What can be done now, in the order of the worksheet. */
  readonly open: readonly DoneTask[];
  /** How many open later (they need others first). */
  readonly later: number;
  readonly list: () => void;
  /** How this try was done, and what it means (`trySays`). */
  readonly tried?: { readonly level: TaskLevel; readonly says: string };
  /** The level of the whole laboratory (its weakest task), once everything is done. */
  readonly lab?: TaskLevel;
  /** Do it again on an empty bench. */
  readonly again?: () => void;
  /** This was a repeat: back to the bench before (the shared one, or the free workshop). */
  readonly back?: { readonly workshop: boolean; readonly run: () => void };
  /** Everything is done: where it goes on (back to the world, the result; else the panel closes). */
  readonly onward: { readonly kind: 'leave' | 'result' | 'close'; readonly run: () => void };
}

export function DoneRise({ next, onClose }: { readonly next: DoneNext; readonly onClose: () => void }) {
  const t = useT();
  const { open, later, onward, tried, back, again } = next;
  const all = open.length === 0 && later === 0 && back === undefined;
  /* one way on: back from a repeat, on when everything is done, else the list */
  let foot = <button type="button" className="wk-btn wk-btn-line" onClick={next.list} data-wsb-all-tasks="">{t('cogitaWorksheet.bench.allTasks')}</button>;
  if (all) foot = <button type="button" className="wk-btn" onClick={onward.run} data-wsb-onward={onward.kind}>{t(`cogitaWorksheet.bench.onward.${onward.kind}`)}</button>;
  if (back !== undefined) foot = <button type="button" className="wk-btn" onClick={back.run} data-wsb-again-back="">{t(back.workshop ? 'bench.again.toWorkshop' : 'bench.tasks.shared')}</button>;
  return (
    <RiseFrame title={all ? t('cogitaWorksheet.bench.allDoneTitle') : t('cogitaWorksheet.bench.doneTitle')} onClose={onClose} what="done" foot={foot}>
      <div className="wsb-donesign" role="status" data-wsb-donesign={all ? 'all' : 'task'}>
        <span className="wsb-donemark" aria-hidden="true"><Icon name="check" />{burstsWanted() && <BurstDots />}</span>
        <p className="wsb-doneword">{all ? t('cogitaWorksheet.bench.allDone') : t('cogitaWorksheet.bench.wellDone')}</p>
        <p className="cg-muted">{t('cogitaWorksheet.bench.doneName', { name: next.name })}</p>
      </div>
      {tried !== undefined && (
        <section className="wsb-donelevel" data-wsb-donelevel={tried.level}>
          <p className="wsb-donelevel-now">{t(back === undefined ? 'bench.again.done' : 'bench.again.thisTime')} <LevelMark level={tried.level} label={levelWord(tried.level, t)} shown /></p>
          <p className="cg-muted">{tried.says}</p>
          {again !== undefined && <button type="button" className="wk-link-btn" onClick={again} data-wsb-again-go="">{t('bench.again.go')}</button>}
        </section>
      )}
      {next.lab !== undefined && (
        <p className="wsb-donelab" data-wsb-donelab={next.lab}>{t('bench.level.lab')} <LevelMark level={next.lab} label={levelWord(next.lab, t)} shown /></p>
      )}
      {!all && (open.length > 0 || later > 0) && (
        <section className="wsb-donenext" data-wsb-donenext={open.length}>
          <h4>{open.length > 0 ? t('cogitaWorksheet.bench.nowOpen') : t('cogitaWorksheet.bench.nowNone')}</h4>
          <ul>
            {open.map((x) => <li key={x.id}><button type="button" className="wsb-donerow" onClick={x.go} data-wsb-donego={x.id}><span>{x.title}</span><Icon name="chevron" /></button></li>)}
          </ul>
          {later > 0 && <p className="cg-muted">{t('cogitaWorksheet.bench.laterOpen', { count: later })}</p>}
        </section>
      )}
    </RiseFrame>
  );
}
