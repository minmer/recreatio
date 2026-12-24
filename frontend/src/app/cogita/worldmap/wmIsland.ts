/**
 * 2026-11-09 — DIE WELT ALS INSEL (Wunsch des Eigentümers): ein wenig Gelände, damit die Karte wie eine Landschaft wirkt.
 * <code>
 *   Insel    die Vereinigung von Scheiben um jede Säule, das Haus und die Gleise — so folgt die Küste der Gestalt der Welt;
 *            der Strand liegt AUSSEN um das Land (BEACH breiter), ringsum Wasser
 *   Bäume    deterministisch gestreut (derselbe Stand, dieselben Bäume), nur auf festem Land, nie auf einer Säule, ihrem Ring
 *            oder einem Gleis; höchstens MAX_TREES; 2026-12-24 in kleinen Gruppen (Haine, Lichtungen)
 * </code>
 * Rein (ohne Canvas): der Zeichner (`WorldPillars.tsx`) malt es einmal je Stand in den Boden.
 */

/** Eine Scheibe der Insel: Mitte und Halbmesser (Weltkoordinaten). */
type Disc = readonly [number, number, number];
/** Ein Baum: Mitte und Grösse. */
type Tree = readonly [number, number, number];

export interface IslandInput {
  readonly places: readonly { readonly x: number; readonly y: number; readonly r: number }[];
  readonly home: { readonly x: number; readonly y: number; readonly r: number } | null;
  readonly tracks: readonly { readonly points: readonly number[] }[];
  /** 2026-12-18 (the map) — more land as given discs (no clearing around them). Absent without them. */
  readonly land?: readonly { readonly x: number; readonly y: number; readonly r: number }[];
  /**
   * 2026-12-19 (the natural island) — the territories as discs (a hex cell each: centre and circumradius). Not land here: the 3D
   * terrain blurs them strongly and bends them with the island's warp (`m3Terrain.landGridOf`). Absent without territories.
   */
  readonly territory?: readonly { readonly x: number; readonly y: number; readonly r: number }[];
}

interface Island {
  /** Das Land (der Strand: dieselben Scheiben, um BEACH grösser, darunter gemalt). */
  readonly land: readonly Disc[];
  readonly trees: readonly Tree[];
  /** 2026-12-19 — the territory discs as given (empty without them). */
  readonly territory: readonly Disc[];
}

/** Wie weit das Land über eine Säule hinausreicht, wie breit der Strand ist (Einheiten). */
const SHORE = 105;
export const BEACH = 14;
/** Abstand der Bäume von Säulen und Gleisen (Einheiten). */
export const TREE_CLEAR = 20;
export const MAX_TREES = 1800;
const STEP = 36;

const hash = (x: number, y: number, k: number): number => {
  let h = (Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(k, 83492791)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

/** Abstand eines Punktes zu einer Strecke. */
const segDist = (px: number, py: number, ax: number, ay: number, bx: number, by: number): number => {
  const l2 = (bx - ax) ** 2 + (by - ay) ** 2;
  const k = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / l2));
  return Math.hypot(px - (ax + (bx - ax) * k), py - (ay + (by - ay) * k));
};

export function islandOf(input: IslandInput): Island {
  const land: Disc[] = [];
  for (const p of input.places) land.push([p.x, p.y, p.r + SHORE]);
  if (input.home !== null) land.push([input.home.x, input.home.y, input.home.r + SHORE]);
  if (input.land !== undefined) for (const d of input.land) land.push([d.x, d.y, d.r]);
  /* Die Gleise: Scheiben in Abständen entlang (eine Strecke zwischen fernen Säulen bleibt Land). */
  for (const t of input.tracks) {
    const p = t.points;
    for (let i = 2; i < p.length; i += 2) {
      const len = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
      const n = Math.max(1, Math.ceil(len / 40));
      for (let j = 0; j <= n; j += 1) land.push([p[i - 2] + ((p[i] - p[i - 2]) * j) / n, p[i - 1] + ((p[i + 1] - p[i - 1]) * j) / n, 72]);
    }
  }
  const territory: Disc[] = (input.territory ?? []).map((d) => [d.x, d.y, d.r] as const);
  if (land.length === 0) return { land, trees: [], territory };

  /* Ein Raster für die Prüfungen (Land, Säulen, Gleise). */
  const cell = 120;
  /* 2026-12-04 — Zahlen als Schlüssel der Felder (grosse Welten: viele Felder, Zeichenketten kosteten). */
  const cellKey = (gx: number, gy: number) => (gx + 32768) * 65536 + (gy + 32768);
  const key = (x: number, y: number) => cellKey(Math.floor(x / cell), Math.floor(y / cell));
  const put = <T>(grid: Map<number, T[]>, x0: number, y0: number, x1: number, y1: number, v: T) => {
    for (let gx = Math.floor(x0 / cell); gx <= Math.floor(x1 / cell); gx += 1) for (let gy = Math.floor(y0 / cell); gy <= Math.floor(y1 / cell); gy += 1) {
      const k = cellKey(gx, gy); const l = grid.get(k); if (l === undefined) grid.set(k, [v]); else l.push(v);
    }
  };
  const landGrid = new Map<number, Disc[]>();
  for (const d of land) put(landGrid, d[0] - d[2], d[1] - d[2], d[0] + d[2], d[1] + d[2], d);
  const solidGrid = new Map<number, Disc[]>();
  for (const p of input.places) { const r = p.r * 1.25 + 9 + TREE_CLEAR; put(solidGrid, p.x - r, p.y - r, p.x + r, p.y + r, [p.x, p.y, r] as Disc); }
  if (input.home !== null) { const h = input.home; const r = h.r + TREE_CLEAR + 10; put(solidGrid, h.x - r, h.y - r, h.x + r, h.y + r, [h.x, h.y, r] as Disc); }
  const segGrid = new Map<number, (readonly [number, number, number, number])[]>();
  for (const t of input.tracks) {
    const p = t.points;
    for (let i = 2; i < p.length; i += 2) {
      const s = [p[i - 2], p[i - 1], p[i], p[i + 1]] as const;
      put(segGrid, Math.min(s[0], s[2]) - TREE_CLEAR, Math.min(s[1], s[3]) - TREE_CLEAR, Math.max(s[0], s[2]) + TREE_CLEAR, Math.max(s[1], s[3]) + TREE_CLEAR, s);
    }
  }
  /* Festes Land: innerhalb einer Scheibe, mindestens den Strand und etwas vom Rand entfernt. */
  const onLand = (x: number, y: number) => (landGrid.get(key(x, y)) ?? []).some((d) => Math.hypot(x - d[0], y - d[1]) < d[2] - 10);
  const clear = (x: number, y: number) => !(solidGrid.get(key(x, y)) ?? []).some((d) => Math.hypot(x - d[0], y - d[1]) < d[2])
    && !(segGrid.get(key(x, y)) ?? []).some((s) => segDist(x, y, s[0], s[1], s[2], s[3]) < TREE_CLEAR);

  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const d of land) { x0 = Math.min(x0, d[0] - d[2]); y0 = Math.min(y0, d[1] - d[2]); x1 = Math.max(x1, d[0] + d[2]); y1 = Math.max(y1, d[1] + d[2]); }
  /*
    2026-12-04 — auf grossen Welten reichte die Grenze früher nur für die linke Seite (Spalte um Spalte gefüllt, dann Schluss): jetzt
    erst alle möglichen Bäume, dann, wenn es zu viele sind, eine gleichmässige Auswahl (die kleinsten Werte eines eigenen Zufalls je
    Feld) — der Wald liegt über der ganzen Insel, dichter wird er nicht.
  */
  /*
    2026-12-24 (guardians order §6, the mood: "trees in small groups with small differences, not evenly spread") — a cell seeds a small
    GROUP (1–5 trees, mostly 2–4) or nothing: the coarse grove density still makes woods and clearings; inside a group the trees stand
    close (7–17 units from the first), their sizes near the group's own (± 15 %). Every number from the place's hash: the same world,
    the same trees. The limit below keeps or drops a group as a whole (one value per group).
  */
  const all: { readonly t: Tree; readonly k: number }[] = [];
  for (let gx = Math.floor(x0 / STEP); gx <= Math.ceil(x1 / STEP); gx += 1) {
    for (let gy = Math.floor(y0 / STEP); gy <= Math.ceil(y1 / STEP); gy += 1) {
      const grove = hash(Math.floor(gx / 4), Math.floor(gy / 4), 7);
      if (hash(gx, gy, 1) > 0.05 + grove * 0.24) continue;
      const cx = (gx + 0.25 + hash(gx, gy, 2) * 0.5) * STEP, cy = (gy + 0.25 + hash(gx, gy, 3) * 0.5) * STEP;
      const u = hash(gx, gy, 6), n = u < 0.12 ? 1 : u < 0.42 ? 2 : u < 0.76 ? 3 : u < 0.93 ? 4 : 5;
      const s0 = 9.5 + hash(gx, gy, 4) * 4.5, k = hash(gx, gy, 5), turn = hash(gx, gy, 8) * Math.PI * 2;
      const mine: [number, number][] = [];
      for (let i = 0; i < n; i += 1) {
        const r = i === 0 ? 0 : 7 + hash(gx * 7 + i, gy, 9) * 10, a = turn + (i * 2.39996) + hash(gx, gy * 7 + i, 10) * 0.6;
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        if (mine.some(([mx, my]) => Math.hypot(x - mx, y - my) < 7)) continue;
        if (!onLand(x, y) || !clear(x, y)) continue;
        mine.push([x, y]);
        all.push({ t: [x, y, Math.max(8.5, Math.min(15.5, s0 * (0.85 + 0.3 * hash(gx + i, gy - i, 11))))], k });
      }
    }
  }
  if (all.length <= MAX_TREES) return { land, trees: all.map((a) => a.t), territory };
  const cut = all.map((a) => a.k).sort((a, b) => a - b)[MAX_TREES - 1];
  const trees: Tree[] = [];
  for (const a of all) if (a.k <= cut && trees.length < MAX_TREES) trees.push(a.t);
  return { land, trees, territory };
}

/**
 * 2026-12-24 (guardians order §6, the mood) — the discs of the COAST: those whose rim is not wholly inside other discs (12 points tested
 * a hair outside the rim). The shallow shelf of the 2D picture is drawn from them alone (each frame: far fewer arcs than all the land).
 */
export function coastDiscs(land: readonly Disc[]): Disc[] {
  const cell = 160, grid = new Map<string, Disc[]>();
  for (const d of land) for (let gx = Math.floor((d[0] - d[2]) / cell); gx <= Math.floor((d[0] + d[2]) / cell); gx += 1)
    for (let gy = Math.floor((d[1] - d[2]) / cell); gy <= Math.floor((d[1] + d[2]) / cell); gy += 1) { const k = `${gx},${gy}`; const l = grid.get(k); if (l === undefined) grid.set(k, [d]); else l.push(d); }
  return land.filter((d) => {
    for (let i = 0; i < 12; i += 1) {
      const a = (i * Math.PI) / 6, x = d[0] + Math.cos(a) * (d[2] + 2), y = d[1] + Math.sin(a) * (d[2] + 2);
      if (!(grid.get(`${Math.floor(x / cell)},${Math.floor(y / cell)}`) ?? []).some((o) => o !== d && Math.hypot(x - o[0], y - o[1]) < o[2])) return true;
    }
    return false;
  });
}
