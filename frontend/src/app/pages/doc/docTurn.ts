/**
 * 2026-12-30 — AN EXISTING PAGE IN THE NEW FORM (documentation/recreatio/DECISIONS.md R17).
 *
 * The new form is only another arrangement of the same parts (`docModel.ts`). So a page changes over IN PLACE: the same address, menu, links
 * and rights, the same forms with their answers, the same seal. What it looked like before is remembered in the layout of every part
 * (`was`), and one press puts it back. Nothing is written before somebody confirms: until then the new form is only shown.
 *
 * Pure, except for the two writes at the end.
 */

import { BREAKPOINTS, type Frame, type Layout } from '../layout';
import type { DraftPart, PageMode, PageView } from '../page';
import type { Look } from '../slides/slideLook';
import { docOrder, isDocPage, stack } from './docModel';

const FORMS: readonly PageView[] = ['page', 'whole', 'slides', 'presentation'];

interface Was { readonly form: PageView; readonly frames: Layout }

function wasOf(layout: Layout): Was | null {
  const was = layout.was as Partial<Was> | null | undefined;
  if (typeof was !== 'object' || was === null || typeof was.frames !== 'object' || was.frames === null) return null;
  return { form: FORMS.includes(was.form as PageView) ? was.form as PageView : 'page', frames: was.frames };
}

/** What a page was before it changed over; `null`: it was made in the new form, or never changed. */
export const formBefore = (parts: readonly DraftPart[]): PageView | null =>
  parts.map((p) => wasOf(p.layout)).find((w) => w !== null)?.form ?? null;

const framesOf = (layout: Layout): Layout => {
  const out: Partial<Record<(typeof BREAKPOINTS)[number], Frame>> = {};
  for (const size of BREAKPOINTS) { const frame = layout[size]; if (frame !== undefined) out[size] = frame; }
  return out;
};

/** The same parts as a document, each remembering its place. Done twice, it changes nothing more. */
export function turned(parts: readonly DraftPart[], form: PageView): DraftPart[] {
  if (isDocPage(parts)) return [...parts];
  return stack(docOrder(parts).map((part) => ({ ...part, layout: { ...part.layout, was: { form, frames: framesOf(part.layout) } } })));
}

/** Back to the old arrangement. What was added since then has no old place and comes after the rest, full width; what was written stays. */
export function turnedBack(parts: readonly DraftPart[]): DraftPart[] {
  const plain = (part: DraftPart, frames: Layout | null): DraftPart => {
    const { doc: _doc, was: _was, ...layout } = part.layout;
    if (frames === null) return { ...part, layout };
    for (const size of BREAKPOINTS) delete (layout as Partial<Record<string, unknown>>)[size];
    return { ...part, layout: { ...layout, ...frames } };
  };
  const old = parts.filter((p) => wasOf(p.layout) !== null).map((p) => plain(p, wasOf(p.layout)!.frames));
  const below = (size: (typeof BREAKPOINTS)[number]): number =>
    old.reduce((row, p) => Math.max(row, (p.layout[size]?.position.row ?? 0) + (p.layout[size]?.size.rowSpan ?? 0)), 1);
  const from = { desktop: below('desktop'), tablet: below('tablet'), mobile: below('mobile') };
  let down = 0;
  const added = docOrder(parts.filter((p) => wasOf(p.layout) === null)).map((part) => {
    const next = plain(part, null);
    const layout = { ...next.layout };
    const rows = Math.max(...BREAKPOINTS.map((size) => part.layout[size]?.size.rowSpan ?? 3));
    for (const size of BREAKPOINTS) {
      const frame = part.layout[size];
      if (frame !== undefined) layout[size] = { position: { row: from[size] + down, col: 1 }, size: frame.size };
    }
    down += rows;
    return { ...next, layout };
  });
  return [...old, ...added];
}

/** The longest layout a page may store (`Page.MaxLayout` of the service). */
const MAX_LAYOUT = 8000;

/** Why this page cannot change over, or `null`. */
export function turnProblem(parts: readonly DraftPart[], form: PageView): 'empty' | 'tooBig' | null {
  if (parts.length === 0) return 'empty';
  return turned(parts, form).some((p) => JSON.stringify(p.layout).length > MAX_LAYOUT) ? 'tooBig' : null;
}

/** The look that belongs to a form: only what says the form changes. */
export function lookFor(look: Look, form: PageView | 'doc'): { readonly mode: PageMode; readonly look: Look } {
  const { whole: _whole, ...rest } = look;
  return form === 'whole' ? { mode: 'page', look: { ...rest, whole: true } } : { mode: form === 'doc' ? 'page' : form, look: rest };
}

interface Writes {
  readonly parts: (parts: readonly DraftPart[]) => Promise<unknown>;
  readonly look: (mode: PageMode, look: Look) => Promise<unknown>;
}

/**
 * Change over. The parts first: as long as the look is not changed too, slides stay slides, so a break in between shows the old page and
 * the same press goes on from there.
 */
export async function turnPage(write: Writes, parts: readonly DraftPart[], mode: PageMode, look: Look): Promise<void> {
  const form = formBefore(parts) ?? (mode === 'page' && look.whole === true ? 'whole' : mode);
  await write.parts(turned(parts, form));
  if (form !== 'page') { const next = lookFor(look, 'doc'); await write.look(next.mode, next.look); }
}

/** And back, the other way round: the parts last, because they remember what to go back to. */
export async function turnPageBack(write: Writes, parts: readonly DraftPart[], look: Look): Promise<void> {
  const form = formBefore(parts);
  if (form === null) return;
  if (form !== 'page') { const next = lookFor(look, form); await write.look(next.mode, next.look); }
  await write.parts(turnedBack(parts));
}
