/**
 * 2026-12-26 — HOW MUCH A WARNING OF THE FILE WEIGHS (documentation/COGITA-ORDER.md, C4). `planImport` says where each warning comes from
 * (`warningMarks`: from this place on, this checker); here stands what that means for the owner. Pure.
 *
 *   must     would be wrong for every learner, or lost without a word
 *   should   the owner ought to look at it; the import works
 *   info     a note about the file: good to know, nothing to repair
 *
 * What stops the import is not here: that is `importProblems().blocked`.
 */

import type { ImportPlan, WarnSource } from '../json';

export type WarnWeight = 'must' | 'should' | 'info';

const WEIGHT: Readonly<Record<WarnSource, WarnWeight>> = {
  file: 'should', structure: 'should', flow: 'should', unit: 'should', landscape: 'should', mapView: 'should', generator: 'should', reading: 'should', slides: 'should', places: 'should',
  kits: 'should', bench: 'should', interactive: 'should', questionDrawing: 'should', cross: 'should', covers: 'should', questionMap: 'should', factors: 'should', boards: 'should',
  /* A teacher's note at a wrong place: everybody would see it, or it would be gone. A list under a word nobody reads: gone. */
  notes: 'must', lists: 'must',
  wholeWorld: 'info', feedback: 'info', names: 'info', drawingLayout: 'info', implied: 'info', variants: 'info', levels: 'info'
};
export const weightOfSource = (source: WarnSource): WarnWeight => WEIGHT[source];

export interface FileWarnings { readonly must: string[]; readonly should: string[]; readonly info: string[] }

/** The warnings of a plan by weight, each text once; `without`: texts that stand somewhere else already (what blocks, a finding of the world). */
export function fileWarnings(plan: Pick<ImportPlan, 'warnings' | 'warningMarks'>, without: ReadonlySet<string> = new Set()): FileWarnings {
  const out: FileWarnings = { must: [], should: [], info: [] };
  const marks = plan.warningMarks ?? [];
  const seen = new Set<string>();
  let at = -1;
  plan.warnings.forEach((text, i) => {
    while (at + 1 < marks.length && marks[at + 1]!.at <= i) at += 1;
    if (without.has(text) || seen.has(text)) return;
    seen.add(text);
    out[at < 0 ? 'should' : weightOfSource(marks[at]!.source)].push(text);
  });
  return out;
}
