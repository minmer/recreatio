/**
 * 2026-12-22 — THE READING OBJECT OF THE BENCH, wired (order §6.5, §6.8). Its steps, places and values live beside the reading lab
 * (`../../text/textBench.ts`), its view in `../../text/TextView.tsx`; this file only puts them together, so that the bench folder
 * stays free of any subject.
 *
 * Several objects may stand over ONE run (one per source, one above the other or side by side): their links go across them, a tap
 * on a link number brings the other one to the other end, and they share one state: the first keeps it in its snapshot, the others
 * say who keeps it, so a bench stores the state once.
 */

import type { BenchGroup, MarkKind } from '../benchTypes';
import { startFamily, TextObject, type TextObjectOptions } from '../../text/textBench';
import type { TextRun } from '../../text/textRun';
import { TextView } from '../../text/TextView';

export type { TextObject } from '../../text/textBench';

/** One object over a run (all its sources, or those named in `texts`). */
export function textObject(options: TextObjectOptions): TextObject {
  const object = new TextObject(options);
  object.View = TextView;
  return object;
}

export interface TextObjectsOptions {
  /** The id of the object for a source (default `<prefix>:<source id>`; one object for all: `apart: false`). */
  readonly prefix: string;
  readonly apart?: boolean;
  readonly groups?: () => readonly BenchGroup[];
  readonly marks?: ReadonlyMap<string, MarkKind>;
}

/** The objects over one run: one per source (`apart`, the default when there are several), else one for all. */
export function textObjects(run: TextRun, o: TextObjectsOptions): TextObject[] {
  const ids = run.world.texts.map((x) => x.id);
  const apart = (o.apart ?? true) && ids.length > 1;
  /* made together: a family of their own, the first keeps the run (objects of an earlier making keep nothing) */
  startFamily(run);
  const base = { run, ...(o.groups === undefined ? {} : { groups: o.groups }), ...(o.marks === undefined ? {} : { marks: o.marks }) };
  return apart ? ids.map((id) => textObject({ ...base, id: `${o.prefix}:${id}`, texts: [id] })) : [textObject({ ...base, id: o.prefix })];
}
