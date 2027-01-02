/**
 * ORBIS — THE STORIES OF A WORLD FOR ONE LEARNER: which there are, how far each was walked, and one opened for the player (`ui/story/`).
 * Its questions are questions of the towers: an answer is saved like every other and counts for what is known and when it comes back. It only does
 * not win its tower in that moment, as on the tower's own learning path. A guess (`predict`) and a choice are never answers.
 */

import { t } from '../../core/i18n';
import type { StoryFile, StoryMedia, StoryStep } from '../content/content';
import { again, begin, stepOf, type StoryFacts, type Walk } from '../content/story';
import { towerOf } from '../core/ids';
import type { RegionId, TowerId } from '../core/types';
import type { Access } from '../store/access';
import type { DocStory, LearnerDoc } from '../store/learnerDoc';
import type { Contents } from '../store/openStack';
import { readStoryFile } from '../store/readStory';
import type { World, WorldStory } from '../world/world';
import { SessionTrouble, troubleOf, type Desk } from './desk';
import { Pictures } from './picture';
import type { Given, Outcome, Turn } from './session';
import type { Standing } from './standing';

export interface StoryCard {
  readonly story: WorldStory;
  readonly is: 'new' | 'open' | 'done';
}
/** An opened story. */
export interface OpenStory {
  readonly story: WorldStory;
  readonly file: StoryFile;
  /** What conditions ask for, as it is now. */
  readonly facts: StoryFacts;
  /** Where one stands; at the beginning for whoever never began or has finished. `second`: of the sound of this step. */
  readonly from: { readonly walk: Walk; readonly second: number };
  readonly medium: (name: string | null | undefined) => StoryMedia | undefined;
  /** An address this tab can play or show. */
  readonly url: (medium: StoryMedia) => Promise<string>;
  /** `null`: the question is not there any more or cannot be shown. */
  readonly turn: (step: StoryStep) => Promise<Turn | null>;
  readonly give: (turn: Turn, given: Given) => Promise<Outcome>;
  readonly keep: (walk: Walk, second?: number) => void;
}

export interface StoriesIn {
  readonly world: World; readonly standing: Standing; readonly desk: Desk; readonly doc: LearnerDoc; readonly contents: Contents;
  readonly layers: readonly { readonly library: string; readonly access: Access }[]; readonly now: () => number; readonly changed: () => void;
}

export class Stories {
  private readonly media = new Map<string, Pictures>();
  constructor(private readonly from: StoriesIn) {}

  private kept(id: string): DocStory | undefined { return this.from.doc.doc.stories?.[id]; }
  /** Every tower it belongs to, by itself or through a group. */
  private towersOf(s: WorldStory): TowerId[] { return [...new Set([...s.towers, ...s.groups.map(towerOf)])]; }
  /** Where a part of the world is chosen: a story of which nothing is there is not offered. One that belongs to nothing always is. */
  private shown(s: WorldStory): boolean {
    const { scope } = this.from.standing.sieve, { world } = this.from, towers = this.towersOf(s);
    if (scope === null || towers.length + s.regions.length === 0) return true;
    return towers.some((id) => scope.there(id)) || s.regions.some((r) => this.beneath(r).some((id) => world.regions.get(id)?.towers.some((x) => scope.there(x)) === true));
  }
  private beneath(region: RegionId): RegionId[] { const its = new Set([region]); for (const id of its) for (const r of this.from.world.regions.get(id)?.regions ?? []) its.add(r); return [...its]; }

  card(story: WorldStory): StoryCard {
    const kept = this.kept(story.id);
    return { story, is: kept === undefined ? 'new' : kept.step !== null && kept.way.length > 0 ? 'open' : kept.done !== undefined ? 'done' : 'new' };
  }
  find(id: string): WorldStory | undefined { return this.from.world.stories.find((s) => s.id === id); }
  /** All that are offered: begun ones first, then as the authors have them. */
  get list(): readonly StoryCard[] {
    const order = { open: 0, new: 1, done: 2 };
    return this.from.world.stories.filter((s) => this.shown(s)).map((s) => this.card(s)).sort((a, b) => order[a.is] - order[b.is]);
  }
  /** Those of a region (by itself or through a tower in it), or of a tower; also one that leads into the tower. */
  at(kind: 'region' | 'tower', id: string): readonly StoryCard[] {
    const { world } = this.from;
    return this.list.filter(({ story: s }) => (kind === 'tower' ? this.towersOf(s).includes(id) || s.introduces.towers.includes(id) || s.introduces.groups.some((g) => towerOf(g) === id)
      : s.regions.includes(id) || this.towersOf(s).some((x) => world.towers.get(x)?.region === id)));
  }
  /** Towers it asks for and that are not won yet. They are only said. */
  missing(s: WorldStory): TowerId[] {
    const { world, standing } = this.from, groups = s.needs.groups.filter((g) => (standing.value(g) ?? 0) < 0.1).map(towerOf);
    return [...new Set([...s.needs.towers.filter((id) => !standing.won(id)), ...groups])].filter((id) => world.towers.has(id));
  }

  async open(id: string): Promise<OpenStory> {
    const { world, standing, desk, doc, contents, layers, now, changed } = this.from;
    const story = this.find(id);
    if (story === undefined) throw new SessionTrouble(t('orbisStory.gone'), false);
    await standing.ready;
    const got = await contents.file(story.layer, story.content, readStoryFile);
    if ('fault' in got) throw troubleOf([got.fault])!;
    const file = got.value;
    /* Whatever a condition may ask for has to be computed first. */
    const asked = new Set<TowerId>();
    const look = (v: unknown): void => { if (Array.isArray(v)) v.forEach(look); else if (typeof v === 'object' && v !== null) for (const [k, x] of Object.entries(v)) { if (k === 'tower' && typeof x === 'string') asked.add(x); else if (k === 'group' && typeof x === 'string') asked.add(towerOf(x)); else if (k === 'any' || k === 'not') look(x); } };
    for (const s of file.steps) { look(s.when); for (const o of s.options ?? []) look(o.when); }
    await standing.ensureAll([...asked].filter((x) => world.towers.has(x)));

    const facts: StoryFacts = { known: (g) => standing.value(g) ?? 0, won: (x) => standing.won(x) };
    const kept = this.kept(id), goesOn = kept !== undefined && kept.step !== null, walk = goesOn ? again(file, kept.way, facts) : begin(file, facts);
    const named = new Map(story.media.map((m) => [m.name, m]));
    let urls = this.media.get(story.layer);
    if (urls === undefined) this.media.set(story.layer, urls = new Pictures(layers.filter((l) => l.library === story.layer)));
    let before = goesOn ? `${kept.step} ${kept.way.length}` : '';
    return {
      story, file, facts, from: { walk, second: goesOn && walk.at === kept.step && walk.way.length === kept.way.length ? kept.second ?? 0 : 0 },
      medium: (name) => { const m = name == null ? undefined : named.get(name); return m?.file === undefined ? undefined : m; },
      url: (m) => urls.url(m.file!, m.mime),
      turn: async (step) => {
        const question = step.question ?? '', tower = towerOf(question);
        if (!world.towers.has(tower)) return null;
        try {
          const { loaded } = await desk.content(question), ask = desk.asksOf(loaded).find((q) => q.id === question);
          return ask === undefined ? null : await desk.turn(ask, { way: 'path', at: tower, story: id });
        } catch (e) { if (e instanceof SessionTrouble && !e.again) return null; throw e; }
      },
      give: (turn, given) => desk.give(turn, given, { way: 'path', at: towerOf(turn.question), story: id }),
      keep: (now_, second = 0) => {
        const had = this.kept(id), at = now(), sign = `${now_.at} ${now_.way.length}`, moved = sign !== before;
        before = sign;
        const over = stepOf(file, now_.at) === undefined;
        if (over && had?.step === null) return;
        doc.setStory(id, {
          at, step: over ? null : now_.at, way: over ? [] : now_.way, ...(second > 0 && !over ? { second } : {}), ...(over ? { done: at, times: (had?.times ?? 0) + 1 } : { ...(had?.done === undefined ? {} : { done: had.done }), ...(had?.times === undefined ? {} : { times: had.times }) })
        }, !moved);
        if (moved) changed();
      }
    };
  }

  close(): void { for (const one of this.media.values()) one.close(); this.media.clear(); }
}
