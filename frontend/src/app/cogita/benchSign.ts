/**
 * 2026-12-23 (WORKSHEET) — WHICH BENCH A QUESTION STANDS ON, and whose it is: pure helpers, formerly in `InteractiveAnswer.tsx` (re-exported
 * there). The learner's state of a bench is taken over only by the same bench (`benchOf(...).sign`); `benchStore.tsx` keeps it per learner
 * (`benchWho`) and per bench (`benchName`).
 */

import type { InteractiveSpec } from './interactive';

/** A short key of a text (FNV-1a): the learner in the key of what this device remembers. */
export const shortKey = (text: string): string => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h.toString(36);
};

/** Does this task stand on a workbench? One builds or connects, or the scene has a goal to watch. */
export const benchTask = (spec: InteractiveSpec | null): boolean =>
  spec?.sceneTask !== undefined && (spec.sceneTask.kind === 'connect' || spec.sceneTask.kind === 'build' || spec.sceneTask.goalParts.length > 0 || spec.sceneTask.extended);

/** Where the learner's own graphs of a question are remembered on this device: per learner and question. */
export const benchMemory = (learner: string, question: string): string => `${shortKey(learner)}|${question}`;

/**
 * 2026-12-21 — WHICH BENCH a scene stands on: the one it names (`"world": {"bench": "migacz"}`), else the scene as written (its
 * parts with their names). The learner's state of a bench is taken over only by the same bench.
 */
export function benchOf(drawingText: string): { readonly name: string; readonly sign: string } {
  try {
    const world = (JSON.parse(drawingText) as { world?: { bench?: unknown; things?: unknown; texts?: unknown } }).world;
    const name = typeof world?.bench === 'string' ? world.bench.trim() : '';
    /* a text lab counts words in its texts: the learner's state belongs to these texts only */
    const over = (Array.isArray(world?.texts) ? world.texts : []).map((x) => (typeof x === 'object' && x !== null ? [(x as { id?: unknown }).id, (x as { work?: unknown }).work, (x as { loc?: unknown }).loc] : null));
    const texts = over.length === 0 ? '' : `+${shortKey(JSON.stringify(over))}`;
    return { name, sign: `${name !== '' ? `bench:${name}` : `scene:${shortKey(JSON.stringify(world?.things ?? []))}`}${texts}` };
  } catch { return { name: '', sign: '' }; }
}

/** Whose bench it is (a short key of the account or the seat), and which of theirs, for `benchStore.tsx` — '': none. */
export const benchWho = (learner: string): string => shortKey(learner);
export function benchName(drawingText: string): string {
  const { name, sign } = benchOf(drawingText);
  return sign === '' ? '' : name !== '' ? name : sign;
}
