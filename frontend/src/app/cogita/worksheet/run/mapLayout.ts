/**
 * DIE ZEICHNUNG DER AUFGABENKARTE (2026-12-14) — ein geschichtetes Bild (Sugiyama in klein), rein und ohne DOM:
 *   1. nur unmittelbare Abhängigkeiten (transitive Reduktion), je Paar eine Kante, Kreise nicht gezeichnet (die Prüfung meldet sie);
 *   2. Stufe = längster Weg von oben; JEDE Aufgabe ohne Voraussetzung steht oben (Stufe 0): dort beginnt man (L15, 2026-12-14 —
 *      vorher stand sie direkt über ihrer ersten Verwendung, und offene Einstiege lagen unten); eine lange Linie läuft durch Spuren (4.);
 *   3. eine zu breite Stufe bricht in mehrere Reihen um (Telefon);
 *   4. eine Kante über mehrere Reihen läuft durch eine eigene freie Spur zwischen den Karten (Platzhalter je Reihe) — nie hinter einer Karte;
 *   5. Reihenfolge je Reihe nach dem Schwerpunkt der Nachbarn, auf und ab, die mit den wenigsten Kreuzungen bleibt;
 *   6. x: jede Karte zieht zur Mitte ihrer Nachbarn, ohne Überlappung;
 *   7. Anschlüsse: jede Kante hat ihren eigenen Punkt unten an der Quelle und oben am Ziel, nach der Seite der anderen Seite sortiert —
 *      man sieht, welche Linie wohin geht, und die Pfeile treffen sich nicht in einem Punkt.
 */

export interface MapEdgeIn { readonly from: string; readonly to: string }
export interface MapPoint { readonly x: number; readonly y: number }
export interface MapEdgeOut { readonly from: string; readonly to: string; readonly points: readonly MapPoint[] }
export interface MapLayoutOut {
  readonly width: number;
  readonly height: number;
  readonly pos: ReadonlyMap<string, MapPoint>;
  readonly edges: readonly MapEdgeOut[];
  /** Für Prüfungen: die Kreuzungen zwischen benachbarten Reihen. */
  readonly crossings: number;
}
export interface MapLayoutOpts {
  readonly nodeW: number;
  readonly nodeH: number;
  readonly gapX: number;
  readonly gapY: number;
  readonly pad: number;
  readonly rowMax: number;
  /** Breite einer Spur für eine durchlaufende Linie. */
  readonly laneW?: number;
  /**
   * L16 — dicht: jede Reihe für sich mittig gesetzt statt zu ihren Nachbarn gezogen (Schritt 6 entfällt) — die Zeichnung ist dann nur so
   * breit wie ihre breiteste Reihe (Telefon); Spuren bleiben Spuren, Linien biegen nur zwischen den Reihen.
   */
  readonly compact?: boolean;
}

/** Eine Kante a→b fällt weg, wenn b von a auch über einen längeren Weg erreichbar ist. */
export function withoutShortcuts<E extends MapEdgeIn>(edges: E[]): E[] {
  const out = new Map<string, string[]>();
  for (const e of edges) out.set(e.from, [...(out.get(e.from) ?? []), e.to]);
  const reachesAvoiding = (from: string, to: string): boolean => {
    const seen = new Set<string>();
    const stack = (out.get(from) ?? []).filter((n) => n !== to);
    while (stack.length > 0) {
      const n = stack.pop()!;
      if (n === to) return true;
      if (seen.has(n)) continue;
      seen.add(n);
      stack.push(...(out.get(n) ?? []));
    }
    return false;
  };
  return edges.filter((e) => !reachesAvoiding(e.from, e.to));
}

const DUMMY = '~lane:';
const isDummy = (id: string) => id.startsWith(DUMMY);

/** Kreuzungen zwischen zwei benachbarten Reihen (Kanten als Paare von Indizes). */
function crossingsBetween(upper: readonly string[], lower: readonly string[], succ: ReadonlyMap<string, readonly string[]>): number {
  const at = new Map(lower.map((id, i) => [id, i] as const));
  const pairs: [number, number][] = [];
  upper.forEach((u, i) => { for (const v of succ.get(u) ?? []) { const j = at.get(v); if (j !== undefined) pairs.push([i, j]); } });
  let n = 0;
  for (let a = 0; a < pairs.length; a += 1) for (let b = a + 1; b < pairs.length; b += 1) {
    const [i1, j1] = pairs[a]!; const [i2, j2] = pairs[b]!;
    if ((i1 - i2) * (j1 - j2) < 0) n += 1;
  }
  return n;
}

export function layoutMap(ids: readonly string[], edgesIn: readonly MapEdgeIn[], o: MapLayoutOpts): MapLayoutOut {
  const laneW = o.laneW ?? 12;
  const known = new Set(ids);
  const rank = new Map(ids.map((id, i) => [id, i] as const));
  /* 1. Kanten: bekannt, ohne Schleifen, je Paar eine, ohne Abkürzungen; Kreise heraus (Kahn). */
  const uniq = [...new Map(edgesIn.filter((e) => known.has(e.from) && known.has(e.to) && e.from !== e.to).map((e) => [`${e.from}>${e.to}`, { from: e.from, to: e.to }] as const)).values()];
  const indeg = new Map<string, number>(ids.map((id) => [id, 0]));
  for (const e of uniq) indeg.set(e.to, indeg.get(e.to)! + 1);
  const topo: string[] = [];
  const ready = ids.filter((id) => indeg.get(id) === 0);
  const deg = new Map<string, number>(indeg);
  while (ready.length > 0) {
    ready.sort((a, b) => rank.get(a)! - rank.get(b)!);
    const n = ready.shift()!;
    topo.push(n);
    for (const e of uniq) if (e.from === n) { deg.set(e.to, deg.get(e.to)! - 1); if (deg.get(e.to) === 0) ready.push(e.to); }
  }
  for (const id of ids) if (!topo.includes(id)) topo.push(id);
  const order = new Map(topo.map((id, i) => [id, i] as const));
  const edges = withoutShortcuts(uniq.filter((e) => order.get(e.from)! < order.get(e.to)!));
  const preds = new Map<string, string[]>(ids.map((id) => [id, []]));
  const succs = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const e of edges) { preds.get(e.to)!.push(e.from); succs.get(e.from)!.push(e.to); }

  /* 2. Stufen. */
  const level = new Map<string, number>();
  for (const id of topo) level.set(id, Math.max(-1, ...preds.get(id)!.map((p) => level.get(p)!)) + 1);
  /* 3. Reihen: je Stufe, zu breite umgebrochen (in der Reihenfolge der Aufgaben). */
  /* Aufgaben ohne jede Verbindung gehören nicht in die Schichten: sie stehen als ruhiges Raster oben (jederzeit machbar). */
  const linked = ids.filter((id) => preds.get(id)!.length + succs.get(id)!.length > 0);
  const alone = ids.filter((id) => preds.get(id)!.length + succs.get(id)!.length === 0);
  const levels = [...new Set(linked.map((id) => level.get(id)!))].sort((a, b) => a - b);
  const layers: string[][] = [];
  const layerOf = new Map<string, number>();
  for (const l of levels) {
    const all = linked.filter((id) => level.get(id) === l);
    for (let i = 0; i < all.length; i += Math.max(1, o.rowMax)) {
      const row = all.slice(i, i + Math.max(1, o.rowMax));
      row.forEach((id) => layerOf.set(id, layers.length));
      layers.push(row);
    }
  }
  /* 4. Spuren für lange Kanten — Linien zum selben Ziel teilen ab der Reihe, in der sie sich treffen, eine Spur (ein Stamm statt eines Bands). */
  const up = new Map<string, string[]>();
  const down = new Map<string, string[]>();
  const link = (a: string, b: string) => {
    if (!(down.get(a) ?? []).includes(b)) down.set(a, [...(down.get(a) ?? []), b]);
    if (!(up.get(b) ?? []).includes(a)) up.set(b, [...(up.get(b) ?? []), a]);
  };
  const chains = new Map<string, string[]>(); // Kante → Platzhalter
  for (const e of edges) {
    const a = layerOf.get(e.from)!;
    const b = layerOf.get(e.to)!;
    const chain: string[] = [];
    let prev = e.from;
    for (let l = a + 1; l < b; l += 1) {
      const d = `${DUMMY}${e.to}:${l}`;
      if (!layers[l]!.includes(d)) layers[l]!.push(d);
      chain.push(d);
      link(prev, d);
      prev = d;
    }
    link(prev, e.to);
    chains.set(`${e.from}>${e.to}`, chain);
  }

  /* 5. Reihenfolge: Schwerpunkte, auf und ab; die beste merken. */
  const total = (ls: string[][]) => ls.slice(1).reduce((s, row, i) => s + crossingsBetween(ls[i]!, row, down), 0);
  let best = layers.map((r) => [...r]);
  let bestC = total(best);
  const cur = layers.map((r) => [...r]);
  const sortBy = (row: string[], ref: readonly string[], nb: ReadonlyMap<string, readonly string[]>) => {
    const at = new Map(ref.map((id, i) => [id, i] as const));
    const bary = new Map(row.map((id, i) => {
      const xs = (nb.get(id) ?? []).map((n) => at.get(n)).filter((x): x is number => x !== undefined);
      return [id, xs.length === 0 ? i : xs.reduce((s, x) => s + x, 0) / xs.length] as const;
    }));
    const was = new Map(row.map((id, i) => [id, i] as const));
    row.sort((a, b) => bary.get(a)! - bary.get(b)! || was.get(a)! - was.get(b)!);
  };
  for (let it = 0; it < 12 && bestC > 0; it += 1) {
    if (it % 2 === 0) for (let l = 1; l < cur.length; l += 1) sortBy(cur[l]!, cur[l - 1]!, up);
    else for (let l = cur.length - 2; l >= 0; l -= 1) sortBy(cur[l]!, cur[l + 1]!, down);
    const c = total(cur);
    if (c < bestC) { bestC = c; best = cur.map((r) => [...r]); }
  }

  /* 6. x: zur Mitte der Nachbarn ziehen, ohne Überlappung. */
  const w = (id: string) => (isDummy(id) ? laneW : o.nodeW);
  const gap = (a: string, b: string) => (isDummy(a) || isDummy(b) ? o.gapX / 2 : o.gapX);
  const cx = new Map<string, number>();
  const rowWidths = best.map((row) => row.reduce((s, id, i) => s + w(id) + (i > 0 ? gap(row[i - 1]!, id) : 0), 0));
  const widest = Math.max(0, ...rowWidths);
  best.forEach((row, l) => { let x = o.compact === true ? (widest - rowWidths[l]!) / 2 : 0; row.forEach((id, i) => { if (i > 0) x += gap(row[i - 1]!, id); cx.set(id, x + w(id) / 2); x += w(id); }); });
  const place = (row: string[], want: Map<string, number>) => {
    /* links nach rechts: so nah wie möglich am Wunsch, nie überlappend; dann die Reihe als Ganzes auf den mittleren Wunsch schieben */
    const xs: number[] = [];
    row.forEach((id, i) => {
      const min = i === 0 ? -Infinity : xs[i - 1]! + w(row[i - 1]!) / 2 + gap(row[i - 1]!, id) + w(id) / 2;
      xs.push(Math.max(min, want.get(id)!));
    });
    for (let i = row.length - 2; i >= 0; i -= 1) {
      const max = xs[i + 1]! - w(row[i + 1]!) / 2 - gap(row[i]!, row[i + 1]!) - w(row[i]!) / 2;
      xs[i] = Math.min(xs[i]!, Math.max(max, -Infinity));
    }
    const shift = row.reduce((s, id, i) => s + (want.get(id)! - xs[i]!), 0) / Math.max(1, row.length);
    row.forEach((id, i) => cx.set(id, xs[i]! + shift));
  };
  for (let it = 0; it < (o.compact === true ? 0 : 24); it += 1) {
    const downward = it % 2 === 0;
    const seq = downward ? best.map((_, i) => i) : best.map((_, i) => best.length - 1 - i);
    for (const l of seq) {
      const row = best[l]!;
      const want = new Map(row.map((id) => {
        const nb = [...(downward ? up.get(id) ?? [] : down.get(id) ?? []), ...(it > 12 ? (downward ? down.get(id) ?? [] : up.get(id) ?? []) : [])];
        return [id, nb.length === 0 ? cx.get(id)! : nb.reduce((s, n) => s + cx.get(n)!, 0) / nb.length] as const;
      }));
      place(row, want);
    }
  }
  const per = Math.max(1, o.rowMax);
  const gridRows: string[][] = [];
  for (let i = 0; i < alone.length; i += per) gridRows.push(alone.slice(i, i + per));
  const rowW = (n: number) => n * o.nodeW + Math.max(0, n - 1) * o.gapX;
  const left = cx.size === 0 ? 0 : Math.min(...[...cx].map(([id, x]) => x - w(id) / 2));
  const right = cx.size === 0 ? 0 : Math.max(...[...cx].map(([id, x]) => x + w(id) / 2));
  const inner = Math.max(o.nodeW, right - left, ...gridRows.map((r) => rowW(r.length)));
  const width = inner + o.pad * 2;
  const shown = gridRows.length + best.length;
  const height = o.pad * 2 + shown * o.nodeH + Math.max(0, shown - 1) * o.gapY;
  const X = (id: string) => cx.get(id)! - left + o.pad + (inner - (right - left)) / 2;
  const top = (l: number) => o.pad + (gridRows.length + l) * (o.nodeH + o.gapY);
  const pos = new Map<string, MapPoint>();
  gridRows.forEach((row, r) => row.forEach((id, i) => pos.set(id, { x: o.pad + (inner - rowW(row.length)) / 2 + i * (o.nodeW + o.gapX), y: o.pad + r * (o.nodeH + o.gapY) })));
  best.forEach((row, l) => row.forEach((id) => { if (!isDummy(id)) pos.set(id, { x: X(id) - o.nodeW / 2, y: top(l) }); }));

  /* 7. Anschlüsse je Kante. */
  const firstStep = (e: MapEdgeIn) => chains.get(`${e.from}>${e.to}`)![0] ?? e.to;
  const lastStep = (e: MapEdgeIn) => { const c = chains.get(`${e.from}>${e.to}`)!; return c[c.length - 1] ?? e.from; };
  const ports = (list: MapEdgeIn[], other: (e: MapEdgeIn) => string, id: string) => {
    const ends = [...new Set(list.map(other))].sort((a, b) => X(a) - X(b));
    const n = ends.length;
    const step = n <= 1 ? 0 : Math.min(16, (o.nodeW * 0.6) / (n - 1));
    const at = new Map(ends.map((end, k) => [end, X(id) + (k - (n - 1) / 2) * step] as const));
    return new Map(list.map((e) => [`${e.from}>${e.to}`, at.get(other(e))!] as const));
  };
  const outPort = new Map<string, number>();
  const inPort = new Map<string, number>();
  for (const id of ids) {
    for (const [k, x] of ports(edges.filter((e) => e.from === id), firstStep, id)) outPort.set(k, x);
    for (const [k, x] of ports(edges.filter((e) => e.to === id), lastStep, id)) inPort.set(k, x);
  }
  const out: MapEdgeOut[] = edges.map((e) => {
    const k = `${e.from}>${e.to}`;
    const pts: MapPoint[] = [{ x: outPort.get(k)!, y: top(layerOf.get(e.from)!) + o.nodeH }];
    chains.get(k)!.forEach((d, i) => { const l = layerOf.get(e.from)! + 1 + i; pts.push({ x: X(d), y: top(l) }, { x: X(d), y: top(l) + o.nodeH }); });
    pts.push({ x: inPort.get(k)!, y: top(layerOf.get(e.to)!) });
    return { from: e.from, to: e.to, points: pts };
  });
  return { width, height, pos, edges: out, crossings: bestC };
}

/** Der SVG-Pfad einer Kante: zwischen den Reihen eine senkrechte Kurve, durch eine Spur gerade hinunter. */
export function edgePath(points: readonly MapPoint[]): string {
  const [first, ...rest] = points;
  if (first === undefined) return '';
  let d = `M ${first.x} ${first.y}`;
  let prev = first;
  rest.forEach((p, i) => {
    if (i % 2 === 1 && p.x === prev.x) d += ` L ${p.x} ${p.y}`;
    else { const my = (prev.y + p.y) / 2; d += ` C ${prev.x} ${my}, ${p.x} ${my}, ${p.x} ${p.y}`; }
    prev = p;
  });
  return d;
}
