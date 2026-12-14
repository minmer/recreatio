/**
 * 2026-12-14 — BILDER UND TON VON HAND an den Folien einer Geschichte (Ablauf): welche Schritte etwas zeigen (in der Reihenfolge der
 * Geschichte), was sie tragen (der Schritt vor der Folie, die er zeigt — wie `readStepMedia`) und eine Änderung am Schritt. Rein, ohne DOM.
 * Geschrieben wird immer in die Einstellung des Schrittes ("image", "alt", "audio") — dieselben Schlüssel wie im JSON-Import.
 */

import type { Graph, GraphNode } from '../graph';

/** Schritte, die eine Folie zeigen (Logik-Schritte wie condition/set/chapters tragen kein Bild). */
export const SLIDE_STEP_TYPES: readonly string[] = ['show', 'line', 'expand', 'opening', 'scene', 'question', 'choice', 'end'];

/** Die zeigenden Schritte in der Reihenfolge der Geschichte: vom Anfang entlang der Kanten (Breite zuerst), Unerreichbare danach. */
export function slideSteps(graph: Graph, start: string | null | undefined): GraphNode[] {
  const byId = new Map(graph.nodes.map((n) => [n.id, n] as const));
  const seen = new Set<string>();
  const order: string[] = [];
  const queue = [start ?? graph.nodes[0]?.id].filter((x): x is string => x !== undefined && byId.has(x));
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    order.push(id);
    for (const e of graph.edges) if (e.from === id && !seen.has(e.to)) queue.push(e.to);
  }
  for (const n of graph.nodes) if (!seen.has(n.id)) order.push(n.id);
  return order.map((id) => byId.get(id)!).filter((n) => SLIDE_STEP_TYPES.includes(n.type));
}

export type HandMediaKey = 'image' | 'alt' | 'audio';

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** Was ein Schritt trägt — und ob es von der Folie kommt (dann ändert ein Eintrag am Schritt es nur für diesen Schritt). */
export function handMediaOf(config: Readonly<Record<string, unknown>>, slide?: Readonly<Record<string, unknown>> | null): Record<HandMediaKey, { value: string; fromSlide: boolean }> {
  const one = (k: HandMediaKey) => {
    const own = str(config[k]);
    if (own !== '') return { value: own, fromSlide: false };
    const s = slide === undefined || slide === null ? '' : str(slide[k]);
    return { value: s, fromSlide: s !== '' };
  };
  return { image: one('image'), alt: one('alt'), audio: one('audio') };
}

/**
 * Setzt (oder entfernt, bei '') einen Schlüssel am Schritt. Ein entferntes Bild nimmt seinen Text ("alt") mit; ein entfernter oder
 * ersetzter Ton nimmt die Text–Ton-Spannen ("sync", "syncFile") mit — sie gehörten zur alten Aufnahme.
 */
export function setStepMedia(graph: Graph, step: string, key: HandMediaKey, value: string): Graph {
  return {
    nodes: graph.nodes.map((n) => {
      if (n.id !== step) return n;
      const c: Record<string, unknown> = { ...n.config };
      const v = value.trim();
      const before = str(c[key]);
      if (v === '') delete c[key]; else c[key] = key === 'alt' ? value : v;
      if (key === 'image' && v === '') delete c.alt;
      if (key === 'audio' && v !== before) { delete c.sync; delete c.syncFile; }
      return { ...n, config: c };
    }),
    edges: graph.edges
  };
}
