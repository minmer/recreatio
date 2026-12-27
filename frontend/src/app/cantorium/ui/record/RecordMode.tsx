/**
 * 2026-12-25 — NAGRYWANIE, THE RECORD MODE (documentation/CANTORIUM.md "Recording engine", "Live help while singing", order §1,
 * §7, §8): the input (device, channel, output) with its meter and the gain advice; the tracks with arm and monitor and their take
 * lanes; what the headphones play while singing (the singer's choice, kept per device: `hearing.ts`, `HeadphonePanel.tsx`) and the
 * take's options (count-in and pre-roll from the session, punch and cycle in the loop region, auto-stop); the room tone before the
 * first take; the live karaoke line of the armed voice while singing; after a take it plays at once over the other voices and is
 * kept or discarded (`AfterTake.tsx`, `Decide.tsx`); what still waits from earlier stands below.
 *
 * A take: the rig waits until the input has settled (1.5 s after opening), plans the take from the playhead or the loop region
 * (`recordPlan.ts` → `engine/transport.ts` `planTake`), builds the headphone sources (`rig.ts`), starts mix and recording on the same
 * context time (`engine/takeRun.ts`), and lets the transport follow it. The take id is held (`inFlight.ts`) until it waits for its
 * decision (`undecided.ts`); its chunks stay on this device until every lane is decided and what was kept is in the studio. Playback outside takes is the mode's transport driver (`rig.ts` `SessionPlayback`).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../../../core/i18n';
import { micSettings, watchMic } from '../../../core/mic';
import type { TimedNote } from '../../../music/score/score';
import { Icon } from '../../../ui/icons';
import { targetsOf } from '../../analysis/inputs';
import { rowName } from '../rowNames';
import { detectCaps } from '../../engine/caps';
import type { MixSource } from '../../engine/headphoneMix';
import { startTake, type TakeRun } from '../../engine/takeRun';
import { outputDelayS, planTake, sessionAt, type TakePlan } from '../../engine/transport';
import type { Doc } from '../../store/docs';
import type { DeviceProfile, TakeDoc } from '../../store/model';
import { sessionTracks, updateSession } from '../../store/sessions';
import { sungAs } from '../../store/sung';
import { resample } from '../../dsp/resample';
import { loadChoice, saveChoice, type DeviceChoice } from '../devices/choice';
import { errorWords } from '../errors';
import { useStudioIndex, type ModeProps } from '../modeProps';
import { DEVICES, studioPath } from '../paths';
import { scoreSeconds, timelineOf, useSessionScore } from '../session/sessionScore';
import { transportOf, useTransport } from '../session/transport';
import { voiceClass, voiceSlot } from '../voices';
import { AfterTake } from './AfterTake';
import { UndecidedBox } from './Decide';
import { HeadphonePanel } from './HeadphonePanel';
import { loadHearing, playbackLevels, saveHearing, takeLevels, type Hearing } from './hearing';
import { holdTake, releaseTake } from './inFlight';
import { InputBar } from './InputBar';
import { Karaoke, type LiveLine } from './Karaoke';
import { InputMeter } from './Meters';
import { requestFor, sessionTimeOfTake } from './recordPlan';
import { headphoneSources, playingTake, RecordRig, SessionPlayback, sourcesEnd, type BaseSource } from './rig';
import { heardSources, sourceOf, useBase } from '../session/baseVoices';
import { BaseRows } from './BaseRows';
import { RoomToneStep } from './RoomToneStep';
import { DEFAULT_OPTIONS, TakeOptionsPanel, type TakeOptions } from './TakeOptions';
import { TrackRows, laneSpan } from './TrackRows';
import { register, restore, resume, type Undecided, type UndecidedLane } from './undecided';

interface Recording {
  readonly run: TakeRun;
  readonly plan: TakePlan;
  readonly takeId: string;
  readonly track: string;
  readonly profile: DeviceProfile;
  readonly sources: readonly MixSource[];
}

const takeIdOf = (): string => (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now().toString(16)}-0000-4000-8000-${Math.random().toString(16).slice(2, 14).padEnd(12, '0')}`);

export function RecordMode({ studio, sessionId, canWrite }: ModeProps) {
  const t = useT();
  const store = studio.store;
  const index = useStudioIndex(store);
  const session = index.sessions.get(sessionId)?.doc ?? null;
  const tracks = sessionTracks(store, sessionId);
  const load = useSessionScore(store, session);
  const score = load.state === 'ready' ? load.score : null;
  const timeline = useMemo(() => (session === null ? null : timelineOf(session, score)), [session, score]);
  const end = session === null || session.mode === 'free' || score === null || timeline === null ? Number.POSITIVE_INFINITY : scoreSeconds(timeline);
  const tr = transportOf(sessionId);
  const ts = useTransport(tr);
  const phone = useMemo(() => detectCaps().phone, []);

  const [choice, setChoice] = useState<DeviceChoice>(() => loadChoice());
  const [rig, setRig] = useState<RecordRig | null>(null);
  const rigRef = useRef<RecordRig | null>(null);
  rigRef.current = rig;
  const [armed, setArmed] = useState<string | null>(null);
  const [hearing, setHearingNow] = useState<Hearing>(() => loadHearing());
  const setHearing = useCallback((h: Hearing) => { setHearingNow(h); saveHearing(h); }, []);
  const monitor = hearing.me;
  const levels = takeLevels(hearing);
  const [options, setOptions] = useState<TakeOptions>(DEFAULT_OPTIONS);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [after, setAfter] = useState<Undecided | null>(null);
  const [skipTone, setSkipTone] = useState(false);
  const [warnings, setWarnings] = useState<readonly string[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const [solo, setSolo] = useState<Doc<TakeDoc> | BaseSource | null>(null);
  const base = useBase();
  /** A new recording that plays over the other voices. */
  const [draft, setDraft] = useState<{ readonly group: Undecided; readonly lane: UndecidedLane } | null>(null);
  const line = useRef<LiveLine>({ points: [] });

  /* The armed track: the chosen (or last recorded) one while it exists, else the first without takes, else the first. */
  const armedTrack = tracks.find((x) => x.id === armed) ?? tracks.find((x) => x.doc.takes.length === 0) ?? tracks[0];
  const armedId = armedTrack?.id ?? null;

  /* -- the rig ------------------------------------------------------------------------------------------------------------------ */

  const open = useCallback(async (c: DeviceChoice = choice): Promise<RecordRig> => {
    setFailed(null);
    const old = rigRef.current;
    if (old !== null) { setRig(null); rigRef.current = null; await old.close().catch(() => undefined); }
    try {
      const made = await RecordRig.open(c, phone ? 'port' : undefined);
      rigRef.current = made;
      setRig(made);
      return made;
    } catch (e) {
      setFailed(errorWords(e, t));
      throw e;
    }
  }, [choice, phone, t]);

  const close = useCallback(() => {
    const r = rigRef.current;
    rigRef.current = null;
    setRig(null);
    if (r !== null) void r.close().catch(() => undefined);
  }, []);

  useEffect(() => () => { const r = rigRef.current; rigRef.current = null; if (r !== null) void r.close().catch(() => undefined); }, []);

  const changeChoice = (c: DeviceChoice) => {
    setChoice(c);
    saveChoice(c);
    if (rigRef.current !== null) void open(c).catch(() => undefined);
  };

  /* The soft monitor ("my voice") follows the choice and its level. */
  useEffect(() => {
    if (rig === null) return;
    if (monitor) rig.monitor.start(hearing.meDb, 0.15); else rig.monitor.stop();
  }, [rig, monitor, hearing.meDb]);

  /* The click is the session's metronome: the same as the transport bar's button (SessionScreen.tsx). */
  const setClick = (on: boolean) => {
    tr.setMetronome(on);
    if (canWrite && session !== null) {
      void updateSession(store, sessionId, { settings: { ...session.settings, click: { ...session.settings.click, on } } }).catch((e: unknown) => setFailed(errorWords(e, t)));
    }
  };

  /* -- playback outside takes (the transport driver) ------------------------------------------------------------------------- */

  const heard = playbackLevels(hearing);
  const now0 = { session, tracks, score, timeline, end, levels: heard, solo, draft, base: heardSources(base) };
  const live = useRef(now0);
  live.current = now0;
  const playback = useMemo(() => new SessionPlayback(
    () => { const r = rigRef.current; return r === null ? null : { ctx: r.rec.ctx, out: r.rec.out }; },
    async (from, sr) => {
      const v = live.current;
      if (v.session === null || v.timeline === null) return { list: [], end: v.end };
      const list = await headphoneSources({
        store, session: v.session, tracks: v.tracks, score: v.score, timeline: v.timeline, armed: v.draft?.group.track ?? null, sr, levels: v.draft === null ? v.levels : { ...v.levels, ownGuideDb: null, ownTakeDb: null },
        metronome: tr.state().metronome, from, end: v.end, base: v.base, ...(v.solo === null ? {} : { solo: v.solo })
      });
      if (v.draft !== null) {
        const { group, lane } = v.draft, rate = group.take.sr, mono = lane.channels[0] ?? new Float32Array(0);
        list.push({ id: `take:${lane.id}`, kind: 'track', at: lane.at, levelDb: 0, pan: 0, audio: [rate === sr ? mono : resample(mono, rate, sr)] });
        return { list, end: lane.at + mono.length / rate };
      }
      const stop = v.solo === null || 'sound' in v.solo ? sourcesEnd(list, sr, v.end) : v.solo.doc.at + v.solo.doc.samples / v.solo.doc.sampleRate;
      return { list, end: stop };
    }
  ), [store, tr]);
  useEffect(() => {
    const off = tr.setDriver(playback);
    return () => { off(); playback.dispose(); };
  }, [tr, playback]);
  /* What a button started plays until it ends; a stop that only makes room for it, or a seek, does not take it away. */
  const silent = !ts.playing && !ts.starting;
  useEffect(() => { if (silent) { setSolo(null); setDraft(null); } }, [silent]);

  /* What a closed tab left waits here again; what could not be uploaded is tried again when the network is back. */
  useEffect(() => {
    void restore(store, sessionId, canWrite);
    const on = () => { if (canWrite) void resume(store, sessionId); };
    window.addEventListener('online', on);
    return () => window.removeEventListener('online', on);
  }, [store, sessionId, canWrite]);

  const playDraft = useCallback((group: Undecided, lane: UndecidedLane) => {
    const now = live.current.draft?.lane.id === lane.id && tr.state().playing;
    tr.stop();
    if (now) return;
    setSolo(null);
    setDraft({ group, lane });
    live.current = { ...live.current, solo: null, draft: { group, lane } };
    const words = group.about.words ?? group.take.journal.plan?.plan.punch ?? null;
    void tr.listen(Math.max(0, words === null ? lane.at : words.from - 1));
  }, [tr]);

  const playTake = (take: Doc<TakeDoc>) => {
    if (solo?.id === take.id && ts.playing) { tr.stop(); return; }
    tr.stop();
    setSolo(take);
    setDraft(null);
    live.current = { ...live.current, solo: take, draft: null };
    void tr.play(Math.max(0, take.doc.at));
  };

  const playBase = (one: BaseSource) => {
    const again = solo?.id === one.id && ts.playing;
    tr.stop();
    if (again) return;
    setSolo(one);
    setDraft(null);
    live.current = { ...live.current, solo: one, draft: null };
    void tr.play(ts.back ?? ts.position);
  };

  /* -- a take -------------------------------------------------------------------------------------------------------------------- */

  const record = async () => {
    if (session === null || timeline === null || armedTrack === undefined || recording !== null) return;
    setFailed(null);
    setWarnings([]);
    setAfter(null);
    /* The track stays armed after its take: a retake is the common next step. */
    setArmed(armedTrack.id);
    tr.stop();
    let r: RecordRig;
    try {
      r = rigRef.current ?? await open();
      await r.settle();
    } catch {
      return;
    }
    const profile = r.profile;
    /* Where the take began: the playhead goes back there afterwards, ready for the retake. Heard in between (the take before this one):
       the place where the singer stood, not where the listening has got to. */
    const from = ts.back ?? ts.position;
    const plan = planTake(requestFor(timeline, end, session.settings, {
      from, loop: ts.loop, punch: options.punch, cycle: options.cycle, passes: options.passes, reference: levels.reference
    }));
    const takeId = takeIdOf();
    let run: TakeRun;
    let sources: MixSource[];
    holdTake(takeId);
    try {
      sources = await headphoneSources({ store, session, tracks, score, timeline, armed: armedTrack.id, sr: r.sr, levels, metronome: ts.metronome, from: plan.playFrom, end, plan, base: live.current.base });
      r.player.setSources(sources);
      line.current.points = [];
      run = await startTake(r.rec, r.player, plan, {
        takeId, profile, live: { a4: session.settings.a4 }, session: sessionId, track: armedTrack.id, about: { sung: sungAs(armedTrack.doc) }, ...(options.silenceS > 0 ? { silenceStopS: options.silenceS } : {})
      });
    } catch (e) {
      releaseTake(takeId);
      setFailed(errorWords(e, t));
      return;
    }
    const cap = r.rec.capture;
    const startAt = run.handle.startAt;
    const offLevels = cap.levels.on((ev) => {
      if (ev.takeId !== takeId) return;
      for (const p of ev.pitch) line.current.points.push({ s: sessionTimeOfTake(plan, run.t0, startAt, profile.latencyMs, p.t), cents: p.cents });
    });
    const offPitch = cap.pitchOff.on((id) => { if (id === takeId) setWarnings((w) => [...w, t('cantoriumEngine.live.off')]); });
    const offWarn = cap.warnings.on((w) => { if (w.takeId === takeId || w.takeId === '') setWarnings((all) => (all.includes(t(w.key)) ? all : [...all, t(w.key)])); });
    /* The Android app: left or silenced, the phone delivers silence — the take ends there, or says so. */
    const offMic = watchMic({
      left: () => { setWarnings((all) => [...all, t('cantoriumRecord.record.micLeft')]); void run.stop().catch(() => undefined); },
      silenced: (now) => { if (now) setWarnings((all) => (all.includes(t('cantoriumRecord.record.micSilenced')) ? all : [...all, t('cantoriumRecord.record.micSilenced')])); }
    });
    let ended = false;
    /* The playhead shows what the singer hears: the scheduled time less the output latency the browser reports. */
    tr.follow({ now: () => (ended ? null : sessionAt(plan, r.rec.ctx.currentTime - run.t0 - outputDelayS(r.rec.ctx)).session), stop: () => { void run.stop().catch(() => undefined); } }, true);
    setRecording({ run, plan, takeId, track: armedTrack.id, profile, sources });

    let fin: Awaited<TakeRun['finished']>;
    try {
      fin = await run.finished;
    } catch (e) {
      ended = true;
      offLevels(); offPitch(); offWarn(); offMic();
      releaseTake(takeId);
      setRecording(null);
      setFailed(errorWords(e, t));
      return;
    }
    ended = true;
    offLevels(); offPitch(); offWarn(); offMic();
    setRecording(null);
    /* The followed take has ended: stop following, then stand where the take began. */
    tr.stop();
    tr.seek(from);
    const made = register(store, fin, { session: sessionId, track: armedTrack.id, profile, sources });
    releaseTake(takeId);
    setAfter(made);
    /* It plays at once, over the other voices; of several passes the singer picks one. */
    if (made !== null && made.lanes.length === 1) playDraft(made, made.lanes[0]!);
  };

  const stop = () => { if (recording !== null) void recording.run.stop().catch(() => undefined); };

  /* -- drawing -------------------------------------------------------------------------------------------------------------------- */

  const notes = useMemo((): readonly TimedNote[] => (armedTrack === undefined ? [] : targetsOf(score, sungAs(armedTrack.doc))), [score, armedTrack?.doc.part, armedTrack?.doc.transpose]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = useCallback(() => tr.now(), [tr]);
  const allTakes = tracks.flatMap((x) => x.doc.takes.map((id) => index.takes.get(id)).filter((d): d is Doc<TakeDoc> => d !== undefined));
  const span = laneSpan(allTakes, end);

  if (session === null || timeline === null) return null;
  const busy = recording !== null;
  const playing = ts.playing ? draft?.lane.id ?? null : null;
  const armedIndex = armedTrack === undefined ? 0 : tracks.findIndex((x) => x.id === armedTrack.id);
  const slot = armedTrack === undefined ? 1 : voiceSlot(armedTrack.doc, armedIndex);
  const armedName = armedTrack === undefined ? '' : rowName(t, index, armedTrack.id);
  const takeNo = (armedTrack?.doc.takes.length ?? 0) + 1;
  const showTone = canWrite && session.roomTone === undefined && !skipTone && recording === null;
  const hasLoop = ts.loop !== null;
  const phoneSettings = micSettings();

  return (
    <div className="ct-record" data-ct="record-mode">
      {phone && <p className="wk-note ct-calm">{t('cantoriumRecord.record.phone')}</p>}
      {!canWrite && <p className="wk-note">{t('cantoriumRecord.record.readOnly')}</p>}

      <div className="ct-record-top">
        <InputBar
          choice={choice} onChoice={changeChoice} rig={rig} onOpen={async () => { await open(); }} onClose={close}
          devicesHref={studioPath(studio.library.libraryId, DEVICES)} busy={busy}
        />
        <InputMeter rec={rig?.rec ?? null} />
      </div>

      {showTone && <RoomToneStep rig={rig} store={store} sessionId={sessionId} onOpen={() => open()} onSkip={() => setSkipTone(true)} />}

      <div className="ct-record-bar" data-ct="record-bar">
        {recording === null ? (
          <button
            type="button" className="wk-btn ct-rec" disabled={!canWrite || armedTrack === undefined || busy}
            onClick={() => void record()} data-ct="record"
          >
            <span className="ct-rec-dot" aria-hidden="true" /> {t('cantoriumRecord.record.record', { name: armedName, n: takeNo })}
          </button>
        ) : (
          <button type="button" className="wk-btn ct-rec is-on" onClick={stop} data-ct="stop">
            <Icon name="pause" /> {t('cantoriumRecord.record.stop')}
          </button>
        )}
        <span className="ct-quiet" role="status" aria-live="polite">
          {recording !== null
            ? t(recording.plan.cycle !== null ? 'cantoriumRecord.record.recordingCycle' : recording.plan.punch !== null ? 'cantoriumRecord.record.recordingPunch' : 'cantoriumRecord.record.recording', { name: armedName })
            : options.punch && hasLoop ? t('cantoriumRecord.record.willPunch') : options.cycle && hasLoop ? t('cantoriumRecord.record.willCycle') : t('cantoriumRecord.record.fromPlayhead')}
        </span>
      </div>

      {failed !== null && (
        <p className="wk-error" role="alert">
          {failed}
          {phoneSettings !== null && failed === t('cantoriumEngine.errors.permission') && <> <button type="button" className="wk-link-btn" onClick={phoneSettings}>{t('chat.compose.micSettings')}</button></>}
        </p>
      )}
      {warnings.map((w) => <p key={w} className="wk-note ct-warn" role="status">{w}</p>)}

      {score !== null && armedTrack !== undefined && (
        <Karaoke notes={notes} now={now} line={line.current} voiceClass={voiceClass(slot)} label={t('cantoriumRecord.karaoke.label', { name: armedName })} />
      )}
      {score === null && recording !== null && (
        <Karaoke notes={[]} now={now} line={line.current} voiceClass={voiceClass(slot)} label={t('cantoriumRecord.karaoke.label', { name: armedName })} />
      )}

      {after !== null && <AfterTake store={store} made={after} playing={playing} onPlay={playDraft} onAgain={() => void record()} onClose={() => setAfter(null)} canWrite={canWrite} />}
      {recording === null && <UndecidedBox store={store} session={sessionId} except={after === null ? [] : [after.takeId]} playing={playing} onPlay={playDraft} canWrite={canWrite} />}

      <HeadphonePanel
        hearing={hearing} onHearing={setHearing} click={ts.metronome} onClick={setClick} monitorWaits={rig === null} busy={recording !== null}
        offer={{
          score: score !== null,
          part: score !== null && armedTrack?.doc.part !== undefined,
          tracks: base.heard.size > 0 || tracks.some((x) => x.id !== armedId && playingTake(store, x) !== null),
          earlier: armedTrack !== undefined && playingTake(store, armedTrack) !== null
        }}
      />

      <TakeOptionsPanel
        options={options} onOptions={setOptions} hasLoop={hasLoop}
        countIn={session.settings.countInBars} preRoll={session.settings.preRollS} busy={recording !== null}
      />

      <BaseRows playing={ts.playing ? solo?.id ?? null : null} onPlay={(v) => playBase(sourceOf(v))} busy={busy} />

      <TrackRows
        store={store} sessionId={sessionId} tracks={tracks} score={score} armed={armedId} onArm={(id) => setArmed(id)}
        monitor={monitor} onMonitor={(on) => { setHearing({ ...hearing, me: on }); if (on && rigRef.current === null) void open().catch(() => undefined); }}
        canWrite={canWrite} busy={busy} span={span} onPlayTake={playTake} soloTake={ts.playing ? solo?.id ?? null : null}
      />
    </div>
  );
}

