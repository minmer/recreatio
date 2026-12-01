/**
 * 2026-11-04 (Prompt 11) — DIE THEMEN DES KRAJOBRAZ: der Graph der Themen, ihre Tiefe und die Gebiete aus den Daten.
 * Rein gerechnet (ohne React, ohne Baza). Die Lage je Ebene, ihre Sicht und ihre Umrisse sind entfernt (2026-11-09,
 * Weltkarte): die Plätze rechnet `worldLayout.ts`.
 *
 * <code>
 *   Themen      die Knoten der Gebiete: lernbare Einträge des Widoku, nie Pytania; Kanten „wymaga" durch alles ohne
 *               Karten hindurch (`topicGraphOf`)
 *   Tiefe       je Thema die längste Kette seiner Voraussetzungen (`globalDepth`)
 *   Gebiete     aus einem Baum in den Daten (`nestAsRegions`); sonst rechnet sie `regions.ts`
 * </code>
 */

import type { LsInput } from './landscape';
import type { RegionGraphInput, RegionTree } from './regions';

/* -- Die Themen ------------------------------------------------------------------------------------------------- */

export interface TopicGraph {
  readonly graph: RegionGraphInput;
  /** Je Thema sein Knoten in `LsInput`. */
  readonly node: Int32Array;
  /** Je Knoten in `LsInput` sein Thema (−1: keins — ohne Karten, nicht im Widok, ein Pytanie). */
  readonly topicOf: Int32Array;
}

/**
 * DER GRAPH DER THEMEN: was im Widok steht und Karten hat, ohne Pytania; die Voraussetzungen durch alles andere hindurch
 * (ein Eintrag ohne Karten dazwischen ist durchsichtig). `names`: die Werte der Gruppierung (Abschnitte) und worunter ein
 * Thema in der Struktur liegt — Namen für Gebiete.
 */
export function topicGraphOf(input: LsInput, isQuestion: (id: string) => boolean): TopicGraph {
  const n = input.ids.length;
  const topicOf = new Int32Array(n).fill(-1);
  const node: number[] = [];
  for (let v = 0; v < n; v += 1) {
    if (input.inView[v] && input.learnable[v] && !isQuestion(input.ids[v])) { topicOf[v] = node.length; node.push(v); }
  }
  const needs = node.map((v) => {
    const out = new Set<number>();
    const seen = new Set<number>([v]);
    const stack = [...(input.needs[v] ?? [])];
    while (stack.length > 0) {
      const p = stack.pop()!;
      if (seen.has(p) || p < 0 || p >= n) continue;
      seen.add(p);
      const t = topicOf[p];
      if (t >= 0) { out.add(t); continue; }
      for (const q of input.needs[p] ?? []) if (!seen.has(q)) stack.push(q);
    }
    out.delete(topicOf[v]);
    return [...out].sort((a, b) => a - b);
  });
  const valueName = (x: number): string[] => {
    const out: string[] = [];
    for (let at = x, k = 0; at >= 0 && k < 16; at = input.values[at]?.parent ?? -1, k += 1) { const val = input.values[at]; if (val !== undefined) out.push(val.label); }
    return out;
  };
  const names = node.map((v) => {
    const set = new Set<string>();
    for (const x of input.memberOf[v] ?? []) for (const l of valueName(x)) set.add(l);
    for (const p of input.up?.[v] ?? []) { const l = input.labels[p]; if (l !== undefined && l !== '') set.add(l); }
    return [...set];
  });
  return { graph: { ids: node.map((v) => input.ids[v]), labels: node.map((v) => input.labels[v] ?? input.ids[v]), needs, rank: node.map((v) => v), names }, node: Int32Array.from(node), topicOf };
}

/** Je Thema die längste Kette seiner Voraussetzungen im ganzen Graphen (gemerkt je Graph; Kreise zählen einmal). */
const DEPTHS = new WeakMap<TopicGraph, Int32Array>();
export function globalDepth(tg: TopicGraph): Int32Array {
  const had = DEPTHS.get(tg);
  if (had !== undefined) return had;
  const n = tg.graph.ids.length;
  const d = new Int32Array(n).fill(-1);
  const busy = new Uint8Array(n);
  /* Ohne Rekursion (5 000 Themen, lange Ketten): ein eigener Stapel. */
  for (let root = 0; root < n; root += 1) {
    if (d[root] >= 0) continue;
    const stack: number[] = [root];
    while (stack.length > 0) {
      const v = stack[stack.length - 1];
      if (d[v] >= 0) { stack.pop(); continue; }
      busy[v] = 1;
      let ready = true;
      let best = 0;
      for (const p of tg.graph.needs[v] ?? []) {
        if (d[p] >= 0) { best = Math.max(best, d[p] + 1); continue; }
        if (busy[p] === 1) continue;
        ready = false;
        stack.push(p);
      }
      if (ready) { d[v] = best; busy[v] = 0; stack.pop(); }
    }
  }
  DEPTHS.set(tg, d);
  return d;
}

/** Von der Mitte bis zur Ecke einer Kachel (Kante an Kante). */
export const HEX_CORNER = 1 / Math.sqrt(3);

/* -- Boden und die Gebiete aus den Daten (verschachtelt, `nest`) --------------------------------------------------- */

/** Was ein Baum aus den Daten hergibt (`landscapeNest.ts` readNest). */
interface NestLike {
  readonly nodes: ReadonlyMap<string, { readonly id: string; readonly label: string; readonly parent: string | null }>;
  readonly home: ReadonlyMap<string, string>;
  readonly children: ReadonlyMap<string | null, readonly string[]>;
}

/**
 * DIE GEBIETE AUS DEN DATEN (der verschachtelte Krajobraz, `"landscape": {"nest": …}`): die Knoten des Besitzers sind die
 * Gebiete. Damit keine Karte Themen und Gebiete mischt, stehen Themen, die direkt in einem Knoten mit Unterknoten liegen,
 * in einem eigenen Gebiet „Weiteres in …" daneben.
 */
export function nestAsRegions(nest: NestLike, tg: TopicGraph, other: (name: string) => string, topName: string): RegionTree {
  const g = tg.graph;
  const direct = new Map<string | null, number[]>();
  g.ids.forEach((id, t) => {
    /*
      2026-11-05 (Prompt 23, D9) — ein Knoten, der selbst ein Feld ist (eine Erzählung „Kapitel III", unter der ihre
      Vertiefungen liegen — `"nest": "gehoert"` über Einträgen derselben Art): er steht IN seinem Gebiet, als erstes Feld.
    */
    const home = nest.nodes.has(id) ? id : nest.home.get(id) ?? null;
    const at = home !== null && nest.nodes.has(home) ? home : null;
    const list = direct.get(at) ?? [];
    list.push(t);
    direct.set(at, list);
  });
  const regions = new Map<string, { key: string; level: number; parent: string | null; children: string[]; topics: number[]; name: string; named: 'base' | 'central' | 'owner'; central: number }>();
  const centralOf = (topics: readonly number[]): number => {
    const set = new Set(topics);
    let best = topics[0] ?? 0;
    let most = -1;
    for (const t of topics) {
      let n = 0;
      for (const u of topics) if ((g.needs[u] ?? []).includes(t)) n += 1;
      if (n > most) { most = n; best = t; }
    }
    return set.has(best) ? best : topics[0] ?? 0;
  };
  /* Von unten nach oben: was ein Knoten enthält; leere Knoten fallen weg. */
  const build = (node: string, parent: string | null, depth: number): string | null => {
    const kids = depth > 32 ? [] : (nest.children.get(node) ?? []).map((c) => build(c, node, depth + 1)).filter((x): x is string => x !== null);
    const own = direct.get(node) ?? [];
    const label = nest.nodes.get(node)?.label ?? node;
    if (kids.length === 0 && own.length === 0) return null;
    if (kids.length === 0) {
      regions.set(node, { key: node, level: 1, parent, children: own.map((t) => g.ids[t]), topics: [...own], name: label, named: 'base', central: centralOf(own) });
      return node;
    }
    const children = [...kids];
    if (own.length > 0) {
      const rest = `${node}::rest`;
      /* 2026-11-05 (Prompt 23, C7) — EIN einzelnes Thema neben Unterknoten heisst wie es selbst (nicht „Weiteres in …"). */
      regions.set(rest, { key: rest, level: 1, parent: node, children: own.map((t) => g.ids[t]), topics: [...own], name: own.length === 1 ? g.labels[own[0]] ?? other(label) : other(label), named: 'base', central: centralOf(own) });
      children.push(rest);
    }
    for (const k of kids) { const r = regions.get(k); if (r !== undefined) regions.set(k, { ...r, parent: node }); }
    const topics = children.flatMap((k) => regions.get(k)?.topics ?? []);
    const level = 1 + Math.max(...children.map((k) => regions.get(k)?.level ?? 1));
    regions.set(node, { key: node, level, parent, children, topics, name: label, named: 'base', central: centralOf(topics) });
    return node;
  };
  const tops = (nest.children.get(null) ?? []).map((n) => build(n, null, 0)).filter((x): x is string => x !== null);
  const loose = direct.get(null) ?? [];
  let top: string[] = tops;
  if (tops.length === 0) top = loose.map((t) => g.ids[t]);
  else if (loose.length > 0) {
    /* 2026-11-05 (Prompt 23, C7) — ein einzelnes Thema oben neben Knoten („Ksiądz Bosko w zarysie") heisst wie es selbst. */
    regions.set('::top', { key: '::top', level: 1, parent: null, children: loose.map((t) => g.ids[t]), topics: [...loose], name: loose.length === 1 ? g.labels[loose[0]] ?? other(topName) : other(topName), named: 'base', central: centralOf(loose) });
    top = [...tops, '::top'];
  }
  const levels = tops.length === 0 ? 0 : Math.max(...top.map((k) => regions.get(k)?.level ?? 1));
  const leafOf: (string | null)[] = g.ids.map(() => null);
  const assignment: Record<string, string[]> = {};
  for (const r of regions.values()) if (r.level === 1) for (const t of r.topics) leafOf[t] = r.key;
  g.ids.forEach((id, t) => {
    const chain: string[] = [];
    for (let at = leafOf[t], k = 0; at !== null && k < 64; at = regions.get(at)?.parent ?? null, k += 1) chain.unshift(at);
    assignment[id] = chain;
  });
  return { levels, regions, top, leafOf, assignment, stats: { sizes: [], inside: [], ms: 0, moved: 0, ignored: [], bounds: [], edges: 0, cycles: 0 } };
}
