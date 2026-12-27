/**
 * 2026-12-25 — EDYCJA, THE EDITOR OF A SESSION (documentation/CANTORIUM.md "Editor"): the piano roll of every track (the selected one
 * in front, the others dimmed), the tools, the suggestions, the macros, takes and comping, doubles, the renderers' report, listening
 * with A/B — and unlimited undo kept with the take. The address may name the track to open (`…/edycja/<track>`).
 *
 *   EditMode     makes what lives as long as the screen: the analyses across the session (`desk.ts`), the sound (`sound.ts`) and
 *                the player registered with the session's transport (`player.ts`);
 *   EditScreen   one take edited at a time (`takeEditor.ts`), everything else derived (`assemble.ts`), keys (`keys.ts`).
 *
 * A take that sits off its written notes as a whole (the analysis' `placement`) gets a note below the roll that moves it
 * (`PlacementNote.tsx`): the take is analysed again where it sits then, and the render workers load it anew.
 *
 * What goes on is always said (decision 49): the line "you hear now" beside Play (`HearingLine.tsx`), the overview of a voice's four
 * steps (`FlowPanel.tsx`), why a take plays a phrase (`TakesPanel.tsx`, `compWhy.ts`) and every correction before and after
 * (`ChangesPanel.tsx`); a phrase or a note can be tried alone (`listenTo`).
 *
 * On a phone (narrow): listening and the suggestions (accept, reject) work; the roll is for looking; detailed editing shows a calm
 * note. Without write access nothing changes, everything can be heard and seen. No DSP here: analyses and renders run in workers.
 * View.
 */

import './edit.css';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { Loading } from '../../../ui/Loading';
import { Segment } from '../../../ui/Segment';
import { toast } from '../../../ui/dialogs';
import { useWidth } from '../../../ui/useWidth';
import { alignToGuide, autoCompOf, patchFrom } from '../../analysis/client';
import { bordersOf as placeBorders } from '../../analysis/inputs';
import { reloadForRender, tierCReady } from '../../analysis/renderClient';
import {
  accept, clearNoteEdit, mergeNotes, reject, removeRegion, setNoteEdit, setRegion, splitNote, withWarp,
  type NoteEditPatch, type Selector
} from '../../dsp/editList';
import { placesIn, placesOfNotes } from '../../dsp/regie/places';
import { pieceOf, wordIndex } from '../../dsp/regie/window';
import { wordsOf as voiceWords } from '../../dsp/regie/words';
import { phrasesFromNotes, type Phrase } from '../../dsp/takes';
import type { EditList, Suggestion, TargetNote, Tier } from '../../dsp/types';
import { forgetLearned, learnedFor, learnLatency } from '../../engine/devices';
import type { Doc } from '../../store/docs';
import type { CompSegment, TakeDoc, TrackDoc } from '../../store/model';
import { updateTrack } from '../../store/sessions';
import { belongs } from '../../store/sung';
import { rowName } from '../rowNames';
import { updateTake } from '../../store/takes';
import type { ModeProps } from '../modeProps';
import { useStudioIndex } from '../modeProps';
import { DEVICES, studioPath } from '../paths';
import { voiceSlot } from '../voices';
import { barBeatAt, clockLabel, scoreSeconds, timelineOf, useSessionScore } from '../session/sessionScore';
import { transportOf, useTransport } from '../session/transport';
import { assemble, ModelCache } from './assemble';
import { EditDesk } from './desk';
import { voiceRgb } from './deviation';
import { AnalysisText } from './AnalysisText';
import { ChangesPanel } from './ChangesPanel';
import { changesOf, type Change } from './changes';
import { whyPhrases } from './compWhy';
import { DoublePanel } from './DoublePanel';
import { FlowPanel, type UsedTake } from './FlowPanel';
import { openHints, takesIn } from './hearing';
import { HearingLine } from './HearingLine';
import { actionOf, EDIT_TOOLS, TOOLS, type Action, type Tool } from './keys';
import { MacroPanel } from './MacroPanel';
import { NoteInspector } from './NoteInspector';
import { PlacementNote } from './PlacementNote';
import { EditPlayer, type PlayTrack } from './player';
import { RenderPanel } from './RenderPanel';
import { acceptInTake } from './reviewOther';
import { RollCanvas, type RollApi } from './RollCanvas';
import { bordersOf, defaultTake, moveBorder, pickForPhrase, withFades } from './sessionPlan';
import { ShortcutsSheet } from './ShortcutsSheet';
import { EditSound } from './sound';
import { SuggestionsPanel } from './SuggestionsPanel';
import { TakeEditor, type EditorSnapshot } from './takeEditor';
import { TakesPanel, useTakeScores } from './TakesPanel';
import { nudgePatch, REGION_START, toTarget, type DragNote, type RegionKind, type Snap } from './tools';
import { tipText } from './words';

const PHONE = 760;
type Panel = 'flow' | 'sugg' | 'changes' | 'macro' | 'takes' | 'double' | 'note' | 'render';

/** One take played alone for a stretch (session s), to compare. */
interface Trying { readonly track: string; readonly take: string; readonly from: number; readonly to: number }

interface Kit {
  readonly desk: EditDesk;
  readonly sound: EditSound;
  readonly player: EditPlayer;
}

export function EditMode(props: ModeProps) {
  const store = props.studio.store;
  const [kit, setKit] = useState<Kit | null>(null);
  useEffect(() => {
    const desk = new EditDesk(store);
    let player: EditPlayer | null = null;
    const sound = new EditSound(store, (take) => player?.correctedChanged(take));
    player = new EditPlayer(sound);
    const off = transportOf(props.sessionId).setDriver(player);
    setKit({ desk, sound, player });
    return () => { off(); player?.dispose(); desk.dispose(); };
  }, [store, props.sessionId]);
  if (kit === null) return <Loading shape="lab" />;
  return <EditScreen {...props} kit={kit} />;
}

const EMPTY_TRACKS: readonly Doc<TrackDoc>[] = [];
const EMPTY_TAKES: readonly Doc<TakeDoc>[] = [];
const noSub = () => () => undefined;
const noSnap = (): EditorSnapshot | null => null;

function EditScreen(props: ModeProps & { readonly kit: Kit }) {
  const t = useT();
  const { kit } = props;
  const store = props.studio.store;
  const index = useStudioIndex(store);
  useSyncExternalStore(kit.desk.subscribe, kit.desk.version);
  useSyncExternalStore(kit.sound.subscribe, kit.sound.changes);
  const session = index.sessions.get(props.sessionId) ?? null;
  const tracks = index.tracksOf.get(props.sessionId) ?? EMPTY_TRACKS;
  const load = useSessionScore(store, session?.doc ?? null);
  const score = load.state === 'ready' ? load.score : null;
  const sessionDoc = session?.doc ?? null;
  const timeline = useMemo(() => (sessionDoc === null ? null : timelineOf(sessionDoc, score)), [sessionDoc, score]);
  const transport = transportOf(props.sessionId);
  const ts = useTransport(transport);
  const [rootRef, width] = useWidth();
  const phone = width > 0 && width < PHONE;
  const editable = props.canWrite && !phone;

  /* -- which track and take ------------------------------------------------------------------------------------------------- */
  const [trackPick, setTrackPick] = useState<string | null>(() => props.trail[0] ?? null);
  const selTrack = tracks.find((x) => x.id === trackPick) ?? tracks[0] ?? null;
  const [picked, setPicked] = useState<Readonly<Record<string, string>>>({});
  const takesOf = useCallback((id: string) => index.takesOf.get(id) ?? EMPTY_TAKES, [index]);
  const editedOf = useCallback((tr: Doc<TrackDoc>): string | null => {
    const p = picked[tr.id];
    if (p !== undefined && takesOf(tr.id).some((x) => x.id === p)) return p;
    return defaultTake(tr.doc, takesOf(tr.id));
  }, [picked, takesOf]);
  const editedId = selTrack === null ? null : editedOf(selTrack);
  const editedDoc = editedId === null ? null : (index.takes.get(editedId)?.doc ?? null);
  const takesMap = useMemo(() => new Map([...index.takes].map(([id, d]) => [id, d.doc])), [index]);

  /* -- the edited take ------------------------------------------------------------------------------------------------------ */
  const analysis = editedId === null ? null : kit.desk.analysis(editedId);
  const voices = useMemo(() => tracks.map((tr) => ({ track: tr.id, take: editedOf(tr) })).filter((v): v is { track: string; take: string } => v.take !== null), [tracks, editedOf]);
  const ensemble = kit.desk.ensemble(props.sessionId, voices);
  const suggestions = useMemo<readonly Suggestion[]>(() => {
    const own = analysis?.suggestions ?? [];
    const extra = selTrack === null ? [] : (ensemble.get(selTrack.id) ?? []);
    const ids = new Set(own.map((s) => s.id));
    return [...own, ...extra.filter((s) => !ids.has(s.id))];
  }, [analysis, ensemble, selTrack]);
  const suggRef = useRef(suggestions);
  suggRef.current = suggestions;
  const [editor, setEditor] = useState<TakeEditor | null>(null);
  useEffect(() => {
    if (editedId === null) { setEditor(null); return undefined; }
    const doc = index.takes.get(editedId)?.doc;
    const e = new TakeEditor(store, editedId, props.canWrite, () => suggRef.current, { accepted: doc?.accepted ?? [], rejected: doc?.rejected ?? [] });
    setEditor(e);
    kit.sound.editor = e;
    const leave = () => { void e.flush(); };
    window.addEventListener('pagehide', leave);
    return () => { window.removeEventListener('pagehide', leave); if (kit.sound.editor === e) kit.sound.editor = null; e.dispose(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, editedId, props.canWrite, kit]);
  const snap = useSyncExternalStore(editor?.subscribe ?? noSub, editor?.snapshot ?? noSnap);
  const live = editor !== null && snap !== null && snap.takeId === editedId ? { editor, snap } : null;
  const edits: EditList | null = live?.snap.present ?? null;

  /* -- targets -------------------------------------------------------------------------------------------------------------- */
  const free = sessionDoc?.mode === 'free';
  const targetsOf = useCallback((tr: Doc<TrackDoc>, takeId: string): readonly TargetNote[] | null => {
    const written = free ? [] : kit.desk.written(tr.id, takeId);
    if (written === null) return null;
    if (written.length > 0) return written;
    return kit.desk.freeOf(takeId);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kit, free, kit.desk.version()]);
  const ghosts = useMemo<readonly TargetNote[] | null>(() => {
    if (selTrack === null || editedId === null || editedDoc === null) return null;
    const tg = targetsOf(selTrack, editedId);
    if (tg === null) return null;
    const written = !free && (kit.desk.written(selTrack.id)?.length ?? 0) > 0;
    return written ? tg : tg.map((x) => ({ ...x, start: x.start + editedDoc.at, end: x.end + editedDoc.at }));
  }, [selTrack, editedId, editedDoc, targetsOf, free, kit]);

  /* -- solo, mute, A/B ------------------------------------------------------------------------------------------------------ */
  const [solo, setSolo] = useState<ReadonlySet<string>>(new Set());
  const [mute, setMute] = useState<ReadonlySet<string>>(new Set());
  const audible = useCallback((id: string) => !mute.has(id) && (solo.size === 0 || solo.has(id)), [solo, mute]);
  const [bypass, setBypass] = useState(false);
  const [match, setMatch] = useState(true);
  useEffect(() => kit.player.setBypass(bypass), [kit, bypass]);
  useEffect(() => kit.player.setMatch(match), [kit, match]);

  /* -- the picture ---------------------------------------------------------------------------------------------------------- */
  const cache = useRef(new ModelCache());
  const shape = live?.editor.shape ?? null;
  const pic = useMemo(() => assemble(cache.current, {
    tracks, takesOf, takes: takesMap, selectedTrack: selTrack?.id ?? null, editedOf,
    analysis: (id) => kit.desk.analysis(id), targetsOf,
    edited: live === null || edits === null ? null : { takeId: live.snap.takeId, edits, shape },
    audible, colorOf: (tr) => voiceRgb(voiceSlot(tr, tracks.findIndex((x) => x.doc === tr))), written: score === null ? 0 : scoreSeconds(score)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [tracks, takesOf, takesMap, selTrack, editedOf, kit, targetsOf, live?.snap.takeId, edits, shape, live?.snap.version, audible, score, kit.desk.version()]);
  useEffect(() => {
    /* The take on screen before all others. */
    if (editedId !== null) kit.desk.first(editedId);
    kit.desk.want(pic.wanted);
  }, [kit, pic.wanted, editedId]);
  /* The corrected takes that play are fetched in final quality now, not only when Play is pressed (each once it is analysed). */
  const playing = useMemo(() => [...new Set(pic.play.flatMap((x) => takesIn(x.pieces)))].filter((id) => kit.desk.analysis(id) !== null), [pic.play, kit, kit.desk.version()]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { kit.sound.wantFinals(playing); }, [kit, playing, takesMap, editor]);

  /* -- trying one take alone ------------------------------------------------------------------------------------------------ */
  const [trying, setTrying] = useState<Trying | null>(null);
  /** The run that plays the trial has begun: its end ends the trial. */
  const tried = useRef<Trying | null>(null);
  const alone = useCallback((x: Trying): PlayTrack[] => pic.play.map((tr) => {
    const at0 = takesMap.get(x.take)?.at;
    return tr.id !== x.track || at0 === undefined ? { id: tr.id, audible: false, pieces: [] }
      : { id: tr.id, audible: true, pieces: [{ take: x.take, at: at0, from: x.from, to: x.to, fadeIn: 0.02, fadeOut: 0.02 }] };
  }), [pic.play, takesMap]);
  const playNow = useMemo<readonly PlayTrack[]>(() => (trying === null ? pic.play : alone(trying)), [trying, pic.play, alone]);
  useEffect(() => { kit.player.setTracks(playNow); }, [kit, playNow]);
  /** The loop that was set before a piece was heard again and again. */
  const loopBefore = useRef<{ readonly loop: { from: number; to: number } | null; readonly on: boolean } | null>(null);
  /** Play a stretch of one take alone (session s), a moment of air around it; `original`: A or B, else as chosen; `again`: exactly this
   *  piece, over and over until it is stopped. */
  const listenTo = useCallback((take: string, from: number, to: number, original?: boolean, again = false) => {
    const doc = takesMap.get(take);
    if (selTrack === null || doc === undefined) return;
    const x: Trying = { track: selTrack.id, take, from: Math.max(doc.at, from - (again ? 0 : 0.15)), to: Math.min(doc.at + doc.samples / Math.max(1, doc.sampleRate), to + (again ? 0 : 0.25)) };
    tried.current = null;
    transport.stop();
    if (loopBefore.current === null) loopBefore.current = { loop: transport.state().loop, on: transport.state().loopOn };
    if (again) { transport.setLoop({ from: x.from, to: x.to }); transport.setLoopOn(true); } else if (transport.state().loopOn) transport.setLoopOn(false);
    if (original !== undefined) setBypass(original);
    setTrying(x);
    kit.player.setTracks(alone(x));
    void transport.play(x.from).then(() => { if (transport.state().playing) tried.current = x; else setTrying((now) => (now === x ? null : now)); });
  }, [takesMap, selTrack, transport, kit, alone]);
  useEffect(() => {
    const x = tried.current;
    if (ts.playing || x === null) return;
    tried.current = null;
    setTrying(null);
    const was = loopBefore.current;
    loopBefore.current = null;
    if (was !== null) { transport.setLoop(was.loop); transport.setLoopOn(was.on && was.loop !== null); }
    transport.seek(x.from);
  }, [ts.playing, transport]);
  useEffect(() => { if (editedId !== null && live !== null) kit.player.correctedChanged(editedId); }, [kit, editedId, live?.snap.version]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- selection, tools ----------------------------------------------------------------------------------------------------- */
  const [selection, setSelection] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => setSelection(new Set()), [editedId]);
  const [tool, setTool] = useState<Tool>('select');
  const [snapMode, setSnapMode] = useState<Snap>('target');
  const [regionKind, setRegionKind] = useState<RegionKind>('breath');
  const [panel, setPanel] = useState<Panel>('flow');
  const [help, setHelp] = useState(false);
  const [focused, setFocused] = useState<string | null>(null);
  const [compDraft, setCompDraft] = useState<TrackDoc['comp'] | null>(null);
  const [tierC, setTierC] = useState(false);
  useEffect(() => { void tierCReady().then(setTierC); }, [panel]);
  const api = useRef<RollApi | null>(null);
  const toolNow: Tool = editable ? tool : 'select';

  const notes = pic.editedModel?.notes ?? [];
  const byKey = useMemo(() => new Map(notes.map((n) => [n.key, n])), [notes]);
  const selectedBoxes = useMemo(() => notes.filter((n) => selection.has(n.key)), [notes, selection]);
  const at = editedDoc?.at ?? 0;

  const change = useCallback((next: EditList, key?: string) => { live?.editor.apply(next, key); }, [live]);
  const patchNotes = useCallback((patches: ReadonlyMap<string, NoteEditPatch> | readonly [string, NoteEditPatch][], key?: string) => {
    if (live === null) return;
    let next = live.editor.edits;
    for (const [id, p] of patches instanceof Map ? [...patches] : patches as readonly [string, NoteEditPatch][]) next = setNoteEdit(next, id, p);
    live.editor.apply(next, key);
  }, [live]);

  const dragNote = useCallback((key: string): DragNote | null => {
    const n = byKey.get(key);
    if (n === undefined || edits === null) return null;
    const written = selTrack === null || free ? null : kit.desk.written(selTrack.id, editedId);
    const tg = written?.find((x) => n.target !== null && Math.abs(x.midi * 100 - n.target) < 1e-6 && x.start < n.to + 1 && x.end > n.from - 1);
    return {
      id: n.id, edit: edits.notes[n.id], center: n.center, target: n.target,
      writtenStart: tg?.start ?? null, writtenEnd: tg?.end ?? null, start: n.start, end: n.to
    };
  }, [byKey, edits, selTrack, editedId, free, kit]);

  const review = useCallback((selector: Selector, yes: boolean) => {
    if (live === null) return;
    const s = live.snap;
    const state = { edits: s.present, accepted: s.marks.accepted, rejected: s.marks.rejected };
    live.editor.review(yes ? accept(state, suggestions, selector) : reject(state, suggestions, selector));
  }, [live, suggestions]);

  const phraseOfSelection = useMemo(() => {
    const first = selectedBoxes[0];
    if (first === undefined || analysis === null) return null;
    const local = first.start - at;
    return phrasesFromNotes(analysis, 0).find((p) => p.from <= local + 1e-6 && p.to >= local - 1e-6) ?? null;
  }, [selectedBoxes, analysis, at]);

  const borders = useMemo(() => (sessionDoc === null ? [] : placeBorders(sessionDoc, score)), [sessionDoc, score]);
  /** The word of a correction with a word before and after it, as this take sings them (`dsp/regie/window.ts`), session s. */
  const pieceAround = useCallback((c: { readonly note: string | null; readonly from: number; readonly to: number }): readonly [number, number] => {
    const written = selTrack === null || free ? [] : (kit.desk.written(selTrack.id) ?? []), sung = (analysis?.align.notes ?? []).map((n) => ({ id: n.id, target: n.target, pre: at + n.pre, start: at + n.start, end: at + n.end }));
    const words = written.length > 0 ? voiceWords(written) : sung.map((n) => ({ text: '', notes: [], from: n.start, to: n.end, midi: 0 }));
    if (words.length === 0 || c.note === null) return [at + c.from - 0.35, at + c.to + 0.35];
    const mid = at + (c.from + c.to) / 2, p = pieceOf(words, sung, wordIndex(words, sung.find((n) => n.id === c.note)?.target, mid), 'near', { from: mid, to: mid });
    return [p.from, p.to];
  }, [selTrack, free, kit, analysis, at]);
  const phrasesForPick = useCallback((takeId: string): Phrase[] => {
    if (selTrack === null) return [];
    const written = free ? [] : (kit.desk.written(selTrack.id) ?? []);
    if (written.length > 0) return placesIn(written, borders);
    const a = kit.desk.analysis(takeId), d = index.takes.get(takeId)?.doc;
    return a === null || d === undefined ? [] : placesOfNotes(a.align.notes, d.at, borders);
  }, [selTrack, free, kit, index, borders]);

  /* -- a take that sits off as a whole: one move of the take (and, uncalibrated, the latency learned for new takes) ----------- */
  const placement = analysis?.placement?.sure === true ? analysis.placement : null;
  /* Its note stands last in the grid: it comes with the analysis, a moment after the screen, and must not push the tabs away. */
  const placeKey = placement !== null && placement.lagMs > 0 ? 'cantoriumEdit.place.late' : 'cantoriumEdit.place.early';
  const placeRef = useRef<HTMLDivElement | null>(null);
  const moveTake = useCallback(async (learn: boolean) => {
    if (editedId === null || editedDoc === null || placement === null || !props.canWrite) return;
    const id = editedId, doc = editedDoc, lag = placement.lagMs, dev = doc.device;
    /* Pending edits first: their write must not carry the old position back. */
    await live?.editor.flush();
    const before = learn ? learnedFor(dev.inputId, dev.outputId, dev.inputLabel, dev.outputLabel) : null;
    await updateTake(store, id, { at: doc.at - lag / 1000 });
    if (learn) learnLatency(dev, doc.latencyMs + lag);
    const again = () => { reloadForRender(id); kit.desk.retry(id); };
    again();
    /* A late take went earlier. */
    const earlier = Math.sign(lag) === 1;
    toast(t(earlier ? 'cantoriumEdit.place.movedEarlier' : 'cantoriumEdit.place.movedLater', { ms: Math.round(Math.abs(lag)) }), {
      kind: 'ok',
      action: {
        label: t('cantoriumEdit.place.undo'),
        run: () => {
          void updateTake(store, id, { at: doc.at }).then(() => {
            if (learn) {
              if (before === null) forgetLearned(dev.inputId, dev.outputId, dev.inputLabel, dev.outputLabel);
              else learnLatency(before, before.latencyMs);
            }
            again();
          }, () => toast(t('cantoriumEdit.error.save'), { kind: 'error' }));
        }
      }
    });
  }, [editedId, editedDoc, placement, props.canWrite, live, store, kit, t]);

  const saveTrack = useCallback((patch: Parameters<typeof updateTrack>[2]) => {
    if (selTrack === null || !props.canWrite) return Promise.resolve();
    return updateTrack(store, selTrack.id, patch).then(() => undefined, () => toast(t('cantoriumEdit.error.save')));
  }, [selTrack, props.canWrite, store, t]);

  /** This place sung by this take: from clean cut to clean cut; where a legato has none near, the longer stretch, and it is said. */
  const pickPlace = useCallback(async (takeId: string, ph: Phrase) => {
    if (selTrack === null) return;
    const d = selTrack.doc, active = d.active === undefined ? undefined : takesMap.get(d.active);
    const now: readonly CompSegment[] = (d.comp?.segments.length ?? 0) > 0 ? d.comp!.segments
      : active === undefined || d.active === undefined ? [] : [{ take: d.active, from: active.at, to: active.at + active.samples / Math.max(1, active.sampleRate), fadeMs: 10 }];
    const r = now.length === 0 ? null : await patchFrom(store, now, takeId, ph.from, ph.to, -Infinity, Infinity).catch(() => null);
    await saveTrack({ comp: r === null ? pickForPhrase(d, takesMap, takeId, ph) : { segments: r.segments } });
    if (r !== null && (r.from < ph.from - 0.8 || r.to > ph.to + 0.8)) toast(t('cantoriumEdit.takes.stretched', { from: clockLabel(Math.max(0, r.from)), to: clockLabel(r.to) }));
  }, [selTrack, takesMap, store, saveTrack, t]);
  const laneTakes = selTrack === null ? EMPTY_TAKES : takesOf(selTrack.id);
  const onLane = useCallback((row: number, time: number, double: boolean) => {
    const tk = laneTakes[row];
    if (tk === undefined || selTrack === null) return;
    if (!double) { setPicked((o) => ({ ...o, [selTrack.id]: tk.id })); return; }
    if (!props.canWrite) return;
    const ph = phrasesForPick(tk.id).find((p) => p.from <= time && p.to > time);
    if (ph !== undefined) void pickPlace(tk.id, ph);
  }, [laneTakes, selTrack, props.canWrite, phrasesForPick, pickPlace]);

  const onBorder = useCallback((i: number, time: number, done: boolean) => {
    const comp = selTrack?.doc.comp;
    if (comp === undefined) return;
    const next = moveBorder(compDraft ?? comp, i, time);
    if (done) { setCompDraft(null); void saveTrack({ comp: next }); } else setCompDraft(next);
  }, [selTrack, compDraft, saveTrack]);

  /* -- the overview: what plays, why, and what is open ---------------------------------------------------------------------- */
  /* Only takes sung as the row says are compared and joined by the app. */
  const readyIds = laneTakes.filter((x) => kit.desk.analysis(x.id) !== null && (selTrack === null || belongs(x.doc, selTrack.doc))).map((x) => x.id);
  const { scores, failed: scoresFailed } = useTakeScores(store, selTrack?.id ?? null, readyIds, `${readyIds.map((id) => String(kit.desk.analysis(id)?.offset ?? '')).join(',')}|${JSON.stringify(borders)}`);
  const why = useMemo(() => (scores === null || selTrack === null ? null
    : whyPhrases(scores.phrases, scores.takes, readyIds, selTrack.doc.comp, selTrack.doc.active ?? editedId)), [scores, selTrack, editedId]); // eslint-disable-line react-hooks/exhaustive-deps
  const selPieces = useMemo(() => pic.play.find((x) => x.id === selTrack?.id)?.pieces ?? [], [pic.play, selTrack]);
  const numberOf = useCallback((id: string): number => {
    const tk = takesMap.get(id);
    return tk === undefined ? 0 : takesOf(tk.track).findIndex((x) => x.id === id) + 1;
  }, [takesMap, takesOf]);
  const takeName = useCallback((id: string): string => {
    const tr = tracks.find((x) => x.id === takesMap.get(id)?.track);
    const n = numberOf(id);
    return tr === undefined || tr.id === selTrack?.id ? t('cantoriumEdit.takes.take', { n }) : t('cantoriumEdit.takes.takeOf', { n, track: rowName(t, index, tr.id) });
  }, [tracks, takesMap, numberOf, selTrack, t]);
  /** The suggestions, decisions and corrections of a take of this voice — the edited one as it is on screen. */
  const stateOf = useCallback((id: string) => {
    const doc = takesMap.get(id);
    if (id === editedId && live !== null) return { suggestions, marks: live.snap.marks, edits: live.snap.present };
    return doc === undefined ? null : { suggestions: kit.desk.analysis(id)?.suggestions ?? [], marks: { accepted: doc.accepted, rejected: doc.rejected }, edits: doc.edits };
  }, [takesMap, editedId, live, suggestions, kit, kit.desk.version()]); // eslint-disable-line react-hooks/exhaustive-deps
  const hintsOf = useCallback((id: string) => {
    const s = stateOf(id);
    return s === null || kit.desk.analysis(id) === null ? null : openHints(s.suggestions, takesMap.get(id)?.at ?? 0, id, selPieces, s.marks);
  }, [stateOf, kit, takesMap, selPieces]);
  const used: readonly UsedTake[] = takesIn(selPieces).map((id) => {
    const s = stateOf(id), a = kit.desk.analysis(id);
    return { id, n: numberOf(id), hints: hintsOf(id), corrected: s === null || a === null ? 0 : changesOf(a, s.edits, s.suggestions, s.marks.accepted).length, sound: kit.sound.soundOf(id) };
  });
  const pickTake = useCallback((id: string) => { if (selTrack !== null) setPicked((o) => ({ ...o, [selTrack.id]: id })); }, [selTrack]);
  const autoComp = useCallback(async () => {
    if (selTrack === null || scores === null) return;
    const before = { comp: selTrack.doc.comp ?? { segments: [] } };
    await saveTrack({ comp: await autoCompOf(store, selTrack.id, readyIds, scores.phrases) });
    toast(t('cantoriumEdit.flow.choose.did'), { kind: 'ok', action: { label: t('cantoriumEdit.place.undo'), run: () => void saveTrack(before) } });
  }, [selTrack, scores, saveTrack, store, readyIds.join(','), t]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Accept the clear (or the small) suggestions in what this voice plays — in every take of the comp; one press takes it all back. */
  const acceptHeard = useCallback(async (which: 'clear' | 'small') => {
    if (live === null || !props.canWrite) return;
    const back: (() => Promise<void> | void)[] = [];
    let count = 0;
    for (const id of takesIn(selPieces)) {
      const ids = (hintsOf(id)?.[which] ?? []).map((s) => s.id);
      if (ids.length === 0) continue;
      if (id === editedId) {
        const e = live.editor;
        review({ by: 'ids', ids }, true);
        const after = e.edits;
        back.push(() => { if (e.edits === after) e.undo(); });
      } else back.push(await acceptInTake(store, id, kit.desk.analysis(id)?.suggestions ?? [], ids));
      count += ids.length;
    }
    if (count === 0) return;
    toast(t('cantoriumEdit.flow.correct.did', { count }), {
      kind: 'ok',
      action: { label: t('cantoriumEdit.place.undo'), run: () => { void Promise.all(back.map((f) => f())).catch(() => toast(t('cantoriumEdit.error.save'), { kind: 'error' })); } }
    });
  }, [live, props.canWrite, selPieces, hintsOf, editedId, review, store, kit, t]);
  const whereOf = useCallback((session: number): string => {
    const time = clockLabel(Math.max(0, session));
    return timeline === null || (free && sessionDoc?.score === undefined) ? time : t('cantoriumEdit.change.where', { bar: barBeatAt(timeline, session).bar, time });
  }, [timeline, free, sessionDoc, t]);
  const takeBack = useCallback((c: Change) => {
    if (live === null) return;
    const s = live.snap;
    const st = reject({ edits: s.present, accepted: s.marks.accepted, rejected: s.marks.rejected }, suggestions, { by: 'ids', ids: c.suggestions.map((x) => x.id) });
    live.editor.review({ ...st, edits: c.note !== null ? clearNoteEdit(st.edits, c.note) : c.region !== null ? removeRegion(st.edits, c.region) : st.edits });
  }, [live, suggestions]);
  const wordsOf = useCallback((ph: Phrase): string => {
    if (selTrack === null || ph.targets.length === 0) return '';
    const inside = new Set(ph.targets);
    const all = (kit.desk.written(selTrack.id) ?? []).filter((x) => inside.has(x.index) && x.lyric !== undefined && x.lyric.trim() !== '').map((x) => x.lyric!.trim());
    return all.length > 7 ? `${all.slice(0, 7).join(' ')} …` : all.join(' ');
  }, [selTrack, kit]);

  /* -- actions (keys and buttons) ------------------------------------------------------------------------------------------- */
  const run = useCallback((a: Action) => {
    const e = live?.editor ?? null;
    switch (a.kind) {
      case 'play': transport.toggle(); return;
      case 'ab': setBypass((b) => !b); return;
      case 'undo': e?.undo(); return;
      case 'redo': e?.redo(); return;
      case 'tool': if (editable || !EDIT_TOOLS.has(a.tool)) setTool(a.tool); return;
      case 'help': setHelp((h) => !h); return;
      case 'escape': setSelection(new Set()); setHelp(false); return;
      case 'selectAll': setSelection(new Set(notes.map((n) => n.key))); return;
      case 'zoom': api.current?.zoom(a.axis, a.steps); return;
      case 'fit': api.current?.fit(); return;
      case 'loop': {
        const s = transport.state();
        if (s.loopOn) { transport.setLoopOn(false); return; }
        if (selectedBoxes.length > 0) {
          transport.setLoop({ from: Math.min(...selectedBoxes.map((n) => n.from)) - 0.2, to: Math.max(...selectedBoxes.map((n) => n.to)) + 0.2 });
        } else if (s.loop === null) transport.setLoop({ from: s.position, to: s.position + 4 });
        transport.setLoopOn(true);
        return;
      }
      case 'accept': case 'reject': {
        const ids = new Set(selectedBoxes.map((n) => n.id));
        const picked2 = suggestions.filter((s) => s.note !== null && ids.has(s.note)).map((s) => s.id);
        if (picked2.length > 0 && props.canWrite) review({ by: 'ids', ids: picked2 }, a.kind === 'accept');
        return;
      }
      default: break;
    }
    if (!editable || e === null || edits === null) return;
    switch (a.kind) {
      case 'nudge':
        if (selectedBoxes.length === 0) {
          if (a.axis === 'time') api.current?.reveal(transport.now() + a.step);
          return;
        }
        patchNotes(selectedBoxes.map((n) => [n.id, nudgePatch(edits.notes[n.id], a.axis, a.step)] as [string, NoteEditPatch]));
        return;
      case 'clear': {
        let next = edits;
        for (const n of selectedBoxes) next = clearNoteEdit(next, n.id);
        change(next);
        return;
      }
      case 'split': {
        const n = selectedBoxes[0] ?? notes.find((x) => x.from <= ts.position && x.to > ts.position);
        const time = transport.now();
        if (n !== undefined && time > n.from && time < n.to) change(splitNote(edits, n.id, time - at));
        else toast(t('cantoriumEdit.error.split'));
        return;
      }
      case 'merge': {
        const sorted = [...selectedBoxes].sort((x, y) => x.from - y.from);
        const i = sorted[0] === undefined ? -1 : notes.indexOf(sorted[0]);
        if (sorted.length === 2 && notes[i + 1] === sorted[1]) change(mergeNotes(edits, sorted[0]!.id, sorted[1]!.id));
        else toast(t('cantoriumEdit.error.merge'));
        return;
      }
      default: return;
    }
  }, [live, transport, editable, notes, selectedBoxes, suggestions, props.canWrite, review, edits, patchNotes, change, ts.position, at, t]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const el = ev.target as HTMLElement | null;
      if (el !== null && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (help && ev.key !== 'Escape' && ev.key !== '?') return;
      const a = actionOf(ev);
      if (a === null) return;
      ev.preventDefault();
      run(a);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [run, help]);

  /* -- what the roll gets --------------------------------------------------------------------------------------------------- */
  const marks = live?.snap.marks ?? { accepted: editedDoc?.accepted ?? [], rejected: editedDoc?.rejected ?? [] };
  const comp = compDraft ?? selTrack?.doc.comp;
  const renderInfo = live?.snap.final.render?.result ?? null;
  const flagged = useMemo(() => {
    const out = new Set<string>();
    for (const f of renderInfo?.fallbacks ?? []) out.add(`${editedId}:${f.note}`);
    for (const g of renderInfo?.gates ?? live?.snap.preview.gates ?? []) if (!g.ok) out.add(`${editedId}:${g.note}`);
    return out;
  }, [renderInfo, live?.snap.preview.gates, editedId]);
  const tiers = useMemo(() => {
    const out = new Map<string, string>();
    for (const s of renderInfo?.spans ?? live?.snap.preview.spans ?? []) if (s.note !== null) out.set(`${editedId}:${s.note}`, s.tier);
    return out;
  }, [renderInfo, live?.snap.preview.spans, editedId]);
  const names = useMemo(() => t('cantoriumEdit.pitch.names').split(','), [t]);
  const lanes = useMemo(() => ({
    wave: live?.editor.peaks == null ? null : { peaks: live.editor.peaks, at },
    rendered: (renderInfo?.spans ?? live?.snap.preview.spans ?? []).map((s) => ({ from: s.from + at, to: s.to + at })),
    takes: laneTakes.map((tk, i) => ({ id: tk.id, at: tk.doc.at, duration: tk.doc.samples / Math.max(1, tk.doc.sampleRate), label: String(i + 1), edited: tk.id === editedId })),
    comp: comp?.segments ?? [],
    suggestions, suggAt: at,
    accepted: new Set(marks.accepted), rejected: new Set(marks.rejected),
    labels: { wave: t('cantoriumEdit.lane.wave'), takes: t('cantoriumEdit.lane.takes'), sugg: t('cantoriumEdit.lane.sugg') }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [live?.snap.audio, live?.snap.preview, renderInfo, at, laneTakes, editedId, comp, suggestions, marks, t]);

  const tip = useCallback((x: Parameters<typeof tipText>[1]) => tipText(t, x), [t]);
  const noteName = useCallback((id: string) => {
    const n = notes.find((x) => x.id === id);
    return n?.syllable != null && n.syllable !== '' ? t('cantoriumEdit.note.named', { syllable: n.syllable, id }) : id;
  }, [notes, t]);

  /* -- the screen ----------------------------------------------------------------------------------------------------------- */
  if (session === null) return <p className="wk-note">{t('cantoriumEdit.missing')}</p>;
  if (tracks.length === 0) return <p className="wk-note">{t('cantoriumEdit.noTracks')}</p>;
  if (timeline === null || load.state === 'loading') return <Loading shape="lab" label={t('cantoriumEdit.loadingScore')} />;
  const slot = editedId === null ? null : kit.desk.slot(editedId);
  const waiting = pic.wanted.filter((id) => kit.desk.slot(id).state !== 'ready' && kit.desk.slot(id).state !== 'failed').length;
  const otherTracks = tracks.filter((x) => x.id !== selTrack?.id);
  const guideTrack = selTrack?.doc.guide === undefined ? null : (tracks.find((x) => x.id === selTrack.doc.guide!.track) ?? null);
  const guideTake = guideTrack === null ? null : (selTrack?.doc.guide?.take ?? editedOf(guideTrack));
  const showDouble = selTrack !== null && (selTrack.doc.role === 'double' || selTrack.doc.role === 'harmony' || selTrack.doc.guide !== undefined);
  const panels: readonly Panel[] = phone ? ['flow', 'sugg'] : ['flow', 'takes', 'sugg', 'changes', 'macro', ...(showDouble ? ['double' as const] : []), 'note', 'render'];
  const panelNow = panels.includes(panel) ? panel : 'flow';
  const changed = edits === null ? 0 : used.find((u) => u.id === editedId)?.corrected ?? (analysis === null ? 0 : changesOf(analysis, edits, suggestions, marks.accepted).length);

  return (
    <div className="ct-ed" ref={rootRef} data-phone={phone ? 'yes' : 'no'} data-tool={toolNow}>
      <div className="ct-ed-tracks" role="group" aria-label={t('cantoriumEdit.tracks')}>
        {tracks.map((tr) => (
          <span key={tr.id} className={`ct-ed-track${tr.id === selTrack?.id ? ' is-on' : ''}${audible(tr.id) ? '' : ' is-silent'}`} data-track={tr.id}>
            <button type="button" className="ct-ed-track-name" aria-pressed={tr.id === selTrack?.id} onClick={() => setTrackPick(tr.id)}>
              {rowName(t, index, tr.id)}
              <span className="ct-ed-track-role">{t(`cantoriumEdit.role.${tr.doc.role}`)}</span>
            </button>
            <button type="button" className="ct-ed-sm" aria-pressed={solo.has(tr.id)} title={t('cantoriumEdit.solo')}
              onClick={() => setSolo((o) => { const n = new Set(o); if (n.has(tr.id)) n.delete(tr.id); else n.add(tr.id); return n; })}>{t('cantoriumEdit.soloShort')}</button>
            <button type="button" className="ct-ed-sm" aria-pressed={mute.has(tr.id)} title={t('cantoriumEdit.mute')}
              onClick={() => setMute((o) => { const n = new Set(o); if (n.has(tr.id)) n.delete(tr.id); else n.add(tr.id); return n; })}>{t('cantoriumEdit.muteShort')}</button>
          </span>
        ))}
      </div>
      <div className="ct-ed-bar">
        <button type="button" className="wk-btn ct-ed-play" onClick={() => transport.toggle()} aria-pressed={ts.playing} data-act="play">
          <Icon name={ts.playing ? 'pause' : 'play'} />{t(ts.playing ? 'cantoriumEdit.bar.stop' : 'cantoriumEdit.bar.play')}
        </button>
        <span className="ct-ed-ab" data-act="ab" data-side={bypass ? 'a' : 'b'} title={t('cantoriumEdit.bar.abTitle')}>
          <Segment<'a' | 'b'> now={bypass ? 'a' : 'b'} busy={false} onPick={(v) => setBypass(v === 'a')}
            options={[{ value: 'a', label: t('cantoriumEdit.bar.original') }, { value: 'b', label: t('cantoriumEdit.bar.corrected') }]} />
        </span>
        <button type="button" className="wk-btn wk-btn-quiet" aria-pressed={ts.loopOn} onClick={() => run({ kind: 'loop' })} data-act="loop">
          <Icon name="refresh" />{t('cantoriumEdit.bar.loop')}
        </button>
        {!phone && (
          <span className="ct-ed-tools" role="group" aria-label={t('cantoriumEdit.bar.tools')}>
            {TOOLS.map((x, i) => (
              <button key={x} type="button" className="ct-ed-tool" aria-pressed={toolNow === x} disabled={!editable && EDIT_TOOLS.has(x)}
                onClick={() => setTool(x)} title={t('cantoriumEdit.tool.keyed', { tool: t(`cantoriumEdit.tool.${x}`), key: i === 9 ? 0 : i + 1 })} data-tool={x}>
                {t(`cantoriumEdit.tool.${x}`)}
              </button>
            ))}
          </span>
        )}
        {!phone && toolNow === 'center' && (
          <Segment<Snap> now={snapMode} busy={false} onPick={setSnapMode} options={[{ value: 'target', label: t('cantoriumEdit.snap.target') }, { value: 'cents', label: t('cantoriumEdit.snap.cents') }]} />
        )}
        {!phone && toolNow === 'region' && (
          <Segment<RegionKind> now={regionKind} busy={false} onPick={setRegionKind} options={(['breath', 'sibilance', 'level', 'formant'] as const).map((k) => ({ value: k, label: t(`cantoriumEdit.region.kind.${k}`) }))} />
        )}
        <span className="ct-ed-bar-end">
          <button type="button" className="wk-icon-btn" disabled={live?.snap.canUndo !== true} onClick={() => run({ kind: 'undo' })} data-act="undo"><Icon name="undo" label={t('cantoriumEdit.bar.undo')} /></button>
          <button type="button" className="wk-icon-btn" disabled={live?.snap.canRedo !== true} onClick={() => run({ kind: 'redo' })} data-act="redo"><Icon name="redo" label={t('cantoriumEdit.bar.redo')} /></button>
          <button type="button" className="wk-icon-btn" onClick={() => run({ kind: 'zoom', axis: 'time', steps: -1 })}><Icon name="minus" label={t('cantoriumEdit.bar.zoomOut')} /></button>
          <button type="button" className="wk-icon-btn" onClick={() => run({ kind: 'zoom', axis: 'time', steps: 1 })}><Icon name="plus" label={t('cantoriumEdit.bar.zoomIn')} /></button>
          <button type="button" className="wk-icon-btn" onClick={() => run({ kind: 'fit' })}><Icon name="fit" label={t('cantoriumEdit.bar.fit')} /></button>
          <button type="button" className="wk-icon-btn" onClick={() => setHelp(true)} data-act="help"><Icon name="info" label={t('cantoriumEdit.bar.keys')} /></button>
        </span>
      </div>
      <HearingLine transport={transport} tracks={playNow} selected={selTrack?.id ?? null} edited={editedId} bypass={bypass} trying={trying !== null}
        soundOf={(id) => kit.sound.soundOf(id)} numberOf={numberOf} onEdit={pickTake} />
      <p className="ct-ed-status">
        {slot !== null && slot.state !== 'ready' && (
          slot.state === 'failed'
            ? <span className="ct-ed-status-bad">{t('cantoriumEdit.status.failed')} <button type="button" className="wk-link-btn" onClick={() => kit.desk.retry(editedId!)}>{t('cantoriumEdit.status.retry')}</button></span>
            : <AnalysisText takeId={editedId!} nameOf={takeName} />
        )}
        {slot?.state === 'ready' && waiting > 0 && <span>{t('cantoriumEdit.status.others', { count: waiting })}</span>}
        {slot?.state === 'ready' && live !== null && live.snap.final.state === 'busy' && <span>{t('cantoriumEdit.status.final')}</span>}
        {live !== null && live.snap.saving !== 'saved' && <span data-saving={live.snap.saving}>{t(`cantoriumEdit.status.saving.${live.snap.saving}`)}</span>}
        {placement !== null && editedDoc !== null && (
          <button type="button" className="wk-link-btn" data-act="placement" onClick={() => placeRef.current?.scrollIntoView({ block: 'center' })}>
            {t(placeKey, { ms: Math.round(Math.abs(placement.lagMs)) })}
          </button>
        )}
        {!props.canWrite && <span>{t('cantoriumEdit.status.readOnly')}</span>}
        {editedId === null && <span>{t('cantoriumEdit.status.noTake')}</span>}
      </p>
      {phone && <p className="wk-note ct-ed-phone">{t('cantoriumEdit.phone')}</p>}
      <div className="ct-ed-main">
        <div className="ct-ed-stage">
          <RollCanvas
            score={timeline} names={names} selected={pic.selected} ghosts={ghosts} others={pic.others} othersKey={pic.othersKey}
            lanes={lanes} laneRows={Math.max(1, laneTakes.length)} end={pic.bounds.t1 - 1} bounds={pic.bounds}
            selection={selection} flagged={flagged} tiers={tiers} tool={toolNow} snap={snapMode} editable={editable && live !== null}
            transport={transport} loop={ts.loop} loopOn={ts.loopOn} borders={bordersOf(comp ?? undefined)} tipText={tip} dragNote={dragNote}
            onSelect={(keys, mode) => setSelection((o) => (mode === 'set' ? new Set(keys) : new Set([...o, ...keys])))}
            onDrag={(patches, key) => patchNotes(patches, key)}
            onSplit={(key, time) => { const n = byKey.get(key); if (n !== undefined && edits !== null) change(splitNote(edits, n.id, time - at)); }}
            onTarget={(key) => { const d = dragNote(key); if (d !== null) patchNotes([[d.id, toTarget(d)]]); }}
            onRegion={(from, to) => {
              if (edits === null) return;
              const r = REGION_START[regionKind];
              change(setRegion(edits, { id: `r${Date.now().toString(36)}`, from: Math.max(0, from - at), to: to - at, [r.field]: r.value }));
            }}
            onScrub={(time) => kit.player.scrub(time)}
            onBorder={onBorder} onLane={onLane}
            onSuggestion={(id) => { setFocused(id); setPanel('sugg'); const s = suggestions.find((x) => x.id === id); if (s?.note != null) setSelection(new Set([`${editedId}:${s.note}`])); }}
            apiRef={api} label={t('cantoriumEdit.rollLabel')}
          />
          <div className="ct-ed-legend" aria-label={t('cantoriumEdit.legend.title')}>
            <span className="ct-ed-legend-scale"><span>{t('cantoriumEdit.legend.flat')}</span><span className="ct-ed-legend-bar" /><span>{t('cantoriumEdit.legend.sharp')}</span></span>
            <span className="ct-ed-legend-item"><span className="ct-ed-legend-dash" />{t('cantoriumEdit.legend.corrected')}</span>
            <span className="ct-ed-legend-item"><span className="ct-ed-legend-ghost" />{t('cantoriumEdit.legend.written')}</span>
            <span className="ct-ed-legend-item"><span className="ct-ed-legend-blob" />{t('cantoriumEdit.legend.sung')}</span>
          </div>
        </div>
        <aside className="ct-ed-side">
          <div className="wk-tabs" role="tablist">
            {panels.map((x) => (
              <button key={x} type="button" role="tab" aria-selected={panelNow === x} className={`wk-tab${panelNow === x ? ' wk-tab-on' : ''}`} onClick={() => setPanel(x)} data-panel={x}>
                {t(`cantoriumEdit.panel.${x}`)}
                {x === 'sugg' && <span className="wk-tab-n">{suggestions.length - marks.accepted.length - marks.rejected.length}</span>}
                {x === 'changes' && changed > 0 && <span className="wk-tab-n">{changed}</span>}
                {x === 'note' && selection.size > 0 && <span className="wk-tab-n">{selection.size}</span>}
              </button>
            ))}
          </div>
          <div className="ct-ed-panel" role="tabpanel">
            {panelNow === 'flow' && selTrack !== null ? (
              <FlowPanel
                track={selTrack} takes={laneTakes} edited={editedId} used={used} why={why} saving={live?.snap.saving ?? 'saved'} canWrite={props.canWrite} bypass={bypass} nameOf={takeName}
                slotOf={(id) => { const s = kit.desk.slot(id); return { state: s.state, notes: s.analysis?.align.notes.length ?? 0 }; }}
                onRetry={(id) => kit.desk.retry(id)} onEdit={pickTake} onAuto={autoComp} onAccept={acceptHeard}
                onRenderAgain={(id) => { if (id === editedId) void live?.editor.runFinal(); else kit.sound.again(id); }}
                onOpen={(x, id) => { if (id !== undefined) pickTake(id); setPanel(x); }}
              />
            ) : analysis === null && panelNow !== 'takes' && panelNow !== 'double' ? (
              <Loading shape="list" label={t('cantoriumEdit.status.waitAnalysis')} />
            ) : panelNow === 'changes' && analysis !== null && edits !== null && editedId !== null ? (
              <ChangesPanel
                analysis={analysis} edits={edits} suggestions={suggestions} accepted={marks.accepted} take={numberOf(editedId)} editable={props.canWrite && live !== null}
                whereOf={(s) => whereOf(at + s)}
                onGo={(c) => { if (c.note !== null) setSelection(new Set([`${editedId}:${c.note}`])); api.current?.reveal(at + c.from); }}
                onListen={(c, original) => { const [from, to] = pieceAround(c); api.current?.reveal(at + c.from); listenTo(editedId, from, to, original, true); }}
                onBack={takeBack}
              />
            ) : panelNow === 'sugg' ? (
              <SuggestionsPanel
                suggestions={suggestions} marks={marks} selectedNotes={selectedBoxes.map((n) => n.id)} phrase={phraseOfSelection}
                editable={props.canWrite && live !== null} onReview={review} focused={focused}
                onFocus={(s) => { setFocused(s.id); if (s.note !== null) setSelection(new Set([`${editedId}:${s.note}`])); api.current?.reveal(at + s.at); }}
              />
            ) : panelNow === 'macro' && analysis !== null && edits !== null ? (
              <MacroPanel
                key={editedId ?? ''} analysis={analysis} edits={edits} editable={editable}
                targets={free || selTrack === null ? undefined : (kit.desk.written(selTrack.id, editedId) ?? undefined)}
                thresholds={undefined}
                start={selTrack?.doc.voice === undefined ? null : (index.voices.get(selTrack.doc.voice)?.doc.strengths ?? null)}
                onApply={(next) => change(next)}
              />
            ) : panelNow === 'takes' && selTrack !== null ? (
              <TakesPanel
                track={selTrack} takes={laneTakes} ready={readyIds} scores={scores} failed={scoresFailed} why={why} wordsOf={wordsOf}
                onListen={(id, ph) => { api.current?.reveal(ph.from); listenTo(id, ph.from, ph.to); }}
                edited={editedId} editable={props.canWrite}
                onEdit={pickTake}
                onPick={(id, ph) => void pickPlace(id, ph)}
                onAuto={autoComp}
                onFade={(ms) => { if (selTrack.doc.comp !== undefined) void saveTrack({ comp: withFades(selTrack.doc.comp, ms) }); }}
                onOnly={(id) => void saveTrack({ comp: { segments: [] }, active: id })}
              />
            ) : panelNow === 'double' && selTrack !== null ? (
              <DoublePanel
                track={selTrack} others={otherTracks} nameOf={(id) => rowName(t, index, id)} guideTake={guideTake} aligned={edits?.warp !== undefined} editable={editable && live !== null}
                onGuide={(g) => void saveTrack({ guide: g })}
                onAlign={async (o) => {
                  if (guideTake === null || editedId === null || live === null) return;
                  const r = await alignToGuide(store, guideTake, editedId, o);
                  live.editor.apply(withWarp(live.editor.edits, r.warp, r.pitch));
                  if (props.canWrite) void updateTake(store, editedId, { aligned: true }).catch(() => undefined);
                }}
                onRemove={() => {
                  if (live === null) return;
                  const { warp: _w, ...rest } = live.editor.edits;
                  void _w;
                  live.editor.apply(rest);
                  if (props.canWrite && editedId !== null) void updateTake(store, editedId, { aligned: false }).catch(() => undefined);
                }}
              />
            ) : panelNow === 'note' && edits !== null ? (
              <NoteInspector
                notes={selectedBoxes} edits={edits.notes} regions={edits.regions} editable={editable} at={at}
                onPatch={(p, key) => patchNotes(selectedBoxes.map((n) => [n.id, p] as [string, NoteEditPatch]), key)}
                onClear={() => run({ kind: 'clear' })}
                onRegion={(r) => change(setRegion(edits, r))}
                onRemoveRegion={(id) => change(removeRegion(edits, id))}
                onSeek={(time) => transport.seek(time)}
              />
            ) : panelNow === 'render' && live !== null ? (
              <RenderPanel
                snap={live.snap} tierC={tierC} match={match} editable={editable} noteName={noteName}
                onMatch={setMatch}
                onTrackTier={(tier: Tier | null) => {
                  const tr: Record<string, unknown> = { ...(live.editor.edits.track ?? {}) };
                  if (tier === null) delete tr.tier; else tr.tier = tier;
                  change({ ...live.editor.edits, track: tr as EditList['track'] });
                }}
                onHard={(on) => {
                  const tr: Record<string, unknown> = { ...(live.editor.edits.track ?? {}) };
                  if (on) tr.hard = true; else delete tr.hard;
                  change({ ...live.editor.edits, track: tr as EditList['track'] });
                }}
                onRender={() => live.editor.runFinal()}
              />
            ) : (
              <p className="wk-note">{t('cantoriumEdit.status.noTake')}</p>
            )}
          </div>
          <p className="ct-ed-foot">{t('cantoriumEdit.foot', { count: notes.length, edited: edits === null ? 0 : Object.keys(edits.notes).length })}</p>
        </aside>
        {placement !== null && editedDoc !== null && (
          <div className="ct-ed-under" ref={placeRef}>
            <PlacementNote key={editedId ?? ''} placement={placement} take={editedDoc} editable={props.canWrite}
              devicesHref={studioPath(props.studio.library.libraryId, DEVICES)} onMove={moveTake} />
          </div>
        )}
      </div>
      {help && <ShortcutsSheet onClose={() => setHelp(false)} />}
    </div>
  );
}

