/**
 * CONTEXT NOTES ON THE DESK (2026-12-26, `sermons/context.ts`) — a list of their own, sermon by sermon:
 * `#/workspace/scriptorium/<id>/warsztat/kontekst[/<text id>]`.
 *
 *   one question   „May everyone see these notes?" stands once above the whole list and holds for every sermon (kept on this device)
 *   reading        each note at its words, both sides can be changed, one can be left out; what I typed stays while the app is open
 *   accepting      one button takes all notes of the sermon in ONE save — into the deliveries of the wider circle, or here only
 *
 * Nothing is accepted that I did not see: there is no button for all sermons at once.
 */

import { forgetOnLeaving } from '../../core/leaving';
import { useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '../../core/i18n';
import { ADDITION_KIND } from '../../library/additions';
import { CircleMark, circleName, writesIn } from '../../library/CircleUi';
import { openedLibraryRow } from '../../library/library';
import { str, type LibEntry } from '../../library/libraryKinds';
import { saveTogether, type LibraryStore, type SaveInput } from '../../library/libraryStore';
import { viewPath } from '../../routes';
import { toast } from '../../ui/dialogs';
import { dateWords, timeText } from '../sermon';
import type { SermonDesk } from '../sermons/useSermonDesk';
import { contextStops, deskLists, noteKey, settleNotes, type DeskCorrection, type NoteWords } from './workshopModel';

/** What I changed and have not accepted yet, by note — it survives a look at the sermon and back. */
const drafts = new Map<string, NoteWords>();

const answerKey = (libraryId: string): string => `recreatio.context-notes.${libraryId}`;
type Everyone = 'yes' | 'no' | '';
const readAnswer = (libraryId: string): Everyone => { try { const v = localStorage.getItem(answerKey(libraryId)); return v === 'yes' || v === 'no' ? v : ''; } catch { return ''; } };

export function ContextDesk({ desk, at, pathOf, placeHref, ownerName }: {
  desk: SermonDesk;
  /** The text of the address, or ''. */
  at: string;
  pathOf: (textId: string) => string;
  placeHref: (entry: LibEntry, at: number | null) => string;
  ownerName: (entry: LibEntry) => string;
}) {
  const t = useT();
  const { store, library } = desk;
  const lib = library.libraryId;
  const revision = store.revision;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stops = useMemo(() => contextStops(deskLists(store).context, store), [store, revision]);
  const [everyone, setEveryone] = useState<Everyone>(() => readAnswer(lib));
  const [busy, setBusy] = useState(false);
  const [, redraw] = useState(0);
  const head = useRef<HTMLHeadingElement | null>(null);
  const last = useRef(0);
  const found = stops.findIndex((s) => s.id === at);
  const i = Math.max(0, Math.min(found >= 0 ? found : last.current, stops.length - 1));
  const stop = stops[i];
  useEffect(() => { last.current = i; }, [i]);

  /* The wider circle a note may go to: where its delivery lies, if I write there. */
  const wideOf = (n: DeskCorrection): LibraryStore | undefined => {
    const home = n.addition === undefined || n.delivery.kind !== 'delivery' ? undefined : store.homeOf(n.delivery.id);
    return home !== undefined && home !== store && writesIn(home.libraryId) ? home : undefined;
  };
  const wide = [...new Set(stops.flatMap((s) => s.notes).map(wideOf).filter((s): s is LibraryStore => s !== undefined))];
  const back = <p className="sh-crumbs"><a className="wk-link" href={viewPath('scriptorium', lib)}>{t('workshop.queue.back')}</a></p>;
  const count = stops.reduce((n, s) => n + s.notes.length, 0);
  if (stop === undefined) {
    return <div className="ws-queue" data-desk-queue="context" data-desk-left="0">{back}<h2 className="wk-h2">{t('workshop.desk.context.title')}</h2><p className="wk-note" role="status">{t('workshop.queue.nothing')}</p></div>;
  }
  const choose = (v: Everyone) => { setEveryone(v); try { localStorage.setItem(answerKey(lib), v); } catch { /* asked again next time */ } };
  const wordsOf = (n: DeskCorrection): NoteWords => drafts.get(noteKey(n)) ?? { was: n.was, right: n.right };
  const change = (n: DeskCorrection, patch: Partial<NoteWords>) => { drafts.set(noteKey(n), { ...wordsOf(n), ...patch }); redraw((x) => x + 1); };
  const asked = wide.length > 0;
  const empty = stop.notes.some((n) => { const w = wordsOf(n); return w.refuse !== true && w.right.trim() === ''; });
  const kept = stop.notes.filter((n) => wordsOf(n).refuse !== true).length;

  const accept = async () => {
    setBusy(true);
    try {
      const homes = new Map(stop.notes.map((n) => [n.delivery.id, n.addition === undefined ? store : wideOf(n)] as const));
      const after = settleNotes(stop.notes, new Map(stop.notes.map((n) => [noteKey(n), wordsOf(n)])), (id) => everyone === 'yes' && homes.get(id) !== undefined,
        (id) => (homes.get(id) ?? store).own(id)?.data);
      const per = new Map<LibraryStore, { inputs: SaveInput[]; remove: string[] }>();
      for (const [id, data] of after) {
        const s = homes.get(id) ?? store;
        const live = s.own(id);
        if (live === undefined) continue;
        const one = per.get(s) ?? { inputs: [], remove: [] };
        per.set(s, one);
        if (data === null) one.remove.push(id); else one.inputs.push({ id, kind: live.kind === ADDITION_KIND ? ADDITION_KIND : live.kind, ...(live.key === undefined ? {} : { key: live.key }), data });
      }
      await saveTogether(await Promise.all([...per].map(([s, x]) => s.prepareSave(x.inputs, x.remove))));
      for (const n of stop.notes) drafts.delete(noteKey(n));
      toast(t('workshop.context.saved'), { kind: 'ok' });
      const next = stops[i + 1] ?? stops[i - 1];
      if (next !== undefined) window.location.hash = pathOf(next.id);
      head.current?.focus();
    } catch (e) { toast(e instanceof Error ? e.message : String(e), { kind: 'error' }); } finally { setBusy(false); }
  };

  return (
    <div className="ws-queue ws-context" data-desk-queue="context" data-desk-left={count} data-desk-stops={stops.length}>
      {back}
      <header className="sr-head">
        <h2 className="wk-h2" tabIndex={-1} ref={head}>{t('workshop.desk.context.title')}</h2>
        <p className="sr-progress-words" role="status">{t('workshop.context.of', { n: i + 1, count: stops.length })} · {t('sermonPage.delivery.context', { count })}</p>
      </header>
      {asked && library.writes && (
        <fieldset className="ws-whom" data-context-ask="">
          <legend>{t('workshop.context.ask')}</legend>
          <p className="lib-row-meta">{t('workshop.context.askSays', { names: wide.map((s) => circleName(s.libraryId) || t('circles.unnamed')).join(', ') })}{wide.some((s) => openedLibraryRow(s.libraryId)?.areaPublic === true) && <> {t('workshop.queue.letOutPublic')}</>}</p>
          {(['yes', 'no'] as const).map((v) => (
            <label key={v} className="wk-check"><input type="radio" name="context-everyone" checked={everyone === v} onChange={() => choose(v)} data-context-everyone={v} /><span>{t(`workshop.context.${v}`)}</span></label>
          ))}
        </fieldset>
      )}
      <article className="ws-item" data-desk-stop={stop.id}>
        <h3 className="lib-h">{ownerName(stop.entry)}</h3>
        <ol className="ws-notes">
          {stop.notes.map((n) => {
            const w = wordsOf(n);
            const date = str(n.delivery.data, 'date');
            return (
              <li key={noteKey(n)} className={w.refuse === true ? 'ws-note is-out' : 'ws-note'} data-desk-item={n.id} {...(n.addition === undefined ? {} : { 'data-desk-addition': n.addition.id })}>
                <p className="lib-row-meta">
                  {[date === '' ? '' : dateWords(date, t.lang), n.at === null ? '' : timeText(n.at)].filter((x) => x !== '').join(' · ')}
                  {n.addition !== undefined && <> · {t('workshop.queue.addedHere')} <CircleMark libraryId={lib} /></>}
                  {' '}<a className="wk-link" href={placeHref(n.delivery, n.at)} data-desk-open="">{n.at !== null ? t('workshop.queue.openAt', { time: timeText(n.at) }) : t('workshop.queue.open')}</a>
                </p>
                {n.quote !== '' && <blockquote className="ws-quote">{n.quote}</blockquote>}
                {w.refuse === true ? <p className="lib-row-meta">{t('workshop.context.out')}</p> : (
                  <>
                    <label className="wk-field"><span>{t('sermonPage.context.alone')}</span><textarea rows={2} value={w.was} disabled={!library.writes || busy} onChange={(e) => change(n, { was: e.target.value })} /></label>
                    <label className="wk-field"><span>{t('sermonPage.context.title')}</span><textarea rows={3} value={w.right} disabled={!library.writes || busy} onChange={(e) => change(n, { right: e.target.value })} /></label>
                  </>
                )}
                {library.writes && <p><button type="button" className="wk-link-btn" disabled={busy} aria-pressed={w.refuse === true} onClick={() => change(n, { refuse: w.refuse !== true })} data-desk-refuse="">{w.refuse === true ? t('workshop.context.keep') : t('workshop.context.leaveOut')}</button></p>}
              </li>
            );
          })}
        </ol>
        {library.writes && (
          <p className="wk-actions">
            <button type="button" className="wk-btn" disabled={busy || empty || (asked && everyone === '')} onClick={() => void accept()} data-desk-accept="">{kept === 0 ? t('workshop.context.acceptNone') : t('workshop.context.accept', { count: kept })}</button>
            {asked && everyone === '' && <span className="lib-row-meta">{t('workshop.context.answerFirst')}</span>}
          </p>
        )}
      </article>
      <p className="sm-pg-moves">
        {i > 0 && <a className="sm-move is-back" href={pathOf(stops[i - 1]!.id)}>‹ {t('workshop.queue.previous')}</a>}
        {i < stops.length - 1 && <a className="sm-move is-next" href={pathOf(stops[i + 1]!.id)}>{t('workshop.queue.skip')} ›</a>}
      </p>
    </div>
  );
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  drafts.clear();
});
