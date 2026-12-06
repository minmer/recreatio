/**
 * 2026-12-06 (Eigentümer: „das Löschen des Bereichs selbst") — USUŃ OBSZAR, am Ende der Ustawienia, abgesetzt wie das
 * Löschen des Kontos.
 *
 * <b>Erst sagen, dann fragen.</b> Die Vorschau kommt vom Dienst (`GET /workspace/area/{id}/delete`): was im Weg steht
 * (in Worten, mit dem Weg daran vorbei), und sonst, was alles mitgeht — Zahlen, Seiten, Rollen nur für diesen Bereich,
 * Administratorzy danych. Wird eine Baza anderswo benutzt, braucht es ein eigenes Häkchen.
 *
 * <b>Den Namen tippen</b> — gegen den falschen Knopf. Danach geht es zum übergeordneten Bereich (oder zur Liste), und
 * die Listen der Bereiche werden neu geholt.
 */

import { useEffect, useState } from 'react';

import { forgetAreaKeys } from '../chat/chat';
import { rich, useT } from '../core/i18n';
import { forgetKeys } from '../core/ringOf';
import { type Who, WorkspaceError } from '../core/session';
import { myRoleNames } from '../roles/roleNames';
import { viewPath } from '../routes';
import { Loading } from '../ui/Loading';
import { Modal } from '../ui/Modal';
import { type AreaDeletionPlan, type AreaRow, deleteArea, loadAreaDeletion } from './area';
import { blockerLines, blockerText, goneLines } from './areaDeletionText';

const marks = { b: (s: string, key: number) => <strong key={key}>{s}</strong> };

export function AreaDelete({ who, area, onAct }: {
  who: Who;
  area: AreaRow;
  onAct: (what: string, todo: () => Promise<unknown>) => Promise<void>;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [plan, setPlan] = useState<AreaDeletionPlan | null>(null);
  const [roleNames, setRoleNames] = useState<ReadonlyMap<string, string>>(new Map());
  const [typed, setTyped] = useState('');
  const [letGo, setLetGo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    setPlan(null);
    setFailed(null);
    setTyped('');
    setLetGo(false);
    void loadAreaDeletion(area.areaId)
      .then((found) => { if (alive) setPlan(found); })
      .catch((e: unknown) => { if (alive) setFailed(e instanceof WorkspaceError && e.detail !== null ? e.message : t('areasDelete.modal.checkFailed')); });
    void myRoleNames(who).then((found) => { if (alive) setRoleNames(found); }).catch(() => undefined);
    return () => { alive = false; };
  }, [open, area.areaId, who, t]);

  const uses = plan?.blockers.find((b) => b.overridable) ?? null;
  const ready = plan !== null && plan.mayDelete && (!plan.needsLetGo || letGo)
    && typed.trim().toLowerCase() === plan.name.trim().toLowerCase() && !busy;

  const go = async () => {
    if (plan === null) return;
    setBusy(true);
    setFailed(null);
    try {
      await deleteArea(area.areaId, typed.trim(), letGo);
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('areasDelete.modal.failed'));
      setBusy(false);
      return;
    }
    setBusy(false);
    setOpen(false);
    forgetKeys();
    forgetAreaKeys();
    /* Weg vom gelöschten Bereich — zum übergeordneten oder zur Liste; `onAct` holt danach die Bereiche neu. */
    await onAct(t('areasDelete.modal.working'), async () => {
      window.location.hash = (area.parentAreaId === null ? viewPath('areas') : viewPath('areas', area.parentAreaId)).slice(1);
    });
  };

  const roles = plan?.roles.map((id) => roleNames.get(id)).filter((x): x is string => x !== undefined) ?? [];

  return (
    <>
      <section className="wk-danger-zone" aria-labelledby="area-delete-h" data-area-delete-zone={area.areaId}>
        <div>
          <h2 className="wk-h2" id="area-delete-h">{t('areasDelete.zone.title')}</h2>
          <p className="wk-hint">{t('areasDelete.zone.lead')}</p>
        </div>
        <button type="button" className="wk-btn wk-btn-danger" onClick={() => setOpen(true)} data-area-delete-open="">{t('areasDelete.zone.open')}</button>
      </section>

      {open && (
        <Modal title={t('areasDelete.modal.title', { name: area.name })} onClose={() => { if (!busy) setOpen(false); }}>
          {plan === null && failed === null && <Loading label={t('areasDelete.modal.checking')} />}

          {plan !== null && !plan.mayDelete && (
            <div className="wk-note wk-delete-warn" role="alert" data-area-delete-blocked="">
              <p><strong>{t('areasDelete.modal.cannot')}</strong></p>
              <ul>{blockerLines(t, plan).map((line) => <li key={line}>{line}</li>)}</ul>
            </div>
          )}

          {plan !== null && plan.mayDelete && (
            <div data-area-delete-plan="">
              <p><strong>{t('areasDelete.modal.willGo')}</strong></p>
              <ul className="wk-delete-list">
                <li>{t('areasDelete.modal.area', { name: plan.name })}</li>
                {goneLines(t, plan).map((line) => <li key={line}>{line}</li>)}
              </ul>
              {plan.emptiedPages.length > 0 && <p className="wk-hint">{t('areasDelete.modal.emptied', { pages: plan.emptiedPages.map((p) => `/${p}`).join(', ') })}</p>}
              {plan.unboundPages.length > 0 && <p className="wk-hint">{t('areasDelete.modal.unbound', { pages: plan.unboundPages.map((p) => `/${p}`).join(', ') })}</p>}
              {roles.length > 0 && <p className="wk-hint">{t('areasDelete.modal.roles', { names: roles.join(', ') })}</p>}
              {plan.controllers.length > 0 && <p className="wk-hint">{t('areasDelete.modal.controllers', { names: plan.controllers.join(', ') })}</p>}
              <p className="wk-hint">{t('areasDelete.modal.stays')} <strong>{t('areasDelete.modal.noUndo')}</strong></p>

              {uses !== null && (
                <div className="wk-note wk-delete-warn" data-area-delete-uses="">
                  <p>{blockerText(t, uses)}</p>
                  <label className="wk-check">
                    <input type="checkbox" checked={letGo} onChange={(e) => setLetGo(e.target.checked)} data-area-delete-letgo="" />
                    <span>{t('areasDelete.modal.letGo')}</span>
                  </label>
                </div>
              )}

              <label className="wk-field">
                <span>{rich(t('areasDelete.modal.typeName', { name: plan.name }), marks)}</span>
                <input value={typed} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => setTyped(e.target.value)} data-area-delete-name="" />
              </label>
            </div>
          )}

          {failed !== null && <p className="wk-error">{failed}</p>}

          <div className="wk-actions">
            {plan?.mayDelete === true && (
              <button type="button" className="wk-btn wk-btn-danger" disabled={!ready} onClick={() => void go()} data-area-delete-go="">
                {busy ? t('areasDelete.modal.working') : t('areasDelete.modal.go')}
              </button>
            )}
            <button type="button" className="wk-link-btn" disabled={busy} onClick={() => setOpen(false)}>{t('common.cancel')}</button>
          </div>
        </Modal>
      )}
    </>
  );
}
