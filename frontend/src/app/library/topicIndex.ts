/**
 * OLD TOPICS BECOME INDEX NODES (2026-12-25, common goal package 8; "explained" 7) — the Library kind `topic` left long ago; its
 * entries still stand under „Stare wpisy". Offered once: each becomes a node of the Scriptorium's index by theme (`projectType`
 * `index`, `entrance` `theme` — the Temat entrance of the shelf), made when there is none. A topic whose name the index has
 * already is left out. The old entries stay where they are until the owner removes them.
 *
 * Pure — `scripts/app-text-page-check.mjs`.
 */

import { newId } from '../core/ids';
import { fold } from '../scriptorium/sermons/transcript';
import { ids, str, type EntryData, type LibEntry } from './libraryKinds';
import { oldTitle } from './oldKinds';

export const OLD_TOPIC = 'topic';

export interface TopicPlan {
  /** The index the nodes go under; `null`: a new one is made. */
  readonly index: string | null;
  readonly made: readonly { readonly topic: string; readonly title: string }[];
  readonly skipped: readonly { readonly topic: string; readonly title: string }[];
  readonly inputs: readonly { readonly id: string; readonly kind: string; readonly data: EntryData }[];
}

const intro = (e: LibEntry): string => ['description', 'opis', 'intro', 'text', 'tekst'].map((k) => str(e.data, k).trim()).find((x) => x !== '' && x !== oldTitle(e)) ?? '';

/** The plan: `writing` is everything of the Scriptorium the nodes go into; `indexName` names a new index. */
export function topicPlan(topics: readonly LibEntry[], writing: readonly LibEntry[], indexName: string): TopicPlan {
  const index = writing.find((e) => e.kind === 'project' && str(e.data, 'projectType') === 'index' && (str(e.data, 'entrance') || 'theme') === 'theme');
  const project = index?.id ?? newId();
  const nodes = writing.filter((e) => e.kind === 'node' && ids(e.data, 'project').includes(project));
  const have = new Set(nodes.map((n) => fold(str(n.data, 'title')).trim()));
  let order = Math.max(0, ...nodes.filter((n) => ids(n.data, 'parent').length === 0).map((n) => Number(n.data.order) || 0));
  const made: { topic: string; title: string }[] = [];
  const skipped: { topic: string; title: string }[] = [];
  const inputs: { id: string; kind: string; data: EntryData }[] = [];
  if (index === undefined) inputs.push({ id: project, kind: 'project', data: { projectType: 'index', entrance: 'theme', title: indexName } });
  for (const topic of [...topics].filter((e) => e.kind === OLD_TOPIC).sort((a, b) => oldTitle(a).localeCompare(oldTitle(b)))) {
    const title = oldTitle(topic);
    const key = fold(title).trim();
    if (key === '' || have.has(key)) { skipped.push({ topic: topic.id, title }); continue; }
    have.add(key);
    order += 1;
    const text = intro(topic);
    inputs.push({ id: newId(), kind: 'node', data: { project: [project], title, order, ...(text === '' ? {} : { intro: text }) } });
    made.push({ topic: topic.id, title });
  }
  return { index: index?.id ?? null, made, skipped, inputs: made.length === 0 ? [] : inputs };
}
