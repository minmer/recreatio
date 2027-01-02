/**
 * ORBIS — A SLIDE THAT IS TOLD: a picture that stays, and sentences that say what happens in it (documentation/orbis/FORMAT.md, "Told slides").
 * The words stand once, in the sentences; `text` of the slide is made from them here, so that search, print, the copy for assistants and an app
 * that knows only `text` have every sentence and the picture as it stands at the end. Pure.
 *
 * A sentence is a step of a board that is built up: what stands there with it is worked out by the one rule for all of them
 * (`pages/motion/scene/scheme/standing.ts`), never here.
 */

import { fromJson } from '../../pages/motion/scene/scheme/schemeText';
import type { Scheme } from '../../pages/motion/scene/scheme/scheme';
import { isEmpty, standsAt, thingsOf, type Things } from '../../pages/motion/scene/scheme/standing';
import { builtInBook } from '../../pages/motion/scene/scheme/templates';
import type { Saying, Words } from './content';

export const TOUCHES = ['show', 'hide', 'back', 'highlight'] as const;
/** More than this at once is not seen any more; longer than this is not read while looking at a picture. */
export const AT_ONCE = 3, SENTENCE_MAX = 140;

/** The board of a picture, or `null`: nothing can be drawn from it. */
export function boardOf(board: unknown): Scheme | null {
  const made = typeof board === 'object' && board !== null ? fromJson(JSON.stringify(board), '', '') : null;
  return made === null || made.items.length === 0 ? null : made;
}

export const thingsIn = (s: Scheme): Things => thingsOf(s, builtInBook);
/** Every name a sentence may use. */
export const namesIn = (of: Things): ReadonlySet<string> => new Set([...of.all, ...of.links.map((l) => l.id)]);

/** What is not there after the last sentence. */
export const goneAtEnd = (of: Things, says: readonly Saying[]): ReadonlySet<string> => new Set([...standsAt(of, says, says.length - 1)].filter(([, s]) => isEmpty(s)).map(([id]) => id));

/** The board without what was hidden for good: what stood on a thing that is gone goes with it, and so do its connections. */
function atEnd(board: Readonly<Record<string, unknown>>, says: readonly Saying[]): unknown {
  const made = boardOf(board); if (made === null) return board;
  const gone = new Set(goneAtEnd(thingsIn(made), says)); if (gone.size === 0) return board;
  for (let more = true; more;) { more = false; for (const x of made.items) { const on = x.place.split('/')[1]; if (!gone.has(x.id) && on !== undefined && gone.has(on)) { gone.add(x.id); more = true; } } }
  const list = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : []);
  return {
    ...board, items: list(board.items).filter((_, i) => !gone.has(made.items[i]?.id ?? '')),
    links: list(board.links).filter((_, i) => { const l = made.links[i]; return l !== undefined && ![`l:${l.id}`, l.from, l.to, l.from.split('/')[0]!, l.to.split('/')[0]!].some((x) => gone.has(x)); })
  };
}

/** A sentence that is a quotation or a block keeps its own lines; so does one that is lifted into the picture. */
const alone = (s: Saying, text: string): boolean => s.above !== undefined || /^(?:!\[|#|[-*>|]\s|\d+\.\s|```)/.test(text) || text.includes('\n');

/** `before`: what was said on the slides before, in the same picture. */
export function textOf(says: readonly Saying[], board: Readonly<Record<string, unknown>> | null, before: readonly Saying[] = []): Words {
  const languages = [...new Set(says.flatMap((s) => (typeof s.text === 'string' ? [] : Object.keys(s.text))))];
  const one = (language: string | null): string => {
    const parts: string[] = board === null ? [] : [`\`\`\`board\n${JSON.stringify(atEnd(board, [...before, ...says]))}\n\`\`\``]; let run: string[] = [];
    const flush = (): void => { if (run.length > 0) parts.push(run.join(' ')); run = []; };
    for (const s of says) {
      const text = (typeof s.text === 'string' ? s.text : s.text[language ?? ''] ?? Object.values(s.text)[0] ?? '').trim(); if (text === '') continue;
      if (alone(s, text)) { flush(); parts.push(text); } else run.push(text);
    }
    flush();
    return parts.join('\n\n');
  };
  return languages.length === 0 ? one(null) : Object.fromEntries(languages.map((l) => [l, one(l)]));
}
