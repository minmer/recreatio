/**
 * 2026-12-26 (night order, part 2 point 15) — WHAT A TOOL DOES AND WHAT IT IS FOR, in one sentence. Pure.
 *
 * <code>
 *   the kit      says it itself: "about" beside "label", in all languages of the kit — the app's originals too (`kits/*.json`)
 *   a copy       of an original taken into a world before there were such sentences: the original's sentence (the same id, the same first
 *                step; a tool of that name that does something else is not one)
 *   any other    the app's sentence for the step it begins with (`bench.about.<key>`): the alphabet is all the frame knows, never a tool
 * </code>
 */

import { isObject } from '../../../core/jsonKit';
import type { Step, ToolSpec } from './benchTypes';
import { stepName } from './alphabet';
import { BENCH_ORIGINALS } from './originals';

type Raw = Record<string, unknown>;
const listOf = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : []);
const bareId = (id: string): string => id.slice(id.lastIndexOf('#') + 1);

/** The sentences of the originals: `<id>|<first step>` → its words by language. */
let sentences: ReadonlyMap<string, Raw> | null = null;
function ofOriginals(): ReadonlyMap<string, Raw> {
  sentences ??= new Map(Object.values(BENCH_ORIGINALS).flatMap((doc) => [doc, ...listOf(doc.kits)]).flatMap((kit) => listOf(isObject(kit) ? kit.tools : null)).flatMap((x): [string, Raw][] => {
    const first = isObject(x) ? listOf(x.do)[0] : undefined;
    return isObject(x) && isObject(first) && isObject(x.about) ? [[`${String(x.id)}|${stepName(first as unknown as Step)}`, x.about]] : [];
  }));
  return sentences;
}

/** The entries the box makes itself: one for every group, link kind, thing of the stock, layer — and the new group. */
export type EachAbout = 'groups' | 'linkKinds' | 'layers' | 'stock' | 'new';
const EACH: Readonly<Record<EachAbout, string>> = { groups: 'groups', linkKinds: 'linkKinds', layers: 'layers', stock: 'stock', new: 'newGroup' };
export const eachAbout = (each: EachAbout): string => EACH[each];

/** The key of the app's own sentence: by the step a tool begins with (one group alone and all groups are two different views). */
export function aboutKey(tool: Pick<ToolSpec, 'id' | 'do'>): string | null {
  const first = tool.do[0];
  if (first === undefined) return null;
  if (tool.id.startsWith('each:')) return EACH[tool.id.slice(5) as EachAbout] ?? null;
  if ('show' in first && (first.show === 'only' || first.show === 'all')) return first.show;
  const step = stepName(first);
  return step === 'say' ? null : step;
}

/** The sentence, in the language of the reader (`word`: a key of `bench.about`). */
export function toolAbout(tool: Pick<ToolSpec, 'id' | 'do' | 'about'>, lang: string, word: (key: string) => string): string {
  if (tool.about !== undefined && tool.about !== '') return tool.about;
  const first = tool.do[0];
  const said = first === undefined ? undefined : ofOriginals().get(`${bareId(tool.id)}|${stepName(first)}`)?.[lang];
  if (typeof said === 'string' && said !== '') return said;
  const key = aboutKey(tool);
  return key === null ? '' : word(key);
}
