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
import type { HeldPart } from '../../library/heldAside';
import { saveImport } from '../../library/importSave';
import { kindOf } from '../../library/libraryKinds';
import { saveTogether, type LibraryStore } from '../../library/libraryStore';
import { importLogs, planUndoItems, type ScriptoriumImportPlan } from '../scriptoriumJson';
import { newImportId } from '../importFix';
import { trashEntriesFor } from '../trash';
import type { CombinedPlan } from './combinedImport';

/** 2026-12-29 — nobody knows whether it was saved (`library.ts` `lastCall`): its own words, not "nothing was saved". */
const unsure = (e: unknown): boolean => e instanceof WorkspaceError && e.verdict === 'unsure';

/**
 * 2026-12-23 — WHAT AN IMPORT WRITES BESIDES ITS ENTRIES: a trash entry for everything it removes (its files stay with it,
 * `keepFiles`), and its records with the old values, so the whole import can be undone (`importUndo.ts`).
 */
function sideEntries(store: LibraryStore, planned: ScriptoriumImportPlan) {
  const at = new Date().toISOString();
  const importId = newImportId();
  const trash = trashEntriesFor({ get: (id) => store.get(id), filesOf: (id) => store.filesOf(id), title: (e) => store.title(e) }, planned.remove, { at, importId, mergedInto: planned.mergedInto });
  const items = planUndoItems(planned, (id) => store.get(id), trash.trashOf);
  const logs = importLogs(planned.changes, at, { importId, items });
  return { trash: trash.inputs, trashOf: trash.trashOf, logs };
}

export async function runScriptoriumImport(store: LibraryStore, planned: ScriptoriumImportPlan | CombinedPlan, stage: (what: string) => void): Promise<{ lines: string[]; warnings: string[] }> {
  const combined = planned as CombinedPlan;
  const blocked = combined.blocked ?? [];
  if (blocked.length > 0) throw new WorkspaceError(t('workLinked.nothingSaved', { reasons: blocked.slice(0, 8).join(' · '), count: blocked.length }));
  /* 2026-12-26 — into a public area: what a visitor may not receive lies in the narrower circle BEFORE the public entries are written, so
     a run that breaks off between the two loses nothing and shows nothing (`library/heldAside.ts`). */
  const held = (planned as { readonly held?: HeldPart }).held;
  if (held !== undefined) await held.store.saveAll(held.inputs);
  const knowledge = combined.knowledge;
  const follows = combined.follows ?? [];
  if (knowledge === undefined && follows.length === 0) return saveScriptorium(store, planned, stage);

  /* Der Teil des Skryptorium — mit seinem Protokoll — als Teil desselben Zapis. */
  const scriptoriumLines = [...(combined.scriptoriumLines ?? planned.lines)];
  const drafts = planned.drafts.map((draft) => ({ id: draft.id, kind: draft.kind, ...(draft.key === undefined ? {} : { key: draft.key }), data: draft.data }));
  const side = sideEntries(store, planned);
  const scriptoriumPart: AlsoSave = {
    store,
    prepare: (progress) => store.prepareSave([...drafts, ...side.trash, ...side.logs], planned.remove, progress, { keepFiles: true }),
    lines: [
      t('workImport.scriptoriumSaved'),
      t('scriptorium.view.json.saved', { n: drafts.length, total: drafts.length }),
      ...scriptoriumLines,
      ...(planned.remove.length > 0 ? [t('scriptorium.view.json.removed', { count: planned.remove.length }), t('scriptoriumFix.line.inTrash')] : [])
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
      if (unsure(e)) throw e;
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
    if (unsure(e)) throw e;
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
  /* 2026-12-23 — the trash entries and the records (with the old values) in the SAME save: removed is never lost, and undoable. */
  const side = sideEntries(store, planned);
  const result = await saveImport(store, [...inputs, ...side.trash, ...side.logs], stage, (n, total) => t('scriptorium.view.json.saving', { n, total }), planned.remove, { keepFiles: true, trashOf: side.trashOf });
  warnings.push(...result.warnings);
  for (const miss of result.failed) {
    const draft = planned.drafts.find((d) => d.id === miss.id);
    if (draft === undefined) { warnings.push(t('scriptorium.view.json.logFailed')); continue; }
    warnings.push(t('scriptorium.view.json.saveWarning', { kind: kindOf(draft.kind)?.label ?? '', name: String(draft.data.title ?? draft.data.name ?? draft.key ?? ''), reason: miss.error }));
  }
  const failedDrafts = result.failed.filter((f) => planned.drafts.some((d) => d.id === f.id)).length;
  const lines = [t('scriptorium.view.json.saved', { n: planned.drafts.length - failedDrafts, total: planned.drafts.length }), ...planned.lines];
  if (result.removed.length > 0) lines.push(t('scriptorium.view.json.removed', { count: result.removed.length }), t('scriptoriumFix.line.inTrash'));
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
