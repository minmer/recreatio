/**
 * 2026-12-27 — SEVERAL VOICES AT ONCE, SAMPLE BY SAMPLE TOGETHER (documentation/LIBRARY.md „Voices of a recording"): every voice is one
 * buffer on ONE clock (one AudioContext at 48 kHz). All of them start at the same moment of that clock, each from the same second of the
 * song, so they cannot run apart, however long the song is. Another choice while it plays starts ALL voices again at the running place, in
 * one go (`VoiceEngine.set`): a voice that joined the others by itself would lag behind them where the machine is too busy to start it in
 * time (measured: 40 ms); started together, they stay together even then. The old ones sound until that moment and fade into the new.
 *   codecGap(…)   a compressed file begins with a gap of the encoder; most decoders take it away, some do not — known from the length
 * Loading is not done here (`voiceAudio.ts`). Browser glue; `codecGap` and `Clock` are pure.
 */

export const VOICE_RATE = 48000;
const FADE_S = 0.03;
/** Time between the decision and the sound, enough to set up every voice of a big choir. */
const SOON_S = 0.08;
/** … for another choice while it plays: the old one sounds on meanwhile, so there is time, and nobody hears the change being late. */
const CHANGE_S = 0.2;

/** The samples to leave out at the beginning of a decoded MP3 of ours (`cantorium/dsp/codec/mp3.ts`: 1057, and a silent info frame of 1152). */
export function codecGap(decoded: number, expected: number): number {
  if (expected <= 0 || Math.abs(decoded - expected) <= 1) return 0;
  const frames = Math.max(2, Math.ceil((expected + 1057) / 1152)) * 1152;
  return Math.abs(decoded - frames) <= 1 ? 1057 : Math.abs(decoded - frames - 1152) <= 1 ? 2209 : 0;
}

/** A voice ready to sound: its audio, the samples to leave out, seconds before the music begins, and its loudness. */
export interface ReadyVoice {
  readonly id: string;
  readonly buffer: AudioBuffer;
  readonly skip: number;
  readonly lead: number;
  readonly gain: number;
}

interface Sounding { readonly node: AudioBufferSourceNode; readonly gain: GainNode; readonly meter: AnalyserNode; readonly level: number; readonly at: number }

const linear = (db: number): number => 10 ** (db / 20);

export class VoiceEngine {
  private readonly sounding = new Map<string, Sounding>();
  private readonly out: DynamicsCompressorNode;
  private from = 0;
  private startedAt = 0;
  private running = false;

  constructor(readonly ctx: BaseAudioContext, to: AudioNode = ctx.destination) {
    /* Many voices together never clip: the last decibels are held back for all of them alike. */
    this.out = ctx.createDynamicsCompressor();
    this.out.threshold.value = -3; this.out.knee.value = 0; this.out.ratio.value = 20; this.out.attack.value = 0.002; this.out.release.value = 0.15;
    this.out.connect(to);
  }

  get playing(): boolean { return this.running; }
  /** Song seconds of the clock now (0: the first beat). */
  get now(): number { return this.running ? this.from + Math.max(0, this.ctx.currentTime - this.startedAt) : this.from; }
  /** … and of what is heard now. */
  get heard(): number { const c = this.ctx as Partial<AudioContext>; return this.running ? Math.max(this.from, this.now - (c.outputLatency ?? c.baseLatency ?? 0)) : this.from; }

  private start(v: ReadyVoice, at: number, song: number, known?: AnalyserNode): void {
    const node = this.ctx.createBufferSource(), gain = this.ctx.createGain(), meter = known ?? this.ctx.createAnalyser();
    meter.fftSize = 1024;
    node.buffer = v.buffer;
    node.connect(gain); gain.connect(meter); meter.connect(this.out);
    const file = v.skip / v.buffer.sampleRate + v.lead + song, level = linear(v.gain);
    gain.gain.value = 0;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + FADE_S);
    /* A voice that begins later than this place waits exactly that long. */
    if (file < v.buffer.duration) node.start(at + Math.max(0, -file), Math.max(0, file));
    this.sounding.set(v.id, { node, gain, meter, level, at });
  }

  private stop(id: string, at: number, fade: number, goesOn = false): void {
    const s = this.sounding.get(id);
    if (s === undefined) return;
    this.sounding.delete(id);
    if (fade > 0) { s.gain.gain.cancelScheduledValues(at); s.gain.gain.setValueAtTime(s.level * Math.max(0, Math.min(1, (at - s.at) / FADE_S)), at); s.gain.gain.linearRampToValueAtTime(0, at + fade); }
    try { s.node.stop(at + fade); } catch { /* it never started */ }
    s.node.onended = () => { s.node.disconnect(); s.gain.disconnect(); if (!goesOn) s.meter.disconnect(); };
  }

  /** From this second of the song, all together. */
  play(voices: readonly ReadyVoice[], song: number, at = this.ctx.currentTime + SOON_S): void {
    this.pause();
    this.from = song; this.startedAt = at; this.running = true;
    for (const v of voices) this.start(v, at, song);
  }

  pause(): number {
    const song = this.now, at = this.ctx.currentTime;
    for (const id of [...this.sounding.keys()]) this.stop(id, at, this.running ? FADE_S : 0);
    this.from = song; this.running = false;
    return song;
  }

  seek(voices: readonly ReadyVoice[], song: number): void { if (this.running) this.play(voices, song); else this.from = song; }

  /** Another choice at the running place: all start again together there (above); the same choice changes nothing. */
  set(voices: readonly ReadyVoice[]): void {
    if (!this.running) return;
    if (voices.length === this.sounding.size && voices.every((v) => this.sounding.has(v.id))) return;
    const at = this.ctx.currentTime + CHANGE_S, song = this.from + (at - this.startedAt), before = new Map(this.sounding), next = new Set(voices.map((v) => v.id));
    for (const id of before.keys()) this.stop(id, at, FADE_S, next.has(id));
    for (const v of voices) this.start(v, at, song, before.get(v.id)?.meter);
  }

  /** How loud a voice is now, 0 … 1 (−48 dB … 0 dB). */
  level(id: string, scratch: Float32Array<ArrayBuffer>): number {
    const s = this.sounding.get(id);
    if (s === undefined || !this.running) return 0;
    s.meter.getFloatTimeDomainData(scratch);
    let sum = 0;
    for (const x of scratch) sum += x * x;
    return Math.max(0, Math.min(1, 1 + Math.log10(Math.max(1e-9, sum / scratch.length)) * 10 / 48));
  }

  close(): void { this.pause(); this.out.disconnect(); }
}
