/**
 * EIN IMPORT IN DAS SKRYPTORIUM, GANZ (2026-12-06) — speichern in einem Zapis (`library/importSave.ts`), löschen,
 * was das Dokument löschen lässt ({"key": …, "remove": true}), und danach je Werk festhalten, was der Import geändert
 * hat (Art `importlog`): der Autor sieht nach dem Bestätigen, was die KI wirklich geschrieben hat — neu, geändert
 * (welche Felder), gelöscht. Dieselbe Funktion für den Reiter „Import / eksport" und den Import im Werk.
 *
 * 2026-12-06 (C49) — trägt der Plan einen Teil des Wissens (`combinedImport.ts`: der Abschnitt `knowledge`), wird er ZUERST
 * gespeichert. Scheitert er, bleibt das Skryptorium ungespeichert (seine Marken zeigten auf Einträge, die es nicht gibt);
 * scheitert danach das Skryptorium, sagt der Fehler, dass das Wissen schon gespeichert ist.
 */

import { t } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { saveImport } from '../../library/importSave';
import { kindOf } from '../../library/libraryKinds';
import type { LibraryStore } from '../../library/libraryStore';
import { importLogs, type ScriptoriumImportPlan } from '../scriptoriumJson';
import { saveKnowledgePart, type CombinedPlan } from './combinedImport';

export async function runScriptoriumImport(store: LibraryStore, planned: ScriptoriumImportPlan | CombinedPlan, stage: (what: string) => void): Promise<{ lines: string[]; warnings: string[] }> {
  const knowledge = 'knowledge' in planned ? planned.knowledge : undefined;
  if (knowledge === undefined) return saveScriptorium(store, planned, stage);
  let first: { lines: string[]; warnings: string[] };
  try {
    first = await saveKnowledgePart(knowledge, stage);
  } catch (e) {
    throw new WorkspaceError(t('workImport.nothingSaved', { reason: e instanceof Error ? e.message : String(e) }));
  }
  try {
    const second = await saveScriptorium(store, { ...planned, lines: [...(planned as CombinedPlan).scriptoriumLines ?? []] }, stage);
    return {
      lines: [t('workImport.knowledgeSaved', { base: knowledge.name }), ...first.lines, t('workImport.scriptoriumSaved'), ...second.lines],
      warnings: [...first.warnings.map((w) => t('workImport.inKnowledge', { text: w })), ...second.warnings]
    };
  } catch (e) {
    throw new WorkspaceError(t('workImport.partial', { base: knowledge.name, reason: e instanceof Error ? e.message : String(e) }));
  }
}

async function saveScriptorium(store: LibraryStore, planned: ScriptoriumImportPlan, stage: (what: string) => void): Promise<{ lines: string[]; warnings: string[] }> {
  const warnings = [...planned.warnings];
  const inputs = planned.drafts.map((draft) => ({ id: draft.id, kind: draft.kind, ...(draft.key === undefined ? {} : { key: draft.key }), data: draft.data }));
  const result = await saveImport(store, inputs, stage, (n, total) => t('scriptorium.view.json.saving', { n, total }), planned.remove);
  warnings.push(...result.warnings);
  for (const miss of result.failed) {
    const draft = planned.drafts.find((d) => d.id === miss.id);
    warnings.push(t('scriptorium.view.json.saveWarning', { kind: kindOf(draft?.kind ?? '')?.label ?? '', name: String(draft?.data.title ?? draft?.data.name ?? draft?.key ?? ''), reason: miss.error }));
  }
  /* Das Protokoll — nur, was wirklich gespeichert (oder gelöscht) wurde. */
  const failed = new Set(result.failed.map((f) => f.id));
  const logs = importLogs(planned.changes.filter((c) => !failed.has(c.id) && (c.change !== 'removed' || result.removed.includes(c.id))), new Date().toISOString());
  if (logs.length > 0) {
    try { await store.saveAll(logs); } catch { warnings.push(t('scriptorium.view.json.logFailed')); }
  }
  const lines = [t('scriptorium.view.json.saved', { n: result.done, total: planned.drafts.length }), ...planned.lines];
  if (result.removed.length > 0) lines.push(t('scriptorium.view.json.removed', { count: result.removed.length }));
  /*
    2026-12-06 — DIE ABSCHRIFT FÜR AI GLEICH NEU (wie nach einem Import in Cogita): sonst wartete sie auf die Ruhe nach dem
    Schreiben — und in einem eben angelegten Skryptorium entstand sie nie (MCP: entries 0, ready false).
  */
  stage(t('scriptorium.view.json.aiRefreshing'));
  const ai = await store.refreshAiNow().catch(() => null);
  if (ai !== null && ai.refreshed > 0) lines.push(t('scriptorium.view.json.aiRefreshed'));
  else if (ai !== null && ai.failed > 0) warnings.push(t('scriptorium.view.json.aiFailed', { reason: ai.reason ?? '' }));
  return { lines, warnings };
}
