/**
 * 2026-11-09 — DIE WELTKARTE FÜR AI (Entscheidung 13; `get_knowledge_setup`, Abschnitt „landscapes"): ein Widok mit
 * `landscape.style: "world"` geht als Weltkarte hinaus, nur zum Ansehen —
 * <code>
 *   places    [x, y, "@ort", "@block" | null] — Bodeneinheiten, die Lage auf der Insel der Karte (`regions/rgIsland.ts`; was jeder sieht,
 *             deterministisch aus der Welt gerechnet, nirgends abgelegt)
 *   home      [x, y] des Starts (null: keine Linie beginnt dort)
 *   regions   (additiv) die Gebiete der Karte: Schlüssel, Name (oder null), das übergeordnete Gebiet, die Türme darin
 *   lines     je Linie (eine Erzählung): ihr Ablauf, Name, die Halte des Stammes, ob sie eine Vertiefung ist, wie viele Zweige
 *   stations  die Umsteigeorte
 * </code>
 * Keine Höhen, kein Stand eines Lernenden. Die Sechseck-Widoki bleiben bei [q, r] (`landscapeExport.ts`).
 * Dazu, was Ansicht und Ausfuhr teilen: welche Arten Orte sind (`placeKindsOf`).
 */

import type { Card } from '../cardBasics';
import { anchorKey, readPath, type QAnchor, type QPath } from './wmPaths';
import { nameIn } from '../json';
import type { CogitaLibrary } from '../store';
import { readView } from '../views';
import { regionsDataOf } from './regions/useRegionsData';
import { readWorld } from './wmGraph';
import { placeKindsOf, worldInputOf } from './wmInput';
import { linesOf } from './wmLines';
import { HOME } from './wmTypes';
import { worldTags } from './wmTags';
import { tagList } from '../tags';

/** Welche Arten Orte sind (`wmInput.ts`; dieselbe Regel für Karte, Ausfuhr und Wiederholungen). */
export { placeKindsOf };

export interface WorldLayoutDoc {
  readonly view: string;
  readonly name: string;
  readonly style: 'world';
  readonly home: readonly [number, number] | null;
  readonly places: readonly (readonly [number, number, string, string | null])[];
  readonly lines: readonly { readonly flow: string; readonly name: string; readonly stops: readonly string[]; readonly deepening: boolean; readonly branches: number }[];
  readonly stations: readonly string[];
  /** Die Gebiete der Karte (additiv): Schlüssel, Name (null: nach dem mittleren Turm benannt), das übergeordnete Gebiet, die Türme darin. */
  readonly regions: readonly { readonly key: string; readonly name: string | null; readonly parent: string | null; readonly towers: readonly string[] }[];
  /**
   * 2026-11-12 (Prompt 25) — DIE WEGWEISER der Wege zu einer Frage: ihr Anker ("home", ein Ort, {"flow", "step"}), die Wege, die
   * dort hängen, und wo die App das Schild hinstellt ([x, y] neben dem Anker; ohne Lage, wo der Anker nicht auf der Karte ist).
   */
  readonly signs: readonly { readonly anchor: string | { readonly flow: string; readonly step: string }; readonly paths: readonly string[]; readonly at: readonly [number, number] | null }[];
}

/** Die Wegweiser: je Anker die Wege (bleibende Namen), mit der Lage, die `at` gibt. */
function signsFor(paths: readonly QPath[], at: (a: QAnchor) => readonly [number, number] | null, ref: (id: string) => string): WorldLayoutDoc['signs'] {
  const by = new Map<string, { anchor: QAnchor; paths: string[] }>();
  for (const p of paths) for (const a of p.anchors) { const k = anchorKey(a); const s = by.get(k) ?? { anchor: a, paths: [] }; s.paths.push(ref(p.id)); by.set(k, s); }
  return [...by.values()].map(({ anchor, paths: list }) => ({
    anchor: anchor.kind === 'home' ? 'home' : anchor.kind === 'place' ? ref(anchor.place) : { flow: ref(anchor.flow), step: anchor.step },
    paths: list, at: at(anchor)
  }));
}

/**
 * 2026-11-22 (Änderungspaket A5) — DIE TAGS DER WELT für MCP (`get_knowledge_setup`, Abschnitt "tags"): je Tag der bleibende Name,
 * der Name, die oberen Tags, die Ebene, wie viele Türme ihn selbst tragen und wie viele unter ihm liegen (über alle Ebenen). Die Türme
 * sind die des ersten Widoku `style: "world"` (sonst die abgeleiteten Orte). Kein Fortschritt — nur Bau. Leer: keine Tags.
 */
export interface TagRowForAi {
  readonly ref: string;
  readonly name: string;
  readonly parents: readonly string[];
  readonly level: number;
  readonly towers: number;
  readonly towersBelow: number;
  /** 2026-12-06 — ein Tag aus einer Quelle der Baza (nicht ihr eigener): der Name dieser Quelle. */
  readonly from?: string;
}

/**
 * 2026-12-06 — NUR DIE TAGS DIESER WELT: die eigenen; ein Tag einer Quelle (die Einstellungen nennen sie) nur, wenn ein Turm dieser
 * Welt unter ihm liegt — dann mit `from` (dem Namen der Quelle). Ein fremder Tag ohne Turm hier gehört zu einer anderen Welt.
 */
export function tagsForAi(lib: CogitaLibrary, cards: readonly Card[]): TagRowForAi[] {
  const name = nameIn(lib);
  const ref = (id: string): string => `@${name(id)}`;
  const view = lib.docs('view').map((d) => readView(d.data)).find((v) => v.mode === 'landscape' && v.landscape?.style === 'world' && v.forClass === undefined);
  const world = readWorld(worldInputOf(lib, cards, { placeKinds: view === undefined ? [] : placeKindsOf(view) }));
  const out: TagRowForAi[] = [];
  for (const row of tagList(worldTags(world))) {
    const own = lib.isOwn(row.id);
    if (!own && row.towersBelow === 0) continue;
    out.push({
      ref: ref(row.id), name: row.name, parents: row.parents.map(ref), level: row.level, towers: row.towers, towersBelow: row.towersBelow,
      ...(own ? {} : { from: lib.origin(row.id)?.name ?? '?' })
    });
  }
  return out;
}

/** Die Weltkarte jedes Widoku `style: "world"` — dieselbe Lage wie in der Ansicht (die Insel, aus der Welt gerechnet). */
export async function worldLayouts(lib: CogitaLibrary, cards: readonly Card[]): Promise<WorldLayoutDoc[]> {
  const name = nameIn(lib);
  const ref = (id: string): string => (id === HOME ? 'home' : `@${name(id)}`);
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const paths = lib.docs('qpath').map((e) => readPath(e.id, e.data));
  const out: WorldLayoutDoc[] = [];
  for (const doc of lib.docs('view')) {
    const view = readView(doc.data);
    if (view.mode !== 'landscape' || view.landscape?.style !== 'world') continue;
    const input = worldInputOf(lib, cards, { placeKinds: placeKindsOf(view) });
    const world = readWorld(input);
    if (world.places.size === 0) continue;
    const lines = linesOf(world, input.flows);
    const island = regionsDataOf(lib, world, lines, cards, paths).island;
    const home = island.home;
    out.push({
      view: `@${name(doc.id)}`, name: view.name, style: 'world',
      home: [r1(home[0]), r1(home[1])],
      places: world.order.map((id) => {
        const p = island.pos.get(id) ?? [0, 0];
        const block = world.places.get(id)!.block;
        return [r1(p[0]), r1(p[1]), ref(id), block === undefined ? null : ref(block)] as const;
      }),
      lines: [...lines.lines.values()].map((l) => ({ flow: `@${name(l.id)}`, name: l.name, stops: l.stops.map(ref), deepening: l.deepening, branches: Math.max(0, l.branches.length - 1) })),
      stations: [...lines.stations.keys()].filter((k) => k !== HOME).map(ref),
      regions: [...island.map.nodes.values()].map((r) => ({ key: r.key, name: r.name, parent: r.parent, towers: r.towers.map(ref) })),
      /* A question path stands on the island as a signboard at its anchor tower; its place is the anchor's. */
      signs: signsFor(paths, () => null, ref).map((sg) => {
        const at = sg.paths.length === 0 ? undefined : island.anchors.get(paths.find((p) => ref(p.id) === sg.paths[0])?.id ?? '');
        return { ...sg, at: at === undefined ? null : [r1(at.x), r1(at.y)] as const };
      })
    });
  }
  return out;
}
