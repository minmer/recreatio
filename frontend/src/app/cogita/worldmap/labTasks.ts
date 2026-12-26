/**
 * 2026-12-26 — THE LABORATORIES OF A BASE WITH THEIR TASKS, as the stages count them (`model/labStage.ts` labStagesFor) and as the levels
 * need them (`workspace/taskLevels.ts`): the same for the map (`WorldLandscape.tsx`) and for the next step without it (`learnNext/`).
 * A worksheet that uses a kit of the world has its tasks only once written out with the world's kits (2026-12-23).
 */

import { worldKitSource } from '../../pages/motion/bench/worldKits';
import { readWorksheet } from '../layers/layers';
import type { CogitaLibrary } from '../store';
import { readWorkspace, type WsTask } from '../workspace/workspace';

export interface LabTasks {
  readonly id: string;
  /** Read as a laboratory (empty: an old worksheet that is none). */
  readonly own: readonly WsTask[];
  /** 2026-12-23 (Z6) — with their weights: the map's stage counts the finished share as the bench does. */
  readonly tasks: readonly { readonly id: string; readonly weight?: number }[];
}

export function labTasksIn(lib: Pick<CogitaLibrary, 'docs'>): LabTasks[] {
  const kits = worldKitSource(lib.docs('kit').map((d) => ({ id: d.id, data: d.data as Record<string, unknown> })));
  return lib.docs('worksheet').map((d) => {
    let w: { readonly phases: readonly { readonly tasks: readonly { readonly id: string; readonly weight?: number }[] }[] };
    let own: readonly WsTask[] = [];
    try { const x = readWorkspace(d.id, d.data, kits); w = x; own = x.phases.flatMap((ph) => ph.tasks); } catch { w = readWorksheet(d.id, d.data); }
    return { id: d.id, own, tasks: w.phases.flatMap((ph) => ph.tasks.map((tk) => ({ id: tk.id, ...(tk.weight === undefined ? {} : { weight: tk.weight }) }))) };
  });
}
