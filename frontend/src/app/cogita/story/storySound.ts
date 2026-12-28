/**
 * 2026-12-24 — THE SOUND OF A STORY WITHOUT A GAP (owner: "the new audio starts 1 second earlier, so that it is fluently connected";
 * "it should really load it in advance") — the engine of the story player (`StoryStage.tsx`). It does what `media/storyAudio.ts` does
 * (narration of a whole file or of a piece [from, to) of the ONE long recording, music below it — ducked while someone speaks —, speed,
 * 10 s back, Media Session) and keeps its types and pure helpers, but the narration has TWO decks:
 * <code>
 *   join      `play(next, at, 'join')` while a clip still sounds: the old one rings out on its deck (fading over what is left of it, at most
 *             `lead` seconds), the new one starts at once on the other deck — no silence between them. The same long recording read on
 *             (the next piece begins where this one ends) simply plays on: no seam, no second voice
 *   lead      `onNearEnd` comes `lead` heard seconds before the end (the player turns the page there and joins the next clip); a clip
 *             shorter than two leads gets none — it ends (`onEnded`) and the next one follows at once
 *   ready     `prefetch(media, from)` opens the next file and buffers it, already at its first second, on the free deck: it starts at once;
 *             `prefetch(media, from, false)` only opens it: the step after the next one, and (2026-12-28) every step that MAY follow a question or a
 *             choice — which one it is, only the answer says. At most `keep` files stay open besides the decks (two, if nothing is said)
 *   cut       every other `play` (Dalej, a jump, a new start) stops the old clip at once
 *   speed     one rate for both decks, the pitch kept (`preservesPitch`)
 * </code>
 * Sources come from `mediaStore.ts` `mediaSource` (service worker / blob — so files kept on the device play as before); a deck releases
 * its source only when it gets another one or at `dispose`, never while it still sounds. `deps` replace element, source, session and
 * timers for the check without a browser (`scripts/app-story-media-check.mjs`).
 */

import type { MediaDoc } from '../layers/layers';
import { MediaSourceError, mediaSource } from '../media/mediaStore';
import {
  clampRate, clipBounds, FADE_MS, MUSIC_DUCKED, MUSIC_VOLUME,
  type AudioLike, type MediaSessionLike, type StoryActions, type StoryAudioDeps, type StoryAudioEvents, type StoryClip
} from '../media/storyAudio';
import type { CogitaLibrary } from '../store';

export type JoinHow = 'cut' | 'join';

export interface StorySound {
  /** A clip from `startAt` seconds in it; `null` stops the narration. `join`: the clip that still sounds rings out under the new one. */
  play(clip: StoryClip | null, startAt?: number, how?: JoinHow): Promise<void>;
  pause(): void;
  resume(): Promise<void>;
  /** Seconds in the clip. */
  seek(second: number): void;
  time(): number;
  /** The clip of now is playing (a clip ringing out does not count). */
  readonly playing: boolean;
  /** 0.75 … 2, both decks, pitch kept. */
  setRate(rate: number): void;
  music(media: MediaDoc | null): Promise<void>;
  setMusicOn(on: boolean): void;
  metadata(m: { readonly title: string; readonly artist?: string }): void;
  actions(a: StoryActions): void;
  /** Open a coming file — `buffer`: and lay it ready on the free deck at `from`, so that it starts at once. `keep`: how many may stay open. */
  prefetch(media: MediaDoc, from?: number, buffer?: boolean, keep?: number): void;
  dispose(): void;
}

export interface StorySoundOptions {
  /** How long before the end `onNearEnd` comes and how long a clip may ring out (heard seconds). */
  readonly lead?: number;
}

/* -- Small constants ---------------------------------------------------------------------------------------------------------- */
const FADE_STEPS = 8;
/** `onTime` at most this often (seconds). */
const TIME_EVERY = 0.25;
/** Tolerance at the end of a clip (seconds). */
const END_SLACK = 0.04;
/** A clip of the same recording that begins this close to where it stands plays on (seconds of the file). */
const SEAM = 0.3;
/** Steps of the fade of a clip that rings out. */
const TAIL_STEPS = 10;

const defaultSession = (): MediaSessionLike | null =>
  (typeof navigator !== 'undefined' && 'mediaSession' in navigator ? (navigator as unknown as { mediaSession: MediaSessionLike }).mediaSession : null);

const defaultAudio = (): AudioLike => {
  const el = new Audio();
  el.preload = 'auto';
  el.setAttribute('playsinline', '');
  /* A faster voice keeps its pitch (the default of every browser — said here so it stays so). */
  (el as { preservesPitch?: boolean }).preservesPitch = true;
  return el as unknown as AudioLike;
};

const defaultMeta = (init: { title: string; artist: string; album: string }): unknown => {
  const Meta = (globalThis as { MediaMetadata?: new (i: Record<string, unknown>) => unknown }).MediaMetadata;
  return Meta === undefined ? null : new Meta(init);
};

const fileKey = (m: MediaDoc): string => `${m.file?.library ?? ''}:${m.file?.file ?? m.id}`;

const reasonOf = (error: unknown): 'missing' | 'unreadable' =>
  (error instanceof MediaSourceError && error.reason === 'missing' ? 'missing' : 'unreadable');

/** An open source. */
interface Held {
  readonly key: string;
  readonly url: string;
  release(): void;
}

/** One deck of the narration: an element and the source it holds. */
interface Deck {
  readonly el: AudioLike;
  src: Held | null;
}

/** A clip that rings out on its deck while the next one already speaks. */
interface Tail {
  readonly deck: Deck;
  stop: unknown;
  fade: unknown;
}

export function createStorySound(lib: CogitaLibrary, events: StoryAudioEvents, deps: StoryAudioDeps = {}, options: StorySoundOptions = {}): StorySound {
  const makeAudio = deps.audio ?? defaultAudio;
  const source = deps.source ?? mediaSource;
  const session = deps.session ?? defaultSession;
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>));
  const makeMeta = deps.metadata ?? defaultMeta;
  const lead = Math.max(0, options.lead ?? 1);

  /* The elements in this order: the first deck, the music, the second deck (silent until it speaks). */
  const deckA: Deck = { el: makeAudio(), src: null };
  const tune = makeAudio();
  tune.loop = true;
  tune.volume = 0;
  const deckB: Deck = { el: makeAudio(), src: null };
  deckB.el.volume = 0;
  const otherOf = (d: Deck): Deck => (d === deckA ? deckB : deckA);
  /** The deck of the clip of now. */
  let cur = deckA;

  let disposed = false;
  let rate = 1;
  /** Held by the learner / the lock screen (until `resume`). */
  let held = false;

  /* Narration */
  let clip: StoryClip | null = null;
  let bounds: { from: number; to: number | null } = { from: 0, to: null };
  /** Counts every `play` — a late source of an earlier call is dropped, an end reported once. */
  let generation = 0;
  let ended = true;
  let endTimer: unknown = null;
  let nearTimer: unknown = null;
  let nearSaid = false;
  let lastTime = -1;
  let tail: Tail | null = null;

  /* Coming files: key → open source (at most two besides the decks); what the free deck should hold next. */
  const warm = new Map<string, Promise<Held | null>>();
  let ready: { readonly key: string; readonly from: number } | null = null;
  const dropWarm = (key: string) => { const w = warm.get(key); warm.delete(key); void w?.then((h) => h?.release()); };

  /* Music */
  let musicOn = true;
  let wanted: MediaDoc | null = null;
  let tuneSrc: Held | null = null;
  let tuneGeneration = 0;
  let fadeTimer: unknown = null;

  /* Media Session */
  let actionSet: StoryActions = {};
  let meta: { title: string; artist?: string } | null = null;

  const clipPlaying = (): boolean => clip !== null && !ended && !cur.el.paused;
  /** Someone speaks (the clip of now, or one ringing out): the music stays low. */
  const voicePlaying = (): boolean => clipPlaying() || tail !== null;

  /* -- Music: volume ---------------------------------------------------------------------------------------------------------- */
  const musicTarget = (): number => (voicePlaying() ? MUSIC_DUCKED : MUSIC_VOLUME);
  let fadeTarget: number | null = null;
  let fadeThen: (() => void) | null = null;
  const fadeTo = (target: number, then?: () => void) => {
    if (fadeTimer !== null) { clearTimer(fadeTimer); fadeTimer = null; }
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
  /** A failed `play()`: refused (autoplay) — or only interrupted (a new play/pause), which is none. */
  const playFailure = (error: unknown): 'blocked' | 'unreadable' | null => {
    const name = (error as { name?: unknown } | null)?.name;
    return name === 'AbortError' ? null : name === 'NotSupportedError' ? 'unreadable' : 'blocked';
  };

  const releaseTune = () => {
    tune.pause();
    tune.removeAttribute('src');
    try { tune.load(); } catch { /* some browsers dislike it without a source */ }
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
    const length = clipBounds(bounds, Number.isFinite(cur.el.duration) ? cur.el.duration : null).length;
    if (length === null || length <= 0) return;
    try { ms.setPositionState({ duration: length, playbackRate: rate, position: Math.min(length, time()) }); } catch { /* older browsers */ }
  };
  const playbackState = () => {
    const ms = session();
    if (ms !== null) ms.playbackState = held ? 'paused' : voicePlaying() || (tuneSrc !== null && !tune.paused) ? 'playing' : 'paused';
  };

  /* -- The clip that rings out ------------------------------------------------------------------------------------------------ */
  /** The free deck: neither the one ringing out nor the one with a running clip (the other one first: the ended clip keeps its file). */
  const freeDeck = (): Deck | null => {
    for (const d of [otherOf(cur), cur]) {
      if (tail?.deck === d) continue;
      if (d === cur && clip !== null && !ended) continue;
      return d;
    }
    return null;
  };

  /** Lay the next file ready on the free deck, at its first second (silent until it speaks). */
  const loadReady = () => {
    const want = ready;
    if (want === null || disposed) return;
    const deck = freeDeck();
    /* The deck of now holds that file already (the one long recording reads on): nothing to lay ready. */
    if (deck === null || deck.src?.key === want.key || cur.src?.key === want.key) return;
    const pending = warm.get(want.key);
    if (pending === undefined) return;
    void pending.then((h) => {
      if (h === null || disposed || ready !== want || warm.get(want.key) !== pending) return;
      const d = freeDeck();
      if (d === null || d.src?.key === want.key) return;
      /* The deck owns it now. */
      warm.delete(want.key);
      d.el.pause();
      const old = d.src;
      d.src = h;
      old?.release();
      d.el.volume = 0;
      d.el.preload = 'auto';
      d.el.src = h.url;
      try { d.el.load(); } catch { /* see above */ }
      d.el.currentTime = want.from;
    });
  };

  const dropTail = () => {
    const t = tail;
    if (t === null) return;
    tail = null;
    if (t.stop !== null) clearTimer(t.stop);
    if (t.fade !== null) clearTimer(t.fade);
    t.deck.el.pause();
    t.deck.el.volume = 0;
    duck();
    playbackState();
    loadReady();
  };

  /** The clip on `deck` plays on to its end (`to`, else the end of the file), fading out; nothing is reported about it any more. */
  const ringOut = (deck: Deck, to: number | null) => {
    dropTail();
    const el = deck.el;
    const end = to ?? (Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null);
    const left = Math.min(lead, end === null ? lead : Math.max(0, (end - el.currentTime) / rate));
    if (el.paused || left <= END_SLACK) { el.pause(); el.volume = 0; return; }
    const t: Tail = { deck, stop: null, fade: null };
    tail = t;
    const start = el.volume;
    let step = 0;
    const tick = () => {
      t.fade = null;
      if (tail !== t) return;
      step += 1;
      /* An equal-power fade: the last words stay audible, the end is soft. */
      el.volume = Math.max(0, Math.min(1, start * Math.cos((Math.min(1, step / TAIL_STEPS) * Math.PI) / 2)));
      if (step < TAIL_STEPS) t.fade = setTimer(tick, (left * 1000) / TAIL_STEPS);
    };
    t.fade = setTimer(tick, (left * 1000) / TAIL_STEPS);
    t.stop = setTimer(() => { t.stop = null; if (tail === t) dropTail(); }, left * 1000);
  };

  /* -- Narration: the end ----------------------------------------------------------------------------------------------------- */
  const clearNear = () => { if (nearTimer !== null) { clearTimer(nearTimer); nearTimer = null; } };
  const clearEnd = () => { clearNear(); if (endTimer !== null) { clearTimer(endTimer); endTimer = null; } };
  /** "Nearly over": `lead` heard seconds before the end (also without `to`, once the length of the file is known); a short clip gets none. */
  const armNear = () => {
    clearNear();
    if (events.onNearEnd === undefined || nearSaid || ended || cur.el.paused) return;
    const to = bounds.to ?? (Number.isFinite(cur.el.duration) && cur.el.duration > 0 ? cur.el.duration : null);
    if (to === null || (to - bounds.from) / rate <= lead * 2) return;
    const gen = generation;
    const left = (to - cur.el.currentTime) / rate - lead;
    if (left <= END_SLACK) { nearSaid = true; events.onNearEnd(); return; }
    nearTimer = setTimer(() => { nearTimer = null; if (gen === generation) armNear(); }, Math.max(20, left * 1000));
  };
  const finish = (gen: number) => {
    if (gen !== generation || ended) return;
    ended = true;
    clearEnd();
    cur.el.pause();
    duck();
    playbackState();
    events.onEnded?.();
    loadReady();
  };
  /** The timer on the end of the clip (what is left, by the speed). */
  const armEnd = () => {
    clearEnd();
    const gen = generation;
    armNear();
    if (gen !== generation || bounds.to === null || ended || cur.el.paused) return;
    const left = (bounds.to - cur.el.currentTime) / rate;
    if (left <= END_SLACK) { finish(gen); return; }
    endTimer = setTimer(() => {
      endTimer = null;
      if (gen !== generation) return;
      if (bounds.to !== null && cur.el.currentTime >= bounds.to - END_SLACK) finish(gen);
      else armEnd();
    }, Math.max(20, left * 1000));
  };

  function time(): number {
    if (clip === null) return 0;
    const t = cur.el.currentTime - bounds.from;
    const cap = bounds.to === null ? t : Math.min(t, bounds.to - bounds.from);
    return Math.max(0, cap);
  }

  /* The events of the decks: only the deck of now speaks for the clip; the one ringing out only stops at its end. */
  const onVoiceTime = () => {
    if (clip === null || ended) return;
    if (bounds.to !== null && cur.el.currentTime >= bounds.to - END_SLACK) { finish(generation); return; }
    const now = time();
    if (Math.abs(now - lastTime) >= TIME_EVERY) { lastTime = now; events.onTime?.(now); }
  };
  const onVoicePlay = () => { if (clip !== null && !ended) { armEnd(); duck(); playbackState(); positionState(); events.onPlaying?.(true); } };
  const onVoicePause = () => { clearEnd(); if (clip !== null && !ended) { duck(); playbackState(); events.onPlaying?.(false); } };
  const bind = (deck: Deck): [string, () => void][] => {
    const mine = (fn: () => void) => () => { if (deck === cur && tail?.deck !== deck) fn(); };
    const list: [string, () => void][] = [
      ['timeupdate', mine(onVoiceTime)],
      ['ended', () => { if (tail?.deck === deck) dropTail(); else if (deck === cur && clip !== null) finish(generation); }],
      /* A late event of an element that has changed its mind since is no news. */
      ['playing', mine(() => { if (!deck.el.paused) onVoicePlay(); })],
      ['pause', mine(() => { if (deck.el.paused) onVoicePause(); })],
      ['error', mine(() => { if (clip !== null && !ended && deck.el.src !== '') { ended = true; clearEnd(); duck(); events.onError?.('unreadable'); } })],
      ['seeked', mine(() => { armEnd(); positionState(); })]
    ];
    for (const [type, fn] of list) deck.el.addEventListener(type, fn);
    return list;
  };
  const listeners: [Deck, [string, () => void][]][] = [[deckA, bind(deckA)], [deckB, bind(deckB)]];

  const startVoice = async (gen: number) => {
    if (held || disposed || gen !== generation) return;
    const el = cur.el;
    el.playbackRate = rate;
    try {
      await el.play();
    } catch (error) {
      const why = playFailure(error);
      if (why !== null && gen === generation && !ended) events.onError?.(why);
      return;
    }
    if (gen === generation) { armEnd(); duck(); playbackState(); }
  };

  const knownDuration = (el: AudioLike, media: MediaDoc): number | null =>
    (Number.isFinite(el.duration) && el.duration > 0 ? el.duration : media.duration ?? null);

  const api: StorySound = {
    async play(next: StoryClip | null, startAt = 0, how: JoinHow = 'cut') {
      if (disposed) return;
      generation += 1;
      const gen = generation;
      clearEnd();
      nearSaid = false;
      lastTime = -1;
      const join = how === 'join' && clipPlaying() && !held;
      /* What was laid ready is used now (or not wanted any more): the player says what comes next with its next prefetch. */
      ready = null;
      if (next === null) {
        if (join) { ringOut(cur, bounds.to); cur = otherOf(cur); } else { dropTail(); cur.el.pause(); }
        clip = null;
        ended = true;
        duck();
        playbackState();
        return;
      }
      const key = fileKey(next.media);
      if (join && cur.src?.key === key) {
        const b = clipBounds(next, knownDuration(cur.el, next.media));
        const at = b.from + Math.max(0, startAt);
        const pos = cur.el.currentTime;
        if (at >= pos - SEAM && at <= pos + lead * rate + SEAM) {
          /* The same recording read on: it simply plays on (what is left of the old piece is heard, then the new one — one voice). */
          dropTail();
          clip = next;
          ended = false;
          bounds = { from: b.from, to: b.to };
          armEnd();
          duck();
          playbackState();
          positionState();
          return;
        }
      }
      if (join && cur.src?.key !== key) {
        /* The old clip rings out on its deck; the new one takes the other (perhaps laid ready there already). */
        ringOut(cur, bounds.to);
        cur = otherOf(cur);
      } else {
        dropTail();
        if (cur.src?.key !== key && otherOf(cur).src?.key === key) { cur.el.pause(); cur.el.volume = 0; cur = otherOf(cur); }
      }
      clip = next;
      ended = false;
      const deck = cur;
      if (deck.src === null || deck.src.key !== key) {
        deck.el.pause();
        const old = deck.src;
        deck.src = null;
        old?.release();
        let got: { url: string; release(): void };
        try {
          if (next.media.file === undefined) throw new MediaSourceError('missing', '');
          const pre = warm.get(key);
          warm.delete(key);
          const opened = pre === undefined ? null : await pre;
          got = opened ?? await source(lib, next.media);
        } catch (error) {
          if (gen === generation) { ended = true; duck(); events.onError?.(reasonOf(error)); }
          return;
        }
        if (gen !== generation || disposed) { got.release(); return; }
        deck.src = { key, url: got.url, release: () => got.release() };
        deck.el.src = got.url;
      }
      deck.el.volume = 1;
      deck.el.playbackRate = rate;
      const b = clipBounds(next, knownDuration(deck.el, next.media));
      bounds = { from: b.from, to: b.to };
      const offset = Math.max(0, startAt);
      if (b.length !== null && offset >= b.length - END_SLACK && b.to !== null) {
        /* Already past the end (resuming behind the clip): over at once. */
        deck.el.currentTime = b.to;
        finish(gen);
        return;
      }
      /* A deck laid ready already stands there (a needless seek would cost a moment). */
      if (Math.abs(deck.el.currentTime - (b.from + offset)) > 0.01) deck.el.currentTime = b.from + offset;
      await startVoice(gen);
      positionState();
      loadReady();
    },
    pause() {
      if (disposed) return;
      held = true;
      clearEnd();
      dropTail();
      cur.el.pause();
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
      dropTail();
      const length = clipBounds(bounds, Number.isFinite(cur.el.duration) ? cur.el.duration : null).length;
      const s = Math.max(0, length === null ? second : Math.min(second, length));
      cur.el.currentTime = bounds.from + s;
      lastTime = -1;
      nearSaid = false;
      if (ended && bounds.to !== null && s < bounds.to - bounds.from - END_SLACK) {
        /* Back into an ended clip: it plays again (and ends again). */
        ended = false;
        if (!held) void startVoice(generation);
      }
      armEnd();
      positionState();
    },
    time,
    get playing() { return clipPlaying(); },
    setRate(r: number) {
      rate = clampRate(r);
      deckA.el.playbackRate = rate;
      deckB.el.playbackRate = rate;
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
      try { ms.metadata = makeMeta({ title: m.title, artist: m.artist ?? '', album: '' }); } catch { /* older browsers */ }
    },
    actions(a: StoryActions) {
      actionSet = a;
      const ms = session();
      if (ms === null) return;
      const set = (action: string, fn: ((d: { seekTime?: number; seekOffset?: number }) => void) | null) => { try { ms.setActionHandler(action, fn); } catch { /* not every action everywhere */ } };
      set('play', () => { if (actionSet.play !== undefined) actionSet.play(); else void api.resume(); });
      set('pause', () => { if (actionSet.pause !== undefined) actionSet.pause(); else api.pause(); });
      set('seekbackward', () => { if (actionSet.back10 !== undefined) actionSet.back10(); else api.seek(time() - 10); });
      set('nexttrack', actionSet.next === undefined ? null : () => actionSet.next?.());
      set('seekto', (d) => { if (typeof d.seekTime === 'number') api.seek(d.seekTime); });
    },
    prefetch(media: MediaDoc, from = 0, buffer = true, keep = 2) {
      if (disposed || media.file === undefined) return;
      const key = fileKey(media);
      if (buffer) ready = { key, from: Math.max(0, from) };
      /* Playing now (the long recording reads on), or already laid ready. */
      if (cur.src?.key === key || otherOf(cur).src?.key === key) return;
      if (!warm.has(key)) {
        for (const k of [...warm.keys()]) { if (warm.size < Math.max(1, keep)) break; if (k !== ready?.key) dropWarm(k); }
        const p: Promise<Held | null> = source(lib, media).then((got) => ({ key, url: got.url, release: () => got.release() }), () => null);
        warm.set(key, p);
        void p.then((h) => {
          if (h === null) { if (warm.get(key) === p) warm.delete(key); return; }
          if (disposed) { h.release(); return; }
          if (ready?.key === key) loadReady();
        });
        return;
      }
      /* Still wanted: the last one to be let go. */
      const open = warm.get(key)!;
      warm.delete(key);
      warm.set(key, open);
      if (buffer) loadReady();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const key of [...warm.keys()]) dropWarm(key);
      generation += 1;
      tuneGeneration += 1;
      clearEnd();
      if (tail !== null) { if (tail.stop !== null) clearTimer(tail.stop); if (tail.fade !== null) clearTimer(tail.fade); tail = null; }
      if (fadeTimer !== null) { clearTimer(fadeTimer); fadeTimer = null; }
      for (const [deck, list] of listeners) {
        for (const [type, fn] of list) deck.el.removeEventListener(type, fn);
        deck.el.pause();
        deck.el.removeAttribute('src');
        try { deck.el.load(); } catch { /* see above */ }
        deck.src?.release();
        deck.src = null;
      }
      releaseTune();
      clip = null;
      const ms = session();
      if (ms !== null) {
        for (const action of ['play', 'pause', 'seekbackward', 'nexttrack', 'seekto']) { try { ms.setActionHandler(action, null); } catch { /* see above */ } }
        if (meta !== null) { try { ms.metadata = null; } catch { /* see above */ } }
        ms.playbackState = 'none';
      }
    }
  };
  return api;
}
