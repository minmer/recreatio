/**
 * 2026-12-25 — THE HEADPHONE MIX PLAYER (documentation/CANTORIUM.md "Recording engine", order §1.6): plays the sources of
 * `headphoneMix.ts` — guide voices, recorded tracks, click, count-in, reference tone — sample-accurately against the transport
 * (`transport.ts`): every source is an AudioBufferSourceNode started at the context time of its session position, so all of them
 * stay locked to each other and to the recording. A cycle plays the count-in and the pre-roll once and then loops the region
 * (each source cut to exactly the loop, `loop = true`). Level and pan per source are plain gains per output channel — the same
 * numbers `mixDown` uses, so the bleed reference is exactly what played. Output: the node given (`Recorder.out`, which follows
 * the chosen output device). Browser-only.
 */

import { sourceGains, sourceSpan, type MixSource } from './headphoneMix';
import { tauAt, type TakePlan } from './transport';

interface Chain {
  source: MixSource;
  buffer: AudioBuffer | null;
  loopBuffer: AudioBuffer | null;
  loopKey: string;
  readonly input: GainNode;
  readonly left: GainNode;
  readonly right: GainNode;
  readonly splitter: ChannelSplitterNode | null;
}

export class HeadphonePlayer {
  private readonly chains = new Map<string, Chain>();
  private readonly merger: ChannelMergerNode;
  private nodes: AudioBufferSourceNode[] = [];
  private endsAt = 0;

  constructor(readonly ctx: BaseAudioContext, out: AudioNode) {
    this.merger = ctx.createChannelMerger(2);
    this.merger.connect(out);
  }

  /** The sources to play (a source whose audio did not change keeps its buffer). */
  setSources(list: readonly MixSource[]): void {
    const keep = new Set(list.map((s) => s.id));
    for (const [id, c] of this.chains) if (!keep.has(id)) { c.input.disconnect(); c.left.disconnect(); c.right.disconnect(); this.chains.delete(id); }
    for (const s of list) {
      const c = this.chains.get(s.id);
      if (c === undefined) this.chains.set(s.id, this.chain(s));
      else {
        if (c.source.audio !== s.audio) { c.buffer = null; c.loopBuffer = null; }
        c.source = s;
        this.applyGains(c);
      }
    }
  }

  private chain(s: MixSource): Chain {
    const ctx = this.ctx;
    const input = ctx.createGain();
    const left = ctx.createGain();
    const right = ctx.createGain();
    let splitter: ChannelSplitterNode | null = null;
    if (s.audio.length >= 2) {
      splitter = ctx.createChannelSplitter(2);
      input.connect(splitter);
      splitter.connect(left, 0);
      splitter.connect(right, 1);
    } else {
      input.connect(left);
      input.connect(right);
    }
    left.connect(this.merger, 0, 0);
    right.connect(this.merger, 0, 1);
    const c: Chain = { source: s, buffer: null, loopBuffer: null, loopKey: '', input, left, right, splitter };
    this.applyGains(c);
    return c;
  }

  private applyGains(c: Chain): void {
    const [l, r] = sourceGains(c.source);
    const now = this.ctx.currentTime;
    c.left.gain.setTargetAtTime(l, now, 0.01);
    c.right.gain.setTargetAtTime(r, now, 0.01);
  }

  private bufferOf(c: Chain): AudioBuffer | null {
    const a = c.source.audio;
    if (a.length === 0 || (a[0]?.length ?? 0) === 0) return null;
    if (c.buffer === null) {
      const b = this.ctx.createBuffer(a.length >= 2 ? 2 : 1, a[0]!.length, this.ctx.sampleRate);
      for (let i = 0; i < Math.min(2, a.length); i += 1) b.copyToChannel(a[i]! as Float32Array<ArrayBuffer>, i);
      c.buffer = b;
    }
    return c.buffer;
  }

  private update(id: string, change: Partial<Pick<MixSource, 'levelDb' | 'pan' | 'mute'>>): void {
    const c = this.chains.get(id);
    if (c === undefined) return;
    c.source = { ...c.source, ...change };
    this.applyGains(c);
  }

  setLevel(id: string, levelDb: number): void { this.update(id, { levelDb }); }
  setPan(id: string, pan: number): void { this.update(id, { pan }); }
  setMute(id: string, mute: boolean): void { this.update(id, { mute }); }

  /** The sources as they play now (levels and pans changed live included) — the bleed reference after a take. */
  current(): MixSource[] {
    return [...this.chains.values()].map((c) => c.source);
  }

  get playing(): boolean { return this.ctx.currentTime < this.endsAt; }

  /** Session time `from` at context time `when`, up to session time `to` (absent: to the end of every source). */
  play(from: number, when: number, to?: number): void {
    const sr = this.ctx.sampleRate;
    for (const c of this.chains.values()) {
      const buf = this.bufferOf(c);
      if (buf === null) continue;
      const len = buf.length / sr;
      const offset = from - c.source.at;
      if (offset >= len) continue;
      const startWhen = when + Math.max(0, -offset);
      const startOffset = Math.round(Math.max(0, offset) * sr) / sr;
      const playEnd = Math.min(len, to === undefined ? len : to - c.source.at);
      const duration = playEnd - startOffset;
      if (duration <= 0) continue;
      const n = this.ctx.createBufferSource();
      n.buffer = buf;
      n.connect(c.input);
      n.start(startWhen, startOffset, duration);
      this.nodes.push(n);
      this.endsAt = Math.max(this.endsAt, startWhen + duration);
    }
  }

  /** Play a take's plan from context time `t0` (the reference tone, the count-in, the pre-roll, the music or the loop). */
  playPlan(plan: TakePlan, t0: number): void {
    const begin = plan.playFrom - plan.lead;
    const c = plan.cycle;
    if (c === null) {
      const to = plan.recordTo === null ? undefined : begin + plan.recordTo;
      this.play(begin, t0, to);
      return;
    }
    /* Once up to the loop start, then the loop itself. */
    this.play(begin, t0, c.from);
    const sr = this.ctx.sampleRate;
    const loopLen = Math.round((c.to - c.from) * sr);
    const loopAt = t0 + tauAt(plan, c.from, 0);
    const until = plan.recordTo === null ? undefined : t0 + plan.recordTo;
    const key = `${c.from}:${c.to}`;
    for (const ch of this.chains.values()) {
      if (ch.source.kind === 'countIn' || ch.source.kind === 'reference') continue;
      if (ch.loopBuffer === null || ch.loopKey !== key) {
        const span = sourceSpan(ch.source, sr, c.from, loopLen);
        const b = this.ctx.createBuffer(span.length >= 2 ? 2 : 1, loopLen, sr);
        for (let i = 0; i < Math.min(2, span.length); i += 1) b.copyToChannel(span[i]! as Float32Array<ArrayBuffer>, i);
        ch.loopBuffer = b;
        ch.loopKey = key;
      }
      const n = this.ctx.createBufferSource();
      n.buffer = ch.loopBuffer;
      n.loop = true;
      n.connect(ch.input);
      n.start(loopAt);
      if (until !== undefined) n.stop(until);
      this.nodes.push(n);
    }
    this.endsAt = until ?? Number.POSITIVE_INFINITY;
  }

  /** Stop everything (at context time `when`, default now). */
  stop(when?: number): void {
    const at = when ?? this.ctx.currentTime;
    for (const n of this.nodes) { try { n.stop(at); } catch { /* never started or already stopped */ } }
    const old = this.nodes;
    this.nodes = [];
    this.endsAt = at;
    setTimeout(() => { for (const n of old) n.disconnect(); }, Math.max(0, (at - this.ctx.currentTime) * 1000) + 200);
  }

  dispose(): void {
    this.stop();
    for (const c of this.chains.values()) { c.input.disconnect(); c.left.disconnect(); c.right.disconnect(); }
    this.chains.clear();
    this.merger.disconnect();
  }
}
