/**
 * 2026-12-26 — THE CHECKS OF THE WORLD BEFORE AND AFTER THE IMPORT, beside the page (documentation/COGITA-ORDER.md, C4). They cost
 * seconds in a large base, so: never before the first drawing, never on the way of the button; the base as it is now once per file; after a
 * decision again, when it has been quiet for a moment (`checkWait`) — in a base where a run takes long only when no choice is open any more
 * (`checkHolds`); a run nobody needs any more stops at its next step.
 */

import { useEffect, useRef, useState } from 'react';

import type { ReviewState } from '../ImportReviewPanel';
import type { Me } from '../../core/me';
import type { LayerMedia } from '../layers/layerChecks';
import { readTextsOf, readTextsOfBase } from '../readTexts';
import type { CogitaLibrary } from '../store';
import { probeMedia } from '../WorldChecksPanel';
import type { WorldFinding } from '../worldChecks';
import { breathe, checkHolds, checkWait, checkWorld, compareFindings, plannedBase, type FindingChange } from './plannedBase';

export type WorldAfter =
  /** Nothing to compare: the import as decided does not come about. */
  | { readonly state: 'blocked' }
  | { readonly state: 'running'; readonly change: FindingChange | null }
  /** A large base: the checks run again when every choice is made; until then the findings of the first run stand. */
  | { readonly state: 'waiting'; readonly change: FindingChange | null }
  | { readonly state: 'ready'; readonly change: FindingChange }
  | { readonly state: 'failed'; readonly error: string };

/** `chosen`: the files chosen beside the document (the same object as long as they are the same); `frozen`: the import is running. */
export function useWorldAfter(lib: CogitaLibrary, me: Pick<Me, 'ring'> | null, at: ReviewState | null, chosen: LayerMedia, frozen: boolean): WorldAfter | null {
  const [out, setOut] = useState<WorldAfter | null>(null);
  const today = useRef<{ lib: CogitaLibrary; revision: number; findings: readonly WorldFinding[]; media: LayerMedia | undefined } | null>(null);
  const lastRun = useRef(0);
  const began = useRef<object | null>(null);
  /** The document whose checks were done once. */
  const done = useRef<object | null>(null);
  const blocked = at === null ? false : at.blocked.length > 0 || at.invalid.length > 0;
  /* What decides the planned base: the document, the base, what is accepted and corrected. */
  const session = at?.session ?? null;
  const now = at?.now ?? null;
  const open = at?.take.open ?? 0;

  useEffect(() => {
    if (session === null || now === null || frozen) return undefined;
    if (blocked) { setOut({ state: 'blocked' }); return undefined; }
    let alive = true;
    const first = began.current !== session;
    const holds = done.current === session && checkHolds(lastRun.current, open);
    began.current = session;
    setOut((was) => ({ state: holds ? 'waiting' : 'running', change: first || was === null || !('change' in was) ? null : was.change }));
    if (holds) return undefined;
    const run = async (): Promise<void> => {
      if (today.current === null || today.current.lib !== lib || today.current.revision !== lib.revision) {
        const media = await probeMedia(lib).catch(() => undefined);
        await readTextsOfBase(lib);
        if (!alive) return;
        await breathe();
        const revision = lib.revision;
        const findings = await checkWorld(lib, media, me);
        today.current = { lib, revision, findings, media };
        await breathe();
        if (!alive) return;
      }
      const had = today.current;
      const from = performance.now();
      /* A file that is chosen here counts as there. */
      const media: LayerMedia = { get: (key) => chosen.get(key) ?? had.media?.get(key) };
      const planned = await plannedBase(lib, session, now, media);
      if (!alive) return;
      await readTextsOf(planned.markupLook, planned.entities().filter((e) => e.data.form === 'interactive' && lib.entity(e.id)?.data.drawing !== e.data.drawing).map((e) => e.data.drawing));
      await breathe();
      if (!alive) return;
      const after = await checkWorld(planned, media, me);
      if (!alive) return;
      lastRun.current = performance.now() - from;
      done.current = session;
      setOut({ state: 'ready', change: compareFindings(had.findings, after) });
    };
    const timer = window.setTimeout(() => {
      run().catch((e: unknown) => { if (alive) setOut({ state: 'failed', error: e instanceof Error ? e.message.split('\n')[0]! : String(e) }); });
    }, first ? 60 : checkWait(lastRun.current));
    return () => { alive = false; window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lib, lib.revision, session, now, blocked, frozen, chosen]);
  return at === null ? null : out;
}
