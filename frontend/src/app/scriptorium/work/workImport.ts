/**
 * EIN IMPORT IN DAS SKRYPTORIUM, GANZ (2026-12-06) — speichern in einem Zapis (`library/importSave.ts`), löschen,
 * was das Dokument löschen lässt ({"key": …, "remove": true}), und danach je Werk festhalten, was der Import geändert
 * hat (Art `importlog`): der Autor sieht nach dem Bestätigen, was die KI wirklich geschrieben hat — neu, geändert
 * (welche Felder), gelöscht. Dieselbe Funktion für den Reiter „Import / eksport" und den Import im Werk.
 *
 * 2026-12-08 — DAS WERK UND SEINE BAZA WIEDZY IN EINER TRANSAKTION. Trägt der Plan einen Teil des Wissens (der Abschnitt
 * `knowledge`, `combinedImport.ts`) oder ändert er eine Baza mit (`follows`: Einträge, die gelöschte Knoten nannten), gehen
 * ALLE Teile in EINEM Zapis (`saveTogether` → `/workspace/library/save-together`): beide Teile stehen danach im selben Stand,
 * oder keiner hat sich geändert. Das Protokoll des Imports geht mit. Blockiert der Plan (`blocked`), wird nichts gesendet.
 */

import { applyImport, type AlsoSave } from '../../cogita/json';
import { t } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { saveImport } from '../../library/importSave';
import { kindOf } from '../../library/libraryKinds';
import { saveTogether, type LibraryStore } from '../../library/libraryStore';
import { importLogs, type ScriptoriumImportPlan } from '../scriptoriumJson';
import type { CombinedPlan } from './combinedImport';

export async function runScriptoriumImport(store: LibraryStore, planned: ScriptoriumImportPlan | CombinedPlan, stage: (what: string) => void): Promise<{ lines: string[]; warnings: string[] }> {
  const combined = planned as CombinedPlan;
  const blocked = combined.blocked ?? [];
  if (blocked.length > 0) throw new WorkspaceError(t('workLinked.nothingSaved', { reasons: blocked.slice(0, 8).join(' · '), count: blocked.length }));
  const knowledge = combined.knowledge;
  const follows = combined.follows ?? [];
  if (knowledge === undefined && follows.length === 0) return saveScriptorium(store, planned, stage);

  /* Der Teil des Skryptorium — mit seinem Protokoll — als Teil desselben Zapis. */
  const scriptoriumLines = [...(combined.scriptoriumLines ?? planned.lines)];
  const drafts = planned.drafts.map((draft) => ({ id: draft.id, kind: draft.kind, ...(draft.key === undefined ? {} : { key: draft.key }), data: draft.data }));
  const logs = importLogs(planned.changes, new Date().toISOString());
  const scriptoriumPart: AlsoSave = {
    store,
    prepare: (progress) => store.prepareSave([...drafts, ...logs], planned.remove, progress),
    lines: [
      t('workImport.scriptoriumSaved'),
      t('scriptorium.view.json.saved', { n: drafts.length, total: drafts.length }),
      ...scriptoriumLines,
      ...(planned.remove.length > 0 ? [t('scriptorium.view.json.removed', { count: planned.remove.length })] : [])
    ]
  };
  const followParts: AlsoSave[] = follows.map((f) => ({
    store: f.lib.store,
    prepare: (progress) => f.lib.prepareBatch(f.items.map((x) => ({ sort: 'entity' as const, id: x.id, kinds: x.kinds, data: x.data })), progress),
    lines: [t('workLinked.baseSaved', { base: f.name, count: f.items.length })]
  }));

  if (knowledge !== undefined) {
    stage(t('workImport.savingTogether', { base: knowledge.name }));
    try {
      const done = await applyImport(knowledge.lib, knowledge.plan, stage, [scriptoriumPart, ...followParts]);
      return {
        lines: [t('workImport.savedTogether', { base: knowledge.name }), t('workImport.knowledgeSaved', { base: knowledge.name }), ...done.lines],
        /* Die Warnungen der Vorschau, dazu was erst beim Speichern kam (die Abschrift für AI). */
        warnings: [...planned.warnings, ...done.warnings.filter((w) => !knowledge.plan.warnings.includes(w)).map((w) => t('workImport.inKnowledge', { text: w }))]
      };
    } catch (e) {
      throw new WorkspaceError(t('workImport.nothingSaved', { reason: e instanceof Error ? e.message : String(e) }));
    }
  }

  /* Ohne Abschnitt, aber eine Baza ändert sich mit: dieselbe Transaktion ohne Plan des Wissens. */
  stage(t('workImport.savingTogether', { base: follows.map((f) => f.name).join(', ') }));
  try {
    const parts = [await scriptoriumPart.prepare()];
    for (const f of followParts) parts.push(await f.prepare());
    await saveTogether(parts);
  } catch (e) {
    throw new WorkspaceError(t('workImport.nothingSaved', { reason: e instanceof Error ? e.message : String(e) }));
  }
  const lines = [...scriptoriumPart.lines, ...followParts.flatMap((f) => f.lines)];
  stage(t('scriptorium.view.json.aiRefreshing'));
  for (const f of follows) await f.lib.store.refreshAiNow().catch(() => null);
  const ai = await store.refreshAiNow().catch(() => null);
  if (ai !== null && ai.refreshed > 0) lines.push(t('scriptorium.view.json.aiRefreshed'));
  return { lines, warnings: [...planned.warnings] };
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
