/**
 * MIT EINER GESTALT ANFANGEN (2026-12-06) — Kazanie, Lekcja, Artikel, Buch, Zyklus: setzt die Ebenen und den Druck
 * des Werks (`workShapes.ts`); beim Kazanie stehen danach gleich seine Teile da. Keine leeren Ebenen, keine Zeremonie.
 */

import { useState } from 'react';

import { useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { toast } from '../../ui/dialogs';
import { shapeProject, shapeStart, WORK_SHAPES, type WorkShape } from './workShapes';
import type { WorkCtx } from './WorkView';

export function ShapePick({ ctx }: { ctx: WorkCtx }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  if (ctx.readOnly) return null;
  const pick = async (shape: WorkShape) => {
    setBusy(true);
    try {
      ctx.setProject(shapeProject(shape, ctx.project.data, (key) => t(key)));
      const start = shapeStart(shape, ctx.work.model, (key) => t(key));
      if (start.length > 0) await ctx.store.saveAll(start);
      toast(t('workUi.shapes.applied', { shape: t(`workUi.shapes.${shape}.label`) }));
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('workUi.tree.saveFailed'), { kind: 'error' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <ul className="shape-pick">
      {WORK_SHAPES.map((s) => (
        <li key={s}>
          <button type="button" className="shape-card" disabled={busy} onClick={() => void pick(s)}>
            <span className="shape-name">{t(`workUi.shapes.${s}.label`)}</span>
            <span className="shape-says">{t(`workUi.shapes.${s}.says`)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
