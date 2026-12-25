/**
 * 2026-12-25 — A SESSION'S SETTINGS (documentation/CANTORIUM.md "Data model" `SessionSettings`, order §7): its title, work and
 * number; the reference A4; equal temperament or pure intervals on held chords (as suggestions); the stricter thresholds between
 * stacked voices; the count-in bars and the pre-roll; the click — on or off, its sound and level; in free mode the tempo and the
 * meter of the time line (`sessionScore.ts` `settings.free`). Saved in one write (`store/sessions.ts` `updateSession`).
 */

import { useState } from 'react';
import { useT } from '../../../core/i18n';
import { Modal } from '../../../ui/Modal';
import { Switch } from '../../../ui/Switch';
import { WorkButton } from '../../../ui/WorkButton';
import type { LibraryStore } from '../../../library/libraryStore';
import type { SessionDoc, SessionSettings } from '../../store/model';
import { updateSession } from '../../store/sessions';
import { errorWords } from '../errors';
import { freeMeterOf, METERS, withFreeMeter, type FreeMeter } from './sessionScore';

const COUNT_IN = [0, 1, 2, 4];
const PRE_ROLL = [0, 0.5, 1, 2, 4];
const SOUNDS: readonly SessionSettings['click']['sound'][] = ['wood', 'beep', 'soft'];

export function SessionSettingsDialog({ store, sessionId, session, canWrite, onClose }: {
  store: LibraryStore;
  sessionId: string;
  session: SessionDoc;
  canWrite: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const [title, setTitle] = useState(session.title);
  const [work, setWork] = useState(session.work ?? '');
  const [number, setNumber] = useState(session.number ?? '');
  const [s, setS] = useState<SessionSettings>(session.settings);
  const [free, setFree] = useState<FreeMeter>(freeMeterOf(session.settings));
  const [failed, setFailed] = useState<string | null>(null);
  const click = (patch: Partial<SessionSettings['click']>) => setS({ ...s, click: { ...s.click, ...patch } });

  const save = async () => {
    setFailed(null);
    try {
      await updateSession(store, sessionId, {
        title: title.trim() === '' ? session.title : title.trim(),
        work: work.trim() === '' ? undefined : work.trim(),
        number: number.trim() === '' ? undefined : number.trim(),
        settings: session.mode === 'free' ? withFreeMeter(s, free) : s
      });
      onClose();
    } catch (e) {
      setFailed(errorWords(e, t));
      throw e;
    }
  };

  return (
    <Modal title={t('cantorium.settings.title')} onClose={onClose}>
      <form className="wk-form ct-settings" data-ct="session-settings" onSubmit={(e) => e.preventDefault()}>
        <fieldset className="ct-fieldset" disabled={!canWrite}>
          <label className="wk-field"><span>{t('cantorium.newSession.sessionTitle')}</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <div className="ct-form-row">
            <label className="wk-field ct-grow"><span>{t('cantorium.newSession.work')}</span><input value={work} onChange={(e) => setWork(e.target.value)} /></label>
            <label className="wk-field ct-narrow"><span>{t('cantorium.newSession.number')}</span><input value={number} onChange={(e) => setNumber(e.target.value)} /></label>
          </div>

          <h3 className="wk-h3">{t('cantorium.settings.pitch')}</h3>
          <label className="wk-field ct-narrow">
            <span>{t('cantorium.settings.a4')}</span>
            <input type="number" min={415} max={466} step={0.5} value={s.a4} onChange={(e) => { const v = Number(e.target.value); if (v >= 415 && v <= 466) setS({ ...s, a4: v }); }} />
          </label>
          <Switch on={s.pureIntervals} onChange={(on) => setS({ ...s, pureIntervals: on })} label={t('cantorium.settings.pure')} note={t('cantorium.settings.pureNote')} />
          <Switch on={s.stacked} onChange={(on) => setS({ ...s, stacked: on })} label={t('cantorium.settings.stacked')} note={t('cantorium.settings.stackedNote')} />

          <h3 className="wk-h3">{t('cantorium.settings.timing')}</h3>
          <div className="ct-form-row">
            <label className="wk-field ct-narrow">
              <span>{t('cantorium.settings.countIn')}</span>
              <select value={s.countInBars} onChange={(e) => setS({ ...s, countInBars: Number(e.target.value) })}>
                {COUNT_IN.map((n) => <option key={n} value={n}>{n === 0 ? t('cantorium.settings.none') : t('cantorium.settings.bars', { count: n })}</option>)}
              </select>
            </label>
            <label className="wk-field ct-narrow">
              <span>{t('cantorium.settings.preRoll')}</span>
              <select value={s.preRollS} onChange={(e) => setS({ ...s, preRollS: Number(e.target.value) })}>
                {PRE_ROLL.map((n) => <option key={n} value={n}>{n === 0 ? t('cantorium.settings.none') : t('cantorium.settings.seconds', { n })}</option>)}
              </select>
            </label>
          </div>
          {session.mode === 'free' && (
            <div className="ct-form-row">
              <label className="wk-field ct-narrow">
                <span>{t('cantorium.newSession.tempo')}</span>
                <input type="number" min={30} max={300} value={free.bpm} onChange={(e) => { const v = Number(e.target.value); if (v >= 30 && v <= 300) setFree({ ...free, bpm: v }); }} />
              </label>
              <label className="wk-field ct-narrow">
                <span>{t('cantorium.newSession.meter')}</span>
                <select value={`${free.beats}/${free.beatType}`} onChange={(e) => { const [b, bt] = e.target.value.split('/').map(Number); setFree({ ...free, beats: b ?? 4, beatType: bt ?? 4 }); }}>
                  {METERS.map(([b, bt]) => <option key={`${b}/${bt}`} value={`${b}/${bt}`}>{`${b}/${bt}`}</option>)}
                </select>
              </label>
            </div>
          )}

          <h3 className="wk-h3">{t('cantorium.settings.click')}</h3>
          <Switch on={s.click.on} onChange={(on) => click({ on })} label={t('cantorium.settings.clickOn')} note={t('cantorium.settings.clickNote')} />
          <div className="ct-form-row">
            <label className="wk-field ct-narrow">
              <span>{t('cantorium.settings.sound')}</span>
              <select value={s.click.sound} onChange={(e) => click({ sound: e.target.value as SessionSettings['click']['sound'] })}>
                {SOUNDS.map((x) => <option key={x} value={x}>{t(`cantorium.settings.sounds.${x}`)}</option>)}
              </select>
            </label>
            <label className="wk-field ct-grow">
              <span>{t('cantorium.settings.level', { db: s.click.levelDb })}</span>
              <input type="range" min={-40} max={0} step={1} value={s.click.levelDb} onChange={(e) => click({ levelDb: Number(e.target.value) })} />
            </label>
          </div>
        </fieldset>
        {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
        <div className="wk-actions">
          <button type="button" className="wk-btn wk-btn-quiet" onClick={onClose}>{t(canWrite ? 'common.cancel' : 'common.close')}</button>
          {canWrite && <WorkButton label={t('common.save')} icon="check" run={save} />}
        </div>
      </form>
    </Modal>
  );
}
