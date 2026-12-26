/**
 * 2026-11-22 (Part B, class) — DIE STUNDE: eine Erzählung, die die Klasse zusammen geht.
 *
 * Der Leiter spielt sie mit dem Spieler eines Lernenden (`FlowPlayer`, ohne eigenen Fortschritt: seine Antworten zählen
 * nicht für ihn). Jeder Schritt geht versiegelt an die Klasse (`step`); eine Frage, eine Wahl (Gabelung) und Kapitel
 * (welches Thema zuerst) öffnen eine Abstimmung (`question` / `poll`), jede und jeder stimmt einzeln (`answer`, versiegelt
 * für die Przyjęcia des Bereichs — nur der Leiter öffnet sie). Der Leiter sieht die Verteilung sofort, mit den benannten
 * Fehlern (`tags` der Frage) und einem Hinweis (≥ 70 % weiter, 30–70 % Nachbarn und zweite Runde, < 30 % zurück zur Folie
 * — einstellbar). Schliessen deckt auf (`reveal` / `pollend`); die Antwort der Klasse führt die Erzählung weiter, wie die
 * eines Lernenden (sie wählt `wrong:<tag>`, sie steht im Lauf für „session"/„lastAnswer").
 *
 * Die Leinwand (`LessonScreen`, „…/ekran") folgt den Ereignissen: Folie, Frage, wie viele gestimmt haben, die Verteilung —
 * nie Namen. Wer die Verteilung sieht, stellt der Leiter ein (nur er · die Klasse nach dem Schliessen · live).
 *
 * 2026-12-21 — `config.together` (`together.ts`): eine Uhr je Frage, bei Gleichstand oder ohne Stimme das Los, und auf Wunsch geht die
 * Stunde von selbst weiter (nur in dem Tab, der führt).
 *
 * 2026-12-26 (documentation/COGITA-ORDER.md F3) — was die Stunde LEITET, steht in `useLessonEngine.tsx` (der Schreibtisch auf dem
 * Handy leitet damit ebenso, `desk/LessonDesk.tsx`), die Ereignisse in `lessonEvents.ts`; hier bleibt das Bild am Computer.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';

import { useT } from '../../core/i18n';
import { TexText } from '../../ui/tex/Tex';
import { Loading } from '../../ui/Loading';
import { AnswerInput, answerText, Verdict } from '../CardFace';
import { CalcScope, CalcWay } from '../calc/calcHost';
import { checkCard } from '../cards';
import { choseNone, NONE_OF_THESE } from '../check';
import type { Card } from '../cardBasics';
import { EntityView } from '../FlowPlayer';
import { setSessionState, type SessionRow } from '../live';
import { useTick } from '../contest/clock';
import { MediaImage } from '../media/MediaImage';
import { bodies, lastOf, type Opened, type RoomPulse } from '../sessionEvents';
import { givenTextSafe, lessonNow, questionOf, type PickedEvent, type Send } from './lessonEvents';
import type { LessonOption, StepScene } from './lessonStep';
import { inVoteOrder } from './letters';
import { TogetherFields, VoteClock } from './TogetherFields';
import { type Bar, type LessonPart, type ShowVotes } from './lessonTally';
import { linesHeat } from '../reading/linesHeat';
import { LinesHeat } from '../reading/LinesHeatView';
import { stepKeyOf } from '../hostSync';
import { LessonFit } from './LessonFit';
import { useLessonEngine } from './useLessonEngine';
import { OwnChoose, OwnNow, ownRunNow, useOwn } from './desk/DeskOwn';
import './lesson.css';

/* Die Ereignisse und was gerade gilt, unter dem alten Namen (die Klasse, die Sitzungen, der Kurs lesen sie von hier). */
export { lessonNow, type LessonRevealEvent, type Send, type TallyLite } from './lessonEvents';

/** 2026-11-22 (Homer-Einheit) — eine Lektüre-Frage, deren Antworten sich als Wärmekarte je Zeile zeigen lassen. */
const heatForm = (card: Card): boolean => card.answer.form === 'lines' || card.answer.form === 'span';

/* -- Die Balken (Leiter, Leinwand, Klasse): je Möglichkeit wie viele, richtig markiert, ohne Namen ------------------ */

export function TallyBars({ bars, votes, form, reveal, tags }: {
  bars: readonly Bar[];
  votes: number;
  form?: string;
  /** Die richtige Möglichkeit zeigen (nach dem Schliessen). */
  reveal: boolean;
  tags?: readonly { readonly tag: string; readonly count: number }[];
}) {
  const t = useT();
  const labelOf = (b: Bar, i: number): string => {
    if (b.key === 'rest') return t('cogitaLesson.bars.rest');
    if (b.key === 'none' && form === 'many') return t('cogitaLearn.choice.none');
    if (form === 'truefalse') return b.key === 'true' ? t('cogitaViewsStats.sess.true') : t('cogitaViewsStats.sess.false');
    return b.label === '' ? String.fromCharCode(65 + i) : b.label;
  };
  return (
    <div className="cg-lesson-bars" data-lesson-bars={bars.length} data-lesson-votes={votes}>
      <ul>
        {bars.map((b, i) => {
          const pct = votes === 0 ? 0 : Math.round((b.count / votes) * 100);
          return (
            <li key={b.key} className={reveal ? (b.correct ? 'is-right' : 'is-wrong') : ''} data-lesson-bar={b.key} data-lesson-label={b.label} data-lesson-count={b.count}>
              <span className="cg-lesson-bar-label">{(b.key !== 'none' || form !== 'many') && <><span className="cg-lesson-letter">{String.fromCharCode(65 + i)}</span> </>}<TexText text={labelOf(b, i)} />{reveal && b.correct && <span className="cg-lesson-ok"> ✓</span>}</span>
              <svg className="cg-lesson-bar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><rect x="0" y="0" width={pct} height="8" rx="1" /></svg>
              <span className="cg-lesson-bar-n">{t('cogitaLesson.bars.count', { count: b.count, pct })}</span>
              {reveal && b.tag !== undefined && <span className="cg-lesson-tag" data-lesson-tag={b.tag}>{t('cogitaLesson.bars.error', { tag: b.tag })}</span>}
            </li>
          );
        })}
      </ul>
      {tags !== undefined && tags.length > 0 && (
        <p className="cg-muted" data-lesson-tags="">{t('cogitaLesson.bars.errors', { list: tags.map((x) => t('cogitaLesson.bars.errorN', { tag: x.tag, count: x.count })).join(' · ') })}</p>
      )}
    </div>
  );
}

/** Der Zwischenstand einer Frage als Balken, in der Folge der Abstimmung (nur Zahlen kommen an): je Möglichkeit, wahr/falsch — und „nichts davon". */
function liveBars(card: Card, counts: readonly number[], order: unknown): Bar[] {
  const a = card.answer;
  const options = a.form === 'one' || a.form === 'many' ? a.options : [];
  const keyOf = (i: number): string => (a.form === 'truefalse' ? String(i === 0) : a.form === 'many' && i === options.length ? 'none' : String(i));
  return inVoteOrder(card, order, counts.map((count, i) => ({ key: keyOf(i), label: options[i] ?? '', count, correct: false })));
}

/** Die Balken einer Abstimmung über Wege oder Themen. */
export function PollBars({ options, counts, votes, winner }: { options: readonly LessonOption[]; counts: readonly number[]; votes: number; winner: number | null }) {
  const bars: Bar[] = options.map((o, i) => ({ key: o.exit, label: o.label, count: counts[i] ?? 0, correct: winner === i }));
  return <TallyBars bars={bars} votes={votes} reveal={winner !== null} />;
}

/* -- Der Leiter ----------------------------------------------------------------------------------------------------- */

/** Der Leiter am Computer: die Erzählung, wie die Klasse sie sieht, daneben das Feld mit der Abstimmung (`useLessonEngine` leitet). */
export function LessonHost({ session, opened, send, parts, onPartsDone, ready = true, leading = true, onLead, pulse = null }: {
  /** 2026-12-21 — dieser Tab macht die selbsttätigen Schritte (Uhr, von selbst weiter); sonst `onLead`: „Prowadź stąd". */
  leading?: boolean;
  onLead?: () => Promise<void>;
  session: SessionRow;
  opened: readonly Opened[];
  send: Send;
  /** Der ganze Strom ist da und geöffnet (`useEvents`). */
  ready?: boolean;
  /**
   * 2026-11-22 (Homer) — EIN GEMEINSAMER ETAP EINER EINHEIT (`unit/UnitHost.tsx`): diese Teile statt der Einstellung der Sitzung;
   * am Ende `onPartsDone` statt des Endes der Stunde; die Einstellungen ändern nur dieses Gerät (die Einstellung trägt die Einheit).
   */
  parts?: readonly LessonPart[];
  onPartsDone?: () => void;
  /** 2026-12-26 — the room of a class: who was heard when (`desk/DeskWho.tsx`). */
  pulse?: RoomPulse | null;
}) {
  const t = useT();
  /* 2026-12-26 (COGITA-ORDER F5) — a lesson of a class: the class can work on its own, from here as from the desk; meanwhile nothing goes on by itself. */
  const ownNow = parts === undefined && ownRunNow(opened) !== null;
  const engine = useLessonEngine({ session, opened, send, ready, leading: leading && !ownNow, ...(parts === undefined ? {} : { parts }) });
  const { now, config, partAt, partName, open, atStep, given, qTally, pTally, advice, lastShow, nextByOrder, stepNow, latestStep, together, held, moveAt, narrated, showVotes, thresholds, take, busy, failed, run } = engine;
  /** Das Feld neben der Folie: am Beamer zu, am Tablet offen. */
  const [panel, setPanel] = useState(true);
  const [askRestart, setAskRestart] = useState(false);
  const own = useOwn({ opened, engine, send, act: (what) => { if (!leading && onLead !== undefined) void onLead().catch(() => undefined); what(); } });
  const [ownOpen, setOwnOpen] = useState(false);

  if (config === null) return <p className="wk-error">{t('cogitaLesson.host.noConfig')}</p>;
  if (!engine.loaded) return <Loading label={t('cogitaLesson.host.loading')} />;

  /* -- Das Feld des Leiters: wer da ist, die laufende Abstimmung, ihre Verteilung, der Hinweis, die Entscheidung ------ */
  const order = open === null ? undefined : questionOf(opened, open.index)?.order;
  const side = (
    <aside className="cg-lesson-side" aria-label={t('cogitaLesson.host.panel')} data-lesson-panel="">
      <p className="cg-row-between"><strong>{t('cogitaLesson.host.joined', { count: now.joined })}</strong>
        <button type="button" className="wk-link-btn" onClick={() => setPanel(false)}>{t('cogitaLesson.host.hidePanel')}</button></p>
      {parts === undefined && config.follow === true && session.state === 'running' && (ownNow ? (
        <>
          <OwnNow own={own} opened={opened} pulse={pulse} content={engine.content} parts={new Set(config.parts.flatMap((p) => ('flow' in p ? [p.flow] : [])))} />
          <p><button type="button" className="wk-btn" disabled={busy} onClick={own.back} title={t('cogitaFollow.desk.backSays')} data-own-back="">{t('cogitaFollow.desk.back')}</button></p>
        </>
      ) : ownOpen ? <OwnChoose own={own} opened={opened} engine={engine} onDone={() => setOwnOpen(false)} />
        : <p><button type="button" className="wk-btn wk-btn-line" onClick={() => setOwnOpen(true)} data-own-choices="">{t('cogitaFollow.desk.title')}</button></p>)}
      {together?.auto === true && !ownNow && (
        <p className="cg-row-between" data-lesson-auto={held ? 'held' : moveAt === null ? 'waits' : 'runs'}>
          <span>{held ? t('cogitaLesson.together.held') : moveAt !== null ? <AutoClock at={moveAt} /> : narrated ? t('cogitaLesson.together.narrated') : t('cogitaLesson.together.waits')}</span>
          <button type="button" className="wk-btn wk-btn-line is-small" onClick={() => engine.hold(!held)} data-lesson-hold="">{held ? t('cogitaLesson.together.resume') : t('cogitaLesson.together.hold')}</button>
        </p>
      )}
      {!leading && onLead !== undefined && (together?.auto === true || (together?.seconds ?? 0) > 0) && (
        <p className="cg-muted">{t('cogitaViewsStats.sess.leadElsewhere')} <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void run(onLead)} data-lesson-lead="">{t('cogitaViewsStats.sess.leadTake')}</button></p>
      )}
      {ownNow ? null : open === null || !atStep ? <p className="cg-muted">{t('cogitaLesson.host.noVote')}</p> : (
        <div className="cg-lesson-vote" data-lesson-vote={open.index} data-lesson-round={open.round} data-lesson-closed={open.closed ? '1' : '0'}>
          <p className="cg-muted">{open.kind === 'question' ? t('cogitaLesson.host.voteQuestion', { round: open.round }) : open.kind === 'choice' ? t('cogitaLesson.host.voteWay') : t('cogitaLesson.host.voteOrder')}
            {' · '}{t('cogitaLesson.host.voted', { count: new Set(given.map((g) => g.participant)).size, total: Math.max(now.joined, new Set(given.map((g) => g.participant)).size) })}</p>
          {!open.closed && open.deadline !== undefined && together !== undefined && <VoteClock closesAt={open.deadline} seconds={Math.max(1, together.seconds)} />}
          {qTally !== null && open.card !== undefined && <TallyBars bars={inVoteOrder(open.card, order, qTally.bars)} votes={qTally.votes} form={open.card.answer.form} reveal={open.closed} tags={qTally.tags} />}
          {open.card !== undefined && heatForm(open.card) && <LinesHeat card={open.card} counts={linesHeat(open.card, given.map((g) => g.given))} reveal={open.closed} />}
          {pTally !== null && open.options !== undefined && <PollBars options={open.options} counts={pTally.counts} votes={pTally.votes} winner={open.closed ? pTally.winner : null} />}
          {qTally !== null && open.closed && open.card !== undefined && <p>{t('cogitaLesson.host.correctIs')} <TexText text={answerText(open.card)} /></p>}
          {qTally !== null && qTally.votes > 0 && (
            <p className="cg-lesson-share" data-lesson-share={Math.round(qTally.share * 100)}>{t('cogitaLesson.host.share', { pct: Math.round(qTally.share * 100) })}
              {qTally.answer !== null && <> · {qTally.answer.correct ? t('cogitaLesson.host.classRight') : t('cogitaLesson.host.classWrong')}</>}</p>
          )}
          {open.closed && <Picked picked={open.kind === 'question' ? (qTally?.answer?.by === undefined || open.card === undefined ? undefined : { by: qTally.answer.by, label: qTally.answer.given === null ? '' : givenTextSafe(open.card, qTally.answer.given) })
            : pTally?.by === undefined || pTally.winner === null ? undefined : { by: pTally.by, label: open.options?.[pTally.winner]?.label ?? '' }} />}
          {advice !== null && open.closed && <p className={`cg-lesson-advice is-${advice}`} data-lesson-advice={advice}>{t(`cogitaLesson.advice.${advice}`)}</p>}
          <div className="wk-actions">
            {!open.closed && <button type="button" className="wk-btn" disabled={busy} data-lesson-close="" onClick={engine.close}>{t('cogitaLesson.host.close')}</button>}
            {open.closed && open.kind === 'question' && open.card !== undefined && (
              <button type="button" className="wk-btn wk-btn-line" disabled={busy} data-lesson-again="" onClick={engine.again}>{t('cogitaLesson.host.again')}</button>
            )}
            {open.closed && open.kind === 'question' && qTally?.answer != null && (
              <button type="button" className="wk-btn" disabled={busy} data-lesson-take="" onClick={take}>{t('cogitaLesson.host.takeAnswer')}</button>
            )}
            {open.closed && open.kind !== 'question' && pTally?.winner != null && open.options !== undefined && (
              <button type="button" className="wk-btn" disabled={busy} data-lesson-take="" onClick={take}>
                {t('cogitaLesson.host.takeChoice', { name: open.options[pTally.winner]!.label })}</button>
            )}
            {open.closed && advice === 'back' && lastShow !== undefined && (
              <button type="button" className="wk-btn wk-btn-line" disabled={busy} data-lesson-back="" onClick={() => engine.goTo({ flow: lastShow.flow, step: lastShow.step })}>{t('cogitaLesson.host.backToSlide')}</button>
            )}
          </div>
        </div>
      )}
      {nextByOrder !== null && stepNow !== null && stepNow.kind === 'chapters' && (open === null || open.step !== stepNow.step || open.closed) && (
        <p><button type="button" className="wk-btn wk-btn-line" data-lesson-order="" onClick={() => engine.choose(nextByOrder.exit)}>{t('cogitaLesson.host.nextByOrder', { name: nextByOrder.label })}</button></p>
      )}
      {stepNow !== null && stepNow.kind === 'end' && (
        <div className="wk-actions">
          {partAt + 1 < config.parts.length
            ? <button type="button" className="wk-btn" data-lesson-next-part="" onClick={engine.nextPart}>{t('cogitaLesson.host.nextPart', { name: partName(config.parts[partAt + 1]) })}</button>
            : onPartsDone !== undefined ? <button type="button" className="wk-btn" data-lesson-parts-done="" onClick={onPartsDone}>{t('cogitaUnit.host.ledDone')}</button>
            : <button type="button" className="wk-btn" disabled={busy} data-lesson-finish="" onClick={() => void run(() => setSessionState(session.sessionId, 'finished'))}>{t('cogitaLesson.host.finish')}</button>}
        </div>
      )}
      {session.state !== 'finished' && (askRestart ? (
        <div data-lesson-restart-ask="">
          <p>{t('cogitaLesson.host.restartSays')}</p>
          <div className="wk-actions">
            <button type="button" className="wk-btn" disabled={busy} onClick={() => { setAskRestart(false); engine.restart(); }} data-lesson-restart-yes="">{t('cogitaLesson.host.restartYes')}</button>
            <button type="button" className="wk-btn wk-btn-line" onClick={() => setAskRestart(false)}>{t('cogitaLesson.host.restartNo')}</button>
          </div>
        </div>
      ) : <p><button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => setAskRestart(true)} data-lesson-restart="">{t('cogitaLesson.host.restart')}</button></p>)}
      <details className="cg-lesson-settings">
        <summary>{t('cogitaLesson.host.settings')}</summary>
        {parts === undefined && together !== undefined && <TogetherFields value={together} onChange={(next) => engine.save({ together: next })} />}
        <label className="wk-field"><span>{t('cogitaLesson.host.showVotes')}</span>
          <select value={showVotes} data-lesson-show-votes="" onChange={(e) => engine.save({ showVotes: e.target.value as ShowVotes })}>
            {(['after', 'live', 'never'] as const).map((v) => <option key={v} value={v}>{t(`cogitaLesson.showVotes.${v}`)}</option>)}
          </select>
        </label>
        <div className="cg-row">
          <label className="wk-field"><span>{t('cogitaLesson.host.high')}</span>
            <input type="number" min={0} max={100} value={Math.round(thresholds.high * 100)} onChange={(e) => engine.save({ thresholds: { high: Math.min(1, Math.max(thresholds.low, Number(e.target.value) / 100)), low: thresholds.low } })} /></label>
          <label className="wk-field"><span>{t('cogitaLesson.host.low')}</span>
            <input type="number" min={0} max={100} value={Math.round(thresholds.low * 100)} onChange={(e) => engine.save({ thresholds: { high: thresholds.high, low: Math.max(0, Math.min(thresholds.high, Number(e.target.value) / 100)) } })} /></label>
        </div>
        <p className="cg-muted">{t('cogitaLesson.host.thresholdsSay')}</p>
      </details>
      {failed !== null && <p className="wk-error">{failed}</p>}
    </aside>
  );

  return (
    <div className={`cg-lesson${panel ? ' has-panel' : ''}`} data-lesson-host={session.sessionId} data-lesson-part={partAt}
      data-lesson-class-step={latestStep === null ? '' : stepKeyOf(latestStep)} data-lesson-here={stepNow === null ? '' : stepKeyOf(stepNow)} data-lesson-synced={engine.synced ? '1' : '0'}>
      <div className="cg-lesson-main">
        {!panel && <button type="button" className="wk-link-btn cg-lesson-showpanel" onClick={() => setPanel(true)} data-lesson-show-panel="">{t('cogitaLesson.host.showPanel', { count: open !== null && !open.closed ? new Set(given.map((g) => g.participant)).size : 0 })}</button>}
        {engine.player}
      </div>
      {panel && side}
    </div>
  );
}

/** „Weiter in 6 s". */
function AutoClock({ at }: { at: number }) {
  const t = useT();
  useTick(250);
  return <>{t('cogitaLesson.together.nextIn', { seconds: Math.max(0, Math.ceil((at - Date.now()) / 1000)) })}</>;
}

/** Womit die Geschichte weitergeht: die meisten Stimmen — oder das Los (gleich viele, keine). */
function Picked({ picked }: { picked: PickedEvent | undefined }) {
  const t = useT();
  if (picked === undefined || picked.label === '') return null;
  return <p className="cg-lesson-picked" data-lesson-picked={picked.by}>{t(`cogitaLesson.together.goes.${picked.by}`)} <strong><TexText text={picked.label} /></strong></p>;
}

/** Das Bild der Folie (wie im Spieler), bei einem gesprochenen Satz (Schritt „line") wer ihn sagt — auf der Leinwand und auf jedem Gerät. */
function SceneTop({ scene }: { scene: StepScene | undefined }) {
  if (scene === undefined || (scene.image === undefined && scene.speaker === undefined)) return null;
  return (
    <>
      {scene.speaker !== undefined && <p className="cg-lesson-speaker"><strong>{scene.speaker}</strong></p>}
      {scene.image !== undefined && <figure className="cg-lesson-figure" data-lesson-image={scene.image.id}><MediaImage media={scene.image} alt={scene.alt ?? ''} zoom /></figure>}
    </>
  );
}

/* -- Die Leinwand ---------------------------------------------------------------------------------------------------- */

export function LessonScreen({ opened, title, join }: { opened: readonly Opened[]; title: string; /** 2026-12-26 — how to join, until the first step is shown (a lesson with a code). */ join?: ReactNode }) {
  const t = useT();
  const now = lessonNow(opened);
  const v = now.vote;
  const step = now.step;
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    let gone = false;
    /* Kam die Sperre erst nach dem Aufräumen an, wird sie gleich wieder gelöst. */
    void (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen').then((l) => { lock = l; if (gone) void l.release().catch(() => undefined); }).catch(() => undefined);
    return () => { gone = true; void lock?.release().catch(() => undefined); };
  }, []);
  const onStepVote = v !== null && step !== null && (v.kind === 'question' ? v.q.step : v.p.step) === step.step;
  /* 2026-11-25 — ohne Zwischenstand (die geführte Klasse schickt keinen): die Stimmen selbst gezählt, je Teilnehmer eine. */
  const voteIndex = v === null ? -1 : v.kind === 'question' ? v.q.index : v.p.index;
  const voted = now.tally?.votes ?? new Set(bodies<{ participant: string; index: number }>(opened, 'answer').filter((a) => a.body.index === voteIndex).map((a) => a.body.participant)).size;
  /*
   * 2026-11-25 (Eigentümer: „wie die normale Folie, die normale Karte — mit Rahmen, Frage und Antworten gleich gross") — die Leinwand
   * zeigt dieselbe Karte wie das Gerät: eine Folie im Rahmen, eine Frage als Karte mit ihren Möglichkeiten (A, B, … in Rahmen), alles
   * von einer Schriftgrösse aus, die zum Schirm passt (`LessonFit`).
   */
  const form = v?.kind === 'question' ? v.q.card.answer.form : null;
  const letters = (labels: readonly string[], off: (i: number) => boolean = () => false, none = false) => (
    <ol className="cg-options cg-lesson-letters">
      {labels.map((o, i) => (
        <li key={i} className={`cg-option${off(i) ? ' is-off' : ''}`}><span className="cg-lesson-letter" aria-hidden="true">{String.fromCharCode(65 + i)}</span><span className="cg-option-text"><TexText text={o} /></span></li>
      ))}
      {none && <li className="cg-option cg-option-none" data-lesson-none=""><span className="cg-option-text">{t('cogitaLearn.choice.none')}</span></li>}
    </ol>
  );
  return (
    <LessonFit className="cg-live-screen cg-lesson-screen" data={{ 'data-lesson-screen': step?.kind ?? 'none' }} watch={`${step?.step ?? ''}:${voteIndex}:${v?.kind === 'question' ? (v.reveal === null ? 0 : 1) : v?.kind === 'poll' ? (v.end === null ? 0 : 1) : 0}`}>
      {step === null || step.kind === 'end' ? (
        <section className="cg-face cg-lesson-card">
          <h1 className="cg-lesson-title">{now.config?.title || title}</h1>
          {step === null && join}
          <p className="cg-muted">{t('cogitaViewsStats.sess.joined', { count: now.joined })}</p>
        </section>
      ) : step.kind === 'show' ? (
        <section className="cg-face cg-lesson-card cg-lesson-slide">
          {step.title !== null && <h2 className="cg-lesson-title"><TexText text={step.title} /></h2>}
          <SceneTop scene={step.scene} />
          {step.entity !== null && <EntityView entity={step.entity} />}
        </section>
      ) : v !== null && onStepVote && v.kind === 'question' ? (
        <>
          <span className="cg-muted cg-lesson-kicker">{v.q.round > 1 ? t('cogitaLesson.screen.round', { round: v.q.round }) : t('cogitaLesson.screen.vote')}</span>
          {v.q.predict === true && <p className="cg-flow-predict" role="note" data-lesson-predict="screen">{t('cogitaLearn.words.predictBefore')}</p>}
          <section className="cg-face cg-lesson-card">
            <div className="cg-prompt"><TexText text={v.q.card.prompt.map((p) => p.text).join(' ')} /></div>
            {v.reveal === null ? (
              <>
                {(form === 'one' || form === 'many') && letters(inVoteOrder(v.q.card, v.q.order, (v.q.card.answer as { options: readonly string[] }).options), undefined, form === 'many')}
                {form === 'truefalse' && letters([t('cogitaViewsStats.sess.true'), t('cogitaViewsStats.sess.false')])}
                {/* 2026-11-22 (Homer-Einheit) — Lektüre: der Abschnitt für alle, mit der Wärmekarte, sobald der Leiter Stimmen zeigt. */}
                {heatForm(v.q.card) && <LinesHeat card={v.q.card} counts={now.tally?.heat ?? []} />}
                {now.tally !== null && <TallyBars bars={liveBars(v.q.card, now.tally.counts, v.q.order)} votes={now.tally.votes} form={v.q.card.answer.form} reveal={false} />}
              </>
            ) : (
              <>
                {v.reveal.tally?.heat !== undefined && <LinesHeat card={v.reveal.card} counts={v.reveal.tally.heat} reveal />}
                {v.reveal.tally !== undefined
                  ? <TallyBars bars={inVoteOrder(v.reveal.card, v.q.order, v.reveal.tally.bars)} votes={v.reveal.tally.votes} form={v.reveal.card.answer.form} reveal tags={v.reveal.tally.tags} />
                  : <p>{t('cogitaLesson.screen.answered', { count: v.reveal.answered })}</p>}
                <p className="cg-lesson-correct">{t('cogitaLesson.host.correctIs')} <strong><TexText text={answerText(v.reveal.card)} /></strong></p>
                <Picked picked={v.reveal.picked} />
              </>
            )}
          </section>
          {v.reveal === null && v.q.deadline != null && <VoteClock closesAt={v.q.deadline} seconds={v.q.seconds ?? 60} />}
          {v.reveal === null
            ? <span className="cg-timer" data-lesson-voted={v.q.index}>{t('cogitaLesson.screen.voted', { count: voted, total: Math.max(now.joined, voted) })}</span>
            : <strong data-lesson-screen-share="">{t('cogitaLesson.screen.share', { pct: v.reveal.answered === 0 ? 0 : Math.round((v.reveal.correct / v.reveal.answered) * 100) })}</strong>}
        </>
      ) : v !== null && onStepVote && v.kind === 'poll' ? (
        <>
          <span className="cg-muted cg-lesson-kicker">{v.p.kind === 'choice' ? t('cogitaLesson.screen.pollWay') : t('cogitaLesson.screen.pollOrder')}</span>
          <section className="cg-face cg-lesson-card">
            {v.p.title !== null && <div className="cg-prompt"><TexText text={v.p.title} /></div>}
            {v.end === null
              ? letters(v.p.options.map((o) => o.label), (i) => v.p.options[i]?.open === false)
              : <>
                {v.end.counts !== undefined && <PollBars options={v.p.options} counts={v.end.counts} votes={v.end.votes} winner={v.end.winner} />}
                {v.end.winner !== null && <strong>{t('cogitaLesson.screen.chosen', { name: v.p.options[v.end.winner]?.label ?? '' })}</strong>}
              </>}
          </section>
          {v.end !== null && v.end.by !== undefined && v.end.by !== 'most' && <span className="cg-muted">{t(`cogitaLesson.together.lot.${v.end.by}`)}</span>}
          {v.end === null && v.p.deadline !== undefined && <VoteClock closesAt={v.p.deadline} seconds={v.p.seconds ?? 60} />}
          {v.end === null && <span className="cg-timer">{t('cogitaLesson.screen.voted', { count: voted, total: Math.max(now.joined, voted) })}</span>}
        </>
      ) : (
        <section className="cg-face cg-lesson-card"><h2 className="cg-lesson-title">{step.title ?? now.config?.title ?? title}</h2></section>
      )}
    </LessonFit>
  );
}

/* -- Die Klasse: jede und jeder auf dem eigenen Gerät ---------------------------------------------------------------- */

/**
 * ALS SCHÜLERIN, ALS SCHÜLER: die Folie (zum Mitlesen), die Frage (einzeln abstimmen), die Wege oder Themen (wählen),
 * nach dem Schliessen das Ergebnis — und, wenn der Leiter es zulässt, die Verteilung. Die EIGENE Stimme der ersten Runde
 * geht in den eigenen Fortschritt (wie eine Antwort in einer Powtórka); die zweite Runde (nach dem Gespräch mit dem
 * Nachbarn) zählt für die Klasse, nicht noch einmal für einen selbst. Ohne Schlüssel (nur der Code) stehen Buchstaben da.
 */
export function LessonPlay({ sessionId, opened, slots, learner, sent, onTheWay = false, onVote }: {
  sessionId: string;
  opened: readonly Opened[];
  slots: readonly { readonly index: number; readonly form: string; readonly count: number }[];
  learner: { record: (card: Card, correctness: number, extras?: { via?: string; given?: string; tags?: readonly string[] }) => unknown } | null;
  sent: ReadonlyMap<number, unknown>;
  /** 2026-12-26 — the last answer is kept on this device and has not arrived yet (`follow/keptVotes.ts`). */
  onTheWay?: boolean;
  /** `letter`: this device saw only the letters of the big screen (`letters.ts`). */
  onVote: (index: number, given: unknown, letter?: boolean) => void;
}) {
  const t = useT();
  const now = lessonNow(opened);
  const v = now.vote;
  const step = now.step;
  const slot = lastOf(slots) ?? null;
  const index = v === null ? slot?.index ?? -1 : Math.max(v.kind === 'question' ? v.q.index : v.p.index, slot?.index ?? -1);
  const [typed, setTyped] = useState('');

  /* Die eigene Stimme der ersten Runde in den eigenen Fortschritt — einmal je Frage. */
  const recorded = useRef(new Set<number>());
  const reveal = v?.kind === 'question' ? v.reveal : null;
  useEffect(() => {
    /* 2026-11-22 (I3) — eine Vorhersage zählt für niemanden. */
    if (v?.kind !== 'question' || reveal === null || learner === null || v.q.round > 1 || v.q.predict === true || recorded.current.has(reveal.index) || !sent.has(reveal.index)) return;
    recorded.current.add(reveal.index);
    const given = sent.get(reveal.index);
    learner.record(reveal.card, checkCardSafe(reveal.card, given), { via: sessionId, given: givenTextSafe(reveal.card, given) });
  }, [reveal, learner, sent, sessionId, v]);

  /* 2026-12-26 — at the end of the story the device shows what the big screen shows, not the last question for ever. */
  const ended = step !== null && step.kind === 'end';
  const stepShown = ended || step !== null && step.kind === 'show' && (v === null || (v.kind === 'question' ? v.q.step : v.p.step) !== step.step);
  if (stepShown || (v === null && slot === null)) {
    return (
      <LessonFit className="cg-live-screen cg-lesson-student" data={{ 'data-lesson-student': 'slide' }} watch={`slide:${step?.step ?? ''}`}>
        {step === null ? <p className="cg-muted">{t('cogitaViewsStats.sess.soon')}</p> : ended ? (
          <section className="cg-face cg-lesson-card" data-lesson-ended=""><h2 className="cg-lesson-title">{now.config?.title}</h2></section>
        ) : (
          <section className="cg-face cg-lesson-card cg-lesson-slide">
            {step.title !== null && <h2 className="cg-lesson-title"><TexText text={step.title} /></h2>}
            <SceneTop scene={step.scene} />
            {step.entity !== null ? <EntityView entity={step.entity} /> : <p className="cg-muted">{t('cogitaLesson.student.board')}</p>}
          </section>
        )}
      </LessonFit>
    );
  }

  /* Eine Frage mit Schlüssel: die Karte zum Beantworten. */
  if (v !== null && v.kind === 'question' && v.q.index === index) {
    const mine = sent.get(index);
    /* 2026-12-22 (WORKBENCH-ORDER.md §10) — a number slot has the calculator; its lines stay for the whole lesson, on this device. */
    return (
      <CalcScope level="task" strip={`lesson:${sessionId}`}>
      <LessonFit className="cg-live-screen cg-lesson-student" data={{ 'data-lesson-student': 'question', 'data-lesson-index': index }} watch={`q:${index}:${mine === undefined ? 0 : 1}:${v.reveal === null ? 0 : 1}`}>
        <span className="cg-muted cg-lesson-kicker">{v.q.round > 1 ? t('cogitaLesson.screen.round', { round: v.q.round }) : t('cogitaLesson.screen.vote')}</span>
        {v.q.predict === true && <p className="cg-flow-predict" role="note" data-lesson-predict="">{t('cogitaLearn.words.predictBefore')}</p>}
        {v.reveal === null && v.q.deadline != null && <VoteClock closesAt={v.q.deadline} seconds={v.q.seconds ?? 60} />}
        {/* 2026-11-25 (Eigentümer) — nach dem Abschicken bleibt alles stehen: die Frage, die Möglichkeiten, die eigene Wahl (gesperrt, ohne richtig/falsch). */}
        {v.reveal === null && (
          <section className="cg-face cg-lesson-card" data-lesson-answered={mine === undefined ? undefined : ''}>
            <div className="cg-prompt"><TexText text={v.q.card.prompt.map((p) => p.text).join(' ')} /></div>
            <AnswerInput card={v.q.card} disabled={mine !== undefined} chosen={mine} onSubmit={(given) => onVote(index, given)} />
          </section>
        )}
        {v.reveal === null && mine !== undefined && <p className="cg-muted" data-lesson-sent={onTheWay ? 'kept' : ''}>{t(onTheWay ? 'cogitaFollow.screen.kept' : 'cogitaLesson.student.sent')}</p>}
        {v.reveal === null && now.tally !== null && <TallyBars bars={liveBars(v.q.card, now.tally.counts, v.q.order)} votes={now.tally.votes} form={v.q.card.answer.form} reveal={false} />}
        {/* Aufgedeckt: dieselbe Karte, wie nach dem Prüfen beim Lernen — richtig grün, die eigene falsche rot. */}
        {v.reveal !== null && (
          <section className="cg-face cg-lesson-card" data-lesson-revealed="">
            <div className="cg-prompt"><TexText text={v.reveal.card.prompt.map((p) => p.text).join(' ')} /></div>
            {mine !== undefined
              ? <AnswerInput card={v.reveal.card} reveal={{ outcome: checkCard(v.reveal.card, mine), given: mine }} onSubmit={() => undefined} autoFocus={false} />
              : <p>{t('cogitaLesson.host.correctIs')} <strong><TexText text={answerText(v.reveal.card)} /></strong></p>}
            {mine !== undefined && <Verdict card={v.reveal.card} outcome={checkCard(v.reveal.card, mine)} given={mine} extra={<CalcWay qkey={v.reveal.card.key} />} />}
            <Picked picked={v.reveal.picked} />
            {v.reveal.tally?.heat !== undefined && <LinesHeat card={v.reveal.card} counts={v.reveal.tally.heat} reveal />}
            {v.reveal.tally !== undefined && <TallyBars bars={inVoteOrder(v.reveal.card, v.q.order, v.reveal.tally.bars)} votes={v.reveal.tally.votes} form={v.reveal.card.answer.form} reveal tags={v.reveal.tally.tags} />}
          </section>
        )}
      </LessonFit>
      </CalcScope>
    );
  }

  /* Eine Wahl (Weg oder Thema) mit Schlüssel: die Möglichkeiten beim Namen. */
  if (v !== null && v.kind === 'poll' && v.p.index === index) {
    const mine = sent.get(index);
    return (
      <LessonFit className="cg-live-screen cg-lesson-student" data={{ 'data-lesson-student': 'poll', 'data-lesson-index': index }} watch={`p:${index}:${mine === undefined ? 0 : 1}:${v.end === null ? 0 : 1}`}>
        <span className="cg-muted cg-lesson-kicker">{v.p.kind === 'choice' ? t('cogitaLesson.screen.pollWay') : t('cogitaLesson.screen.pollOrder')}</span>
        {v.end === null && v.p.deadline !== undefined && <VoteClock closesAt={v.p.deadline} seconds={v.p.seconds ?? 60} />}
        <section className="cg-face cg-lesson-card">
        {v.p.title !== null && <div className="cg-prompt"><TexText text={v.p.title} /></div>}
        {v.end === null ? (
          <div className="cg-options">
            {v.p.options.map((o, i) => (
              <button key={o.exit} type="button" className={`cg-option cg-choice-item${mine === i ? ' is-on' : ''}`} disabled={!o.open || mine !== undefined} data-lesson-option={i} onClick={() => onVote(index, i)}>
                <TexText text={o.label} />
              </button>
            ))}
          </div>
        ) : (
          <>
            {v.end.counts !== undefined && <PollBars options={v.p.options} counts={v.end.counts} votes={v.end.votes} winner={v.end.winner} />}
            {v.end.winner !== null && <strong>{t('cogitaLesson.screen.chosen', { name: v.p.options[v.end.winner]?.label ?? '' })}</strong>}
          </>
        )}
        </section>
        {v.end !== null && v.end.by !== undefined && v.end.by !== 'most' && <p className="cg-muted">{t(`cogitaLesson.together.lot.${v.end.by}`)}</p>}
        {v.end === null && mine !== undefined && <p className="cg-muted" data-lesson-sent="">{t('cogitaLesson.student.sent')}</p>}
      </LessonFit>
    );
  }

  /* Ohne Schlüssel (nur der Code): Buchstaben, wahr/falsch, ein Feld — die Frage steht an der Tafel. */
  if (slot !== null && slot.index === index) {
    const mine = sent.get(index);
    const letters = slot.form === 'one' || slot.form === 'poll' || slot.form === 'many' ? Math.max(1, slot.count) : slot.form === 'truefalse' ? 2 : 0;
    return (
      <LessonFit className="cg-live-screen cg-lesson-student" data={{ 'data-lesson-student': 'slot', 'data-lesson-index': index }} watch={`s:${index}:${mine === undefined ? 0 : 1}`}>
        <p className="cg-muted">{t('cogitaLesson.student.board')}</p>
        {mine !== undefined && <p className="cg-muted" data-lesson-sent="">{t('cogitaLesson.student.sent')}</p>}
        {letters > 0 ? (
            <div className="cg-live-buttons">
              {Array.from({ length: letters }, (_, i) => (
                <button key={i} type="button" data-lesson-option={i} disabled={mine !== undefined} className={mine !== undefined && JSON.stringify(mine) === JSON.stringify(slot.form === 'truefalse' ? i === 0 : slot.form === 'many' ? [i] : i) ? 'is-on' : undefined} onClick={() => onVote(index, slot.form === 'truefalse' ? i === 0 : slot.form === 'many' ? [i] : i, slot.form === 'one' || slot.form === 'many')}>
                  {slot.form === 'truefalse' ? (i === 0 ? t('cogitaViewsStats.sess.true') : t('cogitaViewsStats.sess.false')) : String.fromCharCode(65 + i)}
                </button>
              ))}
              {slot.form === 'many' && (
                <button type="button" data-lesson-none="" disabled={mine !== undefined} className={`cg-live-none${choseNone(mine) ? ' is-on' : ''}`} onClick={() => onVote(index, [NONE_OF_THESE])}>{t('cogitaLearn.choice.none')}</button>
              )}
            </div>
          ) : mine !== undefined ? <p data-lesson-mine="">{typeof mine === 'string' ? mine : JSON.stringify(mine)}</p>
          : slot.form === 'text' || slot.form === 'number' || slot.form === 'date' ? (
            <form className="cg-row" onSubmit={(e) => { e.preventDefault(); if (typed.trim() !== '') { onVote(index, typed.trim()); setTyped(''); } }}>
              <input value={typed} onChange={(e) => setTyped(e.target.value)} aria-label={t('cogitaLesson.student.typed')} maxLength={200} />
              <button type="submit" className="wk-btn">{t('cogitaLesson.student.send')}</button>
            </form>
          ) : <p className="cg-muted">{t('cogitaLesson.student.onlyBoard')}</p>}
      </LessonFit>
    );
  }
  return <div className="cg-live-screen cg-lesson-student"><p className="cg-muted">{t('cogitaLesson.student.board')}</p></div>;
}

const checkCardSafe = (card: Card, given: unknown): number => { try { return checkCard(card, given).correctness; } catch { return 0; } };
