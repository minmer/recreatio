/**
 * 2026-12-25 — ONE WORKER AS PROMISES (the page's side of `analysis.worker.ts` and `render.worker.ts`): every job gets an id, its
 * replies come back to it (progress replies until the one marked `done`), an error reply rejects. A worker is started on the first
 * job and ended after a quiet minute; `restart` ends it at once (a cancelled analysis), every job still waiting is rejected with
 * `ChannelStopped`. Messages without a waiting job (the render worker's tier-C calls) go to `onOther`. Browser glue, no DSP.
 */

interface Reply { readonly id: number; readonly done?: boolean; readonly error?: string }

export class ChannelStopped extends Error {
  constructor() { super('cantorium: worker stopped'); }
}

interface Waiting<R> {
  readonly resolve: (r: R) => void;
  readonly reject: (e: Error) => void;
  readonly partial?: (r: R) => void;
}

export class Channel<Job extends object, R extends Reply> {
  private worker: Worker | null = null;
  private next = 1;
  private readonly waiting = new Map<number, Waiting<R>>();
  private idle: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly make: () => Worker,
    private readonly onOther: (reply: R, worker: Worker) => void = () => undefined,
    private readonly idleMs = 60_000
  ) {}

  /** Jobs sent and not answered yet. */
  get pending(): number { return this.waiting.size; }

  /** Whether a worker is running now (what it holds is lost when it ends). */
  get alive(): boolean { return this.worker !== null; }

  private start(): Worker {
    if (this.worker !== null) return this.worker;
    const w = this.make();
    w.onmessage = (e: MessageEvent<R>) => {
      const r = e.data;
      const one = this.waiting.get(r.id);
      if (one === undefined) { this.onOther(r, w); return; }
      if (r.done !== true) { one.partial?.(r); return; }
      this.waiting.delete(r.id);
      if (r.error !== undefined) one.reject(new Error(r.error)); else one.resolve(r);
      this.quiet();
    };
    w.onerror = (e) => { e.preventDefault(); this.stop(new Error(e.message || 'cantorium: worker failed')); };
    this.worker = w;
    return w;
  }

  private quiet(): void {
    if (this.idle !== null) clearTimeout(this.idle);
    this.idle = null;
    if (this.waiting.size > 0) return;
    this.idle = setTimeout(() => { if (this.waiting.size === 0) this.stop(new ChannelStopped()); }, this.idleMs);
  }

  /** Send a job; `partial` hears the progress replies. */
  ask(job: Job, transfer: Transferable[] = [], partial?: (r: R) => void): Promise<R> {
    const w = this.start();
    if (this.idle !== null) { clearTimeout(this.idle); this.idle = null; }
    const id = this.next++;
    return new Promise<R>((resolve, reject) => {
      this.waiting.set(id, { resolve, reject, ...(partial === undefined ? {} : { partial }) });
      w.postMessage({ ...job, id }, transfer);
    });
  }

  /** Post without waiting for an answer (a tier answer). */
  tell(message: object, transfer: Transferable[] = []): void {
    this.worker?.postMessage(message, transfer);
  }

  private stop(error: Error): void {
    if (this.idle !== null) clearTimeout(this.idle);
    this.idle = null;
    this.worker?.terminate();
    this.worker = null;
    const all = [...this.waiting.values()];
    this.waiting.clear();
    for (const one of all) one.reject(error);
  }

  /** End the worker now; waiting jobs fail with `ChannelStopped`. */
  restart(): void { this.stop(new ChannelStopped()); }
}
