/**
 * 2026-12-25 — THE INPUT OF THE RECORD MODE (documentation/CANTORIUM.md "Recording engine", order §1.1/§1.3): the input device and
 * its channel, the output (the headphones), opened and closed here; the saved choice of the devices page is the start
 * (`devices/choice.ts`). Once open: the rate, where the audio passes (shared memory or messages) and where it is kept while
 * recording (OPFS, IndexedDB, memory — `cantoriumEngine.path.*`, `.storage.*`), the measured latency of these devices, the one a
 * take moved onto its notes taught (it can be forgotten), or that they are not calibrated (then the browser's estimate is used;
 * the devices page calibrates).
 */

import { useEffect, useState } from 'react';
import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { WorkButton } from '../../../ui/WorkButton';
import { forgetLearned, listDevices, onDevicesChanged } from '../../engine/devices';
import type { DeviceInfo } from '../../engine/ready';
import type { DeviceChoice } from '../devices/choice';
import type { RecordRig } from './rig';

export function InputBar({ choice, onChoice, rig, onOpen, onClose, devicesHref, busy }: {
  choice: DeviceChoice;
  onChoice: (choice: DeviceChoice) => void;
  rig: RecordRig | null;
  onOpen: () => Promise<void>;
  onClose: () => void;
  devicesHref: string;
  busy: boolean;
}) {
  const t = useT();
  const [devices, setDevices] = useState<{ inputs: readonly DeviceInfo[]; outputs: readonly DeviceInfo[] }>({ inputs: [], outputs: [] });
  const [, setForgot] = useState(0);

  useEffect(() => {
    let alive = true;
    const load = () => { void listDevices().then((d) => { if (alive) setDevices(d); }).catch(() => undefined); };
    load();
    const off = onDevicesChanged(load);
    return () => { alive = false; off(); };
  }, [rig]);

  const label = (d: DeviceInfo, i: number, input: boolean) => d.label || t(input ? 'cantoriumRecord.input.inputN' : 'cantoriumRecord.input.outputN', { n: i + 1 });
  const channels = rig?.rec.deviceChannels ?? Math.max(1, choice.channel + 1);
  const profile = rig?.profile ?? null;
  const source = rig?.latencySource ?? 'estimate';
  const devicesLink = <a href={devicesHref}><Icon name="settings" /> {t('cantorium.home.devices')}</a>;
  const pick = (patch: Partial<DeviceChoice>) => onChoice({ ...choice, ...patch });

  return (
    <section className="ct-input-bar" aria-label={t('cantoriumRecord.input.title')} data-ct="input-bar">
      <label className="wk-field ct-grow">
        <span>{t('cantoriumRecord.input.input')}</span>
        <select
          value={choice.inputId ?? ''} disabled={busy}
          onChange={(e) => { const d = devices.inputs.find((x) => x.id === e.target.value); pick({ inputId: e.target.value === '' ? null : e.target.value, inputLabel: d?.label ?? '', channel: 0 }); }}
        >
          <option value="">{t('cantoriumRecord.input.default')}</option>
          {devices.inputs.filter((d) => d.id !== 'default').map((d, i) => <option key={d.id} value={d.id}>{label(d, i, true)}</option>)}
        </select>
      </label>
      {channels > 1 && (
        <label className="wk-field ct-narrow">
          <span>{t('cantoriumRecord.input.channel')}</span>
          <select value={choice.channel} disabled={busy} onChange={(e) => pick({ channel: Number(e.target.value) })}>
            {Array.from({ length: channels }, (_, i) => <option key={i} value={i}>{t('cantoriumRecord.input.channelN', { n: i + 1 })}</option>)}
          </select>
        </label>
      )}
      <label className="wk-field ct-grow">
        <span>{t('cantoriumRecord.input.output')}</span>
        <select
          value={choice.outputId ?? ''} disabled={busy}
          onChange={(e) => { const d = devices.outputs.find((x) => x.id === e.target.value); pick({ outputId: e.target.value === '' ? null : e.target.value, outputLabel: d?.label ?? '' }); }}
        >
          <option value="">{t('cantoriumRecord.input.default')}</option>
          {devices.outputs.filter((d) => d.id !== 'default').map((d, i) => <option key={d.id} value={d.id}>{label(d, i, false)}</option>)}
        </select>
      </label>
      <div className="ct-input-open">
        {rig === null ? (
          <WorkButton label={t('cantoriumRecord.input.open')} icon="mic" run={onOpen} attrs={{ 'data-ct': 'open-mic' }} />
        ) : (
          <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={onClose}>{t('cantoriumRecord.input.close')}</button>
        )}
      </div>
      {rig !== null && profile !== null && (
        <p className="wk-note ct-input-facts">
          {t('cantoriumRecord.input.rate', { khz: Math.round(rig.sr / 100) / 10 })}
          {' · '}{t(`cantoriumEngine.path.${rig.rec.capture.path}`)}
          {' · '}{t(`cantoriumEngine.storage.${rig.rec.capture.storage}`)}
          {' · '}
          {source === 'calibrated'
            ? t('cantoriumRecord.input.calibrated', { ms: Math.round(profile.latencyMs * 10) / 10 })
            : source === 'learned'
              ? <>{t('cantoriumRecord.input.learned', { ms: Math.round(profile.latencyMs) })}{' '}
                <button type="button" className="wk-link-btn" disabled={busy} data-ct="forget-learned"
                  onClick={() => { forgetLearned(choice.inputId, choice.outputId, choice.inputLabel, choice.outputLabel); setForgot((n) => n + 1); }}>
                  {t('cantoriumRecord.input.forget')}
                </button> {devicesLink}</>
              : <>{t('cantoriumRecord.input.uncalibrated', { ms: Math.round(profile.latencyMs) })} {devicesLink}</>}
        </p>
      )}
    </section>
  );
}
