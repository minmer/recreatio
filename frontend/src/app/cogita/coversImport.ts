/**
 * 2026-12-24 (guardians order §5, §10) — WAS "covers" BEIM IMPORT UND IN DER KONTROLLE DER WELT SAGT. `"covers": ["@frage", …]` an
 * einer Frage nennt die leichteren Fragen, die eine richtige Antwort auf sie ENTHÄLT (wer weiss, wie Josef mit Abraham verwandt ist,
 * muss nicht sagen, wer Isaaks Vater ist). Das Weltmodell folgt dem über mehrere Schritte (`worldmap/model`); hier nur, was ein Autor
 * falsch schreiben kann. Gerechnet über die Baza NACH dem Import (Fragen des Imports ersetzen die gleichnamigen der Baza):
 * <code>
 *   unknown       ein Verweis ins Leere — nur in der Kontrolle der Welt (`unknown: true`); den Import hält `importProblems` ohnehin an
 *   notQuestion   ein Verweis auf einen Eintrag, der keine Frage ist (ein Turm, eine Folie …)
 *   self          die Frage nennt sich selbst
 *   loop          ein Kreis (A → B → … → A): je Kreis EINE Zeile, seine Fragen in Kreisreihenfolge — nur Kreise mit einer Frage dieses Imports
 * </code>
 * Je Art höchstens `LIMIT` Zeilen, dann „und N weitere". Rein: keine Anfrage, kein DOM — auch im Jint-Bündel des Dienstes.
 */

import { t } from '../core/i18n';
import { refList } from './variants';
import { labelOf, type Entity, type KindDef, type Lookup } from './schema';
import { isCross } from './worlds/outerRefs';

const LIMIT = 10;

interface Planned {
  readonly kinds: readonly { readonly id: string; readonly def: KindDef }[];
  readonly entities: readonly { readonly id: string; readonly kinds: readonly string[]; readonly data: Readonly<Record<string, unknown>> }[];
}

interface BaseLike {
  kind(id: string): KindDef | undefined;
  entity(id: string): Entity | undefined;
  entities(): readonly Entity[];
}

/** Je Frage der Baza nach dem Import ihre "covers" (Kennungen, wie sie dastehen; ohne Doppelte). Nur Fragen mit "covers". */
export function plannedCovers(lib: BaseLike, plan: Pick<Planned, 'entities'>): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const inPlan = new Set(plan.entities.map((e) => e.id));
  const add = (id: string, kinds: readonly string[], data: Readonly<Record<string, unknown>>) => {
    if (!kinds.includes('question') || data.covers === undefined) return;
    const list = [...new Set(refList(data.covers).map((x) => x.trim()).filter((x) => x !== ''))];
    if (list.length > 0) out.set(id, list);
  };
  for (const e of plan.entities) add(e.id, e.kinds, e.data);
  for (const e of lib.entities()) if (!inPlan.has(e.id)) add(e.id, e.kinds, e.data);
  return out;
}

/** Die starken Komponenten mit mindestens zwei Fragen (Tarjan, ohne Rekursion) — je Kreis seine Fragen in Kreisreihenfolge. */
function loopsOf(edges: ReadonlyMap<string, readonly string[]>): string[][] {
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const comps: string[][] = [];
  let counter = 0;
  const next = (v: string): readonly string[] => (edges.get(v) ?? []).filter((w) => w !== v && edges.has(w));
  for (const root of edges.keys()) {
    if (index.has(root)) continue;
    const work: { v: string; i: number }[] = [{ v: root, i: 0 }];
    index.set(root, counter); low.set(root, counter); counter += 1; stack.push(root); onStack.add(root);
    while (work.length > 0) {
      const top = work[work.length - 1]!;
      const out = next(top.v);
      if (top.i < out.length) {
        const w = out[top.i]!;
        top.i += 1;
        if (!index.has(w)) {
          index.set(w, counter); low.set(w, counter); counter += 1; stack.push(w); onStack.add(w);
          work.push({ v: w, i: 0 });
        } else if (onStack.has(w)) low.set(top.v, Math.min(low.get(top.v)!, index.get(w)!));
        continue;
      }
      work.pop();
      if (work.length > 0) { const up = work[work.length - 1]!.v; low.set(up, Math.min(low.get(up)!, low.get(top.v)!)); }
      if (low.get(top.v) === index.get(top.v)) {
        const comp: string[] = [];
        for (;;) { const w = stack.pop()!; onStack.delete(w); comp.push(w); if (w === top.v) break; }
        if (comp.length >= 2) comps.push(comp);
      }
    }
  }
  /* In Kreisreihenfolge: vom ersten (in der Ordnung der Kanten) den Verweisen innerhalb der Komponente nach, bis es zurückgeht. */
  const order = new Map([...edges.keys()].map((k, i) => [k, i] as const));
  return comps.map((comp) => {
    const inside = new Set(comp);
    const start = [...comp].sort((a, b) => order.get(a)! - order.get(b)!)[0]!;
    const path = [start];
    const seen = new Set(path);
    for (let at = start; ;) {
      const step = next(at).find((w) => inside.has(w) && !seen.has(w));
      if (step === undefined) break;
      path.push(step); seen.add(step); at = step;
    }
    for (const v of [...comp].sort((a, b) => order.get(a)! - order.get(b)!)) if (!seen.has(v)) { path.push(v); seen.add(v); }
    return path;
  });
}

/**
 * Die Warnungen zu "covers" eines Plans (die Vorschau des Imports, `json.ts` `planImport`, und damit MCP `check_import`) — mit
 * `unknown: true` auch Verweise ins Leere (die Kontrolle der Welt, `worldChecks.ts`, über alle eigenen Fragen als Plan).
 */
export function coversImportWarnings(lib: BaseLike, plan: Planned, opts: { readonly unknown?: boolean } = {}): string[] {
  const touched = new Set(plan.entities.filter((e) => e.kinds.includes('question') && e.data.covers !== undefined).map((e) => e.id));
  if (touched.size === 0) return [];
  const kindDefs = new Map(plan.kinds.map((k) => [k.id, k.def] as const));
  const planned = new Map(plan.entities.map((e) => [e.id, { id: e.id, kinds: [...e.kinds], data: { ...e.data } } as Entity]));
  const look: Lookup = { kind: (id) => kindDefs.get(id) ?? lib.kind(id), entity: (id) => planned.get(id) ?? lib.entity(id) };
  const nameOf = (id: string): string => {
    const e = look.entity(id);
    if (e === undefined) return id;
    if (e.kinds.includes('question')) return (typeof e.data.prompt === 'string' && e.data.prompt.trim() !== '' ? e.data.prompt.trim() : id).slice(0, 80);
    try { return labelOf(e, look) || id; } catch { return id; }
  };
  const covers = plannedCovers(lib, plan);
  const lines = new Map<string, string[]>();
  const push = (kind: string, text: string) => { const l = lines.get(kind); if (l === undefined) lines.set(kind, [text]); else l.push(text); };
  /* Die Kanten des Kreises: nur zwischen Fragen, die es gibt. */
  const edges = new Map<string, string[]>();
  for (const [id, list] of covers) {
    const kept: string[] = [];
    for (const to of list) {
      const target = look.entity(to);
      const mine = touched.has(id);
      if (to === id) { if (mine) push('self', t('cogitaData.import.covers.self', { name: nameOf(id) })); continue; }
      /* 2026-12-26 — eine Frage einer anderen Welt ("@@…"): hier nie gesucht, nie im Kreis; `worldsImport.ts` sagt, dass sie dort zählt. */
      if (isCross(to)) continue;
      if (target === undefined) { if (mine && opts.unknown === true) push('unknown', t('cogitaData.import.covers.unknown', { name: nameOf(id), target: to })); continue; }
      if (!target.kinds.includes('question')) { if (mine) push('notQuestion', t('cogitaData.import.covers.notQuestion', { name: nameOf(id), target: nameOf(to) })); continue; }
      kept.push(to);
    }
    edges.set(id, kept);
  }
  for (const id of new Set([...edges.values()].flat())) if (!edges.has(id)) edges.set(id, []);
  for (const loop of loopsOf(edges)) {
    if (!loop.some((id) => touched.has(id))) continue;
    push('loop', t('cogitaData.import.covers.loop', { list: [...loop, loop[0]!].map((id) => t('cogitaData.import.quoted', { name: nameOf(id) })).join(' → ') }));
  }
  const out: string[] = [];
  for (const list of lines.values()) {
    out.push(...list.slice(0, LIMIT));
    if (list.length > LIMIT) out.push(t('cogitaData.import.covers.more', { count: list.length - LIMIT }));
  }
  return out;
}
