/**
 * 2026-12-13 — „WYBÓR NAUKI" OHNE BROWSER (Seitenbaustein `cogita-choose`, `pages/parts/choose.tsx`): welche Kacheln stehen
 * da, in welcher Reihenfolge, was ein Klick öffnet. Gezeichnet wird in `pages/parts/chooseViews.tsx`.
 *
 * <code>
 *   Kacheln     world (Odkrywaj świat) · stories (Opowieści = Odcinki) · worksheets (Karty pracy = Arkusze)
 *   tiles       die Wahl des Besitzers: Reihenfolge und welche — leer: alle drei in dieser Reihenfolge
 *   leer        eine Kachel ohne Inhalt in der Baza (keine Weltkarte, kein Odcinek, kein Arkusz) bleibt für Leser weg
 *   Klick       Kachel → das ganze Fenster: die Welt gleich als Spiel; Opowieści/Karty pracy die Liste — mit genau
 *               einem Eintrag gleich dieser; ein Eintrag (auch aus der Vorschau in der Kachel) gleich er selbst
 * </code>
 */

export const TILES = ['world', 'stories', 'worksheets'] as const;
export type Tile = (typeof TILES)[number];

const isTile = (v: string): v is Tile => (TILES as readonly string[]).includes(v);

/** Die Reihenfolge des Besitzers aus `tiles` ("stories, world"): bekannte, ohne Doppelte; nichts Brauchbares — alle drei. */
export function readTiles(said: string): readonly Tile[] {
  const out: Tile[] = [];
  for (const one of said.split(/[\s,;]+/)) {
    const w = one.trim().toLowerCase();
    if (isTile(w) && !out.includes(w)) out.push(w);
  }
  return out.length === 0 ? TILES : out;
}

/** Was eine Baza für die Kacheln hat. */
export interface TileContent {
  /** Die Weltkarte, die die Kachel öffnet (`null`: keine). */
  readonly world: string | null;
  readonly stories: number;
  readonly worksheets: number;
}

/** Ist dieser Widok eine Weltkarte (wie `isWorldView` in `worldmap/WorldScreen.tsx`, ohne die Karte zu laden)? Keine Teilwelt einer Klasse. */
export const isWorldData = (data: unknown): boolean => {
  if (typeof data !== 'object' || data === null) return false;
  const d = data as { landscape?: { style?: unknown }; forClass?: unknown };
  return d.landscape?.style === 'world' && (typeof d.forClass !== 'string' || d.forClass === '');
};

/** Hat diese Kachel etwas zu zeigen? */
export const tileHas = (tile: Tile, c: TileContent): boolean =>
  tile === 'world' ? c.world !== null : tile === 'stories' ? c.stories > 0 : c.worksheets > 0;

/**
 * Die Kacheln, die ein Leser sieht: in der Reihenfolge des Besitzers, ohne leere. Wer die Seite schreibt (`writes`), sieht
 * auch die leeren — als Hinweis, was der Baza noch fehlt (`empty`).
 */
export function visibleTiles(order: readonly Tile[], c: TileContent, writes = false): readonly { readonly tile: Tile; readonly empty: boolean }[] {
  return order.map((tile) => ({ tile, empty: !tileHas(tile, c) })).filter((x) => writes || !x.empty);
}

/** Was im ganzen Fenster offen ist. `direct`: der Eintrag kam ohne die Liste — „‹" führt dann gleich zur Seite zurück. */
export interface Open {
  readonly tile: Tile;
  readonly item: string | null;
  readonly direct: boolean;
  /** Ein beendeter Odcinek gleich mit seiner Powtórka (aus der Liste, wie im Reiter „Odcinki"). */
  readonly revision?: boolean;
}

/** Ein Klick auf eine Kachel: die Welt; sonst die Liste — oder, ist dort genau ein Eintrag, gleich dieser. */
export function openTile(tile: Tile, items: readonly string[]): Open {
  if (tile !== 'world' && items.length === 1) return { tile, item: items[0]!, direct: true };
  return { tile, item: null, direct: false };
}

/** Ein Klick auf einen Eintrag — aus der Liste im Fenster (`fromList`) oder gleich aus der Kachel auf der Seite. */
export const openItem = (tile: Exclude<Tile, 'world'>, item: string, fromList: boolean): Open => ({ tile, item, direct: !fromList });

/** „‹" eines Eintrags: zur Liste — oder, kam er ohne sie, zur Seite (`null`). */
export const closeItem = (open: Open): Open | null => (open.direct || open.tile === 'world' ? null : { tile: open.tile, item: null, direct: false });

/** Der Stand eines Eintrags für den Lernenden: neu, begonnen, fertig. */
export type Mark = 'new' | 'started' | 'done';
export const markOf = (pos: { readonly done?: boolean } | undefined): Mark => (pos === undefined ? 'new' : pos.done === true ? 'done' : 'started');

/** Wie viele Einträge eine Kachel als Vorschau zeigt — je Höhe des Bausteins (der Streifen keine). */
export const PEEK = { strip: 0, block: 3, tall: 6 } as const;

