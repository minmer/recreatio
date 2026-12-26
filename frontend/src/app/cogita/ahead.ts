/**
 * 2026-12-20 — WHAT COGITA LOADS AHEAD (`core/ahead.ts`): the files and the parts of the program that the next question, its
 * explanation or the next slide will need. The questions and their answers themselves are already here — they come with the opened
 * base —, so this is about pictures, sound, formulas, drawings, maps and Python.
 * <code>
 *   CardFace         the shown question's explanation, while the learner still thinks
 *   every run        the next question(s): `useCardsAhead`
 *   the story        the next two steps of the path: `stepTasks`, `useStepsAhead`
 * </code>
 * A new thing that loads late is one more line in `textTasks` / `cardTasks` / `entryTasks`.
 */

import { useContext } from 'react';

import { useAhead, type AheadTask, type AheadWhen } from '../core/ahead';
import { visualKindOf } from '../library/visual';
import { loadTex } from '../ui/tex/Tex';
import type { Card } from './cardBasics';
import { fileUrl } from './files';
import type { GraphNode } from './graph';
import { withoutNotes } from './lesson/teacherNotes';
import { preloadImage, showableImage } from './media/MediaImage';
import { publicEntity, type PublicEntity } from './publish';
import type { MediaRef } from './schema';
import { mediaDocOf, readStepMedia, shownSlideOf } from './story/storyCore';
import { CogitaContext, type CogitaCtx } from './ui';

/** The way to a base's files: whose keys open them. */
export type FileWay = Pick<CogitaCtx, 'lib' | 'keyOf' | 'keyIn' | 'seat'>;

/* -- Parts of the program ---------------------------------------------------------------------- */

const CODE = {
  tex: () => loadTex(),
  visuals: () => import('../library/visuals/Visuals'),
  map: () => import('../ui/geo/VectorMap'),
  drawing: () => import('../pages/motion/LiveDrawing'),
  python: () => import('./python').then((m) => m.warmPython())
} as const;
type Code = keyof typeof CODE;
/** Python is ten megabytes: it counts like a file (not with a data saver), not like a part of the app. */
const codeTask = (name: Code, when: AheadWhen): AheadTask => ({ key: `code:${name}`, kind: name === 'python' ? 'media' : 'code', when, run: CODE[name] });

const FENCE = /^\s*(?:```|~~~)\s*([^\s{]+)/gm;

/** What the notation of these texts will need: formulas, drawn fences, maps. */
export function textTasks(texts: readonly (string | undefined)[], when: AheadWhen): AheadTask[] {
  const wanted = new Set<Code>();
  for (const text of texts) {
    if (text === undefined || text === '') continue;
    if (text.includes('$')) wanted.add('tex');
    if (!text.includes('```') && !text.includes('~~~')) continue;
    for (const found of text.matchAll(FENCE)) {
      const kind = visualKindOf(found[1] ?? '');
      if (kind === null) continue;
      wanted.add('visuals');
      if (kind === 'map') wanted.add('map');
    }
  }
  return [...wanted].map((name) => codeTask(name, when));
}

/* -- Files ------------------------------------------------------------------------------------- */

/** A file of the base, opened — and a picture decoded, so that it appears with its text. */
export function fileTask(way: FileWay, media: MediaRef, when: AheadWhen): AheadTask {
  const owner = way.lib.fileOwner(media);
  return {
    key: `file:${owner}:${media.file}`, kind: 'media', when,
    run: async () => {
      const area = way.lib.areaOf(owner) ?? way.lib.areaId;
      const url = await fileUrl(owner, media, area === way.lib.areaId ? way.keyOf : (epoch) => way.keyIn(area, epoch), way.seat);
      if (url === null) throw new Error('not here');
      if (media.type === 'image' && typeof Image !== 'undefined') { const img = new Image(); img.src = url; await img.decode?.().catch(() => undefined); }
    }
  };
}

/** An entry as a slide or an explanation shows it: its files and what its texts need. */
export const entryTasks = (way: FileWay | null, entity: PublicEntity | null, when: AheadWhen): AheadTask[] => (entity === null ? [] : [
  ...(way === null ? [] : entity.media.map((m) => fileTask(way, m, when))),
  ...textTasks([entity.label, ...entity.fields.map((f) => f.text)], when)
]);

/* -- A question -------------------------------------------------------------------------------- */

/** The texts of an answer form that are shown before answering. */
function answerTexts(card: Card): string[] {
  const a = card.answer;
  switch (a.form) {
    case 'one': case 'many': return [...a.options];
    case 'order': case 'build': return [...a.items];
    case 'match': return [...a.left, ...a.right];
    case 'flash': return [...a.back];
    default: return [];
  }
}

/** Everything the question itself needs to appear whole. */
export function cardTasks(way: FileWay | null, card: Card, when: AheadWhen): AheadTask[] {
  const out: AheadTask[] = [];
  if (way !== null) for (const p of card.prompt) if (p.media !== undefined) out.push(fileTask(way, p.media, when));
  out.push(...textTasks([...card.prompt.map((p) => p.markup ?? p.text), ...answerTexts(card)], when));
  if (card.drawing !== undefined || card.optionDrawings !== undefined || card.answer.form === 'interactive') out.push(codeTask('drawing', when));
  if (card.map !== undefined || card.answer.form === 'point') out.push(codeTask('map', when));
  if (card.answer.form === 'code') out.push(codeTask('python', when));
  return out;
}

/** What stands under the verdict: the entries that explain the answer. */
export function explainTasks(way: FileWay | null, card: Card, when: AheadWhen): AheadTask[] {
  if (way === null) return [];
  return card.explain.slice(0, 4).flatMap((id) => {
    const e = way.lib.entity(id);
    return e === undefined ? [] : entryTasks(way, publicEntity(way.lib, e), when);
  });
}

/** The shown question's explanation — `CardFace` calls it, so every place with questions has it. */
export function useExplainAhead(card: Card): void {
  const way = useContext(CogitaContext);
  useAhead(() => explainTasks(way, card, 'next'), [way?.lib, card.key]);
}

/** How many questions after the next one are looked at. */
const SOON = 6;

/**
 * The questions that come after this one: the first of `upcoming` as the next thing, the others behind it. Called while a run renders;
 * `upcoming` is only read after the picture.
 */
export function useCardsAhead(upcoming: () => readonly (Card | null | undefined)[], at: string | number | null): void {
  const way = useContext(CogitaContext);
  useAhead(() => upcoming().filter((c): c is Card => c != null).slice(0, 1 + SOON).flatMap((card, i) => cardTasks(way, card, i === 0 ? 'next' : 'soon')), [way?.lib, at]);
}

/**
 * 2026-12-21 — A WHOLE GAME AHEAD (a contest on a phone, `contest/ContestPlay.tsx`): the parts of the program every question of it will need — a
 * formula, a map, a drawing — while there is time in the lobby; the files of the next ones (all of them would be too much for a phone).
 */
export function useDeckAhead(deck: () => readonly Card[], at: string | number): void {
  const way = useContext(CogitaContext);
  useAhead(() => {
    const out = new Map<string, AheadTask>();
    deck().forEach((card, i) => {
      for (const task of cardTasks(way, card, i === 0 ? 'next' : 'soon')) if (!out.has(task.key) && (task.kind === 'code' || i <= SOON)) out.set(task.key, task);
    });
    return [...out.values()];
  }, [way?.lib, at]);
}

/* -- A step of a story ------------------------------------------------------------------------- */

export interface StepLooks {
  readonly entity: (id: string) => PublicEntity | null;
  readonly card: (node: GraphNode) => Card | null;
  readonly resolve?: (ref: string) => string | null;
}

const textsIn = (value: unknown, out: string[] = [], depth = 0): string[] => {
  if (typeof value === 'string') out.push(value);
  else if (depth < 4 && typeof value === 'object' && value !== null) for (const one of Object.values(value)) textsIn(one, out, depth + 1);
  return out;
};

/** A step of a path: its slide or its question, its picture (its sound: `story/StoryStage.tsx`, the player that plays it). */
export function stepTasks(way: FileWay | null, node: GraphNode, looks: StepLooks, when: AheadWhen): AheadTask[] {
  const out: AheadTask[] = [];
  const ref = shownSlideOf(node);
  const shown = ref === null ? null : looks.entity(looks.resolve?.(ref) ?? ref);
  if (way !== null) {
    const slide = ref === null ? undefined : way.lib.entity(looks.resolve?.(ref) ?? ref);
    const image = mediaDocOf(way.lib, readStepMedia(node.config, slide?.data ?? null).image);
    if (showableImage(image)) out.push({ key: `image:${way.lib.fileOwner(image.file)}:${image.file.file}`, kind: 'media', when, run: () => preloadImage(way.lib, image) });
  }
  out.push(...entryTasks(way, shown, when), ...textTasks(textsIn(withoutNotes(node.config)), when));
  if (node.config.drawing !== undefined) out.push(codeTask('drawing', when));
  if (node.type === 'question') { const card = looks.card(node); if (card !== null) out.push(...cardTasks(way, card, when)); }
  return out;
}

/** The steps one and two further along the path, from where the story stands. */
export function useStepsAhead(way: FileWay | null, graph: { readonly nodes: readonly GraphNode[]; readonly edges: readonly { readonly from: string; readonly to: string }[] }, at: GraphNode | undefined, looks: () => StepLooks, stamp: unknown): void {
  useAhead(() => {
    if (at === undefined) return [];
    const byId = new Map(graph.nodes.map((n) => [n.id, n] as const));
    const after = (ids: ReadonlySet<string>) => new Set(graph.edges.filter((e) => ids.has(e.from)).map((e) => e.to));
    const next = after(new Set([at.id]));
    const then = after(next);
    const eyes = looks();
    const tasksOf = (ids: Iterable<string>, when: AheadWhen) => [...ids].slice(0, 8).flatMap((id) => { const n = byId.get(id); return n === undefined ? [] : stepTasks(way, n, eyes, when); });
    return [...tasksOf(next, 'next'), ...tasksOf([...then].filter((id) => !next.has(id)), 'soon')];
  }, [way?.lib, graph, at?.id, stamp]);
}
