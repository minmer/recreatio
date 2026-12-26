/**
 * THE WORKSHOP (2026-12-25, common goal package 7) — where a Scriptorium opens: what is in the making, the desk, publishing,
 * adding. Everything finished stands on the Library shelf (`library/shelf/`); everything in the making is reached from here.
 *
 * <code>
 *   #/workspace/scriptorium/<id>                             the workshop („W toku", the desk, Opublikuj, Dodaj, the quiet line)
 *   #/workspace/scriptorium/<id>/warsztat/<zdecyduj|odsluchaj|sprostowania>[/<n>]
 *                                                            one item of a desk list at a time; after an answer the next follows
 *   …/warsztat/kontekst[/<text id>]                          context notes, sermon by sermon (`ContextDesk.tsx`)
 * </code>
 *
 * 2026-12-26 — a point or a correction that lies in an ADDITION of this collection shows the thing it belongs to and is answered in the
 * addition. Approving a correction there asks once whether it may be shown to everyone who reads the thing: then it goes into the delivery
 * of the wider circle and leaves the addition, both in one save.
 *
 * The lists: `workshopModel.ts`. The quiet line counts what imports proposed and nobody read (`review/reviewModel.ts`).
 */

import { useMemo, useState } from 'react';

import { fmtDate, useT, type T } from '../../core/i18n';
import { ADDITION_KIND } from '../../library/additions';
import { CircleMark, circleName, writesIn } from '../../library/CircleUi';
import type { Me } from '../../core/me';
import { openedLibraryRow, type OpenLibrary } from '../../library/library';
import { ids, str, type LibEntry } from '../../library/libraryKinds';
import { saveTogether, type LibraryStore } from '../../library/libraryStore';
import { viewPath } from '../../routes';
import { toast } from '../../ui/dialogs';
import { patchNode } from '../work/workModel';
import { dateWords, timeText } from '../sermon';
import { reviewPath, sermonPath, sermonsPath, structurePath } from '../sermons/modes';
import { withMoment } from '../sermons/page/pageModel';
import { reviewQueue, tasksLeft } from '../sermons/review/reviewModel';
import { ContextDesk } from './ContextDesk';
import { useSermonDesk, type SermonDesk } from '../sermons/useSermonDesk';
import {
  answerAdded, answerPatch, contextStops, correctionPatch, DESK_LISTS, DESK_WORDS, deskListOf, deskLists, inProgress, placeOf, settleAdded,
  type DeskCorrection, type DeskList, type DeskPoint, type InProgress
} from './workshopModel';

export const WORKSHOP_TAB = 'warsztat';
export const workshopPath = (libraryId: string, ...rest: readonly string[]): string => viewPath('scriptorium', libraryId, WORKSHOP_TAB, ...rest);

/** How many rows „W toku" shows before „all". */
const FIRST = 8;
/** How many items each desk list shows on the home. */
const PEEK = 3;

const pad = (n: number): string => String(n).padStart(2, '0');
const todayIso = (): string => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

export function Workshop({ me, store, library, trail }: { me: Me; store: LibraryStore; library: OpenLibrary; trail: readonly string[] }) {
  const t = useT();
  const desk = useSermonDesk(me, store, library);
  const list = deskListOf(trail[0]);
  if (list === 'context') return <ContextDesk desk={desk} at={trail[1] ?? ''} pathOf={(id) => workshopPath(library.libraryId, DESK_WORDS.context, id)} placeHref={(e, at) => placeHref(desk, e, at)} ownerName={(e) => ownerName(desk, e, t)} />;
  if (list !== null) return <DeskQueue desk={desk} list={list} index={Number(trail[1] ?? '0') || 0} />;
  return <WorkshopHome desk={desk} />;
}

/* -- Where a thing opens ------------------------------------------------------------------------------------------------------------ */

/** A thing in the making: a sermon on its page, a series on its page, everything else in its editor. */
function itemHref(desk: SermonDesk, item: InProgress): string {
  const lib = desk.library.libraryId;
  if (item.kind === 'series') return structurePath(lib, item.entry.id);
  if (item.entry.kind === 'text' && desk.byId.has(item.entry.id)) return sermonPath(lib, item.entry.id);
  return viewPath('scriptorium', lib, item.entry.id);
}

/** Where a point or a correction is: the entry, the recording at its second. */
function placeHref(desk: SermonDesk, entry: LibEntry, at: number | null): string {
  const lib = desk.library.libraryId;
  /* a thing of a wider circle: a sermon on its page here (its marks stand there), everything else where it is read with what is added */
  if (entry.kind === ADDITION_KIND) return viewPath('scriptorium', lib, entry.id);
  if (desk.store.own(entry.id) === undefined && entry.kind !== 'text' && entry.kind !== 'delivery') return viewPath('scriptorium', lib, entry.id);
  if (entry.kind === 'node') { const project = ids(entry.data, 'project')[0]; return project === undefined ? viewPath('scriptorium', lib) : viewPath('scriptorium', lib, project, 'struktura', entry.id); }
  if (entry.kind === 'project') return desk.structures.some((m) => m.project.id === entry.id) ? structurePath(lib, entry.id) : viewPath('scriptorium', lib, entry.id);
  const place = placeOf(entry, desk.store);
  if (place.text === null) return viewPath('scriptorium', lib, entry.id);
  if (!desk.byId.has(place.text) && desk.store.get(place.text) !== undefined && entry.kind === 'text' && (place.delivery === null || desk.store.own(entry.id) !== undefined)) return viewPath('scriptorium', lib, entry.id);
  const href = sermonPath(lib, place.text, at !== null && place.delivery !== null ? 'transkrypt' : null, null, place.delivery);
  return withMoment(href, place.delivery === null ? null : at);
}

/** What an entry of the desk is, in a few words. */
function ownerName(desk: SermonDesk, entry: LibEntry, t: T): string {
  if (entry.kind === ADDITION_KIND) return t('workshop.queue.thingClosed');
  if (entry.kind === 'delivery') {
    const text = desk.store.get(ids(entry.data, 'texts')[0] ?? '');
    const date = str(entry.data, 'date');
    return [text === undefined ? '' : str(text.data, 'title'), date === '' ? '' : dateWords(date, t.lang)].filter((x) => x !== '').join(' · ') || t('common.untitled');
  }
  return str(entry.data, 'title') || t('common.untitled');
}

const lastWords = (at: string, t: T): string => (at === '' ? '' : t('workshop.inProgress.last', { date: fmtDate(new Date(at), { day: 'numeric', month: 'short', year: 'numeric' }, t.lang) }));

/* -- The home -------------------------------------------------------------------------------------------------------------------- */

function WorkshopHome({ desk }: { desk: SermonDesk }) {
  const t = useT();
  const { store, library } = desk;
  const lib = library.libraryId;
  const revision = store.revision;
  const [all, setAll] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rows = useMemo(() => inProgress(store, todayIso()), [store, revision]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lists = useMemo(() => deskLists(store), [store, revision]);
  const unread = useMemo(() => tasksLeft(reviewQueue(desk.sermons, desk.structures, store)), [desk.sermons, desk.structures, store]);
  const changed = desk.states === null ? [] : [...desk.states.entries()].filter(([, s]) => s === 'changed').map(([id]) => store.get(id)).filter((e): e is NonNullable<typeof e> => e !== undefined);
  const shown = all ? rows : rows.slice(0, FIRST);
  const anyDesk = DESK_LISTS.some((l) => lists[l].length > 0);

  return (
    <div className="ws-home" data-workshop={lib}>
      <section className="ws-section" data-workshop-part="in-progress">
        <h2 className="wk-h2">{t('workshop.inProgress.title')}</h2>
        {rows.length === 0 ? <p className="wk-empty">{t('workshop.inProgress.none')}</p> : (
          <ul className="lib-list">
            {shown.map((row) => (
              <li key={row.entry.id} data-in-progress={row.kind}>
                <a className="lib-row" href={itemHref(desk, row)}>
                  <span className="lib-row-title">{row.title || t('common.untitled')}</span>
                  <span className="lib-row-meta">
                    {[t(`workshop.kind.${row.kind}`), row.kind === 'next' && str(row.entry.data, 'date') !== '' ? dateWords(str(row.entry.data, 'date'), t.lang) : '', lastWords(row.lastAt, t)].filter((x) => x !== '').join(' · ')}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
        {rows.length > FIRST && <p className="ws-more"><button type="button" className="wk-link-btn" aria-expanded={all} onClick={() => setAll(!all)}>{all ? t('workshop.inProgress.fewer') : t('workshop.inProgress.all')}</button></p>}
      </section>

      {anyDesk && (
        <section className="ws-section ws-desk" data-workshop-part="desk">
          <h2 className="wk-h2">{t('workshop.desk.title')}</h2>
          <div className="ws-desk-lists">
            {DESK_LISTS.filter((l) => lists[l].length > 0).map((l) => (
              <div key={l} className="ws-desk-list" data-desk-list={l}>
                <h3 className="lib-section">{t(`workshop.desk.${l}.title`)} <span className="lib-count">{lists[l].length}</span></h3>
                <p className="lib-row-meta">{t(`workshop.desk.${l}.says`)}</p>
                <ul className="ws-peek">
                  {l === 'context' ? contextStops(lists.context, store).slice(0, PEEK).map((s) => (
                    <li key={s.id}><a className="wk-link" href={workshopPath(lib, DESK_WORDS.context, s.id)}>{ownerName(desk, s.entry, t)}</a> <span className="lib-row-meta">{s.notes.length}</span></li>
                  )) : lists[l].slice(0, PEEK).map((item, i) => (
                    <li key={`${l}-${i}`}><a className="wk-link" href={workshopPath(lib, DESK_WORDS[l], String(i))}>{peekWords(desk, item, t)}</a></li>
                  ))}
                </ul>
                <p><a className="wk-link" href={workshopPath(lib, DESK_WORDS[l])}>{t('workshop.desk.start')}</a></p>
              </div>
            ))}
          </div>
        </section>
      )}

      {desk.targets !== null && desk.targets.length > 0 && (desk.publications.size > 0 || library.writes) && (
        <section className="ws-section" data-workshop-part="publish">
          <h2 className="wk-h2">{t('workshop.publish.title')}</h2>
          <p>
            {changed.length === 0 ? t('workshop.publish.nothingChanged') : t('workshop.publish.changed', { titles: changed.slice(0, 3).map((e) => str(e.data, 'title') || t('common.untitled')).join(', ') })}
            {' '}<a className="wk-link" href={sermonsPath(lib, 'publish')}>{t('workshop.publish.open')}</a>
          </p>
        </section>
      )}

      {library.writes && (
        <section className="ws-section" data-workshop-part="add">
          <h2 className="wk-h2">{t('workshop.add.title')}</h2>
          <p className="wk-actions">
            <a className="wk-btn wk-btn-line" href={sermonsPath(lib, 'capture')}>{t('workshop.add.recording')}</a>
            <a className="wk-btn wk-btn-line" href={viewPath('scriptorium', lib, 'nowy', 'text')}>{t('workshop.add.text')}</a>
            <a className="wk-btn wk-btn-line" href={viewPath('scriptorium', lib, 'json')}>{t('workshop.add.import')}</a>
          </p>
          <p className="lib-row-meta">{t('workshop.add.tools')}</p>
        </section>
      )}

      <p className="ws-unread"><a className="wk-link" href={viewPath('library', 'polka', 'gdzie')}>{t('shelf.where')}</a></p>
      {unread > 0 && <p className="ws-unread"><a className="wk-link" href={reviewPath(lib)} data-workshop-unread={unread}>{t('workshop.unread', { count: unread })}</a></p>}
    </div>
  );
}

function peekWords(desk: SermonDesk, item: DeskPoint | DeskCorrection, t: T): string {
  if ('delivery' in item) return `${ownerName(desk, item.delivery, t)}: ${item.was || item.quote} → ${item.right}`;
  return `${ownerName(desk, item.entry, t)}: ${item.text}${item.at === null ? '' : ` (${timeText(item.at)})`}`;
}

/* -- One item at a time ------------------------------------------------------------------------------------------------------------ */

function DeskQueue({ desk, list, index }: { desk: SermonDesk; list: DeskList; index: number }) {
  const t = useT();
  const { store, library } = desk;
  const lib = library.libraryId;
  const revision = store.revision;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lists = useMemo(() => deskLists(store), [store, revision]);
  const items: readonly (DeskPoint | DeskCorrection)[] = lists[list];
  const at = Math.max(0, Math.min(index, items.length - 1));
  const item = items[at];
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  /** The correction (its key) for which „may everyone see it?" is being asked. */
  const [asking, setAsking] = useState('');

  const back = <p className="sh-crumbs"><a className="wk-link" href={viewPath('scriptorium', lib)}>{t('workshop.queue.back')}</a></p>;
  if (item === undefined) {
    return <div className="ws-queue" data-desk-queue={list} data-desk-left="0">{back}<h2 className="wk-h2">{t(`workshop.desk.${list}.title`)}</h2><p className="wk-note">{t('workshop.queue.nothing')}</p></div>;
  }
  const entry = 'delivery' in item ? item.delivery : item.entry;
  const added = item.addition;
  const itemKey = `${added?.id ?? entry.id}:${item.id}`;
  /* The wider circle a taken correction may go to: where the delivery lies, if I write there. */
  const wide = added === undefined || entry.kind !== 'delivery' ? undefined : store.homeOf(entry.id);
  const mayLetOut = wide !== undefined && wide !== store && writesIn(wide.libraryId);
  const saveAdded = async (how: { answer: string } | { correction: 'refuse' | 'here' | 'out' }): Promise<boolean> => {
    const live = store.own(added!.id);
    if (live === undefined) return false;
    try {
      if ('answer' in how) {
        await store.saveAll([{ id: live.id, kind: ADDITION_KIND, data: answerAdded(live.data, item.id, how.answer) }]);
      } else {
        const there = how.correction === 'out' ? wide?.own(entry.id) : undefined;
        if (how.correction === 'out' && there === undefined) return false;
        const next = settleAdded(live.data, item.id, how.correction, there?.data);
        const mine = await store.prepareSave(next.addition === null ? [] : [{ id: live.id, kind: ADDITION_KIND, data: next.addition }], next.addition === null ? [live.id] : []);
        await saveTogether(next.delivery === null || there === undefined || wide === undefined ? [mine]
          : [await wide.prepareSave([{ id: there.id, kind: there.kind, ...(there.key === undefined ? {} : { key: there.key }), data: next.delivery }]), mine]);
      }
      toast(t('workshop.queue.saved'), { kind: 'ok' });
      return true;
    } catch (e) { toast(e instanceof Error ? e.message : String(e), { kind: 'error' }); return false; }
  };
  /* The item at this place is now the next one: the list is read again after every answer. */
  const save = async (run: () => Promise<boolean>) => {
    setBusy(true);
    const ok = await run();
    setBusy(false);
    if (ok) { setAsking(''); setAnswer(''); if (at > 0 && at >= items.length - 1) window.location.hash = workshopPath(lib, DESK_WORDS[list], String(at - 1)); }
  };
  const live = () => store.get(entry.id) ?? entry;
  const reply = (words: string) => save(() => (added !== undefined ? saveAdded({ answer: words }) : desk.save([patchNode(live(), answerPatch(live().data, item.id, words))], t('workshop.queue.saved'))));
  const settle = (how: 'refuse' | 'here' | 'out') => save(() => (added !== undefined ? saveAdded({ correction: how }) : desk.save([patchNode(live(), correctionPatch(live().data, item.id, how !== 'refuse'))], t('workshop.queue.saved'))));
  const step = (n: number) => workshopPath(lib, DESK_WORDS[list], String(n));

  return (
    <div className="ws-queue" data-desk-queue={list} data-desk-left={items.length}>
      {back}
      <header className="sr-head">
        <h2 className="wk-h2">{t(`workshop.desk.${list}.title`)}</h2>
        <p className="sr-progress-words" role="status">{t('workshop.queue.of', { n: at + 1, count: items.length })}</p>
      </header>
      <article className="ws-item" data-desk-item={'delivery' in item ? item.id : `${entry.id}:${item.id}`} {...(added === undefined ? {} : { 'data-desk-addition': added.id })}>
        <p className="lib-row-meta">{ownerName(desk, entry, t)}{item.at !== null ? ` · ${timeText(item.at)}` : ''}{added !== undefined && <> · {t('workshop.queue.addedHere')} <CircleMark libraryId={lib} /></>}</p>
        {'delivery' in item ? (
          <>
            {item.quote !== '' && <blockquote className="ws-quote">{item.quote}</blockquote>}
            <p className="ws-change"><del>{item.was}</del> → <ins>{item.right}</ins></p>
          </>
        ) : <p className="ws-point">{item.text}</p>}
        <p><a className="wk-link" href={placeHref(desk, entry, item.at)} data-desk-open="">{item.at !== null ? t('workshop.queue.openAt', { time: timeText(item.at) }) : t('workshop.queue.open')}</a></p>
        {library.writes && ('delivery' in item && asking === itemKey && wide !== undefined ? (
          <div className="ws-ask" role="group" aria-label={t('workshop.queue.letOutAsk', { name: circleName(wide.libraryId) || t('circles.unnamed') })} data-desk-ask="">
            <p>{t('workshop.queue.letOutAsk', { name: circleName(wide.libraryId) || t('circles.unnamed') })}{openedLibraryRow(wide.libraryId)?.areaPublic === true && <> {t('workshop.queue.letOutPublic')}</>}</p>
            <p className="wk-actions">
              <button type="button" className="wk-btn" disabled={busy} autoFocus onClick={() => void settle('out')} data-desk-out="">{t('workshop.queue.letOut')}</button>
              <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => void settle('here')} data-desk-here="">{t('workshop.queue.keepHere')}</button>
              <button type="button" className="wk-link-btn" disabled={busy} onClick={() => setAsking('')}>{t('common.cancel')}</button>
            </p>
          </div>
        ) : 'delivery' in item ? (
          <p className="wk-actions">
            <button type="button" className="wk-btn" disabled={busy} onClick={() => { if (mayLetOut) setAsking(itemKey); else void settle('here'); }} data-desk-take="">{t('workshop.queue.take')}</button>
            <button type="button" className="wk-link-btn lib-danger-link" disabled={busy} onClick={() => void settle('refuse')} data-desk-refuse="">{t('workshop.queue.refuse')}</button>
          </p>
        ) : (
          <form className="wk-form" onSubmit={(e) => { e.preventDefault(); void reply(answer); }}>
            <label className="wk-field"><span>{t('workshop.queue.answer')}</span><textarea rows={3} value={answer} onChange={(e) => setAnswer(e.target.value)} /></label>
            <p className="wk-actions">
              <button type="submit" className="wk-btn" disabled={busy || answer.trim() === ''} data-desk-answer="">{t('workshop.queue.answerIt')}</button>
              <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => void reply('')} data-desk-done="">{t('workshop.queue.doneWithout')}</button>
            </p>
          </form>
        ))}
      </article>
      <p className="sm-pg-moves">
        {at > 0 && <a className="sm-move is-back" href={step(at - 1)}>‹ {t('workshop.queue.previous')}</a>}
        {at < items.length - 1 && <a className="sm-move is-next" href={step(at + 1)}>{t('workshop.queue.skip')} ›</a>}
      </p>
    </div>
  );
}
