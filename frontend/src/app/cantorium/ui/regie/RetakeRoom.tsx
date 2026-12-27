/**
 * 2026-12-26 — SINGING AGAIN, „DO POWTÓRKI” (documentation/CANTORIUM.md "Control room"): the retake list, short and kind to the voice, each
 * place with what to do and how; and the hands-free session: one press, then the place comes round by itself — the voice from a few bars
 * before, the recording, a quick word (better, similar, not yet) with at most one hint, a short pause, again. A clearly good round ends
 * the place early; after `REGIE.stuckRounds` rounds without progress a break or another way is suggested instead of more.
 * 2026-12-27 — Only the marked words are recorded (`RangePick`: a tap makes it longer or shorter). Nothing interrupts the rounds; at the
 * end they stand side by side, the best one first (`record/Decide.tsx`), the best plays at once in its place over the other voices, and
 * the singer keeps or discards. What is kept goes into its place (undoable); a recording that sounds unlike the old session is said
 * there. With „ask me after every round”, and with a single round, the question comes after each. Then the next place.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { micSettings, watchMic } from '../../../core/mic';
import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { Switch } from '../../../ui/Switch';
import { toast } from '../../../ui/dialogs';
import { REGIE } from '../../dsp/regie/constants';
import { hintOf, verdictOf, type Reason, type RetakePlace, type Verdict } from '../../dsp/regie/retakes';
import { outputDelayS, sessionAt } from '../../engine/transport';
import { studioIndex } from '../../store/docs';
import { sungAs } from '../../store/sung';
import { rowName } from '../rowNames';
import { targetsOf } from '../../analysis/inputs';
import { loadChoice } from '../devices/choice';
import { errorWords } from '../errors';
import { PRACTICE, sessionPath, studioPath } from '../paths';
import { Decide, type DecideRow } from '../record/Decide';
import { Karaoke, type LiveLine } from '../record/Karaoke';
import { sessionTimeOfTake } from '../record/recordPlan';
import { RecordRig } from '../record/rig';
import { discard, keep, useUndecided } from '../record/undecided';
import { openAnalysis } from '../../analysis/client';
import { useSessionScore } from '../session/sessionScore';
import { voiceClass, voiceSlot } from '../voices';
import { Answer, Card, useKeys } from './Card';
import { Finished } from './Finished';
import { LineButton, LineText, RangePick, rangeText, WordHead } from './LineCard';
import { hintWords, reasonWords } from './regieWords';
import type { ScreenProps } from './RegieMode';
import type { Choice, WordRange } from './room';
import { Waiting } from './Waiting';
import { playMelody, singRound, type Round } from './retakeRun';
import { heardSources, useBase } from '../session/baseVoices';

/** A round that was sung: the recording's id, its points, one hint. */
interface Sung { readonly id: string; readonly n: number; readonly value: number; readonly verdict: Verdict; readonly hint: Reason | null }

type Phase =
  | { readonly at: 'list' }
  | { readonly at: 'opening' | 'melody' | 'sing' | 'saving' }
  | { readonly at: 'result'; readonly verdict: Verdict; readonly hint: Reason | null }
  | { readonly at: 'decide'; readonly rounds: readonly Sung[]; readonly apart: boolean }
  | { readonly at: 'notYet'; readonly rounds: number };

const ROUNDS = [1, 2, 3, 4, 5, 6] as const;
const ASK_KEY = 'cantorium.regie.askEach.v1';
const askStored = (): boolean => { try { return localStorage.getItem(ASK_KEY) === '1'; } catch { return false; } };

export function RetakeRoom(p: ScreenProps) {
  const { room, sound, view, canWrite, phone, go, fail, mode } = p;
  const t = useT();
  const base = useBase();
  const store = mode.studio.store, session = studioIndex(store).sessions.get(mode.sessionId)?.doc ?? null;
  const load = useSessionScore(store, session), score = load.state === 'ready' ? load.score : null;
  const [phase, setPhase] = useState<Phase>({ at: 'list' });
  const [now, setNow] = useState<{ readonly place: RetakePlace; readonly range: WordRange } | null>(null);
  const [ranges, setRanges] = useState<Readonly<Record<string, WordRange>>>({});
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState(1);
  const [rounds, setRounds] = useState<number>(REGIE.retakeRounds);
  const [askEach, setAskEach] = useState(askStored);
  const [melody, setMelody] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const rig = useRef<RecordRig | null>(null);
  const live = useRef<Round | null>(null);
  const serial = useRef(0);
  const line = useRef<LiveLine>({ points: [] });
  const lanes = new Map(useUndecided().flatMap((g) => g.lanes.map((l) => [l.id, l] as const)));

  const close = useCallback(() => { const r = rig.current; rig.current = null; if (r !== null) void r.close().catch(() => undefined); }, []);
  /* Leaving the room: the round that runs ends (and waits for its decision), the microphone is let go. */
  useEffect(() => () => {
    serial.current += 1;
    const l = live.current;
    if (l === null) { close(); return; }
    void l.run.stop().catch(() => undefined);
    void l.made.catch(() => undefined).finally(close);
  }, [close]);

  const stop = useCallback(() => { serial.current += 1; void live.current?.run.stop().catch(() => undefined); setPhase({ at: 'list' }); setNow(null); }, []);
  const rangeOf = (r: RetakePlace): WordRange => ranges[String(r.from)] ?? room.rangeOf(r);

  /* -- the rounds ------------------------------------------------------------------------------------------------------------------- */

  /** The hands-free session of one place. */
  const sing = async (r: RetakePlace, range: WordRange) => {
    const mine = (serial.current += 1), go2 = (): boolean => serial.current === mine;
    const t0 = performance.now(), start = room.view();
    if (start === null || !canWrite) return;
    sound.stop();
    sound.withOthers(false);
    setNow({ place: r, range }); setFailed(null); setWarning(null); setRound(1); setPhase({ at: 'opening' });
    const span = room.spanOfWords(range), was = room.playsWords(range), segments = start.segments, sung: Sung[] = [];
    let offMic = (): void => undefined;
    try {
      rig.current ??= await RecordRig.open(loadChoice(), phone ? 'port' : undefined);
      if (!go2()) return;
      const old = was === null ? 0 : (await room.judgeWords(range, [was]))[0]?.value ?? 0;
      const input = { store, rig: rig.current, sessionId: mode.sessionId, trackId: room.trackId, score, timeline: room.timeline, end: room.end, segments, from: span.from, to: span.to, base: heardSources(base) };
      offMic = watchMic({
        left: () => { setWarning(t('cantoriumRecord.record.micLeft')); stop(); },
        silenced: (on) => { setWarning(on ? t('cantoriumRecord.record.micSilenced') : null); }
      });
      if (melody) { setPhase({ at: 'melody' }); await playMelody(input, () => !go2()); if (!go2()) return; }
      for (let k = 0; k < (askEach ? 1 : rounds); k += 1) {
        const n = sung.length + 1;
        setRound(n);
        line.current.points = [];
        const one = await singRound(input);
        live.current = one;
        if (!go2()) { void one.run.stop().catch(() => undefined); }
        const cap = rig.current.rec.capture, off = cap.levels.on((ev) => { for (const q of ev.pitch) line.current.points.push({ s: sessionTimeOfTake(one.plan, one.run.t0, one.startAt, one.latencyMs, q.t), cents: q.cents }); });
        setPhase((x) => (go2() ? { at: 'sing' } : x));
        await one.run.finished.finally(off);
        if (go2()) setPhase({ at: 'saving' });
        const id = (await one.made)?.lanes[0]?.id ?? null;
        live.current = null;
        if (!go2() || id === null) return;
        await openAnalysis(store, id);
        const fact = (await room.judgeWords(range, [id]))[0];
        if (!go2()) return;
        const value = fact?.value ?? 0, verdict = was === null && value > 0 ? 'better' : verdictOf(old, value), hint = verdict === 'clear' || fact === undefined ? null : hintOf(fact);
        sung.push({ id, n, value, verdict, hint });
        if (askEach || k === rounds - 1 || verdict === 'clear') break;
        setPhase({ at: 'result', verdict, hint });
        await new Promise((res) => setTimeout(res, REGIE.pauseS * 1000 + (hint === null ? 0 : 1500)));
        if (!go2()) return;
      }
    } catch (e) {
      if (go2()) { setFailed(errorWords(e, t)); setPhase({ at: 'list' }); setNow(null); }
      return;
    } finally { offMic(); }
    if (!go2()) return;
    const best = [...sung].sort((a, b) => b.value - a.value), apart = await room.apart(best[0]!.id, span.from, span.to).catch(() => null);
    await room.quietly({ ...room.pace('retake', (performance.now() - t0) / 1000) }).catch(() => undefined);
    if (!go2()) return;
    sound.withOthers(true);
    setPhase({ at: 'decide', rounds: best, apart: apart !== null && apart > REGIE.toneApart });
    play(best[0]!.id, range, true);
  };

  /* -- hearing and deciding --------------------------------------------------------------------------------------------------------- */

  const choices = useRef(new Map<string, Promise<Choice>>());
  const choiceOf = (id: string, range: WordRange): Promise<Choice> => {
    const key = `${id}:${range.join('-')}`;
    let c = choices.current.get(key);
    if (c === undefined) { c = room.withWords(range, id).then((x) => x ?? room.alone(range, id)); choices.current.set(key, c); }
    return c;
  };
  /** A round in its place; `old`: what was there. */
  const play = (id: string, range: WordRange, first = false) => {
    const what = `round:${id}`;
    if (sound.what === what && !first) { sound.stop(); return; }
    const mine = serial.current;
    (id === 'before' ? Promise.resolve(room.asItIs(room.view()!)) : choiceOf(id, range)).then((c) => room.hear(c, room.around(range)))
      .then((pair) => { if (serial.current === mine) return sound.playPair(what, pair.a, pair.b, pair, id === 'before' ? 0 : 1, true); return undefined; }).catch(fail);
  };
  const leave = () => { sound.stop(); sound.withOthers(false); setPhase({ at: 'list' }); setNow(null); };

  const decided = phase.at === 'decide' ? phase.rounds : [];
  const left = decided.filter((r) => { const s = lanes.get(r.id)?.state; return s === 'open' || s === 'saving'; }).length;
  const kept = useRef<Sung[]>([]);
  /** Kept rounds are in the studio: the best of them goes into its place. */
  const onKeep = (ids: readonly string[]) => {
    if (now === null) return;
    sound.stop();
    const { range } = now, all = decided;
    void keep(store, ids).then(async (made) => {
      if (made.length === 0) { toast(t('cantoriumRecord.decide.later'), { kind: 'ok' }); return; }
      const mine = all.filter((r) => made.includes(r.id)), top = kept.current[0];
      if (mine[0] === undefined || (top !== undefined && top.value >= mine[0].value)) { await room.quietly(room.known()); return; }
      kept.current = [mine[0]];
      await room.judged(mine[0].id);
      const choice = await room.withWords(range, mine[0].id);
      if (choice === null) { await room.quietly(room.known()); toast(t('cantoriumRegie.retake.noJoin'), { kind: 'ok' }); return; }
      await room.putWords(room.retakeAt(range), choice, all.length);
      toast(t('cantoriumRegie.retake.placed'), { kind: 'ok' });
    }).catch(fail);
  };
  /* Everything is decided: on to the next place, or, when nothing was kept and it does not get better, another way. */
  const done = phase.at === 'decide' && left === 0;
  const again = useRef(false);
  useEffect(() => {
    if (!done || now === null || again.current) return;
    if (kept.current.length > 0 || decided.some((r) => { const s = lanes.get(r.id)?.state; return s === undefined || s === 'kept' || s === 'waiting'; })) { leave(); return; }
    sound.stop();
    const place = room.retakeAt(now.range), total = place.rounds + decided.length;
    room.countRounds(place, decided.length, 0).catch(fail);
    if (total >= REGIE.stuckRounds) setPhase({ at: 'notYet', rounds: total }); else leave();
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (phase.at === 'opening') { kept.current = []; again.current = false; } }, [phase.at]);

  /* -- the screens ------------------------------------------------------------------------------------------------------------------- */

  const list = view.retakes, next = list[0];
  const notes = useMemo(() => targetsOf(score, sungAs(view.track)), [score, view.track]);
  const head = useCallback((): number => {
    const l = live.current, r = rig.current;
    return l === null || r === null ? now?.place.from ?? 0 : sessionAt(l.plan, r.rec.ctx.currentTime - l.run.t0 - outputDelayS(r.rec.ctx)).session;
  }, [now]);
  const running = phase.at === 'opening' || phase.at === 'melody' || phase.at === 'sing' || phase.at === 'saving' || phase.at === 'result';
  useKeys(running ? { ' ': stop, escape: stop } : phase.at === 'list' ? { ' ': () => { if (next !== undefined) void sing(next, rangeOf(next)); }, escape: () => go('home') } : {});
  const takes = view.facts.takes.length;
  const at = (range: WordRange): number => view.words[range[0]]?.from ?? 0;
  const lineAt = (range: WordRange): number => Math.max(0, view.places.findIndex((x) => at(range) >= x.from - 0.01 && at(range) < x.to));

  if (now !== null && phase.at === 'decide') {
    const { range } = now, playing = sound.what?.startsWith('round:') === true ? sound.what.slice(6) : null;
    const section = view.sections.find((s) => s.places.some((x) => x.index === lineAt(range))), longer = section === undefined ? null : room.wordsAt(section.places[0]!.from, section.places[section.places.length - 1]!.to);
    const rows = decided.flatMap((r): DecideRow[] => { const lane = lanes.get(r.id); return lane === undefined ? [] : [{ lane, label: t('cantoriumRegie.retake.roundN', { n: r.n }), verdict: r.verdict, value: r.value, note: r.hint === null ? null : hintWords(t, view, r.hint) }]; });
    return (
      <Card
        id="decide" where={<LineButton room={room} index={lineAt(range)} at={at(range)} open={open} onOpen={() => setOpen((x) => !x)} />} words={<WordHead view={view} focus={range[0]} to={range[1]} />}
        text={open ? <LineText room={room} view={view} index={lineAt(range)} focus={range[0]} canWrite={false} fail={fail} /> : null}
        play={<button type="button" className="ct-rg-side" aria-pressed={playing === 'before'} onClick={() => play('before', range)} data-ct="rg-before">{t('cantoriumRegie.retake.before')}</button>}
        why={phase.apart ? <p><Icon name="alert" /> {t('cantoriumRegie.retake.apart')}{longer !== null && longer[1] - longer[0] > range[1] - range[0] && <> <button type="button" className="wk-link-btn" onClick={() => { again.current = true; void discard(rows.filter((r) => r.lane.state === 'open').map((r) => r.lane.id)); void sing(now.place, longer); }} data-ct="rg-longer">{t('cantoriumRegie.retake.longer')}</button></>}</p> : null}
      >
        <Decide
          rows={rows} playing={playing} canWrite={canWrite} keys onPlay={(id) => play(id, range)} onKeep={onKeep} onDiscard={(ids) => { sound.stop(); void discard(ids); }}
          onAgain={() => { again.current = true; room.countRounds(room.retakeAt(range), decided.length, 0).catch(fail); void sing(now.place, range); }}
        />
      </Card>
    );
  }
  if (now !== null && phase.at === 'notYet') {
    return (
      <Card id="not-yet" where={t('cantoriumRegie.place.line', { n: lineAt(now.range) + 1, bar: room.bar(at(now.range)) })} words={rangeText(t, view, now.range)} play={null} why={t('cantoriumRegie.retake.stuck')}>
        <ul className="ct-rg-ideas">
          <li>{t('cantoriumRegie.retake.ideaPause')}</li>
          <li>{t('cantoriumRegie.retake.ideaSlow')} <a href={`${studioPath(mode.studio.library.libraryId, PRACTICE)}?sesja=${mode.sessionId}`} data-ct="rg-practice">{t('cantoriumRegie.retake.toPractice')}</a></li>
          <li>{t('cantoriumRegie.retake.ideaRhythm')}</li>
        </ul>
        <div className="ct-rg-answers">
          <Answer id="next-place" strong label={t('cantoriumRegie.retake.later')} onClick={leave} />
          <Answer id="more-rounds" icon="mic" label={t('cantoriumRegie.retake.more')} onClick={() => { void sing(now.place, now.range); }} />
          <Answer id="drop" label={t('cantoriumRegie.retake.leave')} onClick={() => { room.dropRetake(now.place).then(leave, fail); }} />
        </div>
      </Card>
    );
  }
  if (now !== null && running) {
    const key = phase.at === 'result' ? phase.verdict : phase.at;
    return (
      <section className={`wk-box ct-rg-card ct-rg-singing is-${phase.at}`} data-ct="rg-singing" data-phase={phase.at}>
        <p className="ct-rg-where"><span>{t('cantoriumRegie.place.line', { n: lineAt(now.range) + 1, bar: room.bar(at(now.range)) })}</span><span>{askEach ? t('cantoriumRegie.retake.roundN', { n: round }) : t('cantoriumRegie.retake.round', { n: round, of: rounds })}</span></p>
        <WordHead view={view} focus={now.range[0]} to={now.range[1]} />
        <p className="ct-rg-phase" role="status" aria-live="assertive" data-ct="rg-phase" data-key={key}>{phase.at === 'sing' && <span className="ct-rec-dot" aria-hidden="true" />} {t(`cantoriumRegie.retake.phase.${key}`)}</p>
        <p className="ct-rg-why">{phase.at === 'result' ? (phase.hint === null ? '' : hintWords(t, view, phase.hint)) : reasonWords(t, view, now.place.reasons[0] ?? { key: 'weak' }, takes)}</p>
        <Karaoke notes={notes} now={head} line={line.current} voiceClass={voiceClass(voiceSlot(view.track, 0))} label={t('cantoriumRecord.karaoke.label', { name: rowName(t, studioIndex(room.store), room.trackId) })} />
        {warning !== null && <p className="wk-note ct-warn" role="status">{warning}</p>}
        <button type="button" className="wk-btn ct-rg-big mo-press" onClick={stop} data-ct="rg-stop"><Icon name="pause" /> {t('cantoriumRegie.retake.stop')} <kbd className="ct-rg-key">{t('cantoriumRegie.key.space')}</kbd></button>
      </section>
    );
  }
  if (next === undefined) return <><Waiting {...p} /><Finished {...p} words={t('cantoriumRegie.retake.empty')} /></>;
  const phoneSettings = micSettings(), range = rangeOf(next), index = lineAt(range), here = view.places[index]!;
  return (
    <>
      {failed !== null && <p className="wk-error" role="alert">{failed}{phoneSettings !== null && failed === t('cantoriumEngine.errors.permission') && <> <button type="button" className="wk-link-btn" onClick={phoneSettings}>{t('chat.compose.micSettings')}</button></>}</p>}
      {warning !== null && <p className="wk-note ct-warn" role="status">{warning}</p>}
      <Card
        id={`retake-${next.from}`} where={<LineButton room={room} index={index} at={at(range)} open={open} onOpen={() => setOpen((x) => !x)} />} words={<WordHead view={view} focus={range[0]} to={range[1]} />} count={t('cantoriumRegie.retake.left', { count: list.length })}
        text={open ? <LineText room={room} view={view} index={index} focus={range[0]} canWrite={canWrite} fail={fail} /> : null}
        play={<button type="button" className="wk-btn ct-rg-big mo-press" disabled={!canWrite} onClick={() => { void sing(next, range); }} data-ct="rg-sing"><Icon name="mic" /> {t('cantoriumRegie.retake.sing')} <kbd className="ct-rg-key">{t('cantoriumRegie.key.space')}</kbd></button>}
        why={reasonWords(t, view, next.reasons[0] ?? { key: 'weak' }, takes)}
      >
        <p className="ct-lede">{t('cantoriumRegie.range.how')}</p>
        <RangePick view={view} range={range} around={room.wordsAt(here.from, here.to)} onRange={(r) => setRanges({ ...ranges, [String(next.from)]: room.joined(r) })} />
        <div className="ct-form-row">
          {!askEach && (
            <label className="wk-field ct-narrow">
              <span>{t('cantoriumRegie.retake.rounds')}</span>
              <select value={rounds} onChange={(e) => setRounds(Number(e.target.value))} data-ct="rg-rounds">{ROUNDS.map((n) => <option key={n} value={n}>{n}</option>)}</select>
            </label>
          )}
          <Switch on={askEach} onChange={(on) => { setAskEach(on); try { localStorage.setItem(ASK_KEY, on ? '1' : '0'); } catch { /* only for now */ } }} label={t('cantoriumRegie.retake.askEach')} attrs={{ 'data-ct': 'rg-ask-each' }} />
          {view.track.part !== undefined && <Switch on={melody} onChange={setMelody} label={t('cantoriumRegie.retake.melody')} attrs={{ 'data-ct': 'rg-melody' }} />}
          <a href={sessionPath(mode.studio.library.libraryId, mode.sessionId, 'record')}>{t('cantoriumRegie.retake.headphones')}</a>
        </div>
      </Card>
      <Waiting {...p} />
      <ol className="ct-rg-list" data-ct="rg-list">
        {list.map((r) => {
          const mine = rangeOf(r);
          return (
            <li key={r.from}>
              <span className="ct-rg-list-main"><b>{t('cantoriumRegie.retake.entry', { bar: room.bar(at(mine)), words: rangeText(t, view, mine) })}</b> {reasonWords(t, view, r.reasons[0] ?? { key: 'weak' }, takes)}</span>
              {canWrite && r !== next && <button type="button" className="ct-rg-side" onClick={() => { void sing(r, mine); }}><Icon name="mic" /> {t('cantoriumRegie.retake.now')}</button>}
              {canWrite && <button type="button" className="ct-rg-side" onClick={() => { room.dropRetake(r).then(() => toast(t('cantoriumRegie.retake.dropped'), { kind: 'ok' }), fail); }} data-ct="rg-drop">{t('cantoriumRegie.retake.leave')}</button>}
            </li>
          );
        })}
      </ol>
    </>
  );
}
