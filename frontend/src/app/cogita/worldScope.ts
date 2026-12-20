/**
 * 2026-12-10 — EINE WELT IN TEILEN LADEN (COGITA.md §19): aus dem versiegelten Verzeichnis (`worldIndex.ts`) die Kennungen einer
 * Wahl — Teile (vom Lernenden gewählt) oder die Teilwelt einer Klasse — und den Speicher darauf beschränken (`LibraryStore.setScope`).
 *
 * <code>
 *   1  nur das Verzeichnis und die Widoki holen (`kinds=worldindex,view`; ein älterer Dienst schickt alles — dann ist es das Ganze)
 *   2  wählen: die Klasse eines Schülers (ihr Widok mit `forClass`), sonst die gemerkten Teile, sonst fragen (`WorldParts.tsx`)
 *   3  der Speicher lädt: was alle brauchen, die Türme der Wahl mit allem, was zu ihnen gehört, und die Türme, die sie voraussetzen
 * </code>
 * Ein Teil ist nur zum Lesen (Schreiben, Löschen und Importe brauchen das Ganze). Die Teilwelt einer Klasse bleibt, was sie war: eine
 * Ordnung dessen, was die Klasse sieht und lädt — kein Schutz (wer die Baza liest, kann sie ganz öffnen).
 */

import type { Entry, LibraryStore, StoreScope } from '../library/libraryStore';
import { classOfBase } from './classes/classes';
import { readView } from './views';
import { classTowers, INDEX_KIND, partTowers, readWorldIndex, scopeFor, type WorldIndex } from './worldIndex';

/** Was ein geladener Teil über sich sagt (`LibraryStore.scopeInfo`). Kennungen klein geschrieben. */
export interface ScopeInfo {
  readonly via: 'parts' | 'class';
  /** Die gewählten Teile (bei einer Klasse: die Teile ihrer Türme). */
  readonly parts: readonly string[];
  readonly inside: ReadonlySet<string>;
  readonly outside: ReadonlySet<string>;
  /** Je Turm des Verzeichnisses sein Teil. */
  readonly partOf: ReadonlyMap<string, string>;
  /** Alle Teile der Welt mit der Zahl ihrer Türme. */
  readonly allParts: readonly { readonly key: string; readonly towers: number }[];
  /** Wie viele Einträge geladen werden — und wie viele die Welt hat. */
  readonly loading: number;
  readonly total: number;
}

/** Was geladen ist, wenn nur ein Teil geladen ist — `null`: das Ganze. */
export const scopeOf = (lib: { readonly store: LibraryStore }): ScopeInfo | null => (lib.store.scopeInfo as ScopeInfo | null) ?? null;

/** Was beim Öffnen zuerst kommt: das Verzeichnis und die Widoki. */
export interface IndexPeek {
  readonly index: WorldIndex | null;
  readonly views: readonly Entry[];
  /** Der Dienst kannte `kinds` nicht: der Speicher ist schon ganz geladen. */
  readonly full: boolean;
}

const peeked = (entries: readonly Entry[], full: boolean): IndexPeek => {
  const doc = entries.find((e) => e.kind === INDEX_KIND);
  return { index: doc === undefined ? null : readWorldIndex(doc.data), views: entries.filter((e) => e.kind === 'view'), full };
};

export async function peekIndex(store: LibraryStore): Promise<IndexPeek> {
  const { entries, full } = await store.peek([INDEX_KIND, 'view']);
  return peeked(entries, full);
}

/** 2026-12-20 — dasselbe, wie dieses Gerät es vom letzten Mal hat; `null`: noch nie geholt. */
export async function keptIndex(store: LibraryStore): Promise<IndexPeek | null> {
  const entries = await store.peekKept([INDEX_KIND, 'view']);
  return entries === null ? null : peeked(entries, false);
}

function scopeWith(index: WorldIndex, inside: ReadonlySet<string>, via: ScopeInfo['via'], parts: readonly string[], key: string): StoreScope {
  const s = scopeFor(index, inside);
  const partOf = new Map([...index.towers].map(([id, t]) => [id, t.part] as const));
  const info: ScopeInfo = { via, parts, inside: s.inside, outside: s.outside, partOf, allParts: index.parts, loading: s.ids.size, total: index.count };
  return { key: `${key}|${index.at}|${index.count}`, ids: s.ids, known: index.known, since: index.at, info };
}

/** Die Wahl aus Teilen (Schlüssel der Teile, "" ohne Teil). */
export function partsScope(index: WorldIndex, parts: readonly string[]): StoreScope {
  const chosen = [...new Set(parts)].filter((p) => index.parts.some((x) => x.key === p)).sort();
  return scopeWith(index, partTowers(index, chosen), 'parts', chosen, `parts:${chosen.join('\u0001')}`);
}

/** Der Widok der Teilwelt einer Klasse (`forClass`) unter den geholten Widoki. */
export function classViewIn(views: readonly Entry[], areaId: string): Entry | undefined {
  const want = areaId.toLowerCase();
  return views.find((v) => typeof v.data.forClass === 'string' && v.data.forClass.toLowerCase() === want);
}

/**
 * Die Wahl einer Klasse: ihre Teilwelt (`landscape.only`) aus dem Verzeichnis — `null`: keine Teilwelt (die ganze Welt): dann lädt
 * man wie ohne Klasse. Eine Teilwelt ohne Turm (die Lehrerin hat noch nichts gewählt) lädt nur, was alle brauchen.
 */
export function classScope(index: WorldIndex, views: readonly Entry[], areaId: string): StoreScope | null {
  const doc = classViewIn(views, areaId);
  if (doc === undefined) return null;
  const towers = classTowers(index, readView(doc.data).landscape?.only ?? null);
  if (towers === null) return null;
  const parts = [...new Set([...towers].map((id) => index.towers.get(id)?.part ?? ''))].sort();
  return scopeWith(index, towers, 'class', parts, `class:${areaId.toLowerCase()}:${doc.version}`);
}

/**
 * 2026-12-10 — DIE KLASSENSEITE (`pageBase.ts`): vor dem ersten Abgleich das Verzeichnis und die Widoki holen und, hat die Klasse eine
 * Teilwelt, nur sie laden. Ändert die Lehrerin die Teilwelt, lädt `followClass` neu.
 */
export function classPlan(areaId: string): { readonly key: string; readonly apply: (store: LibraryStore) => Promise<void> } {
  return {
    key: `class:${areaId.toLowerCase()}`,
    apply: async (store) => {
      /* 2026-12-20 — zuerst, was dieses Gerät davon hat; eine andere Teilwelt seither merkt der Abgleich (`followClass`). */
      const peek = await keptIndex(store).catch(() => null) ?? await peekIndex(store).catch(() => null);
      if (peek === null || peek.full || peek.index === null) return;
      const scope = classScope(peek.index, peek.views, areaId);
      if (scope !== null) store.setScope(scope);
    }
  };
}

/** Nach einem Abgleich der Klassenseite: hat sich die Teilwelt (ihr Widok) oder das Verzeichnis geändert, gilt die neue Wahl. `true`: neu. */
export function followClass(store: LibraryStore, areaId: string): boolean {
  if (!store.partial || (store.scopeInfo as ScopeInfo | null)?.via !== 'class') return false;
  const doc = store.all().find((e) => e.kind === INDEX_KIND);
  const index = doc === undefined ? null : readWorldIndex(doc.data);
  if (index === null) return false;
  const next = classScope(index, store.all().filter((e) => e.kind === 'view'), areaId);
  if (next?.key === store.scopeKey) return false;
  store.setScope(next);
  return true;
}

/**
 * 2026-12-20 — DIE WAHL AUS DEM, WAS DIESES GERÄT HAT (das Verzeichnis und die Klasse vom letzten Mal, die gemerkten Teile; liegt die
 * ganze Welt hier, braucht es keine Wahl). `null`: es weiss zu wenig — der Dienst sagt es. Vom Tor der Nauka (`WorldParts.tsx`) und
 * von der Welt auf dem Gerät (`worldOffline.ts`).
 */
export async function scopeHere(store: LibraryStore, libraryId: string, writes: boolean): Promise<{ readonly index: WorldIndex | null; readonly scope: StoreScope | null } | null> {
  const choice = keptParts(libraryId);
  const [peek, whole] = await Promise.all([keptIndex(store).catch(() => null), store.hasCopy()]);
  const index = peek?.index ?? null;
  if (!writes && peek !== null && index !== null) {
    const area = await classOfBase(libraryId, 'kept');
    const scope = area === null ? null : classScope(index, peek.views, area);
    if (scope !== null) return { index, scope };
  }
  if (choice !== null && choice !== 'all') {
    const parts = index === null ? null : validKept(index, choice);
    return index === null || parts === null || parts === 'all' ? null : { index, scope: partsScope(index, parts) };
  }
  return whole || (peek !== null && index === null) ? { index, scope: null } : null;
}

/* -- Gemerkt je Gerät und Baza ------------------------------------------------------------------------------------------------- */

const memoKey = (libraryId: string) => `cg-world-parts:${libraryId.toLowerCase()}`;

/** Was dieses Gerät für diese Baza gewählt hat: Teile, 'all' (das Ganze) oder nichts. */
export function keptParts(libraryId: string): readonly string[] | 'all' | null {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(memoKey(libraryId));
    if (raw === null) return null;
    const v = JSON.parse(raw) as unknown;
    if (v === 'all') return 'all';
    return Array.isArray(v) && v.every((x) => typeof x === 'string') && v.length > 0 ? v : null;
  } catch {
    return null;
  }
}

export function keepParts(libraryId: string, parts: readonly string[] | 'all' | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (parts === null) localStorage.removeItem(memoKey(libraryId));
    else localStorage.setItem(memoKey(libraryId), JSON.stringify(parts));
  } catch {
    /* Ohne Ablage: beim nächsten Mal wird wieder gefragt. */
  }
}

/** Die gemerkten Teile, die es im Verzeichnis noch gibt — `null`: keine (mehr). */
export function validKept(index: WorldIndex, kept: readonly string[] | 'all' | null): readonly string[] | 'all' | null {
  if (kept === null || kept === 'all') return kept;
  const ok = kept.filter((k) => index.parts.some((p) => p.key === k));
  return ok.length === 0 ? null : ok;
}

/** Je gewähltem Teil: welche anderen Teile seine Türme voraussetzen (Türme ausserhalb, nach Teilen gezählt). */
export function partNeeds(index: WorldIndex, part: string): Map<string, number> {
  const s = scopeFor(index, partTowers(index, [part]));
  const out = new Map<string, number>();
  for (const id of s.outside) { const p = index.towers.get(id)?.part ?? ''; out.set(p, (out.get(p) ?? 0) + 1); }
  return out;
}

/* -- Die Wahl neu treffen (aus dem Menü der Karte) ---------------------------------------------------------------------------- */

/** Ein Fenster-Ereignis: „frag noch einmal, welche Teile" — die Nauka der Baza (`WorldParts.tsx`) hört darauf. */
export const PARTS_PICK = 'cg-world-parts-pick';

export function askParts(libraryId: string): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(PARTS_PICK, { detail: libraryId.toLowerCase() }));
}
