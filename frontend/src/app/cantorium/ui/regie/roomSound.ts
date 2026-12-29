/**
 * 2026-12-26 — LISTENING IN THE CONTROL ROOM (documentation/CANTORIUM.md "Control room"): one player for the voice, a phrase in a loop,
 * and two versions of a phrase running in step (a switch is only a gain, so the place in the music stays). It is the editor's
 * player (`edit/player.ts`) over the editor's sound (`edit/sound.ts`: finished renders, else the original), with versions put together
 * here as extra "takes". The voice sounds alone or with the others: their recorded takes, or, for a voice nobody has sung yet,
 * its written part (the guide synth). Browser glue.
 * 2026-12-29 — Nobody waits for a voice that is not heard: alone, the sound begins as soon as its own takes are there, and the others are
 * fetched behind it, one after another; `waits` says what a sound that was asked for is still waiting for.
 */

import type { LibraryStore } from '../../../library/libraryStore';
import type { Score } from '../../../music/score/score';
import { guideSources } from '../../engine/headphoneMix';
import { WIDTHS, type Width } from '../../dsp/regie/window';
import { studioIndex, type Doc } from '../../store/docs';
import { otherSinger, type BaseSource } from '../record/rig';
import type { CompSegment, TakeDoc, TrackDoc } from '../../store/model';
import { EditPlayer, type PlayPiece, type PlayTrack } from '../edit/player';
import { defaultTake, playedPieces } from '../edit/sessionPlan';
import { EditSound } from '../edit/sound';
import type { Pair } from './room';

export type Company = 'alone' | 'choir';
/** What a sound waits for: the recording of the voice, a correction that is rendered, the other voices. */
export type Waits = 'take' | 'render' | 'others';

/** The guide of a voice not sung yet, against the sung ones. */
const GUIDE_GAIN = 10 ** (-12 / 20);
const GUIDE_SR = 44100;
const KEY = 'cantorium.regie.company.v1', WIDTH_KEY = 'cantorium.regie.width.v1';

const storedCompany = (): Company => { try { return localStorage.getItem(KEY) === 'choir' ? 'choir' : 'alone'; } catch { return 'alone'; } };

const storedWidth = (): Width => { try { return WIDTHS.find((w) => w === localStorage.getItem(WIDTH_KEY)) ?? 'near'; } catch { return 'near'; } };

export class RoomSound {
  private readonly sound: EditSound;
  private readonly player: EditPlayer;
  private readonly extra = new Map<string, { readonly audio: Float32Array; readonly sr: number }>();
  private readonly listeners = new Set<() => void>();
  private watch: ReturnType<typeof setInterval> | null = null;
  private serial = 0;
  private tick = 0;
  /** What plays now, by the name its button gave it. */
  what: string | null = null;
  /** `what` was asked for and does not sound yet: what it waits for; null: it sounds (or nothing was asked for). */
  waits: Waits | null = null;
  private unwait: (() => void) | null = null;
  private joining = false;
  /** Others came after this began to play, while nobody listened to them. */
  private late = false;
  private gone = false;
  private readonly unreadable = new Set<string>();
  /** The version that is heard (0 or 1) while a pair plays. */
  side: 0 | 1 = 0;
  company: Company = storedCompany();
  /** A new recording is first heard over the others, whatever was chosen; a choice made meanwhile holds. */
  private together = false;
  /** How much is heard around the word a card is about. */
  width: Width = storedWidth();
  private tracks: (audible: boolean) => PlayTrack[] = () => [];
  private onEnd: (() => void) | null = null;
  private base: readonly BaseSource[] = [];
  private readonly baseAt = new Map<string, number>();
  private readonly loading = new Set<string>();

  constructor(private readonly store: LibraryStore, private readonly sessionId: string, private readonly trackId: string, private readonly score: Score | null, private readonly a4: number) {
    this.sound = new EditSound(store, (take) => this.player.correctedChanged(take));
    this.player = new EditPlayer({
      original: (id) => this.extra.get(id) ?? this.sound.original(id),
      corrected: (id) => (this.extra.has(id) ? null : this.sound.corrected(id)),
      levelDb: (id) => (this.extra.has(id) ? 0 : this.sound.levelDb(id)),
      /* `begin` has loaded what must be there. */
      prepare: () => Promise.resolve()
    });
  }

  /** Finished voices of the base among the others: loaded when somebody listens in company, and in time with the rest from the next press on. */
  setBase(voices: readonly BaseSource[]): void { this.base = voices; if (this.companyNow() === 'choir') this.loadBase(); this.emit(); }
  private loadBase(): void {
    for (const b of this.base) {
      const id = `extra:${b.id}`;
      if (this.extra.has(id) || this.loading.has(id)) continue;
      this.loading.add(id);
      void b.sound(GUIDE_SR).then((s) => { this.extra.set(id, { audio: s.audio, sr: GUIDE_SR }); this.baseAt.set(id, s.at); }, () => undefined).finally(() => { this.loading.delete(id); });
    }
  }
  /** Not the written voice that is worked on: another singer of it would only lie on it. */
  private baseHeard(): readonly BaseSource[] {
    const own = studioIndex(this.store).tracks.get(this.trackId)?.doc.part;
    return this.base.filter((b) => own === undefined || b.part === undefined || b.part.partId !== own.partId || b.part.voice !== own.voice);
  }

  readonly subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  readonly version = (): number => this.tick;
  private emit(): void { this.tick += 1; for (const fn of [...this.listeners]) fn(); }

  /** Whether other voices can be heard with this one. */
  hasCompany(): boolean {
    const index = studioIndex(this.store);
    return this.baseHeard().length > 0 || (index.tracksOf.get(this.sessionId) ?? []).some((t) => this.sounds(t) && ((index.takesOf.get(t.id) ?? []).length > 0 || (this.score !== null && t.doc.part !== undefined)));
  }

  /** Another row that is heard with this one: not another singer of the same written voice, who would only lie on it. */
  private sounds(t: Doc<TrackDoc>): boolean {
    const own = studioIndex(this.store).tracks.get(this.trackId)?.doc;
    return t.id !== this.trackId && !(own !== undefined && otherSinger(own, t.doc));
  }

  /** Who sounds with the voice now. */
  companyNow(): Company { return this.together ? 'choir' : this.company; }
  withOthers(on: boolean): void { if (on !== this.together) { this.together = on; this.emit(); } }

  setCompany(c: Company): void {
    this.together = false;
    this.company = c;
    try { localStorage.setItem(KEY, c); } catch { /* only for now */ }
    if (c === 'alone') this.unwait?.();
    if (this.what !== null) {
      const tracks = this.tracks(c === 'choir');
      this.player.setTracks(tracks);
      if (c === 'choir' && this.waits === null) {
        if (this.late) this.joinIn();
        this.sound.wantFinals(this.takesIn(tracks, false).filter((id) => this.sound.has(id)));
        void this.fetchOthers();
      }
    }
    this.emit();
  }

  /** The recorded takes in these tracks: of the voice itself, or of the others. */
  private takesIn(tracks: readonly PlayTrack[], own: boolean): string[] {
    return [...new Set(tracks.filter((t) => (t.id === 'voice' || t.id.startsWith('version')) === own).flatMap((t) => t.pieces.map((p) => p.take)))].filter((id) => !this.extra.has(id));
  }
  private joinIn(): void { this.late = false; this.player.joinIn(); }
  /** The others, one after another (what a card asks for meanwhile comes between two of them); then they join in. */
  private async fetchOthers(): Promise<void> {
    if (this.joining) return;
    this.joining = true;
    let came = false;
    const missing = (): string | undefined => this.takesIn(this.tracks(this.companyNow() === 'choir'), false).find((id) => !this.sound.has(id) && !this.unreadable.has(id));
    try {
      for (let id = missing(); id !== undefined && !this.gone; id = missing()) {
        const one = id;
        await this.sound.prepare([one], this.companyNow() === 'choir').catch(() => { this.unreadable.add(one); });
        came = true;
      }
    } finally { this.joining = false; }
    if (!came || this.gone || this.what === null || this.waits !== null) return;
    if (this.companyNow() === 'choir') this.joinIn(); else this.late = true;
  }

  setWidth(w: Width): void {
    this.width = w;
    try { localStorage.setItem(WIDTH_KEY, w); } catch { /* only for now */ }
    this.emit();
  }

  /** The other voices: always scheduled, heard only in company, so that the choice changes while the sound plays on. */
  private others(audible: boolean): PlayTrack[] {
    if (audible) this.loadBase();
    const index = studioIndex(this.store), base = this.baseHeard();
    const takes = new Map<string, TakeDoc>([...index.takes].map(([id, t]) => [id, t.doc]));
    const out: PlayTrack[] = [];
    for (const t of index.tracksOf.get(this.sessionId) ?? []) {
      if (!this.sounds(t)) continue;
      const mine = index.takesOf.get(t.id) ?? [];
      if (mine.length > 0) { out.push({ id: t.id, audible, pieces: playedPieces(t.doc, takes, defaultTake(t.doc, mine), false) }); continue; }
      const part = t.doc.part;
      if (this.score === null || part === undefined || base.some((b) => b.part?.partId === part.partId && b.part.voice === part.voice)) continue;
      const id = `guide:${t.id}`;
      if (!this.extra.has(id)) {
        if (!audible) continue;
        const audio = guideSources(this.score, [{ partId: part.partId, voice: part.voice, levelDb: 0, pan: 0, transpose: t.doc.transpose ?? 0 }], GUIDE_SR, { a4: this.a4 })[0]?.audio[0];
        this.extra.set(id, { audio: (audio ?? new Float32Array(1)).map((v) => v * GUIDE_GAIN), sr: GUIDE_SR });
      }
      const len = this.extra.get(id)!.audio.length / GUIDE_SR;
      out.push({ id: t.id, audible, pieces: [{ take: id, at: 0, from: 0, to: len, fadeIn: 0, fadeOut: 0 }] });
    }
    for (const b of base) {
      const id = `extra:${b.id}`, had = this.extra.get(id), at = this.baseAt.get(id) ?? 0;
      if (had !== undefined) out.push({ id, audible, pieces: [{ take: id, at, from: Math.max(0, at), to: at + had.audio.length / had.sr, fadeIn: 0, fadeOut: 0 }] });
    }
    return out;
  }

  private cut(tracks: PlayTrack[], from: number, to: number): PlayTrack[] {
    return tracks.map((t) => ({ ...t, pieces: t.pieces.filter((p) => p.to > from && p.from < to).map((p) => ({ ...p, to: Math.min(p.to, to), ...(p.to > to ? { fadeOut: 0 } : {}) })) }));
  }

  private async begin(what: string, from: number, loop: { from: number; to: number } | null, onEnd: (() => void) | null): Promise<void> {
    const serial = (this.serial += 1);
    if (this.watch !== null) { clearInterval(this.watch); this.watch = null; }
    this.player.stop();
    const tracks = this.tracks(this.companyNow() === 'choir');
    this.player.setTracks(tracks);
    this.what = what;
    this.onEnd = onEnd;
    this.waits = 'take';
    this.late = false;
    this.unreadable.clear();
    this.emit();
    try {
      /* The voice is loaded first: another button pressed meanwhile wins, whichever loads faster. */
      await this.sound.prepare(this.takesIn(tracks, true));
      if (serial !== this.serial) return;
      const others = this.takesIn(tracks, false).filter((id) => !this.sound.has(id));
      if (this.companyNow() === 'choir' && others.length > 0) {
        this.waits = 'others';
        this.emit();
        /* Whoever has enough of waiting listens to the voice alone. */
        let enough = (): void => undefined;
        const alone = new Promise<void>((r) => { enough = r; });
        this.unwait = enough;
        await Promise.race([this.sound.prepare(others).catch(() => undefined), alone]);
        if (this.unwait === enough) this.unwait = null;
        if (serial !== this.serial) return;
      }
      /* A page nobody has touched yet (opened again at this card) may not sound: the button then waits for a press. */
      if (!(await this.player.allowed())) { if (serial === this.serial) this.stop(); return; }
      if (serial !== this.serial) return;
      await this.player.start(from, loop);
    } catch (e) {
      if (serial === this.serial) this.stop();
      throw e;
    }
    if (serial !== this.serial) { if (this.what === null) this.player.stop(); return; }
    this.waits = null;
    this.emit();
    void this.fetchOthers();
    this.watch = setInterval(() => {
      if (this.what !== null && this.player.now() === null) { const end = this.onEnd; this.stop(); end?.(); }
    }, 80);
  }

  private piecesOf(segments: readonly CompSegment[]): PlayPiece[] {
    const index = studioIndex(this.store);
    return segments.flatMap((s, i) => {
      const t = index.takes.get(s.take)?.doc;
      if (t === undefined) return [];
      const next = segments[i + 1];
      return [{ take: s.take, at: t.at, from: s.from, to: s.to, fadeIn: i === 0 ? 0 : s.fadeMs / 1000, fadeOut: next === undefined ? 0 : next.fadeMs / 1000 }];
    });
  }

  /** The voice from `from` on, to `to` (none: to its end), or this stretch again and again. */
  playVoice(what: string, segments: readonly CompSegment[], from: number, to: number | null = null, loop = false, onEnd: (() => void) | null = null): Promise<void> {
    const pieces = this.piecesOf(segments), last = to ?? pieces.reduce((m, p) => Math.max(m, p.to), 0);
    this.tracks = (audible) => this.cut([{ id: 'voice', audible: true, pieces }, ...this.others(audible)], from, last);
    return this.begin(what, from, loop && to !== null ? { from, to } : null, onEnd);
  }

  /** Two versions in step; `side` is heard first. The pause behind the piece is quiet in every voice. */
  playPair(what: string, a: Float32Array, b: Float32Array, pair: { readonly sr: number; readonly from: number; readonly to: number }, side: 0 | 1, loop: boolean, onEnd: (() => void) | null = null): Promise<void> {
    const { sr, from } = pair;
    for (const id of [...this.extra.keys()]) if (id.startsWith('v:')) this.extra.delete(id);
    const n = this.serial + 1, ids = [`v:${n}:0`, `v:${n}:1`] as const;
    this.extra.set(ids[0], { audio: a, sr });
    this.extra.set(ids[1], { audio: b, sr });
    this.side = side;
    const to = from + a.length / sr;
    this.tracks = (audible) => [
      ...ids.map((id, i) => ({ id: `version${i}`, audible: this.side === i, pieces: [{ take: id, at: from, from, to, fadeIn: 0, fadeOut: 0 }] })),
      ...this.cut(this.others(audible), from, pair.to)
    ];
    return this.begin(what, from, loop ? { from, to } : null, onEnd);
  }

  /** Hear the other version from this very moment on. */
  hear(side: 0 | 1): void {
    this.side = side;
    if (this.what !== null) this.player.setTracks(this.tracks(this.companyNow() === 'choir'));
    this.emit();
  }

  /** A press while a sound is on its way: the page may sound from now on. */
  wake(): void { this.player.wake(); }

  /** The button of `what` was pressed: true when that was all (it stops, or it is on its way and comes by itself). */
  pressed(what: string): boolean {
    this.wake();
    if (this.what !== what) return false;
    if (this.waits === null) this.stop();
    return true;
  }

  /** Two versions that are made first: the button says so from the first moment on. */
  async playMade(what: string, make: (told: (w: Waits) => void) => Promise<Pair>, side: 0 | 1, loop: boolean): Promise<void> {
    this.stop();
    const serial = this.serial;
    this.what = what;
    this.waits = 'take';
    this.emit();
    try {
      const pair = await make((w) => { if (serial === this.serial) { this.waits = w; this.emit(); } });
      if (serial === this.serial) await this.playPair(what, pair.a, pair.b, pair, side, loop);
    } catch (e) {
      if (serial === this.serial) this.stop();
      throw e;
    }
  }

  stop(): void {
    this.serial += 1;
    this.waits = null;
    this.unwait?.();
    this.unwait = null;
    if (this.watch !== null) { clearInterval(this.watch); this.watch = null; }
    this.player.stop();
    if (this.what === null) return;
    this.what = null;
    this.onEnd = null;
    this.emit();
  }

  /** The session time that is heard now; null: nothing plays. */
  now(): number | null { return this.what === null ? null : this.player.now(); }

  /** Fetch the finished sound of these takes ahead of time. */
  ready(takes: readonly string[]): void { this.sound.wantFinals(takes); }

  dispose(): void { this.gone = true; this.stop(); this.player.dispose(); this.extra.clear(); }
}
