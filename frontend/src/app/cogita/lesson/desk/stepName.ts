/** 2026-12-26 — WHAT A STEP IS CALLED for the teacher (taken out of `LessonDesk.tsx` unchanged: the list of who is where names steps, too). */

import type { FlowContent } from '../../FlowPlayer';
import type { GraphNode } from '../../graph';
import { stepName } from '../../storyPath';

/** The text of a question, as a line. */
export const promptOf = (content: FlowContent, ref: string): string => content.card(ref)?.prompt.map((p) => p.text).join(' ').trim() ?? '';
export const textOf = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** What a step is called on the desk: a question by its own words (the teacher knows them), everything else as elsewhere. */
export function deskStepName(node: GraphNode, content: FlowContent): string {
  const said = textOf(node.config.title);
  if (said !== '') return said;
  if (node.type === 'question') { const prompt = promptOf(content, textOf(node.config.of) || textOf(node.config.card)); if (prompt !== '') return prompt; }
  return stepName(node, (id) => content.label?.(id) ?? id, { flowName: (id) => content.flow(content.flowRef?.(id) ?? id)?.name ?? null, topicName: () => null });
}
