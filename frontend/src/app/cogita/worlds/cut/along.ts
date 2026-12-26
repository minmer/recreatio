/**
 * 2026-12-26 — THE SMALL DOOR to `fromLearner.ts` for everybody who makes a learner or reads those of a class: a world that was never cut or
 * joined (`settings.from` says so) loads nothing of it and is read as ever (documentation/COGITA-WORLDS.md, 4d).
 * <code>
 *   along(learner, lib)        before `learner.load()`: what he won where this world came from comes along
 *   classProgress(lib, area…)  `areaProgress`, each pupil with it
 *   answerAreas, reports       where answers lie, and the remarks to the authors: of the old worlds, too
 *   localOf, adoptLocalOf      what was learnt in this browser without an account, there, too
 *   fromSign(lib)              changes when the world is cut or joined: an open one makes its learner anew
 * </code>
 */

import { adoptLocal, areaProgress, Learner, loadAnswerAreas, loadReports, localProgress, type AnswerArea, type LearnerProgress, type Report } from '../../learn';
import type { CogitaLibrary } from '../../store';
import { readFrom } from './before';

const cameFrom = (lib: CogitaLibrary) => { const data = lib.settingsEntry()?.data; return data?.from === undefined ? [] : readFrom(data); };
const oldWorlds = (lib: CogitaLibrary): string[] => [...new Set(cameFrom(lib).map((f) => f.id))].filter((id) => id.toLowerCase() !== lib.libraryId.toLowerCase());

export const fromSign = (lib: CogitaLibrary | null): string => (lib === null ? '' : cameFrom(lib).map((f) => `${f.id}@${f.at}`).join(' '));

export async function along(learner: Learner, lib: CogitaLibrary): Promise<void> {
  if (cameFrom(lib).length > 0) (await import('./fromLearner')).bringAlong(learner, lib);
}

type KeyOf = Parameters<typeof areaProgress>[3];
export async function classProgress(lib: CogitaLibrary, areaId: string, intake: Uint8Array | null, keyOf?: KeyOf): Promise<LearnerProgress[]> {
  return cameFrom(lib).length === 0 ? areaProgress(areaId, lib.libraryId, intake, keyOf) : (await import('./fromLearner')).areaProgressOf(lib, areaId, intake, keyOf);
}

/** Learners of two worlds may be the same people: the larger number, never a sum. */
export async function answerAreas(lib: CogitaLibrary): Promise<Awaited<ReturnType<typeof loadAnswerAreas>>> {
  const all = await Promise.all([lib.libraryId, ...oldWorlds(lib)].map((id) => loadAnswerAreas(id).catch((): Awaited<ReturnType<typeof loadAnswerAreas>> => ({ areas: [] }))));
  if (all.length === 1) return all[0]!;
  const by = new Map<string, AnswerArea>();
  for (const { areas } of all) for (const a of areas) {
    const had = by.get(a.areaId);
    by.set(a.areaId, had === undefined ? a : { ...had, learners: Math.max(had.learners, a.learners), batches: had.batches + a.batches, lastAt: had.lastAt > a.lastAt ? had.lastAt : a.lastAt });
  }
  const most = (f: 'hiddenAreas' | 'hiddenLearners') => Math.max(...all.map((x) => x[f] ?? 0));
  return { areas: [...by.values()], hiddenAreas: most('hiddenAreas'), hiddenLearners: most('hiddenLearners') };
}

/** Remarks about cards that are here (what they are about, `body` says: only ids are looked at). */
export async function reports(lib: CogitaLibrary, intake: Uint8Array): Promise<Report[]> {
  const old = await Promise.all(oldWorlds(lib).map((id) => loadReports(id, intake).catch((): Report[] => [])));
  const here = (r: Report): boolean => { const ids = JSON.stringify(r.body ?? null).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) ?? []; return ids.some((id) => lib.isOwn(id)); };
  return [...await loadReports(lib.libraryId, intake), ...old.flat().filter(here)];
}

export const localOf = async (lib: CogitaLibrary): Promise<{ key: string; answers: number }[]> => (await Promise.all([lib.libraryId, ...oldWorlds(lib)].map(localProgress))).flat();
/** Into the account, in the world where it was learnt; it comes along from there. */
export async function adoptLocalOf(key: string, learner: Learner, lib: CogitaLibrary): Promise<void> {
  const old = oldWorlds(lib).find((id) => key.startsWith(`local:${id}:`));
  if (old === undefined) { await adoptLocal(key, learner); return; }
  const there = new Learner(old, learner.holder, learner.target);
  await there.load();
  await adoptLocal(key, there);
  await learner.refresh();
}
