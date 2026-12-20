/**
 * 2026-12-20 — WHAT A FORM IS LOADING RIGHT NOW: its questions, then their texts (sealed: they open with the keys of their area), and
 * the answers, counted while they open. The panel is the app's one (`ui/LoadPanel.tsx`); the stages come from `useFormOffice.tsx`.
 */

import { useT } from '../core/i18n';
import { partOf, type PhaseStatus } from '../core/loading';
import { useOffline } from '../core/reach';
import { LoadPanel, type LoadPhase } from '../ui/LoadPanel';

export function FormLoading({ partId, stage, questions, reading, answers }: {
  partId: string;
  stage: 'questions' | 'labels' | 'ready';
  /** How many questions there are, once they are here. */
  questions: number;
  /** The answers being opened — `null`: not (yet). */
  reading: { done: number; total: number } | null;
  /** This tab shows answers, so they load with it. */
  answers: boolean;
}) {
  const t = useT();
  const offline = useOffline();
  const labels: PhaseStatus = stage === 'questions' ? 'wait' : stage === 'labels' ? 'now' : 'done';
  const phases: LoadPhase[] = [
    {
      id: 'questions', status: stage === 'questions' ? 'now' : 'done', title: t('load.form.questions'), fraction: null,
      line: stage === 'questions' ? t('load.form.questionsNow') : t('load.form.questionsDone', { count: questions })
    },
    { id: 'labels', status: labels, title: t('load.form.labels'), fraction: null, line: t(labels === 'wait' ? 'load.form.labelsWait' : 'load.form.labelsNow') }
  ];
  if (answers) {
    phases.push({
      id: 'answers', status: reading === null ? 'wait' : 'now', title: t('load.form.answers'), fraction: reading === null ? null : partOf(reading.done, reading.total),
      line: reading === null ? t('load.form.labelsWait') : t('formsOffice.openingProgress', { done: reading.done, total: reading.total })
    });
  }
  return <LoadPanel id={`form:${partId}`} title={t('load.form.title')} phases={phases} offline={offline} />;
}
