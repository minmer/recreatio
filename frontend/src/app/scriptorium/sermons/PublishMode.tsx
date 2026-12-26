/**
 * PUBLIKACJA (2026-12-20) — was öffentlich ist, was sich seither geändert hat, was bereit ist und was fehlt. Veröffentlicht wird
 * ein Kazanie, mehrere oder eine ganze Struktur in einem Schritt (`publish.ts`, `publishRun.ts`); vorher zeigt die Vorschau
 * genau das, was der Besucher sähe — und sagt, was wegbleibt (ungeprüfte Vorschläge, Verweise auf Privates).
 */

import { useCallback, useMemo, useState } from 'react';

import type { SaveInput } from '../../library/libraryStore';

import { useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { settleLibrary } from '../../library/library';
import { itemsOf, str, type LibEntry } from '../../library/libraryKinds';
import { isContextItem } from './context';
import { patchNode } from '../work/workModel';
import { checkedPatch, uncheckedOf } from './proposals';
import type { SermonLook } from './sermonModel';
import { viewPath } from '../../routes';
import { ask, toast } from '../../ui/dialogs';
import { Loading } from '../../ui/Loading';
import { dateWords } from '../sermon';
import type { WorkModel } from '../work/workModel';
import { sermonsPath } from './modes';
import { missingIn, planPublish, refusal, uncheckedIn, type Publication, type PublishState, type PublishWish } from './publish';
import { runPublish } from './publishRun';
import { ARCHIVE_KINDS, closedRefs, roomOf } from './room';
import { SermonPage, type SermonWays } from './SermonPage';
import type { OpenFile } from './SermonPlayer';
import { kindLabel, sermonOf, type Sermon } from './sermonModel';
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

  /* 2026-12-23 — every text of the archive (sermons, articles, devotions, booklet days), the newest first; blocks only inside sermons. */
  /* A desk made without `texts` (older callers, the checks) lists its sermons. */
  const all = useMemo(() => (desk.texts as readonly LibEntry[] | undefined)?.map((e) => desk.byId.get(e.id) ?? sermonOf(e, desk.store, desk.dayOf))
    .sort((a, b) => (b.date || '0').localeCompare(a.date || '0') || a.title.localeCompare(b.title)) ?? desk.sermons, [desk.texts, desk.sermons, desk.byId, desk.store, desk.dayOf]);
  const byAny = useMemo(() => new Map(all.map((s) => [s.id, s])), [all]);
  const structures = useMemo(() => {
    const out = new Map(desk.structures.map((m) => [m.project.id, m]));
    for (const s of all) for (const place of s.places) if (!out.has(place.model.project.id)) out.set(place.model.project.id, place.model);
    return [...out.values()];
  }, [desk.structures, all]);
  const [kind, setKind] = useState('');
  const kinds = useMemo(() => [...new Set(all.flatMap((s) => s.kinds))], [all]);

  const run = async (wish: PublishWish) => {
    if (!ready || busy !== null) return;
    setFailed(null);
    /* 2026-12-23 — someone else's text is never published: said before anything is copied. */
    const refused = wish.publish.filter((id) => refusal(desk.store.get(id)) !== null);
    if (refused.length > 0 && refused.length === wish.publish.length && (wish.withdraw?.length ?? 0) === 0 && (wish.structures?.length ?? 0) === 0) {
      setFailed(t('sermonArchive.publish.refused', { count: refused.length }));
      return;
    }
    setBusy(t('sermons.publish.working'));
    try {
      const plan = planPublish(wish, desk.store, desk.publications, desk.dayOf, desk.nameOf);
      await runPublish(plan, desk.store, targetStore, desk.publications, (n, total) => setBusy(t('sermons.publish.copying', { n, total })));
      const gone = wish.withdraw?.length ?? 0;
      toast(gone > 0 ? t('sermons.publish.withdrawn', { count: gone }) : t('sermons.publish.done', { count: wish.publish.length - plan.refused.length }), { kind: 'ok' });
      if (plan.refused.length > 0) toast(t('sermonArchive.publish.refused', { count: plan.refused.length }));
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

  const sermon = byAny.get(chosen);
  const rows = all.filter((s) => (show === 'all' || stateOf(s.id) === show) && (kind === '' || s.kinds.includes(kind)));
  /* Picked to publish: never someone else's text. Picked to withdraw: anything public — also a text marked quoted after it went out. */
  const on = [...picked].filter((id) => byAny.has(id) && refusal(byAny.get(id)!.text) === null);
  const outPicked = [...picked].filter((id) => byAny.has(id) && stateOf(id) !== 'private');
  /* 2026-12-23 — someone else's texts that are still public (marked quoted after publishing): loud, and one click to take them out. */
  const stillPublic = all.filter((s) => refusal(s.text) !== null && stateOf(s.id) !== 'private').map((s) => s.id);

  return (
    <div className="sm-publish" data-sermon-publish={target?.libraryId ?? ''}>
      <div className="sm-target">
        <label className="wk-field"><span>{t('sermons.publish.target')}</span>
          <select value={target?.libraryId ?? ''} disabled={busy !== null} onChange={(e) => desk.setTarget(e.target.value)}>
            {target === null && <option value="">{t('sermons.publish.chooseTarget')}</option>}
            {desk.targets.map((l) => <option key={l.libraryId} value={l.libraryId}>{l.name}</option>)}
          </select></label>
        <small>{t('sermons.publish.targetHint')}</small>
        {target !== null && target.areaRuleAt == null && (
          <div className="wk-warn"><p>{t('sermons.publish.waiting')}</p>
            <button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={() => void settleLibrary(target.libraryId).then(() => window.location.reload(), (e: unknown) => setFailed(e instanceof WorkspaceError ? e.message : t('common.failed')))}>{t('sermons.publish.settle')}</button></div>
        )}
      </div>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      {busy !== null && <p className="wk-note" role="status">{busy}</p>}
      {target !== null && states === null && <Loading label={t('sermons.publish.counting')} lines={1} />}
      {stillPublic.length > 0 && (
        <div className="wk-warn" role="alert" data-publish-still-public={stillPublic.length}>
          <p>{t('sermonArchive.publish.stillPublic', { count: stillPublic.length })}</p>
          {desk.library.writes && <button type="button" className="wk-btn wk-btn-small" disabled={!ready || busy !== null} onClick={() => void withdraw(stillPublic)} data-publish-withdraw-quoted="">{t('sermonArchive.publish.withdrawQuoted', { count: stillPublic.length })}</button>}
        </div>
      )}

      {sermon !== undefined ? <Preview desk={desk} sermon={sermon} state={stateOf(sermon.id)} ready={ready && busy === null} onPublish={(read) => void (async () => { if (read.length > 0 && !(await desk.save(read))) return; await run({ publish: [sermon.id] }); })()} onWithdraw={() => void withdraw([sermon.id])} /> : (
        <>
          {structures.length > 0 && (
            <section>
              <h2 className="wk-h2">{t('sermons.organize.structures')}</h2>
              <ul className="sm-table-rows">
                {[...structures].sort((a, b) => Number(b.project.id === chosen) - Number(a.project.id === chosen)).map((m) => <StructureRow key={m.project.id} desk={desk} byAny={byAny} model={m} on={m.project.id === chosen} stateOf={stateOf} ready={ready && busy === null} run={run} withdraw={withdraw} />)}
              </ul>
            </section>
          )}
          <section>
            <h2 className="wk-h2">{t('sermons.organize.list')}</h2>
            <div className="lib-toolbar">
              <select value={show} aria-label={t('sermons.list.filter')} onChange={(e) => setShow(e.target.value as Show)}>
                {SHOWS.map((s) => <option key={s} value={s}>{t(`sermons.publish.show.${s}`)} ({s === 'all' ? all.length : all.filter((x) => stateOf(x.id) === s).length})</option>)}
              </select>
              {kinds.length > 1 && (
                <select value={kind} aria-label={t('sermonArchive.publish.kind')} onChange={(e) => setKind(e.target.value)} data-publish-kind="">
                  <option value="">{t('sermonArchive.publish.anyKind')}</option>
                  {kinds.map((k) => <option key={k} value={k}>{kindLabel(k)} ({all.filter((x) => x.kinds.includes(k)).length})</option>)}
                </select>
              )}
              {(on.length > 0 || outPicked.length > 0) && desk.library.writes && (
                <>
                  {on.length > 0 && <button type="button" className="wk-btn" disabled={!ready || busy !== null} onClick={() => void run({ publish: on })} data-publish-picked="">{t('sermons.publish.publishPicked', { count: on.length })}</button>}
                  {outPicked.length > 0 && <button type="button" className="wk-link-btn lib-danger-link" disabled={!ready || busy !== null} onClick={() => void withdraw(outPicked)} data-publish-withdraw-picked="">{t('sermons.publish.withdraw')}</button>}
                </>
              )}
            </div>
            {rows.length === 0 ? <p className="wk-empty">{t('sermons.list.none')}</p> : (
              <ul className="sm-table-rows">
                {rows.map((s) => {
                  const refused = refusal(s.text) !== null;
                  /* someone else's text: only to be taken out, and only while it is still public */
                  const locked = refused && stateOf(s.id) === 'private';
                  return (
                    <li key={s.id} className={picked.has(s.id) ? 'is-picked' : undefined} data-publish-row={s.id}>
                      <input type="checkbox" checked={picked.has(s.id) && !locked} disabled={locked} aria-label={s.title || t('common.untitled')} title={refused ? t('sermonArchive.publish.quoted') : undefined}
                        onChange={() => setPicked((was) => { const next = new Set(was); if (!next.delete(s.id)) next.add(s.id); return next; })} />
                      <div>
                        <a className="sm-row-title" href={sermonsPath(desk.library.libraryId, 'publish', s.id)}>{s.title || t('common.untitled')}</a>
                        <span className="lib-meta"> {[s.date === '' ? '' : dateWords(s.date, t.lang), ...s.kinds.filter((k) => ARCHIVE_KINDS.includes(k)).map(kindLabel)].filter(Boolean).join(' · ')}</span>
                        <p className="ui-tags is-still">
                          {refused && <span className="sa-refused" data-publish-refused="">{t('sermonArchive.publish.quotedShort')}</span>}
                          {(!refused || stateOf(s.id) !== 'private') && <StateMark state={stateOf(s.id)} />}
                          {refused && stateOf(s.id) !== 'private' && desk.library.writes && <button type="button" className="wk-link-btn lib-danger-link" disabled={!ready || busy !== null} onClick={() => void withdraw([s.id])} data-publish-withdraw-one="">{t('sermons.publish.withdraw')}</button>}
                          {!refused && missingIn(s, desk.store).map((m) => <span key={m} className="sm-missing">{t(`sermons.missing.${m}`)}</span>)}
                        </p>
                      </div>
                    </li>
                  );
                })}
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
function StructureRow({ desk, byAny, model, on, stateOf, ready, run, withdraw }: { desk: SermonDesk; byAny: ReadonlyMap<string, Sermon>; model: WorkModel; on: boolean; stateOf: (id: string) => PublishState; ready: boolean; run: (wish: PublishWish) => Promise<void>; withdraw: (list: readonly string[]) => Promise<void> }) {
  const t = useT();
  /* 2026-12-23 — every text of the structure that may be published (never someone else's quoted text). */
  const all = [...new Set([...model.nodes.values()].flatMap((n) => (n.text !== null && byAny.has(n.text) && refusal(byAny.get(n.text)!.text) === null ? [n.text] : [])))];
  const open = all.filter((id) => stateOf(id) !== 'private');
  /* someone else's texts of the structure still public (marked quoted after publishing): taken out with the rest */
  const stuck = [...new Set([...model.nodes.values()].flatMap((n) => (n.text !== null && byAny.has(n.text) && refusal(byAny.get(n.text)!.text) !== null && stateOf(n.text) !== 'private' ? [n.text] : [])))];
  const changed = stateOf(model.project.id) === 'changed' || all.some((id) => stateOf(id) === 'changed');
  const unchecked = all.reduce((n, id) => n + uncheckedIn(byAny.get(id)!), 0);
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
            {open.length < all.length && <button type="button" className="wk-btn wk-btn-small" disabled={!ready} onClick={() => void run({ publish: all, structures: [model.project.id] })} data-publish-whole="">{t('sermons.publish.whole', { count: all.length })}</button>}
            {open.length > 0 && changed && <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={!ready} onClick={() => void run({ publish: open, structures: [model.project.id] })}>{t('sermons.publish.refresh')}</button>}
            {open.length + stuck.length > 0 && <button type="button" className="wk-link-btn lib-danger-link" disabled={!ready} onClick={() => void withdraw([...open, ...stuck])}>{t('sermons.publish.withdraw')}</button>}
          </p>
        )}
      </div>
    </li>
  );
}

/* -- Mit den Augen des Besuchers ------------------------------------------------------------------------------------- */

function Preview({ desk, sermon, state, ready, onPublish, onWithdraw }: { desk: SermonDesk; sermon: Sermon; state: PublishState; ready: boolean; onPublish: (read: readonly SaveInput[]) => void; onWithdraw: () => void }) {
  const t = useT();
  const [delivery, setDelivery] = useState<string | null>(null);
  const libraryId = desk.library.libraryId;
  /* 2026-12-25 — what nobody has read yet is SHOWN as it will go out, marked in place; „Sprawdzone, opublikuj" reads it and publishes. */
  const unread = useMemo(() => [sermon.text, ...sermon.deliveries].map((e) => desk.store.get(e.id) ?? e).filter((e) => { const u = uncheckedOf(e.kind, e.data); return u.fields.length + u.items.length > 0; }), [desk.store, sermon]);
  const look = useMemo(() => (unread.length === 0 ? desk.store : readLook(desk.store, new Set(unread.map((e) => e.id)))), [desk.store, unread]);
  const marks = useMemo(() => unreadParts(unread).join(' '), [unread]);
  /* Derselbe Raum wie auf der Seite — über dem, was jetzt hinausginge. Ohne das Private daneben: was dort fehlt, fehlt auch hier. */
  const room = useMemo(() => {
    const plan = planPublish({ publish: [sermon.id] }, look, desk.publications, desk.dayOf, desk.nameOf);
    const made = plan.drafts.map((d): Publication => ({ entry: { id: d.source, kind: 'publication', data: {} }, libraryId, of: d.of, source: d.source, at: '', sig: '', files: [], content: d.content }));
    const others = [...desk.publications.values()].filter((p) => !made.some((m) => m.source === p.source));
    return roomOf([...others, ...made], null);
  }, [look, desk.publications, desk.dayOf, desk.nameOf, sermon, libraryId]);
  const shown = room.sermons.find((s) => s.id === sermon.id);
  /* Die eigenen Dateien aus dem eigenen Skryptorium, die der anderen aus dem öffentlichen. */
  const openFile = useCallback<OpenFile>((ref) => desk.store.openFile(ref), [desk.store]);
  const ways = useMemo<SermonWays>(() => ({
    open: (id) => { window.location.hash = sermonsPath(libraryId, 'publish', id); },
    filter: () => toast(t('sermons.publish.previewOnly')),
    delivery: setDelivery
  }), [libraryId, t]);
  const unchecked = uncheckedIn(sermon);
  const closed = closedRefs(sermon, room).filter((id) => desk.store.get(id)?.kind === 'text');
  /* 2026-12-23 — someone else's text, kept for reference: no edition, and the reason in words. */
  const refused = refusal(sermon.text) !== null;
  if (refused) {
    return (
      <section className="sm-preview" data-sermon-preview={sermon.id}>
        <div className="wk-actions">
          <a className="wk-link" href={sermonsPath(libraryId, 'publish')}>{t('sermons.list.back')}</a>
          <span className="sa-refused" data-publish-refused="">{t('sermonArchive.publish.quotedShort')}</span>
          {state !== 'private' && <StateMark state={state} />}
          {desk.library.writes && state !== 'private' && <button type="button" className="wk-link-btn lib-danger-link" disabled={!ready} onClick={onWithdraw}>{t('sermons.publish.withdraw')}</button>}
        </div>
        <p className="wk-warn" role="note">{t('sermonArchive.publish.quoted')}</p>
      </section>
    );
  }
  return (
    <section className="sm-preview" data-sermon-preview={sermon.id}>
      <div className="wk-actions">
        <a className="wk-link" href={sermonsPath(libraryId, 'publish')}>{t('sermons.list.back')}</a>
        <StateMark state={state} />
        {desk.library.writes && unread.length > 0 && <button type="button" className="wk-btn" disabled={!ready} onClick={() => onPublish(unread.map((e) => patchNode(e, checkedPatch(e.kind, e.data))))} data-publish-read="">{t('workshop.publish.readAndPublish')}</button>}
        {desk.library.writes && unread.length === 0 && state !== 'public' && !refused && <button type="button" className="wk-btn" disabled={!ready} onClick={() => onPublish([])} data-publish-one="">{state === 'private' ? t('sermons.publish.publish') : t('sermons.publish.refresh')}</button>}
        {desk.library.writes && state !== 'private' && <button type="button" className="wk-link-btn lib-danger-link" disabled={!ready} onClick={onWithdraw}>{t('sermons.publish.withdraw')}</button>}
        <a className="wk-link" href={sermonsPath(libraryId, 'describe', sermon.id)}>{t('sermons.modes.describe')}</a>
      </div>
      <ul className="sm-left-out">
        {missingIn(sermon, desk.store).filter((m) => m !== 'unchecked').map((m) => <li key={m}><span className="sm-missing">{t(`sermons.missing.${m}`)}</span></li>)}
        {unchecked > 0 && <li className="sm-unread-legend">{t('workshop.publish.unreadMarked', { count: unchecked })}</li>}
        {closed.length > 0 && <li>{t('sermons.publish.leftRefs', { titles: closed.map((id) => str(desk.store.get(id)?.data ?? {}, 'title') || t('common.untitled')).join(', ') })}</li>}
      </ul>
      <h2 className="sm-edit-title">{t('sermons.publish.previewSays')}</h2>
      <div className="sm-preview-page" data-unread={marks}>
        {shown === undefined ? <p className="wk-empty">{t('sermons.room.gone')}</p> : <SermonPage sermon={shown} room={room} openFile={openFile} ways={ways} prefix="pp-" deliveryId={delivery} />}
      </div>
    </section>
  );
}

/* -- 2026-12-25: read while publishing (common goal package 7) ------------------------------------------------------------------------ */

/** The store as it will be once these entries are read: every proposal on them taken. */
function readLook(look: SermonLook, read: ReadonlySet<string>): SermonLook {
  const fix = (e: LibEntry | undefined): LibEntry | undefined => (e === undefined || !read.has(e.id) ? e : { ...e, data: patchNode(e, checkedPatch(e.kind, e.data)).data });
  return {
    get: (id) => fix(look.get(id)),
    byKey: (key) => fix(look.byKey(key)),
    all: () => look.all().map((e) => fix(e)!),
    backlinks: (id) => (look.backlinks?.(id) ?? []).map((e) => fix(e)!),
    ...(look.title === undefined ? {} : { title: (e: LibEntry) => look.title!(e) }),
    ...(look.texts === undefined ? {} : { texts: (id: string) => look.texts!(id) }),
    ...(look.heavy === undefined ? {} : { heavy: (id: string) => look.heavy!(id) })
  };
}

/** Which parts of the visitor's page hold what nobody has read yet (the marks of `sermons.css`). */
const PART_OF: Readonly<Record<string, string>> = {
  summary: 'konspekt', konspekt: 'konspekt', plan: 'views', body: 'views', board: 'views', transcript: 'views', further: 'further',
  corrections: 'corrections', context: 'context', materials: 'materials', parallels: 'parallels', improve: ''
};
function unreadParts(entries: readonly LibEntry[]): string[] {
  const out = new Set<string>();
  for (const e of entries) {
    const u = uncheckedOf(e.kind, e.data);
    for (const f of [...u.fields, ...u.items.map((i) => (i.list === 'corrections' && itemsOf(e.data, 'corrections').some((c) => str(c, 'id') === i.id && isContextItem(c)) ? 'context' : i.list))]) { const part = PART_OF[f] ?? 'head'; if (part !== '') out.add(part); }
  }
  return [...out];
}
