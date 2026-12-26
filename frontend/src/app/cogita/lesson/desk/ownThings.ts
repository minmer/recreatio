/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F5) — WHAT A CLASS COULD DO ON ITS OWN from where the lesson stands: this story (from here or
 * from its beginning), the laboratories and the towers of the step, and everything else of the base. Pure over the base.
 */

import type { Card } from '../../cardBasics';
import { baseWorldViewOf } from '../../classes/subWorld';
import { episodeFlowOf, episodesOf } from '../../episode/episodeLib';
import { readFlow, type Flow } from '../../flow';
import type { FollowMapState, FollowRun, OwnThing } from '../../follow/followModel';
import { readWorksheet, type Episode, type Worksheet } from '../../layers/layers';
import type { CogitaLibrary } from '../../store';
import { flowStepLinks, lookupOfLib } from '../../story/storyCore';
import { storiesFor } from '../../story/storyMode';

export type OwnTell = Omit<FollowRun, 'at'>;
export interface OwnChoice { readonly key: string; readonly how: 'here' | 'start' | 'path' | 'pathStart' | 'lab' | 'arena' | 'story'; readonly name: string; readonly run: OwnTell }
export interface OwnChoices { readonly story: readonly OwnChoice[]; readonly labs: readonly OwnChoice[]; readonly arenas: readonly OwnChoice[]; readonly stories: readonly OwnChoice[]; readonly otherLabs: readonly OwnChoice[] }

const labRun = (w: Worksheet): OwnChoice => ({ key: `lab:${w.id}`, how: 'lab', name: w.name, run: { flow: `worksheet:${w.id}`, step: 'lab', lab: w.id, resume: true, title: w.name } });
const storyRun = (e: Episode, step: string): OwnTell => ({ flow: e.flow ?? `episode:${e.id}`, step, episode: e.id, resume: true, title: e.name });

/** The cards about a tower, as a run through it asks them (`TeachPath.towerCards`). */
const asked = (cards: readonly Card[], tower: string): boolean => cards.some((c) => c.scope === undefined && ((c.about ?? []).includes(tower) || (c.template !== undefined && c.entity === tower)));

const MOST = 8;

export function ownChoices(lib: CogitaLibrary, cards: readonly Card[], at: { readonly flow: string; readonly step: string } | null): OwnChoices {
  const episodes = episodesOf(lib);
  const sheets = lib.docs('worksheet').map((d) => readWorksheet(d.id, d.data));
  const doc = at === null ? undefined : lib.docs('flow').find((d) => d.id === at.flow);
  const flow: Flow | null = doc === undefined ? null : readFlow(doc.id, doc.data);
  const mine = flow === null ? undefined : episodes.find((e) => episodeFlowOf(lib, e)?.id === flow.id);
  const story: OwnChoice[] = [];
  let towers: string[] = [];
  let here: string[] = [];
  if (flow !== null && at !== null) {
    const start = flow.start ?? flow.graph.nodes[0]?.id ?? '';
    const run = (step: string): OwnTell => (mine === undefined ? { flow: flow.id, step, resume: true, title: flow.name } : { ...storyRun(mine, step), flow: flow.id });
    if (at.step !== '' && at.step !== start && flow.graph.nodes.some((n) => n.id === at.step)) story.push({ key: 'here', how: mine === undefined ? 'path' : 'here', name: mine?.name ?? flow.name, run: run(at.step) });
    if (start !== '') story.push({ key: 'start', how: mine === undefined ? 'pathStart' : 'start', name: mine?.name ?? flow.name, run: run(start) });
    const links = flowStepLinks(flow.graph, lookupOfLib(lib));
    here = [...(links.get(at.step)?.towers ?? [])];
    towers = [...new Set([...here, ...(mine?.towers ?? []), ...[...links.values()].flatMap((l) => l.towers)])];
  }
  /* A laboratory named by the step itself, then those with a task about a tower of the step, then of the story. */
  const about = (w: Worksheet, of: readonly string[]) => of.includes(w.id) || w.phases.some((p) => p.tasks.some((k) => k.links.towers.some((x) => of.includes(x))));
  const near = [...sheets.filter((w) => about(w, here)), ...sheets.filter((w) => !about(w, here) && about(w, towers))];
  const arenas = towers.filter((id) => lib.entity(id) !== undefined && asked(cards, id)).slice(0, MOST).map((id): OwnChoice => {
    const name = lib.label(lib.entity(id)!);
    return { key: `arena:${id}`, how: 'arena', name, run: { flow: `arena:${id}`, step: 'arena', arena: id, resume: true, title: name } };
  });
  const others = storiesFor(lib, false).filter((e) => e.id !== mine?.id).flatMap((e): OwnChoice[] => {
    const f = episodeFlowOf(lib, e);
    const step = f === null ? e.segments[0]?.id ?? 'start' : f.start ?? f.graph.nodes[0]?.id ?? 'start';
    return [{ key: `story:${e.id}`, how: 'story', name: e.name, run: { ...storyRun(e, step), ...(f === null ? {} : { flow: f.id }) } }];
  });
  return { story, labs: near.slice(0, MOST).map(labRun), arenas, stories: others, otherLabs: sheets.filter((w) => !near.slice(0, MOST).includes(w)).map(labRun) };
}

/** What lies behind it on a device with the website of before (and where the map stands afterwards): the map the class saw last, else the world. */
export function behindOwn(lib: CogitaLibrary, map: FollowMapState | null, run: OwnTell): FollowMapState | null {
  const view = map?.view ?? baseWorldViewOf(lib);
  if (view === null) return null;
  return { view, cam: map?.cam ?? null, chosen: run.arena !== undefined ? { kind: 'place', id: run.arena } : map?.chosen ?? null, mode: map?.mode ?? 'all', slice: map?.slice ?? [], at: Date.now() };
}

/** What a step of the thing is called, and what stands behind it (`DeskWho.tsx`). `''`: it has no steps. */
export interface OwnSteps { readonly flow: Flow | null; readonly nameOf: (step: string) => string }
export function ownSteps(lib: CogitaLibrary, thing: OwnThing, run: OwnTell, nodeName: (flow: Flow, step: string) => string): OwnSteps {
  if (thing.what === 'arena') return { flow: null, nameOf: () => '' };
  if (thing.what === 'lab') {
    const d = lib.docs('worksheet').find((x) => x.id === thing.id);
    const tasks = d === undefined ? [] : readWorksheet(d.id, d.data).phases.flatMap((p) => p.tasks);
    return { flow: null, nameOf: (step) => tasks.find((k) => k.id === step)?.title ?? '' };
  }
  const doc = lib.docs('flow').find((d) => d.id === run.flow);
  if (doc !== undefined) { const flow = readFlow(doc.id, doc.data); return { flow, nameOf: (step) => (flow.graph.nodes.some((n) => n.id === step) ? nodeName(flow, step) : '') }; }
  const e = episodesOf(lib).find((x) => x.id === thing.id);
  return { flow: null, nameOf: (step) => e?.segments.find((s) => s.id === step)?.name ?? '' };
}
