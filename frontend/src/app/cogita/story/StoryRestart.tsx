import { useT } from '../../core/i18n';
import { Modal } from '../../ui/Modal';
import type { Flow } from '../flow';
import type { Learner } from '../learn';

/** Only the story bookmark and its completion are reset. Card history belongs to the learner. */
export function resetStoryPosition(learner: Learner, flow: Flow) {
  void learner.keepPosition({
    flow: flow.id, step: flow.start ?? '', visited: [], at: Date.now(), reset: true,
    ...(flow.ref === undefined ? {} : { ref: flow.ref })
  }).catch(() => undefined);
}

export function StoryRestart({ name, onClose, onRestart }: {
  name: string;
  onClose: () => void;
  onRestart: (forget: boolean) => void;
}) {
  const t = useT();
  return (
    <Modal title={t('cogitaLearn.words.restartAsk', { name })} onClose={onClose}>
      <p>{t('cogitaLearn.words.restartHint')}</p>
      <div className="wk-actions" data-story-restart="">
        <button type="button" className="wk-btn" data-story-keep="" onClick={() => onRestart(false)}>{t('cogitaLearn.words.keepProgress')}</button>
        <button type="button" className="wk-btn wk-btn-danger" data-story-reset="" onClick={() => onRestart(true)}>{t('cogitaLearn.words.forgetStory')}</button>
        <button type="button" className="wk-btn wk-btn-quiet" onClick={onClose}>{t('common.cancel')}</button>
      </div>
    </Modal>
  );
}
