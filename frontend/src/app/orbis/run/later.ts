/**
 * ORBIS — "NOT NOW, ASK ME IN THREE HOURS": questions the learner passed over, and everything with sound where nobody can listen. It is no answer: nothing
 * is known more or less by it, no tower is won or lost. It holds ON THIS DEVICE ONLY and never goes to the service: what does not suit the phone is asked
 * at the computer at once. Every way of asking looks here (`desk.ts`); a story asks its questions all the same, because it is told in one piece.
 */

import { holderKey, openForHolder, sealForHolder, type Holder } from '../../cogita/learn';
import { isObject } from '../../core/jsonKit';
import type { LayerId, QuestionId } from '../core/types';
import { placeOf } from '../store/place';

/** So long a question passed over is not asked. */
export const LATER_MS = 3 * 3_600_000;

interface Kept { readonly asks: ReadonlyMap<QuestionId, number>; readonly sound: number }
const NONE: Kept = { asks: new Map(), sound: 0 };

/** What the screens show of it. */
export interface PutOff {
  /** So many single questions wait. */
  readonly count: number;
  /** Nothing that needs hearing is asked. */
  readonly sound: boolean;
  /** When the last of it is asked again. */
  readonly until: number;
}

export class Later {
  private kept: Kept = NONE;
  /** Questions that turned out to need hearing: known without opening them once more. */
  private readonly heard = new Set<QuestionId>();
  /** Counts up with every "ask me now". */
  private era = 0;
  /** Told after every change. */
  changed: () => void = () => undefined;
  private going: Promise<unknown> = Promise.resolve();

  /** Without a world and a learner (checks): only as long as this lives. */
  constructor(private readonly now: () => number, private readonly whose: { readonly world: LayerId; readonly holder: Holder } | null = null) {}

  private get key(): string { return `orbis-later:${this.whose!.world}:${holderKey(this.whose!.holder)}`; }

  /** What was put off on this device before. */
  async load(): Promise<void> { this.kept = await this.read(); }
  private async read(): Promise<Kept> {
    if (this.whose === null) return NONE;
    const { world, holder } = this.whose;
    try {
      const text = await placeOf(holder).get<string>(this.key), plain = typeof text === 'string' ? await openForHolder(holder, world, text) : null, raw: unknown = plain === null ? null : JSON.parse(plain);
      if (!isObject(raw)) return NONE;
      const asks = new Map(Object.entries(isObject(raw.asks) ? raw.asks : {}).filter((one): one is [string, number] => typeof one[1] === 'number'));
      return this.fresh({ asks, sound: typeof raw.sound === 'number' ? raw.sound : 0 });
    } catch { return NONE; /* damaged: then it is asked */ }
  }
  /** Without what is over. A date further away than can have been set comes from a clock that was wrong. */
  private fresh({ asks, sound }: Kept): Kept {
    const now = this.now(), holds = (until: number): boolean => until > now && until <= now + LATER_MS;
    return { asks: new Map([...asks].filter(([, until]) => holds(until))), sound: holds(sound) ? sound : 0 };
  }

  /** `join`: another tab of this device may have put something off too. */
  private write(join: boolean): void {
    const { whose } = this;
    if (whose === null) return;
    const { world, holder } = whose;
    /* A link that never learned: passing over a question leaves nothing at the service, and there is no key yet to seal with. */
    if (holder.kind === 'seat' && holder.made !== undefined && holder.wrapPublicKey.length === 0) return;
    const { era } = this;
    this.going = this.going.then(async () => {
      /* What was put off before "ask me now" must not come back with what still lies on the device. */
      const other = join && era === this.era ? await this.read() : NONE;
      if (era !== this.era) return;
      if (join) { const asks = new Map(other.asks); for (const [id, until] of this.kept.asks) asks.set(id, Math.max(until, asks.get(id) ?? 0)); this.kept = { asks, sound: Math.max(other.sound, this.kept.sound) }; }
      const { asks, sound } = this.fresh(this.kept);
      if (asks.size === 0 && sound === 0) await placeOf(holder).remove(this.key);
      else await placeOf(holder).put(this.key, await sealForHolder(holder, world, JSON.stringify({ asks: Object.fromEntries(asks), sound })));
    }).catch(() => undefined);
  }

  /** This question, or with `sound` everything that needs hearing. */
  put(id: QuestionId, sound: boolean): void {
    const { asks, sound: was } = this.fresh(this.kept), until = this.now() + LATER_MS;
    this.kept = sound ? { asks, sound: until } : { asks: new Map(asks).set(id, until), sound: was };
    this.write(true);
    this.changed();
  }
  /** Everything is asked again. */
  clear(): void { this.era += 1; this.kept = NONE; this.write(false); this.changed(); }

  private get silent(): boolean { return this.kept.sound > this.now(); }
  /** Not to be asked now. `hears`: whether it needs hearing, where that is known. */
  has(id: QuestionId, hears?: boolean): boolean {
    if (hears === true) this.heard.add(id);
    return (this.kept.asks.get(id) ?? 0) > this.now() || (this.silent && this.heard.has(id));
  }

  /** `null`: nothing is put off. */
  get state(): PutOff | null {
    const { asks, sound } = this.fresh(this.kept);
    return asks.size === 0 && sound === 0 ? null : { count: asks.size, sound: sound > 0, until: Math.max(sound, ...asks.values()) };
  }
  /** When something is asked again that is not asked now. */
  get next(): number {
    const { asks, sound } = this.fresh(this.kept);
    return Math.min(Infinity, ...asks.values(), ...(sound === 0 ? [] : [sound]));
  }
  /** Everything is written. */
  quiet(): Promise<unknown> { return this.going; }
}
