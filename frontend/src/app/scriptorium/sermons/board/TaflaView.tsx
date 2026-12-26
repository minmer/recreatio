/**
 * TAFLA — THE BOARD OF ONE SERMON (2026-12-23): the scene generated from the plan (`boardScene.ts`, kit `sermon`) drawn by the
 * scene module; ways (plan, each delivery, the article, own ways), compare, play, following the player, the layer „Do poprawki",
 * the side panel of a point. Used by the workspace sermon page and (without the author's layers) by the Lektorium.
 *
 * <code>
 *   ways         a strip of chips (the first way, solid) + „Porównaj z" (the second, dashed); „Odtwórz" flies the camera along
 *                the first way (◀ ▶, keys, a tap on a station); an own way is recorded by tapping cards („Nowa droga")
 *   recording    while the page's player plays a delivery (`usePlayerNow`), its way is shown and played and the step is the
 *                point spoken now (`taflaModel.followAt`); a station or ◀ ▶ of that way moves the recording there
 *   phone        under 40rem the board is square (1000 × 1000: the radial board is round, a tall one would only add empty space); pins (kept in the landscape units) are placed at the same
 *                place relative to the board and moved only on the landscape board; the point's panel is a bottom sheet
 *   author       drags cards (pins, saved once the hand rests: one save of the text with the merged board), the layer
 *                „Do poprawki" (notes beside their points, filter by kind, a click on a note flies there; "done" may change the
 *                plan — `taflaModel.ts` says how per kind — with undo in the toast), own ways, the generated layout again
 *   readers      (author = false) see the board, the ways and the panel: no notes, no pins, no editing
 * </code>
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import type { MediaRef } from '../../../cogita/schema';
import { str, type EntryData, type LibEntry } from '../../../library/libraryKinds';
import type { SaveInput } from '../../../library/libraryStore';
import { LiveDrawing } from '../../../pages/motion/LiveDrawing';
import { toast } from '../../../ui/dialogs';
import { useWidth } from '../../../ui/useWidth';
import { flatPlan, includersOf } from '../blocks';
import { usedIn } from '../blockUsage';
import { NOTE_KINDS, notesOf, readBoard, type ImproveNote } from '../boardData';
import { deliveryAt, pointRows } from '../page/pageModel';
import { deliveryNames, PointPanel, useArticle } from '../page/SermonViews';
import { pictureOfText } from '../picture';
import { SeriesPicture } from '../pictures/SeriesPicture';
import { usePlayerBus, usePlayerNow } from '../playerBus';
import { placesOf, type Correction, type SermonLook } from '../sermonModel';
import { sermonScene, tonesFor, wayOf, type BoardSceneWay } from './boardScene';
import { SceneRefLook } from './sceneRef';
import { NoteAdd, NoteList, type NoteAct } from './TaflaNotes';
import {
  addNote, addWay, applyNote, restoreWay, wayItem, type NoteResult, followAt, LANDSCAPE, notePublic, notesSeen, NOTES_WAY, pinsIn, placeFreeIdentity, pointEntries, PHONE, removeWay, sceneText,
  stationsOf, undoNote, withPins
} from './taflaModel';

export interface TaflaProps {
  readonly text: LibEntry;
  readonly look: SermonLook;
  /** Its deliveries, newest first. */
  readonly deliveries: readonly LibEntry[];
  /** The chosen point (`z5/t3`) — kept across the four views. */
  readonly point: string | null;
  readonly onPoint: (id: string | null) => void;
  /** The author's layers and editing (pins, links, groups, notes); `false` for readers. */
  readonly author: boolean;
  readonly save?: (inputs: readonly SaveInput[]) => Promise<boolean>;
  readonly openFile?: (ref: MediaRef) => Promise<string | null>;
  /** Where a point's other places lead (Cogita entry, block, chapter …): an address, or null. */
  /** 2026-12-26 — context notes by plan point: named under the board (never drawn into it), a tap opens them in the point's panel. */
  readonly contexts?: ReadonlyMap<string, readonly Correction[]>;
  readonly hrefOf?: (what: { readonly kind: 'text' | 'block' | 'entry'; readonly id: string; readonly point?: string }) => string | null;
}

/** Narrower than this (px), the board is square and the panel is a bottom sheet. */
const NARROW = 640;
/** The hand rests this long before dragged cards are saved (ms). */
const PIN_REST = 900;

type Pins = Record<string, { x: number; y: number }>;

export function TaflaView({ text, look, deliveries, point, onPoint, author, save, openFile, hrefOf, contexts }: TaflaProps) {
  const t = useT();
  const [box, width] = useWidth();
  const narrow = width > 0 && width < NARROW;
  const size = narrow ? PHONE : LANDSCAPE;
  const writes = author && save !== undefined;
  const canPin = writes && !narrow;
  const revision = look.revision ?? 0;

  /*
   * ONE WRITE QUEUE: every change is an updater of the text's data, applied to the newest data only after the save before it
   * settled (a dragged card and a note acted on within a moment never overwrite each other). `head` is the newest data: the
   * text as given, or what this board saved last (until the given text changes).
   */
  const latest = useRef(text);
  latest.current = text;
  const head = useRef<{ prop: EntryData; data: EntryData }>({ prop: text.data, data: text.data });
  if (head.current.prop !== text.data) head.current = { prop: text.data, data: text.data };
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const [busy, setBusy] = useState(false);
  /** Queues a change; `update` returns the new data, or `null` (nothing to save). Resolves `true` once saved. */
  const write = useCallback((update: (data: EntryData) => EntryData | null): Promise<boolean> => {
    const run = queue.current.then(async () => {
      if (save === undefined) return false;
      const data = update(head.current.data);
      if (data === null) return false;
      const e = latest.current;
      setBusy(true);
      try {
        const ok = await save([{ id: e.id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }), data }]);
        if (ok) head.current = { prop: head.current.prop, data };
        else toast(t('sermonBoard.saveFailed'), { kind: 'error' });
        return ok;
      } catch {
        toast(t('sermonBoard.saveFailed'), { kind: 'error' });
        return false;
      } finally { setBusy(false); }
    });
    queue.current = run.catch(() => false);
    return run;
  }, [save, t]);
  /**
   * A change with „Cofnij" in its toast. `change` makes the new data (and remembers what it needs to be undone); `undo` makes the
   * data back from what is there THEN — `null`: it cannot be undone any more (said in a toast).
   */
  const withUndo = useCallback(async (change: (data: EntryData) => EntryData | null, said: () => string, undo: (now: EntryData) => EntryData | null, after?: () => void): Promise<boolean> => {
    if (!(await write(change))) return false;
    after?.();
    toast(said(), {
      action: {
        label: t('sermonBoard.undo'),
        run: () => {
          let stale = false;
          void write((now) => { const back = undo(now); if (back === null) stale = true; return back; }).then((ok) => {
            if (ok) { after?.(); toast(t('sermonBoard.undone')); } else if (stale) toast(t('sermonBoard.undoStale'), { kind: 'error' });
          });
        }
      }
    });
    return true;
  }, [write, t]);

  /* -- the layer „Do poprawki" --------------------------------------------------------------------------------------------- */
  const [layer, setLayer] = useState(false);
  const [kinds, setKinds] = useState<ReadonlySet<string>>(() => new Set(NOTE_KINDS));
  const [closed, setClosed] = useState(false);
  const notesOn = author && layer;
  const allNotes = useMemo(() => (author ? notesOf(text.data) : []), [author, text.data]);
  const openCount = allNotes.filter((n) => n.state === 'open').length;
  const shownNotes = useMemo(() => allNotes.filter((n) => kinds.has(n.kind) && (closed || n.state === 'open')), [allNotes, kinds, closed]);

  /* -- pins ------------------------------------------------------------------------------------------------------------------ */
  const [pending, setPending] = useState<Pins>({});
  const pendingRef = useRef(pending);
  pendingRef.current = pending;
  const [gen, setGen] = useState(0);
  const pinTimer = useRef<number | null>(null);
  useEffect(() => () => { if (pinTimer.current !== null) window.clearTimeout(pinTimer.current); }, []);
  const storedPins = useMemo(() => readBoard(text.data).pins, [text.data]);
  const scenePins = useMemo(() => (narrow ? pinsIn(size, { ...storedPins, ...pending }) : pending), [narrow, size, storedPins, pending]);

  /* -- the scene ----------------------------------------------------------------------------------------------------------- */
  const drawn = useMemo(() => sceneText(text, { kinds: notesOn ? kinds : null, closed, notesWay: notesOn ? t('sermonBoard.notes.way') : null }), [text, notesOn, kinds, closed, t]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const scene = useMemo(() => sermonScene(drawn, look, { author: canPin, ownNotes: writes, pins: scenePins, notes: notesOn ? (closed ? 'all' : 'open') : 'none', deliveries, size }), [drawn, look, revision, canPin, writes, scenePins, notesOn, closed, deliveries, size]);
  const identity = useMemo(() => placeFreeIdentity(scene, gen), [scene, gen]);
  const shownDrawing = useMemo(() => (notesOn ? notesSeen(scene) : scene.drawing), [notesOn, scene]);
  const names = useMemo(() => deliveryNames(deliveries, t), [deliveries, t]);
  const ways = useMemo(() => scene.ways.filter((w) => !(w.kind === 'own' && w.of === NOTES_WAY)), [scene.ways]);
  const notesWay = notesOn ? wayOf(scene, 'own', NOTES_WAY) : undefined;
  const wayName = (w: BoardSceneWay): string => (w.kind === 'delivery' && w.of !== null ? names.get(w.of) ?? w.name : w.name);

  /* -- the point's rows (as the page's other views) ------------------------------------------------------------------------- */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const flat = useMemo(() => flatPlan(text, look, { keepSkipped: true }), [text, look, revision]);
  const dels = useMemo(() => { const order = flat.map((p) => p.id); return deliveries.map((d) => deliveryAt(d, order)); }, [flat, deliveries]);
  const rowMap = useMemo(() => new Map(pointRows(flat, dels).map((r) => [r.point.id, r])), [flat, dels]);
  const art = useArticle(str(text.data, 'body'), look);
  const pointName = useCallback((id: string): string => {
    const r = rowMap.get(id);
    return r === undefined ? id : `${r.number} ${(r.point.short || r.point.text).replace(/\s+/g, ' ').trim().slice(0, 40)}`;
  }, [rowMap]);

  /* -- ways, play, compare ------------------------------------------------------------------------------------------------- */
  const [first, setFirst] = useState<string | null>(null);
  const [second, setSecond] = useState<string | null>(null);
  const [play, setPlay] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [follow, setFollow] = useState(true);
  const [taking, setTaking] = useState<string[] | null>(null);
  const [wayName0, setWayName0] = useState('');
  const known = (id: string | null): string | null => (id !== null && scene.ways.some((w) => w.id === id) ? id : null);
  const a = known(first);
  const b = known(second) === a ? null : known(second);
  const played = known(play);

  /* the recording: its way follows the time */
  const now = usePlayerNow();
  const bus = usePlayerBus();
  const spoken = useMemo(() => {
    if (!follow || now.delivery === null || !now.playing) return null;
    const d = deliveries.find((x) => x.id === now.delivery);
    return d === undefined ? null : followAt(scene, d, now.seconds);
  }, [follow, now.delivery, now.playing, now.seconds, deliveries, scene]);
  useEffect(() => {
    if (spoken === null) return;
    setFirst(spoken.way);
    setPlay(spoken.way);
    setStep(spoken.index);
  }, [spoken?.way, spoken?.index]); // eslint-disable-line react-hooks/exhaustive-deps

  const deliveryOfWay = (wayId: string): LibEntry | undefined => {
    const w = scene.ways.find((x) => x.id === wayId);
    return w?.kind === 'delivery' ? deliveries.find((d) => d.id === w.of) : undefined;
  };
  const onStep = (i: number) => {
    setStep(i);
    /* ◀ ▶ while that recording plays: the recording goes there too */
    const d = played === null ? undefined : deliveryOfWay(played);
    if (d !== undefined && bus !== null && now.playing && now.delivery === d.id) { const s = stationsOf(scene, d)[i]; if (s !== undefined) bus.play(d.id, s.from); }
  };
  const onStation = (wayId: string, i: number) => {
    const d = deliveryOfWay(wayId);
    if (d === undefined || bus === null) return;
    const listening = now.playing && now.delivery === d.id;
    if (!listening && played === wayId) return;
    const s = stationsOf(scene, d)[i];
    if (s !== undefined) bus.play(d.id, s.from);
  };

  /* -- taps ---------------------------------------------------------------------------------------------------------------- */
  const [noteFocus, setNoteFocus] = useState<string | null>(null);
  const onThing = (id: string | null) => {
    const key = id === null ? null : scene.pointOf[id] ?? null;
    if (taking !== null) {
      if (key !== null && rowMap.has(key)) setTaking([...taking, key]);
      return;
    }
    if (key === null) { onPoint(null); return; }
    if (key.startsWith('note:')) {
      const n = allNotes.find((x) => x.id === key.slice(5));
      if (n !== undefined) { setNoteFocus(n.id); onPoint(n.point); }
      return;
    }
    if (rowMap.has(key)) { setNoteFocus(null); onPoint(key); }
  };
  const flyToNote = (n: ImproveNote) => {
    setNoteFocus(n.id);
    onPoint(n.point);
    if (notesWay === undefined) return;
    const i = notesWay.points.indexOf(`note:${n.id}`);
    if (i >= 0) { setPlay(notesWay.id); setStep(i); }
  };

  /* -- pins: dragged, kept, saved once the hand rests --------------------------------------------------------------------------- */
  const onPin = (id: string, at: { readonly x: number; readonly y: number }) => {
    const key = scene.pointOf[id];
    if (!canPin || key === undefined || key.startsWith('note:')) return; // i18n-ignore
    setPending((p) => ({ ...p, [key]: { x: at.x, y: at.y } }));
    if (pinTimer.current !== null) window.clearTimeout(pinTimer.current);
    pinTimer.current = window.setTimeout(() => {
      pinTimer.current = null;
      const sent = pendingRef.current;
      if (Object.keys(sent).length === 0) return;
      void write((d) => withPins(d, sent)).then((ok) => {
        if (ok) setPending((p) => Object.fromEntries(Object.entries(p).filter(([k, v]) => sent[k] !== v)));
      });
    }, PIN_REST);
  };
  const resetLayout = () => {
    if (pinTimer.current !== null) { window.clearTimeout(pinTimer.current); pinTimer.current = null; }
    setPending({});
    let before: Pins = {};
    void withUndo((d) => { before = { ...readBoard(d).pins }; return withPins(d, null); }, () => t('sermonBoard.layout.resetDone'),
      (cur) => withPins(withPins(cur, null), before), () => setGen((g) => g + 1));
  };

  /* -- notes acted on ----------------------------------------------------------------------------------------------------------- */
  const onAct = (act: NoteAct) => {
    if (act.type === 'public') { void write((d) => notePublic(d, act.note.id, act.shown)); return; }
    let before: EntryData = {};
    let done: NoteResult | null = null;
    void withUndo(
      (d) => { before = d; done = applyNote(d, act.note.id, act.state, act.plan); return done.data; },
      () => (done === null || done.change === null
        ? t(act.state === 'done' ? 'sermonBoard.notes.toast.done' : act.state === 'dropped' ? 'sermonBoard.notes.toast.dropped' : 'sermonBoard.notes.toast.open')
        : t(`sermonBoard.notes.toast.${done.change}`, { id: done.added ?? '' })),
      (cur) => (done === null ? null : undoNote(cur, before, done, act.note.id))
    );
  };
  const onAddNote = async (n: { kind: string; text: string; sentence: string }): Promise<boolean> => {
    if (point === null) return false;
    const at = point;
    const ok = await write((d) => addNote(d, { kind: n.kind, point: at, text: n.text, sentence: n.sentence }));
    if (ok) toast(t('sermonBoard.notes.toast.added'));
    return ok;
  };

  /* -- own ways --------------------------------------------------------------------------------------------------------------- */
  const saveWay = async () => {
    if (taking === null || taking.length === 0) return;
    const stations = taking;
    const name = wayName0.trim();
    if (await write((d) => addWay(d, name || t('sermonBoard.ways.newName', { n: readBoard(d).ways.length + 1 }), stations).data)) { setTaking(null); setWayName0(''); toast(t('sermonBoard.ways.saved')); }
  };
  const ownOfA = a === null ? undefined : ways.find((w) => w.id === a && w.kind === 'own');
  const deleteWay = () => {
    if (ownOfA?.of == null) return;
    const id = ownOfA.of;
    let removed: Record<string, unknown> | null = null;
    setFirst(null);
    void withUndo((d) => { removed = wayItem(d, id); return removeWay(d, id); }, () => t('sermonBoard.ways.removed'), (cur) => (removed === null ? null : restoreWay(cur, removed)));
  };

  /* -- what is drawn -------------------------------------------------------------------------------------------------------- */
  const shownWays = played !== null && played !== a && played !== notesWay?.id ? [played, ...(a === null ? [] : [a])].slice(0, 2) : [a, b].filter((x): x is string => x !== null);
  const tones = useMemo(() => {
    const by: Record<string, string> = {};
    for (const p of taking ?? []) by[p] = 'hi';
    if (spoken !== null) by[spoken.point] = 'hi';
    if (point !== null) by[point] = 'chosen';
    const out = tonesFor(scene, by);
    if (noteFocus !== null && scene.thingOf[`note:${noteFocus}`] !== undefined) out[scene.thingOf[`note:${noteFocus}`]!] = 'chosen';
    return out;
  }, [scene, taking, spoken, point, noteFocus]);

  const row = point === null ? undefined : rowMap.get(point);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const counts = useMemo(() => usedIn(look), [look, revision]);
  const blockId = row === undefined ? null : row.point.include ?? row.point.block?.id ?? null;
  const block = blockId === null || row === undefined ? null : {
    title: row.point.include !== null ? row.point.text : row.point.block?.title ?? '',
    href: hrefOf?.({ kind: 'block', id: blockId }) ?? null,
    used: counts.get(blockId) ?? includersOf(blockId, look).length
  };
  const alsoIn = useMemo(() => (blockId === null ? [] : includersOf(blockId, look).filter((e) => e.id !== text.id)), [blockId, look, text.id, revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const entries = useMemo(() => (row === undefined ? [] : pointEntries(row.point.text, look)), [row, look]);
  const pointNotes = row === undefined || !author ? [] : allNotes.filter((n) => n.point === row.point.id && (n.state === 'open' || n.id === noteFocus));
  const picture = useMemo(() => pictureOfText(text, placesOf(text.id, look), look), [text, look, revision]); // eslint-disable-line react-hooks/exhaustive-deps

  const panel: ReactNode = row === undefined ? null : (
    <div className="tf-panel" data-board-panel={row.point.id}>
      <PointPanel row={row} dels={dels} names={names} art={art} notes={null} block={block} contexts={contexts?.get(row.point.id) ?? []} look={look} onClose={() => { setNoteFocus(null); onPoint(null); }} />
      {entries.length > 0 && (
        <section className="tf-panel-part">
          <h4 className="lib-h">{t('sermonBoard.panel.entries')}</h4>
          <ul className="tf-links">
            {entries.map((e) => {
              const href = e.entry === null ? null : hrefOf?.({ kind: 'entry', id: e.entry.id }) ?? null;
              return <li key={e.key}>{href === null ? <span>{e.title}</span> : <a className="wk-link" href={href}>{e.title}</a>}</li>;
            })}
          </ul>
        </section>
      )}
      {alsoIn.length > 0 && (
        <section className="tf-panel-part">
          <h4 className="lib-h">{t('sermonBoard.panel.alsoIn')}</h4>
          <ul className="tf-links">
            {alsoIn.map((e) => {
              const href = hrefOf?.({ kind: 'text', id: e.id }) ?? null;
              const title = str(e.data, 'title') || t('sermonBoard.panel.untitled');
              return <li key={e.id}>{href === null ? <span>{title}</span> : <a className="wk-link" href={href}>{title}</a>}{str(e.data, 'date') !== '' && <span className="lib-meta"> · {str(e.data, 'date')}</span>}</li>;
            })}
          </ul>
        </section>
      )}
      {author && (
        <div className="tf-panel-part">
          {pointNotes.length > 0 && <NoteList notes={pointNotes} data={text.data} names={names} pointName={pointName} {...(writes ? { onAct } : {})} busy={busy} title={t('sermonBoard.panel.notes')} />}
          {writes && <NoteAdd onAdd={onAddNote} busy={busy} />}
        </div>
      )}
    </div>
  );

  return (
    <SceneRefLook.Provider value={look}>
      <div className="tf-tafla" ref={box} data-narrow={narrow ? '' : undefined} data-board-layer={notesOn ? 'notes' : undefined} aria-label={t('sermonBoard.label')} role="region">
        <Toolbar ways={ways} wayName={wayName} a={a} b={b} played={played} follow={follow} canFollow={bus !== null && ways.some((w) => w.kind === 'delivery')}
          onA={(id) => { setFirst(id); if (played !== null && played !== notesWay?.id) setPlay(id); setStep(0); }}
          onB={setSecond} onPlay={() => { setPlay(a ?? ways[0]?.id ?? null); setStep(0); }} onStop={() => setPlay(null)} onFollow={setFollow} />
        {author && (
          <div className="tf-tools">
            <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" aria-pressed={layer} title={t('sermonBoard.notes.layerSays')} onClick={() => { setLayer(!layer); if (layer && played === notesWay?.id) setPlay(null); }}>
              {t('sermonBoard.notes.layerCount', { count: openCount })}
            </button>
            {writes && taking === null && <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" onClick={() => { setTaking([]); setPlay(null); }}>{t('sermonBoard.ways.record')}</button>}
            {writes && ownOfA !== undefined && taking === null && <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" disabled={busy} onClick={deleteWay}>{t('sermonBoard.ways.remove')}</button>}
            {canPin && Object.keys(storedPins).length > 0 && <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" disabled={busy} title={t('sermonBoard.layout.resetSays')} onClick={resetLayout}>{t('sermonBoard.layout.reset')}</button>}
            {writes && <span className="tf-hint">{canPin ? t('sermonBoard.layout.moveHint') : t('sermonBoard.layout.phoneHint')}</span>}
          </div>
        )}
        {notesOn && (
          <div className="tf-filter" role="group" aria-label={t('sermonBoard.notes.kinds')}>
            {NOTE_KINDS.map((k) => {
              const n = allNotes.filter((x) => x.kind === k && (closed || x.state === 'open')).length;
              return (
                <button key={k} type="button" className="tf-chip" data-kind={k} aria-pressed={kinds.has(k)} onClick={() => { const next = new Set(kinds); if (next.has(k)) next.delete(k); else next.add(k); setKinds(next); }}>
                  {t(`libraryKinds.improveKinds.${k}`)} <span className="tf-chip-n">{n}</span>
                </button>
              );
            })}
            <label className="wk-check tf-closed"><input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} /><span>{t('sermonBoard.notes.closed')}</span></label>
          </div>
        )}
        {taking !== null && (
          <div className="tf-take" role="status">
            <span>{t('sermonBoard.ways.recordSays')} {t('sermonBoard.ways.recordCount', { count: taking.length })}</span>
            <input type="text" className="tf-take-name" value={wayName0} placeholder={t('sermonBoard.ways.recordName')} aria-label={t('sermonBoard.ways.recordName')} onChange={(e) => setWayName0(e.target.value)} />
            <button type="button" className="wk-btn wk-btn-small" disabled={busy || taking.length === 0} onClick={() => { void saveWay(); }}>{t('sermonBoard.ways.recordSave')}</button>
            <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" disabled={taking.length === 0} onClick={() => setTaking(taking.slice(0, -1))}>{t('sermonBoard.ways.recordUndo')}</button>
            <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" onClick={() => setTaking(null)}>{t('sermonBoard.ways.cancel')}</button>
          </div>
        )}
        {/* the board keeps its whole width (its words show by the width): the point's panel floats over it, on a phone it is a sheet */}
        <div className="tf-stage">
          {openFile !== undefined && <SeriesPicture at={picture} size="background" openFile={openFile} />}
          <LiveDrawing drawing={shownDrawing} identity={identity} roam locked={!canPin || played !== null} bare={played === null}
            ways={shownWays} play={played} step={played === null ? null : step} onStep={onStep}
            tones={tones} onThing={onThing} onPin={onPin} onStation={onStation} />
          {!narrow && panel !== null && <aside className="tf-float" aria-label={t('sermonBoard.panel.label')}>{panel}</aside>}
        </div>
        {contexts !== undefined && contexts.size > 0 && (
          <div className="tf-context" role="group" aria-label={t('sermonPage.context.title')}>
            {[...contexts].map(([id, list]) => (
              <button key={id} type="button" className="sm-context-mark" aria-pressed={point === id} onClick={() => onPoint(point === id ? null : id)} data-context-point={id}>
                {t('sermonPage.context.mark', { count: list.length })}: {pointName(id)}
              </button>
            ))}
          </div>
        )}
        {notesOn && <NoteList notes={shownNotes} data={text.data} names={names} pointName={pointName} {...(writes ? { onAct } : {})} onFly={flyToNote} busy={busy} title={t('sermonBoard.notes.list')} />}
        {narrow && panel !== null && <aside className="tf-sheet" aria-label={t('sermonBoard.panel.label')}>{panel}</aside>}
      </div>
    </SceneRefLook.Provider>
  );
}

/** The strip of ways: the first (chips), the second (compare), play, follow. */
function Toolbar({ ways, wayName, a, b, played, follow, canFollow, onA, onB, onPlay, onStop, onFollow }: {
  ways: readonly BoardSceneWay[];
  wayName: (w: BoardSceneWay) => string;
  a: string | null;
  b: string | null;
  played: string | null;
  follow: boolean;
  canFollow: boolean;
  onA: (id: string | null) => void;
  onB: (id: string | null) => void;
  onPlay: () => void;
  onStop: () => void;
  onFollow: (on: boolean) => void;
}) {
  const t = useT();
  return (
    <div className="tf-bar">
      <div className="tf-ways" role="group" aria-label={t('sermonBoard.ways.label')}>
        <button type="button" className="tf-chip" aria-pressed={a === null} onClick={() => onA(null)}>{t('sermonBoard.ways.none')}</button>
        {ways.map((w) => (
          <button key={w.id} type="button" className="tf-chip" data-way={w.id} data-way-kind={w.kind} data-role={w.id === a ? 'a' : w.id === b ? 'b' : undefined}
            aria-pressed={w.id === a} onClick={() => onA(w.id === a ? null : w.id)}>
            {wayName(w)}
          </button>
        ))}
      </div>
      <div className="tf-acts">
        {ways.length > 1 && a !== null && (
          <label className="tf-compare" title={t('sermonBoard.ways.compareSays')}>
            <span>{t('sermonBoard.ways.compare')}</span>
            <select value={b ?? ''} onChange={(e) => onB(e.target.value === '' ? null : e.target.value)} data-role={b === null ? undefined : 'b'}>
              <option value="">{t('sermonBoard.ways.compareNone')}</option>
              {ways.filter((w) => w.id !== a).map((w) => <option key={w.id} value={w.id}>{wayName(w)}</option>)}
            </select>
          </label>
        )}
        {played === null
          ? <button type="button" className="wk-btn wk-btn-small" disabled={ways.length === 0} title={t('sermonBoard.ways.playSays')} onClick={onPlay}>▶ {t('sermonBoard.ways.play')}</button>
          : <button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={onStop}>■ {t('sermonBoard.ways.stop')}</button>}
        {canFollow && <label className="wk-check tf-follow" title={t('sermonBoard.ways.followSays')}><input type="checkbox" checked={follow} onChange={(e) => onFollow(e.target.checked)} /><span>{t('sermonBoard.ways.follow')}</span></label>}
      </div>
    </div>
  );
}
