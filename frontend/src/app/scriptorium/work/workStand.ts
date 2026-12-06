/**
 * WO EIN WERK STEHT, FÜR DIE OBERFLÄCHE (2026-12-06) — einmal gerechnet je Stand: der Fortschritt jedes Knotens
 * (`workProgress`), der nächste Schritt (`workGuide`) und die Abschnitte (`analysePassages`, solange `useWork` sie noch
 * nicht trägt). Die Übersicht, die Leiste über jedem Reiter und die Liste der Werke im Skryptorium lesen hier.
 */

import { ids, itemsOf, str, type LibEntry } from '../../library/libraryKinds';
import type { Finding } from './workChecks';
import { workGuide, type Guide, type GuideStep } from './workGuide';
import { readWork, type WorkLook, type WorkModel } from './workModel';
import { analysePassages, type PassageAnalysis, type PassageLook } from './workPassages';
import { workProgress, type WorkProgress } from './workProgress';

export interface Stand {
  readonly progress: WorkProgress;
  readonly guide: Guide;
  readonly passages: PassageAnalysis | null;
}

/** Was der Stand vom berechneten Werk braucht (ein Teil von `Work` aus `useWork`). */
export interface StandSource {
  readonly model: WorkModel;
  readonly report: (path: string | undefined) => { readonly findings: readonly Finding[] } | undefined;
  /** Trägt `useWork` die Abschnitte schon, werden sie nicht noch einmal gerechnet. */
  readonly passages?: PassageAnalysis | null;
}

export function standOf(work: StandSource, look: PassageLook, pathKey: string, now: Date = new Date()): Stand {
  const passages = work.passages !== undefined ? work.passages : safePassages(work.model, look);
  const progress = workProgress(work.model, look, now);
  const guide = workGuide(work.model, look, progress, { findings: work.report(pathKey)?.findings ?? [], passages: passages?.overview ?? null, pathKey });
  return { progress, guide, passages };
}

function safePassages(model: WorkModel, look: PassageLook): PassageAnalysis | null {
  try { return analysePassages(model, look); } catch { return null; }
}

/** Die Adresse eines Schritts im Werk: sein Reiter und sein Knoten. */
export function stepTrail(step: Pick<GuideStep, 'tab' | 'node'>): string[] {
  return step.node === null || step.node === '' ? [step.tab] : [step.tab, step.node];
}

/* -- Die Werke eines Skryptorium ------------------------------------------------------------------------ */

export interface WorkSummary {
  readonly project: LibEntry;
  readonly nodes: number;
  readonly accepted: number;
  readonly total: number;
  readonly written: number;
  readonly units: number;
  readonly words: number;
  /** Zuletzt daran gearbeitet (ISO), '' unbekannt. */
  readonly lastAt: string;
  readonly next: GuideStep;
  readonly progress: WorkProgress;
}

/**
 * EIN WERK IN DER LISTE — ohne die teure Prüfung (die Befunde zählen erst im Werk selbst): Fortschritt, Wörter, die
 * letzte Arbeit und der nächste Schritt.
 */
export function workSummary(project: LibEntry, look: WorkLook, now: Date = new Date()): WorkSummary {
  const model = readWork(project, look);
  const progress = workProgress(model, look, now);
  const guide = workGuide(model, look, progress, { findings: [], passages: null, pathKey: model.paths[0]?.key ?? '' });
  let words = 0;
  for (const p of progress.nodes.values()) words += p.words;
  const lastAt = [progress.whole.lastAt, progress.recent[0]?.at ?? '', (look.get(project.id) as { updatedAt?: string } | undefined)?.updatedAt ?? '']
    .reduce((a, b) => (b > a ? b : a), '');
  return {
    project, nodes: model.nodes.size, accepted: guide.stand.accepted, total: guide.stand.total, written: guide.stand.written, units: guide.stand.units,
    words, lastAt, next: guide.next, progress
  };
}

/* -- Lose Texte ------------------------------------------------------------------------------------------- */

/** Texte, die zu keinem Werk gehören: ohne `project` und von keinem Knoten (`text`) und keiner Gliederung verlinkt. */
export function looseTexts(all: readonly LibEntry[]): LibEntry[] {
  const held = new Set<string>();
  for (const e of all) {
    if (e.kind === 'node') for (const id of ids(e.data, 'text')) held.add(id);
    if (e.kind === 'project') for (const item of itemsOf(e.data, 'outline')) { const id = str(item, 'text'); if (id !== '') held.add(id); }
  }
  return all.filter((e) => e.kind === 'text' && ids(e.data, 'project').length === 0 && !held.has(e.id));
}
