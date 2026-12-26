/**
 * 2026-12-26 — WHAT THE SERVICE WOULD SAY OF THE OTHER WORLDS, for `harness/worldsPage.tsx`: `window.__worlds` (worked out by the check: names,
 * groups, height maps, pictures) answers instead of `cogita/worlds/near.ts`, `beside.ts` and `run.ts`. A world with `hidden` is one this
 * person cannot read: like the service, it is never in the list, and asking for it says nothing.
 */
import { MemoryStore } from '../../src/app/cogita/memoryBase';
import { readNear, type Near } from '../../src/app/cogita/worlds/near.ts';

export * from '../../src/app/cogita/worlds/near.ts';

export interface HarnessWorld {
  readonly libraryId: string; readonly areaId: string; readonly name: string; readonly open: boolean; readonly hidden?: boolean; readonly writes?: boolean;
  settings: Record<string, unknown>; readonly map: unknown; readonly picture?: unknown;
}
const G = globalThis as never as { __worlds: HarnessWorld[]; __stores?: Map<string, MemoryStore>; __asked: string[] };
G.__asked = [];
const listed = (): HarnessWorld[] => G.__worlds.filter((w) => w.hidden !== true);
const stamp = '2026-12-26T00:00:00.000Z';
const now = new Map<string, Near>();
const listeners = new Set<() => void>();
const near = (w: HarnessWorld): Near => {
  const entries = G.__stores?.get(w.libraryId)?.all().filter((e) => e.kind === 'settings' || e.kind === 'circle') ?? [{ id: 's', kind: 'settings', data: w.settings, updatedAt: stamp }];
  return readNear(w, entries as never, w.map as never);
};
export const basesOf = async () => listed().map((w) => ({ libraryId: w.libraryId, areaId: w.areaId, name: w.name, writes: w.writes === true, areaPublic: w.open, areaRuleAt: stamp, kind: 'knowledge', epoch: 1, nameSealed: '', entries: 1, published: 0, createdAt: stamp, updatedAt: stamp }));
export const nearOf = async (_who: unknown, id: string): Promise<Near | null> => {
  G.__asked.push(id);
  const w = listed().find((x) => x.libraryId === id);
  if (w === undefined) return null;
  const n = near(w);
  now.set(id, n);
  for (const l of listeners) l();
  return n;
};
export const nearNow = (id: string): Near | undefined => now.get(id);
export const nearKept = async () => null;
export const allNears = async (): Promise<Near[]> => { await new Promise((r) => setTimeout(r, 30)); return (await Promise.all(listed().map((w) => nearOf(null, w.libraryId)))).filter((n): n is Near => n !== null); };
export const onNear = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
