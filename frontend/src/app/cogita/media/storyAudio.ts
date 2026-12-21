/**
 * 2026-12-13 — DER TON EINER GESCHICHTE (documentation/cogita-stories/DESIGN.md §2.7, §5, Paket P1): zwei Kanäle — die Erzählung eines
 * Schrittes (ein ganzes Medium oder ein Ausschnitt [from, to) der EINEN langen Aufnahme) und die Musik darunter (läuft über die Schritte
 * weiter, leiser, solange erzählt wird), Geschwindigkeit, 10 s zurück, Media Session (Sperrbildschirm), Hintergrund, soweit die Plattform
 * es erlaubt. Ohne React; der Spieler (`FlowPlayer`, P2) steuert ihn.
 * <code>
 *   Erzählung   ein <audio>; dieselbe Datei wie zuvor (die lange Aufnahme) wird nicht neu geöffnet, nur versetzt; bei `to` hält er an
 *               (Zeitgeber auf die Restzeit + `timeupdate`) und meldet `onEnded` genau einmal je Ausschnitt
 *   Musik       ein zweites <audio> in Schleife; `music(m)`: dieselbe läuft weiter, eine andere blendet über, `null` blendet aus;
 *               leiser (DUCKED) solange die Erzählung spielt, sonst MUSIC; der Schalter des Lernenden (`setMusicOn`) merkt sich, was liefe
 *   Anhalten    `pause()` hält beide an (der Sperrbildschirm, ein Haltepunkt), `resume()` setzt beide fort
 *   Quellen     `mediaStore.ts` `mediaSource` (Service Worker / Blob), freigegeben, sobald eine andere Datei kommt und bei `dispose`
 * </code>
 * Hintergrund: die Elemente hängen an keinem Dokument und spielen weiter, wenn der Tab verdeckt ist oder der Bildschirm ausgeht,
 * soweit der Browser es erlaubt (die App hat kein eigenes Plugin, D22 der Schichten). Die Media Session zeigt Titel und Sprecher.
 *
 * Für die Prüfung ohne Browser (`scripts/app-story-media-check.mjs`) lassen sich Element, Quelle, Media Session und Zeitgeber
 * mit `deps` ersetzen.
 */

import type { CogitaLibrary } from '../store';
import type { MediaDoc } from '../layers/layers';
import { MediaSourceError, mediaSource } from './mediaStore';

/** Was erzählt wird: ein Medium, bei einer langen Aufnahme ein Ausschnitt (Sekunden der Datei). */
export interface StoryClip {
  readonly media: MediaDoc;
  /** Beginn im Medium (Vorgabe 0). */
  readonly from?: number;
  /** Ende im Medium (fehlt / `null`: das Ende der Datei). */
  readonly to?: number | null;
}

export interface StoryAudioEvents {
  /** Die Sekunde im Ausschnitt (ab `from`), höchstens ein paar Mal je Sekunde. */
  readonly onTime?: (second: number) => void;
  /** Der Ausschnitt ist zu Ende (bei einer langen Aufnahme: `to` erreicht — der Ton hält dort an). */
  readonly onEnded?: () => void;
  /** 2026-12-21 — gleich zu Ende: `NEAR_END` Sekunden (gehörte Zeit) davor, einmal je Ausschnitt; er spielt zu Ende (`onEnded` folgt). */
  readonly onNearEnd?: () => void;
  /** Der Ton lässt sich nicht spielen (fehlt, unlesbar, vom Browser verweigert). */
  readonly onError?: (reason: 'missing' | 'unreadable' | 'blocked') => void;
  /** Spielen / Pause von aussen (Sperrbildschirm, Kopfhörer). */
  readonly onPlaying?: (playing: boolean) => void;
}

/** Die Knöpfe des Sperrbildschirms (Media Session). */
export interface StoryActions {
  readonly play?: () => void;
  readonly pause?: () => void;
  readonly back10?: () => void;
  readonly next?: () => void;
}

export interface StoryAudio {
  /** Einen Ausschnitt erzählen, ab `startAt` Sekunden in ihm (Fortsetzen); `null` hält die Erzählung an. */
  play(clip: StoryClip | null, startAt?: number): Promise<void>;
  pause(): void;
  resume(): Promise<void>;
  /** Springen (Sekunden im Ausschnitt). */
  seek(second: number): void;
  /** Sekunde im Ausschnitt. */
  time(): number;
  readonly playing: boolean;
  /** 0.75 … 2. */
  setRate(rate: number): void;
  /** Musik ab jetzt (läuft in Schleife weiter); `null` blendet sie aus. Dieselbe Musik noch einmal: läuft weiter. */
  music(media: MediaDoc | null): Promise<void>;
  /** Musik an/aus (Schalter des Lernenden — `music` merkt sich trotzdem, was liefe). */
  setMusicOn(on: boolean): void;
  /** Was der Sperrbildschirm zeigt. */
  metadata(m: { readonly title: string; readonly artist?: string }): void;
  actions(a: StoryActions): void;
  /** 2026-12-14 — die Aufnahme des nächsten Schrittes schon öffnen und puffern (der Übergang ohne Ladepause); höchstens zwei. */
  prefetch(media: MediaDoc): void;
  dispose(): void;
}

/* -- Ersetzbares (für die Prüfung) --------------------------------------------------------------------------------------------- */

/** Was vom `<audio>` gebraucht wird. */
export interface AudioLike {
  src: string;
  currentTime: number;
  readonly duration: number;
  readonly paused: boolean;
  volume: number;
  playbackRate: number;
  loop: boolean;
  preload: string;
  play(): Promise<void>;
  pause(): void;
  load(): void;
  removeAttribute(name: string): void;
  addEventListener(type: string, fn: () => void): void;
  removeEventListener(type: string, fn: () => void): void;
}

export interface MediaSessionLike {
  metadata: unknown;
  playbackState: string;
  setActionHandler(action: string, handler: ((details: { seekTime?: number; seekOffset?: number }) => void) | null): void;
  setPositionState?(state: { duration: number; playbackRate: number; position: number }): void;
}

export interface StoryAudioDeps {
  readonly audio?: () => AudioLike;
  readonly source?: (lib: CogitaLibrary, media: MediaDoc) => Promise<{ readonly url: string; release(): void }>;
  readonly session?: () => MediaSessionLike | null;
  readonly setTimer?: (fn: () => void, ms: number) => unknown;
  readonly clearTimer?: (id: unknown) => void;
  readonly metadata?: (init: { title: string; artist: string; album: string }) => unknown;
}

/** Lautstärke der Musik allein und unter der Erzählung. */
export const MUSIC_VOLUME = 0.55;
export const MUSIC_DUCKED = 0.15;
/** Überblenden der Musik (ms) in Schritten. */
export const FADE_MS = 400;
const FADE_STEPS = 8;
/** So oft höchstens `onTime` (Sekunden). */
const TIME_EVERY = 0.25;
/** So lange vor dem Ende meldet `onNearEnd` (Sekunden, wie man sie hört — unabhängig von der Geschwindigkeit). */
export const NEAR_END = 0.5;
/** Toleranz am Ende eines Ausschnitts (Sekunden). */
const END_SLACK = 0.04;
export const clampRate = (r: number): number => (Number.isFinite(r) ? Math.min(2, Math.max(0.75, r)) : 1);

const defaultSession = (): MediaSessionLike | null =>
  (typeof navigator !== 'undefined' && 'mediaSession' in navigator ? (navigator as unknown as { mediaSession: MediaSessionLike }).mediaSession : null);

const defaultAudio = (): AudioLike => {
  const el = new Audio();
  el.preload = 'auto';
  el.setAttribute('playsinline', '');
  return el as unknown as AudioLike;
};

const defaultMeta = (init: { title: string; artist: string; album: string }): unknown => {
  const Meta = (globalThis as { MediaMetadata?: new (i: Record<string, unknown>) => unknown }).MediaMetadata;
  return Meta === undefined ? null : new Meta(init);
};

const fileKey = (m: MediaDoc): string => `${m.file?.library ?? ''}:${m.file?.file ?? m.id}`;

const reasonOf = (error: unknown): 'missing' | 'unreadable' =>
  (error instanceof MediaSourceError && error.reason === 'missing' ? 'missing' : 'unreadable');

/** Eine offene Quelle auf einem Kanal. */
interface Held {
  readonly key: string;
  readonly url: string;
  release(): void;
}

/**
 * Die Grenzen eines Ausschnitts (rein): Beginn, Ende (oder `null`) und die Länge in ihm; ein Beginn hinter dem Ende wird das Ende.
 * `duration`: die Länge der Datei, wenn bekannt.
 */
export function clipBounds(clip: Pick<StoryClip, 'from' | 'to'>, duration: number | null): { from: number; to: number | null; length: number | null } {
  const dur = duration !== null && Number.isFinite(duration) && duration > 0 ? duration : null;
  let from = Math.max(0, clip.from ?? 0);
  if (dur !== null) from = Math.min(from, dur);
  let to = clip.to === undefined || clip.to === null || !Number.isFinite(clip.to) ? null : Math.max(from, clip.to);
  if (to !== null && dur !== null) to = Math.min(to, dur);
  const end = to ?? dur;
  return { from, to, length: end === null ? null : Math.max(0, end - from) };
}

export function createStoryAudio(lib: CogitaLibrary, events: StoryAudioEvents, deps: StoryAudioDeps = {}): StoryAudio {
  const makeAudio = deps.audio ?? defaultAudio;
  const source = deps.source ?? mediaSource;
  const session = deps.session ?? defaultSession;
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>));
  const makeMeta = deps.metadata ?? defaultMeta;

  const voice = makeAudio();
  const tune = makeAudio();
  tune.loop = true;
  tune.volume = 0;

  let disposed = false;
  let rate = 1;
  /** Vom Lernenden / Sperrbildschirm angehalten (bis `resume`). */
  let held = false;

  /* Erzählung */
  let voiceSrc: Held | null = null;
  let clip: StoryClip | null = null;
  let bounds: { from: number; to: number | null } = { from: 0, to: null };
  /** Zählt jeden `play` — eine späte Quelle eines früheren Aufrufs wird verworfen, ein Ende nur einmal gemeldet. */
  let generation = 0;
  let ended = true;
  let endTimer: unknown = null;
  let nearTimer: unknown = null;
  let nearSaid = false;
  let lastTime = -1;

  /* Vorab geöffnete Aufnahmen (2026-12-14): Schlüssel → offene Quelle; ein stilles Element puffert die neueste. */
  const warm = new Map<string, Promise<Held | null>>();
  const warmEl = makeAudio();
  warmEl.volume = 0;
  const dropWarm = (key: string) => { const w = warm.get(key); warm.delete(key); void w?.then((h) => h?.release()); };

  /* Musik */
  let musicOn = true;
  let wanted: MediaDoc | null = null;
  let tuneSrc: Held | null = null;
  let tuneGeneration = 0;
  let fadeTimer: unknown = null;

  /* Media Session */
  let actionSet: StoryActions = {};
  let meta: { title: string; artist?: string } | null = null;

  const voicePlaying = (): boolean => clip !== null && !ended && !voice.paused;

  /* -- Musik: Lautstärke ------------------------------------------------------------------------------------------------------ */
  const musicTarget = (): number => (voicePlaying() ? MUSIC_DUCKED : MUSIC_VOLUME);
  /** Wohin gerade geblendet wird (0: die Musik geht aus — dann duckt die Erzählung nicht dazwischen). */
  let fadeTarget: number | null = null;
  let fadeThen: (() => void) | null = null;
  const fadeTo = (target: number, then?: () => void) => {
    if (fadeTimer !== null) { clearTimer(fadeTimer); fadeTimer = null; }
    /* Ein abgebrochenes Blenden ist trotzdem „fertig" (wer darauf wartet, prüft selbst, ob er noch gilt). */
    const before = fadeThen;
    fadeThen = null;
    fadeTarget = null;
    before?.();
    const start = tune.volume;
    let step = 0;
    const done = () => { fadeTimer = null; fadeTarget = null; const f = fadeThen; fadeThen = null; f?.(); };
    const tick = () => {
      step += 1;
      const v = step >= FADE_STEPS ? target : start + ((target - start) * step) / FADE_STEPS;
      tune.volume = Math.min(1, Math.max(0, v));
      if (step >= FADE_STEPS) { done(); return; }
      fadeTimer = setTimer(tick, FADE_MS / FADE_STEPS);
    };
    fadeThen = then ?? null;
    if (Math.abs(start - target) < 0.005) { tune.volume = target; done(); return; }
    fadeTarget = target;
    fadeTimer = setTimer(tick, FADE_MS / FADE_STEPS);
  };
  const duck = () => { if (tuneSrc !== null && !tune.paused && fadeTarget !== 0) fadeTo(musicTarget()); };
  /** Ein Fehler von `play()`: verweigert (Autoplay) — oder nur unterbrochen (ein neues `play`/`pause`), das ist keiner. */
  const playFailure = (error: unknown): 'blocked' | 'unreadable' | null => {
    const name = (error as { name?: unknown } | null)?.name;
    return name === 'AbortError' ? null : name === 'NotSupportedError' ? 'unreadable' : 'blocked';
  };

  const releaseTune = () => {
    tune.pause();
    tune.removeAttribute('src');
    try { tune.load(); } catch { /* manche Browser mögen das ohne Quelle nicht */ }
    tuneSrc?.release();
    tuneSrc = null;
  };

  const startTune = () => {
    if (tuneSrc === null || held || !musicOn || disposed) return;
    tune.play().then(() => { fadeTo(musicTarget()); }, (error: unknown) => { const why = playFailure(error); if (why !== null) events.onError?.(why); });
  };

  /* -- Media Session ---------------------------------------------------------------------------------------------------------- */
  const positionState = () => {
    const ms = session();
    if (ms === null || ms.setPositionState === undefined || clip === null) return;
    const length = clipBounds(bounds, Number.isFinite(voice.duration) ? voice.duration : null).length;
    if (length === null || length <= 0) return;
    try { ms.setPositionState({ duration: length, playbackRate: rate, position: Math.min(length, time()) }); } catch { /* ältere Browser */ }
  };
  const playbackState = () => {
    const ms = session();
    if (ms !== null) ms.playbackState = held ? 'paused' : voicePlaying() || (tuneSrc !== null && !tune.paused) ? 'playing' : 'paused';
  };

  /* -- Erzählung: Ende -------------------------------------------------------------------------------------------------------- */
  const clearNear = () => { if (nearTimer !== null) { clearTimer(nearTimer); nearTimer = null; } };
  const clearEnd = () => { clearNear(); if (endTimer !== null) { clearTimer(endTimer); endTimer = null; } };
  /** Auf „gleich zu Ende" stellen: auch ohne `to` (das Ende der Datei), sobald ihre Länge bekannt ist; ein sehr kurzer Ausschnitt meldet nichts. */
  const armNear = () => {
    clearNear();
    if (events.onNearEnd === undefined || nearSaid || ended || voice.paused) return;
    const to = bounds.to ?? (Number.isFinite(voice.duration) && voice.duration > 0 ? voice.duration : null);
    if (to === null || (to - bounds.from) / rate <= NEAR_END * 2) return;
    const gen = generation;
    const left = (to - voice.currentTime) / rate - NEAR_END;
    if (left <= END_SLACK) { nearSaid = true; events.onNearEnd(); return; }
    nearTimer = setTimer(() => { nearTimer = null; if (gen === generation) armNear(); }, Math.max(20, left * 1000));
  };
  const finish = (gen: number) => {
    if (gen !== generation || ended) return;
    ended = true;
    clearEnd();
    voice.pause();
    duck();
    playbackState();
    events.onEnded?.();
  };
  /** Den Zeitgeber auf das Ende des Ausschnitts stellen (die Restzeit, nach Geschwindigkeit). */
  const armEnd = () => {
    clearEnd();
    const gen = generation;
    armNear();
    if (gen !== generation || bounds.to === null || ended || voice.paused) return;
    const left = (bounds.to - voice.currentTime) / rate;
    if (left <= END_SLACK) { finish(gen); return; }
    endTimer = setTimer(() => {
      endTimer = null;
      if (gen !== generation) return;
      if (bounds.to !== null && voice.currentTime >= bounds.to - END_SLACK) finish(gen);
      else armEnd();
    }, Math.max(20, left * 1000));
  };

  function time(): number {
    if (clip === null) return 0;
    const t = voice.currentTime - bounds.from;
    const cap = bounds.to === null ? t : Math.min(t, bounds.to - bounds.from);
    return Math.max(0, cap);
  }

  /* Ereignisse des Elements */
  const onVoiceTime = () => {
    if (clip === null || ended) return;
    if (bounds.to !== null && voice.currentTime >= bounds.to - END_SLACK) { finish(generation); return; }
    const now = time();
    if (Math.abs(now - lastTime) >= TIME_EVERY) { lastTime = now; events.onTime?.(now); }
  };
  const onVoiceEnded = () => { if (clip !== null) finish(generation); };
  const onVoicePlay = () => { if (clip !== null && !ended) { armEnd(); duck(); playbackState(); positionState(); events.onPlaying?.(true); } };
  const onVoicePause = () => { clearEnd(); if (clip !== null && !ended) { duck(); playbackState(); events.onPlaying?.(false); } };
  const onVoiceError = () => { if (clip !== null && !ended && voice.src !== '') { ended = true; clearEnd(); duck(); events.onError?.('unreadable'); } };
  const onVoiceSeeked = () => { armEnd(); positionState(); };
  const listeners: [string, () => void][] = [
    ['timeupdate', onVoiceTime], ['ended', onVoiceEnded], ['playing', onVoicePlay], ['pause', onVoicePause], ['error', onVoiceError], ['seeked', onVoiceSeeked]
  ];
  for (const [type, fn] of listeners) voice.addEventListener(type, fn);

  const startVoice = async (gen: number) => {
    if (held || disposed || gen !== generation) return;
    voice.playbackRate = rate;
    try {
      await voice.play();
    } catch (error) {
      const why = playFailure(error);
      if (why !== null && gen === generation && !ended) events.onError?.(why);
      return;
    }
    if (gen === generation) { armEnd(); duck(); playbackState(); }
  };

  const api: StoryAudio = {
    async play(next: StoryClip | null, startAt = 0) {
      if (disposed) return;
      generation += 1;
      const gen = generation;
      clearEnd();
      nearSaid = false;
      lastTime = -1;
      if (next === null) {
        clip = null;
        ended = true;
        voice.pause();
        duck();
        playbackState();
        return;
      }
      clip = next;
      ended = false;
      const key = fileKey(next.media);
      if (voiceSrc === null || voiceSrc.key !== key) {
        voice.pause();
        const old = voiceSrc;
        voiceSrc = null;
        old?.release();
        let got: { url: string; release(): void };
        try {
          if (next.media.file === undefined) throw new MediaSourceError('missing', '');
          const pre = warm.get(key);
          warm.delete(key);
          const held = pre === undefined ? null : await pre;
          got = held ?? await source(lib, next.media);
        } catch (error) {
          if (gen === generation) { ended = true; duck(); events.onError?.(reasonOf(error)); }
          return;
        }
        if (gen !== generation || disposed) { got.release(); return; }
        voiceSrc = { key, url: got.url, release: () => got.release() };
        voice.src = got.url;
      }
      const known = Number.isFinite(voice.duration) && voice.duration > 0 ? voice.duration : next.media.duration;
      const b = clipBounds(next, known);
      bounds = { from: b.from, to: b.to };
      const offset = Math.max(0, startAt);
      if (b.length !== null && offset >= b.length - END_SLACK && b.to !== null) {
        /* Schon am Ende (ein Fortsetzen hinter dem Ausschnitt): gleich zu Ende. */
        voice.currentTime = b.to;
        finish(gen);
        return;
      }
      voice.currentTime = b.from + offset;
      await startVoice(gen);
      positionState();
    },
    pause() {
      if (disposed) return;
      held = true;
      clearEnd();
      voice.pause();
      if (tuneSrc !== null) tune.pause();
      playbackState();
    },
    async resume() {
      if (disposed) return;
      held = false;
      if (clip !== null && !ended) await startVoice(generation);
      if (tuneSrc !== null && musicOn && tune.paused) startTune();
      playbackState();
    },
    seek(second: number) {
      if (clip === null) return;
      const length = clipBounds(bounds, Number.isFinite(voice.duration) ? voice.duration : null).length;
      const s = Math.max(0, length === null ? second : Math.min(second, length));
      voice.currentTime = bounds.from + s;
      lastTime = -1;
      nearSaid = false;
      if (ended && bounds.to !== null && s < bounds.to - bounds.from - END_SLACK) {
        /* Zurück in einen beendeten Ausschnitt: er spielt wieder (und endet wieder). */
        ended = false;
        if (!held) void startVoice(generation);
      }
      armEnd();
      positionState();
    },
    time,
    get playing() { return voicePlaying(); },
    setRate(r: number) {
      rate = clampRate(r);
      voice.playbackRate = rate;
      armEnd();
      positionState();
    },
    async music(media: MediaDoc | null) {
      if (disposed) return;
      wanted = media;
      tuneGeneration += 1;
      const gen = tuneGeneration;
      if (media === null || media.file === undefined) {
        if (tuneSrc !== null) fadeTo(0, () => { if (gen === tuneGeneration) releaseTune(); });
        if (media !== null) events.onError?.('missing');
        return;
      }
      if (!musicOn) { if (tuneSrc !== null) releaseTune(); return; }
      const key = fileKey(media);
      if (tuneSrc !== null && tuneSrc.key === key) {
        /* Dieselbe Musik: läuft weiter (oder wieder, wenn sie angehalten war). */
        if (tune.paused) startTune(); else fadeTo(musicTarget());
        return;
      }
      if (tuneSrc !== null) {
        await new Promise<void>((resolve) => fadeTo(0, resolve));
        if (gen !== tuneGeneration) return;
        releaseTune();
      }
      let got: { url: string; release(): void };
      try {
        got = await source(lib, media);
      } catch (error) {
        if (gen === tuneGeneration) events.onError?.(reasonOf(error));
        return;
      }
      if (gen !== tuneGeneration || disposed) { got.release(); return; }
      tuneSrc = { key, url: got.url, release: () => got.release() };
      tune.src = got.url;
      tune.loop = true;
      tune.volume = 0;
      tune.currentTime = 0;
      startTune();
    },
    setMusicOn(on: boolean) {
      if (on === musicOn) return;
      musicOn = on;
      tuneGeneration += 1;
      const gen = tuneGeneration;
      if (!on) {
        if (tuneSrc !== null) fadeTo(0, () => { if (gen === tuneGeneration) releaseTune(); });
        return;
      }
      const again = wanted;
      wanted = null;
      void api.music(again);
    },
    metadata(m: { readonly title: string; readonly artist?: string }) {
      meta = { title: m.title, ...(m.artist === undefined ? {} : { artist: m.artist }) };
      const ms = session();
      if (ms === null) return;
      try { ms.metadata = makeMeta({ title: m.title, artist: m.artist ?? '', album: '' }); } catch { /* ältere Browser */ }
    },
    actions(a: StoryActions) {
      actionSet = a;
      const ms = session();
      if (ms === null) return;
      const set = (action: string, fn: ((d: { seekTime?: number; seekOffset?: number }) => void) | null) => { try { ms.setActionHandler(action, fn); } catch { /* nicht jede Aktion überall */ } };
      set('play', () => { if (actionSet.play !== undefined) actionSet.play(); else void api.resume(); });
      set('pause', () => { if (actionSet.pause !== undefined) actionSet.pause(); else api.pause(); });
      set('seekbackward', () => { if (actionSet.back10 !== undefined) actionSet.back10(); else api.seek(time() - 10); });
      set('nexttrack', actionSet.next === undefined ? null : () => actionSet.next?.());
      set('seekto', (d) => { if (typeof d.seekTime === 'number') api.seek(d.seekTime); });
    },
    prefetch(media: MediaDoc) {
      if (disposed || media.file === undefined) return;
      const key = fileKey(media);
      if (voiceSrc?.key === key || warm.has(key)) return;
      while (warm.size >= 2) dropWarm(warm.keys().next().value as string);
      const p: Promise<Held | null> = source(lib, media).then((got) => ({ key, url: got.url, release: () => got.release() }), () => null);
      warm.set(key, p);
      void p.then((h) => {
        if (h === null) { if (warm.get(key) === p) warm.delete(key); return; }
        if (disposed) { h.release(); return; }
        if (warm.get(key) === p) { warmEl.src = h.url; try { warmEl.load(); } catch { /* s. o. */ } }
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const key of [...warm.keys()]) dropWarm(key);
      warmEl.removeAttribute('src');
      generation += 1;
      tuneGeneration += 1;
      clearEnd();
      if (fadeTimer !== null) { clearTimer(fadeTimer); fadeTimer = null; }
      for (const [type, fn] of listeners) voice.removeEventListener(type, fn);
      voice.pause();
      voice.removeAttribute('src');
      try { voice.load(); } catch { /* s. o. */ }
      voiceSrc?.release();
      voiceSrc = null;
      releaseTune();
      clip = null;
      const ms = session();
      if (ms !== null) {
        for (const action of ['play', 'pause', 'seekbackward', 'nexttrack', 'seekto']) { try { ms.setActionHandler(action, null); } catch { /* s. o. */ } }
        if (meta !== null) { try { ms.metadata = null; } catch { /* s. o. */ } }
        ms.playbackState = 'none';
      }
    }
  };
  return api;
}
