/**
 * 2026-12-25 — A TAKE THAT SITS OFF AS A WHOLE (documentation/CANTORIUM.md "Editor", decision 48): when the analysis finds the whole
 * take late or early against the written notes (`dsp/placement.ts`), this says by how much and why that may be, and moves the
 * take (`TakeDoc.at`): one move instead of a stretch of every note — the timing suggestions are already judged against it. A take
 * recorded without a calibration can also teach its devices' latency to new takes (`engine/devices.ts` `learnLatency`; on by
 * default, undone with the move). Without write access only the words. View.
 */

import { useState } from 'react';
import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { Switch } from '../../../ui/Switch';
import { WorkButton } from '../../../ui/WorkButton';
import type { TakePlacement } from '../../dsp/types';
import type { TakeDoc } from '../../store/model';

export function PlacementNote({ placement, take, editable, devicesHref, onMove }: {
  placement: TakePlacement;
  take: TakeDoc;
  editable: boolean;
  devicesHref: string;
  /** Move the take onto its notes; `learn`: keep the corrected latency for new takes on its devices. */
  onMove: (learn: boolean) => Promise<void>;
}) {
  const t = useT();
  const uncalibrated = take.device.measuredAt === '';
  const [learn, setLearn] = useState(true);
  const ms = Math.round(Math.abs(placement.lagMs));
  const late = placement.lagMs > 0;
  return (
    <div className="wk-warn ct-ed-place" role="status" data-ct="placement" data-lag={String(placement.lagMs)}>
      <p className="ct-ed-place-head">{t(late ? 'cantoriumEdit.place.late' : 'cantoriumEdit.place.early', { ms })}</p>
      <p>{t('cantoriumEdit.place.detail', { notes: placement.notes, spread: Math.round(placement.spreadMs) })}</p>
      <p>
        {uncalibrated ? t('cantoriumEdit.place.whyEstimate', { est: Math.round(take.latencyMs) }) : t('cantoriumEdit.place.whyCalibrated')}{' '}
        <a href={devicesHref}><Icon name="settings" /> {t('cantorium.home.devices')}</a>
      </p>
      {editable && (
        <div className="ct-ed-place-act">
          <WorkButton label={t(late ? 'cantoriumEdit.place.earlier' : 'cantoriumEdit.place.later', { ms })} run={() => onMove(uncalibrated && learn)} attrs={{ 'data-ct': 'move-take' }} />
          {uncalibrated && <Switch on={learn} onChange={setLearn} label={t('cantoriumEdit.place.learn')} />}
        </div>
      )}
    </div>
  );
}
