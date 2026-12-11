/**
 * 2026-12-11 — DER SPIELER EINES ODCINEK (documentation/cogita-layers/DESIGN.md §4.2/§4.3, SPEC.md §3.2): die Zeitleiste
 * (`episodeModel.ts`) mit dem Medium (`MediaPlayer` — Geschwindigkeit, Fortsetzen, Media Session) oder, bei `story`, Folien und
 * Text je Segment mit „Dalej". Unterwegs:
 * <code>
 *   Haltepunkt        „Sprawdź, co zostało" / „Słuchaj dalej" — nie erzwungen; was nicht gefragt wird, geht mit (offen)
 *   Frage am Zeitpunkt  hält an, fragt, spielt weiter; übersprungen bleibt ihre Gruppe offen (D13)
 *   falsch            die Hilfe der Basis (`ContextQuestion`) und „Posłuchaj jeszcze raz od 14:20" (D14)
 *   Ende              die Schlussprüfung: alles noch Offene
 * </code>
 * Die Stelle, das Gehörte und das Gefragte bleiben als Stelle des Lernenden (`flow: "episode:<id>"`, `keepPosition`) — über
 * Schliessen und Geräte hinweg. Hören gibt keine Kenntnis (D24); `present` (Zajęcia) merkt nichts.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../../core/i18n';
import { Loading } from '../../ui/Loading';
import type { Card } from '../cardBasics';
import { positionFor, type Learner } from '../learn';
import { contextVia, EPISODE_POSITION, timeText, type Episode } from '../layers/layers';
import { MediaPlayer, type MediaControls } from '../media/MediaPlayer';
import { keepOffline, mediaSource, offlineWanted } from '../media/mediaStore';
import { SlideBody } from '../SlideView';
import { Markup, useAsync, useCtx } from '../ui';
import { AskRun, CheckpointOffer } from './CheckpointSheet';
import { asksFor, durationIn, mediaOf, questionCard, resolveEpisode, type Ask } from './episodeLib';
import {
  absAt, bounds, closingGroups, crossed, cursorAtMedia, freshState, groupLookup, heardShare, listenAgainFor, markAsked, mediaTimeAt, offerAt, pass,
  pending, positionOf, positionRef, readState, timelineOf, type Cursor, type EpisodeState, type TimelineEvent
} from './episodeModel';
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
}

type Sheet =
  | { readonly kind: 'offer'; readonly offer: 'checkpoint' | 'closing' | 'now'; readonly name?: string; readonly carried: readonly string[]; readonly fresh: readonly string[] }
  | { readonly kind: 'ask'; readonly asks: readonly Ask[]; readonly then: 'resume' | 'finish' | 'stay' }
  | { readonly kind: 'question'; readonly ev: TimelineEvent; readonly card: Card }
  | { readonly kind: 'finished' };

/** Wie weit ein Sprung der Zeit noch „weiterspielen" ist (Sekunden, bei doppelter Geschwindigkeit) — mehr ist ein Springen: nichts dazwischen gilt als gehört. */
const PLAY_STEP = 6;
/** Die Stelle während des Spielens höchstens so oft speichern (ms); Ereignisse sofort. */
const KEEP_EVERY = 15_000;

export function EpisodePlayer({ episode, from, to, mode, learner = null, onClose, backLabel }: EpisodePlayerProps) {
  const t = useT();
  const { lib } = useCtx();
  const ep = useMemo(() => resolveEpisode(lib, episode), [lib, lib.revision, episode]); // eslint-disable-line react-hooks/exhaustive-deps
  const media = useMemo(() => mediaOf(lib), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const tl = useMemo(() => timelineOf(ep, durationIn(media), { ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }) }), [ep, media, from, to]);
  const set = useAsync(() => lib.cards(), [lib, lib.revision]);
  const cards = useMemo(() => set?.cards ?? [], [set]);
  const bound = useMemo(() => (set?.context ?? []).filter((c) => c.owner === ep.id), [set, ep.id]);
  const groupOf = useMemo(() => groupLookup([...bound, ...cards]), [cards, bound]);
  const recording = mode === 'learn' && learner !== null;
  const via = contextVia('episode', ep.id);
  const { lo, hi } = bounds(tl);

  const stored = useCallback(() => (mode === 'learn' && learner !== null
    ? positionFor(learner.progress.positions, { id: EPISODE_POSITION(ep.id), ...(ep.ref === undefined ? {} : { ref: positionRef(ep.ref) }) })
    : undefined), [mode, learner, ep.id, ep.ref]);

  /* -- Stand ---------------------------------------------------------------------------------------------------------------- */
  const [state, setStateRaw] = useState<EpisodeState>(() => readState(tl, stored()));
  const stateRef = useRef(state);
  const setState = useCallback((next: EpisodeState) => { stateRef.current = next; setStateRaw(next); }, []);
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
      if (s.passed.size > 0 || s.done || sheetRef.current !== null) return;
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
    if (!recording) return;
    const pos = positionOf(tl, stateRef.current);
    const chapters = `${(pos.chapters ?? []).join('|')}#${pos.done === true ? 1 : 0}`;
    if (!force && chapters === kept.current.chapters && Date.now() - kept.current.at < KEEP_EVERY) return;
    kept.current = { chapters, at: Date.now() };
    void learner!.keepPosition(pos).catch(() => undefined);
  }, [recording, learner, tl]);
  useEffect(() => { keep(false); }, [state, keep]);
  useEffect(() => () => keep(true), [keep]);

  /* -- Was gefragt werden kann ---------------------------------------------------------------------------------------------- */
  const asksOf = useCallback((groups: readonly string[]) => asksFor(lib, cards, bound, groups, ep.id, recording ? learner : null), [lib, cards, bound, ep.id, recording, learner]);
  const askable = useCallback((groups: readonly string[]) => { const ok = new Set(asksOf(groups).map((a) => a.group)); return groups.filter((g) => ok.has(g)); }, [asksOf]);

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
      if (!fresh) continue;
      if (e.kind === 'question') {
        const card = questionCard(cards, bound, e.question!.question, ep.id);
        if (card !== null) { stop(s, { kind: 'question', ev: e, card }, target); return false; }
      }
      if (e.kind === 'checkpoint') {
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
    const left = askable(closingGroups(tl, s, groupOf));
    setSheet(left.length > 0 ? { kind: 'offer', offer: 'closing', carried: left, fresh: [] } : { kind: 'finished' });
  };

  /** Ein Segment ist zu Ende: was „nach" ihm kommt, dann das nächste (oder das Ende). */
  const segmentEnded = (seg: number) => {
    if (!advance({ seg, local: Infinity })) return;
    afterSegment(seg);
  };
  const afterSegment = (seg: number) => {
    if (seg >= hi) { finish(); return; }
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
  const asked = (group: string) => { if (group !== '') setState(markAsked(tl, stateRef.current, group, groupOf)); };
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
  const restart = () => {
    const s = freshState(tl);
    setState(s);
    setSheet(null);
    heading.current = null;
    startAt.current = mediaTimeAt(tl, s.cursor);
    autoPlay.current = false;
    setMount((n) => n + 1);
    if (recording) { kept.current = { chapters: '', at: Date.now() }; void learner!.keepPosition({ ...positionOf(tl, s), reset: true }).catch(() => undefined); }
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

  return (
    <div className="cg cg-ep" data-episode-player={ep.id} data-ep-mode={tl.mode} data-ep-seg={span.segment.id} data-ep-pending={open.length}>
      <div className="cg-row-between">
        {onClose !== undefined && <button type="button" className="wk-link-btn" onClick={onClose}>‹ {backLabel ?? t('cogitaLayers.back')}</button>}
        <span className="cg-muted" data-ep-heard={Math.round(heard * 100)}>{t('cogitaEpisode.heard', { percent: Math.round(heard * 100) })}</span>
      </div>
      <header className="cg-ep-head">
        <h2>{ep.name}</h2>
        {ep.description !== '' && <Markup text={ep.description} lib={lib} />}
        {mode === 'learn' && learner === null && <p className="cg-muted">{t('cogitaEpisode.notKept')}</p>}
      </header>

      {sheet?.kind === 'offer' && (
        <CheckpointOffer kind={sheet.offer} {...(sheet.name === undefined ? {} : { name: sheet.name })} carried={sheet.carried.length} fresh={sheet.fresh.length}
          onCheck={() => setSheet({ kind: 'ask', asks: asksOf([...sheet.carried, ...sheet.fresh]), then: sheet.offer === 'closing' ? 'finish' : sheet.offer === 'now' ? 'stay' : 'resume' })}
          onLater={() => { if (sheet.offer === 'closing') setSheet({ kind: 'finished' }); else if (sheet.offer === 'now') setSheet(null); else resume(); }} />
      )}
      {sheet?.kind === 'ask' && (
        <AskRun lib={lib} learner={learner} asks={sheet.asks} via={via} record={recording}
          onAsked={(a) => asked(a.group)} listenAgain={(a) => listenAgain(a)}
          onFinish={() => { if (sheet.then === 'finish') setSheet({ kind: 'finished' }); else if (sheet.then === 'stay') setSheet(null); else resume(); }}
          onStop={() => { if (sheet.then === 'finish') setSheet({ kind: 'finished' }); else if (sheet.then === 'stay') setSheet(null); else resume(); }} />
      )}
      {sheet?.kind === 'question' && (
        <AskRun lib={lib} learner={learner} asks={[{ group: groupOf(sheet.ev.question!.question) ?? '', card: sheet.card }]} via={via} record={recording}
          title={<strong>{sheet.ev.at === null ? t('cogitaEpisode.question') : t('cogitaEpisode.questionAt', { time: timeText(sheet.ev.at) })}</strong>}
          onAsked={(a) => asked(a.group)} listenAgain={(a) => listenAgain(a)} onFinish={resume} onStop={resume} />
      )}
      {sheet?.kind === 'finished' && (
        <section className="cg-card cg-ep-sheet" data-ep-finished="">
          <strong>{t('cogitaEpisode.finished')}</strong>
          {open.length > 0 && <p className="cg-muted">{t('cogitaEpisode.stillOpen', { count: open.length })}</p>}
          <div className="wk-actions">
            {askable(closingGroups(tl, state, groupOf)).length > 0 && (
              <button type="button" className="wk-btn" onClick={() => setSheet({ kind: 'ask', asks: asksOf(closingGroups(tl, state, groupOf)), then: 'finish' })} data-ep-check="">{t('cogitaEpisode.sheet.check')}</button>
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
              <button type="button" className="wk-btn" onClick={() => segmentEnded(span.index)} data-ep-next="">{span.index >= hi ? t('cogitaEpisode.end') : t('cogitaEpisode.next')}</button>
            )}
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
                  <button type="button" className="wk-link-btn" onClick={() => jump({ seg: s.index, local: 0 }, tl.mode !== 'story' && playable)} data-ep-chapter={s.segment.id}>
                    {s.segment.name}{s.start !== null && tl.mode !== 'story' ? ` · ${timeText(s.start)}` : ''}
                  </button>
                  {heardIt && <span className="cg-muted"> · {t('cogitaEpisode.heardMark')}</span>}
                </li>
              );
            })}
          </ol>
        </details>
      )}
      {mode === 'learn' && (state.passed.size > 0 || state.done) && sheet?.kind !== 'finished' && (
        <button type="button" className="wk-link-btn" onClick={restart} data-ep-restart="">{t('cogitaEpisode.restart')}</button>
      )}
    </div>
  );
}
