/**
 * P5 — DER WEG ZU „NOWA GRUPA": eine Zeile in der Liste der Gruppen und ein Knopf im Gruppenfenster (darin). Das
 * Fenster selbst lädt erst beim Klick (`NewGroup.tsx` zieht die Bausteine der Schlüssel, der Links und der Rollen nach).
 */

import { lazy, Suspense, useState } from 'react';

import { useT } from '../core/i18n';
import type { Who } from '../core/session';
import { Icon } from '../ui/icons';

const NewGroup = lazy(() => import('./NewGroup').then((m) => ({ default: m.NewGroup })));
const SaveBlueprint = lazy(() => import('./SaveBlueprint').then((m) => ({ default: m.SaveBlueprint })));

/** Als Zeile einer Liste (`wk-line`), wie „Nowy obszar" daneben. */
export function NewGroupLine({ who, parentAreaId = null, onMade }: { who: Who; parentAreaId?: string | null; onMade?: () => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <li>
      <button type="button" className="wk-line wk-area-add" onClick={() => setOpen(true)} data-group-new-open="">
        <span className="wk-line-ic"><Icon name="plus" /></span>
        <span className="wk-line-text"><span className="wk-line-title">{t('groups.new.open')}</span></span>
      </button>
      {open && (
        <Suspense fallback={null}>
          <NewGroup who={who} parentAreaId={parentAreaId} onClose={() => setOpen(false)} onMade={() => onMade?.()} />
        </Suspense>
      )}
    </li>
  );
}

/** Als Verweis im Gruppenfenster: eine neue Gruppe darin. */
export function NewGroupLink({ who, parentAreaId }: { who: Who; parentAreaId: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="wk-link-btn" onClick={() => setOpen(true)} data-group-new-inside={parentAreaId}>{t('groups.new.openSub')}</button>
      {open && (
        <Suspense fallback={null}>
          <NewGroup who={who} parentAreaId={parentAreaId} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}

/** „Zapisz jako wzór" im Gruppenfenster — nur für wer die Gruppe führt (der Aufrufer prüft es). */
export function SaveBlueprintLink({ areaId, groupName }: { areaId: string; groupName: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="wk-link-btn" onClick={() => setOpen(true)} data-group-save-open={areaId}>{t('groups.save.open')}</button>
      {open && (
        <Suspense fallback={null}>
          <SaveBlueprint areaId={areaId} groupName={groupName} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
