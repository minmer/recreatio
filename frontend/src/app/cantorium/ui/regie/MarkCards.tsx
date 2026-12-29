/**
 * 2026-12-26 — THE MARKS, ONE BY ONE (documentation/CANTORIUM.md "Control room"): after the listening pass each mark is a card that plays its
 * phrase again and again and says in one sentence what the Cantorium finds there. The best remedy is prepared while the phrase
 * plays (order of repair: what the Cantorium did there itself, another take, a part of one, a small correction, singing again), so
 * that "now" and "remedy" run in step and a switch keeps the place. One press answers; chips narrow it; the arrows move the
 * mark to the note before or after. Where the analysis finds nothing, the singer is believed and asked what they heard.
 * 2026-12-27 — The card leads to the word (`LineCard.tsx`): what plays is that word with its neighbours, again and again, and only that
 * piece of the remedy is rendered, so it is there almost at once.
 * 2026-12-29 — The voice as it is plays as soon as it is there; the remedy joins it later. Until something sounds the button says what it waits
 * for, and nobody has to wait: "next" goes on and leaves the mark open (`dsp/regie/turns.ts`), and the card behind is made ready ahead.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../../../core/i18n';
import type { Remedy } from '../../dsp/regie/remedies';
import { suspects } from '../../dsp/regie/marks';
import { after, placeIn, stepped, turned, type Turns } from '../../dsp/regie/turns';
import { CHIPS } from '../../store/model';
import { errorWords } from '../errors';
import { Answer, Card, PlayButton, Steps, useKeys, WaitNote } from './Card';
import { LineButton, LineText, Widths, WordHead } from './LineCard';
import { faultWords, reachWords, remedyWords } from './regieWords';
import type { ScreenProps } from './RegieMode';
import type { OpenMark, Pair, Prepared } from './room';
import type { Waits } from './roomSound';
import { Finished } from './Finished';

export function MarkCards(p: ScreenProps) {
  const t = useT();
  const [was, setWas] = useState<Turns | null>(null);
  const turns = turned(was, p.view.marks.map((x) => ({ id: x.id, at: x.mark.at })));
  if (turns !== was) setWas(turns);
  const step = (by: 1 | -1) => setWas((x) => (x === null ? x : stepped(x, by)));
  const m = p.view.marks.find((x) => x.id === turns.now), next = p.view.marks.find((x) => x.id === after(turns)) ?? null;
  if (m === undefined) return <Finished {...p} words={t('cantoriumRegie.marks.done')} />;
  /* A mark moved to another phrase, or with other chips, is prepared anew. */
  return <MarkCard key={`${m.id}:${m.mark.note ?? ''}`} {...p} m={m} next={next} count={t('cantoriumRegie.card.count', placeIn(turns))} onStep={next === null ? null : step} />;
}

type Offer = { readonly state: 'looking' } | { readonly state: 'ready'; readonly at: number; readonly made: Prepared } | { readonly state: 'again' };

function MarkCard({ room, sound, view, canWrite, edit, fail, go, m, next, count, onStep }: ScreenProps & { m: OpenMark; next: OpenMark | null; count: string; onStep: ((by: 1 | -1) => void) | null }) {
  const t = useT();
  const started = useRef(performance.now());
  const [offer, setOffer] = useState<Offer>({ state: 'looking' });
  const [busy, setBusy] = useState(false);
  const about = room.about(m), place = about.place;
  const chips = m.mark.chips ?? [], chipKey = chips.join();
  const nothing = about.note !== null && about.heard?.cut == null && about.heard?.edited !== true && suspects(about.note).length === 0;
  const id = `mark:${m.id}`;

  /* Undo may change what plays while the card stands: everything is then made against that. */
  const segments = JSON.stringify(view.segments);
  const remedies = useMemo(() => room.remedies(m), [room, m.id, chipKey, segments]); // eslint-disable-line react-hooks/exhaustive-deps
  const look = useCallback(async (from: number, alive: () => boolean) => {
    setOffer({ state: 'looking' });
    for (let i = from; i < remedies.length; i += 1) {
      const r: Remedy = remedies[i]!;
      if (r.kind === 'again') break;
      const made = await room.prepare(m, r).catch(() => null);
      if (!alive()) return;
      if (made !== null) { setOffer({ state: 'ready', at: i, made }); return; }
    }
    if (alive()) setOffer({ state: 'again' });
  }, [remedies, room, m.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const turn = useRef(0);
  const start = useCallback((from: number) => { const n = (turn.current += 1); void look(from, () => turn.current === n); }, [look]);
  useEffect(() => { start(0); return () => { turn.current += 1; }; }, [start]);

  /* The word, and the piece around it as sound: as it is now, at once; the remedy by itself, however long that takes. */
  const focus = room.wordOfMark(m), made = offer.state === 'ready' ? offer.made : null;
  const [open, setOpen] = useState(false);
  const [tries, setTries] = useState(0);
  const [plain, setPlain] = useState<Pair | null>(null);
  const [remedied, setRemedied] = useState<Pair | null>(null);
  /** The sound as it is now: what it waits for; an error: it did not come. */
  const [way, setWay] = useState<{ readonly waits: Waits | null; readonly error: unknown }>({ waits: 'take', error: null });
  /** The remedy as sound did not come: why. */
  const [lost, setLost] = useState<unknown>(null);
  const both = remedied !== null && made !== null && remedied.choice === made.choice;
  const pair = both ? remedied : plain;
  useEffect(() => {
    let alive = true;
    setWay({ waits: 'take', error: null });
    room.hearMark(m, sound.width, room.asItIs(view), (waits) => { if (alive) setWay({ waits, error: null }); })
      .then((x) => { if (alive) { setPlain(x); setWay({ waits: null, error: null }); } }, (error) => { if (alive) setWay({ waits: null, error }); });
    return () => { alive = false; };
  }, [room, focus, sound.width, segments, tries]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setLost(null);
    if (made === null) return undefined;
    let alive = true;
    room.hearMark(m, sound.width, made.choice).then((x) => { if (alive) setRemedied(x); }, (e) => { if (alive) setLost(e); });
    return () => { alive = false; };
  }, [room, made, focus, sound.width, tries]); // eslint-disable-line react-hooks/exhaustive-deps
  /* This card is ready: the one behind it is made ready while somebody listens. */
  const ready = plain !== null && (both || offer.state === 'again');
  useEffect(() => { if (ready && next !== null) void room.warm(next, sound.width); }, [ready, next?.id, sound.width, segments, room]); // eslint-disable-line react-hooks/exhaustive-deps
  const play = useCallback((side: 0 | 1 = 0) => { if (pair !== null) sound.playPair(id, pair.a, pair.b, pair, side, true).catch(fail); }, [pair, sound, id, fail]);
  const failed = way.error !== null;
  const toggle = () => { if (sound.pressed(id)) return; if (failed) setTries((n) => n + 1); else play(0); };
  /* It plays by itself; once the remedy is ready the same loop holds both. */
  const quiet = useRef(false);
  useEffect(() => { if (!quiet.current) play(0); return () => { quiet.current = pair !== null && sound.what !== id; sound.stop(); }; }, [pair]); // eslint-disable-line react-hooks/exhaustive-deps

  const seconds = (): number => (performance.now() - started.current) / 1000;
  const waits = pair === null ? way.waits : sound.what === id ? sound.waits : null;
  const step = (by: 1 | -1) => onStep?.(by);
  const act = (job: () => Promise<unknown>) => { if (busy || !canWrite) return; setBusy(true); sound.stop(); job().catch(fail).finally(() => setBusy(false)); };
  const take = () => { if (offer.state === 'ready') act(() => room.takeRemedy(m, offer.made, seconds())); };
  const another = () => { if (offer.state === 'ready') start(offer.at + 1); else if (offer.state === 'again') start(0); };
  const again = () => act(() => room.againMark(m, seconds()));
  const leave = () => act(() => room.leaveMark(m, seconds()));
  const move = (by: -1 | 1) => act(() => room.moveMark(m, by));
  const hear = (side: 0 | 1) => { if (side === 1 && lost !== null) { sound.wake(); setTries((n) => n + 1); return; } if (pair === null || (side === 1 && !both)) return; if (sound.what === id) sound.hear(side); else play(side); };
  useKeys({ ' ': toggle, 1: take, 2: another, 3: again, 4: leave, arrowleft: () => move(-1), arrowright: () => move(1), a: () => hear(0), b: () => hear(1), pagedown: () => step(1), pageup: () => step(-1), escape: () => go('home') });
  const on = sound.what === id;

  return (
    <Card
      id={id} where={<LineButton room={room} index={place.index} at={view.words[focus]?.from ?? place.from} open={open} onOpen={() => setOpen((x) => !x)} />} words={<WordHead view={view} focus={focus} />}
      count={<Steps count={count} onBack={onStep === null ? null : () => step(-1)} onNext={onStep === null ? null : () => step(1)} />}
      text={open ? <LineText room={room} view={view} index={place.index} focus={focus} canWrite={canWrite} fail={fail} /> : null}
      details={edit === null ? null : () => edit(about.note?.start ?? place.from)}
      play={(
        <>
          <PlayButton on={on} label={t('cantoriumRegie.card.loop')} onClick={toggle} keyName={t('cantoriumRegie.key.space')} waits={waits} failed={failed} />
          <Widths sound={sound} />
          {made !== null && (
            <span className="ct-rg-sides" role="group" aria-label={t('cantoriumRegie.marks.sides')}>
              <button type="button" className="ct-rg-side" disabled={pair === null} aria-pressed={on && sound.side === 0} onClick={() => hear(0)} data-ct="rg-now">{t('cantoriumRegie.marks.now')} <kbd className="ct-rg-key">A</kbd></button>
              <button type="button" className="ct-rg-side" disabled={!both && lost === null} aria-busy={(!both && lost === null) || undefined} title={lost !== null ? t('cantoriumRegie.waits.again') : both ? undefined : t('cantoriumRegie.waits.remedy')} aria-pressed={on && sound.side === 1} onClick={() => hear(1)} data-ct="rg-remedy">{t('cantoriumRegie.marks.remedy')} <kbd className="ct-rg-key">B</kbd></button>
            </span>
          )}
        </>
      )}
      why={(
        <>
          {(failed || lost !== null) && <p className="wk-error" role="alert" data-ct="rg-sound-failed">{t('cantoriumRegie.waits.failed', { why: errorWords(way.error ?? lost, t) })}</p>}
          <WaitNote waits={waits} more={onStep !== null} />
          <p data-ct="rg-fault">{faultWords(t, view, about.note, about.heard)}</p>
          <p data-ct="rg-offer" data-offer={offer.state === 'ready' ? offer.made.remedy.kind : offer.state}>
            {offer.state === 'looking' ? t('cantoriumRegie.marks.looking') : offer.state === 'again' ? t('cantoriumRegie.remedy.again') : remedyWords(t, view, offer.made.remedy)}
            {made !== null && made.choice.reach !== null && <> {reachWords(t, room, made.choice.reach)}</>}
          </p>
        </>
      )}
    >
      <div className="ct-rg-answers">
        {offer.state === 'again'
          ? <Answer id="sing" icon="mic" strong label={t('cantoriumRegie.marks.again')} keyName="3" disabled={busy} onClick={again} />
          : <Answer id="take" icon="check" strong label={t('cantoriumRegie.marks.take')} keyName="1" disabled={busy || offer.state !== 'ready'} onClick={take} />}
        <Answer id="another" icon="refresh" label={t('cantoriumRegie.marks.another')} keyName="2" disabled={busy || offer.state === 'looking'} onClick={another} />
        {offer.state !== 'again' && <Answer id="sing" icon="mic" label={t('cantoriumRegie.marks.again')} keyName="3" disabled={busy} onClick={again} />}
        <Answer id="leave" icon="star" label={t('cantoriumRegie.marks.leave')} keyName="4" disabled={busy} onClick={leave} />
      </div>
      <div className="ct-rg-spot">
        <span className="ct-quiet">{t('cantoriumRegie.marks.wrongSpot')}</span>
        <button type="button" className="ct-rg-side" disabled={busy} onClick={() => move(-1)} data-ct="rg-earlier">{t('cantoriumRegie.marks.earlier')} <kbd className="ct-rg-key">←</kbd></button>
        <button type="button" className="ct-rg-side" disabled={busy} onClick={() => move(1)} data-ct="rg-later">{t('cantoriumRegie.marks.later')} <kbd className="ct-rg-key">→</kbd></button>
      </div>
      <fieldset className="ct-rg-chips">
        <legend>{t(nothing ? 'cantoriumRegie.marks.whatHeard' : 'cantoriumRegie.marks.chips')}</legend>
        {CHIPS.map((c) => <button key={c} type="button" className="ct-rg-chip" aria-pressed={chips.includes(c)} onClick={() => { room.chip(m, c).catch(fail); }} data-ct={`rg-chip-${c}`}>{t(`cantoriumRegie.chip.${c}`)}</button>)}
      </fieldset>
    </Card>
  );
}
