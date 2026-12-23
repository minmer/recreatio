/**
 * EIN WYGŁOSZENIE SCHREIBEN (2026-10-21) — ein Kazanie, einmal gehalten.
 *
 * <code>
 *   Kazanie, Tag, Ort         welcher Text, wann, wo, für wen
 *   Nagranie                  Adresse (Datei, YouTube) — eine Datei spielt gleich hier
 *   Co z planu                je Punkt des Plans: powiedziane / krótko / pominięte,
 *                             die Zeit im Nagranie (⏱ nimmt sie aus dem Player), eine Uwaga
 *   Co doszło                 was gesagt wurde und nicht im Plan stand — mit Zeit und Platz
 *   Zapis                     das Gesagte, Wort für Wort (wer es hat)
 *   przez AI                  das Polecenie mit dem Plan und seinen Kennungen für den
 *                             eigenen Chat; die Antwort (JSON) geht in DIESES Formular
 * </code>
 *
 * Gespeichert wird von selbst, wie jeder Eintrag (`LibraryEditor.tsx`).
 *
 * 2026-12-23 — building blocks: „Co z planu" opens the blocks a text includes — the include point is a heading (a link to the
 * block's page, „said 2 of 3"), the block's points stand one level deeper with coverage ids `z5/t3`; a point the plan leaves
 * out shows only when it has coverage. Under the heading: the repeat warning (`sermons/blockUsage.ts`).
 */

import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';

import { rich, useT } from '../core/i18n';
import { keysFor } from '../core/ringOf';
import { WorkspaceError, whoIsThere } from '../core/session';
import { loadChildren } from '../areas/profile';
import { lessonMessage, postToClass, STATE_SIGN, stateOf } from '../areas/school';
import { selfOf } from '../roles/roles';
import { toast } from '../ui/dialogs';
import { areasNow } from '../workspace/viewData';
import { viewPath } from '../routes';
import { JsonPanel } from '../ui/JsonPanel';
import type { OpenLibrary } from '../library/library';
import { patchFromDoc } from '../library/libraryJson';
import { exportScriptorium, SCRIPTORIUM_SPEC } from './scriptoriumJson';
import { COVERAGE_STATES, ids, itemsOf, LESSON_STATES, str, type EntryData, type LibEntry } from '../library/libraryKinds';
import type { LibraryStore } from '../library/libraryStore';
import { FieldList } from '../library/LibraryFields';
import { MediaPlayer } from './SermonParts';
import {
  addedData, countsLine, COVERAGE_SIGN, coverageCounts, coverageData, coverageIndex, coverageOf, deliveryPlan, deliveryPrompt,
  deliveriesOf, mediaFile, pointLine, pointNumbers, timeText,
  type AddedItem, type CoverageItem, type CoverageState, type PlanPoint
} from './sermon';
import { RecordingsEditor } from './sermons/SermonEditors';
import { recordingsOf } from './sermons/sermonModel';
import { SermonPlayer, usePlayer, type OpenFile } from './sermons/SermonPlayer';
import { WritingArea } from './WritingTools';
/* 2026-12-23 — building blocks: coverage of a block's points one level under its include (`z5/t3`), the repeat warning. */
import { flatPlan, type FlatPoint } from './sermons/blocks';
import { coverageLayout, listenersOfDelivery, repeatsFor, type Repeat } from './sermons/blockUsage';
import { RepeatNote } from './sermons/blockPage/PlanBlocks';
import { outlineNumbers } from './sermons/blockPage/UsageTable';
import { blockPath } from './sermons/modes';
import { stationsIn } from './sermons/stations';
/* 0134 — die Lekcja in einer Klasse hat ihre Gestalt dort, wo auch die Schule sie zeigt. */
import '../areas/school.css';

/** „Co doszło", wie es im Formular steht — auch eine Zeile ohne Text (man hat sie gerade angelegt). */
const addedRows = (data: EntryData): AddedItem[] =>
  itemsOf(data, 'added').map((item) => ({ text: str(item, 'text'), at: str(item, 'at'), after: str(item, 'after') }));

/* -- 2026-12-23: the plan with its building blocks opened ------------------------------------------------------------- */

/** Each text of a delivery with its plan, blocks opened (`z5/t3`), points a block's use leaves out kept (marked `skipped`). */
const flatParts = (entry: LibEntry, store: LibraryStore): { text: LibEntry; points: FlatPoint[] }[] =>
  deliveryPlan(entry, store).map(({ text }) => ({ text, points: flatPlan(text, store, { keepSkipped: true }) }));
/** A point of the opened plan as a plan point (for the counts of C56). */
const asPoint = (p: FlatPoint): PlanPoint => ({ id: p.id, text: p.text, depth: p.depth, kind: p.kind === 'block' ? 'thought' : p.kind, note: '' });
/** The points coverage speaks about: no include points (their block's points stand for them), no points the plan leaves out. */
const countable = (points: readonly FlatPoint[]): FlatPoint[] => points.filter((p) => p.kind !== 'block' && !p.skipped);
const planPoints = (entry: LibEntry, store: LibraryStore): PlanPoint[] => flatParts(entry, store).flatMap((p) => countable(p.points)).map(asPoint);

/* -- Co z planu ------------------------------------------------------------------------------- */

function CoverageEditor({ store, library, entry, data, set, readOnly, now }: {
  store: LibraryStore;
  library: OpenLibrary;
  entry: LibEntry;
  data: EntryData;
  set: (patch: EntryData) => void;
  readOnly: boolean;
  /** Wo der Player gerade steht — `null`: kein Player. */
  now: (() => number | null) | null;
}) {
  const t = useT();
  /* 2026-12-23 — blocks opened: an include point is a heading, its block's points stand one level deeper (`z5/t3`) */
  const parts = flatParts(entry, store);
  const coverage = coverageOf(data);
  const index = coverageIndex(coverage);
  const shownOf = (points: readonly FlatPoint[]): FlatPoint[] => points.filter((p) => !p.skipped || index.has(p.id));
  const all = parts.flatMap((p) => countable(p.points)).map(asPoint);
  /* rows to mark, and coverage naming no row (an include point's own id too: shown and kept as unknown, never dropped) */
  const layout = coverageLayout(parts.flatMap((p) => p.points), coverage);
  const rows = layout.rows.map(asPoint);
  const orphans = layout.orphans;
  const counts = countsLine(coverageCounts(all, coverage, addedRows(data).filter((a) => a.text.trim() !== '')));
  const date = str(data, 'date');
  const place = str(data, 'place');
  const audience = str(data, 'audience');
  const revision = store.revision;
  /* the repeat warning: blocks of this delivery's texts already said to the same listeners */
  const repeats = useMemo((): Repeat[] => {
    const live = { ...entry, data };
    const stations = stationsIn(store);
    return parts.flatMap(({ text, points }) => (points.some((p) => p.kind === 'block') ? repeatsFor(text, listenersOfDelivery(live, text, store, stations), store, { stations }) : []));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.id, date, place, audience, revision, parts.map((p) => p.text.id).join()]);

  /* In der Reihenfolge des Plans gespeichert; Zeilen zu Punkten, die es nicht mehr gibt, bleiben hinten, bis man sie löscht. */
  const write = (byPoint: ReadonlyMap<string, CoverageItem>) => {
    const ordered = [...rows.map((p) => byPoint.get(p.id)), ...orphans.map((o) => byPoint.get(o.point))]
      .filter((item): item is CoverageItem => item !== undefined && (item.state !== '' || item.at !== '' || item.note.trim() !== ''));
    set({ coverage: ordered.map(coverageData) });
  };
  const change = (point: string, patch: Partial<CoverageItem>) => {
    const next = new Map(index);
    next.set(point, { ...(index.get(point) ?? { point, state: '', at: '', note: '' }), ...patch });
    write(next);
  };
  const markRest = (state: CoverageState) => {
    const next = new Map(index);
    for (const p of all) if ((index.get(p.id)?.state ?? '') === '') next.set(p.id, { ...(index.get(p.id) ?? { point: p.id, at: '', note: '' }), state });
    write(next);
  };

  if (parts.length === 0) {
    return (
      <section className="lib-cover" aria-label={t('scriptorium.delivery.coverage.label')}>
        <h2 className="wk-h2">{t('scriptorium.delivery.coverage.title')}</h2>
        <p className="lib-cover-lead">{t('scriptorium.delivery.coverage.pickFirst')}</p>
      </section>
    );
  }

  return (
    <section className="lib-cover" aria-label={t('scriptorium.delivery.coverage.label')}>
      <h2 className="wk-h2">{t('scriptorium.delivery.coverage.title')}</h2>
      {counts !== '' && <p className="lib-cover-lead">{counts}</p>}
      {parts.map(({ text, points: opened }) => {
        const points = shownOf(opened);
        const numbers = outlineNumbers(points);
        return (
          <div key={text.id} className="lib-cover-text-block">
            {parts.length > 1 && <h3 className="lib-section">{str(text.data, 'title') || t('common.untitled')}</h3>}
            {points.length === 0 ? (
              <p className="lib-cover-lead">
                {rich(t('scriptorium.delivery.coverage.noPlan'), { a: (s) => <a href={viewPath('scriptorium', library.libraryId, text.id)}>{s}</a> })}
              </p>
            ) : (
              <ol className="lib-cover-list">
                {points.map((p) => {
                  /* 2026-12-23 — an include point: the block as a heading, its points follow one level deeper */
                  if (p.kind === 'block') {
                    const inner = points.filter((x) => x.id.startsWith(`${p.id}/`) && x.kind !== 'block');
                    const said = inner.filter((x) => { const s = index.get(x.id)?.state ?? ''; return s === 'said' || s === 'short'; }).length;
                    return (
                      <li key={p.id} className={`lib-cover-row sb-cover-block is-d${p.depth}`} data-cover-include={p.id}>
                        <span className="lib-point-no">{numbers.get(p.id)}</span>
                        <span className="lib-cover-point">
                          <span className="wk-tag">{t('sermonBlocks.plan.blockKind')}</span>{' '}
                          {p.include === null ? pointLine(p.text, store, 240) : <a className="wk-link" href={blockPath(library.libraryId, p.include)}>{pointLine(p.text, store, 240) || t('common.untitled')}</a>}
                          <span className="sb-meta"> — {t('sermonBlocks.cover.said', { said, count: inner.length })}</span>
                        </span>
                        <RepeatNote repeats={repeats.filter((r) => r.via === p.id)} libraryId={library.libraryId} numbers={(r) => r.points.map((id) => numbers.get(`${r.via}/${id}`) ?? id).join(', ')} />
                      </li>
                    );
                  }
                  const item = index.get(p.id);
                  const state = item?.state ?? '';
                  return (
                    <li key={p.id} className={`lib-cover-row is-d${p.depth} is-${state === '' ? 'open' : state}`} data-cover-point={p.id}>
                      <span className="lib-point-no">{numbers.get(p.id)}</span>
                      <span className="lib-cover-point">
                        {pointLine(p.text, store, 240) || t('scriptorium.delivery.coverage.emptyPoint')}
                        {p.skipped && <span className="sb-meta"> — {t('sermonBlocks.cover.leftOut')}</span>}
                      </span>
                      <span className="wk-seg lib-cover-states" role="group" aria-label={t('scriptorium.delivery.coverage.how')}>
                        {COVERAGE_STATES.map((s) => (
                          <button key={s.value} type="button" disabled={readOnly} aria-pressed={state === s.value}
                            className={state === s.value ? `wk-seg-opt wk-seg-on is-${s.value}` : 'wk-seg-opt'}
                            onClick={() => change(p.id, { state: state === s.value ? '' : s.value })}>
                            <span aria-hidden="true">{COVERAGE_SIGN[s.value]}</span> {s.label}
                          </button>
                        ))}
                      </span>
                      <span className="lib-cover-time">
                        <input value={item?.at ?? ''} disabled={readOnly} placeholder={t('scriptorium.delivery.timePlaceholder')} aria-label={t('scriptorium.delivery.timeInRecording')} inputMode="numeric"
                          onChange={(e) => change(p.id, { at: e.target.value.trim() })} />
                        {now !== null && !readOnly && (
                          <button type="button" className="wk-link-btn" title={t('scriptorium.delivery.timeFromPlayerTitle')} aria-label={t('scriptorium.delivery.timeFromPlayer')}
                            onClick={() => { const s = now(); if (s !== null) change(p.id, { at: timeText(s), state: state === '' ? 'said' : state }); }}>⏱</button>
                        )}
                      </span>
                      <input className="lib-cover-note" value={item?.note ?? ''} disabled={readOnly} placeholder={t('scriptorium.delivery.coverage.notePlaceholder')}
                        aria-label={t('scriptorium.delivery.coverage.note')} onChange={(e) => change(p.id, { note: e.target.value })} />
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        );
      })}
      {!readOnly && all.length > 0 && (
        <div className="wk-actions">
          <button type="button" className="wk-link-btn" onClick={() => markRest('said')}>{t('scriptorium.delivery.coverage.restSaid')}</button>
          <button type="button" className="wk-link-btn" onClick={() => markRest('skipped')}>{t('scriptorium.delivery.coverage.restSkipped')}</button>
          {coverage.length > 0 && <button type="button" className="wk-link-btn" onClick={() => set({ coverage: [] })}>{t('scriptorium.delivery.coverage.clear')}</button>}
        </div>
      )}
      {orphans.length > 0 && (
        <p className="wk-warn">
          {t('scriptorium.delivery.coverage.orphans', { count: orphans.length })}{' '}
          {!readOnly && <button type="button" className="wk-link-btn" onClick={() => set({ coverage: coverage.filter((c) => !orphans.includes(c)).map(coverageData) })}>{t('scriptorium.delivery.coverage.removeThem')}</button>}
        </p>
      )}
    </section>
  );
}

/* -- Co doszło ---------------------------------------------------------------------------------- */

function AddedEditor({ store, entry, data, set, readOnly, now }: {
  store: LibraryStore;
  entry: LibEntry;
  data: EntryData;
  set: (patch: EntryData) => void;
  readOnly: boolean;
  now: (() => number | null) | null;
}) {
  const t = useT();
  const rows = addedRows(data);
  const points = planPoints(entry, store);
  const numbers = pointNumbers(points);
  const write = (next: readonly AddedItem[]) => set({ added: next.map(addedData) });
  const change = (at: number, patch: Partial<AddedItem>) => write(rows.map((row, i) => (i === at ? { ...row, ...patch } : row)));

  return (
    <section className="lib-cover" aria-label={t('scriptorium.delivery.added.title')}>
      <h2 className="wk-h2">{t('scriptorium.delivery.added.title')}</h2>
      {rows.length === 0 && <p className="lib-cover-lead">{t('scriptorium.delivery.added.lead')}</p>}
      {rows.length > 0 && (
        <ul className="lib-added-list">
          {rows.map((row, at) => (
            <li key={at} className="lib-added-row">
              <textarea rows={2} value={row.text} disabled={readOnly} placeholder={t('scriptorium.delivery.added.placeholder')} aria-label={t('scriptorium.delivery.added.title')}
                onChange={(e) => change(at, { text: e.target.value })} />
              <span className="lib-cover-time">
                <input value={row.at} disabled={readOnly} placeholder={t('scriptorium.delivery.timePlaceholder')} aria-label={t('scriptorium.delivery.timeInRecording')} onChange={(e) => change(at, { at: e.target.value.trim() })} />
                {now !== null && !readOnly && (
                  <button type="button" className="wk-link-btn" title={t('scriptorium.delivery.timeFromPlayerTitle')} aria-label={t('scriptorium.delivery.timeFromPlayer')}
                    onClick={() => { const s = now(); if (s !== null) change(at, { at: timeText(s) }); }}>⏱</button>
                )}
              </span>
              <select value={row.after} disabled={readOnly} aria-label={t('scriptorium.delivery.added.after')} onChange={(e) => change(at, { after: e.target.value })}>
                <option value="">{t('scriptorium.delivery.added.atEnd')}</option>
                {points.map((p) => <option key={p.id} value={p.id}>{t('scriptorium.delivery.added.afterPoint', { no: numbers.get(p.id) ?? '', text: pointLine(p.text, undefined, 50) })}</option>)}
              </select>
              {!readOnly && <button type="button" className="wk-link-btn lib-danger-link" aria-label={t('common.remove')} onClick={() => write(rows.filter((_, i) => i !== at))}>×</button>}
            </li>
          ))}
        </ul>
      )}
      {!readOnly && (
        <div className="wk-actions">
          <button type="button" className="wk-link-btn" onClick={() => { const s = now === null ? null : now(); write([...rows, { text: '', at: s === null ? '' : timeText(s), after: '' }]); }}>{t('scriptorium.delivery.added.add')}</button>
        </div>
      )}
    </section>
  );
}

/* -- 0134: eine Lekcja in einer Klasse ------------------------------------------------------------ */

interface ClassChoice { readonly areaId: string; readonly name: string }

/** Die Klassen im Bereich dieses Skryptorium (einer Szkoła) — `null`: wird gefragt. */
function useClasses(areaId: string): readonly ClassChoice[] | null {
  const t = useT();
  const [found, setFound] = useState<readonly ClassChoice[] | null>(null);
  useEffect(() => {
    let alive = true;
    void Promise.all([
      loadChildren(areaId).then((r) => r.children, () => []),
      areasNow().catch(() => [])
    ]).then(([children, areas]) => {
      if (!alive) return;
      const names = new Map(areas.map((a) => [a.areaId.toLowerCase(), a.name] as const));
      setFound(children.filter((c) => c.kind === 'class')
        .map((c) => ({ areaId: c.areaId.toLowerCase(), name: names.get(c.areaId.toLowerCase()) ?? t('scriptorium.delivery.lesson.classFallback') }))
        .sort((a, b) => a.name.localeCompare(b.name, t.locale, { numeric: true })));
    });
    return () => { alive = false; };
  }, [areaId, t]);
  return found;
}

/**
 * LEKCJA W KLASIE — nur, wo es Klassen gibt (im Skryptorium einer Szkoła) oder das Wygłoszenie schon
 * einer Klasse gehört: welche Klasse, wie es lief (geplant, gehalten, teilweise, nicht gehalten),
 * das Zadanie — und das Ganze als Nachricht in den Kanał der Klasse.
 */
function LessonSection({ store, library, data, set, readOnly }: {
  store: LibraryStore;
  library: OpenLibrary;
  data: EntryData;
  set: (patch: EntryData) => void;
  readOnly: boolean;
}) {
  const t = useT();
  const classes = useClasses(library.areaId);
  const [sending, setSending] = useState(false);
  const classArea = str(data, 'classArea').trim().toLowerCase();
  if (classes === null || (classes.length === 0 && classArea === '')) return null;
  const state = stateOf(data);

  const send = async () => {
    setSending(true);
    try {
      const who = await whoIsThere();
      if (who === null) throw new WorkspaceError(t('scriptorium.delivery.lesson.signIn'));
      const keys = await keysFor(who);
      const person = selfOf(keys.graph);
      if (keys.ring === null || person === null) throw new WorkspaceError(t('scriptorium.delivery.lesson.passwordFirst'));
      const text = store.get(ids(data, 'texts')[0] ?? '');
      await postToClass(keys.ring, {
        classAreaId: classArea, personId: person.id,
        text: lessonMessage({ date: str(data, 'date'), title: text === undefined ? null : str(text.data, 'title'), summary: str(data, 'summary'), homework: str(data, 'homework') })
      });
      toast(t('scriptorium.delivery.lesson.sent'), { kind: 'ok' });
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('scriptorium.delivery.lesson.sendFailed'), { kind: 'error' });
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="lib-cover sc-lesson" aria-label={t('scriptorium.delivery.lesson.title')} data-lesson-form="">
      <h2 className="wk-h2">{t('scriptorium.delivery.lesson.title')}</h2>
      <p className="lib-cover-lead">
        {t('scriptorium.delivery.lesson.lead')}
      </p>
      <label className="wk-field">
        <span>{t('scriptorium.delivery.lesson.class')}</span>
        <select value={classArea} disabled={readOnly} data-lesson-class="" onChange={(e) => set({ classArea: e.target.value })}>
          <option value="">{t('scriptorium.delivery.lesson.noClass')}</option>
          {classes.map((c) => <option key={c.areaId} value={c.areaId}>{c.name}</option>)}
          {classArea !== '' && !classes.some((c) => c.areaId === classArea) && <option value={classArea}>{t('scriptorium.delivery.lesson.otherClass')}</option>}
        </select>
      </label>
      {classArea !== '' && (
        <>
          <div className="wk-field">
            <span>{t('scriptorium.delivery.lesson.state')}</span>
            <span className="wk-seg sc-states" role="group" aria-label={t('scriptorium.delivery.lesson.state')}>
              {LESSON_STATES.map((s) => (
                <button key={s.value} type="button" disabled={readOnly} aria-pressed={state === s.value} data-lesson-state={s.value}
                  className={state === s.value ? `wk-seg-opt wk-seg-on is-${s.value}` : 'wk-seg-opt'}
                  onClick={() => set({ state: s.value })}>
                  <span aria-hidden="true">{STATE_SIGN[s.value]}</span> {s.label}
                </button>
              ))}
            </span>
          </div>
          <label className="wk-field">
            <span>{t('scriptorium.delivery.lesson.homework')}</span>
            <textarea rows={2} value={str(data, 'homework')} disabled={readOnly} placeholder={t('scriptorium.delivery.lesson.homeworkPlaceholder')} data-lesson-homework=""
              onChange={(e) => set({ homework: e.target.value })} />
          </label>
          {!readOnly && (
            <div className="wk-actions">
              <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={sending} data-lesson-send="" onClick={() => void send()}>
                {sending ? t('scriptorium.delivery.lesson.sending') : t('scriptorium.delivery.lesson.send')}
              </button>
              <span className="lib-cover-lead">{t('scriptorium.delivery.lesson.sendLead')}</span>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/* -- Das ganze Formular ------------------------------------------------------------------------- */

/** Dateien des Skryptorium im Formular — derselbe Player wie in „Opis“. */
function HostedRecordings({ store, data, media }: { store: LibraryStore; data: EntryData; media?: MutableRefObject<HTMLMediaElement | null> }) {
  const only = useMemo(() => ({ recordings: data.recordings }), [data.recordings]);
  const player = usePlayer(only);
  const openFile = useCallback<OpenFile>((ref) => store.openFile(ref), [store]);
  const handle = useMemo(() => (media === undefined ? player : { ...player, media }), [player, media]);
  return <SermonPlayer data={only} player={handle} openFile={openFile} />;
}

export function DeliveryForm({ store, library, entry, data, set, commit, readOnly }: {
  store: LibraryStore;
  library: OpenLibrary;
  /** Das Wygłoszenie, wie es gerade im Editor steht. */
  entry: LibEntry;
  data: EntryData;
  set: (patch: EntryData) => void;
  /** 2026-12-20 — sofort speichern (eine Datei liegt schon beim Dienst). */
  commit?: (patch: EntryData) => void;
  readOnly: boolean;
}) {
  const t = useT();
  const media = useRef<HTMLMediaElement | null>(null);
  const audio = str(data, 'audio');
  const video = str(data, 'video');
  /* 2026-12-20 — ein Nagranie als Datei dieses Skryptorium geht vor: seine Zeit zählt. */
  const hosted = recordingsOf(data).length > 0;
  const file = hosted || mediaFile(audio) !== null || mediaFile(video) !== null;
  const now = file ? () => (media.current === null ? null : media.current.currentTime) : null;

  return (
    <div className="lib-delivery-form">
      <LessonSection store={store} library={library} data={data} set={set} readOnly={readOnly} />
      <FieldList store={store} kind="delivery" data={data} set={set} readOnly={readOnly} only={['texts', 'date', 'occasion', 'place', 'audience', 'readings']} />

      <section className="lib-cover" aria-label={t('scriptorium.delivery.recording')}>
        <h2 className="wk-h2">{t('scriptorium.delivery.recording')}</h2>
        <FieldList store={store} kind="delivery" data={data} set={set} readOnly={readOnly} only={['duration']} />
        <RecordingsEditor store={store} data={data} set={set} commit={commit ?? set} readOnly={readOnly} />
        <HostedRecordings store={store} data={data} media={hosted ? media : undefined} />
        {(audio !== '' || video !== '') && (
          <div className="lib-recordings">
            {audio !== '' && <MediaPlayer url={audio} kind="audio" media={!hosted && mediaFile(audio) !== null ? media : undefined} />}
            {video !== '' && <MediaPlayer url={video} kind="video" media={!hosted && mediaFile(audio) === null && mediaFile(video) !== null ? media : undefined} />}
          </div>
        )}
        {file && <p className="lib-cover-lead">{t('scriptorium.delivery.listenHint')}</p>}
      </section>

      <CoverageEditor store={store} library={library} entry={entry} data={data} set={set} readOnly={readOnly} now={now} />
      <AddedEditor store={store} entry={entry} data={data} set={set} readOnly={readOnly} now={now} />

      <FieldList store={store} kind="delivery" data={data} set={set} readOnly={readOnly} only={['summary']} />

      <details className="wk-fold">
        <summary>{t('scriptorium.delivery.transcript')}</summary>
        <WritingArea store={store} value={str(data, 'transcript')} readOnly={readOnly}
          placeholder={t('scriptorium.delivery.transcriptPlaceholder')} onChange={(next) => set({ transcript: next })} />
      </details>

      {!readOnly && (
        <JsonPanel
          summary={t('scriptorium.delivery.ai.summary')}
          lead={t('scriptorium.delivery.ai.lead')}
          fileName={`wyglosznie-${str(data, 'date') || entry.id.slice(0, 8)}.json`}
          exportDoc={() => exportScriptorium(t('scriptorium.delivery.exportName'), [entry], store)}
          description={() => deliveryPrompt(entry, store)}
          preview={(doc) => {
            const found = patchFromDoc(doc, { id: entry.id, kind: 'delivery' }, store, SCRIPTORIUM_SPEC);
            if ('error' in found) return found;
            const all = planPoints(entry, store);
            const coverage = coverageOf(found.patch);
            const unknown = coverageLayout(flatParts(entry, store).flatMap((p) => p.points), coverage).orphans.length;
            return {
              lines: [...found.lines, ...(coverage.length > 0 ? [countsLine(coverageCounts(all, coverage, addedRows(found.patch)))] : [])],
              warnings: [...found.warnings, ...(unknown > 0 ? [t('scriptorium.delivery.ai.unknownPoints', { count: unknown })] : [])]
            };
          }}
          importLabel={t('scriptorium.delivery.ai.import')}
          onImport={async (doc) => {
            const found = patchFromDoc(doc, { id: entry.id, kind: 'delivery' }, store, SCRIPTORIUM_SPEC);
            if ('error' in found) throw new Error(found.error);
            set(found.patch);
            return { lines: [t('scriptorium.delivery.ai.imported')], warnings: found.warnings };
          }}
        />
      )}
    </div>
  );
}

/* -- Am Text: seine Wygłoszenia ------------------------------------------------------------------ */

export function DeliveriesBox({ store, library, text, readOnly }: { store: LibraryStore; library: OpenLibrary; text: LibEntry; readOnly: boolean }) {
  const t = useT();
  const list = deliveriesOf(text, store);
  const plan = countable(flatPlan(text, store)).map(asPoint);
  return (
    <section className="lib-box">
      <h2 className="lib-box-h">{t('scriptorium.delivery.box.title')}</h2>
      {list.length === 0 ? <p>{t('scriptorium.delivery.box.none')}</p> : (
        <ul className="lib-rel">
          {list.map((d) => {
            const counts = countsLine(coverageCounts(plan, coverageOf(d.data), addedRows(d.data).filter((a) => a.text.trim() !== '')));
            return (
              <li key={d.id}>
                <a href={viewPath('scriptorium', library.libraryId, d.id)}>{[str(d.data, 'date') || t('scriptorium.noDate'), str(d.data, 'occasion')].filter(Boolean).join(' · ')}</a>
                {counts !== '' && <span className="lib-row-meta"> — {counts}</span>}
              </li>
            );
          })}
        </ul>
      )}
      {!readOnly && <a className="wk-link-btn" href={viewPath('scriptorium', library.libraryId, 'nowy', 'delivery', `texts=${text.id}`)}>{t('scriptorium.delivery.box.add')}</a>}
    </section>
  );
}
