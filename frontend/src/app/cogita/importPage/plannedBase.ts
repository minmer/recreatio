/**
 * 2026-12-26 — THE WORLD AS IT WILL BE (documentation/COGITA-ORDER.md, C4): a copy of the base in memory with the accepted changes of the
 * import in it, so that the checks of a world (`worldChecks.ts`) can look at it BEFORE anything is written — and what differs between the
 * checks of today and those of the copy.
 *
 * <code>
 *   plannedBase(lib, session, decisions)   the copy, through the same `applyImport` as the real one
 *   checkWorld(lib, media, me)             the findings of a base; with `me` also those of what it needs in other worlds
 *   compareFindings(before, after)         worse (only after) · better (only before) · same
 * </code>
 *
 * NOTHING LEAVES: the copy is a `MemoryStore` beside the tab (`aside`): it seals nothing, sends nothing, and tells no other store that it
 * changed — the library of the base keeps its revision, the network stays silent (checked: `scripts/app-import-page-check.mjs`).
 */

import type { Me } from '../../core/me';
import { applyImport, ImportBlocked } from '../json';
import type { Decisions, ImportSession } from '../importReview';
import type { LayerMedia } from '../layers/layerChecks';
import { MemoryStore } from '../memoryBase';
import { CogitaLibrary } from '../store';
import { worldChecks, type WorldFinding } from '../worldChecks';
import { outerFound } from '../worlds/outerFound';

/** Throws `ImportBlocked` where the import itself would: a base that cannot come about has no checks. */
export async function plannedBase(lib: CogitaLibrary, session: ImportSession, decisions: Decisions | null, media?: LayerMedia): Promise<CogitaLibrary> {
  const decided = session.decide(decisions);
  if ('error' in decided) throw new Error(decided.error);
  if (decided.blocked.length > 0) throw new ImportBlocked(decided.blocked);
  const store = new MemoryStore(lib.libraryId, lib.areaId, true);
  store.adopt(lib.store.all().filter((e) => lib.store.own(e.id) !== undefined));
  const planned = new CogitaLibrary(store, true);
  planned.python = lib.python;
  /* The sources are only read: the same ones, as they are open. */
  planned.setSources(lib.sourceList());
  await applyImport(planned, decided.plan, () => undefined, [], media);
  return planned;
}

/** Lets the browser draw and hear a tap between two heavy steps. */
export const breathe = (): Promise<void> => new Promise((done) => { setTimeout(done, 0); });

/** The findings of one base (with every medium of `media` taken as said there). With `me`: also what is wrong between it and other worlds (these are read). */
export async function checkWorld(lib: CogitaLibrary, media?: LayerMedia, me?: Pick<Me, 'ring'> | null): Promise<readonly WorldFinding[]> {
  const { cards } = await lib.cards();
  await breathe();
  const { findings } = worldChecks(lib, { cards, ...(media === undefined ? {} : { media }) });
  if (me === undefined) return findings;
  await breathe();
  return [...findings, ...(await outerFound(lib, cards, me).catch(() => []))];
}

export interface FindingChange {
  /** Only after the import: this file brings it. */
  readonly worse: WorldFinding[];
  /** Only before: this file repairs it. */
  readonly better: WorldFinding[];
  /** There before and still there. */
  readonly same: WorldFinding[];
}

/** What makes two findings the same one: the check, its weight and the place. Where a check names no place, its words are the place. */
const placeOf = (f: WorldFinding): string => {
  const at = [f.entity?.id ?? '', f.tower?.id ?? '', f.path?.id ?? '', f.step ?? ''].join('|');
  return `${f.weight}|${f.code}|${at === '|||' ? f.message : at}`;
};

export function compareFindings(before: readonly WorldFinding[], after: readonly WorldFinding[]): FindingChange {
  const had = new Map<string, WorldFinding[]>();
  for (const f of before) { const k = placeOf(f), list = had.get(k); if (list === undefined) had.set(k, [f]); else list.push(f); }
  const worse: WorldFinding[] = [];
  const same: WorldFinding[] = [];
  /* Several of one check at one place: first those with the same words, then one for one. */
  const rest: WorldFinding[] = [];
  const take = (f: WorldFinding, exact: boolean): boolean => {
    const list = had.get(placeOf(f));
    const i = list === undefined ? -1 : exact ? list.findIndex((x) => x.message === f.message) : list.length - 1;
    if (list === undefined || i < 0) return false;
    list.splice(i, 1);
    same.push(f);
    return true;
  };
  for (const f of after) if (!take(f, true)) rest.push(f);
  for (const f of rest) if (!take(f, false)) worse.push(f);
  return { worse, better: [...had.values()].flat(), same };
}

/** How long the page waits after a decision before it checks again; a base whose checks take long is given that much more quiet. */
export const CHECK_AGAIN_MS = 600;
export const checkWait = (lastRunMs: number): number => CHECK_AGAIN_MS + (lastRunMs <= 500 ? 0 : Math.min(4000, Math.round(lastRunMs)));
/** A run longer than this holds up the taps of somebody who is still deciding: then the checks run again only when nothing is open. */
export const CHECK_SLOW_MS = 1500;
export const checkHolds = (lastRunMs: number, open: number): boolean => lastRunMs > CHECK_SLOW_MS && open > 0;
