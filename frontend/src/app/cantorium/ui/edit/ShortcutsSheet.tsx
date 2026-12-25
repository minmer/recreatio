/**
 * 2026-12-25 — THE EDITOR'S KEYS AS A SHEET (documentation/CANTORIUM.md "Editor"): the table of `keys.ts`, key caps in the page's
 * language (Space, Ctrl, Shift … as `cantoriumEdit.key.*`), opened with ? or the bar's button. View.
 */

import { Fragment } from 'react';
import { useT } from '../../../core/i18n';
import { Modal } from '../../../ui/Modal';
import { SHORTCUTS, type Cap } from './keys';

export function ShortcutsSheet({ onClose }: { onClose: () => void }) {
  const t = useT();
  const cap = (c: Cap) => ('word' in c ? t(`cantoriumEdit.key.${c.word}`) : c.char);
  return (
    <Modal title={t('cantoriumEdit.keys.title')} onClose={onClose} wide>
      <dl className="ct-ed-keys">
        {SHORTCUTS.map((s) => (
          <Fragment key={s.what}>
            <dt>
              {s.caps.map((combo, i) => (
                <span key={i} className="ct-ed-combo">
                  {i > 0 && <span className="ct-ed-or">{t('cantoriumEdit.keys.or')}</span>}
                  {combo.map((c, k) => <kbd key={k}>{cap(c)}</kbd>)}
                </span>
              ))}
            </dt>
            <dd>{t(`cantoriumEdit.keys.${s.what}`)}</dd>
          </Fragment>
        ))}
      </dl>
      <p className="wk-note">{t('cantoriumEdit.keys.lanes')}</p>
    </Modal>
  );
}
