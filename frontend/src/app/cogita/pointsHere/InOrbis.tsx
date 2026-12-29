/**
 * 2026-12-29 — "THIS TOWER ALSO STANDS IN ORBIS" in the panel of a tower on the map. The line itself belongs to Orbis (`orbis/ui/transfer/`),
 * which hands it in once a world of Orbis came out of this base; without one, or with Orbis switched off, nothing of it is even loaded.
 * (Handed in and not imported for the reason in `textsHereSource.ts`: the import check of the service reaches the map.)
 */

import { forgetOnLeaving } from '../../core/leaving';
import { useSyncExternalStore, type ComponentType } from 'react';

export type InOrbisLine = ComponentType<{ readonly id: string }>;

const lines = new Map<string, InOrbisLine>();
const listeners = new Set<() => void>();
const subscribe = (changed: () => void): (() => void) => { listeners.add(changed); return () => { listeners.delete(changed); }; };

/** The line for the towers of this base; the answer takes it away again. */
export function provideInOrbis(libraryId: string, line: InOrbisLine): () => void {
  const at = libraryId.toLowerCase();
  const say = (): void => { for (const one of [...listeners]) one(); };
  lines.set(at, line);
  say();
  return () => { if (lines.get(at) === line) { lines.delete(at); say(); } };
}

export function InOrbis({ libraryId, id }: { readonly libraryId: string; readonly id: string }) {
  const Line = useSyncExternalStore(subscribe, () => lines.get(libraryId.toLowerCase()) ?? null, () => null);
  return Line === null ? null : <Line id={id} />;
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  lines.clear();
});
