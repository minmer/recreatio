/**
 * 2026-12-23 (WORKSHEET F1, W10, Z1) — THE OBJECTS OF A BENCH, MADE (`benchSheet.ts` says which): a scene, a text, a program or a code
 * question, each with the kits of its world (`benchKitsOfWorld`; a text through `withBenchParts`, so that the world's own text options
 * and tools apply, then the world's kits put in by name). The same makers serve a worksheet's bench and the bench a single lab
 * question opens as. Not React; the component keeps what it made.
 */

import type { Card } from '../../cardBasics';
import { drawingOf } from '../../../pages/motion/drawing';
import { Program } from '../../../pages/motion/liveRun';
import { withBenchParts, type ReadKits } from '../../../pages/motion/bench/benchKits';
import type { BenchObject } from '../../../pages/motion/bench/benchTypes';
import { sceneObject } from '../../../pages/motion/bench/objects/sceneObject';
import { textObject } from '../../../pages/motion/bench/objects/textObject';
import { makeProgramObject } from '../../../pages/motion/bench/objects/programObject';
import { makePythonObject, type PythonAnswer, type PythonBenchObject } from '../../../pages/motion/bench/objects/pythonObject';
import type { SheetObject } from './benchSheet';

/** An object as made, with what its questions are graded by. */
export interface MadeObject {
  readonly spec: SheetObject;
  readonly object: BenchObject;
  /** The running drawing of a scene or a text (its world, its values) — what a lab question's answer is taken from. */
  readonly program: Program | null;
  /** A code question's object (run, cases). */
  readonly python: PythonBenchObject | null;
}

/** Puts the world's kits into a drawing by their names (`CogitaLibrary.withKits`); left out: the drawing as it stands. */
export type PutKits = <T>(drawing: T) => T;

const same: PutKits = (d) => d;

/** MAKE ONE OBJECT. `null`: it cannot be made (no drawing, a text drawing that is no text …). */
export function makeObject(spec: SheetObject, name: string, kits: ReadKits, put: PutKits = same): MadeObject | null {
  try {
    if (spec.sort === 'scene') {
      const drawing = drawingOf(put(spec.raw) as Record<string, unknown>);
      if (drawing.live === null) return null;
      const o = sceneObject({ id: spec.id, name, drawing, ...(spec.fixed === undefined ? {} : { fixed: spec.fixed }), kits });
      return o === null ? null : { spec, object: o, program: o.program, python: null };
    }
    if (spec.sort === 'text') {
      const drawing = drawingOf(put(withBenchParts(spec.raw, kits, 'text')) as Record<string, unknown>);
      if (drawing.live === null) return null;
      const program = new Program(drawing.live, spec.fixed === undefined ? {} : { fixed: spec.fixed });
      if (program.text === null) return null;
      const o = textObject({ id: spec.id, run: program.text, marks: kits.marks, name });
      return { spec, object: o, program, python: null };
    }
    if (spec.sort === 'program') {
      const o = makeProgramObject({ id: spec.id, name, spec: spec.raw, statements: kits.statements });
      return { spec, object: o, program: null, python: null };
    }
    const answer = spec.raw as PythonAnswer;
    if (typeof answer?.starter !== 'string') return null;
    const o = makePythonObject({ id: spec.id, name, answer });
    return { spec, object: o, program: null, python: o };
  } catch {
    return null;
  }
}

/** The answer of a lab question from the object it stands on: its values, its world as built, what was tapped or laid out. */
export function givenOf(made: MadeObject): { readonly vars: Readonly<Record<string, number>>; readonly world?: unknown; readonly scene?: unknown } {
  const p = made.program;
  if (p === null) return { vars: {} };
  const world = p.worldSnapshot();
  return { vars: p.snapshot(), ...(world === null ? {} : { world }) };
}

/** The code question's answer as `CodeAnswer` gives it (after a run). */
export async function codeGivenOf(made: MadeObject): Promise<unknown> {
  if (made.python === null) return null;
  const r = await made.python.runNow();
  return { passed: r.passed, total: r.total, status: r.status, error: r.error, results: r.results };
}

/** Is this the card of a code question (its answer is the object)? */
export const isCodeCard = (card: Card): boolean => card.answer.form === 'code';
