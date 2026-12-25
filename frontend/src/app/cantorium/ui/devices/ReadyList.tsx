/**
 * 2026-12-25 — "WSZYSTKO GOTOWE" (documentation/CANTORIUM.md "Recording engine", order §9): the items of `engine/ready.ts`
 * `readyCheck`, each with its tick (ok, warning, failed, still to do) and the words that say what it is and what to do; an item
 * that a step of the wizard settles links to that step. Above them one line: ready, or how many required items are open.
 */

import { useT } from '../../../core/i18n';
import { Icon, type IconName } from '../../../ui/icons';
import type { ReadyId, ReadyItem, ReadyState } from '../../engine/ready';
import { valueWords } from '../errors';

const MARK: Readonly<Record<ReadyState, IconName>> = { ok: 'check', warn: 'alert', fail: 'x', todo: 'circle' };

export function ReadyList({ items, ready, stepOf }: {
  items: readonly ReadyItem[];
  ready: boolean;
  /** The wizard's step (an element id) that settles an item. */
  stepOf: (id: ReadyId) => string | null;
}) {
  const t = useT();
  const open = items.filter((i) => i.required && (i.state === 'fail' || i.state === 'todo')).length;
  return (
    <section className="wk-box ct-ready" aria-labelledby="ct-ready-h" data-ct="ready" data-ready={ready ? 'yes' : 'no'}>
      <h2 className="wk-h2" id="ct-ready-h">{t('cantoriumRecord.devices.readyTitle')}</h2>
      <p className={ready ? 'ct-ready-yes' : 'ct-ready-no'} role="status">
        <Icon name={ready ? 'check' : 'alert'} /> {ready ? t('cantoriumRecord.devices.ready') : t('cantoriumRecord.devices.notReady', { count: open })}
      </p>
      <ul className="ct-ready-list">
        {items.map((item) => {
          const step = item.state === 'ok' ? null : stepOf(item.id);
          return (
            <li key={item.id} className={`ct-ready-item is-${item.state}`} data-ct="ready-item" data-id={item.id} data-state={item.state}>
              <span className="ct-tick" aria-label={t(`cantoriumRecord.devices.state.${item.state}`)}><Icon name={MARK[item.state]} /></span>
              <span className="ct-ready-words">
                <strong>{t(`cantoriumRecord.devices.item.${item.id}`)}</strong>
                {' — '}{valueWords(t, item.key, item.values)}
                {!item.required && <span className="ct-quiet"> · {t('cantoriumRecord.devices.optional')}</span>}
              </span>
              {step !== null && <button type="button" className="wk-link-btn" onClick={() => document.getElementById(step)?.scrollIntoView({ block: 'start' })}>{t('cantoriumRecord.devices.toStep')}</button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
