/**
 * 2026-12-21 — A PASSAGE OUT OF THE LIBRARY, without anything to look at: for a reading question (`PassageLines.tsx`), for the texts of a
 * text lab (`readTexts.ts`) — and so for the snapshot of an AI access, which the core of the Library loads. No component may be imported here.
 */

import type { Lookup } from '../../library/libraryKinds';
import { loadedStores } from '../../library/libraryStore';
import { parsePlace } from '../../library/locations';
import { openPart, placeFor } from '../../library/sourceFind';
import { findBlocks, labelBlocks, placeOptions, readPart, type SourceBlock } from '../../library/sourceText';
import { looksLikeLabel } from '../../library/textLabels';
import type { PassageRef } from './readingSpec';

const refMatches = (data: Record<string, unknown>, name: string): boolean => {
  const want = name.replace(/^@/, '').toLowerCase();
  const own = typeof data._ref === 'string' && data._ref.toLowerCase() === want;
  return own || (Array.isArray(data._refs) && data._refs.some((r) => typeof r === 'string' && r.toLowerCase() === want));
};

/** Das Werk einer Stelle: eine Kennung, ein Schlüssel, oder ein bleibender Name — gesucht in der Baza, ihren Quellen, den offenen Bibliotheken. */
function resolveWork(look: Lookup | undefined, raw: string): string {
  if (look?.get(raw) !== undefined) return raw;
  const byKey = look?.byKey(raw) ?? look?.byKey(raw.replace(/^@/, ''));
  if (byKey !== undefined) return byKey.id;
  for (const store of loadedStores()) if (store.own(raw) !== undefined) return raw;
  if (raw.startsWith('@')) {
    const hit = look?.readable?.().find((e) => refMatches(e.data as Record<string, unknown>, raw))
      ?? loadedStores().flatMap((s) => s.all()).find((e) => refMatches(e.data as Record<string, unknown>, raw));
    if (hit !== undefined) return hit.id;
  }
  return raw;
}

/** 2026-12-21 — THE BLOCKS OF A PASSAGE out of the Library (`hit`: which of the part's blocks) — `null`: not there, not readable. */
export async function loadPassage(look: Lookup | undefined, passage: PassageRef): Promise<{ readonly blocks: readonly SourceBlock[]; readonly hit: readonly number[]; readonly workId: string; readonly words: unknown } | null> {
  const link = placeFor(look, resolveWork(look, passage.work), passage.locator);
  if (link === null || link.status !== 'found' || link.part === undefined || link.text === undefined) return null;
  const entry = await openPart(look, link.part.id);
  if (entry === null) return null;
  const blocks = readPart(entry.data).blocks;
  const manifest = link.text.manifest;
  const byLabel = link.locator !== '' && looksLikeLabel(link.locator) ? labelBlocks(blocks, link.locator) : [];
  const byPlace = link.locator === '' || byLabel.length > 0 ? [] : findBlocks(blocks, parsePlace(link.locator, manifest.scheme, placeOptions(manifest.edition)), manifest.scheme, manifest.edition);
  return { blocks, hit: link.locator === '' ? blocks.map((_, i) => i) : byLabel.length > 0 ? byLabel : byPlace, workId: link.workId, words: (entry.data as { words?: unknown }).words };
}
