/**
 * MIT EINER VORLAGE ANFANGEN (2026-12-06) — für ein Werk, das noch leer ist: die fertigen Vorlagen (Kazanie, Lekcja,
 * Artikel, Buch, wissenschaftliche Arbeit, Roman, Zyklus — `workTemplate.ts`) und die eigenen (`worktemplate`). Eine
 * Vorlage setzt Ebenen, Druck, Rollen, Arten der Abschnitte, erste Teile, Regeln und Vorlagen der Einheiten — und,
 * hat das Werk noch keine Baza wiedzy, legt sie sie an (`createWorkBase`). Gibt es (noch) keine Vorlagen, bleiben die
 * alten Gestalten (`workShapes.ts`). `ShapePick` ist der alte Name, den die Ebenen-Ansicht noch nutzt.
 */

import { useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { toast } from '../../ui/dialogs';
import { createWorkBase } from './NewWork';
import { templateChoices, templateDoc, templateError, type TemplateChoice, type WorkLang } from './workCreate';
import { shapeProject, shapeStart, WORK_SHAPES, type WorkShape } from './workShapes';
import { applyTemplate } from './workTemplate';
import type { WorkCtx } from './WorkView';

export function ShapePick({ ctx }: { ctx: WorkCtx }) {
  return <TemplatePick ctx={ctx} />;
}

export function TemplatePick({ ctx }: { ctx: WorkCtx }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const choices = useMemo(() => templateChoices(ctx.store.all()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ctx.store, ctx.store.revision]);
  if (ctx.readOnly) return null;
  const lang = (ctx.work.model.lang || t.lang) as WorkLang;

  const run = async (todo: () => Promise<void>) => {
    setBusy(true);
    try { await todo(); } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('workUi.tree.saveFailed'), { kind: 'error' });
    } finally { setBusy(false); }
  };

  const pick = (choice: TemplateChoice) => void run(async () => {
    const read = choice.doc(lang);
    const doc = templateDoc(read);
    if (doc === null) { toast(t('workOverview.new.templateBroken', { reason: templateError(read) ?? '' }), { kind: 'error' }); return; }
    const applied = applyTemplate(doc, ctx.project.id, ctx.project.data, ctx.work.model, ctx.store);
    ctx.setProject({ ...applied.project, workTemplate: choice.id });
    if (applied.saves.length > 0) await ctx.store.saveAll(applied.saves);
    if (ctx.work.model.bases.length === 0 && applied.knowledgeSchema !== null) {
      try {
        const made = await createWorkBase(ctx.me, ctx.library, applied.knowledgeName.trim() || t('workOverview.new.knowledgeName', { name: ctx.store.title(ctx.project) }), applied.knowledgeSchema,
          async (baseId) => { ctx.setProject({ knowledge: [{ base: baseId }] }); });
        ctx.setProject({ knowledgeProblem: made.problems.join('; ') });
        if (made.problems.length > 0) toast(t('workOverview.new.schemaFailed', { reason: made.problems.join('; ') }), { kind: 'error' });
      } catch (e) {
        const why = e instanceof WorkspaceError || e instanceof Error ? e.message : String(e);
        ctx.setProject({ knowledgeProblem: why });
        toast(t('workOverview.new.baseFailed', { reason: why }), { kind: 'error' });
      }
    }
    toast(t('workUi.shapes.applied', { shape: choice.name }));
  });

  /* Ohne Vorlagen: die alten Gestalten. */
  const pickShape = (shape: WorkShape) => void run(async () => {
    ctx.setProject(shapeProject(shape, ctx.project.data, (key) => t(key)));
    const start = shapeStart(shape, ctx.work.model, (key) => t(key));
    if (start.length > 0) await ctx.store.saveAll(start);
    toast(t('workUi.shapes.applied', { shape: t(`workUi.shapes.${shape}.label`) }));
  });

  if (choices.length === 0) {
    return (
      <ul className="shape-pick">
        {WORK_SHAPES.map((s) => (
          <li key={s}>
            <button type="button" className="shape-card" disabled={busy} onClick={() => pickShape(s)}>
              <span className="shape-name">{t(`workUi.shapes.${s}.label`)}</span>
              <span className="shape-says">{t(`workUi.shapes.${s}.says`)}</span>
            </button>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="shape-pick">
      {choices.map((c) => (
        <li key={c.id}>
          <button type="button" className="shape-card" disabled={busy} onClick={() => pick(c)}>
            <span className="shape-name">{c.name || t('workOverview.new.untitled')}</span>
            <span className="shape-says">{c.says}</span>
            {c.own && <span className="new-work-own">{t('workOverview.new.own')}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}
