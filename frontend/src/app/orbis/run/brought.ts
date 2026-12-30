/**
 * ORBIS — A LEARNER'S PROGRESS FROM THE EARLIER WORLD COMES ALONG (DECISIONS D85): in the learner's own browser, when somebody who learned
 * there opens the new world. First a trial that says per tower how it stands there and how it would stand here; only the one button writes, one
 * record (`store/carried.ts`). It can be taken back, and it can be taken once more after learning on in the earlier world: the newer record
 * replaces the older one, so nothing is ever counted twice.
 *
 * There may be more than one who learned there with this browser (`whoHere.ts`): without signing in, with a personal link, or as another person of
 * the account. Each is a line of its own (`Source`), offered by name with the question whether it was them; what is taken along counts side by side,
 * the better one, never added up. "That was not me" holds for this account and this line, until somebody takes it back.
 *
 * What it needs of the earlier world is loaded only when somebody looks at the trial (`transfer/progress.ts`).
 */

import { seatHere } from '../../cogita/holders';
import { holderKey, readOwn, type Holder } from '../../cogita/learn';
import { newId } from '../../core/ids';
import { loadMe } from '../../core/me';
import { whoNow } from '../../core/session';
import type { Spacing } from '../../cogita/knowness';
import type { GroupId, LayerId, Level, TowerId } from '../core/types';
import type { CarriedRecord, Past } from '../store/carried';
import type { Layer } from '../store/layer';
import type { OrbisLearner } from '../store/learner';
import { wayOf, whenCalm } from '../transfer/memory';
import type { Stays } from '../transfer/progress';
import type { World } from '../world/world';
import type { Standing } from './standing';
import { learnedThere, notThisOne, othersHere, saidHere, saidLater, saidNotMe, sayLater, sayNotMe, type SourceKind } from './whoHere';

/** One tower in the trial. Shares are the mean of its groups, 0 to 1. */
export interface TrialRow {
  readonly tower: TowerId;
  readonly before: { readonly level: Level; readonly share: number; readonly falls: number | null };
  /** As it is in the new world without this. */
  readonly now: { readonly level: Level; readonly share: number };
  readonly after: { readonly level: Level; readonly share: number; readonly falls: number | null };
}
export interface CarryTrial {
  readonly record: CarriedRecord;
  /** In the order of the world. */
  readonly rows: readonly TrialRow[];
  readonly stays: Stays;
  /** Questions that had been put aside there: here they are asked again. */
  readonly aside: number;
  /** The earlier world itself cannot be opened: only the learner's own answers and won towers are there. */
  readonly partly: boolean;
  /** Per group: how well it was known there, and how well it is known here afterwards. For checks. */
  readonly groups: ReadonlyMap<GroupId, { readonly before: number; readonly after: number }>;
}
export type CarryFault = 'offline' | 'nothing' | 'unread';

/** `unknown`: not looked yet, or nobody can say now. `nothing`: nothing was learned there. `newer`: taken along, and learned on there since. */
export type CarryState = 'unknown' | 'nothing' | 'offer' | 'taken' | 'newer';

export interface BroughtIn {
  readonly layer: Layer;
  readonly world: World;
  readonly learner: OrbisLearner;
  readonly standing: Standing;
  readonly spacingWith: (past: Past) => Spacing;
  readonly now: () => number;
  readonly changed: () => void;
}
/** One of those whose progress could come along, for the choice between them. */
export interface CarryChoice { readonly line: string; readonly kind: SourceKind; readonly name: string | null; readonly state: CarryState; /** When it came along. */ readonly takenAt: number | null }

/** Somebody whose answers in the earlier world this browser can read: the learner, or somebody else who learned with it. */
class Source {
  there: 'unknown' | 'nothing' | 'something' = 'unknown';
  /** The record the last look was about, and whether there is something newer than it. */
  looked: { readonly record: string; readonly newer: boolean } | null = null;
  later: boolean;
  notMe: boolean;
  readonly line: string;
  constructor(readonly holder: Holder, readonly kind: SourceKind, readonly name: string | null, private readonly learner: Holder, private readonly world: LayerId) {
    this.line = holderKey(holder);
    this.later = saidLater(learner, world, this.line);
    this.notMe = kind !== 'me' && saidNotMe(learner, this.line);
  }
  putOff(at: number | null): void { this.later = at !== null; sayLater(this.learner, this.world, this.line, at); }
  isNotMe(on: boolean): void { this.notMe = on; sayNotMe(this.learner, this.line, on); }
}
const newest = (list: readonly CarriedRecord[]): CarriedRecord | undefined => [...list].sort((a, b) => b.at - a.at)[0];

/** Answers there that are later than this one. `null`: nobody can say now. */
async function laterThere(holder: Holder, from: string, seen: { readonly count: number; readonly last: number }, at: number): Promise<boolean | null> {
  const read = await readOwn(holder, from, ['answers'], holder.kind === 'local' ? null : new Date(at).toISOString());
  return read === null ? null : read.answers.some((a) => a.at > seen.last);
}

export class Brought {
  /** The earlier world. */
  readonly from: LayerId;
  /** The learner first. */
  private sources: Source[];
  /** The line somebody chose to look at. */
  private chosen: string | null = null;

  /** `null`: this world did not come out of an earlier one. */
  static of(from: BroughtIn): Brought | null {
    const way = wayOf(from.layer);
    return way === null ? null : new Brought(from, way.from);
  }
  private constructor(private readonly in_: BroughtIn, from: LayerId) {
    this.from = from;
    const { holder } = in_.learner;
    this.sources = [new Source(holder, 'me', null, holder, in_.layer.library)];
  }
  private get all(): readonly CarriedRecord[] { return this.in_.learner.records(this.in_.layer.library).filter((r) => r.from.toLowerCase() === this.from.toLowerCase()); }

  /** The records that count, of this world. */
  private get active(): readonly CarriedRecord[] { return this.in_.learner.past.records.filter((r) => r.from.toLowerCase() === this.from.toLowerCase()); }
  /** When it was taken along; `null`: it was not, or it was taken back. */
  get takenAt(): number | null { return this.active.length === 0 ? null : Math.max(...this.active.map((r) => r.at)); }
  private stateOf(source: Source): CarryState {
    const last = newest(this.active.filter((r) => r.line === source.line));
    if (last !== undefined) return source.looked?.record === last.record && source.looked.newer ? 'newer' : 'taken';
    return source.there === 'unknown' ? 'unknown' : source.there === 'nothing' ? 'nothing' : 'offer';
  }
  private open(source: Source): boolean { return !source.notMe && ['offer', 'newer'].includes(this.stateOf(source)); }
  /** Not put off here, and not taken back, on whatever device: whoever took it back knows the way in the menu. */
  private wants(source: Source): boolean { return this.open(source) && !source.later && newest(this.all.filter((r) => r.line === source.line || r.back === true))?.back !== true; }
  /** Whom the trial is about. */
  private get source(): Source {
    const { sources } = this;
    return sources.find((s) => s.line === this.chosen && !s.notMe) ?? sources.find((s) => this.wants(s)) ?? sources.find((s) => this.open(s)) ?? sources.find((s) => !s.notMe && this.stateOf(s) === 'taken') ?? sources[0]!;
  }
  private choiceOf(source: Source): CarryChoice {
    const last = newest(this.active.filter((r) => r.line === source.line));
    return { line: source.line, kind: source.kind, name: source.name, state: this.stateOf(source), takenAt: last?.at ?? null };
  }
  /** Whom the comparison is about now, and all there are to choose from. */
  get about(): CarryChoice { return this.choiceOf(this.source); }
  get choices(): readonly CarryChoice[] { return this.sources.filter((s) => !s.notMe && ['offer', 'newer', 'taken'].includes(this.stateOf(s))).map((s) => this.choiceOf(s)); }
  choose(line: string): void { this.chosen = line; this.in_.changed(); }
  get state(): CarryState { const state = this.stateOf(this.source); return this.takenAt !== null && !['offer', 'newer'].includes(state) ? 'taken' : state; }
  /** Shown by itself, or only where somebody looks for it. */
  get asks(): boolean { return this.wants(this.source); }

  /** Learning goes on under the name of a link: this is whose progress it is, and it may be somebody else's. */
  get byLink(): boolean { return this.in_.learner.holder.kind === 'seat'; }
  /** The name of the person of that link. */
  linkName: string | null = null;
  /** Lines somebody said were not theirs. */
  get notMine(): number { return this.in_.learner.holder.kind === 'local' ? saidHere() : this.sources.filter((s) => s.notMe).length; }
  /** THAT WAS NOT ME: never offered to this account again, in no world. `true`: it was the learner of this opened world itself, so it has to be opened anew. */
  notMe(): boolean {
    const { source } = this, self = source.kind === 'me';
    if (self) notThisOne(this.in_.layer.library, source.holder);
    source.isNotMe(true);
    this.chosen = null;
    this.in_.changed();
    return self;
  }
  /** It was said by mistake. `true`: the learner may be another one now, so the world has to be opened anew. */
  mineAfterAll(): boolean {
    if (this.in_.learner.holder.kind === 'local') return saidHere(true) > 0;
    for (const s of this.sources) if (s.notMe) s.isNotMe(false);
    this.in_.changed();
    void this.look().catch(() => undefined);
    return false;
  }

  /** IS THERE ANYTHING? In a calm moment, without opening the earlier world. */
  async look(): Promise<void> {
    await this.in_.standing.ready;
    await whenCalm();
    const { learner, layer, now } = this.in_;
    if (learner.holder.kind === 'seat') { const { token } = learner.holder; this.linkName = (await seatHere(token).catch(() => null))?.name ?? null; }
    const others = await othersHere(learner.holder, this.from).catch(() => null);
    if (others !== null) this.sources = [this.sources[0]!, ...others.map((o) => this.sources.find((s) => s.line === holderKey(o.holder)) ?? new Source(o.holder, o.kind, o.name, learner.holder, layer.library))];
    for (const source of this.sources) {
      if (source.notMe) continue;
      const last = newest(this.active.filter((r) => r.line === source.line));
      if (last === undefined) {
        /* Not everything is here: a record of another device may be on its way. */
        if (!learner.whole) continue;
        const any = await learnedThere(source.holder, this.from, now());
        if (any !== null) source.there = any ? 'something' : 'nothing';
      } else {
        source.there = 'something';
        const newer = await laterThere(source.holder, this.from, last.seen, last.at).catch(() => null);
        if (newer !== null) source.looked = { record: last.record, newer };
      }
    }
    this.in_.changed();
  }

  /** THE TRIAL: reads both worlds and writes nothing. `told`: how far it is, 0 to 1. */
  async trial(told: (share: number) => void = () => undefined): Promise<CarryTrial | CarryFault> {
    const { layer, learner, standing, world, now } = this.in_, at = now();
    const [{ readBefore, readAnswers, carriedFrom, keysIn, knownIn }, { originOf, unmarked }] = await Promise.all([import('../transfer/progress'), import('../transfer/origin')]);
    const origin = await originOf(layer).catch(() => null);
    if (origin === null) return 'unread';
    told(0.05);
    const { holder, line } = this.source, who = whoNow(), me = who === null || learner.holder.kind !== 'role' ? null : await loadMe(who).catch(() => null);
    const [{ openAside }, { openPageBase }] = await Promise.all([import('../../cogita/worlds'), import('../../cogita/pageBase')]);
    const lib = (me === null ? null : (await openAside(me, this.from).catch(() => null))?.lib) ?? await openPageBase(this.from).catch(() => null);
    told(0.3);
    /* The spacing of the answers is the one that held there: it is in the states already. */
    const read = lib !== null ? { before: await readBefore(lib, holder, holder.kind === 'role' ? me : null, at, (x) => { told(0.3 + 0.5 * x); }), groups: undefined }
      : await readAnswers(holder, origin, (questions) => standing.groupsTested(questions), at);
    if (read === null || !read.before.whole) return 'offline';
    const { before } = read;
    const there = { tower: (id: TowerId): boolean => world.towers.has(id), group: (id: GroupId): boolean => world.towers.get(id.slice(0, id.indexOf('#')))?.groups.includes(id) === true };
    const { towers, was, stays } = carriedFrom(before, await unmarked(origin, keysIn(before)), there, read.groups);
    if (Object.keys(towers).length === 0 && stays.towers.length + stays.groups.length + stays.rest === 0) return 'nothing';
    const mine = this.active.filter((r) => r.line === line);
    const record: CarriedRecord = {
      /* Later than whatever it replaces, also when a clock is wrong. */
      record: newId(), at: Math.max(at, ...learner.records(layer.library).map((r) => r.at + 1)), from: this.from, line, over: mine.map((r) => r.record),
      seen: before.seen, ...(before.spacing === null ? {} : { spacing: before.spacing }), towers
    };
    told(0.85);
    const ids = [...world.towers.keys()].filter((id) => towers[id] !== undefined || (was.has(id) && standing.touched(id)));
    const past = learner.pastWith(record);
    const [without, after] = [await standing.preview(ids, learner.past, this.in_.spacingWith(learner.past)), await standing.preview(ids, past, this.in_.spacingWith(past))];
    told(1);
    const share = (values: Iterable<number>): number => { const all = [...values]; return all.length === 0 ? 0 : all.reduce((a, b) => a + Math.min(1, b), 0) / all.length; };
    const groups = new Map<GroupId, { before: number; after: number }>();
    const rows = ids.flatMap((id): TrialRow[] => {
      const then = after.get(id), today = without.get(id);
      if (then === undefined || today === undefined) return [];
      for (const [g, value] of then.groups) groups.set(g, { before: knownIn(towers[id]?.groups[g], at), after: value });
      /* Like with like: of what the tower asks here. What it asked only there is named. */
      const known = share([...then.groups.keys()].map((g) => knownIn(towers[id]?.groups[g], at)));
      return [{
        tower: id, before: { level: towers[id]?.level ?? 0, share: known, falls: towers[id]?.holds ?? null }, now: { level: today.level, share: share(today.groups.values()) },
        after: { level: then.level, share: share(then.groups.values()), falls: then.state.fall }
      }];
    });
    return { record, rows, stays, aside: before.aside, partly: before.from === 'answers', groups };
  }

  /** TAKE IT ALONG: the record of the trial somebody has seen, at once on this device, then to the service. What was learned there since comes with the next one. */
  take(trial: CarryTrial): void {
    this.in_.learner.bring(this.in_.layer.library, trial.record);
    const source = this.sources.find((s) => s.line === trial.record.line) ?? this.sources[0]!;
    source.looked = { record: trial.record.record, newer: false };
    source.there = 'something';
    source.putOff(null);
    this.sent();
  }
  /** TAKE IT BACK: from now on nothing that came along counts, on every device. What was learned here since stays. */
  back(): void {
    const { learner, layer, now } = this.in_, all = learner.records(layer.library);
    const lines = new Set(this.active.map((r) => r.line));
    if (lines.size === 0) return;
    learner.bring(layer.library, {
      record: newId(), at: Math.max(now(), ...all.map((r) => r.at + 1)), from: this.from, line: holderKey(learner.holder), over: all.map((r) => r.record), back: true, seen: { count: 0, last: 0 }, towers: {}
    });
    for (const source of this.sources) { if (lines.has(source.line)) source.there = 'something'; source.putOff(now()); }
    this.sent();
  }
  private sent(): void { void this.in_.learner.flush().catch(() => undefined); this.in_.changed(); }

  /** Not now: it is not asked again by itself on this device; the way to it stays in the menu. */
  putOff(): void {
    this.source.putOff(this.in_.now());
    this.in_.changed();
  }
}
