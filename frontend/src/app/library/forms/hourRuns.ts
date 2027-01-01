/**
 * FORMS — ONE HOUR OF A WEBSITE, ASKED ONCE FOR ALL THE PLACES THAT ARE MISSING IN IT. The words live here only as long as one of these places has them open: the
 * last one that closes, another day or hour, or leaving the page ends the question and drops the words. Nothing is written anywhere.
 */
import type { OfficeGot } from '../fetch/office';

export type RunState = 'none' | 'coming' | OfficeGot;
export class HourRun {
  private state: RunState = 'none';
  private gate: AbortController | null = null;
  private readonly open = new Set<object>();
  private readonly listeners = new Set<() => void>();
  readonly subscribe = (l: () => void): (() => void) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
  readonly now = (): RunState => this.state;
  private say(state: RunState): void { this.state = state; for (const l of this.listeners) l(); }

  /** `again`: after an answer that was none. */
  show(who: object, ask: (signal: AbortSignal) => Promise<OfficeGot>, again = false): void {
    this.open.add(who);
    if (this.state !== 'none' && !(again && typeof this.state !== 'string' && !this.state.ok)) return;
    const mine = new AbortController();
    this.gate = mine;
    this.say('coming');
    void ask(mine.signal).then((got) => { if (this.gate === mine) this.say(got); });
  }
  close(who: object): void {
    if (!this.open.delete(who) || this.open.size > 0) return;
    this.gate?.abort();
    this.gate = null;
    this.say('none');
  }
}
const all = new WeakMap<object, Map<string, HourRun>>();
/** `hold`: the hour on the page; when it goes, everything goes. */
export function runOf(hold: object, source: string): HourRun {
  let own = all.get(hold);
  if (own === undefined) { own = new Map(); all.set(hold, own); }
  let run = own.get(source);
  if (run === undefined) { run = new HourRun(); own.set(source, run); }
  return run;
}
