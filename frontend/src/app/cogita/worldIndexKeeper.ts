/**
 * 2026-12-10 — DAS VERZEICHNIS EINER GROSSEN WELT AKTUELL HALTEN (`worldIndex.ts`, COGITA.md §19).
 *
 * Nur ein Schreibender legt es ab, und nur, wenn er die Welt GANZ geladen hat (ein Teil kennt nicht alles). Wann:
 * <code>
 *   nach eigenem Schreiben   45 s nach dem letzten Zapis (wie die Abschrift für AI) — ein Import, viele Änderungen: einmal
 *   beim Öffnen              fehlt es bei einer grossen Welt oder ist es älter als die jüngste Änderung: nach ein paar Sekunden
 * </code>
 * Gebaut wird nur, wenn die Welt gross ist (`wantsIndex`: ≥ 2 Teile, ≥ 400 Türme oder ≥ 5000 Einträge) — oder schon eines hat
 * (dann bleibt es aktuell, auch wenn sie schrumpft). Ein unverändertes wird nicht neu geschrieben.
 */

import { openedLibraryWrites } from '../library/library';
import type { LibraryStore } from '../library/libraryStore';
import { baseWorldViewOf } from './classes/subWorld';
import { CogitaLibrary } from './store';
import { readView } from './views';
import { buildWorldIndex, INDEX_KIND, partsOfTowers, readWorldIndex, wantsIndex, type IndexEntry } from './worldIndex';
import { readWorld } from './worldmap/wmGraph';
import { placeKindsOf, worldInputOf } from './worldmap/wmInput';

const QUIET_MS = 45_000;
const CATCH_UP_MS = 8_000;
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const running = new Set<string>();

/** Die eigenen Einträge, wie das Verzeichnis sie braucht. */
const ownOf = (store: LibraryStore): IndexEntry[] => store.all().map((e) => ({ id: e.id, kind: e.kind, data: e.data, updatedAt: e.updatedAt }));

/** Die jüngste Änderung ausser dem Verzeichnis selbst, und wie viele Einträge. */
function stamp(store: LibraryStore): { newest: string; count: number } {
  let newest = '';
  let count = 0;
  for (const e of store.all()) { if (e.kind === INDEX_KIND) continue; count += 1; if (e.updatedAt > newest) newest = e.updatedAt; }
  return { newest, count };
}

/** Ist das Verzeichnis aktuell (dieselbe jüngste Änderung, dieselbe Zahl)? */
export function indexCurrent(store: LibraryStore): boolean {
  const doc = store.all().find((e) => e.kind === INDEX_KIND);
  const index = doc === undefined ? null : readWorldIndex(doc.data);
  if (index === null) return false;
  const now = stamp(store);
  return index.at === now.newest && index.count === now.count;
}

/**
 * DAS VERZEICHNIS NEU (wenn nötig): die Welt aus der Baza wie die Weltkarte (`worldInputOf` → `readWorld`, Orte nach dem Widok der
 * Weltkarte), dann `buildWorldIndex`. `true`: geschrieben.
 */
export async function rebuildIndex(store: LibraryStore, force = false): Promise<boolean> {
  if (store.partial || !store.loaded || running.has(store.libraryId)) return false;
  running.add(store.libraryId);
  try {
    const lib = new CogitaLibrary(store, true);
    const had = store.all().find((e) => e.kind === INDEX_KIND);
    if (!force && had !== undefined && indexCurrent(store)) return false;
    /* Ohne Verzeichnis: zuerst billig nachsehen, ob die Welt überhaupt gross sein kann (Türme ≤ Einträge), bevor Karten gerechnet werden. */
    if (had === undefined) {
      const all = store.all();
      const parts = new Set(all.flatMap((e) => (typeof e.data._part === 'string' && e.data._part !== '' ? [e.data._part] : [])));
      if (!wantsIndex(all.filter((e) => e.kind === 'entity').length, parts.size, all.length)) return false;
    }
    const viewId = baseWorldViewOf(lib);
    const viewDoc = viewId === null ? undefined : lib.docs('view').find((d) => d.id === viewId);
    const placeKinds = viewDoc === undefined ? [] : placeKindsOf(readView(viewDoc.data));
    const { cards } = await lib.cards('learn');
    const input = worldInputOf(lib, cards, { placeKinds });
    const world = readWorld(input);
    const own = ownOf(store);
    const parts = partsOfTowers({ own, world });
    if (had === undefined && !wantsIndex(world.places.size, parts.size, own.length)) return false;
    /* Inzwischen nur noch ein Teil geladen (jemand wählte Teile): nichts schreiben. */
    if (store.partial) return false;
    await lib.saveDoc(INDEX_KIND, buildWorldIndex({ own, world }), had?.id);
    return true;
  } finally {
    running.delete(store.libraryId);
  }
}

/** Nach eigenem Schreiben: wenn Ruhe ist. */
export function indexWritten(store: LibraryStore): void {
  if (!openedLibraryWrites(store.libraryId) || store.partial) return;
  const was = timers.get(store.libraryId);
  if (was !== undefined) clearTimeout(was);
  timers.set(store.libraryId, setTimeout(() => {
    timers.delete(store.libraryId);
    void rebuildIndex(store).catch(() => undefined);
  }, QUIET_MS));
}

/** Beim ersten ganzen Öffnen durch einen Schreibenden: fehlt es (bei einer grossen Welt) oder ist es alt — neu. */
export function indexCatchUp(store: LibraryStore): void {
  if (!openedLibraryWrites(store.libraryId) || store.partial || timers.has(store.libraryId)) return;
  timers.set(store.libraryId, setTimeout(() => {
    timers.delete(store.libraryId);
    void rebuildIndex(store).catch(() => undefined);
  }, CATCH_UP_MS));
}
