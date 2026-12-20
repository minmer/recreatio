/**
 * PUBLIKACJA (2026-12-20) — was öffentlich ist, was sich seither geändert hat, was bereit ist und was fehlt. Veröffentlicht wird
 * ein Kazanie, mehrere oder eine ganze Struktur in einem Schritt (`publish.ts`, `publishRun.ts`); vorher zeigt die Vorschau
 * genau das, was der Besucher sähe — und sagt, was wegbleibt (ungeprüfte Vorschläge, Verweise auf Privates).
 */

import { useCallback, useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { settleLibrary } from '../../library/library';
import { ids, itemsOf, str } from '../../library/libraryKinds';
import { viewPath } from '../../routes';
import { ask, toast } from '../../ui/dialogs';
import { dateWords } from '../sermon';
import type { WorkModel } from '../work/workModel';
import { sermonsPath } from './modes';
import { missingIn, planPublish, uncheckedIn, type Publication, type PublishState, type PublishWish } from './publish';
import { runPublish } from './publishRun';
import { roomOf } from './room';
import { SermonPage, type SermonWays } from './SermonPage';
import type { OpenFile } from './SermonPlayer';
import type { Sermon } from './sermonModel';
import type { SermonDesk } from './useSermonDesk';

type Show = 'all' | 'private' | 'changed' | 'public';
const SHOWS: readonly Show[] = ['all', 'private', 'changed', 'public'];

export function PublishMode({ desk, chosen }: { desk: SermonDesk; chosen: string }) {
  const t = useT();
  const [show, setShow] = useState<Show>('all');
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { states, target, targetStore } = desk;
  const stateOf = (id: string): PublishState => states?.get(id) ?? 'private';
  const ready = states !== null && target !== null && targetStore !== null && targetStore.loaded;

  const run = async (wish: PublishWish) => {
    if (!ready || busy !== null) return;
    setFailed(null);
    setBusy(t('sermons.publish.working'));
    try {
      const plan = planPublish(wish, desk.store, desk.publications, desk.dayOf, desk.nameOf);
      await runPublish(plan, desk.store, targetStore, desk.publications, (n, total) => setBusy(t('sermons.publish.copying', { n, total })));
      const gone = wish.withdraw?.length ?? 0;
      toast(gone > 0 ? t('sermons.publish.withdrawn', { count: gone }) : t('sermons.publish.done', { count: wish.publish.length }), { kind: 'ok' });
      setPicked(new Set());
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('sermons.publish.failed'));
    } finally {
      setBusy(null);
    }
  };
  const withdraw = async (list: readonly string[]) => {
    if (await ask({ title: t('sermons.publish.withdrawTitle', { count: list.length }), body: t('sermons.publish.withdrawBody'), confirm: t('sermons.publish.withdraw'), danger: true })) await run({ publish: [], withdraw: list });
  };

  if (desk.targets === null) return <p className="wk-empty">{t('common.loading')}</p>;
  if (desk.targets.length === 0) {
    return <div className="wk-note"><p>{t('sermons.publish.noTarget')}</p><p><a className="wk-link" href={viewPath('scriptorium')}>{t('sermons.publish.makeTarget')}</a></p></div>;
  }

  const sermon = desk.byId.get(chosen);
  const rows = desk.sermons.filter((s) => show === 'all' || stateOf(s.id) === show);
  const on = [...picked].filter((id) => desk.byId.has(id));

  return (
    <div className="sm-publish" data-sermon-publish={target?.libraryId ?? ''}>
      <div className="sm-target">
        <label className="wk-field"><span>{t('sermons.publish.target')}</span>
          <select value={target?.libraryId ?? ''} disabled={busy !== null} onChange={(e) => desk.setTarget(e.target.value)}>
            {target === null && <option value="">{t('sermons.publish.chooseTarget')}</option>}
            {desk.targets.map((l) => <option key={l.libraryId} value={l.libraryId}>{l.name}</option>)}
          </select></label>
        <p className="wk-hint">{t('sermons.publish.targetHint')}</p>
        {target !== null && target.areaRuleAt == null && (
          <div className="wk-warn"><p>{t('sermons.publish.waiting')}</p>
            <button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={() => void settleLibrary(target.libraryId).then(() => window.location.reload(), (e: unknown) => setFailed(e instanceof WorkspaceError ? e.message : t('common.failed')))}>{t('sermons.publish.settle')}</button></div>
        )}
      </div>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      {busy !== null && <p className="wk-note" role="status">{busy}</p>}
      {target !== null && states === null && <p className="wk-hint">{t('sermons.publish.counting')}</p>}

      {sermon !== undefined ? <Preview desk={desk} sermon={sermon} state={stateOf(sermon.id)} ready={ready && busy === null} onPublish={() => void run({ publish: [sermon.id] })} onWithdraw={() => void withdraw([sermon.id])} /> : (
        <>
          {desk.structures.length > 0 && (
            <section>
              <h2 className="wk-h2">{t('sermons.organize.structures')}</h2>
              <ul className="sm-table-rows">
                {[...desk.structures].sort((a, b) => Number(b.project.id === chosen) - Number(a.project.id === chosen)).map((m) => <StructureRow key={m.project.id} desk={desk} model={m} on={m.project.id === chosen} stateOf={stateOf} ready={ready && busy === null} run={run} withdraw={withdraw} />)}
              </ul>
            </section>
          )}
          <section>
            <h2 className="wk-h2">{t('sermons.organize.list')}</h2>
            <div className="lib-toolbar">
              <select value={show} aria-label={t('sermons.list.filter')} onChange={(e) => setShow(e.target.value as Show)}>
                {SHOWS.map((s) => <option key={s} value={s}>{t(`sermons.publish.show.${s}`)} ({s === 'all' ? desk.sermons.length : desk.sermons.filter((x) => stateOf(x.id) === s).length})</option>)}
              </select>
              {on.length > 0 && desk.library.writes && (
                <>
                  <button type="button" className="wk-btn" disabled={!ready || busy !== null} onClick={() => void run({ publish: on })} data-publish-picked="">{t('sermons.publish.publishPicked', { count: on.length })}</button>
                  {on.some((id) => stateOf(id) !== 'private') && <button type="button" className="wk-link-btn lib-danger-link" disabled={!ready || busy !== null} onClick={() => void withdraw(on.filter((id) => stateOf(id) !== 'private'))}>{t('sermons.publish.withdraw')}</button>}
                </>
              )}
            </div>
            {rows.length === 0 ? <p className="wk-empty">{t('sermons.list.none')}</p> : (
              <ul className="sm-table-rows">
                {rows.map((s) => (
                  <li key={s.id} className={picked.has(s.id) ? 'is-picked' : undefined}>
                    <input type="checkbox" checked={picked.has(s.id)} aria-label={s.title || t('common.untitled')} onChange={() => setPicked((was) => { const next = new Set(was); if (!next.delete(s.id)) next.add(s.id); return next; })} />
                    <div>
                      <a className="sm-row-title" href={sermonsPath(desk.library.libraryId, 'publish', s.id)}>{s.title || t('common.untitled')}</a>
                      <span className="lib-meta"> {s.date === '' ? '' : dateWords(s.date, t.lang)}</span>
                      <p className="ui-tags is-still"><StateMark state={stateOf(s.id)} />{missingIn(s, desk.store).map((m) => <span key={m} className="sm-missing">{t(`sermons.missing.${m}`)}</span>)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function StateMark({ state }: { state: PublishState }) {
  const t = useT();
  return <span className={`sm-state is-${state}`} data-publish-state={state}>{t(`sermons.publish.state.${state}`)}</span>;
}

/** Eine Struktur: wie viel davon öffentlich ist — und das Ganze in einem Schritt. */
function StructureRow({ desk, model, on, stateOf, ready, run, withdraw }: { desk: SermonDesk; model: WorkModel; on: boolean; stateOf: (id: string) => PublishState; ready: boolean; run: (wish: PublishWish) => Promise<void>; withdraw: (list: readonly string[]) => Promise<void> }) {
  const t = useT();
  const all = [...new Set([...model.nodes.values()].flatMap((n) => (n.text !== null && desk.byId.has(n.text) ? [n.text] : [])))];
  const open = all.filter((id) => stateOf(id) !== 'private');
  const changed = stateOf(model.project.id) === 'changed' || all.some((id) => stateOf(id) === 'changed');
  const unchecked = all.reduce((n, id) => n + uncheckedIn(desk.byId.get(id)!), 0);
  return (
    <li className={on ? 'is-picked' : undefined} data-publish-structure={model.project.id}>
      <div>
        <a className="sm-row-title" href={sermonsPath(desk.library.libraryId, 'organize', model.project.id)}>{str(model.project.data, 'title') || t('common.untitled')}</a>
        <p className="ui-tags is-still">
          <span className={`sm-state is-${open.length === 0 ? 'private' : changed ? 'changed' : 'public'}`}>{t('sermons.publish.ofAll', { open: open.length, all: all.length })}</span>
          {changed && <span className="sm-state is-changed">{t('sermons.publish.state.changed')}</span>}
          {unchecked > 0 && <span className="sm-proposal">{t('sermons.proposal.count', { count: unchecked })}</span>}
        </p>
        {desk.library.writes && (
          <p className="wk-actions">
            <button type="button" className="wk-btn wk-btn-small" disabled={!ready || all.length === 0} onClick={() => void run({ publish: all, structures: [model.project.id] })} data-publish-whole="">{t('sermons.publish.whole', { count: all.length })}</button>
            {open.length > 0 && changed && <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={!ready} onClick={() => void run({ publish: open, structures: [model.project.id] })}>{t('sermons.publish.refresh')}</button>}
            {open.length > 0 && <button type="button" className="wk-link-btn lib-danger-link" disabled={!ready} onClick={() => void withdraw(open)}>{t('sermons.publish.withdraw')}</button>}
          </p>
        )}
      </div>
    </li>
  );
}

/* -- Mit den Augen des Besuchers ------------------------------------------------------------------------------------- */

function Preview({ desk, sermon, state, ready, onPublish, onWithdraw }: { desk: SermonDesk; sermon: Sermon; state: PublishState; ready: boolean; onPublish: () => void; onWithdraw: () => void }) {
  const t = useT();
  const [delivery, setDelivery] = useState<string | null>(null);
  const libraryId = desk.library.libraryId;
  /* Derselbe Raum wie auf der Seite — über dem, was jetzt hinausginge. Ohne das Private daneben: was dort fehlt, fehlt auch hier. */
  const room = useMemo(() => {
    const plan = planPublish({ publish: [sermon.id] }, desk.store, desk.publications, desk.dayOf, desk.nameOf);
    const made = plan.drafts.map((d): Publication => ({ entry: { id: d.source, kind: 'publication', data: {} }, libraryId, of: d.of, source: d.source, at: '', sig: '', files: [], content: d.content }));
    const others = [...desk.publications.values()].filter((p) => !made.some((m) => m.source === p.source));
    return roomOf([...others, ...made], null);
  }, [desk.store, desk.publications, desk.dayOf, desk.nameOf, sermon, libraryId]);
  const shown = room.sermons.find((s) => s.id === sermon.id);
  /* Die eigenen Dateien aus dem eigenen Skryptorium, die der anderen aus dem öffentlichen. */
  const openFile = useCallback<OpenFile>((ref) => desk.store.openFile(ref), [desk.store]);
  const ways = useMemo<SermonWays>(() => ({
    open: (id) => { window.location.hash = sermonsPath(libraryId, 'publish', id); },
    filter: () => toast(t('sermons.publish.previewOnly')),
    delivery: setDelivery
  }), [libraryId, t]);
  const unchecked = uncheckedIn(sermon);
  const closed = [...itemsOf(sermon.text.data, 'parallels'), ...itemsOf(sermon.text.data, 'materials')].flatMap((i) => ids(i, 'ref')).filter((id) => desk.store.get(id)?.kind === 'text' && !room.has(id));
  return (
    <section className="sm-preview" data-sermon-preview={sermon.id}>
      <div className="wk-actions">
        <a className="wk-link" href={sermonsPath(libraryId, 'publish')}>{t('sermons.list.back')}</a>
        <StateMark state={state} />
        {desk.library.writes && <button type="button" className="wk-btn" disabled={!ready} onClick={onPublish} data-publish-one="">{state === 'private' ? t('sermons.publish.publish') : t('sermons.publish.refresh')}</button>}
        {desk.library.writes && state !== 'private' && <button type="button" className="wk-link-btn lib-danger-link" disabled={!ready} onClick={onWithdraw}>{t('sermons.publish.withdraw')}</button>}
        <a className="wk-link" href={sermonsPath(libraryId, 'describe', sermon.id)}>{t('sermons.modes.describe')}</a>
      </div>
      <ul className="sm-left-out">
        {missingIn(sermon, desk.store).filter((m) => m !== 'unchecked').map((m) => <li key={m}><span className="sm-missing">{t(`sermons.missing.${m}`)}</span></li>)}
        {unchecked > 0 && <li>{t('sermons.publish.leftUnchecked', { count: unchecked })}</li>}
        {closed.length > 0 && <li>{t('sermons.publish.leftRefs', { titles: closed.map((id) => str(desk.store.get(id)?.data ?? {}, 'title') || t('common.untitled')).join(', ') })}</li>}
      </ul>
      <p className="wk-hint">{t('sermons.publish.previewSays')}</p>
      <div className="sm-preview-page">
        {shown === undefined ? <p className="wk-empty">{t('sermons.room.gone')}</p> : <SermonPage sermon={shown} room={room} openFile={openFile} ways={ways} prefix="pp-" deliveryId={delivery} />}
      </div>
    </section>
  );
}
