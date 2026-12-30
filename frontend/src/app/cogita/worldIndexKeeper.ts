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
 *
 * 2026-12-26 — MIT IHM DIE HÖHENKARTE (`worlds/heightMap.ts`, documentation/COGITA-WORLDS.md): dieselben Zeiten und Bedingungen, für jede
 * Welt, die andere nennen können (sie hat einen Namen, eine Gruppe oder ein Verzeichnis). Was neu ist, geht in EINEM Zapis hinaus; in den
 * Ständen beider zählt keines der beiden mit (`worldIndex.ts` COMPUTED_KINDS). Die Quellen der Baza werden dafür geöffnet (Arten und Vorlagen
 * liegen vielleicht dort); fehlt eine Baza unter ihnen, entsteht keine Höhenkarte — ihr fehlten Türme.
 */

import { newId } from '../core/ids';
import { withoutAsking } from '../core/session';
import { openedLibraryWrites } from '../library/library';
import type { Entry, LibraryStore } from '../library/libraryStore';
import { accountSources, drawnFrom, loadSources } from './sources';
import { CogitaLibrary, type BatchItem } from './store';
import { buildWorldIndex, INDEX_KIND, partsOfTowers, readWorldIndex, stampOf, wantsIndex, type IndexEntry } from './worldIndex';
import { baseWorldOf, heightMapOf } from './worlds/heightMap';
import { readHeightMap } from './worlds/heightRead';
import { HEIGHT_KIND, type HeightMap } from './worlds/types';

const QUIET_MS = 45_000;
const CATCH_UP_MS = 8_000;
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const running = new Set<string>();

/** Die eigenen Einträge, wie das Verzeichnis sie braucht. */
const ownOf = (store: LibraryStore): IndexEntry[] => store.all().map((e) => ({ id: e.id, kind: e.kind, data: e.data, updatedAt: e.updatedAt }));

/** Ist das Verzeichnis aktuell (dieselbe jüngste Änderung, dieselbe Zahl)? */
export function indexCurrent(store: LibraryStore): boolean {
  const doc = store.all().find((e) => e.kind === INDEX_KIND);
  const index = doc === undefined ? null : readWorldIndex(doc.data);
  if (index === null) return false;
  const now = stampOf(store.all());
  return index.at === now.at && index.count === now.count;
}

/** 2026-12-26 — die Höhenkarte einer Baza unter diesen Einträgen: die jüngste lesbare (eine alte Fassung zählt nicht und bleibt liegen). */
export function heightDocOf<E extends Pick<Entry, 'id' | 'kind' | 'data' | 'updatedAt'>>(entries: Iterable<E>): { readonly doc: E; readonly map: HeightMap } | null {
  let best: { doc: E; map: HeightMap } | null = null;
  for (const doc of entries) {
    if (doc.kind !== HEIGHT_KIND || (best !== null && doc.updatedAt <= best.doc.updatedAt)) continue;
    const map = readHeightMap(doc.data);
    if (map !== null) best = { doc, map };
  }
  return best;
}

/** Ist sie aktuell? */
export function heightCurrent(store: LibraryStore): boolean {
  const had = heightDocOf(store.all());
  const now = stampOf(store.all());
  return had !== null && had.map.at === now.at && had.map.count === now.count;
}

/** Können andere Welten diese nennen, nennt sie andere (was sie dort beweist), oder steht sie in einer Gruppe? Dann braucht sie eine Höhenkarte. */
const wantsHeight = (lib: CogitaLibrary): boolean => lib.settings().handle !== undefined || lib.settings().worlds.length > 0 || lib.settings().groups !== undefined;

/**
 * DAS VERZEICHNIS UND DIE HÖHENKARTE NEU (was davon nötig ist): die Welt aus der Baza wie die Weltkarte (`worldInputOf` → `readWorld`,
 * Orte nach dem Widok der Weltkarte), dann `buildWorldIndex` und `buildHeightMap`. `true`: geschrieben.
 */
export async function rebuildIndex(store: LibraryStore, force = false): Promise<boolean> {
  if (store.partial || !store.loaded || running.has(store.libraryId)) return false;
  running.add(store.libraryId);
  try {
    const lib = new CogitaLibrary(store, true);
    const all = store.all();
    const had = all.find((e) => e.kind === INDEX_KIND);
    const hadHeight = heightDocOf(all);
    /* Ohne Verzeichnis: zuerst billig nachsehen, ob die Welt überhaupt gross sein kann (Türme ≤ Einträge), bevor Karten gerechnet werden. */
    const parts = new Set(all.flatMap((e) => (typeof e.data._part === 'string' && e.data._part !== '' ? [e.data._part] : [])));
    const mayIndex = had !== undefined || wantsIndex(all.filter((e) => e.kind === 'entity').length, parts.size, all.length);
    let index = mayIndex && (force || had === undefined || !indexCurrent(store));
    let height = (had !== undefined || hadHeight !== null || mayIndex || wantsHeight(lib)) && (force || !heightCurrent(store));
    if (!index && !height) return false;
    const draws = drawnFrom(store);
    if (draws.length > 0) {
      const ring = store.account;
      const { loaded, missing } = ring === null ? { loaded: [], missing: draws } : await loadSources(lib, accountSources({ ring }, true));
      lib.setSources(loaded);
      if (missing.some((m) => m.kind === 'knowledge')) height = false;
      if (!index && !height) return false;
    }
    /* Der Stand VOR dem Rechnen: was währenddessen dazukommt, macht das Geschriebene alt, statt darin zu fehlen. */
    const own = ownOf(store);
    const made = await baseWorldOf(lib);
    const { world } = made;
    if (had === undefined && !wantsIndex(world.places.size, partsOfTowers({ own, world }).size, own.length)) {
      index = false;
      if (hadHeight === null && !wantsHeight(lib)) return false;
    }
    const map = height ? await heightMapOf(lib, made) : null;
    /* Inzwischen nur noch ein Teil geladen (jemand wählte Teile): nichts schreiben. */
    if (store.partial) return false;
    const items: BatchItem[] = [];
    if (index) items.push({ sort: 'doc', kind: INDEX_KIND, id: had?.id ?? newId(), data: buildWorldIndex({ own, world }) });
    if (map !== null) items.push({ sort: 'doc', kind: HEIGHT_KIND, id: hadHeight?.doc.id ?? newId(), data: { ...map } });
    if (items.length === 0) return false;
    await withoutAsking(() => lib.saveBatch(items));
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
