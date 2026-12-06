/**
 * DAS WERK IM BROWSER (2026-11-15) — einmal gerechnet je Stand des Skryptorium und der Linse: Modell, Wissen,
 * Vorkommen, Regeln, Vorlagen und der Bericht der Prüfung je Weg. Alle Reiter des Werks lesen hier.
 *
 * 2026-12-06 — dazu: Plan gegen Text einmal gerechnet (`analysis`), die Stufen je Ebene, die Ebene, an der gerade
 * gearbeitet wird, und das Protokoll des letzten Imports. Die Sprache des Werks wird geladen, damit Befunde und
 * Rollen in ihr stehen.
 */

import { useEffect, useMemo, useState } from 'react';

import { loadLang, type Lang } from '../../core/i18n';
import { str, type LibEntry } from '../../library/libraryKinds';
import type { LibraryStore } from '../../library/libraryStore';
import type { ScriptoriumLens } from '../lens';
import { checkWork, templatesOf, type CheckReport } from './workChecks';
import { EMPTY_KNOWLEDGE, knowledgeFrom, type WorkKnowledge } from './workKnowledge';
import { analyseConcepts, entitiesOf, occurrencesOf, type ConceptAnalysis, type Occurrence } from './workMarks';
import { analysePassages, type PassageAnalysis } from './workPassages';
import { pathsOf, readWork, stageProgress, workingLevel, type StageProgress, type WorkModel, type WorkPath } from './workModel';
import { rulesOf, type WorkRule } from './workRules';
import type { UnitTemplate } from './workTemplates';

export interface Work {
  readonly model: WorkModel;
  readonly knowledge: WorkKnowledge;
  readonly occurrences: readonly Occurrence[];
  readonly analysis: ConceptAnalysis;
  /** 2026-12-06 — die Abschnitte aller Knoten: verankert, mit Art, Verweisen, Prüfzustand, gezählt (einmal gerechnet). */
  readonly passages: PassageAnalysis;
  readonly rules: readonly WorkRule[];
  readonly templates: ReadonlyMap<string, UnitTemplate>;
  readonly reports: readonly CheckReport[];
  readonly paths: readonly WorkPath[];
  readonly stages: readonly StageProgress[];
  readonly workingLevel: number;
  /** Das Protokoll des letzten Imports in dieses Werk (`importlog`), oder `undefined`. */
  readonly lastImport: LibEntry | undefined;
  /** Der Bericht eines Weges (oder des ersten). */
  readonly report: (path: string | undefined) => CheckReport | undefined;
}

/** `project`: der Eintrag, wie er gerade im Formular steht (Einstellungen wirken sofort). */
/** `uiLang` (2026-12-06): die Sprache der Oberfläche — Befunde stehen in ihr (ohne: in der Sprache des Werks). */
export function useWork(store: LibraryStore, project: LibEntry, lens: ScriptoriumLens | null, uiLang?: Lang): Work {
  const revision = store.revision;
  const lensRevision = lens?.revision ?? -1;
  const [langTick, setLangTick] = useState(0);
  const model = useMemo(() => readWork(project, store),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project, store, revision]);
  /* Die Sprache des Werks laden — Befunde und Rollen stehen in ihr; danach einmal neu rechnen. */
  useEffect(() => {
    if (model.lang === '') return;
    let alive = true;
    void loadLang(model.lang).then(() => { if (alive) setLangTick((n) => n + 1); }, () => undefined);
    return () => { alive = false; };
  }, [model.lang]);
  const knowledge = useMemo(() => (lens === null ? EMPTY_KNOWLEDGE : knowledgeFrom(lens, model.bases, entitiesOf(occurrencesOf(model, store)))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model, lens, lensRevision]);
  const analysis = useMemo(() => analyseConcepts(model, store, knowledge), [model, store, knowledge]);
  const passages = useMemo(() => analysePassages(model, store, knowledge), [model, store, knowledge]);
  const rules = useMemo(() => rulesOf(model, store), [model, store]);
  const templates = useMemo(() => templatesOf(store),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, revision]);
  const reports = useMemo(() => checkWork({ model, look: store, knowledge, occurrences: analysis.occurrences, rules, analysis, passages, ...(uiLang === undefined ? {} : { lang: uiLang }) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model, store, knowledge, analysis, rules, passages, langTick, uiLang]);
  const paths = useMemo(() => pathsOf(model), [model]);
  const stages = useMemo(() => stageProgress(model, store), [model, store]);
  const lastImport = useMemo(() => store.all()
    .filter((e) => e.kind === 'importlog' && str(e.data, 'project') === project.id)
    .sort((a, b) => str(b.data, 'at').localeCompare(str(a.data, 'at')))[0],
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [store, revision, project.id]);
  return {
    model, knowledge, occurrences: analysis.occurrences, analysis, passages, rules, templates, reports, paths, stages,
    workingLevel: workingLevel(stages), lastImport,
    report: (key) => reports.find((r) => r.path.key === key) ?? reports[0]
  };
}
