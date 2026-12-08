/**
 * 2026-12-08 — DIE SKRYPTORIA, DIE MIT EINER BAZA WIEDZY VERBUNDEN SIND, von der Baza her (ein Import in Wiedza): jedes
 * lesbare Skryptorium — die erklärten Quellen der Baza und jedes andere, das dieser Leser öffnen kann (wie „W dziele",
 * `cogita/WorkBox.tsx`). Löscht ein Import der Baza Einträge, ändert `worksFollowing` jedes Werk, das auf sie zeigt, im SELBEN
 * Zapis mit (`linkedImport.ts`): Marken und Verweise fallen weg, Links werden zum Wort. Ein Skryptorium, in dem dieser Leser
 * nur liest und das auf einen gelöschten Eintrag zeigt, BLOCKIERT das Löschen.
 */

import type { AlsoSave } from '../../cogita/json';
import type { CogitaLibrary } from '../../cogita/store';
import { t } from '../../core/i18n';
import type { Ring } from '../../core/keys';
import { libraryKindOf, loadLibraries, openLibraries } from '../../library/library';
import { storeOf, type LibraryStore } from '../../library/libraryStore';
import { idSet, scriptoriumFollows, type FollowChange } from './linkedImport';

/** Ein Skryptorium, das die Baza erreichen kann. */
export interface LinkedScriptorium {
  readonly store: LibraryStore;
  readonly name: string;
  readonly writes: boolean;
}

/** Die erreichbaren Skryptoria (geladen). Ohne Konto: nur die Quellen der Baza. */
export async function scriptoriaOf(lib: CogitaLibrary, ring: Ring | null): Promise<LinkedScriptorium[]> {
  const out: LinkedScriptorium[] = lib.sourceList().filter((s) => s.kind === 'writing').map((s) => ({ store: s.store, name: s.name, writes: false }));
  if (ring === null) return out;
  try {
    const rows = await openLibraries(ring, (await loadLibraries()).libraries);
    for (const row of rows) {
      if (libraryKindOf(row) !== 'writing') continue;
      const had = out.findIndex((s) => s.store.libraryId === row.libraryId);
      const store = had >= 0 ? out[had]!.store : storeOf(ring, row);
      if (!store.loaded) await store.sync().catch(() => undefined);
      if (!store.loaded) continue;
      const one = { store, name: row.name, writes: row.writes };
      if (had >= 0) out[had] = one; else out.push(one);
    }
  } catch { /* ohne Liste: nur die Quellen */ }
  return out;
}

/** Was ein Import der Baza in den Werken mitändert — und was ihn verhindert. */
export interface WorksFollowing {
  readonly parts: readonly AlsoSave[];
  readonly lines: readonly string[];
  readonly blocked: readonly string[];
}

/** `gone`: die Einträge, die der Import der Baza löscht. */
export function worksFollowing(scriptoria: readonly LinkedScriptorium[], gone: readonly string[]): WorksFollowing {
  const set = idSet(gone);
  const parts: AlsoSave[] = [];
  const lines: string[] = [];
  const blocked: string[] = [];
  if (set.size === 0) return { parts, lines, blocked };
  for (const s of scriptoria) {
    const own = s.store.all().filter((e) => s.store.own(e.id) !== undefined);
    const follow = scriptoriumFollows(own, set);
    blocked.push(...follow.blocked.map((b) => t('workLinked.inScriptorium', { name: s.name, text: b })));
    if (follow.changes.length === 0) continue;
    if (!s.writes) { blocked.push(t('workLinked.readOnly', { name: s.name, count: follow.changes.length })); continue; }
    const changes: readonly FollowChange[] = follow.changes;
    const line = t('workLinked.scriptoriumSaved', { name: s.name, count: changes.length, titles: changes.slice(0, 5).map((c) => c.title).filter(Boolean).join(', ') });
    lines.push(line);
    parts.push({
      store: s.store,
      prepare: (progress) => s.store.prepareSave(changes.map((c) => ({ id: c.id, kind: c.kind, ...(c.key === undefined ? {} : { key: c.key }), data: c.data })), [], progress),
      lines: [line]
    });
  }
  return { parts, lines, blocked };
}
