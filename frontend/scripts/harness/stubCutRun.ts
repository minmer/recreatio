/* i18n-ignore-file — a test harness. */
/** 2026-12-26 — carrying a plan out, for `harness/worldsCut.tsx`: the steps with their numbers, the record in the store, nothing sent anywhere. */
import type { MemoryStore } from '../../src/app/cogita/memoryBase';
import { planCut, planJoin, type CutChoice, type NewIds } from '../../src/app/cogita/worlds/cut/plan';
import { giveUp as realGiveUp, type CutPlanned, type RunWith } from '../../src/app/cogita/worlds/cut/run.ts';
import type { CutRecord } from '../../src/app/cogita/worlds/cut/records';

export * from '../../src/app/cogita/worlds/cut/run.ts';

const G = globalThis as never as { __worlds: { libraryId: string; name: string }[]; __hold?: boolean };
const nameOf = (id: string): string => G.__worlds.find((w) => w.libraryId === id)?.name ?? '';
const q = new URLSearchParams(location.search);
const wait = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });

export const planCutNow = (w: RunWith, choice: CutChoice, commonName?: string, newIds?: NewIds) =>
  planCut(w.lib, choice, { name: nameOf(w.lib.libraryId), mayWrite: () => true, settled: true, ...(commonName === undefined ? {} : { commonName }), ...(newIds === undefined ? {} : { newIds }) });
export const planJoinNow = (w: RunWith, newIds?: NewIds) => planJoin(w.lib, w.other!, { nameA: nameOf(w.lib.libraryId), nameB: nameOf(w.other!.libraryId), mayWrite: () => true, ...(newIds === undefined ? {} : { newIds }) });

let stops = q.get('stop') === '1';
async function steps(w: RunWith): Promise<void> {
  w.step?.('seal', 40, 120);
  while (G.__hold === true) await wait(30);
  w.step?.('send', 0, 1); await wait(30);
  w.step?.('finish', 1, 5); await wait(30);
}
export async function carryOut(plan: CutPlanned, w: RunWith): Promise<void> {
  w.step?.('record', 0, 1);
  const store = w.lib.store as unknown as MemoryStore;
  await store.saveAll([{ id: plan.record.id, kind: plan.record.kind, data: plan.record.data }] as never);
  await steps(w);
  if (stops) { stops = false; throw new TypeError('stopped'); }
  await store.saveAll([], undefined, [plan.record.id]);
}
export async function goOn(w: RunWith, r: CutRecord): Promise<void> { await steps(w); await (w.lib.store as unknown as MemoryStore).saveAll([], undefined, [r.id]); }
export async function giveUp(w: Pick<RunWith, 'ring' | 'lib'>, r: CutRecord): Promise<boolean> { void realGiveUp; await (w.lib.store as unknown as MemoryStore).saveAll([], undefined, [r.id]); return true; }
