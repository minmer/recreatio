/**
 * 2026-12-25 — THE CANTORIUM'S AI SNAPSHOT, LOADED (order §7.3 "MCP"; documentation/MCP.md "Cantorium"): opens what the brief
 * (`aiBrief.ts`) needs — the analysis cache of every take that counts and the session's copy of its score — and builds the
 * snapshot of a studio for the AI link. `aiAccess/aiAccess.ts` imports this module only when a link holds a studio, so the
 * Cantorium's code never loads for the other parts.
 *
 * A take whose cache is missing, of another analysis version or unreadable is named so in the brief (the Cantorium recomputes it
 * when the session is opened; no analysis runs here). What was opened is kept for this tab per file — a digest without the curves,
 * and the parsed score — so the rebuild after every change in the studio reads only what changed.
 */

import { forgetOnLeaving } from '../../core/leaving';
import { loadLibraries, openLibraries, studioRows } from '../../library/library';
import type { LibraryStore } from '../../library/libraryStore';
import type { Ring } from '../../core/keys';
import { t } from '../../core/i18n';
import { readScoreFile } from '../../music/score/mxl';
import type { Score } from '../../music/score/score';
import { ANALYSIS_VERSION } from '../dsp/types';
import { loadAnalysis } from '../store/analysisCache';
import { refOf, studioIndex } from '../store/docs';
import type { TakeDoc } from '../store/model';
import { loadScoreFile } from '../store/score';
import { studioStore } from '../store/studio';
import {
  briefPlan, digestOf, studioBrief, studioSnapshotDoc,
  type BriefOptions, type NoAnalysis, type StudioBrief, type StudioSnapshotDoc, type TakeDigest
} from './aiBrief';

/** Digests by analysis file id, parsed scores by score file id — the newest few, for this tab. */
const digests = new Map<string, TakeDigest>();
const scores = new Map<string, Score>();
const KEEP_DIGESTS = 600;
const KEEP_SCORES = 40;
/** So many files are opened at the same time. */
const AT_ONCE = 4;

function keep<T>(map: Map<string, T>, key: string, value: T, max: number): void {
  map.delete(key);
  map.set(key, value);
  while (map.size > max) map.delete(map.keys().next().value!);
}

/** The digest of one take's analysis — from this tab's memory when its file was opened before. */
async function digestOfTake(store: LibraryStore, take: TakeDoc, version: number): Promise<TakeDigest | NoAnalysis> {
  const file = refOf(take.analysis?.file)?.file;
  const known = file === undefined || take.analysis?.v !== version ? undefined : digests.get(file);
  if (known !== undefined) return known;
  const got = await loadAnalysis(store, take, version);
  if (got.state !== 'ok') return got.reason;
  const digest = digestOf(got.analysis);
  if (file !== undefined) keep(digests, file, digest, KEEP_DIGESTS);
  return digest;
}

/**
 * THE BRIEF OF A STUDIO'S STORE: its plan (`briefPlan`), the analyses of the takes that count and the scores of its sessions,
 * opened four at a time. Works on any `LibraryStore` (in Node on a memory store, `scripts/cantorium/aibrief.mjs`).
 */
export async function loadStudioBrief(store: LibraryStore, options: BriefOptions = {}, version: number = ANALYSIS_VERSION): Promise<StudioBrief> {
  const plan = briefPlan(studioIndex(store), options);
  const takes = new Map<string, TakeDigest | NoAnalysis>();
  const found = new Map<string, Score | 'unreadable'>();
  const jobs: (() => Promise<void>)[] = [
    ...plan.takes.map((take) => async () => {
      takes.set(take.id, await digestOfTake(store, take.doc, version).catch((): NoAnalysis => 'unreadable'));
    }),
    ...plan.sessions.flatMap(({ session }) => {
      const ref = refOf(session.doc.score?.file);
      if (ref === null || session.doc.score === undefined) return [];
      const name = session.doc.score.fileName;
      return [async () => {
        const known = scores.get(ref.file);
        if (known !== undefined) { found.set(session.id, known); return; }
        try {
          const blob = await loadScoreFile(store, session.doc.score);
          if (blob === null) { found.set(session.id, 'unreadable'); return; }
          const score = await readScoreFile(new Uint8Array(await blob.arrayBuffer()), name);
          keep(scores, ref.file, score, KEEP_SCORES);
          found.set(session.id, score);
        } catch {
          found.set(session.id, 'unreadable');
        }
      }];
    })
  ];
  const worker = async (): Promise<void> => { for (let job = jobs.shift(); job !== undefined; job = jobs.shift()) await job(); };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return studioBrief(plan, { analysis: version, takes, scores: found });
}

/**
 * THE AI SNAPSHOT OF A STUDIO (part `studio`): the studio named by the link, opened with this account's keys and synced, its
 * brief, as the document `aiAccess.ts` seals and uploads. A studio this account does not list is refused.
 */
export async function studioSnapshot(ring: Ring, libraryId: string, madeAt: string): Promise<StudioSnapshotDoc> {
  const find = () => studioRows().find((r) => r.libraryId.toLowerCase() === libraryId.toLowerCase());
  let row = find();
  if (row === undefined) { await loadLibraries(); row = find(); }
  if (row === undefined) throw new Error(t('aiAccess.snap.notInAccess'));
  const [opened] = await openLibraries(ring, [row]);
  const store = studioStore(ring, row);
  /* Twice: a sync that was already running may have begun before the state the service just named (as `aiAccess.ts` does). */
  await store.sync();
  await store.sync();
  return studioSnapshotDoc(row.libraryId, opened?.name ?? '', madeAt, await loadStudioBrief(store));
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  digests.clear(); scores.clear();
});
