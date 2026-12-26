/**
 * 2026-12-25 — ĆWICZENIE, PRACTICE (documentation/CANTORIUM.md "Live help while singing", order §8): pick a session and a voice (or
 * sing freely), hear the guide of that voice (and the others, if wanted) with the click, and one's own voice live if wanted (the same
 * "my voice" choice as the record mode's, kept per device: `record/hearing.ts`), slower if wanted, and sing along: the live
 * pitch line runs over the voice's notes, and after each phrase its notes take the colour of how they were met, with a line of
 * words (`practiceScore.ts`). NOTHING IS STORED: the take is kept in memory only (`BeginOptions.memory`) and dropped at the end.
 * Phones included: the audio always passes by MessagePort (no shared memory needed), and nothing here needs a calibration — the
 * browser's latency estimate places the line.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../../../core/i18n';
import { watchMic } from '../../../core/mic';
import type { Score, TimedNote } from '../../../music/score/score';
import { timedNotes, voicesOf } from '../../../music/score/tempo';
import { Icon } from '../../../ui/icons';
import { PageHeader } from '../../../ui/PageHeader';
import { Switch } from '../../../ui/Switch';
import { WorkButton } from '../../../ui/WorkButton';
import { clickSource, countInSeconds, countInSource, guideSources, meterScore, type MixSource } from '../../engine/headphoneMix';
import { SoftMonitor } from '../../engine/monitor';
import { HeadphonePlayer } from '../../engine/player';
import { Recorder, type TakeHandle } from '../../engine/recorder';
import { outputDelayS, planTake, sessionAt, type TakePlan } from '../../engine/transport';
import { hashQuery } from '../../../routes';
import type { OpenStudio } from '../../store/studio';
import { loadChoice } from '../devices/choice';
import { errorWords } from '../errors';
import { useStudioIndex } from '../modeProps';
import { studioPath } from '../paths';
import { loadHearing, saveHearing } from '../record/hearing';
import { Karaoke, type LiveLine, type NoteMark } from '../record/Karaoke';
import { sessionTimeOfTake } from '../record/recordPlan';
import { deviceProfile } from '../record/rig';
import { DEFAULT_FREE, scoreSeconds, useSessionScore } from '../session/sessionScore';
import { voiceClass } from '../voices';
import { HIT_CENTS, NEAR_CENTS, phraseResult, phrasesOf, type PhraseResult } from './practiceScore';

const SPEEDS = [0.5, 0.75, 0.9, 1];
/** A free practice (no score) runs this long at most, s. */
const FREE_S = 300;
const FREE_BARS = 120;

interface Running {
  readonly rec: Recorder;
  readonly player: HeadphonePlayer;
  /** My voice, live (only when chosen). */
  readonly monitor: SoftMonitor | null;
  readonly handle: TakeHandle;
  readonly plan: TakePlan;
  readonly t0: number;
}

/** The score at another tempo (practice may be slower; recording never is). Pure. */
const atSpeed = (score: Score, speed: number): Score => (speed === 1 ? score : { ...score, tempo: score.tempo.map((p) => ({ ...p, bpm: p.bpm * speed })) });

const practiceId = (): string => `practice-${Date.now().toString(36)}`;

export function PracticePage({ studio }: { studio: OpenStudio }) {
  const t = useT();
  const index = useStudioIndex(studio.store);
  const sessions = [...index.sessions.values()].sort((a, b) => a.doc.title.localeCompare(b.doc.title, t.lang));
  const [sessionId, setSessionId] = useState<string>(() => hashQuery().get('sesja') ?? '');
  const session = sessionId === '' ? null : index.sessions.get(sessionId)?.doc ?? null;
  const load = useSessionScore(studio.store, session);
  const score = load.state === 'ready' ? load.score : null;
  const [voiceKey, setVoiceKey] = useState('');
  const [speed, setSpeed] = useState(1);
  const [guide, setGuide] = useState(true);
  const [others, setOthers] = useState(false);
  const [click, setClick] = useState(true);
  const [me, setMeNow] = useState(() => loadHearing().me);
  const setMe = (on: boolean) => { setMeNow(on); saveHearing({ ...loadHearing(), me: on }); };
  const [running, setRunning] = useState<Running | null>(null);
  const runRef = useRef<Running | null>(null);
  runRef.current = running;
  const [results, setResults] = useState<readonly PhraseResult[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const line = useRef<LiveLine>({ points: [] });
  const marks = useRef<Map<string, NoteMark>>(new Map());

  const voices = score === null ? [] : voicesOf(score);
  const voice = voices.find((v) => `${v.partId}/${v.voice}` === voiceKey) ?? voices[0];
  const slow = useMemo(() => (score === null ? null : atSpeed(score, speed)), [score, speed]);
  const notes = useMemo((): readonly TimedNote[] => (slow === null || voice === undefined ? [] : timedNotes(slow, voice.partId, voice.voice)), [slow, voice]);
  const phrases = useMemo(() => phrasesOf(notes), [notes]);
  const slot = Math.max(1, voices.findIndex((v) => v === voice) + 1);

  const stopNow = () => {
    const r = runRef.current;
    runRef.current = null;
    setRunning(null);
    if (r === null) return;
    r.player.stop();
    r.monitor?.dispose();
    void r.handle.stop().catch(() => undefined).finally(() => {
      void r.rec.capture.discard(r.handle.takeId).catch(() => undefined).finally(() => { r.player.dispose(); void r.rec.close(); });
    });
  };
  useEffect(() => () => stopNow(), []);

  /* After each phrase: score it once it lies 0.3 s behind the playhead. */
  useEffect(() => {
    if (running === null || phrases.length === 0) return undefined;
    let done = 0;
    const timer = setInterval(() => {
      const now = sessionAt(running.plan, running.rec.ctx.currentTime - running.t0).session;
      while (done < phrases.length && phrases[done]!.to + 0.3 < now) {
        const r = phraseResult(phrases[done]!, line.current.points);
        for (const n of r.notes) marks.current.set(n.id, n.mark);
        setResults((all) => [...all, r]);
        done += 1;
      }
      if (now > running.plan.end + 1) stopNow();
    }, 200);
    return () => clearInterval(timer);
  }, [running, phrases]);

  /* In the Android app the screen stays on while practising (a dark phone delivers silence). */
  useEffect(() => (running === null ? undefined : watchMic({})), [running]);

  const start = async () => {
    setFailed(null);
    setResults([]);
    marks.current = new Map();
    line.current.points = [];
    const choice = loadChoice();
    let rec: Recorder;
    try {
      rec = await Recorder.open({ inputId: choice.inputId, channels: [choice.channel], outputId: choice.outputId, path: 'port' });
    } catch (e) {
      setFailed(errorWords(e, t));
      throw e;
    }
    try {
      const sr = rec.sr;
      const free = session === null || slow === null;
      const timeline = free ? meterScore(DEFAULT_FREE.bpm * speed, DEFAULT_FREE.beats, DEFAULT_FREE.beatType, FREE_BARS) : slow;
      const a4 = session?.settings.a4 ?? 440;
      const end = free ? FREE_S : scoreSeconds(timeline);
      const settings = { click: { on: click, levelDb: session?.settings.click.levelDb ?? -18, sound: session?.settings.click.sound ?? 'wood' } } as const;
      const bars = session?.settings.countInBars ?? 1;
      const countIn = bars > 0 ? countInSeconds(timeline, 0, bars) : 0;
      const plan = planTake({ from: 0, end, preRollS: 0, countInS: countIn, tailS: 0.5 });
      const sources: MixSource[] = [];
      if (!free && slow !== null) {
        const chosen = voices.filter((v) => (v === voice ? guide : others));
        sources.push(...guideSources(slow, chosen.map((v) => ({ partId: v.partId, voice: v.voice, levelDb: v === voice ? -10 : -18, pan: 0 })), sr, { a4 }));
      }
      sources.push(clickSource(timeline, sr, 0, Math.min(end, FREE_S), settings));
      const ci = countInSource(timeline, bars, sr, plan, { click: { ...settings.click, on: true } });
      if (ci !== null) sources.push(ci);
      const player = new HeadphonePlayer(rec.ctx, rec.out);
      player.setSources(sources);
      const monitor = me ? new SoftMonitor(rec, choice.channel) : null;
      monitor?.start(loadHearing().meDb, 0.15);
      /* The input settles before the first counted sample (a stream's first half second can glitch). */
      await new Promise((r) => setTimeout(r, 1500));
      const t0 = Math.ceil((rec.ctx.currentTime + 0.25) * sr) / sr;
      player.playPlan(plan, t0);
      /* The same latency as a take: the calibration, else what a moved take taught, else the browser's estimate. */
      const latencyMs = deviceProfile(choice, sr, rec.latencyHintMs()).profile.latencyMs;
      const handle = await rec.record({ takeId: practiceId(), memory: true, at: t0 + plan.recordFrom, ...(plan.recordTo === null ? {} : { stopAt: t0 + plan.recordTo }), live: { a4 }, latencyMs, profile: null });
      rec.capture.levels.on((ev) => {
        if (ev.takeId !== handle.takeId) return;
        for (const p of ev.pitch) line.current.points.push({ s: sessionTimeOfTake(plan, t0, handle.startAt, latencyMs, p.t), cents: p.cents });
      });
      void handle.done.then(() => { if (runRef.current?.handle === handle) stopNow(); }, () => undefined);
      setRunning({ rec, player, monitor, handle, plan, t0 });
    } catch (e) {
      void rec.close();
      setFailed(errorWords(e, t));
      throw e;
    }
  };

  const now = () => {
    const r = runRef.current;
    return r === null ? 0 : sessionAt(r.plan, r.rec.ctx.currentTime - r.t0 - outputDelayS(r.rec.ctx)).session;
  };
  /** How far a phrase sat off on average, in words, or null when it was within the hit band. */
  const offWords = (cents: number | null): string | null => cents === null || Math.abs(cents) <= HIT_CENTS ? null
    : t(cents < 0 ? 'cantoriumRecord.practice.flat' : 'cantoriumRecord.practice.sharp', { cents: Math.abs(cents) });
  const total = results.reduce((s, r) => ({ hit: s.hit + r.hit, near: s.near + r.near, miss: s.miss + r.miss }), { hit: 0, near: 0, miss: 0 });

  return (
    <div className="ct-page ct-practice" data-ct="practice">
      <PageHeader
        title={t('cantoriumRecord.practice.title')} meta={t('cantoriumRecord.practice.lede')}
        actions={<a className="wk-btn wk-btn-quiet" href={studioPath(studio.library.libraryId)}>{t('cantorium.session.toStudio')}</a>}
      />
      <form className="wk-form ct-practice-pick" onSubmit={(e) => e.preventDefault()}>
        <fieldset className="ct-fieldset" disabled={running !== null}>
          <div className="ct-form-row">
            <label className="wk-field ct-grow">
              <span>{t('cantoriumRecord.practice.session')}</span>
              <select value={sessionId} onChange={(e) => { setSessionId(e.target.value); setVoiceKey(''); setResults([]); }} data-ct="practice-session">
                <option value="">{t('cantoriumRecord.practice.free')}</option>
                {sessions.map((s) => <option key={s.id} value={s.id}>{s.doc.title}</option>)}
              </select>
            </label>
            {voices.length > 0 && (
              <label className="wk-field ct-grow">
                <span>{t('cantoriumRecord.practice.voice')}</span>
                <select value={voice === undefined ? '' : `${voice.partId}/${voice.voice}`} onChange={(e) => { setVoiceKey(e.target.value); setResults([]); }}>
                  {voices.map((v) => <option key={`${v.partId}/${v.voice}`} value={`${v.partId}/${v.voice}`}>{v.name}</option>)}
                </select>
              </label>
            )}
            <label className="wk-field ct-narrow">
              <span>{t('cantoriumRecord.practice.speed')}</span>
              <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                {SPEEDS.map((s) => <option key={s} value={s}>{t('cantoriumRecord.practice.speedN', { pct: Math.round(s * 100) })}</option>)}
              </select>
            </label>
          </div>
          {voices.length > 0 && <Switch on={guide} onChange={setGuide} label={t('cantoriumRecord.practice.guide')} />}
          {voices.length > 1 && <Switch on={others} onChange={setOthers} label={t('cantoriumRecord.practice.others')} />}
          <Switch on={click} onChange={setClick} label={t('cantorium.settings.clickOn')} />
          <Switch on={me} onChange={setMe} label={t('cantoriumRecord.practice.me')} note={t('cantoriumRecord.tracks.monitorHint')} />
        </fieldset>
        {load.state === 'failed' && <p className="wk-error" role="alert">{errorWords(load.error, t)}</p>}
        {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
        <div className="wk-actions">
          {running === null
            ? <WorkButton label={t('cantoriumRecord.practice.start')} icon="mic" run={start} disabled={load.state === 'loading'} attrs={{ 'data-ct': 'practice-start' }} />
            : <button type="button" className="wk-btn" onClick={stopNow} data-ct="practice-stop"><Icon name="pause" /> {t('cantoriumRecord.practice.stop')}</button>}
        </div>
      </form>
      <p className="wk-note">{t('cantoriumRecord.practice.nothingStored')}</p>

      <Karaoke notes={notes} now={now} line={line.current} marks={marks} voiceClass={voiceClass(slot)} label={t('cantoriumRecord.karaoke.label', { name: voice?.name ?? t('cantoriumRecord.practice.free') })} />

      {phrases.length > 0 && (
        <section className="ct-practice-results" aria-live="polite" data-ct="practice-results">
          <p className="ct-quiet">{t('cantoriumRecord.practice.legend', { hit: HIT_CENTS, near: NEAR_CENTS })}</p>
          {results.length > 0 && <p><strong>{t('cantoriumRecord.practice.total', { hit: total.hit, near: total.near, miss: total.miss, count: total.hit + total.near + total.miss })}</strong></p>}
          <ol className="ct-phrases">
            {results.map((r) => (
              <li key={r.phrase.index} className="ct-phrase">
                {t('cantoriumRecord.practice.phrase', { n: r.phrase.index + 1, hit: r.hit, count: r.notes.length })}
                {offWords(r.meanCents) !== null && <span className="ct-quiet"> · {offWords(r.meanCents)}</span>}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
