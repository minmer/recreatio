/**
 * 2026-12-25 — ROOM TONE BEFORE THE FIRST TAKE (documentation/CANTORIUM.md "Recording engine", order §1.5): three seconds of the
 * quiet room, recorded once per session (`engine/calibrateRun.ts` `recordRoomTone`), its noise floor measured — above −55 dBFS the
 * words say so (and name mains hum) and offer another try — and kept sealed with the session (`store/takes.ts` `setRoomTone`), where
 * the clean-up takes its noise profile from. It can be skipped for this visit; it is offered again next time.
 */

import { useState } from 'react';
import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { WorkButton } from '../../../ui/WorkButton';
import type { LibraryStore } from '../../../library/libraryStore';
import { recordRoomTone } from '../../engine/calibrateRun';
import { NOISE_WARN_DB, ROOM_TONE_S, type RoomTone } from '../../engine/roomTone';
import { setRoomTone } from '../../store/takes';
import { errorWords, valueWords } from '../errors';
import type { RecordRig } from './rig';

export function RoomToneStep({ rig, store, sessionId, onOpen, onSkip }: {
  rig: RecordRig | null;
  store: LibraryStore;
  sessionId: string;
  /** Open the microphone (when it is not open yet); the room tone is recorded right after. */
  onOpen: () => Promise<RecordRig>;
  onSkip: () => void;
}) {
  const t = useT();
  const [loud, setLoud] = useState<{ tone: RoomTone; samples: Float32Array; sr: number } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const keep = async (r: { tone: RoomTone; samples: Float32Array; sr: number }) => {
    await setRoomTone(store, sessionId, { channels: [r.samples], sr: r.sr, noiseDb: r.tone.noiseDb });
  };

  const record = async () => {
    setFailed(null);
    setLoud(null);
    try {
      const open = rig ?? await onOpen();
      await open.settle();
      const r = await recordRoomTone(open.rec);
      if (r.tone.noiseDb > NOISE_WARN_DB || r.tone.warning) { setLoud(r); return; }
      await keep(r);
    } catch (e) {
      setFailed(errorWords(e, t));
      throw e;
    }
  };

  return (
    <section className="wk-box ct-room-tone" data-ct="room-tone" aria-labelledby="ct-room-tone-h">
      <h2 className="wk-h3" id="ct-room-tone-h"><Icon name="mic" /> {t('cantoriumRecord.roomTone.title')}</h2>
      <p className="ct-lede">{t('cantoriumRecord.roomTone.lede', { s: ROOM_TONE_S })}</p>
      {loud !== null && (
        <p className="ct-lede ct-warn" role="status">
          <Icon name="alert" /> {valueWords(t, loud.tone.key, loud.tone.values)}
        </p>
      )}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      <div className="wk-actions">
        <WorkButton
          label={rig === null ? t('cantoriumRecord.roomTone.openAndRecord') : loud === null ? t('cantoriumRecord.roomTone.record') : t('cantoriumRecord.roomTone.again')}
          icon="mic" run={record} attrs={{ 'data-ct': 'room-tone-record' }}
        />
        {loud !== null && <WorkButton label={t('cantoriumRecord.roomTone.keepAnyway')} icon="check" run={() => keep(loud)} />}
        <button type="button" className="wk-btn wk-btn-quiet" onClick={onSkip} data-ct="room-tone-skip">{t('cantoriumRecord.roomTone.skip')}</button>
      </div>
    </section>
  );
}
