/** PROPOSALS — which Bibles on the shelf have a place, each in its own counting of the psalms. Only the tables of contents are read, no text is opened. */
import { str } from '../libraryKinds';
import { overlap, parsePlace, type Span } from '../locations';
import { readManifest, textOptions } from '../sourceText';
import type { Shelf, Thing } from './model';

export function anyBible(shelf: Shelf): { readonly with: (spans: readonly Span[]) => Thing[] } {
  const all = shelf.things.filter((e) => e.kind === 'work' && str(e.data, 'workType') === 'bible').map((work) => ({
    work,
    parts: (shelf.look.texts?.(work.id) ?? []).flatMap((text): Span[] => {
      const { parts, scheme, edition } = readManifest(text.data);
      if (scheme !== 'bible') return [];
      return parts.flatMap((p): Span[] => {
        if (p.first === undefined) return [];
        const a = parsePlace(p.first, scheme, textOptions(edition)).spans[0], b = parsePlace(p.last ?? p.first, scheme, textOptions(edition)).spans.slice(-1)[0];
        return a === undefined || b === undefined ? [] : [{ from: a.from, to: b.to }];
      });
    })
  })).filter((b) => b.parts.length > 0);
  return { with: (spans) => all.filter((b) => spans.every((s) => b.parts.some((p) => overlap(p, s)))).map((b) => b.work) };
}
