/**
 * 2026-12-25 — URZĄDZENIA, THE DEVICES AND CALIBRATION WIZARD (documentation/CANTORIUM.md "Recording engine", order §1.3, §9): one
 * page of steps, each settling items of the "everything ready" check at its foot (`engine/ready.ts`, facts from `readyFacts.ts`):
 *
 *   1. the microphone permission;            5. the latency: five runs of a test signal from the output back into the input,
 *   2. input, channel, output, the rate         median and spread (`engine/calibrateRun.ts` `calibrate`), the optional 60 s drift
 *      (the input opened here);                 test explained; the profile is kept on this computer (`engine/devices.ts`);
 *   3. closed headphones confirmed;          6. three seconds of room tone (the noise floor);
 *   4. the level check (8 s, the loudest     7. what this browser can do (`engine/caps.ts`), the storage estimate and the request
 *      phrase, with the advice);                to keep the studio's data (persistent storage).
 *
 * What the person did (headphones, level, room tone) is kept on this computer for 12 hours (`choice.ts`). On a phone the page says
 * calmly that calibrating needs a computer, and shows only what the browser can do and the storage.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { Loading } from '../../../ui/Loading';
import { PageHeader } from '../../../ui/PageHeader';
import { Switch } from '../../../ui/Switch';
import { WorkButton } from '../../../ui/WorkButton';
import { DRIFT_TEST_S, CALIBRATION_RUNS, type CalibrationResult } from '../../engine/calibrate';
import { calibrate, levelCheck, recordRoomTone } from '../../engine/calibrateRun';
import { CLEAR_RUN } from '../../dsp/latency';
import { capGaps, detectCaps, studioMode, withWorkerCaps, type WorkerCaps } from '../../engine/caps';
import { askMicrophone, inputChannels, listDevices, onDevicesChanged, pickOutput } from '../../engine/devices';
import type { GainAdvice } from '../../engine/meters';
import { readyCheck, type DeviceInfo, type ReadyFacts, type ReadyId } from '../../engine/ready';
import { gatherReady } from '../../engine/readyFacts';
import type { RoomTone } from '../../engine/roomTone';
import type { OpenStudio } from '../../store/studio';
import { errorWords, valueWords } from '../errors';
import { studioPath } from '../paths';
import { InputMeter } from '../record/Meters';
import { RecordRig } from '../record/rig';
import { freshMarks, loadChoice, loadMarks, saveChoice, saveMarks, type DeviceChoice } from './choice';
import { ReadyList } from './ReadyList';

const LEVEL_S = 8;
const STEP: Partial<Readonly<Record<ReadyId, string>>> = {
  permission: 'ct-step-permission', input: 'ct-step-devices', output: 'ct-step-devices', sampleRate: 'ct-step-devices',
  headphones: 'ct-step-headphones', level: 'ct-step-level', calibration: 'ct-step-latency', drift: 'ct-step-latency',
  roomTone: 'ct-step-room', storage: 'ct-step-browser', persistent: 'ct-step-browser', browser: 'ct-step-browser'
};

export function DevicesPage({ studio }: { studio: OpenStudio }) {
  const t = useT();
  const phone = useMemo(() => detectCaps().phone, []);
  const [choice, setChoice] = useState<DeviceChoice>(() => loadChoice());
  const [devices, setDevices] = useState<{ inputs: readonly DeviceInfo[]; outputs: readonly DeviceInfo[]; labelled: boolean }>({ inputs: [], outputs: [], labelled: false });
  const [channels, setChannels] = useState(1);
  const [rig, setRig] = useState<RecordRig | null>(null);
  const [workerCaps, setWorkerCaps] = useState<WorkerCaps | null>(null);
  const [facts, setFacts] = useState<ReadyFacts | null>(null);
  const [tick, setTick] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const [runs, setRuns] = useState<readonly { ms: number; clarity: number }[]>([]);
  const [result, setResult] = useState<CalibrationResult | null>(null);
  const [drift, setDrift] = useState(false);
  const [driftResult, setDriftResult] = useState<{ ppm: number; confidence: number } | null>(null);
  const [level, setLevel] = useState<GainAdvice | null>(null);
  const [tone, setTone] = useState<RoomTone | null>(null);
  const [askPersist, setAskPersist] = useState(false);
  const refresh = () => setTick((n) => n + 1);

  const loadDevices = useCallback(() => { void listDevices().then(setDevices).catch(() => undefined); }, []);
  useEffect(() => { loadDevices(); return onDevicesChanged(loadDevices); }, [loadDevices]);
  useEffect(() => () => { void rig?.close().catch(() => undefined); }, [rig]);
  useEffect(() => {
    /* Only once the microphone is allowed: asking for the channels opens the input. */
    if (!devices.labelled) return undefined;
    let alive = true;
    void inputChannels(choice.inputId).then((n) => { if (alive) setChannels(n); });
    return () => { alive = false; };
  }, [choice.inputId, devices.labelled]);

  useEffect(() => {
    let alive = true;
    const marks = freshMarks(loadMarks(), choice, Date.now());
    gatherReady({
      inputId: choice.inputId, outputId: choice.outputId, sampleRate: rig?.sr ?? null, channels: 1, headphones: marks.headphones, level: marks.level,
      roomTone: marks.roomTone, ...(workerCaps === null ? {} : { workerCaps }), askPersist
    }).then((f) => { if (alive) setFacts(f); }, () => undefined);
    return () => { alive = false; };
  }, [choice, rig, workerCaps, tick, askPersist]);

  const change = (patch: Partial<DeviceChoice>) => {
    const next = { ...choice, ...patch };
    setChoice(next);
    saveChoice(next);
    setResult(null);
    setRuns([]);
    /* The open input belongs to the old choice (the effect above closes it). */
    setRig(null);
  };

  const openInput = async (): Promise<RecordRig> => {
    setFailed(null);
    if (rig !== null) return rig;
    try {
      const made = await RecordRig.open(choice);
      setRig(made);
      setWorkerCaps(await made.rec.capture.workerCaps().catch(() => null));
      loadDevices();
      return made;
    } catch (e) {
      setFailed(errorWords(e, t));
      throw e;
    }
  };

  const work = (fn: (r: RecordRig) => Promise<void>) => async () => {
    setFailed(null);
    try {
      const r = await openInput();
      await r.settle();
      await fn(r);
      refresh();
    } catch (e) {
      setFailed(errorWords(e, t));
      throw e;
    }
  };

  const runLatency = work(async (r) => {
    setRuns([]);
    setResult(null);
    setDriftResult(null);
    const out = await calibrate(r.rec, {
      inputId: choice.inputId ?? 'default', inputLabel: choice.inputLabel ?? '', outputId: choice.outputId ?? 'default', outputLabel: choice.outputLabel ?? '', channel: choice.channel
    }, { drift, onRun: (_i, run) => setRuns((all) => [...all, { ms: run.ms, clarity: run.clarity }]) });
    setResult(out.result);
    setDriftResult(out.drift);
  });

  const runLevel = work(async (r) => {
    setLevel(null);
    const out = await levelCheck(r.rec, LEVEL_S);
    setLevel(out.advice);
    saveMarks({ ...loadMarks(), level: { at: new Date().toISOString(), peakDb: out.peakDb, clipped: out.clipped } });
  });

  const runRoom = work(async (r) => {
    const out = await recordRoomTone(r.rec);
    setTone(out.tone);
    saveMarks({ ...loadMarks(), roomTone: { at: new Date().toISOString(), noiseDb: out.tone.noiseDb, humHz: out.tone.humHz } });
  });

  const marks = freshMarks(loadMarks(), choice, Date.now());
  const caps = workerCaps === null ? detectCaps() : withWorkerCaps(detectCaps(), workerCaps);
  const gaps = capGaps(caps);
  const check = facts === null ? null : readyCheck(facts);
  const label = (d: DeviceInfo, i: number, input: boolean) => d.label || t(input ? 'cantoriumRecord.input.inputN' : 'cantoriumRecord.input.outputN', { n: i + 1 });

  const header = (
    <PageHeader
      title={t('cantoriumRecord.devices.title')} meta={t('cantoriumRecord.devices.lede')}
      actions={<a className="wk-btn wk-btn-quiet" href={studioPath(studio.library.libraryId)}>{t('cantorium.session.toStudio')}</a>}
    />
  );

  const browserStep = (
    <section className="wk-box ct-wstep" id="ct-step-browser" aria-labelledby="ct-step-browser-h" data-ct="caps">
      <h2 className="wk-h3" id="ct-step-browser-h">{t('cantoriumRecord.devices.browserTitle')}</h2>
      <p className="ct-lede">{t(`cantoriumEngine.mode.${studioMode(caps)}`)}</p>
      {gaps.length === 0 ? <p className="ct-lede">{t('cantoriumRecord.devices.noGaps')}</p> : (
        <ul className="ct-caps">
          {gaps.map((g) => <li key={g.id} className={`ct-cap is-${g.level}`}><Icon name={g.level === 'block' ? 'x' : g.level === 'warn' ? 'alert' : 'info'} /> {t(g.key)}</li>)}
        </ul>
      )}
      {facts !== null && facts.storage !== null && (
        <p className="ct-lede">{t('cantoriumRecord.devices.storage', { used: Math.round(facts.storage.usage / 1e6), free: Math.round(Math.max(0, facts.storage.quota - facts.storage.usage) / 1e6) })}</p>
      )}
      {facts?.persisted !== true && caps.persist && (
        <button type="button" className="wk-btn wk-btn-quiet" onClick={() => setAskPersist(true)} data-ct="persist">{t('cantoriumRecord.devices.persist')}</button>
      )}
    </section>
  );

  if (phone) {
    return (
      <div className="ct-page ct-devices" data-ct="devices">
        {header}
        <p className="wk-note ct-calm" data-ct="needs-computer">{t('cantoriumRecord.devices.phone')}</p>
        {browserStep}
        {check !== null && <ReadyList items={check.items} ready={check.ready} stepOf={() => null} />}
      </div>
    );
  }

  return (
    <div className="ct-page ct-devices" data-ct="devices">
      {header}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}

      <section className="wk-box ct-wstep" id="ct-step-permission" aria-labelledby="ct-step-permission-h">
        <h2 className="wk-h3" id="ct-step-permission-h">{t('cantoriumRecord.devices.step', { n: 1 })} {t('cantoriumRecord.devices.permissionTitle')}</h2>
        <p className="ct-lede">{facts === null ? '' : t(`cantoriumEngine.ready.permission.${facts.permission === 'granted' ? 'granted' : facts.permission === 'denied' ? 'denied' : 'ask'}`)}</p>
        {facts?.permission !== 'granted' && (
          <WorkButton label={t('cantoriumRecord.devices.allow')} icon="mic" run={async () => { await askMicrophone(); loadDevices(); refresh(); }} attrs={{ 'data-ct': 'allow' }} />
        )}
      </section>

      <section className="wk-box ct-wstep" id="ct-step-devices" aria-labelledby="ct-step-devices-h">
        <h2 className="wk-h3" id="ct-step-devices-h">{t('cantoriumRecord.devices.step', { n: 2 })} {t('cantoriumRecord.devices.devicesTitle')}</h2>
        <div className="ct-form-row">
          <label className="wk-field ct-grow">
            <span>{t('cantoriumRecord.input.input')}</span>
            <select value={choice.inputId ?? ''} onChange={(e) => { const d = devices.inputs.find((x) => x.id === e.target.value); change({ inputId: e.target.value === '' ? null : e.target.value, inputLabel: d?.label ?? '', channel: 0 }); }}>
              <option value="">{t('cantoriumRecord.input.default')}</option>
              {devices.inputs.filter((d) => d.id !== 'default').map((d, i) => <option key={d.id} value={d.id}>{label(d, i, true)}</option>)}
            </select>
          </label>
          <label className="wk-field ct-narrow">
            <span>{t('cantoriumRecord.input.channel')}</span>
            <select value={choice.channel} onChange={(e) => change({ channel: Number(e.target.value) })}>
              {Array.from({ length: Math.max(channels, choice.channel + 1) }, (_, i) => <option key={i} value={i}>{t('cantoriumRecord.input.channelN', { n: i + 1 })}</option>)}
            </select>
          </label>
          <label className="wk-field ct-grow">
            <span>{t('cantoriumRecord.input.output')}</span>
            <select value={choice.outputId ?? ''} onChange={(e) => { const d = devices.outputs.find((x) => x.id === e.target.value); change({ outputId: e.target.value === '' ? null : e.target.value, outputLabel: d?.label ?? '' }); }}>
              <option value="">{t('cantoriumRecord.input.default')}</option>
              {devices.outputs.filter((d) => d.id !== 'default').map((d, i) => <option key={d.id} value={d.id}>{label(d, i, false)}</option>)}
            </select>
          </label>
        </div>
        {devices.outputs.length === 0 && caps.selectOutput && (
          <WorkButton label={t('cantoriumRecord.devices.pickOutput')} icon="radio" run={async () => { const d = await pickOutput(); if (d !== null) change({ outputId: d.id, outputLabel: d.label }); loadDevices(); }} />
        )}
        <div className="ct-headrow">
          {rig === null
            ? <WorkButton label={t('cantoriumRecord.input.open')} icon="mic" run={async () => { await openInput(); refresh(); }} attrs={{ 'data-ct': 'open-mic' }} />
            : <span className="ct-lede">{t('cantoriumRecord.devices.opened', { khz: Math.round(rig.sr / 100) / 10, channels: rig.rec.deviceChannels })}</span>}
        </div>
        {rig !== null && <InputMeter rec={rig.rec} />}
      </section>

      <section className="wk-box ct-wstep" id="ct-step-headphones" aria-labelledby="ct-step-headphones-h">
        <h2 className="wk-h3" id="ct-step-headphones-h">{t('cantoriumRecord.devices.step', { n: 3 })} {t('cantoriumRecord.devices.headphonesTitle')}</h2>
        <Switch
          on={marks.headphones} label={t('cantoriumRecord.devices.headphones')} note={t('cantoriumRecord.devices.headphonesNote')} attrs={{ 'data-ct': 'headphones' }}
          onChange={(on) => { const m = loadMarks(); saveMarks(on ? { ...m, headphones: { at: new Date().toISOString(), inputId: choice.inputId, outputId: choice.outputId } } : { ...m, headphones: undefined }); refresh(); }}
        />
      </section>

      <section className="wk-box ct-wstep" id="ct-step-level" aria-labelledby="ct-step-level-h">
        <h2 className="wk-h3" id="ct-step-level-h">{t('cantoriumRecord.devices.step', { n: 4 })} {t('cantoriumRecord.devices.levelTitle')}</h2>
        <p className="ct-lede">{t('cantoriumRecord.devices.levelLede', { s: LEVEL_S })}</p>
        <WorkButton label={t('cantoriumRecord.devices.levelRun', { s: LEVEL_S })} icon="mic" run={runLevel} attrs={{ 'data-ct': 'level-run' }} />
        {level !== null && <p className={`ct-advice is-${level.state}`}>{valueWords(t, level.key, level.values)}</p>}
      </section>

      <section className="wk-box ct-wstep" id="ct-step-latency" aria-labelledby="ct-step-latency-h">
        <h2 className="wk-h3" id="ct-step-latency-h">{t('cantoriumRecord.devices.step', { n: 5 })} {t('cantoriumRecord.devices.latencyTitle')}</h2>
        <p className="ct-lede">{t('cantoriumRecord.devices.latencyLede', { runs: CALIBRATION_RUNS })}</p>
        <Switch on={drift} onChange={setDrift} label={t('cantoriumRecord.devices.drift', { s: DRIFT_TEST_S })} note={t('cantoriumRecord.devices.driftNote', { s: DRIFT_TEST_S })} />
        <WorkButton label={t('cantoriumRecord.devices.latencyRun')} icon="refresh" run={runLatency} attrs={{ 'data-ct': 'calibrate' }} />
        {runs.length > 0 && (
          <ol className="ct-runs" data-ct="runs">
            {runs.map((r, i) => <li key={i}>{r.clarity >= CLEAR_RUN && Number.isFinite(r.ms)
              ? valueWords(t, 'cantoriumRecord.devices.run', { n: i + 1, ms: Math.round(r.ms * 100) / 100, clarity: Math.round(Math.min(r.clarity, 999) * 10) / 10 })
              : t('cantoriumRecord.devices.runUnclear', { n: i + 1 })}</li>)}
          </ol>
        )}
        {result === null && runs.length > 0 && <Loading shape="list" rows={1} label={t('cantoriumRecord.devices.measuring')} />}
        {result !== null && <p className={`ct-advice is-${result.verdict === 'good' ? 'good' : 'hot'}`} data-ct="latency-result">{valueWords(t, result.key, result.values)}</p>}
        {driftResult !== null && <p className="ct-lede">{t('cantoriumRecord.devices.driftResult', { ppm: Math.round(driftResult.ppm * 10) / 10, confidence: Math.round(driftResult.confidence * 100) })}</p>}
      </section>

      <section className="wk-box ct-wstep" id="ct-step-room" aria-labelledby="ct-step-room-h">
        <h2 className="wk-h3" id="ct-step-room-h">{t('cantoriumRecord.devices.step', { n: 6 })} {t('cantoriumRecord.roomTone.title')}</h2>
        <p className="ct-lede">{t('cantoriumRecord.devices.roomLede')}</p>
        <WorkButton label={t('cantoriumRecord.roomTone.record')} icon="mic" run={runRoom} attrs={{ 'data-ct': 'room-run' }} />
        {tone !== null && <p className={tone.warning ? 'ct-lede ct-warn' : 'ct-lede'}>{valueWords(t, tone.key, tone.values)}</p>}
      </section>

      {browserStep}

      {check === null ? <Loading shape="list" rows={6} /> : <ReadyList items={check.items} ready={check.ready} stepOf={(id) => STEP[id] ?? null} />}
    </div>
  );
}
