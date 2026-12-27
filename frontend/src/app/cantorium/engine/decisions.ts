/**
 * 2026-12-27 — KEEP OR DISCARD, BESIDE THE SOUND (documentation/CANTORIUM.md "Keep or discard"): what the singer said about each lane of a
 * recording lies in the recording's own folder on this device, so a closed tab, a crash or a missing network changes nothing.
 *   no word            undecided: the recording comes back and is asked about again; nothing decides by itself;
 *   keep               it goes into the account; when that fails now, later;
 *   discard            it may be taken back for `BACK_S`; after that its sound is overwritten and its folder deleted.
 * Pure over a `ChunkStore`.
 */

import { chunkNumbers, chunkPath, takeDir, type ChunkStore, type RecJournal, type TakeAbout } from './chunks';

/** How long a discarded recording can be taken back, s. */
export const BACK_S = 600;

export type Say = 'keep' | 'discard';
export interface Decision { readonly say: Say; /** ISO. */ readonly at: string }
/** By lane (`Lane.pass`). */
export type Decisions = Readonly<Record<string, Decision>>;

const path = (takeId: string): string => `${takeDir(takeId)}/decision.json`;

interface Said { readonly lanes: Decisions; /** What it was sung as, corrected since. */ readonly sung?: TakeAbout['sung'] }

async function readSaid(store: ChunkStore, takeId: string): Promise<Said> {
  const bytes = await store.read(path(takeId));
  if (bytes === null || bytes.length === 0) return { lanes: {} };
  try {
    const d = JSON.parse(new TextDecoder().decode(bytes)) as { v?: number } & Partial<Said>;
    return d.v !== 1 ? { lanes: {} } : { lanes: typeof d.lanes === 'object' && d.lanes !== null ? d.lanes : {}, ...(typeof d.sung === 'object' && d.sung !== null ? { sung: d.sung } : {}) };
  } catch { return { lanes: {} }; /* a torn write: it is asked again */ }
}
const writeSaid = (store: ChunkStore, takeId: string, said: Said): Promise<void> => store.write(path(takeId), new TextEncoder().encode(JSON.stringify({ v: 1, ...said })));

export const readDecisions = async (store: ChunkStore, takeId: string): Promise<Decisions> => (await readSaid(store, takeId)).lanes;
export const writeDecisions = async (store: ChunkStore, takeId: string, lanes: Decisions): Promise<void> => writeSaid(store, takeId, { ...await readSaid(store, takeId), lanes });

/** What a recording was sung as, when it was corrected before it was kept; it stands beside the sound too. */
export const readTold = async (store: ChunkStore, takeId: string): Promise<TakeAbout['sung']> => (await readSaid(store, takeId)).sung;
export const writeTold = async (store: ChunkStore, takeId: string, sung: NonNullable<TakeAbout['sung']>): Promise<void> => writeSaid(store, takeId, { ...await readSaid(store, takeId), sung });

/** Whether a discarded lane can no longer be taken back. */
export const isOver = (d: Decision, now: number): boolean => d.say === 'discard' && !(now - Date.parse(d.at) < BACK_S * 1000);

/** One lane of a recording is overwritten with silence while its others are still undecided (`from`, `frames`: in the recording). */
export async function silence(store: ChunkStore, journal: RecJournal, from: number, frames: number): Promise<void> {
  const { takeId, channels: ch, chunkFrames: cf } = journal, to = from + frames;
  for (const n of await chunkNumbers(store, takeId)) {
    if ((n + 1) * cf <= from || n * cf >= to) continue;
    const bytes = await store.read(chunkPath(takeId, n));
    if (bytes === null) continue;
    const out = bytes.slice(), a = Math.max(0, from - n * cf) * ch * 4, b = Math.min(out.length, (to - n * cf) * ch * 4);
    if (b > a) out.fill(0, a, b);
    await store.write(chunkPath(takeId, n), out);
  }
}
