/**
 * 2026-12-29 — A PAGE AS A DOCUMENT (documentation/recreatio/DECISIONS.md R3): ordinary parts, one below the other, read in that order.
 *
 * <b>Stored like every page</b>: the same kinds, the same frames, only full width and stacked, and a mark `doc` in the layout. So an old
 * client shows a readable page, and the service sees nothing new. <b>One mark is enough</b>: an old editor that adds or replaces parts
 * leaves some without it, and the page stays a document.
 *
 * Pure: no React, no kinds — the reader, the editor, the JSON and the check all use it.
 */

import { BREAKPOINTS, byReadingOrder, fullWidth, langOfLayout, type Layout } from '../layout';
import type { DraftPart } from '../page';

export const DOC_LIMIT = 60;

const marked = (layout: Layout): boolean => layout.doc !== undefined && layout.doc !== null && layout.doc !== false;

export const isDocPart = (part: Pick<DraftPart, 'layout'>): boolean => marked(part.layout);
export const isDocPage = (parts: readonly Pick<DraftPart, 'layout'>[]): boolean => parts.some(isDocPart);

/** The order of the document: the frames of the desktop, which is also what the service stores. */
export const docOrder = (parts: readonly DraftPart[]): DraftPart[] => byReadingOrder(parts, 'desktop');

/* How high a part stands on the grid of an old client: a line, a block, the whole. */
const ROWS: Readonly<Record<string, number>> = {
  notice: 1, contact: 3, hours: 3, links: 3, files: 3, faq: 3, 'seat-ask': 1, image: 3, text: 3, people: 3
};
const rowsOf = (kind: string): number => ROWS[kind] ?? 5;

/** Put in order: full width, one below the other, every part with the mark. The rest of a layout (slide, scene, language) stays. */
export function stack(parts: readonly DraftPart[]): DraftPart[] {
  let row = 1;
  return parts.map((part) => {
    const rows = rowsOf(part.kind);
    const layout: Layout = { ...part.layout, ...fullWidth(row, rows), doc: marked(part.layout) ? part.layout.doc : 1 };
    row += rows;
    return { ...part, layout };
  });
}

/** Take the mark away: the same parts as a page of modules. */
export const unmark = (parts: readonly DraftPart[]): DraftPart[] =>
  parts.map((part) => {
    const { doc: _was, ...layout } = part.layout;
    return { ...part, layout };
  });

/** Stacked like a document, but the mark is lost (an old import replaced the layouts). */
export function looksStacked(parts: readonly DraftPart[]): boolean {
  if (parts.length === 0 || isDocPage(parts)) return false;
  let row = 0;
  for (const part of docOrder(parts)) {
    for (const size of BREAKPOINTS) {
      const frame = part.layout[size];
      if (frame === undefined || frame.position.col !== 1 || frame.size.colSpan !== fullWidth(1, 1)[size]?.size.colSpan) return false;
    }
    const here = part.layout.desktop!.position.row;
    if (here <= row) return false;
    row = here;
  }
  return true;
}

export function insertAt(parts: readonly DraftPart[], at: number, ...added: readonly DraftPart[]): DraftPart[] {
  const next = docOrder(parts);
  next.splice(Math.max(0, Math.min(at, next.length)), 0, ...added);
  return stack(next);
}

export function moveBy(parts: readonly DraftPart[], id: string, by: number): DraftPart[] {
  const next = docOrder(parts);
  const from = next.findIndex((p) => p.id === id);
  if (from < 0) return next;
  const to = Math.max(0, Math.min(from + by, next.length - 1));
  const [one] = next.splice(from, 1);
  next.splice(to, 0, one);
  return stack(next);
}

export const without = (parts: readonly DraftPart[], id: string): DraftPart[] => stack(docOrder(parts).filter((p) => p.id !== id));

export const withConfig = (parts: readonly DraftPart[], id: string, patch: Readonly<Record<string, string>>): DraftPart[] =>
  parts.map((p) => (p.id === id ? { ...p, config: { ...p.config, ...patch } } : p));

/* -- The ten things -------------------------------------------------------------------------------- */

export const THINGS = ['text', 'picture', 'date', 'form', 'group', 'library', 'world', 'contact', 'map', 'drawing'] as const;
export type Thing = (typeof THINGS)[number];

/** Which stored kinds stand behind a thing. What no thing names keeps working, and is only not offered. */
const KINDS: Readonly<Record<Thing, readonly string[]>> = {
  text: ['text', 'notice', 'links', 'faq', 'hero', 'shortinfos', 'plan', 'costs'],
  picture: ['image', 'gallery', 'files'],
  date: ['masses', 'calendar', 'program', 'slots'],
  form: ['form'],
  group: ['events', 'event', 'chat'],
  library: ['writing', 'writings', 'sermons', 'sermon-showcase', 'quotes'],
  world: ['cogita-choose', 'view', 'cogita-landscape', 'path', 'cogita-flow', 'cogita-revision', 'cogita-play', 'cogita-live', 'entity-card',
    'cogita-rewards', 'cogita-stats', 'cogita-settings', 'cogita-teacher', 'cogita-class', 'entity-table', 'topic-explorer', 'knowledge-map', 'question'],
  contact: ['contact', 'hours', 'people', 'seat-ask'],
  map: ['map'],
  drawing: ['animation', 'lab2d', 'physics', 'particles', 'layers', 'shape']
};

const THING_OF: ReadonlyMap<string, Thing> = new Map(THINGS.flatMap((thing) => KINDS[thing].map((kind) => [kind, thing] as const)));
export const thingOf = (kind: string): Thing | null => THING_OF.get(kind) ?? null;

/** What the "+" may write. Every other kind stays on the pages that have it. */
export const OFFERED: Readonly<Record<Thing, readonly string[]>> = {
  text: ['text'],
  picture: ['image', 'gallery', 'files'],
  date: ['masses', 'calendar', 'program'],
  form: ['form'],
  group: ['events', 'event'],
  library: ['writing'],
  world: ['cogita-choose'],
  contact: ['contact', 'hours', 'seat-ask'],
  map: ['map'],
  drawing: ['animation', 'lab2d']
};

/** Small things that may stand side by side on a wide screen when they follow each other. */
const COMPACT: ReadonlySet<string> = new Set(['contact', 'hours', 'links', 'files']);
/** A text longer than this keeps the page for itself: beside a short list it would leave a hole. */
const BESIDE_TEXT = 1600;

const isAheadList = (part: Pick<DraftPart, 'kind' | 'config'>): boolean =>
  part.kind === 'calendar' || (part.kind === 'events' && ['', 'event'].includes((part.config.type ?? '').trim()));

/**
 * The rows of a wide screen, always in reading order: small things side by side, and a text with the dates right after it ("announcements —
 * ahead of us"). A narrow screen shows one below the other; nobody arranges anything.
 */
export function rowsOfDoc<T extends Pick<DraftPart, 'kind' | 'config'>>(parts: readonly T[]): readonly { readonly shape: 'one' | 'small' | 'beside'; readonly parts: readonly T[] }[] {
  const out: { shape: 'one' | 'small' | 'beside'; parts: T[] }[] = [];
  for (const part of parts) {
    const last = out[out.length - 1];
    if (last !== undefined && COMPACT.has(part.kind) && last.parts.length < 3 && last.parts.every((p) => COMPACT.has(p.kind))) {
      last.parts.push(part);
      last.shape = 'small';
    } else if (last !== undefined && last.parts.length < 3 && last.parts[0].kind === 'text' && last.parts.slice(1).every(isAheadList) && isAheadList(part) && (last.parts[0].config.body ?? '').length <= BESIDE_TEXT) {
      last.parts.push(part);
      last.shape = 'beside';
    } else out.push({ shape: 'one', parts: [part] });
  }
  return out;
}

/* -- A copy ---------------------------------------------------------------------------------------- */

/**
 * The parts of a page for another page. Everything gets its own content, so that writing in the copy never changes the original — except a
 * form: its questions and answers hang on the module, and there is one form, not two.
 */
export const copyParts = (parts: readonly DraftPart[], id: () => string): DraftPart[] =>
  stack(docOrder(parts).map((part) => ({
    ...part,
    id: id(),
    moduleId: part.kind === 'form' ? part.moduleId ?? part.id : null,
    layout: langOfLayout(part.layout) === null ? { doc: 1 } : { doc: 1, lang: langOfLayout(part.layout)! },
    config: { ...part.config }
  })));

/** Kinds that show themselves only to the office or to somebody with a personal link: a copy as a public page has no use for them. */
export const PERSONAL: ReadonlySet<string> = new Set(['entry-list', 'entry-panel', 'seat-submission', 'seat-shared', 'seat-steps', 'seat-tasks', 'seat-chat', 'seat-learn']);

/** The part of a page made by one act: a new id, the mark. */
export const newPart = (id: string, kind: string, config: Record<string, string>, moduleId: string | null = null): DraftPart =>
  ({ id, moduleId, kind, layout: { doc: 1 }, config });
