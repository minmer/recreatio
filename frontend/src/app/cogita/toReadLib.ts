/**
 * 2026-12-19 — the slides of a library for "Do przeczytania" (`toReadList.ts`): what a slide is (`slideLib.ts`), the help of a
 * group or step (`layers/baseHelp.ts`, without the question's own explanation — that is the first level already), the tower's
 * slide (the first slide of the story whose unit the topic is) and the story order (`slideLinks.ts`). Remembered per library state.
 */

import type { Card } from './cardBasics';
import { baseHelpFor } from './layers/baseHelp';
import type { ReadingCard, ReadingSource } from './toReadList';
import { isSlideEntity, libStoryIndex } from './slideLib';
import { storyForSlide } from './slideLinks';
import type { CogitaLibrary } from './store';

const MEMO = new WeakMap<CogitaLibrary, { readonly revision: number; readonly src: ReadingSource }>();

export function readingSourceOf(lib: CogitaLibrary): ReadingSource {
  const had = MEMO.get(lib);
  if (had !== undefined && had.revision === lib.revision) return had.src;
  const ix = libStoryIndex(lib);
  const help = new Map<string, readonly string[]>();
  const src: ReadingSource = {
    isSlide: (id) => isSlideEntity(lib, id),
    groupHelp: (card: ReadingCard) => {
      const had2 = help.get(card.key);
      if (had2 !== undefined) return had2;
      const full = card as Card;
      let out: readonly string[] = [];
      try {
        const { explanation: _e, ...rest } = full;
        out = baseHelpFor(lib, { ...rest, explain: [] } as Card, { correct: false, correctness: 0 }).slides;
      } catch { out = []; }
      help.set(card.key, out);
      return out;
    },
    towerSlide: (topic) => {
      if (isSlideEntity(lib, topic)) return topic;
      const flow = ix.unitFlow.get(topic);
      if (flow === undefined) return null;
      return (ix.slidesOf.get(flow) ?? []).find((id) => isSlideEntity(lib, id)) ?? null;
    },
    storyAt: (slide) => {
      const at = storyForSlide(ix, slide);
      if (at === null) return null;
      const f = ix.order.indexOf(at.flow);
      return [f < 0 ? Number.MAX_SAFE_INTEGER : f, (ix.slidesOf.get(at.flow) ?? []).indexOf(slide)];
    }
  };
  MEMO.set(lib, { revision: lib.revision, src });
  return src;
}
