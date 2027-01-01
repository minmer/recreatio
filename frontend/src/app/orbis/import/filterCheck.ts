/**
 * ORBIS IMPORT — WHAT IS WRONG WITH THE FILTERS (order for filters, section 5), told to the author with a list: a needed tower that is there only
 * in part, what comes along and what waits, a group nobody can ask about, questions that need something that is not there; and, as information,
 * what each filter holds, what joined it by itself, and what belongs to none. Each filter is looked at as a learner has it who chose this one
 * alone: a class with everything below it in its subject. An error is only a filter in which nothing can be learned.
 *
 * Contents are opened region by region and never kept, and only where the answer can depend on them.
 */

import { Filters, NO_CHOICE, stepOf, waitsNot, type Laid, type Scope } from '../core/filters';
import { towerOf } from '../core/ids';
import type { GroupId, QuestionId, RegionId, TowerId } from '../core/types';
import type { World } from '../world/world';
import type { Apply } from './apply';
import { opened, shortList, type OpenRegion } from './filters';
import type { InfoCode, WarningCode } from './findings';

export interface Reviewed {
  readonly world: World;
  readonly open: OpenRegion;
  /** To what other regions the questions of one refer. */
  readonly uses: (region: RegionId) => Iterable<RegionId>;
}
interface One {
  readonly id: string;
  readonly laid: Laid;
  readonly scope: Scope;
  /** Only what has to do with these towers is told; `null`: everything. */
  readonly about: ReadonlySet<TowerId> | null;
  readonly lists: Map<WarningCode | InfoCode, string[]>;
}
const push = (one: One, code: WarningCode | InfoCode, line: string): void => { const list = one.lists.get(code); if (list === undefined) one.lists.set(code, [line]); else if (!list.includes(line)) list.push(line); };

/** `before`: the world until now. `changed`: towers this import touches. */
export async function reviewFilters(a: Apply, now: Reviewed, before: World, changed: ReadonlySet<TowerId>): Promise<void> {
  const { filters, names, report } = a, { world } = now;
  if (filters.now.size === 0) return;
  const all = new Filters(world, world.filters);
  const list: One[] = [];
  /** Could something be learned in it until now? */
  const held = (id: string): boolean => new Filters(before, before.filters.filter((f) => f.id === id)).each().some((l) => l.towers().length > 0);
  for (const laid of all.each()) {
    const { id } = laid.filter;
    if (!filters.now.has(id)) continue;
    const said = filters.said.get(id);
    /* Checked alone, and it names what nobody can see: nothing can be said about it. */
    if (filters.unsure.has(id)) continue;
    const nothing = laid.towers().length === 0;
    if (said === undefined && (nothing ? !held(id) : ![...changed].some((t) => laid.has(t)))) continue;
    const step = stepOf(laid.filter);
    const scope = all.choose({ ...NO_CHOICE, ...(step === null ? { extras: [id] } : { tracks: [step] }) });
    if (scope === null || nothing) {
      if (said !== undefined) report.error(said.doc, said.d.at, 'filterNothing', { name: filters.now.get(id)!.name }); else filters.warn(id, 'filterEmptied', {});
      continue;
    }
    list.push({ id, laid, scope, about: said === undefined ? changed : null, lists: new Map() });
  }
  for (const one of list) await towersOf(one, world, a);
  await questionsOf(list, now, a);
  for (const one of list) {
    const said = filters.said.get(one.id), { name } = filters.now.get(one.id)!;
    for (const [code, lines] of one.lists) {
      if (code === 'filterSlides') report.info(said?.doc ?? 0, said?.d.at ?? '', code, { name, count: lines.length, list: shortList(lines) }); else filters.warn(one.id, code as WarningCode, { count: lines.length, list: shortList(lines) });
    }
    if (said !== undefined) holds(one, world, a);
  }
  if (before.filters.length > 0) await joined(all, before, a, changed);
  if (filters.said.size > 0 && filters.unsure.size === 0) await inNone(all, world, a, names.towerName.bind(names));
}

/** What the skeleton alone tells. */
async function towersOf(one: One, world: World, { names }: Apply): Promise<void> {
  const { laid, scope, about } = one;
  const tells = (...towers: TowerId[]): boolean => about === null || towers.some((t) => about.has(t));
  for (const id of scope.towers()) {
    const on = scope.groupsOf(id).length, of = world.towers.get(id)!.groups.length;
    if (on < of) {
      const by = (world.above.get(id) ?? []).filter((t) => scope.there(t) && !scope.waits(t));
      if (by.some((t) => (laid.has(t) || laid.has(id)) && tells(t, id))) push(one, 'filterPartNeeded', `${names.towerName(id)} (${on}/${of} ← ${shortList(by.map((t) => names.towerName(t)), 3)})`);
    }
    const came = scope.cameFor(id);
    if (came !== null && laid.has(came.top) && tells(id, came.by)) push(one, 'filterBrings', `${names.towerName(id)} (← ${names.towerName(came.by)})`);
    if (laid.has(id) && scope.waits(id) && tells(id)) push(one, 'filterWaits', `${names.towerName(id)} (→ ${shortList(scope.waitsFor(id).map((m) => `${names.towerName(m.tower)}: ${m.step.subject} ${m.step.class}`), 3)})`);
  }
  for (const g of laid.filter.less ?? []) if (tells(towerOf(g)) && laid.named(towerOf(g)).includes(g)) push(one, 'filterMute', await names.groupName(g, ''));
}

/** What only the questions and slides tell. */
async function questionsOf(list: readonly One[], { world, open, uses }: Reviewed, { names }: Apply): Promise<void> {
  const regions = new Map<RegionId, One[]>();
  for (const one of list) {
    /* Where everything is there, and also everything its questions refer to, nothing can be missing. */
    const missing = new Set<RegionId>();
    for (const t of world.towers.values()) if (!missing.has(t.region) && one.scope.groupsOf(t.id).length < t.groups.length) missing.add(t.region);
    const its = new Set((one.about === null ? one.laid.towers() : [...one.about].filter((t) => one.laid.has(t))).map((t) => world.towers.get(t)!.region));
    for (const r of its) if (missing.has(r) || [...uses(r)].some((u) => missing.has(u))) regions.set(r, [...(regions.get(r) ?? []), one]);
  }
  for await (const [content, its] of opened(regions, open)) {
    for (const tower of content.towers.values()) for (const one of its) {
      const { laid, scope, about } = one;
      if (!laid.has(tower.id) || (about !== null && !about.has(tower.id))) continue;
      const asked = tower.questions.flatMap((q) => content.questions.get(q.id) ?? []).filter((q) => scope.asks(q));
      const needs = (q: (typeof asked)[number]): GroupId[] => [...q.direct, ...q.covers.map((c) => c.group)];
      const goes = new Set<QuestionId>(waitsNot(asked, needs, (g) => scope.on(g)).map((q) => q.id));
      for (const q of asked) {
        const lacks = needs(q).filter((g) => !scope.on(g));
        if (lacks.length === 0 || !laid.asks(q)) continue;
        const line = `${await names.groupName(q.id, '')} (→ ${shortList(await Promise.all(lacks.map((g) => names.groupName(g, tower.id))), 3)})`;
        push(one, q.direct.some((g) => towerOf(g) !== tower.id && !scope.on(g)) ? 'filterTwoTowers' : goes.has(q.id) ? 'filterAskedAlone' : 'filterQuestionWaits', line);
      }
      const its = scope.groupsOf(tower.id);
      if (its.length === world.towers.get(tower.id)!.groups.length) continue;
      const slides = [...tower.slides, ...tower.entrances.flatMap((e) => e.slides)];
      if (slides.length === 0) continue;
      const free = slides.filter((s) => (s.groups ?? []).length === 0);
      if (free.length > 0) push(one, 'filterSlides', `${names.towerName(tower.id)} (${shortList(free.map((s) => s.name), 5)})`);
      else for (const g of its) if (!slides.some((s) => s.groups!.includes(g))) push(one, 'filterNoSlide', await names.groupName(g, ''));
    }
  }
}

/** So many towers and minutes, by region. */
function holds({ id, laid }: One, world: World, { filters, names, report }: Apply): void {
  const by = new Map<RegionId, { towers: number; minutes: number }>();
  let minutes = 0;
  const towers = laid.towers();
  for (const t of towers) {
    const tower = world.towers.get(t)!, one = by.get(tower.region) ?? { towers: 0, minutes: 0 };
    by.set(tower.region, { towers: one.towers + 1, minutes: one.minutes + tower.minutes });
    minutes += tower.minutes;
  }
  const said = filters.said.get(id)!;
  report.info(said.doc, said.d.at, 'filterHolds', { name: filters.now.get(id)!.name, towers: towers.length, minutes, list: shortList([...by].map(([r, n]) => `${names.regionName(r)} ${n.towers} (${n.minutes})`), 40) });
}

/** New things in a region or tower that a filter names as a whole are in it at once (4i). */
async function joined(all: Filters, before: World, { filters, names, report }: Apply, changed: ReadonlySet<TowerId>): Promise<void> {
  const was = new Map(new Filters(before, before.filters).each().map((l) => [l.filter.id, l]));
  for (const laid of all.each()) {
    const old = was.get(laid.filter.id), now = filters.now.get(laid.filter.id);
    if (old === undefined || now === undefined || filters.said.has(laid.filter.id)) continue;
    const list: string[] = [];
    for (const t of laid.towers()) {
      if (!old.has(t)) { list.push(names.towerName(t)); continue; }
      if (!changed.has(t)) continue;
      const had = old.there(t);
      for (const g of laid.there(t)) if (!had.includes(g)) list.push(await names.groupName(g, ''));
    }
    if (list.length > 0) report.info(0, '', 'filterJoined', { name: now.name, count: list.length, list: shortList(list) });
  }
}

/** Own towers and groups no filter holds, whichever layer it is from. */
async function inNone(all: Filters, world: World, { model, names, report }: Apply, nameOf: (t: TowerId) => string): Promise<void> {
  const laid = all.each(), list: string[] = [];
  let towers = 0;
  for (const t of world.towers.values()) {
    if (!model.isOwn(t.id)) continue;
    const its = laid.filter((l) => l.has(t.id));
    if (its.length === 0) { towers += 1; list.push(nameOf(t.id)); continue; }
    if (its.some((l) => l.there(t.id).length === t.groups.length)) continue;
    const there = new Set(its.flatMap((l) => l.there(t.id)));
    for (const g of t.groups) if (!there.has(g)) list.push(await names.groupName(g, ''));
  }
  if (list.length > 0) report.info(0, '', 'filterNone', { towers, count: list.length, list: shortList(list, 40) });
}
