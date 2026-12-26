/**
 * 2026-12-11 — DER SPIELER EINES ODCINEK (documentation/cogita-layers/DESIGN.md §4.2/§4.3, SPEC.md §3.2): die Zeitleiste
 * (`episodeModel.ts`) mit dem Medium (`MediaPlayer` — Geschwindigkeit, Fortsetzen, Media Session) oder, bei `story`, Folien und
 * Text je Segment mit „Dalej". Unterwegs:
 * <code>
 *   Haltepunkt        „Sprawdź, co zostało" / „Słuchaj dalej" — nie erzwungen; was nicht gefragt wird, geht mit (offen)
 *   Frage am Zeitpunkt  hält an, fragt, spielt weiter; übersprungen bleibt ihre Gruppe offen (D13)
 *   falsch            die Hilfe der Basis (`ContextQuestion`) und „Posłuchaj jeszcze raz od 14:20" (D14)
 *   Ende              2026-12-20 immer eine Wahl („ile pamiętasz z tej opowieści?", `EndOffer`): alle Fragen, nur falsche und nicht
 *                     gestellte, keine — je Gruppe eine (`endAsks`), mit „Zobacz slajd"; ein Haltepunkt am Ende geht darin auf. Der Knopf
 *                     „Powtórka" (Schlusskarte, Liste) öffnet dieselbe Wahl noch einmal
 * </code>
 * Die Stelle, das Gehörte und das Gefragte bleiben als Stelle des Lernenden (`flow: "episode:<id>"`, `keepPosition`) — über
 * Schliessen und Geräte hinweg. Hören gibt keine Kenntnis (D24); `present` (Zajęcia) merkt nichts.
 */

import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../../core/i18n';
import { FullFrame, InFullFrame } from '../../ui/FullFrame';
import { Loading } from '../../ui/Loading';
import type { Card } from '../cardBasics';
import { positionFor, type Learner } from '../learn';
import { contextVia, EPISODE_POSITION, timeText, type Episode, type Links } from '../layers/layers';
import { MediaPlayer, type MediaControls } from '../media/MediaPlayer';
import { keepOffline, keepStoryOffline, mediaSource, offlineWanted } from '../media/mediaStore';
import { SlideBody } from '../SlideView';
import { Markup, useAsync, useCtx } from '../ui';
import type { ContextAnswer } from '../layers/ContextQuestion';
import type { OnWhere } from '../follow/pupilWhere';
import { AskRun, CheckpointOffer, EndOffer } from './CheckpointSheet';
import { EndSlides } from './EndSlides';
import { EpisodeFactsView } from './EpisodeFactsView';
import {
  asksFor, durationIn, endAsks, endSlides, entityRef, episodeFacts, episodeFlowOf, flowSlidePlaces, introducedGroups, mediaOf, questionCard, resolveEpisode, segmentSlidePlaces, walkModelOf, type Ask
} from './episodeLib';
import {
  absAt, bareGroup, bounds, checkpointsDue, crossed, cursorAtMedia, freshState, freshWalk, groupLookup, heardShare, leftSteps, listenAgainFor,
  markAsked, mediaTimeAt, offerAt, pass, pending, positionOf, positionRef, readState, readWalk, restGroups, resumeSecond, timelineMet, timelineNamed, timelineOf,
  timelineQuestions, walkAsked, walkListenAgain, walkMet, walkNamed, walkOffer, walkPass, walkPending, walkPositionOf, walkQuestions, walkSecond, walkShare, walkTo, withResult,
  type Cursor, type EpisodeState, type GroupResults, type TimelineEvent, type WalkModel, type WalkState
} from './episodeModel';
import { StoryRestart, resetStoryPosition } from '../story/StoryRestart';
import { contentOfLibrary, FlowPlayer } from '../FlowPlayer';
import type { Flow } from '../flow';
import { NextStepCard } from '../learnNext/NextStepCard';
import { isPredict } from '../modes';
import { isFlowEpisode, shownSlideOf, type StoryMode, type StoryStepEvent } from '../story/storyCore';
import './episode.css';

export interface EpisodePlayerProps {
  readonly episode: Episode;
  /** Ein Ausschnitt: ab diesem Segment … (Zajęcia, `SessionItem` `from`). */
  readonly from?: string;
  /** … bis zu diesem Segment (einschliesslich). */
  readonly to?: string;
  /** `learn`: ein Lernender hört und antwortet (Stelle und Antworten werden gemerkt); `present`: auf der Leinwand der Zajęcia, nichts gemerkt. */
  readonly mode: 'learn' | 'present';
  /** Wer lernt (fehlt oder `null`: niemand — nichts wird gemerkt). */
  readonly learner?: Learner | null;
  readonly onClose?: () => void;
  /** Wohin „‹ …" oben links zurückführt. */
  readonly backLabel?: string;
  /** Ein beendetes Odcinek öffnet gleich die Wahl der Fragen (der Knopf „Powtórka" der Liste). */
  readonly revision?: boolean;
  /**
   * 2026-12-23 (STORY, C.6) — DIE GESCHICHTE IN DER KARTE: jeder neue Schritt mit dem, was er verlinkt (die Welt stellt die Szene an ihren
   * Turm, die Kamera reist mit ihr), und das Ende.
   */
  readonly onScene?: (e: { readonly step: string | null; readonly links: Links; readonly ended: boolean }) => void;
  /**
   * 2026-12-23 (STORY, W13/W15) — in der Welt: keine Seite „fertig" nach dem Ende (die Karte zeigt, was folgt; sie wartet am letzten
   * Ort), und wie weit der Lernende ist, steht an seinem Platz unten (der Reihe der Bühne).
   */
  readonly inWorld?: boolean;
  /**
   * 2026-12-24 (map use order §8.1) — DAS ENDE WARTET: gesetzt, öffnet sich das letzte Segment (ab zwei Segmenten) nicht; seine Zeile
   * bleibt sichtbar und zeigt `text` (worauf es wartet — der Gastgeber rechnet es mit `storyEndingWaits` aus und gibt seine Worte).
   * Nur der Segment-Spieler: ein Ablauf (`flow`) hat keine Teile. Einmal erreicht, wird nichts zurückgenommen (`endingWaitIndex`).
   */
  readonly endingWaits?: { readonly text: string } | null;
  /** 2026-12-26 (COGITA-ORDER F5) — where the learner is: at every new step and at the end; the place only, never an answer. */
  readonly onWhere?: OnWhere;
}

/** Tells the place whenever it changes (once at the beginning, too). */
function useTold(onWhere: OnWhere | undefined, step: string, done: number, total: number, over: boolean, left: readonly string[]): void {
  const tell = useRef(onWhere);
  tell.current = onWhere;
  const open = left.join(' ');
  useEffect(() => { tell.current?.({ step, done, total, state: over ? 'done' : 'here', left: open === '' ? [] : open.split(' ') }); }, [step, done, total, over, open]);
}

type Sheet =
  | { readonly kind: 'offer'; readonly offer: 'checkpoint' | 'now'; readonly name?: string; readonly carried: readonly string[]; readonly fresh: readonly string[] }
  | { readonly kind: 'ask'; readonly asks: readonly Ask[]; readonly then: 'resume' | 'finish' | 'stay' }
  | { readonly kind: 'end' }
  | { readonly kind: 'question'; readonly ev: TimelineEvent; readonly card: Card }
  | { readonly kind: 'finished' };

const NO_LINKS_HERE: Links = { towers: [], groups: [], slides: [] };

/** Wie weit ein Sprung der Zeit noch „weiterspielen" ist (Sekunden, bei doppelter Geschwindigkeit) — mehr ist ein Springen: nichts dazwischen gilt als gehört. */
const PLAY_STEP = 6;
/** Die Stelle während des Spielens höchstens so oft speichern (ms); Ereignisse sofort. */
const KEEP_EVERY = 15_000;

/**
 * 2026-12-13 — ein Odcinek mit `flow` spielt seinen Ablauf (`FlowEpisodePlayer`), sonst die Segmente wie bisher.
 * 2026-12-13 (Wybór nauki) — überall im ganzen Fenster zu haben (`FullFrame`): derselbe Spieler wandert nur ins Fenster, Hören
 * und Stelle laufen weiter. Auf der Leinwand der Zajęcia (`InFullFrame`) und im Fenster des Bausteins ohne eigenen Knopf.
 */
export function EpisodePlayer(props: EpisodePlayerProps) {
  return (
    <FullFrame title={props.episode.name} button what="episode">
      {isFlowEpisode(props.episode) ? <FlowEpisodePlayer {...props} /> : <SegmentEpisodePlayer {...props} />}
    </FullFrame>
  );
}

/* == 2026-12-13 — EIN ODCINEK AUF SEINEM ABLAUF (documentation/cogita-stories/SPEC.md §1, DESIGN.md §2.6/§3.3, P3) ===================== */
/*
  <code>
    Spieler       `FlowPlayer` mit `story` (Lesen/Hören, Medien, keine still übersprungene Frage) und `contentOfLibrary(…, {owner})` —
                  die gebundenen Fragen dieses Odcinek darf der Ablauf stellen; Antworten zählen wie überall (via flow)
    Haltepunkt    nach dem Schritt "after": der Spieler hält an (`paused`), das Blatt bietet an, was offen ist (mitgenommen zuerst)
    Antwort       eine Frage im Ablauf (keine Vorhersage) gilt als gefragt — ihre Gruppe ist nicht mehr offen
    falsch        am Haltepunkt: „Posłuchaj jeszcze raz" springt (`jumpTo`) zum letzten gegangenen Schritt, der die Gruppe verlinkte
    Ende          2026-12-20 die Wahl am Ende (`EndOffer`, `endAsks`, „Zobacz slajd"): alle getroffenen Gruppen, oder nur falsche und nicht gefragte
    Stelle        `episode:<id>`: "<schritt>@<sekunde>" (die Sekunde höchstens alle 15 s, Schritte und Antworten sofort), der Weg, p:cp / asked / res
  </code>
*/

/** „Tylko błędne i niezadane": von dem, was am Ende gefragt werden kann, was in der Geschichte nicht richtig beantwortet ist. */
const restOf = (asks: readonly Ask[], results: GroupResults): Ask[] => { const rest = new Set(restGroups(asks.map((a) => a.group), results)); return asks.filter((a) => rest.has(a.group)); };

/** Lesen oder Hören je Odcinek auf diesem Gerät (sonst: Erzählung lesen, Ton und Film hören). */
const MODE_KEY = 'cg-ep-mode:';
const storedMode = (id: string): StoryMode | null => { try { const v = localStorage.getItem(MODE_KEY + id); return v === 'read' || v === 'listen' ? v : null; } catch { return null; } };
const keepMode = (id: string, m: StoryMode): void => { try { localStorage.setItem(MODE_KEY + id, m); } catch { /* ohne Speicher: nur jetzt */ } };

function FlowEpisodePlayer(props: EpisodePlayerProps) {
  const t = useT();
  /* 2026-12-13 (U) — in einer Bühne (Wybór nauki) hat das Fenster sein „‹" schon. */
  const framed = useContext(InFullFrame);
  const { lib } = useCtx();
  const ep = useMemo(() => resolveEpisode(lib, props.episode), [lib, lib.revision, props.episode]); // eslint-disable-line react-hooks/exhaustive-deps
  const flow = useMemo(() => episodeFlowOf(lib, ep), [lib, lib.revision, ep]); // eslint-disable-line react-hooks/exhaustive-deps
  if (flow === null) {
    return (
      <div className="cg cg-ep" data-episode-player={ep.id} data-ep-mode="flow" data-ep-flow-missing="">
        {props.onClose !== undefined && !framed && <button type="button" className="wk-link-btn" onClick={props.onClose}>‹ {props.backLabel ?? t('cogitaLayers.back')}</button>}
        <header className="cg-ep-head"><h2>{ep.name}</h2></header>
        <p className="wk-empty">{t('cogitaEpisode.flow.missing')}</p>
      </div>
    );
  }
  return <FlowEpisodeRun {...props} ep={ep} flow={flow} />;
}

type FlowSheet =
  | { readonly kind: 'offer'; readonly offer: 'checkpoint' | 'now'; readonly name?: string; readonly carried: readonly string[]; readonly fresh: readonly string[] }
  | { readonly kind: 'ask'; readonly asks: readonly Ask[]; readonly then: 'resume' | 'finish' | 'stay' }
  | { readonly kind: 'end' }
  | { readonly kind: 'finished' };

function FlowEpisodeRun({ ep, flow, from, to, mode, learner = null, onClose, backLabel, revision = false, onScene, inWorld = false, onWhere }: EpisodePlayerProps & { readonly ep: Episode; readonly flow: Flow }) {
  const t = useT();
  const framed = useContext(InFullFrame);
  const { lib } = useCtx();
  const set = useAsync(() => lib.cards(), [lib, lib.revision]);
  const cards = useMemo(() => set?.cards ?? [], [set]);
  const bound = useMemo(() => (set?.context ?? []).filter((c) => c.owner === ep.id), [set, ep.id]);
  const content = useMemo(() => (set == null ? null : contentOfLibrary(lib, set.cards, { owner: ep.id })), [lib, set, ep.id]);
  const model: WalkModel = useMemo(() => walkModelOf(lib, ep, flow), [lib, lib.revision, ep, flow]); // eslint-disable-line react-hooks/exhaustive-deps
  const groupOf = useMemo(() => groupLookup([...bound, ...cards]), [cards, bound]);
  const edges = useMemo(() => new Set(flow.graph.edges.map((e) => `${e.from}>${e.to}`)), [flow]);
  const nodes = useMemo(() => new Map(flow.graph.nodes.map((n) => [n.id, n] as const)), [flow]);
  const recording = mode === 'learn' && learner !== null;
  const [restartOpen, setRestartOpen] = useState(false);
  // A replay can record answers without replacing either saved position, even on unmount.
  const preservePosition = useRef(false);
  const via = contextVia('episode', ep.id);

  const stored = useCallback(() => (recording
    ? positionFor(learner!.progress.positions, { id: EPISODE_POSITION(ep.id), ...(ep.ref === undefined ? {} : { ref: positionRef(ep.ref) }) })
    : undefined), [recording, learner, ep.id, ep.ref]);
  const flowStored = useCallback(() => (recording ? positionFor(learner!.progress.positions, { id: flow.id, ...(flow.ref === undefined ? {} : { ref: flow.ref }) }) : undefined), [recording, learner, flow.id, flow.ref]);

  /* -- Stand ---------------------------------------------------------------------------------------------------------------- */
  const [state, setStateRaw] = useState<WalkState>(() => readWalk(model, stored(), flowStored()));
  const stateRef = useRef(state);
  const setState = useCallback((next: WalkState) => { if (next === stateRef.current) return; stateRef.current = next; setStateRaw(next); }, []);
  useTold(onWhere, state.spot.step ?? '', Math.round(walkShare(model, state) * model.steps.length), model.steps.length, state.done, state.done ? [] : model.steps.filter((id) => id !== state.spot.step && !state.walked.includes(id)));
  const [sheet, setSheetRaw] = useState<FlowSheet | null>(() => (stateRef.current.done ? { kind: 'finished' } : null));
  const sheetRef = useRef(sheet);
  const setSheet = useCallback((s: FlowSheet | null) => { sheetRef.current = s; setSheetRaw(s); }, []);
  /* Hat der Lernende hier schon etwas getan (dann wird eine spät geladene Stelle nicht mehr übernommen)? */
  const touched = useRef(false);
  const lastRoot = useRef<string | null>(null);
  const [second, setSecond] = useState(() => resumeSecond(stateRef.current, flowStored()?.step));
  const [startMode] = useState<StoryMode>(() => storedMode(ep.id) ?? (ep.kind === 'story' ? 'read' : 'listen'));
  const [run, setRun] = useState(0);
  const [fresh, setFresh] = useState(false);
  /* Ein Sprung im Ablauf: „posłuchaj jeszcze raz", der Anfang eines Ausschnitts (Zajęcia). */
  const [jump, setJump] = useState<{ readonly step: string; readonly at: number } | null>(() =>
    (from !== undefined && model.steps.includes(from) && stateRef.current.spot.step === null ? { step: from, at: Date.now() } : null));

  /* Die Stelle kam später (die Antworten des Lernenden laden noch): übernehmen, solange hier nichts geschah. */
  useEffect(() => {
    if (!recording) return undefined;
    const adopt = () => {
      if (touched.current || sheetRef.current !== null) return;
      const pos = stored();
      const fpos = flowStored();
      if (pos === undefined && fpos === undefined) return;
      const next = readWalk(model, pos, fpos);
      const s = stateRef.current;
      /* 2026-12-26 — a place kept before the first step was there (none yet) does not take away the step shown since: the teacher's desk would see no place. */
      setState({ ...next, spot: next.spot.step === null ? s.spot : next.spot, walked: [...new Set([...next.walked, ...s.walked])] });
      setSecond(resumeSecond(next, fpos?.step));
      if (next.done) setSheet({ kind: 'finished' });
    };
    adopt();
    return learner!.subscribe(adopt);
  }, [recording, learner, model, stored, flowStored, setState, setSheet]);

  /* -- Merken --------------------------------------------------------------------------------------------------------------- */
  const kept = useRef<{ sig: string; at: number }>({ sig: '', at: 0 });
  const keep = useCallback((force: boolean) => {
    if (!recording || preservePosition.current) return;
    const pos = walkPositionOf(model, stateRef.current);
    /* Schritt, Weg, Haltepunkte, Gefragtes sofort; nur die Sekunde höchstens alle 15 s. */
    const sig = `${stateRef.current.spot.step ?? ''}|${pos.visited.length}|${(pos.chapters ?? []).join('|')}#${pos.done === true ? 1 : 0}`;
    if (!force && sig === kept.current.sig && Date.now() - kept.current.at < KEEP_EVERY) return;
    kept.current = { sig, at: Date.now() };
    void learner!.keepPosition(pos).catch(() => undefined);
  }, [recording, learner, model]);
  useEffect(() => { keep(false); }, [state, keep]);
  /*
    2026-12-23 (Z6) — the forced save on leaving runs on leaving only (the newest `keep` through a ref). With `[keep]` as its dependency
    it ran whenever `keep` changed: a host that hands a new episode object at each render (a new model, a new `keep`) got a save at
    each render, the save told the learner, and the learner's listeners rendered the host again — a loop at frame rate that kept the
    world's map drawing under the story and wrote the place ninety times a second.
  */
  const keepNow = useRef(keep);
  keepNow.current = keep;
  useEffect(() => () => keepNow.current(true), []);

  /* -- Was gefragt werden kann ---------------------------------------------------------------------------------------------- */
  const asksOf = useCallback((groups: readonly string[]) => asksFor(lib, cards, bound, groups, ep.id, recording ? learner : null), [lib, cards, bound, ep.id, recording, learner]);
  const askable = useCallback((groups: readonly string[]) => { const ok = new Set(asksOf(groups).map((a) => a.group)); return groups.filter((g) => ok.has(g)); }, [asksOf]);
  /*
    2026-12-20 — WAS AM ENDE GEFRAGT WIRD: jede Gruppe, der der Lernende begegnet ist (`walkMet`), dazu die der eingeführten Türme, die die
    Geschichte nicht selbst nennt — nicht bei einem Ausschnitt (Zajęcia). Was sie schon fragte, kommt als Fassung zuletzt.
  */
  const shownHere = useRef(new Set<string>());
  const endOf = (): Ask[] => {
    const s = stateRef.current;
    const told = walkQuestions(flow.graph.nodes, s.walked).map((q) => entityRef(lib, q));
    const predicted = new Set(walkQuestions(flow.graph.nodes.filter((n) => isPredict(n)), model.steps).map((q) => entityRef(lib, q)));
    const groups = [...walkMet(model, s), ...(from === undefined && to === undefined ? introducedGroups(cards, ep, walkNamed(model)) : [])];
    return endAsks(lib, cards, bound, groups, ep.id, recording ? learner : null, new Set([...shownHere.current, ...told]), predicted);
  };
  const slidesOf = (a: Ask) => {
    const s = stateRef.current;
    const step = walkListenAgain(model, s, a.group === '' ? null : a.group, a.card.about ?? []);
    const node = step === null || step.from === 'current' ? undefined : nodes.get(step.step);
    const shown = node === undefined ? null : shownSlideOf(node);
    return endSlides(lib, a, flowSlidePlaces(lib, ep, flow, s.walked), shown === null ? [] : [shown]);
  };
  /* Aus der Liste („Powtórka" an einem beendeten Odcinek): gleich die Wahl, sobald Karten und Stelle da sind. */
  const autoEnd = useRef(revision);
  useEffect(() => {
    if (!autoEnd.current || set === undefined || !state.done) return;
    autoEnd.current = false;
    if (endOf().length > 0) setSheet({ kind: 'end' });
  }, [set, state.done, setSheet]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- Weitergehen ---------------------------------------------------------------------------------------------------------- */
  const finish = () => {
    const s: WalkState = { ...stateRef.current, done: true };
    setState(s);
    keep(true);
    /* 2026-12-23 (STORY, W13) — in the world no page "finished": without questions to offer, the story is left at once (she waits there). */
    if (inWorld && endOf().length === 0 && onClose !== undefined) { onClose(); return; }
    setSheet({ kind: endOf().length > 0 ? 'end' : 'finished' });
  };

  /** Jeder neue Schritt des Ablauf-Spielers: der Weg wächst; ein verlassener Schritt mit Haltepunkt hält an; das Ende prüft. */
  const onStep = (e: StoryStepEvent) => {
    if (e.flow !== flow.id) return;
    const prev = lastRoot.current;
    lastRoot.current = e.step ?? prev;
    if (prev !== null && prev !== e.step) touched.current = true;
    let s = walkTo(model, stateRef.current, e.step, e.visited);
    onScene?.({ step: e.step, links: e.step === null ? NO_LINKS_HERE : model.linksOf(e.step) ?? NO_LINKS_HERE, ended: e.ended });
    const left = leftSteps(prev, e, (a, b) => edges.has(`${a}>${b}`));
    const ending = e.ended || (to !== undefined && left.includes(to));
    /* Mehrere Haltepunkte nach demselben Schritt: zusammen ein Blatt (der Name des ersten). */
    const due = checkpointsDue(model, s, left, ending);
    /* 2026-12-20 — am Ende gibt es genau EIN Angebot: ein Haltepunkt dort geht in der Prüfung am Ende auf (seine Gruppen sind getroffen). */
    if (due.length > 0 && ending) s = walkPass(s, due.map((c) => `cp:${c.id}`));
    else if (due.length > 0) {
      const o = walkOffer(model, s, due.map((c) => c.id));
      s = walkPass(s, due.map((c) => `cp:${c.id}`));
      const carried = askable(o.carried);
      const freshGroups = askable(o.fresh);
      if (carried.length + freshGroups.length > 0) {
        setState(s);
        setSheet({ kind: 'offer', offer: 'checkpoint', ...(due[0]!.name === undefined ? {} : { name: due[0]!.name }), carried, fresh: freshGroups });
        return;
      }
    }
    setState(s);
    if (ending && sheetRef.current === null) finish();
  };

  /** Nach dem Blatt: weiter im Ablauf (er wartete, `paused`). */
  const resume = () => setSheet(null);

  /* Eine Antwort im Ablauf (keine Vorhersage): die Gruppe der Frage ist gefragt, und richtig oder falsch. */
  const onAnswer = (step: string, card: Card, correctness: number) => {
    touched.current = true;
    shownHere.current.add(card.key);
    const node = nodes.get(step);
    if (node !== undefined && isPredict(node)) return;
    const g = card.group !== undefined ? bareGroup(card.group) : card.entity === undefined ? null : groupOf(card.entity);
    if (g !== null) setState(withResult(walkAsked(model, stateRef.current, g), g, correctness));
  };

  const stepName = (step: string): string | null => {
    const node = nodes.get(step);
    const slide = node === undefined ? null : shownSlideOf(node);
    const e = slide === null ? undefined : lib.entity(slide) ?? (() => { const hit = lib.byImportRef(slide.replace(/^@/, ''), 'entity'); return hit === undefined ? undefined : lib.entity(hit.id); })();
    return e === undefined ? null : lib.label(e);
  };
  const listenAgain = (ask: Ask) => {
    const target = walkListenAgain(model, stateRef.current, ask.group === '' ? null : ask.group, ask.card.about ?? []);
    if (target === null) return null;
    const name = stepName(target.step);
    return {
      label: target.from === 'current' || name === null ? t('cogitaEpisode.flow.listenAgainHere') : t('cogitaEpisode.flow.listenAgain', { name }),
      go: () => { touched.current = true; setSheet(null); setJump({ step: target.step, at: Date.now() }); }
    };
  };
  const checkNow = () => {
    const left = askable(walkPending(model, stateRef.current));
    if (left.length === 0) return;
    setSheet({ kind: 'offer', offer: 'now', carried: left, fresh: [] });
  };
  const startOver = (forget: boolean) => {
    setRestartOpen(false);
    preservePosition.current = !forget;
    shownHere.current.clear();
    const s = freshWalk();
    setState(s);
    setSheet(null);
    lastRoot.current = null;
    touched.current = true;
    setSecond(0);
    setJump(from !== undefined && model.steps.includes(from) ? { step: from, at: Date.now() } : null);
    setFresh(true);
    setRun((n) => n + 1);
    if (recording && forget) {
      kept.current = { sig: '', at: Date.now() };
      resetStoryPosition(learner, flow);
      void learner.keepPosition({ ...walkPositionOf(model, s), reset: true }).catch(() => undefined);
    }
  };
  const restart = () => { if (recording) setRestartOpen(true); else startOver(false); };

  /* 2026-12-13 (P1-7) — steht der Odcinek, sein Ablauf oder eines seiner Medien in `settings.offline`: alle Medien seiner Schritte bereithalten. */
  useEffect(() => { void keepStoryOffline(lib, ep, flow.id).catch(() => false); }, [lib, ep, flow.id]);

  if (set === undefined || content === null) return <Loading />;

  const open = walkPending(model, state);
  const share = Math.round(walkShare(model, state) * 100);
  const onAsked = (a: Ask, answer: ContextAnswer) => {
    touched.current = true;
    shownHere.current.add(a.card.key);
    setState(withResult(walkAsked(model, stateRef.current, a.group), a.group, answer.outcome.correctness, stateRef.current.done));
  };
  const offered = sheet?.kind === 'end' ? endOf() : [];
  /* 2026-12-25 — „Od początku" once something was walked: during the questions as ↺ in their header row (AskRun), otherwise below. */
  const canRestart = mode === 'learn' && (state.walked.length > 1 || state.done);
  /* 2026-12-23 (STORY, W13) — after the questions at the end, in the world: out to the map (no page "finished"). */
  const afterAsk = (then: 'resume' | 'finish' | 'stay') => { if (then === 'finish') { if (inWorld && onClose !== undefined) onClose(); else setSheet({ kind: 'finished' }); } else if (then === 'stay') setSheet(null); else resume(); };

  return (
    <div className="cg cg-ep" data-episode-player={ep.id} data-ep-mode="flow" data-ep-flow={flow.id} data-ep-step={state.spot.step ?? ''} data-ep-pending={open.length}>
      {restartOpen && <StoryRestart name={ep.name} onClose={() => setRestartOpen(false)} onRestart={startOver} />}
      <div className="cg-row-between">
        {onClose !== undefined && !framed && <button type="button" className="wk-link-btn" onClick={onClose}>‹ {backLabel ?? t('cogitaLayers.back')}</button>}
        {/* 2026-12-24 — how far ("Przebyto") stands in the player's header at the top, beside the sound (story.walked) */}
      </div>
      {mode === 'learn' && learner === null && <p className="cg-muted">{t('cogitaEpisode.notKept')}</p>}
      {/* 2026-12-23 (STORY, W6) — in the world the story begins with her on the map; what it needs is said there (locks, the way). */}
      {mode === 'learn' && sheet === null && state.walked.length <= 1 && !inWorld && <EpisodeFactsView facts={episodeFacts(lib, ep, flow)} needsOnly />}

      {sheet?.kind === 'offer' && (
        <CheckpointOffer kind={sheet.offer} {...(sheet.name === undefined ? {} : { name: sheet.name })} carried={sheet.carried.length} fresh={sheet.fresh.length}
          onCheck={() => setSheet({ kind: 'ask', asks: asksOf([...sheet.carried, ...sheet.fresh]), then: sheet.offer === 'now' ? 'stay' : 'resume' })}
          onLater={() => { if (sheet.offer === 'now') setSheet(null); else resume(); }} />
      )}
      {sheet?.kind === 'end' && (
        <EndOffer all={offered.length} rest={restOf(offered, state.results).length}
          onAll={() => setSheet({ kind: 'ask', asks: endOf(), then: 'finish' })}
          onRest={() => setSheet({ kind: 'ask', asks: restOf(endOf(), stateRef.current.results), then: 'finish' })}
          onNone={() => { if (inWorld && onClose !== undefined) onClose(); else setSheet({ kind: 'finished' }); }} />
      )}
      {sheet?.kind === 'ask' && (
        <AskRun key={sheet.then} lib={lib} learner={learner} asks={sheet.asks} via={via} record={recording} {...(canRestart ? { onRestart: restart } : {})}
          onAsked={onAsked} {...(sheet.then === 'finish' ? { below: (a: Ask) => <EndSlides lib={lib} slides={slidesOf(a)} /> } : { listenAgain: (a: Ask) => listenAgain(a) })} onFinish={() => afterAsk(sheet.then)} onStop={() => afterAsk(sheet.then)} />
      )}
      {sheet?.kind === 'finished' && (
        <section className="cg-card cg-ep-sheet" data-ep-finished="">
          <h2>{ep.name}</h2>
          <strong>{t('cogitaEpisode.finished')}</strong>
          {open.length > 0 && <p className="cg-muted">{t('cogitaEpisode.stillOpen', { count: open.length })}</p>}
          {/* 2026-12-26 (COGITA-ORDER D3) — what now: the one next step; the questions again, from the beginning, the list stay beside it. */}
          {mode === 'learn' && learner !== null && <NextStepCard learner={learner} bare />}
          <div className="wk-actions">
            {endOf().length > 0 && (
              <button type="button" className="wk-btn wk-btn-line" title={t('cogitaEpisode.revisionHint')} onClick={() => setSheet({ kind: 'end' })} data-ep-revision="">{t('cogitaEpisode.revision')}</button>
            )}
            <button type="button" className="wk-btn wk-btn-line" onClick={restart} data-ep-restart="">{t('cogitaEpisode.restart')}</button>
            {onClose !== undefined && <button type="button" className="wk-btn wk-btn-line" onClick={onClose}>{t('cogitaEpisode.toList')}</button>}
          </div>
        </section>
      )}

      {/* Der Ablauf bleibt eingehängt (sein Lauf bleibt), solange ein Blatt über ihm liegt: verborgen und angehalten. */}
      <section className="cg-ep-stage cg-ep-flow" data-ep-stage="" hidden={sheet !== null}>
        <FlowPlayer key={`${flow.id}:${run}`} flow={flow} content={content} learner={recording ? learner : null} gate={false} fresh={fresh} onStoryRestart={startOver} preservePosition={preservePosition.current}
          {...(onClose === undefined ? {} : { onClose })} {...(backLabel === undefined ? {} : { backLabel })} jumpTo={jump} onAnswer={onAnswer}
          story={{
            episode: ep.id, paused: sheet !== null || restartOpen, mode: startMode, second,
            onStep: (e) => onStep(e),
            onSecond: (step, sec) => { if (sheetRef.current === null) setState(walkSecond(stateRef.current, step, sec)); },
            onMode: (m) => keepMode(ep.id, m),
            walked: { label: t('cogitaEpisode.flow.walked', { percent: share }), share: share / 100 }
          }} />
        {sheet === null && open.length > 0 && (
          <div className="wk-actions">
            <button type="button" className="wk-btn wk-btn-line" onClick={checkNow} data-ep-check-now={open.length}>{t('cogitaEpisode.checkNow', { count: open.length })}</button>
          </div>
        )}
      </section>
      {canRestart && sheet?.kind !== 'finished' && sheet?.kind !== 'ask' && (
        <button type="button" className="wk-link-btn" onClick={restart} data-ep-restart="">{t('cogitaEpisode.restart')}</button>
      )}
    </div>
  );
}

/**
 * 2026-12-24 (§8.1) — welches Segment wartet: das letzte, wenn das Ende wartet, der Odcinek mindestens zwei Segmente hat, der
 * Ausschnitt bis zum Ende reicht und der Lernende es noch nicht erreicht hat (nie zurückgenommen); sonst `null`.
 */
function endingWaitIndex(tl: { readonly spans: readonly unknown[] }, hi: number, waits: EpisodePlayerProps['endingWaits'], state: { readonly done: boolean; readonly cursor: Cursor }): number | null {
  if (waits === undefined || waits === null) return null;
  const last = tl.spans.length - 1;
  if (last < 1 || hi !== last || state.done || state.cursor.seg >= last) return null;
  return last;
}

function SegmentEpisodePlayer({ episode, from, to, mode, learner = null, onClose, backLabel, revision = false, endingWaits = null, onWhere }: EpisodePlayerProps) {
  const t = useT();
  const framed = useContext(InFullFrame);
  const { lib } = useCtx();
  const ep = useMemo(() => resolveEpisode(lib, episode), [lib, lib.revision, episode]); // eslint-disable-line react-hooks/exhaustive-deps
  const media = useMemo(() => mediaOf(lib), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const tl = useMemo(() => timelineOf(ep, durationIn(media), { ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }) }), [ep, media, from, to]);
  const set = useAsync(() => lib.cards(), [lib, lib.revision]);
  const cards = useMemo(() => set?.cards ?? [], [set]);
  const bound = useMemo(() => (set?.context ?? []).filter((c) => c.owner === ep.id), [set, ep.id]);
  const groupOf = useMemo(() => groupLookup([...bound, ...cards]), [cards, bound]);
  const recording = mode === 'learn' && learner !== null;
  const [restartOpen, setRestartOpen] = useState(false);
  // A replay can record answers without replacing either saved position, even on unmount.
  const preservePosition = useRef(false);
  const via = contextVia('episode', ep.id);
  const { lo, hi } = bounds(tl);

  const stored = useCallback(() => (mode === 'learn' && learner !== null
    ? positionFor(learner.progress.positions, { id: EPISODE_POSITION(ep.id), ...(ep.ref === undefined ? {} : { ref: positionRef(ep.ref) }) })
    : undefined), [mode, learner, ep.id, ep.ref]);

  /* -- Stand ---------------------------------------------------------------------------------------------------------------- */
  const [state, setStateRaw] = useState<EpisodeState>(() => readState(tl, stored()));
  const stateRef = useRef(state);
  const setState = useCallback((next: EpisodeState) => { stateRef.current = next; setStateRaw(next); }, []);
  useTold(onWhere, tl.spans[state.cursor.seg]?.segment.id ?? '', state.done ? hi - lo + 1 : Math.max(0, Math.min(hi, state.cursor.seg) - lo), hi - lo + 1, state.done, state.done ? [] : tl.spans.slice(Math.max(lo, state.cursor.seg + 1), hi + 1).map((x) => x.segment.id));
  const [sheet, setSheetRaw] = useState<Sheet | null>(() => (stateRef.current.done ? { kind: 'finished' } : null));
  const sheetRef = useRef(sheet);
  const setSheet = useCallback((s: Sheet | null) => { sheetRef.current = s; setSheetRaw(s); }, []);
  /* Wohin es ging, als ein Haltepunkt oder eine Frage anhielt (danach geht es dorthin weiter). */
  const heading = useRef<Cursor | null>(null);
  const controls = useRef<MediaControls | null>(null);
  /* Wo das Medium beim Einhängen beginnt, und ob es gleich spielt (nach dem Ende des vorigen Segments, nach „noch einmal"). */
  const startAt = useRef(mediaTimeAt(tl, stateRef.current.cursor));
  const autoPlay = useRef(false);
  const [mount, setMount] = useState(0);
  const live = useRef<{ onTime: (s: number) => void; onEnded: () => void }>({ onTime: () => undefined, onEnded: () => undefined });
  const stableTime = useCallback((s: number) => live.current.onTime(s), []);
  const stableEnded = useCallback(() => live.current.onEnded(), []);

  /* Die Stelle kam später (die Antworten des Lernenden laden noch): übernehmen, solange hier nichts geschah. */
  useEffect(() => {
    if (!recording) return undefined;
    const adopt = () => {
      const s = stateRef.current;
      if (preservePosition.current || s.passed.size > 0 || s.done || sheetRef.current !== null) return;
      const pos = stored();
      if (pos === undefined) return;
      const next = readState(tl, pos);
      if (next.passed.size === 0 && !next.done) return;
      setState(next);
      startAt.current = mediaTimeAt(tl, next.cursor);
      setMount((n) => n + 1);
      if (next.done) setSheet({ kind: 'finished' });
    };
    adopt();
    return learner!.subscribe(adopt);
  }, [recording, learner, tl, stored, setState, setSheet]);

  /* -- Merken --------------------------------------------------------------------------------------------------------------- */
  const kept = useRef<{ chapters: string; at: number }>({ chapters: '', at: 0 });
  const keep = useCallback((force: boolean) => {
    if (!recording || preservePosition.current) return;
    const pos = positionOf(tl, stateRef.current);
    const chapters = `${(pos.chapters ?? []).join('|')}#${pos.done === true ? 1 : 0}`;
    if (!force && chapters === kept.current.chapters && Date.now() - kept.current.at < KEEP_EVERY) return;
    kept.current = { chapters, at: Date.now() };
    void learner!.keepPosition(pos).catch(() => undefined);
  }, [recording, learner, tl]);
  useEffect(() => { keep(false); }, [state, keep]);
  /* 2026-12-23 (Z6) — on leaving only, as in the flow player above (a new `keep` at each render must not save at each render). */
  const keepNow = useRef(keep);
  keepNow.current = keep;
  useEffect(() => () => keepNow.current(true), []);

  /* -- Was gefragt werden kann ---------------------------------------------------------------------------------------------- */
  const asksOf = useCallback((groups: readonly string[]) => asksFor(lib, cards, bound, groups, ep.id, recording ? learner : null), [lib, cards, bound, ep.id, recording, learner]);
  const askable = useCallback((groups: readonly string[]) => { const ok = new Set(asksOf(groups).map((a) => a.group)); return groups.filter((g) => ok.has(g)); }, [asksOf]);
  /* 2026-12-20 — WAS AM ENDE GEFRAGT WIRD, wie auf einem Ablauf. */
  const shownHere = useRef(new Set<string>());
  const endOf = (): Ask[] => {
    const s = stateRef.current;
    const groups = [...timelineMet(tl, s, groupOf), ...(from === undefined && to === undefined ? introducedGroups(cards, ep, timelineNamed(tl, groupOf)) : [])];
    return endAsks(lib, cards, bound, groups, ep.id, recording ? learner : null, new Set([...shownHere.current, ...timelineQuestions(tl, s)]));
  };
  const slidesOf = (a: Ask) => endSlides(lib, a, segmentSlidePlaces(lib, tl), tl.spans.filter((s) => s.segment.links.groups.map(bareGroup).includes(a.group)).flatMap((s) => [...s.segment.slides, ...s.segment.links.slides]));
  const autoEnd = useRef(revision);
  useEffect(() => {
    if (!autoEnd.current || set === undefined || !state.done) return;
    autoEnd.current = false;
    if (endOf().length > 0) setSheet({ kind: 'end' });
  }, [set, state.done, setSheet]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- Weitergehen ---------------------------------------------------------------------------------------------------------- */
  const pause = () => controls.current?.pause();
  /* Ein neu eingehängtes Segment spielt erst nach dem Blatt (`resume` → `play`). */
  const stop = (s: EpisodeState, next: Sheet, target: Cursor) => { autoPlay.current = false; setState(s); heading.current = target; pause(); setSheet(next); };

  /** Bis `target` gehen: jedes Ereignis dazwischen ist vorbei; ein neuer Haltepunkt mit Offenem oder eine Frage hält an (`false`). */
  const advance = (target: Cursor): boolean => {
    const s0 = stateRef.current;
    let s = s0;
    for (const e of crossed(tl, s0.cursor, target)) {
      const fresh = !s0.passed.has(e.id);
      s = pass(s, [e.id], { seg: e.seg, local: e.local });
      // Rewinding past an inline question must ask it again. Optional checkpoints stay one-shot.
      if (!fresh && e.kind !== 'question') continue;
      if (e.kind === 'question') {
        const card = questionCard(cards, bound, e.question!.question, ep.id);
        if (card !== null) { stop(s, { kind: 'question', ev: e, card }, target); return false; }
      }
      /* 2026-12-20 — am Ende genau EIN Angebot: ein Haltepunkt dort geht in der Prüfung am Ende auf. */
      if (e.kind === 'checkpoint' && !(target.seg >= hi && target.local === Infinity)) {
        const o = offerAt(tl, s, e.id, groupOf);
        const carried = askable(o.carried);
        const freshGroups = askable(o.fresh);
        if (carried.length + freshGroups.length > 0) {
          stop(s, { kind: 'offer', offer: 'checkpoint', ...(e.checkpoint?.name === undefined ? {} : { name: e.checkpoint.name }), carried, fresh: freshGroups }, target);
          return false;
        }
      }
    }
    setState(pass(s, [], target));
    return true;
  };

  const finish = () => {
    const s: EpisodeState = { ...pass(stateRef.current, [], { seg: hi, local: Infinity }), done: true };
    setState(s);
    keep(true);
    setSheet({ kind: endOf().length > 0 ? 'end' : 'finished' });
  };

  /** Ein Segment ist zu Ende: was „nach" ihm kommt, dann das nächste (oder das Ende). */
  const segmentEnded = (seg: number) => {
    if (!advance({ seg, local: Infinity })) return;
    afterSegment(seg);
  };
  /** §8.1 — the segment that waits now (null: none). */
  const waitAt = () => endingWaitIndex(tl, hi, endingWaits, stateRef.current);
  const afterSegment = (seg: number) => {
    if (seg >= hi) { finish(); return; }
    /* §8.1 — the ending waits: stay at the end of the part before it. */
    const w = waitAt();
    if (w !== null && seg + 1 >= w) { autoPlay.current = false; pause(); keep(true); return; }
    autoPlay.current = true;
    startAt.current = tl.mode === 'single' ? mediaTimeAt(tl, { seg: seg + 1, local: 0 }) : 0;
    if (!advance({ seg: seg + 1, local: 0 })) return;
    if (tl.mode === 'single') controls.current?.play();
  };

  /** Nach dem Haltepunkt oder der Frage: dorthin weiter, wohin es ging. */
  const resume = () => {
    setSheet(null);
    const h = heading.current;
    heading.current = null;
    if (h === null) return;
    if (!advance(h)) return;
    if (h.local === Infinity) afterSegment(h.seg);
    else if (tl.mode !== 'story') controls.current?.play();
  };

  /** Springen (ohne dass das Dazwischen als gehört gilt). */
  const jump = (c: Cursor, play: boolean) => {
    heading.current = null;
    setSheet(null);
    const w = waitAt();
    if (w !== null && c.seg >= w) return;
    const target = { seg: Math.min(hi, Math.max(lo, c.seg)), local: c.local === Infinity ? 0 : c.local };
    const cur = stateRef.current.cursor;
    /* Knapp davor: was genau an der Stelle beginnt (das Segment, die Marke), gilt beim Weiterspielen als gehört. */
    setState(pass(stateRef.current, [], { seg: target.seg, local: target.local - 0.01 }));
    if (tl.mode === 'single') {
      controls.current?.seek(mediaTimeAt(tl, target));
      if (play) controls.current?.play();
    } else if (target.seg !== cur.seg || tl.mode === 'segments') {
      startAt.current = target.local;
      autoPlay.current = play;
      if (target.seg !== cur.seg) setMount((n) => n + 1);
      else { controls.current?.seek(target.local); if (play) controls.current?.play(); }
    }
  };

  /* Die Zeit des Mediums. */
  const onTime = (seconds: number) => {
    if (sheetRef.current !== null) return;
    const cur = stateRef.current.cursor;
    const c = cursorAtMedia(tl, cur.seg, seconds);
    /* §8.1 — one file: the waiting ending is not played into. */
    const w = waitAt();
    if (w !== null && c.seg >= w) { pause(); segmentEnded(w - 1); return; }
    const span = tl.spans[hi]!;
    /* Ein Ausschnitt einer Datei (Zajęcia): sein Ende ist das Ende. */
    if (tl.mode === 'single' && hi < tl.spans.length - 1 && span.start !== null && span.length !== null && seconds >= span.start + span.length) { pause(); segmentEnded(hi); return; }
    const delta = seconds - mediaTimeAt(tl, cur);
    if (delta >= 0 && delta <= PLAY_STEP) advance(c);
    else setState(pass(stateRef.current, [], c));
  };
  const onEnded = () => { if (sheetRef.current === null) segmentEnded(tl.mode === 'single' ? hi : stateRef.current.cursor.seg); };

  /* Das nächste Segment schon holen (aneinander gespielt, ohne Lücke). */
  const seg = state.cursor.seg;
  useEffect(() => {
    if (tl.mode !== 'segments') return undefined;
    const next = tl.spans[seg + 1];
    const doc = next?.media === undefined || seg + 1 > hi ? undefined : media.get(next.media);
    if (doc?.file === undefined) return undefined;
    let held: { release(): void } | null = null;
    let alive = true;
    void mediaSource(lib, doc).then((h) => { if (alive) held = h; else h.release(); }, () => undefined);
    return () => { alive = false; held?.release(); };
  }, [tl, seg, hi, media, lib]);

  /* 2026-12-11 (P7, D23/P1-5) — steht der Odcinek oder eines seiner Medien in `settings.offline`: die versiegelten Stücke bereithalten. */
  useEffect(() => {
    const ids = [...new Set([ep.media, ...ep.segments.map((s) => s.media)].filter((x): x is string => x !== undefined))];
    const docs = ids.map((id) => media.get(id)).filter((d): d is NonNullable<typeof d> => d?.file !== undefined);
    if (docs.length === 0 || !offlineWanted(lib, [ep.id, ...docs.map((d) => d.id)])) return;
    void keepOffline(lib, docs).catch(() => undefined);
  }, [lib, ep, media]);

  /* -- Antworten ------------------------------------------------------------------------------------------------------------ */
  const askedCard = (a: Ask, answer: ContextAnswer) => {
    shownHere.current.add(a.card.key);
    if (a.group !== '') setState(withResult(markAsked(tl, stateRef.current, a.group, groupOf), a.group, answer.outcome.correctness, stateRef.current.done));
  };
  const listenAgain = (ask: Ask) => {
    const target = listenAgainFor(tl, stateRef.current.cursor, ask.group === '' ? null : ask.group, ask.card.about ?? []);
    const at = target.at;
    return {
      label: at === null ? t('cogitaEpisode.listenAgainSegment', { name: target.segment.name }) : t('cogitaEpisode.listenAgainAt', { time: timeText(at) }),
      go: () => jump(target.cursor, tl.mode !== 'story')
    };
  };
  const checkNow = () => {
    const left = askable(pending(tl, stateRef.current, groupOf));
    if (left.length === 0) return;
    pause();
    setSheet({ kind: 'offer', offer: 'now', carried: left, fresh: [] });
  };
  const startOver = (forget: boolean) => {
    setRestartOpen(false);
    preservePosition.current = !forget;
    shownHere.current.clear();
    const s = freshState(tl);
    setState(s);
    setSheet(null);
    heading.current = null;
    startAt.current = mediaTimeAt(tl, s.cursor);
    autoPlay.current = false;
    setMount((n) => n + 1);
    if (recording && forget) {
      kept.current = { chapters: '', at: Date.now() };
      void learner.keepPosition({ ...positionOf(tl, s), reset: true }).catch(() => undefined);
    }
  };
  const restart = () => {
    if (!recording) { startOver(false); return; }
    pause();
    setRestartOpen(true);
  };

  /* Der Spieler des Mediums bekommt feste Rückrufe, die immer das Neueste rufen. */
  live.current = { onTime, onEnded };

  if (set === undefined) return <Loading />;

  /* -- Bild ----------------------------------------------------------------------------------------------------------------- */
  const span = tl.spans[Math.min(hi, Math.max(lo, seg))]!;
  const mediaId = tl.mode === 'single' ? ep.media : span.media;
  const doc = mediaId === undefined ? undefined : media.get(mediaId);
  const playable = tl.mode !== 'story' && doc?.file !== undefined;
  const open = pending(tl, state, groupOf);
  const heard = heardShare(tl, state);
  const now = absAt(tl, state.cursor);
  const segs = tl.spans.filter((s) => s.index >= lo && s.index <= hi);
  const offered = sheet?.kind === 'end' ? endOf() : [];
  const waiting = endingWaitIndex(tl, hi, endingWaits, state);
  const waitsNext = waiting !== null && span.index + 1 >= waiting;
  /* 2026-12-25 — „Od początku": during the questions as ↺ in their header row (AskRun), otherwise below. */
  const canRestart = mode === 'learn' && (state.passed.size > 0 || state.done);
  const restartProp = canRestart ? { onRestart: restart } : {};

  return (
    <div className="cg cg-ep" data-episode-player={ep.id} data-ep-mode={tl.mode} data-ep-seg={span.segment.id} data-ep-pending={open.length}>
      {restartOpen && <StoryRestart name={ep.name} onClose={() => setRestartOpen(false)} onRestart={startOver} />}
      <div className="cg-row-between">
        {onClose !== undefined && !framed && <button type="button" className="wk-link-btn" onClick={onClose}>‹ {backLabel ?? t('cogitaLayers.back')}</button>}
        <span className="cg-muted" data-ep-heard={Math.round(heard * 100)}>{t('cogitaEpisode.heard', { percent: Math.round(heard * 100) })}</span>
      </div>
      <header className="cg-ep-head">
        <h2>{ep.name}</h2>
        {ep.description !== '' && <Markup text={ep.description} lib={lib} />}
        {mode === 'learn' && sheet === null && seg === lo && state.passed.size <= 1 && <EpisodeFactsView facts={episodeFacts(lib, ep, null)} needsOnly />}
        {mode === 'learn' && learner === null && <p className="cg-muted">{t('cogitaEpisode.notKept')}</p>}
      </header>

      {sheet?.kind === 'offer' && (
        <CheckpointOffer kind={sheet.offer} {...(sheet.name === undefined ? {} : { name: sheet.name })} carried={sheet.carried.length} fresh={sheet.fresh.length}
          onCheck={() => setSheet({ kind: 'ask', asks: asksOf([...sheet.carried, ...sheet.fresh]), then: sheet.offer === 'now' ? 'stay' : 'resume' })}
          onLater={() => { if (sheet.offer === 'now') setSheet(null); else resume(); }} />
      )}
      {sheet?.kind === 'end' && (
        <EndOffer all={offered.length} rest={restOf(offered, state.results).length}
          onAll={() => setSheet({ kind: 'ask', asks: endOf(), then: 'finish' })}
          onRest={() => setSheet({ kind: 'ask', asks: restOf(endOf(), stateRef.current.results), then: 'finish' })}
          onNone={() => setSheet({ kind: 'finished' })} />
      )}
      {sheet?.kind === 'ask' && (
        <AskRun key={sheet.then} lib={lib} learner={learner} asks={sheet.asks} via={via} record={recording} {...restartProp}
          onAsked={askedCard} {...(sheet.then === 'finish' ? { below: (a: Ask) => <EndSlides lib={lib} slides={slidesOf(a)} /> } : { listenAgain: (a: Ask) => listenAgain(a) })}
          onFinish={() => { if (sheet.then === 'finish') setSheet({ kind: 'finished' }); else if (sheet.then === 'stay') setSheet(null); else resume(); }}
          onStop={() => { if (sheet.then === 'finish') setSheet({ kind: 'finished' }); else if (sheet.then === 'stay') setSheet(null); else resume(); }} />
      )}
      {sheet?.kind === 'question' && (
        <AskRun lib={lib} learner={learner} asks={[{ group: groupOf(sheet.ev.question!.question) ?? '', card: sheet.card }]} via={via} record={recording} {...restartProp}
          title={<strong>{sheet.ev.at === null ? t('cogitaEpisode.question') : t('cogitaEpisode.questionAt', { time: timeText(sheet.ev.at) })}</strong>}
          onAsked={askedCard} listenAgain={(a) => listenAgain(a)} onFinish={resume} onStop={resume} />
      )}
      {sheet?.kind === 'finished' && (
        <section className="cg-card cg-ep-sheet" data-ep-finished="">
          <strong>{t('cogitaEpisode.finished')}</strong>
          {open.length > 0 && <p className="cg-muted">{t('cogitaEpisode.stillOpen', { count: open.length })}</p>}
          {/* 2026-12-26 (COGITA-ORDER D3) — what now: the one next step; the questions again, from the beginning, the list stay beside it. */}
          {mode === 'learn' && learner !== null && <NextStepCard learner={learner} bare />}
          <div className="wk-actions">
            {endOf().length > 0 && (
              <button type="button" className="wk-btn wk-btn-line" title={t('cogitaEpisode.revisionHint')} onClick={() => setSheet({ kind: 'end' })} data-ep-revision="">{t('cogitaEpisode.revision')}</button>
            )}
            <button type="button" className="wk-btn wk-btn-line" onClick={restart} data-ep-restart="">{t('cogitaEpisode.restart')}</button>
            {onClose !== undefined && <button type="button" className="wk-btn wk-btn-line" onClick={onClose}>{t('cogitaEpisode.toList')}</button>}
          </div>
        </section>
      )}

      {(
        <section className="cg-ep-stage" data-ep-stage="" hidden={sheet?.kind === 'finished'}>
          <div className="cg-row-between">
            <strong data-ep-segment-name="">{span.segment.name}</strong>
            {now !== null && tl.mode !== 'story' && <span className="cg-muted">{timeText(now)}{tl.total === null ? '' : ` / ${timeText(tl.total)}`}</span>}
          </div>
          {playable && doc !== undefined && (
            <MediaPlayer key={tl.mode === 'single' ? `one:${mount}` : `seg:${span.index}:${mount}`} media={doc} kind={ep.kind === 'video' ? 'video' : 'audio'}
              startAt={startAt.current} autoPlay={autoPlay.current} title={span.segment.name} artist={ep.name}
              onTime={stableTime} onEnded={stableEnded}
              onReady={(c) => { controls.current = c; }} />
          )}
          {tl.mode !== 'story' && !playable && <p className="cg-muted" data-ep-no-media="">{t('cogitaEpisode.noMedia')}</p>}
          {span.segment.text !== undefined && <Markup text={span.segment.text} lib={lib} />}
          {span.segment.slides.map((id) => {
            const e = lib.entity(id);
            return e === undefined ? null : <article key={id} className="cg-card cg-ep-slide" data-ep-slide={id}><h3>{lib.label(e)}</h3><SlideBody lib={lib} entity={e} /></article>;
          })}
          {sheet === null && <div className="wk-actions">
            {(tl.mode === 'story' || !playable) && span.index > lo && (
              <button type="button" className="wk-btn wk-btn-line" onClick={() => jump({ seg: span.index - 1, local: 0 }, false)} data-ep-prev="">{t('cogitaEpisode.prev')}</button>
            )}
            {(tl.mode === 'story' || !playable) && (
              <button type="button" className="wk-btn" onClick={() => segmentEnded(span.index)} disabled={waitsNext && state.cursor.local === Infinity} data-ep-next="">{span.index >= hi ? t('cogitaEpisode.end') : t('cogitaEpisode.next')}</button>
            )}
            {waitsNext && endingWaits !== null && <span className="cg-muted" data-ep-waits="">{endingWaits.text}</span>}
            {open.length > 0 && (
              <button type="button" className="wk-btn wk-btn-line" onClick={checkNow} data-ep-check-now={open.length}>{t('cogitaEpisode.checkNow', { count: open.length })}</button>
            )}
          </div>}
        </section>
      )}

      {segs.length > 1 && (
        <details className="cg-ep-chapters" data-ep-chapters={segs.length}>
          <summary>{t('cogitaEpisode.chapters', { count: segs.length })}</summary>
          <ol>
            {segs.map((s) => {
              const heardIt = state.passed.has(`seg:${s.segment.id}`);
              return (
                <li key={s.segment.id} className={s.index === span.index ? 'is-on' : undefined}>
                  {waiting !== null && s.index >= waiting && endingWaits !== null ? (
                    <span className="cg-muted" data-ep-chapter={s.segment.id} data-ep-chapter-waits="">{s.segment.name} · {endingWaits.text}</span>
                  ) : (
                    <button type="button" className="wk-link-btn" onClick={() => jump({ seg: s.index, local: 0 }, tl.mode !== 'story' && playable)} data-ep-chapter={s.segment.id}>
                      {s.segment.name}{s.start !== null && tl.mode !== 'story' ? ` · ${timeText(s.start)}` : ''}
                    </button>
                  )}
                  {heardIt && <span className="cg-muted"> · {t('cogitaEpisode.heardMark')}</span>}
                </li>
              );
            })}
          </ol>
        </details>
      )}
      {canRestart && sheet?.kind !== 'finished' && sheet?.kind !== 'ask' && sheet?.kind !== 'question' && (
        <button type="button" className="wk-link-btn" onClick={restart} data-ep-restart="">{t('cogitaEpisode.restart')}</button>
      )}
    </div>
  );
}
