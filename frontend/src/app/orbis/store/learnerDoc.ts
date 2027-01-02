/**
 * ORBIS STORE — WHAT A LEARNER SET FOR ONE WORLD, apart from the answers: the goals, the bridges already seen, the place where one was
 * last, where one stands in a story, and which part of the world was chosen (`choice.ts`, which has a second place for it). One small document per learner and world. At the service it is a `values` batch: of that kind only the newest is kept
 * (`Cogita.cs`), so it takes no room. It lies under the opened world, in the learner's own area, sealed for the learner alone.
 *
 *   between devices   every part has its own time; before sending, what the others wrote is fetched and merged
 *   on this device    always, sealed for the same learner (`sealForHolder`); without an account only here, taken along after signing in
 */

import { allPages, holderKey, holderOnly, loadOwnBatches, openForHolder, openOwn, postBatches, sealBatch, sealForHolder, type Holder } from '../../cogita/learn';
import type { Spacing } from '../../cogita/knowness';
import { readSpacing } from '../../cogita/spacing';
import { isObject } from '../../core/jsonKit';
import { WorkspaceError } from '../../core/session';
import type { LayerId } from '../core/types';
import { laterChoice, readChoice, type DocChoice } from './choice';
import { ownArea } from './learner';
import { DEVICE, placeOf, type Place } from './place';
import { finite, text } from './read';

export interface DocGoal { readonly kind: 'tower' | 'region'; readonly id: string }
/** Where somebody stands in a story. Everything else follows from the way (`content/story.ts`). */
export interface DocStory {
  readonly at: number;
  /** `null`: at its end; the next time it begins anew. */
  readonly step: string | null;
  /** Seconds into the sound of this step. */
  readonly second?: number;
  readonly way: readonly (readonly [step: string, exit: string])[];
  /** When it was last finished, and how often. */
  readonly done?: number;
  readonly times?: number;
}
export interface Doc {
  readonly goals: { readonly at: number; readonly list: readonly DocGoal[] };
  /** Bridge → when it was first seen. */
  readonly seen: Readonly<Record<string, number>>;
  readonly place: { readonly at: number; readonly text: string } | null;
  /** How far apart repetitions lie in this world; `own: null`: as the author or the app has it. */
  readonly spacing: { readonly at: number; readonly own: Spacing | null };
  /** By story; left out: none was ever begun. A program from before the stories leaves it out when it writes; what this device has goes out again with the next change. */
  readonly stories?: Readonly<Record<string, DocStory>>;
  /** Left out: nothing was ever chosen here. */
  readonly choice?: DocChoice;
}
const EMPTY: Doc = { goals: { at: 0, list: [] }, seen: {}, place: null, spacing: { at: 0, own: null } };
const GOALS_MAX = 200;
const PLACE_MAX = 4000;
/** So many steps of a way are kept; whoever walks in circles longer than that goes on a little earlier. */
const WAY_MAX = 1000;

function readStories(raw: unknown): Record<string, DocStory> | null {
  const out: Record<string, DocStory> = {};
  for (const [id, s] of Object.entries(isObject(raw) ? raw : {})) {
    if (!isObject(s) || !finite(s.at)) continue;
    const way = (Array.isArray(s.way) ? s.way as unknown[] : []).filter((e): e is [string, string] => Array.isArray(e) && typeof e[0] === 'string' && typeof e[1] === 'string').slice(0, WAY_MAX).map(([step, exit]) => [step, exit] as const);
    out[id] = { at: s.at, step: text(s.step) === '' ? null : text(s.step), ...(finite(s.second) && s.second > 0 ? { second: s.second } : {}), way, ...(finite(s.done) ? { done: s.done } : {}), ...(finite(s.times) && s.times > 0 ? { times: s.times } : {}) };
  }
  return Object.keys(out).length === 0 ? null : out;
}

function readDoc(raw: unknown): Doc | null {
  if (!isObject(raw) || raw.orbis !== 1) return null;
  const goals = isObject(raw.goals) && finite(raw.goals.at) && Array.isArray(raw.goals.list) ? raw.goals : null;
  const list = (goals?.list as unknown[] | undefined ?? []).filter((g): g is DocGoal => isObject(g) && (g.kind === 'tower' || g.kind === 'region') && text(g.id) !== '');
  const choice = readChoice(raw.choice), stories = readStories(raw.stories);
  const place = isObject(raw.place) && finite(raw.place.at) && text(raw.place.text) !== '' ? { at: raw.place.at, text: text(raw.place.text) } : null;
  return {
    goals: goals === null ? EMPTY.goals : { at: goals.at as number, list: list.slice(0, GOALS_MAX).map((g) => ({ kind: g.kind, id: g.id })) },
    seen: isObject(raw.seen) ? Object.fromEntries(Object.entries(raw.seen).filter((e): e is [string, number] => finite(e[1]))) : {}, place,
    spacing: isObject(raw.spacing) && finite(raw.spacing.at) ? { at: raw.spacing.at, own: readSpacing(raw.spacing.own) ?? null } : EMPTY.spacing,
    ...(stories === null ? {} : { stories }), ...(choice === null ? {} : { choice })
  };
}

/** The same for the same two, whichever comes first. */
export function mergeDocs(a: Doc, b: Doc): Doc {
  const later = <X extends { readonly at: number }>(x: X, y: X): X => (x.at > y.at || (x.at === y.at && JSON.stringify(x) >= JSON.stringify(y)) ? x : y);
  const seen: Record<string, number> = { ...a.seen };
  for (const [id, at] of Object.entries(b.seen)) seen[id] = Math.min(at, seen[id] ?? Infinity);
  const choice = laterChoice(a.choice ?? null, b.choice ?? null);
  const stories: Record<string, DocStory> = { ...a.stories };
  for (const [id, s] of Object.entries(b.stories ?? {})) {
    const had = stories[id];
    if (had === undefined) { stories[id] = s; continue; }
    const done = Math.max(had.done ?? 0, s.done ?? 0), times = Math.max(had.times ?? 0, s.times ?? 0), { done: _d, times: _t, ...now } = later(had, s);
    stories[id] = { ...now, ...(done === 0 ? {} : { done }), ...(times === 0 ? {} : { times }) };
  }
  return { goals: later(a.goals, b.goals), seen, place: a.place === null ? b.place : b.place === null ? a.place : later(a.place, b.place), spacing: later(a.spacing, b.spacing), ...(Object.keys(stories).length === 0 ? {} : { stories }), ...(choice === null ? {} : { choice }) };
}
const signOf = (d: Doc): string => JSON.stringify([d.goals, Object.entries(d.seen).sort((x, y) => (x[0] < y[0] ? -1 : 1)), d.place, d.spacing, d.choice ?? null, ...(d.stories === undefined ? [] : [Object.entries(d.stories).sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([id, s]) => [id, s.at, s.step, s.second ?? 0, s.way, s.done ?? 0, s.times ?? 0])])]);
/** Did somebody set anything there that is worth taking along? The place on the map alone is not. */
const saysSomething = (d: Doc): boolean => d.goals.list.length > 0 || d.choice !== undefined || d.stories !== undefined;

const HERE = 'orbis-doc:';
const keyOf = (world: LayerId, holder: Holder): string => `${HERE}${world}:${holderKey(holder)}`;

/** Goals and bridges go out soon, the place seldom: it changes with every step on the map. */
const SOON = 4000;
const PLACE_EVERY = 90_000;
/** A story turns its pages by itself: not every one of them is sent. Leaving sends it at once. */
const STORY_EVERY = 20_000;

export class LearnerDoc {
  doc: Doc = EMPTY;
  private sent: string | null = null;
  private timer: { readonly id: ReturnType<typeof setTimeout>; readonly at: number } | null = null;
  private going: Promise<void> = Promise.resolve();

  constructor(readonly world: LayerId, readonly holder: Holder, private readonly heard: () => void = () => undefined) {}

  /** What this device has. */
  async here(): Promise<void> {
    const kept = await placeOf(this.holder).get<string>(keyOf(this.world, this.holder));
    if (typeof kept !== 'string') return;
    const plain = await openForHolder(this.holder, this.world, kept);
    try { this.take(plain === null ? null : readDoc(JSON.parse(plain))); } catch { /* damaged: the service has it */ }
  }

  /** What the other devices wrote. `false`: nobody answered. */
  async pull(): Promise<boolean> {
    const { holder } = this;
    if (holder.kind === 'local') return true;
    let there = EMPTY;
    try {
      const { complete } = await allPages((after) => loadOwnBatches(holder, this.world, null, after, ['values']), async (batches) => {
        for (const batch of batches) if (batch.kind === 'values') { const doc = readDoc(await openOwn(holder, batch)); if (doc !== null) there = mergeDocs(there, doc); }
      });
      if (!complete) return false;
    } catch (e) { if (e instanceof WorkspaceError) return false; throw e; }
    this.sent = signOf(there);
    this.take(there);
    return true;
  }
  private take(other: Doc | null): void {
    if (other === null) return;
    const before = signOf(this.doc);
    this.doc = mergeDocs(this.doc, other);
    if (signOf(this.doc) !== before) this.heard();
  }

  setGoals(list: readonly DocGoal[], at: number): void { this.change({ ...this.doc, goals: { at, list: list.slice(0, GOALS_MAX).map(({ kind, id }) => ({ kind, id })) } }, SOON); }
  setSeen(bridge: string, at: number): void { if (this.doc.seen[bridge] === undefined) this.change({ ...this.doc, seen: { ...this.doc.seen, [bridge]: at } }, SOON); }
  setSpacing(own: Spacing | null, at: number): void { this.change({ ...this.doc, spacing: { at, own } }, SOON); }
  setChoice(choice: DocChoice): void { this.change({ ...this.doc, choice }, SOON); }
  /** From the learner's batches: a program from before the filters may have written the document without it. Then it goes out with this one again. */
  hearChoice(choice: DocChoice | null): void {
    if (choice === null || laterChoice(this.doc.choice ?? null, choice) === this.doc.choice) return;
    this.change({ ...this.doc, choice }, SOON);
    this.heard();
  }
  /** `quiet`: only the second has moved. On this device it stands at once: a tab may be closed in the middle of a story. */
  setStory(id: string, now: DocStory, quiet = false): void {
    this.change({ ...this.doc, stories: { ...this.doc.stories, [id]: { ...now, way: now.way.slice(0, WAY_MAX) } } }, quiet ? PLACE_EVERY : now.step === null ? SOON : STORY_EVERY);
    this.going = this.going.then(() => this.keepHere()).catch(() => undefined);
  }
  private async keepHere(): Promise<void> {
    if (this.holder.kind === 'local') await this.send();
    else await placeOf(this.holder).put(keyOf(this.world, this.holder), await sealForHolder(this.holder, this.world, JSON.stringify({ orbis: 1, ...this.doc })));
  }
  setPlace(place: string, at: number): void {
    if (place.length <= PLACE_MAX && place !== this.doc.place?.text) this.change({ ...this.doc, place: place === '' ? null : { at, text: place } }, PLACE_EVERY);
  }

  private change(doc: Doc, wait: number): void {
    this.doc = doc;
    const at = Date.now() + wait;
    if (this.timer !== null) { if (this.timer.at <= at) return; clearTimeout(this.timer.id); }
    const id = setTimeout(() => { void this.save().catch(() => undefined); }, wait);
    (id as unknown as { unref?: () => void }).unref?.();
    this.timer = { id, at };
  }

  /** On this device, then to the service. `false`: it waits here for the next time. */
  save(): Promise<boolean> {
    if (this.timer !== null) { clearTimeout(this.timer.id); this.timer = null; }
    const run = this.going.then(() => this.send());
    this.going = run.then(() => undefined, () => undefined);
    return run;
  }

  private async send(): Promise<boolean> {
    const { holder } = this;
    if (signOf(this.doc) === signOf(EMPTY)) return true;
    /* A link that never learned: just looking at the map leaves nothing at the service. */
    if (holder.kind === 'seat' && holder.made !== undefined && holder.wrapPublicKey.length === 0 && signOf({ ...this.doc, place: null }) === signOf(EMPTY)) return true;
    const text = (): Promise<string> => sealForHolder(holder, this.world, JSON.stringify({ orbis: 1, ...this.doc }));
    if (holder.kind === 'local') {
      /* Nobody else unites what two tabs wrote. */
      const mine = await text(), start = mine.slice(0, mine.indexOf('{'));
      await placeOf(holder).update(keyOf(this.world, holder), (had) => {
        try { const other = typeof had === 'string' && had.startsWith(start) ? readDoc(JSON.parse(had.slice(start.length))) : null; if (other !== null) return `${start}${JSON.stringify({ orbis: 1, ...mergeDocs(this.doc, other) })}`; } catch { /* damaged */ }
        return mine;
      });
      return true;
    }
    const keep = async (): Promise<unknown> => placeOf(holder).put(keyOf(this.world, holder), await text());
    await keep();
    if (signOf(this.doc) === this.sent) return true;
    if (!await this.pull()) return false;
    const mine = signOf(this.doc);
    if (mine === this.sent) return true;
    try {
      const areaId = await ownArea(holder);
      if (areaId === null) return false;
      const body = { v: 1, kind: 'values', orbis: 1, ...this.doc };
      const batch = await sealBatch(this.world, holder, holderOnly({ areaId, intake: null }), body as unknown as Parameters<typeof sealBatch>[3]);
      if ((await postBatches(holder, [batch])).stored.length === 0) return false;
    } catch (e) { if (e instanceof WorkspaceError) return false; throw e; }
    this.sent = mine;
    await keep();
    return true;
  }
}

/** Did somebody without an account choose goals there, or a part of a world? */
export async function goalsHere(place: Place): Promise<boolean> {
  for (const key of await place.keys(HERE)) {
    const [, world, sort, id] = key.split(':');
    if (sort !== 'l' || world === undefined || id === undefined) continue;
    const doc = new LearnerDoc(world, { kind: 'local', id });
    await doc.here();
    if (saysSomething(doc.doc)) return true;
  }
  return false;
}

/** A place was linked with an account: what was set with it, for the person. `false`: not everything has arrived. */
export async function copyDocs(from: Holder, to: Exclude<Holder, { kind: 'local' }>, worlds: readonly LayerId[]): Promise<boolean> {
  let whole = true;
  for (const world of worlds) {
    const old = new LearnerDoc(world, from), mine = new LearnerDoc(world, to);
    await old.here();
    if (!await old.pull()) { whole = false; continue; }
    await mine.here();
    mine.doc = mergeDocs(mine.doc, old.doc);
    whole = await mine.save() && whole;
  }
  return whole;
}

/** Did a place choose goals in one of these worlds, or a part of it? */
export async function goalsOf(seat: Holder, worlds: Iterable<LayerId>): Promise<boolean> {
  for (const world of worlds) {
    const doc = new LearnerDoc(world, seat);
    await doc.here();
    await doc.pull();
    if (saysSomething(doc.doc)) return true;
  }
  return false;
}

/** After signing in: what was set in this browser without an account (`place`: or in this visit). It leaves here only when it has arrived. */
export async function adoptDocs(holder: Exclude<Holder, { kind: 'local' }>, place: Place = DEVICE): Promise<void> {
  for (const key of await place.keys(HERE)) {
    const [, world, sort, id] = key.split(':');
    if (sort !== 'l' || world === undefined || id === undefined) continue;
    const old = new LearnerDoc(world, { kind: 'local', id });
    await old.here();
    const mine = new LearnerDoc(world, holder);
    await mine.here();
    mine.doc = mergeDocs(mine.doc, old.doc);
    if (await mine.save()) await place.remove(key);
  }
}
