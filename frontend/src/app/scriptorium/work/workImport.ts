/**
 * EIN IMPORT IN DAS SKRYPTORIUM, GANZ (2026-12-06) — speichern in einem Zapis (`library/importSave.ts`), löschen,
 * was das Dokument löschen lässt ({"key": …, "remove": true}), und danach je Werk festhalten, was der Import geändert
 * hat (Art `importlog`): der Autor sieht nach dem Bestätigen, was die KI wirklich geschrieben hat — neu, geändert
 * (welche Felder), gelöscht. Dieselbe Funktion für den Reiter „Import / eksport" und den Import im Werk.
 */

import { t } from '../../core/i18n';
import { saveImport } from '../../library/importSave';
import { kindOf } from '../../library/libraryKinds';
import type { LibraryStore } from '../../library/libraryStore';
import { importLogs, type ScriptoriumImportPlan } from '../scriptoriumJson';

export async function runScriptoriumImport(store: LibraryStore, planned: ScriptoriumImportPlan, stage: (what: string) => void): Promise<{ lines: string[]; warnings: string[] }> {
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
  return { lines, warnings };
}
