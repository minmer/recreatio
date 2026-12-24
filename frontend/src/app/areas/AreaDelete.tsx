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
 *
 * <b>Mit allen Unterbereichen</b> (2026-12-23): stehen Unterbereiche im Weg, bietet ein Häkchen an, sie mitzunehmen —
 * die Vorschau kommt dann neu, für alles darunter. Der Dienst lässt das nur zu, wenn niemand sonst in einen von ihnen
 * hineinkommt (andere Konten, Links, Menschen mit persönlichem Link); sonst nennt er sie.
 *
 * <b>Nur Links im Weg</b> (2026-12-24): führen in die Bereiche darunter nur noch Links, nennt die Vorschau sie und bietet
 * ein eigenes Häkchen an — statt jeden Link einzeln zurückzunehmen. Konten und Plätze bleiben im Weg.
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
  const [withChildren, setWithChildren] = useState(false);
  const [letGoLinks, setLetGoLinks] = useState(false);
  /* Einmal gesehen, dass Unterbereiche im Weg stehen — das Häkchen bleibt dann, auch während die Vorschau neu lädt. */
  const [hasChildren, setHasChildren] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  /* Beim Öffnen: alles von vorn (auch ohne Unterbereiche). */
  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    setTyped('');
    setLetGo(false);
    setWithChildren(false);
    setLetGoLinks(false);
    setHasChildren(false);
    void myRoleNames(who).then((found) => { if (alive) setRoleNames(found); }).catch(() => undefined);
    return () => { alive = false; };
  }, [open, who]);

  /* Die Vorschau — neu, sobald das Häkchen „mit Unterbereichen" wechselt. */
  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    setPlan(null);
    setFailed(null);
    void loadAreaDeletion(area.areaId, withChildren)
      .then((found) => {
        if (!alive) return;
        setPlan(found);
        if (found.blockers.some((b) => b.code === 'children')) setHasChildren(true);
      })
      .catch((e: unknown) => { if (alive) setFailed(e instanceof WorkspaceError && e.detail !== null ? e.message : t('areasDelete.modal.checkFailed')); });
    return () => { alive = false; };
  }, [open, withChildren, area.areaId, t]);

  const uses = plan?.blockers.find((b) => b.code === 'uses') ?? null;
  const links = plan?.blockers.find((b) => b.code === 'linksInside') ?? null;
  /* Das Häkchen, solange es gesetzt ist, oder wenn Unterbereiche im Weg stehen. */
  const offerChildren = withChildren || hasChildren;
  const ready = plan !== null && plan.mayDelete && (!plan.needsLetGo || letGo) && (plan.needsLetGoLinks !== true || letGoLinks)
    && typed.trim().toLowerCase() === plan.name.trim().toLowerCase() && !busy;

  const go = async () => {
    if (plan === null) return;
    setBusy(true);
    setFailed(null);
    try {
      await deleteArea(area.areaId, typed.trim(), letGo, withChildren, letGoLinks);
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

          {offerChildren && (
            <div className="wk-note" data-area-delete-children="">
              <label className="wk-check">
                <input type="checkbox" checked={withChildren} disabled={busy} onChange={(e) => { setWithChildren(e.target.checked); setLetGoLinks(false); }} data-area-delete-with-children="" />
                <span>{t('areasDelete.modal.withChildren')}</span>
              </label>
              <p>{t('areasDelete.modal.withChildrenHint')}</p>
            </div>
          )}

          {/* Nur Links führen in die Bereiche darunter — gezeigt, auch solange anderes noch im Weg steht. */}
          {links !== null && (
            <div className="wk-note wk-delete-warn" data-area-delete-links="">
              <p>{blockerText(t, links)}</p>
              <label className="wk-check">
                <input type="checkbox" checked={letGoLinks} disabled={busy} onChange={(e) => setLetGoLinks(e.target.checked)} data-area-delete-letgo-links="" />
                <span>{t('areasDelete.modal.letGoLinks')}</span>
              </label>
              <p>{t('areasDelete.modal.letGoLinksHint')}</p>
            </div>
          )}

          {plan !== null && plan.mayDelete && (
            <div data-area-delete-plan="">
              <p><strong>{t('areasDelete.modal.willGo')}</strong></p>
              <ul className="wk-delete-list">
                <li>{t('areasDelete.modal.area', { name: plan.name })}</li>
                {goneLines(t, plan).map((line) => <li key={line}>{line}</li>)}
                {plan.emptiedPages.length > 0 && <li>{t('areasDelete.modal.emptied', { pages: plan.emptiedPages.map((p) => `/${p}`).join(', ') })}</li>}
                {plan.unboundPages.length > 0 && <li>{t('areasDelete.modal.unbound', { pages: plan.unboundPages.map((p) => `/${p}`).join(', ') })}</li>}
                {roles.length > 0 && <li>{t('areasDelete.modal.roles', { names: roles.join(', ') })}</li>}
                {plan.controllers.length > 0 && <li>{t('areasDelete.modal.controllers', { names: plan.controllers.join(', ') })}</li>}
              </ul>
              <p>{t('areasDelete.modal.stays')} <strong>{t('areasDelete.modal.noUndo')}</strong></p>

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
