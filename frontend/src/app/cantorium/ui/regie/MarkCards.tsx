/**
 * 2026-12-26 — THE MARKS, ONE BY ONE (documentation/CANTORIUM.md "Control room"): after the listening pass each mark is a card that plays its
 * phrase again and again and says in one sentence what the Cantorium finds there. The best remedy is prepared while the phrase
 * plays (order of repair: what the Cantorium did there itself, another take, a part of one, a small correction, singing again), so
 * that "now" and "remedy" run in step and a switch keeps the place. One press answers; chips narrow it; the arrows move the
 * mark to the note before or after. Where the analysis finds nothing, the singer is believed and asked what they heard.
 * 2026-12-27 — The card leads to the word (`LineCard.tsx`): what plays is that word with its neighbours, again and again, and only that
 * piece of the remedy is rendered, so it is there almost at once.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../../../core/i18n';
import type { Remedy } from '../../dsp/regie/remedies';
import { suspects } from '../../dsp/regie/marks';
import { CHIPS } from '../../store/model';
import { Answer, Card, PlayButton, useKeys } from './Card';
import { LineButton, LineText, Widths, WordHead } from './LineCard';
import { faultWords, reachWords, remedyWords } from './regieWords';
import type { ScreenProps } from './RegieMode';
import type { OpenMark, Pair, Prepared } from './room';
import { Finished } from './Finished';

export function MarkCards(p: ScreenProps) {
  const t = useT();
  const [total, setTotal] = useState(p.view.marks.length);
  const left = p.view.marks.length;
  useEffect(() => { setTotal((n) => Math.max(n, left)); }, [left]);
  const m = p.view.marks[0];
  if (m === undefined) return <Finished {...p} words={t('cantoriumRegie.marks.done')} />;
  /* A mark moved to another phrase, or with other chips, is prepared anew. */
  return <MarkCard key={`${m.id}:${m.mark.note ?? ''}`} {...p} m={m} count={t('cantoriumRegie.card.count', { n: total - left + 1, of: total })} />;
}

type Offer = { readonly state: 'looking' } | { readonly state: 'ready'; readonly at: number; readonly made: Prepared } | { readonly state: 'again' };

function MarkCard({ room, sound, view, canWrite, edit, fail, go, m, count }: ScreenProps & { m: OpenMark; count: string }) {
  const t = useT();
  const started = useRef(performance.now());
  const [offer, setOffer] = useState<Offer>({ state: 'looking' });
  const [busy, setBusy] = useState(false);
  const about = room.about(m), place = about.place;
  const chips = m.mark.chips ?? [], chipKey = chips.join();
  const nothing = about.note !== null && about.heard?.cut == null && about.heard?.edited !== true && suspects(about.note).length === 0;
  const id = `mark:${m.id}`;

  const remedies = useMemo(() => room.remedies(m), [room, m.id, chipKey]); // eslint-disable-line react-hooks/exhaustive-deps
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

  /* The word, and the piece around it as sound: first as it is now, then, as soon as it is ready, with the remedy. */
  const focus = room.wordOfMark(m), made = offer.state === 'ready' ? offer.made : null;
  const [open, setOpen] = useState(false);
  const [pair, setPair] = useState<Pair | null>(null);
  const both = pair !== null && made !== null && pair.choice === made.choice;
  useEffect(() => {
    let alive = true;
    const choice = made?.choice ?? room.asItIs(view);
    room.hear(choice, room.piece(focus, sound.width, choice.makes[1].segments)).then((x) => { if (alive) setPair(x); }, (e) => { if (alive) fail(e); });
    return () => { alive = false; };
  }, [room, made, focus, sound.width, view.segments]); // eslint-disable-line react-hooks/exhaustive-deps
  const play = useCallback((side: 0 | 1 = 0) => { if (pair !== null) sound.playPair(id, pair.a, pair.b, pair, side, true).catch(fail); }, [pair, sound, id, fail]);
  const toggle = () => { if (sound.what === id) sound.stop(); else play(0); };
  /* It plays by itself; once the remedy is ready the same loop holds both. */
  const quiet = useRef(false);
  useEffect(() => { if (!quiet.current) play(0); return () => { quiet.current = pair !== null && sound.what !== id; sound.stop(); }; }, [pair]); // eslint-disable-line react-hooks/exhaustive-deps

  const seconds = (): number => (performance.now() - started.current) / 1000;
  const act = (job: () => Promise<unknown>) => { if (busy || !canWrite) return; setBusy(true); sound.stop(); job().catch(fail).finally(() => setBusy(false)); };
  const take = () => { if (offer.state === 'ready') act(() => room.takeRemedy(m, offer.made, seconds())); };
  const another = () => { if (offer.state === 'ready') start(offer.at + 1); else if (offer.state === 'again') start(0); };
  const again = () => act(() => room.againMark(m, seconds()));
  const leave = () => act(() => room.leaveMark(m, seconds()));
  const move = (by: -1 | 1) => act(() => room.moveMark(m, by));
  const hear = (side: 0 | 1) => { if (!both) return; if (sound.what === id) sound.hear(side); else play(side); };
  useKeys({ ' ': toggle, 1: take, 2: another, 3: again, 4: leave, arrowleft: () => move(-1), arrowright: () => move(1), a: () => hear(0), b: () => hear(1), escape: () => go('home') });
  const on = sound.what === id;

  return (
    <Card
      id={id} where={<LineButton room={room} index={place.index} at={view.words[focus]?.from ?? place.from} open={open} onOpen={() => setOpen((x) => !x)} />} words={<WordHead view={view} focus={focus} />} count={count}
      text={open ? <LineText room={room} view={view} index={place.index} focus={focus} canWrite={canWrite} fail={fail} /> : null}
      details={edit === null ? null : () => edit(about.note?.start ?? place.from)}
      play={(
        <>
          <PlayButton on={on} label={t('cantoriumRegie.card.loop')} onClick={toggle} keyName={t('cantoriumRegie.key.space')} />
          <Widths sound={sound} />
          {both && (
            <span className="ct-rg-sides" role="group" aria-label={t('cantoriumRegie.marks.sides')}>
              <button type="button" className="ct-rg-side" aria-pressed={on && sound.side === 0} onClick={() => hear(0)} data-ct="rg-now">{t('cantoriumRegie.marks.now')} <kbd className="ct-rg-key">A</kbd></button>
              <button type="button" className="ct-rg-side" aria-pressed={on && sound.side === 1} onClick={() => hear(1)} data-ct="rg-remedy">{t('cantoriumRegie.marks.remedy')} <kbd className="ct-rg-key">B</kbd></button>
            </span>
          )}
        </>
      )}
      why={(
        <>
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
