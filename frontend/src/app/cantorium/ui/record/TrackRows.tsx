/**
 * 2026-12-25 — THE TRACKS AND THEIR TAKE LANES IN THE RECORD MODE (documentation/CANTORIUM.md "Data model", order §1.5, §7): one row
 * per track — its colour, name, role and score voice (editable), arm (one track at a time), the monitor of the armed track — and
 * under it its takes, newest on top: number, place on the time line (a lane may begin before 0: the count-in is part of a take),
 * length, the bleed mark, the background analysis, the take that plays; play, a note, "play this take", delete (after asking).
 * Tracks are added (lead, harmony, double, vocal percussion, extra) and removed here too.
 */

import { useState } from 'react';
import { useT } from '../../../core/i18n';
import type { Score } from '../../../music/score/score';
import { voicesOf } from '../../../music/score/tempo';
import { ask, toast } from '../../../ui/dialogs';
import { Icon } from '../../../ui/icons';
import { MenuButton } from '../../../ui/Menu';
import type { LibraryStore } from '../../../library/libraryStore';
import type { TrackRole } from '../../dsp/types';
import type { Doc } from '../../store/docs';
import type { TakeDoc, TrackDoc } from '../../store/model';
import { addTrack, removeTrack, trackTakes, updateTrack } from '../../store/sessions';
import { deleteTake, updateTake } from '../../store/takes';
import { errorWords } from '../errors';
import { useAnalysisState } from '../session/analyse';
import { clockLabel } from '../session/sessionScore';
import { ROLES, slotColor, voiceClass, voiceSlot } from '../voices';
import { takeNumbers } from './recordPlan';
import { playingTake } from './rig';

interface LaneSpan { readonly from: number; readonly to: number }

/** The span every lane is drawn against: the session's music, widened to its takes. Pure. */
export function laneSpan(takes: readonly Doc<TakeDoc>[], end: number): LaneSpan {
  let from = 0, to = Number.isFinite(end) ? end : 0;
  for (const x of takes) { from = Math.min(from, x.doc.at); to = Math.max(to, x.doc.at + x.doc.samples / x.doc.sampleRate); }
  return { from, to: Math.max(to, from + 1) };
}

export function TrackRows({ store, sessionId, tracks, score, armed, onArm, monitor, onMonitor, canWrite, busy, span, onPlayTake, soloTake }: {
  store: LibraryStore;
  sessionId: string;
  tracks: readonly Doc<TrackDoc>[];
  score: Score | null;
  armed: string | null;
  onArm: (trackId: string) => void;
  monitor: boolean;
  onMonitor: (on: boolean) => void;
  canWrite: boolean;
  /** A take is being recorded or saved. */
  busy: boolean;
  span: LaneSpan;
  onPlayTake: (take: Doc<TakeDoc>) => void;
  soloTake: string | null;
}) {
  const t = useT();
  const voices = score === null ? [] : voicesOf(score);
  const voiceName = (part: TrackDoc['part']): string | null => (part === undefined ? null : voices.find((v) => v.partId === part.partId && v.voice === part.voice)?.name ?? null);
  const fail = (e: unknown) => toast(errorWords(e, t), { kind: 'error' });

  const add = (role: TrackRole) => {
    const n = tracks.filter((x) => x.doc.role === role).length + 1;
    void addTrack(store, sessionId, { name: t('cantoriumRecord.tracks.newName', { role: t(`cantorium.roles.${role}`), n }), role, color: slotColor(tracks.length) }).catch(fail);
  };

  const remove = async (track: Doc<TrackDoc>) => {
    const takes = trackTakes(store, track.id).length;
    const yes = await ask({ title: t('cantoriumRecord.tracks.removeTitle', { name: track.doc.name }), body: t('cantoriumRecord.tracks.removeBody', { count: takes }), confirm: t('common.remove'), danger: true });
    if (yes) await removeTrack(store, track.id).catch(fail);
  };

  return (
    <section className="ct-tracks" aria-label={t('cantoriumRecord.tracks.title')} data-ct="tracks">
      <div className="ct-headrow ct-tracks-head">
        <h2 className="wk-h3">{t('cantoriumRecord.tracks.title')}</h2>
        {canWrite && (
          <MenuButton
            label={t('cantoriumRecord.tracks.add')} icon="plus" text={t('cantoriumRecord.tracks.add')}
            items={ROLES.map((r) => ({ label: t(`cantorium.roles.${r}`), onSelect: () => add(r) }))}
          />
        )}
      </div>
      {tracks.length === 0 && <p className="wk-empty">{t('cantoriumRecord.tracks.none')}</p>}
      <ol className="ct-track-list">
        {tracks.map((track, i) => {
          const isArmed = track.id === armed;
          const slot = voiceSlot(track.doc, i);
          const vname = voiceName(track.doc.part);
          return (
            <li key={track.id} className={`ct-trackrow ${voiceClass(slot)}${isArmed ? ' is-armed' : ''}`} data-ct="track" data-track={track.id}>
              <div className="ct-track-head">
                <span className="ct-swatch" aria-hidden="true" />
                <input
                  className="ct-track-name" defaultValue={track.doc.name} key={track.doc.name} aria-label={t('cantorium.newSession.trackName')} disabled={!canWrite}
                  onBlur={(e) => { const v = e.target.value.trim(); if (v !== '' && v !== track.doc.name) void updateTrack(store, track.id, { name: v }).catch(fail); }}
                />
                <select
                  value={track.doc.role} aria-label={t('cantorium.newSession.role')} disabled={!canWrite}
                  onChange={(e) => void updateTrack(store, track.id, { role: e.target.value as TrackRole }).catch(fail)}
                >
                  {ROLES.map((r) => <option key={r} value={r}>{t(`cantorium.roles.${r}`)}</option>)}
                </select>
                {voices.length > 0 ? (
                  <select
                    value={track.doc.part === undefined ? '' : `${track.doc.part.partId}\u0000${track.doc.part.voice}`} aria-label={t('cantoriumRecord.tracks.voice')} disabled={!canWrite}
                    onChange={(e) => {
                      const [partId, voice] = e.target.value.split('\u0000');
                      void updateTrack(store, track.id, { part: partId === undefined || voice === undefined || e.target.value === '' ? undefined : { partId, voice } }).catch(fail);
                    }}
                  >
                    <option value="">{t('cantorium.newSession.noVoice')}</option>
                    {voices.map((v) => <option key={`${v.partId}/${v.voice}`} value={`${v.partId}\u0000${v.voice}`}>{v.name}</option>)}
                  </select>
                ) : (
                  <span className="ct-quiet">{vname ?? t('cantorium.newSession.noVoice')}</span>
                )}
                <button
                  type="button" className={`wk-btn ct-arm${isArmed ? ' is-on' : ''}`} aria-pressed={isArmed} disabled={busy || !canWrite}
                  onClick={() => onArm(track.id)} data-ct="arm" title={t('cantoriumRecord.tracks.armHint')}
                >
                  <Icon name="mic" /> {isArmed ? t('cantoriumRecord.tracks.armed') : t('cantoriumRecord.tracks.arm')}
                </button>
                {isArmed && (
                  <button type="button" className={`wk-btn wk-btn-quiet${monitor ? ' is-on' : ''}`} aria-pressed={monitor} onClick={() => onMonitor(!monitor)} title={t('cantoriumRecord.tracks.monitorHint')}>
                    <Icon name="radio" /> {t('cantoriumRecord.tracks.monitor')}
                  </button>
                )}
                {canWrite && (
                  <MenuButton
                    label={t('cantoriumRecord.tracks.menu', { name: track.doc.name })}
                    items={[{ label: t('cantoriumRecord.tracks.remove'), icon: 'trash', danger: true, onSelect: () => void remove(track) }]}
                  />
                )}
              </div>
              <Lanes store={store} track={track} span={span} canWrite={canWrite} onPlayTake={onPlayTake} soloTake={soloTake} />
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Lanes({ store, track, span, canWrite, onPlayTake, soloTake }: {
  store: LibraryStore; track: Doc<TrackDoc>; span: LaneSpan; canWrite: boolean; onPlayTake: (take: Doc<TakeDoc>) => void; soloTake: string | null;
}) {
  const t = useT();
  const takes = trackTakes(store, track.id);
  const numbers = takeNumbers(takes);
  const newest = [...takes].sort((a, b) => (numbers.get(b.id) ?? 0) - (numbers.get(a.id) ?? 0));
  const plays = playingTake(store, track)?.id ?? null;
  if (takes.length === 0) return <p className="ct-lanes-empty ct-quiet">{t('cantoriumRecord.lanes.none')}</p>;
  return (
    <ol className="ct-lanes" data-ct="lanes">
      {newest.map((take) => (
        <Lane
          key={take.id} store={store} track={track} take={take} n={numbers.get(take.id) ?? 0} span={span} canWrite={canWrite}
          plays={take.id === plays} soloing={take.id === soloTake} onPlay={() => onPlayTake(take)}
        />
      ))}
    </ol>
  );
}

function Lane({ store, track, take, n, span, canWrite, plays, soloing, onPlay }: {
  store: LibraryStore; track: Doc<TrackDoc>; take: Doc<TakeDoc>; n: number; span: LaneSpan; canWrite: boolean; plays: boolean; soloing: boolean; onPlay: () => void;
}) {
  const t = useT();
  const analysis = useAnalysisState(take.id);
  const [editing, setEditing] = useState(false);
  const d = take.doc;
  const len = d.samples / d.sampleRate;
  const fail = (e: unknown) => toast(errorWords(e, t), { kind: 'error' });
  const x = ((d.at - span.from) / (span.to - span.from)) * 1000;
  const w = Math.max(4, (len / (span.to - span.from)) * 1000);
  const bleedPct = d.bleed === undefined ? 0 : Math.round(d.bleed.correlation * 1000) / 10;
  const bleedShown = d.bleed !== undefined && (d.bleed.removed || d.bleed.correlation >= 0.05);
  const analysisShown = analysis !== null && analysis !== 'done';

  const drop = async () => {
    const yes = await ask({ title: t('cantoriumRecord.lanes.deleteTitle', { n }), body: t('cantoriumRecord.lanes.deleteBody'), confirm: t('common.delete'), danger: true });
    if (yes) await deleteTake(store, take.id).catch(fail);
  };

  return (
    <li className={`ct-lane${plays ? ' is-playing' : ''}`} data-ct="lane" data-take={take.id}>
      <button type="button" className={`wk-icon-btn${soloing ? ' is-on' : ''}`} aria-label={t('cantoriumRecord.lanes.play', { n })} title={t('cantoriumRecord.lanes.play', { n })} onClick={onPlay}>
        <Icon name={soloing ? 'pause' : 'play'} />
      </button>
      <span className="ct-lane-n">{t('cantoriumRecord.lanes.number', { n })}</span>
      <svg className="ct-lane-bar" viewBox="0 0 1000 10" preserveAspectRatio="none" aria-hidden="true">
        <rect className="ct-lane-span" x="0" y="0" width="1000" height="10" />
        <rect className="ct-lane-take" x={x} y="1" width={w} height="8" />
      </svg>
      <span className="ct-lane-meta ct-quiet">
        {t('cantoriumRecord.lanes.meta', { at: d.at < 0 ? `−${clockLabel(-d.at)}` : clockLabel(d.at), length: clockLabel(len) })}
        {d.clipped ? ` · ${t('cantoriumRecord.lanes.clipped')}` : ''}
      </span>
      {/* The marks share one column, so a mark never moves the bar or the times of its lane (every lane of every track lines up). */}
      {(bleedShown || analysisShown || plays) && (
        <span className="ct-lane-marks">
          {bleedShown && (
            <span className={`wk-tag ct-bleed${d.bleed?.removed === true ? ' is-removed' : ''}`} title={t('cantoriumRecord.lanes.bleedHint')}>
              {d.bleed?.removed === true ? t('cantoriumRecord.lanes.bleedRemoved') : t('cantoriumRecord.lanes.bleed', { percent: bleedPct })}
            </span>
          )}
          {analysisShown && <span className="wk-tag ct-analysis" data-state={analysis}>{t(`cantoriumRecord.lanes.analysis.${analysis}`)}</span>}
          {plays && <span className="wk-tag ct-plays">{t('cantoriumRecord.lanes.plays')}</span>}
        </span>
      )}
      {editing ? (
        <input
          className="ct-lane-note" autoFocus defaultValue={d.note ?? ''} aria-label={t('cantoriumRecord.lanes.note')}
          onBlur={(e) => { setEditing(false); const v = e.target.value.trim(); if (v !== (d.note ?? '')) void updateTake(store, take.id, { note: v === '' ? undefined : v }).catch(fail); }}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setEditing(false); }}
        />
      ) : (
        d.note !== undefined && <span className="ct-lane-text">{d.note}</span>
      )}
      {canWrite && (
        <MenuButton
          label={t('cantoriumRecord.lanes.menu', { n })}
          items={[
            { label: t('cantoriumRecord.lanes.editNote'), icon: 'edit', onSelect: () => setEditing(true) },
            !plays && track.doc.comp === undefined && { label: t('cantoriumRecord.lanes.usePlay'), icon: 'check', onSelect: () => void updateTrack(store, track.id, { active: take.id }).catch(fail) },
            { label: t('common.delete'), icon: 'trash', danger: true, onSelect: () => void drop() }
          ]}
        />
      )}
    </li>
  );
}
