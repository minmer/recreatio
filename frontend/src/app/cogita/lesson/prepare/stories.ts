/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F7) — WHAT CAN BE TAUGHT IN A BASE (pure): the stories as teacher mode is offered them
 * (`../../story/storyMode.ts`: for both, or only with a teacher), and the lessons that no story carries (a flow with `"use": "lesson"`).
 */

import { episodeFacts, episodeFlowOf, episodesOf, type EpisodeFacts } from '../../episode/episodeLib';
import { readFlow } from '../../flow';
import type { Episode } from '../../layers/layers';
import type { CogitaLibrary } from '../../store';
import { flowUse, storiesFor, storyUse } from '../../story/storyMode';
import type { LessonFlowPart } from '../lessonTally';

export interface TeachStory {
  /** The word of its address: the story, else the flow. */
  readonly id: string;
  readonly name: string;
  /** What is played; `null`: a story without steps — it cannot be led. */
  readonly part: LessonFlowPart | null;
  /** Only with a teacher. */
  readonly lessonOnly: boolean;
  readonly facts: EpisodeFacts | null;
}

const ofEpisode = (lib: CogitaLibrary, e: Episode): TeachStory => {
  const flow = episodeFlowOf(lib, e);
  return {
    id: e.id, name: e.name, lessonOnly: storyUse(lib, e) === 'lesson', facts: episodeFacts(lib, e, flow),
    part: flow === null || flow.graph.nodes.length === 0 ? null : { flow: flow.id, episode: e.id }
  };
};

const loneLessons = (lib: CogitaLibrary): TeachStory[] => {
  const told = new Set(episodesOf(lib).flatMap((e) => { const f = episodeFlowOf(lib, e); return f === null ? [] : [f.id]; }));
  return lib.docs('flow').filter((d) => !told.has(d.id) && flowUse(lib, d.id) === 'lesson').map((d) => ofFlow(d.id, d.data));
};

const ofFlow = (id: string, data: Readonly<Record<string, unknown>>): TeachStory => {
  const flow = readFlow(id, data);
  return { id, name: flow.name, lessonOnly: true, facts: null, part: flow.graph.nodes.length === 0 && flow.template === undefined ? null : { flow: id } };
};

/** The list of the page "Lessons": the stories first, then the lessons without a story. */
export const teachStories = (lib: CogitaLibrary): TeachStory[] => [...storiesFor(lib, true).map((e) => ofEpisode(lib, e)), ...loneLessons(lib)];

/** The story of an address — any story or flow of the base (a link leads somewhere, also when the list does not offer it). */
export function teachStory(lib: CogitaLibrary, id: string): TeachStory | null {
  const e = episodesOf(lib).find((x) => x.id === id);
  if (e !== undefined) return ofEpisode(lib, e);
  const doc = lib.docs('flow').find((d) => d.id === id);
  return doc === undefined ? null : ofFlow(doc.id, doc.data);
}
