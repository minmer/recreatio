/**
 * 2026-12-25 — TAKES THAT SURVIVED A CRASH (documentation/CANTORIUM.md "Recording engine", order §1.2 "a crashed tab loses nothing"):
 * on the studio home, every take still lying in this device's recording folder (`engine/recovery.ts` `findTakes` over
 * `engine/opfs.ts` `recoveryStores`) whose journal names a session of this studio — or no session at all (then the person says
 * where it goes). "Zapisz" rebuilds it (`recoverTake`), cuts a cycle take into its lanes (`lanesOfTake`) and saves each lane as a
 * take (`store/takes.ts` `saveRecoveredTake`, `{ pass, at }`; the lane ids are fixed, so a second try keeps one take each); only
 * after every lane is saved are the plaintext chunks deleted (`discardTake`). "Odrzuć" deletes them after asking. Takes this tab is
 * still recording or saving are left alone (`record/inFlight.ts`); takes another tab holds are skipped by `findTakes` itself (a Web
 * Lock per take). A take that cannot be read yet (a crashed tab's locks free some seconds later) is never discarded: the box looks
 * again when the window gets the focus back, once 9 s after it opened, and on "Szukaj ponownie". A take whose lanes are already in
 * the studio (a save whose discard failed) is only discarded, never saved twice.
 * 2026-12-27 — Every new recording waits in the same folder until it is kept or discarded (`record/undecided.ts`): what was said about it
 * already holds here too — kept ones go into the account, discarded ones are not offered again, and only undecided lanes are saved.
 */

import { useCallback, useEffect, useState } from 'react';
import { fmtDate, useT } from '../../core/i18n';
import { ask, toast } from '../../ui/dialogs';
import { WorkButton } from '../../ui/WorkButton';
import { recoveryStores } from '../engine/opfs';
import { discardTake, findTakes, type FoundTake } from '../engine/recovery';
import { readDecisions } from '../engine/decisions';
import { studioIndex } from '../store/docs';
import type { OpenStudio } from '../store/studio';
import { laneTakeId, saveRecoveredTake } from '../store/takes';
import { errorWords } from './errors';
import { rowName } from './rowNames';
import { takeInFlight } from './record/inFlight';
import { forget, lookAt, restore } from './record/undecided';
import { uncalibratedProfile } from './record/recordPlan';
import { clockLabel } from './session/sessionScore';

interface Found {
  readonly found: FoundTake;
  readonly session: string | null;
  readonly track: string | null;
  readonly seconds: number;
  readonly started: string;
}

export function RecoveryBox({ studio, canWrite }: { studio: OpenStudio; canWrite: boolean }) {
  const t = useT();
  const [list, setList] = useState<readonly Found[]>([]);
  const [where, setWhere] = useState<Readonly<Record<string, { session: string; track: string }>>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const index = studioIndex(studio.store);

  const look = useCallback(async () => {
    const stores = await recoveryStores();
    const found = await findTakes(stores);
    const { sessions, takes } = studioIndex(studio.store);
    const mine: Found[] = [];
    for (const f of found) {
      const j = f.journal;
      if (j === null || takeInFlight(f.takeId)) continue;
      if (takes.has(laneTakeId(f.takeId, 0))) { await discardTake(f.store, f.takeId).catch(() => undefined); continue; }
      const session = j.session ?? null;
      if (session !== null && !sessions.has(session)) continue;
      /* Something was decided already: that is carried out first, and only what is still open is offered. */
      if (session !== null && Object.keys(await readDecisions(f.store, f.takeId)).length > 0) {
        await restore(studio.store, session, canWrite);
        const left = await lookAt(studio.store, f).catch(() => null);
        if (left === null || left.lanes.every((l) => l.decision !== undefined)) continue;
      }
      mine.push({ found: f, session, track: j.track ?? null, seconds: j.frames / Math.max(1, j.sr), started: j.started });
    }
    setList(mine);
  }, [studio.store, canWrite]);

  useEffect(() => {
    const again = () => { void look().catch(() => undefined); };
    again();
    const later = window.setTimeout(again, 9000);
    window.addEventListener('focus', again);
    return () => { window.clearTimeout(later); window.removeEventListener('focus', again); };
  }, [look]);

  if (list.length === 0) return null;
  const sessionsList = [...index.sessions.values()];

  const save = async (row: Found, report: (done: number, total: number) => void) => {
    setFailed(null);
    const choice = where[row.found.takeId];
    const session = row.session ?? choice?.session;
    const track = row.track ?? choice?.track;
    try {
      const left = await lookAt(studio.store, row.found).catch(() => null);
      if (left === null) { setFailed(t('cantorium.recovery.notYet')); throw new Error('cantorium: take not readable yet'); }
      const { take } = left, lanes = left.lanes.filter((l) => l.decision?.say !== 'discard');
      const device = take.journal.device ?? uncalibratedProfile({ inputId: null, outputId: null, channel: take.journal.inputChannels[0] ?? 0 }, take.sr, take.latencyMs);
      for (const [i, { lane, channels }] of lanes.entries()) {
        await saveRecoveredTake(studio.store, {
          takeId: take.takeId, channels, sr: take.sr, journal: { ...take.journal }, latencyMs: take.latencyMs, driftPpm: take.driftPpm, ...(take.journal.about?.sung === undefined ? {} : { sung: take.journal.about.sung }),
          ...(lanes.length === 1 ? { peakDb: take.peakDb, clipped: take.clipped } : {})
        }, {
          pass: lane.pass, at: lane.at, device,
          ...(session === undefined || session === null ? {} : { session }), ...(track === undefined || track === null ? {} : { track })
        }, { onProgress: (done, total) => report(i * total + done, lanes.length * total) });
      }
      /* Saved: a failed discard leaves the chunks, which the next look discards (the lanes are in the studio). */
      forget(take.takeId);
      /* A lane that was discarded can still be taken back: its folder goes when that time is over. */
      if (lanes.length === left.lanes.length) await discardTake(row.found.store, take.takeId).catch(() => undefined);
      toast(t('cantorium.recovery.saved', { count: lanes.length }));
      await look().catch(() => undefined);
    } catch (e) {
      setFailed((now) => now ?? errorWords(e, t));
      throw e;
    }
  };

  const drop = async (row: Found) => {
    const yes = await ask({ title: t('cantorium.recovery.dropTitle'), body: t('cantorium.recovery.dropBody'), confirm: t('cantorium.recovery.drop'), danger: true });
    if (!yes) return;
    forget(row.found.takeId);
    await discardTake(row.found.store, row.found.takeId).catch(() => undefined);
    await look().catch(() => undefined);
  };

  return (
    <section className="wk-box ct-recovery" data-ct="recovery" aria-labelledby="ct-recovery-h">
      <h2 className="wk-h3" id="ct-recovery-h">{t('cantorium.recovery.title', { count: list.length })}</h2>
      <p className="wk-note">{t('cantorium.recovery.lede')}</p>
      <ul className="ct-list">
        {list.map((row) => {
          const s = row.session === null ? undefined : index.sessions.get(row.session);
          const tr = row.track === null ? undefined : index.tracks.get(row.track);
          const choice = where[row.found.takeId];
          const placed = (row.session !== null || (choice?.session ?? '') !== '') && ((row.track !== null && tr !== undefined) || (choice?.track ?? '') !== '');
          const date = row.started === '' ? '' : fmtDate(new Date(row.started), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, t.lang);
          return (
            <li key={row.found.takeId} className="ct-list-row">
              <span className="ct-list-main">
                <strong>{s?.doc.title ?? t('cantorium.recovery.unknownSession')}</strong>
                {' · '}{tr === undefined ? t('cantorium.recovery.unknownTrack') : rowName(t, index, tr.id)}
                <span className="ct-quiet"> · {clockLabel(row.seconds)} · {date}{row.found.journal?.finished === false ? ` · ${t('cantorium.recovery.cut')}` : ''}</span>
              </span>
              {(row.session === null || tr === undefined) && canWrite && (
                <span className="ct-headrow">
                  <select
                    aria-label={t('cantorium.recovery.session')} value={choice?.session ?? row.session ?? ''}
                    onChange={(e) => setWhere({ ...where, [row.found.takeId]: { session: e.target.value, track: '' } })}
                  >
                    <option value="">{t('cantorium.recovery.session')}</option>
                    {sessionsList.map((one) => <option key={one.id} value={one.id}>{one.doc.title}</option>)}
                  </select>
                  <select
                    aria-label={t('cantorium.recovery.track')} value={choice?.track ?? ''}
                    onChange={(e) => setWhere({ ...where, [row.found.takeId]: { session: choice?.session ?? row.session ?? '', track: e.target.value } })}
                  >
                    <option value="">{t('cantorium.recovery.track')}</option>
                    {(index.tracksOf.get(choice?.session ?? row.session ?? '') ?? []).map((one) => <option key={one.id} value={one.id}>{rowName(t, index, one.id)}</option>)}
                  </select>
                </span>
              )}
              <span className="ct-headrow">
                {canWrite && <WorkButton label={t('cantorium.recovery.save')} icon="upload" disabled={!placed} run={(report) => save(row, report)} />}
                <button type="button" className="wk-btn wk-btn-quiet" onClick={() => void drop(row)}>{t('cantorium.recovery.drop')}</button>
              </span>
            </li>
          );
        })}
      </ul>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      <p className="ct-footer"><button type="button" className="wk-link-btn" onClick={() => { setFailed(null); void look().catch(() => undefined); }}>{t('cantorium.recovery.again')}</button></p>
    </section>
  );
}
