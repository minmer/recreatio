/** 2026-12-26 (COGITA-ORDER F7) — a note for the teacher, written while preparing: it goes into the step of the STORED story (`../teacherNotes.ts`). */

import { isObject } from '../../../core/jsonKit';
import type { CogitaLibrary } from '../../store';
import { TEACHER_KEY } from '../teacherNotes';

type Data = Readonly<Record<string, unknown>>;
const withKey = (o: Data, next: unknown): Data => { const { [TEACHER_KEY]: _was, ...rest } = o; return next === undefined ? rest : { ...rest, [TEACHER_KEY]: next }; };
const nodesOf = (data: Data): readonly unknown[] => (isObject(data.graph) && Array.isArray(data.graph.nodes) ? data.graph.nodes : []);
const isStep = (n: unknown, step: string): n is Data => isObject(n) && n.id === step;

/** The stored story with this note at its step (`step` '': for the whole lesson); `null`: the step does not stand in it (it comes from a template). */
export function withNote(data: Data, step: string, next: unknown): Data | null {
  if (step === '') return withKey(data, next);
  if (!nodesOf(data).some((n) => isStep(n, step))) return null;
  return { ...data, graph: { ...(data.graph as Data), nodes: nodesOf(data).map((n) => (isStep(n, step) ? { ...n, config: withKey(isObject(n.config) ? n.config : {}, next) } : n)) } };
}

/** The note as it is stored; `undefined`: none. */
export function storedNote(data: Data, step: string): unknown {
  if (step === '') return data[TEACHER_KEY];
  const node = nodesOf(data).find((n) => isStep(n, step)) as Data | undefined;
  return node !== undefined && isObject(node.config) ? node.config[TEACHER_KEY] : undefined;
}

export async function saveNote(lib: CogitaLibrary, flow: string, step: string, next: unknown): Promise<void> {
  const entry = lib.docs('flow').find((d) => d.id === flow);
  const data = entry === undefined ? null : withNote(entry.data, step, next);
  if (entry === undefined || data === null) return;
  await lib.saveDoc('flow', data, entry.id);
}
