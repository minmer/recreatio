/**
 * 2026-12-26 (documentation/COGITA-ORDER.md D6) — WHICH STORY IS FOR WHOM (pure, no React). A story's flow says it with `"use"`:
 * `self` — the learner alone, `lesson` — only with a teacher, none / `episode` / no flow — both. Every list of stories asks here:
 * without teacher mode (`lesson/teachChoice.ts`) a lesson-only story stands nowhere for a learner; in teacher mode the self-only ones
 * are left out. A story for both plays alone without asking. The two versions of one story never stand side by side and need no key.
 */

import { episodesOf } from '../episode/episodeLib';
import type { Episode } from '../layers/layers';
import { readUse } from '../modeWords';
import type { CogitaLibrary } from '../store';
import { episodeBindings } from './storyCore';

export type StoryUse = 'self' | 'lesson' | 'both';

interface StoryDoc { readonly id: string; readonly data: Readonly<Record<string, unknown>> }

/** What has to be known of a base: its flows, and (for a flow named by an import's lasting name) `byImportRef`. */
export interface StoryLib {
  docs(kind: 'flow'): readonly StoryDoc[];
  byImportRef?(name: string, kind: 'flow'): { readonly id: string } | undefined;
}

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export function storyUse(lib: StoryLib, episode: Pick<Episode, 'id' | 'flow'>): StoryUse {
  if (episode.flow === undefined || episode.flow === '') return 'both';
  const flows = lib.docs('flow');
  const id = episodeBindings([{ id: episode.id, data: { flow: episode.flow } }], flows, (name) => lib.byImportRef?.(name, 'flow')?.id).byEpisode.get(episode.id);
  const flow = flows.find((f) => f.id === id);
  if (flow === undefined) return 'both';
  /* A flow made from a template and saying nothing itself takes the template's word (as `resolveFlow` does). */
  let use: unknown = flow.data.use;
  const template = text(flow.data.template);
  if (text(use) === '' && template !== '') {
    const bare = template.replace(/^@/, '').toLowerCase();
    use = (flows.find((f) => f.id === template) ?? flows.find((f) => text(f.data._ref).replace(/^@/, '').toLowerCase() === bare))?.data.use;
  }
  return readUse(use) ?? 'both';
}

export const storyFits = (use: StoryUse, teaching: boolean): boolean => use === 'both' || (use === 'lesson') === teaching;

/** An address to this story, opened by somebody who only learns: is it one "told together with a teacher"? */
export const needsTeacher = (use: StoryUse, teaching: boolean): boolean => use === 'lesson' && !teaching;

/** The stories of a base as a learner (`teaching` false) or in teacher mode (true) is offered them. */
export function storiesFor(lib: CogitaLibrary, teaching: boolean): Episode[] {
  return episodesOf(lib).filter((e) => storyFits(storyUse(lib, e), teaching));
}

/** What a flow says of itself (or its template), with or without a story over it. */
export const flowUse = (lib: StoryLib, flowId: string): StoryUse => storyUse(lib, { id: flowId, flow: flowId });

/** The flows of a base by the same rule. */
export function flowsFor(lib: CogitaLibrary, teaching: boolean) {
  return lib.docs('flow').filter((f) => storyFits(flowUse(lib, f.id), teaching));
}
