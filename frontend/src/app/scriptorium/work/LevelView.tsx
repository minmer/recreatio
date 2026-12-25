/**
 * DIE STUFEN EINES WERKS — was von der alten Ebenen-Ansicht blieb (2026-12-06): das Zeichen einer Stufe (`StageChip`,
 * im Baum, beim Lesen, im Knotenfeld) und der Import einer Ebene (`LevelImport`: der JSON-Rücklauf, über den der
 * Vorschlag der KI hereinkommt). Die Ansicht selbst ist die Durchsicht (`ReviewView.tsx`); die alten Adressen
 * `poziomy[/<knoten>]` öffnen sie.
 */

import { useMissingGate, usePlanOnce } from '../../library/MissingLinks';
import { useT, type T } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { JsonPanel, type JsonPreview } from '../../ui/JsonPanel';
import { scriptoriumFormat } from '../format';
import type { ScriptoriumImportPlan } from '../scriptoriumJson';
import { runScriptoriumImport } from './workImport';
import type { Stage, WorkNode } from './workModel';
import type { WorkCtx } from './WorkView';

/** Ein Zeichen für die Stufe einer Beschreibung. */
export function StageChip({ stage, t }: { stage: Stage; t: T }) {
  return <span className={`stage-chip is-${stage}`}>{t(`workUi.stage.${stage}`)}</span>;
}

/** Ein Import für diese Ebene: der Rücklauf (was sie ist, in der Gestalt, in der die KI schreibt) und das Einlesen. */
export function LevelImport({ ctx, node, summary }: { ctx: WorkCtx; node: WorkNode | undefined; summary?: string }) {
  const t = useT();
  const { store, library, lens, work } = ctx;
  const format = scriptoriumFormat(store, library.name, lens, library.areaPublic === true);
  const gate = useMissingGate();
  const plan = usePlanOnce(format.plan);
  const entries = () => {
    const nodes = node === undefined ? work.model.roots : [node, ...node.children];
    const out = nodes.map((n) => store.get(n.id)).filter((e) => e !== undefined);
    if (node === undefined) { const p = store.get(ctx.project.id); if (p !== undefined) out.unshift(p); }
    return out;
  };
  return (
    <section className="level-json" aria-label={t('workUi.levels.importTitle')}>
      <JsonPanel
        summary={summary ?? t('workUi.levels.importTitle')}
        lead={t('workUi.levels.importLead')}
        fileName={`poziom-${(node?.key ?? node?.id ?? ctx.project.key ?? 'dzielo').slice(0, 40)}.json`}
        exportDoc={() => format.exportDoc(entries())}
        description={format.describe}
        preview={(doc) => {
          const planned = plan(doc);
          return 'error' in planned ? planned : { lines: planned.lines, warnings: planned.warnings, groups: (planned as { groups?: JsonPreview['groups'] }).groups };
        }}
        options={(doc) => gate.options(plan(doc))}
        importLabel={t('workUi.levels.importButton')}
        onImport={async (doc, stage) => {
          if (ctx.readOnly) throw new WorkspaceError(t('scriptorium.view.json.readOnly'));
          const planned = format.plan(doc);
          if ('error' in planned) throw new WorkspaceError(planned.error);
          gate.guard(planned);
          return runScriptoriumImport(store, planned as ScriptoriumImportPlan, stage);
        }}
      />
    </section>
  );
}
