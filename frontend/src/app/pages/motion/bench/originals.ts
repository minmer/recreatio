/**
 * 2026-12-22 — THE ORIGINALS (order §4.5–§4.6, ledger K7, K13, K17): the kit documents that come with the app, to be COPIED into a
 * world by the import (`{"take": "<name>"}`, `worldKits.ts`). They are documents like any other and have no privilege: a copy under
 * another name behaves the same. While the app runs, a new laboratory never reads them — it reads the kits of its world. Only a
 * laboratory without any bench kit in its world (every laboratory made before the workbench) falls back to them (DECISIONS WB-0-4),
 * so that nothing a learner built is lost.
 *
 * One line per original. The scene kits of the app (`scene/kits.ts`, `SHIPPED_KITS`) and the calculator's key sets (`cogita/calc/keys`,
 * `SHIPPED_KEY_SET_DOCS`) are originals too.
 */

import { SHIPPED_KEY_SET_DOCS } from '../../../cogita/calc/calcRule';
import { isObject } from '../../../core/jsonKit';
import { SHIPPED_KITS } from '../scene/kits';
import type { BenchDefaults } from './benchTypes';
import benchBase from './kits/bench-base.json';
import benchProgram from './kits/bench-program.json';
import benchScene from './kits/bench-scene.json';
import benchText from './kits/bench-text.json';
import checksBase from './kits/checks-base.json';
import programBase from './kits/program-base.json';

type Raw = Record<string, unknown>;

/** The bench originals, by their name. Packages add theirs with one line each (`checks-base`, `program-base`). */
export const BENCH_ORIGINALS: Readonly<Record<string, Raw>> = {
  'bench-base': benchBase as Raw,
  'bench-text': benchText as Raw,
  'bench-scene': benchScene as Raw,
  'bench-program': benchProgram as Raw,
  'checks-base': checksBase as Raw,
  'program-base': programBase as Raw
};

const bare = (name: string): string => name.trim().replace(/^@+/, '').toLowerCase();
const own = (map: Readonly<Record<string, Raw>>, name: string): Raw | null => (Object.prototype.hasOwnProperty.call(map, name) ? map[name]! : null);

/** The calculator's key sets (package CALC), by their name: taken into a world like any original (`{ "take": "school" }`). */
const KEY_SETS: Readonly<Record<string, Raw>> = Object.fromEntries(SHIPPED_KEY_SET_DOCS.flatMap((d): [string, Raw][] => {
  const ref = d.ref;
  return typeof ref === 'string' && ref.trim() !== '' ? [[bare(ref), d as Raw]] : [];
}));

/** A version as a word: written as words ("2026-12-22") or as a number (the key sets: 1); '' when there is none. */
export const versionText = (v: unknown): string => (typeof v === 'number' && Number.isFinite(v) ? String(v) : typeof v === 'string' ? v.trim() : '');

/** An original by its name (a bench original, a scene kit or a key set of the app) — `null`: the app has none of that name. */
export function original(name: string): Raw | null {
  const n = bare(name);
  return own(BENCH_ORIGINALS, n) ?? own(SHIPPED_KITS, n) ?? own(KEY_SETS, n);
}

/** Every name an original can be taken by. */
export const originalNames = (): string[] => [...Object.keys(BENCH_ORIGINALS), ...Object.keys(SHIPPED_KITS), ...Object.keys(KEY_SETS)];

/**
 * The defaults of the original base — where no kit of the world says a number (a world that has none of the bench kits yet).
 * A copy of the base in the world is read first and wins (`benchKits.ts`).
 */
export function originalDefaults(): BenchDefaults {
  const d = (benchBase as Raw).defaults;
  return (isObject(d) ? d : {}) as unknown as BenchDefaults;
}

/**
 * THE ORIGINALS A LABORATORY WITHOUT BENCH KITS FALLS BACK TO, by the sort of its objects as the maker of an object names it
 * (`kitTrials.ts` makers): the base says which (`"fallback"`: a name or a list of names per sort), not the code.
 */
export function fallbackOriginals(sorts: readonly string[]): Raw[] {
  const table = (benchBase as Raw).fallback;
  const out: Raw[] = [];
  for (const sort of sorts) {
    const named = isObject(table) ? table[sort] : undefined;
    for (const name of Array.isArray(named) ? named : [named]) {
      const doc = typeof name === 'string' && name.trim() !== '' ? original(name) : null;
      if (doc !== null && !out.includes(doc)) out.push(doc);
    }
  }
  if (!out.includes(benchBase as Raw)) out.push(benchBase as Raw);
  return out;
}
