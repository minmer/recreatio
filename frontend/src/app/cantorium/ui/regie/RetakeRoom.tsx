/**
 * 2026-12-26 — SINGING AGAIN, „DO POWTÓRKI” (documentation/CANTORIUM.md "Control room"): the retake list, short and kind to the voice, each
 * place with what to do and how; and the hands-free session: one press, then the place comes round by itself — the voice from a few bars
 * before, the recording, a quick word (better, similar, not yet) with at most one hint, a short pause, again. A clearly good round ends
 * the place early; after `REGIE.stuckRounds` rounds without progress a break or another way is suggested instead of more. If the new
 * recording sounds clearly different from the old session, that is said after the first round. The best round is a proposal: it is compared
 * once with what was there, on the card of the questions, and only the answer puts it in place.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { micSettings, watchMic } from '../../../core/mic';
import { useT } from '../../../core/i18n';
import { timedNotes } from '../../../music/score/tempo';
import { Icon } from '../../../ui/icons';
import { Switch } from '../../../ui/Switch';
import { toast } from '../../../ui/dialogs';
import { REGIE } from '../../dsp/regie/constants';
import type { Question } from '../../dsp/regie/questions';
import { hintOf, verdictOf, type Reason, type RetakePlace, type Verdict } from '../../dsp/regie/retakes';
import { outputDelayS, sessionAt } from '../../engine/transport';
import { studioIndex } from '../../store/docs';
import { loadChoice } from '../devices/choice';
import { errorWords } from '../errors';
import { PRACTICE, sessionPath, studioPath } from '../paths';
import { Karaoke, type LiveLine } from '../record/Karaoke';
import { sessionTimeOfTake } from '../record/recordPlan';
import { RecordRig } from '../record/rig';
import { useSessionScore } from '../session/sessionScore';
import { voiceClass, voiceSlot } from '../voices';
import { Answer, Card, useKeys } from './Card';
import { Finished } from './Finished';
import { Compare } from './QuestionCards';
import { barWords, hintWords, quoted, reasonWords } from './regieWords';
import type { ScreenProps } from './RegieMode';
import type { RoomView } from './room';
import { playMelody, singRound, type Round } from './retakeRun';

type Phase =
  | { readonly at: 'list' }
  | { readonly at: 'opening' | 'melody' | 'sing' | 'saving' }
  | { readonly at: 'result'; readonly verdict: Verdict; readonly hint: Reason | null }
  | { readonly at: 'apart' }
  | { readonly at: 'compare'; readonly questions: readonly Question[]; readonly rounds: number }
  | { readonly at: 'notYet'; readonly rounds: number };

const ROUNDS = [1, 2, 3, 4, 5, 6] as const;

/** The value of a take over these phrases (`take` null: what plays now). */
function valueOf(view: RoomView, phrases: readonly number[], take: string | null): number {
  const v = phrases.map((i) => (take === null ? view.places[i]?.fact?.value : view.facts.phrases[i]?.takes.find((t) => t.take === take)?.value) ?? 0);
  return v.length === 0 ? 0 : v.reduce((a, b) => a + b, 0) / v.length;
}

export function RetakeRoom(p: ScreenProps) {
  const { room, sound, view, canWrite, phone, go, fail, mode } = p;
  const t = useT();
  const store = mode.studio.store, session = studioIndex(store).sessions.get(mode.sessionId)?.doc ?? null;
  const load = useSessionScore(store, session), score = load.state === 'ready' ? load.score : null;
  const [phase, setPhase] = useState<Phase>({ at: 'list' });
  const [now, setNow] = useState<RetakePlace | null>(null);
  const [round, setRound] = useState(1);
  const [rounds, setRounds] = useState<number>(REGIE.retakeRounds);
  const [melody, setMelody] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const rig = useRef<RecordRig | null>(null);
  const live = useRef<Round | null>(null);
  const serial = useRef(0);
  const line = useRef<LiveLine>({ points: [] });
  const toldApart = useRef(false);

  const close = useCallback(() => { const r = rig.current; rig.current = null; if (r !== null) void r.close().catch(() => undefined); }, []);
  /* Leaving the room: the round that runs ends (and is saved by itself), the microphone is let go. */
  useEffect(() => () => {
    serial.current += 1;
    const l = live.current;
    if (l === null) { close(); return; }
    void l.run.stop().catch(() => undefined);
    void l.saved.catch(() => undefined).finally(close);
  }, [close]);

  const stop = useCallback(() => { serial.current += 1; void live.current?.run.stop().catch(() => undefined); setPhase({ at: 'list' }); setNow(null); }, []);

  /** The hands-free session of one place. `span`: a longer passage around it is sung. */
  const sing = async (r: RetakePlace, sungBefore = 0, span: Pick<RetakePlace, 'from' | 'to' | 'phrases'> = r) => {
    const mine = (serial.current += 1), go2 = (): boolean => serial.current === mine;
    const t0 = performance.now(), start = room.view();
    if (start === null || !canWrite) return;
    sound.stop();
    setNow(r); setFailed(null); setWarning(null); setRound(1); setPhase({ at: 'opening' });
    const before = valueOf(start, span.phrases, null), segments = start.segments;
    let best: { readonly take: string; readonly value: number } | null = null, sung = sungBefore, offMic = (): void => undefined;
    try {
      rig.current ??= await RecordRig.open(loadChoice(), phone ? 'port' : undefined);
      if (!go2()) return;
      const input = { store, rig: rig.current, sessionId: mode.sessionId, trackId: room.trackId, score, timeline: room.timeline, end: room.end, segments, from: span.from, to: span.to };
      offMic = watchMic({
        left: () => { setWarning(t('cantoriumRecord.record.micLeft')); stop(); },
        silenced: (on) => { setWarning(on ? t('cantoriumRecord.record.micSilenced') : null); }
      });
      if (melody) { setPhase({ at: 'melody' }); await playMelody(input, () => !go2()); if (!go2()) return; }
      for (let n = 1; n <= rounds; n += 1) {
        setRound(n);
        line.current.points = [];
        const one = await singRound(input);
        live.current = one;
        if (!go2()) { void one.run.stop().catch(() => undefined); }
        const cap = rig.current.rec.capture, off = cap.levels.on((ev) => { for (const q of ev.pitch) line.current.points.push({ s: sessionTimeOfTake(one.plan, one.run.t0, one.startAt, one.latencyMs, q.t), cents: q.cents }); });
        setPhase((was) => (go2() ? { at: 'sing' } : was));
        await one.run.finished.finally(off);
        if (go2()) setPhase({ at: 'saving' });
        const take = await one.saved;
        live.current = null;
        await room.quietly(room.known());
        if (!go2() || take === null) return;
        sung += 1;
        await room.judged(take);
        const after = room.view();
        if (!go2() || after === null) return;
        const value = valueOf(after, span.phrases, take), verdict = verdictOf(before, value);
        if (best === null || value > best.value) best = { take, value };
        const facts = span.phrases.map((i) => after.facts.phrases[i]?.takes.find((x) => x.take === take)).filter((x) => x !== undefined);
        const hint = verdict === 'clear' ? null : facts.map(hintOf).filter((x) => x !== null)[0] ?? null;
        setPhase({ at: 'result', verdict, hint });
        if (!toldApart.current) {
          const d = await room.apart(take, span.from, span.to).catch(() => null);
          if (!go2()) return;
          if (d !== null && d > REGIE.toneApart) { toldApart.current = true; setPhase({ at: 'apart' }); await room.countRounds(r, n, (performance.now() - t0) / 1000); return; }
        }
        await new Promise((res) => setTimeout(res, REGIE.pauseS * 1000 + (hint === null ? 0 : 1500)));
        if (!go2()) return;
        if (verdict === 'clear') break;
      }
    } catch (e) {
      if (go2()) { setFailed(errorWords(e, t)); setPhase({ at: 'list' }); }
      return;
    } finally { offMic(); }
    if (!go2()) return;
    const done = room.view(), chosen = best;
    const questions = done === null || chosen === null || verdictOf(before, chosen.value) === 'notYet' ? [] : span.phrases.map((i) => room.proposal(i, chosen.take)).filter((q) => q !== null);
    const seconds = (performance.now() - t0) / 1000;
    await room.quietly({ ...room.pace('retake', seconds) }).catch(() => undefined);
    if (questions.length > 0) { setPhase({ at: 'compare', questions, rounds: sung }); return; }
    await room.countRounds(r, sung - sungBefore, seconds).catch(fail);
    setPhase({ at: 'notYet', rounds: r.rounds + sung });
  };

  const list = view.retakes, next = list[0];
  const notes = useMemo(() => { const part = view.track.part; return score === null || part === undefined ? [] : timedNotes(score, part.partId, part.voice); }, [score, view.track.part]);
  const head = useCallback((): number => {
    const l = live.current, r = rig.current;
    return l === null || r === null ? now?.from ?? 0 : sessionAt(l.plan, r.rec.ctx.currentTime - l.run.t0 - outputDelayS(r.rec.ctx)).session;
  }, [now]);
  const running = phase.at !== 'list' && phase.at !== 'compare' && phase.at !== 'notYet' && phase.at !== 'apart';
  useKeys(running ? { ' ': stop, escape: stop } : phase.at === 'list' ? { ' ': () => { if (next !== undefined) void sing(next); }, escape: () => go('home') } : {});

  const wordsOf = (r: RetakePlace): string => quoted(t, r.phrases.map((i) => room.words(i)).filter((w) => w !== '').join(' · '));
  const takes = view.facts.takes.length;

  if (phase.at === 'compare' && now !== null) {
    const q = phase.questions[0]!;
    return (
      <Compare
        key={q.id} {...p} q={q} count={null} why={t('cantoriumRegie.retake.compareWhy')}
        more={(choice) => (phase.questions.length > 1 ? {} : { label: 'retake', retakes: room.retakesWith(now, choice === 'neither' ? 'open' : 'done', phase.rounds) })}
        onDone={(_, said) => { toast(said); const rest = phase.questions.slice(1); if (rest.length > 0) setPhase({ ...phase, questions: rest }); else { setPhase({ at: 'list' }); setNow(null); } }}
      />
    );
  }
  if (now !== null && phase.at === 'apart') {
    const section = view.sections.find((s) => s.places.some((x) => x.index === now.phrases[0]));
    const longer = section === undefined || section.places.length <= now.phrases.length ? null
      : { from: section.places[0]!.from, to: section.places[section.places.length - 1]!.to, phrases: section.places.map((x) => x.index) };
    return (
      <Card id="apart" where={barWords(t, room, now.from)} words={wordsOf(now)} play={null} why={<p><Icon name="alert" /> {t('cantoriumRegie.retake.apart')}</p>}>
        <div className="ct-rg-answers">
          {longer !== null && <Answer id="longer" strong label={t('cantoriumRegie.retake.longer')} note={t('cantoriumRegie.retake.longerNote', { from: room.bar(longer.from), to: room.bar(longer.to - 0.1) })} onClick={() => { void sing(now, 0, longer); }} />}
          <Answer id="anyway" strong={longer === null} label={t('cantoriumRegie.retake.anyway')} onClick={() => { void sing(now); }} />
          <Answer id="stop" label={t('cantoriumRegie.retake.stop')} onClick={() => { setPhase({ at: 'list' }); setNow(null); }} />
        </div>
      </Card>
    );
  }
  if (now !== null && phase.at === 'notYet') {
    const stuck = phase.rounds >= REGIE.stuckRounds;
    return (
      <Card id="not-yet" where={barWords(t, room, now.from)} words={wordsOf(now)} play={null} why={stuck ? t('cantoriumRegie.retake.stuck') : t('cantoriumRegie.retake.notYetWhy')}>
        {stuck && (
          <ul className="ct-rg-ideas">
            <li>{t('cantoriumRegie.retake.ideaPause')}</li>
            <li>{t('cantoriumRegie.retake.ideaSlow')} <a href={`${studioPath(mode.studio.library.libraryId, PRACTICE)}?sesja=${mode.sessionId}`} data-ct="rg-practice">{t('cantoriumRegie.retake.toPractice')}</a></li>
            <li>{t('cantoriumRegie.retake.ideaRhythm')}</li>
          </ul>
        )}
        <div className="ct-rg-answers">
          <Answer id="more-rounds" strong={!stuck} icon="mic" label={t('cantoriumRegie.retake.more')} onClick={() => { void sing(now, phase.rounds - now.rounds); }} />
          <Answer id="next-place" strong={stuck} label={t('cantoriumRegie.retake.later')} onClick={() => { setPhase({ at: 'list' }); setNow(null); }} />
          <Answer id="drop" label={t('cantoriumRegie.retake.leave')} onClick={() => { room.dropRetake(now).then(() => { setPhase({ at: 'list' }); setNow(null); }, fail); }} />
        </div>
      </Card>
    );
  }
  if (now !== null && running) {
    const key = phase.at === 'result' ? phase.verdict : phase.at;
    return (
      <section className={`wk-box ct-rg-card ct-rg-singing is-${phase.at}`} data-ct="rg-singing" data-phase={phase.at}>
        <p className="ct-rg-where"><span>{barWords(t, room, now.from)}</span><span>{t('cantoriumRegie.retake.round', { n: round, of: rounds })}</span></p>
        <h2 className="ct-rg-words">{wordsOf(now)}</h2>
        <p className="ct-rg-phase" role="status" aria-live="assertive" data-ct="rg-phase" data-key={key}>{phase.at === 'sing' && <span className="ct-rec-dot" aria-hidden="true" />} {t(`cantoriumRegie.retake.phase.${key}`)}</p>
        <p className="ct-rg-why">{phase.at === 'result' ? (phase.hint === null ? '' : hintWords(t, view, phase.hint)) : reasonWords(t, view, now.reasons[0] ?? { key: 'weak' }, takes)}</p>
        <Karaoke notes={notes} now={head} line={line.current} voiceClass={voiceClass(voiceSlot(view.track, 0))} label={t('cantoriumRecord.karaoke.label', { name: view.track.name })} />
        {warning !== null && <p className="wk-note ct-warn" role="status">{warning}</p>}
        <button type="button" className="wk-btn ct-rg-big mo-press" onClick={stop} data-ct="rg-stop"><Icon name="pause" /> {t('cantoriumRegie.retake.stop')} <kbd className="ct-rg-key">{t('cantoriumRegie.key.space')}</kbd></button>
      </section>
    );
  }
  if (next === undefined) return <Finished {...p} words={t('cantoriumRegie.retake.empty')} />;
  const phoneSettings = micSettings();
  return (
    <>
      {failed !== null && <p className="wk-error" role="alert">{failed}{phoneSettings !== null && failed === t('cantoriumEngine.errors.permission') && <> <button type="button" className="wk-link-btn" onClick={phoneSettings}>{t('chat.compose.micSettings')}</button></>}</p>}
      {warning !== null && <p className="wk-note ct-warn" role="status">{warning}</p>}
      <Card
        id={`retake-${next.from}`} where={barWords(t, room, next.from)} words={wordsOf(next)} count={t('cantoriumRegie.retake.left', { count: list.length })}
        play={<button type="button" className="wk-btn ct-rg-big mo-press" disabled={!canWrite} onClick={() => { void sing(next); }} data-ct="rg-sing"><Icon name="mic" /> {t('cantoriumRegie.retake.sing')} <kbd className="ct-rg-key">{t('cantoriumRegie.key.space')}</kbd></button>}
        why={reasonWords(t, view, next.reasons[0] ?? { key: 'weak' }, takes)}
      >
        <p className="ct-lede">{t('cantoriumRegie.retake.how')}</p>
        <div className="ct-form-row">
          <label className="wk-field ct-narrow">
            <span>{t('cantoriumRegie.retake.rounds')}</span>
            <select value={rounds} onChange={(e) => setRounds(Number(e.target.value))} data-ct="rg-rounds">{ROUNDS.map((n) => <option key={n} value={n}>{n}</option>)}</select>
          </label>
          {view.track.part !== undefined && <Switch on={melody} onChange={setMelody} label={t('cantoriumRegie.retake.melody')} attrs={{ 'data-ct': 'rg-melody' }} />}
          <a href={sessionPath(mode.studio.library.libraryId, mode.sessionId, 'record')}>{t('cantoriumRegie.retake.headphones')}</a>
        </div>
      </Card>
      <ol className="ct-rg-list" data-ct="rg-list">
        {list.map((r) => (
          <li key={r.from}>
            <span className="ct-rg-list-main"><b>{t('cantoriumRegie.retake.entry', { bar: room.bar(r.from), words: wordsOf(r) })}</b> {reasonWords(t, view, r.reasons[0] ?? { key: 'weak' }, takes)}</span>
            {canWrite && r !== next && <button type="button" className="ct-rg-side" onClick={() => { void sing(r); }}><Icon name="mic" /> {t('cantoriumRegie.retake.now')}</button>}
            {canWrite && <button type="button" className="ct-rg-side" onClick={() => { room.dropRetake(r).then(() => toast(t('cantoriumRegie.retake.dropped'), { kind: 'ok' }), fail); }} data-ct="rg-drop">{t('cantoriumRegie.retake.leave')}</button>}
          </li>
        ))}
      </ol>
    </>
  );
}
