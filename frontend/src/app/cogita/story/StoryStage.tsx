/**
 * 2026-12-13 — DIE BÜHNE EINER GESCHICHTE IM ABLAUF-SPIELER (documentation/cogita-stories/SPEC.md §2–§4, DESIGN.md §2.7, Paket P2).
 * <code>
 *   Bild        "image" + "alt" (ein Medium; `MediaImage`), Film "video" (der Medienspieler). 2026-12-26 (owner) — no line says who
 *               speaks any more: the text says it ("Anna: …"); "speaker" on a step is still read, kept and exported, only not shown
 *   Leiste      2026-12-24 (owner) — only when the story has something to hear: ❚❚/▶, −10 s, the time and the speed (per device, every
 *               clip of the story, pitch kept). No "Czytaj | Słuchaj" any more; a story without sound shows none of it
 *   Hören       a story with sound plays: each step's clip (its "audio" or its piece of the one long recording), then on by itself; a
 *               question, choice, prediction … plays its "audio", then waits; a step without a clip waits for „Dalej"
 *   Ohne Lücke  2026-12-24 (owner: "the new audio starts 1 second earlier, so that it is fluently connected") — the next page comes
 *               `OVERLAP` (0.4 s since 2026-12-25, owner; 1 s before) before the end of the clip and its narration starts in the same moment, the old one ringing out under it
 *               (`storySound.ts`); the next file already lies ready (opened and buffered while this one plays, the one after it opened)
 *   Halten      ❚❚ is reading in silence: nothing plays or turns by itself until ▶ (or a tap on a sentence) — also on the next pages
 *   Ein Ort     2026-12-26 — a place name was tapped (`ui/geo/PlaceLink.tsx`): sound, music and the turning of the page stop, and go on from the
 *               same second when the map closes (what stood still stays still)
 *   Musik       läuft über die Schritte ("music" … "music": null), leiser unter der Erzählung (der Ton macht es), Schalter je Gerät („Aa")
 *   Odcinek     `story.paused` hält alles an, `story.second` beginnt den ersten Schritt dort, `onSecond` nach aussen; `story.mode` and
 *               `onMode` are no longer used (there is no mode to choose)
 * </code>
 * Ein Ablauf ohne Ton bekommt nichts davon (keine Leiste, kein Ton) — er spielt wie bisher.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useT } from '../../core/i18n';
import type { Flow } from '../flow';
import type { GraphNode } from '../graph';
import { readEpisode, type Episode, type MediaDoc } from '../layers/layers';
import { MediaImage, showableImage } from '../media/MediaImage';
import type { StepScene } from '../lesson/lessonStep';
import { MediaPlayer, useMediaAccess } from '../media/MediaPlayer';
import type { CogitaLibrary } from '../store';
import { onPlaceOpen } from '../../ui/geo/placePause';
import { Icon } from '../../ui/icons';
import { Switch } from '../../ui/Switch';
import { Karaoke, createStageClock, useStageTime, type StageClock } from './Karaoke';
import {
  back10, clampSpeed, clipLength, flowHasMusic, flowHasSound, karaokePieces, listenAction, longFileOf, musicOnStep, OVERLAP, pauseOf,
  secondChanged, secondsToNext, slideDataOf, SPEEDS, startSecond, stepsAhead, stepSound, sureNext, turnsEarly, videoEndAction, type StepSound
} from './listenModel';
import { isInteractionStep, lookupOfLib, mediaDocOf, readStepMedia, type StoryPlay } from './storyCore';
import { createStorySound, type JoinHow, type StorySound } from './storySound';
import './stage.css';

const MUSIC_KEY = 'cg-story-music';
/* Dieselbe Geschwindigkeit wie der Medienspieler (`media/MediaPlayer.tsx`) — je Gerät. */
const RATE_KEY = 'recreatio.media.rate';
/** At a question or a choice: so many of the slides that may follow are opened (like their pictures, `../ahead.ts`). */
const ASKED_AHEAD = 8;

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
  /** Für den Sperrbildschirm (der Name des Odcinek oder der Erzählung). */
  readonly title: string;
}

export interface Stage {
  /** Hat die Geschichte etwas zu hören? Dann gibt es den Ton (und, mit Erzählung, die Leiste). */
  readonly active: boolean;
  /** Der Schritt geht nach dem Gesprochenen von selbst weiter. */
  readonly narrates: boolean;
  readonly scene: StepScene;
  /** Die Leiste für die Kopfzeile (❚❚/▶, −10 s, die Zeit, die Geschwindigkeit) — `null`: keine. */
  readonly bar: ReactNode;
  /** Was selten gebraucht wird (Musik) — für „Aa"; `null`: nichts. */
  readonly extras: ReactNode;
  /** Was zu sagen ist (blockiert, keine Aufnahme) — unter der Kopfzeile; `null`: nichts. */
  readonly notes: ReactNode;
  /** In wie vielen Sekunden es von selbst weitergeht (solange der Ausschnitt spielt) — `null`: gar nicht. */
  readonly countdown: ((say: (seconds: number) => ReactNode) => ReactNode) | null;
  /** Bild und Film des Schrittes — `null`: nichts davon. */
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
  /* 2026-12-24 — only a story with something to hear gets the sound (an episode without sound is read like any story). */
  const active = useMemo(() => flowHasSound(flow.graph.nodes, slideOf, long, playable), [flow, slideOf, long, playable]);
  /** Someone speaks somewhere in it (not only music): then the bar with ❚❚ and the speed. */
  const hasVoice = useMemo(() => active && flow.graph.nodes.some((n) => stepSound(n, slideOf(n), long, playable).clip !== null), [active, flow, slideOf, long, playable]);
  const hasMusic = useMemo(() => active && flowHasMusic(flow.graph.nodes, slideOf, playable), [active, flow, slideOf, playable]);
  const sound: StepSound | null = useMemo(() => (node === undefined ? null : stepSound(node, slideOf(node), long, playable)), [node, slideOf, long, playable]);
  const pause = pauseOf(episode?.pause);

  /** ❚❚ — the learner reads in silence: nothing plays or turns by itself until ▶. */
  const [held, setHeld] = useState(false);
  const [musicOn, setMusicOn] = useState(() => stored(MUSIC_KEY) !== 'off');
  const [speed, setSpeed] = useState(() => clampSpeed(Number(stored(RATE_KEY) ?? '1') || 1));
  const [playing, setPlaying] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [silent, setSilent] = useState(false);
  const clock = useRef<StageClock>(createStageClock()).current;
  /** 2026-12-26 — the map of a place lies over the story: everything waits. */
  const [covered, setCovered] = useState(false);
  useEffect(() => onPlaceOpen(() => { setCovered(true); return () => setCovered(false); }), []);
  const paused = story?.paused === true || covered;

  /* Der Ton und was er gerade trägt — Rückrufe lesen immer das Neueste (`now`). */
  const audio = useRef<StorySound | null>(null);
  const unavailable = useRef(false);
  const loaded = useRef<string | null>(null);
  const endedOn = useRef<string | null>(null);
  const pending = useRef<{ key: string; second: number }>({ key: '', second: 0 });
  const timer = useRef<number | null>(null);
  /** The page that turns by itself after a wait — a pause keeps what is left of the wait (`left`), so that it still turns afterwards. */
  const turning = useRef<{ readonly key: string; readonly exit: string; readonly until: number } | null>(null);
  const waits = useRef<{ readonly key: string; readonly exit: string; readonly left: number } | null>(null);
  /** The step whose clip turned the page (`OVERLAP` before its end): its narration rings out under the next one. */
  const turnedFrom = useRef<string | null>(null);
  /** The step shown last — the next one joins only if the page was turned from it. */
  const shown = useRef<string | null>(null);
  const sent = useRef<number | null>(null);
  const musicNow = useRef<string | null>(null);
  const walked = useRef<{ flow: string; length: number } | null>(null);
  const now = useRef({ input, sound, held, paused, pause, speed, musicOn });
  now.current = { input, sound, held, paused, pause, speed, musicOn };
  /** Listening now (not held by the learner, no checkpoint over the player, not looking at an earlier step). */
  const listening = (n = now.current): boolean => !n.held && !n.paused && !n.input.viewingPast;

  const clearTimer = () => { if (timer.current !== null) { window.clearTimeout(timer.current); timer.current = null; } turning.current = null; waits.current = null; };
  /** Turn the page of this step after `delay` ms (if the story still listens then). */
  const turnAfter = (key: string, exit: string, delay: number) => {
    clearTimer();
    turning.current = { key, exit, until: performance.now() + delay };
    timer.current = window.setTimeout(() => {
      clearTimer();
      const m = now.current;
      if (m.input.stepKey === key && listening(m) && m.input.holds !== true) m.input.onAdvance(exit);
    }, delay);
  };
  /** Stop the wait, keep its rest. */
  const holdTurn = () => {
    const turn = turning.current;
    clearTimer();
    if (turn !== null) waits.current = { key: turn.key, exit: turn.exit, left: Math.max(0, turn.until - performance.now()) };
  };
  const ensure = (): StorySound | null => {
    if (audio.current !== null) return audio.current;
    if (lib === null || unavailable.current || !active) return null;
    try {
      const a = createStorySound(lib, {
        onTime: (second) => {
          clock.set({ second, live: loaded.current });
          const n = now.current;
          const step = n.input.node?.id;
          if (step !== undefined && loaded.current === n.input.stepKey && secondChanged(sent.current, second)) { sent.current = second; n.input.story?.onSecond?.(step, second); }
        },
        onNearEnd: () => {
          const key = loaded.current;
          const n = now.current;
          if (key === null || key !== n.input.stepKey || n.sound === null || n.input.node === undefined || !listening(n) || n.input.holds === true) return;
          const act = listenAction(n.sound, 'clipEnded', 'listen', n.pause);
          if (act.kind !== 'advance' || !turnsEarly(n.input.flow.graph, n.input.node.id, act.exit)) return;
          clearTimer();
          turnedFrom.current = key;
          n.input.onAdvance(act.exit);
        },
        onEnded: () => {
          const key = loaded.current;
          setPlaying(false);
          endedOn.current = key;
          const n = now.current;
          /* Its page was turned already (`OVERLAP` before this end) — the next step is on its way: nothing more to do. */
          if (key !== null && turnedFrom.current === key) return;
          if (key === null || key !== n.input.stepKey || n.sound === null || n.input.node === undefined || !listening(n) || n.input.holds === true) return;
          const act = listenAction(n.sound, 'clipEnded', 'listen', n.pause);
          if (act.kind !== 'advance') return;
          /* A clip too short to turn early: the next page at once; before the end of the story (nothing shown follows) the pause. */
          const delay = turnsEarly(n.input.flow.graph, n.input.node.id, act.exit) ? 0 : act.delay;
          turnAfter(key, act.exit, delay);
        },
        /* Eine fehlende Datei (S15: noch nicht angehängt) ist kein Fehler — nur eine unlesbare oder ein verweigertes Spielen. */
        onError: (reason) => { if (reason !== 'missing') setProblem(reason); },
        /* 2026-12-26 — it is heard: the note "tap to listen" is over (it used to stay until the next step). */
        onPlaying: (p) => { setPlaying(p); if (p) setProblem((was) => (was === 'blocked' ? null : was)); }
      }, {}, { lead: OVERLAP });
      a.setRate(now.current.speed);
      a.setMusicOn(now.current.musicOn);
      audio.current = a;
      return a;
    } catch {
      /* Der Ton ist hier nicht möglich: lesen geht immer. */
      unavailable.current = true;
      setSilent(true);
      return null;
    }
  };

  /** Den Ausschnitt dieses Schrittes ab `second` spielen — `join`: der vorige klingt darunter aus. */
  const playStep = (second: number, how: JoinHow = 'cut') => {
    const a = ensure();
    const s = now.current.sound;
    if (a === null || s === null || s.clip === null || lib === null) return;
    const doc = mediaDocOf(lib, s.clip.media);
    if (doc === null) { setProblem('missing'); void a.play(null).catch(noop); loaded.current = null; return; }
    clearTimer();
    setProblem(null);
    const key = now.current.input.stepKey;
    loaded.current = key;
    endedOn.current = null;
    clock.set({ second, live: key });
    /* Nach einem `pause()` (Knopf, Sperrbildschirm, Haltepunkt) hält der Ton an, bis `resume()` — ein neuer Ausschnitt soll aber spielen. */
    void a.play({ media: doc, from: s.clip.from, to: s.clip.to }, second, how)
      .then(() => { if (!a.playing && loaded.current === key && endedOn.current !== key && listening()) return a.resume(); return undefined; })
      .catch(noop);
  };

  /* Ein neuer Schritt: die Musik des Weges, die Erzählung von vorn (oder von der gemerkten Sekunde). */
  useEffect(() => {
    if (!active) return;
    clearTimer();
    const a = ensure();
    if (a === null) return;
    sent.current = null;
    /* Turned by the clip before (`OVERLAP` before its end): its narration rings out under this one. Every other change (Dalej, a jump) cuts it. */
    const how: JoinHow = turnedFrom.current !== null && turnedFrom.current === shown.current ? 'join' : 'cut';
    turnedFrom.current = null;
    shown.current = stepKey;
    if (node === undefined) { void a.play(null).catch(noop); loaded.current = null; clock.set({ second: 0, live: null }); setPlaying(false); return; }
    const byId = new Map(flow.graph.nodes.map((n) => [n.id, n] as const));
    const w = walked.current;
    const refold = w === null || (w.flow === flow.id && visited.length < w.length);
    musicNow.current = musicOnStep(musicNow.current, node.id, visited, refold, (s) => { const n = byId.get(s); return n === undefined ? {} : readStepMedia(n.config, slideOf(n)); });
    walked.current = { flow: flow.id, length: visited.length };
    const tune = musicNow.current === null || lib === null ? null : mediaDocOf(lib, musicNow.current);
    void a.music(hasFile(tune) ? tune : null).catch(noop);
    a.metadata({ title: episode?.name || input.title });
    const doc = sound?.clip == null || lib === null ? null : mediaDocOf(lib, sound.clip.media);
    /* Die Sekunde des Odcinek gilt, solange der Lernende noch nichts getan hat (P3: sie kann sich einmal ändern, wenn er spät lädt). */
    const resume = input.resumable && story?.second !== undefined ? { step: node.id, second: story.second } : null;
    const start = sound === null ? 0 : startSecond(node.id, resume, clipLength(sound.clip, doc?.duration ?? null));
    pending.current = { key: stepKey, second: start };
    setProblem(null);
    const plays = sound !== null && listenAction(sound, 'enter', held ? 'read' : 'listen', pause).kind === 'play' && !paused && !input.viewingPast;
    if (plays) playStep(start, how);
    else { void a.play(null, 0, how).catch(noop); loaded.current = null; endedOn.current = null; clock.set({ second: start, live: null }); setPlaying(false); }
  }, [stepKey, active]); // eslint-disable-line react-hooks/exhaustive-deps

  /** ❚❚ — hold: the clip stops where it is (its second kept), the music too; nothing goes on by itself until ▶. */
  const hold = () => {
    now.current = { ...now.current, held: true };
    setHeld(true);
    clearTimer();
    turnedFrom.current = null;
    const a = audio.current;
    if (a === null) return;
    const key = now.current.input.stepKey;
    if (loaded.current === key && endedOn.current !== key) pending.current = { key, second: a.time() };
    a.pause();
  };
  /** ▶ — listen again: this step's clip goes on where it stood (from its start once it was over), and the story goes on by itself. */
  const listen = (from?: number) => {
    now.current = { ...now.current, held: false };
    setHeld(false);
    const a = ensure();
    if (a === null) return;
    const n = now.current;
    const key = n.input.stepKey;
    if (n.sound === null || n.sound.clip === null || n.paused || n.input.viewingPast) { void a.resume().catch(noop); return; }
    if (loaded.current === key && endedOn.current !== key) {
      if (from !== undefined) a.seek(from);
      void a.resume().catch(noop);
      return;
    }
    void a.resume().catch(noop);
    playStep(from ?? (endedOn.current === key ? 0 : pending.current.key === key ? pending.current.second : 0));
  };
  const acts = useRef({ hold, listen });
  acts.current = { hold, listen };

  /* Ein Haltepunkt liegt darüber: alles hält an — danach weiter, wie es war (still, wenn der Lernende hält). */
  const firstPause = useRef(true);
  /** 2026-12-26 — the sound had not been allowed to begin when a place was opened: it does not begin by closing it. */
  const refused = useRef(false);
  useEffect(() => {
    if (firstPause.current) { firstPause.current = false; return; }
    if (paused) { holdTurn(); refused.current = covered && problem === 'blocked'; }
    const a = audio.current;
    if (a === null) return;
    /* `pause()` hält Erzählung und Musik an, `resume()` setzt beide fort. */
    if (paused) { turnedFrom.current = null; a.pause(); return; }
    if (held || refused.current) return;
    /* What was left of the wait before the page turns (the clip or the film was over already). */
    const rest = waits.current;
    if (rest !== null && rest.key === stepKey) turnAfter(rest.key, rest.exit, rest.left);
    if (sound !== null && sound.clip !== null && !input.viewingPast && loaded.current !== stepKey && endedOn.current !== stepKey) {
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
      play: () => acts.current.listen(),
      pause: () => acts.current.hold(),
      back10: () => a.seek(back10(a.time())),
      next: () => { const m = now.current; if (m.sound !== null && m.sound.wait !== 'answer' && m.input.node !== undefined) m.input.onAdvance('next'); }
    });
  }, [active, stepKey]); // eslint-disable-line react-hooks/exhaustive-deps

  /*
    2026-12-24 (owner: "it should really load it in advance") — while this clip plays, the clip of the next shown step is opened and
    buffered on the free deck at its first second (it starts at once, `OVERLAP` before this one ends), the one after it only opened. The
    pictures and everything else of the next two steps come from the player (`../ahead.ts`).
    2026-12-28 (owner: "all the slides should be loaded, but none of the audio should be started") — only the clip of the step that comes
    FOR SURE is laid ready (`sureNext`). At a question or a choice every slide that may follow is opened and none laid ready: which one
    speaks, the answer says.
  */
  useEffect(() => {
    if (lib === null || node === undefined || !active || held || paused) return;
    const a = ensure();
    if (a === null) return;
    const byId = new Map(flow.graph.nodes.map((n) => [n.id, n] as const));
    const clipOf = (id: string) => { const n = byId.get(id); return n === undefined ? null : stepSound(n, slideOf(n), long, playable).clip; };
    const asks = isInteractionStep(node);
    const ahead = stepsAhead(flow.graph, node.id, asks ? ASKED_AHEAD : 3);
    let sure = sureNext(flow.graph, node.id);
    /* A silent slide that comes for sure: what surely follows it is the next to speak. */
    if (sure !== null && clipOf(sure) === null) sure = sureNext(flow.graph, sure);
    const files = new Map<string, { readonly doc: MediaDoc; readonly from: number; readonly ready: boolean }>();
    for (const id of asks ? ahead.next : [...ahead.next, ...ahead.then]) {
      const clip = clipOf(id);
      const doc = clip === null ? null : mediaDocOf(lib, clip.media);
      if (clip === null || doc === null || files.has(doc.id)) continue;
      files.set(doc.id, { doc, from: clip.from, ready: id === sure });
      if (files.size >= (asks ? ASKED_AHEAD : 3)) break;
    }
    for (const f of files.values()) a.prefetch(f.doc, f.from, f.ready, Math.max(2, files.size));
  }, [lib, rev, node?.id, flow, held, paused, active]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { clearTimer(); audio.current?.dispose(); audio.current = null; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleMusic = (on: boolean) => { keep(MUSIC_KEY, on ? 'on' : 'off'); setMusicOn(on); };
  const changeSpeed = (r: number) => { const v = clampSpeed(r); keep(RATE_KEY, String(v)); setSpeed(v); };
  const togglePlay = () => { if (playing) hold(); else listen(); };
  const goBack10 = () => { const a = audio.current; if (a !== null && loaded.current === stepKey) a.seek(back10(a.time())); };
  /* Ein Tippen auf einen Satz (Mitlesen): von dort hören — auch nach ❚❚. */
  const tapSpan = (span: number) => { const s = sound?.sync[span]; if (s !== undefined) listen(s.t[0]); };

  /* P7 — eine Folie nur mit Film: er spielt von selbst, nach seinem Ende (+ Pause) geht es weiter (`videoEndAction`). */
  const videoDoc = sound === null || sound.media.video === undefined || lib === null ? null : mediaDocOf(lib, sound.media.video);
  const videoGoesOn = node !== undefined && sound !== null && videoEndAction(node, sound, hasFile(videoDoc), held ? 'read' : 'listen', pause).kind === 'advance';
  const onVideoEnded = () => {
    const n = now.current;
    const key = n.input.stepKey;
    if (n.input.node === undefined || n.sound === null || !listening(n) || n.input.holds === true) return;
    const act = videoEndAction(n.input.node, n.sound, true, 'listen', n.pause);
    if (act.kind !== 'advance') return;
    turnAfter(key, act.exit, act.delay);
  };

  const clip = sound?.clip ?? null;
  const canHear = clip !== null && lib !== null && !silent;
  const playWord = playing ? t('cogitaStory.bar.pause') : t('cogitaStory.bar.play');
  /* The speed: one choice for every clip of the story, kept on this device; it stands while the story speaks anywhere. */
  const speedBox: ReactNode = !hasVoice || silent ? null : (
    <select className="cg-stage-speed" value={speed} onChange={(e) => changeSpeed(Number(e.target.value))} aria-label={t('cogitaStory.bar.speed')} title={t('cogitaStory.bar.speed')} data-story-speed={speed}>
      {SPEEDS.map((r) => <option key={r} value={r}>{t('cogitaStory.bar.speedValue', { rate: r.toLocaleString(t.locale) })}</option>)}
    </select>
  );
  /* 2026-12-24 (owner: "only the possibility to pause, and only if there is something to hear") — ❚❚/▶, −10 s and the time on a step
     that speaks, the speed beside them; at the top in the player's own header, which stays there while the text scrolls (story.css). */
  const bar: ReactNode = !active || (!canHear && speedBox === null) ? null : (
    <div className="cg-stage-bar" role="toolbar" aria-label={t('cogitaStory.bar.label')} data-story-stage={held ? 'held' : 'listen'}>
      {canHear && (
        <>
          <button type="button" className="cg-round-btn mo-press" onClick={togglePlay} aria-label={playWord} title={playWord} data-story-play={playing ? 'playing' : 'stopped'}>
            <Icon name={playing ? 'pause' : 'play'} />
          </button>
          <button type="button" className="cg-round-btn is-word mo-press" onClick={goBack10} aria-label={t('cogitaStory.bar.back10Hint')} title={t('cogitaStory.bar.back10Hint')} data-story-back10="">{t('cogitaStory.bar.back10')}</button>
          <StageTimeLabel clock={clock} liveKey={stepKey} />
        </>
      )}
      {speedBox}
    </div>
  );
  const extras: ReactNode = !active || !hasMusic ? null : (
    <Switch on={musicOn} onChange={toggleMusic} label={t('cogitaStory.bar.music')} attrs={{ 'data-story-music': musicOn ? 'on' : 'off' }} />
  );
  const noAudio = hasVoice && !held && sound !== null && sound.clip === null && sound.wait !== 'answer' && !videoGoesOn;
  const blocked = problem === 'blocked' && !held;
  const notes: ReactNode = !active || !(blocked || problem === 'unreadable' || noAudio) ? null : (
    <div className="cg-stage-tools">
      {blocked && <button type="button" className="wk-btn is-small" onClick={() => listen()} data-story-blocked="">{t('cogitaStory.problem.blocked')}</button>}
      {problem === 'unreadable' && <p className="wk-note" role="status" data-story-problem={problem}>{t('cogitaStory.problem.missing')}</p>}
      {noAudio && <p className="cg-muted cg-stage-note" role="status" data-story-no-audio="">{t('cogitaStory.noAudio')}</p>}
    </div>
  );

  const top = node === undefined || sound === null ? null : <StageTop media={sound.media} lib={lib} title={input.title} stepKey={stepKey} autoPlay={videoGoesOn && story?.paused !== true && !input.viewingPast} onVideoEnded={onVideoEnded} />;

  const karaoke = (text: string): ReactNode | null => {
    if (sound === null || sound.sync.length === 0) return null;
    const pieces = karaokePieces(text, sound.sync);
    if (pieces === null) return null;
    return <Karaoke pieces={pieces} sync={sound.sync} clock={clock} liveKey={stepKey} follow={!held} onTap={tapSpan} />;
  };

  /* Die Sekunden bis zum Umblättern — nur, wo es wirklich von selbst weitergeht und gerade gesprochen wird. */
  const goesOn = !playing || paused || held || input.viewingPast || input.holds === true || node === undefined || sound === null ? null : listenAction(sound, 'clipEnded', 'listen', pause);
  const length = clip === null || lib === null ? null : clipLength(clip, mediaDocOf(lib, clip.media)?.duration ?? null);
  const countdown = goesOn === null || goesOn.kind !== 'advance' || length === null || node === undefined ? null
    : ((early) => (say: (seconds: number) => ReactNode) => <StageCountdown clock={clock} liveKey={stepKey} left={(second) => secondsToNext(length, second, speed, early, OVERLAP, pause)} say={say} />)(turnsEarly(flow.graph, node.id, goesOn.exit));

  /* Für die Klasse einer Stunde: geht es nach dem Gesprochenen (oder dem Film) von selbst weiter — und welches Bild. */
  const narrates = active && input.holds !== true && !paused && !held && node !== undefined && (videoGoesOn || (canHear && problem === null && sound !== null && listenAction(sound, 'clipEnded', 'listen', pause).kind === 'advance'));
  const sceneImage = sound?.media.image === undefined || lib === null ? null : mediaDocOf(lib, sound.media.image);
  const scene: StepScene = {
    ...(showableImage(sceneImage) && lib !== null ? { image: { ...sceneImage, file: { ...sceneImage.file, library: lib.fileOwner(sceneImage.file) } } } : {}),
    ...((sound?.media.alt ?? '').trim() === '' ? {} : { alt: sound!.media.alt!.trim() })
  };

  return { active, narrates, scene, bar, extras, notes, countdown, top, karaoke };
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

/** Das Bild und der Film eines Schrittes. */
function StageTop({ media, lib, title, stepKey, autoPlay, onVideoEnded }: {
  readonly media: StepSound['media'];
  /** P7 — der Besuch des Schrittes (ein neuer Besuch: der Film von vorn). */
  readonly stepKey: string;
  /** P7 — eine Folie nur mit Film: er beginnt von selbst … */
  readonly autoPlay: boolean;
  /** … und sein Ende geht weiter (die Bühne entscheidet). */
  readonly onVideoEnded: () => void;
  readonly lib: CogitaLibrary | null;
  readonly title: string;
}) {
  const videoFound = media.video === undefined || lib === null ? null : mediaDocOf(lib, media.video);
  /* S15 — ein Film ohne Datei: nichts (kein leerer Spieler). */
  const video = hasFile(videoFound) ? videoFound : null;
  const imageFound = media.image === undefined || lib === null ? null : mediaDocOf(lib, media.image);
  const alt = (media.alt ?? '').trim();
  /* Ein Bild ohne Datei: sein alt an seiner Stelle — ohne alt nichts. */
  const image = media.image !== undefined && (showableImage(imageFound) || alt !== '');
  if (!image && video === null) return null;
  return (
    <div className="cg-stage-top" data-story-top="">
      {image && (
        <figure className="cg-stage-figure" data-story-image={media.image}>
          <MediaImage media={imageFound} alt={alt} className="cg-stage-image" zoom />
        </figure>
      )}
      {video !== null && (
        <div className="cg-stage-video" data-story-video={video.id} key={stepKey}>
          <MediaPlayer media={video} kind="video" onTime={noop} onEnded={onVideoEnded} title={title} autoPlay={autoPlay} />
        </div>
      )}
    </div>
  );
}
