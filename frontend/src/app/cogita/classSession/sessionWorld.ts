/**
 * 2026-12-11 — ZAJĘCIA: die Basis, wie das Modell (`sessionModel.ts`) sie liest — aus einer `CogitaLibrary`, einmal je Stand gerechnet.
 * Eine Frage hat hier nur dann eine Karte, wenn die Zajęcia sie fragen dürfen (`askableIn`): jede Basisfrage und die eigenen
 * gebundenen (`scope: "class"`, `owner` = diese Zajęcia) — nie die eines Odcinek oder Arkusz.
 */

import type { Card } from '../cardBasics';
import { readFlow, resolveFlow, type Flow } from '../flow';
import { askableIn } from '../layers/contextAsk';
import { readEpisode, type Episode, type Worksheet } from '../layers/layers';
import { readWorkspace } from '../workspace/workspace';
import { isPredict } from '../modes';
import { libStoryIndex, slideQuestionIds } from '../slideLib';
import type { CogitaLibrary } from '../store';
import type { DocKind } from '../kinds';
import { groupOfCard, type SessionFlow, type SessionQuestion, type SessionWorld } from './sessionModel';

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** Ein Dokument dieser Art (Kennung oder `@name`) — `undefined`: gibt es nicht. */
export function docOf(lib: CogitaLibrary, kind: DocKind, ref: string): { readonly id: string; readonly data: Readonly<Record<string, unknown>> } | undefined {
  const r = ref.trim();
  if (r === '') return undefined;
  if (r.startsWith('@')) return lib.byImportRef(r.slice(1), kind);
  return lib.docs(kind).find((d) => d.id === r);
}

/**
 * DIE BASIS FÜR EINE ZAJĘCIA. `cards`: `lib.cards().cards`, `bound`: `lib.contextCards(owner)` (die eigenen gebundenen Fragen),
 * `owner`: die Kennung der Zajęcia.
 */
export function sessionWorldOf(lib: CogitaLibrary, cards: readonly Card[], bound: readonly Card[], owner: string): SessionWorld {
  const entity = (ref: string): string | null => {
    const r = ref.trim();
    if (r === '') return null;
    if (r.startsWith('@')) return lib.byImportRef(r.slice(1))?.id ?? null;
    return lib.entity(r) !== undefined ? r : null;
  };
  const flowsRaw = new Map<string, Flow>(lib.docs('flow').map((d) => [d.id, readFlow(d.id, d.data)] as const));
  const flowCache = new Map<string, SessionFlow | null>();
  const flow = (ref: string): SessionFlow | null => {
    const doc = docOf(lib, 'flow', ref);
    if (doc === undefined) return null;
    if (flowCache.has(doc.id)) return flowCache.get(doc.id)!;
    let f = flowsRaw.get(doc.id) ?? readFlow(doc.id, doc.data);
    try { f = resolveFlow(f, (x) => flowsRaw.get(x)); } catch { /* wie geschrieben */ }
    const steps: SessionFlow['steps'][number][] = [];
    for (const n of f.graph.nodes) {
      if (n.type === 'show' || n.type === 'expand') { const of = str(n.config.of); if (of !== '') steps.push({ id: n.id, kind: 'slide', of: entity(of) ?? of }); }
      else if (n.type === 'question' && !isPredict(n)) { const of = str(n.config.of) || str(n.config.card); if (of !== '') steps.push({ id: n.id, kind: 'question', of: entity(of) ?? of }); }
    }
    const made: SessionFlow = { id: f.id, name: f.name, ...(f.unit === undefined ? {} : { unit: entity(f.unit) ?? f.unit }), steps };
    flowCache.set(doc.id, made);
    return made;
  };
  /* Welcher Turm (die Einheit eines Ablaufs) eine Folie zeigt oder eine Frage stellt — einmal für alle Abläufe. */
  let towers: Map<string, string[]> | null = null;
  const towersOf = (entry: string): readonly string[] => {
    if (towers === null) {
      towers = new Map();
      const add = (e: string, unit: string) => { const l = towers!.get(e) ?? []; if (!l.includes(unit)) l.push(unit); towers!.set(e, l); };
      for (const d of lib.docs('flow')) {
        const f = flow(d.id);
        if (f === null || f.unit === undefined) continue;
        for (const s of f.steps) add(s.of, f.unit);
      }
      const ix = libStoryIndex(lib);
      for (const [slide, at] of ix.shows) for (const a of at) { const u = flow(a.flow)?.unit; if (u !== undefined) add(slide, u); }
    }
    return towers.get(entry) ?? [];
  };
  const mayAsk = askableIn(owner);
  const question = (ref: string): SessionQuestion | null => {
    const id = entity(ref);
    const e = id === null ? undefined : lib.entity(id);
    if (id === null || e === undefined || !e.kinds.includes('question')) return null;
    const card = [...cards, ...bound].find((c) => c.entity === id && c.template === undefined && mayAsk(c)) ?? null;
    const group = card === null ? (str(e.data.group) || undefined) : groupOfCard(card);
    return { id, card, ...(group === undefined ? {} : { group }) };
  };
  return {
    entity,
    flow,
    episode: (ref): Episode | null => { const d = docOf(lib, 'episode', ref); return d === undefined ? null : readEpisode(d.id, d.data); },
    /* 2026-12-13 (Arbeitsräume, P7-2) — als Arbeitsraum gelesen (ein `Worksheet` mit Methoden und Inhalt); der Arkusz-Teil ist derselbe. */
    worksheet: (ref): Worksheet | null => { const d = docOf(lib, 'worksheet', ref); return d === undefined ? null : readWorkspace(d.id, d.data); },
    question,
    questionsOfSlide: (slide) => slideQuestionIds(lib, slide),
    towersOf
  };
}
