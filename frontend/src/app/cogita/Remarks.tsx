/**
 * OPEN REMARKS ON A BASE, for whoever writes in it: how many, and the list behind the number. Only for a base that is already
 * open in this tab — a count never loads one.
 */

import { useState } from 'react';

import { useT } from '../core/i18n';
import type { Me } from '../core/me';
import type { OpenLibrary } from '../library/library';
import { storeOf } from '../library/libraryStore';
import { viewPath } from '../routes';
import { Icon } from '../ui/icons';
import { Modal } from '../ui/Modal';
import { FEEDBACK_LABEL, feedbackOf, type Feedback } from './feedback';
import { CogitaLibrary } from './store';

function openRemarks(me: Me, base: OpenLibrary): readonly Feedback[] {
  if (!base.writes) return [];
  const store = storeOf(me.ring, base);
  if (!store.loaded) return [];
  return feedbackOf(new CogitaLibrary(store, base.writes)).filter((f) => f.state === 'open').sort((a, b) => b.at.localeCompare(a.at));
}

export function Remarks({ me, base }: { me: Me; base: OpenLibrary }) {
  const t = useT();
  const [shown, setShown] = useState(false);
  const all = openRemarks(me, base);
  if (all.length === 0) return null;
  return (
    <>
      <button type="button" className="wk-btn wk-btn-line" data-remarks={all.length} onClick={() => setShown(true)}>
        <Icon name="info" />{t('connected.remarks.count', { count: all.length })}
      </button>
      {shown && (
        <Modal title={`${t('connected.remarks.title')} · ${base.name}`} wide onClose={() => setShown(false)}>
          <div className="wk-box" data-remarks-list="">
            {all.map((f) => {
              const words = (
                <span className="wk-line-text">
                  <span className="wk-line-title">{f.target.label === '' ? t('connected.remarks.goTo') : f.target.label}</span>
                  <span className="wk-line-sub">{FEEDBACK_LABEL[f.category]} · {f.text.trim() === '' ? t('connected.remarks.noText') : f.text}</span>
                </span>
              );
              return f.target.entity === undefined
                ? <p key={f.id} className="wk-line">{words}</p>
                : (
                  <a key={f.id} className="wk-line" href={viewPath('knowledge', base.libraryId, 'wpisy', f.target.entity)} onClick={() => setShown(false)}>
                    {words}
                    <span className="wk-line-end"><Icon name="next" /></span>
                  </a>
                );
            })}
          </div>
        </Modal>
      )}
    </>
  );
}
