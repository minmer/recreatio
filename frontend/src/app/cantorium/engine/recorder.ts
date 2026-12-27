/**
 * 2026-12-25 — THE RECORDER (documentation/CANTORIUM.md "Recording engine", order §1.1): the microphone through `getUserMedia`
 * with echo cancellation, noise suppression and automatic gain all off, the chosen device and input channel(s), ONE AudioContext
 * at the input's native rate (no resampling; `latencyHint: 'interactive'`), the capture worklet and the writer worker wired so that
 * audio goes worklet → writer directly (the SharedArrayBuffer ring when cross-origin isolated, else the worklet's own
 * MessagePort), sample-accurate start and stop on the context's clock, auto-stop after silence, and the output device
 * (`setSinkId` of the context, else through an audio element). A take comes back as a `RecordedTake` (`recovery.ts`).
 * `Capture` is the part without the microphone: it records any node of any (also offline) context — the browser checks use it.
 * Browser-only.
 */

import { openMic } from '../../core/mic';
import type { DeviceProfile } from '../store/model';
import { detectCaps, type WorkerCaps } from './caps';
import { chunkFramesFor, type JournalPlan, type StoreKind, type TakeAbout } from './chunks';
import { captureWorklet, makeWriter } from './engineAssets';
import { EngineError } from './engineError';
import type { PitchFrame } from './liveFeed';
import type { MeterReading } from './meters';
import { BLOCK_FRAMES, CAPTURE_PROCESSOR, type CaptureOptions, type FromWorklet, type FromWriter, type ToWorklet, type ToWriter } from './protocol';
import type { RecordedTake } from './recovery';
import { FloatRing } from './ring';
import { outputDelayS, SilenceStop } from './transport';

/** Seconds of audio the ring holds (cross-origin isolated pages). */
const RING_SECONDS = 8;

type Listener<T> = (value: T) => void;
interface Waiter<T> { readonly resolve: (v: T) => void; readonly reject: (e: unknown) => void }

class Emitter<T> {
  private readonly fns = new Set<Listener<T>>();
  on(fn: Listener<T>): () => void { this.fns.add(fn); return () => { this.fns.delete(fn); }; }
  emit(v: T): void { for (const f of this.fns) f(v); }
}

interface LevelEvent {
  readonly takeId: string;
  /** Seconds of the take recorded so far. */
  readonly at: number;
  readonly reading: MeterReading;
  readonly pitch: readonly PitchFrame[];
}

interface IdleLevel {
  readonly peakDb: number;
  readonly rmsDb: number;
}

export interface BeginOptions {
  readonly takeId: string;
  /** Context time of the first sample (absent: now). */
  readonly at?: number;
  /** Context time to stop before (the end of the region). */
  readonly stopAt?: number;
  /** Keep it in memory only (calibration, room tone). */
  readonly memory?: boolean;
  /** Live pitch for the karaoke line (absent: off). */
  readonly live?: { readonly a4: number };
  readonly profile?: DeviceProfile | null;
  /** Latency to take off when no profile is given, ms. */
  readonly latencyMs?: number;
  readonly session?: string;
  readonly track?: string;
  readonly plan?: JournalPlan;
  readonly about?: TakeAbout;
  /** Stop after this many seconds of silence (once something was sung). */
  readonly silenceStopS?: number;
}

export interface TakeHandle {
  readonly takeId: string;
  /** Context frame and time of the first sample. */
  readonly startFrame: number;
  readonly startAt: number;
  /** The finished take (after `stop`, the stop frame, or the auto-stop). */
  readonly done: Promise<RecordedTake>;
  /** Stop before context time `at` (absent: now). */
  stop(at?: number): Promise<RecordedTake>;
}

const dbOf = (x: number): number => (x > 0 ? Math.max(-120, 20 * Math.log10(x)) : -120);

/* -- Capture: a node of a context → takes ------------------------------------------------------------------------------------- */

interface CaptureSetup {
  readonly ctx: BaseAudioContext;
  readonly source: AudioNode;
  /** Channels the source delivers. */
  readonly sourceChannels: number;
  /** Which of them to record (0-based); default the first. */
  readonly channels?: readonly number[];
  /** Force a path (the checks test both); default: the ring when cross-origin isolated. */
  readonly path?: 'sab' | 'port';
  /** Force a storage (the checks test the fallbacks). */
  readonly prefer?: StoreKind;
  /** Where the worklet and the worker come from (test pages). */
  readonly assets?: { readonly worklet: string; readonly writer: () => Worker };
}

export class Capture {
  readonly levels = new Emitter<LevelEvent>();
  readonly idle = new Emitter<IdleLevel>();
  readonly warnings = new Emitter<{ readonly takeId: string; readonly key: string }>();
  readonly pitchOff = new Emitter<string>();
  private readonly waiting = new Map<string, { resolve: (t: RecordedTake) => void; reject: (e: unknown) => void; promise: Promise<RecordedTake> }>();
  private readonly starting = new Map<string, Waiter<number>>();
  private readonly discarding = new Map<string, Waiter<void>>();
  private begun: Waiter<StoreKind> | null = null;
  private capsWait: Waiter<WorkerCaps> | null = null;
  private closed = false;
  private current: string | null = null;
  private storageKind: StoreKind = 'memory';
  private skippedFrames = 0;
  /** How many users want the level meter (the input bar, the wizard's level check): it runs while one does. */
  private meterUsers = 0;

  private constructor(
    readonly ctx: BaseAudioContext,
    readonly node: AudioWorkletNode,
    readonly writer: Worker,
    readonly path: 'sab' | 'port',
    readonly channels: readonly number[],
    private readonly silent: GainNode
  ) {}

  static async create(setup: CaptureSetup): Promise<Capture> {
    const { ctx } = setup;
    const channels = setup.channels !== undefined && setup.channels.length > 0 ? setup.channels : [0];
    const sabOk = typeof SharedArrayBuffer === 'function' && (globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated === true;
    const path = setup.path ?? (sabOk ? 'sab' : 'port');
    if (path === 'sab' && !sabOk) throw new EngineError('cantoriumEngine.errors.noSab');
    try {
      await ctx.audioWorklet.addModule(setup.assets?.worklet ?? captureWorklet());
    } catch (e) {
      throw new EngineError('cantoriumEngine.errors.workletFailed', {}, e);
    }
    const ring = path === 'sab' ? FloatRing.create(Math.round(ctx.sampleRate * RING_SECONDS), channels.length).buffers : null;
    const options: CaptureOptions = { channels, blockFrames: BLOCK_FRAMES, ring, meterRate: 30 };
    const node = new AudioWorkletNode(ctx, CAPTURE_PROCESSOR, {
      numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: Math.max(1, setup.sourceChannels),
      channelCountMode: 'explicit', channelInterpretation: 'discrete', processorOptions: options
    });
    /* A silent output keeps the processor pulled by the graph in every browser. */
    const silent = ctx.createGain();
    silent.gain.value = 0;
    setup.source.connect(node);
    node.connect(silent).connect(ctx.destination);
    const writer = (setup.assets?.writer ?? makeWriter)();
    const cap = new Capture(ctx, node, writer, path, channels, silent);
    node.port.onmessage = (e: MessageEvent<FromWorklet>) => cap.fromWorklet(e.data);
    writer.onmessage = (e: MessageEvent<FromWriter>) => cap.fromWriter(e.data);
    /* A broken processor or worker ends the take that waits on it (never an endless wait). */
    node.onprocessorerror = (e) => cap.fail(new EngineError('cantoriumEngine.errors.workletFailed', {}, e));
    writer.onerror = (e) => cap.fail(new EngineError('cantoriumEngine.errors.writerFailed', {}, e));
    const ready = new Promise<StoreKind>((resolve, reject) => { cap.begun = { resolve, reject }; });
    const mc = new MessageChannel();
    node.port.postMessage({ type: 'connect', port: mc.port1 } satisfies ToWorklet, [mc.port1]);
    writer.postMessage({ type: 'init', port: mc.port2, ring, prefer: setup.prefer } satisfies ToWriter, [mc.port2]);
    try {
      cap.storageKind = await ready;
    } catch (e) {
      cap.close();
      throw e;
    }
    return cap;
  }

  get sr(): number { return this.ctx.sampleRate; }
  /** Where the takes are kept while recording. */
  get storage(): StoreKind { return this.storageKind; }
  get recording(): boolean { return this.current !== null; }
  /** Audio frames the live pitch view skipped (it never skips audio of the take). */
  get skipped(): number { return this.skippedFrames; }

  private fromWorklet(m: FromWorklet): void {
    if (m.type === 'started') { this.starting.get(m.takeId)?.resolve(m.frame); this.starting.delete(m.takeId); }
    else if (m.type === 'level') this.idle.emit({ peakDb: dbOf(m.peak), rmsDb: dbOf(m.rms) });
  }

  private fromWriter(m: FromWriter): void {
    switch (m.type) {
      case 'ready': case 'begun': this.begun?.resolve(m.storage); this.begun = null; break;
      case 'level': this.levels.emit({ takeId: m.takeId, at: m.at, reading: m.reading, pitch: m.pitch }); break;
      case 'pitchOff': this.pitchOff.emit(m.takeId); break;
      case 'warn': this.warnings.emit({ takeId: m.takeId, key: m.key }); break;
      case 'done': {
        this.skippedFrames = m.skipped;
        if (this.current === m.take.takeId) this.current = null;
        const w = this.waiting.get(m.take.takeId);
        this.waiting.delete(m.take.takeId);
        w?.resolve(m.take);
        break;
      }
      case 'caps': this.capsWait?.resolve(m.caps); this.capsWait = null; break;
      case 'discarded': this.discarding.get(m.takeId)?.resolve(); this.discarding.delete(m.takeId); break;
      case 'error': {
        this.warnings.emit({ takeId: this.current ?? '', key: m.key });
        this.fail(new EngineError(m.key, {}, m.detail));
        break;
      }
    }
  }

  /** End what waits: the writer's answer, the current take's start and its end. */
  private fail(err: EngineError): void {
    const begun = this.begun;
    this.begun = null;
    begun?.reject(err);
    const id = this.current;
    this.current = null;
    if (id === null) return;
    this.starting.get(id)?.reject(err);
    this.starting.delete(id);
    const w = this.waiting.get(id);
    this.waiting.delete(id);
    w?.reject(err);
  }

  /** Begin a take; resolves when its first sample is in (the handle's `done` resolves at its end). */
  async begin(o: BeginOptions): Promise<TakeHandle> {
    if (this.closed) throw new EngineError('cantoriumEngine.errors.closed');
    if (this.current !== null) throw new EngineError('cantoriumEngine.errors.busy');
    const sr = this.sr;
    const profile = o.profile ?? null;
    this.current = o.takeId;
    let resolve!: (t: RecordedTake) => void, reject!: (e: unknown) => void;
    const promise = new Promise<RecordedTake>((res, rej) => { resolve = res; reject = rej; });
    this.waiting.set(o.takeId, { resolve, reject, promise });
    /* Marked as handled: a take that fails before `begin` returns has no one holding `done` yet. */
    promise.catch(() => undefined);
    const begun = new Promise<StoreKind>((res, rej) => { this.begun = { resolve: res, reject: rej }; });
    this.writer.postMessage({
      type: 'begin', memory: o.memory === true, live: o.live ?? null,
      journal: {
        takeId: o.takeId, sr, channels: this.channels.length, inputChannels: this.channels, chunkFrames: chunkFramesFor(sr), device: profile,
        latencyMs: profile?.latencyMs ?? o.latencyMs ?? 0, driftPpm: profile?.driftPpm ?? 0, session: o.session, track: o.track, plan: o.plan, ...(o.about === undefined ? {} : { about: o.about })
      }
    } satisfies ToWriter);
    await begun;
    const started = new Promise<number>((res, rej) => this.starting.set(o.takeId, { resolve: res, reject: rej }));
    const frame = o.at === undefined ? 0 : Math.round(o.at * sr);
    this.node.port.postMessage({ type: 'start', takeId: o.takeId, frame } satisfies ToWorklet);
    if (o.stopAt !== undefined) this.node.port.postMessage({ type: 'stop', takeId: o.takeId, frame: Math.round(o.stopAt * sr) } satisfies ToWorklet);
    const startFrame = await started;
    const stop = (at?: number): Promise<RecordedTake> => {
      const w = this.waiting.get(o.takeId);
      if (w === undefined) return promise;
      this.node.port.postMessage({ type: 'stop', takeId: o.takeId, frame: at === undefined ? 0 : Math.round(at * sr) } satisfies ToWorklet);
      return promise;
    };
    if (o.silenceStopS !== undefined && o.silenceStopS > 0) {
      const watch = new SilenceStop(o.silenceStopS);
      let last = -1;
      const off = this.levels.on((ev) => {
        if (ev.takeId !== o.takeId) return;
        const dt = last < 0 ? 0 : ev.at - last;
        last = ev.at;
        if (watch.push(ev.reading.rmsDb, dt)) { off(); void stop(); }
      });
      void promise.finally(off).catch(() => undefined);
    }
    return { takeId: o.takeId, startFrame, startAt: startFrame / sr, done: promise, stop };
  }

  /** The light level meter between takes (the input bar, the wizard's level check). Counted: every `meter(true)` is matched by
   *  one `meter(false)`, and the meter runs while anyone still wants it. */
  meter(on: boolean): void {
    const before = this.meterUsers > 0;
    this.meterUsers = Math.max(0, this.meterUsers + (on ? 1 : -1));
    const now = this.meterUsers > 0;
    if (now !== before) this.node.port.postMessage({ type: 'meter', on: now } satisfies ToWorklet);
  }

  /** Delete a take's chunks on this device (after the store saved it sealed). */
  discard(takeId: string): Promise<void> {
    if (this.closed) return Promise.reject(new EngineError('cantoriumEngine.errors.closed'));
    return new Promise((resolve, reject) => {
      this.discarding.set(takeId, { resolve, reject });
      this.writer.postMessage({ type: 'discard', takeId } satisfies ToWriter);
    });
  }

  /** What the writer worker can use (OPFS sync handles are only visible there). */
  workerCaps(): Promise<WorkerCaps> {
    if (this.closed) return Promise.reject(new EngineError('cantoriumEngine.errors.closed'));
    return new Promise((resolve, reject) => {
      this.capsWait = { resolve, reject };
      this.writer.postMessage({ type: 'caps' } satisfies ToWriter);
    });
  }

  close(): void {
    try { this.node.disconnect(); this.silent.disconnect(); } catch { /* already gone */ }
    this.writer.terminate();
    this.closed = true;
    const closed = new EngineError('cantoriumEngine.errors.closed');
    this.fail(closed);
    for (const w of [...this.waiting.values(), ...this.discarding.values()]) w.reject(closed);
    this.capsWait?.reject(closed);
    this.capsWait = null;
    this.waiting.clear();
    this.discarding.clear();
  }
}

/* -- Recorder: the microphone ------------------------------------------------------------------------------------------------- */

interface RecorderOptions {
  readonly inputId?: string | null;
  /** Input channels to record (0-based); default the first. */
  readonly channels?: readonly number[];
  readonly outputId?: string | null;
  readonly path?: 'sab' | 'port';
  readonly prefer?: StoreKind;
  readonly assets?: CaptureSetup['assets'];
}

/** How the output reaches the chosen device. */
type OutputRoute = 'default' | 'context' | 'element';

export class Recorder {
  private element: HTMLAudioElement | null = null;
  private streamOut: MediaStreamAudioDestinationNode | null = null;
  private routeKind: OutputRoute = 'default';

  private constructor(
    readonly ctx: AudioContext,
    readonly stream: MediaStream,
    readonly input: MediaStreamAudioSourceNode,
    readonly capture: Capture,
    readonly settings: MediaTrackSettings,
    /** Channels the input device delivers. */
    readonly deviceChannels: number,
    /** Players connect here (it goes to the chosen output). */
    readonly out: GainNode
  ) {}

  /** Open the microphone and the engine. Call it from a click (the context must be allowed to start). */
  static async open(o: RecorderOptions = {}): Promise<Recorder> {
    if (!detectCaps().worklet) throw new EngineError('cantoriumEngine.caps.noWorklet');
    const want = Math.max(1, ...(o.channels ?? [0]).map((c) => c + 1));
    let stream: MediaStream;
    try {
      stream = await openMic({
        deviceId: o.inputId ? { exact: o.inputId } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false,
        channelCount: { ideal: want }, ...({ latency: { ideal: 0.005 } } as Record<string, unknown>)
      });
    } catch (e) {
      const name = e instanceof DOMException ? e.name : '';
      throw new EngineError(name === 'NotAllowedError' ? 'cantoriumEngine.errors.permission' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'cantoriumEngine.errors.noDevice' : name === 'NotReadableError' ? 'cantoriumEngine.errors.deviceBusy' : 'cantoriumEngine.errors.microphone', {}, e);
    }
    const track = stream.getAudioTracks()[0];
    const settings = track?.getSettings() ?? {};
    const deviceChannels = Math.max(1, settings.channelCount ?? 1);
    /* The context runs at the input's own rate, so the voice is never resampled (the output is). */
    let ctx: AudioContext;
    let input: MediaStreamAudioSourceNode;
    try {
      ctx = new AudioContext({ latencyHint: 'interactive', ...(settings.sampleRate !== undefined ? { sampleRate: settings.sampleRate } : {}) });
      input = ctx.createMediaStreamSource(stream);
    } catch {
      ctx = new AudioContext({ latencyHint: 'interactive' });
      input = ctx.createMediaStreamSource(stream);
    }
    if (ctx.state === 'suspended') await ctx.resume().catch(() => undefined);
    const out = ctx.createGain();
    out.connect(ctx.destination);
    let capture: Capture;
    try {
      capture = await Capture.create({ ctx, source: input, sourceChannels: deviceChannels, channels: o.channels, path: o.path, prefer: o.prefer, assets: o.assets });
    } catch (e) {
      for (const t of stream.getTracks()) t.stop();
      void ctx.close();
      throw e;
    }
    const rec = new Recorder(ctx, stream, input, capture, settings, deviceChannels, out);
    if (o.outputId) await rec.setOutput(o.outputId);
    return rec;
  }

  get sr(): number { return this.ctx.sampleRate; }
  get route(): OutputRoute { return this.routeKind; }

  /** The browser's own idea of the round trip (ms) — only a hint; the calibration's measurement wins. Firefox reports no input
   *  latency, and an output through an <audio> element (`route` 'element') adds a buffer no browser reports: there the hint is
   *  short, and a take sits late — the editor then offers to move it (`dsp/placement.ts`) and learns the difference. */
  latencyHintMs(): number {
    const inLat = (this.settings as MediaTrackSettings & { latency?: number }).latency ?? 0;
    return (outputDelayS(this.ctx) + (Number.isFinite(inLat) ? Math.max(0, inLat) : 0)) * 1000;
  }

  /** Send everything played (through `out`) to an output device. */
  async setOutput(sinkId: string | null): Promise<OutputRoute> {
    const id = sinkId ?? '';
    const c = this.ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> };
    if (typeof c.setSinkId === 'function') {
      await c.setSinkId(id);
      this.routeKind = id === '' ? 'default' : 'context';
      return this.routeKind;
    }
    if (id === '') {
      if (this.element !== null) { this.element.pause(); this.element = null; this.out.disconnect(); this.out.connect(this.ctx.destination); }
      this.routeKind = 'default';
      return this.routeKind;
    }
    const el = document.createElement('audio') as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
    if (typeof el.setSinkId !== 'function') { this.routeKind = 'default'; return this.routeKind; }
    if (this.streamOut === null) this.streamOut = this.ctx.createMediaStreamDestination();
    this.out.disconnect();
    this.out.connect(this.streamOut);
    el.srcObject = this.streamOut.stream;
    await el.setSinkId(id);
    await el.play();
    this.element?.pause();
    this.element = el;
    this.routeKind = 'element';
    return this.routeKind;
  }

  /** Record a take (see `Capture.begin`). */
  record(o: BeginOptions): Promise<TakeHandle> {
    return this.capture.begin({ ...o, latencyMs: o.latencyMs ?? (o.profile ? undefined : this.latencyHintMs()) });
  }

  async close(): Promise<void> {
    this.capture.close();
    for (const t of this.stream.getTracks()) t.stop();
    this.element?.pause();
    await this.ctx.close().catch(() => undefined);
  }
}
