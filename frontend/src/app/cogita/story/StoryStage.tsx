/**
 * 2026-12-13 — DIE BÜHNE EINER GESCHICHTE IM ABLAUF-SPIELER (documentation/cogita-stories/SPEC.md §2–§4, DESIGN.md §2.7, Paket P2).
 * <code>
 *   Kopf        wer spricht ("speaker": Name und Bild — "image" seiner Daten als Medium, sonst sein erstes Bildfeld)
 *   Bild        "image" + "alt" (ein Medium; `MediaImage`), Film "video" (der Medienspieler)
 *   Leiste      Lesen | Hören (je Gerät, jederzeit, die Stelle bleibt), ▶/❚❚ bzw. „Posłuchaj", −10 s, Geschwindigkeit, Musik an/aus
 *   Hören       spielt den Ausschnitt jedes Schrittes (sein "audio" oder sein Stück der langen Aufnahme), nach dem Ende und der Pause
 *               weiter; an Frage, Wahl, Vorhersage … ihr "audio", dann wartet er; ohne Ausschnitt wartet er auf „Dalej"
 *   Umblättern  (2026-12-21) die nächste Folie erscheint ½ s vor dem Ende des Ausschnitts; er spielt zu Ende, die nächste Erzählung
 *               beginnt erst danach (+ Pause) — `tail`
 *   Lesen       nichts spielt von selbst; „Posłuchaj" oder ein Tippen auf einen Satz (Mitlesen) spielt ab dort
 *   Musik       läuft über die Schritte ("music" … "music": null), leiser unter der Erzählung (der Ton macht es), Schalter je Gerät
 *   Odcinek     `story.paused` hält alles an, `story.second` beginnt den ersten Schritt dort, `onSecond`/`onMode` nach aussen
 * </code>
 * Ein Ablauf ohne Medien und ohne Odcinek bekommt nichts davon (keine Leiste, kein Ton) — er spielt wie bisher.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useT } from '../../core/i18n';
import type { Flow } from '../flow';
import type { GraphNode } from '../graph';
import { readEpisode, type Episode, type MediaDoc } from '../layers/layers';
import { MediaImage, showableImage } from '../media/MediaImage';
import type { StepScene } from '../lesson/lessonStep';
import { MediaPlayer, useMediaAccess } from '../media/MediaPlayer';
import { createStoryAudio, NEAR_END, type StoryAudio } from '../media/storyAudio';
import type { PublicEntity } from '../publish';
import type { CogitaLibrary } from '../store';
import { MediaView } from '../ui';
import { Icon } from '../../ui/icons';
import { Karaoke, createStageClock, useStageTime, type StageClock } from './Karaoke';
import {
  back10, clampSpeed, clipLength, flowHasMusic, flowHasSound, initialMode, karaokePieces, listenAction, longFileOf, musicOnStep, pauseOf,
  secondChanged, secondsToNext, slideDataOf, SPEEDS, startSecond, stepSound, turnsEarly, videoEndAction, type StepSound
} from './listenModel';
import { lookupOfLib, mediaDocOf, readStepMedia, type StoryMode, type StoryPlay } from './storyCore';
import './stage.css';

const MODE_KEY = 'cg-story-mode';
const MUSIC_KEY = 'cg-story-music';
/* Dieselbe Geschwindigkeit wie der Medienspieler (`media/MediaPlayer.tsx`). */
const RATE_KEY = 'recreatio.media.rate';

const stored = (key: string): string | null => { try { return globalThis.localStorage?.getItem(key) ?? null; } catch { return null; } };
const keep = (key: string, v: string): void => { try { globalThis.localStorage?.setItem(key, v); } catch { /* ohne Speicher: bis zum Neuladen */ } };
const noop = (): void => undefined;
/** Ist die Datei eines Mediums angehängt? */
const hasFile = (m: MediaDoc | null): m is MediaDoc => m !== null && m.file !== undefined;

type Problem = 'missing' | 'unreadable' | 'blocked';

export interface StageInput {
  readonly lib: CogitaLibrary | null;
  /** Der Ablauf, der läuft (in einem Abstecher der innere). */
  readonly flow: Flow;
  /** Der Schritt jetzt (`undefined`: zu Ende). */
  readonly node: GraphNode | undefined;
  /** Eindeutig je Besuch eines Schrittes (ein zweiter Besuch: neu). */
  readonly stepKey: string;
  readonly visited: readonly string[];
  readonly story: StoryPlay | undefined;
  /** „Wstecz" zeigt einen früheren Schritt: das Hören geht nicht von selbst weiter. */
  readonly viewingPast: boolean;
  /** Noch nichts getan (Öffnen, die gemerkte Stelle, ein spät geladener Lernender): `story.second` gilt beim Beginn des Schrittes. */
  readonly resumable: boolean;
  /** 2026-12-21 — das Hören geht nie von selbst weiter (eine Stunde, in der nur der Leiter weitergeht). */
  readonly holds?: boolean;
  /** Weiter über diesen Ausgang (der Spieler: `go`). */
  readonly onAdvance: (exit: string) => void;
  /** Ein Eintrag zum Zeigen (Kennung oder "@name"). */
  readonly entity: (ref: string) => PublicEntity | null;
  /** Für den Sperrbildschirm (der Name des Odcinek oder der Erzählung). */
  readonly title: string;
}

export interface Stage {
  /** Gibt es hier zu hören (oder ist es ein Odcinek)? Dann steht die Leiste da. */
  readonly active: boolean;
  readonly mode: StoryMode;
  /** Der Schritt geht nach dem Gesprochenen von selbst weiter. */
  readonly narrates: boolean;
  readonly scene: StepScene;
  /** Die Leiste für die Kopfzeile (Lesen | Hören, Spielen, −10 s, die Zeit) — `null`: keine. */
  readonly bar: ReactNode;
  /** Was selten gebraucht wird (Geschwindigkeit, Musik) — für „Aa"; `null`: nichts. */
  readonly extras: ReactNode;
  /** Was zu sagen ist (blockiert, keine Aufnahme) — unter der Kopfzeile; `null`: nichts. */
  readonly notes: ReactNode;
  /** In wie vielen Sekunden es von selbst weitergeht (beim Hören, solange der Ausschnitt spielt) — `null`: gar nicht. */
  readonly countdown: ((say: (seconds: number) => ReactNode) => ReactNode) | null;
  /** Sprecher, Bild und Film des Schrittes — `null`: nichts davon. */
  readonly top: ReactNode;
  /** Der Text einer Folie zum Mitlesen (`null`: keine Spannen passen — der Spieler zeigt ihn wie bisher). */
  readonly karaoke: (text: string) => ReactNode | null;
}

/** DIE BÜHNE: ein Haken für `FlowPlayer` (vor jedem frühen Zurück aufgerufen). */
export function useStoryStage(input: StageInput): Stage {
  const t = useT();
  const { lib, flow, node, stepKey, visited, story } = input;
  useMediaAccess(lib);
  const rev = lib?.revision ?? 0;
  const look = useMemo(() => (lib === null ? null : lookupOfLib(lib)), [lib, rev]); // eslint-disable-line react-hooks/exhaustive-deps
  const slideOf = useMemo(() => (n: Pick<GraphNode, 'type' | 'config'>) => (look === null ? null : slideDataOf(n, look.entity)), [look]);
  const episode = useMemo((): Episode | null => {
    if (lib === null || story === undefined) return null;
    const d = lib.docs('episode').find((x) => x.id === story.episode);
    return d === undefined ? null : readEpisode(d.id, d.data);
  }, [lib, rev, story?.episode]); // eslint-disable-line react-hooks/exhaustive-deps
  const long = useMemo(() => (lib === null ? null : longFileOf(episode, flow.graph.nodes, mediaDocOf(lib, episode?.media)?.duration ?? null)), [lib, rev, episode, flow]); // eslint-disable-line react-hooks/exhaustive-deps
  /* S15 — ein Medium ist erst zu hören, wenn seine Datei angehängt ist (sonst: wie ohne Ton, kein Fehler). */
  const playable = useMemo(() => (ref: string) => lib !== null && hasFile(mediaDocOf(lib, ref)), [lib, rev]); // eslint-disable-line react-hooks/exhaustive-deps
  const active = useMemo(() => story !== undefined || flowHasSound(flow.graph.nodes, slideOf, long, playable), [story !== undefined, flow, slideOf, long, playable]); // eslint-disable-line react-hooks/exhaustive-deps
  const hasMusic = useMemo(() => active && flowHasMusic(flow.graph.nodes, slideOf, playable), [active, flow, slideOf, playable]);
  const sound: StepSound | null = useMemo(() => (node === undefined ? null : stepSound(node, slideOf(node), long, playable)), [node, slideOf, long, playable]);
  const pause = pauseOf(episode?.pause);

  const [mode, setModeState] = useState<StoryMode>(() => initialMode(story?.mode, stored(MODE_KEY)));
  const [musicOn, setMusicOn] = useState(() => stored(MUSIC_KEY) !== 'off');
  const [speed, setSpeed] = useState(() => clampSpeed(Number(stored(RATE_KEY) ?? '1') || 1));
  const [playing, setPlaying] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [silent, setSilent] = useState(false);
  const clock = useRef<StageClock>(createStageClock()).current;
  const paused = story?.paused === true;

  /* Der Ton und was er gerade trägt — Rückrufe lesen immer das Neueste (`now`). */
  const audio = useRef<StoryAudio | null>(null);
  const unavailable = useRef(false);
  const loaded = useRef<string | null>(null);
  const endedOn = useRef<string | null>(null);
  const pending = useRef<{ key: string; second: number }>({ key: '', second: 0 });
  const timer = useRef<number | null>(null);
  /** Ein Ausschnitt klingt aus, während schon der nächste Schritt dasteht: `from` der alte, `to` der neue (sobald er da ist), `start` was danach spielt. */
  const tail = useRef<{ readonly from: string; to: string | null; start: number | null } | null>(null);
  const sent = useRef<number | null>(null);
  const musicNow = useRef<string | null>(null);
  const walked = useRef<{ flow: string; length: number } | null>(null);
  const now = useRef({ input, sound, mode, paused, pause });
  now.current = { input, sound, mode, paused, pause };

  const clearTimer = () => { if (timer.current !== null) { window.clearTimeout(timer.current); timer.current = null; } };
  const ensure = (): StoryAudio | null => {
    if (audio.current !== null) return audio.current;
    if (lib === null || unavailable.current || !active) return null;
    try {
      audio.current = createStoryAudio(lib, {
        onTime: (second) => {
          clock.set({ second, live: loaded.current });
          const n = now.current;
          const step = n.input.node?.id;
          if (step !== undefined && loaded.current === n.input.stepKey && secondChanged(sent.current, second)) { sent.current = second; n.input.story?.onSecond?.(step, second); }
        },
        onNearEnd: () => {
          const key = loaded.current;
          const n = now.current;
          if (key === null || key !== n.input.stepKey || n.sound === null || n.input.node === undefined || n.paused || n.input.viewingPast || n.input.holds === true) return;
          const act = listenAction(n.sound, 'clipEnded', n.mode, n.pause);
          if (act.kind !== 'advance' || !turnsEarly(n.input.flow.graph, n.input.node.id, act.exit)) return;
          clearTimer();
          tail.current = { from: key, to: null, start: null };
          n.input.onAdvance(act.exit);
        },
        onEnded: () => {
          const key = loaded.current;
          setPlaying(false);
          const n = now.current;
          const out = tail.current;
          if (out !== null) {
            /* Der alte Ausschnitt ist ausgeklungen: nach der Pause die Erzählung des Schrittes, der schon dasteht. */
            tail.current = null;
            loaded.current = null;
            endedOn.current = null;
            clock.set({ second: out.start ?? 0, live: null });
            if (out.start === null || out.to === null) return;
            const start = out.start;
            clearTimer();
            timer.current = window.setTimeout(() => {
              timer.current = null;
              const m = now.current;
              if (m.input.stepKey === out.to && m.mode === 'listen' && !m.paused && !m.input.viewingPast) playStep(start);
            }, Math.round(n.pause * 1000));
            return;
          }
          endedOn.current = key;
          if (key === null || key !== n.input.stepKey || n.sound === null || n.paused || n.input.viewingPast || n.input.holds === true) return;
          const act = listenAction(n.sound, 'clipEnded', n.mode, n.pause);
          if (act.kind !== 'advance') return;
          clearTimer();
          timer.current = window.setTimeout(() => {
            timer.current = null;
            const m = now.current;
            if (m.input.stepKey === key && m.mode === 'listen' && !m.paused && !m.input.viewingPast) m.input.onAdvance(act.exit);
          }, act.delay);
        },
        /* Eine fehlende Datei (S15: noch nicht angehängt) ist kein Fehler — nur eine unlesbare oder ein verweigertes Spielen. */
        onError: (reason) => { if (reason !== 'missing') setProblem(reason); },
        onPlaying: (p) => setPlaying(p)
      });
      return audio.current;
    } catch {
      /* Der Ton ist (noch) nicht gebaut oder hier nicht möglich: lesen geht immer. */
      unavailable.current = true;
      setSilent(true);
      return null;
    }
  };

  /** Den Ausschnitt dieses Schrittes ab `second` spielen. */
  const playStep = (second: number) => {
    const a = ensure();
    const s = now.current.sound;
    if (a === null || s === null || s.clip === null || lib === null) return;
    const doc = mediaDocOf(lib, s.clip.media);
    if (doc === null) { setProblem('missing'); void a.play(null).catch(noop); loaded.current = null; return; }
    clearTimer();
    tail.current = null;
    setProblem(null);
    const key = now.current.input.stepKey;
    loaded.current = key;
    endedOn.current = null;
    clock.set({ second, live: key });
    /* Nach einem `pause()` (Knopf, Sperrbildschirm, Haltepunkt) hält der Ton an, bis `resume()` — ein neuer Ausschnitt soll aber spielen. */
    void a.play({ media: doc, from: s.clip.from, to: s.clip.to }, second)
      .then(() => { if (!a.playing && loaded.current === key && endedOn.current !== key && !now.current.paused) return a.resume(); return undefined; })
      .catch(noop);
  };

  /* Ein neuer Schritt: die Musik des Weges, die Erzählung von vorn (oder von der gemerkten Sekunde). */
  useEffect(() => {
    if (!active) return;
    clearTimer();
    const a = ensure();
    if (a === null) return;
    sent.current = null;
    /* Von selbst umgeblättert: der alte Ausschnitt klingt noch aus. Jeder andere Wechsel (Dalej, ein Sprung) beendet ihn. */
    if (tail.current !== null && tail.current.to !== null) tail.current = null;
    if (tail.current !== null) tail.current.to = stepKey;
    if (node === undefined && tail.current !== null) return;
    if (node === undefined) { void a.play(null).catch(noop); loaded.current = null; clock.set({ second: 0, live: null }); setPlaying(false); return; }
    const byId = new Map(flow.graph.nodes.map((n) => [n.id, n] as const));
    const w = walked.current;
    const refold = w === null || (w.flow === flow.id && visited.length < w.length);
    musicNow.current = musicOnStep(musicNow.current, node.id, visited, refold, (s) => { const n = byId.get(s); return n === undefined ? {} : readStepMedia(n.config, slideOf(n)); });
    walked.current = { flow: flow.id, length: visited.length };
    const tune = musicNow.current === null || lib === null ? null : mediaDocOf(lib, musicNow.current);
    void a.music(hasFile(tune) ? tune : null).catch(noop);
    const speaker = sound?.media.speaker === undefined ? undefined : input.entity(sound.media.speaker)?.label;
    a.metadata({ title: episode?.name || input.title, ...(speaker === undefined ? {} : { artist: speaker }) });
    const doc = sound?.clip == null || lib === null ? null : mediaDocOf(lib, sound.clip.media);
    /* Die Sekunde des Odcinek gilt, solange der Lernende noch nichts getan hat (P3: sie kann sich einmal ändern, wenn er spät lädt). */
    const resume = input.resumable && story?.second !== undefined ? { step: node.id, second: story.second } : null;
    const start = sound === null ? 0 : startSecond(node.id, resume, clipLength(sound.clip, doc?.duration ?? null));
    pending.current = { key: stepKey, second: start };
    setProblem(null);
    const plays = sound !== null && listenAction(sound, 'enter', mode, pause).kind === 'play' && !paused && !input.viewingPast;
    if (tail.current !== null) { tail.current.start = plays ? start : null; return; }
    if (plays) playStep(start);
    else { void a.play(null).catch(noop); loaded.current = null; endedOn.current = null; clock.set({ second: start, live: null }); setPlaying(false); }
  }, [stepKey, active]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Lesen ↔ Hören, jederzeit: die Stelle bleibt (die Erzählung hält an oder spielt von dort weiter). */
  const firstMode = useRef(true);
  useEffect(() => {
    if (firstMode.current) { firstMode.current = false; return; }
    const a = audio.current;
    if (a === null) return;
    if (mode === 'read') {
      /* Nur die Erzählung hält an (die Musik bleibt); ihre Sekunde bleibt für den Weg zurück ins Hören. */
      clearTimer();
      tail.current = null;
      if (loaded.current === stepKey && endedOn.current !== stepKey) pending.current = { key: stepKey, second: a.time() };
      void a.play(null).catch(noop);
      loaded.current = null;
      clock.set({ second: pending.current.second, live: null });
      setPlaying(false);
      return;
    }
    if (paused || sound === null || sound.clip === null) return;
    if (loaded.current === stepKey && endedOn.current !== stepKey) { void a.resume().catch(noop); return; }
    if (endedOn.current === stepKey) {
      const act = listenAction(sound, 'clipEnded', 'listen', pause);
      if (act.kind === 'advance' && input.holds !== true) input.onAdvance(act.exit);
      return;
    }
    playStep(pending.current.key === stepKey ? pending.current.second : 0);
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Ein Haltepunkt liegt darüber: alles hält an — danach weiter, wie es war. */
  const firstPause = useRef(true);
  useEffect(() => {
    if (firstPause.current) { firstPause.current = false; return; }
    const a = audio.current;
    if (a === null) return;
    /* `pause()` hält Erzählung und Musik an, `resume()` setzt beide fort (media/storyAudio.ts, P1-6). */
    if (paused) { clearTimer(); a.pause(); return; }
    if (tail.current === null && mode === 'listen' && sound !== null && sound.clip !== null && loaded.current !== stepKey && endedOn.current !== stepKey) {
      playStep(pending.current.key === stepKey ? pending.current.second : 0);
      return;
    }
    void a.resume().catch(noop);
  }, [paused]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { audio.current?.setMusicOn(musicOn); }, [musicOn, active]);
  useEffect(() => { audio.current?.setRate(speed); }, [speed, active]);

  /* Der Sperrbildschirm: Spielen, Pause, 10 s zurück, weiter (nur eine Folie — eine Frage wartet auf ihre Antwort). */
  useEffect(() => {
    const a = audio.current;
    if (a === null) return;
    a.actions({
      play: () => { const m = now.current; if (loaded.current === m.input.stepKey) void a.resume().catch(noop); else playStep(pending.current.second); },
      pause: () => a.pause(),
      back10: () => a.seek(back10(a.time())),
      next: () => { const m = now.current; if (m.sound !== null && m.sound.wait !== 'answer' && m.input.node !== undefined) m.input.onAdvance('next'); }
    });
  }, [active, stepKey]); // eslint-disable-line react-hooks/exhaustive-deps

  /*
    2026-12-14 — beim Hören die Aufnahmen der nächsten Schritte (geöffnet und gepuffert): nach dem Ende beginnt die nächste ohne Ladepause.
    Die Bilder und alles andere der nächsten zwei Schritte holt der Spieler (`../ahead.ts`, seit 2026-12-20).
  */
  useEffect(() => {
    if (lib === null || node === undefined || mode !== 'listen' || paused) return;
    const byId = new Map(flow.graph.nodes.map((n) => [n.id, n] as const));
    const a = ensure();
    if (a === null) return;
    for (const e of flow.graph.edges) {
      if (e.from !== node.id) continue;
      const n = byId.get(e.to);
      const clip = n === undefined ? null : stepSound(n, slideOf(n), long, playable).clip;
      const doc = clip === null ? null : mediaDocOf(lib, clip.media);
      if (doc !== null) a.prefetch(doc);
    }
  }, [lib, rev, node?.id, flow, mode, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { clearTimer(); audio.current?.dispose(); audio.current = null; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const setMode = (m: StoryMode) => {
    if (m === mode) return;
    keep(MODE_KEY, m);
    setModeState(m);
    story?.onMode?.(m);
  };
  const toggleMusic = () => { const on = !musicOn; keep(MUSIC_KEY, on ? 'on' : 'off'); setMusicOn(on); };
  const changeSpeed = (r: number) => { const v = clampSpeed(r); keep(RATE_KEY, String(v)); setSpeed(v); };
  const togglePlay = () => {
    const a = ensure();
    if (a === null) return;
    if (playing) { a.pause(); return; }
    if (loaded.current === stepKey && endedOn.current !== stepKey) { void a.resume().catch(noop); return; }
    playStep(endedOn.current === stepKey ? 0 : pending.current.key === stepKey ? pending.current.second : 0);
  };
  const goBack10 = () => { const a = audio.current; if (a !== null && loaded.current === stepKey) a.seek(back10(a.time())); };
  const tapSpan = (span: number) => {
    const s = sound?.sync[span];
    if (s === undefined) return;
    const a = ensure();
    if (a === null) return;
    if (loaded.current === stepKey && endedOn.current !== stepKey) { a.seek(s.t[0]); void a.resume().catch(noop); return; }
    playStep(s.t[0]);
  };

  /* P7 — eine Folie nur mit Film: beim Hören spielt er von selbst, nach seinem Ende (+ Pause) geht es weiter (`videoEndAction`). */
  const videoDoc = sound === null || sound.media.video === undefined || lib === null ? null : mediaDocOf(lib, sound.media.video);
  const videoGoesOn = node !== undefined && sound !== null && videoEndAction(node, sound, hasFile(videoDoc), mode, pause).kind === 'advance';
  const onVideoEnded = () => {
    const n = now.current;
    const key = n.input.stepKey;
    if (n.input.node === undefined || n.sound === null || n.paused || n.input.viewingPast || n.input.holds === true) return;
    const act = videoEndAction(n.input.node, n.sound, true, n.mode, n.pause);
    if (act.kind !== 'advance') return;
    clearTimer();
    timer.current = window.setTimeout(() => {
      timer.current = null;
      const m = now.current;
      if (m.input.stepKey === key && m.mode === 'listen' && !m.paused && !m.input.viewingPast) m.input.onAdvance(act.exit);
    }, act.delay);
  };

  const clip = sound?.clip ?? null;
  const playWord = playing ? t('cogitaStory.bar.pause') : mode === 'read' ? t('cogitaStory.bar.listenHere') : t('cogitaStory.bar.play');
  const canHear = clip !== null && lib !== null && !silent;
  /* 2026-12-24 (owner: "I had to search for the pause") — the sound of the story stands at the TOP again, in the player's own header, which stays
     at the top while the text scrolls under it (story.css): always seen, never over the text. */
  const bar: ReactNode = !active ? null : (
      <div className="cg-stage-bar" role="toolbar" aria-label={t('cogitaStory.bar.label')} data-story-stage={mode}>
        <div className="cg-stage-modes" role="group" aria-label={t('cogitaStory.mode.label')}>
          <button type="button" className={`cg-stage-mode${mode === 'read' ? ' is-on' : ''}`} aria-pressed={mode === 'read'} onClick={() => setMode('read')} data-story-mode-read="">{t('cogitaStory.mode.read')}</button>
          <button type="button" className={`cg-stage-mode${mode === 'listen' ? ' is-on' : ''}`} aria-pressed={mode === 'listen'} onClick={() => setMode('listen')} data-story-mode-listen="">{t('cogitaStory.mode.listen')}</button>
        </div>
        {canHear && (
          <>
            <button type="button" className="cg-round-btn" onClick={togglePlay} aria-pressed={playing} aria-label={playWord} title={playWord} data-story-play={playing ? 'playing' : 'stopped'}>
              <Icon name={playing ? 'pause' : 'play'} />
            </button>
            <button type="button" className="cg-round-btn is-word" onClick={goBack10} title={t('cogitaStory.bar.back10Hint')} data-story-back10="">{t('cogitaStory.bar.back10')}</button>
          </>
        )}
        {canHear && <StageTimeLabel clock={clock} liveKey={stepKey} />}
      </div>
  );
  const extras: ReactNode = !active ? null : (
    <>
        <label className="cg-stage-speed">
          <span className="cg-muted">{t('cogitaStory.bar.speed')}</span>
          <select value={speed} onChange={(e) => changeSpeed(Number(e.target.value))} data-story-speed="">
            {SPEEDS.map((r) => <option key={r} value={r}>{t('cogitaStory.bar.speedValue', { rate: r.toLocaleString(t.locale) })}</option>)}
          </select>
        </label>
        {hasMusic && (
          <button type="button" className={`cg-stage-mode${musicOn ? ' is-on' : ''}`} aria-pressed={musicOn} onClick={toggleMusic} data-story-music={musicOn ? 'on' : 'off'}>{t('cogitaStory.bar.music')}</button>
        )}
    </>
  );
  const noAudio = mode === 'listen' && sound !== null && sound.clip === null && sound.wait !== 'answer' && !videoGoesOn;
  const notes: ReactNode = !active || !((problem === 'blocked' && mode === 'listen') || problem === 'unreadable' || noAudio) ? null : (
    <div className="cg-stage-tools">
      {problem === 'blocked' && mode === 'listen' && (
        <button type="button" className="wk-btn is-small" onClick={togglePlay} data-story-blocked="">{t('cogitaStory.problem.blocked')}</button>
      )}
      {problem === 'unreadable' && <p className="wk-note" role="status" data-story-problem={problem}>{t('cogitaStory.problem.missing')}</p>}
      {noAudio && (
        <p className="cg-muted cg-stage-note" role="status" data-story-no-audio="">{t('cogitaStory.noAudio')}</p>
      )}
    </div>
  );

  const top = node === undefined || sound === null ? null : <StageTop media={sound.media} lib={lib} entity={input.entity} look={look} title={input.title} stepKey={stepKey} autoPlay={videoGoesOn && !paused && !input.viewingPast} onVideoEnded={onVideoEnded} />;

  const karaoke = (text: string): ReactNode | null => {
    if (sound === null || sound.sync.length === 0) return null;
    const pieces = karaokePieces(text, sound.sync);
    if (pieces === null) return null;
    return <Karaoke pieces={pieces} sync={sound.sync} clock={clock} liveKey={stepKey} follow={mode === 'listen'} onTap={tapSpan} />;
  };

  /* Die Sekunden bis zum Umblättern — nur, wo es wirklich von selbst weitergeht und gerade gesprochen wird. */
  const goesOn = !playing || paused || input.viewingPast || input.holds === true || node === undefined || sound === null ? null : listenAction(sound, 'clipEnded', mode, pause);
  const length = clip === null || lib === null ? null : clipLength(clip, mediaDocOf(lib, clip.media)?.duration ?? null);
  const countdown = goesOn === null || goesOn.kind !== 'advance' || length === null || node === undefined ? null
    : ((early) => (say: (seconds: number) => ReactNode) => <StageCountdown clock={clock} liveKey={stepKey} left={(second) => secondsToNext(length, second, speed, early, NEAR_END, pause)} say={say} />)(turnsEarly(flow.graph, node.id, goesOn.exit));

  /* Für die Klasse einer Stunde: geht es nach dem Gesprochenen (oder dem Film) von selbst weiter — und wer spricht, welches Bild. */
  const narrates = active && input.holds !== true && !paused && node !== undefined && (videoGoesOn || (canHear && problem === null && sound !== null && listenAction(sound, 'clipEnded', mode, pause).kind === 'advance'));
  const sceneImage = sound?.media.image === undefined || lib === null ? null : mediaDocOf(lib, sound.media.image);
  const speakerName = sound?.media.speaker === undefined ? undefined : input.entity(sound.media.speaker)?.label;
  const scene: StepScene = {
    ...(speakerName === undefined ? {} : { speaker: speakerName }),
    ...(showableImage(sceneImage) && lib !== null ? { image: { ...sceneImage, file: { ...sceneImage.file, library: sceneImage.file.library ?? lib.libraryId } } } : {}),
    ...((sound?.media.alt ?? '').trim() === '' ? {} : { alt: sound!.media.alt!.trim() })
  };

  return { active, mode, narrates, scene, bar, extras, notes, countdown, top, karaoke };
}

/** Die Sekunden bis zum Umblättern (läuft mit der Uhr, ohne den Spieler neu zu zeichnen). */
function StageCountdown({ clock, liveKey, left, say }: { readonly clock: StageClock; readonly liveKey: string; readonly left: (second: number) => number | null; readonly say: (seconds: number) => ReactNode }) {
  const now = useStageTime(clock);
  const s = now.live === liveKey ? left(now.second) : null;
  return s === null ? null : <>{say(s)}</>;
}

/** „0:12" — wo die Erzählung des Schrittes steht. */
function StageTimeLabel({ clock, liveKey }: { readonly clock: StageClock; readonly liveKey: string }) {
  const now = useStageTime(clock);
  if (now.live !== liveKey) return null;
  const s = Math.max(0, Math.floor(now.second));
  return <span className="cg-muted cg-stage-time" data-story-second={s}>{`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`}</span>;
}

/** Wer spricht, das Bild und der Film eines Schrittes. */
function StageTop({ media, lib, entity, look, title, stepKey, autoPlay, onVideoEnded }: {
  readonly media: StepSound['media'];
  /** P7 — der Besuch des Schrittes (ein neuer Besuch: der Film von vorn). */
  readonly stepKey: string;
  /** P7 — beim Hören eine Folie nur mit Film: er beginnt von selbst … */
  readonly autoPlay: boolean;
  /** … und sein Ende geht weiter (die Bühne entscheidet). */
  readonly onVideoEnded: () => void;
  readonly lib: CogitaLibrary | null;
  readonly entity: (ref: string) => PublicEntity | null;
  readonly look: ReturnType<typeof lookupOfLib> | null;
  readonly title: string;
}) {
  const who = media.speaker === undefined ? null : entity(media.speaker);
  const raw = media.speaker === undefined || look === null ? undefined : look.entity(media.speaker);
  const portraitRef = raw === undefined || typeof raw.data.image !== 'string' ? '' : raw.data.image.trim();
  const portraitFound = portraitRef === '' || lib === null ? null : mediaDocOf(lib, portraitRef);
  const portraitDoc = showableImage(portraitFound) ? portraitFound : null;
  const portraitField = who?.media.find((m) => m.type === 'image');
  const videoFound = media.video === undefined || lib === null ? null : mediaDocOf(lib, media.video);
  /* S15 — ein Film ohne Datei: nichts (kein leerer Spieler). */
  const video = hasFile(videoFound) ? videoFound : null;
  const imageFound = media.image === undefined || lib === null ? null : mediaDocOf(lib, media.image);
  const alt = (media.alt ?? '').trim();
  /* Ein Bild ohne Datei: sein alt an seiner Stelle — ohne alt nichts. */
  const image = media.image !== undefined && (showableImage(imageFound) || alt !== '');
  if (who === null && !image && video === null) return null;
  const name = who?.label ?? '';
  return (
    <div className="cg-stage-top" data-story-top="">
      {who !== null && (
        <div className="cg-stage-speaker" data-story-speaker={who.id}>
          <span className="cg-stage-face" aria-hidden={portraitDoc === null}>
            {portraitDoc !== null ? <MediaImage media={portraitDoc} alt={name} zoom /> : portraitField !== undefined ? <MediaView media={portraitField} /> : name.slice(0, 1)}
          </span>
          <strong className="cg-stage-name">{name}</strong>
        </div>
      )}
      {image && (
        <figure className="cg-stage-figure" data-story-image={media.image}>
          <MediaImage media={imageFound} alt={alt} className="cg-stage-image" zoom />
        </figure>
      )}
      {video !== null && (
        <div className="cg-stage-video" data-story-video={video.id} key={stepKey}>
          <MediaPlayer media={video} kind="video" onTime={noop} onEnded={onVideoEnded} title={title} autoPlay={autoPlay} {...(name === '' ? {} : { artist: name })} />
        </div>
      )}
    </div>
  );
}
