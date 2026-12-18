/**
 * 2026-12-18 — THE "SHOULD" MECHANICS OF THE WORLD MODEL (spec Part B8), from the same state. Pure.
 * <code>
 *   fortress  a lab: one SEAL per tower it needs (broken when that tower is conquered); one DEFENDER per question group of each of
 *             its tasks, sent by the group's tower — conquered towers send none, so conquering first makes it easier; a defender is
 *             beaten by fresh evidence of its group (a win in the lab defeats the groups in the towers). Walls fall when every seal
 *             is broken; solved when no defender stands. Storming is always possible (nothing here locks)
 *   traps     every mistake tag is a trap: sprung by a wrong answer carrying the tag; defused after `n` correct answers (default 3)
 *             since it last sprang, on groups that can spring it
 *   streak    one counted day per day with a finished situation; rest days never break it. Learner values ~streak.day (the last
 *             counted day, days since 1970 in the learner's time zone) and ~streak.n (days counted)
 * </code>
 */

import { gradeOf } from '../../knowness';
import { freshAt } from './evidence';
import type { FortressState } from './ranks';
import type { ModelState, ModelWorld } from './world';

/* -- Fortress ------------------------------------------------------------------------------------------------------------------ */

export interface FortressIn {
  readonly id: string;
  /** The towers it needs (`LabLayer.needs`). */
  readonly needs: readonly string[];
  /** Its tasks, each bound to question groups (a task without groups cannot be checked by the computer and has no defender). */
  readonly tasks: readonly { readonly id: string; readonly groups: readonly string[] }[];
}

export interface FortressView {
  readonly id: string;
  readonly seals: readonly { readonly tower: string; readonly broken: boolean }[];
  readonly defenders: readonly { readonly task: string; readonly group: string; readonly tower: string | null; readonly beaten: boolean }[];
  readonly wallsDown: boolean;
  readonly solved: boolean;
  /** For `readRank`: 'open' until solved. */
  readonly state: FortressState;
}

export function fortressOf(world: ModelWorld, state: ModelState, lab: FortressIn): FortressView {
  const conquered = (t: string) => state.towers.get(t)?.conquered === true;
  const seals = [...new Set(lab.needs)].filter((t) => world.towers.has(t)).map((tower) => ({ tower, broken: conquered(tower) }));
  const defenders: { task: string; group: string; tower: string | null; beaten: boolean }[] = [];
  for (const task of lab.tasks) {
    for (const group of [...new Set(task.groups)]) {
      const towers = world.groups.get(group)?.towers ?? [];
      if (towers.length > 0 && towers.every(conquered)) continue;
      const g = state.groups.get(group);
      defenders.push({ task: task.id, group, tower: towers.find((t) => !conquered(t)) ?? null, beaten: g !== undefined && freshAt(g, state.now) });
    }
  }
  const solved = lab.tasks.some((t) => t.groups.length > 0) && defenders.every((d) => d.beaten);
  return { id: lab.id, seals, defenders, wallsDown: seals.every((s) => s.broken), solved, state: solved ? 'solved' : 'open' };
}

/* -- Traps --------------------------------------------------------------------------------------------------------------------- */

export interface TaggedAnswer {
  readonly at: number;
  readonly correctness: number;
  /** The group answered. */
  readonly group: string;
  /** Mistake tags of a wrong answer (`AnswerRecord.tags`). */
  readonly tags?: readonly string[];
}

export interface Trap {
  readonly tag: string;
  readonly sprung: number;
  readonly lastSprung: number;
  /** Correct answers since it last sprang, on groups that can spring it. */
  readonly avoided: number;
  readonly defused: boolean;
}

/** `canSpring(tag)`: the groups whose questions name the tag (options / help by tag). */
export function trapsOf(answers: readonly TaggedAnswer[], canSpring: (tag: string) => ReadonlySet<string>, n = 3): Trap[] {
  const sorted = answers.filter((a) => Number.isFinite(a.at)).slice().sort((a, b) => a.at - b.at);
  const traps = new Map<string, { sprung: number; lastSprung: number; avoided: number }>();
  for (const a of sorted) {
    if (gradeOf(a.correctness) !== 'correct') {
      for (const tag of a.tags ?? []) { const t = traps.get(tag) ?? { sprung: 0, lastSprung: 0, avoided: 0 }; traps.set(tag, { sprung: t.sprung + 1, lastSprung: a.at, avoided: 0 }); }
      continue;
    }
    for (const [tag, t] of traps) if (canSpring(tag).has(a.group)) traps.set(tag, { ...t, avoided: t.avoided + 1 });
  }
  return [...traps].map(([tag, t]) => ({ tag, ...t, defused: t.avoided >= n })).sort((a, b) => (a.tag < b.tag ? -1 : 1));
}

/* -- Friendly streak ----------------------------------------------------------------------------------------------------------- */

export const STREAK_DAY = '~streak.day';
export const STREAK_N = '~streak.n';

/** The learner's day number (days since 1970 in his zone; `offsetMin` = `-new Date().getTimezoneOffset()`). */
export const dayOf = (at: number, offsetMin = 0): number => Math.floor((at + offsetMin * 60_000) / 86_400_000);

/** A situation was finished at `now`: the streak and what to store (null: this day was already counted). */
export function streakStep(values: Readonly<Record<string, number>> | undefined, now: number, offsetMin = 0): { readonly n: number; readonly write: Readonly<Record<string, number>> | null } {
  const day = dayOf(now, offsetMin);
  const last = values?.[STREAK_DAY] ?? -1;
  const n = values?.[STREAK_N] ?? 0;
  if (day <= last) return { n, write: null };
  return { n: n + 1, write: { [STREAK_DAY]: day, [STREAK_N]: n + 1 } };
}
