/**
 * ORBIS — THE SOUND OF A STORY: the sound engine of the Cogita stories (`cogita/story/storySound.ts`: no gap between two voices, music under them,
 * the lock screen) with the rules of a story of Orbis (`sound.ts`).
 *
 *   plays      every step with a voice; a slide or a line then goes on by itself, after the pause where nobody speaks next
 *   waits      at a question, a choice and a good place to stop; and at a step without a voice, until the learner goes on
 *   ❚❚         reading in silence: nothing plays or turns by itself until ▶ or a tap on a sentence, also on the next steps
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';

import type { MediaDoc } from '../../../cogita/layers/layers';
import { createStageClock, Karaoke, useStageTime, type StageClock } from '../../../cogita/story/Karaoke';
import { back10, clampSpeed, clipLength, karaokePieces, OVERLAP, pauseOf, secondsToNext, SPEEDS, startSecond } from '../../../cogita/story/listenModel';
import { createStorySound, type JoinHow, type StorySound } from '../../../cogita/story/storySound';
import type { CogitaLibrary } from '../../../cogita/store';
import { useT } from '../../../core/i18n';
import { onPlaceOpen } from '../../../ui/geo/placePause';
import { Icon } from '../../../ui/icons';
import { Switch } from '../../../ui/Switch';
import type { StoryMedia } from '../../content/content';
import { musicAt, stepOf, type Walk } from '../../content/story';
import type { OpenStory } from '../../run/stories';
import { ahead, clipOf, surely, syncOf, waits, type Clip } from './sound';
import '../../../cogita/story/stage.css';

/* The same settings of this device as in the stories of Cogita and in the player of media. */
const MUSIC_KEY = 'cg-story-music', RATE_KEY = 'recreatio.media.rate';
const stored = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const keep = (key: string, v: string): void => { try { localStorage.setItem(key, v); } catch { /* until the page is closed */ } };
const noop = (): void => undefined;

/** As the sound engine knows a medium; the way to its bytes is `source`. */
const docOf = (m: StoryMedia): MediaDoc => ({ id: m.file!, name: m.name, mime: m.mime, duration: m.duration ?? null, size: m.bytes ?? null, file: { file: m.file!, type: 'audio', pieced: true, piece: 1, pieces: 1 } });

export interface StoryHearing {
  /** ❚❚, back ten seconds, the time, the speed; `null`: nobody speaks in this story. */
  readonly bar: ReactNode;
  readonly music: ReactNode;
  readonly note: ReactNode;
  /** The words, the spoken ones lit; `null`: shown like any text. */
  readonly follow: (text: string) => ReactNode | null;
  /** So many seconds until the page turns. */
  readonly countdown: ReactNode;
  /** A step that is only a film: it plays and goes on like a voice. */
  readonly plays: boolean;
  readonly filmOver: () => void;
  /** Something else is heard now (the sound of a question): the story waits. */
  readonly hush: (on: boolean) => void;
}

export function useStorySound({ open, walk, visit, resume, title, onNext, onSecond }: {
  readonly open: OpenStory; readonly walk: Walk;
  /** Another one for every visit of a step. */
  readonly visit: string;
  /** Where the first step goes on. */
  readonly resume: number; readonly title: string;
  readonly onNext: () => void; readonly onSecond: (second: number) => void;
}): StoryHearing {
  const t = useT();
  const { file, facts, medium } = open;
  const step = stepOf(file, walk.at), clip = clipOf(step, medium), pause = pauseOf(file.pause);
  const voices = file.steps.some((s) => clipOf(s, medium) !== null), tunes = file.steps.some((s) => medium(s.music) !== undefined);
  const film = medium(step?.video), filmOnly = clip === null && film !== undefined && step !== undefined && !waits(step);
  const sure = surely(file, walk, facts);

  const [held, setHeld] = useState(false);
  const [musicOn, setMusicOn] = useState(() => stored(MUSIC_KEY) !== 'off');
  const [speed, setSpeed] = useState(() => clampSpeed(Number(stored(RATE_KEY) ?? '1') || 1));
  const [playing, setPlaying] = useState(false);
  const [problem, setProblem] = useState<'blocked' | 'unreadable' | null>(null);
  /** A map lies over the story, or the sound of a question plays: everything waits. */
  const [mapped, setMapped] = useState(false), [hushed, setHushed] = useState(false), covered = mapped || hushed;
  useEffect(() => onPlaceOpen(() => { setMapped(true); return () => setMapped(false); }), []);
  const clock = useRef<StageClock>(createStageClock()).current;

  const audio = useRef<StorySound | null>(null), broken = useRef(false);
  const loaded = useRef<string | null>(null), ended = useRef<string | null>(null), turned = useRef<string | null>(null), shown = useRef<string | null>(null);
  const at = useRef<{ readonly visit: string; readonly second: number }>({ visit: '', second: 0 });
  const timer = useRef<number | undefined>(undefined);
  /** What is left of the wait before the page turns, while something holds it. */
  const turning = useRef<{ readonly visit: string; readonly until: number } | null>(null), rest = useRef<{ readonly visit: string; readonly left: number } | null>(null);
  const now = useRef({ step, clip, visit, held, covered, sure, onNext, onSecond });
  now.current = { step, clip, visit, held, covered, sure, onNext, onSecond };
  const listens = (): boolean => !now.current.held && !now.current.covered;
  const goesOn = (): boolean => listens() && now.current.step !== undefined && !waits(now.current.step);

  const unwait = () => { window.clearTimeout(timer.current); turning.current = null; rest.current = null; };
  const turnAfter = (its: string, ms: number) => {
    unwait();
    turning.current = { visit: its, until: performance.now() + ms };
    timer.current = window.setTimeout(() => { unwait(); if (now.current.visit === its && goesOn()) now.current.onNext(); }, ms);
  };
  const ensure = (): StorySound | null => {
    if (audio.current !== null || broken.current || (!voices && !tunes)) return audio.current;
    try {
      const made = createStorySound(null as unknown as CogitaLibrary, {
        onTime: (second) => { clock.set({ second, live: loaded.current }); if (loaded.current === now.current.visit) now.current.onSecond(second); },
        /* A moment before the end: where the next step surely speaks or is shown, its page comes now and this voice rings out under it. */
        onNearEnd: () => { const its = loaded.current; if (its === null || its !== now.current.visit || !goesOn() || now.current.sure === null) return; unwait(); turned.current = its; now.current.onNext(); },
        onEnded: () => {
          const its = loaded.current;
          setPlaying(false);
          ended.current = its;
          if (its === null || turned.current === its || its !== now.current.visit || !goesOn()) return;
          turnAfter(its, now.current.sure !== null && clipOf(now.current.sure, medium) !== null ? 0 : Math.round(pause * 1000));
        },
        onError: (reason) => { if (reason !== 'missing') setProblem(reason); },
        onPlaying: (p) => { setPlaying(p); if (p) setProblem((was) => (was === 'blocked' ? null : was)); }
      }, { source: async (_lib, media) => ({ url: await open.url(open.story.media.find((m) => m.file === media.file?.file)!), release: noop }) }, { lead: OVERLAP });
      made.setRate(speed);
      made.setMusicOn(musicOn);
      return audio.current = made;
    } catch { broken.current = true; return null; }
  };
  const play = (c: Clip, second: number, how: JoinHow = 'cut') => {
    const a = ensure(), its = now.current.visit;
    if (a === null) return;
    unwait();
    setProblem(null);
    loaded.current = its;
    ended.current = null;
    clock.set({ second, live: its });
    /* After a pause the engine holds until `resume`; a new voice is to be heard. */
    void a.play({ media: docOf(c.medium), from: c.from, to: c.to }, second, how)
      .then(() => (!a.playing && loaded.current === its && ended.current !== its && listens() ? a.resume() : undefined)).catch(noop);
  };

  useEffect(() => {
    const a = ensure();
    unwait();
    const how: JoinHow = turned.current !== null && turned.current === shown.current ? 'join' : 'cut';
    turned.current = null;
    shown.current = visit;
    if (a === null) return;
    const tune = medium(musicAt(file, walk));
    void a.music(tune === undefined ? null : docOf(tune)).catch(noop);
    a.metadata({ title });
    const second = startSecond('', { step: '', second: resume }, clip === null ? null : clipLength({ media: '', from: clip.from, to: clip.to }, clip.medium.duration ?? null));
    at.current = { visit, second };
    setProblem(null);
    if (clip !== null && !held && !covered) play(clip, second, how);
    else { void a.play(null, 0, how).catch(noop); loaded.current = null; ended.current = null; clock.set({ second, live: null }); setPlaying(false); }
  }, [visit]); // eslint-disable-line react-hooks/exhaustive-deps

  const hold = () => {
    now.current = { ...now.current, held: true };
    setHeld(true);
    unwait();
    turned.current = null;
    const a = audio.current;
    if (a === null) return;
    if (loaded.current === now.current.visit && ended.current !== loaded.current) at.current = { visit: now.current.visit, second: a.time() };
    a.pause();
  };
  const listen = (from?: number) => {
    now.current = { ...now.current, held: false };
    setHeld(false);
    const a = ensure(), { clip: c, visit: its } = now.current;
    if (a === null) return;
    void a.resume().catch(noop);
    if (c === null || now.current.covered) return;
    if (loaded.current === its && ended.current !== its) { if (from !== undefined) a.seek(from); return; }
    play(c, from ?? (ended.current !== its && at.current.visit === its ? at.current.second : 0));
  };
  const acts = useRef({ hold, listen });
  acts.current = { hold, listen };

  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const a = audio.current;
    if (covered) {
      if (turning.current !== null) { const left = Math.max(0, turning.current.until - performance.now()), its = turning.current.visit; unwait(); rest.current = { visit: its, left }; }
      turned.current = null;
      a?.pause();
      return;
    }
    if (held) return;
    if (rest.current !== null && rest.current.visit === visit) turnAfter(visit, rest.current.left);
    if (clip !== null && loaded.current !== visit && ended.current !== visit) play(clip, at.current.visit === visit ? at.current.second : 0); else void a?.resume().catch(noop);
  }, [covered]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const a = audio.current;
    if (a === null) return;
    a.actions({ play: () => acts.current.listen(), pause: () => acts.current.hold(), back10: () => a.seek(back10(a.time())), next: () => { const s = now.current.step; if (s !== undefined && s.type !== 'question' && s.type !== 'choice') now.current.onNext(); } });
    if (!held && !covered) { const files = ahead(file, walk, facts, medium); for (const f of files) a.prefetch(docOf(f.clip.medium), f.clip.from, f.ready, Math.max(2, files.length)); }
  }, [visit, held, covered]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { unwait(); audio.current?.dispose(); audio.current = null; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const word = t(playing ? 'cogitaStory.bar.pause' : 'cogitaStory.bar.play'), sync = syncOf(step);
  const length = clip === null ? null : clipLength({ media: '', from: clip.from, to: clip.to }, clip.medium.duration ?? null);
  return {
    hush: setHushed,
    plays: filmOnly && !held && !covered,
    filmOver: () => { if (goesOn()) turnAfter(visit, Math.round(pause * 1000)); },
    bar: !voices ? null : (
      <div className="cg-stage-bar" role="toolbar" aria-label={t('cogitaStory.bar.label')} data-ors-bar={held ? 'held' : 'listen'}>
        {clip !== null && (
          <>
            <button type="button" className="cg-round-btn mo-press" onClick={() => (playing ? hold() : listen())} aria-label={word} title={word} data-ors-play={playing ? 'playing' : 'stopped'}><Icon name={playing ? 'pause' : 'play'} /></button>
            <button type="button" className="cg-round-btn is-word mo-press" onClick={() => { const a = audio.current; if (a !== null && loaded.current === visit) a.seek(back10(a.time())); }} aria-label={t('cogitaStory.bar.back10Hint')} title={t('cogitaStory.bar.back10Hint')}>{t('cogitaStory.bar.back10')}</button>
            <Time clock={clock} visit={visit} />
          </>
        )}
        <select className="cg-stage-speed" value={speed} onChange={(e) => { const v = clampSpeed(Number(e.target.value)); keep(RATE_KEY, String(v)); setSpeed(v); audio.current?.setRate(v); }} aria-label={t('cogitaStory.bar.speed')} title={t('cogitaStory.bar.speed')}>
          {SPEEDS.map((r) => <option key={r} value={r}>{t('cogitaStory.bar.speedValue', { rate: r.toLocaleString(t.locale) })}</option>)}
        </select>
      </div>
    ),
    music: !tunes ? null : <Switch on={musicOn} onChange={(on) => { keep(MUSIC_KEY, on ? 'on' : 'off'); setMusicOn(on); audio.current?.setMusicOn(on); }} label={t('cogitaStory.bar.music')} />,
    note: held ? null : problem === 'blocked' ? <button type="button" className="wk-btn is-small" onClick={() => listen()} data-ors-blocked="">{t('cogitaStory.problem.blocked')}</button>
      : problem === 'unreadable' ? <p className="wk-note" role="status">{t('cogitaStory.problem.missing')}</p> : null,
    follow: (text) => {
      const pieces = sync.length === 0 || clip === null ? null : karaokePieces(text, sync);
      return pieces === null ? null : <Karaoke pieces={pieces} sync={sync} clock={clock} liveKey={visit} follow={!held} onTap={(span) => { const s = sync[span]; if (s !== undefined) listen(s.t[0]); }} />;
    },
    countdown: !playing || step === undefined || waits(step) || length === null ? null : <Countdown clock={clock} visit={visit} left={(second) => secondsToNext(length, second, speed, sure !== null, OVERLAP, pause)} />
  };
}

function Time({ clock, visit }: { readonly clock: StageClock; readonly visit: string }) {
  const now = useStageTime(clock);
  if (now.live !== visit) return null;
  const s = Math.max(0, Math.floor(now.second));
  return <span className="cg-muted cg-stage-time" data-ors-second={s}>{`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`}</span>;
}
function Countdown({ clock, visit, left }: { readonly clock: StageClock; readonly visit: string; readonly left: (second: number) => number | null }) {
  const t = useT(), now = useStageTime(clock), s = now.live === visit ? left(now.second) : null;
  return s === null ? null : <span className="orl-quiet">{t('orbisStory.turns', { count: s })}</span>;
}
