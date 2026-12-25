/**
 * „GOTOWE" AND „NOWA WERSJA" (2026-12-25, common goal package 7; decisions 9 and 10) — at a text or a work in the making.
 *
 * <code>
 *   Gotowe        sets the status that says finished and asks for whom: only me (chosen already), a group, everyone. A group
 *                 or everyone: the text goes as an EDITION into a Scriptorium of that area I write in (the publish view opens
 *                 with it chosen). A draft of a new version is written over its original, which keeps its id, its name and its
 *                 links; the history of the store keeps the old version; the draft goes.
 *   Nowa wersja   a draft of its own with `revises`, in my private Scriptorium (in the same one when I have none) — the shelf
 *                 keeps showing the finished version until „Gotowe"
 * </code>
 *
 * Small things need no new version: a typing error, a proposal approved, a point answered.
 */

import { useState } from 'react';

import { loadAreas, type AreaRow } from '../../areas/area';
import type { Ring } from '../../core/keys';
import { useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { isFinished, isRevisionDraft, REVISES } from '../../library/finished';
import { containerPath, libraryKindOf, openedLibraryRows, type OpenLibrary } from '../../library/library';
import { str, type LibEntry } from '../../library/libraryKinds';
import { loadedStores, storeOf, type LibraryStore } from '../../library/libraryStore';
import { toast } from '../../ui/dialogs';
import { sermonsPath } from '../sermons/modes';
import { keepTarget } from '../sermons/useSermonDesk';
import { draftOf, finishPlan, mayFinish, mayRevise, newVersionInput } from './workshopModel';

type ForWhom = 'me' | 'group' | 'all';
const FOR_WHOM: readonly ForWhom[] = ['me', 'group', 'all'];

/** The store that holds an entry as its own — the original of a draft may lie in another Scriptorium. */
const homeOf = (id: string): LibraryStore | undefined => loadedStores().find((s) => s.own(id) !== undefined);

export function FinishBar({ ring, store, library, entry, setStatus }: {
  ring: Ring;
  store: LibraryStore;
  library: OpenLibrary;
  entry: LibEntry;
  /** In an editor: the status goes through its draft, so that nothing races the typing. */
  setStatus?: (status: string) => void;
}) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const [whom, setWhom] = useState<ForWhom>('me');
  const [busy, setBusy] = useState(false);
  if (!library.writes) return null;
  const draft = isRevisionDraft(entry);
  const originalId = draft ? str(entry.data, REVISES) : '';
  const originalHome = draft ? homeOf(originalId) : undefined;
  const original = originalHome?.own(originalId);
  const finished = isFinished(entry, store);
  const canFinish = mayFinish(entry) && !finished && (!draft || original !== undefined);
  const canRevise = mayRevise(entry, store);
  const openDraft = canRevise ? draftOf(entry.id, loadedStores().flatMap((s) => [...s.all()])) : undefined;
  if (!canFinish && !canRevise && !draft) return null;

  /* Scriptoria of other areas I write in: public ones for everyone, the others for a group. */
  const targets = (all: boolean) => openedLibraryRows().filter((r) => libraryKindOf(r) === 'writing' && r.writes && r.libraryId !== (originalHome?.libraryId ?? library.libraryId) && (r.areaPublic === true) === all);

  const finish = async () => {
    setBusy(true);
    try {
      const plan = finishPlan(entry, original, store);
      if (plan === null) throw new WorkspaceError(t('workshop.finish.cannot'));
      const home = draft ? originalHome! : store;
      if (!draft && setStatus !== undefined) setStatus(String(plan.save[0]!.data.status));
      else await home.saveAll(plan.save);
      if (plan.drop !== null) await store.saveAll([], undefined, [plan.drop]);
      setAsking(false);
      if (whom === 'me') {
        toast(t('workshop.finish.done'), { kind: 'ok' });
        if (draft) window.location.hash = containerPath(home.libraryId, plan.id);
        return;
      }
      const there = targets(whom === 'all');
      if (there.length === 0) { toast(t(whom === 'all' ? 'workshop.finish.noPublic' : 'workshop.finish.noGroup')); return; }
      keepTarget(home.libraryId, there[0]!.libraryId);
      toast(t('workshop.finish.doneEdition'), { kind: 'ok' });
      window.location.hash = sermonsPath(home.libraryId, 'publish', plan.id);
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('workshop.finish.failed'), { kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const revise = async () => {
    if (openDraft !== undefined) { window.location.hash = containerPath(homeOf(openDraft.id)?.libraryId ?? library.libraryId, openDraft.id); return; }
    setBusy(true);
    try {
      /* my private Scriptorium — the same one when I have none */
      const { areas } = await loadAreas().catch((): { areas: readonly AreaRow[] } => ({ areas: [] }));
      const personal = areas.find((a) => a.personal === true)?.areaId;
      const mine = openedLibraryRows().find((r) => libraryKindOf(r) === 'writing' && r.writes && r.areaId === personal);
      const into = mine === undefined || mine.libraryId === store.libraryId ? store : storeOf(ring, mine);
      if (!into.loaded) await into.sync();
      const [made] = await into.saveAll([newVersionInput(entry)]);
      toast(t('workshop.revise.made'), { kind: 'ok' });
      if (made !== undefined) window.location.hash = containerPath(into.libraryId, made.id);
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('workshop.revise.failed'), { kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ws-finish" data-finish={entry.id}>
      {draft && (
        <p className="wk-note" data-finish-draft="">
          {t('workshop.revise.isDraft')}{' '}
          {original !== undefined && originalHome !== undefined && <a className="wk-link" href={containerPath(originalHome.libraryId, original.id)}>{str(original.data, 'title') || t('common.untitled')}</a>}
        </p>
      )}
      {finished && !draft && <p className="lib-row-meta" data-finish-state="finished">{t('workshop.finish.isFinished')}</p>}
      {!asking && (
        <p className="wk-actions">
          {canFinish && <button type="button" className="wk-btn" disabled={busy} onClick={() => setAsking(true)} data-finish-ask="">{t('workshop.finish.button')}</button>}
          {canRevise && <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => void revise()} data-finish-revise="">{openDraft !== undefined ? t('workshop.revise.open') : t('workshop.revise.button')}</button>}
        </p>
      )}
      {asking && (
        <fieldset className="ws-whom" data-finish-whom="">
          <legend>{t('workshop.finish.forWhom')}</legend>
          {FOR_WHOM.map((w) => (
            <label key={w} className="pe-check">
              <input type="radio" name={`whom-${entry.id}`} checked={whom === w} onChange={() => setWhom(w)} />
              <span>{t(`workshop.finish.whom.${w}`)}</span>
            </label>
          ))}
          {whom !== 'me' && <p className="lib-row-meta">{t('workshop.finish.edition')}</p>}
          <p className="wk-actions">
            <button type="button" className="wk-btn" disabled={busy} onClick={() => void finish()} data-finish-confirm="">{t('workshop.finish.confirm')}</button>
            <button type="button" className="wk-link-btn" disabled={busy} onClick={() => setAsking(false)}>{t('common.cancel')}</button>
          </p>
        </fieldset>
      )}
    </div>
  );
}
